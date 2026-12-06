@echo off
setlocal EnableExtensions
title AeroSkimJetpack - Hardened Windows Mod Deployer (NMS 5.50+ / 6.x)
set "AEROSKIM_BAT=%~f0"
set "AEROSKIM_DIR=%~dp0"
set "AEROSKIM_ARGC=0"
:argloop
if "%~1"=="" goto :runps
call set "AEROSKIM_ARG_%AEROSKIM_ARGC%=%~1"
set /a AEROSKIM_ARGC+=1
shift
goto :argloop
:runps
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "try { $raw = [System.IO.File]::ReadAllText($env:AEROSKIM_BAT, [System.Text.Encoding]::UTF8); $p1 = $raw -split '(?m)^:: __AEROSKIM_PS_START__\r?\n', 2; if ($p1.Length -lt 2) { throw 'Deployer script marker missing' }; $p2 = $p1[1] -split '(?m)^:: __AEROSKIM_ZIP_BASE64__\r?\n', 2; if ($p2.Length -lt 2) { throw 'Zip payload marker missing' }; & ([ScriptBlock]::Create($p2[0])) $p2[1] } catch { Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 }"
set "AEROSKIM_RC=%ERRORLEVEL%"
echo.
if not "%AEROSKIM_NO_PAUSE%"=="1" pause
exit /b %AEROSKIM_RC%

