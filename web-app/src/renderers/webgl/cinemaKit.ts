import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { withAlpha } from '../../utils/format';

export interface CinemaEnvironmentHandle {
  envMap: THREE.Texture;
  dispose: () => void;
}

export interface CinemaComposerHandle {
  composer: EffectComposer;
  finishPass: ShaderPass;
  bloomPass: UnrealBloomPass;
  resize: (width: number, height: number, dpr: number) => void;
  setTime: (t: number) => void;
  dispose: () => void;
}

export interface NebulaDomeHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setTint: (hex: number) => void;
  tick: (t: number, lerpRate?: number) => void;
  dispose: () => void;
}

export interface BokehStarfieldHandle {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
  dispose: () => void;
}

export interface InfiniteFloorHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setAccent: (hex: number) => void;
  dispose: () => void;
}

export function createCinemaEnvironment(renderer: THREE.WebGLRenderer): CinemaEnvironmentHandle | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const room = new RoomEnvironment();
    const rt = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    return {
      envMap: rt.texture,
      dispose: () => rt.dispose()
    };
  } catch {
    return null;
  }
}

const CINEMATIC_FINISH_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uChroma: { value: 0.0014 },
    uVignette: { value: 0.24 },
    uGrain: { value: 0.015 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uChroma;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 offset = centered * dist * uChroma * 2.2;

      float r = texture2D(tDiffuse, clamp(vUv + offset, 0.0, 1.0)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, clamp(vUv - offset, 0.0, 1.0)).b;
      vec3 col = vec3(r, g, b);

      // Subtle cinema edge vignette
      float vig = smoothstep(0.95, 0.22, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Fine animated film grain
      float n = (hash(vUv * 720.0 + fract(uTime * 0.37)) - 0.5) * uGrain;
      col = max(col + n, 0.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

export function createCinemaComposer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
  dpr: number,
  opts: {
    isPaper: boolean;
    bloomStrength?: number;
    bloomRadius?: number;
    bloomThreshold?: number;
    chroma?: number;
    vignette?: number;
    grain?: number;
  }
): CinemaComposerHandle | null {
  if (opts.isPaper) return null;
  try {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(dpr, 1.5));
    composer.setSize(safeW, safeH);
    composer.addPass(new RenderPass(scene, camera));

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(safeW, safeH),
      opts.bloomStrength ?? 0.30,
      opts.bloomRadius ?? 0.38,
      opts.bloomThreshold ?? 0.78
    );
    composer.addPass(bloomPass);

    const finishPass = new ShaderPass(CINEMATIC_FINISH_SHADER);
    finishPass.uniforms.uChroma.value = opts.chroma ?? 0.0014;
    finishPass.uniforms.uVignette.value = opts.vignette ?? 0.24;
    finishPass.uniforms.uGrain.value = opts.grain ?? 0.015;
    composer.addPass(finishPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    return {
      composer,
      finishPass,
      bloomPass,
      resize: (w: number, h: number, pr: number) => {
        composer.setPixelRatio(Math.min(pr, 1.5));
        composer.setSize(Math.max(1, w), Math.max(1, h));
        bloomPass.setSize(Math.max(1, w), Math.max(1, h));
      },
      setTime: (t: number) => {
        finishPass.uniforms.uTime.value = t;
      },
      dispose: () => {
        composer.dispose();
        bloomPass.dispose();
      }
    };
  } catch {
    return null;
  }
}

const NEBULA_VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Lightweight 4-octave analytic trig FBM + tilted Milky Way band (SwiftShader-safe!) */
const NEBULA_FRAG = `
uniform float uTime;
uniform vec3 uTint;
uniform float uPaper;
varying vec3 vDir;

float trigWave(vec3 p) {
  return sin(p.x) * cos(p.y) + sin(p.y * 1.13 + p.z * 0.87) * 0.5 + cos(p.z * 1.31 - p.x * 0.79) * 0.5;
}

float fbm4(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * trigWave(p);
    p = p * 1.92 + vec3(1.7, -1.2, 0.9);
    a *= 0.48;
  }
  return v * 0.5 + 0.5;
}

void main() {
  vec3 d = normalize(vDir);
  if (uPaper > 0.5) {
    float h = d.y * 0.5 + 0.5;
    float mist = fbm4(d * 2.2 + vec3(uTime * 0.015, 0.0, 0.0));
    vec3 base = mix(vec3(0.955, 0.942, 0.908), vec3(0.985, 0.980, 0.962), h);
    vec3 aura = mix(base, mix(base, uTint, 0.14), smoothstep(0.45, 0.85, mist) * 0.55);
    gl_FragColor = vec4(aura, 1.0);
    return;
  }

  // Tilted galactic band plane
  vec3 bandAxis = normalize(vec3(0.28, 0.92, 0.24));
  float band = exp(-pow(dot(d, bandAxis) * 3.1, 2.0));

  float drift = uTime * 0.032;
  float n1 = fbm4(d * 2.6 + vec3(drift, -drift * 0.4, 0.2));
  float n2 = fbm4(d * 4.4 - vec3(drift * 0.7, drift * 0.3, n1 * 0.9));

  vec3 deepSpace = vec3(0.006, 0.012, 0.038);
  vec3 sapphire = vec3(0.018, 0.048, 0.145);
  vec3 aurora = vec3(0.045, 0.165, 0.275);
  vec3 goldDust = vec3(0.32, 0.19, 0.075);

  vec3 col = mix(deepSpace, sapphire, clamp(n1 * 0.68 + d.y * 0.12, 0.0, 1.0));
  col += band * mix(aurora, uTint * 0.42, n2) * (0.22 + 0.34 * n2);
  col += band * goldDust * smoothstep(0.64, 0.96, n1 * n2) * 0.42;
  col += uTint * smoothstep(0.62, 0.98, n2) * 0.08;

  gl_FragColor = vec4(col, 1.0);
}
`;

export function createNebulaDome(isPaper: boolean, tintHex: number): NebulaDomeHandle {
  const geo = new THREE.SphereGeometry(85, 32, 24);
  const targetTint = new THREE.Color(tintHex);
  const curTint = new THREE.Color(tintHex);
  const material = new THREE.ShaderMaterial({
    vertexShader: NEBULA_VERT,
    fragmentShader: NEBULA_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTint: { value: curTint },
      uPaper: { value: isPaper ? 1.0 : 0.0 }
    }
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return {
    mesh,
    material,
    setTint: (hex: number) => {
      targetTint.setHex(hex);
    },
    tick: (t: number, lerpRate = 0.06) => {
      material.uniforms.uTime.value = t;
      curTint.lerp(targetTint, lerpRate);
    },
    dispose: () => {
      geo.dispose();
      material.dispose();
    }
  };
}

const BOKEH_VERT = `
attribute float aSize;
attribute vec3 aColor;
attribute float aFlare;
attribute float aPhase;
uniform float uTime;
uniform float uPixelRatio;
uniform float uSizeScale;
varying vec3 vColor;
varying float vTwinkle;
varying float vFlare;
void main() {
  vColor = aColor;
  vFlare = aFlare;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vTwinkle = 0.68 + 0.32 * sin(uTime * 1.7 + aPhase);
  float persp = clamp(185.0 / max(-mv.z, 1.2), 1.0, 42.0);
  gl_PointSize = aSize * uPixelRatio * uSizeScale * persp;
  gl_Position = projectionMatrix * mv;
}
`;

const BOKEH_FRAG = `
uniform float uPaper;
varying vec3 vColor;
varying float vTwinkle;
varying float vFlare;
void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float d = length(uv);
  if (d > 0.5) discard;

  // Soft Gaussian bokeh disc + optional subtle 4-point diffraction cross
  float core = exp(-d * d * 24.0);
  float halo = pow(max(1.0 - d * 2.0, 0.0), 2.4) * 0.65;
  float crossSpike = 0.0;
  if (vFlare > 0.5) {
    float sx = exp(-abs(uv.y) * 28.0) * max(1.0 - abs(uv.x) * 2.05, 0.0);
    float sy = exp(-abs(uv.x) * 28.0) * max(1.0 - abs(uv.y) * 2.05, 0.0);
    crossSpike = (sx + sy) * 0.55;
  }

  float alpha = clamp((core + halo + crossSpike) * vTwinkle, 0.0, 1.0);
  if (uPaper > 0.5) {
    gl_FragColor = vec4(vColor, alpha * 0.42);
  } else {
    vec3 col = mix(vColor, vec3(1.0), core * 0.55);
    gl_FragColor = vec4(col * (0.9 + core * 0.8), alpha * 0.92);
  }
}
`;

export function createBokehStarfield(opts: {
  count: number;
  radius: number;
  colors: number[];
  isPaper: boolean;
  dpr: number;
  sizeScale?: number;
  customPositions?: Float32Array;
  customColors?: Float32Array;
  customSizes?: Float32Array;
}): BokehStarfieldHandle {
  const { count, radius, colors, isPaper, dpr, sizeScale = 1.0 } = opts;
  const pos = opts.customPositions ?? new Float32Array(count * 3);
  const col = opts.customColors ?? new Float32Array(count * 3);
  const size = opts.customSizes ?? new Float32Array(count);
  const flare = new Float32Array(count);
  const phase = new Float32Array(count);
  const tmpC = new THREE.Color();

  for (let i = 0; i < count; i++) {
    if (!opts.customPositions) {
      const u = ((i * 0.61803398875) % 1);
      const v = Math.sin(i * 12.9898) * 43758.5453;
      const vf = v - Math.floor(v);
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * vf - 1);
      const r = radius * (0.32 + 0.68 * Math.pow(((i * 0.381966) % 1), 0.55));
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi) * 0.72;
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    if (!opts.customColors) {
      tmpC.setHex(colors[i % colors.length]);
      col[i * 3] = tmpC.r;
      col[i * 3 + 1] = tmpC.g;
      col[i * 3 + 2] = tmpC.b;
    }
    const isBright = i % 9 === 0;
    flare[i] = isBright ? 1.0 : 0.0;
    phase[i] = i * 0.73;
    if (!opts.customSizes) {
      size[i] = isBright ? 0.34 : 0.1 + ((i * 13) % 10) * 0.015;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aFlare', new THREE.BufferAttribute(flare, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: BOKEH_VERT,
    fragmentShader: BOKEH_FRAG,
    transparent: true,
    depthWrite: false,
    blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(dpr, 2) },
      uSizeScale: { value: sizeScale },
      uPaper: { value: isPaper ? 1.0 : 0.0 }
    }
  });

  const points = new THREE.Points(geo, material);
  return {
    points,
    material,
    dispose: () => {
      geo.dispose();
      material.dispose();
    }
  };
}

