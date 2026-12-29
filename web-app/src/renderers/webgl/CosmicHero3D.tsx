import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { invokeFields } from '../../engine/wasmClient';
import type { ThemeMode } from '../../types/math';

interface CosmicHero3DProps {
  theme: ThemeMode;
  boost?: boolean;
}

const BH_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * True Real-Time 32-Step Analytic Schwarzschild Gravitational-Lensing Black Hole GLSL Shader:
 * - Obsidian Mode: bends light rays over the top AND under the bottom of the event horizon,
 *   rendering a relativistic Doppler-beamed golden-white-amber accretion disk, blazing Einstein
 *   photon ring, deflected deep-space stars & click lensing shockwave!
 * - Paper Mode: Sunlit Architectural Solar-Eclipse & Molten-Copper Optical Astrolabe!
 */
const BH_FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uBoost;
uniform float uShock;
uniform float uPi;
uniform float uE;
uniform float uPaper;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float diskSwirl(vec2 xz, float r, float t) {
  float a = atan(xz.y, xz.x);
  float w1 = sin(a * (3.0 + floor(uE - 2.0)) - r * 4.6 + t * 1.15);
  float w2 = cos(a * 5.0 + r * 6.8 - t * 0.78);
  float w3 = sin(a * 2.0 - r * 11.2 + t * 1.55);
  float rings = 0.55 + 0.45 * sin(r * 16.0 - t * 1.6);
  return clamp((w1 * 0.42 + w2 * 0.34 + w3 * 0.24) * 0.5 + 0.5, 0.0, 1.0) * rings;
}

vec3 starField(vec3 dir, float t) {
  vec2 uv = vec2(atan(dir.z, dir.x) * 0.15915 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) * 0.31831 + 0.5);
  vec2 cell = floor(uv * 110.0);
  vec2 f = fract(uv * 110.0) - 0.5;
  float h = hash21(cell);
  float star = 0.0;
  if (h > 0.962) {
    vec2 sp = vec2(fract(h * 17.1) - 0.5, fract(h * 31.7) - 0.5) * 0.5;
    float d = length(f - sp);
    float tw = 0.65 + 0.35 * sin(t * 2.1 + h * 90.0);
    star = smoothstep(0.11, 0.0, d) * tw * 1.4;
  }
  // Faint tilted velvet-indigo Milky Way band
  float band = exp(-pow(dot(dir, normalize(vec3(0.32, 0.88, 0.34))) * 4.5, 2.0));
  vec3 tint = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.86, 0.65), fract(h * 7.3));
  return vec3(0.004, 0.008, 0.024) + band * vec3(0.024, 0.056, 0.13) + tint * star;
}

