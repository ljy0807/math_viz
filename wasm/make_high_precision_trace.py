"""Create a build-time trace-instrumented copy of the ORIGINAL high_pre_com.cpp.

No arithmetic, precedence rule, bracket matching or stack algorithm is rewritten here.
We only insert stdout trace statements around the original stack pushes/pops and
applyOp() calls. Emscripten compiles this generated copy in place of the original
translation unit; the original project file is never modified.
"""
from pathlib import Path
import sys

source = Path(sys.argv[1])
output = Path(sys.argv[2])
text = source.read_text(encoding="utf-8")

helper = r'''

// ——— Trace instrumentation added only to the generated build copy ———
static string _mv_trace_number(const big_int& value)
{
    ostringstream output;
    big_int_print(output, value);
    return output.str();
}

static string _mv_trace_values(const stack<big_int>& original)
{
    stack<big_int> copy = original;
    vector<string> items;
    while (!copy.empty()) { items.push_back(_mv_trace_number(copy.top())); copy.pop(); }
    reverse(items.begin(), items.end());
    string result;
    for (size_t i = 0; i < items.size(); ++i) { if (i) result += "|"; result += items[i]; }
    return result;
}

static string _mv_trace_chars(const stack<char>& original)
{
    stack<char> copy = original;
    string result;
    while (!copy.empty()) { result.insert(result.begin(), copy.top()); copy.pop(); }
    return result;
}

static void _mv_trace(const char* kind, const string& detail,
                      const stack<big_int>& values, const stack<char>& ops,
                      const stack<char>& brackets)
{
    cout << "@@TRACE@@" << kind << '\t' << detail << '\t'
         << _mv_trace_values(values) << '\t' << _mv_trace_chars(ops) << '\t'
         << _mv_trace_chars(brackets) << '\n';
}

static void _mv_trace_apply(const big_int& left, const big_int& right, char op,
                            stack<big_int>& values, const stack<char>& ops,
                            const stack<char>& brackets)
{
    big_int result = applyOp(left, right, op);
    values.push(result);
    string detail(1, op);
    detail += "\t" + _mv_trace_number(left) + "\t" + _mv_trace_number(right)
              + "\t" + _mv_trace_number(result);
    _mv_trace("APPLY", detail, values, ops, brackets);
}

'''

text = text.replace("void evaluateExpression()\n{", helper + "void evaluateExpression()\n{", 1)

def replace_once(old, new):
    global text
    count = text.count(old)
    if count != 1:
        raise SystemExit(f"expected one insertion point, got {count}: {old[:90]!r}")
    text = text.replace(old, new, 1)

# Original value stack push of a parsed integer.
replace_once(
    "                        values.push(number);\n",
    "                        values.push(number);\n"
    "                        _mv_trace(\"NUMBER\", _mv_trace_number(number), values, ops, brackets);\n",
)
# Original push of an opening (, [, {
replace_once(
    "                        ops.push(c);\n                        brackets.push(c);\n",
    "                        ops.push(c);\n                        brackets.push(c);\n"
    "                        _mv_trace(\"PUSH_BRACKET\", string(1, c), values, ops, brackets);\n",
)
# Original validation pop of matching bracket.
replace_once(
    "                        brackets.pop();\n",
    "                        brackets.pop();\n"
    "                        _mv_trace(\"CLOSE_BRACKET\", string(1, c), values, ops, brackets);\n",
)
# Original push of arithmetic operator.
replace_once(
    "                        ops.push(c);\n                    } else {\n",
    "                        ops.push(c);\n"
    "                        _mv_trace(\"PUSH_OP\", string(1, c), values, ops, brackets);\n"
    "                    } else {\n",
)
# Original pop of the opening bracket after its close reductions.
replace_once(
    "                        ops.pop();  // 弹出左括号\n",
    "                        ops.pop();  // 弹出左括号\n"
    "                        _mv_trace(\"POP_BRACKET\", string(1, expected), values, ops, brackets);\n",
)

# All three original applyOp(val1,val2,op) reduction sites.
old_apply = "values.push(applyOp(val1, val2, op));"
if text.count(old_apply) != 3:
    raise SystemExit(f"expected three original applyOp sites, got {text.count(old_apply)}")
text = text.replace(
    old_apply,
    "_mv_trace_apply(val1, val2, op, values, ops, brackets);",
)

output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(text, encoding="utf-8", newline="\n")
print(f"trace-instrumented original high-precision unit: {output} ({output.stat().st_size} bytes)")
