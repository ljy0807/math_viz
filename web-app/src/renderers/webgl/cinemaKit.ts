import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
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

export interface MirrorFloorHandle {
  group: THREE.Group;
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
    uVignette: { value: 0.28 },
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
      vec2 offset = centered * dist * uChroma * 2.1;

      float r = texture2D(tDiffuse, clamp(vUv + offset, 0.0, 1.0)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, clamp(vUv - offset, 0.0, 1.0)).b;
      vec3 col = vec3(r, g, b);

      float vig = smoothstep(0.95, 0.2, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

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
      opts.bloomStrength ?? 0.36,
      opts.bloomRadius ?? 0.42,
      opts.bloomThreshold ?? 0.72
    );
    composer.addPass(bloomPass);

    const finishPass = new ShaderPass(CINEMATIC_FINISH_SHADER);
    finishPass.uniforms.uChroma.value = opts.chroma ?? 0.0014;
    finishPass.uniforms.uVignette.value = opts.vignette ?? 0.28;
    finishPass.uniforms.uGrain.value = opts.grain ?? 0.014;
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

/** Velvet Abyssal Obsidian Nebula Dome (#02040a depth so HDR gold/cyan/emerald explode!) */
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
    vec3 base = mix(vec3(0.945, 0.932, 0.896), vec3(0.985, 0.980, 0.962), h);
    vec3 aura = mix(base, mix(base, uTint, 0.11), smoothstep(0.45, 0.88, mist) * 0.5);
    gl_FragColor = vec4(aura, 1.0);
    return;
  }

  vec3 bandAxis = normalize(vec3(0.28, 0.92, 0.24));
  float band = exp(-pow(dot(d, bandAxis) * 4.2, 2.0));

  float drift = uTime * 0.025;
  float n1 = fbm4(d * 2.5 + vec3(drift, -drift * 0.4, 0.2));
  float n2 = fbm4(d * 4.2 - vec3(drift * 0.65, drift * 0.25, n1 * 0.9));

  vec3 deepSpace = vec3(0.004, 0.007, 0.022);
  vec3 sapphire = vec3(0.012, 0.028, 0.088);
  vec3 aurora = vec3(0.032, 0.105, 0.19);
  vec3 goldDust = vec3(0.26, 0.145, 0.048);

  vec3 col = mix(deepSpace, sapphire, clamp(n1 * 0.58 + max(d.y, 0.0) * 0.08, 0.0, 1.0));
  col += band * mix(aurora, uTint * 0.24, n2) * (0.20 + 0.34 * n2);
  col += band * goldDust * smoothstep(0.68, 0.97, n1 * n2) * 0.38;
  col += uTint * smoothstep(0.72, 0.99, n2) * 0.055;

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

  float core = exp(-d * d * 26.0);
  float halo = pow(max(1.0 - d * 2.0, 0.0), 2.5) * 0.62;
  float crossSpike = 0.0;
  if (vFlare > 0.5) {
    float sx = exp(-abs(uv.y) * 30.0) * max(1.0 - abs(uv.x) * 2.05, 0.0);
    float sy = exp(-abs(uv.x) * 30.0) * max(1.0 - abs(uv.y) * 2.05, 0.0);
    crossSpike = (sx + sy) * 0.58;
  }

  float alpha = clamp((core + halo + crossSpike) * vTwinkle, 0.0, 1.0);
  if (uPaper > 0.5) {
    gl_FragColor = vec4(vColor, alpha * 0.38);
  } else {
    vec3 col = mix(vColor, vec3(1.0), core * 0.55);
    gl_FragColor = vec4(col * (0.9 + core * 0.85), alpha * 0.94);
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
      const u = (i * 0.61803398875) % 1;
      const v = Math.sin(i * 12.9898) * 43758.5453;
      const vf = v - Math.floor(v);
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * vf - 1);
      const r = radius * (0.34 + 0.66 * Math.pow((i * 0.381966) % 1, 0.55));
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
      size[i] = isBright ? 0.32 : 0.09 + ((i * 13) % 10) * 0.015;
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
  float fade = exp(-r2 * 0.011);
  if (fade < 0.01) discard;

  float minor = gridLine(p, 1.0, 0.0);
  float major = gridLine(p, 0.25, 0.25);

  float axX = 1.0 - smoothstep(0.0, max(fwidth(p.y) * 1.8, 0.03), abs(p.y));
  float axZ = 1.0 - smoothstep(0.0, max(fwidth(p.x) * 1.8, 0.03), abs(p.x));

  vec3 baseCol = uPaper > 0.5 ? vec3(0.10, 0.16, 0.30) : uAccent;
  vec3 col = baseCol * (minor * 0.32 + major * 0.72);
  col += uAxisX * axX * 0.9;
  col += uAxisZ * axZ * 0.9;

  float alpha = (minor * (uPaper > 0.5 ? 0.09 : 0.11) + major * (uPaper > 0.5 ? 0.18 : 0.24) + max(axX, axZ) * 0.48) * fade;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, uPaper > 0.5 ? 0.45 : 0.62));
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
  mesh.position.y = -0.018;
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

