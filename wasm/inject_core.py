"""Replace only the embedded Emscripten core inside the existing single index.html.

Use after editing original C++ and rebuilding the WASM core with build_wasm.ps1.
The interface/CSS/JS of index.html are left intact.
"""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"
CORE = ROOT / ".web-build" / "generated" / "mathviz_core.js"
OPEN = '<script data-core="mathviz-wasm">'


def main() -> None:
    if not CORE.exists():
        raise SystemExit(f"Core artifact not found: {CORE}. Run wasm/build_wasm.ps1 first.")
    html = INDEX.read_text(encoding="utf-8")
    start = html.find(OPEN)
    if start < 0:
        raise SystemExit("Cannot find the embedded C++ core marker in index.html.")
    body_start = start + len(OPEN)
    end = html.find("</script>", body_start)
    if end < 0:
        raise SystemExit("Unterminated embedded core script in index.html.")
    core_js = CORE.read_text(encoding="utf-8").lstrip("\ufeff")
    if "</script" in core_js.lower():
        raise SystemExit("Unexpected closing script tag in Emscripten artifact; refusing unsafe injection.")
    new_html = html[:body_start] + core_js + html[end:]
    if new_html == html:
        print("Embedded core is already identical to the freshly compiled artifact.")
        return
    INDEX.write_text(new_html, encoding="utf-8", newline="\n")
    print(f"Injected compiled C++ core into {INDEX} ({INDEX.stat().st_size:,} bytes).")


if __name__ == "__main__":
    main()
