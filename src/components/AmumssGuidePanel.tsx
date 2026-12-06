import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode,
  FolderTree,
  Gamepad2,
  Hammer,
  Layers,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  FLIGHT_PRESETS,
  FlightModConfig,
  FlightPreset,
  downloadTextFile,
  exportDeployBat,
  exportVortexZip,
  generateAmumssLua,
  generatePyMhfRuntimePy,
  generateStartFlightBat,
} from '../mod/nmsFlightMod';

interface AmumssGuidePanelProps {
  config: FlightModConfig;
  presets?: FlightPreset[];
}

export const AmumssGuidePanel: React.FC<AmumssGuidePanelProps> = ({
  config,
  presets = FLIGHT_PRESETS,
}) => {
  const [copiedPath, setCopiedPath] = useState(false);
  const folderName = config.modName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AeroSkimJetpack';

  const amumssScriptFilename = `${folderName}.lua`;
  const amumssLuaCode = generateAmumssLua(config, presets);

  const copyScriptPath = () => {
    navigator.clipboard.writeText(`AMUMSS\\ModScript\\${amumssScriptFilename}`);
    setCopiedPath(true);
    setTimeout(() => setCopiedPath(false), 2200);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Header Banner */}
      <div className="border-b border-slate-800 pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 rounded mb-2">
            <Sparkles className="w-3 h-3" />
            Recommended Modding Path · NMS 5.50+ / Worlds Part 1 &amp; 2
          </div>
          <h2 className="text-2xl font-semibold text-slate-100">
            AMUMSS Automated Mod Builder &amp; Setup
          </h2>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl leading-relaxed">
            <strong className="text-slate-200">AMUMSS</strong> (Auto Modder Upstream Mod Scripting System)
            is the gold standard for No Man&apos;s Sky modding. It decompiles your local game files,
            applies your custom flight physics, merges conflicts with any other mods you have, and
            outputs a clean native mod folder into{' '}
            <span className="font-mono text-cyan-300">GAMEDATA\MODS\</span> in seconds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => downloadTextFile(amumssScriptFilename, amumssLuaCode)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm shadow-cyan-500/20"
          >
            <Download className="w-3.5 h-3.5" />
            Download {amumssScriptFilename}
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile('AeroSkimFlight.py', generatePyMhfRuntimePy(config, presets))
            }
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium bg-[#0F1420] text-slate-200 border border-slate-700 rounded hover:border-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Download the Python hook for in-game Quick Menu preset switching"
          >
            <FileCode className="w-3.5 h-3.5 text-amber-400" />
            Download pyMHF Hook (.py)
          </button>
          <button
            type="button"
            onClick={() => exportDeployBat(config, presets)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold bg-amber-500/15 text-amber-200 border border-amber-500/40 rounded hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Download self-contained Windows .bat deployer for automated save backup, Lua, pyMHF, & settings deployment"
          >
            <Download className="w-3.5 h-3.5" />
            Download Deployer (.bat)
          </button>
          <button
            type="button"
            onClick={() => exportVortexZip(config, presets)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700 rounded hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Export all formats in a single archive"
          >
            <Download className="w-3.5 h-3.5" />
            Export Full Bundle (.zip)
          </button>
        </div>
      </div>

      {/* Why AMUMSS Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-[#0B0F19] border border-slate-800 rounded-md space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
            <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
            Zero Version Breakage
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Pre-built monolithic mod files break when Hello Games releases game patches. AMUMSS
            rebuilds directly against whatever version of NMS is installed on your PC, ensuring
            flawless stability on 5.50+ and beyond.
          </p>
        </div>

        <div className="p-4 bg-[#0B0F19] border border-slate-800 rounded-md space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
            <Layers className="w-4 h-4 text-cyan-400 shrink-0" />
            Automatic Conflict Merging
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            If you run other mods touching <span className="font-mono text-slate-300">GcPlayerGlobals</span>{' '}
            or <span className="font-mono text-slate-300">EMOTEMENU</span>, AMUMSS merges them automatically into a unified
            conflict-free build instead of one mod overriding the other.
          </p>
        </div>

        <div className="p-4 bg-[#0B0F19] border border-slate-800 rounded-md space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
            <Hammer className="w-4 h-4 text-cyan-400 shrink-0" />
            1-Click Direct Deployment
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Run <span className="font-mono text-slate-300">BUILDMOD.bat</span> and press{' '}
            <span className="font-mono text-amber-300 font-semibold">Y</span> when prompted. AMUMSS
            automatically copies the finished{' '}
            <span className="font-mono text-slate-300">{folderName}\</span> folder straight into your game&apos;s{' '}
            <span className="font-mono text-slate-300">GAMEDATA\MODS\</span>.
          </p>
        </div>
      </div>

      {/* 3-Step AMUMSS Execution Guide */}
      <div className="border border-slate-800 bg-[#0B0F19] rounded-md p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Terminal className="w-4 h-4 text-cyan-400" />
            Step-by-Step AMUMSS Guide (Takes ~60 Seconds)
          </div>
          <span className="text-xs font-mono text-slate-400">AMUMSS v5.x+ / NMS 5.50+</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Step 1 */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-mono font-bold flex items-center justify-center">
                1
              </span>
              <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wide">
                Get AMUMSS
              </h4>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              If you don&apos;t have AMUMSS installed yet, download it from Nexus Mods (search{' '}
              <strong className="text-slate-200">AMUMSS</strong> by Wbertro / Babscoole) and extract
              the folder anywhere on your PC (e.g. <span className="font-mono text-slate-300">C:\AMUMSS</span>).
            </p>
          </div>

          {/* Step 2 */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-mono font-bold flex items-center justify-center">
                2
              </span>
              <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wide">
                Drop Script in ModScript
              </h4>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Click <span className="text-cyan-300 font-medium">Download {amumssScriptFilename}</span>{' '}
              above, and move the file into your AMUMSS directory:
            </p>
            <div className="flex items-center justify-between p-2 bg-[#07090E] border border-slate-800 rounded font-mono text-[11px] text-slate-300">
              <span className="truncate">AMUMSS\ModScript\{amumssScriptFilename}</span>
              <button
                type="button"
                onClick={copyScriptPath}
                className="ml-2 text-slate-400 hover:text-slate-200 cursor-pointer shrink-0"
                title="Copy relative path"
              >
                {copiedPath ? <Check className="w-3.5 h-3.5 text-cyan-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Step 3 */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-mono font-bold flex items-center justify-center">
                3
              </span>
              <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wide">
                Run BUILDMOD.bat
              </h4>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Double-click <span className="font-mono text-amber-300 font-semibold">BUILDMOD.bat</span>.
              AMUMSS will build the merged mod against your game. When it asks:
            </p>
            <div className="p-2.5 bg-[#07090E] border border-slate-800 rounded font-mono text-[11px] text-amber-300/90 leading-tight">
              &quot;Copy generated Mod to NMS GAMEDATA\MODS? (Y/N)&quot;
              <span className="block text-cyan-300 font-bold mt-1">Press Y &amp; Enter!</span>
            </div>
          </div>
        </div>
      </div>

      {/* Live In-Game Presets & Controller Setup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* pyMHF Live Switching */}
        <div className="border border-slate-800 bg-[#0B0F19] rounded-md p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <FileCode className="w-4 h-4 text-amber-400" />
            Live Quick Menu Switching with pyMHF
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            The AMUMSS script generates your custom flight physics and adds all 4 presets into your
            in-game Quick Menu (<span className="font-mono text-slate-300">X / D-Pad Down</span> → Gestures).
          </p>
          <p className="text-xs text-slate-400 leading-relaxed">
            To switch between <strong className="text-slate-200">Cruiser</strong>,{' '}
            <strong className="text-slate-200">Interplanetary</strong>,{' '}
            <strong className="text-slate-200">Explorer</strong>, and{' '}
            <strong className="text-slate-200">Custom</strong> live in-game without restarting No Man&apos;s Sky:
          </p>
          <div className="p-3 bg-[#07090E] border border-slate-800 rounded text-xs font-mono text-slate-300 space-y-1.5">
            <div className="text-slate-500"># 1) Deploy files with {folderName}_Deploy.bat, then launch NMS with:</div>
            <div className="text-cyan-300 font-semibold">&lt;pyMHF&gt;\Start_AeroSkim_Flight.bat</div>
            <div className="text-[11px] text-slate-400">
              Runs <span className="text-slate-200">run_aeroskim_nmspy.py</span> against{' '}
              <span className="text-slate-200">&lt;pyMHF&gt;\Mods\AeroSkimFlight.py</span> (patches pyMHF/pymem startup &amp; enables mods).
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-slate-500 flex-1 min-w-[200px]">
              pyMHF + NMS.py drives real-time 3D facing-vector flight, Refinder rigid-body physics,
              carve turns, and live Quick Menu preset swaps.
            </p>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  'Start_AeroSkim_Flight.bat',
                  generateStartFlightBat(config).replace(/\r?\n/g, '\r\n'),
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium bg-slate-800 text-slate-200 border border-slate-700 rounded hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3 h-3 text-cyan-400" />
              Download Start_AeroSkim_Flight.bat
            </button>
          </div>
        </div>

        {/* Controller Piggybacking & Flight Inputs */}
        <div className="border border-slate-800 bg-[#0B0F19] rounded-md p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Gamepad2 className="w-4 h-4 text-cyan-400" />
            In-Game Controls Summary
          </div>
          <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-100 font-mono">Jump (A / Space)</strong>: Vanilla on-foot
                jetpack behavior until you double-tap.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-100 font-mono">Airborne Double-Tap</strong>: Locks into
                steady zero-drift hover (arrests vertical climbing).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-amber-300 font-mono">Ship Boost (B / Shift)</strong>: Full burn
                thrust punching through the sound barrier anywhere in atmosphere &amp; space.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-100 font-mono">Brake + Throttle (LT + RT / C + E)</strong>:
                Slide into an aerodynamic drift; release Brake for a charge-scaled supersonic recovery boom.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-100 font-mono">Hangar Safety</strong>: Enters space stations
                cleanly at safe speed without being captured or spun on landing pads.
              </span>
            </li>
          </ul>
        </div>
      </div>

      {/* Directory Layout & Mod Activation Check */}
      <div className="border border-slate-800 bg-[#0B0F19] rounded-md p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <FolderTree className="w-4 h-4 text-cyan-400" />
            Final Game Directory Placement
          </div>
          <span className="text-xs text-slate-500">Steam, GOG, or Game Pass</span>
        </div>
        <pre className="p-3.5 bg-[#07090E] border border-slate-800 rounded text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed">
{`No Man's Sky/
├── Binaries/SETTINGS/GCMODSETTINGS.MXML (Ensure <Property name="DisableAllMods" value="false" />)
└── GAMEDATA/
    └── MODS/
        └── ${folderName}/   <-- (Built by AMUMSS BUILDMOD.bat or deployed by Vortex)`}
        </pre>
      </div>
    </div>
  );
};
