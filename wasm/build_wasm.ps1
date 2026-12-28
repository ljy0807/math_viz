# One-command build: compile the original codemath_lab C++ algorithms/account code plus the thin
# Emscripten glue into a single-file JS module with embedded WebAssembly.
# Requirements: Emscripten on PATH, or the workspace-local .wasm-tools/emsdk.
# Usage: powershell -ExecutionPolicy Bypass -File .\wasm\build_wasm.ps1
[CmdletBinding()]
param(
    [string]$ProjectPath = 'C:\Users\admin\Desktop\codemath_lab',
    [string]$OutFile = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $OutFile) { $OutFile = Join-Path $root '.web-build\generated\mathviz_core.js' }

$compilerCommand = Get-Command em++ -ErrorAction SilentlyContinue
if ($compilerCommand) {
    $emxx = $compilerCommand.Source
} else {
    $local = Join-Path $root '.wasm-tools\emsdk\upstream\emscripten\em++.exe'
    if (Test-Path -LiteralPath $local) { $emxx = $local } else { throw 'em++ not found. Install and activate Emscripten SDK first.' }
}

$required = @('main_menu.cpp','e.cpp','pi.cpp','def_int.cpp','diff.cpp','find_mp.cpp','find_zerop.cpp','matrix.cpp','sol_lin_equ.cpp','sol_qua_equ.cpp','change_base.cpp','high_pre_com.cpp')
foreach ($name in $required) {
    if (-not (Test-Path -LiteralPath (Join-Path $ProjectPath "src\$name"))) { throw "Missing original source: $name" }
}

$glue = Join-Path $PSScriptRoot 'mathviz_glue.cpp'
$compat = Join-Path $PSScriptRoot 'compat'
$include = Join-Path $ProjectPath 'include'
$accounts = Join-Path $ProjectPath 'data\accounts.example.txt'
if (-not (Test-Path -LiteralPath $accounts)) { throw 'Missing original demo account file: data/accounts.example.txt' }
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $OutFile) | Out-Null

# Trace instrumentation: use a generated copy of the ORIGINAL high_pre_com.cpp that only
# prints its original stack events / applyOp results. The project source is never edited.
$highTrace = Join-Path (Split-Path -Parent $OutFile) 'high_pre_com_trace.cpp'
& python (Join-Path $PSScriptRoot 'make_high_precision_trace.py') (Join-Path $ProjectPath 'src\high_pre_com.cpp') $highTrace
if ($LASTEXITCODE -ne 0) { throw 'Could not generate trace-instrumented high-precision source.' }
$tracedDir = Join-Path (Split-Path -Parent $OutFile) 'traced'
& python (Join-Path $PSScriptRoot 'make_algorithm_trace.py') (Join-Path $ProjectPath 'src') $tracedDir
if ($LASTEXITCODE -ne 0) { throw 'Could not generate trace-instrumented algorithm sources.' }
$sources = $required | ForEach-Object {
    if ($_ -eq 'high_pre_com.cpp') { $highTrace }
    elseif (Test-Path -LiteralPath (Join-Path $tracedDir $_)) { Join-Path $tracedDir $_ }
    else { Join-Path $ProjectPath "src\$_" }
}

$exports = '["_mv_core_info","_mv_login","_mv_register","_mv_pi_leibniz","_mv_pi_circle","_mv_e","_mv_integral","_mv_derivative","_mv_root","_mv_extremum","_mv_eval","_mv_quadratic","_mv_matrix","_mv_change_base","_mv_high_precision","_mv_solve_linear","_mv_last_output","_mv_last_trace","_malloc","_free"]'
$runtime = '["ccall","cwrap","UTF8ToString","HEAPF64","HEAP32","HEAPU8","FS"]'

$arguments = @(
    '-O3', '-std=gnu++17', '-fexceptions', '-fno-rtti',
    "-I$compat", "-I$include", "-I$PSScriptRoot",
    '-sDISABLE_EXCEPTION_CATCHING=0',
    '-sMODULARIZE=1', '-sSINGLE_FILE=1', '-sEXPORT_NAME=createMathVizCore',
    '-sENVIRONMENT=web,worker,node', '-sALLOW_MEMORY_GROWTH=1', '-sFILESYSTEM=1', '-sFORCE_FILESYSTEM=1',
    '--embed-file', "$accounts@data/accounts.txt",
    "-sEXPORTED_FUNCTIONS=$exports", "-sEXPORTED_RUNTIME_METHODS=$runtime",
    $glue
) + $sources + @('-o', $OutFile)

Write-Host "Emscripten: $emxx"
Write-Host "Original C++ sources: $($sources.Count) files from $ProjectPath"
& $emxx @arguments
if ($LASTEXITCODE -ne 0) { throw "WASM compilation failed, em++ exit=$LASTEXITCODE" }
Write-Host "WASM core built: $OutFile ($((Get-Item -LiteralPath $OutFile).Length) bytes)"
