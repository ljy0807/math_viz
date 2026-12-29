import * as THREE from 'three';
import type { PaletteColors } from '../../../types/math';
import { clamp } from '../../../utils/format';
import { createBokehStarfield } from '../cinemaKit';
import type { SceneController, ScenePayload } from './types';

/** integral3d: Translucent Crystal Glass Riemann Prisms rising from Floor + Glowing C++ Curve Tube */
export function buildIntegral3DScene(scene: THREE.Scene, pal: PaletteColors, dpr: number): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const group = new THREE.Group();
  scene.add(group);
  const dynamicMeshes: THREE.Object3D[] = [];
  let lastKey = '';

  const prismGeo = track(new THREE.BoxGeometry(1, 1, 1.3));
  const rimGeo = track(new THREE.EdgesGeometry(prismGeo));
  const posMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pal.primary),
      metalness: 0.14,
      roughness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: isPaper ? 0.44 : 0.48,
      emissive: new THREE.Color(pal.primary),
      emissiveIntensity: isPaper ? 0.06 : 0.24
    })
  );
  const negMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pal.race),
      metalness: 0.14,
      roughness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: isPaper ? 0.44 : 0.48,
      emissive: new THREE.Color(pal.race),
      emissiveIntensity: isPaper ? 0.06 : 0.24
    })
  );
  const edgeMat = track(new THREE.LineBasicMaterial({ color: isPaper ? 0xd9480f : 0xffdf9a, transparent: true, opacity: isPaper ? 0.55 : 0.85 }));

  const motes = createBokehStarfield({
    count: 140,
    radius: 6.5,
    colors: isPaper ? [0x0d9488, 0xd9480f] : [0x5ef2c4, 0xffd180, 0x5ce1ff],
    isPaper,
    dpr,
    sizeScale: 0.65
  });
  scene.add(motes.points);

  const rebuild = (payload: ScenePayload) => {
    dynamicMeshes.forEach((m) => {
      group.remove(m);
      if ((m as THREE.Mesh).geometry && (m as THREE.Mesh).geometry !== prismGeo && (m as THREE.Mesh).geometry !== rimGeo) {
        (m as THREE.Mesh).geometry.dispose();
      }
      if ((m as THREE.Mesh).material && (m as THREE.Mesh).material !== posMat && (m as THREE.Mesh).material !== negMat && (m as THREE.Mesh).material !== edgeMat) {
        ((m as THREE.Mesh).material as THREE.Material).dispose();
      }
    });
    dynamicMeshes.length = 0;

    const id = payload.integralData;
    if (!id) return;
    const res = id.response;
    const item = res.race[clamp(id.activeIndex, 0, res.race.length - 1)];
    const spanX = Math.max(1e-6, res.b - res.a);
    const midX = (res.a + res.b) * 0.5;
    let maxY = 1e-4;
    if (id.curve && id.curve.count > 0) {
      for (let i = 0; i < id.curve.count; i++) {
        const y = id.curve.points[i * 2 + 1];
        if (Number.isFinite(y)) maxY = Math.max(maxY, Math.abs(y));
      }
    }
    for (const s of item.slices) {
      if (s.y !== null && Number.isFinite(s.y)) maxY = Math.max(maxY, Math.abs(s.y));
    }

    const toWX = (x: number) => ((x - midX) / spanX) * 8.2;
    const toWY = (y: number) => (y / maxY) * 3.8;

    // 3D Crystal Riemann Prisms strictly from C++ race[frameIndex].slices
    item.slices.slice(0, 64).forEach((s) => {
      if (s.x === null || s.w === null || s.y === null || !Number.isFinite(s.y)) return;
      const bw = Math.max(0.06, (s.w / spanX) * 8.2 * 0.9);
      const bh = Math.max(0.04, Math.abs(toWY(s.y)));
      const mesh = new THREE.Mesh(prismGeo, s.y >= 0 ? posMat : negMat);
      mesh.scale.set(bw, bh, 1.0);
      mesh.position.set(toWX(s.x), s.y >= 0 ? bh * 0.5 : -bh * 0.5, 0);
      const edges = new THREE.LineSegments(rimGeo, edgeMat);
      mesh.add(edges);
      group.add(mesh);
      dynamicMeshes.push(mesh);
    });

    // 3D Glowing Sapphire Curve Tube strictly from C++ HEAPF64 curve buffer
    if (id.curve && id.curve.count >= 4) {
      const pts: THREE.Vector3[] = [];
      const step = Math.max(1, Math.floor(id.curve.count / 96));
      for (let i = 0; i < id.curve.count; i += step) {
        const cx = id.curve.points[i * 2];
        const cy = id.curve.points[i * 2 + 1];
        if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue;
        pts.push(new THREE.Vector3(toWX(cx), toWY(cy), 0));
      }
      if (pts.length >= 2) {
        const tubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.065, 12, false);
        const tubeMat = new THREE.MeshPhysicalMaterial({
          color: isPaper ? 0x1d4ed8 : 0x5ce1ff,
          emissive: new THREE.Color(isPaper ? 0x1d4ed8 : 0x5ce1ff),
          emissiveIntensity: isPaper ? 0.14 : 0.95,
          roughness: 0.12
        });
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        group.add(tube);
        dynamicMeshes.push(tube);
      }
    }
  };

  return {
    needsFloor: true,
    accentHex: isPaper ? 0x0d9488 : 0x5ef2c4,
    defaultOrbit: { yaw: 0.42, pitch: 0.34, dist: 10.6 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      motes.material.uniforms.uTime.value = t;
      motes.points.position.y = 1.6 + Math.sin(t * 0.4) * 0.25;
      motes.points.rotation.y = t * 0.06;
      const id = payload.integralData;
      const key = id ? `${id.response.a}_${id.response.b}_${id.activeIndex}_${id.response.id}_${id.response.n}` : '';
      if (key !== lastKey) {
        lastKey = key;
        rebuild(payload);
      }
      lookTarget.set(0, 1.4, 0);
    },
    dispose: () => {
      motes.dispose();
      dynamicMeshes.forEach((m) => {
        if ((m as THREE.Mesh).geometry && (m as THREE.Mesh).geometry !== prismGeo && (m as THREE.Mesh).geometry !== rimGeo) {
          (m as THREE.Mesh).geometry.dispose();
        }
        if ((m as THREE.Mesh).material && (m as THREE.Mesh).material !== posMat && (m as THREE.Mesh).material !== negMat && (m as THREE.Mesh).material !== edgeMat) {
          ((m as THREE.Mesh).material as THREE.Material).dispose();
        }
      });
      disposables.forEach((d) => d.dispose());
    }
  };
}

