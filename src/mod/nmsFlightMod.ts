import JSZip from 'jszip';
import { EXTERNAL_SCRIPTS } from './externalScripts.generated';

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
      activeFlightGroundPitchDeg: 5,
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
      bankingRollDegrees: 18,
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
      activeFlightGroundPitchDeg: 4,
      maxCruiseSpeed: 68,
      maxVerticalSpeed: 78,
      forwardThrust: 130,
      verticalLift: 64,
      ignitionForce: 140,
      ignitionTime: 0.18,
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
      cushionLandings: true,
      sonicBoomEnabled: true,
      sonicBoomThreshold: 40,
      sonicFovBoost: 26,
      cameraShakeStrength: 0.6,
      cameraSpringSpeed: 18,
      cameraOffsetY: 0.4,
      cameraFollowDistance: 10.5,
      fuelMode: 'infinite',
      horizontalDrainFactor: 0.0,
      midairFillRate: 3.0,
      groundFillRate: 4.0,
      bankingRollDegrees: 24,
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
      activeFlightGroundPitchDeg: 7,
      maxCruiseSpeed: 20,
      maxVerticalSpeed: 34,
      forwardThrust: 48,
      verticalLift: 34,
      ignitionForce: 72,
      ignitionTime: 0.25,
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
      cushionLandings: true,
      sonicBoomEnabled: true,
      sonicBoomThreshold: 24,
      sonicFovBoost: 10,
      cameraShakeStrength: 0.15,
      cameraSpringSpeed: 12,
      cameraOffsetY: 0.3,
      cameraFollowDistance: 7.2,
      fuelMode: 'high-capacity',
      horizontalDrainFactor: 0.15,
      midairFillRate: 0.85,
      groundFillRate: 2.0,
      bankingRollDegrees: 14,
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
      activeFlightGroundPitchDeg: 5,
      maxCruiseSpeed: 30,
      maxVerticalSpeed: 40,
      forwardThrust: 70,
      verticalLift: 36,
      ignitionForce: 92,
      ignitionTime: 0.22,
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
      cushionLandings: true,
      sonicBoomEnabled: true,
      sonicBoomThreshold: 30,
      sonicFovBoost: 15,
      cameraShakeStrength: 0.3,
      cameraSpringSpeed: 14,
      cameraOffsetY: 0.35,
      cameraFollowDistance: 8.5,
      fuelMode: 'high-capacity',
      horizontalDrainFactor: 0.25,
      midairFillRate: 1.2,
      groundFillRate: 2.5,
      bankingRollDegrees: 18,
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
  <Property name="RocketBootsDriftDownwardForce" value="${fmt(config.hoverDamping)}" />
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

  <!-- Sonic Boom Speed-Line Thresholds (cGcPlayerGlobals) -->
  <Property name="SpeedLinesSpeedMin" value="${fmt(config.sonicBoomEnabled ? config.sonicBoomThreshold : 999)}" />
  <Property name="SpeedLinesSpeedMax" value="${fmt(config.sonicBoomEnabled ? Math.max(config.sonicBoomThreshold * 2.2, config.rocketBootsMaxSpeed * 1.4) : 1200)}" />
  <Property name="SpeedLinesMinAlpha" value="${config.sonicBoomEnabled ? '0.25' : '0.0'}" />
  <Property name="SpeedLinesMaxAlpha" value="${config.sonicBoomEnabled ? '0.85' : '0.0'}" />
</Data>
`;
}

export function generateCameraGlobalsMxml(config: FlightModConfig): string {
  const baseFov = 78;
  const targetFov = config.sonicBoomEnabled
    ? Math.min(115, baseFov + config.sonicFovBoost)
    : baseFov + Math.round(config.sonicFovBoost * 0.4);
  const fovAdjust = Math.max(0, targetFov - baseFov);
  const shipShakeDamper = config.sonicBoomEnabled
    ? Math.max(0.2, 1.0 - config.cameraShakeStrength * 0.35)
    : 1.0;

  return `<?xml version="1.0" encoding="utf-8"?>
<!--
  ${config.modName} — Ship-Scale Chase Camera & Sonic Boom Override (NMS ${config.nmsVersion})
  Target: GCCAMERAGLOBALS.GLOBAL.MXML
  Keeps normal CharacterJetpackCam untouched when normalJetpackUntilToggle=true,
  and tunes CharacterRocketBootsCam + FoVAdjust / FoVSpring when Flight Mode activates.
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
    <Property name="VelocityAnticipate" value="0.15" />
    <Property name="VelocityAnticipateSpringSpeed" value="${fmt(config.cameraSpringSpeed)}" />
  </Property>

  <!-- Sonic Boom FoV & Shake Damper (cGcCameraGlobals) -->
  <Property name="FoVAdjust" value="${fmt(fovAdjust)}" />
  <Property name="FoVSpring" value="${fmt(Math.max(0.1, 1.8 / Math.max(4, config.cameraSpringSpeed)))}" />
  <Property name="ShipShakeDamper" value="${fmt(shipShakeDamper)}" />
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
  Note: Uses additive AEROSKIM_HOVER / AEROSKIM_CRUISE animations without overwriting vanilla JETPACK.
        For conflict-free merging alongside other player mods, compile via AMUMSS (${config.modName}.lua).
-->
<Data template="cTkAttachmentData">
  <Property name="Components">
    <Property name="Components" value="TkAnimationComponentData" _index="0">
      <Property name="Anims">
        <!-- Hover Animation (Engaged Immediately After Airborne Double-Tap) -->
        <Property name="Anims" value="TkAnimationData">
          <Property name="Anim" value="AEROSKIM_HOVER" />
          <Property name="Filename" value="${idleHoverClip}" />
          <Property name="AnimType" value="Loop" />
          <Property name="FrameStart" value="0" />
          <Property name="FrameEnd" value="0" />
          <Property name="StartNode" value="" />
          <Property name="ActionFrame" value="-1" />
          <Property name="Speed" value="1.0" />
          <Property name="OffsetMin" value="0" />
          <Property name="OffsetMax" value="0" />
          <Property name="Delay" value="0" />
          <Property name="Priority" value="9" />
          <Property name="Additive" value="false" />
          <Property name="Mirrored" value="false" />
          <Property name="Active" value="true" />
        </Property>

        <!-- Ship-Flight Facing Cruise Animation -->
        <Property name="Anims" value="TkAnimationData">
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
    <Property name="Components" value="GcTriggerActionComponentData">
      <Property name="States">
        <Property name="States" value="GcActionTriggerState">
          <Property name="StateID" value="AEROSKIM_POSE_TOGGLE" />
          <Property name="Triggers">
            <Property name="Triggers" value="GcActionTrigger">
              <Property name="Event" value="GcAnimFrameEvent">
                <Property name="Anim" value="POSE_TOGGLE_EMOTE" />
              </Property>
              <Property name="Action">
                <Property name="Action" value="GcPlayAnimAction">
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
  const emoteEntries = config.enableQuickMenuPresetSwitch
    ? presets
        .map((preset, idx) => {
          const emoteId = `AEROSKIM_PRESET_${idx + 1}`;
          const animName = `AEROSKIM_ANIM_P${idx + 1}`;
          const safeName = escapeXml(preset.name.trim() || `Preset ${idx + 1}`);
          return `    <!-- Quick Menu Preset ${idx + 1}: ${safeName} -->
    <Property name="Emotes" value="GcPlayerEmote">
      <Property name="Title" value="AeroSkim: ${safeName}" />
      <Property name="ChatText" value="" />
      <Property name="ChatUsesPrefix" value="false" />
      <Property name="EmoteID" value="${emoteId}" />
      <Property name="AnimationName" value="${animName}" />
      <Property name="Icon" value="TkTextureResource">
        <Property name="Filename" value="TEXTURES/UI/FRONTEND/ICONS/QUICKMENU/JETPACK.DDS" />
      </Property>
      <Property name="LinkedSpecialID" value="" />
      <Property name="AvailableUnderwater" value="true" />
      <Property name="RidingAnimationName" value="" />
      <Property name="IsPetCommand" value="false" />
      <Property name="MoveToCancel" value="false" />
    </Property>`;
        })
        .join('\n')
    : '';

  const poseEntry = config.enableInGamePoseSwitch
    ? `    <!-- Quick Menu Pose Toggle: Iron Man <-> Superman -->
    <Property name="Emotes" value="GcPlayerEmote">
      <Property name="Title" value="AeroSkim: Switch Flight Pose" />
      <Property name="ChatText" value="" />
      <Property name="ChatUsesPrefix" value="false" />
      <Property name="EmoteID" value="AEROSKIM_POSE_SWITCH" />
      <Property name="AnimationName" value="POSE_TOGGLE_EMOTE" />
      <Property name="Icon" value="TkTextureResource">
        <Property name="Filename" value="TEXTURES/UI/FRONTEND/ICONS/QUICKMENU/GESTURES.DDS" />
      </Property>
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
  Recommended: Build via AMUMSS (${config.modName}.lua) so these entries are appended cleanly
  to the vanilla Emotes array instead of replacing vanilla gestures.
  Paired with pyMHF_Mods/AeroSkimFlight.py, this live-updates GcPlayerGlobals & GcCameraGlobals
  in memory immediately with no restart required.
-->
<Data template="cGcPlayerEmoteList">
  <Property name="Emotes">
${emoteEntries}${emoteEntries && poseEntry ? '\n' : ''}${poseEntry}
  </Property>
</Data>
`;
}

export function generatePyMhfRuntimePy(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): string {
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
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
        "ground_pitch_deg": ${fmt(p.activeFlightGroundPitchDeg, 1)},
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
        "camera_spring_speed": ${fmt(p.cameraSpringSpeed)},
        "hover_charge_time": ${fmt(p.hoverChargeTime)},
        "hover_charge_launch_speed": ${fmt(p.hoverChargeLaunchSpeed)},
        "drift_angle_tolerance_deg": ${fmt(p.driftAngleToleranceDeg, 1)},
        "banking_roll_deg": ${fmt(p.bankingRollDegrees, 1)},
        "sonic_boom_enabled": ${p.sonicBoomEnabled ? 'True' : 'False'},
    },`;
    })
    .join('\n');

  return `# ==============================================================================
# ${config.modName} — Live Vector Ship-Flight Runtime, RTTI Resolver & Quick Switcher
# Framework: pyMHF + NMS.py (https://github.com/monkeyman192/pyMHF)
# Author: ${config.modAuthor} | Target NMS: ${config.nmsVersion}
#
# ARCHITECTURE (Version-Resilient NMS 5.50+ / 6.x):
#   - Uses NMS.py AOB hooks (@nms.cGcPlayer.Update.after,
#     @nms.cGcPlayerCharacterComponent.Update.after, @main_loop.before) plus
#     nmspy.globals.globals (string-scanned GcPlayerGlobals & GcCameraGlobals).
#   - Uses runtime MSVC RTTI vtable discovery (.?AVcGcPlayer@@,
#     .?AVcTkHavokCharacterController@@, .?AVcTkCharacterRigidBody@@,
#     .?AVcGcCameraManager@@) instead of hardcoded build RVAs so it survives
#     NMS patches cleanly.
#   - Writes 3D vector velocity directly to the live Havok rigid-body velocity
#     slot and steers along the live camera view matrix.
#
# INSTALLATION:
#   Place this file in your pyMHF Mods folder (e.g. <pyMHF>/Mods/AeroSkimFlight.py)
#   and run: pymhf run nmspy
#   Pair with GAMEDATA/MODS/${folderName}/ (built via AMUMSS ${folderName}.lua).
# ==============================================================================

import ctypes
import ctypes.wintypes as wt
import json
import math
import os
import re
import struct
import time
from dataclasses import dataclass
import logging

# Inside NMS.exe there is no stdout: print() output is discarded. pyMHF only captures the
# logging module (NMS.py console + Binaries/logs/pymhf-*.log), so route print() there.
_aeroskim_log = logging.getLogger("AeroSkim")


_AEROSKIM_LOG_FILE = os.path.join(
    os.environ.get("APPDATA") or os.path.expanduser("~"), "pymhf", "aeroskim_runtime.log"
)
try:
    os.makedirs(os.path.dirname(_AEROSKIM_LOG_FILE), exist_ok=True)
    with open(_AEROSKIM_LOG_FILE, "w", encoding="utf-8") as _f:
        _f.write(time.strftime("%Y-%m-%d %H:%M:%S") + " [AeroSkim] runtime module imported\\n")
except Exception:
    pass


def print(*args, sep=" ", **_kwargs):  # noqa: A001
    msg = sep.join(str(a) for a in args)
    _aeroskim_log.info(msg)
    # Also write directly to our own file, independent of pyMHF's log routing.
    try:
        with open(_AEROSKIM_LOG_FILE, "a", encoding="utf-8") as f:
            f.write(time.strftime("%H:%M:%S") + " " + msg + "\\n")
    except Exception:
        pass

try:
    import nmspy.data.basic_types as basic
    import nmspy.data.types as nms
    from nmspy.common import gameData
    from nmspy.decorators import main_loop
    from nmspy.globals import globals as nms_globals
    from pymhf import Mod
    HAS_PYMHF = True
except ImportError:
    HAS_PYMHF = False
    Mod = object
    gameData = None
    nms_globals = None
    nms = None
    basic = None

    class _Stub:
        @staticmethod
        def before(fn):
            return fn

        @staticmethod
        def after(fn):
            return fn

    main_loop = _Stub()

try:
    from pymhf.gui.decorators import BOOLEAN, gui_button
    HAS_GUI = True
except ImportError:
    HAS_GUI = False


PRESETS = {
${presetDictLines}
}

PRESET_KEYS = list(PRESETS.keys())
PHYS_LIMIT = 19968.0
GROUND_STATES = {0, 2, 7}
AIR_STATES = {8, 17}
WATER_STATES = {12, 13}
SPACE_STATE = 16


# ------------------------------------------------------------------------------
# Safe In-Process Memory & Dynamic MSVC RTTI VTable Resolver
# Finds NMS engine vtables, Havok rigid-body velocity, and Camera Manager
# view matrix at runtime without hardcoded patch RVAs.
# ------------------------------------------------------------------------------
class _MEMORY_BASIC_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("BaseAddress", ctypes.c_void_p),
        ("AllocationBase", ctypes.c_void_p),
        ("AllocationProtect", wt.DWORD),
        ("PartitionId", wt.WORD),
        ("RegionSize", ctypes.c_size_t),
        ("State", wt.DWORD),
        ("Protect", wt.DWORD),
        ("Type", wt.DWORD),
    ]


def _ptr_addr(obj) -> int:
    if not obj:
        return 0
    if isinstance(obj, int):
        return obj
    val = getattr(obj, "value", None)
    if isinstance(val, int) and val:
        return val
    try:
        return ctypes.addressof(obj.contents)
    except Exception:
        pass
    try:
        return ctypes.addressof(obj)
    except Exception:
        pass
    try:
        return ctypes.cast(obj, ctypes.c_void_p).value or 0
    except Exception:
        return 0


class _MemHelper:
    MEM_COMMIT = 0x1000
    PAGE_GUARD = 0x100
    PAGE_NOCACHE = 0x200
    PAGE_WRITECOMBINE = 0x400
    PAGE_READABLE = {0x02, 0x04, 0x08, 0x20, 0x40, 0x80}
    PAGE_WRITABLE = {0x04, 0x08, 0x40, 0x80}

    def __init__(self):
        self._k32 = ctypes.windll.kernel32 if os.name == "nt" else None
        if self._k32:
            self._k32.GetModuleHandleW.restype = ctypes.c_void_p
            self._k32.GetModuleHandleW.argtypes = [ctypes.c_wchar_p]
            self._k32.VirtualQuery.argtypes = [
                ctypes.c_void_p,
                ctypes.POINTER(_MEMORY_BASIC_INFORMATION),
                ctypes.c_size_t,
            ]
            self._k32.VirtualQuery.restype = ctypes.c_size_t

    def module_bounds(self):
        if not self._k32:
            return 0, 0
        # pyMHF already knows the main module's base and size; prefer that.
        try:
            import pymhf.core._internal as _pi
            if _pi.BASE_ADDRESS and _pi.BASE_ADDRESS > 0 and _pi.SIZE_OF_IMAGE and _pi.SIZE_OF_IMAGE > 0:
                return _pi.BASE_ADDRESS, _pi.BASE_ADDRESS + _pi.SIZE_OF_IMAGE
        except Exception:
            pass
        base = self._k32.GetModuleHandleW(None) or 0
        if not base:
            return 0, 0
        try:
            pe = struct.unpack_from("<I", ctypes.string_at(base, 0x40), 0x3C)[0]
            if ctypes.string_at(base + pe, 4) != b"PE\\x00\\x00":
                return 0, 0
            # SizeOfImage is at offset 56 of the optional header (which starts at PE + 24).
            # The old code read offset 32 (SectionAlignment = 0x1000), giving a 4 KB "module".
            size_of_image = struct.unpack_from("<I", ctypes.string_at(base + pe + 24 + 56, 4))[0]
            return base, base + size_of_image
        except Exception:
            return 0, 0

    def query(self, addr: int):
        if not self._k32 or addr < 0x10000 or addr > 0x7FFFFFFFFFFF:
            return None
        mbi = _MEMORY_BASIC_INFORMATION()
        if not self._k32.VirtualQuery(ctypes.c_void_p(addr), ctypes.byref(mbi), ctypes.sizeof(mbi)):
            return None
        return mbi

    @classmethod
    def _prot_ok(cls, mbi, writable_only: bool = False) -> bool:
        if mbi.State != cls.MEM_COMMIT or (mbi.Protect & cls.PAGE_GUARD):
            return False
        base_prot = mbi.Protect & 0xFF
        return base_prot in (cls.PAGE_WRITABLE if writable_only else cls.PAGE_READABLE)

    def is_readable(self, addr: int, size: int = 8) -> bool:
        mbi = self.query(addr)
        if mbi is None or not self._prot_ok(mbi, False):
            return False
        return (addr + size) <= ((mbi.BaseAddress or 0) + mbi.RegionSize)

    def is_writable(self, addr: int, size: int = 12) -> bool:
        mbi = self.query(addr)
        if mbi is None or not self._prot_ok(mbi, True):
            return False
        return (addr + size) <= ((mbi.BaseAddress or 0) + mbi.RegionSize)

    def iter_regions(self, start: int = 0x10000, end: int = 0x7FFFFFFFFFFF, writable_only: bool = False):
        if not self._k32:
            return
        addr = start
        while addr < end:
            mbi = self.query(addr)
            if mbi is None or mbi.RegionSize <= 0:
                break
            reg_base = mbi.BaseAddress or addr
            reg_end = min(end, reg_base + mbi.RegionSize)
            if reg_end <= addr:
                break
            if self._prot_ok(mbi, writable_only):
                yield addr, reg_end - addr
            addr = reg_end

    def read_bytes_safe(self, addr: int, size: int) -> bytes:
        """Read committed readable regions across section/page boundaries, zero-filling gaps."""
        out = []
        pos = addr
        end = addr + size
        while pos < end:
            mbi = self.query(pos)
            if mbi is None or mbi.RegionSize <= 0:
                out.append(bytes(end - pos))
                break
            reg_end = min(end, (mbi.BaseAddress or pos) + mbi.RegionSize)
            n = max(1, reg_end - pos)
            if self._prot_ok(mbi, False):
                try:
                    out.append(ctypes.string_at(pos, n))
                except Exception:
                    out.append(bytes(n))
            else:
                out.append(bytes(n))
            pos += n
        return b"".join(out)

    def u64(self, addr: int) -> int:
        if not self.is_readable(addr, 8):
            return 0
        return ctypes.c_uint64.from_address(addr).value

    def i32(self, addr: int, default: int = 0) -> int:
        if not self.is_readable(addr, 4):
            return default
        return ctypes.c_int32.from_address(addr).value

    def f32(self, addr: int, default: float = 0.0) -> float:
        if not self.is_readable(addr, 4):
            return default
        val = ctypes.c_float.from_address(addr).value
        return val if math.isfinite(val) else default

    def write_f32(self, addr: int, val: float) -> bool:
        if not self.is_writable(addr, 4) or not math.isfinite(val):
            return False
        ctypes.c_float.from_address(addr).value = val
        return True

    def vec3(self, addr: int):
        if not self.is_readable(addr, 12):
            return None
        arr = (ctypes.c_float * 3).from_address(addr)
        vals = (float(arr[0]), float(arr[1]), float(arr[2]))
        return vals if all(math.isfinite(v) for v in vals) else None

    def write_vec3(self, addr: int, vx: float, vy: float, vz: float) -> bool:
        if not self.is_writable(addr, 12):
            return False
        if not (math.isfinite(vx) and math.isfinite(vy) and math.isfinite(vz)):
            return False
        arr = (ctypes.c_float * 3).from_address(addr)
        arr[0], arr[1], arr[2] = vx, vy, vz
        return True


class _RttiResolver:
    def __init__(self, mem: _MemHelper):
        self._mem = mem
        self._base = 0
        self._end = 0
        self._img = None
        self._vtables = {}
        self._rtti_missing_logged = set()
        self.deep_scan = False

    def _ensure_image(self) -> bool:
        if self._img is not None:
            return True
        base, end = self._mem.module_bounds()
        if not base or end <= base:
            return False
        self._base, self._end = base, end
        # Exact VirtualQuery region-by-region read so .rdata / .data PE sections
        # across 1MB boundaries are never discarded as zeros.
        self._img = self._mem.read_bytes_safe(base, end - base)
        return len(self._img) == (end - base)

    def vtables_for(self, class_name: str) -> list:
        if class_name in self._vtables:
            return self._vtables[class_name]
        # The full-image RTTI search (and the heap / camera scans that depend on its result)
        # runs on the game's main thread and froze NMS long enough to be killed as a HANG
        # once module bounds were correct. Disabled unless explicitly enabled.
        if not self.deep_scan:
            self._vtables[class_name] = []
            return []
        out = []
        if not self._ensure_image():
            return out
        needle = f".?AV{class_name}@@".encode("ascii") + b"\\x00"
        for m in re.finditer(re.escape(needle), self._img):
            td_rva = m.start() - 16
            if td_rva < 0:
                continue
            for c in re.finditer(re.escape(struct.pack("<I", td_rva)), self._img):
                col = c.start() - 12
                if col < 0 or struct.unpack_from("<I", self._img, col)[0] != 1:
                    continue
                for v in re.finditer(re.escape(struct.pack("<Q", self._base + col)), self._img):
                    vt = self._base + v.start() + 8
                    if vt not in out:
                        out.append(vt)
        self._vtables[class_name] = out
        return out

    def is_a(self, obj_ptr: int, class_name: str) -> bool:
        if not obj_ptr:
            return False
        vt = self._mem.u64(obj_ptr)
        if not vt:
            return False
        vts = self.vtables_for(class_name)
        if vts:
            return vt in vts
        # Shipping builds can strip RTTI type names, which made every check fail and the
        # player was never found. Fall back to "vtable points into NMS.exe".
        if class_name not in self._rtti_missing_logged:
            self._rtti_missing_logged.add(class_name)
            print(f"[AeroSkim] {class_name}: using module-bounds vtable check (deep RTTI scan off)")
        if not self._base:
            base, end = self._mem.module_bounds()  # cheap: no image read
            if base and end > base:
                self._base, self._end = base, end
        return bool(self._base and self._base <= vt < self._end)

    def find_instances(self, class_name: str, max_hits: int = 128) -> list:
        vts = self.vtables_for(class_name)
        if not vts:
            return []
        needles = [struct.pack("<Q", vt) for vt in vts]
        hits = []
        chunk_sz = 1 << 20
        for reg_addr, reg_size in self._mem.iter_regions(0x10000, 0x7FFFFFFFFFFF, writable_only=True):
            off = 0
            while off < reg_size:
                n = min(chunk_sz, reg_size - off)
                if not self._mem.is_readable(reg_addr + off, n):
                    break
                buf = ctypes.string_at(reg_addr + off, n)
                for ndl in needles:
                    pos = buf.find(ndl)
                    while pos >= 0:
                        if pos % 8 == 0:
                            hits.append(reg_addr + off + pos)
                            if len(hits) >= max_hits:
                                return hits
                        pos = buf.find(ndl, pos + 8)
                off += n
        return hits