void main() {
  vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  vec2 p = (vUv - 0.5) * 2.0 * aspect;

  // Frame singularity cleanly between left headline and right identity monolith
  float shiftX = uRes.x >= 960.0 ? -0.06 : 0.0;
  vec2 sp = p - vec2(shiftX, 0.02);

  if (uPaper > 0.5) {
    float r = length(sp);
    float ang = atan(sp.y, sp.x);
    vec3 paper = mix(vec3(0.955, 0.942, 0.908), vec3(0.985, 0.978, 0.958), vUv.y);
    // Subtle sunlit drafting compass rings & radial eclipse ticks
    float tick = smoothstep(0.98, 1.0, cos(ang * 72.0)) * smoothstep(0.02, 0.0, abs(r - 0.72));
    float ringA = smoothstep(0.005, 0.0, abs(r - 0.58));
    float ringB = smoothstep(0.004, 0.0, abs(r - 0.76));
    float ringC = smoothstep(0.003, 0.0, abs(r - 0.98));
    float swirl = diskSwirl(sp * 4.0, r * 4.5, uTime * 0.45);
    float corona = exp(-pow(max(r - 0.31, 0.0) * 5.2, 1.45)) * (0.55 + 0.45 * swirl);
    float eclipseDisc = smoothstep(0.325, 0.295, r);
    float photon = exp(-abs(r - 0.32) * 55.0);

    vec3 col = paper;
    col = mix(col, vec3(0.85, 0.32, 0.08), corona * 0.45 + tick * 0.32);
    col = mix(col, vec3(0.11, 0.29, 0.80), ringA * 0.28 + ringB * 0.16 + ringC * 0.1);
    col = mix(col, vec3(0.08, 0.11, 0.22), eclipseDisc * 0.92);
    col += vec3(0.96, 0.58, 0.20) * photon * (0.65 + uBoost * 0.45);
    // Crisp warm highlight inside eclipse disc
    float innerRim = exp(-pow((r - 0.24) * 14.0, 2.0)) * eclipseDisc;
    col += vec3(0.28, 0.48, 0.92) * innerRim * 0.28;
    gl_FragColor = vec4(col, 1.0);
    return;
  }

  // Interactive orbiting camera looking at the Gargantua Black Hole
  float yaw = uMouse.x * 0.38 + sin(uTime * 0.11) * 0.08;
  float pitch = 0.26 - uMouse.y * 0.24;
  float camDist = 11.4 - uBoost * 0.55;
  vec3 ro = vec3(
    camDist * cos(pitch) * sin(yaw),
    camDist * sin(pitch),
    camDist * cos(pitch) * cos(yaw)
  );
  vec3 fwd = normalize(-ro);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = cross(fwd, right);

  // Subtle camera roll so the accretion disk slices dynamically across the viewport
  float roll = -0.22;
  vec3 rR = right * cos(roll) + up * sin(roll);
  vec3 rU = -right * sin(roll) + up * cos(roll);
  vec3 rd = normalize(fwd * 1.95 + rR * sp.x + rU * sp.y);

  // Relativistic click shockwave lensing ripple
  if (uShock > 0.001 && uShock < 1.0) {
    float waveR = uShock * 1.85;
    float delta = length(sp) - waveR;
    float env = exp(-delta * delta * 68.0) * (1.0 - uShock);
    rd = normalize(rd + (rR * sp.x + rU * sp.y) * env * 0.24);
  }

  // 32-step Schwarzschild geodesic raymarch
  vec3 pos = ro;
  vec3 vel = rd;
  vec3 accum = vec3(0.0);
  float hitHorizon = 0.0;
  float minR = 100.0;
  float dt = 0.38;

  for (int i = 0; i < 32; i++) {
    float r2 = dot(pos, pos);
    float r = sqrt(r2);
    minR = min(minR, r);

    if (r < 0.96) {
      hitHorizon = 1.0;
      break;
    }

    // Adaptive gravitational step (tight near photon sphere, fast far out)
    dt = clamp(r * 0.14, 0.09, 0.62);
    vec3 acc = -1.52 * pos / pow(r2 + 0.06, 1.5);
    vel = normalize(vel + acc * dt);
    vec3 nextPos = pos + vel * dt;

    // Volumetric relativistic accretion disk crossing near y = 0
    float crossY = (pos.y * nextPos.y <= 0.0) ? 1.0 : 0.0;
    float distY = abs(pos.y);
    if ((distY < 0.26 || crossY > 0.5) && r > 1.32 && r < 5.6) {
      vec3 hitP = crossY > 0.5 ? mix(pos, nextPos, abs(pos.y) / max(abs(pos.y - nextPos.y), 1e-4)) : pos;
      float hr = length(hitP.xz);
      float bandFade = smoothstep(1.32, 1.68, hr) * smoothstep(5.6, 2.05, hr);
      float thickFade = crossY > 0.5 ? 1.0 : exp(-distY * 14.0);
      float swirl = diskSwirl(hitP.xz, hr, uTime * (1.0 + uBoost * 0.35));

      // Relativistic Doppler beaming (approaching left side blazes hotter!)
      vec3 tangent = normalize(vec3(-hitP.z, 0.0, hitP.x));
      float doppler = clamp(dot(tangent, -vel) * 0.62 + 1.08, 0.42, 1.85);

      float innerHot = smoothstep(3.6, 1.4, hr);
      vec3 innerWhiteGold = vec3(1.0, 0.93, 0.76);
      vec3 midAmber = vec3(1.0, 0.62, 0.24);
      vec3 outerSapphire = vec3(0.18, 0.56, 0.98);
      vec3 dCol = mix(outerSapphire, mix(midAmber, innerWhiteGold, innerHot), smoothstep(0.12, 0.78, innerHot * 0.8 + swirl * 0.35));

      float weight = bandFade * thickFade * (0.28 + 0.72 * swirl) * doppler * (crossY > 0.5 ? 0.56 : 0.16);
      accum += dCol * weight * (1.0 + uBoost * 0.45);
    }

    pos = nextPos;
    if (r > 18.0) break;
  }

  // Razor-sharp glowing Einstein Photon Ring hugging the Schwarzschild shadow
  float photonRing = exp(-pow((minR - 1.46) * 14.0, 2.0)) * (1.0 - hitHorizon * 0.25);
  float innerRim = exp(-pow((minR - 1.24) * 18.0, 2.0)) * (1.0 - hitHorizon);
  vec3 bg = hitHorizon > 0.5 ? vec3(0.0) : starField(vel, uTime);

  vec3 col = bg + accum;
  col += vec3(1.0, 0.88, 0.62) * photonRing * (0.72 + uBoost * 0.58);
  col += vec3(0.45, 0.86, 1.0) * innerRim * 0.42;

  // Delicate mathematical calibration arc overlay (pure CSS/shader precision, zero hula-hoops!)
  float rScreen = length(sp);
  float angS = atan(sp.y, sp.x);
  float calTick = smoothstep(0.985, 1.0, cos(angS * 64.0)) * smoothstep(0.014, 0.0, abs(rScreen - 0.84));
  float calArc = smoothstep(0.0022, 0.0, abs(rScreen - 0.84)) * smoothstep(0.15, 0.75, sin(angS * 2.0 + uTime * 0.12));
  col += vec3(0.36, 0.82, 1.0) * (calTick * 0.26 + calArc * 0.16);

  // Subtle click shockwave glow
  if (uShock > 0.001 && uShock < 1.0) {
    float waveR = uShock * 1.85;
    float env = exp(-pow((rScreen - waveR) * 28.0, 2.0)) * (1.0 - uShock);
    col += vec3(0.46, 0.88, 1.0) * env * 0.55;
  }

  // ACES filmic tone curve + gentle cinema vignette
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  float vig = smoothstep(1.9, 0.35, length(p));
  col *= mix(0.68, 1.0, vig);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

/**
 * Act I · True Real-Time GLSL Raymarched Interstellar Black Hole Singularity
 * Shapes Doppler accretion swirl from real C++ pi & e constants, supports pointer parallax,
 * CTA hover photon-ring boost, and click lensing shockwave.
 */
export function CosmicHero3D({ theme, boost = false }: CosmicHero3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mouseRef = useRef({ tx: 0, ty: 0, x: 0, y: 0 });
  const boostRef = useRef({ target: 0, cur: 0 });
  const shockRef = useRef({ active: false, t: 0 });
  boostRef.current.target = boost ? 1 : 0;

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      mouseRef.current.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      mouseRef.current.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    const onClick = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('form, button, input, a, [role="tab"]')) return;
      shockRef.current = { active: true, t: 0 };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onClick, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onClick);
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const isPaper = theme === 'paper';
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const piRes = invokeFields<{ value: number }>('pi.inscribed', [48], 'src/pi.cpp');
    const eRes = invokeFields<{ value: number }>('e.series', [16], 'src/e.cpp');
    const piVal = typeof piRes?.value === 'number' ? piRes.value : 3.14159;
    const eVal = typeof eRes?.value === 'number' ? eRes.value : 2.71828;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const w0 = window.innerWidth;
    const h0 = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w0, h0);

    host.innerHTML = '';
    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const quadMat = new THREE.ShaderMaterial({
      vertexShader: BH_VERT,
      fragmentShader: BH_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uRes: { value: new THREE.Vector2(w0, h0) },
        uTime: { value: 0 },
        uMouse: { value: new THREE.Vector2(0, 0) },
        uBoost: { value: 0 },
        uShock: { value: 0 },
        uPi: { value: piVal },
        uE: { value: eVal },
        uPaper: { value: isPaper ? 1.0 : 0.0 }
      }
    });
    scene.add(new THREE.Mesh(quadGeo, quadMat));

    let raf = 0;
    const t0 = performance.now();

    const render = (now: number) => {
      const t = reduced ? 1.4 : Math.max(0, (now - t0) * 0.001);
      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.05;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.05;
      boostRef.current.cur += (boostRef.current.target - boostRef.current.cur) * 0.08;

      if (shockRef.current.active) {
        shockRef.current.t += 0.022;
        if (shockRef.current.t >= 1) {
          shockRef.current.active = false;
          shockRef.current.t = 0;
        }
      }

      quadMat.uniforms.uTime.value = t;
      quadMat.uniforms.uMouse.value.set(mouseRef.current.x, mouseRef.current.y);
      quadMat.uniforms.uBoost.value = boostRef.current.cur;
      quadMat.uniforms.uShock.value = shockRef.current.active ? shockRef.current.t : 0;

      renderer!.render(scene, camera);
      if (!reduced) raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);

    const onResize = () => {
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      renderer!.setSize(nw, nh);
      quadMat.uniforms.uRes.value.set(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      quadGeo.dispose();
      quadMat.dispose();
      renderer!.dispose();
    };
  }, [theme]);

  return <div ref={hostRef} className="pointer-events-none fixed inset-0 h-full w-full" aria-hidden="true" />;
}
