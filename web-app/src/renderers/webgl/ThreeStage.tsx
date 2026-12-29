import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type {
  BigBatchResponse,
  BigIntStep,
  EBatchResponse,
  LinearBatchResponse,
  MatrixBatchResponse,
  PaletteColors
} from '../../types/math';
import { clamp, formatNum, withAlpha } from '../../utils/format';

export type ThreeMode = 'linear3d' | 'matrix3d' | 'e3d' | 'high3d';

interface ThreeStageProps {
  mode: ThreeMode;
  linearData?: LinearBatchResponse;
  matrixData?: MatrixBatchResponse;
  eData?: EBatchResponse;
  eActiveIndex?: number;
  highData?: { response: BigBatchResponse; steps: BigIntStep[]; expression: string };
  highActiveIndex?: number;
  morphT: number;
  palette: PaletteColors;
  canvasRefOut?: (canvas: HTMLCanvasElement | null) => void;
}

const PLANE_VERT = `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPosW = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const PLANE_FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uPaper;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float edgeDist = max(abs(p.x), abs(p.y));
  float border = smoothstep(0.955, 0.995, edgeDist);
  vec2 gCell = abs(fract(vUv * 10.0 - 0.5) - 0.5);
  float gLine = max(smoothstep(0.032, 0.004, gCell.x), smoothstep(0.032, 0.004, gCell.y));
  vec3 viewDir = normalize(cameraPosition - vPosW);
  float ndv = abs(dot(normalize(vNormalW), viewDir));
  float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.1);
  float centerGlow = exp(-dot(p, p) * 2.2) * 0.18;
  float alpha = uOpacity * (0.52 + 0.44 * fresnel + centerGlow) + gLine * 0.14 + border * 0.56;
  alpha = clamp(alpha, 0.0, uPaper > 0.5 ? 0.52 : 0.54);
  vec3 col = uColor * (0.68 + 0.32 * fresnel + border * 0.45);
  gl_FragColor = vec4(col, alpha);
}
`;

