#!/usr/bin/env python3
"""One-shot full build pipeline: C++ -> WASM (-O3 SINGLE_FILE) -> Vite singlefile HTML.

Note: On Removable exFAT drives (which lack symlink support and have high small-file
overhead), web-app node_modules are staged inside the OS temp directory (NTFS) while
all authored source stays cleanly in e:\\math\\web-app.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB_APP = ROOT / "web-app"
DEPS_DIR = Path(tempfile.gettempdir()) / "math-viz-web-deps"


def run(cmd: list[str], cwd: Path = ROOT, shell: bool = False) -> None:
    print(f"> {' '.join(cmd)}", flush=True)
    result = subprocess.run(cmd, cwd=cwd, shell=shell)
    if result.returncode != 0:
        raise SystemExit(f"Command failed with exit code {result.returncode}: {' '.join(cmd)}")


def sync_web_sources(target: Path) -> None:
    target.mkdir(parents=True, exist_ok=True)
    for name in ("package.json", "tsconfig.json", "index.html", "vite.config.ts"):
        src = WEB_APP / name
        if src.is_file():
            shutil.copy2(src, target / name)
    src_dir = WEB_APP / "src"
    dst_dir = target / "src"
    if dst_dir.exists():
        shutil.rmtree(dst_dir)
    shutil.copytree(src_dir, dst_dir)


def ensure_deps_and_build() -> None:
    # Copy package.json into DEPS_DIR and install via pnpm if lock/manifest changed or node_modules missing
    DEPS_DIR.mkdir(parents=True, exist_ok=True)
    manifest_src = WEB_APP / "package.json"
    manifest_dst = DEPS_DIR / "package.json"
    manifest_changed = (
        not manifest_dst.exists()
        or manifest_dst.read_bytes() != manifest_src.read_bytes()
        or not (DEPS_DIR / "node_modules" / "vite").exists()
    )
    sync_web_sources(DEPS_DIR)

    # Patch vite.config.ts repo root in temp stage so it points back to e:\math
    repo_root_escaped = str(ROOT).replace("\\", "\\\\")
    vc = (DEPS_DIR / "vite.config.ts").read_text(encoding="utf-8")
    vc = vc.replace("const REPO_ROOT = path.resolve(__dirname, '..');", f"const REPO_ROOT = '{repo_root_escaped}';")
    (DEPS_DIR / "vite.config.ts").write_text(vc, encoding="utf-8")

    pnpm_exe = shutil.which("pnpm") or "pnpm"
    (DEPS_DIR / "pnpm-workspace.yaml").write_text("allowBuilds:\n  esbuild: true\n", encoding="utf-8")
    if manifest_changed:
        run([pnpm_exe, "install", "--prefer-offline", "--config.manage-package-manager-versions=false"], cwd=DEPS_DIR)

    run([pnpm_exe, "run", "build"], cwd=DEPS_DIR)


def main() -> int:
    skip_wasm = os.environ.get("MATH_VIZ_SKIP_WASM") == "1"
    if not skip_wasm:
        run(["pwsh", "-NoProfile", "-File", "wasm/build_wasm.ps1"])
    ensure_deps_and_build()

    html_path = ROOT / "index.html"
    data = html_path.read_bytes()
    text = data.decode("utf-8")
    if re.search(r"<script[^>]+src=", text, re.IGNORECASE):
        raise SystemExit("FAIL: external <script src> detected in index.html")
    if re.search(r"<link[^>]+href=[\"']https?:", text, re.IGNORECASE):
        raise SystemExit("FAIL: external http(s) <link> detected in index.html")
    if re.search(r"new\s+Worker\(\s*['\"]\./", text):
        raise SystemExit("FAIL: relative Worker path detected in index.html")
    digest = hashlib.sha256(data).hexdigest()
    info = json.loads((ROOT / ".web-build" / "generated" / "web-build-info.json").read_text(encoding="utf-8"))
    print(json.dumps({
        "status": "OK",
        "output": str(html_path),
        "bytes": len(data),
        "mb": round(len(data) / (1024 * 1024), 3),
        "htmlSha256": digest,
        "sourceHash": info.get("sourceHash"),
        "toolchain": info.get("toolchain"),
    }, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
