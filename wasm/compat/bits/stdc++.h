// Compatibility umbrella header for compiling the original GCC-oriented
// math_Viz sources with Emscripten's libc++ sysroot.
// This file contains NO project algorithms or math; it only forwards the
// standard-library headers that GCC's <bits/stdc++.h> would expose.
#ifndef MATHVIZ_WASM_STDCXX_COMPAT_H
#define MATHVIZ_WASM_STDCXX_COMPAT_H

#include <algorithm>
#include <array>
#include <cassert>
#include <cctype>
#include <cerrno>
#include <cfloat>
#include <climits>
#include <cmath>
#include <cstdarg>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <deque>
#include <exception>
#include <functional>
#include <iomanip>
#include <ios>
#include <iostream>
#include <iterator>
#include <limits>
#include <list>
#include <map>
#include <memory>
#include <numeric>
#include <utility>
#include <queue>
#include <set>
#include <sstream>
#include <stack>
#include <stdexcept>
#include <string>
#include <tuple>
#include <type_traits>
#include <unordered_map>
#include <vector>

#endif
