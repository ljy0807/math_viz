#!/usr/bin/env python3
"""Native C++17 compile + CLI integration smoke test (Python standard library only).

Run: python tests/native.test.py
Respects CXX (default g++). Builds into a temporary directory and never modifies data/.
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SAMPLE = b"MATH2026\nstudent01 202620262026\n"
LOGIN = "1\nstudent01\n202620262026\n"
FLAGS = ["-std=c++17", "-O2", "-Wall", "-Wextra", "-Wpedantic", "-Wconversion", "-Wshadow", "-finput-charset=UTF-8", "-fexec-charset=UTF-8"]


def compile_native(temp: Path) -> Path:
    compiler = os.environ.get("CXX", "g++")
    found = shutil.which(compiler)
    if not found:
        raise RuntimeError(f"C++ compiler not found: {compiler}")
    exe = temp / ("math_viz_native_test.exe" if os.name == "nt" else "math_viz_native_test")
    command = [found, *FLAGS, f"-I{ROOT / 'include'}", *[str(path) for path in sorted((ROOT / "src").glob("*.cpp"))], "-o", str(exe)]
    result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120)
    warnings = [line for line in (result.stdout + "\n" + result.stderr).splitlines() if "warning:" in line]
    if result.returncode != 0 or warnings:
        sys.stderr.write(result.stdout[-4000:] + "\n" + result.stderr[-8000:] + "\n")
        raise AssertionError(f"native build failed (exit {result.returncode}) or produced warnings: {len(warnings)}")
    return exe


def run_cli(exe: Path, temp: Path, name: str, stdin: str, accounts: bytes = SAMPLE, timeout: int = 15) -> tuple[int, str, bytes]:
    cwd = temp / name
    (cwd / "data").mkdir(parents=True, exist_ok=True)
    if accounts is not None:
        (cwd / "data" / "accounts.txt").write_bytes(accounts)
    completed = subprocess.run([str(exe)], cwd=cwd, input=stdin.encode("utf-8"), capture_output=True, timeout=timeout)
    output = completed.stdout.decode("utf-8", "replace") + "\n" + completed.stderr.decode("utf-8", "replace")
    return completed.returncode, output, (cwd / "data" / "accounts.txt").read_bytes()


def main() -> int:
    passed = 0
    with tempfile.TemporaryDirectory(prefix="math-viz-native-") as directory:
        temp = Path(directory)
        exe = compile_native(temp)
        print("native build: strict warnings = 0")

        def case(name: str, expected: list[str], forbidden: list[str], stdin: str, accounts: bytes = SAMPLE, timeout: int = 15) -> bytes:
            nonlocal passed
            code, output, stored = run_cli(exe, temp, name, stdin, accounts, timeout)
            assert code == 0, f"{name}: exit {code}"
            for text in expected:
                assert text in output, f"{name}: missing {text!r} in {output[-1000:]!r}"
            for text in forbidden:
                assert text not in output, f"{name}: unexpected {text!r} in {output[-1000:]!r}"
            passed += 1
            print(f"PASS {name}")
            return stored

        case("e-series-cli", ["e ≈ 2.71828"], ["错误"], LOGIN + "2\n10\n0\n")
        case("big-int-unary-cli", ["计算结果： -6", "计算结果： 3", "计算结果： -3"], ["错误"], LOGIN + "12\n2*-3\n12\n--3\n12\n-(1+2)\n0\n")
        case("big-int-errors-cli", ["计算结果： 8", "错误:"], [], LOGIN + "12\n((1+2)*(3+4)-5)/2\n12\n1/0\n12\n" + "-" * 6000 + "1\n0\n")
        case("integral-domain-cli", ["错误: 被积函数在整个积分区间上没有定义"], ["结果:"], LOGIN + "5\n4\n1 2 1\n5\n5\n-0.1 1 1\n5\n0\n0\n")
        case("integral-overflow-guard-cli", ["结果: 5.18152e+307"], ["错误:"], LOGIN + "5\n6\n708 709 4\n5\n0\n0\n")
        case("derivative-neighborhood-cli", ["错误: 函数在 x 的完整求导邻域内无定义或存在极点"], [], LOGIN + "6\n4\n1.5707963267948966\n1e-6\n6\n0\n0\n")
        case("derivative-cancellation-cli", ["错误: 步长过小"], [], LOGIN + "6\n1\n100000000\n1e-12\n6\n0\n0\n")
        case("extremum-wide-min-cli", ["极值点为：1", "极值值为：0"], ["错误"], LOGIN + "9\n1\n1\n-1e100 1e100\n9\n0\n0\n")
        case("quadratic-normal-format-cli", ["一元二次方程的解x1=2.0000, x2=1.0000"], ["inf", "错误"], LOGIN + "10\n1 -3 2\n0\n")
        case("quadratic-extreme-format-cli", ["一元二次方程的解x1=1e+154, x2=-1e+154"], ["00000000000000000369", "inf"], LOGIN + "10\n1 0 -1e308\n0\n")
        case("quadratic-complex-cli", ["一元二次方程有两个虚根", "x1=1.0000+2.0000i", "x2=1.0000-2.0000i"], ["nan", "错误"], LOGIN + "10\n1 -2 5\n0\n")
        case("matrix-cancellation-and-format-cli", ["矩阵的2次方为:", "1 0", "0 1", "e ≈ 2.71828"], ["错误"], LOGIN + "4\n4\n2 2\n2\n4000000000 3999999999\n-4000000001 -4000000000\n0\n2\n20\n0\n")
        case("radix-extreme-cli", ["转换结果：-8000000000000000"], ["错误"], LOGIN + "11\n-9223372036854775808\n10\n16\n1\n0\n")
        stored = case("registration-canonical-write-cli", ["注册成功!", "登录成功!"], ["错误"], "2\nMATH2026\nnewuser\n123456789012\n1\nnewuser\n123456789012\n0\n")
        assert stored == SAMPLE + b"newuser 123456789012\n", stored
        # BOM + CRLF input is parsed and appended in canonical UTF-8/LF form, retaining the old row.
        stored = case("registration-bom-crlf-cli", ["注册成功!", "登录成功!"], [], "2\nMATH2026\nnewuser\n123456789012\n1\nnewuser\n123456789012\n0\n", b"\xef\xbb\xbfMATH2026\r\nstudent01 202620262026\r\n")
        assert stored == SAMPLE + b"newuser 123456789012\n" and b"\r" not in stored, stored
        code, output, stored = run_cli(exe, temp, "rejected-registration", "2\nWRONG\nbadname\n12345!!!!!!!\n2\nMATH2026\nstudent01\n123456789012\n2\nMATH2026\nnewuser\n12345!!!!!!!\n3\n", SAMPLE)
        assert code == 0 and "class_key错误!" in output and "注册失败：用户名已存在!" in output and "密码不符合要求!" in output and stored == SAMPLE, (code, output[-500:], stored)
        passed += 1
        print("PASS rejected-registration-leaves-bytes-unchanged")
    print(f"native.test.py: {passed} CLI integration scenarios passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
