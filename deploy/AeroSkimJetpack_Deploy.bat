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
H/5j/TgCPihP7bIEnO3MR0+5pQKllV/ddjVbId3KX1BLAwQKAAAAAAC0LIZdAAAAAAAAAAAAAAAA
IAAAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvUEsDBAoAAAAAALQshl0AAAAAAAAA
AAAAAAAnAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUEsDBAoAAAAA
ALQshl0AAAAAAAAAAAAAAAAuAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01N
T04vUExBWUVSL1BLAwQKAAAAAAC0LIZdAAAAAAAAAAAAAAAAPgAAAE1YTUxfVGVtcGxhdGVzX1Jl
ZmVyZW5jZS9NT0RFTFMvQ09NTU9OL1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUEsDBAoAAAAAALQs
hl0AAAAAAAAAAAAAAABOAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04v
UExBWUVSL1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvUEsDBAoAAAAAALQshl0AAAAA
AAAAAAAAAABXAAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExBWUVS
L1BMQVlFUkNIQVJBQ1RFUi9QTEFZRVJDSEFSQUNURVIvRU5USVRJRVMvUEsDBAoAAAAIALQshl1k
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
X3f6fRO4+u+0a5v/fO8vUEsDBAoAAAAAALQshl0AAAAAAAAAAAAAAAAiAAAATVhNTF9UZW1wbGF0
ZXNfUmVmZXJlbmNlL01FVEFEQVRBL1BLAwQKAAAAAAC0LIZdAAAAAAAAAAAAAAAAJQAAAE1YTUxf
VGVtcGxhdGVzX1JlZmVyZW5jZS9NRVRBREFUQS9VSS9QSwMECgAAAAgAtCyGXezrAScvAwAAkBIA
ADMAAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTUVUQURBVEEvVUkvRU1PVEVNRU5VLk1YTUzt
WNtu2kAQfc9XTHmoUrXYuTRVhUgiahxKEwPBRu0b2toTWGW96+6uKbz1I/qF/ZKOnUDSJnEvkSIU
5QnZnnPmzFkfs3bzcJ4KmKE2XMn92razVQOUsUq4nOzXcntWf1s7PNhoPqvXNwBaqFV4ztMPaDMW
n8OPb9+hK+sdliKc5pzOBChzGGg0aOE5DJRBCL9yG09Rw2YvCGHP2dt6CS68ceYviDFieoK2AYEf
tdqtqOWOuq4f9CM/8HsjJ/gUnFDREGOVpigTTBrwLucigRln0ApGQRjC5m+qHJGzF2AU2CnJoGms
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
ZXRwYWNrL2Flcm9fc2tpbV9zZXR0aW5ncy5zY2hlbWEuanNvblBLAQIUAAoAAAAIALQshl1H7Dm1
OwUAAIMKAAAtAAAAAAAAAAAAAAAAAIENAABBZXJvU2tpbUpldHBhY2svQ09OVFJPTExFUl9TSElQ
X1BJR0dZQkFDSy50eHRQSwECFAAKAAAACAC0LIZd93Js7LwHAADUEAAAIQAAAAAAAAAAAAAAAAAH
EwAAQWVyb1NraW1KZXRwYWNrL1JFQURNRV9WT1JURVgudHh0UEsBAhQACgAAAAAAtCyGXQAAAAAA
AAAAAAAAABkAAAAAAAAAAAAQAAAAAhsAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9QSwECFAAK
AAAACAC0LIZdUlE3rl0EAAALDgAANAAAAAAAAAAAAAAAAAA5GwAATVhNTF9UZW1wbGF0ZXNfUmVm
ZXJlbmNlL0dDUExBWUVSR0xPQkFMUy5HTE9CQUwuTVhNTFBLAQIUAAoAAAAIALQshl2CA4TzLwIA
AJ8FAAA0AAAAAAAAAAAAAAAAAOgfAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvR0NDQU1FUkFH
TE9CQUxTLkdMT0JBTC5NWE1MUEsBAhQACgAAAAAAtCyGXQAAAAAAAAAAAAAAACAAAAAAAAAAAAAQ
AAAAaSIAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvUEsBAhQACgAAAAAAtCyGXQAA
AAAAAAAAAAAAACcAAAAAAAAAAAAQAAAApyIAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RF
TFMvQ09NTU9OL1BLAQIUAAoAAAAAALQshl0AAAAAAAAAAAAAAAAuAAAAAAAAAAAAEAAAAOwiAABN
WE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9QTEFZRVIvUEsBAhQACgAAAAAA
tCyGXQAAAAAAAAAAAAAAAD4AAAAAAAAAAAAQAAAAOCMAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5j
ZS9NT0RFTFMvQ09NTU9OL1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUEsBAhQACgAAAAAAtCyGXQAA
AAAAAAAAAAAAAE4AAAAAAAAAAAAQAAAAlCMAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RF
TFMvQ09NTU9OL1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUExBWUVSQ0hBUkFDVEVSL1BLAQIUAAoA
AAAAALQshl0AAAAAAAAAAAAAAABXAAAAAAAAAAAAEAAAAAAkAABNWE1MX1RlbXBsYXRlc19SZWZl
cmVuY2UvTU9ERUxTL0NPTU1PTi9QTEFZRVIvUExBWUVSQ0hBUkFDVEVSL1BMQVlFUkNIQVJBQ1RF
Ui9FTlRJVElFUy9QSwECFAAKAAAACAC0LIZdZPd98wIEAAC2DgAAcgAAAAAAAAAAAAAAAAB1JAAA
TVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExBWUVSL1BMQVlFUkNIQVJB
Q1RFUi9QTEFZRVJDSEFSQUNURVIvRU5USVRJRVMvUExBWUVSQ0hBUkFDVEVSLkVOVElUWS5NWE1M
UEsBAhQACgAAAAAAtCyGXQAAAAAAAAAAAAAAACIAAAAAAAAAAAAQAAAABykAAE1YTUxfVGVtcGxh
dGVzX1JlZmVyZW5jZS9NRVRBREFUQS9QSwECFAAKAAAAAAC0LIZdAAAAAAAAAAAAAAAAJQAAAAAA
AAAAABAAAABHKQAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01FVEFEQVRBL1VJL1BLAQIUAAoA
AAAIALQshl3s6wEnLwMAAJASAAAzAAAAAAAAAAAAAAAAAIopAABNWE1MX1RlbXBsYXRlc19SZWZl
cmVuY2UvTUVUQURBVEEvVUkvRU1PVEVNRU5VLk1YTUxQSwECFAAKAAAAAAC0LIZdAAAAAAAAAAAA
AAAACwAAAAAAAAAAABAAAAAKLQAAcHlNSEZfTW9kcy9QSwECFAAKAAAACAC0LIZdqAr3m45EAADI
JgEAHAAAAAAAAAAAAAAAAAAzLQAAcHlNSEZfTW9kcy9BZXJvU2tpbUZsaWdodC5weVBLAQIUAAoA
AAAIALQshl1l4gmNxAUAALEUAAAiAAAAAAAAAAAAAAAAAPtxAABweU1IRl9Nb2RzL2Flcm9fc2tp
bV9zZXR0aW5ncy5qc29uUEsBAhQACgAAAAAAtCyGXQAAAAAAAAAAAAAAAAkAAAAAAAAAAAAQAAAA
/3cAAExhdW5jaGVyL1BLAQIUAAoAAAAIALQshl2vsFWMtwsAAPwiAAAeAAAAAAAAAAAAAAAAACZ4
AABMYXVuY2hlci9ydW5fYWVyb3NraW1fbm1zcHkucHlQSwECFAAKAAAACAC0LIZd1+RRt+ADAAC+
CQAAGQAAAAAAAAAAAAAAAAAZhAAAU3RhcnRfQWVyb1NraW1fRmxpZ2h0LmJhdFBLAQIUAAoAAAAI
ALQshl0TZSbVdwsAAGFPAAATAAAAAAAAAAAAAAAAADCIAABBZXJvU2tpbUpldHBhY2subHVhUEsB
AhQACgAAAAAAtCyGXQAAAAAAAAAAAAAAAA4AAAAAAAAAAAAQAAAA2JMAAEFNVU1TU19TY3JpcHQv
UEsBAhQACgAAAAgAtCyGXRNlJtV3CwAAYU8AACEAAAAAAAAAAAAAAAAABJQAAEFNVU1TU19TY3Jp
cHQvQWVyb1NraW1KZXRwYWNrLmx1YVBLAQIUAAoAAAAIALQshl3KKjmKiA8AAKk6AAASAAAAAAAA
AAAAAAAAALqfAABkZXBsb3lfYWVyb3NraW0ucHlQSwECFAAKAAAACAC0LIZdL3BTfT0BAAC0AgAA
EgAAAAAAAAAAAAAAAAByrwAAREVQTE9ZX1dJTkRPV1MuYmF0UEsBAhQACgAAAAAAtCyGXQAAAAAA
AAAAAAAAAAYAAAAAAAAAAAAQAAAA37AAAGZvbW9kL1BLAQIUAAoAAAAIALQshl37xSqC0AAAAB0B
AAAOAAAAAAAAAAAAAAAAAAOxAABmb21vZC9pbmZvLnhtbFBLAQIUAAoAAAAIALQshl17SUVxbAIA
AHQFAAAWAAAAAAAAAAAAAAAAAP+xAABmb21vZC9Nb2R1bGVDb25maWcueG1sUEsFBgAAAAAhACEA
mAoAAJ+0AAAAAA==
