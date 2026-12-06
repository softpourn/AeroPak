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
H/5j/TgCPihP7bIEnO3MR0+5pQKllV/ddjVbId3KX1BLAwQKAAAAAAAbMoZdAAAAAAAAAAAAAAAA
IAAAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvUEsDBAoAAAAAABsyhl0AAAAAAAAA
AAAAAAAnAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUEsDBAoAAAAA
ABsyhl0AAAAAAAAAAAAAAAAuAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01N
T04vUExBWUVSL1BLAwQKAAAAAAAbMoZdAAAAAAAAAAAAAAAAPgAAAE1YTUxfVGVtcGxhdGVzX1Jl
ZmVyZW5jZS9NT0RFTFMvQ09NTU9OL1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUEsDBAoAAAAAABsy
hl0AAAAAAAAAAAAAAABOAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04v
UExBWUVSL1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvUEsDBAoAAAAAABsyhl0AAAAA
AAAAAAAAAABXAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExBWUVS
L1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvRU5USVRJRVMvUEsDBAoAAAAIABsyhl1k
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
X3f6fRO4+u+0a5v/fO8vUEsDBAoAAAAAABsyhl0AAAAAAAAAAAAAAAAiAAAATVhNTF9UZW1wbGF0
ZXNfUmVmZXJlbmNlL01FVEFEQVRBL1BLAwQKAAAAAAAbMoZdAAAAAAAAAAAAAAAAJQAAAE1YTUxf
VGVtcGxhdGVzX1JlZmVyZW5jZS9NRVRBREFUQS9VSS9QSwMECgAAAAgAGzKGXezrAScvAwAAkBIA
ADMAAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTUVUQURBVEEvVUkvRU1PVEVNRU5VLk1YTUzt
WNtu2kAQfc9XTHmoUrXYuTRVhUgiahxKEwPBRu0b2toTWGW96+6uKbz1I/qF/ZKOnUDSJnEvkSIU
5QnZnnPmzFkfs3bzcJ4KmKE2XMn92razVQOUsUq4nOzXcntWf1s7PNhoPqvXNwBaqFV4ztMPaDMW
n8OPb9+hK+sdliKc5pzOBChzGGg0aOE5DJRBCL9yG09Rw2YvCGHP2dt6CS68ceYviDFieoK2AYEf
tdqtqOWOuq4f9CM/8HsjJ/gUnFDREGOVpigTTBrwLucigRln0ApGQRjC5m+qHJGzF2AU2CnJoGms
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
UW2M0Ea49SjB8dGgRd8SS0V3kDveWNAGZUfJ6aqRohAuiXZ6GFBo/0kTzqSoFg6um9aLjQ3YosMB
C0LnRvs3yQO6ahGR+kQb/kD7A+/DKnwzt26wlHPJCzeRsteL3Y30FVp8R6AHiyo/vXKi5pBz1z6x
3YVuD+ADq5uvcO4Fzhi2czbncKXV4BqXcolDRezOBjFSI7YwIlx5HCdsgeGMZhaHNLNRhPyxWu2C
DUq7wFQJVScklNNwPslOp5NfE5pdT3O68awUlsIttHegn6zALbN8UOGNwLFbfFICx17IEibZTZbn
szy42qQi0rPAFmFwfHNxOUVRcstccFXoZg3NOvt2NsOlt48E3bMQLAbDa9zPDgYtDOLabmsDxivY
kJ1NeSP1uhXZISntz2xznvOnLDw//0+52Iu5eEZOX1VN29WbRq/avGKqBTxsVUzZq/TvEaW0285n
ex3PepZSGpLymDL6MmYxsrSX2e4H6Acdv1Da/aHjrX9QSwECFAAKAAAAAAAbMoZdAAAAAAAAAAAA
AAAAEAAAAAAAAAAAABAAAAAAAAAAQWVyb1NraW1KZXRwYWNrL1BLAQIUAAoAAAAIABsyhl32OIzG
8QAAAFsBAAAZAAAAAAAAAAAAAAAAAC4AAABBZXJvU2tpbUpldHBhY2svaW5mby5qc29uUEsBAhQA
CgAAAAgAGzKGXWXiCY3EBQAAsRQAACcAAAAAAAAAAAAAAAAAVgEAAEFlcm9Ta2ltSmV0cGFjay9h
ZXJvX3NraW1fc2V0dGluZ3MuanNvblBLAQIUAAoAAAAIABsyhl1+IbTT1gUAAI8fAAAuAAAAAAAA
AAAAAAAAAF8HAABBZXJvU2tpbUpldHBhY2svYWVyb19za2ltX3NldHRpbmdzLnNjaGVtYS5qc29u
UEsBAhQACgAAAAgAGzKGXUfsObU7BQAAgwoAAC0AAAAAAAAAAAAAAAAAgQ0AAEFlcm9Ta2ltSmV0
cGFjay9DT05UUk9MTEVSX1NISVBfUElHR1lCQUNLLnR4dFBLAQIUAAoAAAAIABsyhl33cmzsvAcA
ANQQAAAhAAAAAAAAAAAAAAAAAAcTAABBZXJvU2tpbUpldHBhY2svUkVBRE1FX1ZPUlRFWC50eHRQ
SwECFAAKAAAAAAAbMoZdAAAAAAAAAAAAAAAAGQAAAAAAAAAAABAAAAACGwAATVhNTF9UZW1wbGF0
ZXNfUmVmZXJlbmNlL1BLAQIUAAoAAAAIABsyhl1SUTeuXQQAAAsOAAA0AAAAAAAAAAAAAAAAADkb
AABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvR0NQTEFZRVJHTE9CQUxTLkdMT0JBTC5NWE1MUEsB
AhQACgAAAAgAGzKGXYIDhPMvAgAAnwUAADQAAAAAAAAAAAAAAAAA6B8AAE1YTUxfVGVtcGxhdGVz
X1JlZmVyZW5jZS9HQ0NBTUVSQUdMT0JBTFMuR0xPQkFMLk1YTUxQSwECFAAKAAAAAAAbMoZdAAAA
AAAAAAAAAAAAIAAAAAAAAAAAABAAAABpIgAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVM
Uy9QSwECFAAKAAAAAAAbMoZdAAAAAAAAAAAAAAAAJwAAAAAAAAAAABAAAACnIgAATVhNTF9UZW1w
bGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUEsBAhQACgAAAAAAGzKGXQAAAAAAAAAAAAAA
AC4AAAAAAAAAAAAQAAAA7CIAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvQ09NTU9O
L1BMQVlFUi9QSwECFAAKAAAAAAAbMoZdAAAAAAAAAAAAAAAAPgAAAAAAAAAAABAAAAA4IwAATVhN
TF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExBWUVSL1BMQVlFUkNIQVJBQ1RF
Ui9QSwECFAAKAAAAAAAbMoZdAAAAAAAAAAAAAAAATgAAAAAAAAAAABAAAACUIwAATVhNTF9UZW1w
bGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExBWUVSL1BMQVlFUkNIQVJBQ1RFUi9QTEFZ
RVJDSEFSQUNURVIvUEsBAhQACgAAAAAAGzKGXQAAAAAAAAAAAAAAAFcAAAAAAAAAAAAQAAAAACQA
AE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvQ09NTU9OL1BMQVlFUi9QTEFZRVJDSEFS
QUNURVIvUExBWUVSQ0hBUkFDVEVSL0VOVElUSUVTL1BLAQIUAAoAAAAIABsyhl1k933zAgQAALYO
AAByAAAAAAAAAAAAAAAAAHUkAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTU9ERUxTL0NPTU1P
Ti9QTEFZRVIvUExBWUVSQ0hBUkFDVEVSL1BMQVlFUkNIQVJBQ1RFUi9FTlRJVElFUy9QTEFZRVJD
SEFSQUNURVIuRU5USVRZLk1YTUxQSwECFAAKAAAAAAAbMoZdAAAAAAAAAAAAAAAAIgAAAAAAAAAA
ABAAAAAHKQAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01FVEFEQVRBL1BLAQIUAAoAAAAAABsy
hl0AAAAAAAAAAAAAAAAlAAAAAAAAAAAAEAAAAEcpAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2Uv
TUVUQURBVEEvVUkvUEsBAhQACgAAAAgAGzKGXezrAScvAwAAkBIAADMAAAAAAAAAAAAAAAAAiikA
AE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NRVRBREFUQS9VSS9FTU9URU1FTlUuTVhNTFBLAQIU
AAoAAAAAABsyhl0AAAAAAAAAAAAAAAALAAAAAAAAAAAAEAAAAAotAABweU1IRl9Nb2RzL1BLAQIU
AAoAAAAIABsyhl3mQ4CjkkQAANAmAQAcAAAAAAAAAAAAAAAAADMtAABweU1IRl9Nb2RzL0Flcm9T
a2ltRmxpZ2h0LnB5UEsBAhQACgAAAAgAGzKGXWXiCY3EBQAAsRQAACIAAAAAAAAAAAAAAAAA/3EA
AHB5TUhGX01vZHMvYWVyb19za2ltX3NldHRpbmdzLmpzb25QSwECFAAKAAAAAAAbMoZdAAAAAAAA
AAAAAAAACQAAAAAAAAAAABAAAAADeAAATGF1bmNoZXIvUEsBAhQACgAAAAgAGzKGXa+wVYy3CwAA
/CIAAB4AAAAAAAAAAAAAAAAAKngAAExhdW5jaGVyL3J1bl9hZXJvc2tpbV9ubXNweS5weVBLAQIU
AAoAAAAIABsyhl26h5Y3jQQAAE0LAAAZAAAAAAAAAAAAAAAAAB2EAABTdGFydF9BZXJvU2tpbV9G
bGlnaHQuYmF0UEsBAhQACgAAAAgAGzKGXZY/auXSCAAAJyUAABMAAAAAAAAAAAAAAAAA4YgAAEFl
cm9Ta2ltSmV0cGFjay5sdWFQSwECFAAKAAAAAAAbMoZdAAAAAAAAAAAAAAAADgAAAAAAAAAAABAA
AADkkQAAQU1VTVNTX1NjcmlwdC9QSwECFAAKAAAACAAbMoZdlj9q5dIIAAAnJQAAIQAAAAAAAAAA
AAAAAAAQkgAAQU1VTVNTX1NjcmlwdC9BZXJvU2tpbUpldHBhY2subHVhUEsBAhQACgAAAAgAGzKG
XcoqOYqIDwAAqToAABIAAAAAAAAAAAAAAAAAIZsAAGRlcGxveV9hZXJvc2tpbS5weVBLAQIUAAoA
AAAIABsyhl0vcFN9PQEAALQCAAASAAAAAAAAAAAAAAAAANmqAABERVBMT1lfV0lORE9XUy5iYXRQ
SwECFAAKAAAAAAAbMoZdAAAAAAAAAAAAAAAABgAAAAAAAAAAABAAAABGrAAAZm9tb2QvUEsBAhQA
CgAAAAgAGzKGXfvFKoLQAAAAHQEAAA4AAAAAAAAAAAAAAAAAaqwAAGZvbW9kL2luZm8ueG1sUEsB
AhQACgAAAAgAGzKGXXtJRXFsAgAAdAUAABYAAAAAAAAAAAAAAAAAZq0AAGZvbW9kL01vZHVsZUNv
bmZpZy54bWxQSwUGAAAAACEAIQCYCgAABrAAAAAA
