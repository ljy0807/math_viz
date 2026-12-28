# One-shot full build: C++ -> WASM (-O3 SINGLE_FILE) -> Vite singlefile root index.html
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
& python (Join-Path $root 'scripts\build_all.py')
exit $LASTEXITCODE
