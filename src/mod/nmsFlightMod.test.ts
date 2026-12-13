import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  DEFAULT_FLIGHT_CONFIG,
  FLIGHT_PRESETS,
  buildDeployBatText,
  generateAmumssLua,
  generateDeployPythonScript,
  generateEmoteMenuMxml,
  generatePyMhfRuntimePy,
  generateRunNmspyPy,
  generateStartFlightBat,
  generateSuitDefaultsJson,
  generateUserSettingsJson,
  parseImportedPresetsJson,
  parseImportedSettingsJson,
} from './nmsFlightMod';

test('generatePyMhfRuntimePy includes FLIM RTTI, Refinder, WaterSpeed, Steer, and safe pointer guards', () => {
  const py = generatePyMhfRuntimePy(DEFAULT_FLIGHT_CONFIG, FLIGHT_PRESETS);

  assert.match(py, /def _ptr_addr\(obj\)/);
  assert.match(py, /def read_bytes_safe\(self, addr: int, size: int\)/);
  assert.match(py, /def _step_refinder\(self, player_ptr: int, now: float\)/);
  assert.match(py, /class _WaterSpeedLifter/);
  assert.match(py, /class _SteerController/);
  assert.match(py, /def _sustain_jetpack_fuel\(self, player_globals, player_ptr: int = 0\)/);
  assert.match(py, /def _slerp_dir\(/);
  assert.match(py, /cam_rb\.CenterStartTime = 30\.0/);
  assert.match(py, /@nms\.cGcPlayer\.Update\.after/);
  assert.match(py, /class _SpaceHold/);
  assert.match(py, /self._space_hold.press\(now\)/);
  // Ensure old broken 1MB cross-section chunk reader pattern is not present
  assert.doesNotMatch(py, /range\(0, size, 0x100000\)/);
});

test('generateRunNmspyPy includes FLIM programmatic nmspy launcher patches and DisableAllMods guard', () => {
  const launcher = generateRunNmspyPy(DEFAULT_FLIGHT_CONFIG);

  assert.match(launcher, /class _Tee:/);
  assert.match(launcher, /def _guard_gcmodsettings\(game_dir: Path\)/);
  assert.match(launcher, /def _unstick_paused_nms\(\):/);
  assert.match(launcher, /_dllinject\.StringType = _as_text/);
  assert.match(launcher, /_pymem\.Pymem\.read_bool = _read_bool_nap/);
  assert.match(launcher, /run_module\(pkg, cfg, "nmspy", state_dir\)/);
  assert.match(launcher, /DisableAllMods/);
});

test('generateStartFlightBat clears Python env vars and launches run_aeroskim_nmspy.py', () => {
  const bat = generateStartFlightBat(DEFAULT_FLIGHT_CONFIG);

  assert.match(bat, /set "PYTHONHOME="/);
  assert.match(bat, /set "PYTHONPATH="/);
  assert.match(bat, /run_aeroskim_nmspy\.py/);
  assert.match(bat, /\.venv-nmspy\\Scripts\\python\.exe/);
  assert.match(bat, /pip install --upgrade pymhf nmspy/);
  // standard NMS.py entry point (custom launcher left EXE_NAME empty in-game)
  assert.match(bat, /-m pymhf run nmspy/);
  // %errorlevel% inside a ( ) block is expanded before the block runs, so the import
  // check always "passed" and pip install was skipped. Only bare uses outside blocks are safe.
  const lines = bat.split(/\r?\n/);
  let depth = 0;
  for (const line of lines) {
    if (depth > 0 && !/^\s*rem /i.test(line)) {
      assert.doesNotMatch(line, /%errorlevel%/i, `errorlevel expanded inside block: ${line}`);
    }
    depth += (line.match(/\(\s*$/) ? 1 : 0) - (/^\s*\)/.test(line) ? 1 : 0);
  }
  // venv python path must be quoted (user profile paths often contain spaces)
  assert.match(bat, /set PYEXE="%LOCALAPPDATA%\\pymhf/);
  // pymhf deps only have Windows wheels up to 3.13: prefer it over a newer default
  assert.ok(bat.indexOf("py -3.13") < bat.indexOf('set "PYEXE=py -3"'));
});

test('generateDeployPythonScript deploys Launcher files outside pyMHF Mods folder', () => {
  const deployPy = generateDeployPythonScript(DEFAULT_FLIGHT_CONFIG);

  assert.match(deployPy, /RUN_NMSPY_REL = "Launcher\/run_aeroskim_nmspy\.py"/);
  assert.match(deployPy, /START_BAT_REL = "Start_AeroSkim_Flight\.bat"/);
  assert.match(deployPy, /pymhf_root = os\.path\.dirname\(pymhf_mods\)/);
  assert.match(deployPy, /run_aeroskim_nmspy\.py/);
});

test('JSON settings and presets round-trip cleanly', () => {
  const custom = {
    ...DEFAULT_FLIGHT_CONFIG,
    flightPose: 'superman' as const,
    rocketBootsMaxSpeed: 92,
    hoverChargeLaunchSpeed: 74,
  };
  const json = generateUserSettingsJson(custom, FLIGHT_PRESETS);
  const parsedCfg = parseImportedSettingsJson(json, DEFAULT_FLIGHT_CONFIG);
  const parsedPresets = parseImportedPresetsJson(json, FLIGHT_PRESETS);

  assert.equal(parsedCfg.flightPose, 'superman');
  assert.equal(parsedCfg.rocketBootsMaxSpeed, 92);
  assert.equal(parsedCfg.hoverChargeLaunchSpeed, 74);
  assert.equal(parsedPresets.length, FLIGHT_PRESETS.length);
});

test('generateAmumssLua and generateEmoteMenuMxml embed expected presets and mod name', () => {
  const lua = generateAmumssLua(DEFAULT_FLIGHT_CONFIG, FLIGHT_PRESETS);
  const emote = generateEmoteMenuMxml(DEFAULT_FLIGHT_CONFIG, FLIGHT_PRESETS);

  assert.match(lua, /AeroSkimJetpack/);
  assert.match(lua, /GCPLAYERGLOBALS\.GLOBAL\.MBIN/);
  assert.match(emote, /AEROSKIM_PRESET_1/);
});

test('buildDeployBatText embeds valid ZIP archive with launcher, runtime, AMUMSS script, and CRLF batch files', async () => {
  const batText = await buildDeployBatText(DEFAULT_FLIGHT_CONFIG, FLIGHT_PRESETS);

  assert.ok(batText.includes(':: __AEROSKIM_PS_START__'));
  assert.ok(batText.includes(':: __AEROSKIM_ZIP_BASE64__'));

  const [, zipB64Raw] = batText.split(/:: __AEROSKIM_ZIP_BASE64__\r?\n/);
  assert.ok(zipB64Raw && zipB64Raw.length > 100);

  const zipBytes = Buffer.from(zipB64Raw.replace(/\s+/g, ''), 'base64');
  const zip = await JSZip.loadAsync(zipBytes);
  const names = Object.keys(zip.files);

  for (const expected of [
    'AeroSkimJetpack/info.json',
    'AeroSkimJetpack/aero_skim_settings.json',
    'AeroSkimJetpack/GLOBALS/GCPLAYERGLOBALS.GLOBAL.EXML',
    'AeroSkimJetpack/GLOBALS/GCCAMERAGLOBALS.GLOBAL.EXML',
    'pyMHF_Mods/AeroSkimFlight.py',
    'pyMHF_Mods/aero_skim_settings.json',
    'Launcher/run_aeroskim_nmspy.py',
    'Start_AeroSkim_Flight.bat',
    'AMUMSS_Script/AeroSkimJetpack.lua',
    'deploy_aeroskim.py',
    'DEPLOY_WINDOWS.bat',
    'fomod/ModuleConfig.xml',
  ]) {
    assert.ok(names.includes(expected), `Missing ZIP entry: ${expected}`);
  }

  const startBat = await zip.file('Start_AeroSkim_Flight.bat')!.async('string');
  assert.ok(startBat.includes('\r\n'), 'Start_AeroSkim_Flight.bat should use CRLF endings');
});

test('external Suit scripts are embedded, shipped and share the bridge layout', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { EXTERNAL_SCRIPTS } = await import('./externalScripts.generated');
  const dir = new URL('./external/', import.meta.url);
  const pyFiles = readdirSync(dir).filter((f: string) => f.endsWith('.py')).sort();
  assert.deepEqual(Object.keys(EXTERNAL_SCRIPTS).sort(), pyFiles);
  for (const f of pyFiles) {
    assert.equal(EXTERNAL_SCRIPTS[f], readFileSync(new URL(f, dir), 'utf8'), `${f} is stale: run npm run embed`);
  }

  const layout = 'struct.Struct("<4sIQdQQQii3f3f3f3f3f")';
  const runtime = generatePyMhfRuntimePy(DEFAULT_FLIGHT_CONFIG, FLIGHT_PRESETS);
  assert.ok(runtime.includes(layout) && runtime.includes('AeroSkimBridge_v1'));
  for (const f of pyFiles) {
    assert.ok(EXTERNAL_SCRIPTS[f].includes(layout), `${f} bridge layout differs from the runtime`);
    assert.ok(EXTERNAL_SCRIPTS[f].includes('AeroSkimBridge_v1'));
  }
  // Flight -> game/HUD block: pad mask (read by the runtime's Steam Input blocker) + HUD readouts.
  for (const f of ['aeroskim_flight.py', 'aeroskim_hud.py']) {
    assert.ok(EXTERNAL_SCRIPTS[f].includes('HUDB = struct.Struct("<Iiffff")') && EXTERNAL_SCRIPTS[f].includes('HUDB_OFF = 216'));
  }
  assert.ok(runtime.includes('struct.unpack_from("<I", self.mm, 216)') && runtime.includes('class _SteamInputBlock'));

  const defaults = JSON.parse(generateSuitDefaultsJson(DEFAULT_FLIGHT_CONFIG, FLIGHT_PRESETS));
  assert.deepEqual(
    Object.values(defaults.presets).map((p: any) => p.cruise_speed),
    [180, 260, 90, 200],
  );

  const bat = generateStartFlightBat(DEFAULT_FLIGHT_CONFIG);
  assert.match(bat, /start "AeroSkim Suit - flight" \/min %PYEXE% -u "%SUIT%\\aeroskim_flight\.py"/);
  assert.ok(bat.indexOf('aeroskim_flight.py') < bat.indexOf('-m pymhf run nmspy'));
  assert.ok(bat.indexOf('aeroskim_hud.py') > 0 && bat.indexOf('aeroskim_hud.py') < bat.indexOf('-m pymhf run nmspy'));

  const deploy = await buildDeployBatText(DEFAULT_FLIGHT_CONFIG, FLIGHT_PRESETS);
  const b64 = deploy.split(':: __AEROSKIM_ZIP_BASE64__').pop()!.replace(/\s+/g, '');
  const zip = await JSZip.loadAsync(Buffer.from(b64, 'base64'));
  for (const name of ['AeroSkimSuit/aeroskim_flight.py', 'AeroSkimSuit/aeroskim_suit.py', 'AeroSkimSuit/aeroskim_hud.py', 'AeroSkimSuit/aeroskim_suit.default.json']) {
    assert.ok(zip.file(name), `deployer zip missing ${name}`);
  }
});
