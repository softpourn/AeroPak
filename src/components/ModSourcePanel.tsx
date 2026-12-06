import React, { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  FLIGHT_PRESETS,
  FlightModConfig,
  FlightPreset,
  downloadTextFile,
  exportDeployBat,
  generateAmumssLua,
  generateCameraGlobalsMxml,
  generateControllerBridgeGuide,
  generateDeployPythonScript,
  generateEmoteMenuMxml,
  generateFomodModuleConfigXml,
  generatePlayerEntityPoseMxml,
  generatePlayerGlobalsMxml,
  generatePyMhfRuntimePy,
  generateRunNmspyPy,
  generateSettingsSchemaJson,
  generateStartFlightBat,
  generateUserSettingsJson,
  generateVortexInfoJson,
  generateWindowsDeployBat,
} from '../mod/nmsFlightMod';

interface ModSourcePanelProps {
  config: FlightModConfig;
  presets?: FlightPreset[];
}

type SourceFileKey =
  | 'lua'
  | 'player-mxml'
  | 'camera-mxml'
  | 'entity-mxml'
  | 'emote-mxml'
  | 'pymhf-py'
  | 'nmspy-launcher'
  | 'start-bat'
  | 'deploy-py'
  | 'deploy-bat'
  | 'controller-guide'
  | 'settings-json'
  | 'schema-json'
  | 'info-json'
  | 'fomod-xml';

