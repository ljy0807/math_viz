# Reproducibly rebuild the WebAssembly core from the final src C++ sources.
# On Windows, use an Emscripten on PATH or let this wrapper invoke Emscripten in WSL.
[CmdletBinding()]
param(
    [string]$ProjectPath = '',
    [string]$Emxx = ''
)

$ErrorActionPreference = 'Stop'
$root = if ($ProjectPath) { (Resolve-Path -LiteralPath $ProjectPath).Path } else { Split-Path -Parent $PSScriptRoot }
$driver = Join-Path $root 'wasm\build_wasm.py'
if (-not (Test-Path -LiteralPath $driver)) { throw "Build driver missing: $driver" }

$native = if ($Emxx) { $Emxx } elseif ($env:EMXX) { $env:EMXX } else {
    $found = Get-Command em++ -ErrorAction SilentlyContinue
    if ($found) { $found.Source } else { $null }
}
if ($native) {
    & python $driver --emxx $native
    exit $LASTEXITCODE
}

$wsl = Get-Command wsl.exe -ErrorAction SilentlyContinue
if (-not $wsl) { throw 'em++ not found and WSL is unavailable. Install Emscripten 3.1.6 and activate it.' }
$forward = $root -replace '\\', '/'
if ($forward -match '^([A-Za-z]):/(.*)$') {
    $drive = $Matches[1].ToLower()
    $rest = $Matches[2]
    $wslRoot = "/mnt/$drive/$rest"
    # Custom WSL images may not auto-mount secondary Windows drives. Mounting is idempotent.
    & wsl.exe -u root -e bash -lc "mountpoint -q /mnt/$drive || mount -t drvfs ${drive}: /mnt/$drive -o rw,noatime" 2>$null | Out-Null
} else {
    $wslRoot = & wsl.exe wslpath -a -u $root
    if ($LASTEXITCODE -ne 0) { throw "Cannot translate path to WSL: $root" }
}
& wsl.exe -e bash -lc "cd '$wslRoot' && bash wasm/build_wasm.sh"
exit $LASTEXITCODE
