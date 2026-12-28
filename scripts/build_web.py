#!/usr/bin/env python3
"""Compose the completely offline, single-file math_viz observatory.

Inputs are the modular sources in ``web/`` plus the freshly compiled native core
in ``.web-build/generated``. The generated core's SHA-256 and C++ source
fingerprint are checked before their contents are embedded in ``index.html``.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GENERATED = ROOT / ".web-build" / "generated"
DEFAULT_CORE = GENERATED / "math_viz_core.js"
DEFAULT_INFO = GENERATED / "build-info.json"
DEFAULT_OUTPUT = ROOT / "index.html"
CSS_MODULES = ("fonts.css", "core.css", "auth.css", "menu.css", "lab.css", "motion.css")
JS_MODULES = ("config.js", "api.js", "renderer.js", "app.js")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def read_utf8(path: Path) -> str:
    return path.read_text(encoding="utf-8").replace("\r\n", "\n").replace("\r", "\n")


def compose(core_path: Path, info_path: Path, template_path: Path) -> tuple[str, dict]:
    info = json.loads(info_path.read_text(encoding="utf-8"))
    if info.get("format") != "math_viz-structured-json-v2" or info.get("product") != "math_viz":
        raise SystemExit("WASM build metadata has an unexpected format/product")
    source_hash = info.get("sourceHash", "")
    if not re.fullmatch(r"[0-9a-f]{64}", source_hash):
        raise SystemExit("WASM build metadata has no valid C++ source fingerprint")
    core_bytes = core_path.read_bytes()
    if sha256_bytes(core_bytes) != info.get("artifactSha256"):
        raise SystemExit("Generated core does not match build-info.json; rebuild the WASM core first")
    try:
        core_text = core_bytes.decode("utf-8")
    except UnicodeDecodeError as error:
        raise SystemExit(f"Generated core is not UTF-8: {error}") from error
    if "createNativeCore" not in core_text:
        raise SystemExit("Generated core is missing the createNativeCore factory")
    if re.search(r"</script", core_text, flags=re.IGNORECASE):
        raise SystemExit("Generated core contains a script terminator and cannot be inlined safely")

    css_parts = []
    for name in CSS_MODULES:
        path = ROOT / "web" / "styles" / name if name != "fonts.css" else ROOT / "web" / "assets" / name
        part = read_utf8(path)
        if "</style" in part.lower():
            raise SystemExit(f"CSS module {name} contains a style terminator")
        css_parts.append(f"/* ===== {name} ===== */\n{part}")
    js_parts = []
    for name in JS_MODULES:
        part = read_utf8(ROOT / "web" / "src" / name)
        if re.search(r"</script", part, flags=re.IGNORECASE):
            raise SystemExit(f"JS module {name} contains a script terminator")
        js_parts.append(f"/* ===== web/src/{name} ===== */\n{part}")
    app = "(function () {\n'use strict';\n" + "\n".join(js_parts) + "\n})();\n"

    template = read_utf8(template_path)
    placeholders = {
        "__SOURCE_HASH__": source_hash,
        "/*__FONTS__*/": "",
        "/*__STYLES__*/": "\n".join(css_parts),
        "/*__CORE__*/": core_text,
        "/*__APP__*/": app,
    }
    # Replace only the template's placeholders. The core is inserted last so any
    # placeholder-looking text inside it is never interpreted.
    for marker in ("__SOURCE_HASH__", "/*__FONTS__*/", "/*__STYLES__*/", "/*__CORE__*/", "/*__APP__*/"):
        if template.count(marker) != 1:
            raise SystemExit(f"Template must contain exactly one {marker}")
    template = template.replace("__SOURCE_HASH__", placeholders["__SOURCE_HASH__"])
    template = template.replace("/*__FONTS__*/", placeholders["/*__FONTS__*/"])
    template = template.replace("/*__STYLES__*/", placeholders["/*__STYLES__*/"])
    template = template.replace("/*__APP__*/", placeholders["/*__APP__*/"])
    template = template.replace("/*__CORE__*/", placeholders["/*__CORE__*/"])
    if template.count("<script>") != 2 or "<script src=" in template or re.search(r"<(?:link|script)[^>]+(?:href|src)=[\"']https?:", template):
        raise SystemExit("Composed HTML is not a self-contained two-script document")
    if not template.endswith("\n"):
        template += "\n"
    result = {
        "format": "math_viz-single-file-web-v1",
        "sourceHash": source_hash,
        "toolchain": info.get("toolchain"),
        "coreSha256": info.get("artifactSha256"),
        "coreBytes": len(core_bytes),
        "htmlBytes": len(template.encode("utf-8")),
        "htmlSha256": sha256_bytes(template.encode("utf-8")),
        "output": "index.html",
        "jsModules": list(JS_MODULES),
        "cssModules": list(CSS_MODULES),
    }
    return template, result


def atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temporary = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(handle, "wb") as stream:
            stream.write(data)
        os.replace(temporary, path)
    except BaseException:
        try:
            os.unlink(temporary)
        except OSError:
            pass
        raise


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--core", type=Path, default=DEFAULT_CORE)
    parser.add_argument("--build-info", type=Path, default=DEFAULT_INFO)
    parser.add_argument("--template", type=Path, default=ROOT / "web" / "index.template.html")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--no-write-info", action="store_true", help="Do not emit generated web build metadata")
    args = parser.parse_args(argv)
    html, result = compose(args.core.resolve(), args.build_info.resolve(), args.template.resolve())
    atomic_write(args.output.resolve(), html.encode("utf-8"))
    if not args.no_write_info:
        metadata = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
        atomic_write(GENERATED / "web-build-info.json", metadata.encode("utf-8"))
        if args.output.resolve() == DEFAULT_OUTPUT:
            atomic_write(GENERATED / "math_viz_app.js", ("(function () {\n'use strict';\n" + "\n".join(
                f"/* ===== web/src/{name} ===== */\n" + read_utf8(ROOT / "web" / "src" / name) for name in JS_MODULES
            ) + "\n})();\n").encode("utf-8"))
    print(f"Built {args.output} — {result['htmlBytes']:,} bytes, source {result['sourceHash'][:12]}…, html {result['htmlSha256'][:12]}…")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