export const ModSourcePanel: React.FC<ModSourcePanelProps> = ({
  config,
  presets = FLIGHT_PRESETS,
}) => {
  const [activeFile, setActiveFile] = useState<SourceFileKey>('lua');
  const [copied, setCopied] = useState(false);

  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';

  const files: Record<
    SourceFileKey,
    { label: string; filename: string; pathNote: string; content: string }
  > = {
    lua: {
      label: 'AMUMSS Lua',
      filename: `${folderName}.lua`,
      pathNote: `Drop into AMUMSS/ModScript/ -> builds into GAMEDATA/MODS/${folderName}/`,
      content: generateAmumssLua(config, presets),
    },
    'player-mxml': {
      label: 'Player Globals',
      filename: 'GCPLAYERGLOBALS.GLOBAL.MXML',
      pathNote: `GAMEDATA/MODS/${folderName}/GCPLAYERGLOBALS.GLOBAL.MXML`,
      content: generatePlayerGlobalsMxml(config),
    },
    'camera-mxml': {
      label: 'Camera Globals',
      filename: 'GCCAMERAGLOBALS.GLOBAL.MXML',
      pathNote: `GAMEDATA/MODS/${folderName}/GCCAMERAGLOBALS.GLOBAL.MXML`,
      content: generateCameraGlobalsMxml(config),
    },
    'entity-mxml': {
      label: 'Pose Entity',
      filename: 'PLAYERCHARACTER.ENTITY.MXML',
      pathNote: `GAMEDATA/MODS/${folderName}/MODELS/COMMON/PLAYER/PLAYERCHARACTER/PLAYERCHARACTER/ENTITIES/PLAYERCHARACTER.ENTITY.MXML`,
      content: generatePlayerEntityPoseMxml(config),
    },
    'emote-mxml': {
      label: 'Quick Menu MXML',
      filename: 'EMOTEMENU.MXML',
      pathNote: `GAMEDATA/MODS/${folderName}/METADATA/UI/EMOTEMENU.MXML`,
      content: generateEmoteMenuMxml(config, presets),
    },
    'pymhf-py': {
      label: 'pyMHF Runtime (.py)',
      filename: 'AeroSkimFlight.py',
      pathNote: `<pyMHF>/Mods/AeroSkimFlight.py (run via Start_AeroSkim_Flight.bat -> run_aeroskim_nmspy.py)`,
      content: generatePyMhfRuntimePy(config, presets),
    },
    'nmspy-launcher': {
      label: 'Launcher (.py)',
      filename: 'run_aeroskim_nmspy.py',
      pathNote: `<pyMHF>/run_aeroskim_nmspy.py (Launcher/ in archive; kept outside Mods/ so pyMHF doesn't re-import it)`,
      content: generateRunNmspyPy(config),
    },
    'start-bat': {
      label: 'Start Flight (.bat)',
      filename: 'Start_AeroSkim_Flight.bat',
      pathNote: `<pyMHF>/Start_AeroSkim_Flight.bat (1-click game + pyMHF launcher with automatic NMS.py patching)`,
      content: generateStartFlightBat(config),
    },
    'deploy-py': {
      label: 'Deployer (.py)',
      filename: 'deploy_aeroskim.py',
      pathNote: `Included in bundle root & ${folderName}_Deploy.bat (cross-platform CLI deployer)`,
      content: generateDeployPythonScript(config),
    },
    'deploy-bat': {
      label: 'Windows Runner (.bat)',
      filename: 'DEPLOY_WINDOWS.bat',
      pathNote: `Bundle root Windows 1-click launcher (invokes deploy_aeroskim.py --run-amumss)`,
      content: generateWindowsDeployBat(config),
    },
    'controller-guide': {
      label: 'Controller Bridge',
      filename: 'CONTROLLER_SHIP_PIGGYBACK.txt',
      pathNote: `GAMEDATA/MODS/${folderName}/CONTROLLER_SHIP_PIGGYBACK.txt`,
      content: generateControllerBridgeGuide(config, presets),
    },
    'settings-json': {
      label: 'Settings Preset',
      filename: 'aero_skim_settings.json',
      pathNote: `GAMEDATA/MODS/${folderName}/aero_skim_settings.json`,
      content: generateUserSettingsJson(config, presets),
    },
    'schema-json': {
      label: 'Settings Schema',
      filename: 'aero_skim_settings.schema.json',
      pathNote: `GAMEDATA/MODS/${folderName}/aero_skim_settings.schema.json`,
      content: generateSettingsSchemaJson(),
    },
    'info-json': {
      label: 'Vortex info.json',
      filename: 'info.json',
      pathNote: `GAMEDATA/MODS/${folderName}/info.json`,
      content: generateVortexInfoJson(config),
    },
    'fomod-xml': {
      label: 'FOMOD Installer',
      filename: 'ModuleConfig.xml',
      pathNote: 'fomod/ModuleConfig.xml (Vortex guided mod installer)',
      content: generateFomodModuleConfigXml(config),
    },
  };

  const current = files[activeFile];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(current.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-100">Generated Mod Source Files</h2>
          <p className="text-sm text-slate-400 mt-1">
            Live-compiled from your pose, controller, and propulsion settings for No Man&apos;s Sky
            ({config.nmsVersion}).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-slate-800 text-slate-100 border border-slate-700 rounded hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-cyan-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? 'Copied' : 'Copy File'}
          </button>
          <button
            type="button"
            onClick={() => exportDeployBat(config, presets)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-amber-500/15 text-amber-200 border border-amber-500/40 rounded hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Deployer (.bat)
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(current.filename, current.content)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download {current.filename}
          </button>
        </div>
      </div>

      {/* File Selector Segmented Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#0F1420] border border-slate-800 rounded-md">
          {(Object.keys(files) as SourceFileKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveFile(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeFile === key
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {files[key].label}
            </button>
          ))}
        </div>
        <span className="text-xs font-mono text-slate-400 truncate max-w-full">
          {current.pathNote}
        </span>
      </div>

      {/* Code Viewer */}
      <div className="border border-slate-800 bg-[#0B0F19] rounded-md overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 bg-[#0F1420] text-xs font-mono text-slate-400">
          <span>{current.filename}</span>
          <span>{current.content.split('\n').length} lines</span>
        </div>
        <pre className="p-4 text-xs leading-relaxed font-mono text-slate-200 overflow-x-auto max-h-[560px] overflow-y-auto">
          <code>{current.content}</code>
        </pre>
      </div>
    </div>
  );
};
