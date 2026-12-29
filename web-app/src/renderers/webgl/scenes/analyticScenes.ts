import * as THREE from 'three';
import type { PaletteColors } from '../../../types/math';
import { clamp } from '../../../utils/format';
import {
  createBokehStarfield,
  createCrystalGlassMaterial,
  createPlasmaBeamMaterial
} from '../cinemaKit';
import type { SceneController, ScenePayload } from './types';

/** integral3d: Translucent Fresnel Crystal Glass Riemann Prisms (ZERO Lego blocks!) + Blazing Plasma Spline */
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

  const prismGeo = track(new THREE.BoxGeometry(1, 1, 1.38));
  const rimGeo = track(new THREE.EdgesGeometry(prismGeo));
  const capGeo = track(new THREE.PlaneGeometry(1, 1.38));
  capGeo.rotateX(-Math.PI / 2);

  const posMat = track(createCrystalGlassMaterial(isPaper ? 0xd9480f : 0x35c9ff, isPaper, isPaper ? 0xd9480f : 0xffdf9a));
  const negMat = track(createCrystalGlassMaterial(isPaper ? 0xbe123c : 0xff7eb3, isPaper, isPaper ? 0xbe123c : 0xffe4f0));
  const capMat = track(
    new THREE.MeshBasicMaterial({
      color: isPaper ? 0xd9480f : 0xffebba,
      transparent: true,
      opacity: isPaper ? 0.55 : 0.72,
      blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  const edgeMat = track(new THREE.LineBasicMaterial({ color: isPaper ? 0xd9480f : 0x9cecff, transparent: true, opacity: isPaper ? 0.55 : 0.85 }));
  const tubeMat = track(createPlasmaBeamMaterial(isPaper ? 0x1d4ed8 : 0x5ce1ff, isPaper));

  const motes = createBokehStarfield({
    count: 180, radius: 6.5, colors: isPaper ? [0x0d9488, 0xd9480f] : [0x5ef2c4, 0xffd180, 0x5ce1ff],
    isPaper, dpr, sizeScale: 0.65
  });
  scene.add(motes.points);

  const rebuild = (payload: ScenePayload) => {
    dynamicMeshes.forEach((m) => {
      group.remove(m);
      if ((m as THREE.Mesh).geometry && (m as THREE.Mesh).geometry !== prismGeo && (m as THREE.Mesh).geometry !== rimGeo && (m as THREE.Mesh).geometry !== capGeo) {
        (m as THREE.Mesh).geometry.dispose();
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

    const toWX = (x: number) => ((x - midX) / spanX) * 8.4;
    const toWY = (y: number) => (y / maxY) * 4.1;

    item.slices.slice(0, 64).forEach((s) => {
      if (s.x === null || s.w === null || s.y === null || !Number.isFinite(s.y)) return;
      const bw = Math.max(0.06, (s.w / spanX) * 8.4 * 0.88);
      const bh = Math.max(0.04, Math.abs(toWY(s.y)));
      const mesh = new THREE.Mesh(prismGeo, s.y >= 0 ? posMat : negMat);
      mesh.scale.set(bw, bh, 1.0);
      mesh.position.set(toWX(s.x), s.y >= 0 ? bh * 0.5 : -bh * 0.5, 0);
      mesh.add(new THREE.LineSegments(rimGeo, edgeMat));
      group.add(mesh);
      dynamicMeshes.push(mesh);

      // Luminous specular liquid meniscus cap on top of each crystal prism
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.scale.set(bw, 1, 1);
      cap.position.set(toWX(s.x), s.y >= 0 ? bh + 0.01 : -bh - 0.01, 0);
      group.add(cap);
      dynamicMeshes.push(cap);
    });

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
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.075, 14, false), tubeMat);
        group.add(tube);
        dynamicMeshes.push(tube);
      }
    }
  };

  return {
    needsFloor: true,
    floorY: -0.02,
    accentHex: isPaper ? 0x0d9488 : 0x5ce1ff,
    defaultOrbit: { yaw: 0.44, pitch: 0.28, dist: 10.4 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      posMat.uniforms.uTime.value = t;
      negMat.uniforms.uTime.value = t;
      tubeMat.uniforms.uTime.value = t;
      motes.material.uniforms.uTime.value = t;
      motes.points.position.y = 1.8 + Math.sin(t * 0.4) * 0.25;
      motes.points.rotation.y = t * 0.06;
      const id = payload.integralData;
      const key = id ? `${id.response.a}_${id.response.b}_${id.activeIndex}_${id.response.id}_${id.response.n}` : '';
      if (key !== lastKey) {
        lastKey = key;
        rebuild(payload);
      }
      lookTarget.set(0, 1.55, 0);
    },
    dispose: () => {
      motes.dispose();
      dynamicMeshes.forEach((m) => {
        if ((m as THREE.Mesh).geometry && (m as THREE.Mesh).geometry !== prismGeo && (m as THREE.Mesh).geometry !== rimGeo && (m as THREE.Mesh).geometry !== capGeo) {
          (m as THREE.Mesh).geometry.dispose();
        }
      });
      disposables.forEach((d) => d.dispose());
    }
  };
}

/** quadratic3d: Vertical Real Parabola × Horizontal Complex ℂ Astrolabe + Plasma Helical Root Spires */
export function buildQuadratic3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const discGroup = new THREE.Group();
  [1.4, 2.8, 4.2].forEach((r, idx) => {
    const ring = new THREE.Mesh(
      track(new THREE.TorusGeometry(r, 0.02, 12, 96)),
      track(new THREE.MeshBasicMaterial({ color: isPaper ? (idx === 1 ? 0xd9480f : 0x1d4ed8) : (idx === 1 ? 0xffd180 : 0x5ce1ff), transparent: true, opacity: isPaper ? 0.28 : 0.4 }))
    );
    ring.rotation.x = Math.PI / 2;
    discGroup.add(ring);
  });
  scene.add(discGroup);

  const cyanBeam = track(createPlasmaBeamMaterial(isPaper ? 0x1d4ed8 : 0x5ce1ff, isPaper));
  const goldBeam = track(createPlasmaBeamMaterial(isPaper ? 0xd9480f : 0xffd180, isPaper));
  const emBeam = track(createPlasmaBeamMaterial(isPaper ? 0x0d9488 : 0x5ef2c4, isPaper));

  const dynGroup = new THREE.Group();
  scene.add(dynGroup);
  const dynItems: THREE.Object3D[] = [];
  const spireCurves: { curve: THREE.CatmullRomCurve3; bead: THREE.Mesh; phase: number }[] = [];
  let lastKey = '';

  const clearDyn = () => {
    dynItems.forEach((obj) => {
      dynGroup.remove(obj);
      obj.traverse((ch) => {
        const m = ch as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material && m.material !== cyanBeam && m.material !== goldBeam && m.material !== emBeam) {
          (m.material as THREE.Material).dispose();
        }
      });
    });
    dynItems.length = 0;
    spireCurves.length = 0;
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

    if (qd.curve && qd.curve.count >= 4) {
      const pts: THREE.Vector3[] = [];
      const step = Math.max(1, Math.floor(qd.curve.count / 96));
      for (let i = 0; i < qd.curve.count; i += step) {
        const x = qd.curve.points[i * 2];
        const y = qd.curve.points[i * 2 + 1];
        if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(y * scale * 0.72) > 5.8) continue;
        pts.push(new THREE.Vector3(toX(x), toY(y), 0));
      }
      if (pts.length >= 2) {
        const pMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 88, 0.072, 12, false), cyanBeam);
        dynGroup.add(pMesh);
        dynItems.push(pMesh);
      }
    }

    const vx = res.vertexFinite && res.vertexX !== null ? toX(res.vertexX) : 0;
    const vy = res.vertexFinite && res.vertexY !== null ? toY(res.vertexY) : 0;
    const vPos = new THREE.Vector3(vx, vy, 0);
    if (res.vertexFinite) {
      const vOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 24, 24),
        new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xd9480f : 0xffd180, emissive: new THREE.Color(isPaper ? 0xd9480f : 0xffd180), emissiveIntensity: isPaper ? 0.18 : 1.05 })
      );
      vOrb.position.copy(vPos);
      dynGroup.add(vOrb);
      dynItems.push(vOrb);
    }

    const roots = res.kind === 1
      ? [{ re: res.re1, im: res.im1, c: isPaper ? 0x0d9488 : 0x5ef2c4, beam: emBeam }]
      : [
          { re: res.re1, im: res.im1, c: isPaper ? 0xd9480f : 0xffd180, beam: goldBeam },
          { re: res.re2, im: res.im2, c: isPaper ? 0x0d9488 : 0x5ef2c4, beam: emBeam }
        ];

    roots.forEach((rt, i) => {
      const rPos = new THREE.Vector3(toX(rt.re), 0, toZ(rt.im));
      const rOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 24, 24),
        new THREE.MeshPhysicalMaterial({ color: rt.c, emissive: new THREE.Color(rt.c), emissiveIntensity: isPaper ? 0.16 : 1.1, roughness: 0.1 })
      );
      rOrb.position.copy(rPos);
      const rHalo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.026, 12, 48), rt.beam);
      rHalo.rotation.x = Math.PI / 2;
      rHalo.position.copy(rPos);
      dynGroup.add(rOrb, rHalo);
      dynItems.push(rOrb, rHalo);

      const vecLine = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), rPos]), 16, 0.036, 8, false), rt.beam);
      dynGroup.add(vecLine);
      dynItems.push(vecLine);

      if (res.kind === 0) {
        const sPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 36; k++) {
          const u = k / 36;
          const base = new THREE.Vector3().lerpVectors(vPos, rPos, u);
          base.x += Math.cos(u * Math.PI * 4 + i * Math.PI) * 0.28 * Math.sin(u * Math.PI);
          sPts.push(base);
        }
        const curve = new THREE.CatmullRomCurve3(sPts);
        const spire = new THREE.Mesh(new THREE.TubeGeometry(curve, 52, 0.048, 12, false), rt.beam);
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        dynGroup.add(spire, bead);
        dynItems.push(spire, bead);
        spireCurves.push({ curve, bead, phase: i * 0.5 });
      }
    });
  };

  return {
    needsFloor: true,
    floorY: -0.02,
    accentHex: isPaper ? 0x1d4ed8 : 0x98b4ff,
    defaultOrbit: { yaw: 0.62, pitch: 0.38, dist: 10.2 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      cyanBeam.uniforms.uTime.value = t;
      goldBeam.uniforms.uTime.value = t;
      emBeam.uniforms.uTime.value = t;
      discGroup.rotation.y = t * 0.08;
      const qd = payload.quadraticData;
      const key = qd ? `${qd.response.a}_${qd.response.b}_${qd.response.c}` : '';
      if (key !== lastKey) {
        lastKey = key;
        rebuild(payload);
      }
      spireCurves.forEach((sc) => {
        sc.curve.getPoint((((t * 0.42 + sc.phase) % 1.0) + 1.0) % 1.0, sc.bead.position);
      });
      lookTarget.set(0, 0.9, 0);
    },
    dispose: () => {
      clearDyn();
      disposables.forEach((d) => d.dispose());
    }
  };
}