function makeGlyphTexture(char: string, colorHex: string, fontPx = 92, bgGlow = true): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 160;
  cv.height = 160;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, 160, 160);
  if (bgGlow) {
    const g = ctx.createRadialGradient(80, 80, 6, 80, 80, 68);
    g.addColorStop(0, withAlpha(colorHex, 0.28));
    g.addColorStop(0.55, withAlpha(colorHex, 0.07));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 160, 160);
  }
  ctx.font = `700 ${fontPx}px "JetBrains Mono", "Manrope", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = withAlpha('#040916', bgGlow ? 0.35 : 0.72);
  ctx.strokeText(char, 80, 82);
  ctx.fillStyle = colorHex;
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = bgGlow ? 14 : 6;
  ctx.fillText(char, 80, 82);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  return tex;
}

const DIGIT_COLORS_DARK = [
  '#8FCBFF', '#5CE1FF', '#5EF2C4', '#FFD180', '#FF9AC4',
  '#B69CFF', '#7EE0FF', '#FFE099', '#75F7B8', '#FFA3B8'
];
const DIGIT_COLORS_LIGHT = [
  '#1D4ED8', '#0284C7', '#0D9488', '#D9480F', '#BE123C',
  '#4338CA', '#0369A1', '#B45309', '#0F766E', '#9F1239'
];

/**
 * Persistent 60fps HDR Cinema Three.js Engine (with UnrealBloomPass):
 * - linear3d: Dichroic Fresnel glass planes + gyroscopic emerald intersection beacon
 * - matrix3d: Deformed crystal lattice + determinant parallelepiped + 500 morphing tracers
 * - e3d:      Solar factorial supernova core 'e' radiating 3D golden light spokes + photons
 * - high3d:   Blazing '∞' core reactor orbited by concentric 3D rings of real C++ decimal digits
 */
export function ThreeStage({
  mode,
  linearData,
  matrixData,
  eData,
  eActiveIndex = 0,
  highData,
  highActiveIndex = 0,
  morphT,
  palette,
  canvasRefOut
}: ThreeStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fallbackRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const orbit = useRef({
    yaw: mode === 'e3d' || mode === 'high3d' ? 0.15 : 0.78,
    pitch: mode === 'e3d' || mode === 'high3d' ? 0.24 : 0.42,
    dist: mode === 'high3d' ? 11.2 : mode === 'e3d' ? 9.8 : 11.8,
    targetYaw: mode === 'e3d' || mode === 'high3d' ? 0.15 : 0.78,
    targetPitch: mode === 'e3d' || mode === 'high3d' ? 0.24 : 0.42,
    targetDist: mode === 'high3d' ? 11.2 : mode === 'e3d' ? 9.8 : 11.8,
    dragging: false,
    lastX: 0,
    lastY: 0,
    autoOrbit: true
  });

  const linearRef = useRef(linearData);
  const matrixRef = useRef(matrixData);
  const eRef = useRef(eData);
  const eIdxRef = useRef(eActiveIndex);
  const highRef = useRef(highData);
  const morphRef = useRef(morphT);
  const paletteRef = useRef(palette);
  linearRef.current = linearData;
  matrixRef.current = matrixData;
  eRef.current = eData;
  eIdxRef.current = eActiveIndex;
  highRef.current = highData;
  morphRef.current = morphT;
  paletteRef.current = palette;

  useEffect(() => {
    orbit.current.targetYaw = mode === 'e3d' || mode === 'high3d' ? 0.15 : 0.78;
    orbit.current.targetPitch = mode === 'e3d' || mode === 'high3d' ? 0.24 : 0.42;
    orbit.current.targetDist = mode === 'high3d' ? 11.2 : mode === 'e3d' ? 9.8 : 11.8;
    orbit.current.autoOrbit = true;
  }, [mode]);

  useEffect(() => {
    if (webglFailed || !containerRef.current) return;
    const container = containerRef.current;
    const pal = paletteRef.current;
    const isPaper = pal.isPaper;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const w0 = container.clientWidth || 800;
    const h0 = container.clientHeight || 600;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w0, h0);
    renderer.setClearColor(new THREE.Color(isPaper ? '#F6F3EA' : '#040916'), 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isPaper ? 1.0 : 0.96;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.cursor = 'grab';
    container.innerHTML = '';
    container.appendChild(canvas);
    canvasRefOut?.(canvas);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(isPaper ? 0xf6f3ea : 0x040916, isPaper ? 0.015 : 0.026);
    const camera = new THREE.PerspectiveCamera(42, w0 / Math.max(1, h0), 0.1, 200);

    // Subtle selective HDR bloom on supernova / matrix modes (zero blowout on glass planes & digits!)
    let composer: EffectComposer | null = null;
    if (!isPaper && (mode === 'e3d' || mode === 'matrix3d')) {
      try {
        composer = new EffectComposer(renderer);
        composer.setPixelRatio(Math.min(dpr, 1.5));
        composer.setSize(w0, h0);
        composer.addPass(new RenderPass(scene, camera));
        const bloom = new UnrealBloomPass(
          new THREE.Vector2(w0, h0),
          mode === 'e3d' ? 0.28 : 0.22,
          0.32,
          0.74
        );
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
      } catch {
        composer = null;
      }
    }

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(d: T): T => {
      disposables.push(d);
      return d;
    };

    // Deep-space ambient star dust across ALL 4 modes
    const starCount = mode === 'linear3d' || mode === 'matrix3d' ? 520 : 620;
    const sPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      sPos[i * 3] = Math.sin(i * 12.9898) * 16;
      sPos[i * 3 + 1] = ((i * 7.13) % 16) - 8;
      sPos[i * 3 + 2] = Math.cos(i * 78.233) * 16;
    }
    const sGeo = track(new THREE.BufferGeometry());
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const stars = new THREE.Points(
      sGeo,
      track(
        new THREE.PointsMaterial({
          color: new THREE.Color(isPaper ? '#1D4ED8' : '#A9D6FF'),
          size: 0.085,
          transparent: true,
          opacity: isPaper ? 0.16 : 0.45,
          depthWrite: false
        })
      )
    );
    scene.add(stars);

    const lookTarget = new THREE.Vector3(0, 0, 0);
    const curLook = new THREE.Vector3(0, 0, 0);

    // ---- Shared Floor Reference Grid (spatial modes only) ----
    if (mode === 'linear3d' || mode === 'matrix3d') {
      const grid = new THREE.GridHelper(16, 16, new THREE.Color(pal.gridMajor), new THREE.Color(pal.gridMinor));
      grid.position.y = -0.02;
      scene.add(grid);
      scene.add(new THREE.AxesHelper(7));
    }

    // ---- MODE 1: linear3d ----
    const planeMeshes: THREE.Mesh[] = [];
    const lineMeshes: THREE.Line[] = [];
    const beaconGroup = new THREE.Group();
    const dropLineGeom = track(new THREE.BufferGeometry());
    const dropLine = new THREE.Line(
      dropLineGeom,
      track(new THREE.LineDashedMaterial({ color: new THREE.Color(pal.ok), dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.72 }))
    );
    let beaconRingA: THREE.Mesh | null = null;
    let beaconRingB: THREE.Mesh | null = null;
    let beaconHalo: THREE.Mesh | null = null;

    if (mode === 'linear3d') {
      const planeColors = [pal.primary, pal.curve, pal.race];
      const pGeo = track(new THREE.PlaneGeometry(7.8, 7.8, 1, 1));
      for (let i = 0; i < 3; i++) {
        const mat = track(
          new THREE.ShaderMaterial({
            vertexShader: PLANE_VERT,
            fragmentShader: PLANE_FRAG,
            uniforms: {
              uColor: { value: new THREE.Color(planeColors[i]) },
              uOpacity: { value: isPaper ? 0.18 : 0.19 },
              uPaper: { value: isPaper ? 1.0 : 0.0 }
            },
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        const mesh = new THREE.Mesh(pGeo, mat);
        scene.add(mesh);
        planeMeshes.push(mesh);
      }
      for (let i = 0; i < 3; i++) {
        const lg = track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]));
        const ln = new THREE.Line(lg, track(new THREE.LineBasicMaterial({ color: isPaper ? 0x1e293b : 0xffffff, transparent: true, opacity: isPaper ? 0.45 : 0.85 })));
        scene.add(ln);
        lineMeshes.push(ln);
      }
      const core = new THREE.Mesh(track(new THREE.SphereGeometry(0.2, 28, 28)), track(new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.ok) })));
      beaconHalo = new THREE.Mesh(track(new THREE.SphereGeometry(0.48, 24, 24)), track(new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.ok), transparent: true, opacity: isPaper ? 0.16 : 0.28, depthWrite: false })));
      beaconRingA = new THREE.Mesh(track(new THREE.TorusGeometry(0.66, 0.025, 14, 64)), track(new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.ok), transparent: true, opacity: 0.9 })));
      beaconRingB = new THREE.Mesh(track(new THREE.TorusGeometry(0.92, 0.014, 10, 64)), track(new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.primary), transparent: true, opacity: 0.65 })));
      beaconGroup.add(core, beaconHalo, beaconRingA, beaconRingB);
      scene.add(beaconGroup, dropLine);
    }

    // ---- MODE 2: matrix3d ----
    const curMat = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    let cubeEdges: THREE.LineSegments | null = null;
    let cubeFill: THREE.Mesh | null = null;
    let latticeLines: THREE.LineSegments | null = null;
    let morphCloud: THREE.Points | null = null;
    const cloudBase: Float32Array = new Float32Array(480 * 3);
    const basisShafts: THREE.ArrowHelper[] = [];
    const cubeCornerIdx = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
    const edgePairs = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    const faceIdx = [0,1,2,0,2,3,4,6,5,4,7,6,0,4,5,0,5,1,2,6,7,2,7,3,0,3,7,0,7,4,1,5,6,1,6,2];

    if (mode === 'matrix3d') {
      const ceGeo = track(new THREE.BufferGeometry());
      ceGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edgePairs.length * 2 * 3), 3));
      cubeEdges = new THREE.LineSegments(ceGeo, track(new THREE.LineBasicMaterial({ color: new THREE.Color(pal.primary) })));
      scene.add(cubeEdges);

      const cfGeo = track(new THREE.BufferGeometry());
      cfGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(faceIdx.length * 3), 3));
      cubeFill = new THREE.Mesh(cfGeo, track(new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.primary), transparent: true, opacity: isPaper ? 0.14 : 0.22, side: THREE.DoubleSide, depthWrite: false })));
      scene.add(cubeFill);

      const latGeo = track(new THREE.BufferGeometry());
      latGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 9 * 2 * 3), 3));
      latticeLines = new THREE.LineSegments(latGeo, track(new THREE.LineBasicMaterial({ color: new THREE.Color(pal.curve), transparent: true, opacity: isPaper ? 0.28 : 0.36 })));
      scene.add(latticeLines);

      const cPos = new Float32Array(480 * 3);
      for (let i = 0; i < 480; i++) {
        const bx = ((i * 19.3) % 200) / 100 - 1;
        const by = ((i * 37.7) % 200) / 100 - 1;
        const bz = ((i * 53.1) % 200) / 100 - 1;
        cloudBase[i * 3] = bx; cloudBase[i * 3 + 1] = by; cloudBase[i * 3 + 2] = bz;
      }
      const mcGeo = track(new THREE.BufferGeometry());
      mcGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
      morphCloud = new THREE.Points(mcGeo, track(new THREE.PointsMaterial({ color: new THREE.Color(pal.ok), size: 0.08, transparent: true, opacity: isPaper ? 0.45 : 0.72, depthWrite: false })));
      scene.add(morphCloud);

      [pal.primary, pal.ok, pal.race].forEach((col) => {
        const arr = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, new THREE.Color(col).getHex(), 0.28, 0.15);
        basisShafts.push(arr);
        scene.add(arr);
      });
    }

    // ---- MODE 3: e3d (Factorial Supernova Bloom) ----
    const eGroup = new THREE.Group();
    const eSpokes: { line: THREE.Line; tip: THREE.Mesh; dir: THREE.Vector3; targetLen: number }[] = [];
    const ePhotons: { mesh: THREE.Mesh; spokeIdx: number; phase: number; speed: number }[] = [];
    if (mode === 'e3d') {
      scene.add(eGroup);
      // Central luminous Fresnel solar core for 'e' (volumetric gradient instead of flat disc)
      const sunCoreMat = track(new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        uniforms: {
          uInner: { value: new THREE.Color(isPaper ? 0xe8590c : 0xe3a43e) },
          uMid: { value: new THREE.Color(isPaper ? 0xd9480f : 0x8f5616) },
          uRim: { value: new THREE.Color(isPaper ? 0xffa94d : 0xffdf9a) }
        },
        vertexShader: `
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * normal);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform vec3 uInner;
          uniform vec3 uMid;
          uniform vec3 uRim;
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            float ndv = clamp(dot(vN, vV), 0.0, 1.0);
            float fresnel = pow(1.0 - ndv, 2.4);
            vec3 col = mix(uMid, uInner, pow(ndv, 1.4));
            col = mix(col, uRim, fresnel * 0.85);
            gl_FragColor = vec4(col, 0.94);
          }
        `
      }));
      const sunCore = new THREE.Mesh(track(new THREE.SphereGeometry(0.62, 40, 40)), sunCoreMat);
      const sunRim = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.84, 32, 32)),
        track(new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending,
          side: THREE.BackSide,
          uniforms: {
            uGlow: { value: new THREE.Color(isPaper ? 0xd9480f : 0xffcf7a) },
            uPower: { value: isPaper ? 0.18 : 0.34 }
          },
          vertexShader: `
            varying vec3 vN;
            varying vec3 vV;
            void main() {
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vN = normalize(normalMatrix * normal);
              vV = normalize(-mv.xyz);
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            uniform vec3 uGlow;
            uniform float uPower;
            varying vec3 vN;
            varying vec3 vV;
            void main() {
              float rim = pow(clamp(1.0 - abs(dot(vN, vV)), 0.0, 1.0), 2.8);
              gl_FragColor = vec4(uGlow, rim * uPower);
            }
          `
        }))
      );
      const eSprite = new THREE.Sprite(
        track(new THREE.SpriteMaterial({ map: track(makeGlyphTexture('e', isPaper ? '#FFFFFF' : '#FFF8E5', 108, false)), transparent: true, depthTest: false }))
      );
      eSprite.scale.set(1.08, 1.08, 1);
      eSprite.renderOrder = 10;
      eGroup.add(sunCore, sunRim, eSprite);

      const halo1 = new THREE.Mesh(track(new THREE.TorusGeometry(1.18, 0.018, 12, 96)), track(new THREE.MeshBasicMaterial({ color: isPaper ? 0xd9480f : 0xffd180, transparent: true, opacity: 0.55 })));
      const halo2 = new THREE.Mesh(track(new THREE.TorusGeometry(1.52, 0.012, 10, 96)), track(new THREE.MeshBasicMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff, transparent: true, opacity: 0.36 })));
      halo2.rotation.set(0.8, 0.3, 0);
      eGroup.add(halo1, halo2);

      // Build 20 spoke slots (dynamically scaled by real C++ term = 1/k!)
      const tipGeo = track(new THREE.SphereGeometry(0.11, 16, 16));
      const photonGeo = track(new THREE.SphereGeometry(0.05, 10, 10));
      const photonMat = track(new THREE.MeshBasicMaterial({ color: isPaper ? 0x1d4ed8 : 0xffffff }));
      for (let k = 0; k < 20; k++) {
        const phi = Math.PI * 2 * (k / 20);
        const zTilt = Math.sin(k * 2.39996) * 0.42; // Golden-angle 3D depth flare
        const dir = new THREE.Vector3(Math.cos(phi), Math.sin(phi), zTilt).normalize();
        const col = k % 3 === 0 ? (isPaper ? 0xd9480f : 0xffd180) : k % 3 === 1 ? (isPaper ? 0xbe123c : 0xff9ac4) : (isPaper ? 0x1d4ed8 : 0x5ce1ff);
        const lg = track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), dir.clone().multiplyScalar(0.1)]));
        const ln = new THREE.Line(lg, track(new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.86 })));
        const tip = new THREE.Mesh(tipGeo, track(new THREE.MeshBasicMaterial({ color: col })));
        eGroup.add(ln, tip);
        eSpokes.push({ line: ln, tip, dir, targetLen: 0.5 });

        for (let p = 0; p < 2; p++) {
          const pm = new THREE.Mesh(photonGeo, photonMat);
          eGroup.add(pm);
          ePhotons.push({ mesh: pm, spokeIdx: k, phase: p * 0.5 + k * 0.13, speed: 0.55 + (k % 5) * 0.08 });
        }
      }
    }

    // ---- MODE 4: high3d (Infinite Digit Galaxy around '∞' Core) ----
    const highGroup = new THREE.Group();
    const digitOrbitGroup = new THREE.Group();
    let lastDigitString = '';
    const digitTextures: THREE.CanvasTexture[] = [];
    const digitSprites: { sprite: THREE.Sprite; angle: number; r: number; speed: number; yOff: number; ringIdx: number }[] = [];
    const highRingA = new THREE.Mesh(
      track(new THREE.TorusGeometry(2.05, 0.014, 12, 120)),
      track(new THREE.MeshBasicMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff, transparent: true, opacity: isPaper ? 0.28 : 0.42 }))
    );
    const highRingB = new THREE.Mesh(
      track(new THREE.TorusGeometry(3.25, 0.012, 12, 120)),
      track(new THREE.MeshBasicMaterial({ color: isPaper ? 0xd9480f : 0xffd180, transparent: true, opacity: isPaper ? 0.25 : 0.36 }))
    );
    const highRingC = new THREE.Mesh(
      track(new THREE.TorusGeometry(4.45, 0.01, 10, 120)),
      track(new THREE.MeshBasicMaterial({ color: isPaper ? 0xbe123c : 0xff9ac4, transparent: true, opacity: isPaper ? 0.2 : 0.28 }))
    );

    if (mode === 'high3d') {
      scene.add(highGroup);
      const infTex = track(makeGlyphTexture('∞', isPaper ? '#D9480F' : '#FFE8B6', 112, !isPaper));
      const infSprite = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: infTex, transparent: true, depthTest: false })));
      infSprite.scale.set(2.35, 2.35, 1);
      highGroup.add(infSprite, highRingA, highRingB, highRingC, digitOrbitGroup);
      highRingB.rotation.x = 0.22;
      highRingC.rotation.y = 0.18;

      const dCols = isPaper ? DIGIT_COLORS_LIGHT : DIGIT_COLORS_DARK;
      for (let d = 0; d <= 9; d++) {
        digitTextures.push(track(makeGlyphTexture(String(d), dCols[d], 108, false)));
      }
      digitTextures.push(track(makeGlyphTexture('−', isPaper ? '#DC2626' : '#FF8FB8', 108, false)));
    }

    const rebuildHighDigits = (raw: string) => {
      digitSprites.forEach((ds) => {
        (ds.sprite.material as THREE.SpriteMaterial).dispose();
        digitOrbitGroup.remove(ds.sprite);
      });
      digitSprites.length = 0;
      const chars = raw.slice(0, 120).split('');
      const rings = 3;
      chars.forEach((ch, i) => {
        const ringIdx = i % rings;
        const idxInRing = Math.floor(i / rings);
        const totalInRing = Math.max(1, Math.ceil((chars.length - ringIdx) / rings));
        const texIdx = ch === '-' ? 10 : clamp(parseInt(ch, 10) || 0, 0, 9);
        const mat = new THREE.SpriteMaterial({ map: digitTextures[texIdx], transparent: true, depthWrite: false, opacity: 0.94 });
        const sp = new THREE.Sprite(mat);
        const size = ringIdx === 0 ? 0.62 : ringIdx === 1 ? 0.52 : 0.44;
        sp.scale.set(size, size, 1);
        const r = ringIdx === 0 ? 2.05 : ringIdx === 1 ? 3.25 : 4.45;
        const angle = (idxInRing / totalInRing) * Math.PI * 2;
        const yOff = Math.sin(angle * 2 + ringIdx) * (0.28 + ringIdx * 0.24);
        digitOrbitGroup.add(sp);
        digitSprites.push({ sprite: sp, angle, r, speed: (ringIdx % 2 === 0 ? 1 : -1) * (0.14 - ringIdx * 0.028), yOff, ringIdx });
      });
    };

    const tmpNormal = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const zAxis = new THREE.Vector3(0, 0, 1);
    const tmpSol = new THREE.Vector3();
    const tmpDir = new THREE.Vector3();
    const tmpP1 = new THREE.Vector3();
    const tmpP2 = new THREE.Vector3();
    const origin = new THREE.Vector3();

    let raf = 0;
    const t0 = performance.now();

    const tick = (now: number) => {
      const t = reduced ? 0.8 : (now - t0) * 0.001;
      const p = paletteRef.current;

      if (!reduced && orbit.current.autoOrbit && !orbit.current.dragging) {
        orbit.current.targetYaw += mode === 'e3d' || mode === 'high3d' ? 0.0014 : 0.0022;
      }

      orbit.current.yaw += (orbit.current.targetYaw - orbit.current.yaw) * 0.12;
      orbit.current.pitch += (orbit.current.targetPitch - orbit.current.pitch) * 0.12;
      orbit.current.dist += (orbit.current.targetDist - orbit.current.dist) * 0.12;

      stars.rotation.y = reduced ? 0 : t * 0.018;

      if (mode === 'linear3d') {
        const ld = linearRef.current;
        if (ld && ld.planes.length === 3) {
          tmpSol.set(ld.x[0], ld.x[1], ld.x[2]);
          lookTarget.copy(tmpSol).multiplyScalar(0.55);
          ld.planes.forEach((pl, i) => {
            tmpNormal.set(pl.nx, pl.ny, pl.nz).normalize();
            tmpQuat.setFromUnitVectors(zAxis, tmpNormal);
            planeMeshes[i].quaternion.slerp(tmpQuat, 0.15);
            planeMeshes[i].position.lerp(tmpSol, 0.15);
            planeMeshes[i].visible = true;
          });
          ld.lines.forEach((ln, i) => {
            if (!ln.valid || i >= lineMeshes.length) {
              if (lineMeshes[i]) lineMeshes[i].visible = false;
              return;
            }
            lineMeshes[i].visible = true;
            tmpDir.set(ln.dx, ln.dy, ln.dz).normalize();
            tmpP1.copy(beaconGroup.position).addScaledVector(tmpDir, -4.8);
            tmpP2.copy(beaconGroup.position).addScaledVector(tmpDir, 4.8);
            const attr = lineMeshes[i].geometry.getAttribute('position') as THREE.BufferAttribute;
            attr.setXYZ(0, tmpP1.x, tmpP1.y, tmpP1.z);
            attr.setXYZ(1, tmpP2.x, tmpP2.y, tmpP2.z);
            attr.needsUpdate = true;
          });
          beaconGroup.position.lerp(tmpSol, 0.16);
          if (beaconRingA) {
            beaconRingA.rotation.x = Math.PI * 0.5 + Math.sin(t * 0.9) * 0.35;
            beaconRingA.rotation.z = t * 1.1;
          }
          if (beaconRingB) {
            beaconRingB.rotation.y = t * 0.8;
            beaconRingB.rotation.x = 0.6;
          }
          if (beaconHalo) beaconHalo.scale.setScalar(reduced ? 1 : 0.92 + Math.sin(t * 2.8) * 0.22);
          dropLineGeom.setFromPoints([beaconGroup.position.clone(), new THREE.Vector3(beaconGroup.position.x, -0.02, beaconGroup.position.z)]);
          dropLine.computeLineDistances();
        }
      } else if (mode === 'matrix3d') {
        const md = matrixRef.current;
        const mVals = md && md.rows === 3 && md.cols === 3 ? md.values.map(Number) : [1,0,0,0,1,0,0,0,1];
        const mt = clamp(morphRef.current, 0, 1);
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 3; j++) {
            const idx = i * 3 + j;
            const raw = Number.isFinite(mVals[idx]) ? mVals[idx] : (i === j ? 1 : 0);
            const target = (i === j ? 1 : 0) + (raw - (i === j ? 1 : 0)) * mt;
            curMat[idx] += (target - curMat[idx]) * 0.14;
          }
        }
        const ap = (x: number, y: number, z: number): [number, number, number] => [
          curMat[0] * x + curMat[1] * y + curMat[2] * z,
          curMat[3] * x + curMat[4] * y + curMat[5] * z,
          curMat[6] * x + curMat[7] * y + curMat[8] * z
        ];
        const corners = cubeCornerIdx.map(([x, y, z]) => ap(x, y, z));
        if (cubeEdges) {
          const attr = cubeEdges.geometry.getAttribute('position') as THREE.BufferAttribute;
          edgePairs.forEach(([a, b], k) => {
            attr.setXYZ(k * 2, corners[a][0], corners[a][1], corners[a][2]);
            attr.setXYZ(k * 2 + 1, corners[b][0], corners[b][1], corners[b][2]);
          });
          attr.needsUpdate = true;
        }
        if (cubeFill) {
          const attr = cubeFill.geometry.getAttribute('position') as THREE.BufferAttribute;
          faceIdx.forEach((ci, k) => attr.setXYZ(k, corners[ci][0], corners[ci][1], corners[ci][2]));
          attr.needsUpdate = true;
          const detVal = md?.hasDeterminant && md.determinant !== null ? md.determinant : 1;
          const fillCol = detVal < 0 ? p.race : Math.abs(detVal) < 1e-8 ? p.curve : p.primary;
          (cubeFill.material as THREE.MeshBasicMaterial).color.set(fillCol);
          if (cubeEdges) (cubeEdges.material as THREE.LineBasicMaterial).color.set(fillCol);
        }
        if (latticeLines) {
          const attr = latticeLines.geometry.getAttribute('position') as THREE.BufferAttribute;
          let k = 0;
          for (let u = -1; u <= 1; u++) {
            for (let v = -1; v <= 1; v++) {
              const a1 = ap(-1,u,v), b1 = ap(1,u,v); attr.setXYZ(k++, a1[0],a1[1],a1[2]); attr.setXYZ(k++, b1[0],b1[1],b1[2]);
              const a2 = ap(u,-1,v), b2 = ap(u,1,v); attr.setXYZ(k++, a2[0],a2[1],a2[2]); attr.setXYZ(k++, b2[0],b2[1],b2[2]);
              const a3 = ap(u,v,-1), b3 = ap(u,v,1); attr.setXYZ(k++, a3[0],a3[1],a3[2]); attr.setXYZ(k++, b3[0],b3[1],b3[2]);
            }
          }
          attr.needsUpdate = true;
        }
        if (morphCloud) {
          const attr = morphCloud.geometry.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < 480; i++) {
            const pt = ap(cloudBase[i * 3], cloudBase[i * 3 + 1], cloudBase[i * 3 + 2]);
            attr.setXYZ(i, pt[0], pt[1], pt[2]);
          }
          attr.needsUpdate = true;
        }
        [ap(1,0,0), ap(0,1,0), ap(0,0,1)].forEach((v, i) => {
          const vec = new THREE.Vector3(v[0], v[1], v[2]);
          const len = vec.length();
          basisShafts[i].visible = len > 1e-4;
          if (len > 1e-4) {
            basisShafts[i].position.copy(origin);
            basisShafts[i].setDirection(vec.clone().normalize());
            basisShafts[i].setLength(len, Math.min(0.3, len * 0.28), 0.15);
          }
        });
        lookTarget.set(0.45, 0.45, 0.45);
      } else if (mode === 'e3d') {
        const ed = eRef.current;
        const frames = ed?.frames ?? [];
        const activeCount = Math.min(eIdxRef.current + 1, frames.length);
        eGroup.rotation.z = reduced ? 0 : t * 0.08;
        eSpokes.forEach((sp, k) => {
          const visible = k < activeCount;
          sp.line.visible = visible;
          sp.tip.visible = visible;
          if (!visible) return;
          const term = frames[k].term;
          const logMag = clamp(1.4 + Math.log10(Math.max(term, 1e-19)) * -0.14, 1.3, 4.3);
          sp.targetLen += (logMag - sp.targetLen) * 0.12;
          const end = sp.dir.clone().multiplyScalar(sp.targetLen);
          const attr = sp.line.geometry.getAttribute('position') as THREE.BufferAttribute;
          attr.setXYZ(1, end.x, end.y, end.z);
          attr.needsUpdate = true;
          sp.tip.position.copy(end);
          const tipScale = k === activeCount - 1 ? 1.55 : clamp(1.3 - k * 0.04, 0.55, 1.25);
          sp.tip.scale.setScalar(tipScale);
        });
        ePhotons.forEach((ph) => {
          const sp = eSpokes[ph.spokeIdx];
          ph.mesh.visible = sp.line.visible;
          if (!ph.mesh.visible) return;
          const u = (t * ph.speed + ph.phase) % 1.0;
          ph.mesh.position.copy(sp.dir).multiplyScalar(0.75 + u * (sp.targetLen - 0.75));
        });
        lookTarget.set(0, 0, 0);
      } else if (mode === 'high3d') {
        const val = highRef.current?.response?.value ?? '0';
        if (val !== lastDigitString) {
          lastDigitString = val;
          rebuildHighDigits(val);
        }
        highRingA.rotation.z = t * 0.12;
        highRingB.rotation.z = -t * 0.08;
        highRingC.rotation.z = t * 0.06;
        digitSprites.forEach((ds) => {
          const a = ds.angle + (reduced ? 0 : t * ds.speed);
          const x = Math.cos(a) * ds.r;
          const z = Math.sin(a) * ds.r * 0.42;
          const y = Math.sin(a) * ds.r * 0.88 + ds.yOff * Math.cos(t * 0.4);
          ds.sprite.position.set(x, y, z);
        });
        lookTarget.set(0, 0, 0);
      }

      curLook.lerp(lookTarget, 0.1);
      const { yaw, pitch, dist } = orbit.current;
      camera.position.set(
        curLook.x + dist * Math.cos(pitch) * Math.sin(yaw),
        curLook.y + dist * Math.sin(pitch),
        curLook.z + dist * Math.cos(pitch) * Math.cos(yaw)
      );
      camera.lookAt(curLook);

      if (composer) composer.render();
      else renderer.render(scene, camera);

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    const onResize = () => {
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const onPointerDown = (e: PointerEvent) => {
      orbit.current.dragging = true;
      orbit.current.autoOrbit = false;
      orbit.current.lastX = e.clientX;
      orbit.current.lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!orbit.current.dragging) return;
      const dx = e.clientX - orbit.current.lastX;
      const dy = e.clientY - orbit.current.lastY;
      orbit.current.lastX = e.clientX;
      orbit.current.lastY = e.clientY;
      orbit.current.targetYaw -= dx * 0.008;
      orbit.current.targetPitch = clamp(orbit.current.targetPitch + dy * 0.008, -1.35, 1.35);
    };
    const onPointerUp = () => {
      orbit.current.dragging = false;
      canvas.style.cursor = 'grab';
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.current.targetDist = clamp(orbit.current.targetDist * (e.deltaY > 0 ? 1.09 : 0.92), 3.6, 38);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      digitSprites.forEach((ds) => (ds.sprite.material as THREE.SpriteMaterial).dispose());
      disposables.forEach((d) => d.dispose());
      if (composer) composer.dispose();
      renderer.dispose();
    };
  }, [webglFailed, mode, palette.isPaper, canvasRefOut]);

  // Crisp 2D fallback if WebGL is unavailable
  useEffect(() => {
    if (!webglFailed || !fallbackRef.current) return;
    const cv = fallbackRef.current;
    canvasRefOut?.(cv);
    const draw = () => {
      const w = cv.clientWidth || 800;
      const h = cv.clientHeight || 600;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = palette.bgCanvas;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = palette.primary;
      ctx.font = '700 24px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(mode === 'high3d' ? `∞ · ${highData?.response?.digits ?? 0} 位` : mode === 'e3d' ? 'e · 3D 降级视图' : '3D 投影视图', w * 0.5, h * 0.5);
    };
    draw();
  }, [webglFailed, mode, palette, highData, canvasRefOut]);

  const activeStep = highData?.steps?.[Math.min(highActiveIndex, (highData?.steps?.length ?? 1) - 1)];

  return (
    <div className="relative h-full w-full">
      {!webglFailed ? (
        <div ref={containerRef} className="h-full w-full" />
      ) : (
        <canvas ref={fallbackRef} className="block h-full w-full" />
      )}
      <div className="pointer-events-none absolute left-5 top-5 flex flex-col gap-1">
        <span className="mono-num text-[11.5px] font-medium text-[var(--signal-primary)]">
          {mode === 'linear3d' && linearData
            ? `3D 菲涅尔方程平面 · x* = (${linearData.x.map((v) => formatNum(v, 5)).join(', ')})`
            : mode === 'matrix3d'
              ? `3D 晶格线性变换 I → M (t=${morphT.toFixed(2)})`
              : mode === 'e3d' && eData
                ? `FACTORIAL SUPERNOVA · 前 ${Math.min(eActiveIndex + 1, eData.frames.length)}/${eData.frames.length} 阶`
                : `ARBITRARY-PRECISION GALAXY · ${highData?.response?.digits ?? 0} 位无损十进制数`}
        </span>
        <span className="text-[11px] text-[var(--ink-muted)]">
          {webglFailed ? '2D 投影降级' : '拖拽 360° 自由环绕 · 滚轮缩放 · 右侧输入实时重塑三维结构'}
        </span>
        {mode === 'high3d' && activeStep && (
          <div className="hud-panel mt-2 max-w-[380px] rounded-xl px-3 py-2 text-[11px]">
            <div className="mono-num text-[var(--signal-primary)]">
              Shunting-Yard 规约 #{activeStep.step}/{highData?.response?.totalSteps ?? 1} · [{activeStep.op}]
            </div>
            <div className="mono-num mt-0.5 truncate text-[var(--ink-2)]">
              {activeStep.result.length > 36 ? activeStep.result.slice(0, 34) + '…' : activeStep.result}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
