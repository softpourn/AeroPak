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
H/5j/TgCPihP7bIEnO3MR0+5pQKllV/ddjVbId3KX1BLAwQKAAAAAADPNYZdAAAAAAAAAAAAAAAA
IAAAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvUEsDBAoAAAAAAM81hl0AAAAAAAAA
AAAAAAAnAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUEsDBAoAAAAA
AM81hl0AAAAAAAAAAAAAAAAuAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01N
T04vUExBWUVSL1BLAwQKAAAAAADPNYZdAAAAAAAAAAAAAAAAPgAAAE1YTUxfVGVtcGxhdGVzX1Jl
ZmVyZW5jZS9NT0RFTFMvQ09NTU9OL1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUEsDBAoAAAAAAM81
hl0AAAAAAAAAAAAAAABOAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04v
UExBWUVSL1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvUEsDBAoAAAAAAM81hl0AAAAA
AAAAAAAAAABXAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExBWUVS
L1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvRU5USVRJRVMvUEsDBAoAAAAIAM81hl1k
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
X3f6fRO4+u+0a5v/fO8vUEsDBAoAAAAAAM81hl0AAAAAAAAAAAAAAAAiAAAATVhNTF9UZW1wbGF0
ZXNfUmVmZXJlbmNlL01FVEFEQVRBL1BLAwQKAAAAAADPNYZdAAAAAAAAAAAAAAAAJQAAAE1YTUxf
VGVtcGxhdGVzX1JlZmVyZW5jZS9NRVRBREFUQS9VSS9QSwMECgAAAAgAzzWGXezrAScvAwAAkBIA
ADMAAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTUVUQURBVEEvVUkvRU1PVEVNRU5VLk1YTUzt
WNtu2kAQfc9XTHmoUrXYuTRVhUgiahxKEwPBRu0b2toTWGW96+6uKbz1I/qF/ZKOnUDSJnEvkSIU
5QnZnnPmzFkfs3bzcJ4KmKE2XMn92razVQOUsUq4nOzXcntWf1s7PNhoPqvXNwBaqFV4ztMPaDMW
n8OPb9+hK+sdliKc5pzOBChzGGg0aOE5DJRBCL9yG09Rw2YvCGHP2dt6CS68ceYviDFieoK2AYEf
tdqtqOWOuq4f9CM/8HsjJ/gUnFDREGOVpigTTBrwLucigRln0ApGQRjC5m+qHJGzF2AU2CnJoGms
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
AAAAVgEAAEFlcm9Ta2ltSmV0cGFjay9hZXJvX3NraW1fc2V0dGluZ3MuanNvblBLAQIUAAoAAAAI
AM81hl1+IbTT1gUAAI8fAAAuAAAAAAAAAAAAAAAAAF8HAABBZXJvU2tpbUpldHBhY2svYWVyb19z
a2ltX3NldHRpbmdzLnNjaGVtYS5qc29uUEsBAhQACgAAAAgAzzWGXUfsObU7BQAAgwoAAC0AAAAA
AAAAAAAAAAAAgQ0AAEFlcm9Ta2ltSmV0cGFjay9DT05UUk9MTEVSX1NISVBfUElHR1lCQUNLLnR4
dFBLAQIUAAoAAAAIAM81hl33cmzsvAcAANQQAAAhAAAAAAAAAAAAAAAAAAcTAABBZXJvU2tpbUpl
dHBhY2svUkVBRE1FX1ZPUlRFWC50eHRQSwECFAAKAAAAAADPNYZdAAAAAAAAAAAAAAAAGQAAAAAA
AAAAABAAAAACGwAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL1BLAQIUAAoAAAAIAM81hl1SUTeu
XQQAAAsOAAA0AAAAAAAAAAAAAAAAADkbAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvR0NQTEFZ
RVJHTE9CQUxTLkdMT0JBTC5NWE1MUEsBAhQACgAAAAgAzzWGXYIDhPMvAgAAnwUAADQAAAAAAAAA
AAAAAAAA6B8AAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9HQ0NBTUVSQUdMT0JBTFMuR0xPQkFM
Lk1YTUxQSwECFAAKAAAAAADPNYZdAAAAAAAAAAAAAAAAIAAAAAAAAAAAABAAAABpIgAATVhNTF9U
ZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9QSwECFAAKAAAAAADPNYZdAAAAAAAAAAAAAAAAJwAA
AAAAAAAAABAAAACnIgAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUEsB
AhQACgAAAAAAzzWGXQAAAAAAAAAAAAAAAC4AAAAAAAAAAAAQAAAA7CIAAE1YTUxfVGVtcGxhdGVz
X1JlZmVyZW5jZS9NT0RFTFMvQ09NTU9OL1BMQVlFUi9QSwECFAAKAAAAAADPNYZdAAAAAAAAAAAA
AAAAPgAAAAAAAAAAABAAAAA4IwAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01N
T04vUExBWUVSL1BMQVlFUkNIQVJBQ1RFUi9QSwECFAAKAAAAAADPNYZdAAAAAAAAAAAAAAAATgAA
AAAAAAAAABAAAACUIwAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExB
WUVSL1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvUEsBAhQACgAAAAAAzzWGXQAAAAAA
AAAAAAAAAFcAAAAAAAAAAAAQAAAAACQAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMv
Q09NTU9OL1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUExBWUVSQ0hBUkFDVEVSL0VOVElUSUVTL1BL
AQIUAAoAAAAIAM81hl1k933zAgQAALYOAAByAAAAAAAAAAAAAAAAAHUkAABNWE1MX1RlbXBsYXRl
c19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9QTEFZRVIvUExBWUVSQ0hBUkFDVEVSL1BMQVlFUkNI
QVJBQ1RFUi9FTlRJVElFUy9QTEFZRVJDSEFSQUNURVIuRU5USVRZLk1YTUxQSwECFAAKAAAAAADP
NYZdAAAAAAAAAAAAAAAAIgAAAAAAAAAAABAAAAAHKQAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNl
L01FVEFEQVRBL1BLAQIUAAoAAAAAAM81hl0AAAAAAAAAAAAAAAAlAAAAAAAAAAAAEAAAAEcpAABN
WE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTUVUQURBVEEvVUkvUEsBAhQACgAAAAgAzzWGXezrAScv
AwAAkBIAADMAAAAAAAAAAAAAAAAAiikAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NRVRBREFU
QS9VSS9FTU9URU1FTlUuTVhNTFBLAQIUAAoAAAAAAM81hl0AAAAAAAAAAAAAAAALAAAAAAAAAAAA
EAAAAAotAABweU1IRl9Nb2RzL1BLAQIUAAoAAAAIAM81hl2O5cr6AEYAAC0rAQAcAAAAAAAAAAAA
AAAAADMtAABweU1IRl9Nb2RzL0Flcm9Ta2ltRmxpZ2h0LnB5UEsBAhQACgAAAAgAzzWGXWXiCY3E
BQAAsRQAACIAAAAAAAAAAAAAAAAAbXMAAHB5TUhGX01vZHMvYWVyb19za2ltX3NldHRpbmdzLmpz
b25QSwECFAAKAAAAAADPNYZdAAAAAAAAAAAAAAAACQAAAAAAAAAAABAAAABxeQAATGF1bmNoZXIv
UEsBAhQACgAAAAgAzzWGXa+wVYy3CwAA/CIAAB4AAAAAAAAAAAAAAAAAmHkAAExhdW5jaGVyL3J1
bl9hZXJvc2tpbV9ubXNweS5weVBLAQIUAAoAAAAIAM81hl26h5Y3jQQAAE0LAAAZAAAAAAAAAAAA
AAAAAIuFAABTdGFydF9BZXJvU2tpbV9GbGlnaHQuYmF0UEsBAhQACgAAAAgAzzWGXZY/auXSCAAA
JyUAABMAAAAAAAAAAAAAAAAAT4oAAEFlcm9Ta2ltSmV0cGFjay5sdWFQSwECFAAKAAAAAADPNYZd
AAAAAAAAAAAAAAAADgAAAAAAAAAAABAAAABSkwAAQU1VTVNTX1NjcmlwdC9QSwECFAAKAAAACADP
NYZdlj9q5dIIAAAnJQAAIQAAAAAAAAAAAAAAAAB+kwAAQU1VTVNTX1NjcmlwdC9BZXJvU2tpbUpl
dHBhY2subHVhUEsBAhQACgAAAAgAzzWGXcoqOYqIDwAAqToAABIAAAAAAAAAAAAAAAAAj5wAAGRl
cGxveV9hZXJvc2tpbS5weVBLAQIUAAoAAAAIAM81hl0vcFN9PQEAALQCAAASAAAAAAAAAAAAAAAA
AEesAABERVBMT1lfV0lORE9XUy5iYXRQSwECFAAKAAAAAADPNYZdAAAAAAAAAAAAAAAABgAAAAAA
AAAAABAAAAC0rQAAZm9tb2QvUEsBAhQACgAAAAgAzzWGXfvFKoLQAAAAHQEAAA4AAAAAAAAAAAAA
AAAA2K0AAGZvbW9kL2luZm8ueG1sUEsBAhQACgAAAAgAzzWGXXtJRXFsAgAAdAUAABYAAAAAAAAA
AAAAAAAA1K4AAGZvbW9kL01vZHVsZUNvbmZpZy54bWxQSwUGAAAAACEAIQCYCgAAdLEAAAAA
