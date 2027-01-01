<#
.SYNOPSIS
    Checks, tests, lints, and builds Pixel Lighter:
      - bin/PixelLighter.exe (Windows GUI subsystem — zero terminal window on double-click)
      - bin/lighter.exe      (Console CLI + stdio MCP server)
      - web/lighter.wasm     (218 KB zero-import WebAssembly module)
#>
[CmdletBinding()]
param(
    [switch]$SkipTests,
    [switch]$SkipWasm
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot

$BloodExe = $env:BLOOD
if ([string]::IsNullOrWhiteSpace($BloodExe)) {
    $LocalSibling = Join-Path (Split-Path $Root -Parent) "blood\0.0.30\bin\blood.exe"
    if (Test-Path $LocalSibling) {
        $BloodExe = $LocalSibling
    } else {
        $Cmd = Get-Command blood -ErrorAction SilentlyContinue
        if ($Cmd) {
            $BloodExe = $Cmd.Source
        } else {
            throw "Blood 0.0.30 not found. Install from https://github.com/anomalyco/blood/releases or set `$env:BLOOD."
        }
    }
}

$LlvmBin = "C:\Program Files\LLVM\bin"
if (Test-Path $LlvmBin) {
    $env:PATH = "$LlvmBin;$env:PATH"
    if ([string]::IsNullOrWhiteSpace($env:BLOOD_WASM_LD)) {
        $env:BLOOD_WASM_LD = "C:/Program Files/LLVM/bin/wasm-ld.exe"
    }
}

function Atomic-SwapExe {
    param([string]$TmpPath, [string]$DestPath)
    if (Test-Path $DestPath) {
        $OldPath = "$DestPath.prev"
        if (Test-Path $OldPath) { Remove-Item $OldPath -Force -ErrorAction SilentlyContinue }
        if (Test-Path $OldPath) { $OldPath = "$DestPath.prev.$(Get-Date -Format 'yyyyMMddHHmmss')" }
        Move-Item $DestPath $OldPath -Force
        Remove-Item $OldPath -Force -ErrorAction SilentlyContinue
    }
    Move-Item $TmpPath $DestPath -Force
}

function Set-PeGuiSubsystem {
    param([string]$ExePath)
    $bytes = [System.IO.File]::ReadAllBytes($ExePath)
    $peOff = [BitConverter]::ToInt32($bytes, 0x3C)
    if ($bytes[$peOff] -ne 0x50 -or $bytes[$peOff + 1] -ne 0x45 -or $bytes[$peOff + 2] -ne 0 -or $bytes[$peOff + 3] -ne 0) {
        throw "Invalid PE header in $ExePath"
    }
    $optOff = $peOff + 24
    $magic = [BitConverter]::ToUInt16($bytes, $optOff)
    if ($magic -ne 0x020B -and $magic -ne 0x010B) {
        throw "Unexpected PE OptionalHeader magic 0x$($magic.ToString('X')) in $ExePath"
    }
    $subsysOff = $optOff + 68
    $curSubsys = [BitConverter]::ToUInt16($bytes, $subsysOff)
    if ($curSubsys -ne 3 -and $curSubsys -ne 2) {
        throw "Unexpected PE Subsystem $curSubsys in $ExePath"
    }
    # Flip IMAGE_SUBSYSTEM_WINDOWS_CUI (3) -> IMAGE_SUBSYSTEM_WINDOWS_GUI (2) and clear CheckSum
    $bytes[$subsysOff] = 2
    $bytes[$subsysOff + 1] = 0
    $chkOff = $optOff + 64
    $bytes[$chkOff] = 0; $bytes[$chkOff + 1] = 0; $bytes[$chkOff + 2] = 0; $bytes[$chkOff + 3] = 0
    [System.IO.File]::WriteAllBytes($ExePath, $bytes)
}

Push-Location $Root
try {
    New-Item -ItemType Directory -Force -Path bin, web | Out-Null

    Write-Host "[1/6] blood check..." -ForegroundColor Cyan
    & $BloodExe check --all-errors
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    if (-not $SkipTests) {
        Write-Host "[2/6] blood test..." -ForegroundColor Cyan
        & $BloodExe test
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }

    Write-Host "[3/6] blood lint..." -ForegroundColor Cyan
    & $BloodExe lint
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[4/6] building native CLI + MCP -> bin/lighter.exe..." -ForegroundColor Cyan
    $env:BLOOD_CPU = "native"
    $TmpCli = "bin/lighter.new.exe"
    if (Test-Path $TmpCli) { Remove-Item $TmpCli -Force }
    & $BloodExe build lighter.cli.main -o $TmpCli
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Atomic-SwapExe -TmpPath $TmpCli -DestPath "bin/lighter.exe"

    Write-Host "[5/6] building zero-console GUI Desktop App -> bin/PixelLighter.exe..." -ForegroundColor Cyan
    $TmpGui = "bin/PixelLighter.new.exe"
    if (Test-Path $TmpGui) { Remove-Item $TmpGui -Force }
    & $BloodExe build lighter.desktop.main -o $TmpGui
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Set-PeGuiSubsystem -ExePath (Resolve-Path $TmpGui).Path
    Atomic-SwapExe -TmpPath $TmpGui -DestPath "bin/PixelLighter.exe"

    if (-not $SkipWasm) {
        Write-Host "[6/6] building WASM module -> web/lighter.wasm..." -ForegroundColor Cyan
        $env:BLOOD_CPU = ""
        & $BloodExe build lighter.web --target wasm32-unknown-unknown --emit cdylib -o web/lighter.wasm
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }

    Get-Item bin\PixelLighter.exe, bin\lighter.exe, web\lighter.wasm -ErrorAction SilentlyContinue | Format-Table Name, Length, LastWriteTime
} finally {
    Pop-Location
}
