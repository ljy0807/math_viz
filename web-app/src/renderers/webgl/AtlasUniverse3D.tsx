import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { LabId, SectorId, ThemeMode } from '../../types/math';
import {
  createBokehStarfield,
  createCinemaComposer,
  createCinemaEnvironment,
  createCrystalGlassMaterial,
  createNebulaDome,
  createObsidianMirrorFloor,
  createPlasmaBeamMaterial,
  createVolumetricGodRayMaterial
} from './cinemaKit';

interface AtlasUniverse3DProps {
  theme: ThemeMode;
  activeSector: SectorId;
  activeLab: LabId;
}

const ALL_LABS: LabId[] = [
  'pi', 'e', 'integral', 'derivative', 'root', 'extremum',
  'linear', 'quadratic', 'matrix', 'base', 'high'
];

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

function makeInfinityCurve(scale = 1.0): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * Math.PI * 2;
    const d = 1 + Math.sin(t) * Math.sin(t);
    pts.push(new THREE.Vector3((Math.cos(t) / d) * 1.9 * scale, ((Math.sin(t) * Math.cos(t)) / d) * 1.35 * scale, Math.sin(t * 2) * 0.42 * scale));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

/**
 * Act II · Monumental 11-Sculpture 3D Mathematical Museum over Real-Time Obsidian Mirror Floor
 * Hovering ANY of the 11 lab portals morphs the colossal centerpiece sculpture & triggers a shockwave halo!
 */
