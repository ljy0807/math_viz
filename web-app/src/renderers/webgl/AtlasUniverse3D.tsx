import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { LabId, SectorId, ThemeMode } from '../../types/math';
import {
  createBokehStarfield,
  createCinemaComposer,
  createCinemaEnvironment,
  createNebulaDome
} from './cinemaKit';

interface AtlasUniverse3DProps {
  theme: ThemeMode;
  activeSector: SectorId;
  activeLab: LabId;
}

const SECTOR_ORDER: SectorId[] = ['spectrum', 'analysis', 'algebra', 'number'];
const SECTOR_HEX: Record<SectorId, number> = {
  spectrum: 0x5ce1ff,
  analysis: 0x5ef2c4,
  algebra: 0x98b4ff,
  number: 0xffd180
};
const SECTOR_HEX_PAPER: Record<SectorId, number> = {
  spectrum: 0x1d4ed8,
  analysis: 0x0d9488,
  algebra: 0x4338ca,
  number: 0xd9480f
};

/** Build a smooth 3D parametric infinity / lemniscate curve */
function makeInfinityCurve(scale = 1.0): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 64; i++) {
    const t = (i / 64) * Math.PI * 2;
    const denom = 1 + Math.sin(t) * Math.sin(t);
    const x = (Math.cos(t) / denom) * 1.18 * scale;
    const y = ((Math.sin(t) * Math.cos(t)) / denom) * 0.85 * scale;
    const z = Math.sin(t * 2) * 0.24 * scale;
    pts.push(new THREE.Vector3(x, y, z));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

/**
 * Act II · Full-Bleed 3D Interactive Planetarium Constellation Universe
 * Four sculptural 3D mathematical islands arc gracefully across the upper sky,
 * linked by glowing constellation filaments with traveling photon beads.
 * Hovering a sector dock smoothly eases camera lock & nebula tint to that sculpture.
 */
export function AtlasUniverse3D({ theme, activeSector }: AtlasUniverse3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sectorRef = useRef<SectorId>(activeSector);
  const mouseRef = useRef({ tx: 0, ty: 0, x: 0, y: 0 });
  sectorRef.current = activeSector;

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
    camera.position.set(0, 0.3, 12.2);

    const paletteMap = isPaper ? SECTOR_HEX_PAPER : SECTOR_HEX;
    const cinema = createCinemaComposer(renderer, scene, camera, w0, h0, dpr, {
      isPaper,
      bloomStrength: 0.30,
      bloomRadius: 0.38,
      bloomThreshold: 0.78,
      chroma: 0.0012,
      vignette: 0.22,
      grain: 0.014
    });

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(d: T): T => {
      disposables.push(d);
      return d;
    };

    const nebula = createNebulaDome(isPaper, paletteMap[sectorRef.current]);
    scene.add(nebula.mesh);

    const stars = createBokehStarfield({
      count: isPaper ? 420 : 1750,
      radius: 30,
      colors: isPaper
        ? [0x1d4ed8, 0xd9480f, 0x0d9488, 0x4338ca]
        : [0x5ce1ff, 0x5ef2c4, 0x98b4ff, 0xffd180, 0xff9ac4],
      isPaper,
      dpr,
      sizeScale: isPaper ? 0.65 : 0.92
    });
    scene.add(stars.points);

    // Sculptural arc positions soaring cleanly in the wide open upper sky above the headline & docks
    const anchors: Record<SectorId, THREE.Vector3> = {
      spectrum: new THREE.Vector3(-4.0, 2.38, -0.4),
      analysis: new THREE.Vector3(-1.35, 2.85, -1.6),
      algebra: new THREE.Vector3(1.55, 2.75, -1.35),
      number: new THREE.Vector3(4.15, 2.25, -0.25)
    };

    const islands: Record<SectorId, THREE.Group> = {
      spectrum: new THREE.Group(),
      analysis: new THREE.Group(),
      algebra: new THREE.Group(),
      number: new THREE.Group()
    };
    const halos: Record<SectorId, THREE.Mesh> = {} as Record<SectorId, THREE.Mesh>;

    const buildHalo = (color: number) =>
      new THREE.Mesh(
        track(new THREE.TorusGeometry(1.18, 0.018, 12, 80)),
        track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: isPaper ? 0.25 : 0.42 }))
      );

    // ---- 1. Spectrum Island: PBR Golden Inscribed Astrolabe + Pulsing Core ----
    {
      const g = islands.spectrum;
      const col = paletteMap.spectrum;
      const core = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.32, 28, 28)),
        track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xd9480f : 0xffd180, emissive: new THREE.Color(isPaper ? 0xd9480f : 0xffc668), emissiveIntensity: isPaper ? 0.15 : 0.95, roughness: 0.15, metalness: 0.4 }))
      );
      const r1 = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.72, 0.032, 16, 64)),
        track(new THREE.MeshPhysicalMaterial({ color: col, metalness: 0.85, roughness: 0.18, clearcoat: 1 }))
      );
      const r2 = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.92, 0.022, 14, 64)),
        track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xd9480f : 0xffd180, metalness: 0.88, roughness: 0.16, clearcoat: 1 }))
      );
      r1.rotation.set(0.55, 0.3, 0);
      r2.rotation.set(-0.4, 0.8, 0.2);
      const h = buildHalo(col);
      h.rotation.x = Math.PI * 0.42;
      halos.spectrum = h;
      g.add(core, r1, r2, h);
    }

    // ---- 2. Analysis Island: Crystal Prism Columns + Sweeping Sine Arch ----
    {
      const g = islands.analysis;
      const col = paletteMap.analysis;
      const mat = track(new THREE.MeshPhysicalMaterial({
        color: col, metalness: 0.12, roughness: 0.14, transparent: true, opacity: isPaper ? 0.52 : 0.64, clearcoat: 1.0, emissive: new THREE.Color(col), emissiveIntensity: isPaper ? 0.06 : 0.28
      }));
      const wavePts: THREE.Vector3[] = [];
      for (let i = 0; i < 6; i++) {
        const u = (i + 0.5) / 6;
        const x = (u - 0.5) * 1.45;
        const hgt = 0.22 + Math.sin(u * Math.PI) * 0.92;
        const colMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, hgt, 0.24)), mat);
        colMesh.position.set(x, hgt * 0.5 - 0.45, 0);
        g.add(colMesh);
      }
      for (let i = 0; i <= 28; i++) {
        const u = i / 28;
        wavePts.push(new THREE.Vector3((u - 0.5) * 1.75, Math.sin(u * Math.PI) * 1.02 - 0.38, Math.sin(u * Math.PI * 2) * 0.12));
      }
      const arch = new THREE.Mesh(
        track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wavePts), 48, 0.032, 10, false)),
        track(new THREE.MeshBasicMaterial({ color: isPaper ? 0x1d4ed8 : 0xe6fbff }))
      );
      const h = buildHalo(col);
      h.rotation.x = Math.PI * 0.42;
      halos.analysis = h;
      g.add(arch, h);
    }

    // ---- 3. Algebra Island: Intersecting Dichroic Planes + Crystal Octahedron ----
    {
      const g = islands.algebra;
      const col = paletteMap.algebra;
      const planeColors = [paletteMap.number, paletteMap.spectrum, isPaper ? 0xbe123c : 0xff8fb8];
      const pGeo = track(new THREE.PlaneGeometry(1.38, 1.38));
      planeColors.forEach((c, idx) => {
        const pl = new THREE.Mesh(
          pGeo,
          track(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: isPaper ? 0.22 : 0.28, side: THREE.DoubleSide, depthWrite: false }))
        );
        const edge = new THREE.LineSegments(
          track(new THREE.EdgesGeometry(pGeo)),
          track(new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: isPaper ? 0.55 : 0.85 }))
        );
        pl.add(edge);
        pl.rotation.set(idx === 0 ? 0.2 : idx === 1 ? 1.05 : -0.6, idx * 0.95, 0);
        g.add(pl);
      });
      const crystal = new THREE.Mesh(
        track(new THREE.OctahedronGeometry(0.32, 0)),
        track(new THREE.MeshPhysicalMaterial({ color: 0xffffff, emissive: new THREE.Color(col), emissiveIntensity: isPaper ? 0.12 : 0.65, metalness: 0.7, roughness: 0.12 }))
      );
      const h = buildHalo(col);
      h.rotation.x = Math.PI * 0.42;
      halos.algebra = h;
      g.add(crystal, h);
    }

    // ---- 4. Number Island: Sculpted Metallic-Gold 3D Infinity Loop + Prism ----
    {
      const g = islands.number;
      const col = paletteMap.number;
      const infCurve = makeInfinityCurve(0.84);
      const infMesh = new THREE.Mesh(
        track(new THREE.TubeGeometry(infCurve, 80, 0.08, 16, true)),
        track(new THREE.MeshPhysicalMaterial({ color: col, metalness: 0.9, roughness: 0.14, clearcoat: 1.0, emissive: new THREE.Color(col), emissiveIntensity: isPaper ? 0.06 : 0.36 }))
      );
      const oct = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.18, 0.18, 0.75, 8)),
        track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff, transparent: true, opacity: 0.65, roughness: 0.1, metalness: 0.3, emissive: new THREE.Color(0x5ce1ff), emissiveIntensity: isPaper ? 0.05 : 0.35 }))
      );
      oct.rotation.z = Math.PI * 0.25;
      const h = buildHalo(col);
      h.rotation.x = Math.PI * 0.42;
      halos.number = h;
      g.add(infMesh, oct, h);
    }

    SECTOR_ORDER.forEach((s) => {
      islands[s].position.copy(anchors[s]);
      scene.add(islands[s]);
    });

    // ---- Glowing Constellation Filaments Linking the 4 Islands ----
    const filamentCurves: THREE.CatmullRomCurve3[] = [];
    const filamentPhotons: { mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; phase: number; speed: number }[] = [];
    const beadGeo = track(new THREE.SphereGeometry(0.055, 12, 12));
    for (let i = 0; i < SECTOR_ORDER.length - 1; i++) {
      const a = anchors[SECTOR_ORDER[i]];
      const b = anchors[SECTOR_ORDER[i + 1]];
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      mid.y += 0.55;
      mid.z -= 0.45;
      const c = new THREE.CatmullRomCurve3([a, mid, b]);
      filamentCurves.push(c);
      const ln = new THREE.Line(
        track(new THREE.BufferGeometry().setFromPoints(c.getPoints(36))),
        track(new THREE.LineBasicMaterial({ color: isPaper ? 0x1d4ed8 : 0x8cc8ff, transparent: true, opacity: isPaper ? 0.24 : 0.34 }))
      );
      scene.add(ln);
      for (let k = 0; k < 2; k++) {
        const pm = new THREE.Mesh(
          beadGeo,
          track(new THREE.MeshBasicMaterial({ color: isPaper ? paletteMap[SECTOR_ORDER[i]] : 0xfff1cc }))
        );
        scene.add(pm);
        filamentPhotons.push({ mesh: pm, curve: c, phase: k * 0.5 + i * 0.2, speed: 0.22 + i * 0.04 });
      }
    }

    const lookCur = new THREE.Vector3(0, 1.15, -0.8);
    const lookTarget = new THREE.Vector3(0, 1.15, -0.8);

    let raf = 0;
    const t0 = performance.now();

    const tick = (now: number) => {
      const t = reduced ? 0.8 : Math.max(0, (now - t0) * 0.001);
      const active = sectorRef.current;

      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.04;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.04;

      nebula.setTint(paletteMap[active]);
      nebula.tick(t, 0.05);
      stars.material.uniforms.uTime.value = t;
      stars.points.rotation.y = t * 0.012;

      SECTOR_ORDER.forEach((s, idx) => {
        const grp = islands[s];
        const isActive = s === active;
        const bob = Math.sin(t * 0.85 + idx * 1.4) * 0.14;
        grp.position.y = anchors[s].y + bob;
        grp.rotation.y = t * (isActive ? 0.42 : 0.18) + idx * 0.6;
        const sTarget = isActive ? 1.24 : 0.92;
        grp.scale.lerp(new THREE.Vector3(sTarget, sTarget, sTarget), 0.08);
        const hm = halos[s].material as THREE.MeshBasicMaterial;
        hm.opacity = THREE.MathUtils.lerp(hm.opacity, isActive ? (isPaper ? 0.68 : 0.92) : (isPaper ? 0.16 : 0.28), 0.08);
      });

      filamentPhotons.forEach((p) => {
        const u = (((t * p.speed + p.phase) % 1.0) + 1.0) % 1.0;
        p.curve.getPoint(u, p.mesh.position);
      });

      const aAnchor = anchors[active];
      const camTargetX = aAnchor.x * 0.24 + mouseRef.current.x * 0.65;
      const camTargetY = 0.55 - mouseRef.current.y * 0.3;
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, camTargetX, 0.05);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, camTargetY, 0.05);
      lookTarget.set(aAnchor.x * 0.2, 0.88, -0.8);
      lookCur.lerp(lookTarget, 0.05);
      camera.lookAt(lookCur);

      if (cinema) {
        cinema.setTime(t);
        cinema.composer.render();
      } else {
        renderer!.render(scene, camera);
      }
      if (!reduced) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    const onResize = () => {
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      camera.aspect = nw / Math.max(1, nh);
      camera.updateProjectionMatrix();
      renderer!.setSize(nw, nh);
      if (cinema) cinema.resize(nw, nh, dpr);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      nebula.dispose();
      stars.dispose();
      disposables.forEach((d) => d.dispose());
      if (cinema) cinema.dispose();
      if (env) env.dispose();
      renderer!.dispose();
    };
  }, [theme]);

  return <div ref={hostRef} className="pointer-events-none fixed inset-0 z-0 h-full w-full" aria-hidden="true" />;
}