/** Real-Time Obsidian Mirror Floor (Reflector.js + Seamless Horizon Tint Veil + Analytic Grid) */
export function createObsidianMirrorFloor(isPaper: boolean, accentHex: number): MirrorFloorHandle {
  const group = new THREE.Group();
  const mirrorGeo = new THREE.CircleGeometry(24, 64);
  let reflector: Reflector | null = null;

  try {
    reflector = new Reflector(mirrorGeo, {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: isPaper ? 0xdfd8ca : 0x3b4d70
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = -0.04;
    group.add(reflector);
  } catch {
    reflector = null;
  }

  // Seamless radial tint veil fading glossy center mirror into pure abyssal velvet at the horizon
  const veilGeo = new THREE.CircleGeometry(24.2, 64);
  const veilMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uBase: { value: new THREE.Color(isPaper ? 0xf6f3ea : 0x02050d) },
      uCenterAlpha: { value: isPaper ? 0.68 : 0.44 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uBase;
      uniform float uCenterAlpha;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        float a = mix(uCenterAlpha, 1.0, smoothstep(0.16, 0.88, r));
        gl_FragColor = vec4(uBase, a);
      }
    `
  });
  const veil = new THREE.Mesh(veilGeo, veilMat);
  veil.rotation.x = -Math.PI / 2;
  veil.position.y = -0.03;
  group.add(veil);

  const grid = createInfiniteFloorGrid(isPaper, accentHex);
  group.add(grid.mesh);

  return {
    group,
    setAccent: (hex: number) => grid.setAccent(hex),
    dispose: () => {
      if (reflector) {
        reflector.dispose();
        group.remove(reflector);
      }
      mirrorGeo.dispose();
      veilGeo.dispose();
      veilMat.dispose();
      grid.dispose();
    }
  };
}

/** Custom GLSL Iridescent Fresnel Crystal Glass Material (zero dull cardboard boxes!) */
export function createCrystalGlassMaterial(
  colorHex: number,
  isPaper: boolean,
  rimHex = 0xfff0c8
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uRim: { value: new THREE.Color(rimHex) },
      uTime: { value: 0 },
      uPaper: { value: isPaper ? 1.0 : 0.0 }
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uRim;
      uniform float uTime;
      uniform float uPaper;
      varying vec3 vN;
      varying vec3 vV;
      varying vec2 vUv;
      void main() {
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float fresnel = pow(clamp(1.0 - ndv, 0.0, 1.0), 1.9);
        float edgeX = smoothstep(0.42, 0.495, abs(vUv.x - 0.5));
        float edgeY = smoothstep(0.42, 0.495, abs(vUv.y - 0.5));
        float edge = max(edgeX, edgeY);
        float sheen = smoothstep(0.88, 1.0, sin((vUv.y - uTime * 0.22) * 8.0)) * 0.14;
        float topGlow = smoothstep(0.75, 1.0, vUv.y) * 0.28;

        if (uPaper > 0.5) {
          vec3 col = mix(uColor * 0.9, uRim, fresnel * 0.45 + edge * 0.35);
          float alpha = clamp(0.24 + fresnel * 0.32 + edge * 0.32, 0.0, 0.72);
          gl_FragColor = vec4(col, alpha);
          return;
        }

        vec3 col = mix(uColor * 0.48, uColor * 1.18, fresnel * 0.65 + topGlow);
        col = mix(col, uRim * 1.35, edge * 0.68 + pow(fresnel, 2.4) * 0.55);
        col += vec3(1.0) * sheen * 0.65;
        float alpha = clamp(0.18 + fresnel * 0.42 + edge * 0.44 + topGlow * 0.25 + sheen, 0.0, 0.78);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

/** Custom GLSL Volumetric Plasma Beam Shader (incandescent core + high-speed energy pulses) */
export function createPlasmaBeamMaterial(
  colorHex: number,
  isPaper: boolean
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uPaper: { value: isPaper ? 1.0 : 0.0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uPaper;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float core = pow(clamp(ndv, 0.0, 1.0), 1.7);
        float pulse = 0.72 + 0.28 * sin(vUv.x * 16.0 - uTime * 3.8);
        float streak = pow(clamp(0.5 + 0.5 * sin(vUv.x * 24.0 - uTime * 5.2), 0.0, 1.0), 4.0);
        if (uPaper > 0.5) {
          gl_FragColor = vec4(mix(uColor, vec3(1.0), core * 0.25), clamp(0.45 + core * 0.45, 0.0, 0.9));
          return;
        }
        vec3 col = mix(uColor, vec3(1.0), core * 0.65 + streak * 0.35);
        gl_FragColor = vec4(col * (0.95 + core * 0.75) * pulse, clamp(0.32 + core * 0.68, 0.0, 1.0));
      }
    `
  });
}

