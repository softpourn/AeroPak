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
    $pyDst = Join-Path $pymhfMods 'AeroSkimFlight.py'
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
      Write-Host "[OK] Installed pyMHF runtime -> $pyDst" -ForegroundColor Green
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
  Write-Host '[AeroSkim] Deployment finished. Launch with: pymhf run nmspy' -ForegroundColor Cyan
} finally {
  if (Test-Path -LiteralPath $tmpRoot) {
    Remove-Item -LiteralPath $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}

:: __AEROSKIM_ZIP_BASE64__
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
O0DGQGGmhdLBJJMcVXsBFVnyyDIht35Ev7Bf0nVMiFMw6cXY6L23b3e1277aRgI2qBOuZMeqOa4F
KAMVcrnsWKlZ2C3rqltpv7HtCoCHWvlrHn1BE7NgDX9+/QZ/xWPbD5hA6K9YQk8WoWbwFnwleQA9
pSKYUgTNQ4SzbxMfGk7DvYAqNJ3tOanOmV6i+QSjft+bfJ55o/G05419J/91JreTMaG+IsYJSKUj
JrJImgUG9c4JxYRUGpUGKwzhfoVyh9ydX0vDxVwtlwI7Rqf4jgSZDMGkEpNntZkK1mjIsUkyxQsY
qhsv/JkmhtzSux9rqkuuPxR8uTIwUZQVkfmGGUycim1TtQbMMDAYxYL+7FjBKMiLMhLqBxOJ1aXw
7e9axajNA0g661glJizYMJHS+ZPGUAmh7n00hqzkUodiEy79GDHcs92ssdXj4EfkjMkl7uHND06j
FD9dLBI0t/+lnWPvCtj6a8J3njAFfLMU3qPGUqIDnhgmg2fzdad1msO2B5ya69RKSdfxsTCn0ibG
kSCuc1mefH63Xnat1jwRo4+SbotvmDZzHhVScd6/wukJlOELjus0yp3lJEoot1ggfSzl3KBQATcP
Hg1ewGMagwKtVh7rkHe0LvV9XdrVJ4VuJfukRVVcPDS02SZasTXCgEUEhLN/x/EcsqE99LIf/mP9
OAI+KE/tsgSc7cxHT7mlAqWVX912NVsh3cpfUEsDBAoAAAAAAOMdhl0AAAAAAAAAAAAAAAAgAAAA
TVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9QSwMECgAAAAAA4x2GXQAAAAAAAAAAAAAA
ACcAAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9QSwMECgAAAAAA4x2G
XQAAAAAAAAAAAAAAAC4AAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9Q
TEFZRVIvUEsDBAoAAAAAAOMdhl0AAAAAAAAAAAAAAAA+AAAATVhNTF9UZW1wbGF0ZXNfUmVmZXJl
bmNlL01PREVMUy9DT01NT04vUExBWUVSL1BMQVlFUkNIQVJBQ1RFUi9QSwMECgAAAAAA4x2GXQAA
AAAAAAAAAAAAAE4AAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9QTEFZ
RVIvUExBWUVSQ0hBUkFDVEVSL1BMQVlFUkNIQVJBQ1RFUi9QSwMECgAAAAAA4x2GXQAAAAAAAAAA
AAAAAFcAAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9QTEFZRVIvUExB
WUVSQ0hBUkFDVEVSL1BMQVlFUkNIQVJBQ1RFUi9FTlRJVElFUy9QSwMECgAAAAgA4x2GXWT3ffMC
BAAAtg4AAHIAAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9QTEFZRVIv
UExBWUVSQ0hBUkFDVEVSL1BMQVlFUkNIQVJBQ1RFUi9FTlRJVElFUy9QTEFZRVJDSEFSQUNURVIu
RU5USVRZLk1YTUztVsFu20YQvfsrpjoUNhJS9sFFatgOGImymWhFRaST5iSsyRW98HKXWC5t69aP
6Bf2SzpL0ZRly5LSAkELVBdJO/PevBnODPf0/UMu4I7pkit51jlyDzvAZKJSLrOzTmVmzrvO+/O9
058cZw/AY1pFtzz/yExBk1v48/c/YCB4dmNgrEoGP8OlQi6INZUlN0gJY6oNpwLIb2QI+yMSwbF7
fPgGuvCL+3CAnDHVGTMnQMK+P4y6vZCQcNQdD71v/qT56l16E68Xr/nvj+IgDvzoucGtDd9cG9Xq
Tgy/Y7XGEwgm4QiIN4J9T+clRPesMPAB07Fqmmw8Y7ipUvQ+dg8hZRnQa8wMMq0qmcL+u8fjmdL3
VKcgGJVvQTKqxRwKqqkQTIBRYJjWlEvL7ZUlMxAZTQ3L5idwOb/WPD2BL1RyISgMJr4/8IbDbvQ1
IN2Pfjz2ep/gmmJhE8GLEt6AKmxRsZyDYUCgsDW/FgwV2bIjGSsxzkgZFH5VshJomvI6dc+fhNGn
gEwvwy/+BKvfHvQmV0HkA2rIqSUv4Z6bG1WZmvNeI15mcNdobFS5GGbxGSgNiZIzwRPjzDRjkDOd
WQgVSmYlagJlbrApCkHn+JWrtHyLkLzggsEdp+CRKxJF+DhWu8sVFT1w9xwH269PDcVS5shh2Fkn
iW/xCdHkJmfSWFvnHAWdjrUqmDZzkDRHrx7GUBI9ytq80QETFBUeIfFjIVprHQCmXKbs4axz2JC9
pLPIsrWiHYemGYiWFPZ9mdGMpRDkOUs5poMN482MdeL6WmnJoK8qfKpOTIsDsOm3hGsDrpHelmQT
sgWu9kYHupuQA3xq9leL3mluvVFAoi5BfoKT+djb06A/9F1rc8mHYLQlstUcz4tl5KFSxTa1Gr8i
gzuoRR3uAvFlujOgph+pdClsWyKJfUZ1nBbiHG2LUjC21FTv6Y3+4WyG24ZwuXMeDYI+7IzoMxzp
nb3HmivcJkvAr9vq1CyvFjCjomRbQIRrrfSTUu0CWrwfWojR1SritPsION9bHe/ohhdO89IY0MTu
vZ6uOO7l5cj/yBFebPMfMcOPb6vpIJx89Sb9/+f4b83x0fF/f5CPtiH+nZO8/uTFrNdz/rniya1D
mKzAz/F+he91dXsCnhDqvsR7XpYJO/uBxnknVOIFK6qQJMef9S2NSydDge0u2OEqcpHEmmcZ04s+
W72OvHYHwSY2bOUSst5hGWTB3oSqrRvXTu0R9F9unnEY+dM4vLgYbls/TaxyJc4Gt1e0PoO/JPDv
sFpP0bh4FluhNjyHb1mxT/Kb+iSMn2e5vrs29amSu2hYOC6zGOOoWmGvMvyjV8XWPF6xrD9fd/p9
E7j677Rrm/987y9QSwMECgAAAAAA4x2GXQAAAAAAAAAAAAAAACIAAABNWE1MX1RlbXBsYXRlc19S
ZWZlcmVuY2UvTUVUQURBVEEvUEsDBAoAAAAAAOMdhl0AAAAAAAAAAAAAAAAlAAAATVhNTF9UZW1w
bGF0ZXNfUmVmZXJlbmNlL01FVEFEQVRBL1VJL1BLAwQKAAAACADjHYZd7OsBJy8DAACQEgAAMwAA
AE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NRVRBREFUQS9VSS9FTU9URU1FTlUuTVhNTO1Y227a
QBB9z1dMeahStdi5NFWFSCJqHEoTA8FG7Rva2hNYZb3r7q4pvPUj+oX9ko6dQNImcS+RIhTlCdme
c+bMWR+zdvNwngqYoTZcyf3atrNVA5SxSric7Ndye1Z/Wzs82Gg+q9c3AFqoVXjO0w9oMxafw49v
36Er6x2WIpzmnM4EKHMYaDRo4TkMlEEIv3IbT1HDZi8IYc/Z23oJLrxx5i+IMWJ6grYBgR+12q2o
5Y66rh/0Iz/weyMn+BScUNEQY5WmKBNMGvAu5yKBGWfQCkZBGMLmb6ockbMXYBTYKcmgaazmaIBp
BJZlJQvEApkUC+K2ZR3MmORCMPBTZctizRbApbHIElBnoDETLCZTVpUTNDanQR0iGTCuiZUGnUK2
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
AAAACADjHYZdZeIJjcQFAACxFAAAJwAAAAAAAAAAAAAAAABWAQAAQWVyb1NraW1KZXRwYWNrL2Fl
cm9fc2tpbV9zZXR0aW5ncy5qc29uUEsBAhQACgAAAAgA4x2GXX4htNPWBQAAjx8AAC4AAAAAAAAA
AAAAAAAAXwcAAEFlcm9Ta2ltSmV0cGFjay9hZXJvX3NraW1fc2V0dGluZ3Muc2NoZW1hLmpzb25Q
SwECFAAKAAAACADjHYZd2abH2hQFAABXCgAALQAAAAAAAAAAAAAAAACBDQAAQWVyb1NraW1KZXRw
YWNrL0NPTlRST0xMRVJfU0hJUF9QSUdHWUJBQ0sudHh0UEsBAhQACgAAAAgA4x2GXfdr6H6cBwAA
VhAAACEAAAAAAAAAAAAAAAAA4BIAAEFlcm9Ta2ltSmV0cGFjay9SRUFETUVfVk9SVEVYLnR4dFBL
AQIUAAoAAAAAAOMdhl0AAAAAAAAAAAAAAAAZAAAAAAAAAAAAEAAAALsaAABNWE1MX1RlbXBsYXRl
c19SZWZlcmVuY2UvUEsBAhQACgAAAAgA4x2GXZRXxIZnBAAARg4AADQAAAAAAAAAAAAAAAAA8hoA
AE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9HQ1BMQVlFUkdMT0JBTFMuR0xPQkFMLk1YTUxQSwEC
FAAKAAAACADjHYZdggOE8y8CAACfBQAANAAAAAAAAAAAAAAAAACrHwAATVhNTF9UZW1wbGF0ZXNf
UmVmZXJlbmNlL0dDQ0FNRVJBR0xPQkFMUy5HTE9CQUwuTVhNTFBLAQIUAAoAAAAAAOMdhl0AAAAA
AAAAAAAAAAAgAAAAAAAAAAAAEAAAACwiAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTU9ERUxT
L1BLAQIUAAoAAAAAAOMdhl0AAAAAAAAAAAAAAAAnAAAAAAAAAAAAEAAAAGoiAABNWE1MX1RlbXBs
YXRlc19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9QSwECFAAKAAAAAADjHYZdAAAAAAAAAAAAAAAA
LgAAAAAAAAAAABAAAACvIgAATVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04v
UExBWUVSL1BLAQIUAAoAAAAAAOMdhl0AAAAAAAAAAAAAAAA+AAAAAAAAAAAAEAAAAPsiAABNWE1M
X1RlbXBsYXRlc19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9QTEFZRVIvUExBWUVSQ0hBUkFDVEVS
L1BLAQIUAAoAAAAAAOMdhl0AAAAAAAAAAAAAAABOAAAAAAAAAAAAEAAAAFcjAABNWE1MX1RlbXBs
YXRlc19SZWZlcmVuY2UvTU9ERUxTL0NPTU1PTi9QTEFZRVIvUExBWUVSQ0hBUkFDVEVSL1BMQVlF
UkNIQVJBQ1RFUi9QSwECFAAKAAAAAADjHYZdAAAAAAAAAAAAAAAAVwAAAAAAAAAAABAAAADDIwAA
TVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01PREVMUy9DT01NT04vUExBWUVSL1BMQVlFUkNIQVJB
Q1RFUi9QTEFZRVJDSEFSQUNURVIvRU5USVRJRVMvUEsBAhQACgAAAAgA4x2GXWT3ffMCBAAAtg4A
AHIAAAAAAAAAAAAAAAAAOCQAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9NT0RFTFMvQ09NTU9O
L1BMQVlFUi9QTEFZRVJDSEFSQUNURVIvUExBWUVSQ0hBUkFDVEVSL0VOVElUSUVTL1BMQVlFUkNI
QVJBQ1RFUi5FTlRJVFkuTVhNTFBLAQIUAAoAAAAAAOMdhl0AAAAAAAAAAAAAAAAiAAAAAAAAAAAA
EAAAAMooAABNWE1MX1RlbXBsYXRlc19SZWZlcmVuY2UvTUVUQURBVEEvUEsBAhQACgAAAAAA4x2G
XQAAAAAAAAAAAAAAACUAAAAAAAAAAAAQAAAACikAAE1YTUxfVGVtcGxhdGVzX1JlZmVyZW5jZS9N
RVRBREFUQS9VSS9QSwECFAAKAAAACADjHYZd7OsBJy8DAACQEgAAMwAAAAAAAAAAAAAAAABNKQAA
TVhNTF9UZW1wbGF0ZXNfUmVmZXJlbmNlL01FVEFEQVRBL1VJL0VNT1RFTUVOVS5NWE1MUEsBAhQA
CgAAAAAA4x2GXQAAAAAAAAAAAAAAAAsAAAAAAAAAAAAQAAAAzSwAAHB5TUhGX01vZHMvUEsBAhQA
CgAAAAgA4x2GXbvs1BY8MQAAiNcAABwAAAAAAAAAAAAAAAAA9iwAAHB5TUhGX01vZHMvQWVyb1Nr
aW1GbGlnaHQucHlQSwECFAAKAAAACADjHYZddkat+34LAAC4TwAAEwAAAAAAAAAAAAAAAABsXgAA
QWVyb1NraW1KZXRwYWNrLmx1YVBLAQIUAAoAAAAAAOMdhl0AAAAAAAAAAAAAAAAOAAAAAAAAAAAA
EAAAABtqAABBTVVNU1NfU2NyaXB0L1BLAQIUAAoAAAAIAOMdhl12Rq37fgsAALhPAAAhAAAAAAAA
AAAAAAAAAEdqAABBTVVNU1NfU2NyaXB0L0Flcm9Ta2ltSmV0cGFjay5sdWFQSwECFAAKAAAACADj
HYZdtmjaXgsPAAB9OAAAEgAAAAAAAAAAAAAAAAAEdgAAZGVwbG95X2Flcm9za2ltLnB5UEsBAhQA
CgAAAAgA4x2GXcKjpqs1AQAAoAIAABIAAAAAAAAAAAAAAAAAP4UAAERFUExPWV9XSU5ET1dTLmJh
dFBLAQIUAAoAAAAAAOMdhl0AAAAAAAAAAAAAAAAGAAAAAAAAAAAAEAAAAKSGAABmb21vZC9QSwEC
FAAKAAAACADjHYZd+8UqgtAAAAAdAQAADgAAAAAAAAAAAAAAAADIhgAAZm9tb2QvaW5mby54bWxQ
SwECFAAKAAAACADjHYZde0lFcWwCAAB0BQAAFgAAAAAAAAAAAAAAAADEhwAAZm9tb2QvTW9kdWxl
Q29uZmlnLnhtbFBLBQYAAAAAHQAdAH4JAABkigAAAAA=
