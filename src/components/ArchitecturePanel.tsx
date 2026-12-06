import React from 'react';
import { Cpu, GitCompare, Navigation } from 'lucide-react';

const CONTROLLER_PSEUDOCODE = `-- Vector-Based Ship-Scale Jetpack Controller
-- 1) Acts as normal vanilla jetpack unless and until airborne double-tap toggle.
-- 2) Double-tap -> immediately enters Zero-Drift HOVER (velY damped to 0).
-- 3) Applying Accelerator propels strictly along 3D facing vector (no constant altitude climb).
-- 4) Mirrors user's in-game Ship Control settings (Tethered vs Locked, Invert Y, Triggers).

enum FlightPose  { IRON_MAN, SUPERMAN }
enum FlightState { NORMAL_JETPACK, HOVER_SHIP_FLIGHT, HOVER_CHARGING }

struct ShipPiggybackInput {
    stickAxis: Vector2         -- Pitch & yaw/turn (uses user's Ship Control + Invert-Y setting)
    reticleAimDir: Vector3     -- Tethered/Locked 3D facing vector from camera/reticle
    rtThrottle: float          -- 0.0..1.0 (Ship Cruise accelerator trigger)
    boostButton: bool          -- B / Circle / Shift (Full Burn Boost -> Supersonic anywhere)
    ltBrake: float             -- 0.0..1.0 (Ship Air-Brake / Hover stop trigger)
    jumpHeld: bool             -- A / Cross / Space
    doubleTapToggle: bool      -- Airborne double-tap within RocketBootsDoubleTapTime (0.24s)
    isGrounded: bool
    inZeroG: bool
}

function updateFlightController(player, input: ShipPiggybackInput, cfg: FlightSettings, dt: float)
    -- Step A: Toggle State Machine (Normal Jetpack <-> Hover/Ship-Flight)
    if not input.isGrounded and input.doubleTapToggle then
        if player.state == FlightState.NORMAL_JETPACK then
            player.state = FlightState.HOVER_SHIP_FLIGHT
            player.velY  = 0.0 -- Arrest vertical velocity immediately into steady Hover
            player.hoverCharge = 0.0
            triggerPoseAnimation(cfg.selectedPose == FlightPose.SUPERMAN ? "SWIM_FAST" : "FREEFALL_FORWARD")
        else
            player.state = FlightState.NORMAL_JETPACK
            player.hoverCharge = 0.0
            restoreVanillaJetpackPose()
        end
    elseif input.isGrounded and player.velY <= 0 and length(player.vel) < 3.5 then
        player.state = FlightState.NORMAL_JETPACK
        player.hoverCharge = 0.0
    end

    -- Step B: Normal In-Game Jetpack Behavior (Before Double-Tap)
    if player.state == FlightState.NORMAL_JETPACK then
        runVanillaJetpackPhysics(player, input, dt)
        return
    end

    -- Step C: Sonic Thrust Charge (Hover & Mid-Flight) + 3D Facing-Vector Ship Flight
    -- Neutralize gravity completely so applying throttle level flies FLAT, not constantly rising!
    inExosphere = player.outsidePlanetaryAtmosphere and cfg.interplanetarySupersonic
    activeBrake = inExosphere ? cfg.spacewalkBrake : cfg.airBrake

    facingDir = (cfg.shipControlStyle == "tethered")
        and normalize(input.reticleAimDir)
        or  normalize(player.camera.forward)

    if cfg.hoverChargeEnabled and input.ltBrake > 0.15 and input.rtThrottle > 0.15 then
        -- Connected Boom Charge <-> Handbrake Drift based on deviation from flight path
        if not player.wasCharging then
            player.preDriftSpeed  = length(player.vel)
            player.driftIntensity = 0.0
        end
        if length(player.vel) <= 3.5 and player.driftIntensity < 0.05 then
            player.state = FlightState.HOVER_CHARGING
            player.vel = expDecay(player.vel, Vector3.ZERO, 10.0, dt)
        else
            angleDeg = deg(acos(clamp(dot(normalize(player.vel), facingDir), -1.0, 1.0)))
            targetD  = clamp((angleDeg - cfg.driftAngleToleranceDeg) / (55.0 - cfg.driftAngleToleranceDeg), 0.0, 1.0)
            player.driftIntensity = moveToward(player.driftIntensity, targetD, 6.0 * dt)
            player.isDrifting     = player.driftIntensity > 0.08
            -- Straight flight (d=0): tiny hold drag & crisp tracking; higher deviation: progressive handbrake drag & slip
            bleedRate  = lerp(0.12, min(2.1, activeBrake * 0.26), player.driftIntensity)
            steerGrip  = lerp(4.0, 1.15, player.driftIntensity)
            glideSpeed = max(8.0, length(player.vel) * max(0.0, 1.0 - bleedRate * dt))
            player.vel = normalize(lerp(normalize(player.vel), facingDir, steerGrip * dt)) * glideSpeed
            player.state = player.isDrifting ? FlightState.FLIGHT_DRIFTING : FlightState.BOOM_CHARGING
        end
        player.hoverCharge = min(1.0, player.hoverCharge + (dt / cfg.hoverChargeTime) * (1.0 + player.driftIntensity * 0.45))
        player.wasCharging = true
    elseif player.wasCharging and player.hoverCharge >= 0.08 then
        -- Release Brake at ANY charge -> Fire scaled Sonic Boom (full at 100%, scaled down on early release)
        powerScale   = (player.hoverCharge >= 0.96) ? 1.0 : player.hoverCharge
        baseLaunch   = cfg.sonicBoomEnabled and max(cfg.hoverChargeLaunchSpeed, cfg.sonicBoomThreshold + 6.0) or cfg.hoverChargeLaunchSpeed
        maxCap       = inExosphere ? cfg.interplanetaryMaxSpeed : max(cfg.rocketBootsMaxSpeed * 1.45, baseLaunch * 1.5)
        boomSpeed    = player.isDrifting
            and max(baseLaunch * powerScale, player.preDriftSpeed * (0.55 + 0.55 * powerScale), length(player.vel) + baseLaunch * 0.6 * powerScale)
            or  max(baseLaunch * powerScale, length(player.vel) + baseLaunch * 0.65 * powerScale)
        player.vel = facingDir * min(maxCap, boomSpeed)
        player.hoverCharge    = 0.0
        player.wasCharging    = false
        player.isDrifting     = false
        player.driftIntensity = 0.0
        player.state = FlightState.HOVER_SHIP_FLIGHT
        triggerSonicShockCone(player.position, powerScale)
    elseif input.ltBrake > 0.15 then
        -- Brake smoothly back to stationary mid-air/zero-G hover
        player.hoverCharge = 0.0
        player.vel = expDecay(player.vel, Vector3.ZERO, activeBrake * input.ltBrake, dt)
    elseif input.boostButton or input.rtThrottle > 0.05 then
        player.hoverCharge = 0.0
        isBoost = input.boostButton
        -- Ship Boost pushes past sonic threshold anywhere in atmosphere and deep space!
        maxSpeed = inExosphere
            ? (cfg.zeroGFreighterClamp ? 36.0 : cfg.interplanetaryMaxSpeed)
            : (isBoost ? max(cfg.rocketBootsMaxSpeed * 1.6, cfg.sonicBoomThreshold + 28.0) : cfg.rocketBootsMaxSpeed)
        accelForce = inExosphere
            ? (isBoost ? cfg.interplanetaryThrust * 1.35 : cfg.interplanetaryThrust)
            : (isBoost ? cfg.rocketBootsImpulse * 1.75 : cfg.rocketBootsBoostForce)
        targetVel  = facingDir * maxSpeed * (isBoost ? 1.0 : input.rtThrottle)

        -- Propel strictly along facingDir (NO extra JetpackUpForce added!)
        player.vel = moveToward(player.vel, targetVel, accelForce * dt)
    else
        -- Stationary Hover: hold altitude cleanly with zero upward or downward drift
        player.hoverCharge = 0.0
        player.vel = expDecay(player.vel, Vector3.ZERO, activeBrake * 0.8, dt)
    end

    -- Step D: Body Pose Attitude (5° above ground + Turn Banking) & Sonic Boom Camera
    speed        = length(player.vel)
    bodyLeanRad  = (speed < 3.5) ? 0.08 : (90.0 - cfg.activeFlightGroundPitchDeg) * DEG2RAD
    bankRollRad  = clamp(input.stickAxis.x, -1.0, 1.0) * cfg.bankingRollDegrees * DEG2RAD
    setCharacterFlightTilt(bodyLeanRad - aimPitchAngle, bankRollRad)

    -- Step E: Pad-Free Space Station, Space Anomaly & Freighter Hangar Entry
    -- Pure on-foot / spacewalk actor physics: NEVER invokes cGcSpaceship docking,
    -- so tractor beams and landing pads never grab, spin, or trap you waiting to exit.
    -- Triggering a Sonic Boom overrides safety slowdowns whenever sonicOverrideSafetyLimits is enabled!
    pureBrake = input.ltBrake > 0.15 and input.rtThrottle <= 0.15
    if not cfg.sonicOverrideSafetyLimits or pureBrake then
        player.sonicOverrideActive = false
    elseif cfg.sonicOverrideSafetyLimits and (boomTriggered or speed >= cfg.sonicBoomThreshold) then
        player.sonicOverrideActive = true
    end

    if not player.sonicOverrideActive then
        if cfg.stationFreighterSafeEntry and player.insideHangarInterior then
            player.vel = clampMagnitude(player.vel, min(cfg.hangarMaxApproachSpeed, 14.0))
            if cfg.bypassShipPadDocking then
                player.suppressShipPadCapture = true -- Walk or hover freely past landing pads
            end
            if cfg.autoDisengageInsideHangar then
                player.state = FlightState.NORMAL_JETPACK -- Instant free deck movement
            end
        elseif cfg.stationFreighterSafeEntry and player.distToHangar <= 450.0 then
            player.vel = clampMagnitude(player.vel, cfg.hangarMaxApproachSpeed)
        elseif cfg.autoEntryBrakeEnabled and player.enteringUpperAtmosphere then
            player.vel = clampMagnitude(player.vel, cfg.rocketBootsMaxSpeed * 1.4)
        end
    end

    sonicActive  = cfg.sonicBoomEnabled and (speed >= cfg.sonicBoomThreshold)
    targetFov    = sonicActive ? (78 + cfg.sonicFovBoost) : lerp(78, 78 + cfg.sonicFovBoost * 0.4, speed / cfg.rocketBootsMaxSpeed)
    camera.fov   = expDecay(camera.fov, targetFov, cfg.cameraSpringSpeed, dt)
    camera.shake = sonicActive ? cfg.cameraShakeStrength : 0.0
end`;

