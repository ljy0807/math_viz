// Trace-only helper for generated build copies of the original project sources.
// It writes to a separate buffer in the glue and never changes algorithm state.
#pragma once
#include <iomanip>
#include <sstream>
#include <string>

extern "C" void mv_trace_emit(const char* line);

namespace mv_trace {
template <typename... Args>
inline void log(const char* lab, const char* stage, const Args&... args)
{
    std::ostringstream output;
    output << "@@STEP@@" << lab << '\t' << stage << std::setprecision(17);
    const int unused[] = { 0, ((void)(output << '\t' << args), 0)... };
    (void)unused;
    mv_trace_emit(output.str().c_str());
}
}  // namespace mv_trace
