import React, { useRef, useState } from 'react';
import { Download, RotateCcw, Sliders, Sparkles, Upload } from 'lucide-react';
import {
  DEFAULT_FLIGHT_CONFIG,
  FLIGHT_PRESETS,
  FlightModConfig,
  FlightPose,
  FlightPreset,
  FuelMode,
  PRESET_TUNABLE_KEYS,
  downloadTextFile,
  exportDeployBat,
  exportVortexZip,
  generateAmumssLua,
  parseImportedPresetsJson,
  parseImportedSettingsJson,
} from './mod/nmsFlightMod';
import { FlightSandbox } from './components/FlightSandbox';
import { PerformanceChart } from './components/PerformanceChart';
import { ModSourcePanel } from './components/ModSourcePanel';
import { AmumssGuidePanel } from './components/AmumssGuidePanel';
import { ArchitecturePanel } from './components/ArchitecturePanel';

type ActiveTab = 'studio' | 'amumss' | 'source' | 'architecture';

interface SliderRowProps {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  amber?: boolean;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  hint,
  value,
  min,
  max,
  step,
  unit = '',
  amber = false,
  onChange,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-slate-200 font-medium">{label}</span>
      <span className="font-mono text-slate-100">
        {Number.isInteger(step) ? value : value.toFixed(2)}
        {unit && <span className="text-slate-400 ml-1">{unit}</span>}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className={`telemetry-slider w-full ${amber ? 'amber' : ''}`}
      aria-label={label}
    />
    <p className="text-[11px] text-slate-500 leading-snug">{hint}</p>
  </div>
);

