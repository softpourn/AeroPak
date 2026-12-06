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
H/5j/TgCPihP7bIEnO3MR0+5pQKllV/ddjVbId3KX1BLAwQKAAAAAABrNIZdAAAAAAAAAAAAAAAA
IAAAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvUEsDBAoAAAAAAGs0hl0AAAAAAAAA
AAAAAAAnAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUEsDBAoAAAAA
AGs0hl0AAAAAAAAAAAAAAAAuAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01N
T04vUExBWUVSL1BLAwQKAAAAAABrNIZdAAAAAAAAAAAAAAAAPgAAAE1YTUxfVGVtcGxhdGVzX1Jl
ZmVyZW5jZS9NT0RFTFMvQ09NTU9OL1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUEsDBAoAAAAAAGs0
hl0AAAAAAAAAAAAAAABOAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04v
UExBWUVSL1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvUEsDBAoAAAAAAGs0hl0AAAAA
AAAAAAAAAABXAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExBWUVS
L1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvRU5USVRJRVMvUEsDBAoAAAAIAGs0hl1k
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
X3f6fRO4+u+0a5v/fO8vUEsDBAoAAAAAAGs0hl0AAAAAAAAAAAAAAAAiAAAATVhNTF9UZW1wbGF0
ZXNfUmVmZXJlbmNlL01FVEFEQVRBL1BLAwQKAAAAAABrNIZdAAAAAAAAAAAAAAAAJQAAAE1YTUxf
VGVtcGxhdGVzX1JlZmVyZW5jZS9NRVRBREFUQS9VSS9QSwMECgAAAAgAazSGXezrAScvAwAAkBIA
ADMAAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTUVUQURBVEEvVUkvRU1PVEVNRU5VLk1YTUzt
WNtu2kAQfc9XTHmoUrXYuTRVhUgiahxKEwPBRu0b2toTWGW96+6uKbz1I/qF/ZKOnUDSJnEvkSIU
5QnZnnPmzFkfs3bzcJ4KmKE2XMn92razVQOUsUq4nOzXcntWf1s7PNhoPqvXNwBaqFV4ztMPaDMW
n8OPb9+hK+sdliKc5pzOBChzGGg0aOE5DJRBCL9yG09Rw2YvCGHP2dt6CS68ceYviDFieoK2AYEf
tdqtqOWOuq4f9CM/8HsjJ/gUnFDREGOVpigTTBrwLucigRln0ApGQRjC5m+qHJGzF2AU2CnJoGms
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
cm9fc2tpbV9zZXR0aW5ncy5zY2hlbWEuanNvblBLAQIUAAoAAAAIAGs0hl1H7Dm1OwUAAIMKAAAt
AAAAAAAAAAAAAAAAAIENAABBZXJvU2tpbUpldHBhY2svQ09OVFJPTExFUl9TSElQX1BJR0dZQkFD
Sy50eHRQSwECFAAKAAAACABrNIZd93Js7LwHAADUEAAAIQAAAAAAAAAAAAAAAAAHEwAAQWVyb1Nr
aW1KZXRwYWNrL1JFQURNRV9WT1JURVgudHh0UEsBAhQACgAAAAAAazSGXQAAAAAAAAAAAAAAABkA
AAAAAAAAAAAQAAAAAhsAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9QSwECFAAKAAAACABrNIZd
UlE3rl0EAAALDgAANAAAAAAAAAAAAAAAAAA5GwAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL0dD
UExBWUVSR0xPQkFMUy5HTE9CQUwuTVhNTFBLAQIUAAoAAAAIAGs0hl2CA4TzLwIAAJ8FAAA0AAAA
AAAAAAAAAAAAAOgfAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvR0NDQU1FUkFHTE9CQUxTLkdM
T0JBTC5NWE1MUEsBAhQACgAAAAAAazSGXQAAAAAAAAAAAAAAACAAAAAAAAAAAAAQAAAAaSIAAE1Y
TUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvUEsBAhQACgAAAAAAazSGXQAAAAAAAAAAAAAA
ACcAAAAAAAAAAAAQAAAApyIAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvQ09NTU9O
L1BLAQIUAAoAAAAAAGs0hl0AAAAAAAAAAAAAAAAuAAAAAAAAAAAAEAAAAOwiAABNWE1MX1RlbXBs
YXRlc19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9QTEFZRVIvUEsBAhQACgAAAAAAazSGXQAAAAAA
AAAAAAAAAD4AAAAAAAAAAAAQAAAAOCMAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMv
Q09NTU9OL1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUEsBAhQACgAAAAAAazSGXQAAAAAAAAAAAAAA
AE4AAAAAAAAAAAAQAAAAlCMAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvQ09NTU9O
L1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUExBWUVSQ0hBUkFDVEVSL1BLAQIUAAoAAAAAAGs0hl0A
AAAAAAAAAAAAAABXAAAAAAAAAAAAEAAAAAAkAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTU9E
RUxTL0NPTU1PTi9QTEFZRVIvUExBWUVSQ0hBUkFDVEVSL1BMQVlFUkNIQVJBQ1RFUi9FTlRJVElF
Uy9QSwECFAAKAAAACABrNIZdZPd98wIEAAC2DgAAcgAAAAAAAAAAAAAAAAB1JAAATVhNTF9UZW1w
bGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExBWUVSL1BMQVlFUkNIQVJBQ1RFUi9QTEFZ
RVJDSEFSQUNURVIvRU5USVRJRVMvUExBWUVSQ0hBUkFDVEVSLkVOVElUWS5NWE1MUEsBAhQACgAA
AAAAazSGXQAAAAAAAAAAAAAAACIAAAAAAAAAAAAQAAAABykAAE1YTUxfVGVtcGxhdGVzX1JlZmVy
ZW5jZS9NRVRBREFUQS9QSwECFAAKAAAAAABrNIZdAAAAAAAAAAAAAAAAJQAAAAAAAAAAABAAAABH
KQAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01FVEFEQVRBL1VJL1BLAQIUAAoAAAAIAGs0hl3s
6wEnLwMAAJASAAAzAAAAAAAAAAAAAAAAAIopAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTUVU
QURBVEEvVUkvRU1PVEVNRU5VLk1YTUxQSwECFAAKAAAAAABrNIZdAAAAAAAAAAAAAAAACwAAAAAA
AAAAABAAAAAKLQAAcHlNSEZfTW9kcy9QSwECFAAKAAAACABrNIZd9kh0ApJFAABTKQEAHAAAAAAA
AAAAAAAAAAAzLQAAcHlNSEZfTW9kcy9BZXJvU2tpbUZsaWdodC5weVBLAQIUAAoAAAAIAGs0hl1l
4gmNxAUAALEUAAAiAAAAAAAAAAAAAAAAAP9yAABweU1IRl9Nb2RzL2Flcm9fc2tpbV9zZXR0aW5n
cy5qc29uUEsBAhQACgAAAAAAazSGXQAAAAAAAAAAAAAAAAkAAAAAAAAAAAAQAAAAA3kAAExhdW5j
aGVyL1BLAQIUAAoAAAAIAGs0hl2vsFWMtwsAAPwiAAAeAAAAAAAAAAAAAAAAACp5AABMYXVuY2hl
ci9ydW5fYWVyb3NraW1fbm1zcHkucHlQSwECFAAKAAAACABrNIZduoeWN40EAABNCwAAGQAAAAAA
AAAAAAAAAAAdhQAAU3RhcnRfQWVyb1NraW1fRmxpZ2h0LmJhdFBLAQIUAAoAAAAIAGs0hl2WP2rl
0ggAACclAAATAAAAAAAAAAAAAAAAAOGJAABBZXJvU2tpbUpldHBhY2subHVhUEsBAhQACgAAAAAA
azSGXQAAAAAAAAAAAAAAAA4AAAAAAAAAAAAQAAAA5JIAAEFNVU1TU19TY3JpcHQvUEsBAhQACgAA
AAgAazSGXZY/auXSCAAAJyUAACEAAAAAAAAAAAAAAAAAEJMAAEFNVU1TU19TY3JpcHQvQWVyb1Nr
aW1KZXRwYWNrLmx1YVBLAQIUAAoAAAAIAGs0hl3KKjmKiA8AAKk6AAASAAAAAAAAAAAAAAAAACGc
AABkZXBsb3lfYWVyb3NraW0ucHlQSwECFAAKAAAACABrNIZdL3BTfT0BAAC0AgAAEgAAAAAAAAAA
AAAAAADZqwAAREVQTE9ZX1dJTkRPV1MuYmF0UEsBAhQACgAAAAAAazSGXQAAAAAAAAAAAAAAAAYA
AAAAAAAAAAAQAAAARq0AAGZvbW9kL1BLAQIUAAoAAAAIAGs0hl37xSqC0AAAAB0BAAAOAAAAAAAA
AAAAAAAAAGqtAABmb21vZC9pbmZvLnhtbFBLAQIUAAoAAAAIAGs0hl17SUVxbAIAAHQFAAAWAAAA
AAAAAAAAAAAAAGauAABmb21vZC9Nb2R1bGVDb25maWcueG1sUEsFBgAAAAAhACEAmAoAAAaxAAAA
AA==