:: __AEROSKIM_PS_START__
param([string]$ZipBase64)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$ModName = 'AeroSkimJetpack'
$NmsVersion = '5.50+ / 6.x'
$BatDir = if ($env:AEROSKIM_DIR) { $env:AEROSKIM_DIR.TrimEnd('\') } else { (Get-Location).Path }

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
    'HKCU:\Software\Valve\Steam',
    'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam',
    'HKLM:\SOFTWARE\Valve\Steam'
  )) {
    try {
      $item = Get-ItemProperty -Path $reg -ErrorAction Stop
      if ($item.SteamPath)   { $steamRoots.Add(($item.SteamPath -replace '/', '\')) }
      if ($item.InstallPath) { $steamRoots.Add(($item.InstallPath -replace '/', '\')) }
    } catch {}
  }
  $steamRoots.Add('C:\Program Files (x86)\Steam')
  foreach ($sr in ($steamRoots | Select-Object -Unique)) {
    if (-not (Test-Path -LiteralPath $sr)) { continue }
    $paths.Add((Join-Path $sr "steamapps\common\No Man's Sky"))
    $vdf = Join-Path $sr 'steamapps\libraryfolders.vdf'
    if (Test-Path -LiteralPath $vdf) {
      $content = Get-Content -LiteralPath $vdf -Raw -ErrorAction SilentlyContinue
      if ($content) {
        foreach ($m in [regex]::Matches($content, '"path"\s+"([^"]+)"')) {
          $lib = $m.Groups[1].Value -replace '\\\\', '\'
          $paths.Add((Join-Path $lib "steamapps\common\No Man's Sky"))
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
    "D:\SteamLibrary\steamapps\common\No Man's Sky",
    "E:\SteamLibrary\steamapps\common\No Man's Sky",
    "F:\SteamLibrary\steamapps\common\No Man's Sky",
    "C:\GOG Games\No Man's Sky",
    "D:\GOG Games\No Man's Sky",
    "C:\XboxGames\No Man's Sky\Content"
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
    'C:\AMUMSS', 'D:\AMUMSS', 'E:\AMUMSS',
    (Join-Path $env:USERPROFILE 'AMUMSS'),
    (Join-Path $env:USERPROFILE 'Downloads\AMUMSS'),
    (Join-Path $env:USERPROFILE 'Desktop\AMUMSS'),
    (Join-Path $env:USERPROFILE 'Documents\AMUMSS')
  )) { $cands.Add($p) }
  foreach ($searchRoot in @('C:\', 'D:\', (Join-Path $env:USERPROFILE 'Downloads'), (Join-Path $env:USERPROFILE 'Desktop'), (Join-Path $env:USERPROFILE 'Documents'))) {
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
  $localCfg = Join-Path $env:APPDATA 'pymhf\nmspy\pymhf.local.toml'
  if (Test-Path -LiteralPath $localCfg) {
    $m = Select-String -LiteralPath $localCfg -Pattern '^\s*mod_dir\s*=\s*["'']([^"'']+)["'']' | Select-Object -First 1
    if ($m) {
      $configured = $m.Matches[0].Groups[1].Value -replace '/', '\'
      if (Test-Path -LiteralPath $configured) { return $configured }
    }
  }
  $cands = @(
    (Join-Path $env:APPDATA 'pymhf\Mods'),
    (Join-Path $env:LOCALAPPDATA 'pymhf\Mods'),
    (Join-Path $env:USERPROFILE 'pyMHF\Mods'),
    (Join-Path $env:USERPROFILE 'pymhf\Mods')
  )
  if ($NmsDir) { $cands += (Join-Path $NmsDir 'Binaries\Mods') }
  foreach ($c in $cands) {
    $parent = Split-Path -Path $c -Parent
    if ((Test-Path -LiteralPath $c) -or ($parent -and (Test-Path -LiteralPath $parent))) {
      return $c
    }
  }
  return ''
}

function Ensure-ModSettingsEnabled([string]$NmsDir, [string]$BackupRoot, [bool]$DryRunMode) {
  $cfg = Join-Path $NmsDir 'Binaries\SETTINGS\GCMODSETTINGS.MXML'
  if (-not (Test-Path -LiteralPath $cfg)) {
    return "GCMODSETTINGS.MXML not created yet ($cfg) - NMS generates it on first launch."
  }
  $txt = [System.IO.File]::ReadAllText($cfg, [System.Text.Encoding]::UTF8)
  $pat = '(?i)(<Property\s+name="DisableAllMods"\s+value=")true("\s*/>)'
  if (-not [regex]::IsMatch($txt, $pat)) {
    return "Verified DisableAllMods=false in $cfg"
  }
  if ($DryRunMode) {
    return "[dry-run] Would set DisableAllMods=false in $cfg"
  }
  New-Item -ItemType Directory -Force -Path $BackupRoot | Out-Null
  Copy-Item -LiteralPath $cfg -Destination (Join-Path $BackupRoot 'GCMODSETTINGS.MXML.bak') -Force
  $updated = [regex]::Replace($txt, $pat, '${1}false${2}')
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
  $cleanB64 = $ZipBase64 -replace '\s+', ''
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
  $backupRoot = if ($BackupDirArg) { Clean-UserPath $BackupDirArg } else { Join-Path $env:USERPROFILE ("AeroSkim_Backups\" + $ModName + "_" + $ts) }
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

  $saveSrc = Join-Path $env:APPDATA 'HelloGames\NMS'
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
    $modDst = Join-Path $nmsDir ("GAMEDATA\MODS\" + $ModName)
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
    $luaSrc = Join-Path $extractDir ("AMUMSS_Script\" + $ModName + ".lua")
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
    $pySrc = Join-Path $extractDir 'pyMHF_Mods\AeroSkimFlight.py'
    $settingsSrc = Join-Path $extractDir ($ModName + '\aero_skim_settings.json')
    $runnerSrc = Join-Path $extractDir 'Launcher\run_aeroskim_nmspy.py'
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
      Write-Host "[OK] Installed pyMHF runtime & Start_AeroSkim_Flight.bat -> $pyRoot" -ForegroundColor Green
    }
  } else {
    $runnerSrc = Join-Path $extractDir 'Launcher\run_aeroskim_nmspy.py'
    $startBatSrc = Join-Path $extractDir 'Start_AeroSkim_Flight.bat'
    if (-not $DryRun) {
      $localMods = Join-Path $BatDir 'Mods'
      New-Item -ItemType Directory -Force -Path $localMods | Out-Null
      Copy-Item -LiteralPath (Join-Path $extractDir 'pyMHF_Mods\AeroSkimFlight.py') -Destination (Join-Path $localMods 'AeroSkimFlight.py') -Force
      Copy-Item -LiteralPath (Join-Path $extractDir ($ModName + '\aero_skim_settings.json')) -Destination (Join-Path $localMods 'aero_skim_settings.json') -Force
      if (Test-Path -LiteralPath $runnerSrc) {
        Copy-Item -LiteralPath $runnerSrc -Destination (Join-Path $BatDir 'run_aeroskim_nmspy.py') -Force
      }
      if (Test-Path -LiteralPath $startBatSrc) {
        Copy-Item -LiteralPath $startBatSrc -Destination (Join-Path $BatDir 'Start_AeroSkim_Flight.bat') -Force
      }
      Write-Host "[OK] Created portable Start_AeroSkim_Flight.bat & Mods\ right next to deployer!" -ForegroundColor Green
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
        $yn = Read-Host 'Launch AMUMSS BUILDMOD.bat now to compile & merge into GAMEDATA\MODS? (Y/N)'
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

:: __AEROSKIM_ZIP_BASE64__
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
YXRlc19SZWZlcmVuY2UvR0NDQU1FUkFHTE9CQUxTLkdMT0JBTC5NWE1MjVTBctowEL3zFVsfOsmk
NqYBSjtAxkBhpoXSwSSTHFV7ARVZ8sgyIbd+RL+wX9J1TIhTMOnF2Oi9t293tdu+2kYCNqgTrmTH
qjmuBSgDFXK57FipWdgt66pbab+x7QqAh1r5ax59QROzYA1/fv0Gf8Vj2w+YQOivWEJPFqFm8BZ8
JXkAPaUimFIEzUOEs28THxpOw72AKjSd7TmpzpleovkEo37fm3yeeaPxtOeNfSf/dSa3kzGhviLG
CUilIyaySJoFBvXOCcWEVBqVBisM4X6FcofcnV9Lw8VcLZcCO0an+I4EmQzBpBKTZ7WZCtZoyLFJ
MsULGKobL/yZJobc0rsfa6pLrj8UfLkyMFGUFZH5hhlMnIptU7UGzDAwGMWC/uxYwSjIizIS6gcT
idWl8O3vWsWozQNIOutYJSYs2DCR0vmTxlAJoe59NIas5FKHYhMu/Rgx3LPdrLHV4+BH5IzJJe7h
zQ9OoxQ/XSwSNLf/pZ1j7wrY+mvCd54wBXyzFN6jxlKiA54YJoNn83WndZrDtgecmuvUSknX8bEw
p9ImxpEgrnNZnnx+t152rdY8EaOPkm6Lb5g2cx4VUnHev8LpCZThC47rNMqd5SRKKLdYIH0s5dyg
UAE3Dx4NXsBjGoMCrVYe65B3tC71fV3a1SeFbiX7pEVVXDw0tNkmWrE1woBFBISzf8fxHLKhPfSy
H/5j/TgCPihP7bIEnO3MR0+5pQKllV/ddjVbId3KX1BLAwQKAAAAAADqOIZdAAAAAAAAAAAAAAAA
IAAAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvUEsDBAoAAAAAAOo4hl0AAAAAAAAA
AAAAAAAnAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUEsDBAoAAAAA
AOo4hl0AAAAAAAAAAAAAAAAuAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01N
T04vUExBWUVSL1BLAwQKAAAAAADqOIZdAAAAAAAAAAAAAAAAPgAAAE1YTUxfVGVtcGxhdGVzX1Jl
ZmVyZW5jZS9NT0RFTFMvQ09NTU9OL1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUEsDBAoAAAAAAOo4
hl0AAAAAAAAAAAAAAABOAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04v
UExBWUVSL1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvUEsDBAoAAAAAAOo4hl0AAAAA
AAAAAAAAAABXAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExBWUVS
L1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvRU5USVRJRVMvUEsDBAoAAAAIAOo4hl1k
933zAgQAALYOAAByAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExB
WUVSL1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvRU5USVRJRVMvUExBWUVSQ0hBUkFD
VEVSLkVOVElUWS5NWE1M7VbBbttGEL37K6Y6FDYSUvbBRWrYDhiJsploRUWkk+YkrMkVvfByl1gu
bevWj+gX9ks6S9GUZcuS0gJBC1QXSTvz3rwZzgz39P1DLuCO6ZIredY5cg87wGSiUi6zs05lZs67
zvvzvdOfHGcPwGNaRbc8/8hMQZNb+PP3P2AgeHZjYKxKBj/DpUIuiDWVJTdICWOqDacCyG9kCPsj
EsGxe3z4Brrwi/twgJwx1RkzJ0DCvj+Mur2QkHDUHQ+9b/6k+epdehOvF6/574/iIA786LnBrQ3f
XBvV6k4Mv2O1xhMIJuEIiDeCfU/nJUT3rDDwAdOxappsPGO4qVL0PnYPIWUZ0GvMDDKtKpnC/rvH
45nS91SnIBiVb0EyqsUcCqqpEEyAUWCY1pRLy+2VJTMQGU0Ny+YncDm/1jw9gS9UciEoDCa+P/CG
w270NSDdj3489nqf4JpiYRPBixLegCpsUbGcg2FAoLA1vxYMFdmyIxkrMc5IGRR+VbISaJryOnXP
n4TRp4BML8Mv/gSr3x70JldB5ANqyKklL+GemxtVmZrzXiNeZnDXaGxUuRhm8RkoDYmSM8ET48w0
Y5AznVkIFUpmJWoCZW6wKQpB5/iVq7R8i5C84ILBHafgkSsSRfg4VrvLFRU9cPccB9uvTw3FUubI
YdhZJ4lv8QnR5CZn0lhb5xwFnY61Kpg2c5A0R68exlASPcravNEBExQVHiHxYyFaax0Aplym7OGs
c9iQvaSzyLK1oh2HphmIlhT2fZnRjKUQ5DlLOaaDDePNjHXi+lppyaCvKnyqTkyLA7Dpt4RrA66R
3pZkE7IFrvZGB7qbkAN8avZXi95pbr1RQKIuQX6Ck/nY29OgP/Rda3PJh2C0JbLVHM+LZeShUsU2
tRq/IoM7qEUd7gLxZbozoKYfqXQpbFsiiX1GdZwW4hxti1IwttRU7+mN/uFshtuGcLlzHg2CPuyM
6DMc6Z29x5or3CZLwK/b6tQsrxYwo6JkW0CEa630k1LtAlq8H1qI0dUq4rT7CDjfWx3v6IYXTvPS
GNDE7r2erjju5eXI/8gRXmzzHzHDj2+r6SCcfPUm/f/n+G/N8dHxf3+Qj7Yh/p2TvP7kxazXc/65
4smtQ5iswM/xfoXvdXV7Ap4Q6r7Ee16WCTv7gcZ5J1TiBSuqkCTHn/UtjUsnQ4HtLtjhKnKRxJpn
GdOLPlu9jrx2B8EmNmzlErLeYRlkwd6Eqq0b107tEfRfbp5xGPnTOLy4GG5bP02sciXOBrdXtD6D
vyTw77BaT9G4eBZboTY8h29ZsU/ym/okjJ9nub67NvWpkrtoWDgusxjjqFphrzL8o1fF1jxesaw/
X3f6fRO4+u+0a5v/fO8vUEsDBAoAAAAAAOo4hl0AAAAAAAAAAAAAAAAiAAAATVhNTF9UZW1wbGF0
ZXNfUmVmZXJlbmNlL01FVEFEQVRBL1BLAwQKAAAAAADqOIZdAAAAAAAAAAAAAAAAJQAAAE1YTUxf
VGVtcGxhdGVzX1JlZmVyZW5jZS9NRVRBREFUQS9VSS9QSwMECgAAAAgA6jiGXezrAScvAwAAkBIA
ADMAAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTUVUQURBVEEvVUkvRU1PVEVNRU5VLk1YTUzt
WNtu2kAQfc9XTHmoUrXYuTRVhUgiahxKEwPBRu0b2toTWGW96+6uKbz1I/qF/ZKOnUDSJnEvkSIU
5QnZnnPmzFkfs3bzcJ4KmKE2XMn92razVQOUsUq4nOzXcntWf1s7PNhoPqvXNwBaqFV4ztMPaDMW
n8OPb9+hK+sdliKc5pzOBChzGGg0aOE5DJRBCL9yG09Rw2YvCGHP2dt6CS68ceYviDFieoK2AYEf
tdqtqOWOuq4f9CM/8HsjJ/gUnFDREGOVpigTTBrwLucigRln0ApGQRjC5m+qHJGzF2AU2CnJoGms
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
XQQAAAsOAAA0AAAAAAAAAAAAAAAAADkbAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvR0NQTEFZ
RVJHTE9CQUxTLkdMT0JBTC5NWE1MUEsBAhQACgAAAAgA6jiGXYIDhPMvAgAAnwUAADQAAAAAAAAA
AAAAAAAA6B8AAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9HQ0NBTUVSQUdMT0JBTFMuR0xPQkFM
Lk1YTUxQSwECFAAKAAAAAADqOIZdAAAAAAAAAAAAAAAAIAAAAAAAAAAAABAAAABpIgAATVhNTF9U
ZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9QSwECFAAKAAAAAADqOIZdAAAAAAAAAAAAAAAAJwAA
AAAAAAAAABAAAACnIgAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUEsB
AhQACgAAAAAA6jiGXQAAAAAAAAAAAAAAAC4AAAAAAAAAAAAQAAAA7CIAAE1YTUxfVGVtcGxhdGVz
X1JlZmVyZW5jZS9NT0RFTFMvQ09NTU9OL1BMQVlFUi9QSwECFAAKAAAAAADqOIZdAAAAAAAAAAAA
AAAAPgAAAAAAAAAAABAAAAA4IwAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01N
T04vUExBWUVSL1BMQVlFUkNIQVJBQ1RFUi9QSwECFAAKAAAAAADqOIZdAAAAAAAAAAAAAAAATgAA
AAAAAAAAABAAAACUIwAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExB
WUVSL1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvUEsBAhQACgAAAAAA6jiGXQAAAAAA
AAAAAAAAAFcAAAAAAAAAAAAQAAAAACQAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMv
Q09NTU9OL1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUExBWUVSQ0hBUkFDVEVSL0VOVElUSUVTL1BL
AQIUAAoAAAAIAOo4hl1k933zAgQAALYOAAByAAAAAAAAAAAAAAAAAHUkAABNWE1MX1RlbXBsYXRl
c19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9QTEFZRVIvUExBWUVSQ0hBUkFDVEVSL1BMQVlFUkNI
QVJBQ1RFUi9FTlRJVElFUy9QTEFZRVJDSEFSQUNURVIuRU5USVRZLk1YTUxQSwECFAAKAAAAAADq
OIZdAAAAAAAAAAAAAAAAIgAAAAAAAAAAABAAAAAHKQAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNl
L01FVEFEQVRBL1BLAQIUAAoAAAAAAOo4hl0AAAAAAAAAAAAAAAAlAAAAAAAAAAAAEAAAAEcpAABN
WE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTUVUQURBVEEvVUkvUEsBAhQACgAAAAgA6jiGXezrAScv
AwAAkBIAADMAAAAAAAAAAAAAAAAAiikAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NRVRBREFU
QS9VSS9FTU9URU1FTlUuTVhNTFBLAQIUAAoAAAAAAOo4hl0AAAAAAAAAAAAAAAALAAAAAAAAAAAA
EAAAAAotAABweU1IRl9Nb2RzL1BLAQIUAAoAAAAIAOo4hl3E6i9ES0cAAC4vAQAcAAAAAAAAAAAA
AAAAADMtAABweU1IRl9Nb2RzL0Flcm9Ta2ltRmxpZ2h0LnB5UEsBAhQACgAAAAgA6jiGXWXiCY3E
BQAAsRQAACIAAAAAAAAAAAAAAAAAuHQAAHB5TUhGX01vZHMvYWVyb19za2ltX3NldHRpbmdzLmpz
b25QSwECFAAKAAAAAADqOIZdAAAAAAAAAAAAAAAACQAAAAAAAAAAABAAAAC8egAATGF1bmNoZXIv
UEsBAhQACgAAAAgA6jiGXa+wVYy3CwAA/CIAAB4AAAAAAAAAAAAAAAAA43oAAExhdW5jaGVyL3J1
bl9hZXJvc2tpbV9ubXNweS5weVBLAQIUAAoAAAAIAOo4hl26h5Y3jQQAAE0LAAAZAAAAAAAAAAAA
AAAAANaGAABTdGFydF9BZXJvU2tpbV9GbGlnaHQuYmF0UEsBAhQACgAAAAgA6jiGXZY/auXSCAAA
JyUAABMAAAAAAAAAAAAAAAAAmosAAEFlcm9Ta2ltSmV0cGFjay5sdWFQSwECFAAKAAAAAADqOIZd
AAAAAAAAAAAAAAAADgAAAAAAAAAAABAAAACdlAAAQU1VTVNTX1NjcmlwdC9QSwECFAAKAAAACADq
OIZdlj9q5dIIAAAnJQAAIQAAAAAAAAAAAAAAAADJlAAAQU1VTVNTX1NjcmlwdC9BZXJvU2tpbUpl
dHBhY2subHVhUEsBAhQACgAAAAgA6jiGXfEvM5k+EAAAIz0AABIAAAAAAAAAAAAAAAAA2p0AAGRl
cGxveV9hZXJvc2tpbS5weVBLAQIUAAoAAAAIAOo4hl0vcFN9PQEAALQCAAASAAAAAAAAAAAAAAAA
AEiuAABERVBMT1lfV0lORE9XUy5iYXRQSwECFAAKAAAAAADqOIZdAAAAAAAAAAAAAAAABgAAAAAA
AAAAABAAAAC1rwAAZm9tb2QvUEsBAhQACgAAAAgA6jiGXfvFKoLQAAAAHQEAAA4AAAAAAAAAAAAA
AAAA2a8AAGZvbW9kL2luZm8ueG1sUEsBAhQACgAAAAgA6jiGXXtJRXFsAgAAdAUAABYAAAAAAAAA
AAAAAAAA1bAAAGZvbW9kL01vZHVsZUNvbmZpZy54bWxQSwUGAAAAACEAIQCYCgAAdbMAAAAA
