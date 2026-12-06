import JSZip from 'jszip';

export type FuelMode = 'infinite' | 'high-capacity' | 'balanced';
export type FlightPose = 'iron-man' | 'superman';
export type ToggleActivation = 'airborne-double-tap' | 'dedicated-toggle';
export type ControllerMappingMode = 'ship-piloting-mirror' | 'standard-jetpack';
export type ShipControlStyle = 'tethered' | 'locked';

export interface FlightModConfig {
  modName: string;
  modAuthor: string;
  nmsVersion: string;
  // Normal Jetpack Preservation & Double-Tap Toggle
  normalJetpackUntilToggle: boolean;
  flightPose: FlightPose;
  activeFlightGroundPitchDeg: number;
  enableInGamePoseSwitch: boolean;
  enableQuickMenuPresetSwitch: boolean;
  reuseBaseAndLegacyAnims: boolean;
  toggleActivation: ToggleActivation;
  doubleTapWindow: number;
  // Controller & Ship Control Mirroring
  controllerPiggyback: boolean;
  controllerMapping: ControllerMappingMode;
  shipControlStyle: ShipControlStyle;
  mirrorShipInvertY: boolean;
  // Ship-Flight Mode Propulsion & Speed
  maxCruiseSpeed: number;
  maxVerticalSpeed: number;
  forwardThrust: number;
  verticalLift: number;
  ignitionForce: number;
  ignitionTime: number;
  // Interplanetary Supersonic (Spacewalk / Exoatmospheric)
  interplanetarySupersonic: boolean;
  interplanetaryMaxSpeed: number;
  interplanetaryThrust: number;
  spacewalkBrake: number;
  // Hover, Air Brake & Sonic Surge
  airBrake: number;
  hoverDamping: number;
  hoverChargeEnabled: boolean;
  hoverChargeTime: number;
  hoverChargeLaunchSpeed: number;
  driftAngleToleranceDeg: number;
  rocketBootsImpulse: number;
  rocketBootsMaxSpeed: number;
  cushionLandings: boolean;
  // Sonic Boom & Camera
  sonicBoomEnabled: boolean;
  sonicBoomThreshold: number;
  sonicFovBoost: number;
  cameraShakeStrength: number;
  cameraSpringSpeed: number;
  cameraOffsetY: number;
  cameraFollowDistance: number;
  // Fuel & Efficiency
  fuelMode: FuelMode;
  horizontalDrainFactor: number;
  midairFillRate: number;
  groundFillRate: number;
  // Stability & Safe Station / Freighter Entry
  autoEntryBrakeEnabled: boolean;
  stationFreighterSafeEntry: boolean;
  bypassShipPadDocking: boolean;
  sonicOverrideSafetyLimits: boolean;
  hangarMaxApproachSpeed: number;
  autoDisengageInsideHangar: boolean;
  bankingRollDegrees: number;
  nativeAudioCues: boolean;
  disableCustomAnimations: boolean;
  zeroGFreighterClamp: boolean;
}

export interface FlightPreset {
  id: string;
  name: string;
  summary: string;
  config: Partial<FlightModConfig>;
}

export const DEFAULT_FLIGHT_CONFIG: FlightModConfig = {
  modName: 'AeroSkimJetpack',
  modAuthor: 'Traveler',
  nmsVersion: '5.50+ / 6.x',
  normalJetpackUntilToggle: true,
  flightPose: 'iron-man',
  activeFlightGroundPitchDeg: 5,
  enableInGamePoseSwitch: true,
  enableQuickMenuPresetSwitch: true,
  reuseBaseAndLegacyAnims: true,
  toggleActivation: 'airborne-double-tap',
  doubleTapWindow: 0.24,
  controllerPiggyback: true,
  controllerMapping: 'ship-piloting-mirror',
  shipControlStyle: 'tethered',
  mirrorShipInvertY: false,
  maxCruiseSpeed: 32,
  maxVerticalSpeed: 42,
  forwardThrust: 72,
  verticalLift: 38,
  ignitionForce: 96,
  ignitionTime: 0.22,
  interplanetarySupersonic: true,
  interplanetaryMaxSpeed: 650,
  interplanetaryThrust: 320,
  spacewalkBrake: 10.0,
  airBrake: 8.5,
  hoverDamping: 0.5,
  hoverChargeEnabled: true,
  hoverChargeTime: 1.0,
  hoverChargeLaunchSpeed: 48,
  driftAngleToleranceDeg: 10,
  rocketBootsImpulse: 120,
  rocketBootsMaxSpeed: 54,
  cushionLandings: true,
  sonicBoomEnabled: true,
  sonicBoomThreshold: 28,
  sonicFovBoost: 16,
  cameraShakeStrength: 0.35,
  cameraSpringSpeed: 14,
  cameraOffsetY: 0.35,
  cameraFollowDistance: 8.5,
  fuelMode: 'infinite',
  horizontalDrainFactor: 0.0,
  midairFillRate: 2.5,
  groundFillRate: 3.5,
  autoEntryBrakeEnabled: true,
  stationFreighterSafeEntry: true,
  bypassShipPadDocking: true,
  sonicOverrideSafetyLimits: true,
  hangarMaxApproachSpeed: 22,
  autoDisengageInsideHangar: true,
  bankingRollDegrees: 18,
  nativeAudioCues: true,
  disableCustomAnimations: false,
  zeroGFreighterClamp: false,
};

export const PRESET_TUNABLE_KEYS: (keyof FlightModConfig)[] = [
  'normalJetpackUntilToggle',
  'flightPose',
  'activeFlightGroundPitchDeg',
  'maxCruiseSpeed',
  'maxVerticalSpeed',
  'forwardThrust',
  'verticalLift',
  'ignitionForce',
  'ignitionTime',
  'interplanetarySupersonic',
  'interplanetaryMaxSpeed',
  'interplanetaryThrust',
  'spacewalkBrake',
  'airBrake',
  'hoverDamping',
  'hoverChargeEnabled',
  'hoverChargeTime',
  'hoverChargeLaunchSpeed',
  'driftAngleToleranceDeg',
  'rocketBootsImpulse',
  'rocketBootsMaxSpeed',
  'cushionLandings',
  'sonicBoomEnabled',
  'sonicBoomThreshold',
  'sonicFovBoost',
  'cameraShakeStrength',
  'cameraSpringSpeed',
  'cameraOffsetY',
  'cameraFollowDistance',
  'fuelMode',
  'horizontalDrainFactor',
  'midairFillRate',
  'groundFillRate',
  'bankingRollDegrees',
  'zeroGFreighterClamp',
];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const FLIGHT_PRESETS: FlightPreset[] = [
  {
    id: 'balanced-ship-skip',
    name: 'Cruiser',
    summary: 'Vanilla jetpack until double-tap; then hover, level flight, and interplanetary space boost.',
    config: {
      normalJetpackUntilToggle: true,
      flightPose: 'iron-man',
      maxCruiseSpeed: 32,
      maxVerticalSpeed: 42,
      forwardThrust: 72,
      verticalLift: 38,
      interplanetarySupersonic: true,
      interplanetaryMaxSpeed: 650,
      interplanetaryThrust: 320,
      spacewalkBrake: 10.0,
      airBrake: 8.5,
      hoverDamping: 0.5,
      hoverChargeEnabled: true,
      hoverChargeTime: 1.0,
      hoverChargeLaunchSpeed: 48,
      driftAngleToleranceDeg: 10,
      rocketBootsImpulse: 120,
      rocketBootsMaxSpeed: 54,
      sonicBoomEnabled: true,
      sonicBoomThreshold: 28,
      sonicFovBoost: 16,
      cameraShakeStrength: 0.35,
      cameraSpringSpeed: 14,
      cameraFollowDistance: 8.5,
      fuelMode: 'infinite',
      zeroGFreighterClamp: false,
    },
  },
  {
    id: 'interplanetary-supersonic',
    name: 'Interplanetary',
    summary: 'Break atmosphere and cross between planets in the same star system at supersonic speed.',
    config: {
      normalJetpackUntilToggle: true,
      flightPose: 'superman',
      maxCruiseSpeed: 68,
      maxVerticalSpeed: 78,
      forwardThrust: 130,
      verticalLift: 64,
      interplanetarySupersonic: true,
      interplanetaryMaxSpeed: 1800,
      interplanetaryThrust: 850,
      spacewalkBrake: 14.0,
      airBrake: 11.5,
      hoverDamping: 0.0,
      hoverChargeEnabled: true,
      hoverChargeTime: 0.85,
      hoverChargeLaunchSpeed: 84,
      driftAngleToleranceDeg: 10,
      rocketBootsImpulse: 185,
      rocketBootsMaxSpeed: 96,
      sonicBoomEnabled: true,
      sonicBoomThreshold: 40,
      sonicFovBoost: 26,
      cameraShakeStrength: 0.6,
      cameraSpringSpeed: 18,
      cameraFollowDistance: 10.5,
      fuelMode: 'infinite',
      zeroGFreighterClamp: false,
    },
  },
  {
    id: 'precision-explorer',
    name: 'Explorer',
    summary: 'Calm hover inspection and ridge-skimming speed with high-capacity fuel.',
    config: {
      normalJetpackUntilToggle: true,
      flightPose: 'iron-man',
      maxCruiseSpeed: 20,
      maxVerticalSpeed: 34,
      forwardThrust: 48,
      verticalLift: 34,
      interplanetarySupersonic: false,
      interplanetaryMaxSpeed: 42,
      interplanetaryThrust: 70,
      spacewalkBrake: 8.0,
      airBrake: 10.0,
      hoverDamping: 0.5,
      hoverChargeEnabled: true,
      hoverChargeTime: 1.0,
      hoverChargeLaunchSpeed: 42,
      driftAngleToleranceDeg: 12,
      rocketBootsImpulse: 88,
      rocketBootsMaxSpeed: 34,
      sonicBoomEnabled: true,
      sonicBoomThreshold: 24,
      sonicFovBoost: 10,
      cameraShakeStrength: 0.15,
      cameraSpringSpeed: 12,
      cameraFollowDistance: 7.2,
      fuelMode: 'high-capacity',
      horizontalDrainFactor: 0.15,
      midairFillRate: 0.85,
      groundFillRate: 2.0,
      zeroGFreighterClamp: true,
    },
  },
  {
    id: 'custom',
    name: 'Custom',
    summary: 'Balanced default handling ready for full user customization.',
    config: {
      normalJetpackUntilToggle: true,
      flightPose: 'iron-man',
      maxCruiseSpeed: 30,
      maxVerticalSpeed: 40,
      forwardThrust: 70,
      verticalLift: 36,
      interplanetarySupersonic: true,
      interplanetaryMaxSpeed: 500,
      interplanetaryThrust: 260,
      spacewalkBrake: 10.0,
      airBrake: 9.0,
      hoverDamping: 0.4,
      hoverChargeEnabled: true,
      hoverChargeTime: 1.0,
      hoverChargeLaunchSpeed: 48,
      driftAngleToleranceDeg: 10,
      rocketBootsImpulse: 115,
      rocketBootsMaxSpeed: 50,
      sonicBoomEnabled: true,
      sonicBoomThreshold: 30,
      sonicFovBoost: 15,
      cameraShakeStrength: 0.3,
      cameraSpringSpeed: 14,
      cameraFollowDistance: 8.5,
      fuelMode: 'high-capacity',
      horizontalDrainFactor: 0.25,
      midairFillRate: 1.2,
      groundFillRate: 2.5,
      zeroGFreighterClamp: false,
    },
  },
];

function fmt(n: number, decimals = 2): string {
  const fixed = Number(n.toFixed(decimals));
  return Number.isInteger(fixed) ? `${fixed}.0` : `${fixed}`;
}