const FLOOR_VERT = `
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FLOOR_FRAG = `
uniform vec3 uAccent;
uniform vec3 uAxisX;
uniform vec3 uAxisZ;
uniform float uPaper;
varying vec3 vWorld;

float gridLine(vec2 p, float scale, float thickness) {
  vec2 coord = p * scale;
  vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), vec2(0.002));
  return 1.0 - clamp(min(grid.x, grid.y) - thickness, 0.0, 1.0);
}

void main() {
  vec2 p = vWorld.xz;
  float r2 = dot(p, p);
  float fade = exp(-r2 * 0.0085);
  if (fade < 0.01) discard;

  float minor = gridLine(p, 1.0, 0.0);
  float major = gridLine(p, 0.25, 0.25);

  float axX = 1.0 - smoothstep(0.0, max(fwidth(p.y) * 1.8, 0.03), abs(p.y));
  float axZ = 1.0 - smoothstep(0.0, max(fwidth(p.x) * 1.8, 0.03), abs(p.x));

  vec3 baseCol = uPaper > 0.5 ? vec3(0.08, 0.14, 0.28) : uAccent;
  vec3 col = baseCol * (minor * 0.35 + major * 0.72);
  col += uAxisX * axX * 0.95;
  col += uAxisZ * axZ * 0.95;

  float alpha = (minor * (uPaper > 0.5 ? 0.12 : 0.16) + major * (uPaper > 0.5 ? 0.24 : 0.34) + max(axX, axZ) * 0.58) * fade;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, uPaper > 0.5 ? 0.55 : 0.76));
}
`;

export function createInfiniteFloorGrid(isPaper: boolean, accentHex: number): InfiniteFloorHandle {
  const geo = new THREE.PlaneGeometry(46, 46, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    vertexShader: FLOOR_VERT,
    fragmentShader: FLOOR_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uAccent: { value: new THREE.Color(accentHex) },
      uAxisX: { value: new THREE.Color(isPaper ? 0xd9480f : 0xffd180) },
      uAxisZ: { value: new THREE.Color(isPaper ? 0x1d4ed8 : 0x5ce1ff) },
      uPaper: { value: isPaper ? 1.0 : 0.0 }
    }
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = -0.02;
  return {
    mesh,
    material,
    setAccent: (hex: number) => {
      material.uniforms.uAccent.value.setHex(hex);
    },
    dispose: () => {
      geo.dispose();
      material.dispose();
    }
  };
}

/** Sleek chamfered translucent hologram glass tile texture for orbiting 3D digits */
export function makeHologramTileTexture(
  char: string,
  colorHex: string,
  isPaper: boolean,
  fontPx = 104
): THREE.CanvasTexture {
  const size = 192;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const pad = 22;
  const w = size - pad * 2;
  const h = size - pad * 2;
  const r = 24;

  // Translucent chamfered tile body
  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, r);
  const fillG = ctx.createLinearGradient(0, pad, 0, pad + h);
  if (isPaper) {
    fillG.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
    fillG.addColorStop(1, 'rgba(244, 240, 230, 0.88)');
  } else {
    fillG.addColorStop(0, 'rgba(14, 30, 62, 0.88)');
    fillG.addColorStop(1, 'rgba(5, 13, 30, 0.92)');
  }
  ctx.fillStyle = fillG;
  ctx.fill();

  // Top glass specular gleam
  ctx.save();
  ctx.clip();
  const gleam = ctx.createLinearGradient(0, pad, 0, pad + h * 0.42);
  gleam.addColorStop(0, isPaper ? 'rgba(255,255,255,0.75)' : withAlpha(colorHex, 0.24));
  gleam.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gleam;
  ctx.fillRect(pad, pad, w, h * 0.42);
  ctx.restore();

  // Luminous crisp perimeter border
  ctx.strokeStyle = withAlpha(colorHex, isPaper ? 0.78 : 0.86);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, r);
  ctx.stroke();

  // Razor-sharp glyph
  ctx.font = `700 ${fontPx}px "JetBrains Mono", "Manrope", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!isPaper) {
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(3, 8, 20, 0.82)';
    ctx.strokeText(char, size * 0.5, size * 0.52);
  }
  ctx.fillStyle = isPaper ? colorHex : '#F7FAFF';
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = isPaper ? 0 : 12;
  ctx.fillText(char, size * 0.5, size * 0.52);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function makeCrispGlyphTexture(
  char: string,
  colorHex: string,
  fontPx = 112,
  bgGlow = false
): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 192;
  cv.height = 192;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, 192, 192);
  if (bgGlow) {
    const g = ctx.createRadialGradient(96, 96, 6, 96, 96, 78);
    g.addColorStop(0, withAlpha(colorHex, 0.34));
    g.addColorStop(0.55, withAlpha(colorHex, 0.09));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 192, 192);
  }
  ctx.font = `700 ${fontPx}px "JetBrains Mono", "Manrope", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 7;
  ctx.strokeStyle = withAlpha('#040916', bgGlow ? 0.38 : 0.72);
  ctx.strokeText(char, 96, 98);
  ctx.fillStyle = colorHex;
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = bgGlow ? 16 : 8;
  ctx.fillText(char, 96, 98);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