class _WaterSpeedLifter:
    """Ported from FLIM waterspeed.py: removes the 19 u/s underwater cap while flying."""

    LIFT = 2000.0
    FIELDS = {0x18: 8.0, 0x1C: 15.0, 0x20: 8.0}
    CHECKS = {0x00: 1025.0, 0x40: -20.0, 0x48: 0.3}

    def __init__(self, mem: _MemHelper):
        self._mem = mem
        self.addr = 0
        self.orig = {}
        self.lifted = False
        self._scanned = False

    def _ok(self, addr: int) -> bool:
        for o, want in self.CHECKS.items():
            v = self._mem.f32(addr + o, float("nan"))
            if not math.isfinite(v) or abs(v - want) > 1e-3:
                return False
        for o in self.FIELDS:
            v = self._mem.f32(addr + o, -1.0)
            if not (0.0 < v <= self.LIFT):
                return False
        return True

    def ensure(self) -> bool:
        if self.addr:
            return True
        if self._scanned:
            return False
        self._scanned = True
        base, end = self._mem.module_bounds()
        if not base or end <= base:
            return False
        pat = struct.pack("<2f", 1025.0, 15.0)
        for reg_addr, reg_size in self._mem.iter_regions(base, end, writable_only=True):
            try:
                buf = ctypes.string_at(reg_addr, reg_size)
            except Exception:
                continue
            i = buf.find(pat)
            while i >= 0:
                if i % 4 == 0 and self._ok(reg_addr + i):
                    self.addr = reg_addr + i
                    for o, dflt in self.FIELDS.items():
                        v = self._mem.f32(self.addr + o, dflt)
                        self.orig[o] = dflt if v >= self.LIFT else v
                    return True
                i = buf.find(pat, i + 4)
        return False

    def set_lifted(self, flying: bool):
        want = bool(flying)
        if want == self.lifted or not self.ensure():
            return
        if not self._ok(self.addr):
            return
        ok = True
        for o, dflt in self.FIELDS.items():
            val = self.LIFT if want else self.orig.get(o, dflt)
            ok = self._mem.write_f32(self.addr + o, val) and ok
        if ok:
            self.lifted = want


def _vdot(a, b) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _vcross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def _vlen(v) -> float:
    return math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])


def _vunit(v):
    n = _vlen(v)
    return (v[0] / n, v[1] / n, v[2] / n) if n > 1e-6 else (0.0, 0.0, 0.0)


def _vflat(v, up):
    d = _vdot(v, up)
    h = (v[0] - up[0] * d, v[1] - up[1] * d, v[2] - up[2] * d)
    n = _vlen(h)
    return (h[0] / n, h[1] / n, h[2] / n) if n > 1e-6 else None


def _vturn_about(a, ang: float, up):
    c, s = math.cos(ang), math.sin(ang)
    k = _vcross(up, a)
    return (
        a[0] * c + k[0] * s,
        a[1] * c + k[1] * s,
        a[2] * c + k[2] * s,
    )


def _slerp_dir(a, b, max_ang: float):
    c = max(-1.0, min(1.0, _vdot(a, b)))
    ang = math.acos(c)
    if ang <= max_ang:
        return b
    perp = (b[0] - a[0] * c, b[1] - a[1] * c, b[2] - a[2] * c)
    n = _vlen(perp)
    if n < 1e-6:
        return a
    s = math.sin(max_ang) / n
    co = math.cos(max_ang)
    return (a[0] * co + perp[0] * s, a[1] * co + perp[1] * s, a[2] * co + perp[2] * s)


class _SteerController:
    """Ported from FLIM Steer + level-horizon deadzone & camera snap rejection."""

    LEVEL_DEADZONE = math.radians(10.0)
    LOOK_PITCH_FULL = math.radians(28.0)
    YAW_RATE_MAX = math.radians(720.0)
    PITCH_RATE_MAX = math.radians(270.0)
    PITCH_LIMIT = math.radians(85.0)
    SNAP_ANGLE = math.radians(60.0)
    SNAP_CONFIRM = 0.05
    HEAD_HOLD = math.sin(math.radians(3.0))
    CAM_SMOOTH = 0.04

    def __init__(self, up=(0.0, 1.0, 0.0)):
        self.up = _vunit(up)
        self.head = None
        self.head_known = False
        self.pitch = 0.0
        self.view = None
        self.view_t = 0.0
        self.cand = None
        self.cand_since = 0.0
        self.yaw_sign = 1.0

    def reset(self, up):
        self.up = _vunit(up)
        self.head = None
        self.head_known = False
        self.pitch = 0.0
        self.view = None
        self.cand = None

    def set_up(self, up):
        self.up = _vunit(up)
        if self.head is not None:
            h = _vflat(self.head, self.up)
            self.head = h if h is not None else _vflat((1.0, 0.0, 0.0), self.up) or (1.0, 0.0, 0.0)

    def _accept(self, view, now: float):
        if view is None:
            return self.view
        n = _vlen(view)
        if not (0.5 < n < 2.0):
            return self.view
        v = (view[0] / n, view[1] / n, view[2] / n)
        if self.view is None or _vdot(v, self.view) > math.cos(min(math.pi, self.SNAP_ANGLE + math.radians(1500.0) * (now - self.view_t))):
            self.view, self.view_t, self.cand = v, now, None
        elif self.cand is None:
            self.cand, self.cand_since = v, now
        elif now - self.cand_since >= self.SNAP_CONFIRM:
            self.view, self.view_t, self.cand = v, now, None
        return self.view

    def _deadzone_pitch(self, p: float) -> float:
        a = abs(p)
        if a <= self.LEVEL_DEADZONE:
            return 0.0
        if a < self.LOOK_PITCH_FULL:
            a = (a - self.LEVEL_DEADZONE) * self.LOOK_PITCH_FULL / (self.LOOK_PITCH_FULL - self.LEVEL_DEADZONE)
        return math.copysign(min(a, self.PITCH_LIMIT), p)

    def update(self, dt: float, view, now: float, apply_deadzone: bool = True):
        up = self.up
        v = self._accept(view, now)
        ease = 1.0 - math.exp(-dt / self.CAM_SMOOTH)
        if v is not None:
            d = max(-1.0, min(1.0, _vdot(v, up)))
            s = math.sqrt(max(0.0, 1.0 - d * d))
            h = _vflat(v, up)
            if h is not None and s > self.HEAD_HOLD and not self.head_known:
                self.head, self.head_known = h, True
            elif h is not None and self.head_known and self.head is not None:
                x = min(max((s - self.HEAD_HOLD) / max(self.HEAD_HOLD, 1e-4), 0.0), 1.0)
                err = math.atan2(_vdot(_vcross(self.head, h), up), _vdot(self.head, h))
                if abs(err) > math.pi - 0.05 and math.copysign(1.0, err) != self.yaw_sign:
                    err = self.yaw_sign * (2.0 * math.pi - abs(err))
                step = err * ease * x * x * (3.0 - 2.0 * x)
                step = max(-self.YAW_RATE_MAX * dt, min(self.YAW_RATE_MAX * dt, step))
                if abs(step) > 1e-6:
                    self.yaw_sign = math.copysign(1.0, step)
                self.head = _vunit(_vturn_about(self.head, step, up))
            pt = max(-self.PITCH_LIMIT, min(self.PITCH_LIMIT, math.atan2(d, s)))
            gap = (pt - self.pitch) * ease
            self.pitch += max(-self.PITCH_RATE_MAX * dt, min(self.PITCH_RATE_MAX * dt, gap))

        if self.head is None:
            self.head = _vflat((1.0, 0.0, 0.0), up) or _vflat((0.0, 0.0, 1.0), up) or (1.0, 0.0, 0.0)
        head = _vflat(self.head, up) or self.head
        self.head = head
        p = self._deadzone_pitch(self.pitch) if apply_deadzone else self.pitch
        cp, sp = math.cos(p), math.sin(p)
        fwd = _vunit((head[0] * cp + up[0] * sp, head[1] * cp + up[1] * sp, head[2] * cp + up[2] * sp))
        right = _vunit(_vcross(head, up))
        cam_up = _vunit((up[0] * cp - head[0] * sp, up[1] * cp - head[1] * sp, up[2] * cp - head[2] * sp))
        return fwd, right, cam_up


# ------------------------------------------------------------------------------
# Native Windows Input Polling (XInput Controller + Keyboard)
# Allows LT/RT/B/A/Stick & KB controls to drive on-foot Ship-Flight directly
# without relying on NMS's ShipControls Steam Input action set while on foot.
# ------------------------------------------------------------------------------
class _XInputGamepad(ctypes.Structure):
    _fields_ = [
        ("wButtons", ctypes.c_ushort),
        ("bLeftTrigger", ctypes.c_ubyte),
        ("bRightTrigger", ctypes.c_ubyte),
        ("sThumbLX", ctypes.c_short),
        ("sThumbLY", ctypes.c_short),
        ("sThumbRX", ctypes.c_short),
        ("sThumbRY", ctypes.c_short),
    ]


class _XInputState(ctypes.Structure):
    _fields_ = [
        ("dwPacketNumber", ctypes.c_ulong),
        ("Gamepad", _XInputGamepad),
    ]


class _Bridge:
    """Shared memory with the external AeroSkim flight process (Suit). The in-game side finds the
    pointers (survives game updates without hard-coded addresses) and publishes them each frame;
    the external process does the flying. Layout must match aeroskim_flight.py."""
    TAG = "AeroSkimBridge_v1"
    SIZE = 256
    HEAD = struct.Struct("<4sIQdQQQii3f3f3f3f3f")
    EXT = struct.Struct("<dii")
    EXT_OFF = 192

    def __init__(self):
        self.mm = None
        self.seq = 0
        try:
            import mmap
            self.mm = mmap.mmap(-1, self.SIZE, tagname=self.TAG)
        except Exception as exc:
            print(f"[AeroSkim] Bridge unavailable ({exc}); external Suit disabled")

    def publish(self, player, vel, comp, char_state, flags, up, fwd, right, cam_up, pos):
        if self.mm is None:
            return
        self.seq += 1
        try:
            self.HEAD.pack_into(self.mm, 0, b"AERO", 1, self.seq, time.time(), player or 0, vel or 0,
                                comp or 0, int(char_state), int(flags), *up, *fwd, *right, *cam_up, *pos)
        except Exception:
            pass

    def external(self):
        """Returns (alive, flying) from the external process' heartbeat block."""
        if self.mm is None:
            return False, False
        try:
            t, flying, _ = self.EXT.unpack_from(self.mm, self.EXT_OFF)
        except Exception:
            return False, False
        return t > 0.0 and abs(time.time() - t) < 1.5, bool(flying)

    def pad_mask(self):
        """Pad buttons the external flight uses (XInput bits, LT=0x10000, RT=0x20000)."""
        if self.mm is None:
            return 0
        try:
            return struct.unpack_from("<I", self.mm, 216)[0]
        except Exception:
            return 0


class _SteamInputBlock:
    """Fly Like Iron Man's Steam Input hook: NMS reads the controller through Steam Input, so while
    the Suit flies we swallow the game actions on the buttons it uses (RT would fire, A would jump,
    B would swap...). Patches one slot of ISteamInput's vtable (GetDigitalActionData) - Steam's API,
    not a game address, so game updates don't break it. Only acts in the on-foot action set."""
    DIGITAL_DATA = 17
    FN = dict(get_ctrls=6, set_handle=9, cur_set=11, layers=15, digital=16)
    NATIVE = {
        0x1000: ("jump", "interactsecondary"),
        0x2000: ("swap_secondary", "back"),
        0x4000: ("interact", "placemarker", "tagmarker", "reload"),
        0x8000: ("swap_weapon",),
        0x0100: ("alt_fire", "alt_down"),
        0x0200: ("melee", "alt_up"),
        0x0040: ("scan",),
        0x0080: ("zoom", "deconstruct", "Run"),
        0x10000: ("analysis",),
        0x20000: ("fire", "terrain_edit", "binoc_scan"),
    }

    def __init__(self):
        self.d = None
        self.gave_up = os.name != "nt"
        self.want = False
        self.blocked = frozenset()
        self.held = set()
        self.used = None
        self.n_block = 0
        self.next_t = 0.0
        self.ctx = (0.0, None, False)
        self.err = False

    @staticmethod
    def _fn(vt, i, restype, *args):
        return ctypes.CFUNCTYPE(restype, ctypes.c_void_p, *args)(ctypes.c_uint64.from_address(vt + 8 * i).value)

    def _protect_write(self, slot, value):
        k32 = ctypes.windll.kernel32
        k32.VirtualProtect.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_uint32, ctypes.POINTER(ctypes.c_uint32)]
        k32.VirtualProtect.restype = ctypes.c_bool
        old = ctypes.c_uint32()
        if not k32.VirtualProtect(ctypes.c_void_p(slot), 8, 0x04, ctypes.byref(old)):
            return False
        ctypes.c_uint64.from_address(slot).value = value
        k32.VirtualProtect(ctypes.c_void_p(slot), 8, old.value, ctypes.byref(ctypes.c_uint32()))
        return True

    def _install(self):
        k32 = ctypes.windll.kernel32
        sa = ctypes.WinDLL("steam_api64.dll")
        sa.SteamAPI_GetHSteamUser.restype = ctypes.c_int32
        sa.SteamInternal_FindOrCreateUserInterface.restype = ctypes.c_void_p
        sa.SteamInternal_FindOrCreateUserInterface.argtypes = [ctypes.c_int32, ctypes.c_char_p]
        it = sa.SteamInternal_FindOrCreateUserInterface(sa.SteamAPI_GetHSteamUser(), b"SteamInput006")
        if not it:
            print("[AeroSkim] controller: Steam Input not available - pad game actions are not hidden while flying")
            return None
        vt = ctypes.c_uint64.from_address(it).value
        slot = vt + 8 * self.DIGITAL_DATA
        orig = ctypes.c_uint64.from_address(slot).value
        k32.GetModuleHandleW.restype = ctypes.c_void_p
        k32.GetModuleHandleExW.argtypes = [ctypes.c_uint32, ctypes.c_void_p, ctypes.POINTER(ctypes.c_void_p)]
        k32.GetModuleHandleExW.restype = ctypes.c_bool
        sc = k32.GetModuleHandleW("steamclient64.dll")
        hmod = ctypes.c_void_p()
        if not sc or not k32.GetModuleHandleExW(6, ctypes.c_void_p(orig), ctypes.byref(hmod)) or hmod.value != sc:
            print("[AeroSkim] controller: Steam Input table not as expected - pad game actions are not hidden")
            return None
        d = dict(it=it, slot=slot, orig=orig, laybuf=(ctypes.c_uint64 * 16)())
        d["get_ctrls"] = self._fn(vt, self.FN["get_ctrls"], ctypes.c_int, ctypes.c_void_p)
        d["set_handle"] = self._fn(vt, self.FN["set_handle"], ctypes.c_uint64, ctypes.c_char_p)
        d["cur_set"] = self._fn(vt, self.FN["cur_set"], ctypes.c_uint64, ctypes.c_uint64)
        d["layers"] = self._fn(vt, self.FN["layers"], ctypes.c_int, ctypes.c_uint64, ctypes.c_void_p)
        d["digital"] = self._fn(vt, self.FN["digital"], ctypes.c_uint64, ctypes.c_char_p)
        proto = ctypes.CFUNCTYPE(ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_uint64, ctypes.c_uint64)
        d["orig_fn"] = proto(orig)
        d["onfoot"] = d["set_handle"](it, b"OnFootControls")
        if not d["onfoot"] or not d["digital"](it, b"melee"):
            print("[AeroSkim] controller: Steam Input doesn't know the on-foot actions - pad game actions are not hidden")
            return None
        ctrls = (ctypes.c_uint64 * 16)()
        if d["get_ctrls"](it, ctypes.addressof(ctrls)) <= 0:
            return False  # no controller yet: try again later
        buf = (ctypes.c_ubyte * 8)(0xAA, 0xAA, 0xAA, 0xAA)
        r = d["orig_fn"](it, ctypes.addressof(buf), ctrls[0], d["digital"](it, b"melee"))
        if r != ctypes.addressof(buf) or buf[0] > 1 or buf[1] > 1:
            print(f"[AeroSkim] controller: GetDigitalActionData not as expected ({buf[0]}, {buf[1]}) - not hooking")
            return None

        def thunk(this, ret, ctrl, act, _self=self, _d=d):
            r_ = _d["orig_fn"](this, ret, ctrl, act)
            if ret:
                try:
                    _self._logic(_d, ctrl, act, ret)
                except Exception:
                    pass
            return r_

        d["cb"] = proto(thunk)
        d["cb_addr"] = ctypes.cast(d["cb"], ctypes.c_void_p).value
        if not self._protect_write(slot, d["cb_addr"]):
            return None
        import atexit
        atexit.register(lambda: self._protect_write(slot, orig))
        print("[AeroSkim] controller: pad game actions will be hidden while the Suit flies (Steam Input)")
        return d

    def _on_foot(self, d, ctrl):
        t_, c_, ok_ = self.ctx
        now = time.perf_counter()
        if c_ == ctrl and now - t_ < 0.05:
            return ok_
        try:
            ok_ = (d["cur_set"](d["it"], ctrl) == d["onfoot"]
                   and d["layers"](d["it"], ctrl, ctypes.addressof(d["laybuf"])) == 0)
        except Exception:
            ok_ = False
        self.ctx = (now, ctrl, ok_)
        return ok_

    def _logic(self, d, ctrl, act, ret):
        if act not in self.blocked and act not in self.held:
            return
        st = ctypes.c_ubyte.from_address(ret)
        if act in self.blocked and self.want and self._on_foot(d, ctrl):
            if st.value:
                if act not in self.held:
                    self.n_block += 1
                self.held.add(act)
                st.value = 0
        elif act in self.held:
            # Keep a press that started while flying swallowed until the button is let go.
            if st.value:
                st.value = 0
            else:
                self.held.discard(act)

    def update(self, now, want, used):
        self.want = bool(want and used)
        if now < self.next_t or self.gave_up:
            return
        self.next_t = now + 0.25
        try:
            if self.d is None:
                if not self.want:
                    return
                d = self._install()
                if d is None:
                    self.gave_up = True
                if not d:
                    return
                self.d = d
            d = self.d
            if ctypes.c_uint64.from_address(d["slot"]).value != d["cb_addr"]:
                self._protect_write(d["slot"], d["cb_addr"])
            if used != self.used:
                names = [nm for bit, acts in self.NATIVE.items() if used & bit for nm in acts]
                hs = set()
                for nm in names:
                    hnd = d["digital"](d["it"], nm.encode())
                    if hnd:
                        hs.add(hnd)
                self.blocked, self.used = frozenset(hs), used
                if used:
                    print(f"[AeroSkim] controller: while flying the game ignores: {', '.join(names)}")
        except Exception as exc:
            if not self.err:
                self.err = True
                print(f"[AeroSkim] controller: hiding pad game actions failed ({exc})")


class _SpaceHold:
    """Holds Space with a synthetic scancode key-down while flying (as Fly Like Iron Man does) so
    the game stays in its jetpack state and stops applying walk/gravity physics over our velocity."""
    SCAN_SPACE = 0x39

    def __init__(self):
        self.held = False
        self.pressed_at = 0.0
        self._user32 = None
        if os.name == "nt":
            try:
                self._user32 = ctypes.windll.user32
            except Exception:
                self._user32 = None

    def _send(self, up: bool) -> None:
        if not self._user32:
            return
        class _KI(ctypes.Structure):
            _fields_ = [("wVk", ctypes.c_ushort), ("wScan", ctypes.c_ushort), ("dwFlags", ctypes.c_ulong),
                        ("time", ctypes.c_ulong), ("dwExtraInfo", ctypes.c_size_t)]
        class _U(ctypes.Union):
            _fields_ = [("ki", _KI), ("pad", ctypes.c_byte * 32)]
        class _IN(ctypes.Structure):
            _fields_ = [("type", ctypes.c_ulong), ("u", _U)]
        flags = 0x0008 | (0x0002 if up else 0)  # KEYEVENTF_SCANCODE | KEYEVENTF_KEYUP
        inp = _IN(type=1)
        inp.u.ki = _KI(0, self.SCAN_SPACE, flags, 0, 0)
        try:
            self._user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(_IN))
        except Exception:
            pass

    def press(self, now: float) -> None:
        self._send(False)
        self.held, self.pressed_at = True, now

    def release(self) -> None:
        if self.held:
            self._send(True)
        self.held = False