/** pi3d: Colossal PBR Gold Astrolabe + Inscribed n-gon + Helical Leibniz Plasma Ribbon */
export function buildPi3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const astroGroup = new THREE.Group();
  astroGroup.position.set(-2.35, 0.85, 0);
  const outerRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(2.35, 0.052, 18, 120)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff, metalness: 0.88, roughness: 0.14, clearcoat: 1.0 }))
  );
  const gyroRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(2.72, 0.028, 14, 120)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xd9480f : 0xffd180, metalness: 0.9, roughness: 0.14 }))
  );
  gyroRing.rotation.x = 0.72;
  astroGroup.add(outerRing, gyroRing);
  scene.add(astroGroup);

  const cyanBeam = track(createPlasmaBeamMaterial(isPaper ? 0x1d4ed8 : 0x5ce1ff, isPaper));
  const emBeam = track(createPlasmaBeamMaterial(isPaper ? 0x0d9488 : 0x5ef2c4, isPaper));
  const piRing = new THREE.Mesh(track(new THREE.TorusGeometry(1.05, 0.04, 16, 96)), emBeam);
  piRing.position.set(2.55, 0.85, 0);
  piRing.rotation.x = Math.PI / 2;
  scene.add(piRing);

  let polyMesh: THREE.Line | null = null;
  let ribbonMesh: THREE.Mesh | null = null;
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
      pts.push(new THREE.Vector3(Math.cos(a) * 2.32, Math.sin(a) * 2.32, 0));
    }
    polyMesh = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: isPaper ? 0xd9480f : 0xffd180 })
    );
    astroGroup.add(polyMesh);

    const lfIdx = clamp(pd.activeIndex, 1, res.leibniz.length - 1);
    const rPts: THREE.Vector3[] = [];
    for (let i = 0; i <= lfIdx; i++) {
      const u = i / Math.max(1, res.leibniz.length - 1);
      const err = res.leibniz[i].value - res.exactPi;
      const ang = i * 0.65;
      const rad = 0.25 + Math.abs(err) * 2.4;
      rPts.push(new THREE.Vector3(2.55 + Math.cos(ang) * rad, -1.7 + u * 5.0, Math.sin(ang) * rad));
    }
    if (rPts.length >= 2) {
      ribbonMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rPts), 84, 0.068, 12, false), cyanBeam);
      scene.add(ribbonMesh);
    }
  };

  return {
    needsFloor: true,
    floorY: -2.05,
    accentHex: isPaper ? 0x1d4ed8 : 0x5ce1ff,
    defaultOrbit: { yaw: 0.24, pitch: 0.18, dist: 10.6 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      cyanBeam.uniforms.uTime.value = t;
      emBeam.uniforms.uTime.value = t;
      const pd = payload.piData;
      const key = pd ? `${pd.activeIndex}_${pd.response.inscribed.length}_${pd.response.leibniz.length}` : '';
      if (key !== lastKey) {
        lastKey = key;
        rebuild(payload);
      }
      gyroRing.rotation.y = t * 0.28;
      astroGroup.rotation.y = Math.sin(t * 0.22) * 0.18;
      piRing.scale.setScalar(1 + Math.sin(t * 2.2) * 0.04);
      lookTarget.set(0.15, 0.65, 0);
    },
    dispose: () => {
      if (polyMesh) { polyMesh.geometry.dispose(); (polyMesh.material as THREE.Material).dispose(); }
      if (ribbonMesh) ribbonMesh.geometry.dispose();
      disposables.forEach((d) => d.dispose());
    }
  };
}
