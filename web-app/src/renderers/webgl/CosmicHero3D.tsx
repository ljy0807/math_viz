import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { invokeFields } from '../../engine/wasmClient';
import type { ThemeMode } from '../../types/math';

interface CosmicHero3DProps {
  theme: ThemeMode;
}

const STAR_VERT = `
attribute float aSize;
attribute vec3 aColor;
uniform float uTime;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vTwinkle;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vTwinkle = 0.72 + 0.28 * sin(uTime * 1.9 + position.x * 2.1 + position.z * 1.7);
  gl_PointSize = aSize * uPixelRatio * (180.0 / max(-mv.z, 1.0));
  gl_Position = projectionMatrix * mv;
}
`;

const STAR_FRAG = `
varying vec3 vColor;
varying float vTwinkle;
void main() {
  float d = length(gl_PointCoord - vec2(0.5));
  if (d > 0.5) discard;
  float strength = pow(1.0 - d * 2.0, 2.2);
  gl_FragColor = vec4(vColor * (0.9 + 0.5 * strength), strength * vTwinkle);
}
`;

const CORE_VERT = `
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPosW = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CORE_FRAG = `
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uOpacity;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vec3 v = normalize(cameraPosition - vPosW);
  float f = pow(1.0 - abs(dot(normalize(vNormalW), v)), 1.9);
  vec3 col = mix(uColorA, uColorB, f);
  gl_FragColor = vec4(col * (1.0 + f * 0.9), uOpacity * (0.35 + 0.65 * f));
}
`;

/**
 * Full-bleed Act I 3D Cosmic Mathematical Orrery:
 * - Three.js + EffectComposer + UnrealBloomPass HDR post-processing (with clean fallback)
 * - 3,000 spiral-galaxy star particles modulated by real C++ pi & e ratios
 * - Nested rotating 3D armillary rings + inscribed polygons (n=6, 12, 24) + Fresnel harmonic core
 * - Animated diagonal shooting meteor streaks + smooth inertial mouse parallax
 */
export function CosmicHero3D({ theme }: CosmicHero3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mouseRef = useRef({ tx: 0, ty: 0, x: 0, y: 0 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      mouseRef.current.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      mouseRef.current.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const isPaper = theme === 'paper';
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Query real C++ constants to shape the 3D spiral galaxy arms
    const piRes = invokeFields<{ value: number }>('pi.inscribed', [48], 'src/pi.cpp');
    const eRes = invokeFields<{ value: number }>('e.series', [16], 'src/e.cpp');
    const piVal = typeof piRes?.value === 'number' ? piRes.value : 3.14159;
    const eVal = typeof eRes?.value === 'number' ? eRes.value : 2.71828;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      renderer = null;
    }

    // Graceful Canvas 2D fallback if WebGL is unavailable
    if (!renderer) {
      host.innerHTML = '';
      const cv = document.createElement('canvas');
      cv.style.width = '100%';
      cv.style.height = '100%';
      host.appendChild(cv);
      const drawFallback = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, w, h);
        const cx = w * 0.34;
        const cy = h * 0.5;
        [140, 210, 285].forEach((r, idx) => {
          ctx.strokeStyle = isPaper ? 'rgba(29,78,216,0.22)' : idx === 2 ? 'rgba(255,209,128,0.4)' : 'rgba(92,225,255,0.28)';
          ctx.lineWidth = idx === 2 ? 1.8 : 1.1;
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        });
      };
      drawFallback();
      window.addEventListener('resize', drawFallback);
      return () => window.removeEventListener('resize', drawFallback);
    }

    const w0 = window.innerWidth;
    const h0 = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w0, h0);
    renderer.setClearColor(new THREE.Color(isPaper ? '#F6F3EA' : '#040814'), 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isPaper ? 1.0 : 0.94;

    host.innerHTML = '';
    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(isPaper ? 0xf6f3ea : 0x040814, isPaper ? 0.025 : 0.036);

    const camera = new THREE.PerspectiveCamera(46, w0 / Math.max(1, h0), 0.1, 120);
    camera.position.set(0.4, 1.3, 10.6);

    // Delicate selective HDR bloom (crisp sapphire/gold sparkles, zero whiteout!)
    let composer: EffectComposer | null = null;
    if (!isPaper) {
      try {
        composer = new EffectComposer(renderer);
        composer.setPixelRatio(Math.min(dpr, 1.5));
        composer.setSize(w0, h0);
        composer.addPass(new RenderPass(scene, camera));
        const bloom = new UnrealBloomPass(new THREE.Vector2(w0, h0), 0.28, 0.36, 0.72);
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

    const orrery = new THREE.Group();
    orrery.position.set(w0 >= 960 ? -0.15 : 0, 0.08, 0);
    scene.add(orrery);

    // ---- 1. 3,000-Star Harmonic Spiral Galaxy (modulated by C++ pi & e) ----
    const starCount = 2600;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const starSize = new Float32Array(starCount);
    const paletteHex = isPaper
      ? [0xd9480f, 0x1d4ed8, 0x0d9488, 0x64748b]
      : [0xffd180, 0x5ce1ff, 0x5ef2c4, 0xff9ac4, 0xdceeff];
    const tmpC = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
      const arm = i % 3;
      const frac = Math.pow((i / starCount), 0.72);
      const radius = i < 700 ? 6 + ((i * 37.13) % 24) : 1.4 + frac * 11.5;
      const spin = radius * (0.48 + (eVal - 2.5) * 0.25);
      const angle = (arm * Math.PI * 2) / 3 + spin + Math.sin(i * 12.9898) * (i < 700 ? Math.PI : 0.65);
      const spreadY = i < 700 ? ((i * 17.3) % 18) - 9 : Math.cos(i * 7.7) * (0.45 + radius * 0.12);
      starPos[i * 3] = Math.cos(angle) * radius;
      starPos[i * 3 + 1] = spreadY;
      starPos[i * 3 + 2] = Math.sin(angle) * radius;

      tmpC.setHex(paletteHex[i % paletteHex.length]);
      starCol[i * 3] = tmpC.r;
      starCol[i * 3 + 1] = tmpC.g;
      starCol[i * 3 + 2] = tmpC.b;
      starSize[i] = i % 19 === 0 ? 0.28 : 0.08 + ((i * 13) % 10) * 0.014;
    }

    const starGeo = track(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starCol, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
    const starMat = track(
      new THREE.ShaderMaterial({
        vertexShader: STAR_VERT,
        fragmentShader: STAR_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(dpr, 2) }
        },
        transparent: true,
        depthWrite: false,
        blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending
      })
    );
    const galaxy = new THREE.Points(starGeo, starMat);
    galaxy.rotation.x = 0.26;
    galaxy.rotation.z = -0.14;
    orrery.add(galaxy);

    // ---- 2. Glowing Fresnel Icosahedral Harmonic Core ----
    const coreGeo = track(new THREE.IcosahedronGeometry(0.95, 2));
    const coreMat = track(
      new THREE.ShaderMaterial({
        vertexShader: CORE_VERT,
        fragmentShader: CORE_FRAG,
        uniforms: {
          uColorA: { value: new THREE.Color(isPaper ? 0xd9480f : 0x0d2552) },
          uColorB: { value: new THREE.Color(isPaper ? 0x1d4ed8 : 0x5ce1ff) },
          uOpacity: { value: isPaper ? 0.35 : 0.62 }
        },
        transparent: true,
        depthWrite: false,
        blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending
      })
    );
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    const coreWire = new THREE.LineSegments(
      track(new THREE.WireframeGeometry(coreGeo)),
      track(new THREE.LineBasicMaterial({ color: isPaper ? 0xd9480f : 0xffd180, transparent: true, opacity: isPaper ? 0.28 : 0.45 }))
    );
    orrery.add(coreMesh, coreWire);

    // ---- 3. Nested 3D Armillary Torus Rings & Inscribed Polygons (n=6, 12, 24) ----
    const ringConfigs = [
      { r: 2.25, tube: 0.018, sides: 6, col: isPaper ? 0x1d4ed8 : 0x5ce1ff, rx: 0.55, ry: 0.2 },
      { r: 3.15, tube: 0.022, sides: 12, col: isPaper ? 0xd9480f : 0xffd180, rx: -0.38, ry: 0.65 },
      { r: 4.15, tube: 0.014, sides: 24, col: isPaper ? 0x0d9488 : 0x5ef2c4, rx: 0.28, ry: -0.42 }
    ];
    const ringGroups: THREE.Group[] = [];
    const nodeGeo = track(new THREE.SphereGeometry(0.065, 14, 14));

    ringConfigs.forEach((cfg) => {
      const grp = new THREE.Group();
      grp.rotation.set(cfg.rx, cfg.ry, 0);

      const torus = new THREE.Mesh(
        track(new THREE.TorusGeometry(cfg.r, cfg.tube, 14, 120)),
        track(new THREE.MeshBasicMaterial({ color: cfg.col, transparent: true, opacity: isPaper ? 0.42 : 0.72 }))
      );
      grp.add(torus);

      // True inscribed polygon chords inside the orbital ring
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= cfg.sides; i++) {
        const a = (i / cfg.sides) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * cfg.r, Math.sin(a) * cfg.r, 0));
      }
      const polyLine = new THREE.Line(
        track(new THREE.BufferGeometry().setFromPoints(pts)),
        track(new THREE.LineBasicMaterial({ color: cfg.col, transparent: true, opacity: isPaper ? 0.32 : 0.5 }))
      );
      grp.add(polyLine);

      // Luminous polygon vertices
      const vMat = track(new THREE.MeshBasicMaterial({ color: cfg.col }));
      for (let i = 0; i < cfg.sides; i++) {
        const node = new THREE.Mesh(nodeGeo, vMat);
        node.position.copy(pts[i]);
        grp.add(node);
      }

      orrery.add(grp);
      ringGroups.push(grp);
    });

    // ---- 4. Shooting Meteor Streaks ----
    const meteors: { line: THREE.Line; speed: number; offset: number }[] = [];
    for (let i = 0; i < 4; i++) {
      const geo = track(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(2.1, -0.95, 0)
        ])
      );
      const mat = track(
        new THREE.LineBasicMaterial({
          color: i % 2 === 0 ? (isPaper ? 0xd9480f : 0x7be8ff) : (isPaper ? 0x1d4ed8 : 0xffe09c),
          transparent: true,
          opacity: isPaper ? 0.16 : 0.52
        })
      );
      const ln = new THREE.Line(geo, mat);
      scene.add(ln);
      meteors.push({ line: ln, speed: 0.22 + i * 0.06, offset: i * 0.27 });
    }

    let raf = 0;
    const t0 = performance.now();

    const render = (now: number) => {
      const t = reduced ? 1.2 : (now - t0) * 0.001;
      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.05;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.05;

      starMat.uniforms.uTime.value = t;
      galaxy.rotation.y = t * (0.042 + (piVal - 3.0) * 0.08);
      coreMesh.rotation.y = t * 0.22;
      coreMesh.rotation.x = t * 0.14;
      coreWire.rotation.copy(coreMesh.rotation);

      ringGroups.forEach((grp, idx) => {
        const sgn = idx % 2 === 0 ? 1 : -1;
        grp.rotation.z = t * (0.09 + idx * 0.03) * sgn;
        grp.rotation.y += reduced ? 0 : 0.0012 * sgn;
      });

      meteors.forEach((m, idx) => {
        const cycle = (t * m.speed + m.offset) % 1.0;
        const startX = -11 + idx * 3.5;
        const startY = 6.2 - idx * 0.8;
        m.line.position.set(startX + cycle * 22, startY - cycle * 10, -4 - idx * 1.2);
        const fade = Math.sin(cycle * Math.PI);
        (m.line.material as THREE.LineBasicMaterial).opacity = (isPaper ? 0.14 : 0.55) * fade * fade;
      });

      camera.position.x = 0.35 + mouseRef.current.x * 1.15;
      camera.position.y = 1.25 - mouseRef.current.y * 0.72;
      camera.lookAt(orrery.position.x * 0.52, 0.05, 0);

      if (composer) composer.render();
      else renderer!.render(scene, camera);

      if (!reduced) raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);

    const onResize = () => {
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      camera.aspect = nw / Math.max(1, nh);
      camera.updateProjectionMatrix();
      renderer!.setSize(nw, nh);
      if (composer) composer.setSize(nw, nh);
      orrery.position.x = nw >= 960 ? -0.15 : 0;
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      disposables.forEach((d) => d.dispose());
      if (composer) composer.dispose();
      renderer!.dispose();
    };
  }, [theme]);

  return <div ref={hostRef} className="pointer-events-none fixed inset-0 h-full w-full" aria-hidden="true" />;
}