/** quadratic3d: Vertical Real Parabola × Horizontal Complex ℂ Astrolabe + Helical Conjugate Root Spires */
export function buildQuadratic3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // Horizontal Complex ℂ Polar Astrolabe Disc on y = 0
  const discGroup = new THREE.Group();
  [1.4, 2.8, 4.2].forEach((r, idx) => {
    const ring = new THREE.Mesh(
      track(new THREE.TorusGeometry(r, 0.016, 10, 96)),
      track(new THREE.MeshBasicMaterial({ color: isPaper ? (idx === 1 ? 0xd9480f : 0x1d4ed8) : (idx === 1 ? 0xffd180 : 0x5ce1ff), transparent: true, opacity: isPaper ? 0.25 : 0.34 }))
    );
    ring.rotation.x = Math.PI / 2;
    discGroup.add(ring);
  });
  scene.add(discGroup);

  const dynGroup = new THREE.Group();
  scene.add(dynGroup);
  const dynItems: THREE.Object3D[] = [];
  let lastKey = '';

  const clearDyn = () => {
    dynItems.forEach((obj) => {
      dynGroup.remove(obj);
      obj.traverse((ch) => {
        const m = ch as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) (m.material as THREE.Material).dispose();
      });
    });
    dynItems.length = 0;
  };

  const rebuild = (payload: ScenePayload) => {
    clearDyn();
    const qd = payload.quadraticData;
    if (!qd) return;
    const res = qd.response;
    const maxMag = Math.max(2.2, Math.abs(res.re1) * 1.4, Math.abs(res.im1) * 1.4, res.vertexY !== null ? Math.abs(res.vertexY) * 0.7 : 2.2);
    const scale = 3.8 / maxMag;
    const toX = (x: number) => clamp(x * scale, -6, 6);
    const toY = (y: number) => clamp(y * scale * 0.72, -4.5, 5.2);
    const toZ = (im: number) => clamp(im * scale, -6, 6);

    // Real-axis parabola curve (strictly from C++ HEAPF64 curve buffer)
    if (qd.curve && qd.curve.count >= 4) {
      const pts: THREE.Vector3[] = [];
      const step = Math.max(1, Math.floor(qd.curve.count / 96));
      for (let i = 0; i < qd.curve.count; i += step) {
        const x = qd.curve.points[i * 2];
        const y = qd.curve.points[i * 2 + 1];
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        if (Math.abs(y * scale * 0.72) > 5.8) continue;
        pts.push(new THREE.Vector3(toX(x), toY(y), 0));
      }
      if (pts.length >= 2) {
        const pMesh = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 88, 0.065, 12, false),
          new THREE.MeshPhysicalMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff, emissive: new THREE.Color(isPaper ? 0x1d4ed8 : 0x5ce1ff), emissiveIntensity: isPaper ? 0.14 : 0.9, roughness: 0.15 })
        );
        dynGroup.add(pMesh);
        dynItems.push(pMesh);
      }
    }

    // Vertex beacon
    const vx = res.vertexFinite && res.vertexX !== null ? toX(res.vertexX) : 0;
    const vy = res.vertexFinite && res.vertexY !== null ? toY(res.vertexY) : 0;
    const vPos = new THREE.Vector3(vx, vy, 0);
    if (res.vertexFinite) {
      const vOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 24, 24),
        new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xd9480f : 0xffd180, emissive: new THREE.Color(isPaper ? 0xd9480f : 0xffd180), emissiveIntensity: isPaper ? 0.18 : 0.95 })
      );
      vOrb.position.copy(vPos);
      dynGroup.add(vOrb);
      dynItems.push(vOrb);
    }

    // Roots on the horizontal Re-Im plane (z = Im)
    const roots = res.kind === 1
      ? [{ re: res.re1, im: res.im1, c: isPaper ? 0x0d9488 : 0x5ef2c4 }]
      : [
          { re: res.re1, im: res.im1, c: isPaper ? 0xd9480f : 0xffd180 },
          { re: res.re2, im: res.im2, c: isPaper ? 0x0d9488 : 0x5ef2c4 }
        ];

    roots.forEach((rt, i) => {
      const rPos = new THREE.Vector3(toX(rt.re), 0, toZ(rt.im));
      const rOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 24, 24),
        new THREE.MeshPhysicalMaterial({ color: rt.c, emissive: new THREE.Color(rt.c), emissiveIntensity: isPaper ? 0.16 : 1.0, roughness: 0.12 })
      );
      rOrb.position.copy(rPos);
      const rHalo = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.024, 12, 48),
        new THREE.MeshBasicMaterial({ color: rt.c, transparent: true, opacity: 0.85 })
      );
      rHalo.rotation.x = Math.PI / 2;
      rHalo.position.copy(rPos);
      dynGroup.add(rOrb, rHalo);
      dynItems.push(rOrb, rHalo);

      // Vector from origin on Re-Im plane
      const vecLine = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), rPos]), 16, 0.032, 8, false),
        new THREE.MeshBasicMaterial({ color: rt.c, transparent: true, opacity: 0.85 })
      );
      dynGroup.add(vecLine);
      dynItems.push(vecLine);

      // Conjugate complex root helical spire connecting vertex directly to complex root!
      if (res.kind === 0) {
        const sPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 36; k++) {
          const u = k / 36;
          const base = new THREE.Vector3().lerpVectors(vPos, rPos, u);
          const env = Math.sin(u * Math.PI);
          base.x += Math.cos(u * Math.PI * 4 + i * Math.PI) * 0.24 * env;
          sPts.push(base);
        }
        const spire = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sPts), 48, 0.038, 10, false),
          new THREE.MeshPhysicalMaterial({ color: rt.c, emissive: new THREE.Color(rt.c), emissiveIntensity: isPaper ? 0.12 : 0.78, roughness: 0.16 })
        );
        dynGroup.add(spire);
        dynItems.push(spire);
      }
    });
  };

  return {
    needsFloor: true,
    accentHex: isPaper ? 0x1d4ed8 : 0x98b4ff,
    defaultOrbit: { yaw: 0.62, pitch: 0.44, dist: 10.6 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      discGroup.rotation.y = t * 0.08;
      const qd = payload.quadraticData;
      const key = qd ? `${qd.response.a}_${qd.response.b}_${qd.response.c}` : '';
      if (key !== lastKey) {
        lastKey = key;
        rebuild(payload);
      }
      lookTarget.set(0, 0.9, 0);
    },
    dispose: () => {
      clearDyn();
      disposables.forEach((d) => d.dispose());
    }
  };
}