export const ArchitecturePanel: React.FC = () => {
  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div className="border-b border-slate-800 pb-5">
        <h2 className="text-2xl font-semibold text-slate-100">
          Normal Jetpack → Hover &amp; Facing-Vector Ship Flight
        </h2>
        <p className="text-sm text-slate-400 mt-1 max-w-3xl">
          Until you double-tap your toggle while airborne, the jetpack behaves 100% normally. Once
          toggled, gravity is neutralized into hover and the accelerator drives strictly along your
          facing or tethered ship-control vector with zero unwanted altitude climb.
        </p>
      </div>

      {/* Comparison Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border border-slate-800 bg-[#0B0F19] rounded-md p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <GitCompare className="w-4 h-4 text-amber-400" />
            Why Typical Jetpack Mods Feel Off
          </div>
          <ul className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
            <li>
              <span className="font-medium text-slate-100">Constant Upward Altitude Drift:</span>{' '}
              Standard jetpack tweaks keep adding <span className="font-mono">JetpackUpForce</span>{' '}
              whenever you hold thrust, forcing you upward even when looking at the horizon.
            </li>
            <li>
              <span className="font-medium text-slate-100">Broken Ground Hopping:</span> Overriding
              base <span className="font-mono">JetpackForce</span> makes short on-foot hops feel
              twitchy and unnatural.
            </li>
            <li>
              <span className="font-medium text-slate-100">Heavy Bone Overrides:</span> Replacing
              the player scene caused third-person camera snaps on gamepad transitions.
            </li>
          </ul>
        </div>

        <div className="border border-slate-800 bg-[#0B0F19] rounded-md p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Navigation className="w-4 h-4 text-cyan-400" />
            How AeroSkim Fixes Every Part
          </div>
          <ul className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
            <li>
              <span className="font-medium text-slate-100">Vanilla Before Toggle:</span>{' '}
              <span className="font-mono text-slate-200">normalJetpackUntilToggle</span> keeps base
              jetpack constants untouched until you double-tap mid-air.
            </li>
            <li>
              <span className="font-medium text-slate-100">True Zero-Drift Hover:</span> Zeroing{' '}
              <span className="font-mono text-slate-200">RocketBootsHeightAdjustUpStrength</span>{' '}
              and <span className="font-mono text-slate-200">DriftdownForce</span> prevents unwanted
              altitude gain or sink.
            </li>
            <li>
              <span className="font-medium text-slate-100">Matches Ship Controls:</span> Mirrors
              Tethered/Locked aim, Invert-Y, and LT/RT/B triggers natively via XInput &amp; keyboard polling.
            </li>
          </ul>
        </div>
      </div>

      {/* Vector Flight Controller Pseudo-Code */}
      <div className="border border-slate-800 bg-[#0B0F19] rounded-md overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0F1420]">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Cpu className="w-4 h-4 text-cyan-400" />
            Hover &amp; 3D Facing-Vector Flight Controller
          </div>
          <span className="text-xs font-mono text-slate-400">
            Normal Jetpack → Double-Tap Hover → Ship-Vector Propulsion
          </span>
        </div>
        <pre className="p-4 text-xs leading-relaxed font-mono text-slate-200 overflow-x-auto">
          <code>{CONTROLLER_PSEUDOCODE}</code>
        </pre>
      </div>
    </div>
  );
};