/** Custom GLSL Volumetric Interstellar God-Ray Light Pillar (zero hard cylinder edges!) */
export function createVolumetricGodRayMaterial(
  colorHex: number,
  isPaper: boolean,
  intensity = 0.55
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uIntensity: { value: isPaper ? intensity * 0.42 : intensity }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float softEdge = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 2.3);
        float vFade = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        float rays = 0.7 + 0.3 * sin(vUv.x * 28.0 + uTime * 0.8) * cos(vUv.x * 13.0 - uTime * 0.45);
        float alpha = softEdge * vFade * rays * uIntensity;
        gl_FragColor = vec4(uColor * (0.9 + softEdge * 0.8), clamp(alpha, 0.0, 0.85));
      }
    `
  });
}

/** Refined sleek hologram glass digit shard (thin border, translucent depth, zero bulky keycap feel!) */
export function makeHologramTileTexture(
  char: string,
  colorHex: string,
  isPaper: boolean,
  fontPx = 112
): THREE.CanvasTexture {
  const size = 192;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const pad = 28;
  const w = size - pad * 2;
  const h = size - pad * 2;
  const r = 18;

  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, r);
  const fillG = ctx.createLinearGradient(0, pad, 0, pad + h);
  if (isPaper) {
    fillG.addColorStop(0, 'rgba(255, 255, 255, 0.90)');
    fillG.addColorStop(1, 'rgba(244, 240, 230, 0.78)');
  } else {
    fillG.addColorStop(0, 'rgba(10, 24, 52, 0.68)');
    fillG.addColorStop(1, 'rgba(3, 9, 22, 0.74)');
  }
  ctx.fillStyle = fillG;
  ctx.fill();

  ctx.strokeStyle = withAlpha(colorHex, isPaper ? 0.7 : 0.76);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, r);
  ctx.stroke();

  // Tiny corner optical ticks
  ctx.fillStyle = withAlpha(colorHex, 0.92);
  ctx.fillRect(pad + 10, pad - 1.5, 20, 3);
  ctx.fillRect(size - pad - 30, size - pad - 1.5, 20, 3);

  ctx.font = `700 ${fontPx}px "JetBrains Mono", "Manrope", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isPaper ? colorHex : '#F8FBFF';
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = isPaper ? 0 : 18;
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
