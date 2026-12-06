import React, { useEffect, useRef, useState } from 'react';
import { Flame, Gamepad2, Layers, RotateCcw, Zap } from 'lucide-react';
import {
  FLIGHT_PRESETS,
  FlightModConfig,
  FlightPreset,
  getEffectiveFuelValues,
} from '../mod/nmsFlightMod';

interface FlightSandboxProps {
  config: FlightModConfig;
  presets?: FlightPreset[];
  activePresetId?: string;
  onApplyPreset?: (presetId: string) => void;
  onTogglePose?: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  sonic: boolean;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

export const FlightSandbox: React.FC<FlightSandboxProps> = ({
  config,
  presets = FLIGHT_PRESETS,
  activePresetId,
  onApplyPreset,
  onTogglePose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef<FlightModConfig>(config);
  configRef.current = config;

  const keysRef = useRef<Record<string, boolean>>({});
  const pointerRef = useRef<{ active: boolean; x: number; y: number; hovering: boolean }>({
    active: false,
    x: 0,
    y: 0,
    hovering: false,
  });
  const shipModeToggleSignalRef = useRef<boolean>(false);
  const chargeButtonHeldRef = useRef<boolean>(false);
  const boostButtonHeldRef = useRef<boolean>(false);
  const zoneModeRef = useRef<'atmosphere' | 'space' | 'hangar'>('atmosphere');
  const [zoneMode, setZoneMode] = useState<'atmosphere' | 'space' | 'hangar'>('atmosphere');
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const [telemetry, setTelemetry] = useState({
    speed: 0,
    altitude: 0,
    pitchDeg: 0,
    fuel: 100,
    fov: 78,
    hoverCharge: 0,
    isDrifting: false,
    driftIntensity: 0,
    hangarStatus: 'Clear' as 'Clear' | 'Safe Approach' | 'Hangar Deck' | 'Boom Override',
    flightMode: 'Normal Jetpack' as 'Normal Jetpack' | 'Hover / Ship Flight',
    sonicState: 'Subsonic' as 'Subsonic' | 'Transonic' | 'Supersonic Boom',
    gamepadName: '' as string,
  });

  const resetRef = useRef<() => void>(() => {});

  useEffect(() => {
    let lastSpaceDown = 0;
    let spaceWasDown = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
      }
      if (
        e.code === 'KeyX' &&
        !e.repeat &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        setQuickMenuOpen((prev) => !prev);
      }
      if (e.code === 'Space' && !spaceWasDown) {
        spaceWasDown = true;
        const now = performance.now() / 1000;
        if (now - lastSpaceDown <= configRef.current.doubleTapWindow) {
          shipModeToggleSignalRef.current = true;
          lastSpaceDown = 0;
        } else {
          lastSpaceDown = now;
        }
      }
      keysRef.current[e.code] = true;
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceWasDown = false;
      }
      keysRef.current[e.code] = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    let prevPadJump = false;
    let lastPadJumpDown = 0;

    const sim = {
      worldX: 0,
      y: 120,
      vx: 0,
      vy: 0,
      facingDir: 1, // +1 right, -1 left
      pitchAngle: 0, // radians: 0 = dead level horizon, + = pitched up, - = pitched down
      fuel: 100,
      ignitionRemaining: 0,
      wasThrusting: false,
      wasSonic: false,
      shipFlightMode: false,
      hoverCharge: 0,
      wasCharging: false,
      isDrifting: false,
      driftIntensity: 0,
      preDriftSpeed: 0,
      boomOverrideActive: false,
      fov: 78,
      shakeX: 0,
      shakeY: 0,
    };

    const particles: Particle[] = [];
    const shockRings: ShockRing[] = [];

    const terrainHeight = (wx: number) => {
      return (
        Math.sin(wx * 0.0045) * 34 +
        Math.cos(wx * 0.011) * 18 +
        Math.sin(wx * 0.024) * 7 +
        58
      );
    };

    resetRef.current = () => {
      sim.vx = 0;
      sim.vy = 0;
      sim.y = terrainHeight(sim.worldX) + 12;
      sim.facingDir = 1;
      sim.pitchAngle = 0;
      sim.fuel = 100;
      sim.shipFlightMode = false;
      sim.hoverCharge = 0;
      sim.wasCharging = false;
      sim.isDrifting = false;
      sim.driftIntensity = 0;
      sim.preDriftSpeed = 0;
      sim.boomOverrideActive = false;
      sim.fov = 78;
      sim.wasSonic = false;
      particles.length = 0;
      shockRings.length = 0;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const step = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const cfg = configRef.current;
      const fuelCfg = getEffectiveFuelValues(cfg);
      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;

      const keys = keysRef.current;
      const groundY = terrainHeight(sim.worldX);
      const isGrounded = sim.y <= groundY + 1.5;

      // Poll Gamepad (if connected)
      let padName = '';
      let padStickX = 0;
      let padStickY = 0;
      let padThrottle = 0;
      let padBrake = 0;
      let padJump = false;
      let padBoost = false;

      if (typeof navigator !== 'undefined' && navigator.getGamepads) {
        const pads = navigator.getGamepads();
        const pad = pads[0] || pads[1] || pads[2] || pads[3];
        if (pad && pad.connected) {
          padName = pad.id.split('(')[0].trim();
          const deadzone = 0.16;
          padStickX = Math.abs(pad.axes[0] || 0) > deadzone ? pad.axes[0] : 0;
          const rawY = Math.abs(pad.axes[1] || 0) > deadzone ? pad.axes[1] : 0;
          padStickY = cfg.mirrorShipInvertY ? rawY : -rawY;
          padJump = Boolean(pad.buttons[0]?.pressed);
          padBoost = Boolean(pad.buttons[1]?.pressed || pad.buttons[10]?.pressed); // B / Circle / L3
          padBrake = pad.buttons[6]?.value ?? 0; // LT
          padThrottle = pad.buttons[7]?.value ?? 0; // RT

          if (padJump && !prevPadJump) {
            const tSec = now / 1000;
            if (tSec - lastPadJumpDown <= cfg.doubleTapWindow && !isGrounded) {
              sim.shipFlightMode = !sim.shipFlightMode;
              if (sim.shipFlightMode) {
                sim.vy *= 0.15; // Smoothly arrest vertical velocity into hover
              }
              lastPadJumpDown = 0;
            } else {
              lastPadJumpDown = tSec;
            }
          }
          prevPadJump = padJump;
        }
      }

      // Handle Double-Tap Toggle signal
      if (shipModeToggleSignalRef.current) {
        shipModeToggleSignalRef.current = false;
        if (!sim.shipFlightMode) {
          if (isGrounded) {
            sim.y = groundY + 38;
          }
          sim.vy = 0; // Enter steady hover immediately
          sim.pitchAngle = 0; // Level horizon
          sim.shipFlightMode = true;
        } else {
          sim.shipFlightMode = false;
        }
      }

      // Disengage automatically if landed at low speed
      if (
        zoneModeRef.current === 'atmosphere' &&
        isGrounded &&
        sim.shipFlightMode &&
        sim.vy <= 0 &&
        Math.hypot(sim.vx, sim.vy) < 4
      ) {
        sim.shipFlightMode = false;
      }

      const playerScreenX = width * 0.28;
      const playerScreenY = height - sim.y;

      let isThrusting = false;
      let isBoosting = false;
      let launchedFromHover = false;
      let launchedPowerScale = 0;

      if (!sim.shipFlightMode) {
        // =========================================================================
        // MODE A: NORMAL IN-GAME JETPACK (Acts just like vanilla until double-tap)
        // =========================================================================
        let moveX = padStickX;
        if (keys['KeyD'] || keys['ArrowRight']) moveX += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) moveX -= 1;
        moveX = Math.max(-1, Math.min(1, moveX));

        let jumpHeld = keys['Space'] || padJump;
        if (pointerRef.current.active) {
          const dx = pointerRef.current.x - playerScreenX;
          const dy = playerScreenY - pointerRef.current.y;
          moveX = Math.max(-1, Math.min(1, dx / 120));
          if (dy > 12) jumpHeld = true;
        }

        if (Math.abs(moveX) > 0.1) sim.facingDir = Math.sign(moveX);

        const canThrust = sim.fuel > 1 || cfg.fuelMode === 'infinite';
        isThrusting = jumpHeld && canThrust;

        const baseHorizSpeed = cfg.normalJetpackUntilToggle ? 8.5 : cfg.maxCruiseSpeed;
        const baseHorizForce = cfg.normalJetpackUntilToggle ? 24 : cfg.forwardThrust;
        const baseUpForce = cfg.normalJetpackUntilToggle ? 34 : cfg.verticalLift;
        const baseMaxUp = cfg.normalJetpackUntilToggle ? 26 : cfg.maxVerticalSpeed;
        const baseBrake = cfg.normalJetpackUntilToggle ? 2.4 : cfg.airBrake;

        if (isThrusting) {
          sim.vx += moveX * baseHorizForce * dt;
          sim.vy += baseUpForce * dt;
          if (cfg.fuelMode !== 'infinite') {
            sim.fuel = Math.max(0, sim.fuel - 18 * dt);
          } else {
            sim.fuel = 100;
          }
        } else {
          if (Math.abs(moveX) > 0.1 && isGrounded) {
            sim.vx += moveX * 20 * dt;
          } else {
            sim.vx *= Math.max(0, 1 - baseBrake * 0.7 * dt);
          }
          sim.vy -= 26 * dt; // Normal gravity
          const rate = isGrounded ? fuelCfg.fillRate * 28 : fuelCfg.fillRateMidair * 12;
          sim.fuel = Math.min(100, sim.fuel + rate * dt);
        }

        sim.vx = Math.max(-baseHorizSpeed, Math.min(baseHorizSpeed, sim.vx));
        sim.vy = Math.max(-38, Math.min(baseMaxUp, sim.vy));
        sim.pitchAngle = 0;
        sim.isDrifting = false;
        sim.driftIntensity = 0;
        sim.preDriftSpeed = 0;
        sim.hoverCharge = 0;
        sim.wasCharging = false;
      } else {
        // =========================================================================
        // MODE B: HOVER + SHIP-SCALE VECTOR FLIGHT (After Double-Tap Toggle)
        // Accelerating moves purely along 3D facing vector — zero constant rising!
        // =========================================================================
        // Pitch steering (matches user's Ship Control style: Tethered cursor or Pitch Stick/W-S)
        let pitchDelta = padStickY * 2.1;
        if (keys['KeyW'] || keys['ArrowUp']) pitchDelta += cfg.mirrorShipInvertY ? -2.1 : 2.1;
        if (keys['KeyS'] || keys['ArrowDown']) pitchDelta += cfg.mirrorShipInvertY ? 2.1 : -2.1;

        if (keys['KeyA'] || keys['ArrowLeft']) sim.facingDir = -1;
        if (keys['KeyD'] || keys['ArrowRight']) sim.facingDir = 1;
        if (Math.abs(padStickX) > 0.35) sim.facingDir = Math.sign(padStickX);

        if (cfg.shipControlStyle === 'tethered' && pointerRef.current.hovering) {
          // Tethered ship control: face toward pointer reticle smoothly
          const dx = pointerRef.current.x - playerScreenX;
          const dy = playerScreenY - pointerRef.current.y;
          if (Math.abs(dx) > 18) sim.facingDir = Math.sign(dx);
          const desiredPitch = Math.atan2(dy, Math.max(24, Math.abs(dx)));
          const clampedPitch = Math.max(-1.15, Math.min(1.15, desiredPitch));
          sim.pitchAngle += (clampedPitch - sim.pitchAngle) * Math.min(1, 9 * dt);
        } else {
          sim.pitchAngle = Math.max(-1.2, Math.min(1.2, sim.pitchAngle + pitchDelta * dt));
        }

        // Accelerator / Brake inputs (Shift / E / Right Trigger / Pointer Press)
        const shipBoostHeld = Boolean(
          keys['ShiftLeft'] ||
            keys['ShiftRight'] ||
            keys['KeyB'] ||
            padBoost ||
            boostButtonHeldRef.current,
        );

        const accelHeld =
          shipBoostHeld ||
          keys['KeyE'] ||
          keys['KeyW'] ||
          padThrottle > 0.1 ||
          pointerRef.current.active ||
          (keys['Space'] && !keys['KeyC']);
        const brakeHeld = keys['KeyQ'] || keys['KeyC'] || padBrake > 0.15;

        const throttle = accelHeld ? (padThrottle > 0.1 ? padThrottle : 1.0) : 0;
        const canThrust = sim.fuel > 1 || cfg.fuelMode === 'infinite';
        isBoosting = shipBoostHeld && canThrust && !brakeHeld;

        // Vertical ship thrusters (optional pure vertical up/down strafe)
        const strafeUp = keys['KeyR'] ? 1 : 0;
        const strafeDown = keys['KeyF'] ? 1 : 0;

        // Connected Straight-Line Boom Charge <-> Angular-Deviation Handbrake Drift:
        // Hold Brake + Accelerator (C/Q + Shift/E or LT + RT):
        // - In hover: charges a Sonic Boom launch straight from hover
        // - Moving straight (within driftAngleToleranceDeg): charges Boom with minimal slowdown
        // - Deviating off-path (up/down/left/right): ramps driftIntensity smoothly like a handbrake
        const chargeInputHeld =
          cfg.hoverChargeEnabled &&
          canThrust &&
          ((brakeHeld && accelHeld) || chargeButtonHeldRef.current);

        if (chargeInputHeld) {
          const curSpd = Math.hypot(sim.vx, sim.vy);
          if (!sim.wasCharging) {
            sim.preDriftSpeed = curSpd;
            sim.driftIntensity = 0;
            sim.isDrifting = false;
          }

          let chargeRateBoost = 1.0;
          if (curSpd <= 3.5 && sim.driftIntensity < 0.05) {
            // Stationary hover charge: lock smoothly in hover
            const lockFactor = Math.max(0, 1 - 10 * dt);
            sim.vx *= lockFactor;
            sim.vy *= lockFactor;
            sim.isDrifting = false;
            sim.driftIntensity = 0;
          } else {
            const dirX = sim.facingDir * Math.cos(sim.pitchAngle);
            const dirY = Math.sin(sim.pitchAngle);
            const curDirX = curSpd > 0.001 ? sim.vx / curSpd : dirX;
            const curDirY = curSpd > 0.001 ? sim.vy / curSpd : dirY;
            const dot = Math.max(-1, Math.min(1, curDirX * dirX + curDirY * dirY));
            const angleDeg = (Math.acos(dot) * 180) / Math.PI;
            const tolDeg = Math.max(2, cfg.driftAngleToleranceDeg);
            const fullDriftDeg = Math.max(tolDeg + 20, 55);
            const targetDrift = Math.max(
              0,
              Math.min(1, (angleDeg - tolDeg) / (fullDriftDeg - tolDeg)),
            );
            sim.driftIntensity +=
              (targetDrift - sim.driftIntensity) *
              Math.min(1, (targetDrift > sim.driftIntensity ? 10 : 4.5) * dt);

            const d = sim.driftIntensity;
            sim.isDrifting = d > 0.08;

            // Connect drag & grip continuously: straight charge keeps speed; higher deviation acts like a handbrake
            const maxHandbrakeBleed = Math.min(2.1, Math.max(0.65, cfg.airBrake * 0.26));
            const bleedRate = 0.12 + d * (maxHandbrakeBleed - 0.12);
            const minGlideFloor = d > 0.25 ? 8 : Math.min(curSpd, Math.max(8, sim.preDriftSpeed * 0.72));
            const glideSpd = Math.max(minGlideFloor, curSpd * Math.max(0, 1 - bleedRate * dt));

            const steerBlend = Math.min(1, (4.0 - 2.85 * d) * dt);
            const bx = curDirX + (dirX - curDirX) * steerBlend;
            const by = curDirY + (dirY - curDirY) * steerBlend;
            const bLen = Math.max(0.001, Math.hypot(bx, by));
            sim.vx = (bx / bLen) * glideSpd;
            sim.vy = (by / bLen) * glideSpd;
            chargeRateBoost = 1 + d * 0.45;
          }

          sim.hoverCharge = Math.min(
            1,
            sim.hoverCharge + (dt / Math.max(0.2, cfg.hoverChargeTime)) * chargeRateBoost,
          );
          sim.wasCharging = true;
        } else {
          if (sim.wasCharging) {
            const wasDrifting = sim.isDrifting;
            const savedPreDriftSpeed = sim.preDriftSpeed;
            sim.wasCharging = false;
            sim.isDrifting = false;
            sim.driftIntensity = 0;
            sim.preDriftSpeed = 0;

            const minTriggerCharge = 0.08;
            if (sim.hoverCharge >= minTriggerCharge && canThrust) {
              const inSpace = zoneModeRef.current !== 'atmosphere';
              const curSpd = Math.hypot(sim.vx, sim.vy);
              const baseLaunch = cfg.sonicBoomEnabled
                ? Math.max(cfg.hoverChargeLaunchSpeed, cfg.sonicBoomThreshold + 6)
                : cfg.hoverChargeLaunchSpeed;
              const modeLaunch =
                inSpace && cfg.interplanetarySupersonic
                  ? cfg.zeroGFreighterClamp
                    ? Math.min(36, baseLaunch)
                    : Math.max(baseLaunch, Math.min(cfg.interplanetaryMaxSpeed * 0.45, baseLaunch * 4))
                  : baseLaunch;
              const maxModeCap =
                inSpace && cfg.interplanetarySupersonic
                  ? cfg.zeroGFreighterClamp
                    ? 36
                    : cfg.interplanetaryMaxSpeed
                  : Math.max(cfg.rocketBootsMaxSpeed * 1.45, baseLaunch * 1.5);
              // Partial releases still trigger a scaled-down boom proportional to charge level
              const powerScale = sim.hoverCharge >= 0.96 ? 1.0 : Math.min(1, sim.hoverCharge);
              const recoverySpeed = wasDrifting
                ? Math.max(
                    modeLaunch * powerScale,
                    savedPreDriftSpeed * (0.55 + 0.55 * powerScale),
                    curSpd + baseLaunch * 0.6 * powerScale,
                  )
                : Math.max(modeLaunch * powerScale, curSpd + baseLaunch * 0.65 * powerScale);
              const launchSpeed = Math.min(maxModeCap, recoverySpeed);

              const dirX = sim.facingDir * Math.cos(sim.pitchAngle);
              const dirY = Math.sin(sim.pitchAngle);
              sim.vx = dirX * launchSpeed;
              sim.vy = dirY * launchSpeed;
              launchedFromHover = true;
              launchedPowerScale = powerScale;
              isThrusting = true;

              shockRings.push({
                x: playerScreenX,
                y: height - sim.y,
                radius: 7 + 7 * powerScale,
                alpha: 0.45 + 0.55 * powerScale,
              });

              if (cfg.fuelMode !== 'infinite') {
                sim.fuel = Math.max(0, sim.fuel - (3 + 11 * powerScale));
              }
            }
            sim.hoverCharge = 0;
          }

          if (!launchedFromHover) {
            if (brakeHeld) {
              // Air brake cleanly back to stationary mid-air hover
              const brakePower = zoneModeRef.current !== 'atmosphere' ? cfg.spacewalkBrake : cfg.airBrake;
              const factor = Math.max(0, 1 - brakePower * 1.1 * dt);
              sim.vx *= factor;
              sim.vy *= factor;
            } else if ((throttle > 0 || isBoosting) && canThrust) {
              isThrusting = true;
              // Pure facing-vector propulsion! (No constant upward altitude lift!)
              // Ship Boost (B / Circle / Shift) uncaps speed limiter and pushes past sound barrier anywhere!
              const inSpace = zoneModeRef.current !== 'atmosphere';
              let maxModeSpeed = cfg.rocketBootsMaxSpeed;
              let accelRate = cfg.rocketBootsImpulse * 0.72;

              if (inSpace && cfg.interplanetarySupersonic) {
                if (cfg.zeroGFreighterClamp) {
                  maxModeSpeed = 36;
                  accelRate = isBoosting ? 65 : 45;
                } else {
                  maxModeSpeed = cfg.interplanetaryMaxSpeed;
                  accelRate = isBoosting ? cfg.interplanetaryThrust * 1.35 : cfg.interplanetaryThrust * 0.95;
                }
              } else if (isBoosting) {
                // Boost anywhere in atmosphere: punch through sonic boom threshold into hypersonic speeds
                maxModeSpeed = Math.max(cfg.rocketBootsMaxSpeed, cfg.sonicBoomThreshold + 28);
                // When high atmospheric speed is chosen (up to 2,500+ u/s), boost acceleration scales proportionally
                accelRate = Math.max(cfg.rocketBootsImpulse * 1.75, cfg.rocketBootsMaxSpeed * 0.9);
              } else {
                maxModeSpeed = cfg.rocketBootsMaxSpeed;
                accelRate = Math.max(cfg.rocketBootsImpulse * 0.72, cfg.rocketBootsMaxSpeed * 0.45);
              }

              const dirX = sim.facingDir * Math.cos(sim.pitchAngle);
              const dirY = Math.sin(sim.pitchAngle);
              const targetVx = dirX * maxModeSpeed * (isBoosting ? 1.0 : throttle);
              const targetVy = dirY * maxModeSpeed * (isBoosting ? 1.0 : throttle);

              const accelStep = accelRate * dt;
              const dvx = targetVx - sim.vx;
              const dvy = targetVy - sim.vy;
              const dist = Math.hypot(dvx, dvy);
              if (dist <= accelStep) {
                sim.vx = targetVx;
                sim.vy = targetVy;
              } else {
                sim.vx += (dvx / dist) * accelStep;
                sim.vy += (dvy / dist) * accelStep;
              }

              if (cfg.fuelMode !== 'infinite') {
                const drainMultiplier = isBoosting ? 1.6 : 1.0;
                sim.fuel = Math.max(0, sim.fuel - (6 + fuelCfg.drainHorizontal * 10) * drainMultiplier * dt);
              } else {
                sim.fuel = 100;
              }
            } else {
              // Steady Zero-Drift HOVER: damp both horizontal & vertical velocity cleanly to 0
              const hoverBrake = Math.max(0, 1 - cfg.airBrake * 0.75 * dt);
              sim.vx *= hoverBrake;
              sim.vy *= Math.max(0, 1 - 6.5 * dt);
              // Optional hover drift down if configured > 0
              if (cfg.hoverDamping > 0.6) {
                sim.vy -= cfg.hoverDamping * 0.35 * dt;
              }
              if (cfg.fuelMode === 'infinite') {
                sim.fuel = 100;
              } else {
                sim.fuel = Math.min(100, sim.fuel + fuelCfg.fillRateMidair * 16 * dt);
              }
            }
          }
        }

        if (strafeUp || strafeDown) {
          sim.vy += (strafeUp - strafeDown) * cfg.verticalLift * dt;
        }
      }

      // Sonic Boom Safety Override: firing a boom or holding supersonic boost overrides hangar/entry clamps
      const curFlightSpeed = Math.hypot(sim.vx, sim.vy);
      const anyBrakeInput = keys['KeyQ'] || keys['KeyC'] || padBrake > 0.15;
      const anyAccelInput =
        keys['ShiftLeft'] ||
        keys['ShiftRight'] ||
        keys['KeyB'] ||
        keys['KeyE'] ||
        keys['KeyW'] ||
        padThrottle > 0.1 ||
        padBoost ||
        boostButtonHeldRef.current ||
        pointerRef.current.active ||
        (keys['Space'] && !keys['KeyC']);
      const pureBrakeOnly =
        anyBrakeInput &&
        !(cfg.hoverChargeEnabled && anyAccelInput) &&
        !chargeButtonHeldRef.current;
      if (!cfg.sonicOverrideSafetyLimits || pureBrakeOnly) {
        sim.boomOverrideActive = false;
      } else if (
        launchedFromHover ||
        (sim.shipFlightMode && isBoosting) ||
        (sim.shipFlightMode && cfg.sonicBoomEnabled && curFlightSpeed >= cfg.sonicBoomThreshold)
      ) {
        sim.boomOverrideActive = true;
      } else if (!isThrusting && curFlightSpeed < cfg.hangarMaxApproachSpeed) {
        sim.boomOverrideActive = false;
      }

      // Space Station / Freighter Hangar Proximity Safety Corridor
      const hangarGateX = 480;
      const hangarDeckEndX = 940;
      let hangarStatus: 'Clear' | 'Safe Approach' | 'Hangar Deck' | 'Boom Override' = 'Clear';

      if (zoneModeRef.current === 'hangar') {
        const distToGate = hangarGateX - sim.worldX;
        const insideHangar = sim.worldX >= hangarGateX;

        if (sim.boomOverrideActive) {
          hangarStatus = 'Boom Override';
          if (sim.worldX > hangarDeckEndX) {
            // High-speed bulkhead ricochet when booming straight into hangar wall
            sim.worldX = hangarDeckEndX;
            if (Math.abs(sim.vx) > 25) {
              shockRings.push({
                x: playerScreenX,
                y: height - sim.y,
                radius: 10,
                alpha: 0.95,
              });
              sim.vx = -Math.abs(sim.vx) * 0.35;
            } else if (sim.vx > 0) {
              sim.vx = 0;
            }
          }
        } else if (insideHangar) {
          hangarStatus = 'Hangar Deck';
          if (cfg.stationFreighterSafeEntry) {
            const deckCap = Math.min(cfg.hangarMaxApproachSpeed, 14);
            const curSpd = Math.hypot(sim.vx, sim.vy);
            if (curSpd > deckCap) {
              const damp = deckCap / curSpd;
              sim.vx *= damp + (1 - damp) * Math.max(0, 1 - 10 * dt);
              sim.vy *= damp + (1 - damp) * Math.max(0, 1 - 10 * dt);
            }
            if (cfg.autoDisengageInsideHangar && sim.shipFlightMode && sim.y <= 92) {
              sim.shipFlightMode = false;
              sim.hoverCharge = 0;
            }
          }
          if (sim.worldX > hangarDeckEndX) {
            sim.worldX = hangarDeckEndX;
            if (sim.vx > 0) sim.vx = 0;
          }
        } else if (distToGate <= 340 && cfg.stationFreighterSafeEntry) {
          hangarStatus = 'Safe Approach';
          const corridorCap = cfg.hangarMaxApproachSpeed;
          const curSpd = Math.hypot(sim.vx, sim.vy);
          if (curSpd > corridorCap) {
            const targetSpd = curSpd + (corridorCap - curSpd) * Math.min(1, 7.5 * dt);
            const ratio = targetSpd / Math.max(0.001, curSpd);
            sim.vx *= ratio;
            sim.vy *= ratio;
          }
        }
      }

      // Integrate position (dynamically scales pixel step at hypersonic speeds for smooth visual tracking)
      const pxPerUnit =
        zoneModeRef.current !== 'atmosphere'
          ? 1.8
          : cfg.rocketBootsMaxSpeed > 180
            ? Math.max(1.1, 7.5 * (120 / cfg.rocketBootsMaxSpeed))
            : 7.5;
      sim.worldX += sim.vx * pxPerUnit * dt;
      sim.y += sim.vy * pxPerUnit * 0.55 * dt;

      const newGroundY =
        zoneModeRef.current === 'hangar'
          ? sim.worldX >= hangarGateX
            ? 56
            : 24
          : zoneModeRef.current === 'space'
            ? 24
            : terrainHeight(sim.worldX);
      if (sim.y < newGroundY) {
        sim.y = newGroundY;
        if (sim.vy < 0) sim.vy = 0;
      }
      if (sim.y > height - 42) {
        sim.y = height - 42;
        if (sim.vy > 0) sim.vy = 0;
      }

      const speed = Math.hypot(sim.vx, sim.vy);
      const isSonic = cfg.sonicBoomEnabled && speed >= cfg.sonicBoomThreshold;
      const isTransonic =
        cfg.sonicBoomEnabled && speed >= cfg.sonicBoomThreshold * 0.72 && !isSonic;

      if (isSonic && !sim.wasSonic) {
        shockRings.push({
          x: playerScreenX,
          y: height - sim.y,
          radius: 10,
          alpha: 0.95,
        });
      }
      sim.wasSonic = isSonic;

      const targetFov = isSonic
        ? Math.min(115, 78 + cfg.sonicFovBoost)
        : 78 + (speed / Math.max(1, cfg.rocketBootsMaxSpeed)) * (cfg.sonicFovBoost * 0.45);
      sim.fov += (targetFov - sim.fov) * Math.min(1, cfg.cameraSpringSpeed * 0.65 * dt);

      const shakeMag = isThrusting
        ? isSonic
          ? cfg.cameraShakeStrength * 4.5
          : cfg.cameraShakeStrength * 1.1
        : sim.hoverCharge > 0.05
          ? cfg.cameraShakeStrength * (0.4 + sim.hoverCharge * 1.8)
          : 0;
      sim.shakeX = (Math.random() - 0.5) * shakeMag;
      sim.shakeY = (Math.random() - 0.5) * shakeMag;

      const playerX = width * 0.28;
      const playerY = height - sim.y;

      // Exhaust, drift slipstream & hover-charge spool particles along opposite of facing/velocity vector
      if (isThrusting || sim.shipFlightMode) {
        const emitCount = launchedFromHover
          ? Math.max(4, Math.round(4 + 10 * launchedPowerScale))
          : sim.isDrifting
            ? Math.max(2, Math.round(1 + 3 * sim.driftIntensity))
            : isThrusting
              ? isSonic
                ? 3
                : 2
              : sim.hoverCharge > 0.05
                ? 2
                : 1;
        for (let i = 0; i < emitCount; i++) {
          if (sim.isDrifting && !launchedFromHover) {
            particles.push({
              x: playerX + (Math.random() - 0.5) * 14,
              y: playerY + (Math.random() - 0.5) * 14,
              vx: -sim.vx * 2.8 + (Math.random() - 0.5) * 45,
              vy: sim.vy * 1.8 + (Math.random() - 0.5) * 45,
              life: 0,
              maxLife: 0.28,
              sonic: sim.hoverCharge >= 0.35,
            });
          } else if (sim.hoverCharge > 0.05 && !launchedFromHover) {
            const angle = Math.random() * Math.PI * 2;
            const spawnR = 30;
            particles.push({
              x: playerX + Math.cos(angle) * spawnR,
              y: playerY + Math.sin(angle) * spawnR,
              vx: -Math.cos(angle) * 90,
              vy: -Math.sin(angle) * 90,
              life: 0,
              maxLife: 0.26,
              sonic: sim.hoverCharge >= 0.96,
            });
          } else {
            const backX = sim.shipFlightMode ? -sim.facingDir * Math.cos(sim.pitchAngle) : 0;
            const backY = sim.shipFlightMode ? Math.sin(sim.pitchAngle) : 1;
            particles.push({
              x: playerX + backX * 12,
              y: playerY + backY * 12 + (Math.random() - 0.5) * 5,
              vx: backX * (isThrusting ? 160 : 45) - sim.vx * 2.2 + (Math.random() - 0.5) * 24,
              vy: backY * (isThrusting ? 140 : 45) + sim.vy * 1.5 + (Math.random() - 0.5) * 24,
              life: 0,
              maxLife: isThrusting ? 0.35 : 0.18,
              sonic: isSonic || launchedFromHover,
            });
          }
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life >= p.maxLife) particles.splice(i, 1);
      }

      for (let i = shockRings.length - 1; i >= 0; i--) {
        const r = shockRings[i];
        r.radius += 340 * dt;
        r.alpha -= 1.8 * dt;
        if (r.alpha <= 0) shockRings.splice(i, 1);
      }

      ctx.save();
      ctx.translate(sim.shakeX, sim.shakeY);

      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, '#07090E');
      bg.addColorStop(0.68, '#0D1321');
      bg.addColorStop(1, '#111827');
      ctx.fillStyle = bg;
      ctx.fillRect(-10, -10, width + 20, height + 20);

      const gridSize = 48;
      const gridOffset = -(sim.worldX % gridSize);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = gridOffset; gx < width; gx += gridSize) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
      }
      for (let gy = 0; gy < height; gy += gridSize) {
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
      }
      ctx.stroke();

      if (isSonic || isTransonic) {
        ctx.strokeStyle =
          speed > 600
            ? 'rgba(251, 191, 36, 0.45)'
            : isSonic
              ? 'rgba(245, 158, 11, 0.28)'
              : 'rgba(6, 182, 212, 0.16)';
        ctx.lineWidth = speed > 600 ? 2 : isSonic ? 1.5 : 1;
        const lineCount = speed > 600 ? 30 : isSonic ? 18 : 8;
        for (let i = 0; i < lineCount; i++) {
          const ly = ((i * 73 + Math.floor(now * 0.35)) % (height - 60)) + 20;
          const lx = (((i * 197 - sim.worldX * 1.4) % width) + width) % width;
          const len = speed > 600 ? 130 : isSonic ? 75 : 38;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + len, ly);
          ctx.stroke();
        }
      }

      if (zoneModeRef.current !== 'atmosphere') {
        // Starfield + neighboring planet / Space Station Hangar Bay
        ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
        for (let i = 0; i < 42; i++) {
          const sx = (((i * 137 - sim.worldX * (0.3 + (i % 4) * 0.15)) % width) + width) % width;
          const sy = (i * 89) % (height - 24) + 12;
          ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
        }

        if (zoneModeRef.current === 'space') {
          const planetX = width * 0.84;
          const planetY = height * 0.38;
          const pGrad = ctx.createRadialGradient(planetX - 24, planetY - 24, 10, planetX, planetY, 72);
          pGrad.addColorStop(0, '#38BDF8');
          pGrad.addColorStop(0.65, '#0F4C81');
          pGrad.addColorStop(1, '#07090E');
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.arc(planetX, planetY, 68, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Space Station / Freighter Hangar Bay & Glowing Blue Tractor Entry Gate
          const gateScreenX = playerX + (hangarGateX - sim.worldX);
          const deckEndScreenX = playerX + (hangarDeckEndX - sim.worldX);
          const ceilingY = height - 210;
          const deckY = height - 56;

          // Hangar Hull & Interior Deck
          ctx.fillStyle = '#0F172A';
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2;
          ctx.fillRect(gateScreenX, ceilingY - 26, deckEndScreenX - gateScreenX + 40, 26);
          ctx.strokeRect(gateScreenX, ceilingY - 26, deckEndScreenX - gateScreenX + 40, 26);

          ctx.fillStyle = '#111827';
          ctx.fillRect(gateScreenX, ceilingY, deckEndScreenX - gateScreenX, deckY - ceilingY);

          // Landing Deck Floor + Ship Pads (bypassed — never captures player)
          ctx.fillStyle = '#1E293B';
          ctx.fillRect(gateScreenX, deckY, deckEndScreenX - gateScreenX + 40, 56);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(gateScreenX, deckY);
          ctx.lineTo(deckEndScreenX, deckY);
          ctx.stroke();

          // Visual Ship Landing Pads on Deck (purely decorative; bypassed on entry)
          for (const padOffset of [140, 290]) {
            const px = gateScreenX + padOffset;
            ctx.fillStyle = '#334155';
            ctx.fillRect(px - 28, deckY - 3, 56, 3);
            ctx.fillStyle = '#64748B';
            ctx.font = '500 9px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(
              cfg.bypassShipPadDocking ? 'PAD (BYPASSED)' : 'SHIP PAD',
              px,
              deckY + 14,
            );
          }

          // Glowing Hangar Entrance Shield Corridor
          ctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
          ctx.fillRect(gateScreenX - 6, ceilingY, 12, deckY - ceilingY);
          ctx.strokeStyle = cfg.stationFreighterSafeEntry ? '#22D3EE' : '#F59E0B';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(gateScreenX, ceilingY);
          ctx.lineTo(gateScreenX, deckY);
          ctx.stroke();

          ctx.fillStyle = '#94A3B8';
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText('STATION / FREIGHTER HANGAR', gateScreenX + 12, ceilingY - 9);
        }
      } else {
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += 12) {
          const wx = sim.worldX * 0.35 + x;
          const mh = Math.sin(wx * 0.003) * 42 + Math.cos(wx * 0.008) * 20 + 125;
          ctx.lineTo(x, height - mh);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#131C2E';
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += 6) {
          const wx = sim.worldX + (x - playerX);
          const th = terrainHeight(wx);
          ctx.lineTo(x, height - th);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      for (const p of particles) {
        const alpha = 1 - p.life / p.maxLife;
        ctx.fillStyle = p.sonic
          ? `rgba(245, 158, 11, ${alpha * 0.85})`
          : `rgba(6, 182, 212, ${alpha * 0.85})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.sonic ? 3.5 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const r of shockRings) {
        ctx.strokeStyle = `rgba(251, 191, 36, ${r.alpha})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, r.radius * 0.55, r.radius, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw Facing Aim Vector Indicator in Ship-Flight Mode
      if (sim.shipFlightMode) {
        const aimX = playerX + sim.facingDir * Math.cos(sim.pitchAngle) * 58;
        const aimY = playerY - Math.sin(sim.pitchAngle) * 58;
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(playerX, playerY);
        ctx.lineTo(aimX, aimY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(aimX, aimY, 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Drift / Hover Thrust Charge Ring
      if (sim.hoverCharge > 0.02) {
        const fullCharge = sim.hoverCharge >= 0.96;
        const scaledActive = sim.hoverCharge >= 0.08;
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.8)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(playerX, playerY, 28, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = fullCharge ? '#F59E0B' : scaledActive ? '#22D3EE' : '#64748B';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(playerX, playerY, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sim.hoverCharge);
        ctx.stroke();

        ctx.fillStyle = fullCharge ? '#FBBF24' : '#67E8F9';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        const pct = Math.round(sim.hoverCharge * 100);
        const driftPct = Math.round(sim.driftIntensity * 100);
        const ringLabel = sim.isDrifting
          ? fullCharge
            ? `MAX DRIFT BOOM`
            : `DRIFT ${driftPct}% · BOOM ${pct}%`
          : speed > 3.5
            ? fullCharge
              ? 'FULL SONIC BOOM'
              : `CHARGE BOOM ${pct}%`
            : fullCharge
              ? 'FULL SONIC BOOM'
              : `BOOM ${pct}%`;
        ctx.fillText(ringLabel, playerX, playerY - 36);
      }

      if (isSonic) {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(playerX + sim.facingDir * 18, playerY);
        ctx.lineTo(playerX - sim.facingDir * 34, playerY - 26);
        ctx.moveTo(playerX + sim.facingDir * 18, playerY);
        ctx.lineTo(playerX - sim.facingDir * 34, playerY + 26);
        ctx.stroke();
      }

      // Render Character Pose: Upright Hover vs 5-deg Nearly-Parallel Active Flight (with progressive Drift Flare)
      ctx.save();
      ctx.translate(playerX, playerY);
      ctx.scale(sim.facingDir, 1);

      let renderTilt = 0;
      if (sim.shipFlightMode) {
        if (speed < 3.5) {
          // Hovering upright cleanly
          renderTilt = 0.08;
        } else {
          // Active flight: pitched at activeFlightGroundPitchDeg (default 5° above ground = 85° forward lean)
          const groundPitchRad = (cfg.activeFlightGroundPitchDeg * Math.PI) / 180;
          const driftFlare = sim.isDrifting ? -0.34 * sim.driftIntensity : 0;
          renderTilt = Math.PI * 0.5 - groundPitchRad - sim.pitchAngle + driftFlare;
        }
      }

      ctx.rotate(renderTilt);

      const accentColor = isSonic ? '#F59E0B' : '#22D3EE';

      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-5, -10, 10, 18, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(0, -14, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accentColor;
      ctx.fillRect(1, -16, 4, 3);

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (sim.shipFlightMode && speed >= 3.5 && cfg.flightPose === 'superman') {
        ctx.moveTo(2, -7);
        ctx.lineTo(14, -18);
      } else if (sim.shipFlightMode && cfg.flightPose === 'iron-man') {
        ctx.moveTo(-2, -6);
        ctx.lineTo(-11, 6);
        if (isThrusting || sim.shipFlightMode) {
          ctx.fillStyle = accentColor;
          ctx.fillRect(-13, 5, 4, 4);
        }
      } else {
        ctx.moveTo(0, -6);
        ctx.lineTo(2, 4);
      }
      ctx.stroke();

      if (isThrusting || sim.shipFlightMode) {
        ctx.fillStyle = accentColor;
        ctx.beginPath();
        ctx.arc(-2, 10, isSonic ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      ctx.restore();

      hudTimer += dt;
      if (hudTimer >= 0.065) {
        hudTimer = 0;
        setTelemetry({
          speed: Number(speed.toFixed(1)),
          altitude: Math.max(0, Number(((sim.y - newGroundY) / 4).toFixed(1))),
          pitchDeg: Math.round((sim.pitchAngle * 180) / Math.PI),
          fuel: Math.round(sim.fuel),
          fov: Math.round(sim.fov),
          hoverCharge: Math.round(sim.hoverCharge * 100),
          isDrifting: sim.isDrifting,
          driftIntensity: Math.round(sim.driftIntensity * 100),
          hangarStatus,
          flightMode: sim.shipFlightMode ? 'Hover / Ship Flight' : 'Normal Jetpack',
          sonicState: isSonic ? 'Supersonic Boom' : isTransonic ? 'Transonic' : 'Subsonic',
          gamepadName: padName,
        });
      }

      animId = requestAnimationFrame(step);
    };

    animId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
    };
  }, []);

  const handlePointer = (
    e: React.PointerEvent<HTMLCanvasElement>,
    active: boolean,
    hovering: boolean,
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current = {
      active,
      hovering,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  return (
    <div className="relative flex flex-col border border-slate-800 bg-[#0B0F19] rounded-md overflow-hidden">
      {/* Top Viewport Telemetry Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-2.5 border-b border-slate-800 bg-[#0F1420]">
        <div className="flex flex-wrap items-center gap-5 text-xs">
          <div>
            <span className="text-slate-400 mr-1.5">State</span>
            <span
              className={`font-mono font-semibold ${
                telemetry.flightMode === 'Hover / Ship Flight' ? 'text-cyan-300' : 'text-slate-200'
              }`}
            >
              {telemetry.flightMode}
            </span>
          </div>
          <div>
            <span className="text-slate-400 mr-1.5">Airspeed</span>
            <span className="font-mono font-semibold text-slate-100">
              {telemetry.speed.toFixed(1)} u/s
            </span>
          </div>
          <div>
            <span className="text-slate-400 mr-1.5">Pitch</span>
            <span className="font-mono font-semibold text-slate-100">
              {telemetry.pitchDeg > 0 ? `+${telemetry.pitchDeg}°` : `${telemetry.pitchDeg}°`}
            </span>
          </div>
          <div>
            <span className="text-slate-400 mr-1.5">Altitude</span>
            <span className="font-mono font-semibold text-slate-100">
              {telemetry.altitude.toFixed(1)} m
            </span>
          </div>
          <div>
            <span className="text-slate-400 mr-1.5">Fuel</span>
            <span className="font-mono font-semibold text-cyan-400 tabular-nums">
              {config.fuelMode === 'infinite' ? '∞' : `${telemetry.fuel}%`}
            </span>
          </div>
          {telemetry.hoverCharge > 0 && (
            <div>
              <span className="text-slate-400 mr-1.5">
                {telemetry.isDrifting ? `Drift (${telemetry.driftIntensity}%)` : 'Boom Spool'}
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  telemetry.hoverCharge >= 96 ? 'text-amber-400' : 'text-cyan-300'
                }`}
              >
                {telemetry.hoverCharge}%
              </span>
            </div>
          )}
          {zoneMode === 'hangar' && (
            <span
              className={`font-mono font-semibold ${
                telemetry.hangarStatus === 'Boom Override'
                  ? 'text-amber-400'
                  : telemetry.hangarStatus === 'Hangar Deck'
                    ? 'text-cyan-300'
                    : telemetry.hangarStatus === 'Safe Approach'
                      ? 'text-amber-300'
                      : 'text-slate-400'
              }`}
            >
              {telemetry.hangarStatus === 'Boom Override'
                ? 'BOOM OVERRIDE (No Limit)'
                : telemetry.hangarStatus === 'Hangar Deck'
                  ? config.bypassShipPadDocking
                    ? 'Free Deck (No Pad Spin)'
                    : 'Hangar Deck (Safe)'
                  : telemetry.hangarStatus === 'Safe Approach'
                    ? 'Corridor Auto-Brake'
                    : 'Dock Approach'}
            </span>
          )}
          <span
            className={
              telemetry.sonicState === 'Supersonic Boom'
                ? 'text-amber-400 font-mono font-semibold'
                : telemetry.sonicState === 'Transonic'
                  ? 'text-cyan-300 font-mono font-medium'
                  : 'text-slate-400 font-mono'
            }
          >
            {telemetry.sonicState === 'Supersonic Boom'
              ? '▲ Supersonic Boom'
              : telemetry.sonicState === 'Transonic'
                ? '◆ Transonic'
                : '● Subsonic'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const order: Array<'atmosphere' | 'space' | 'hangar'> = [
                'atmosphere',
                'space',
                'hangar',
              ];
              const next = order[(order.indexOf(zoneModeRef.current) + 1) % order.length];
              zoneModeRef.current = next;
              setZoneMode(next);
              resetRef.current();
              if (next === 'hangar') {
                shipModeToggleSignalRef.current = true;
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              zoneMode !== 'atmosphere'
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50'
                : 'bg-[#07090E] text-slate-300 border-slate-700 hover:border-slate-600'
            }`}
          >
            {zoneMode === 'hangar'
              ? 'Zone: Station / Freighter Dock'
              : zoneMode === 'space'
                ? 'Zone: Interplanetary Space'
                : 'Zone: Atmosphere'}
          </button>
          <button
            type="button"
            onPointerDown={() => {
              if (telemetry.flightMode !== 'Hover / Ship Flight') {
                shipModeToggleSignalRef.current = true;
              }
              boostButtonHeldRef.current = true;
            }}
            onPointerUp={() => {
              boostButtonHeldRef.current = false;
            }}
            onPointerLeave={() => {
              boostButtonHeldRef.current = false;
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none ${
              telemetry.sonicState === 'Supersonic Boom' || boostButtonHeldRef.current
                ? 'bg-amber-500/25 text-amber-200 border-amber-400'
                : 'bg-[#07090E] text-amber-300 border-amber-500/40 hover:border-amber-400'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            Ship Boost (B / Shift)
          </button>
          {config.hoverChargeEnabled && (
            <button
              type="button"
              onPointerDown={() => {
                if (telemetry.flightMode !== 'Hover / Ship Flight') {
                  shipModeToggleSignalRef.current = true;
                }
                chargeButtonHeldRef.current = true;
              }}
              onPointerUp={() => {
                chargeButtonHeldRef.current = false;
              }}
              onPointerLeave={() => {
                chargeButtonHeldRef.current = false;
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none ${
                telemetry.hoverCharge > 0
                  ? 'bg-amber-500/25 text-amber-200 border-amber-400'
                  : 'bg-[#07090E] text-cyan-300 border-cyan-500/40 hover:border-cyan-400'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Hold: Drift / Boom
            </button>
          )}
          {config.enableQuickMenuPresetSwitch && onApplyPreset && (
            <button
              type="button"
              onClick={() => setQuickMenuOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                quickMenuOpen
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50'
                  : 'bg-[#07090E] text-slate-300 border-slate-700 hover:border-slate-600'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Quick Menu (X)
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              shipModeToggleSignalRef.current = true;
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/40 rounded hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            Toggle Hover / Flight
          </button>
          <button
            type="button"
            onClick={() => resetRef.current()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 border border-slate-700 rounded hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Interactive Canvas */}
      <div className="relative h-[360px] w-full">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => handlePointer(e, true, true)}
          onPointerMove={(e) => handlePointer(e, pointerRef.current.active, true)}
          onPointerUp={(e) => handlePointer(e, false, true)}
          onPointerLeave={(e) => handlePointer(e, false, false)}
          className="w-full h-full block cursor-crosshair touch-none"
        />

        {/* In-Game Quick Menu Overlay (X / D-Pad Down) */}
        {quickMenuOpen && config.enableQuickMenuPresetSwitch && onApplyPreset && (
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 w-[min(94%,680px)] bg-[#07090E]/95 border border-cyan-500/40 rounded-md p-3 shadow-2xl backdrop-blur-sm">
            <div className="flex items-center justify-between gap-3 mb-2.5 pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                <Layers className="w-3.5 h-3.5" />
                In-Game Quick Menu · Switch Flight Handling Preset
              </div>
              {config.enableInGamePoseSwitch && onTogglePose && (
                <button
                  type="button"
                  onClick={() => onTogglePose()}
                  className="px-2.5 py-1 text-[11px] font-mono bg-[#0F1420] border border-slate-700 rounded text-slate-200 hover:border-cyan-500/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Pose: {config.flightPose === 'iron-man' ? 'Iron Man' : 'Superman'} (Switch)
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {presets.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onApplyPreset(preset.id);
                    }}
                    className={`p-2 text-left rounded border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                        : 'bg-[#0F1420] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-medium truncate">{preset.name}</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">
                      {preset.config.rocketBootsMaxSpeed ?? config.rocketBootsMaxSpeed} u/s ·{' '}
                      {(preset.config.flightPose ?? config.flightPose) === 'superman'
                        ? 'Superman'
                        : 'Iron Man'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Compact Control Legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex items-center gap-3 bg-[#07090E]/85 border border-slate-800 px-3 py-1.5 rounded">
            <Flame className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>
              <span className="font-mono text-slate-200">Space</span> Normal · Double-tap{' '}
              <span className="font-mono text-amber-300">Space / A</span> Hover ·{' '}
              <span className="font-mono text-slate-200">RT / W</span> Cruise ·{' '}
              <span className="font-mono text-amber-300">B / Shift</span> Ship Boost (Boom Anywhere) ·{' '}
              <span className="font-mono text-cyan-300">Brake (C/LT) + Accel</span> Drift &amp; Recovery ·{' '}
              <span className="font-mono text-slate-200">X</span> Quick Menu
            </span>
          </div>
          <div className="flex items-center gap-2 bg-[#07090E]/85 border border-slate-800 px-3 py-1.5 rounded font-mono">
            <Gamepad2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>
              {telemetry.gamepadName ? `Pad: ${telemetry.gamepadName}` : 'Controller Ready (RT/LT/LS)'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