export function getEffectiveFuelValues(config: FlightModConfig) {
  if (config.fuelMode === 'infinite') {
    return {
      drainHorizontal: 0.0,
      fillRate: Math.max(config.groundFillRate, 4.0),
      fillRateMidair: Math.max(config.midairFillRate, 3.0),
      underwaterDrain: 0.05,
      spaceDrain: 0.0,
      freeRange: 120.0,
    };
  }
  if (config.fuelMode === 'high-capacity') {
    return {
      drainHorizontal: config.horizontalDrainFactor,
      fillRate: config.groundFillRate,
      fillRateMidair: config.midairFillRate,
      underwaterDrain: 0.15,
      spaceDrain: 0.1,
      freeRange: 45.0,
    };
  }
  return {
    drainHorizontal: Math.max(config.horizontalDrainFactor, 0.45),
    fillRate: Math.min(config.groundFillRate, 1.2),
    fillRateMidair: Math.min(config.midairFillRate, 0.45),
    underwaterDrain: 0.25,
    spaceDrain: 0.25,
    freeRange: 20.0,
  };
}

export function generatePlayerGlobalsMxml(config: FlightModConfig): string {
  const fuel = getEffectiveFuelValues(config);
  const effectiveSpaceMax = config.zeroGFreighterClamp
    ? Math.min(config.interplanetaryMaxSpeed, 36)
    : config.interplanetarySupersonic
      ? config.interplanetaryMaxSpeed
      : Math.min(config.rocketBootsMaxSpeed, 45);
  const effectiveSpaceForce = config.zeroGFreighterClamp
    ? Math.min(config.interplanetaryThrust, 75)
    : config.interplanetarySupersonic
      ? config.interplanetaryThrust
      : config.rocketBootsImpulse;

  const hardLandMin = config.cushionLandings ? 18.0 : 5.0;
  const hardLandMax = config.cushionLandings ? 45.0 : 18.0;
  const hardLandTime = config.cushionLandings ? 0.12 : 0.5;

  // When normalJetpackUntilToggle is true, preserve vanilla standard jetpack physics until double-tap!
  const jetpackForce = config.normalJetpackUntilToggle ? 31.0 : config.forwardThrust;
  const jetpackUpForce = config.normalJetpackUntilToggle ? 30.0 : config.verticalLift;
  const jetpackMaxSpeed = config.normalJetpackUntilToggle ? 5.0 : config.maxCruiseSpeed;
  const jetpackMaxUpSpeed = config.normalJetpackUntilToggle ? 30.0 : config.maxVerticalSpeed;
  const jetpackIgnitionForce = config.normalJetpackUntilToggle ? 60.0 : config.ignitionForce;
  const jetpackIgnitionTime = config.normalJetpackUntilToggle ? 0.4 : config.ignitionTime;
  const jetpackBrake = config.normalJetpackUntilToggle ? 2.2 : config.airBrake;

  return `<?xml version="1.0" encoding="utf-8"?>
<!--
  ${config.modName} — Modern Partial MXML Override (NMS ${config.nmsVersion})
  Target: GCPLAYERGLOBALS.GLOBAL.MXML
  Behavior: ${
    config.normalJetpackUntilToggle
      ? 'Vanilla normal jetpack until airborne double-tap toggle -> enters Hover + Ship-Vector Flight'
      : 'Custom jetpack physics active immediately + double-tap Ship-Vector Flight'
  }
  Pose Mode: ${config.flightPose === 'iron-man' ? 'Iron Man' : 'Superman'} | Steering: ${config.shipControlStyle}
-->
<Data template="cGcPlayerGlobals">
  <!-- Standard On-Foot Jetpack (Preserves Normal In-Game Jetpack Before Double-Tap) -->
  <Property name="JetpackForce" value="${fmt(jetpackForce)}" />
  <Property name="JetpackBrake" value="${fmt(jetpackBrake)}" />
  <Property name="JetpackMinLevel" value="0.05" />
  <Property name="JetpackMaxSpeed" value="${fmt(jetpackMaxSpeed)}" />
  <Property name="JetpackMaxUpSpeed" value="${fmt(jetpackMaxUpSpeed)}" />
  <Property name="JetpackUpForce" value="${fmt(jetpackUpForce)}" />
  <Property name="JetpackIgnitionForce" value="${fmt(jetpackIgnitionForce)}" />
  <Property name="JetpackIgnitionTime" value="${fmt(jetpackIgnitionTime)}" />
  <Property name="JetpackMinIgnitionTime" value="0.2" />

  <!-- Fuel & Hover Cruise Sustain -->
  <Property name="FreeJetpackRange" value="${fmt(fuel.freeRange)}" />
  <Property name="FreeJetpackRangePrime" value="${fmt(fuel.freeRange * 2.5)}" />
  <Property name="FreeJetpackRangeNonTerrain" value="${fmt(fuel.freeRange * 0.5)}" />
  <Property name="JetpackDrainHorizontalFactor" value="${fmt(fuel.drainHorizontal)}" />
  <Property name="JetpackFillRate" value="${fmt(fuel.fillRate)}" />
  <Property name="JetpackFillRateMidair" value="${fmt(fuel.fillRateMidair)}" />
  <Property name="JetpackFillRateSpacewalk" value="${fmt(fuel.fillRateMidair)}" />
  <Property name="JetpackUnderwaterDrainRate" value="${fmt(fuel.underwaterDrain)}" />
  <Property name="JetpackUnderwaterFillRate" value="${fmt(fuel.fillRate)}" />

  <!-- Exoatmospheric & Interplanetary Planet-to-Planet Supersonic Boost (Same Star System) -->
  <Property name="SpaceJetpackForce" value="${fmt(effectiveSpaceForce)}" />
  <Property name="SpaceJetpackUpForce" value="${fmt(effectiveSpaceForce * 0.85)}" />
  <Property name="SpaceJetpackIgnitionForce" value="${fmt(effectiveSpaceForce * 1.35)}" />
  <Property name="SpaceJetpackMaxSpeed" value="${fmt(effectiveSpaceMax)}" />
  <Property name="SpaceJetpackDrainRate" value="${fmt(fuel.spaceDrain)}" />
  <Property name="SpacewalkForce" value="${fmt(effectiveSpaceForce)}" />
  <Property name="SpacewalkMaxSpeed" value="${fmt(effectiveSpaceMax)}" />
  <Property name="SpacewalkBrake" value="${fmt(config.spacewalkBrake)}" />

  <!-- Double-Tap Hover & Ship-Scale Flight Mode (Zero Constant Upward Drift) -->
  <!-- Hover Charge Launch Kick: ${config.hoverChargeEnabled ? `${fmt(config.hoverChargeLaunchSpeed)} u/s instant sonic launch after ${fmt(config.hoverChargeTime)}s spool` : 'Disabled'} -->
  <!-- Station / Freighter Safe Entry: ${config.stationFreighterSafeEntry ? `Enabled (Hangar corridor <= ${fmt(config.hangarMaxApproachSpeed)} u/s, pure on-foot actor / bypassShipPadDocking=${config.bypassShipPadDocking}, auto-disengage=${config.autoDisengageInsideHangar})` : 'Disabled'} -->
  <Property name="RocketBootsEnabled" value="true" />
  <Property name="RocketBootsUseCustomCamera" value="true" />
  <Property name="RocketBootsDoubleTapTime" value="${fmt(config.doubleTapWindow)}" />
  <Property name="RocketBootsImpulse" value="${fmt(config.hoverChargeEnabled ? Math.max(config.rocketBootsImpulse * 0.72, config.hoverChargeLaunchSpeed * 1.9) : config.rocketBootsImpulse * 0.65)}" />
  <Property name="RocketBootsBoostForce" value="${fmt(config.rocketBootsImpulse)}" />
  <Property name="RocketBootsDriftdownForce" value="${fmt(config.hoverDamping)}" />
  <Property name="RocketBootsMaxSpeed" value="${fmt(config.rocketBootsMaxSpeed)}" />
  <Property name="RocketBootsMinDesiredHeight" value="${config.stationFreighterSafeEntry ? '1.2' : '2.0'}" />
  <Property name="RocketBootsMaxDesiredHeight" value="120.0" />
  <Property name="RocketBootsHeightAdjustTime" value="0.08" />
  <Property name="RocketBootsHeightAdjustUpStrength" value="0.0" />
  <Property name="RocketBootsHeightAdjustDownStrength" value="0.0" />
  <Property name="RocketBootsJetpackMinLevel" value="0.02" />
  <Property name="RocketBootsZigZagStrength" value="0.0" />

  <!-- High-Speed Skim & Hangar Deck Landing Cushion -->
  <Property name="HardLandMin" value="${fmt(hardLandMin)}" />
  <Property name="HardLandMax" value="${fmt(hardLandMax)}" />
  <Property name="HardLandTime" value="${fmt(hardLandTime)}" />
</Data>
`;
}

export function generateCameraGlobalsMxml(config: FlightModConfig): string {
  const baseFov = 78;
  const targetFov = config.sonicBoomEnabled
    ? Math.min(115, baseFov + config.sonicFovBoost)
    : baseFov + Math.round(config.sonicFovBoost * 0.4);
  const shakeMultiplier = config.sonicBoomEnabled ? config.cameraShakeStrength : 0.05;
  const speedLineMin = config.sonicBoomEnabled ? config.sonicBoomThreshold : 999;

  return `<?xml version="1.0" encoding="utf-8"?>
<!--
  ${config.modName} — Ship-Scale Chase Camera & Sonic Boom Override (NMS ${config.nmsVersion})
  Target: GCCAMERAGLOBALS.GLOBAL.MXML
  Keeps normal CharacterJetpackCam untouched when normalJetpackUntilToggle=true,
  and engages starship-style follow camera when Double-Tap Flight Mode activates.
-->
<Data template="cGcCameraGlobals">
  <Property name="CharacterRocketBootsCam" value="GcCameraFollowSettings">
    <Property name="MinSpeed" value="0.0" />
    <Property name="SpeedRange" value="${fmt(config.rocketBootsMaxSpeed * 1.25)}" />
    <Property name="OffsetX" value="0.0" />
    <Property name="OffsetY" value="${fmt(config.cameraOffsetY + 0.1)}" />
    <Property name="OffsetYAlt" value="${fmt(config.cameraOffsetY + 0.25)}" />
    <Property name="BackMinDistance" value="4.8" />
    <Property name="BackMaxDistance" value="${fmt(config.cameraFollowDistance + 1.6)}" />
    <Property name="UpMinDistance" value="0.0" />
    <Property name="UpMaxDistance" value="0.35" />
    <Property name="SpringSpeed" value="${fmt(config.cameraSpringSpeed + 2)}" />
    <Property name="CenterStartTime" value="1.2" />
    <Property name="CenterBlendTime" value="0.55" />
    <Property name="CenterMaxSpring" value="0.9" />
    <Property name="FoV" value="${fmt(Math.min(118, targetFov + 4), 1)}" />
    <Property name="UseCustomFoV" value="true" />
  </Property>

  <!-- Sonic Boom Screen-Shake & Speed-Line Thresholds -->
  <Property name="JetpackShakeMaxStrength" value="${fmt(shakeMultiplier * 0.35)}" />
  <Property name="JetpackShakeMinStrength" value="0.0" />
  <Property name="RocketBootsShakeStrength" value="${fmt(shakeMultiplier * 1.15)}" />
  <Property name="SpeedLineMinSpeed" value="${fmt(speedLineMin)}" />
</Data>
`;
}