export function AtlasUniverse3D({ theme, activeSector, activeLab }: AtlasUniverse3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sectorRef = useRef<SectorId>(activeSector);
  const labRef = useRef<LabId>(activeLab);
  const mouseRef = useRef({ tx: 0, ty: 0, x: 0, y: 0 });
  sectorRef.current = activeSector;
  labRef.current = activeLab;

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
    renderer.setClearColor(new THREE.Color(isPaper ? '#F6F3EA' : '#02040a'), 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isPaper ? 1.0 : 1.02;

    host.innerHTML = '';
    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    const env = createCinemaEnvironment(renderer);
    if (env) scene.environment = env.envMap;

    const camera = new THREE.PerspectiveCamera(42, w0 / Math.max(1, h0), 0.1, 140);
    camera.position.set(1.6, 1.55, 10.6);

    const paletteMap = isPaper ? SECTOR_HEX_PAPER : SECTOR_HEX;
    const cinema = createCinemaComposer(renderer, scene, camera, w0, h0, dpr, {
      isPaper,
      bloomStrength: 0.36,
      bloomRadius: 0.42,
      bloomThreshold: 0.72,
      chroma: 0.0012,
      vignette: 0.28,
      grain: 0.014
    });

    const disposables: { dispose: () => void }[] = [];
    const shaderMats: THREE.ShaderMaterial[] = [];
    const track = <T extends { dispose: () => void }>(d: T): T => {
      disposables.push(d);
      if ((d as unknown as THREE.ShaderMaterial).uniforms?.uTime) {
        shaderMats.push(d as unknown as THREE.ShaderMaterial);
      }
      return d;
    };

    const nebula = createNebulaDome(isPaper, paletteMap[sectorRef.current]);
    scene.add(nebula.mesh);

    const stars = createBokehStarfield({
      count: isPaper ? 360 : 1500,
      radius: 30,
      colors: isPaper
        ? [0x1d4ed8, 0xd9480f, 0x0d9488]
        : [0x5ce1ff, 0xffd180, 0x5ef2c4, 0xff9ac4, 0xe8f3ff],
      isPaper,
      dpr,
      sizeScale: isPaper ? 0.55 : 0.9
    });
    scene.add(stars.points);

    const mirrorFloor = createObsidianMirrorFloor(isPaper, paletteMap[sectorRef.current]);
    mirrorFloor.group.position.y = -1.75;
    scene.add(mirrorFloor.group);

    // Subtle key/rim lights for PBR gold metals
    const keyL = new THREE.DirectionalLight(0xfff4d6, isPaper ? 1.5 : 1.3);
    keyL.position.set(8, 12, 8);
    const rimL = new THREE.DirectionalLight(0x6bdcff, isPaper ? 0.45 : 1.0);
    rimL.position.set(-8, 6, -6);
    scene.add(keyL, rimL);

    const showcase = new THREE.Group();
    showcase.position.set(w0 >= 960 ? 2.15 : 0, 0.28, 0);
    scene.add(showcase);

    // Expanding floor/center energy shockwave ring on sculpture change
    const swapRingMat = track(
      new THREE.MeshBasicMaterial({
        color: isPaper ? 0xd9480f : 0x5ce1ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    const swapRing = new THREE.Mesh(track(new THREE.RingGeometry(0.95, 1.08, 72)), swapRingMat);
    swapRing.rotation.x = -Math.PI / 2;
    swapRing.position.set(showcase.position.x, -1.72, 0);
    scene.add(swapRing);

    const goldPBR = track(
      new THREE.MeshPhysicalMaterial({
        color: isPaper ? 0xd9480f : 0xffd180,
        metalness: 0.9,
        roughness: 0.14,
        clearcoat: 1.0,
        emissive: new THREE.Color(isPaper ? 0xd9480f : 0xffbd5e),
        emissiveIntensity: isPaper ? 0.08 : 0.28
      })
    );
    const cyanGlass = track(createCrystalGlassMaterial(isPaper ? 0x1d4ed8 : 0x3ad6ff, isPaper, isPaper ? 0x1d4ed8 : 0xfff0cc));
    const goldGlass = track(createCrystalGlassMaterial(isPaper ? 0xd9480f : 0xffc668, isPaper, isPaper ? 0xd9480f : 0xffffff));
    const emeraldGlass = track(createCrystalGlassMaterial(isPaper ? 0x0d9488 : 0x4ef2be, isPaper, isPaper ? 0x0d9488 : 0xe4fff8));
    const roseGlass = track(createCrystalGlassMaterial(isPaper ? 0xbe123c : 0xff7eb3, isPaper, isPaper ? 0xbe123c : 0xffe4f0));
    const cyanBeam = track(createPlasmaBeamMaterial(isPaper ? 0x1d4ed8 : 0x5ce1ff, isPaper));
    const goldBeam = track(createPlasmaBeamMaterial(isPaper ? 0xd9480f : 0xffd180, isPaper));
    const emeraldBeam = track(createPlasmaBeamMaterial(isPaper ? 0x0d9488 : 0x5ef2c4, isPaper));
    const goldRay = track(createVolumetricGodRayMaterial(isPaper ? 0xd9480f : 0xffd180, isPaper, 0.56));
    const emeraldRay = track(createVolumetricGodRayMaterial(isPaper ? 0x0d9488 : 0x5ef2c4, isPaper, 0.54));

    const sculptures: Record<LabId, THREE.Group> = {} as Record<LabId, THREE.Group>;

    // 1. pi: Colossal Gold Astrolabe + 24-gon + Helical Leibniz Ribbon
    {
      const g = new THREE.Group();
      const r1 = new THREE.Mesh(track(new THREE.TorusGeometry(2.05, 0.055, 20, 96)), goldPBR);
      const r2 = new THREE.Mesh(track(new THREE.TorusGeometry(2.42, 0.025, 14, 96)), cyanBeam);
      r2.rotation.set(0.68, 0.35, 0);
      const polyPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        polyPts.push(new THREE.Vector3(Math.cos(a) * 2.02, Math.sin(a) * 2.02, 0));
      }
      g.add(new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(polyPts)), track(new THREE.LineBasicMaterial({ color: isPaper ? 0xd9480f : 0xfff0c8 }))));
      const hPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const u = i / 48;
        const rad = 1.45 * (1 - u * 0.72);
        hPts.push(new THREE.Vector3(Math.cos(u * 16) * rad, -1.5 + u * 3.1, Math.sin(u * 16) * rad));
      }
      g.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hPts), 72, 0.045, 10, false)), cyanBeam));
      g.add(r1, r2);
      sculptures.pi = g;
    }
    // 2. e: Solar Core + Golden-Spiral Ascending Energy Ribbons + Crown
    {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(track(new THREE.SphereGeometry(0.62, 32, 32)), goldPBR));
      g.add(new THREE.Mesh(track(new THREE.CylinderGeometry(0.68, 0.25, 3.6, 28, 1, true)), goldRay));
      for (let k = 0; k < 6; k++) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 28; i++) {
          const u = i / 28;
          const a = (k / 6) * Math.PI * 2 + u * 2.8;
          const r = 0.75 + u * 1.35;
          pts.push(new THREE.Vector3(Math.cos(a) * r, -1.35 + u * 2.85, Math.sin(a) * r));
        }
        g.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.042, 10, false)), k % 2 === 0 ? goldBeam : cyanBeam));
      }
      const crown = new THREE.Mesh(track(new THREE.TorusGeometry(1.78, 0.036, 16, 80)), emeraldBeam);
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 1.45;
      g.add(crown);
      sculptures.e = g;
    }
    // 3. integral: 14 Fresnel Crystal Glass Monoliths + Blazing Sine Tube
    {
      const g = new THREE.Group();
      const box = track(new THREE.BoxGeometry(0.28, 1, 0.95));
      const wavePts: THREE.Vector3[] = [];
      for (let i = 0; i < 12; i++) {
        const u = (i + 0.5) / 12;
        const x = (u - 0.5) * 4.4;
        const hgt = 0.28 + Math.sin(u * Math.PI) * 2.85;
        const m = new THREE.Mesh(box, i % 3 === 0 ? cyanGlass : goldGlass);
        m.scale.y = hgt;
        m.position.set(x, hgt * 0.5 - 1.65, 0);
        g.add(m);
      }
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        wavePts.push(new THREE.Vector3((u - 0.5) * 4.6, Math.sin(u * Math.PI) * 2.9 - 1.62, 0));
      }
      g.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wavePts), 64, 0.068, 12, false)), cyanBeam));
      sculptures.integral = g;
    }
    // 4. derivative: Wave Ribbon Sliced by Golden Tangent Laser Plane
    {
      const g = new THREE.Group();
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const x = (u - 0.5) * 4.6;
        pts.push(new THREE.Vector3(x, Math.sin(x * 1.15) * 1.35, 0));
      }
      g.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.075, 12, false)), cyanBeam));
      const tanBeam = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.036, 4.6, 12, 1, true)), goldBeam);
      tanBeam.rotation.z = -0.68;
      const blade = new THREE.Mesh(track(new THREE.PlaneGeometry(3.2, 1.4)), goldGlass);
      blade.rotation.set(0.32, 0, 0.88);
      g.add(tanBeam, blade);
      sculptures.derivative = g;
    }
    // 5. root: Twin Holographic Walls Closing on Emerald Singularity Pillar
    {
      const g = new THREE.Group();
      const wGeo = track(new THREE.PlaneGeometry(2.6, 3.2));
      const wL = new THREE.Mesh(wGeo, cyanGlass);
      const wR = new THREE.Mesh(wGeo, cyanGlass);
      wL.rotation.y = Math.PI / 2; wL.position.x = -1.25;
      wR.rotation.y = Math.PI / 2; wR.position.x = 1.25;
      const ray = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.48, 3.8, 24, 1, true)), emeraldRay);
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 36; i++) {
        const u = (i / 36 - 0.5) * 2.4;
        pts.push(new THREE.Vector3(u * 1.9, (u * u * u - u) * 1.6, 0));
      }
      g.add(wL, wR, ray, new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, 0.068, 12, false)), goldBeam));
      sculptures.root = g;
    }
    // 6. extremum: Parabolic Crystal Valley Pierced by Colossal Golden God-Ray
    {
      const g = new THREE.Group();
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 36; i++) {
        const u = (i / 36 - 0.5) * 4.4;
        pts.push(new THREE.Vector3(u, u * u * 0.42 - 1.35, 0));
      }
      g.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, 0.072, 12, false)), cyanBeam));
      const pillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.72, 4.4, 28, 1, true)), goldRay);
      pillar.position.y = 0.65;
      const flare = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 24, 24)), goldPBR);
      flare.position.y = -1.35;
      g.add(pillar, flare);
      sculptures.extremum = g;
    }
    // 7. linear: Cathedral Dichroic Glass Planes + Laser Beams + Gold Gyroscope
    {
      const g = new THREE.Group();
      const pGeo = track(new THREE.PlaneGeometry(3.4, 3.4));
      [goldGlass, cyanGlass, roseGlass].forEach((m, i) => {
        const pl = new THREE.Mesh(pGeo, m);
        pl.rotation.set(i === 0 ? 0.25 : i === 1 ? 1.1 : -0.65, i * 1.02, 0);
        g.add(pl);
      });
      const bGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 4.2, 12, 1, true));
      const l1 = new THREE.Mesh(bGeo, emeraldBeam); l1.rotation.z = 0.45;
      const l2 = new THREE.Mesh(bGeo, goldBeam); l2.rotation.x = 0.92;
      g.add(l1, l2, new THREE.Mesh(track(new THREE.TorusGeometry(0.75, 0.04, 16, 64)), goldPBR));
      sculptures.linear = g;
    }
    // 8. quadratic: Vertical Parabola × Complex Polar Disc + Twin Helical Spires
    {
      const g = new THREE.Group();
      const pPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 32; i++) {
        const u = (i / 32 - 0.5) * 3.2;
        pPts.push(new THREE.Vector3(u, u * u * 0.65 + 0.55, 0));
      }
      g.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pPts), 48, 0.068, 12, false)), cyanBeam));
      const discRing = new THREE.Mesh(track(new THREE.TorusGeometry(2.05, 0.03, 14, 72)), goldPBR);
      discRing.rotation.x = Math.PI / 2; discRing.position.y = -0.9;
      g.add(discRing);
      [1, -1].forEach((sgn) => {
        const sPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 28; i++) {
          const u = i / 28;
          sPts.push(new THREE.Vector3(Math.sin(u * Math.PI * 3) * 0.24 * Math.sin(u * Math.PI), 0.55 - u * 1.45, sgn * u * 1.55));
        }
        g.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sPts), 44, 0.046, 10, false)), sgn > 0 ? goldBeam : emeraldBeam));
      });
      sculptures.quadratic = g;
    }
    // 9. matrix: Colossal Iridescent Crystal Parallelepiped + Deformed Cage
    {
      const g = new THREE.Group();
      const cube = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 2.15, 2.15)), emeraldGlass);
      cube.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(cube.geometry)), track(new THREE.LineBasicMaterial({ color: isPaper ? 0xd9480f : 0xffdf9a }))));
      cube.rotation.set(0.35, 0.6, 0.15);
      const cage = new THREE.Mesh(track(new THREE.BoxGeometry(2.9, 2.9, 2.9)), track(new THREE.MeshBasicMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff, wireframe: true, transparent: true, opacity: 0.2 })));
      g.add(cube, cage);
      sculptures.matrix = g;
    }
    // 10. base: Optical Crystal Dispersion Triangular Prism + Spectral Laser Fan
    {
      const g = new THREE.Group();
      const prism = new THREE.Mesh(track(new THREE.CylinderGeometry(1.38, 1.38, 2.2, 3)), cyanGlass);
      prism.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(prism.geometry)), track(new THREE.LineBasicMaterial({ color: isPaper ? 0x1d4ed8 : 0xffffff, transparent: true, opacity: 0.65 }))));
      const inRay = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 2.8, 12, 1, true)), goldBeam);
      inRay.rotation.z = Math.PI / 2; inRay.position.set(-1.95, 0.12, 0);
      [0.32, 0.12, -0.08, -0.28, -0.46].forEach((ang, idx) => {
        const out = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 2.9, 10, 1, true)), idx % 2 === 0 ? cyanBeam : emeraldBeam);
        out.rotation.z = Math.PI / 2 + ang;
        out.position.set(1.85, -ang * 1.4, 0);
        g.add(out);
      });
      g.add(prism, inRay);
      sculptures.base = g;
    }
    // 11. high: Colossal PBR Liquid-Gold 3D Infinity Möbius Ribbon + Helix Filament
    {
      const g = new THREE.Group();
      const infCurve = makeInfinityCurve(1.15);
      g.add(new THREE.Mesh(track(new THREE.TubeGeometry(infCurve, 96, 0.15, 20, true)), goldPBR));
      const pillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.52, 4.0, 24, 1, true)), emeraldRay);
      g.add(pillar);
      const rA = new THREE.Mesh(track(new THREE.TorusGeometry(2.55, 0.025, 14, 96)), cyanBeam);
      rA.rotation.x = 1.05;
      g.add(rA);
      sculptures.high = g;
    }

    ALL_LABS.forEach((id) => {
      sculptures[id].visible = id === labRef.current;
      sculptures[id].scale.setScalar(id === labRef.current ? 1 : 0.01);
      showcase.add(sculptures[id]);
    });

    let curActive: LabId = labRef.current;
    let swapShock = 1;

    let raf = 0;
    const t0 = performance.now();

    const tick = (now: number) => {
      const t = reduced ? 0.8 : Math.max(0, (now - t0) * 0.001);
      const targetLab = labRef.current;
      const targetSector = sectorRef.current;

      if (targetLab !== curActive) {
        curActive = targetLab;
        swapShock = 0;
      }

      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.04;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.04;

      nebula.setTint(paletteMap[targetSector]);
      nebula.tick(t, 0.05);
      mirrorFloor.setAccent(paletteMap[targetSector]);
      stars.material.uniforms.uTime.value = t;
      stars.points.rotation.y = t * 0.012;
      shaderMats.forEach((m) => {
        m.uniforms.uTime.value = t;
      });

      ALL_LABS.forEach((id) => {
        const g = sculptures[id];
        const isOn = id === curActive;
        const sTarget = isOn ? 1.08 : 0.01;
        g.scale.lerp(new THREE.Vector3(sTarget, sTarget, sTarget), 0.14);
        g.visible = g.scale.x > 0.04;
        if (g.visible) {
          g.rotation.y = t * 0.28;
          g.position.y = Math.sin(t * 0.9) * 0.12;
        }
      });

      if (swapShock < 1) {
        swapShock = Math.min(1, swapShock + 0.032);
        swapRing.scale.setScalar(1.0 + swapShock * 5.2);
        (swapRingMat.color as THREE.Color).setHex(paletteMap[targetSector]);
        swapRingMat.opacity = (1 - swapShock) * 0.55;
      } else {
        swapRingMat.opacity = 0;
      }

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, 1.35 + mouseRef.current.x * 1.1, 0.05);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 1.25 - mouseRef.current.y * 0.48, 0.05);
      camera.lookAt(w0 >= 960 ? 1.0 : 0, 0.12, 0);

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
      showcase.position.x = nw >= 960 ? 2.15 : 0;
      swapRing.position.x = showcase.position.x;
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      mirrorFloor.dispose();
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