class _InputPoller:
    XINPUT_GAMEPAD_A = 0x1000
    XINPUT_GAMEPAD_B = 0x2000
    XINPUT_GAMEPAD_LEFT_SHOULDER = 0x0100
    XINPUT_GAMEPAD_RIGHT_SHOULDER = 0x0200

    VK_SPACE = 0x20
    VK_SHIFT = 0x10
    VK_E = 0x45
    VK_C = 0x43
    VK_Q = 0x51
    VK_W = 0x57
    VK_S = 0x53
    VK_A = 0x41
    VK_D = 0x44
    VK_B = 0x42
    VK_R = 0x52
    VK_F = 0x46
    VK_F5 = 0x74
    VK_F6 = 0x75
    VK_HOME = 0x24
    VK_F8 = 0x77

    def __init__(self):
        self._user32 = None
        self._xinput = None
        if os.name == "nt":
            try:
                self._user32 = ctypes.windll.user32
            except Exception:
                self._user32 = None
            for dll_name in ("xinput1_4", "xinput1_3", "xinput9_1_0"):
                try:
                    dll = getattr(ctypes.windll, dll_name)
                    dll.XInputGetState.argtypes = [ctypes.c_ulong, ctypes.POINTER(_XInputState)]
                    dll.XInputGetState.restype = ctypes.c_ulong
                    self._xinput = dll
                    break
                except Exception:
                    continue

    def key_down(self, vk: int) -> bool:
        if not self._user32:
            return False
        return bool(self._user32.GetAsyncKeyState(vk) & 0x8000)

    @staticmethod
    def _norm_axis(raw: int, deadzone: int = 5200) -> float:
        if abs(raw) <= deadzone:
            return 0.0
        sign = 1.0 if raw > 0 else -1.0
        return sign * min(1.0, (abs(raw) - deadzone) / (32767.0 - deadzone))

    def poll(self, invert_y: bool = False) -> dict:
        out = {
            "jump": self.key_down(self.VK_SPACE),
            "toggle_key": self.key_down(self.VK_F8),
            "diag_key": self.key_down(self.VK_HOME),
            "preset_cycle": self.key_down(self.VK_F5),
            "pose_cycle": self.key_down(self.VK_F6),
            "boost": self.key_down(self.VK_SHIFT) or self.key_down(self.VK_B),
            "throttle": 1.0 if self.key_down(self.VK_E) else 0.0,
            "brake": 1.0 if (self.key_down(self.VK_C) or self.key_down(self.VK_Q)) else 0.0,
            "yaw": (1.0 if self.key_down(self.VK_D) else 0.0) - (1.0 if self.key_down(self.VK_A) else 0.0),
            "pitch": (1.0 if self.key_down(self.VK_W) else 0.0) - (1.0 if self.key_down(self.VK_S) else 0.0),
            "strafe_y": (1.0 if self.key_down(self.VK_R) else 0.0) - (1.0 if self.key_down(self.VK_F) else 0.0),
        }
        if invert_y:
            out["pitch"] = -out["pitch"]

        if self._xinput is not None:
            state = _XInputState()
            for idx in range(4):
                if self._xinput.XInputGetState(idx, ctypes.byref(state)) == 0:
                    gp = state.Gamepad
                    out["jump"] = out["jump"] or bool(gp.wButtons & self.XINPUT_GAMEPAD_A)
                    out["boost"] = out["boost"] or bool(gp.wButtons & self.XINPUT_GAMEPAD_B)
                    rt = gp.bRightTrigger / 255.0
                    lt = gp.bLeftTrigger / 255.0
                    if rt > 0.08:
                        out["throttle"] = max(out["throttle"], rt)
                    if lt > 0.08:
                        out["brake"] = max(out["brake"], lt)
                    lx = self._norm_axis(gp.sThumbLX)
                    ly = self._norm_axis(gp.sThumbLY)
                    if abs(lx) > 0.01:
                        out["yaw"] = lx
                    if abs(ly) > 0.01:
                        out["pitch"] = -ly if invert_y else ly
                    if gp.wButtons & self.XINPUT_GAMEPAD_RIGHT_SHOULDER:
                        out["strafe_y"] = 1.0
                    elif gp.wButtons & self.XINPUT_GAMEPAD_LEFT_SHOULDER:
                        out["strafe_y"] = -1.0
                    break
        return out


@dataclass
class AeroSkimRuntimeState:
    active_preset_id: str = "AEROSKIM_PRESET_1"
    active_pose: str = "${config.flightPose}"
    ship_control: str = "${config.shipControlStyle}"
    ship_flight_mode: bool = False
    hover_charge: float = 0.0
    was_charging: bool = False
    is_drifting: bool = False
    drift_intensity: float = 0.0
    drift_angle_tolerance_deg: float = ${fmt(config.driftAngleToleranceDeg, 1)}
    pre_drift_speed: float = 0.0
    ground_pitch_deg: float = ${fmt(config.activeFlightGroundPitchDeg, 1)}
    double_tap_window: float = ${fmt(config.doubleTapWindow)}
    hold_space_in_flight: bool = True
    invert_y: bool = ${config.mirrorShipInvertY ? 'True' : 'False'}
    normal_jetpack_until_toggle: bool = ${config.normalJetpackUntilToggle ? 'True' : 'False'}
    auto_entry_brake: bool = ${config.autoEntryBrakeEnabled ? 'True' : 'False'}
    station_freighter_safe_entry: bool = ${config.stationFreighterSafeEntry ? 'True' : 'False'}
    bypass_ship_pad_docking: bool = ${config.bypassShipPadDocking ? 'True' : 'False'}
    sonic_override_safety_limits: bool = ${config.sonicOverrideSafetyLimits ? 'True' : 'False'}
    hangar_max_approach_speed: float = ${fmt(config.hangarMaxApproachSpeed)}
    auto_disengage_inside_hangar: bool = ${config.autoDisengageInsideHangar ? 'True' : 'False'}
    banking_roll_deg: float = ${fmt(config.bankingRollDegrees, 1)}
    native_audio_cues: bool = ${config.nativeAudioCues ? 'True' : 'False'}
    hover_charge_enabled: bool = ${config.hoverChargeEnabled ? 'True' : 'False'}
    fuel_mode: str = "${config.fuelMode}"
    allow_experimental_facing_write: bool = True  # 0x3480 == NMS.py cGcPlayer.mFacingDir
    in_hangar_corridor: bool = False
    sonic_override_active: bool = False
    vel_x: float = 0.0
    vel_y: float = 0.0
    vel_z: float = 0.0