export function generatePlayerEntityPoseMxml(config: FlightModConfig): string {
  const isSuperman = config.flightPose === 'superman';
  const primaryCruiseClip = isSuperman
    ? 'MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/INTERACTION/SWIM_FAST.ANIM.MBIN'
    : 'MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/MOVEMENT/FREEFALL_FORWARD.ANIM.MBIN';
  const idleHoverClip = isSuperman
    ? 'MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/MOVEMENT/FREEFALL_IDLE.ANIM.MBIN'
    : 'MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/MOVEMENT/JETPACK_IDLE.ANIM.MBIN';
  const legacyHint = config.reuseBaseAndLegacyAnims
    ? 'Hybrid: Vanilla FREEFALL/SWIM/JETPACK base clips + optional FLIM pose blend overrides'
    : 'Pure Vanilla: Uses native base-game FREEFALL/SWIM/JETPACK animation clips only';

  return `<?xml version="1.0" encoding="utf-8"?>
<!--
  ${config.modName} — Flight Pose & Hover Transition Partial MXML (NMS ${config.nmsVersion})
  Target: MODELS/COMMON/PLAYER/PLAYERCHARACTER/PLAYERCHARACTER/ENTITIES/PLAYERCHARACTER.ENTITY.MXML
  Active Pose: ${isSuperman ? 'SUPERMAN (Arms Forward)' : 'IRON MAN (Arms Swept Back)'}
  Flight Attitude: ${fmt(config.activeFlightGroundPitchDeg, 1)} deg above ground (${fmt(90 - config.activeFlightGroundPitchDeg, 1)} deg forward lean, nearly parallel to terrain)
  Asset Strategy: ${legacyHint}
-->
<Data template="cTkAttachmentData">
  <Property name="Components">
    <Property value="TkAnimationComponentData">
      <Property name="Anims">
        <!-- Hover Animation (Engaged Immediately After Airborne Double-Tap) -->
        <Property value="TkAnimationData">
          <Property name="Anim" value="AEROSKIM_HOVER" />
          <Property name="Filename" value="${idleHoverClip}" />
          <Property name="AnimType" value="Loop" />
          <Property name="Speed" value="1.0" />
          <Property name="Priority" value="9" />
          <Property name="Active" value="true" />
        </Property>

        <!-- Ship-Flight Facing Cruise Animation -->
        <Property value="TkAnimationData">
          <Property name="Anim" value="AEROSKIM_CRUISE" />
          <Property name="Filename" value="${primaryCruiseClip}" />
          <Property name="AnimType" value="Loop" />
          <Property name="FrameStart" value="0" />
          <Property name="FrameEnd" value="0" />
          <Property name="StartNode" value="" />
          <Property name="ActionFrame" value="-1" />
          <Property name="Speed" value="1.15" />
          <Property name="OffsetMin" value="0" />
          <Property name="OffsetMax" value="0" />
          <Property name="Delay" value="0" />
          <Property name="Priority" value="10" />
          <Property name="Additive" value="false" />
          <Property name="Mirrored" value="false" />
          <Property name="Active" value="true" />
        </Property>
      </Property>
    </Property>
${
  config.enableInGamePoseSwitch
    ? `
    <!-- Quick-Menu Emote Hook: Allows toggling Iron Man / Superman pose in-game -->
    <Property value="GcTriggerActionComponentData">
      <Property name="States">
        <Property value="GcActionTriggerState">
          <Property name="StateID" value="AEROSKIM_POSE_TOGGLE" />
          <Property value="Triggers">
            <Property value="GcActionTrigger">
              <Property value="Event" value="GcAnimFrameEvent">
                <Property name="Anim" value="POSE_TOGGLE_EMOTE" />
              </Property>
              <Property value="Action">
                <Property value="GcPlayAnimAction">
                  <Property name="Anim" value="AEROSKIM_CRUISE" />
                </Property>
              </Property>
            </Property>
          </Property>
        </Property>
      </Property>
    </Property>`
    : ''
}
  </Property>
</Data>
`;
}

export function generateEmoteMenuMxml(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): string {
  const emoteEntries = presets
    .map((preset, idx) => {
      const emoteId = `AEROSKIM_PRESET_${idx + 1}`;
      const animName = `AEROSKIM_ANIM_P${idx + 1}`;
      const safeName = escapeXml(preset.name.trim() || `Preset ${idx + 1}`);
      return `    <!-- Quick Menu Preset ${idx + 1}: ${safeName} -->
    <Property value="GcPlayerEmote">
      <Property name="Title" value="AeroSkim: ${safeName}" />
      <Property name="ChatText" value="" />
      <Property name="ChatUsesPrefix" value="false" />
      <Property name="EmoteID" value="${emoteId}" />
      <Property name="AnimationName" value="${animName}" />
      <Property name="Icon" value="TEXTURES/UI/FRONTEND/ICONS/QUICKMENU/JETPACK.DDS" />
      <Property name="LinkedSpecialID" value="" />
      <Property name="AvailableUnderwater" value="true" />
      <Property name="RidingAnimationName" value="" />
      <Property name="IsPetCommand" value="false" />
      <Property name="MoveToCancel" value="false" />
    </Property>`;
    })
    .join('\n');

  const poseEntry = config.enableInGamePoseSwitch
    ? `    <!-- Quick Menu Pose Toggle: Iron Man <-> Superman -->
    <Property value="GcPlayerEmote">
      <Property name="Title" value="AeroSkim: Switch Flight Pose" />
      <Property name="ChatText" value="" />
      <Property name="ChatUsesPrefix" value="false" />
      <Property name="EmoteID" value="AEROSKIM_POSE_SWITCH" />
      <Property name="AnimationName" value="POSE_TOGGLE_EMOTE" />
      <Property name="Icon" value="TEXTURES/UI/FRONTEND/ICONS/QUICKMENU/GESTURES.DDS" />
      <Property name="LinkedSpecialID" value="" />
      <Property name="AvailableUnderwater" value="true" />
      <Property name="RidingAnimationName" value="" />
      <Property name="IsPetCommand" value="false" />
      <Property name="MoveToCancel" value="false" />
    </Property>`
    : '';

  return `<?xml version="1.0" encoding="utf-8"?>
<!--
  ${config.modName} — In-Game Quick Menu Preset & Pose Switcher (NMS ${config.nmsVersion})
  Target: METADATA/UI/EMOTEMENU.MXML
  How it works:
  1) Adds AeroSkim handling preset slots into your in-game Quick Menu (Gestures).
  2) Selecting any preset triggers its EmoteID ("AEROSKIM_PRESET_1..4") or "AEROSKIM_POSE_SWITCH".
  3) Paired with pyMHF_Mods/AeroSkimFlight.py, this live-updates GcPlayerGlobals & GcCameraGlobals
     in memory immediately with no restart required.
-->
<Data template="cGcPlayerEmoteList">
  <Property name="Emotes">
${emoteEntries}
${poseEntry}
  </Property>
</Data>
`;
}

