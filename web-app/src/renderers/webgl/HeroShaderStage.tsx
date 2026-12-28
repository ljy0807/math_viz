import { useEffect, useRef } from 'react';
import { invokeFields } from '../../engine/wasmClient';
import type { ThemeMode } from '../../types/math';
import { readPalette, withAlpha } from '../../utils/format';

interface HeroShaderStageProps {
  theme: ThemeMode;
}

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_piRatio;
uniform float u_eRatio;
uniform float u_paper;

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  vec2 m = (u_mouse - 0.5) * vec2(u_res.x / max(u_res.y, 1.0), 1.0);

  vec2 p = uv - m * 0.14;
  float r = length(p);
  float a = atan(p.y, p.x);

  // Harmonic interference field modulated by real C++ pi & e constants
  float w1 = sin(p.x * (5.2 * u_piRatio) + u_time * 0.38 + sin(p.y * 3.1 + u_time * 0.22));
  float w2 = cos(p.y * (4.6 * u_eRatio) - u_time * 0.32 + sin(r * 6.5 - u_time * 0.55));
  float w3 = sin(r * 13.0 - u_time * 0.9 + a * 6.0) * exp(-r * 1.45);
  float field = w1 * 0.45 + w2 * 0.45 + w3 * 0.55;

  // Sharp caustic iso-contours (optical harmonic ridges)
  float ridgeA = smoothstep(0.065, 0.0, abs(field - 0.18));
  float ridgeB = smoothstep(0.055, 0.0, abs(field + 0.42));
  float aura = exp(-r * 1.35);
  float waveGlow = exp(-abs(field) * 3.4) * 0.42 * aura;

  // Subtle polar optical ring
  float ring1 = smoothstep(0.012, 0.0, abs(r - 0.52));
  float ring2 = smoothstep(0.010, 0.0, abs(r - 0.78));

  // Mouse-driven refractive ripple
  float md = length(uv - m);
  float mGlow = exp(-md * 3.8) * 0.36;

  if (u_paper > 0.5) {
    vec3 base = vec3(0.961, 0.953, 0.925);
    vec3 amber = vec3(0.851, 0.282, 0.059);
    vec3 cobalt = vec3(0.114, 0.306, 0.847);
    vec3 col = base;
    col = mix(col, amber, ridgeA * 0.16 + mGlow * 0.10 + ring1 * 0.14);
    col = mix(col, cobalt, ridgeB * 0.14 + waveGlow * 0.12 + ring2 * 0.09);
    fragColor = vec4(col, 1.0);
  } else {
    vec3 base = vec3(0.020, 0.027, 0.043);
    vec3 gold = vec3(1.0, 0.690, 0.125);
    vec3 cyan = vec3(0.220, 0.741, 0.973);
    vec3 emerald = vec3(0.204, 0.827, 0.600);
    vec3 col = base;
    col += vec3(0.018, 0.032, 0.058) * aura;
    col += gold * (ridgeA * 0.28 + waveGlow * 0.24 + mGlow * 0.22 + ring1 * 0.20);
    col += cyan * (ridgeB * 0.26 + waveGlow * 0.28 + ring2 * 0.14);
    col += emerald * smoothstep(0.04, 0.0, abs(field - 0.72)) * 0.16 * aura;
    float vig = 1.0 - smoothstep(0.65, 1.55, length(uv));
    col *= (0.72 + 0.28 * vig);
    fragColor = vec4(col, 1.0);
  }
}
`;

/**
 * Full-bleed Act I WebGL2 GLSL optical harmonic caustic backdrop
 * overlaid with a razor-crisp C++-driven inscribed polygon constellation.
 * Falls back gracefully to a glowing Canvas 2D backdrop when WebGL2 is unavailable.
 */
export function HeroShaderStage({ theme }: HeroShaderStageProps) {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef({ x: 0.34, y: 0.5, tx: 0.34, ty: 0.5 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      mouseRef.current.tx = e.clientX / Math.max(1, window.innerWidth);
      mouseRef.current.ty = 1.0 - e.clientY / Math.max(1, window.innerHeight);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isPaper = theme === 'paper';
    const glCanvas = glCanvasRef.current;
    const ovCanvas = overlayCanvasRef.current;
    if (!ovCanvas) return;

    // Query real C++ constants ONCE for harmonic modulation
    const sidesList = [6, 12, 24, 48];
    const piRefs = sidesList.map((n) => invokeFields<{ value: number }>('pi.inscribed', [n], 'src/pi.cpp'));
    const eRef = invokeFields<{ value: number }>('e.series', [16], 'src/e.cpp');
    const piRatio = typeof piRefs[3]?.value === 'number' ? piRefs[3].value / 3.0 : 1.047;
    const eRatio = typeof eRef?.value === 'number' ? eRef.value / 2.5 : 1.087;

    // Try WebGL2 shader first
    let gl: WebGL2RenderingContext | null = null;
    let prog: WebGLProgram | null = null;
    let buf: WebGLBuffer | null = null;
    let uRes: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uMouse: WebGLUniformLocation | null = null;
    let uPi: WebGLUniformLocation | null = null;
    let uE: WebGLUniformLocation | null = null;
    let uPaper: WebGLUniformLocation | null = null;

    if (glCanvas) {
      try {
        gl = glCanvas.getContext('webgl2', { antialias: false, depth: false, alpha: false });
        if (gl) {
          const compile = (type: number, src: string) => {
            const s = gl!.createShader(type)!;
            gl!.shaderSource(s, src);
            gl!.compileShader(s);
            if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) {
              gl!.deleteShader(s);
              return null;
            }
            return s;
          };
          const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
          const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
          if (vs && fs) {
            prog = gl.createProgram()!;
            gl.attachShader(prog, vs);
            gl.attachShader(prog, fs);
            gl.linkProgram(prog);
            if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
              gl.deleteProgram(prog);
              prog = null;
            } else {
              gl.deleteShader(vs);
              gl.deleteShader(fs);
              buf = gl.createBuffer();
              gl.bindBuffer(gl.ARRAY_BUFFER, buf);
              gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
              const loc = gl.getAttribLocation(prog, 'a_pos');
              gl.enableVertexAttribArray(loc);
              gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
              uRes = gl.getUniformLocation(prog, 'u_res');
              uTime = gl.getUniformLocation(prog, 'u_time');
              uMouse = gl.getUniformLocation(prog, 'u_mouse');
              uPi = gl.getUniformLocation(prog, 'u_piRatio');
              uE = gl.getUniformLocation(prog, 'u_eRatio');
              uPaper = gl.getUniformLocation(prog, 'u_paper');
            }
          }
        }
      } catch {
        gl = null;
        prog = null;
      }
    }

    let raf = 0;
    const t0 = performance.now();

    const draw = (now: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const t = reduced ? 0.6 : (now - t0) * 0.001;

      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.06;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.06;

      // 1. WebGL2 Harmonic Field
      if (gl && prog && glCanvas) {
        const glScale = 0.75; // silky fast optical backdrop
        const gw = Math.max(1, Math.round(w * glScale));
        const gh = Math.max(1, Math.round(h * glScale));
        if (glCanvas.width !== gw || glCanvas.height !== gh) {
          glCanvas.width = gw;
          glCanvas.height = gh;
        }
        gl.viewport(0, 0, gw, gh);
        gl.useProgram(prog);
        gl.uniform2f(uRes, gw, gh);
        gl.uniform1f(uTime, t);
        gl.uniform2f(uMouse, mouseRef.current.x, mouseRef.current.y);
        gl.uniform1f(uPi, piRatio);
        gl.uniform1f(uE, eRatio);
        gl.uniform1f(uPaper, isPaper ? 1.0 : 0.0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // 2. Crisp High-DPI Geometric Polygon Constellation Overlay
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (ovCanvas.width !== pw || ovCanvas.height !== ph) {
        ovCanvas.width = pw;
        ovCanvas.height = ph;
      }
      const ctx = ovCanvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const pal = readPalette();
        if (!prog) {
          ctx.fillStyle = pal.bg;
          ctx.fillRect(0, 0, w, h);
        } else {
          ctx.clearRect(0, 0, w, h);
        }

        const cx = (w < 900 ? w * 0.5 : w * 0.36) + (mouseRef.current.x - 0.5) * 28;
        const cy = h * 0.51 + (0.5 - mouseRef.current.y) * 22;
        const maxR = Math.min(w, h) * 0.45;

        // Delicate architectural crosshair hairlines
        ctx.strokeStyle = withAlpha(pal.ink, isPaper ? 0.06 : 0.05);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - maxR * 1.15, cy);
        ctx.lineTo(cx + maxR * 1.15, cy);
        ctx.moveTo(cx, cy - maxR * 1.15);
        ctx.lineTo(cx, cy + maxR * 1.15);
        ctx.stroke();

        sidesList.forEach((sides, idx) => {
          const r = maxR * (0.36 + idx * 0.21);
          const rot = t * (idx % 2 === 0 ? 0.09 : -0.065) + idx * 0.4;
          ctx.save();
          ctx.beginPath();
          for (let i = 0; i <= sides; i++) {
            const ang = rot + (i * Math.PI * 2) / sides;
            const px = cx + Math.cos(ang) * r;
            const py = cy + Math.sin(ang) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          if (idx === 3) {
            ctx.strokeStyle = withAlpha(pal.primary, isPaper ? 0.48 : 0.52);
            ctx.lineWidth = 1.6;
            if (!isPaper) {
              ctx.shadowColor = pal.primary;
              ctx.shadowBlur = 14;
            }
          } else {
            ctx.strokeStyle = withAlpha(pal.curve, isPaper ? 0.26 : 0.20 + idx * 0.05);
            ctx.lineWidth = 1;
          }
          ctx.stroke();

          // Orbiting optical vertices on outer rings
          ctx.shadowBlur = 0;
          if (idx === 0 || idx === 1) {
            for (let i = 0; i < sides; i += idx === 0 ? 1 : 2) {
              const ang = rot + (i * Math.PI * 2) / sides;
              const px = cx + Math.cos(ang) * r;
              const py = cy + Math.sin(ang) * r;
              ctx.fillStyle = withAlpha(idx === 0 ? pal.primary : pal.curve, isPaper ? 0.65 : 0.72);
              ctx.beginPath();
              ctx.arc(px, py, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Real C++ inscribed value readout anchored cleanly clear of the headline
          const val = piRefs[idx]?.value;
          if (typeof val === 'number' && (idx === 1 || idx === 3)) {
            ctx.fillStyle = withAlpha(pal.inkMuted, isPaper ? 0.85 : 0.78);
            ctx.font = '500 10.5px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            const labelY = idx === 1 ? cy - r - 10 : cy + r + 15;
            ctx.fillText(`n=${sides}  π≈${val.toFixed(6)}`, cx, labelY);
            ctx.textAlign = 'left';
          }
          ctx.restore();
        });
      }

      if (!reduced) raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      if (gl && prog) gl.deleteProgram(prog);
      if (gl && buf) gl.deleteBuffer(buf);
    };
  }, [theme]);

  return (
    <div className="pointer-events-none fixed inset-0 h-full w-full overflow-hidden" aria-hidden="true">
      <canvas ref={glCanvasRef} className="absolute inset-0 h-full w-full" />
      <canvas ref={overlayCanvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