class AeroSkimFlightMod(Mod):
    __author__ = "${config.modAuthor}"
    __description__ = "Hardened vector ship-flight jetpack, RTTI velocity steering, Quick Switch presets, & safe hangar entry."
    __version__ = "2.1.0"

    def __init__(self):
        super().__init__()
        self.state = AeroSkimRuntimeState()
        self._mem = _MemHelper()
        self._rtti = _RttiResolver(self._mem)
        self._input = _InputPoller()
        self._water_speed = _WaterSpeedLifter(self._mem)
        self._steer = _SteerController()
        self._last_frame_time = time.perf_counter()
        self._flight_on_since = 0.0
        self._prev_jump = False
        self._space_hold = _SpaceHold()
        self._hold_tap_t = 0.0
        self._bridge = _Bridge()
        self._si_block = _SteamInputBlock()
        self._ext_alive = False
        self._prev_f8 = False
        self._prev_f7 = False
        self._prev_f5 = False
        self._prev_f6 = False
        self._last_jump_down = 0.0
        self._grounded_since = 0.0
        self._player_ptr = 0
        self._comp_ptr = 0
        self._comp_verified = False
        self._body_ptr = 0
        self._vel_ptr = 0
        self._body_cands = []
        self._refind_next = 0.0
        self._refind_samples = []
        self._cam_mat_ptr = 0
        self._cam_scan_next = 0.0
        self._cam_check_next = 0.0
        self._cam_misses = 0
        self._cam_best_miss = 1e30
        self._cam_miss_log_next = 0.0
        self._tank_full = 6.0
        self._in_cockpit = False
        self._base_fov = None
        self._base_center_start = None
        self._base_fuel_snapshot = None
        self._facing_verified = False
        self._logged_ready = False
        self._settings_mtime = 0.0
        self._settings_path = self._find_settings_path()
        self._warned_missing_ptrs = False
        self._last_s_tap = 0.0
        self._prev_s_key = False
        self._hard_brake_until = 0.0
        self._prev_caps = False
        self._sonic_pulse_until = 0.0
        self._logged_first_frame = False
        self._comp_rejected = set()
        self._hb_frames = 0
        self._hb_space = 0
        self._hb_prev_space = False
        self._hb_last = 0.0
        self._load_external_settings()
        print(f"[AeroSkim] Mod loaded (facing write={'ON' if self.state.allow_experimental_facing_write else 'OFF'})")

    @staticmethod
    def _find_settings_path() -> str:
        here = os.path.dirname(os.path.abspath(__file__))
        cwd = os.getcwd()
        candidates = [
            os.path.join(here, "aero_skim_settings.json"),
            os.path.join(here, "..", "aero_skim_settings.json"),
            os.path.join(cwd, "GAMEDATA", "MODS", "${folderName}", "aero_skim_settings.json"),
            os.path.join(cwd, "..", "GAMEDATA", "MODS", "${folderName}", "aero_skim_settings.json"),
        ]
        for path in candidates:
            if os.path.exists(path):
                return os.path.abspath(path)
        return os.path.abspath(candidates[0])

    def _load_external_settings(self):
        if not self._settings_path or not os.path.exists(self._settings_path):
            return
        try:
            mtime = os.path.getmtime(self._settings_path)
            if mtime <= self._settings_mtime:
                return
            self._settings_mtime = mtime
            with open(self._settings_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            pose_cfg = data.get("poseAndActivation", {})
            if isinstance(pose_cfg, dict):
                self.state.double_tap_window = float(
                    pose_cfg.get("doubleTapWindowSeconds", self.state.double_tap_window)
                )
                self.state.normal_jetpack_until_toggle = bool(
                    pose_cfg.get("normalJetpackUntilToggle", self.state.normal_jetpack_until_toggle)
                )
            ctrl_cfg = data.get("controllerBridge", {})
            if isinstance(ctrl_cfg, dict):
                self.state.ship_control = str(ctrl_cfg.get("shipControlStyle", self.state.ship_control))
                self.state.invert_y = bool(ctrl_cfg.get("mirrorShipInvertY", self.state.invert_y))
            fuel_cfg = data.get("fuel", {})
            if isinstance(fuel_cfg, dict) and fuel_cfg.get("mode"):
                self.state.fuel_mode = str(fuel_cfg.get("mode"))
            qm_presets = data.get("quickMenuPresets", {})
            if isinstance(qm_presets, dict):
                for key, val in qm_presets.items():
                    if key in PRESETS and isinstance(val, dict):
                        PRESETS[key].update(val)
            safety = data.get("stability", {})
            if isinstance(safety, dict):
                self.state.auto_entry_brake = bool(safety.get("autoEntryBrake", self.state.auto_entry_brake))
                self.state.station_freighter_safe_entry = bool(
                    safety.get("stationFreighterSafeEntry", self.state.station_freighter_safe_entry)
                )
                self.state.bypass_ship_pad_docking = bool(
                    safety.get("bypassShipPadDocking", self.state.bypass_ship_pad_docking)
                )
                self.state.sonic_override_safety_limits = bool(
                    safety.get("sonicOverrideSafetyLimits", self.state.sonic_override_safety_limits)
                )
                self.state.hangar_max_approach_speed = float(
                    safety.get("hangarMaxApproachSpeed", self.state.hangar_max_approach_speed)
                )
                self.state.auto_disengage_inside_hangar = bool(
                    safety.get("autoDisengageInsideHangar", self.state.auto_disengage_inside_hangar)
                )
                self.state.banking_roll_deg = float(
                    safety.get("bankingRollDegrees", self.state.banking_roll_deg)
                )
                self.state.native_audio_cues = bool(safety.get("nativeAudioCues", self.state.native_audio_cues))
        except Exception as exc:
            print(f"[AeroSkim] Settings reload skipped: {exc}")

    # --------------------------------------------------------------------------
    # Live NMS.py Hooks (AOB-signature hooked across updates)
    # --------------------------------------------------------------------------
    if HAS_PYMHF and nms is not None:
        @nms.cGcPlayer.Update.after
        def _on_player_update(self, this, lfStep):
            ptr = _ptr_addr(this)
            if ptr:
                self._player_ptr = ptr

        @nms.cGcPlayer.OnEnteredCockpit.before
        def _on_entered_cockpit(self, this):
            self._in_cockpit = True
            self._disengage_flight(reset_vel=False)

        @nms.cGcPlayer.SetToPosition.after
        def _on_set_to_pos(self, this, lPos, lDir, lVel):
            self._in_cockpit = False

        @nms.cGcPlayerCharacterComponent.Update.after
        def _on_char_comp_update(self, this, lfTimeStep):
            ptr = _ptr_addr(this)
            if not ptr or ptr == self._comp_ptr or ptr in self._comp_rejected:
                return
            try:
                root_h = self._mem.i32(ptr + 0x50C, 0)
                if root_h and self._is_local_player_node(root_h):
                    self._comp_ptr = ptr
                    self._comp_verified = True
                else:
                    # Remember non-player components (NPCs etc.) so the scene-graph walk isn't
                    # repeated for every character every frame (that flooded the log).
                    if len(self._comp_rejected) > 4096:
                        self._comp_rejected.clear()
                    self._comp_rejected.add(ptr)
            except Exception:
                pass

    @staticmethod
    def _is_local_player_node(node_int: int) -> bool:
        if not HAS_PYMHF or nms is None or basic is None or not node_int:
            return False
        cur = node_int
        prev = ""
        for _ in range(8):
            out_h = basic.TkHandle()
            tk_cur = basic.TkHandle(lookupInt=cur)
            nms.Engine.GetNodeParent(ctypes.byref(out_h), tk_cur)
            if not out_h.lookupInt or out_h.lookup == 0x3FFFF:
                return False
            cur = out_h.lookupInt
            nm = nms.Engine.GetNodeName(basic.TkHandle(lookupInt=cur))
            if isinstance(nm, bytes):
                nm = nm.decode(errors="replace")
            if nm == "Simulation-Root":
                return prev == "Player"
            prev = str(nm or "")
        return False

    # --------------------------------------------------------------------------
    # Dynamic Object, Body Velocity & Camera Matrix Resolution (FLIM-ported)
    # --------------------------------------------------------------------------
    def _resolve_globals(self):
        if not HAS_PYMHF or nms_globals is None:
            return None, None
        return (
            getattr(nms_globals, "GcPlayerGlobals", None),
            getattr(nms_globals, "GcCameraGlobals", None),
        )

    def _app_data_addr(self) -> int:
        if not HAS_PYMHF or gameData is None:
            return 0
        try:
            return _ptr_addr(getattr(gameData, "data", None))
        except Exception:
            return 0

    def _resolve_player_ptr(self) -> int:
        if self._player_ptr and self._rtti.is_a(self._player_ptr, "cGcPlayer"):
            return self._player_ptr
        if HAS_PYMHF and gameData is not None:
            try:
                addr = _ptr_addr(getattr(gameData, "player", None))
                if addr and self._rtti.is_a(addr, "cGcPlayer"):
                    self._player_ptr = addr
                    return addr
            except Exception:
                pass
        data_base = self._app_data_addr()
        if data_base:
            player_vts = set(self._rtti.vtables_for("cGcPlayer"))
            if player_vts:
                if self._mem.u64(data_base + 0x72CDE0) in player_vts:
                    self._player_ptr = data_base + 0x72CDE0
                    return self._player_ptr
                for off in range(0x600000, 0x900000, 8):
                    if self._mem.u64(data_base + off) in player_vts:
                        self._player_ptr = data_base + off
                        return self._player_ptr
        return 0

    def _refresh_char_comp(self, player_ptr: int) -> int:
        if self._comp_ptr and self._rtti.is_a(self._comp_ptr, "cGcPlayerCharacterComponent"):
            return self._comp_ptr
        self._comp_ptr = 0
        self._comp_verified = False
        if player_ptr:
            # FLIM lookup.PLAYER_COMP = 0x5610 (plus nearby fallback band)
            # Without RTTI names is_a() only proves "vtable inside NMS.exe", so a band scan
            # happily returned a back-pointer to the player itself. Reject self/same-class hits
            # and require a plausible character state at +0x214.
            player_vt = self._mem.u64(player_ptr)
            for off in [0x5610] + [o for o in range(0x5400, 0x5900, 8) if o != 0x5610]:
                cand = self._mem.u64(player_ptr + off)
                if not cand or cand == player_ptr or self._mem.u64(cand) == player_vt:
                    continue
                if not (0 <= self._mem.i32(cand + 0x214, -1) <= 32):
                    continue
                if self._rtti.is_a(cand, "cGcPlayerCharacterComponent"):
                    self._comp_ptr = cand
                    return cand
        return 0

    def _read_body_vel_from_body(self, b: int) -> int:
        if not b or not self._rtti.is_a(b, "cTkCharacterRigidBody"):
            return 0
        hv = self._mem.u64(b + 0x90)
        if hv and self._mem.is_writable(hv + 0x60, 12):
            sample = self._mem.vec3(hv + 0x60)
            if sample is not None and all(abs(x) <= PHYS_LIMIT for x in sample):
                return hv + 0x60
        return 0

    def _collect_body_candidates(self, now: float) -> list:
        if not self._body_cands or now >= self._refind_next:
            self._refind_next = now + 4.0
            hits = self._rtti.find_instances("cTkCharacterRigidBody", max_hits=64)
            cands = []
            for b in hits:
                v = self._read_body_vel_from_body(b)
                if v:
                    cands.append((b, v))
            self._body_cands = cands
            self._refind_samples = []
        return self._body_cands

    def _step_refinder(self, player_ptr: int, now: float) -> int:
        """Ported from FLIM refind.py: matches candidate rigid-body vel against player pos slope."""
        cands = self._collect_body_candidates(now)
        if not cands or not player_ptr:
            return 0
        # Direct back-pointer check first (FLIM locate.PLAYER_BACK = 0x6B0)
        for b, v in cands:
            if self._mem.u64(b + 0x6B0) == player_ptr:
                self._body_ptr, self._vel_ptr = b, v
                return v
        pos = self._mem.vec3(player_ptr + 0x360)
        if pos is None:
            return 0
        vrow = []
        for _, va in cands:
            sv = self._mem.vec3(va)
            vrow.append(sv if sv is not None else (float("nan"), 0.0, 0.0))
        self._refind_samples.append((now, pos, vrow))
        if len(self._refind_samples) > 16:
            self._refind_samples.pop(0)
        if len(self._refind_samples) < 8:
            return 0
        t0, t1 = self._refind_samples[0][0], self._refind_samples[-1][0]
        if (t1 - t0) < 0.14:
            return 0
        # Pure-Python linear least-squares velocity slope of player + 0x360
        ts = [s[0] - t0 for s in self._refind_samples]
        t_mean = sum(ts) / len(ts)
        denom = sum((t - t_mean) ** 2 for t in ts)
        if denom < 1e-6:
            return 0
        px_m = sum(s[1][0] for s in self._refind_samples) / len(self._refind_samples)
        py_m = sum(s[1][1] for s in self._refind_samples) / len(self._refind_samples)
        pz_m = sum(s[1][2] for s in self._refind_samples) / len(self._refind_samples)
        vx = sum((s[0] - t0 - t_mean) * (s[1][0] - px_m) for s in self._refind_samples) / denom
        vy = sum((s[0] - t0 - t_mean) * (s[1][1] - py_m) for s in self._refind_samples) / denom
        vz = sum((s[0] - t0 - t_mean) * (s[1][2] - pz_m) for s in self._refind_samples) / denom
        sp = math.sqrt(vx * vx + vy * vy + vz * vz)
        if not (1.2 < sp < 400.0):
            return 0
        errs = []
        for idx, (b, va) in enumerate(cands):
            xs = [s[2][idx][0] for s in self._refind_samples]
            ys = [s[2][idx][1] for s in self._refind_samples]
            zs = [s[2][idx][2] for s in self._refind_samples]
            if any(not math.isfinite(val) for val in xs + ys + zs):
                errs.append((1e9, b, va))
                continue
            ax = sum(xs) / len(xs)
            ay = sum(ys) / len(ys)
            az = sum(zs) / len(zs)
            e = math.sqrt((ax - vx) ** 2 + (ay - vy) ** 2 + (az - vz) ** 2)
            errs.append((e, b, va))
        errs.sort(key=lambda item: item[0])
        best_e, best_b, best_v = errs[0]
        second_e = errs[1][0] if len(errs) > 1 else 1e9
        if best_e < max(1.8, 0.3 * sp) and second_e > 1.8 * best_e + 0.8:
            self._body_ptr, self._vel_ptr = best_b, best_v
            self._refind_samples = []
            return best_v
        return 0

    def _resolve_body_vel_ptr(self, player_ptr: int, now: float = 0.0) -> int:
        if self._vel_ptr and self._body_ptr and self._rtti.is_a(self._body_ptr, "cTkCharacterRigidBody"):
            hv = self._mem.u64(self._body_ptr + 0x90)
            if hv and (hv + 0x60) == self._vel_ptr and self._mem.is_writable(self._vel_ptr, 12):
                return self._vel_ptr
        self._body_ptr = 0
        self._vel_ptr = 0
        if not player_ptr:
            return 0
        # 1) Controller -> RigidBody direct chain (FLIM lookup.body)
        ctrl = 0
        offsets = [0x160] + [o for o in range(0x120, 0x208, 8) if o != 0x160]
        for off in offsets:
            cand = self._mem.u64(player_ptr + off)
            if cand and self._rtti.is_a(cand, "cTkHavokCharacterController"):
                ctrl = cand
                break
        if ctrl:
            bodies = []
            rb = self._mem.u64(ctrl + 0xC0)
            if rb:
                crb = self._mem.u64(rb + 0x320)
                if crb:
                    bodies.append(crb)
            bodies.append(ctrl + 0x200)
            for b in bodies:
                v = self._read_body_vel_from_body(b)
                if v:
                    self._body_ptr = b
                    self._vel_ptr = v
                    return v
        # 2) Heap RTTI scan + player back-pointer + Refinder position-derivative fallback
        return self._step_refinder(player_ptr, now or time.perf_counter())

    @staticmethod
    def _parse_cam_mat(raw: bytes):
        f = struct.unpack("<16f", raw)
        r, u, b, p = f[0:3], f[4:7], f[8:11], f[12:15]
        if not all(math.isfinite(x) for x in r + u + b + p):
            return None
        if (
            abs(_vdot(b, b) - 1.0) > 0.02
            or abs(_vdot(r, r) - 1.0) > 0.02
            or abs(_vdot(u, u) - 1.0) > 0.02
            or abs(_vdot(r, b)) > 0.02
            or abs(_vdot(u, b)) > 0.02
        ):
            return None
        return r, u, (-b[0], -b[1], -b[2]), p

    def _cam_dist(self, parsed) -> float:
        pp = self._player_ptr
        if not pp:
            return -1.0
        pos = self._mem.vec3(pp + 0x360)
        if pos is None or not any(pos):
            return -1.0
        cp = parsed[3]
        return _vlen((cp[0] - pos[0], cp[1] - pos[1], cp[2] - pos[2]))

    def _cam_near_player(self, parsed) -> bool:
        # No player yet (menus / loading) means we cannot tell a real camera from any static
        # orthonormal matrix (identity is the usual culprit), so never accept one then.
        if parsed[0] == (1.0, 0.0, 0.0) and parsed[1] == (0.0, 1.0, 0.0):
            return False
        d = self._cam_dist(parsed)
        if 0.0 <= d < self._cam_best_miss:
            self._cam_best_miss = d
        return 0.0 <= d < 60.0

    def _try_cam_mgr(self, mgr: int):
        for mat_off in (0x130, 0x120, 0x140, 0x110, 0x150, 0x100, 0x160):
            raw = self._mem.read_bytes_safe(mgr + mat_off, 64)
            if not raw or len(raw) != 64:
                continue
            parsed = self._parse_cam_mat(raw)
            if parsed is not None and self._cam_near_player(parsed):
                self._cam_mat_ptr = mgr + mat_off
                print(f"[AeroSkim] Camera matrix found at mgr+{hex(mat_off)} ({hex(mgr)})")
                return parsed
        return None

    def _resolve_cam_axes(self, now: float):
        if self._cam_mat_ptr:
            raw = self._mem.read_bytes_safe(self._cam_mat_ptr, 64)
            parsed = self._parse_cam_mat(raw) if raw and len(raw) == 64 else None
            if parsed is not None and now >= self._cam_check_next:
                # Keep re-checking: a save load or a stale match must not pin us to a dead matrix.
                self._cam_check_next = now + 1.0
                d = self._cam_dist(parsed)
                self._cam_misses = self._cam_misses + 1 if (d < 0.0 or d > 200.0) else 0
                if self._cam_misses >= 3:
                    print(f"[AeroSkim] Camera matrix lost (dist={d:.0f}); rescanning")
                    parsed = None
            if parsed is not None:
                return parsed
            self._cam_mat_ptr = 0
            self._cam_misses = 0

        if now < self._cam_scan_next or not HAS_PYMHF or gameData is None:
            return None
        self._cam_scan_next = now + 5.0
        if not self._player_ptr:
            return None
        self._cam_best_miss = 1e30
        try:
            data_base = self._app_data_addr()
            if not data_base:
                return None
            # FLIM (build 185034): player at Data+0x72CDE0, cGcCameraManager at Data+0x92CD50.
            # Shift the camera offset by however far the player moved in this build, then try a
            # small band around both guesses. No RTTI needed: the matrix must be orthonormal and
            # sit near the player.
            guesses = [0x92CD50]
            if self._player_ptr and data_base < self._player_ptr < data_base + 0x2000000:
                shift = (self._player_ptr - data_base) - 0x72CDE0
                if shift:
                    guesses.insert(0, 0x92CD50 + shift)
            base_lo, base_hi = self._mem.module_bounds()
            band = 0x4000
            for g in guesses:
                lo = data_base + g - band
                blob = self._mem.read_bytes_safe(lo, 2 * band + 0x200)
                if not blob or len(blob) != 2 * band + 0x200:
                    continue
                qs = struct.unpack_from("<%dQ" % (2 * band // 8), blob)
                centre = band // 8
                order = [centre] + [i for k in range(1, centre) for i in (centre + k, centre - k)]
                for i in order:
                    vt = qs[i]
                    if not vt or not (base_lo and base_lo <= vt < base_hi):
                        continue
                    for mat_off in (0x130, 0x120, 0x140, 0x110, 0x150, 0x100, 0x160):
                        o = i * 8 + mat_off
                        parsed = self._parse_cam_mat(blob[o:o + 64])
                        if parsed is not None and self._cam_near_player(parsed):
                            self._cam_mat_ptr = lo + o
                            print(f"[AeroSkim] Camera matrix found at Data+{hex(lo + i * 8 - data_base)}+{hex(mat_off)}")
                            return parsed
            if now >= self._cam_miss_log_next:
                self._cam_miss_log_next = now + 30.0
                best = self._cam_best_miss
                print(f"[AeroSkim] Camera not found yet (closest orthonormal candidate {best:.0f} units from player)"
                      if best < 1e29 else "[AeroSkim] Camera not found yet (no candidate matrices)")
        except Exception:
            pass
        return None

    def _read_char_state(self, player_ptr: int = 0) -> int:
        comp = self._refresh_char_comp(player_ptr)
        if not comp:
            return -1
        val = self._mem.i32(comp + 0x214, -1)
        return val if 0 <= val <= 32 else -1

    def _read_planet_up(self, player_ptr: int):
        if not player_ptr:
            return (0.0, 1.0, 0.0)
        u = self._mem.vec3(player_ptr + 0x320)
        if u is not None:
            ln = _vlen(u)
            if 0.9 < ln < 1.1:
                return (u[0] / ln, u[1] / ln, u[2] / ln)
        return (0.0, 1.0, 0.0)

    def _sustain_jetpack_fuel(self, player_globals, player_ptr: int = 0):
        if self.state.fuel_mode != "infinite":
            return
        # Direct in-process jetpack tank fill (FLIM jetfuel.py: cGcPlayer + 0x3524)
        if player_ptr:
            tank = self._mem.f32(player_ptr + 0x3524, -1.0)
            if 0.0 <= tank <= 600.0:
                self._tank_full = max(self._tank_full, tank)
                if tank < self._tank_full - 0.15:
                    self._mem.write_f32(player_ptr + 0x3524, self._tank_full)
        if player_globals is None:
            return
        if self._base_fuel_snapshot is None:
            self._base_fuel_snapshot = {
                "FreeJetpackRange": getattr(player_globals, "FreeJetpackRange", None),
                "JetpackFillRate": getattr(player_globals, "JetpackFillRate", None),
                "JetpackFillRateMidair": getattr(player_globals, "JetpackFillRateMidair", None),
                "JetpackDrainHorizontalFactor": getattr(player_globals, "JetpackDrainHorizontalFactor", None),
                "SpaceJetpackDrainRate": getattr(player_globals, "SpaceJetpackDrainRate", None),
            }
        try:
            if hasattr(player_globals, "FreeJetpackRange"):
                player_globals.FreeJetpackRange = 9999.0
            if hasattr(player_globals, "JetpackFillRate"):
                player_globals.JetpackFillRate = 999.0
            if hasattr(player_globals, "JetpackFillRateMidair"):
                player_globals.JetpackFillRateMidair = 999.0
            if hasattr(player_globals, "JetpackDrainHorizontalFactor"):
                player_globals.JetpackDrainHorizontalFactor = 0.0
            if hasattr(player_globals, "SpaceJetpackDrainRate"):
                player_globals.SpaceJetpackDrainRate = 0.0
        except Exception:
            pass

    def _engage_flight(self, now: float, camera_globals=None, player_globals=None, player_ptr: int = 0):
        self.state.ship_flight_mode = True
        self._flight_on_since = now
        self._grounded_since = 0.0
        self._hard_brake_until = 0.0
        self._sonic_pulse_until = 0.0
        up = self._read_planet_up(player_ptr)
        self._steer.reset(up)
        # Seed initial vertical hop lift + lift underwater cap cleanly
        self._water_speed.set_lifted(True)
        if self._base_fov is None and camera_globals is not None and hasattr(camera_globals, "ThirdPersonFoV"):
            self._base_fov = float(camera_globals.ThirdPersonFoV)
        if camera_globals is not None and hasattr(camera_globals, "CharacterRocketBootsCam"):
            cam_rb = camera_globals.CharacterRocketBootsCam
            if self._base_center_start is None and hasattr(cam_rb, "CenterStartTime"):
                self._base_center_start = float(cam_rb.CenterStartTime)
            if hasattr(cam_rb, "CenterStartTime"):
                cam_rb.CenterStartTime = 30.0
        self._sustain_jetpack_fuel(player_globals, player_ptr)
        if self.state.hold_space_in_flight:
            self._space_hold.press(now)
        self._hold_tap_t = 0.0
        print(f"[AeroSkim] Flight ENGAGED (holding Space={self._space_hold.held})")

    def _disengage_flight(self, reset_vel: bool = False):
        was_on = self.state.ship_flight_mode
        self.state.ship_flight_mode = False
        self._space_hold.release()
        self.state.hover_charge = 0.0
        self.state.was_charging = False
        self.state.is_drifting = False
        self.state.drift_intensity = 0.0
        self.state.sonic_override_active = False
        self._grounded_since = 0.0
        self._water_speed.set_lifted(False)
        if reset_vel and self._vel_ptr:
            self._mem.write_vec3(self._vel_ptr, 0.0, 0.0, 0.0)
        player_g, cam_g = self._resolve_globals()
        if self._base_fov is not None:
            if cam_g is not None and hasattr(cam_g, "ThirdPersonFoV"):
                cam_g.ThirdPersonFoV = self._base_fov
            self._base_fov = None
        if self._base_center_start is not None:
            if cam_g is not None and hasattr(cam_g, "CharacterRocketBootsCam") and hasattr(cam_g.CharacterRocketBootsCam, "CenterStartTime"):
                cam_g.CharacterRocketBootsCam.CenterStartTime = self._base_center_start
            self._base_center_start = None
        if self._base_fuel_snapshot is not None and player_g is not None:
            for attr, orig in self._base_fuel_snapshot.items():
                if orig is not None and hasattr(player_g, attr):
                    try:
                        setattr(player_g, attr, orig)
                    except Exception:
                        pass
            self._base_fuel_snapshot = None
        if was_on:
            print("[AeroSkim] Flight DISENGAGED")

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
        preset = PRESETS.get(self.state.active_preset_id, PRESETS["AEROSKIM_PRESET_1"])

        pure_brake_held = brake_held and not charge_input_held
        if pure_brake_held:
            self.state.sonic_override_active = False
        elif self.state.sonic_override_safety_limits and boom_triggered:
            self.state.sonic_override_active = True

        if self.state.sonic_override_active:
            if player_globals is not None:
                player_globals.SpaceJetpackMaxSpeed = preset["space_max_speed"]
                player_globals.SpacewalkMaxSpeed = preset["space_max_speed"]
                player_globals.RocketBootsMaxSpeed = preset["rocket_boots_max_speed"]
            return

        if self.state.station_freighter_safe_entry and inside_hangar_interior:
            self.state.in_hangar_corridor = True
            safe_interior = min(self.state.hangar_max_approach_speed, 14.0)
            if player_globals is not None:
                player_globals.SpaceJetpackMaxSpeed = safe_interior
                player_globals.SpacewalkMaxSpeed = safe_interior
                player_globals.RocketBootsMaxSpeed = safe_interior
            if self.state.auto_disengage_inside_hangar and self.state.ship_flight_mode:
                self._disengage_flight(reset_vel=False)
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
        dot = max(-1.0, min(1.0, vel_dir[0] * aim_dir[0] + vel_dir[1] * aim_dir[1] + vel_dir[2] * aim_dir[2]))
        angle_deg = math.degrees(math.acos(dot))
        tol = max(2.0, self.state.drift_angle_tolerance_deg)
        full_drift_deg = max(tol + 20.0, 55.0)
        return max(0.0, min(1.0, (angle_deg - tol) / (full_drift_deg - tol)))

    def compute_charged_boom_speed(self, current_speed: float, in_space: bool) -> float:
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

    def apply_preset_by_id(self, preset_id: str, player_globals=None, camera_globals=None):
        preset = PRESETS.get(preset_id)
        if not preset:
            return

        self.state.active_preset_id = preset_id
        self.state.active_pose = preset["pose"]
        self.state.drift_angle_tolerance_deg = preset["drift_angle_tolerance_deg"]
        self.state.ground_pitch_deg = preset["ground_pitch_deg"]
        self.state.banking_roll_deg = preset["banking_roll_deg"]

        if player_globals is not None:
            player_globals.RocketBootsEnabled = True
            player_globals.RocketBootsMaxSpeed = preset["rocket_boots_max_speed"]
            player_globals.RocketBootsBoostForce = preset["rocket_boots_boost_force"]
            player_globals.RocketBootsImpulse = preset["rocket_boots_impulse"]
            player_globals.RocketBootsDriftDownwardForce = preset["hover_drift_down"]
            player_globals.RocketBootsHeightAdjustUpStrength = 0.0
            player_globals.RocketBootsHeightAdjustDownStrength = 0.0
            player_globals.SpaceJetpackMaxSpeed = preset["space_max_speed"]
            player_globals.SpaceJetpackForce = preset["space_thrust"]
            player_globals.SpacewalkMaxSpeed = preset["space_max_speed"]
            player_globals.SpacewalkForce = preset["space_thrust"]
            player_globals.SpacewalkBrake = preset["spacewalk_brake"]
            player_globals.SpeedLinesSpeedMin = preset["sonic_threshold"] if preset["sonic_boom_enabled"] else 999.0

        if camera_globals is not None and hasattr(camera_globals, "CharacterRocketBootsCam"):
            camera_globals.CharacterRocketBootsCam.SpringSpeed = preset["camera_spring_speed"] + 2.0
            camera_globals.CharacterRocketBootsCam.SpeedRange = preset["rocket_boots_max_speed"] * 1.25

        print(f"[AeroSkim] Active Preset -> {preset['name']} ({preset['pose']})")

    if HAS_GUI:
        @gui_button("Cycle Flight Preset (F5)")
        def gui_cycle_preset(self):
            idx = PRESET_KEYS.index(self.state.active_preset_id) if self.state.active_preset_id in PRESET_KEYS else 0
            nxt = PRESET_KEYS[(idx + 1) % len(PRESET_KEYS)]
            pg, cg = self._resolve_globals()
            self.apply_preset_by_id(nxt, pg, cg)

        @gui_button("Toggle Iron Man / Superman Pose (F6)")
        def gui_toggle_pose(self):
            self.state.active_pose = "superman" if self.state.active_pose == "iron-man" else "iron-man"
            print(f"[AeroSkim] Flight pose -> {self.state.active_pose}")

        @gui_button("Toggle Ship-Flight Mode (F8)")
        def gui_toggle_flight(self):
            if self.state.ship_flight_mode:
                self._disengage_flight(reset_vel=False)
            else:
                pg, cg = self._resolve_globals()
                self._engage_flight(time.perf_counter(), cg, pg, self._resolve_player_ptr())

        @gui_button("Toggle Ship-Style Facing Write")
        def gui_toggle_experimental_facing(self):
            self.state.allow_experimental_facing_write = not self.state.allow_experimental_facing_write
            print(f"[AeroSkim] Experimental facing write -> {self.state.allow_experimental_facing_write}")

        @gui_button("Print Runtime Diagnostics (Home)")
        def gui_print_diagnostics(self):
            self.print_diagnostics()

    def _log_player_lookup(self):
        """Why the player pointer is (not) resolved: hook value, NMS.py value, RTTI state."""
        gd_addr = 0
        try:
            gd_addr = _ptr_addr(getattr(gameData, "player", None)) if gameData is not None else 0
        except Exception as exc:
            gd_addr = f"error: {exc}"
        try:
            n_vt = len(self._rtti.vtables_for("cGcPlayer"))
        except Exception as exc:
            n_vt = f"error: {exc}"
        hook_vt = self._mem.u64(self._player_ptr) if self._player_ptr else 0
        gd_vt = self._mem.u64(gd_addr) if isinstance(gd_addr, int) and gd_addr else 0
        print(
            f"[AeroSkim] Player lookup: hook_ptr={hex(self._player_ptr)} (vt={hex(hook_vt)}) "
            f"gameData.player={hex(gd_addr) if isinstance(gd_addr, int) else gd_addr} (vt={hex(gd_vt)}) "
            f"rtti_cGcPlayer_vtables={n_vt} module={hex(self._rtti._base)}-{hex(self._rtti._end)} "
            f"app={'OK' if gameData is not None and getattr(gameData, 'GcApplication', None) is not None else 'NONE'}"
        )

    def print_diagnostics(self):
        now = time.perf_counter()
        pg, cg = self._resolve_globals()
        p = self._resolve_player_ptr()
        v = self._resolve_body_vel_ptr(p, now) if p else 0
        cam = self._resolve_cam_axes(now)
        cs = self._read_char_state(p)
        vel = self._mem.vec3(v) if v else None
        print(
            f"[AeroSkim Diagnostics] flight={'ON' if self.state.ship_flight_mode else 'OFF'} "
            f"char_state={cs} player={hex(p)} body={hex(self._body_ptr)} vel_ptr={hex(v)} "
            f"vel={tuple(round(x, 2) for x in vel) if vel else None} "
            f"comp={hex(self._comp_ptr)} (verified={self._comp_verified}) "
            f"cam={'OK' if cam else 'NONE'} pg={'OK' if pg else 'NONE'} cg={'OK' if cg else 'NONE'} "
            f"water_speed={'OK' if self._water_speed.addr else 'NONE'} in_cockpit={self._in_cockpit}"
        )
        if not p:
            self._log_player_lookup()

    @staticmethod
    def _vec_len(vx: float, vy: float, vz: float) -> float:
        return math.sqrt(vx * vx + vy * vy + vz * vz)

    @staticmethod
    def _exp_decay(cur: float, target: float, speed: float, dt: float) -> float:
        return target + (cur - target) * math.exp(-max(0.0, speed) * dt)

    @main_loop.before
    def on_frame(self):
        try:
            self._on_frame_impl()
        except Exception:
            import traceback
            now = time.perf_counter()
            if now - getattr(self, "_last_frame_error", 0.0) > 5.0:
                self._last_frame_error = now
                print("[AeroSkim] ERROR in main loop:\\n" + traceback.format_exc())

    def _on_frame_impl(self):
        now = time.perf_counter()
        dt = min(0.05, max(0.001, now - self._last_frame_time))
        self._last_frame_time = now
        if not self._logged_first_frame:
            self._logged_first_frame = True
            print("[AeroSkim] Main loop running")

        # While the player component is unverified, retry components rejected earlier (they may
        # have been checked during loading, before being attached to the scene graph).
        if not self._comp_verified and now - getattr(self, "_comp_reject_clear", 0.0) > 5.0:
            self._comp_reject_clear = now
            self._comp_rejected.clear()

        self._load_external_settings()
        player_globals, camera_globals = self._resolve_globals()
        player_ptr = self._resolve_player_ptr()

        # Home-key diagnostics must work even while the player has not been found yet.
        diag_now = self._input.key_down(self._input.VK_HOME)
        if diag_now and not self._prev_f7:
            self.print_diagnostics()
        self._prev_f7 = diag_now

        if not player_ptr:
            if not self._warned_missing_ptrs and HAS_PYMHF:
                self._warned_missing_ptrs = True
                print("[AeroSkim] Waiting for NMS.py player/globals singletons...")
            if HAS_PYMHF and now - getattr(self, "_last_wait_log", 0.0) > 10.0:
                self._last_wait_log = now
                self._log_player_lookup()
            return

        # 1) Pause / Cockpit / Focus safety check
        app = getattr(gameData, "GcApplication", None) if gameData is not None else None
        is_paused = bool(getattr(app, "mbPaused", False)) if app is not None else False
        has_focus = bool(getattr(app, "mbHasFocus", True)) if app is not None else True

        # Heartbeat: shows whether the loop runs in-world and which gate (if any) stops each frame.
        self._hb_frames += 1
        space_now = self._input.key_down(self._input.VK_SPACE)
        if space_now and not self._hb_prev_space:
            self._hb_space += 1
        self._hb_prev_space = space_now
        if now - self._hb_last >= 5.0:
            print(
                f"[AeroSkim] heartbeat frames={self._hb_frames} paused={is_paused} focus={has_focus} "
                f"cockpit={self._in_cockpit} flight={'ON' if self.state.ship_flight_mode else 'OFF'} "
                f"char_state={self._read_char_state(player_ptr)} space_presses={self._hb_space} "
                f"vel_ptr={hex(self._vel_ptr)} comp={hex(self._comp_ptr)} verified={self._comp_verified} "
                f"cam={'OK' if self._cam_mat_ptr else 'NONE'} suit={'ON' if self._ext_alive else 'OFF'} "
                f"vel={self._mem.vec3(self._vel_ptr) if self._vel_ptr else None}"
            )
            self._hb_last = now
            self._hb_frames = 0
            self._hb_space = 0

        if is_paused or not has_focus or self._in_cockpit:
            if self.state.ship_flight_mode:
                self._disengage_flight(reset_vel=False)
            return

        vel_ptr = self._resolve_body_vel_ptr(player_ptr, now)
        char_state = self._read_char_state(player_ptr)
        state_trusted = self._comp_verified and char_state >= 0
        if state_trusted:
            is_grounded = char_state in GROUND_STATES
        else:
            # Fallback until the character component is verified: airborne while the body has
            # vertical motion along planet up (jumping/jetpacking), grounded after 0.3s without.
            is_grounded = True
            if vel_ptr:
                vv = self._mem.vec3(vel_ptr)
                pu = self._read_planet_up(player_ptr)
                if vv is not None and abs(vv[0] * pu[0] + vv[1] * pu[1] + vv[2] * pu[2]) > 0.35:
                    self._vert_motion_t = now
                is_grounded = (now - getattr(self, "_vert_motion_t", 0.0)) > 0.3
        if char_state != getattr(self, "_last_cs_logged", None):
            self._last_cs_logged = char_state
            print(f"[AeroSkim] char_state -> {char_state} (comp={hex(self._comp_ptr)} verified={self._comp_verified})")
        in_space = state_trusted and char_state == SPACE_STATE

        # Publish pointers + camera for the external Suit flight process; stand down if it runs.
        cam_now = self._resolve_cam_axes(now)
        planet_up_now = self._read_planet_up(player_ptr)
        if cam_now is not None:
            c_right, c_up, c_fwd, _ = cam_now
        else:
            c_right, c_up, c_fwd = (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0)
        flags = (
            (1 if state_trusted else 0)
            | (2 if is_paused else 0)
            | (4 if has_focus else 0)
            | (8 if self._in_cockpit else 0)
            | (16 if cam_now is not None else 0)
        )
        pos_now = self._mem.vec3(player_ptr + 0x360) or (0.0, 0.0, 0.0)
        self._bridge.publish(player_ptr, vel_ptr, self._comp_ptr, char_state, flags,
                             planet_up_now, c_fwd, c_right, c_up, pos_now)
        ext_alive, _ext_flying = self._bridge.external()
        self._si_block.update(now, ext_alive and _ext_flying, self._bridge.pad_mask() if ext_alive else 0)
        if ext_alive != self._ext_alive:
            self._ext_alive = ext_alive
            print(f"[AeroSkim] External Suit flight {'connected: in-game flight stands down' if ext_alive else 'disconnected'}")
        if ext_alive:
            if self.state.ship_flight_mode:
                self._disengage_flight(reset_vel=False)
            return

        if not self._logged_ready and player_ptr and (vel_ptr or player_globals is not None):
            self._logged_ready = True
            print(
                f"[AeroSkim] Runtime ready | player={hex(player_ptr)} vel_ptr={hex(vel_ptr)} "
                f"pg={'OK' if player_globals is not None else 'NONE'} cg={'OK' if camera_globals is not None else 'NONE'}"
            )

        # 2) Poll XInput + Keyboard inputs (hotkeys + airborne double-tap toggle)
        inp = self._input.poll(invert_y=self.state.invert_y)

        if inp["preset_cycle"] and not self._prev_f5:
            idx = PRESET_KEYS.index(self.state.active_preset_id) if self.state.active_preset_id in PRESET_KEYS else 0
            self.apply_preset_by_id(PRESET_KEYS[(idx + 1) % len(PRESET_KEYS)], player_globals, camera_globals)
        self._prev_f5 = inp["preset_cycle"]

        if inp["pose_cycle"] and not self._prev_f6:
            self.state.active_pose = "superman" if self.state.active_pose == "iron-man" else "iron-man"
            print(f"[AeroSkim] Flight pose -> {self.state.active_pose}")
        self._prev_f6 = inp["pose_cycle"]

        if inp["toggle_key"] and not self._prev_f8:
            print("[AeroSkim] F8 pressed")
            if self.state.ship_flight_mode:
                self._disengage_flight(reset_vel=False)
            else:
                self._engage_flight(now, camera_globals, player_globals, player_ptr)
        self._prev_f8 = inp["toggle_key"]


        jump_now = inp["jump"]
        if self.state.ship_flight_mode and self._space_hold.held:
            # We hold Space ourselves, so a player tap shows up as the key going UP on release.
            if not jump_now and now - self._space_hold.pressed_at > 0.12:
                if self._hold_tap_t and now - self._hold_tap_t <= self.state.double_tap_window:
                    self._hold_tap_t = 0.0
                    self._disengage_flight(reset_vel=False)
                else:
                    self._hold_tap_t = now
                    self._space_hold.press(now)
            self._prev_jump = True
            jump_now = True
        elif jump_now and not self._prev_jump:
            src = "key" if self._input.key_down(self._input.VK_SPACE) else "pad"
            gap = now - self._last_jump_down
            print(f"[AeroSkim] jump press ({src}) grounded={is_grounded} gap={gap:.2f}s")
            if is_grounded and gap <= self.state.double_tap_window:
                print("[AeroSkim] double-tap ignored: on the ground (jump first, then double-tap in the air, or press F8)")
            if not is_grounded and gap <= self.state.double_tap_window:
                if self.state.ship_flight_mode:
                    self._disengage_flight(reset_vel=False)
                else:
                    self._engage_flight(now, camera_globals, player_globals, player_ptr)
                self._last_jump_down = 0.0
            else:
                self._last_jump_down = now
        self._prev_jump = jump_now

        if not self.state.ship_flight_mode:
            return

        # Keep tank fuel & GcPlayerGlobals sustained while flying
        self._sustain_jetpack_fuel(player_globals, player_ptr)

        # Grounded auto-landing with takeoff grace window (projected onto planet Up)
        planet_up = self._read_planet_up(player_ptr)
        self._steer.set_up(planet_up)
        up_vel = (
            self.state.vel_x * planet_up[0]
            + self.state.vel_y * planet_up[1]
            + self.state.vel_z * planet_up[2]
        )
        if state_trusted and is_grounded and (now - self._flight_on_since) > 1.8 and up_vel <= 1.2 and inp["strafe_y"] <= 0.0:
            if self._grounded_since == 0.0:
                self._grounded_since = now
            elif (now - self._grounded_since) > 0.25:
                self._disengage_flight(reset_vel=False)
                return
        else:
            self._grounded_since = 0.0

        preset = PRESETS.get(self.state.active_preset_id, PRESETS["AEROSKIM_PRESET_1"])

        # 3) Resolve camera look axes & smooth level-deadzone Steer frame (FLIM Steer)
        cam = self._resolve_cam_axes(now)
        if cam is not None:
            raw_right, raw_up, raw_fwd, _ = cam
            if in_space:
                fwd, cam_right, cam_up = raw_fwd, raw_right, raw_up
            else:
                fwd, cam_right, cam_up = self._steer.update(dt, raw_fwd, now, apply_deadzone=True)
            fx, fy, fz = fwd
        else:
            cam_right = (1.0, 0.0, 0.0)
            cam_up = planet_up
            fx, fy, fz = 0.0, 0.0, 1.0

        # Read live rigid-body velocity when resolved
        if vel_ptr:
            live_v = self._mem.vec3(vel_ptr)
            if live_v is not None:
                self.state.vel_x, self.state.vel_y, self.state.vel_z = live_v

        cur_speed = self._vec_len(self.state.vel_x, self.state.vel_y, self.state.vel_z)
        active_brake = preset["spacewalk_brake"] if in_space else preset["air_brake"]

        # Support BOTH ship-style inputs (E/Shift/RT/B + C/Q/LT) AND intuitive WASD flight (W thrust, S brake)
        s_down = self._input.key_down(self._input.VK_S)
        if s_down and not self._prev_s_key:
            if (now - self._last_s_tap) <= 0.30:
                self._hard_brake_until = now + 0.50
                self._last_s_tap = 0.0
            else:
                self._last_s_tap = now
        self._prev_s_key = s_down

        caps_down = self._input.key_down(0x14)  # VK_CAPITAL (CapsLock sonic boom blast)
        caps_blast = caps_down and not self._prev_caps
        self._prev_caps = caps_down

        w_forward = max(0.0, inp["pitch"] if not self.state.invert_y else -inp["pitch"])
        s_brake = max(0.0, -inp["pitch"] if not self.state.invert_y else inp["pitch"])
        throttle_amt = max(inp["throttle"], w_forward if self._input.key_down(self._input.VK_W) else 0.0)
        brake_amt = max(inp["brake"], s_brake if s_down else 0.0)

        brake_held = brake_amt > 0.15 or (now < self._hard_brake_until)
        accel_held = inp["boost"] or throttle_amt > 0.08
        charge_held = self.state.hover_charge_enabled and brake_held and accel_held
        boom_triggered = False

        if caps_blast and preset["sonic_boom_enabled"]:
            blast_speed = max(preset["hover_charge_launch_speed"], preset["sonic_threshold"] + 16.0)
            if in_space:
                blast_speed = min(preset["space_max_speed"], max(blast_speed * 2.5, preset["space_max_speed"] * 0.4))
            self.state.vel_x = fx * blast_speed
            self.state.vel_y = fy * blast_speed
            self.state.vel_z = fz * blast_speed
            self._sonic_pulse_until = now + 1.2
            boom_triggered = True

        # 4) Connected Boom Charge <-> Handbrake Drift <-> 3D Carve Ship Flight
        if charge_held and not boom_triggered:
            if not self.state.was_charging:
                self.state.pre_drift_speed = cur_speed
                self.state.drift_intensity = 0.0
                self.state.is_drifting = False
            if cur_speed <= 3.5 and self.state.drift_intensity < 0.05:
                self.state.vel_x = self._exp_decay(self.state.vel_x, 0.0, 10.0, dt)
                self.state.vel_y = self._exp_decay(self.state.vel_y, 0.0, 10.0, dt)
                self.state.vel_z = self._exp_decay(self.state.vel_z, 0.0, 10.0, dt)
            else:
                vdir = (self.state.vel_x / cur_speed, self.state.vel_y / cur_speed, self.state.vel_z / cur_speed)
                target_d = self.compute_drift_intensity(vdir, (fx, fy, fz))
                self.state.drift_intensity += (target_d - self.state.drift_intensity) * min(1.0, 6.0 * dt)
                d = self.state.drift_intensity
                self.state.is_drifting = d > 0.08
                bleed = 0.12 + d * (min(2.1, active_brake * 0.26) - 0.12)
                grip = min(1.0, (4.0 - 2.85 * d) * dt)
                glide_speed = max(8.0, cur_speed * max(0.0, 1.0 - bleed * dt))
                bx = vdir[0] + (fx - vdir[0]) * grip
                by = vdir[1] + (fy - vdir[1]) * grip
                bz = vdir[2] + (fz - vdir[2]) * grip
                blen = max(0.0001, self._vec_len(bx, by, bz))
                self.state.vel_x = (bx / blen) * glide_speed
                self.state.vel_y = (by / blen) * glide_speed
                self.state.vel_z = (bz / blen) * glide_speed
            self.state.hover_charge = min(
                1.0,
                self.state.hover_charge + (dt / max(0.2, preset["hover_charge_time"])) * (1.0 + self.state.drift_intensity * 0.45),
            )
            self.state.was_charging = True
        else:
            if self.state.was_charging and self.state.hover_charge >= 0.08:
                launch_speed = self.compute_charged_boom_speed(cur_speed, in_space)
                self.state.vel_x = fx * launch_speed
                self.state.vel_y = fy * launch_speed
                self.state.vel_z = fz * launch_speed
                self._sonic_pulse_until = now + 1.0
                boom_triggered = True
            self.state.was_charging = False
            self.state.is_drifting = False
            self.state.drift_intensity = 0.0
            self.state.hover_charge = 0.0

            if not boom_triggered:
                if brake_held:
                    b_rate = active_brake * (2.2 if now < self._hard_brake_until else max(0.5, brake_amt))
                    self.state.vel_x = self._exp_decay(self.state.vel_x, 0.0, b_rate, dt)
                    self.state.vel_y = self._exp_decay(self.state.vel_y, 0.0, b_rate, dt)
                    self.state.vel_z = self._exp_decay(self.state.vel_z, 0.0, b_rate, dt)
                elif accel_held:
                    is_boost = inp["boost"]
                    dive_bonus = 1.15 if (not in_space and self._steer.pitch <= math.radians(-52.0)) else 1.0
                    max_spd = (
                        preset["space_max_speed"]
                        if in_space
                        else (
                            max(preset["rocket_boots_max_speed"] * 1.6, preset["sonic_threshold"] + 28.0)
                            if is_boost
                            else preset["rocket_boots_max_speed"]
                        ) * dive_bonus
                    )
                    accel = (
                        (preset["space_thrust"] * 1.35 if is_boost else preset["space_thrust"])
                        if in_space
                        else (preset["rocket_boots_impulse"] * 1.75 if is_boost else preset["rocket_boots_boost_force"])
                    )
                    scale = 1.0 if is_boost else throttle_amt
                    tx, ty, tz = fx * max_spd * scale, fy * max_spd * scale, fz * max_spd * scale
                    dvx, dvy, dvz = tx - self.state.vel_x, ty - self.state.vel_y, tz - self.state.vel_z
                    dist = self._vec_len(dvx, dvy, dvz)
                    step = accel * dt
                    if dist <= step:
                        self.state.vel_x, self.state.vel_y, self.state.vel_z = tx, ty, tz
                    elif dist > 0.0001:
                        self.state.vel_x += (dvx / dist) * step
                        self.state.vel_y += (dvy / dist) * step
                        self.state.vel_z += (dvz / dist) * step
                    # FLIM carve turn: rotate existing momentum vector smoothly toward aim vector
                    nsp = self._vec_len(self.state.vel_x, self.state.vel_y, self.state.vel_z)
                    if nsp > 2.0:
                        vd = (self.state.vel_x / nsp, self.state.vel_y / nsp, self.state.vel_z / nsp)
                        dot_f = max(-1.0, min(1.0, _vdot(vd, (fx, fy, fz))))
                        ang = math.acos(dot_f)
                        if 0.001 < ang < math.radians(100.0):
                            max_carve = min(ang * (1.0 - math.exp(-4.0 * dt)), math.radians(240.0) * dt)
                            carved = _slerp_dir(vd, (fx, fy, fz), max_carve)
                            self.state.vel_x, self.state.vel_y, self.state.vel_z = carved[0] * nsp, carved[1] * nsp, carved[2] * nsp
                else:
                    # Zero-Drift Hover + A/D lateral strafe
                    hover_decay = max(2.2, active_brake * 0.75) if now >= self._sonic_pulse_until else 0.45
                    self.state.vel_x = self._exp_decay(self.state.vel_x, 0.0, hover_decay, dt)
                    self.state.vel_y = self._exp_decay(self.state.vel_y, 0.0, 6.5, dt)
                    self.state.vel_z = self._exp_decay(self.state.vel_z, 0.0, hover_decay, dt)
                    if abs(inp["yaw"]) > 0.05:
                        self.state.vel_x += cam_right[0] * inp["yaw"] * 22.0 * dt
                        self.state.vel_y += cam_right[1] * inp["yaw"] * 22.0 * dt
                        self.state.vel_z += cam_right[2] * inp["yaw"] * 22.0 * dt

        # Vertical climb/descend thrusters (R/F or RB/LB) along local Up
        if abs(inp["strafe_y"]) > 0.01:
            up_ref = cam_up if in_space else planet_up
            self.state.vel_x += up_ref[0] * inp["strafe_y"] * 42.0 * dt
            self.state.vel_y += up_ref[1] * inp["strafe_y"] * 42.0 * dt
            self.state.vel_z += up_ref[2] * inp["strafe_y"] * 42.0 * dt

        # 5) Clamp to Havok physics limit & write directly to character rigid-body velocity
        speed = self._vec_len(self.state.vel_x, self.state.vel_y, self.state.vel_z)
        if speed > PHYS_LIMIT:
            k = PHYS_LIMIT / speed
            self.state.vel_x *= k
            self.state.vel_y *= k
            self.state.vel_z *= k
            speed = PHYS_LIMIT

        self.apply_hangar_and_entry_safety(
            player_globals,
            dist_to_station_or_freighter=9999.0,
            inside_hangar_interior=False,
            entering_atmosphere=(char_state == 17),
            boom_triggered=boom_triggered or (preset["sonic_boom_enabled"] and speed >= preset["sonic_threshold"]),
            brake_held=brake_held,
            charge_input_held=charge_held,
        )

        if vel_ptr:
            self._mem.write_vec3(vel_ptr, self.state.vel_x, self.state.vel_y, self.state.vel_z)

        # Ship-style facing write (on by default; verifies unit-vector invariant before writing)
        if self.state.allow_experimental_facing_write and speed > 3.0 and self._mem.is_writable(player_ptr + 0x3480, 12):
            if not self._facing_verified:
                probe = self._mem.vec3(player_ptr + 0x3480)
                if probe is not None and 0.95 <= self._vec_len(*probe) <= 1.05:
                    self._facing_verified = True
            if self._facing_verified:
                self._mem.write_vec3(player_ptr + 0x3480, fx, fy, fz)

        # 6) Dynamic Sonic Camera FoV via nmspy GcCameraGlobals.ThirdPersonFoV
        if camera_globals is not None and hasattr(camera_globals, "ThirdPersonFoV"):
            base_fov = self._base_fov if self._base_fov is not None else float(camera_globals.ThirdPersonFoV)
            sonic_on = preset["sonic_boom_enabled"] and (speed >= preset["sonic_threshold"] or now < self._sonic_pulse_until)
            max_fov = max(base_fov, preset["sonic_fov"])
            target_fov = max_fov if sonic_on else base_fov + (
                min(1.0, speed / max(1.0, preset["rocket_boots_max_speed"])) * (max_fov - base_fov) * 0.45
            )
            camera_globals.ThirdPersonFoV = self._exp_decay(
                float(camera_globals.ThirdPersonFoV), target_fov, preset["camera_spring_speed"], dt
            )
`;
}

export function generateControllerBridgeGuide(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): string {
  const presetNamesList = presets.map((p, i) => p.name.trim() || `Preset ${i + 1}`).join(' / ');
  return `${config.modName} — Controller & Keyboard Flight Input Profile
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
- Engage Hover / Ship-Flight Mode: While airborne, double-tap your Jump /
  Jetpack button within ${fmt(config.doubleTapWindow)}s.
  -> You immediately enter steady HOVER (vertical velocity settles to 0).
- Disengage: Double-tap again (or land softly) to drop back to normal jetpack.

2. DIRECT RUNTIME INPUT POLLING (NO SHIP-ACTION-SET CONFLICT)
---------------------------------------------------------------------
No Man's Sky disables the "ShipControls" Steam Input Action Set whenever the
player is on foot. Therefore AeroSkimFlight.py polls XInput & keyboard inputs
natively on-foot when Ship-Flight Mode is active:

  - Accelerator (RT / R2 / E)         -> Propel strictly along 3D facing vector
  - Ship Boost (B / Circle / Shift)   -> Full burn boost past Sonic Threshold
  - Brake / Hover Stop (LT / L2 / C)  -> Air-brake smoothly back to Hover
  - Drift & Sonic Boom (LT + RT/B)    -> Hold Brake + Throttle straight (within ${fmt(config.driftAngleToleranceDeg, 0)} deg)
                                         to charge a Boom; pitch/turn off-axis to engage
                                         handbrake Drift. Release Brake at any charge for
                                         a scaled Sonic Boom (${fmt(config.hoverChargeLaunchSpeed)}+ u/s max)
  - Pitch / Yaw Stick (LS / W-S-A-D)  -> ${config.shipControlStyle === 'tethered' ? 'Tethered Ship Aim' : 'Locked Direct Aim'} (${config.mirrorShipInvertY ? 'Inverted Y' : 'Normal Y'})
  - Ascend / Descend (RB / LB / R-F)  -> Vertical thrusters while hovering

  Steam Input Note: Leave your controller on the standard "On-Foot" Steam Input
  profile (with XInput pass-through enabled) so AeroSkimFlight.py reads LT/RT/B/A
  cleanly while on foot.

3. IN-GAME QUICK MENU PRESET & POSE SWITCHER
---------------------------------------------------------------------
- Quick Menu Presets: ${config.enableQuickMenuPresetSwitch ? `Enabled (Gestures -> AeroSkim: ${presetNamesList})` : 'Disabled'}
- Default Pose: ${config.flightPose === 'iron-man' ? 'Iron Man (Repulsor Hover & Cruise)' : 'Superman (Prone Mach Dive)'}
- Pose Switcher: ${config.enableInGamePoseSwitch ? 'Enabled (Gestures -> AeroSkim: Switch Flight Pose)' : 'Disabled'}
- Live Runtime Note: Run Start_AeroSkim_Flight.bat (which invokes
  run_aeroskim_nmspy.py with pyMHF + NMS.py patches, Steam/GOG auto-detect,
  and non-blocking mod_dir loading) so 3D vector flight & hotkeys run live!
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
  const hoverClip = isSuperman
    ? 'MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/MOVEMENT/FREEFALL_IDLE.ANIM.MBIN'
    : 'MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/MOVEMENT/JETPACK_IDLE.ANIM.MBIN';
  const rocketBootsImpulseVal = config.hoverChargeEnabled
    ? Math.max(config.rocketBootsImpulse * 0.72, config.hoverChargeLaunchSpeed * 1.9)
    : config.rocketBootsImpulse * 0.65;
  const rocketBootsMinHeight = config.stationFreighterSafeEntry ? 1.2 : 2.0;


  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  const fovAdjustLua = Math.max(0, targetFov - 78);
  const fovSpringLua = Math.max(0.1, Number((1.8 / Math.max(4, config.cameraSpringSpeed)).toFixed(2)));
  const shipShakeDamperLua = config.sonicBoomEnabled
    ? Math.max(0.2, Number((1.0 - config.cameraShakeStrength * 0.35).toFixed(2)))
    : 1.0;

  return `--============================================================================--
-- ${config.modName} — Normal Jetpack Until Double-Tap -> Hover + Interplanetary
-- Author: ${config.modAuthor} | Target NMS: ${config.nmsVersion}
-- Output: AMUMSS v5.x builds directly into GAMEDATA/MODS/${folderName}/
-- Runtime Profile: Pitch=${fmt(config.activeFlightGroundPitchDeg, 1)} deg | Control=${config.shipControlStyle} | Charge=${config.hoverChargeEnabled ? `${fmt(config.hoverChargeTime)}s -> ${fmt(config.hoverChargeLaunchSpeed)} u/s` : 'Disabled'}
--============================================================================--

-- USER CONFIGURATION
local FLIGHT_POSE                 = "${isSuperman ? 'SUPERMAN' : 'IRON_MAN'}" -- "IRON_MAN" or "SUPERMAN"
local DOUBLE_TAP_WINDOW           = ${fmt(config.doubleTapWindow)}

local FLIGHT_MAX_SPEED            = ${fmt(config.rocketBootsMaxSpeed)}
local FLIGHT_ACCEL_FORCE          = ${fmt(config.rocketBootsImpulse)}
local FLIGHT_IMPULSE_FORCE        = ${fmt(rocketBootsImpulseVal)}
local HOVER_DRIFT_DOWN_FORCE      = ${fmt(config.hoverDamping)} -- Near 0 = true stationary hover

-- Intra-System Interplanetary Supersonic Boost (Spacewalk / Exoatmospheric)
local INTERPLANETARY_THRUST       = ${fmt(effectiveSpaceForce)}
local INTERPLANETARY_MAX_SPEED    = ${fmt(effectiveSpaceMax)}
local SPACEWALK_BRAKE             = ${fmt(config.spacewalkBrake)}

local FUEL_DRAIN_HORIZ            = ${fmt(fuel.drainHorizontal)}
local FUEL_FILL_GROUND            = ${fmt(fuel.fillRate)}
local FUEL_FILL_MIDAIR            = ${fmt(fuel.fillRateMidair)}
local FREE_JETPACK_RANGE          = ${fmt(fuel.freeRange)}

local SONIC_FOV_ADJUST            = ${fmt(fovAdjustLua, 1)}
local SONIC_FOV_SPRING            = ${fmt(fovSpringLua)}
local SONIC_SHAKE_DAMPER          = ${fmt(shipShakeDamperLua)}
local SONIC_SPEEDLINE_MIN         = ${fmt(speedLineMin)}
local CAM_SPRING_SPEED            = ${fmt(config.cameraSpringSpeed)}
local CAM_FOLLOW_DISTANCE         = ${fmt(config.cameraFollowDistance)}
local CAM_OFFSET_Y                = ${fmt(config.cameraOffsetY)}

local CRUISE_ANIM_CLIP            = "${cruiseClip}"
local HOVER_ANIM_CLIP             = "${hoverClip}"
if FLIGHT_POSE == "SUPERMAN" then
    CRUISE_ANIM_CLIP = "MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/INTERACTION/SWIM_FAST.ANIM.MBIN"
    HOVER_ANIM_CLIP  = "MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/MOVEMENT/FREEFALL_IDLE.ANIM.MBIN"
else
    CRUISE_ANIM_CLIP = "MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/MOVEMENT/FREEFALL_FORWARD.ANIM.MBIN"
    HOVER_ANIM_CLIP  = "MODELS/COMMON/PLAYER/PLAYERCHARACTER/ANIMS/MOVEMENT/JETPACK_IDLE.ANIM.MBIN"
end

NMS_MOD_DEFINITION_CONTAINER =
{
    ["MOD_FILENAME"]    = "${folderName}.pak",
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
                                -- Normal Jetpack Baseline (Vanilla when normalJetpackUntilToggle = true)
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
                                {"RocketBootsEnabled",                  "True"},
                                {"RocketBootsUseCustomCamera",          "True"},
                                {"RocketBootsDoubleTapTime",            DOUBLE_TAP_WINDOW},
                                {"RocketBootsImpulse",                  FLIGHT_IMPULSE_FORCE},
                                {"RocketBootsBoostForce",               FLIGHT_ACCEL_FORCE},
                                {"RocketBootsDriftDownwardForce",       HOVER_DRIFT_DOWN_FORCE},
                                {"RocketBootsMaxSpeed",                 FLIGHT_MAX_SPEED},
                                {"RocketBootsMinDesiredHeight",         ${fmt(rocketBootsMinHeight)}},
                                {"RocketBootsMaxDesiredHeight",         120.0},
                                {"RocketBootsHeightAdjustTime",         0.08},
                                {"RocketBootsHeightAdjustUpStrength",   0.0},
                                {"RocketBootsHeightAdjustDownStrength", 0.0},
                                {"RocketBootsJetpackMinLevel",          0.02},
                                {"RocketBootsZigZagStrength",           0.0},

                                -- High-Speed Skim Landing Cushion
                                {"HardLandMin",                         ${fmt(hardLandMin)}},
                                {"HardLandMax",                         ${fmt(hardLandMax)}},
                                {"HardLandTime",                        ${fmt(hardLandTime)}},

                                -- Sonic Boom Speed-Line Thresholds (cGcPlayerGlobals)
                                {"SpeedLinesSpeedMin",                  SONIC_SPEEDLINE_MIN},
                                {"SpeedLinesSpeedMax",                  math.max(SONIC_SPEEDLINE_MIN * 2.2, FLIGHT_MAX_SPEED * 1.4)},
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
                                {"MinSpeed",                      0.0},
                                {"SpeedRange",                    FLIGHT_MAX_SPEED * 1.25},
                                {"OffsetX",                       0.0},
                                {"OffsetY",                       CAM_OFFSET_Y + 0.1},
                                {"OffsetYAlt",                    CAM_OFFSET_Y + 0.25},
                                {"BackMinDistance",               4.8},
                                {"BackMaxDistance",               CAM_FOLLOW_DISTANCE + 1.6},
                                {"UpMinDistance",                 0.0},
                                {"UpMaxDistance",                 0.35},
                                {"SpringSpeed",                   CAM_SPRING_SPEED + 2},
                                {"CenterStartTime",               1.2},
                                {"CenterBlendTime",               0.55},
                                {"CenterMaxSpring",               0.9},
                                {"VelocityAnticipate",            0.15},
                                {"VelocityAnticipateSpringSpeed", CAM_SPRING_SPEED},
                            }
                        },
                        {
                            ["VALUE_CHANGE_TABLE"] =
                            {
                                {"FoVAdjust",       SONIC_FOV_ADJUST},
                                {"FoVSpring",       SONIC_FOV_SPRING},
                                {"ShipShakeDamper", SONIC_SHAKE_DAMPER},
                            }
                        }
                    }
                }
                -- PLAYERCHARACTER.ENTITY and EMOTEMENU are intentionally NOT patched: the added
                -- animations/emotes were never used by the runtime, and the EMOTEMENU ADD broke the
                -- in-game Quick Menu. Presets/pose are switched via F5/F6 or the NMS.py GUI instead.
            }
        }
    }
}
`;
}

export function generateVortexReadme(config: FlightModConfig): string {
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  return `${config.modName} — Modern Ship-Scale Jetpack Mod for No Man's Sky (${config.nmsVersion})
Author: ${config.modAuthor}

=====================================================================
1. AUTOMATED WINDOWS DEPLOYER (.bat) OR AMUMSS BUILD (NMS 5.50+)
=====================================================================
Option A — Windows 1-Click Self-Contained Deployer (${folderName}_Deploy.bat):
- Double-click ${folderName}_Deploy.bat on Windows 10/11 (zero extra tools required
  to unpack). You can also pass flags like --dry-run or --extract-only C:\\Temp\\AeroSkim.
- What it does automatically:
  1. Auto-detects Steam/GOG/GamePass No Man's Sky, AMUMSS, and pyMHF.
  2. Backs up your %APPDATA%\\HelloGames\\NMS saves & GCMODSETTINGS.MXML.
  3. Installs ${folderName}.lua -> <AMUMSS>\\ModScript\\.
  4. Installs AeroSkimFlight.py + aero_skim_settings.json -> <pyMHF>\\Mods\\.
  5. Installs ${folderName}\\ (GLOBALS\\*.EXML + runtime settings) into GAMEDATA\\MODS\\${folderName}\\.
  6. Sets DisableAllMods to false in GCMODSETTINGS.MXML and offers to run BUILDMOD.bat.

Option B — Manual AMUMSS Build (only to merge with other mods that edit the same globals):
1. Place AMUMSS_Script/${folderName}.lua into <Your AMUMSS>\\ModScript\\
2. Double-click BUILDMOD.bat and press Y when prompted to install.
3. Confirm the compiled mod folder exists at:
     <Your NMS Install>\\GAMEDATA\\MODS\\${folderName}\\

Note on MXML_Templates_Reference/:
  The player and camera globals ship ready to load as partial EXML files in
  ${folderName}\\GLOBALS\\ (NMS 5.50+ reads loose partial EXML from GAMEDATA\\MODS\\).
  MXML_Templates_Reference/ holds the same snippets plus unused entity/menu
  experiments for inspection only; do not copy those into GAMEDATA\\MODS\\.

=====================================================================
2. ENABLING LIVE VECTOR FLIGHT & QUICK-MENU PRESETS (pyMHF + NMS.py)
=====================================================================
No Man's Sky loads static globals at boot. To run real-time 3D facing-vector
- Run ${folderName}_Deploy.bat (or double-click Start_AeroSkim_Flight.bat).
- Start_AeroSkim_Flight.bat configures Python, enables DisableAllMods=false,
  auto-detects Steam/GOG/Xbox NMS, patches NMS.py startup pauses cleanly, and
  loads <pyMHF>\\Mods\\AeroSkimFlight.py automatically (logs -> nmspy_out.txt).
- Note: aero_skim_settings.json is hot-reloaded live by pyMHF while playing.

=====================================================================
3. FLIGHT SEQUENCE (NORMAL JETPACK -> DOUBLE-TAP HOVER & SHIP FLIGHT)
=====================================================================
- Active Pose: ${config.flightPose === 'iron-man' ? 'Iron Man (Repulsor Cruise)' : 'Superman (Prone Dive)'}
- Step 1 (Normal Jetpack): Hold Jetpack (A / Cross / Space) to lift off.
  Acts identically to the normal in-game jetpack until you double-tap.
- Step 2 (Hover & Ship-Flight Mode): While airborne, double-tap Jump /
  Jetpack within ${fmt(config.doubleTapWindow)}s. You immediately HOVER.
- Step 3 (Ship Boost & Sonic Boom Anywhere):
  - Tap or hold Ship Boost (B on Xbox / Circle on PS / Left Shift on KB).
  - Burns full impulse along your 3D facing vector, punching past the sound barrier
    in planetary atmosphere or deep space.
- Step 4 (Connected Drift & Sonic Boom Recovery): Hold Brake + Accelerator (LT + RT or C + E/Shift):
  - Flying straight (within ${fmt(config.driftAngleToleranceDeg, 0)} deg tolerance): charges a Sonic Boom with minimal slowdown.
  - Deviating up/down/left/right: the more you turn off-path, the stronger the handbrake Drift.
  - Release Brake at any meter level to fire a charge-scaled Sonic Boom & recover speed immediately.
- Step 5 (3D Cruise): Apply Accelerator (RT / R2 / E) to fly smoothly along your facing vector (${config.shipControlStyle} ship steering).
- Step 6: Double-tap again (or land softly) to disengage and return to normal jetpack.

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
            <plugin name="Runtime Settings, Schema &amp; Guides (Safe Non-Overwriting)">
              <description>Installs aero_skim_settings.json, schema, and guides into GAMEDATA/MODS/${folderName}/ without overwriting base-game tables. Build AMUMSS_Script/${folderName}.lua with AMUMSS BUILDMOD.bat and copy pyMHF_Mods/AeroSkimFlight.py into your pyMHF Mods folder (or run ${folderName}_Deploy.bat).</description>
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

export function generateRunNmspyPy(config: FlightModConfig): string {
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  return `#!/usr/bin/env python3
"""
${config.modName} — Programmatic NMS.py / pyMHF Launcher (Ported from FLIM run_nmspy.py)
Fixes interactive prompt hangs, non-Steam (GOG/Xbox) launches, dllinject file-read
failures, pymem startup spin-waits, and GCMODSETTINGS DisableAllMods lockouts.
"""

import os
import re
import subprocess
import sys
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
MOD_FOLDER_NAME = "${folderName}"


class _Tee:
    def __init__(self, stream, path):
        self._s = stream
        try:
            self._f = open(path, "w", encoding="utf-8", errors="replace", buffering=1)
        except OSError:
            self._f = None

    def write(self, text):
        try:
            self._s.write(text)
        except Exception:
            pass
        if self._f is not None:
            try:
                self._f.write(text)
            except OSError:
                self._f = None
        return len(text)

    def flush(self):
        for stream in (self._s, self._f):
            try:
                if stream:
                    stream.flush()
            except Exception:
                pass

    def __getattr__(self, name):
        return getattr(self._s, name)


def _find_nms_dir():
    env_dir = os.environ.get("NMS_DIR", "").strip().strip('"')
    if env_dir and os.path.isfile(os.path.join(env_dir, "Binaries", "NMS.exe")):
        return Path(env_dir)

    candidates = []
    if os.name == "nt":
        try:
            import winreg
            for root, key, val in (
                (winreg.HKEY_CURRENT_USER, r"Software\\Valve\\Steam", "SteamPath"),
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\\Valve\\Steam", "InstallPath"),
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\\WOW6432Node\\Valve\\Steam", "InstallPath"),
            ):
                try:
                    with winreg.OpenKey(root, key, 0, winreg.KEY_READ) as k:
                        sp = str(winreg.QueryValueEx(k, val)[0]).replace("/", os.sep)
                        candidates.append(Path(sp) / "steamapps" / "common" / "No Man's Sky")
                        vdf = Path(sp) / "steamapps" / "libraryfolders.vdf"
                        if vdf.is_file():
                            txt = vdf.read_text(encoding="utf-8", errors="ignore")
                            for m in re.finditer(r'"path"\\s+"([^"]+)"', txt):
                                lib = Path(m.group(1).replace("\\\\\\\\", "\\\\"))
                                candidates.append(lib / "steamapps" / "common" / "No Man's Sky")
                except OSError:
                    pass
        except Exception:
            pass
        for drive in "CDEFGH":
            for sub in (
                r"Program Files (x86)\\Steam\\steamapps\\common\\No Man's Sky",
                r"Program Files\\Steam\\steamapps\\common\\No Man's Sky",
                r"SteamLibrary\\steamapps\\common\\No Man's Sky",
                r"GOG Games\\No Man's Sky",
                r"XboxGames\\No Man's Sky\\Content",
            ):
                candidates.append(Path(f"{drive}:\\\\") / sub)
    for c in candidates:
        if (c / "Binaries" / "NMS.exe").is_file():
            return c
    return None


def _detect_store(game_dir: Path) -> str:
    s = str(game_dir).lower()
    if "steamapps" in s:
        return "steam"
    if list(game_dir.glob("goggame-*.info")):
        return "gog"
    if "xboxgames" in s or "windowsapps" in s:
        return "xbox"
    return "other"


def _guard_gcmodsettings(game_dir: Path):
    cfg = game_dir / "Binaries" / "SETTINGS" / "GCMODSETTINGS.MXML"
    if not cfg.is_file():
        return
    try:
        raw = cfg.read_text(encoding="utf-8", errors="ignore")
        patched = re.sub(
            r'(<Property\\s+name="DisableAllMods"\\s+value=")true("\\s*/>)',
            r"\\1false\\2",
            raw,
            flags=re.IGNORECASE,
        )
        if patched != raw:
            cfg.write_text(patched, encoding="utf-8")
            print("[AeroSkim] Enabled mods in GCMODSETTINGS.MXML (DisableAllMods -> false).")
    except Exception as exc:
        print(f"[AeroSkim] Note: could not check GCMODSETTINGS.MXML ({exc})")


def _ensure_steam_running():
    if os.name != "nt":
        return
    try:
        r = subprocess.run(["tasklist", "/FI", "IMAGENAME eq steam.exe", "/NH"], capture_output=True)
        if b"steam.exe" in (r.stdout or b"").lower():
            return
        print("[AeroSkim] Starting Steam so NMS.py can launch No Man's Sky cleanly...")
        os.startfile("steam://open/main")
        t0 = time.time()
        while time.time() - t0 < 90:
            r = subprocess.run(["tasklist", "/FI", "IMAGENAME eq steam.exe", "/NH"], capture_output=True)
            if b"steam.exe" in (r.stdout or b"").lower():
                time.sleep(6)
                return
            time.sleep(2)
    except Exception:
        pass


def _resolve_mod_dir() -> str:
    candidates = [
        HERE / "Mods",
        HERE.parent / "pyMHF_Mods",
        HERE / "pyMHF_Mods",
        HERE,
    ]
    appdata = os.environ.get("APPDATA")
    if appdata:
        candidates.append(Path(appdata) / "pymhf" / "Mods")
    for c in candidates:
        if (c / "AeroSkimFlight.py").is_file():
            return str(c)
    return str(HERE / "Mods")


def _unstick_paused_nms():
    """Failsafe ported from FLIM start_flight.py: resumes NMS.exe if paused >75s on hook load."""
    try:
        import psutil
    except ImportError:
        return
    paused_since = None
    while True:
        time.sleep(3)
        try:
            stopped = None
            for p in psutil.process_iter(["name", "status"]):
                if (p.info.get("name") or "").lower() == "nms.exe":
                    if p.info.get("status") == psutil.STATUS_STOPPED:
                        stopped = p
                    break
            if stopped is None:
                paused_since = None
                continue
            if paused_since is None:
                paused_since = time.time()
            elif time.time() - paused_since >= 75.0:
                print("[AeroSkim] NMS.exe stayed paused >75s during hook init; resuming process safely.")
                stopped.resume()
                return
        except Exception:
            paused_since = None


def main():
    sys.stdout = sys.stderr = _Tee(sys.__stdout__, str(HERE / "nmspy_out.txt"))
    print(time.strftime("[AeroSkim] NMS.py launcher start %Y-%m-%d %H:%M:%S"))

    try:
        import questionary
        for name in ("confirm", "text", "path", "select", "checkbox"):
            setattr(questionary, name, lambda *a, **k: None)
    except ImportError:
        pass

    import nmspy
    from pymhf import run_module
    from pymhf.utils.parse_toml import read_pymhf_settings

    pkg = os.path.dirname(nmspy.__file__)
    cfg = read_pymhf_settings(os.path.join(pkg, "pymhf.toml"))
    mod_dir = _resolve_mod_dir()
    cfg.update({
        "mod_dir": mod_dir,
        "start_exe": os.environ.get("NMSPY_ATTACH") != "1",
        "start_paused": True,
        "interactive_console": False,
    })
    cfg["gui"] = dict(cfg.get("gui") or {}, shown=False)

    gd = _find_nms_dir()
    if gd is not None:
        _guard_gcmodsettings(gd)
        if _detect_store(gd) != "steam":
            cfg["exe"] = str(gd / "Binaries" / "NMS.exe")
            cfg.pop("steam_gameid", None)
            print(f"[AeroSkim] Non-Steam NMS detected: {cfg['exe']}")
        else:
            _ensure_steam_running()
            print(f"[AeroSkim] Steam NMS detected: {gd}")
    else:
        print("[AeroSkim] Game folder not auto-found; launching via Steam AppID.")
        _ensure_steam_running()

    print(f"[AeroSkim] Loading pyMHF mods from: {mod_dir}")

    # FLIM injector & pymem startup hardening patches
    try:
        import pyrun_injected.dllinject as _dllinject
        _ST = _dllinject.StringType

        def _as_text(value, is_file=False):
            if is_file:
                try:
                    with open(value, encoding="utf-8") as f_:
                        return _ST(f_.read(), False)
                except OSError:
                    pass
            return _ST(value, is_file)

        _dllinject.StringType = _as_text
    except Exception as exc:
        print(f"[AeroSkim] Note: dllinject text patch skipped ({exc})")

    try:
        import pymem as _pymem
        _read_bool = _pymem.Pymem.read_bool

        def _read_bool_nap(self, addr):
            time.sleep(0.05)
            return _read_bool(self, addr)

        _pymem.Pymem.read_bool = _read_bool_nap
    except Exception as exc:
        print(f"[AeroSkim] Note: pymem startup nap skipped ({exc})")

    threading.Thread(target=_unstick_paused_nms, daemon=True).start()

    state_dir = str(HERE / "nmspy_state")
    os.makedirs(state_dir, exist_ok=True)
    run_module(pkg, cfg, "nmspy", state_dir)


if __name__ == "__main__":
    main()
`;
}

const SUIT_PRESET_KEYS: Record<string, string> = {
  'balanced-ship-skip': 'cruiser',
  'interplanetary-supersonic': 'interplanetary',
  'precision-explorer': 'explorer',
  custom: 'custom',
};

/** Settings for the external Suit flight process (aeroskim_suit.default.json). */
export function generateSuitDefaultsJson(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): string {
  // Ship-scale speeds (u/s). For reference, Fly Like Iron Man tops out around 220 u/s on a planet,
  // about 530 with afterburner, sonic bursts above 1000, and the physics engine stops at about 20000.
  const ship: Record<string, [number, number, number]> = {
    'balanced-ship-skip': [180, 500, 6000],
    'interplanetary-supersonic': [260, 800, 19000],
    'precision-explorer': [90, 260, 3000],
    custom: [200, 600, 10000],
  };
  const out: Record<string, unknown> = {};
  for (const preset of presets) {
    const p = { ...config, ...preset.config };
    const [cruise, boost, space] = ship[preset.id] ?? [200, 600, 10000];
    out[SUIT_PRESET_KEYS[preset.id] ?? preset.id] = {
      name: preset.name,
      cruise_speed: cruise,
      boost_speed: boost,
      space_speed: space,
      space_spool_time: 4,
      accel: Math.round(cruise * 0.9),
      brake: p.airBrake,
      hover_drag: 2.5,
      climb_speed: Math.round(Math.max(30, cruise * 0.35)),
      strafe_speed: 20,
      sonic_threshold: Math.round(cruise * 0.8),
      turn_grip: 3.0,
    };
  }
  const first = Object.keys(out)[0] ?? 'cruiser';
  return `${JSON.stringify(
    {
      version: 2,
      active_preset: first,
      presets: out,
      options: {
        hold_space: true,
        infinite_fuel: config.fuelMode === 'infinite',
        invert_pitch: config.mirrorShipInvertY,
        control_scheme: 'ship',
        ship_turn_rate: 110,
        ship_yaw_rate: 70,
        throttle_up_time: 2.0,
        throttle_down_time: 1.2,
        double_tap_window: config.doubleTapWindow,
        pitch_angle_deg: 30,
        sonic_kick: 40,
        auto_land: true,
        write_facing: true,
        show_hud: true,
        block_pad_actions: true,
      },
    },
    null,
    2,
  )}\n`;
}

export function generateStartFlightBat(config: FlightModConfig): string {
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  return `@echo off
setlocal EnableExtensions
title ${config.modName} - Launch No Man's Sky via NMS.py
set "AEROSKIM_HOME=%~dp0"
set "PYTHONHOME="
set "PYTHONPATH="
set "PYTHONIOENCODING=utf-8"

set "LAUNCHER=%AEROSKIM_HOME%run_aeroskim_nmspy.py"
if not exist "%LAUNCHER%" set "LAUNCHER=%AEROSKIM_HOME%Launcher\\run_aeroskim_nmspy.py"
if not exist "%LAUNCHER%" set "LAUNCHER=%APPDATA%\\pymhf\\run_aeroskim_nmspy.py"
if not exist "%LAUNCHER%" (
  echo [ERROR] run_aeroskim_nmspy.py was not found next to this launcher or in %%APPDATA%%\\pymhf.
  echo Run ${folderName}_Deploy.bat first to install the mod files.
  pause
  exit /b 1
)

rem NOTE: errorlevel is checked with flat "if errorlevel" + goto, never %%errorlevel%%
rem inside a ( ) block, because cmd expands %%errorlevel%% before the block runs.
set "PYEXE="
if exist "%AEROSKIM_HOME%.venv-nmspy\\Scripts\\python.exe" set PYEXE="%AEROSKIM_HOME%.venv-nmspy\\Scripts\\python.exe"
if not defined PYEXE if exist "%LOCALAPPDATA%\\pymhf\\.venv\\Scripts\\python.exe" set PYEXE="%LOCALAPPDATA%\\pymhf\\.venv\\Scripts\\python.exe"
if defined PYEXE goto :check_pkgs

where py >nul 2>&1
if errorlevel 1 goto :try_python
rem pymhf/nmspy dependencies (dearpygui, pinned regex) only ship Windows wheels up to
rem Python 3.13, so prefer 3.13 / 3.12 over a newer default interpreter.
set "PYEXE=py -3.13"
py -3.13 -c "pass" >nul 2>&1
if not errorlevel 1 goto :check_pkgs
set "PYEXE=py -3.12"
py -3.12 -c "pass" >nul 2>&1
if not errorlevel 1 goto :check_pkgs
set "PYEXE=py -3"
goto :check_pkgs

:try_python
where python >nul 2>&1
if errorlevel 1 goto :no_python
set "PYEXE=python"

:check_pkgs
echo [INFO] Using Python: %PYEXE%
%PYEXE% -c "import nmspy, pymhf" >nul 2>&1
if not errorlevel 1 goto :launch
echo [INFO] Installing missing pymhf / nmspy packages...
%PYEXE% -m pip install --upgrade pymhf nmspy
%PYEXE% -c "import nmspy, pymhf"
if errorlevel 1 (
  echo.
  echo [ERROR] pymhf / nmspy could not be installed or imported with %PYEXE%.
  echo pymhf needs Python 3.12 or 3.13 on Windows; 3.14+ is not supported by its dependencies yet.
  echo Install it with:  py install 3.13
  echo then run this launcher again.
  goto :done
)

:launch
rem Use the standard NMS.py entry point. The custom run_aeroskim_nmspy.py launcher injected
rem with an empty EXE_NAME (pymem "Invalid argument") and is kept only as a fallback:
rem set AEROSKIM_LEGACY_LAUNCHER=1 to use it.
if defined AEROSKIM_LEGACY_LAUNCHER (
  %PYEXE% -u "%LAUNCHER%" %*
  goto :done
)
rem External AeroSkim Suit (flight process + Suit Control window), like Fly Like Iron Man.
rem Set AEROSKIM_NO_SUIT=1 to fly with the in-game runtime only.
set "SUIT=%AEROSKIM_HOME%AeroSkimSuit"
if defined AEROSKIM_NO_SUIT goto :launch_game
if not exist "%SUIT%\\aeroskim_flight.py" goto :launch_game
echo [INFO] Starting AeroSkim Suit: flight process + Suit Control window + flight HUD
start "AeroSkim Suit - flight" /min %PYEXE% -u "%SUIT%\\aeroskim_flight.py"
start "AeroSkim Suit Control" /min %PYEXE% "%SUIT%\\aeroskim_suit.py"
if exist "%SUIT%\\aeroskim_hud.py" start "AeroSkim HUD" /min %PYEXE% "%SUIT%\\aeroskim_hud.py"
:launch_game
echo [INFO] First run: when asked for the mod directory, choose %APPDATA%\\pymhf\\Mods
%PYEXE% -m pymhf run nmspy
goto :done

:no_python
echo [ERROR] Python 3 was not found in PATH.
echo Install Python 3.13 from https://www.python.org/downloads/ (check "Add Python to PATH")
echo and then double-click Start_AeroSkim_Flight.bat again.
:done
echo.
pause
`;
}

export function generateDeployPythonScript(config: FlightModConfig): string {
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  return `#!/usr/bin/env python3
"""
${config.modName} — Hardened Cross-Platform Deployment Runner (NMS ${config.nmsVersion})
Supports both:
  1. Self-extracting archive execution (AeroSkimJetpack_Deploy.bat / .zip)
  2. Standalone extracted execution (python deploy_aeroskim.py)
Actions:
  - Auto-discovers No Man's Sky (Steam/Proton/GOG/GamePass), AMUMSS, and pyMHF
  - Backs up HelloGames NMS saves & GCMODSETTINGS.MXML before modifying anything
  - Deploys AMUMSS_Script/${folderName}.lua -> <AMUMSS>/ModScript/
  - Deploys pyMHF_Mods/AeroSkimFlight.py -> <pyMHF>/Mods/
  - Deploys Launcher/run_aeroskim_nmspy.py & Start_AeroSkim_Flight.bat -> <pyMHF>/ (parent of Mods/)
  - Deploys ${folderName}/aero_skim_settings.json + schema + guides -> <NMS>/GAMEDATA/MODS/${folderName}/
  - Enables DisableAllMods="false" in GCMODSETTINGS.MXML
  - Optionally triggers AMUMSS BUILDMOD.bat (--run-amumss) on Windows
"""

import argparse
import datetime
import io
import os
import platform
import re
import shutil
import subprocess
import sys
import zipfile

MOD_NAME = "${folderName}"
LUA_REL = f"AMUMSS_Script/{MOD_NAME}.lua"
PY_REL = "pyMHF_Mods/AeroSkimFlight.py"
RUN_NMSPY_REL = "Launcher/run_aeroskim_nmspy.py"
START_BAT_REL = "Start_AeroSkim_Flight.bat"


def _home_dirs():
    homes = [os.path.expanduser("~")]
    sudo_user = os.environ.get("SUDO_USER")
    if sudo_user:
        homes.append(os.path.join("/home", sudo_user))
    if os.path.isdir("/mnt/c/Users"):
        for name in os.listdir("/mnt/c/Users"):
            if name not in ("Public", "Default", "Default User", "All Users"):
                homes.append(os.path.join("/mnt/c/Users", name))
    return list(dict.fromkeys(h for h in homes if os.path.isdir(h)))


def _steam_library_nms_paths():
    found = []
    vdf_candidates = []
    for h in _home_dirs():
        vdf_candidates.extend([
            os.path.join(h, ".local", "share", "Steam", "steamapps", "libraryfolders.vdf"),
            os.path.join(h, ".steam", "steam", "steamapps", "libraryfolders.vdf"),
            os.path.join(h, ".var", "app", "com.valvesoftware.Steam", ".local", "share", "Steam", "steamapps", "libraryfolders.vdf"),
            os.path.join(h, "AppData", "Local", "Steam", "steamapps", "libraryfolders.vdf"),
        ])
    vdf_candidates.extend([
        "C:\\\\Program Files (x86)\\\\Steam\\\\steamapps\\\\libraryfolders.vdf",
        "/mnt/c/Program Files (x86)/Steam/steamapps/libraryfolders.vdf",
    ])
    for vdf in vdf_candidates:
        if not os.path.isfile(vdf):
            continue
        try:
            text = open(vdf, "r", encoding="utf-8", errors="ignore").read()
            for m in re.finditer(r'"path"\\s+"([^"]+)"', text):
                lib = m.group(1).replace("\\\\\\\\", os.sep)
                found.append(os.path.join(lib, "steamapps", "common", "No Man's Sky"))
        except Exception:
            pass
    return found


def find_nms_dir(explicit: str = ""):
    if explicit and os.path.isdir(explicit):
        return os.path.abspath(explicit)
    candidates = _steam_library_nms_paths() + [
        "C:\\\\Program Files (x86)\\\\Steam\\\\steamapps\\\\common\\\\No Man's Sky",
        "D:\\\\SteamLibrary\\\\steamapps\\\\common\\\\No Man's Sky",
        "E:\\\\SteamLibrary\\\\steamapps\\\\common\\\\No Man's Sky",
        "C:\\\\GOG Games\\\\No Man's Sky",
        "C:\\\\XboxGames\\\\No Man's Sky\\\\Content",
        "/mnt/c/Program Files (x86)/Steam/steamapps/common/No Man's Sky",
        "/mnt/d/SteamLibrary/steamapps/common/No Man's Sky",
        "/mnt/e/SteamLibrary/steamapps/common/No Man's Sky",
    ]
    for h in _home_dirs():
        candidates.extend([
            os.path.join(h, ".local", "share", "Steam", "steamapps", "common", "No Man's Sky"),
            os.path.join(h, ".steam", "steam", "steamapps", "common", "No Man's Sky"),
            os.path.join(h, ".var", "app", "com.valvesoftware.Steam", ".local", "share", "Steam", "steamapps", "common", "No Man's Sky"),
        ])
    for path in candidates:
        if os.path.isdir(path) and (os.path.isdir(os.path.join(path, "GAMEDATA")) or os.path.isdir(os.path.join(path, "Binaries"))):
            return os.path.abspath(path)
    return ""


def find_amumss_dir(explicit: str = ""):
    if explicit and os.path.isdir(explicit):
        return os.path.abspath(explicit)
    candidates = [
        "C:\\\\AMUMSS",
        "D:\\\\AMUMSS",
        "/mnt/c/AMUMSS",
        "/mnt/d/AMUMSS",
    ]
    for h in _home_dirs():
        candidates.extend([
            os.path.join(h, "AMUMSS"),
            os.path.join(h, "Downloads", "AMUMSS"),
            os.path.join(h, "Desktop", "AMUMSS"),
            os.path.join(h, "Documents", "AMUMSS"),
        ])
    for path in candidates:
        if os.path.isdir(path) and (os.path.isdir(os.path.join(path, "ModScript")) or os.path.isfile(os.path.join(path, "BUILDMOD.bat"))):
            return os.path.abspath(path)
    return ""


def configured_pymhf_mod_dir():
    """mod_dir from pyMHF's own NMS.py config: the folder 'pymhf run nmspy' really loads."""
    appdata = os.environ.get("APPDATA")
    if not appdata:
        return ""
    cfg = os.path.join(appdata, "pymhf", "nmspy", "pymhf.local.toml")
    try:
        with open(cfg, "r", encoding="utf-8") as f:
            m = re.search(r'^\\s*mod_dir\\s*=\\s*"([^"]+)"', f.read(), re.M)
    except OSError:
        return ""
    if m and os.path.isdir(m.group(1)):
        return os.path.abspath(m.group(1))
    return ""


def find_pymhf_mods_dir(explicit: str = "", nms_dir: str = ""):
    if explicit:
        mods_sub = os.path.join(explicit, "Mods")
        return os.path.abspath(mods_sub if os.path.isdir(mods_sub) else explicit)
    configured = configured_pymhf_mod_dir()
    if configured:
        return configured
    candidates = []
    appdata = os.environ.get("APPDATA")
    if appdata:
        candidates.append(os.path.join(appdata, "pymhf", "Mods"))
    if nms_dir:
        candidates.append(os.path.join(nms_dir, "Binaries", "Mods"))
    for h in _home_dirs():
        candidates.extend([
            os.path.join(h, "AppData", "Roaming", "pymhf", "Mods"),
            os.path.join(h, "pyMHF", "Mods"),
            os.path.join(h, "pymhf", "Mods"),
            os.path.join(h, ".local", "share", "pymhf", "Mods"),
        ])
    for path in candidates:
        parent = os.path.dirname(path)
        if os.path.isdir(path) or os.path.isdir(parent):
            return os.path.abspath(path)
    return ""


def find_save_dirs():
    found = []
    appdata = os.environ.get("APPDATA")
    if appdata:
        p = os.path.join(appdata, "HelloGames", "NMS")
        if os.path.isdir(p):
            found.append(p)
    for h in _home_dirs():
        for p in (
            os.path.join(h, "AppData", "Roaming", "HelloGames", "NMS"),
            os.path.join(h, ".local", "share", "Steam", "steamapps", "compatdata", "275850", "pfx", "drive_c", "users", "steamuser", "AppData", "Roaming", "HelloGames", "NMS"),
            os.path.join(h, ".steam", "steam", "steamapps", "compatdata", "275850", "pfx", "drive_c", "users", "steamuser", "AppData", "Roaming", "HelloGames", "NMS"),
        ):
            if os.path.isdir(p):
                found.append(p)
    return list(dict.fromkeys(os.path.abspath(x) for x in found))


def open_source_reader(source_arg: str):
    if source_arg and os.path.isfile(source_arg):
        try:
            zf = zipfile.ZipFile(source_arg, "r")
            return ("zip", zf, "")
        except zipfile.BadZipFile:
            raw = open(source_arg, "rb").read()
            idx = raw.rfind(b"PK\\x03\\x04")
            if idx == -1:
                raise RuntimeError("Embedded ZIP payload not found in .bin file")
            zf = zipfile.ZipFile(io.BytesIO(raw[idx:]), "r")
            return ("zip", zf, "")
    base = os.path.dirname(os.path.abspath(__file__))
    return ("dir", None, base)


def iter_payload_files(kind, zf, base):
    if kind == "zip":
        for info in zf.infolist():
            if not info.is_dir():
                yield info.filename.replace("\\\\", "/"), zf.read(info.filename)
    else:
        for root, _, files in os.walk(base):
            for fn in files:
                full = os.path.join(root, fn)
                rel = os.path.relpath(full, base).replace("\\\\", "/")
                yield rel, open(full, "rb").read()


def ensure_mod_settings_enabled(nms_dir: str, backup_root: str, dry_run: bool):
    cfg_path = os.path.join(nms_dir, "Binaries", "SETTINGS", "GCMODSETTINGS.MXML")
    if not os.path.isfile(cfg_path):
        return f"GCMODSETTINGS.MXML not present yet at {cfg_path} (NMS will generate it on launch)"
    text = open(cfg_path, "r", encoding="utf-8", errors="ignore").read()
    pattern = r'(<Property\\s+name="DisableAllMods"\\s+value=")true("\\s*/>)'
    if not re.search(pattern, text, flags=re.IGNORECASE):
        return f"Verified DisableAllMods is false in {cfg_path}"
    if dry_run:
        return f"[dry-run] Would set DisableAllMods=false in {cfg_path}"
    os.makedirs(backup_root, exist_ok=True)
    shutil.copy2(cfg_path, os.path.join(backup_root, "GCMODSETTINGS.MXML.bak"))
    updated = re.sub(pattern, r"\\1false\\2", text, flags=re.IGNORECASE)
    open(cfg_path, "w", encoding="utf-8").write(updated)
    return f"Enabled mods (DisableAllMods -> false) in {cfg_path} (backup saved)"


def main():
    parser = argparse.ArgumentParser(description=f"{MOD_NAME} hardened deployment runner")
    parser.add_argument("source", nargs="?", default="", help="Optional .bin/.zip payload path")
    parser.add_argument("--nms-dir", default="", help="Path to No Man's Sky root folder")
    parser.add_argument("--amumss-dir", default="", help="Path to AMUMSS folder")
    parser.add_argument("--pymhf-dir", default="", help="Path to pyMHF root or Mods folder")
    parser.add_argument("--extract-only", default="", help="Only extract complete bundle to this folder")
    parser.add_argument("--backup-dir", default="", help="Custom backup folder root")
    parser.add_argument("--no-backup-saves", action="store_true", help="Skip NMS save backup")
    parser.add_argument("--run-amumss", action="store_true", help="Invoke AMUMSS BUILDMOD.bat after deploying Lua (Windows)")
    parser.add_argument("--dry-run", action="store_true", help="Show planned deployment actions without writing files")
    args = parser.parse_args()

    kind, zf, base = open_source_reader(args.source)
    files = dict(iter_payload_files(kind, zf, base))

    if args.extract_only:
        out_dir = os.path.abspath(args.extract_only)
        print(f"[AeroSkim Deploy] Extracting {len(files)} files -> {out_dir}")
        for rel, data in sorted(files.items()):
            dest = os.path.join(out_dir, *rel.split("/"))
            if args.dry_run:
                print(f"  [dry-run] extract {dest}")
            else:
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                open(dest, "wb").write(data)
        return 0

    ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_root = os.path.abspath(args.backup_dir or os.path.join(os.path.expanduser("~"), "AeroSkim_Backups", f"{MOD_NAME}_{ts}"))
    nms_dir = find_nms_dir(args.nms_dir)
    amumss_dir = find_amumss_dir(args.amumss_dir)
    pymhf_mods = find_pymhf_mods_dir(args.pymhf_dir, nms_dir)
    save_dirs = [] if args.no_backup_saves else find_save_dirs()

    print(f"[AeroSkim Deploy] Mod: {MOD_NAME} | OS: {platform.system()}")
    print(f"  Backup Root : {backup_root}")
    print(f"  NMS Folder  : {nms_dir or '(not auto-detected; pass --nms-dir)'}")
    print(f"  AMUMSS      : {amumss_dir or '(not auto-detected; pass --amumss-dir)'}")
    print(f"  pyMHF Mods  : {pymhf_mods or '(not auto-detected; pass --pymhf-dir)'}")

    if save_dirs:
        for i, sdir in enumerate(save_dirs):
            dst = os.path.join(backup_root, f"NMS_Saves_{i}")
            if args.dry_run:
                print(f"  [dry-run] backup saves {sdir} -> {dst}")
            else:
                os.makedirs(backup_root, exist_ok=True)
                shutil.copytree(sdir, dst, dirs_exist_ok=True)
                print(f"  [OK] Backed up NMS saves -> {dst}")

    if nms_dir:
        mod_dest = os.path.join(nms_dir, "GAMEDATA", "MODS", MOD_NAME)
        prefix = f"{MOD_NAME}/"
        for rel, data in sorted(files.items()):
            if rel.startswith(prefix):
                sub = rel[len(prefix):]
                target = os.path.join(mod_dest, *sub.split("/"))
                if args.dry_run:
                    print(f"  [dry-run] install runtime config -> {target}")
                else:
                    os.makedirs(os.path.dirname(target), exist_ok=True)
                    open(target, "wb").write(data)
        if not args.dry_run:
            print(f"  [OK] Installed runtime settings & guides -> {mod_dest}")
        print(f"  [OK] {ensure_mod_settings_enabled(nms_dir, backup_root, args.dry_run)}")

    if amumss_dir and LUA_REL in files:
        modscript_dir = os.path.join(amumss_dir, "ModScript")
        lua_dest = os.path.join(modscript_dir, f"{MOD_NAME}.lua")
        if args.dry_run:
            print(f"  [dry-run] install AMUMSS script -> {lua_dest}")
        else:
            os.makedirs(modscript_dir, exist_ok=True)
            if os.path.isfile(lua_dest):
                os.makedirs(backup_root, exist_ok=True)
                shutil.copy2(lua_dest, os.path.join(backup_root, f"{MOD_NAME}.lua.bak"))
            open(lua_dest, "wb").write(files[LUA_REL])
            print(f"  [OK] Installed AMUMSS script -> {lua_dest}")
            bat = os.path.join(amumss_dir, "BUILDMOD.bat")
            if args.run_amumss and os.name == "nt" and os.path.isfile(bat):
                print("  [INFO] Launching AMUMSS BUILDMOD.bat...")
                subprocess.run([bat], cwd=amumss_dir, check=False)

    if pymhf_mods and PY_REL in files:
        py_dest = os.path.join(pymhf_mods, "AeroSkimFlight.py")
        pymhf_root = os.path.dirname(pymhf_mods)
        settings_rel = f"{MOD_NAME}/aero_skim_settings.json"
        if args.dry_run:
            print(f"  [dry-run] install pyMHF runtime -> {py_dest}")
        else:
            os.makedirs(pymhf_mods, exist_ok=True)
            if os.path.isfile(py_dest):
                os.makedirs(backup_root, exist_ok=True)
                shutil.copy2(py_dest, os.path.join(backup_root, "AeroSkimFlight.py.bak"))
            open(py_dest, "wb").write(files[PY_REL])
            if settings_rel in files:
                open(os.path.join(pymhf_mods, "aero_skim_settings.json"), "wb").write(files[settings_rel])
            if RUN_NMSPY_REL in files:
                open(os.path.join(pymhf_root, "run_aeroskim_nmspy.py"), "wb").write(files[RUN_NMSPY_REL])
            if START_BAT_REL in files:
                open(os.path.join(pymhf_root, "Start_AeroSkim_Flight.bat"), "wb").write(files[START_BAT_REL])
            for rel, data in files.items():
                if rel.startswith("AeroSkimSuit/") and not rel.endswith("/"):
                    dest = os.path.join(pymhf_root, *rel.split("/"))
                    os.makedirs(os.path.dirname(dest), exist_ok=True)
                    open(dest, "wb").write(data)
            print(f"  [OK] Installed pyMHF runtime + launcher -> {py_dest}")

    if not (nms_dir and amumss_dir and pymhf_mods):
        stage_dir = os.path.abspath(os.path.join(os.getcwd(), f"{MOD_NAME}_Staged"))
        for rel, data in sorted(files.items()):
            dest = os.path.join(stage_dir, *rel.split("/"))
            if args.dry_run:
                continue
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            open(dest, "wb").write(data)
        if args.dry_run:
            print(f"  [dry-run] would stage missing-target fallback bundle -> {stage_dir}")
        else:
            print(f"  [OK] Staged complete bundle -> {stage_dir}")

    print("[AeroSkim Deploy] Complete.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
`;
}

export function generateWindowsDeployBat(config: FlightModConfig): string {
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  return `@echo off
setlocal
echo =====================================================================
echo  ${config.modName} - Windows Hardened Mod Deployer (NMS ${config.nmsVersion})
echo =====================================================================
where py >nul 2>&1
if %errorlevel%==0 (
  py -3 "%~dp0deploy_aeroskim.py" --run-amumss %*
  goto :done
)
where python >nul 2>&1
if %errorlevel%==0 (
  python "%~dp0deploy_aeroskim.py" --run-amumss %*
  goto :done
)
echo [ERROR] Python 3 was not found in PATH.
echo Copy AMUMSS_Script\\${folderName}.lua into your AMUMSS\\ModScript folder
echo and copy pyMHF_Mods\\AeroSkimFlight.py into your pyMHF\\Mods folder manually.
:done
pause
`;
}

function buildArchiveZip(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): JSZip {
  const zip = new JSZip();
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  const modFolder = zip.folder(folderName);
  if (modFolder) {
    // Safe non-overwriting runtime config, schema, and guides for GAMEDATA/MODS/<modName>/
    modFolder.file('info.json', generateVortexInfoJson(config));
    modFolder.file('aero_skim_settings.json', generateUserSettingsJson(config, presets));
    modFolder.file('aero_skim_settings.schema.json', generateSettingsSchemaJson());
    modFolder.file('CONTROLLER_SHIP_PIGGYBACK.txt', generateControllerBridgeGuide(config, presets));
    modFolder.file('README_VORTEX.txt', generateVortexReadme(config));
    // NMS 5.50+ loads loose partial EXML globals straight from GAMEDATA/MODS/<mod>/ (same layout as
    // current mods such as "Must Go Faster" for 6.45): only the listed properties are overridden.
    modFolder.file('GLOBALS/GCPLAYERGLOBALS.GLOBAL.EXML', generatePlayerGlobalsMxml(config));
    modFolder.file('GLOBALS/GCCAMERAGLOBALS.GLOBAL.EXML', generateCameraGlobalsMxml(config));
  }

  // Keep partial MXML snippets in MXML_Templates_Reference/ so Vortex/manual drop never overwrites full vanilla tables
  const mxmlRef = zip.folder('MXML_Templates_Reference');
  if (mxmlRef) {
    mxmlRef.file('GCPLAYERGLOBALS.GLOBAL.MXML', generatePlayerGlobalsMxml(config));
    mxmlRef.file('GCCAMERAGLOBALS.GLOBAL.MXML', generateCameraGlobalsMxml(config));
    mxmlRef.file(
      'MODELS/COMMON/PLAYER/PLAYERCHARACTER/PLAYERCHARACTER/ENTITIES/PLAYERCHARACTER.ENTITY.MXML',
      generatePlayerEntityPoseMxml(config),
    );
    if (config.enableQuickMenuPresetSwitch || config.enableInGamePoseSwitch) {
      mxmlRef.file('METADATA/UI/EMOTEMENU.MXML', generateEmoteMenuMxml(config, presets));
    }
  }

  // Separate pyMHF runtime hook at archive root so GAMEDATA/MODS/<modName>/ stays clean
  const pymhfFolder = zip.folder('pyMHF_Mods');
  if (pymhfFolder) {
    pymhfFolder.file('AeroSkimFlight.py', generatePyMhfRuntimePy(config, presets));
    pymhfFolder.file('aero_skim_settings.json', generateUserSettingsJson(config, presets));
  }

  // Programmatic NMS.py launcher kept outside pyMHF_Mods/ so pyMHF does not auto-import it as a Mod
  const launcherFolder = zip.folder('Launcher');
  if (launcherFolder) {
    launcherFolder.file('run_aeroskim_nmspy.py', generateRunNmspyPy(config));
  }
  zip.file('Start_AeroSkim_Flight.bat', generateStartFlightBat(config).replace(/\r?\n/g, '\r\n'));

  // External Suit: flight process + Suit Control window (installed to <pyMHF>/AeroSkimSuit/)
  const suitFolder = zip.folder('AeroSkimSuit');
  if (suitFolder) {
    for (const [name, text] of Object.entries(EXTERNAL_SCRIPTS)) suitFolder.file(name, text);
    suitFolder.file('aeroskim_suit.default.json', generateSuitDefaultsJson(config, presets));
  }

  // Include AMUMSS .lua in root and AMUMSS_Script/ for conflict-free merging
  zip.file(`${folderName}.lua`, generateAmumssLua(config, presets));
  const amumssFolder = zip.folder('AMUMSS_Script');
  if (amumssFolder) {
    amumssFolder.file(`${folderName}.lua`, generateAmumssLua(config, presets));
  }

  // Cross-platform Python deployer + Windows launcher
  zip.file('deploy_aeroskim.py', generateDeployPythonScript(config));
  zip.file('DEPLOY_WINDOWS.bat', generateWindowsDeployBat(config).replace(/\r?\n/g, '\r\n'));

  const fomodFolder = zip.folder('fomod');
  if (fomodFolder) {
    fomodFolder.file('info.xml', generateFomodInfoXml(config));
    fomodFolder.file('ModuleConfig.xml', generateFomodModuleConfigXml(config));
  }

  return zip;
}

function uint8ToBase64Lines(bytes: Uint8Array, lineLength = 76): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  const b64 = btoa(binary);
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += lineLength) {
    lines.push(b64.slice(i, i + lineLength));
  }
  return lines.join('\r\n');
}

export async function buildDeployBatText(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): Promise<string> {
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  const zip = buildArchiveZip(config, presets);
  const zipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  const zipBase64 = uint8ToBase64Lines(zipBytes);

  const batHeader = [
    '@echo off',
    'setlocal EnableExtensions',
    `title ${folderName} - Hardened Windows Mod Deployer (NMS ${config.nmsVersion})`,
    'set "AEROSKIM_BAT=%~f0"',
    'set "AEROSKIM_DIR=%~dp0"',
    'set "AEROSKIM_ARGC=0"',
    ':argloop',
    'if "%~1"=="" goto :runps',
    'call set "AEROSKIM_ARG_%AEROSKIM_ARGC%=%~1"',
    'set /a AEROSKIM_ARGC+=1',
    'shift',
    'goto :argloop',
    ':runps',
    'powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "try { $raw = [System.IO.File]::ReadAllText($env:AEROSKIM_BAT, [System.Text.Encoding]::UTF8); $p1 = $raw -split \'(?m)^:: __AEROSKIM_PS_START__\\r?\\n\', 2; if ($p1.Length -lt 2) { throw \'Deployer script marker missing\' }; $p2 = $p1[1] -split \'(?m)^:: __AEROSKIM_ZIP_BASE64__\\r?\\n\', 2; if ($p2.Length -lt 2) { throw \'Zip payload marker missing\' }; & ([ScriptBlock]::Create($p2[0])) $p2[1] } catch { Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 }"',
    'set "AEROSKIM_RC=%ERRORLEVEL%"',
    'echo.',
    'if not "%AEROSKIM_NO_PAUSE%"=="1" pause',
    'exit /b %AEROSKIM_RC%',
    '',
    ':: __AEROSKIM_PS_START__',
  ].join('\r\n');

  const psScript = `param([string]$ZipBase64)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$ModName = '${folderName}'
$NmsVersion = '${config.nmsVersion}'
$BatDir = if ($env:AEROSKIM_DIR) { $env:AEROSKIM_DIR.TrimEnd('\\') } else { (Get-Location).Path }

$NmsDirArg = ''
$AmumssDirArg = ''
$PyMhfDirArg = ''
$ExtractOnlyArg = ''
$BackupDirArg = ''
$NoBackupSaves = $false
$RunAmumss = $false
$DryRun = $false
$NonInteractive = $false

$argc = 0
if ($env:AEROSKIM_ARGC) { [void][int]::TryParse($env:AEROSKIM_ARGC, [ref]$argc) }
$cli = @()
for ($i = 0; $i -lt $argc; $i++) {
  $cli += [Environment]::GetEnvironmentVariable("AEROSKIM_ARG_$i")
}

for ($i = 0; $i -lt $cli.Count; $i++) {
  $a = $cli[$i]
  switch ($a) {
    '--nms-dir'         { if ($i + 1 -lt $cli.Count) { $NmsDirArg = $cli[++$i] } }
    '--amumss-dir'      { if ($i + 1 -lt $cli.Count) { $AmumssDirArg = $cli[++$i] } }
    '--pymhf-dir'       { if ($i + 1 -lt $cli.Count) { $PyMhfDirArg = $cli[++$i] } }
    '--extract-only'    { if ($i + 1 -lt $cli.Count) { $ExtractOnlyArg = $cli[++$i] } }
    '--backup-dir'      { if ($i + 1 -lt $cli.Count) { $BackupDirArg = $cli[++$i] } }
    '--no-backup-saves' { $NoBackupSaves = $true }
    '--run-amumss'      { $RunAmumss = $true }
    '--dry-run'         { $DryRun = $true }
    '--non-interactive' { $NonInteractive = $true }
    '--help' {
      Write-Host "Usage: $($ModName)_Deploy.bat [--nms-dir PATH] [--amumss-dir PATH] [--pymhf-dir PATH] [--extract-only DIR] [--backup-dir DIR] [--no-backup-saves] [--run-amumss] [--dry-run] [--non-interactive]"
      return
    }
  }
}

function Clean-UserPath([string]$p) {
  if (-not $p) { return '' }
  return $p.Trim().Trim('"').Trim("'")
}

function Get-SteamNmsPaths {
  $paths = New-Object System.Collections.Generic.List[string]
  $steamRoots = New-Object System.Collections.Generic.List[string]
  foreach ($reg in @(
    'HKCU:\\Software\\Valve\\Steam',
    'HKLM:\\SOFTWARE\\WOW6432Node\\Valve\\Steam',
    'HKLM:\\SOFTWARE\\Valve\\Steam'
  )) {
    try {
      $item = Get-ItemProperty -Path $reg -ErrorAction Stop
      if ($item.SteamPath)   { $steamRoots.Add(($item.SteamPath -replace '/', '\\')) }
      if ($item.InstallPath) { $steamRoots.Add(($item.InstallPath -replace '/', '\\')) }
    } catch {}
  }
  $steamRoots.Add('C:\\Program Files (x86)\\Steam')
  foreach ($sr in ($steamRoots | Select-Object -Unique)) {
    if (-not (Test-Path -LiteralPath $sr)) { continue }
    $paths.Add((Join-Path $sr "steamapps\\common\\No Man's Sky"))
    $vdf = Join-Path $sr 'steamapps\\libraryfolders.vdf'
    if (Test-Path -LiteralPath $vdf) {
      $content = Get-Content -LiteralPath $vdf -Raw -ErrorAction SilentlyContinue
      if ($content) {
        foreach ($m in [regex]::Matches($content, '"path"\\s+"([^"]+)"')) {
          $lib = $m.Groups[1].Value -replace '\\\\\\\\', '\\'
          $paths.Add((Join-Path $lib "steamapps\\common\\No Man's Sky"))
        }
      }
    }
  }
  return $paths | Select-Object -Unique
}

function Find-NmsDir([string]$Explicit) {
  $Explicit = Clean-UserPath $Explicit
  if ($Explicit -and (Test-Path -LiteralPath $Explicit)) { return (Resolve-Path -LiteralPath $Explicit).Path }
  $cands = New-Object System.Collections.Generic.List[string]
  foreach ($p in (Get-SteamNmsPaths)) { $cands.Add($p) }
  foreach ($p in @(
    "D:\\SteamLibrary\\steamapps\\common\\No Man's Sky",
    "E:\\SteamLibrary\\steamapps\\common\\No Man's Sky",
    "F:\\SteamLibrary\\steamapps\\common\\No Man's Sky",
    "C:\\GOG Games\\No Man's Sky",
    "D:\\GOG Games\\No Man's Sky",
    "C:\\XboxGames\\No Man's Sky\\Content"
  )) { $cands.Add($p) }
  foreach ($c in ($cands | Select-Object -Unique)) {
    if ((Test-Path -LiteralPath $c) -and ((Test-Path -LiteralPath (Join-Path $c 'GAMEDATA')) -or (Test-Path -LiteralPath (Join-Path $c 'Binaries')))) {
      return (Resolve-Path -LiteralPath $c).Path
    }
  }
  return ''
}

function Find-AmumssDir([string]$Explicit) {
  $Explicit = Clean-UserPath $Explicit
  if ($Explicit -and (Test-Path -LiteralPath $Explicit)) { return (Resolve-Path -LiteralPath $Explicit).Path }
  $cands = New-Object System.Collections.Generic.List[string]
  foreach ($p in @(
    'C:\\AMUMSS', 'D:\\AMUMSS', 'E:\\AMUMSS',
    (Join-Path $env:USERPROFILE 'AMUMSS'),
    (Join-Path $env:USERPROFILE 'Downloads\\AMUMSS'),
    (Join-Path $env:USERPROFILE 'Desktop\\AMUMSS'),
    (Join-Path $env:USERPROFILE 'Documents\\AMUMSS')
  )) { $cands.Add($p) }
  foreach ($searchRoot in @('C:\\', 'D:\\', (Join-Path $env:USERPROFILE 'Downloads'), (Join-Path $env:USERPROFILE 'Desktop'), (Join-Path $env:USERPROFILE 'Documents'))) {
    if (Test-Path -LiteralPath $searchRoot) {
      Get-ChildItem -LiteralPath $searchRoot -Directory -Filter '*AMUMSS*' -ErrorAction SilentlyContinue | ForEach-Object {
        $cands.Add($_.FullName)
      }
    }
  }
  foreach ($c in ($cands | Select-Object -Unique)) {
    if ((Test-Path -LiteralPath $c) -and ((Test-Path -LiteralPath (Join-Path $c 'BUILDMOD.bat')) -or (Test-Path -LiteralPath (Join-Path $c 'ModScript')))) {
      return (Resolve-Path -LiteralPath $c).Path
    }
  }
  return ''
}

function Find-PyMhfModsDir([string]$Explicit, [string]$NmsDir) {
  $Explicit = Clean-UserPath $Explicit
  if ($Explicit) {
    $sub = Join-Path $Explicit 'Mods'
    if (Test-Path -LiteralPath $sub) { return $sub }
    return $Explicit
  }
  # Prefer the mod_dir pyMHF itself is configured to load (pymhf run nmspy)
  $localCfg = Join-Path $env:APPDATA 'pymhf\\nmspy\\pymhf.local.toml'
  if (Test-Path -LiteralPath $localCfg) {
    $m = Select-String -LiteralPath $localCfg -Pattern '^\\s*mod_dir\\s*=\\s*["'']([^"'']+)["'']' | Select-Object -First 1
    if ($m) {
      $configured = $m.Matches[0].Groups[1].Value -replace '/', '\\'
      if (Test-Path -LiteralPath $configured) { return $configured }
    }
  }
  $cands = @(
    (Join-Path $env:APPDATA 'pymhf\\Mods'),
    (Join-Path $env:LOCALAPPDATA 'pymhf\\Mods'),
    (Join-Path $env:USERPROFILE 'pyMHF\\Mods'),
    (Join-Path $env:USERPROFILE 'pymhf\\Mods')
  )
  if ($NmsDir) { $cands += (Join-Path $NmsDir 'Binaries\\Mods') }
  foreach ($c in $cands) {
    $parent = Split-Path -Path $c -Parent
    if ((Test-Path -LiteralPath $c) -or ($parent -and (Test-Path -LiteralPath $parent))) {
      return $c
    }
  }
  return ''
}

function Ensure-ModSettingsEnabled([string]$NmsDir, [string]$BackupRoot, [bool]$DryRunMode) {
  $cfg = Join-Path $NmsDir 'Binaries\\SETTINGS\\GCMODSETTINGS.MXML'
  if (-not (Test-Path -LiteralPath $cfg)) {
    return "GCMODSETTINGS.MXML not created yet ($cfg) - NMS generates it on first launch."
  }
  $txt = [System.IO.File]::ReadAllText($cfg, [System.Text.Encoding]::UTF8)
  $pat = '(?i)(<Property\\s+name="DisableAllMods"\\s+value=")true("\\s*/>)'
  if (-not [regex]::IsMatch($txt, $pat)) {
    return "Verified DisableAllMods=false in $cfg"
  }
  if ($DryRunMode) {
    return "[dry-run] Would set DisableAllMods=false in $cfg"
  }
  New-Item -ItemType Directory -Force -Path $BackupRoot | Out-Null
  Copy-Item -LiteralPath $cfg -Destination (Join-Path $BackupRoot 'GCMODSETTINGS.MXML.bak') -Force
  $updated = [regex]::Replace($txt, $pat, '${'${1}false${2}'}')
  [System.IO.File]::WriteAllText($cfg, $updated, (New-Object System.Text.UTF8Encoding($false)))
  return "Updated DisableAllMods -> false in $cfg (backup saved)."
}

Write-Host '=====================================================================' -ForegroundColor Cyan
Write-Host " $ModName - Hardened Windows Self-Extracting Deployer (NMS $NmsVersion)" -ForegroundColor Cyan
Write-Host '=====================================================================' -ForegroundColor Cyan

$tmpRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("AeroSkim_" + [Guid]::NewGuid().ToString('N'))
$zipPath = Join-Path $tmpRoot 'payload.zip'
$extractDir = Join-Path $tmpRoot 'bundle'
New-Item -ItemType Directory -Force -Path $extractDir | Out-Null

try {
  $cleanB64 = $ZipBase64 -replace '\\s+', ''
  $zipBytes = [System.Convert]::FromBase64String($cleanB64)
  [System.IO.File]::WriteAllBytes($zipPath, $zipBytes)
  [System.IO.Compression.ZipFile]::ExtractToDirectory($zipPath, $extractDir)

  if ($ExtractOnlyArg) {
    $destOut = Clean-UserPath $ExtractOnlyArg
    Write-Host "[Extract-Only] Unpacking complete bundle -> $destOut"
    if (-not $DryRun) {
      New-Item -ItemType Directory -Force -Path $destOut | Out-Null
      Copy-Item -Path (Join-Path $extractDir '*') -Destination $destOut -Recurse -Force
    }
    return
  }

  $ts = Get-Date -Format 'yyyyMMdd_HHmmss'
  $backupRoot = if ($BackupDirArg) { Clean-UserPath $BackupDirArg } else { Join-Path $env:USERPROFILE ("AeroSkim_Backups\\" + $ModName + "_" + $ts) }
  $nmsDir = Find-NmsDir $NmsDirArg
  $amumssDir = Find-AmumssDir $AmumssDirArg
  $pymhfMods = Find-PyMhfModsDir $PyMhfDirArg $nmsDir

  if (-not $NonInteractive -and -not $DryRun) {
    if (-not $nmsDir) {
      Write-Host '[?] No Man''s Sky install folder not auto-detected.' -ForegroundColor Yellow
      $ans = Clean-UserPath (Read-Host '    Paste NMS root folder (or press Enter to skip)')
      if ($ans -and (Test-Path -LiteralPath $ans)) { $nmsDir = (Resolve-Path -LiteralPath $ans).Path }
    }
    if (-not $amumssDir) {
      Write-Host '[?] AMUMSS folder not auto-detected.' -ForegroundColor Yellow
      $ans = Clean-UserPath (Read-Host '    Paste AMUMSS folder (or press Enter to skip)')
      if ($ans -and (Test-Path -LiteralPath $ans)) { $amumssDir = (Resolve-Path -LiteralPath $ans).Path }
    }
    if (-not $pymhfMods) {
      Write-Host '[?] pyMHF Mods folder not auto-detected.' -ForegroundColor Yellow
      $ans = Clean-UserPath (Read-Host '    Paste pyMHF root or Mods folder (or press Enter to skip)')
      if ($ans) {
        $sub = Join-Path $ans 'Mods'
        $pymhfMods = if (Test-Path -LiteralPath $sub) { $sub } else { $ans }
      }
    }
  }

  Write-Host "  Backup Root : $backupRoot"
  Write-Host ("  NMS Folder  : " + $(if ($nmsDir) { $nmsDir } else { '(skipped)' }))
  Write-Host ("  AMUMSS      : " + $(if ($amumssDir) { $amumssDir } else { '(skipped)' }))
  Write-Host ("  pyMHF Mods  : " + $(if ($pymhfMods) { $pymhfMods } else { '(skipped)' }))
  Write-Host ''

  $saveSrc = Join-Path $env:APPDATA 'HelloGames\\NMS'
  if (-not $NoBackupSaves -and (Test-Path -LiteralPath $saveSrc)) {
    $saveDst = Join-Path $backupRoot 'NMS_Saves'
    if ($DryRun) {
      Write-Host "[dry-run] Would back up saves $saveSrc -> $saveDst"
    } else {
      New-Item -ItemType Directory -Force -Path $saveDst | Out-Null
      Copy-Item -Path (Join-Path $saveSrc '*') -Destination $saveDst -Recurse -Force
      Write-Host "[OK] Backed up NMS saves -> $saveDst" -ForegroundColor Green
    }
  }

  if ($nmsDir) {
    $modSrc = Join-Path $extractDir $ModName
    $modDst = Join-Path $nmsDir ("GAMEDATA\\MODS\\" + $ModName)
    if ($DryRun) {
      Write-Host "[dry-run] Would install runtime settings & guides -> $modDst"
    } else {
      New-Item -ItemType Directory -Force -Path $modDst | Out-Null
      Copy-Item -Path (Join-Path $modSrc '*') -Destination $modDst -Recurse -Force
      Write-Host "[OK] Installed runtime settings & guides -> $modDst" -ForegroundColor Green
    }
    $cfgMsg = Ensure-ModSettingsEnabled $nmsDir $backupRoot $DryRun
    Write-Host "[OK] $cfgMsg" -ForegroundColor Green
  }

  if ($amumssDir) {
    $luaSrc = Join-Path $extractDir ("AMUMSS_Script\\" + $ModName + ".lua")
    $modScriptDir = Join-Path $amumssDir 'ModScript'
    $luaDst = Join-Path $modScriptDir ($ModName + '.lua')
    if ($DryRun) {
      Write-Host "[dry-run] Would install AMUMSS script -> $luaDst"
    } else {
      New-Item -ItemType Directory -Force -Path $modScriptDir | Out-Null
      if (Test-Path -LiteralPath $luaDst) {
        New-Item -ItemType Directory -Force -Path $backupRoot | Out-Null
        Copy-Item -LiteralPath $luaDst -Destination (Join-Path $backupRoot ($ModName + '.lua.bak')) -Force
      }
      Copy-Item -LiteralPath $luaSrc -Destination $luaDst -Force
      Write-Host "[OK] Installed AMUMSS script -> $luaDst" -ForegroundColor Green
    }
  }

  if ($pymhfMods) {
    $pySrc = Join-Path $extractDir 'pyMHF_Mods\\AeroSkimFlight.py'
    $settingsSrc = Join-Path $extractDir ($ModName + '\\aero_skim_settings.json')
    $runnerSrc = Join-Path $extractDir 'Launcher\\run_aeroskim_nmspy.py'
    $startBatSrc = Join-Path $extractDir 'Start_AeroSkim_Flight.bat'
    $pyDst = Join-Path $pymhfMods 'AeroSkimFlight.py'
    $pyRoot = Split-Path -Path $pymhfMods -Parent
    if ($DryRun) {
      Write-Host "[dry-run] Would install pyMHF runtime -> $pyDst"
    } else {
      New-Item -ItemType Directory -Force -Path $pymhfMods | Out-Null
      if (Test-Path -LiteralPath $pyDst) {
        New-Item -ItemType Directory -Force -Path $backupRoot | Out-Null
        Copy-Item -LiteralPath $pyDst -Destination (Join-Path $backupRoot 'AeroSkimFlight.py.bak') -Force
      }
      Copy-Item -LiteralPath $pySrc -Destination $pyDst -Force
      if (Test-Path -LiteralPath $settingsSrc) {
        Copy-Item -LiteralPath $settingsSrc -Destination (Join-Path $pymhfMods 'aero_skim_settings.json') -Force
      }
      if (Test-Path -LiteralPath $runnerSrc) {
        Copy-Item -LiteralPath $runnerSrc -Destination (Join-Path $pyRoot 'run_aeroskim_nmspy.py') -Force
      }
      if (Test-Path -LiteralPath $startBatSrc) {
        Copy-Item -LiteralPath $startBatSrc -Destination (Join-Path $pyRoot 'Start_AeroSkim_Flight.bat') -Force
        Copy-Item -LiteralPath $startBatSrc -Destination (Join-Path $BatDir 'Start_AeroSkim_Flight.bat') -Force
      }
      $suitSrc = Join-Path $extractDir 'AeroSkimSuit'
      if (Test-Path -LiteralPath $suitSrc) {
        foreach ($suitDst in @((Join-Path $pyRoot 'AeroSkimSuit'), (Join-Path $BatDir 'AeroSkimSuit'))) {
          New-Item -ItemType Directory -Force -Path $suitDst | Out-Null
          Copy-Item -Path (Join-Path $suitSrc '*') -Destination $suitDst -Recurse -Force
        }
        Write-Host "[OK] Installed AeroSkim Suit (flight process + Suit Control) -> $pyRoot\\AeroSkimSuit" -ForegroundColor Green
      }
      Write-Host "[OK] Installed pyMHF runtime & Start_AeroSkim_Flight.bat -> $pyRoot" -ForegroundColor Green
    }
  } else {
    $runnerSrc = Join-Path $extractDir 'Launcher\\run_aeroskim_nmspy.py'
    $startBatSrc = Join-Path $extractDir 'Start_AeroSkim_Flight.bat'
    if (-not $DryRun) {
      $localMods = Join-Path $BatDir 'Mods'
      New-Item -ItemType Directory -Force -Path $localMods | Out-Null
      Copy-Item -LiteralPath (Join-Path $extractDir 'pyMHF_Mods\\AeroSkimFlight.py') -Destination (Join-Path $localMods 'AeroSkimFlight.py') -Force
      Copy-Item -LiteralPath (Join-Path $extractDir ($ModName + '\\aero_skim_settings.json')) -Destination (Join-Path $localMods 'aero_skim_settings.json') -Force
      if (Test-Path -LiteralPath $runnerSrc) {
        Copy-Item -LiteralPath $runnerSrc -Destination (Join-Path $BatDir 'run_aeroskim_nmspy.py') -Force
      }
      if (Test-Path -LiteralPath $startBatSrc) {
        Copy-Item -LiteralPath $startBatSrc -Destination (Join-Path $BatDir 'Start_AeroSkim_Flight.bat') -Force
      }
      $suitSrc = Join-Path $extractDir 'AeroSkimSuit'
      if (Test-Path -LiteralPath $suitSrc) {
        $suitDst = Join-Path $BatDir 'AeroSkimSuit'
        New-Item -ItemType Directory -Force -Path $suitDst | Out-Null
        Copy-Item -Path (Join-Path $suitSrc '*') -Destination $suitDst -Recurse -Force
      }
      Write-Host "[OK] Created portable Start_AeroSkim_Flight.bat & Mods\\ right next to deployer!" -ForegroundColor Green
    }
  }

  if (-not ($nmsDir -and $amumssDir -and $pymhfMods)) {
    $stageDir = Join-Path $BatDir ($ModName + '_Staged')
    if ($DryRun) {
      Write-Host "[dry-run] Would stage fallback bundle -> $stageDir"
    } else {
      New-Item -ItemType Directory -Force -Path $stageDir | Out-Null
      Copy-Item -Path (Join-Path $extractDir '*') -Destination $stageDir -Recurse -Force
      Write-Host "[OK] Staged complete files for any skipped folders -> $stageDir" -ForegroundColor Yellow
    }
  }

  if ($amumssDir -and -not $DryRun) {
    $buildBat = Join-Path $amumssDir 'BUILDMOD.bat'
    if (Test-Path -LiteralPath $buildBat) {
      $shouldRun = $RunAmumss
      if (-not $shouldRun -and -not $NonInteractive) {
        Write-Host '[INFO] Globals are already installed as loose EXML; an AMUMSS build is only needed to merge with other mods that edit the same globals.' -ForegroundColor Cyan
        $yn = Read-Host 'Launch AMUMSS BUILDMOD.bat anyway? (Y/N, default N)'
        $shouldRun = ($yn -match '^[Yy]')
      }
      if ($shouldRun) {
        Write-Host '[INFO] Running AMUMSS BUILDMOD.bat...' -ForegroundColor Cyan
        Start-Process -FilePath $buildBat -WorkingDirectory $amumssDir -Wait
      }
    }
  }

  Write-Host ''
  Write-Host '[AeroSkim] Deployment finished! Double-click Start_AeroSkim_Flight.bat to launch NMS with live flight.' -ForegroundColor Cyan
} finally {
  if (Test-Path -LiteralPath $tmpRoot) {
    Remove-Item -LiteralPath $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}
`;

  const psCrlf = psScript.replace(/\r?\n/g, '\r\n');
  return `${batHeader}\r\n${psCrlf}\r\n:: __AEROSKIM_ZIP_BASE64__\r\n${zipBase64}\r\n`;
}

export async function exportDeployBat(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): Promise<void> {
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  const batText = await buildDeployBatText(config, presets);
  const blob = new Blob([batText], { type: 'application/x-msdos-program;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${folderName}_Deploy.bat`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportVortexZip(
  config: FlightModConfig,
  presets: FlightPreset[] = FLIGHT_PRESETS,
): Promise<void> {
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
  const zip = buildArchiveZip(config, presets);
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
