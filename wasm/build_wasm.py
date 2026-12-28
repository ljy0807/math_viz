#!/usr/bin/env python3
"""Reproducible math_viz WebAssembly build driver.

Only src/*.cpp + include/*.h perform business computation. The glue serializes
results and never captures stdout. The pin below is checked before compiling.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PINNED_EMSCRIPTEN = "3.1.6"
BUILD_FORMAT = "math_viz-structured-json-v3"
REQUIRED_SOURCES = [
    "src/main_menu.cpp",
    "src/e.cpp",
    "src/pi.cpp",
    "src/def_int.cpp",
    "src/diff.cpp",
    "src/find_mp.cpp",
    "src/find_zerop.cpp",
    "src/matrix.cpp",
    "src/sol_lin_equ.cpp",
    "src/sol_qua_equ.cpp",
    "src/change_base.cpp",
    "src/high_pre_com.cpp",
    "wasm/math_viz_glue.cpp",
]

FLAGS = [
    "-O3",
    "-std=c++17",
    "-fexceptions",
    "-finput-charset=UTF-8",
    "-fexec-charset=UTF-8",
    "-sMODULARIZE=1",
    "-sEXPORT_NAME=createNativeCore",
    "-sSINGLE_FILE=1",
    "-sALLOW_MEMORY_GROWTH=1",
    "-sFORCE_FILESYSTEM=1",
    "-sENVIRONMENT=web,worker,node",
    "-sEXPORTED_RUNTIME_METHODS=ccall,UTF8ToString,FS,HEAPF64,HEAPU8",
    "-sDISABLE_EXCEPTION_CATCHING=0",
]


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def source_digest() -> str:
    inputs = sorted(
        [*(ROOT / "src").glob("*.cpp"), *(ROOT / "include").glob("*.h"), ROOT / "wasm/math_viz_glue.cpp", ROOT / "data/accounts.example.txt"],
        key=lambda item: item.relative_to(ROOT).as_posix(),
    )
    digest = hashlib.sha256()
    digest.update((BUILD_FORMAT + "\n").encode("ascii"))
    for path in inputs:
        # Hash path, length and exact bytes so a rename or byte-level source change is visible.
        raw = path.read_bytes()
        digest.update(path.relative_to(ROOT).as_posix().encode("utf-8") + b"\0")
        digest.update(str(len(raw)).encode("ascii") + b"\0")
        digest.update(raw)
    return digest.hexdigest()


def resolve_emxx(explicit: str | None) -> str:
    candidate = explicit or os.environ.get("EMXX") or shutil.which("em++")
    if not candidate:
        raise SystemExit("em++ not found. Activate Emscripten or pass --emxx.")
    resolved = shutil.which(candidate) or candidate
    if not Path(resolved).exists():
        raise SystemExit(f"em++ executable not found: {resolved}")
    return resolved


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--emxx", default=None)
    args = parser.parse_args()
    emxx = resolve_emxx(args.emxx)
    missing = [name for name in REQUIRED_SOURCES if not (ROOT / name).is_file()]
    if missing:
        raise SystemExit(f"Missing source files: {missing}")

    version_output = subprocess.run([emxx, "--version"], check=True, capture_output=True, text=True, encoding="utf-8", errors="replace").stdout
    match = re.search(r"(\d+)\.(\d+)\.(\d+)", version_output)
    actual = ".".join(match.groups()) if match else "unknown"
    required = os.environ.get("MATH_VIZ_EMSCRIPTEN_VERSION", PINNED_EMSCRIPTEN)
    if actual != required:
        raise SystemExit(f"Emscripten version mismatch: expected {required}, got {actual}. Pin is in wasm/build_wasm.py.")

    digest = source_digest()
    toolchain = f"emscripten-{actual}"
    output = ROOT / ".web-build" / "generated" / "math_viz_core.js"
    output.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="math-viz-wasm-") as temp_name:
        built = Path(temp_name) / "math_viz_core.js"
        command = [
            emxx,
            *FLAGS,
            "-Iinclude",
            *REQUIRED_SOURCES,
            f'-DMV_SOURCE_HASH="{digest}"',
            f'-DMV_TOOLCHAIN="{toolchain}"',
            "--embed-file",
            "data/accounts.example.txt@/data/accounts.txt",
            "-o",
            str(built),
        ]
        # .web-build is ignored; the temporary directory stays in the host temp filesystem.
        print(f"Building math_viz core with {toolchain}; source {digest[:16]}…", flush=True)
        result = subprocess.run(command, cwd=ROOT)
        if result.returncode != 0:
            raise SystemExit(f"Emscripten compilation failed with exit code {result.returncode}")
        shutil.copyfile(built, output)

    core_sha = sha256_file(output)
    info = {
        "format": BUILD_FORMAT,
        "product": "math_viz",
        "sourceHash": digest,
        "emscriptenVersion": actual,
        "toolchain": toolchain,
        "artifact": ".web-build/generated/math_viz_core.js",
        "artifactBytes": output.stat().st_size,
        "artifactSha256": core_sha,
        "flags": FLAGS,
    }
    (output.parent / "build-info.json").write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(info, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