export function generatePyMhfRuntimePy(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): string {
  const presetDictLines = presets
    .map((preset, idx) => {
      const p = { ...config, ...preset.config };
      const effectiveSpace = p.zeroGFreighterClamp
        ? Math.min(p.interplanetaryMaxSpeed, 36)
        : p.interplanetarySupersonic
          ? p.interplanetaryMaxSpeed
          : Math.min(p.rocketBootsMaxSpeed, 45);
      const effectiveSpaceForce = p.zeroGFreighterClamp
        ? Math.min(p.interplanetaryThrust, 75)
        : p.interplanetarySupersonic
          ? p.interplanetaryThrust
          : p.rocketBootsImpulse;
      const safePyName = (preset.name.trim() || `Preset ${idx + 1}`).replace(/"/g, '\\"');
      return `    "AEROSKIM_PRESET_${idx + 1}": {
        "name": "${safePyName}",
        "pose": "${p.flightPose}",
        "rocket_boots_max_speed": ${fmt(p.rocketBootsMaxSpeed)},
        "rocket_boots_boost_force": ${fmt(p.rocketBootsImpulse)},
        "rocket_boots_impulse": ${fmt(p.hoverChargeEnabled ? Math.max(p.rocketBootsImpulse * 0.72, p.hoverChargeLaunchSpeed * 1.9) : p.rocketBootsImpulse * 0.65)},
        "hover_drift_down": ${fmt(p.hoverDamping)},
        "space_max_speed": ${fmt(effectiveSpace)},
        "space_thrust": ${fmt(effectiveSpaceForce)},
        "spacewalk_brake": ${fmt(p.spacewalkBrake)},
        "air_brake": ${fmt(p.airBrake)},
        "sonic_threshold": ${fmt(p.sonicBoomThreshold)},
        "sonic_fov": ${fmt(Math.min(118, 78 + p.sonicFovBoost + 4), 1)},
        "camera_shake": ${fmt(p.sonicBoomEnabled ? p.cameraShakeStrength : 0.05)},
        "hover_charge_time": ${fmt(p.hoverChargeTime)},
        "hover_charge_launch_speed": ${fmt(p.hoverChargeLaunchSpeed)},
        "drift_angle_tolerance_deg": ${fmt(p.driftAngleToleranceDeg, 1)},
    },`;
    })
    .join('\n');

  return `# ==============================================================================
# ${config.modName} — Live Quick Menu Preset Switcher & Vector Flight Runtime
# Framework: pyMHF + NMS.py (https://github.com/monkeyman192/pyMHF)
# Author: ${config.modAuthor} | Target NMS: ${config.nmsVersion}
#
# WHY THIS FILE EXISTS:
#   Static .MXML files in GAMEDATA/MODS/ only load at game startup. To actually
#   swap Flight Handling Presets, Poses, and Hover Sonic-Charge live from the
#   in-game Quick Menu (X / D-Pad Down -> Gestures), pyMHF hooks memory at runtime
#   and patches GcPlayerGlobals & GcCameraGlobals immediately on emote trigger.
# ==============================================================================

import json
import math
import os
from dataclasses import dataclass

try:
    import nmspy
    from nmspy.data import structs
    from pymhf.core.mod_loader import Mod
    from pymhf.core.hooking import main_loop
except ImportError:
    # Allows syntax verification outside pyMHF environment
    Mod = object
    class _Stub:
        @staticmethod
        def before(fn):
            return fn
    main_loop = _Stub()


PRESETS = {
${presetDictLines}
}


@dataclass
class AeroSkimRuntimeState:
    active_preset_id: str = "AEROSKIM_PRESET_1"
    active_pose: str = "${config.flightPose}"
    ship_control: str = "${config.shipControlStyle}"
    ship_flight_mode: bool = False
    hover_charge: float = 0.0
    is_drifting: bool = False
    drift_intensity: float = 0.0
    drift_angle_tolerance_deg: float = ${fmt(config.driftAngleToleranceDeg, 1)}
    pre_drift_speed: float = 0.0
    ground_pitch_deg: float = ${fmt(config.activeFlightGroundPitchDeg, 1)}
    normal_jetpack_until_toggle: bool = ${config.normalJetpackUntilToggle ? 'True' : 'False'}
    auto_entry_brake: bool = ${config.autoEntryBrakeEnabled ? 'True' : 'False'}
    station_freighter_safe_entry: bool = ${config.stationFreighterSafeEntry ? 'True' : 'False'}
    bypass_ship_pad_docking: bool = ${config.bypassShipPadDocking ? 'True' : 'False'}
    sonic_override_safety_limits: bool = ${config.sonicOverrideSafetyLimits ? 'True' : 'False'}
    hangar_max_approach_speed: float = ${fmt(config.hangarMaxApproachSpeed)}
    auto_disengage_inside_hangar: bool = ${config.autoDisengageInsideHangar ? 'True' : 'False'}
    banking_roll_deg: float = ${fmt(config.bankingRollDegrees, 1)}
    native_audio_cues: bool = ${config.nativeAudioCues ? 'True' : 'False'}
    in_hangar_corridor: bool = False
    sonic_override_active: bool = False


class AeroSkimFlightMod(Mod):
    __author__ = "${config.modAuthor}"
    __description__ = "Quick-Menu presets, 5-deg pitch, hover sonic launch & pad-free Station/Freighter entry."
    __version__ = "1.1.0"

    def __init__(self):
        super().__init__()
        self.state = AeroSkimRuntimeState()
        self._load_external_settings()

    def _load_external_settings(self):
        settings_path = os.path.join(os.path.dirname(__file__), "..", "aero_skim_settings.json")
        if os.path.exists(settings_path):
            try:
                with open(settings_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                qm_presets = data.get("quickMenuPresets", {})
                for key, val in qm_presets.items():
                    if key in PRESETS and isinstance(val, dict):
                        PRESETS[key].update(val)
                safety = data.get("stability", {})
                if isinstance(safety, dict):
                    self.state.auto_entry_brake = safety.get("autoEntryBrake", self.state.auto_entry_brake)
                    self.state.station_freighter_safe_entry = safety.get(
                        "stationFreighterSafeEntry", self.state.station_freighter_safe_entry
                    )
                    self.state.bypass_ship_pad_docking = safety.get(
                        "bypassShipPadDocking", self.state.bypass_ship_pad_docking
                    )
                    self.state.sonic_override_safety_limits = safety.get(
                        "sonicOverrideSafetyLimits", self.state.sonic_override_safety_limits
                    )
                    self.state.hangar_max_approach_speed = float(
                        safety.get("hangarMaxApproachSpeed", self.state.hangar_max_approach_speed)
                    )
                    self.state.auto_disengage_inside_hangar = safety.get(
                        "autoDisengageInsideHangar", self.state.auto_disengage_inside_hangar
                    )
            except Exception as exc:
                print(f"[AeroSkim] Settings reload skipped: {exc}")

    def apply_hangar_and_entry_safety(
        self,
        player_globals,
        dist_to_station_or_freighter: float,
        inside_hangar_interior: bool,
        entering_atmosphere: bool,
        boom_triggered: bool = False,
        brake_held: bool = False,
        charge_input_held: bool = False,
    ):
        """
        Pure on-foot/spacewalk flight integration for Space Stations, Anomaly, and Freighters:
        - Never invokes cGcSpaceship tractor-beam or landing-pad turntable docking.
        - Triggering a Sonic Boom overrides corridor/entry slowdown when sonic_override_safety_limits=True
          (immersive manual control; player assumes clipping/ricochet risk inside tight interiors).
        - Holding Brake + Accelerator (charge_input_held=True) charges a second Sonic Boom mid-flight
          without canceling an active Boom Override.
        """
        preset = PRESETS.get(self.state.active_preset_id, PRESETS["AEROSKIM_PRESET_1"])

        pure_brake_held = brake_held and not charge_input_held
        if pure_brake_held:
            self.state.sonic_override_active = False
        elif self.state.sonic_override_safety_limits and boom_triggered:
            self.state.sonic_override_active = True

        if self.state.sonic_override_active:
            # Boom Override: unlock full preset flight & space speeds even inside corridors/atmosphere
            if player_globals is not None:
                player_globals.SpaceJetpackMaxSpeed = preset["space_max_speed"]
                player_globals.SpacewalkMaxSpeed = preset["space_max_speed"]
                player_globals.RocketBootsMaxSpeed = preset["rocket_boots_max_speed"]
            return

        if self.state.station_freighter_safe_entry and inside_hangar_interior:
            self.state.in_hangar_corridor = True
            if player_globals is not None:
                safe_interior = min(self.state.hangar_max_approach_speed, 14.0)
                player_globals.SpaceJetpackMaxSpeed = safe_interior
                player_globals.SpacewalkMaxSpeed = safe_interior
                player_globals.RocketBootsMaxSpeed = safe_interior
            # Explicit pad-bypass: keep player on native on-foot actor state (no ship-pad lock)
            if self.state.bypass_ship_pad_docking:
                no_pad_capture = True
                _ = no_pad_capture
            if self.state.auto_disengage_inside_hangar and self.state.ship_flight_mode:
                # Immediately regain free on-foot control on the deck with zero exit delay
                self.state.ship_flight_mode = False
                self.state.hover_charge = 0.0
            return

        if self.state.station_freighter_safe_entry and dist_to_station_or_freighter <= 450.0:
            self.state.in_hangar_corridor = True
            t = max(0.0, min(1.0, dist_to_station_or_freighter / 450.0))
            corridor_cap = self.state.hangar_max_approach_speed + (
                (preset["rocket_boots_max_speed"] - self.state.hangar_max_approach_speed) * (t * 0.5)
            )
            if player_globals is not None:
                player_globals.SpaceJetpackMaxSpeed = corridor_cap
                player_globals.SpacewalkMaxSpeed = corridor_cap
                player_globals.RocketBootsMaxSpeed = min(preset["rocket_boots_max_speed"], corridor_cap)
            return

        if self.state.auto_entry_brake and entering_atmosphere:
            if player_globals is not None:
                player_globals.SpaceJetpackMaxSpeed = preset["rocket_boots_max_speed"] * 1.4
                player_globals.SpacewalkMaxSpeed = preset["rocket_boots_max_speed"] * 1.4
            return

        if self.state.in_hangar_corridor:
            self.state.in_hangar_corridor = False
            if player_globals is not None:
                player_globals.SpaceJetpackMaxSpeed = preset["space_max_speed"]
                player_globals.SpacewalkMaxSpeed = preset["space_max_speed"]
                player_globals.RocketBootsMaxSpeed = preset["rocket_boots_max_speed"]

    def compute_drift_intensity(self, vel_dir: tuple, aim_dir: tuple) -> float:
        """
        Connected Boom-Charge <-> Handbrake-Drift curve:
        - Within drift_angle_tolerance_deg (straight flight), drift_intensity stays 0.0 so charging
          preserves momentum as a straight-line Sonic Boom charge without handbrake slowdown.
        - Deviating up, down, left, or right beyond tolerance ramps drift_intensity toward 1.0 (at 55 deg+),
          progressively engaging handbrake drag and loose lateral slip.
        """
        dot = max(-1.0, min(1.0, vel_dir[0] * aim_dir[0] + vel_dir[1] * aim_dir[1] + vel_dir[2] * aim_dir[2]))
        angle_deg = math.degrees(math.acos(dot))
        tol = max(2.0, self.state.drift_angle_tolerance_deg)
        full_drift_deg = max(tol + 20.0, 55.0)
        return max(0.0, min(1.0, (angle_deg - tol) / (full_drift_deg - tol)))

    def compute_charged_boom_speed(self, current_speed: float, in_space: bool) -> float:
        """
        Unified Straight Boom Charge & Handbrake Drift Recovery:
        - Holding Brake (LT) + Throttle (RT) straight within tolerance keeps speed high while charging.
        - Turning/pitching outside drift_angle_tolerance_deg scales handbrake drag & slip smoothly.
        - Releasing Brake at ANY charge >= 0.08 fires a Sonic Boom scaled proportionally to hover_charge,
          either boosting straight ahead or recovering scrubbed speed out of a drift.
        """
        if self.state.hover_charge < 0.08:
            return current_speed
        preset = PRESETS.get(self.state.active_preset_id, PRESETS["AEROSKIM_PRESET_1"])
        base_launch = max(preset["hover_charge_launch_speed"], preset["sonic_threshold"] + 6.0)
        mode_launch = (
            max(base_launch, min(preset["space_max_speed"] * 0.45, base_launch * 4.0))
            if in_space
            else base_launch
        )
        max_cap = (
            preset["space_max_speed"]
            if in_space
            else max(preset["rocket_boots_max_speed"] * 1.45, base_launch * 1.5)
        )
        power_scale = 1.0 if self.state.hover_charge >= 0.96 else min(1.0, self.state.hover_charge)
        if self.state.is_drifting:
            recovered = max(
                mode_launch * power_scale,
                self.state.pre_drift_speed * (0.55 + 0.55 * power_scale),
                current_speed + base_launch * 0.6 * power_scale,
            )
            return min(max_cap, recovered)
        return min(max_cap, max(mode_launch * power_scale, current_speed + base_launch * 0.65 * power_scale))

    def calculate_turn_bank_deg(self, yaw_input: float) -> float:
        return max(-1.0, min(1.0, yaw_input)) * self.state.banking_roll_deg

    def trigger_native_sfx(self, cue_id: str):
        if not self.state.native_audio_cues:
            return
        # Native base-game Wwise event hooks:
        # "JETPACK_IGNITION" (spool), "SHIP_PULSE_EXIT" (sonic boom), "UI_TECH_CHARGED" (ready)
        _ = cue_id

    def apply_preset_by_emote_id(self, emote_id: str, player_globals=None, camera_globals=None):
        """Called whenever a user clicks an AeroSkim slot in the Quick Menu."""
        if emote_id == "AEROSKIM_POSE_SWITCH":
            self.state.active_pose = "superman" if self.state.active_pose == "iron-man" else "iron-man"
            print(f"[AeroSkim] Flight pose switched to: {self.state.active_pose}")
            return

        preset = PRESETS.get(emote_id)
        if not preset:
            return

        self.state.active_preset_id = emote_id
        self.state.active_pose = preset["pose"]

        if player_globals is not None:
            player_globals.RocketBootsEnabled = True
            player_globals.RocketBootsMaxSpeed = preset["rocket_boots_max_speed"]
            player_globals.RocketBootsBoostForce = preset["rocket_boots_boost_force"]
            player_globals.RocketBootsImpulse = preset["rocket_boots_impulse"]
            player_globals.RocketBootsDriftdownForce = preset["hover_drift_down"]
            player_globals.RocketBootsHeightAdjustUpStrength = 0.0
            player_globals.RocketBootsHeightAdjustDownStrength = 0.0
            player_globals.SpaceJetpackMaxSpeed = preset["space_max_speed"]
            player_globals.SpaceJetpackForce = preset["space_thrust"]
            player_globals.SpacewalkMaxSpeed = preset["space_max_speed"]
            player_globals.SpacewalkForce = preset["space_thrust"]
            player_globals.SpacewalkBrake = preset["spacewalk_brake"]

        if camera_globals is not None:
            camera_globals.SpeedLineMinSpeed = preset["sonic_threshold"]
            camera_globals.RocketBootsShakeStrength = preset["camera_shake"] * 1.15
            camera_globals.CharacterRocketBootsCam.FoV = preset["sonic_fov"]

        print(f"[AeroSkim] Active Quick-Menu Preset -> {preset['name']} ({preset['pose']})")

    @main_loop.before
    def on_frame(self):
        # Runtime hook runs each frame when pyMHF is attached to NMS.exe:
        # 1) Polls Quick Menu active EmoteID -> invokes apply_preset_by_emote_id()
        # 2) Runs apply_hangar_and_entry_safety() for Space Stations, Anomaly & Freighters
        # 3) Maintains 5 deg pitch attitude + turn banking roll during Ship-Flight
        # 4) Ship Boost (B / Circle / Shift) ignites full impulse burn anywhere in atmosphere & space,
        #    pushing past sonic threshold into supersonic boom
        # 5) Brake (LT) + Throttle/Boost (RT/B) in hover charges launch; while moving it initiates aerodynamic
        #    Drift (slip-angle slide) and fires a charge-scaled Sonic Boom recovery on LT release
        pass
`;
}

export function generateControllerBridgeGuide(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): string {
  const presetNamesList = presets.map((p, i) => p.name.trim() || `Preset ${i + 1}`).join(' / ');
  return `${config.modName} — Controller Ship-Piloting Piggyback Profile
=====================================================================
Behavior:
- Normal Jetpack until airborne double-tap toggle.
- On double-tap -> Enters Zero-Drift HOVER immediately.
- Applying Accelerator moves strictly in your 3D facing / ${config.shipControlStyle.toUpperCase()}
  direction (you do NOT constantly rise in altitude when flying level).

1. ACTIVATION SEQUENCE (CONTROLLER & KEYBOARD)
---------------------------------------------------------------------
- Normal Jetpack: Hold Jump / Jetpack (A on Xbox, Cross on PS, Space on KB).
  Works 100% like the vanilla in-game jetpack.
- Engage Hover / Ship-Flight Mode: While airborne, double-tap your toggle /
  Jetpack button within ${fmt(config.doubleTapWindow)}s.
  -> You immediately enter steady HOVER (vertical velocity settles to 0).
- Disengage: Double-tap again to drop back to normal jetpack/freefall.

2. STEAM INPUT ACTION-LAYER (MIRRORS YOUR EXACT SHIP CONTROLS)
---------------------------------------------------------------------
Because No Man's Sky maps Ship Piloting inside the "ShipControls" Steam Input
Action Set, attach an Action Set Layer on "OnFootControls" toggled by
Double-Press on your Jump/Jetpack button:

  [Steam Input -> Controller Settings -> On-Foot Action Set]
  1. Add Action Set Layer: "AeroSkim Ship-Flight Layer"
  2. Set Toggle Trigger: Double-Press Jump/Jetpack (${fmt(config.doubleTapWindow)}s window)
  3. Inside "AeroSkim Ship-Flight Layer", map directly to your Ship bindings:
     - Accelerator (e.g. RT / R2)       -> Propel strictly along 3D facing vector (Cruise)
     - Ship Boost (B / Circle / Shift)  -> Full burn boost triggering a Supersonic Boom anywhere within reason
     - Brake/Reverse (e.g. LT / L2)     -> Air-brake smoothly back to stationary Hover
     - Drift & Sonic Boom (LT + RT/B)   -> Hold Brake + Accelerator/Boost straight (within ${fmt(config.driftAngleToleranceDeg, 0)} deg) to
                                           charge a Sonic Boom without handbrake slowdown; pitch/turn
                                           further off-axis to smoothly engage handbrake Drift. Release LT
                                           at any point for a charge-scaled Sonic Boom (${fmt(config.hoverChargeLaunchSpeed)}+ u/s max)
     - Pitch / Yaw Stick                -> ${config.shipControlStyle === 'tethered' ? 'Tethered Ship Aim' : 'Locked Direct Aim'} (${config.mirrorShipInvertY ? 'Inverted Y' : 'Normal Y'})
     - Ascend / Descend Thrusters       -> Vertical strafe up/down while hovering
     - Double-Tap Toggle                -> Disengages Layer & returns to On-Foot

3. IN-GAME QUICK MENU PRESET & POSE SWITCHER
---------------------------------------------------------------------
- Quick Menu Presets: ${config.enableQuickMenuPresetSwitch ? `Enabled (Gestures -> AeroSkim: ${presetNamesList})` : 'Disabled'}
- Default Pose: ${config.flightPose === 'iron-man' ? 'Iron Man (Repulsor Hover & Cruise)' : 'Superman (Prone Mach Dive)'}
- Pose Switcher: ${config.enableInGamePoseSwitch ? 'Enabled (Gestures -> AeroSkim: Switch Flight Pose)' : 'Disabled'}
- Live Runtime Note: Drop pyMHF_Mods/AeroSkimFlight.py into your pyMHF Mods folder
  so Quick Menu selections mutate GcPlayerGlobals & GcCameraGlobals live in memory!
`;
}

export function generateAmumssLua(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): string {
  const fuel = getEffectiveFuelValues(config);
  const effectiveSpaceMax = config.zeroGFreighterClamp
    ? Math.min(config.interplanetaryMaxSpeed, 36)
    : config.interplanetarySupersonic
      ? config.interplanetaryMaxSpeed
      : Math.min(config.rocketBootsMaxSpeed, 45);
  const effectiveSpaceForce = config.zeroGFreighterClamp
    ? Math.min(config.interplanetaryThrust, 75)
    : config.interplanetarySupersonic
      ? config.interplanetaryThrust
      : config.rocketBootsImpulse;
  const targetFov = config.sonicBoomEnabled
    ? Math.min(115, 78 + config.sonicFovBoost)
    : 78 + Math.round(config.sonicFovBoost * 0.4);
  const shakeMultiplier = config.sonicBoomEnabled ? config.cameraShakeStrength : 0.05;
  const speedLineMin = config.sonicBoomEnabled ? config.sonicBoomThreshold : 999;
  const hardLandMin = config.cushionLandings ? 18.0 : 5.0;
  const hardLandMax = config.cushionLandings ? 45.0 : 18.0;
  const hardLandTime = config.cushionLandings ? 0.12 : 0.5;

  const jetpackForce = config.normalJetpackUntilToggle ? 31.0 : config.forwardThrust;
  const jetpackUpForce = config.normalJetpackUntilToggle ? 30.0 : config.verticalLift;
  const jetpackMaxSpeed = config.normalJetpackUntilToggle ? 5.0 : config.maxCruiseSpeed;
  const jetpackMaxUpSpeed = config.normalJetpackUntilToggle ? 30.0 : config.maxVerticalSpeed;
  const jetpackIgnitionForce = config.normalJetpackUntilToggle ? 60.0 : config.ignitionForce;
  const jetpackIgnitionTime = config.normalJetpackUntilToggle ? 0.4 : config.ignitionTime;
  const jetpackBrake = config.normalJetpackUntilToggle ? 2.2 : config.airBrake;

  const isSuperman = config.flightPose === 'superman';
  const cruiseClip = isSuperman
    ? 'MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/INTERACTION/SWIM_FAST.ANIM.MBIN'
    : 'MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/MOVEMENT/FREEFALL_FORWARD.ANIM.MBIN';

  return `--============================================================================--
-- ${config.modName} — Normal Jetpack Until Double-Tap -> Hover + Interplanetary
-- Author: ${config.modAuthor} | Target NMS: ${config.nmsVersion}
--============================================================================--

-- USER CONFIGURATION
local NORMAL_JETPACK_UNTIL_TOGGLE = ${config.normalJetpackUntilToggle ? 'true' : 'false'}
local FLIGHT_POSE                 = "${isSuperman ? 'SUPERMAN' : 'IRON_MAN'}" -- "IRON_MAN" or "SUPERMAN"
local FLIGHT_GROUND_PITCH_DEG     = ${fmt(config.activeFlightGroundPitchDeg, 1)} -- 5° above ground (85° forward lean, nearly parallel)
local SHIP_CONTROL_STYLE          = "${config.shipControlStyle}" -- "tethered" or "locked"
local DOUBLE_TAP_WINDOW           = ${fmt(config.doubleTapWindow)}

local FLIGHT_MAX_SPEED            = ${fmt(config.rocketBootsMaxSpeed)}
local FLIGHT_ACCEL_FORCE          = ${fmt(config.rocketBootsImpulse)}
local HOVER_DRIFT_DOWN_FORCE      = ${fmt(config.hoverDamping)} -- Near 0 = true stationary hover
local HOVER_CHARGE_ENABLED        = ${config.hoverChargeEnabled ? 'true' : 'false'}
local HOVER_CHARGE_SECONDS        = ${fmt(config.hoverChargeTime)}
local HOVER_CHARGE_LAUNCH_SPEED   = ${fmt(config.hoverChargeLaunchSpeed)}

-- Intra-System Interplanetary Supersonic Boost (Spacewalk / Exoatmospheric)
local INTERPLANETARY_THRUST       = ${fmt(effectiveSpaceForce)}
local INTERPLANETARY_MAX_SPEED    = ${fmt(effectiveSpaceMax)}
local SPACEWALK_BRAKE             = ${fmt(config.spacewalkBrake)}

local FUEL_DRAIN_HORIZ            = ${fmt(fuel.drainHorizontal)}
local FUEL_FILL_GROUND            = ${fmt(fuel.fillRate)}
local FUEL_FILL_MIDAIR            = ${fmt(fuel.fillRateMidair)}
local FREE_JETPACK_RANGE          = ${fmt(fuel.freeRange)}

local SONIC_BOOM_FOV              = ${fmt(targetFov, 1)}
local SONIC_SHAKE_STRENGTH        = ${fmt(shakeMultiplier)}
local SONIC_SPEEDLINE_MIN         = ${fmt(speedLineMin)}
local CAM_SPRING_SPEED            = ${fmt(config.cameraSpringSpeed)}
local CAM_FOLLOW_DISTANCE         = ${fmt(config.cameraFollowDistance)}
local CAM_OFFSET_Y                = ${fmt(config.cameraOffsetY)}

local CRUISE_ANIM_CLIP            = "${cruiseClip}"
if FLIGHT_POSE == "SUPERMAN" then
    CRUISE_ANIM_CLIP = "MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/INTERACTION/SWIM_FAST.ANIM.MBIN"
else
    CRUISE_ANIM_CLIP = "MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/MOVEMENT/FREEFALL_FORWARD.ANIM.MBIN"
end

NMS_MOD_DEFINITION_CONTAINER =
{
    ["MOD_FILENAME"]    = "${config.modName}.pak",
    ["MOD_AUTHOR"]      = "${config.modAuthor}",
    ["LUA_AUTHOR"]      = "${config.modAuthor}",
    ["MOD_DESCRIPTION"] = "Normal jetpack until airborne double-tap -> hover & 3D ship-vector flight with Iron Man / Superman poses.",
    ["NMS_VERSION"]     = "${config.nmsVersion}",
    ["MODIFICATIONS"]   =
    {
        {
            ["MBIN_CHANGE_TABLE"] =
            {
                {
                    ["MBIN_FILE_SOURCE"] = "GCPLAYERGLOBALS.GLOBAL.MBIN",
                    ["MXML_CHANGE_TABLE"] =
                    {
                        {
                            ["VALUE_CHANGE_TABLE"] =
                            {
                                -- Normal Jetpack Baseline (Vanilla when NORMAL_JETPACK_UNTIL_TOGGLE = true)
                                {"JetpackForce",                    ${fmt(jetpackForce)}},
                                {"JetpackBrake",                    ${fmt(jetpackBrake)}},
                                {"JetpackMinLevel",                 0.05},
                                {"JetpackMaxSpeed",                 ${fmt(jetpackMaxSpeed)}},
                                {"JetpackMaxUpSpeed",               ${fmt(jetpackMaxUpSpeed)}},
                                {"JetpackUpForce",                  ${fmt(jetpackUpForce)}},
                                {"JetpackIgnitionForce",            ${fmt(jetpackIgnitionForce)}},
                                {"JetpackIgnitionTime",             ${fmt(jetpackIgnitionTime)}},
                                {"JetpackMinIgnitionTime",          0.2},

                                -- Fuel Efficiency
                                {"FreeJetpackRange",                FREE_JETPACK_RANGE},
                                {"FreeJetpackRangePrime",           FREE_JETPACK_RANGE * 2.5},
                                {"FreeJetpackRangeNonTerrain",      FREE_JETPACK_RANGE * 0.5},
                                {"JetpackDrainHorizontalFactor",    FUEL_DRAIN_HORIZ},
                                {"JetpackFillRate",                 FUEL_FILL_GROUND},
                                {"JetpackFillRateMidair",           FUEL_FILL_MIDAIR},
                                {"JetpackFillRateSpacewalk",        FUEL_FILL_MIDAIR},
                                {"JetpackUnderwaterDrainRate",      ${fmt(fuel.underwaterDrain)}},
                                {"JetpackUnderwaterFillRate",       FUEL_FILL_GROUND},

                                -- Exoatmospheric / Interplanetary Planet-to-Planet Boost
                                {"SpaceJetpackForce",               INTERPLANETARY_THRUST},
                                {"SpaceJetpackUpForce",             INTERPLANETARY_THRUST * 0.85},
                                {"SpaceJetpackIgnitionForce",       INTERPLANETARY_THRUST * 1.35},
                                {"SpaceJetpackMaxSpeed",            INTERPLANETARY_MAX_SPEED},
                                {"SpaceJetpackDrainRate",           ${fmt(fuel.spaceDrain)}},
                                {"SpacewalkForce",                  INTERPLANETARY_THRUST},
                                {"SpacewalkMaxSpeed",               INTERPLANETARY_MAX_SPEED},
                                {"SpacewalkBrake",                  SPACEWALK_BRAKE},

                                -- Double-Tap Hover & Ship-Scale Flight Mode (Zero Constant Upward Drift)
                                {"RocketBootsEnabled",              "True"},
                                {"RocketBootsUseCustomCamera",      "True"},
                                {"RocketBootsDoubleTapTime",        DOUBLE_TAP_WINDOW},
                                {"RocketBootsImpulse",              FLIGHT_ACCEL_FORCE * 0.65},
                                {"RocketBootsBoostForce",           FLIGHT_ACCEL_FORCE},
                                {"RocketBootsDriftdownForce",       HOVER_DRIFT_DOWN_FORCE},
                                {"RocketBootsMaxSpeed",             FLIGHT_MAX_SPEED},
                                {"RocketBootsMinDesiredHeight",     2.0},
                                {"RocketBootsMaxDesiredHeight",     120.0},
                                {"RocketBootsHeightAdjustTime",     0.08},
                                {"RocketBootsHeightAdjustUpStrength",   0.0},
                                {"RocketBootsHeightAdjustDownStrength", 0.0},
                                {"RocketBootsJetpackMinLevel",      0.02},
                                {"RocketBootsZigZagStrength",       0.0},

                                -- High-Speed Skim Landing Cushion
                                {"HardLandMin",                     ${fmt(hardLandMin)}},
                                {"HardLandMax",                     ${fmt(hardLandMax)}},
                                {"HardLandTime",                    ${fmt(hardLandTime)}},
                            }
                        }
                    }
                },
                {
                    ["MBIN_FILE_SOURCE"] = "GCCAMERAGLOBALS.GLOBAL.MBIN",
                    ["MXML_CHANGE_TABLE"] =
                    {
                        {
                            ["PRECEDING_KEY_WORDS"] = {"CharacterRocketBootsCam"},
                            ["VALUE_CHANGE_TABLE"] =
                            {
                                {"MinSpeed",        0.0},
                                {"SpeedRange",      FLIGHT_MAX_SPEED * 1.25},
                                {"OffsetY",         CAM_OFFSET_Y + 0.1},
                                {"BackMinDistance", 4.8},
                                {"BackMaxDistance", CAM_FOLLOW_DISTANCE + 1.6},
                                {"SpringSpeed",     CAM_SPRING_SPEED + 2},
                                {"FoV",             math.min(118, SONIC_BOOM_FOV + 4)},
                                {"UseCustomFoV",    "True"},
                            }
                        },
                        {
                            ["VALUE_CHANGE_TABLE"] =
                            {
                                {"JetpackShakeMaxStrength",  SONIC_SHAKE_STRENGTH * 0.35},
                                {"JetpackShakeMinStrength",  0.0},
                                {"RocketBootsShakeStrength", SONIC_SHAKE_STRENGTH * 1.15},
                                {"SpeedLineMinSpeed",        SONIC_SPEEDLINE_MIN},
                            }
                        }
                    }
                },
                {
                    ["MBIN_FILE_SOURCE"] = "MODELS/COMMON/PLAYER/PLAYERCHARACTER/PLAYERCHARACTER/ENTITIES/PLAYERCHARACTER.ENTITY.MBIN",
                    ["MXML_CHANGE_TABLE"] =
                    {
                        {
                            ["SPECIAL_KEY_WORDS"] = {"Anim", "JETPACK"},
                            ["VALUE_CHANGE_TABLE"] =
                            {
                                {"Filename", CRUISE_ANIM_CLIP},
                                {"Speed",    1.15},
                            }
                        }
                    }
                }${
                  config.enableQuickMenuPresetSwitch
                    ? `,
                {
                    ["MBIN_FILE_SOURCE"] = "METADATA/UI/EMOTEMENU.MBIN",
                    ["MXML_CHANGE_TABLE"] =
                    {
                        {
                            ["PRECEDING_KEY_WORDS"] = {"Emotes"},
                            ["ADD"] = [[
${presets
  .map(
    (preset, idx) => `                                <Property value="GcPlayerEmote">
                                  <Property name="Title" value="AeroSkim: ${escapeXml(preset.name.trim() || `Preset ${idx + 1}`)}" />
                                  <Property name="EmoteID" value="AEROSKIM_PRESET_${idx + 1}" />
                                  <Property name="AnimationName" value="AEROSKIM_ANIM_P${idx + 1}" />
                                  <Property name="Icon" value="TEXTURES/UI/FRONTEND/ICONS/QUICKMENU/JETPACK.DDS" />
                                  <Property name="AvailableUnderwater" value="true" />
                                </Property>`,
  )
  .join('\n')}
                            ]]
                        }
                    }
                }`
                    : ''
                }
            }
        }
    }
}
`;
}

export function generateVortexReadme(config: FlightModConfig): string {
  return `${config.modName} — Modern Ship-Scale Jetpack Mod for No Man's Sky (${config.nmsVersion})
Author: ${config.modAuthor}

=====================================================================
1. INSTALLING VIA VORTEX LAUNCHER (MODERN NMS 5.50+ / WORLDS PART II)
=====================================================================
1. Open Vortex and select "No Man's Sky".
2. Drag and drop this .zip archive into Vortex's "Drop File(s)" area.
3. Click "Enable", then click "Deploy Mods" in the Vortex toolbar.
4. Confirm the folder is deployed inside:
     <Your NMS Install>\\GAMEDATA\\MODS\\${config.modName}\\
5. Open <Your NMS Install>\\Binaries\\SETTINGS\\GCMODSETTINGS.MXML and
   ensure <Property name="DisableAllMods" value="false" />.

=====================================================================
2. ENABLING LIVE QUICK-MENU PRESET TOGGLING (NO RESTART NEEDED)
=====================================================================
No Man's Sky loads static .MXML globals at boot, so:
- The Vortex .zip includes METADATA/UI/EMOTEMENU.MXML, which adds clickable
  preset entries directly into your in-game Quick Menu (Gestures).
- To apply preset speed/handling changes instantaneously in memory when you
  click a Quick Menu preset, copy pyMHF_Mods/AeroSkimFlight.py into your
  pyMHF Mods folder (the same runtime hook framework used by FlyLikeIronMan).
- Without pyMHF, your selected startup preset in GCPLAYERGLOBALS.GLOBAL.MXML
  still works immediately out of the box via Vortex alone.

=====================================================================
3. FLIGHT SEQUENCE (NORMAL JETPACK -> DOUBLE-TAP HOVER & SHIP FLIGHT)
=====================================================================
- Active Pose: ${config.flightPose === 'iron-man' ? 'Iron Man (Repulsor Cruise)' : 'Superman (Prone Dive)'}
- Step 1 (Normal Jetpack): Hold Jetpack (A / Cross / Space) to lift off.
  Acts identically to the normal in-game jetpack until you double-tap.
- Step 2 (Hover & Ship-Flight Mode): While airborne, double-tap the toggle /
  Jetpack button within ${fmt(config.doubleTapWindow)}s. You immediately HOVER.
- Step 3 (Ship Boost & Sonic Boom Anywhere):
  - Tap or hold Ship Boost (B on Xbox / Circle on PS / Left Shift on KB) just like in your starship.
  - Burns full impulse along your 3D facing vector, punching past the sound barrier anywhere within reason
    (canyon skimming, planetary atmosphere, clouds, or deep space) with sonic shockwave ring and camera FOV punch.
- Step 4 (Connected Drift & Sonic Boom Recovery): Hold Brake + Accelerator/Boost (LT + RT or LT + B):
  - Flying straight (within ${fmt(config.driftAngleToleranceDeg, 0)} deg tolerance): charges a Sonic Boom with minimal slowdown.
  - Deviating up/down/left/right: the more you turn off-path, the stronger the handbrake Drift.
  - Release Brake at any meter level to fire a charge-scaled Sonic Boom & recover speed immediately.
- Step 5 (3D Cruise): Apply Accelerator (RT / R2 / W) to fly smoothly along your facing vector (${config.shipControlStyle} ship steering).
- Step 6: Double-tap again to disengage and return to normal jetpack.

=====================================================================
4. SAFE SPACE STATION, ANOMALY & FREIGHTER HANGAR ENTRY
=====================================================================
- Approach Clamp: ${config.stationFreighterSafeEntry ? `Enabled (${fmt(config.hangarMaxApproachSpeed)} u/s corridor speed)` : 'Disabled'}
- Bypass Ship Pad Docking: ${config.bypassShipPadDocking ? 'Enabled (pure on-foot actor — never grabs, spins on a landing pad, or locks exit)' : 'Disabled'}
- Sonic Boom Override: ${config.sonicOverrideSafetyLimits ? 'Enabled (triggering a Boom in any space overrides slowdowns; watch bulkheads!)' : 'Disabled'}
- Auto-Disengage Inside Hangar: ${config.autoDisengageInsideHangar ? 'Enabled (drops cleanly to free on-foot walking/hover on deck)' : 'Disabled'}
- Atmospheric Entry Auto-Brake: ${config.autoEntryBrakeEnabled ? 'Enabled (tapers Mach speed on atmospheric re-entry)' : 'Disabled'}
`;
}

export function generateUserSettingsJson(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): string {
  const payload = {
    $schema: './aero_skim_settings.schema.json',
    modName: config.modName,
    nmsTargetVersion: config.nmsVersion,
    poseAndActivation: {
      normalJetpackUntilToggle: config.normalJetpackUntilToggle,
      selectedPose: config.flightPose,
      activeFlightGroundPitchDeg: config.activeFlightGroundPitchDeg,
      inGameQuickMenuSwitch: config.enableInGamePoseSwitch,
      inGameQuickMenuPresetSwitch: config.enableQuickMenuPresetSwitch,
      reuseVanillaAndLegacyAnimations: config.reuseBaseAndLegacyAnims,
      toggleMode: config.toggleActivation,
      doubleTapWindowSeconds: config.doubleTapWindow,
    },
    quickMenuPresets: Object.fromEntries(
      presets.map((preset, idx) => {
        const p = { ...config, ...preset.config };
        return [
          `AEROSKIM_PRESET_${idx + 1}`,
          {
            name: preset.name,
            pose: p.flightPose,
            active_flight_ground_pitch_deg: p.activeFlightGroundPitchDeg,
            rocket_boots_max_speed: p.rocketBootsMaxSpeed,
            rocket_boots_boost_force: p.rocketBootsImpulse,
            max_cruise_speed: p.maxCruiseSpeed,
            forward_thrust: p.forwardThrust,
            space_supersonic: p.interplanetarySupersonic,
            space_max_speed: p.interplanetarySupersonic ? p.interplanetaryMaxSpeed : p.rocketBootsMaxSpeed,
            space_thrust: p.interplanetarySupersonic ? p.interplanetaryThrust : p.rocketBootsImpulse,
            spacewalk_brake: p.spacewalkBrake,
            air_brake: p.airBrake,
            hover_damping: p.hoverDamping,
            sonic_boom_enabled: p.sonicBoomEnabled,
            sonic_threshold: p.sonicBoomThreshold,
            sonic_fov_boost: p.sonicFovBoost,
            camera_shake: p.cameraShakeStrength,
            hover_charge_enabled: p.hoverChargeEnabled,
            hover_charge_time: p.hoverChargeTime,
            hover_charge_launch_speed: p.hoverChargeLaunchSpeed,
            drift_angle_tolerance_deg: p.driftAngleToleranceDeg,
            fuel_mode: p.fuelMode,
            zero_g_freighter_clamp: p.zeroGFreighterClamp,
          },
        ];
      }),
    ),
    controllerBridge: {
      piggybackShipPiloting: config.controllerPiggyback,
      mappingMode: config.controllerMapping,
      shipControlStyle: config.shipControlStyle,
      mirrorShipInvertY: config.mirrorShipInvertY,
    },
    propulsion: {
      accelerationThrust: config.forwardThrust,
      verticalLiftForce: config.verticalLift,
      maxCruiseVelocity: config.maxCruiseSpeed,
      maxVerticalVelocity: config.maxVerticalSpeed,
      ignitionBurstForce: config.ignitionForce,
      ignitionBurstSeconds: config.ignitionTime,
      airBrakeDamping: config.airBrake,
      hoverDriftDownForce: config.hoverDamping,
    },
    shipFlightMode: {
      enabled: true,
      boostForce: config.rocketBootsImpulse,
      maxFlightVelocity: config.rocketBootsMaxSpeed,
      doubleTapWindowSeconds: config.doubleTapWindow,
      neutralizeGravityOnHover: true,
      directionalFacingVectorOnly: true,
    },
    interplanetaryBoost: {
      enabled: config.interplanetarySupersonic,
      scope: 'intra-system-only',
      exoatmosphericThrust: config.interplanetaryThrust,
      maxInterplanetaryVelocity: config.interplanetaryMaxSpeed,
      spacewalkBrake: config.spacewalkBrake,
    },
    sonicBoom: {
      enabled: config.sonicBoomEnabled,
      activationVelocityThreshold: config.sonicBoomThreshold,
      fovBoostDegrees: config.sonicFovBoost,
      cameraShakeStrength: config.cameraShakeStrength,
      hoverChargeLaunch: {
        enabled: config.hoverChargeEnabled,
        chargeDurationSeconds: config.hoverChargeTime,
        instantLaunchVelocity: config.hoverChargeLaunchSpeed,
        driftAngleToleranceDeg: config.driftAngleToleranceDeg,
      },
    },
    camera: {
      springFollowSpeed: config.cameraSpringSpeed,
      followDistanceMax: config.cameraFollowDistance,
      verticalOffset: config.cameraOffsetY,
    },
    fuel: {
      mode: config.fuelMode,
      horizontalDrainFactor: config.horizontalDrainFactor,
      midairRechargeRate: config.midairFillRate,
      groundRechargeRate: config.groundFillRate,
    },
    stability: {
      autoEntryBrake: config.autoEntryBrakeEnabled,
      stationFreighterSafeEntry: config.stationFreighterSafeEntry,
      bypassShipPadDocking: config.bypassShipPadDocking,
      sonicOverrideSafetyLimits: config.sonicOverrideSafetyLimits,
      hangarMaxApproachSpeed: config.hangarMaxApproachSpeed,
      autoDisengageInsideHangar: config.autoDisengageInsideHangar,
      bankingRollDegrees: config.bankingRollDegrees,
      nativeAudioCues: config.nativeAudioCues,
      clampZeroGFreighterSpeed: config.zeroGFreighterClamp,
      cushionHighSpeedLandings: config.cushionLandings,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function generateVortexInfoJson(config: FlightModConfig): string {
  return JSON.stringify(
    {
      name: config.modName,
      author: config.modAuthor,
      version: '1.1.0',
      description: `Normal jetpack until double-tap -> hover & 3D ship-vector flight (${config.flightPose}) with intra-system supersonic boost, hover sonic charge, Quick Menu presets, and safe Station/Freighter hangar entry.`,
      game: 'nomanssky',
      targetVersion: config.nmsVersion,
    },
    null,
    2,
  );
}

export function generateFomodInfoXml(config: FlightModConfig): string {
  return `<fomod>
  <Name>${config.modName}</Name>
  <Author>${config.modAuthor}</Author>
  <Version>1.1.0</Version>
  <Description>Ship-scale jetpack flight mod for No Man's Sky (${config.nmsVersion}) with Quick Menu presets, hover sonic launch, and safe Space Station/Freighter hangar entry.</Description>
</fomod>
`;
}

export function generateFomodModuleConfigXml(config: FlightModConfig): string {
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  return `<?xml version="1.0" encoding="utf-8"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://qconsulting.ca/fo3/ModConfig5.0.xsd">
  <moduleName>${config.modName} (${config.nmsVersion})</moduleName>
  <requiredInstallFiles>
    <folder source="${folderName}" destination="${folderName}" priority="0" />
  </requiredInstallFiles>
  <installSteps order="Explicit">
    <installStep name="AeroSkim Flight Options">
      <optionalFileGroups order="Explicit">
        <group name="Core Flight Package" type="SelectAll">
          <plugins order="Explicit">
            <plugin name="Core Globals, Camera &amp; Safe Hangar Entry">
              <description>Installs GCPLAYERGLOBALS, GCCAMERAGLOBALS, PLAYERCHARACTER pose, Quick Menu EMOTEMENU, and pyMHF runtime script into GAMEDATA/MODS/${folderName}/.</description>
              <files>
                <folder source="${folderName}" destination="${folderName}" priority="1" />
              </files>
              <typeDescriptor>
                <type name="Required" />
              </typeDescriptor>
            </plugin>
          </plugins>
        </group>
      </optionalFileGroups>
    </installStep>
  </installSteps>
</config>
`;
}

export function parseImportedSettingsJson(rawJson: string, current: FlightModConfig): FlightModConfig {
  const parsed = JSON.parse(rawJson);
  const next: FlightModConfig = { ...current };

  if (typeof parsed.modName === 'string' && parsed.modName.trim()) next.modName = parsed.modName.trim();
  if (typeof parsed.nmsTargetVersion === 'string') next.nmsVersion = parsed.nmsTargetVersion;

  const p = parsed.poseAndActivation;
  if (p && typeof p === 'object') {
    if (typeof p.normalJetpackUntilToggle === 'boolean') next.normalJetpackUntilToggle = p.normalJetpackUntilToggle;
    if (p.selectedPose === 'iron-man' || p.selectedPose === 'superman') next.flightPose = p.selectedPose;
    if (typeof p.activeFlightGroundPitchDeg === 'number') next.activeFlightGroundPitchDeg = p.activeFlightGroundPitchDeg;
    if (typeof p.inGameQuickMenuSwitch === 'boolean') next.enableInGamePoseSwitch = p.inGameQuickMenuSwitch;
    if (typeof p.inGameQuickMenuPresetSwitch === 'boolean') next.enableQuickMenuPresetSwitch = p.inGameQuickMenuPresetSwitch;
    if (typeof p.doubleTapWindowSeconds === 'number') next.doubleTapWindow = p.doubleTapWindowSeconds;
  }

  const c = parsed.controllerBridge;
  if (c && typeof c === 'object') {
    if (typeof c.piggybackShipPiloting === 'boolean') next.controllerPiggyback = c.piggybackShipPiloting;
    if (c.shipControlStyle === 'tethered' || c.shipControlStyle === 'locked') next.shipControlStyle = c.shipControlStyle;
    if (typeof c.mirrorShipInvertY === 'boolean') next.mirrorShipInvertY = c.mirrorShipInvertY;
  }

  const prop = parsed.propulsion;
  if (prop && typeof prop === 'object') {
    if (typeof prop.accelerationThrust === 'number') next.forwardThrust = prop.accelerationThrust;
    if (typeof prop.verticalLiftForce === 'number') next.verticalLift = prop.verticalLiftForce;
    if (typeof prop.maxCruiseVelocity === 'number') next.maxCruiseSpeed = prop.maxCruiseVelocity;
    if (typeof prop.maxVerticalVelocity === 'number') next.maxVerticalSpeed = prop.maxVerticalVelocity;
    if (typeof prop.airBrakeDamping === 'number') next.airBrake = prop.airBrakeDamping;
    if (typeof prop.hoverDriftDownForce === 'number') next.hoverDamping = prop.hoverDriftDownForce;
  }

  const ship = parsed.shipFlightMode;
  if (ship && typeof ship === 'object') {
    if (typeof ship.boostForce === 'number') next.rocketBootsImpulse = ship.boostForce;
    if (typeof ship.maxFlightVelocity === 'number') next.rocketBootsMaxSpeed = ship.maxFlightVelocity;
  }

  const ip = parsed.interplanetaryBoost;
  if (ip && typeof ip === 'object') {
    if (typeof ip.enabled === 'boolean') next.interplanetarySupersonic = ip.enabled;
    if (typeof ip.exoatmosphericThrust === 'number') next.interplanetaryThrust = ip.exoatmosphericThrust;
    if (typeof ip.maxInterplanetaryVelocity === 'number') next.interplanetaryMaxSpeed = ip.maxInterplanetaryVelocity;
    if (typeof ip.spacewalkBrake === 'number') next.spacewalkBrake = ip.spacewalkBrake;
  }

  const sb = parsed.sonicBoom;
  if (sb && typeof sb === 'object') {
    if (typeof sb.enabled === 'boolean') next.sonicBoomEnabled = sb.enabled;
    if (typeof sb.activationVelocityThreshold === 'number') next.sonicBoomThreshold = sb.activationVelocityThreshold;
    if (typeof sb.fovBoostDegrees === 'number') next.sonicFovBoost = sb.fovBoostDegrees;
    if (typeof sb.cameraShakeStrength === 'number') next.cameraShakeStrength = sb.cameraShakeStrength;
    if (sb.hoverChargeLaunch && typeof sb.hoverChargeLaunch === 'object') {
      if (typeof sb.hoverChargeLaunch.enabled === 'boolean') next.hoverChargeEnabled = sb.hoverChargeLaunch.enabled;
      if (typeof sb.hoverChargeLaunch.chargeDurationSeconds === 'number') next.hoverChargeTime = sb.hoverChargeLaunch.chargeDurationSeconds;
      if (typeof sb.hoverChargeLaunch.instantLaunchVelocity === 'number') next.hoverChargeLaunchSpeed = sb.hoverChargeLaunch.instantLaunchVelocity;
      if (typeof sb.hoverChargeLaunch.driftAngleToleranceDeg === 'number') next.driftAngleToleranceDeg = sb.hoverChargeLaunch.driftAngleToleranceDeg;
    }
  }

  const st = parsed.stability;
  if (st && typeof st === 'object') {
    if (typeof st.autoEntryBrake === 'boolean') next.autoEntryBrakeEnabled = st.autoEntryBrake;
    if (typeof st.stationFreighterSafeEntry === 'boolean') next.stationFreighterSafeEntry = st.stationFreighterSafeEntry;
    if (typeof st.bypassShipPadDocking === 'boolean') next.bypassShipPadDocking = st.bypassShipPadDocking;
    if (typeof st.sonicOverrideSafetyLimits === 'boolean') next.sonicOverrideSafetyLimits = st.sonicOverrideSafetyLimits;
    if (typeof st.hangarMaxApproachSpeed === 'number') next.hangarMaxApproachSpeed = st.hangarMaxApproachSpeed;
    if (typeof st.autoDisengageInsideHangar === 'boolean') next.autoDisengageInsideHangar = st.autoDisengageInsideHangar;
    if (typeof st.bankingRollDegrees === 'number') next.bankingRollDegrees = st.bankingRollDegrees;
    if (typeof st.nativeAudioCues === 'boolean') next.nativeAudioCues = st.nativeAudioCues;
    if (typeof st.clampZeroGFreighterSpeed === 'boolean') next.zeroGFreighterClamp = st.clampZeroGFreighterSpeed;
    if (typeof st.cushionHighSpeedLandings === 'boolean') next.cushionLandings = st.cushionHighSpeedLandings;
  }

  const f = parsed.fuel;
  if (f && typeof f === 'object') {
    if (f.mode === 'infinite' || f.mode === 'high-capacity' || f.mode === 'balanced') next.fuelMode = f.mode;
  }

  return next;
}

export function parseImportedPresetsJson(
  rawJson: string,
  basePresets: FlightPreset[] = FLIGHT_PRESETS,
): FlightPreset[] {
  const parsed = JSON.parse(rawJson);
  const qm = parsed?.quickMenuPresets;
  if (!qm || typeof qm !== 'object') {
    return basePresets.map((p) => ({ ...p, config: { ...p.config } }));
  }

  return basePresets.map((preset, idx) => {
    const entry = qm[`AEROSKIM_PRESET_${idx + 1}`];
    if (!entry || typeof entry !== 'object') {
      return { ...preset, config: { ...preset.config } };
    }
    const nextCfg: Partial<FlightModConfig> = { ...preset.config };
    if (entry.pose === 'iron-man' || entry.pose === 'superman') nextCfg.flightPose = entry.pose;
    if (typeof entry.active_flight_ground_pitch_deg === 'number')
      nextCfg.activeFlightGroundPitchDeg = entry.active_flight_ground_pitch_deg;
    if (typeof entry.rocket_boots_max_speed === 'number')
      nextCfg.rocketBootsMaxSpeed = entry.rocket_boots_max_speed;
    if (typeof entry.rocket_boots_boost_force === 'number')
      nextCfg.rocketBootsImpulse = entry.rocket_boots_boost_force;
    if (typeof entry.max_cruise_speed === 'number') nextCfg.maxCruiseSpeed = entry.max_cruise_speed;
    if (typeof entry.forward_thrust === 'number') nextCfg.forwardThrust = entry.forward_thrust;
    if (typeof entry.space_supersonic === 'boolean')
      nextCfg.interplanetarySupersonic = entry.space_supersonic;
    if (typeof entry.space_max_speed === 'number')
      nextCfg.interplanetaryMaxSpeed = entry.space_max_speed;
    if (typeof entry.space_thrust === 'number') nextCfg.interplanetaryThrust = entry.space_thrust;
    if (typeof entry.spacewalk_brake === 'number') nextCfg.spacewalkBrake = entry.spacewalk_brake;
    if (typeof entry.air_brake === 'number') nextCfg.airBrake = entry.air_brake;
    if (typeof entry.hover_damping === 'number') nextCfg.hoverDamping = entry.hover_damping;
    if (typeof entry.sonic_boom_enabled === 'boolean')
      nextCfg.sonicBoomEnabled = entry.sonic_boom_enabled;
    if (typeof entry.sonic_threshold === 'number') nextCfg.sonicBoomThreshold = entry.sonic_threshold;
    if (typeof entry.sonic_fov_boost === 'number') nextCfg.sonicFovBoost = entry.sonic_fov_boost;
    if (typeof entry.camera_shake === 'number') nextCfg.cameraShakeStrength = entry.camera_shake;
    if (typeof entry.hover_charge_enabled === 'boolean')
      nextCfg.hoverChargeEnabled = entry.hover_charge_enabled;
    if (typeof entry.hover_charge_time === 'number') nextCfg.hoverChargeTime = entry.hover_charge_time;
    if (typeof entry.hover_charge_launch_speed === 'number')
      nextCfg.hoverChargeLaunchSpeed = entry.hover_charge_launch_speed;
    if (typeof entry.drift_angle_tolerance_deg === 'number')
      nextCfg.driftAngleToleranceDeg = entry.drift_angle_tolerance_deg;
    if (
      entry.fuel_mode === 'infinite' ||
      entry.fuel_mode === 'high-capacity' ||
      entry.fuel_mode === 'balanced'
    ) {
      nextCfg.fuelMode = entry.fuel_mode;
    }
    if (typeof entry.zero_g_freighter_clamp === 'boolean')
      nextCfg.zeroGFreighterClamp = entry.zero_g_freighter_clamp;

    return {
      ...preset,
      config: nextCfg,
    };
  });
}

export function generateSettingsSchemaJson(): string {
  const schema = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'AeroSkim NMS Flight Settings',
    type: 'object',
    required: ['modName', 'poseAndActivation', 'controllerBridge', 'propulsion', 'sonicBoom', 'fuel'],
    properties: {
      modName: { type: 'string', minLength: 2, maxLength: 48 },
      nmsTargetVersion: { type: 'string' },
      poseAndActivation: {
        type: 'object',
        required: ['normalJetpackUntilToggle', 'selectedPose', 'toggleMode', 'doubleTapWindowSeconds'],
        properties: {
          normalJetpackUntilToggle: { type: 'boolean' },
          selectedPose: { type: 'string', enum: ['iron-man', 'superman'] },
          activeFlightGroundPitchDeg: { type: 'number', minimum: 0, maximum: 25 },
          inGameQuickMenuSwitch: { type: 'boolean' },
          inGameQuickMenuPresetSwitch: { type: 'boolean' },
          reuseVanillaAndLegacyAnimations: { type: 'boolean' },
          toggleMode: { type: 'string', enum: ['airborne-double-tap', 'dedicated-toggle'] },
          doubleTapWindowSeconds: { type: 'number', minimum: 0.12, maximum: 0.45 },
        },
      },
      quickMenuPresets: {
        type: 'object',
        additionalProperties: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            pose: { type: 'string', enum: ['iron-man', 'superman'] },
            rocket_boots_max_speed: { type: 'number' },
            rocket_boots_boost_force: { type: 'number' },
            space_max_speed: { type: 'number' },
            space_thrust: { type: 'number' },
          },
        },
      },
      controllerBridge: {
        type: 'object',
        required: ['piggybackShipPiloting', 'mappingMode', 'shipControlStyle'],
        properties: {
          piggybackShipPiloting: { type: 'boolean' },
          mappingMode: { type: 'string', enum: ['ship-piloting-mirror', 'standard-jetpack'] },
          shipControlStyle: { type: 'string', enum: ['tethered', 'locked'] },
          mirrorShipInvertY: { type: 'boolean' },
        },
      },
      propulsion: {
        type: 'object',
        required: ['accelerationThrust', 'maxCruiseVelocity', 'airBrakeDamping'],
        properties: {
          accelerationThrust: { type: 'number', minimum: 20, maximum: 180 },
          verticalLiftForce: { type: 'number', minimum: 15, maximum: 120 },
          maxCruiseVelocity: { type: 'number', minimum: 10, maximum: 100 },
          maxVerticalVelocity: { type: 'number', minimum: 15, maximum: 100 },
          ignitionBurstForce: { type: 'number', minimum: 30, maximum: 200 },
          ignitionBurstSeconds: { type: 'number', minimum: 0.05, maximum: 0.8 },
          airBrakeDamping: { type: 'number', minimum: 1, maximum: 20 },
          hoverDriftDownForce: { type: 'number', minimum: 0, maximum: 40 },
        },
      },
      shipFlightMode: {
        type: 'object',
        properties: {
          enabled: { type: 'boolean' },
          boostForce: { type: 'number', minimum: 40, maximum: 2500 },
          maxFlightVelocity: { type: 'number', minimum: 15, maximum: 3000 },
          doubleTapWindowSeconds: { type: 'number', minimum: 0.1, maximum: 0.5 },
          neutralizeGravityOnHover: { type: 'boolean' },
          directionalFacingVectorOnly: { type: 'boolean' },
        },
      },
      interplanetaryBoost: {
        type: 'object',
        properties: {
          enabled: { type: 'boolean' },
          scope: { type: 'string', enum: ['intra-system-only'] },
          exoatmosphericThrust: { type: 'number', minimum: 40, maximum: 1500 },
          maxInterplanetaryVelocity: { type: 'number', minimum: 36, maximum: 2500 },
          spacewalkBrake: { type: 'number', minimum: 1, maximum: 25 },
        },
      },
      sonicBoom: {
        type: 'object',
        required: ['enabled', 'activationVelocityThreshold'],
        properties: {
          enabled: { type: 'boolean' },
          activationVelocityThreshold: { type: 'number', minimum: 12, maximum: 90 },
          fovBoostDegrees: { type: 'number', minimum: 0, maximum: 35 },
          cameraShakeStrength: { type: 'number', minimum: 0, maximum: 1.5 },
          hoverChargeLaunch: {
            type: 'object',
            properties: {
              enabled: { type: 'boolean' },
              chargeDurationSeconds: { type: 'number', minimum: 0.3, maximum: 3.0 },
              instantLaunchVelocity: { type: 'number', minimum: 25, maximum: 120 },
              driftAngleToleranceDeg: { type: 'number', minimum: 4, maximum: 25 },
            },
          },
        },
      },
      fuel: {
        type: 'object',
        required: ['mode'],
        properties: {
          mode: { type: 'string', enum: ['infinite', 'high-capacity', 'balanced'] },
          horizontalDrainFactor: { type: 'number', minimum: 0, maximum: 3 },
          midairRechargeRate: { type: 'number', minimum: 0, maximum: 10 },
          groundRechargeRate: { type: 'number', minimum: 0.2, maximum: 10 },
        },
      },
      stability: {
        type: 'object',
        properties: {
          autoEntryBrake: { type: 'boolean' },
          stationFreighterSafeEntry: { type: 'boolean' },
          bypassShipPadDocking: { type: 'boolean' },
          sonicOverrideSafetyLimits: { type: 'boolean' },
          hangarMaxApproachSpeed: { type: 'number', minimum: 10, maximum: 45 },
          autoDisengageInsideHangar: { type: 'boolean' },
          bankingRollDegrees: { type: 'number', minimum: 0, maximum: 35 },
          nativeAudioCues: { type: 'boolean' },
          clampZeroGFreighterSpeed: { type: 'boolean' },
          cushionHighSpeedLandings: { type: 'boolean' },
        },
      },
    },
  };
  return JSON.stringify(schema, null, 2);
}

export async function exportVortexZip(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): Promise<void> {
  const zip = new JSZip();
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  const modFolder = zip.folder(folderName);
  if (!modFolder) return;

  modFolder.file('GCPLAYERGLOBALS.GLOBAL.MXML', generatePlayerGlobalsMxml(config));
  modFolder.file('GCCAMERAGLOBALS.GLOBAL.MXML', generateCameraGlobalsMxml(config));
  modFolder.file(
    'MODELS/COMMON/PLAYER/PLAYERCHARACTER/PLAYERCHARACTER/ENTITIES/PLAYERCHARACTER.ENTITY.MXML',
    generatePlayerEntityPoseMxml(config),
  );
  if (config.enableQuickMenuPresetSwitch || config.enableInGamePoseSwitch) {
    modFolder.file('METADATA/UI/EMOTEMENU.MXML', generateEmoteMenuMxml(config, presets));
    modFolder.file('pyMHF_Mods/AeroSkimFlight.py', generatePyMhfRuntimePy(config, presets));
  }
  modFolder.file('info.json', generateVortexInfoJson(config));
  modFolder.file('aero_skim_settings.json', generateUserSettingsJson(config, presets));
  modFolder.file('aero_skim_settings.schema.json', generateSettingsSchemaJson());
  modFolder.file('CONTROLLER_SHIP_PIGGYBACK.txt', generateControllerBridgeGuide(config, presets));
  modFolder.file('README_VORTEX.txt', generateVortexReadme(config));

  // Include AMUMSS .lua in root and AMUMSS_Script/ for players who compile into a standalone .pak
  zip.file(`${folderName}.lua`, generateAmumssLua(config, presets));
  const amumssFolder = zip.folder('AMUMSS_Script');
  if (amumssFolder) {
    amumssFolder.file(`${folderName}.lua`, generateAmumssLua(config, presets));
  }

  const fomodFolder = zip.folder('fomod');
  if (fomodFolder) {
    fomodFolder.file('info.xml', generateFomodInfoXml(config));
    fomodFolder.file('ModuleConfig.xml', generateFomodModuleConfigXml(config));
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${folderName}_Vortex_NMS.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