const cloneDefaultPresets = (): FlightPreset[] =>
  FLIGHT_PRESETS.map((p) => ({ ...p, config: { ...p.config } }));

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [presets, setPresets] = useState<FlightPreset[]>(cloneDefaultPresets);
  const [config, setConfig] = useState<FlightModConfig>(DEFAULT_FLIGHT_CONFIG);
  const [activePresetId, setActivePresetId] = useState<string>('balanced-ship-skip');
  const [exporting, setExporting] = useState(false);
  const [exportingBat, setExportingBat] = useState(false);
  const [importNotice, setImportNotice] = useState<string>('');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const isPresetTunable = (key: keyof FlightModConfig) => PRESET_TUNABLE_KEYS.includes(key);

  const updateField = <K extends keyof FlightModConfig>(key: K, value: FlightModConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    if (isPresetTunable(key)) {
      setPresets((prevPresets) =>
        prevPresets.map((p) =>
          p.id === activePresetId ? { ...p, config: { ...p.config, [key]: value } } : p,
        ),
      );
    }
  };

  const mergePresetIntoConfig = (
    prev: FlightModConfig,
    preset: FlightPreset,
  ): FlightModConfig => {
    const next: FlightModConfig = { ...prev };
    const assignKey = <K extends keyof FlightModConfig>(key: K) => {
      const val = preset.config[key];
      next[key] = val !== undefined ? val : DEFAULT_FLIGHT_CONFIG[key];
    };
    PRESET_TUNABLE_KEYS.forEach(assignKey);
    return next;
  };

  const applyPreset = (presetId: string) => {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(presetId);
    setConfig((prev) => mergePresetIntoConfig(prev, preset));
  };

  const resetSinglePreset = (presetId: string) => {
    const factory = FLIGHT_PRESETS.find((p) => p.id === presetId);
    if (!factory) return;
    const restored: FlightPreset = { ...factory, config: { ...factory.config } };
    setPresets((prev) => prev.map((p) => (p.id === presetId ? restored : p)));
    if (activePresetId === presetId) {
      setConfig((prev) => mergePresetIntoConfig(prev, restored));
    }
  };

  const isPresetModified = (preset: FlightPreset) => {
    const factory = FLIGHT_PRESETS.find((f) => f.id === preset.id);
    if (!factory) return false;
    const keys = new Set([
      ...Object.keys(factory.config),
      ...Object.keys(preset.config),
    ]) as Set<keyof FlightModConfig>;
    for (const k of keys) {
      if (preset.config[k] !== factory.config[k]) return true;
    }
    return false;
  };

  const handleImportSettings = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const updated = parseImportedSettingsJson(text, config);
      const importedPresets = parseImportedPresetsJson(text, presets);
      setConfig(updated);
      setPresets(importedPresets);
      setImportNotice(`Loaded ${file.name}`);
      setTimeout(() => setImportNotice(''), 2800);
    } catch {
      setImportNotice('Invalid JSON settings file');
      setTimeout(() => setImportNotice(''), 2800);
    } finally {
      e.target.value = '';
    }
  };

  const handleExportZip = async () => {
    setExporting(true);
    try {
      await exportVortexZip(config, presets);
    } finally {
      setExporting(false);
    }
  };

  const handleExportBat = async () => {
    setExportingBat(true);
    try {
      await exportDeployBat(config, presets);
    } finally {
      setExportingBat(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#07090E] text-slate-100">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#07090E]/95 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            AeroSkim Studio
          </button>

          {/* Zone 2: 4 single-line navigation links */}
          <nav className="flex items-center gap-6 overflow-x-auto">
            {(
              [
                { id: 'studio', label: 'Flight Studio' },
                { id: 'amumss', label: 'AMUMSS Guide' },
                { id: 'source', label: 'Mod Source' },
                { id: 'architecture', label: 'Architecture' },
              ] as { id: ActiveTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-4 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'border-cyan-400 text-slate-100'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary AMUMSS CTA + Secondary Bundle Export */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
                downloadTextFile(`${folderName}.lua`, generateAmumssLua(config, presets));
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm shadow-cyan-500/20"
              title="Download standalone AMUMSS Mod Script ready for BUILDMOD.bat"
            >
              <Download className="w-3.5 h-3.5" />
              Download AMUMSS .lua
            </button>
            <button
              type="button"
              onClick={handleExportBat}
              disabled={exportingBat}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium bg-amber-500/15 text-amber-200 border border-amber-500/40 rounded hover:bg-amber-500/25 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Download self-contained Windows .bat deployer (auto-detects NMS/AMUMSS/pyMHF, backs up saves, & deploys all files)"
            >
              <Download className="w-3.5 h-3.5" />
              {exportingBat ? 'Packing .bat...' : 'Export Deployer (.bat)'}
            </button>
            <button
              type="button"
              onClick={handleExportZip}
              disabled={exporting}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium bg-[#0F1420] text-slate-200 border border-slate-700 rounded hover:border-slate-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Export complete package with AMUMSS script, pyMHF hook, and Vortex FOMOD"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? 'Building...' : 'Export Bundle (.zip)'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6">
        {activeTab === 'studio' && (
          <div className="grid grid-cols-1 xl:grid-cols-[360px_minmax(0,1fr)] gap-6 items-start">
            {/* Left Control & Parameter Column */}
            <aside className="border border-slate-800 bg-[#0B0F19] rounded-md p-5 space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <Sliders className="w-4 h-4 text-cyan-400" />
                  Flight Parameters
                </div>
                <div className="flex items-center gap-2.5">
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportSettings}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    Import JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPresets(cloneDefaultPresets());
                      setConfig(DEFAULT_FLIGHT_CONFIG);
                      setActivePresetId('balanced-ship-skip');
                    }}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>
              </div>
              {importNotice && (
                <div className="text-[11px] font-mono text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 rounded px-2.5 py-1.5">
                  {importNotice}
                </div>
              )}

              {/* Mod Identity */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1" htmlFor="mod-name">
                    Mod Folder Name
                  </label>
                  <input
                    id="mod-name"
                    type="text"
                    value={config.modName}
                    onChange={(e) => updateField('modName', e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#07090E] border border-slate-800 rounded text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1" htmlFor="mod-author">
                    Author
                  </label>
                  <input
                    id="mod-author"
                    type="text"
                    value={config.modAuthor}
                    onChange={(e) => updateField('modAuthor', e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#07090E] border border-slate-800 rounded text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Flight Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-300">
                    Flight Handling Presets
                  </span>
                  {(() => {
                    const activePreset = presets.find((p) => p.id === activePresetId);
                    if (activePreset && isPresetModified(activePreset)) {
                      return (
                        <button
                          type="button"
                          onClick={() => resetSinglePreset(activePreset.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Reset {activePreset.name}
                        </button>
                      );
                    }
                    return (
                      <span className="text-[11px] font-mono text-slate-500">Auto-saved</span>
                    );
                  })()}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {presets.map((preset) => {
                    const modified = isPresetModified(preset);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset.id)}
                        className={`px-2.5 py-2 text-left text-xs rounded border transition-colors cursor-pointer ${
                          activePresetId === preset.id
                            ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                            : 'bg-[#0F1420] border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="font-medium truncate">{preset.name}</div>
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400 mt-0.5">
                          <span className="tabular-nums">
                            {preset.config.rocketBootsMaxSpeed ?? config.rocketBootsMaxSpeed} u/s
                          </span>
                          {modified && <span className="text-amber-400">Edited</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">
                  Any slider adjustments below automatically customize the selected preset and its
                  Quick Menu slot.
                </p>
              </div>

              {/* AMUMSS 1-Click Action Banner */}
              <div className="p-3.5 bg-[#07090E] border border-cyan-500/30 rounded-md space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-cyan-300">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    AMUMSS Automated Build
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">BUILDMOD.bat</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Decompiles, merges, and builds a native conflict-free <span className="font-mono text-slate-200">.pak</span> against your local game files.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';
                    downloadTextFile(`${folderName}.lua`, generateAmumssLua(config, presets));
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium bg-cyan-500/15 text-cyan-200 border border-cyan-500/40 rounded hover:bg-cyan-500/25 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download {config.modName}.lua
                </button>
              </div>

              {/* Section 0: Pose & Controller Piggyback */}
              <div className="space-y-3.5 border-t border-slate-800 pt-4">
                <div className="text-xs font-semibold text-slate-200">
                  00. Toggle, Hover &amp; Ship Controls
                </div>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                  <span>Normal jetpack until double-tap</span>
                  <input
                    type="checkbox"
                    checked={config.normalJetpackUntilToggle}
                    onChange={(e) => updateField('normalJetpackUntilToggle', e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                </label>

                <div>
                  <div className="text-[11px] text-slate-400 mb-1.5">Flight Pose Style</div>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#07090E] border border-slate-800 rounded">
                    {(
                      [
                        { id: 'iron-man', label: 'Iron Man Pose' },
                        { id: 'superman', label: 'Superman Pose' },
                      ] as { id: FlightPose; label: string }[]
                    ).map((pose) => (
                      <button
                        key={pose.id}
                        type="button"
                        onClick={() => updateField('flightPose', pose.id)}
                        className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          config.flightPose === pose.id
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {pose.label}
                      </button>
                    ))}
                  </div>
                </div>

                <SliderRow
                  label="Active Flight Angle (From Ground)"
                  hint="5° above horizon = 85° forward lean, nearly parallel to planet ground"
                  value={config.activeFlightGroundPitchDeg}
                  min={0}
                  max={25}
                  step={1}
                  unit="°"
                  onChange={(v) => updateField('activeFlightGroundPitchDeg', v)}
                />

                <div>
                  <div className="text-[11px] text-slate-400 mb-1.5">
                    Ship Steering Style (Matches In-Game)
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#07090E] border border-slate-800 rounded">
                    {(
                      [
                        { id: 'tethered', label: 'Tethered' },
                        { id: 'locked', label: 'Locked' },
                      ] as const
                    ).map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => updateField('shipControlStyle', style.id)}
                        className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          config.shipControlStyle === style.id
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {style.label}
                      </button>
                    ))}
                  </div>
                </div>

                <SliderRow
                  label="Double-Tap Toggle Window"
                  hint="Normal jetpack until airborne double-tap engages Hover & Ship Flight"
                  value={config.doubleTapWindow}
                  min={0.14}
                  max={0.42}
                  step={0.02}
                  unit="s"
                  onChange={(v) => updateField('doubleTapWindow', v)}
                />

                <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                  <span>Piggyback controller ship piloting</span>
                  <input
                    type="checkbox"
                    checked={config.controllerPiggyback}
                    onChange={(e) => updateField('controllerPiggyback', e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                  <span>Invert pitch Y (matches ship setting)</span>
                  <input
                    type="checkbox"
                    checked={config.mirrorShipInvertY}
                    onChange={(e) => updateField('mirrorShipInvertY', e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                  <span>Quick-Menu in-game pose toggle</span>
                  <input
                    type="checkbox"
                    checked={config.enableInGamePoseSwitch}
                    onChange={(e) => updateField('enableInGamePoseSwitch', e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                  <span>Quick-Menu handling preset toggle</span>
                  <input
                    type="checkbox"
                    checked={config.enableQuickMenuPresetSwitch}
                    onChange={(e) => updateField('enableQuickMenuPresetSwitch', e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                </label>
              </div>

              {/* Section 1: Propulsion & Speed */}
              <div className="space-y-4 border-t border-slate-800 pt-4">
                <div className="text-xs font-semibold text-slate-200">
                  01. Propulsion &amp; Velocity
                </div>
                <SliderRow
                  label="Max Cruise Speed"
                  hint="JetpackMaxSpeed (vanilla: 5 u/s)"
                  value={config.maxCruiseSpeed}
                  min={10}
                  max={85}
                  step={1}
                  unit="u/s"
                  onChange={(v) => updateField('maxCruiseSpeed', v)}
                />
                <SliderRow
                  label="Forward Acceleration"
                  hint="JetpackForce horizontal drive (vanilla: 31)"
                  value={config.forwardThrust}
                  min={25}
                  max={150}
                  step={1}
                  onChange={(v) => updateField('forwardThrust', v)}
                />
                <SliderRow
                  label="Vertical Climb Lift"
                  hint="JetpackUpForce climb rate (vanilla: 30)"
                  value={config.verticalLift}
                  min={15}
                  max={95}
                  step={1}
                  onChange={(v) => updateField('verticalLift', v)}
                />
                <SliderRow
                  label="Ignition Launch Burst"
                  hint="JetpackIgnitionForce takeoff kick (vanilla: 60)"
                  value={config.ignitionForce}
                  min={40}
                  max={180}
                  step={2}
                  onChange={(v) => updateField('ignitionForce', v)}
                />
              </div>

              {/* Section 2: Ship-Skip Braking & Surge */}
              <div className="space-y-4 border-t border-slate-800 pt-4">
                <div className="text-xs font-semibold text-slate-200">
                  02. Braking &amp; Ship-Scale Speed
                </div>
                <SliderRow
                  label="Air Brake Response"
                  hint="JetpackBrake stops drift cleanly on release (vanilla: 2.2)"
                  value={config.airBrake}
                  min={1}
                  max={15}
                  step={0.5}
                  unit="×"
                  onChange={(v) => updateField('airBrake', v)}
                />
                <SliderRow
                  label="Max Atmospheric Flight Speed"
                  hint="RocketBootsMaxSpeed in planetary flight (set up to 2,500+ u/s for atmospheric hypersonic flight)"
                  value={config.rocketBootsMaxSpeed}
                  min={18}
                  max={2500}
                  step={config.rocketBootsMaxSpeed > 300 ? 25 : 2}
                  unit="u/s"
                  amber
                  onChange={(v) => updateField('rocketBootsMaxSpeed', v)}
                />
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {[
                    { label: 'Standard (54)', val: 54 },
                    { label: 'High-Mach (180)', val: 180 },
                    { label: 'Sub-Orbital (650)', val: 650 },
                    { label: 'Hypersonic (2,000+)', val: 2200 },
                  ].map((chip) => (
                    <button
                      key={chip.val}
                      type="button"
                      onClick={() => updateField('rocketBootsMaxSpeed', chip.val)}
                      className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                        config.rocketBootsMaxSpeed === chip.val
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-[#0F1420] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                <SliderRow
                  label="Atmospheric Boost Impulse"
                  hint="RocketBootsImpulse surge force pushing towards max speed"
                  value={config.rocketBootsImpulse}
                  min={40}
                  max={1200}
                  step={10}
                  unit="u/s²"
                  onChange={(v) => updateField('rocketBootsImpulse', v)}
                />
                <SliderRow
                  label="Hover Drift Damping"
                  hint="0.0 = stationary mid-air hover with zero sink or climb"
                  value={config.hoverDamping}
                  min={0}
                  max={10}
                  step={0.5}
                  onChange={(v) => updateField('hoverDamping', v)}
                />
              </div>

              {/* Section 2b: Interplanetary Supersonic Boost */}
              <div className="space-y-4 border-t border-slate-800 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    02b. Interplanetary Space Boost
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateField('interplanetarySupersonic', !config.interplanetarySupersonic)
                    }
                    className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                      config.interplanetarySupersonic
                        ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    {config.interplanetarySupersonic ? 'Enabled' : 'Disabled'}
                  </button>
                </div>

                {config.interplanetarySupersonic && (
                  <>
                    <SliderRow
                      label="Planet-to-Planet Max Speed"
                      hint="SpaceJetpackMaxSpeed & SpacewalkMaxSpeed (intra-system)"
                      value={config.interplanetaryMaxSpeed}
                      min={120}
                      max={2500}
                      step={50}
                      unit="u/s"
                      amber
                      onChange={(v) => updateField('interplanetaryMaxSpeed', v)}
                    />
                    <SliderRow
                      label="Exoatmospheric Thrust"
                      hint="SpaceJetpackForce & SpacewalkForce acceleration in space"
                      value={config.interplanetaryThrust}
                      min={80}
                      max={1200}
                      step={20}
                      onChange={(v) => updateField('interplanetaryThrust', v)}
                    />
                    <SliderRow
                      label="Spacewalk Air Brake"
                      hint="SpacewalkBrake stops momentum before planetary entry"
                      value={config.spacewalkBrake}
                      min={2}
                      max={25}
                      step={0.5}
                      unit="×"
                      onChange={(v) => updateField('spacewalkBrake', v)}
                    />
                  </>
                )}
              </div>

              {/* Section 3: Sonic Boom & Camera */}
              <div className="space-y-4 border-t border-slate-800 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    03. Sonic Boom &amp; Camera
                  </span>
                  <button
                    type="button"
                    onClick={() => updateField('sonicBoomEnabled', !config.sonicBoomEnabled)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                      config.sonicBoomEnabled
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    {config.sonicBoomEnabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>

                {config.sonicBoomEnabled && (
                  <>
                    <SliderRow
                      label="Sonic Boom Threshold"
                      hint="Speed where FOV surge, speed lines & rumble engage"
                      value={config.sonicBoomThreshold}
                      min={14}
                      max={75}
                      step={1}
                      unit="u/s"
                      amber
                      onChange={(v) => updateField('sonicBoomThreshold', v)}
                    />
                    <SliderRow
                      label="Sonic FOV Boost"
                      hint="Added degrees to CharacterJetpackCam FoV"
                      value={config.sonicFovBoost}
                      min={0}
                      max={32}
                      step={1}
                      unit="°"
                      amber
                      onChange={(v) => updateField('sonicFovBoost', v)}
                    />
                    <SliderRow
                      label="Camera Rumble Strength"
                      hint="Set to 0 for glass-smooth flight camera"
                      value={config.cameraShakeStrength}
                      min={0}
                      max={1.2}
                      step={0.05}
                      onChange={(v) => updateField('cameraShakeStrength', v)}
                    />

                    <div className="pt-2 border-t border-slate-800/80 space-y-3">
                      <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer">
                        <span>Flight Drift &amp; Sonic Boom Charge</span>
                        <input
                          type="checkbox"
                          checked={config.hoverChargeEnabled}
                          onChange={(e) => updateField('hoverChargeEnabled', e.target.checked)}
                          className="accent-amber-400 w-4 h-4"
                        />
                      </label>
                      {config.hoverChargeEnabled && (
                        <>
                          <SliderRow
                            label="Full Charge / Drift Time"
                            hint="Hold Brake + Accelerator to hover-charge or air-drift; early release fires a scaled Boom"
                            value={config.hoverChargeTime}
                            min={0.4}
                            max={2.4}
                            step={0.1}
                            unit="s"
                            amber
                            onChange={(v) => updateField('hoverChargeTime', v)}
                          />
                          <SliderRow
                            label="Full Sonic Boom Burst"
                            hint="Max burst speed at 100% charge (early drift/hover exits scale cleanly with meter)"
                            value={config.hoverChargeLaunchSpeed}
                            min={30}
                            max={110}
                            step={2}
                            unit="u/s"
                            amber
                            onChange={(v) => updateField('hoverChargeLaunchSpeed', v)}
                          />
                          <SliderRow
                            label="Straight-Path Drift Tolerance"
                            hint="Straight charging inside this angle keeps speed; turning further off-path engages handbrake drift"
                            value={config.driftAngleToleranceDeg}
                            min={4}
                            max={25}
                            step={1}
                            unit="°"
                            amber
                            onChange={(v) => updateField('driftAngleToleranceDeg', v)}
                          />
                        </>
                      )}
                    </div>
                  </>
                )}

                <SliderRow
                  label="Camera Spring Tracking"
                  hint="Prevents third-person camera snap during sharp turns"
                  value={config.cameraSpringSpeed}
                  min={6}
                  max={24}
                  step={1}
                  onChange={(v) => updateField('cameraSpringSpeed', v)}
                />
              </div>

              {/* Section 4: Fuel, Hangar Safety & Polish */}
              <div className="space-y-4 border-t border-slate-800 pt-4">
                <div className="text-xs font-semibold text-slate-200">
                  04. Fuel, Station/Freighter Safety &amp; Polish
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#07090E] border border-slate-800 rounded">
                  {(
                    [
                      { id: 'infinite', label: 'Infinite' },
                      { id: 'high-capacity', label: 'High Cap' },
                      { id: 'balanced', label: 'Balanced' },
                    ] as { id: FuelMode; label: string }[]
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => updateField('fuelMode', mode.id)}
                      className={`py-1.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                        config.fuelMode === mode.id
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer">
                  <span>Safe Station &amp; Freighter hangar entry</span>
                  <input
                    type="checkbox"
                    checked={config.stationFreighterSafeEntry}
                    onChange={(e) => updateField('stationFreighterSafeEntry', e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                </label>

                {config.stationFreighterSafeEntry && (
                  <>
                    <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                      <span>Bypass ship pad capture &amp; spin</span>
                      <input
                        type="checkbox"
                        checked={config.bypassShipPadDocking}
                        onChange={(e) => updateField('bypassShipPadDocking', e.target.checked)}
                        className="accent-cyan-400 w-4 h-4"
                      />
                    </label>
                    <p className="text-[11px] text-slate-500 leading-snug -mt-2">
                      Keeps you on pure on-foot actor physics so station/freighter pads never grab,
                      spin, or force an exit-ship lock.
                    </p>
                    <SliderRow
                      label="Hangar Corridor Max Speed"
                      hint="Auto-clamps velocity entering Space Stations, Anomaly & Freighters"
                      value={config.hangarMaxApproachSpeed}
                      min={10}
                      max={45}
                      step={1}
                      unit="u/s"
                      onChange={(v) => updateField('hangarMaxApproachSpeed', v)}
                    />
                    <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                      <span>Auto-disengage flight inside hangar</span>
                      <input
                        type="checkbox"
                        checked={config.autoDisengageInsideHangar}
                        onChange={(e) => updateField('autoDisengageInsideHangar', e.target.checked)}
                        className="accent-cyan-400 w-4 h-4"
                      />
                    </label>
                  </>
                )}

                <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                  <span>Atmospheric entry auto-brake</span>
                  <input
                    type="checkbox"
                    checked={config.autoEntryBrakeEnabled}
                    onChange={(e) => updateField('autoEntryBrakeEnabled', e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-amber-300 cursor-pointer">
                  <span>Sonic Boom overrides safety slowdowns</span>
                  <input
                    type="checkbox"
                    checked={config.sonicOverrideSafetyLimits}
                    onChange={(e) => updateField('sonicOverrideSafetyLimits', e.target.checked)}
                    className="accent-amber-400 w-4 h-4"
                  />
                </label>
                <p className="text-[11px] text-slate-500 leading-snug -mt-2">
                  Toggling a Boom blasts past hangar &amp; entry speed caps in any space (may
                  clip or ricochet if unbraked).
                </p>

                <SliderRow
                  label="Turn Banking Roll Angle"
                  hint="Ship-style body roll tilt into yaw turns during active flight"
                  value={config.bankingRollDegrees}
                  min={0}
                  max={35}
                  step={1}
                  unit="°"
                  onChange={(v) => updateField('bankingRollDegrees', v)}
                />

                <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                  <span>Native NMS sound cues (spool &amp; boom)</span>
                  <input
                    type="checkbox"
                    checked={config.nativeAudioCues}
                    onChange={(e) => updateField('nativeAudioCues', e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                  <span>Cushion high-speed landings</span>
                  <input
                    type="checkbox"
                    checked={config.cushionLandings}
                    onChange={(e) => updateField('cushionLandings', e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
                  <span>Zero-G freighter speed clamp</span>
                  <input
                    type="checkbox"
                    checked={config.zeroGFreighterClamp}
                    onChange={(e) => updateField('zeroGFreighterClamp', e.target.checked)}
                    className="accent-cyan-400 w-4 h-4"
                  />
                </label>
              </div>
            </aside>

            {/* Main Viewport Stage & Telemetry */}
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-semibold text-slate-100 text-balance">
                    Responsive Ship-Scale Jetpack Overhaul
                  </h1>
                  <p className="text-sm text-slate-400 mt-1">
                    {config.normalJetpackUntilToggle ? 'Normal Jetpack Until Double-Tap' : 'Always Tuned Jetpack'}{' '}
                    · {config.flightPose === 'iron-man' ? 'Iron Man Pose' : 'Superman Pose'} ·{' '}
                    {config.shipControlStyle === 'tethered' ? 'Tethered' : 'Locked'} Ship Steering ·
                    NMS {config.nmsVersion}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveTab('source')}
                    className="px-3.5 py-2 bg-[#0F1420] border border-slate-800 rounded text-slate-200 hover:border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Inspect Generated Files
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('amumss')}
                    className="px-3.5 py-2 bg-[#0F1420] border border-slate-800 rounded text-slate-200 hover:border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    AMUMSS Setup Guide
                  </button>
                </div>
              </div>

              {/* Interactive Physics Sandbox */}
              <FlightSandbox
                config={config}
                presets={presets}
                activePresetId={activePresetId}
                onApplyPreset={applyPreset}
                onTogglePose={() =>
                  updateField('flightPose', config.flightPose === 'iron-man' ? 'superman' : 'iron-man')
                }
              />

              {/* Velocity & Fuel Profile */}
              <PerformanceChart config={config} />
            </div>
          </div>
        )}

        {activeTab === 'amumss' && <AmumssGuidePanel config={config} presets={presets} />}
        {activeTab === 'source' && <ModSourcePanel config={config} presets={presets} />}
        {activeTab === 'architecture' && <ArchitecturePanel />}
      </main>
    </div>
  );
}