/** pi3d: Golden Astronomical Inscribed n-gon Astrolabe + 3D Helical Leibniz Convergence Ribbon */
export function buildPi3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const astroGroup = new THREE.Group();
  astroGroup.position.set(-2.4, 0.3, 0);
  const outerRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(2.35, 0.042, 18, 120)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff, metalness: 0.85, roughness: 0.18, clearcoat: 1.0 }))
  );
  const gyroRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(2.68, 0.018, 12, 120)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xd9480f : 0xffd180, metalness: 0.88, roughness: 0.16 }))
  );
  gyroRing.rotation.x = 0.72;
  astroGroup.add(outerRing, gyroRing);
  scene.add(astroGroup);

  let polyMesh: THREE.Line | null = null;
  let ribbonMesh: THREE.Mesh | null = null;
  const piRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.95, 0.032, 14, 96)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0x0d9488 : 0x5ef2c4, emissive: new THREE.Color(isPaper ? 0x0d9488 : 0x5ef2c4), emissiveIntensity: isPaper ? 0.12 : 0.78 }))
  );
  piRing.position.set(2.55, 0.3, 0);
  piRing.rotation.x = Math.PI / 2;
  scene.add(piRing);

  let lastKey = '';

  const rebuild = (payload: ScenePayload) => {
    if (polyMesh) {
      astroGroup.remove(polyMesh);
      polyMesh.geometry.dispose();
      (polyMesh.material as THREE.Material).dispose();
      polyMesh = null;
    }
    if (ribbonMesh) {
      scene.remove(ribbonMesh);
      ribbonMesh.geometry.dispose();
      (ribbonMesh.material as THREE.Material).dispose();
      ribbonMesh = null;
    }
    const pd = payload.piData;
    if (!pd) return;
    const res = pd.response;
    const cf = res.inscribed[clamp(pd.activeIndex, 0, res.inscribed.length - 1)];
    const n = Math.min(cf.n, 180);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * 2.35, Math.sin(a) * 2.35, 0));
    }
    polyMesh = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: isPaper ? 0xd9480f : 0xffd180 })
    );
    astroGroup.add(polyMesh);

    // 3D Helical Leibniz convergence ribbon spiraling toward the emerald pi target ring!
    const lfIdx = clamp(pd.activeIndex, 1, res.leibniz.length - 1);
    const rPts: THREE.Vector3[] = [];
    for (let i = 0; i <= lfIdx; i++) {
      const u = i / Math.max(1, res.leibniz.length - 1);
      const err = res.leibniz[i].value - res.exactPi;
      const ang = i * 0.65;
      const rad = 0.25 + Math.abs(err) * 2.4;
      rPts.push(new THREE.Vector3(2.55 + Math.cos(ang) * rad, -2.2 + u * 5.0, Math.sin(ang) * rad));
    }
    if (rPts.length >= 2) {
      ribbonMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rPts), 84, 0.055, 10, false),
        new THREE.MeshPhysicalMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff, emissive: new THREE.Color(isPaper ? 0x1d4ed8 : 0x5ce1ff), emissiveIntensity: isPaper ? 0.14 : 0.85, roughness: 0.14 })
      );
      scene.add(ribbonMesh);
    }
  };

  return {
    needsFloor: false,
    accentHex: isPaper ? 0x1d4ed8 : 0x5ce1ff,
    defaultOrbit: { yaw: 0.25, pitch: 0.22, dist: 10.6 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      const pd = payload.piData;
      const key = pd ? `${pd.activeIndex}_${pd.response.inscribed.length}_${pd.response.leibniz.length}` : '';
      if (key !== lastKey) {
        lastKey = key;
        rebuild(payload);
      }
      gyroRing.rotation.y = t * 0.28;
      astroGroup.rotation.y = Math.sin(t * 0.22) * 0.18;
      piRing.scale.setScalar(1 + Math.sin(t * 2.2) * 0.04);
      lookTarget.set(0.15, 0.25, 0);
    },
    dispose: () => {
      if (polyMesh) { polyMesh.geometry.dispose(); (polyMesh.material as THREE.Material).dispose(); }
      if (ribbonMesh) { ribbonMesh.geometry.dispose(); (ribbonMesh.material as THREE.Material).dispose(); }
      disposables.forEach((d) => d.dispose());
    }
  };
}
