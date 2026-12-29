import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { invokeFields } from '../../engine/wasmClient';
import type { ThemeMode } from '../../types/math';
import {
  createBokehStarfield,
  createCinemaComposer,
  createCinemaEnvironment,
  createNebulaDome
} from './cinemaKit';

interface CosmicHero3DProps {
  theme: ThemeMode;
}

const PLASMA_CORE_VERT = `
uniform float uTime;
varying vec3 vNormalW;
varying vec3 vPosW;
varying float vDisp;
void main() {
  float w1 = sin(position.x * 4.2 + uTime * 1.45) * cos(position.y * 3.8 - uTime * 1.15);
  float w2 = sin(position.z * 5.1 + uTime * 0.92 + position.x * 2.3);
  vDisp = w1 * 0.55 + w2 * 0.45;
  vec3 displaced = position + normal * (vDisp * 0.048);
  vec4 wp = modelMatrix * vec4(displaced, 1.0);
  vPosW = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const PLASMA_CORE_FRAG = `
uniform float uTime;
uniform float uPaper;
varying vec3 vNormalW;
varying vec3 vPosW;
varying float vDisp;
void main() {
  vec3 v = normalize(cameraPosition - vPosW);
  float ndv = clamp(abs(dot(normalize(vNormalW), v)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.1);

  float fil = sin(vPosW.x * 6.5 + uTime * 1.6 + vDisp * 3.2) * cos(vPosW.y * 5.8 - uTime * 1.2);
  float filMask = smoothstep(-0.2, 0.85, fil);

  if (uPaper > 0.5) {
    vec3 base = mix(vec3(0.95, 0.86, 0.78), vec3(0.85, 0.28, 0.06), fresnel * 0.65);
    vec3 accent = vec3(0.11, 0.30, 0.84);
    vec3 col = mix(base, accent, filMask * 0.28 * fresnel);
    gl_FragColor = vec4(col, 0.78);
    return;
  }

  vec3 horizon = vec3(0.02, 0.04, 0.11);
  vec3 sapphire = vec3(0.09, 0.36, 0.78);
  vec3 cyan = vec3(0.36, 0.88, 1.0);
  vec3 gold = vec3(1.0, 0.82, 0.50);

  vec3 col = mix(horizon, sapphire, smoothstep(0.05, 0.7, 1.0 - ndv));
  col = mix(col, mix(cyan, gold, filMask), fresnel * 0.92 + filMask * 0.28);
  col += gold * pow(fresnel, 3.2) * 0.95;
  gl_FragColor = vec4(col, 0.95);
}
`;

const DISK_VERT = `
varying vec2 vLocal;
void main() {
  vLocal = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const DISK_FRAG = `
uniform float uTime;
uniform float uPaper;
varying vec2 vLocal;
void main() {
  float r = length(vLocal);
  float u = clamp((r - 1.32) / 1.48, 0.0, 1.0);
  float ang = atan(vLocal.y, vLocal.x);

  float spiralA = sin(ang * 3.0 - r * 7.5 + uTime * 1.45) * 0.5 + 0.5;
  float spiralB = cos(ang * 5.0 + r * 4.8 - uTime * 0.95) * 0.5 + 0.5;
  float rings = sin(r * 19.0 - uTime * 1.8) * 0.5 + 0.5;

  float edgeFade = smoothstep(0.0, 0.18, u) * smoothstep(1.0, 0.12, u);
  float streak = mix(spiralA, spiralB, 0.45) * (0.65 + 0.35 * rings);

  if (uPaper > 0.5) {
    vec3 col = mix(vec3(0.85, 0.28, 0.06), vec3(0.11, 0.31, 0.85), u);
    gl_FragColor = vec4(col, edgeFade * streak * 0.32);
    return;
  }

  vec3 innerGold = vec3(1.0, 0.86, 0.55);
  vec3 midRose = vec3(1.0, 0.52, 0.72);
  vec3 outerCyan = vec3(0.32, 0.86, 1.0);
  vec3 col = mix(innerGold, mix(midRose, outerCyan, smoothstep(0.35, 0.95, u)), smoothstep(0.05, 0.8, u));
  float alpha = edgeFade * (0.28 + 0.72 * streak) * 0.82;
  gl_FragColor = vec4(col * (0.95 + 0.55 * (1.0 - u) * streak), alpha);
}
`;

/**
 * Act I · Gargantua Mathematical Singularity (WebGL2 HDR Cinema)
 * - 3,600 circular diffraction bokeh stars shaped by real C++ pi & e constants
 * - Turbulent GLSL plasma singularity core + swirling equatorial accretion disk
 * - 3 sculpted PBR metallic armillary rings (RoomEnvironment IBL) + inscribed polygons + gliding photons
 * - Interactive click shockwave rippling outward across space-time
 */
export function CosmicHero3D({ theme }: CosmicHero3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mouseRef = useRef({ tx: 0, ty: 0, x: 0, y: 0 });
  const shockRef = useRef({ active: false, t: 0 });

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
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const w0 = window.innerWidth;
    const h0 = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w0, h0);
    renderer.setClearColor(new THREE.Color(isPaper ? '#F6F3EA' : '#030712'), 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isPaper ? 1.0 : 0.96;

    host.innerHTML = '';
    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    const env = createCinemaEnvironment(renderer);
    if (env) scene.environment = env.envMap;

    const camera = new THREE.PerspectiveCamera(44, w0 / Math.max(1, h0), 0.1, 140);
    camera.position.set(0.35, 1.45, 11.2);

    const cinema = createCinemaComposer(renderer, scene, camera, w0, h0, dpr, {
      isPaper,
      bloomStrength: 0.34,
      bloomRadius: 0.42,
      bloomThreshold: 0.76,
      chroma: 0.0015,
      vignette: 0.24,
      grain: 0.014
    });

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(d: T): T => {
      disposables.push(d);
      return d;
    };

    const nebula = createNebulaDome(isPaper, isPaper ? 0xd9480f : 0x3b82f6);
    scene.add(nebula.mesh);

    const orrery = new THREE.Group();
    orrery.position.set(w0 >= 960 ? -0.1 : 0, 0.06, 0);
    scene.add(orrery);

    // ---- 1. 3,600 Circular Diffraction Bokeh Spiral Galaxy (C++ pi & e) ----
    const starCount = isPaper ? 1200 : 3400;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const starSize = new Float32Array(starCount);
    const palHex = isPaper
      ? [0xd9480f, 0x1d4ed8, 0x0d9488, 0x64748b]
      : [0xffd180, 0x5ce1ff, 0x5ef2c4, 0xff9ac4, 0xe8f3ff];
    const tmpC = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
      const arm = i % 3;
      const frac = Math.pow(i / starCount, 0.74);
      const radius = i < starCount * 0.25 ? 6 + ((i * 37.13) % 24) : 1.6 + frac * 12.2;
      const spin = radius * (0.48 + (eVal - 2.5) * 0.26);
      const angle = (arm * Math.PI * 2) / 3 + spin + Math.sin(i * 12.9898) * (i < starCount * 0.25 ? Math.PI : 0.62);
      const spreadY = i < starCount * 0.25 ? ((i * 17.3) % 18) - 9 : Math.cos(i * 7.7) * (0.38 + radius * 0.11);
      starPos[i * 3] = Math.cos(angle) * radius;
      starPos[i * 3 + 1] = spreadY;
      starPos[i * 3 + 2] = Math.sin(angle) * radius;

      tmpC.setHex(palHex[i % palHex.length]);
      starCol[i * 3] = tmpC.r;
      starCol[i * 3 + 1] = tmpC.g;
      starCol[i * 3 + 2] = tmpC.b;
      starSize[i] = i % 19 === 0 ? 0.34 : 0.09 + ((i * 13) % 10) * 0.015;
    }

    const galaxy = createBokehStarfield({
      count: starCount,
      radius: 14,
      colors: palHex,
      isPaper,
      dpr,
      sizeScale: isPaper ? 0.65 : 1.0,
      customPositions: starPos,
      customColors: starCol,
      customSizes: starSize
    });
    galaxy.points.rotation.x = 0.28;
    galaxy.points.rotation.z = -0.15;
    orrery.add(galaxy.points);

    // ---- 2. Turbulent Plasma Singularity Core + Accretion Disk ----
    const coreGeo = track(new THREE.SphereGeometry(1.06, 56, 56));
    const coreMat = track(
      new THREE.ShaderMaterial({
        vertexShader: PLASMA_CORE_VERT,
        fragmentShader: PLASMA_CORE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uPaper: { value: isPaper ? 1.0 : 0.0 }
        },
        transparent: true
      })
    );
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    const coreWire = new THREE.LineSegments(
      track(new THREE.WireframeGeometry(track(new THREE.IcosahedronGeometry(1.16, 1)))),
      track(new THREE.LineBasicMaterial({ color: isPaper ? 0xd9480f : 0xffd180, transparent: true, opacity: isPaper ? 0.26 : 0.34 }))
    );
    const coronaMesh = new THREE.Mesh(
      track(new THREE.SphereGeometry(1.36, 36, 36)),
      track(
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending,
          uniforms: { uColor: { value: new THREE.Color(isPaper ? 0xd9480f : 0xffcf7a) } },
          vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
          fragmentShader: `uniform vec3 uColor; varying vec3 vN; varying vec3 vV; void main(){ float r = pow(clamp(1.0 - abs(dot(vN,vV)),0.0,1.0), 2.8); gl_FragColor = vec4(uColor, r * ${isPaper ? '0.16' : '0.45'}); }`
        })
      )
    );
    const diskGeo = track(new THREE.RingGeometry(1.32, 2.8, 96, 2));
    const diskMat = track(
      new THREE.ShaderMaterial({
        vertexShader: DISK_VERT,
        fragmentShader: DISK_FRAG,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPaper: { value: isPaper ? 1.0 : 0.0 }
        }
      })
    );
    const diskMesh = new THREE.Mesh(diskGeo, diskMat);
    diskMesh.rotation.set(-1.18, 0.22, 0.18);
    orrery.add(coreMesh, coreWire, coronaMesh, diskMesh);

    // ---- 3. PBR Metallic Armillary Rings + Inscribed Polygons + Gliding Photons ----
    const ringConfigs = [
      { r: 2.55, tube: 0.028, sides: 6, col: isPaper ? 0x1d4ed8 : 0x5ce1ff, rx: 0.56, ry: 0.22 },
      { r: 3.45, tube: 0.034, sides: 12, col: isPaper ? 0xd9480f : 0xffd180, rx: -0.36, ry: 0.64 },
      { r: 4.42, tube: 0.02, sides: 24, col: isPaper ? 0x0d9488 : 0x5ef2c4, rx: 0.28, ry: -0.44 }
    ];
    const ringGroups: THREE.Group[] = [];
    const pulsePhotons: { mesh: THREE.Mesh; ringIdx: number; pts: THREE.Vector3[]; phase: number; speed: number }[] = [];
    const nodeGeo = track(new THREE.SphereGeometry(0.068, 16, 16));
    const pulseGeo = track(new THREE.SphereGeometry(0.056, 14, 14));

    ringConfigs.forEach((cfg, rIdx) => {
      const grp = new THREE.Group();
      grp.rotation.set(cfg.rx, cfg.ry, 0);

      const torus = new THREE.Mesh(
        track(new THREE.TorusGeometry(cfg.r, cfg.tube, 20, 128)),
        track(
          new THREE.MeshPhysicalMaterial({
            color: cfg.col,
            metalness: isPaper ? 0.45 : 0.88,
            roughness: 0.18,
            clearcoat: 1.0,
            clearcoatRoughness: 0.12,
            emissive: new THREE.Color(cfg.col),
            emissiveIntensity: isPaper ? 0.08 : 0.28
          })
        )
      );
      grp.add(torus);

      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= cfg.sides; i++) {
        const a = (i / cfg.sides) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * cfg.r, Math.sin(a) * cfg.r, 0));
      }
      grp.add(
        new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(pts)),
          track(new THREE.LineBasicMaterial({ color: cfg.col, transparent: true, opacity: isPaper ? 0.34 : 0.56 }))
        )
      );

      const vMat = track(
        new THREE.MeshPhysicalMaterial({
          color: cfg.col,
          emissive: new THREE.Color(cfg.col),
          emissiveIntensity: isPaper ? 0.15 : 0.85,
          metalness: 0.6,
          roughness: 0.18
        })
      );
      for (let i = 0; i < cfg.sides; i++) {
        const node = new THREE.Mesh(nodeGeo, vMat);
        node.position.copy(pts[i]);
        grp.add(node);
      }

      // 4 animated photon pulses gliding continuously along polygon edges
      const pMat = track(new THREE.MeshBasicMaterial({ color: isPaper ? cfg.col : 0xffffff }));
      for (let k = 0; k < 4; k++) {
        const pm = new THREE.Mesh(pulseGeo, pMat);
        grp.add(pm);
        pulsePhotons.push({ mesh: pm, ringIdx: rIdx, pts, phase: k * 0.25, speed: 0.065 + rIdx * 0.014 });
      }

      orrery.add(grp);
      ringGroups.push(grp);
    });

    // ---- 4. Interactive Click Shockwave Ring ----
    const shockMat = track(
      new THREE.MeshBasicMaterial({
        color: isPaper ? 0xd9480f : 0x7be8ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending
      })
    );
    const shockRing = new THREE.Mesh(track(new THREE.RingGeometry(0.92, 1.0, 96)), shockMat);
    orrery.add(shockRing);

    let raf = 0;
    const t0 = performance.now();

    const render = (now: number) => {
      const t = reduced ? 1.4 : Math.max(0, (now - t0) * 0.001);
      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.05;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.05;

      nebula.tick(t);
      galaxy.material.uniforms.uTime.value = t;
      galaxy.points.rotation.y = t * (0.042 + (piVal - 3.0) * 0.075);

      coreMat.uniforms.uTime.value = t;
      diskMat.uniforms.uTime.value = t;
      coreMesh.rotation.y = t * 0.2;
      coreWire.rotation.y = -t * 0.14;
      coreWire.rotation.x = t * 0.09;

      ringGroups.forEach((grp, idx) => {
        const sgn = idx % 2 === 0 ? 1 : -1;
        grp.rotation.z = t * (0.08 + idx * 0.025) * sgn;
      });

      pulsePhotons.forEach((p) => {
        const mod = (((t * p.speed + p.phase) % 1.0) + 1.0) % 1.0;
        const u = mod * (p.pts.length - 1);
        const i0 = Math.min(p.pts.length - 2, Math.max(0, Math.floor(u)));
        const frac = u - i0;
        p.mesh.position.lerpVectors(p.pts[i0], p.pts[i0 + 1], frac);
      });

      if (shockRef.current.active) {
        shockRef.current.t += 0.022;
        const s = shockRef.current.t;
        if (s >= 1) {
          shockRef.current.active = false;
          shockMat.opacity = 0;
        } else {
          const eased = 1 - Math.pow(1 - s, 3);
          shockRing.scale.setScalar(1.1 + eased * 6.5);
          shockRing.lookAt(camera.position);
          shockMat.opacity = (1 - s) * 0.65;
        }
      }

      camera.position.x = 0.35 + mouseRef.current.x * 1.15;
      camera.position.y = 1.45 - mouseRef.current.y * 0.72;
      camera.lookAt(orrery.position.x * 0.45, 0.06, 0);

      if (cinema) {
        cinema.setTime(t);
        cinema.composer.render();
      } else {
        renderer!.render(scene, camera);
      }
      if (!reduced) raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);

    const onResize = () => {
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      camera.aspect = nw / Math.max(1, nh);
      camera.updateProjectionMatrix();
      renderer!.setSize(nw, nh);
      if (cinema) cinema.resize(nw, nh, dpr);
      orrery.position.x = nw >= 960 ? -0.1 : 0;
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      nebula.dispose();
      galaxy.dispose();
      disposables.forEach((d) => d.dispose());
      if (cinema) cinema.dispose();
      if (env) env.dispose();
      renderer!.dispose();
    };
  }, [theme]);

  return <div ref={hostRef} className="pointer-events-none fixed inset-0 h-full w-full" aria-hidden="true" />;
}
