import * as THREE from 'three';
import type { PaletteColors } from '../../../types/math';
import { clamp } from '../../../utils/format';
import {
  createCrystalGlassMaterial,
  createPlasmaBeamMaterial,
  createVolumetricGodRayMaterial,
  makeHologramTileTexture
} from '../cinemaKit';
import type { SceneController, ScenePayload } from './types';

/** derivative3d: 3D Sapphire Wave Ribbon + Pivoting Golden Secant/Tangent Cutting Plane & Blade */
export function buildDerivative3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const cyanBeam = track(createPlasmaBeamMaterial(isPaper ? 0x1d4ed8 : 0x5ce1ff, isPaper));
  const goldBeam = track(createPlasmaBeamMaterial(isPaper ? 0xd9480f : 0xffd180, isPaper));
  const goldGlass = track(createCrystalGlassMaterial(isPaper ? 0xd9480f : 0xffc668, isPaper, isPaper ? 0xd9480f : 0xffffff));

  const curveGroup = new THREE.Group();
  scene.add(curveGroup);
  let curveMesh: THREE.Mesh | null = null;
  let lastCurveKey = '';

  const blade = new THREE.Mesh(track(new THREE.PlaneGeometry(4.6, 1.8)), goldGlass);
  const laser = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.036, 6.2, 12, 1, true)), goldBeam);
  laser.rotation.z = Math.PI / 2;
  const pivotOrb = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.22, 24, 24)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xd9480f : 0xffd180, emissive: new THREE.Color(isPaper ? 0xd9480f : 0xffd180), emissiveIntensity: isPaper ? 0.2 : 1.0 }))
  );
  scene.add(blade, laser, pivotOrb);

  return {
    needsFloor: true,
    floorY: -2.2,
    accentHex: isPaper ? 0x1d4ed8 : 0x5ce1ff,
    defaultOrbit: { yaw: 0.42, pitch: 0.28, dist: 9.8 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      cyanBeam.uniforms.uTime.value = t;
      goldBeam.uniforms.uTime.value = t;
      goldGlass.uniforms.uTime.value = t;
      const dd = payload.derivativeData;
      if (!dd) return;
      const res = dd.response;
      const frame = res.frames[clamp(dd.activeIndex, 0, res.frames.length - 1)];

      const cKey = `${res.id}_${res.x}_${res.h}`;
      if (cKey !== lastCurveKey && dd.curve && dd.curve.count >= 4) {
        lastCurveKey = cKey;
        if (curveMesh) { curveGroup.remove(curveMesh); curveMesh.geometry.dispose(); curveMesh = null; }
        let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
        for (let i = 0; i < dd.curve.count; i++) {
          const x = dd.curve.points[i * 2];
          const y = dd.curve.points[i * 2 + 1];
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          xMin = Math.min(xMin, x); xMax = Math.max(xMax, x);
          yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
        }
        const spanX = Math.max(1e-4, xMax - xMin);
        const spanY = Math.max(1e-4, yMax - yMin);
        const pts: THREE.Vector3[] = [];
        const step = Math.max(1, Math.floor(dd.curve.count / 96));
        for (let i = 0; i < dd.curve.count; i += step) {
          const x = dd.curve.points[i * 2];
          const y = dd.curve.points[i * 2 + 1];
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          pts.push(new THREE.Vector3(((x - (xMin + xMax) * 0.5) / spanX) * 8.2, ((y - (yMin + yMax) * 0.5) / spanY) * 3.8, 0));
        }
        if (pts.length >= 2) {
          curveMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.075, 12, false), cyanBeam);
          curveGroup.add(curveMesh);
        }
      }

      const slopeAng = Math.atan(clamp(frame.value * 0.45, -2.2, 2.2));
      blade.rotation.z = slopeAng;
      laser.rotation.z = slopeAng + Math.PI / 2;
      lookTarget.set(0, 0, 0);
    },
    dispose: () => {
      if (curveMesh) curveMesh.geometry.dispose();
      disposables.forEach((d) => d.dispose());
    }
  };
}

/** root3d: Twin Cyan Holographic Containment Walls + Emerald Zero-Point Singularity Pillar */
export function buildRoot3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const cyanGlass = track(createCrystalGlassMaterial(isPaper ? 0x1d4ed8 : 0x35d6ff, isPaper, isPaper ? 0x1d4ed8 : 0xffffff));
  const goldBeam = track(createPlasmaBeamMaterial(isPaper ? 0xd9480f : 0xffd180, isPaper));
  const emRay = track(createVolumetricGodRayMaterial(isPaper ? 0x0d9488 : 0x5ef2c4, isPaper, 0.62));

  const wGeo = track(new THREE.PlaneGeometry(2.6, 5.2));
  const wallL = new THREE.Mesh(wGeo, cyanGlass);
  const wallR = new THREE.Mesh(wGeo, cyanGlass);
  wallL.rotation.y = Math.PI / 2;
  wallR.rotation.y = Math.PI / 2;
  const pillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.58, 5.8, 28, 1, true)), emRay);
  const lockOrb = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.24, 24, 24)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0x0d9488 : 0x5ef2c4, emissive: new THREE.Color(isPaper ? 0x0d9488 : 0x5ef2c4), emissiveIntensity: isPaper ? 0.18 : 1.1 }))
  );
  scene.add(wallL, wallR, pillar, lockOrb);

  const curveGroup = new THREE.Group();
  scene.add(curveGroup);
  let curveMesh: THREE.Mesh | null = null;
  let lastKey = '';
  let xMin = -3, xMax = 3;

  return {
    needsFloor: true,
    floorY: -2.4,
    accentHex: isPaper ? 0x0d9488 : 0x5ef2c4,
    defaultOrbit: { yaw: 0.45, pitch: 0.25, dist: 10.2 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      cyanGlass.uniforms.uTime.value = t;
      goldBeam.uniforms.uTime.value = t;
      emRay.uniforms.uTime.value = t;
      const rd = payload.rootData;
      if (!rd) return;
      const res = rd.response;
      const step = res.steps[clamp(rd.activeIndex, 0, res.steps.length - 1)];

      const key = `${res.root}_${res.iterations}`;
      if (key !== lastKey && rd.curve && rd.curve.count >= 4) {
        lastKey = key;
        if (curveMesh) { curveGroup.remove(curveMesh); curveMesh.geometry.dispose(); curveMesh = null; }
        xMin = Infinity; xMax = -Infinity;
        let maxY = 1e-4;
        for (let i = 0; i < rd.curve.count; i++) {
          const x = rd.curve.points[i * 2];
          const y = rd.curve.points[i * 2 + 1];
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          xMin = Math.min(xMin, x); xMax = Math.max(xMax, x);
          maxY = Math.max(maxY, Math.abs(y));
        }
        const spanX = Math.max(1e-4, xMax - xMin);
        const pts: THREE.Vector3[] = [];
        const stride = Math.max(1, Math.floor(rd.curve.count / 96));
        for (let i = 0; i < rd.curve.count; i += stride) {
          const x = rd.curve.points[i * 2];
          const y = rd.curve.points[i * 2 + 1];
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          pts.push(new THREE.Vector3(((x - (xMin + xMax) * 0.5) / spanX) * 8.4, (y / maxY) * 2.1, 0));
        }
        if (pts.length >= 2) {
          curveMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.072, 12, false), goldBeam);
          curveGroup.add(curveMesh);
        }
      }

      const spanX = Math.max(1e-4, xMax - xMin);
      const toX = (x: number) => clamp(((x - (xMin + xMax) * 0.5) / spanX) * 8.4, -4.5, 4.5);
      wallL.position.x = THREE.MathUtils.lerp(wallL.position.x, toX(step.left), 0.16);
      wallR.position.x = THREE.MathUtils.lerp(wallR.position.x, toX(step.right), 0.16);
      const rx = toX(res.root);
      pillar.position.set(rx, 0.5, 0);
      lockOrb.position.set(rx, 0, 0);
      lookTarget.set(0, 0.15, 0);
    },
    dispose: () => {
      if (curveMesh) curveMesh.geometry.dispose();
      disposables.forEach((d) => d.dispose());
    }
  };
}

/** extremum3d: Luminous Polynomial Valley Ribbon + Colossal Interstellar Volumetric Golden God-Ray Pillar */
export function buildExtremum3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const cyanBeam = track(createPlasmaBeamMaterial(isPaper ? 0x1d4ed8 : 0x5ce1ff, isPaper));
  const cyanGlass = track(createCrystalGlassMaterial(isPaper ? 0x1d4ed8 : 0x3ad6ff, isPaper, isPaper ? 0x1d4ed8 : 0xffffff));
  const goldRay = track(createVolumetricGodRayMaterial(isPaper ? 0xd9480f : 0xffd180, isPaper, 0.65));

  const wGeo = track(new THREE.PlaneGeometry(2.2, 5.4));
  const wallL = new THREE.Mesh(wGeo, cyanGlass);
  const wallR = new THREE.Mesh(wGeo, cyanGlass);
  wallL.rotation.y = Math.PI / 2;
  wallR.rotation.y = Math.PI / 2;

  const pillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.72, 6.2, 28, 1, true)), goldRay);
  const flare = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.28, 28, 28)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xd9480f : 0xffe4a8, emissive: new THREE.Color(isPaper ? 0xd9480f : 0xffcc66), emissiveIntensity: isPaper ? 0.2 : 1.25 }))
  );
  scene.add(wallL, wallR, pillar, flare);

  const curveGroup = new THREE.Group();
  scene.add(curveGroup);
  let curveMesh: THREE.Mesh | null = null;
  let lastKey = '';
  let xMin = -2, xMax = 4, yMin = 0, yMax = 10;

  return {
    needsFloor: true,
    floorY: -0.02,
    accentHex: isPaper ? 0xd9480f : 0xffd180,
    defaultOrbit: { yaw: 0.44, pitch: 0.26, dist: 10.6 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      cyanBeam.uniforms.uTime.value = t;
      cyanGlass.uniforms.uTime.value = t;
      goldRay.uniforms.uTime.value = t;
      const ed = payload.extremumData;
      if (!ed) return;
      const res = ed.response;
      const step = res.steps[clamp(ed.activeIndex, 0, res.steps.length - 1)];

      const key = `${res.id}_${res.mode}_${res.x}_${res.value}`;
      if (key !== lastKey && ed.curve && ed.curve.count >= 4) {
        lastKey = key;
        if (curveMesh) { curveGroup.remove(curveMesh); curveMesh.geometry.dispose(); curveMesh = null; }
        xMin = Infinity; xMax = -Infinity; yMin = Infinity; yMax = -Infinity;
        for (let i = 0; i < ed.curve.count; i++) {
          const x = ed.curve.points[i * 2];
          const y = ed.curve.points[i * 2 + 1];
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          xMin = Math.min(xMin, x); xMax = Math.max(xMax, x);
          yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
        }
        const spanX = Math.max(1e-4, xMax - xMin);
        const spanY = Math.max(1e-4, yMax - yMin);
        const pts: THREE.Vector3[] = [];
        const stride = Math.max(1, Math.floor(ed.curve.count / 96));
        for (let i = 0; i < ed.curve.count; i += stride) {
          const x = ed.curve.points[i * 2];
          const y = ed.curve.points[i * 2 + 1];
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          pts.push(new THREE.Vector3(((x - (xMin + xMax) * 0.5) / spanX) * 8.6, 0.25 + ((y - yMin) / spanY) * 4.2, 0));
        }
        if (pts.length >= 2) {
          curveMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.075, 12, false), cyanBeam);
          curveGroup.add(curveMesh);
        }
      }

      const spanX = Math.max(1e-4, xMax - xMin);
      const spanY = Math.max(1e-4, yMax - yMin);
      const toX = (x: number) => clamp(((x - (xMin + xMax) * 0.5) / spanX) * 8.6, -4.5, 4.5);
      const toY = (y: number) => clamp(0.25 + ((y - yMin) / spanY) * 4.2, 0.25, 4.8);
      wallL.position.set(toX(step.left), 2.7, 0);
      wallR.position.set(toX(step.right), 2.7, 0);

      const bx = toX(step.bestX);
      const by = toY(step.bestF);
      flare.position.set(bx, by, 0);
      pillar.position.set(bx, 3.05, 0);
      lookTarget.set(0, 1.85, 0);
    },
    dispose: () => {
      if (curveMesh) curveMesh.geometry.dispose();
      disposables.forEach((d) => d.dispose());
    }
  };
}

/** base3d: 3D Optical Photonic Dispersion Prism Splitting Decode Input Beams into Spectral Remainder Rays */
export function buildBase3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const prismGlass = track(createCrystalGlassMaterial(isPaper ? 0x1d4ed8 : 0x55d8ff, isPaper, isPaper ? 0x1d4ed8 : 0xffffff));
  const prism = new THREE.Mesh(track(new THREE.CylinderGeometry(1.55, 1.55, 2.75, 3)), prismGlass);
  prism.position.y = 1.45;
  prism.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(prism.geometry)), track(new THREE.LineBasicMaterial({ color: isPaper ? 0x1d4ed8 : 0xfff4d6 }))));
  scene.add(prism);

  const goldBeam = track(createPlasmaBeamMaterial(isPaper ? 0xd9480f : 0xffd180, isPaper));
  const spectralBeams = [0x5ce1ff, 0x5ef2c4, 0xffd180, 0xff8fb8, 0x98b4ff].map((c) => track(createPlasmaBeamMaterial(isPaper ? 0x1d4ed8 : c, isPaper)));

  const dynGroup = new THREE.Group();
  scene.add(dynGroup);
  const dynItems: THREE.Object3D[] = [];
  let lastKey = '';

  const clearDyn = () => {
    dynItems.forEach((obj) => {
      dynGroup.remove(obj);
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      if ((obj as THREE.Sprite).material && (obj as THREE.Sprite).material instanceof THREE.SpriteMaterial) {
        const sm = (obj as THREE.Sprite).material as THREE.SpriteMaterial;
        if (sm.map) sm.map.dispose();
        sm.dispose();
      }
    });
    dynItems.length = 0;
  };

  const rebuild = (payload: ScenePayload) => {
    clearDyn();
    const bd = payload.baseData;
    if (!bd) return;
    const res = bd.response;
    const dec = res.decodeSteps.slice(0, 6);
    const enc = res.encodeSteps.slice(0, 8);
    const pCenter = new THREE.Vector3(0, 1.45, 0);

    dec.forEach((d, i) => {
      const y = 1.45 + (i - (dec.length - 1) * 0.5) * 0.82;
      const start = new THREE.Vector3(-3.35, y, 0);
      const beam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start, pCenter]), 16, 0.042, 8, false), goldBeam);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeHologramTileTexture(d.digit, isPaper ? '#D9480F' : '#FFD180', isPaper), transparent: true }));
      sp.scale.set(0.76, 0.76, 1);
      sp.position.copy(start);
      dynGroup.add(beam, sp);
      dynItems.push(beam, sp);
    });

    enc.forEach((e, i) => {
      const y = 1.45 + (i - (enc.length - 1) * 0.5) * 0.56;
      const end = new THREE.Vector3(3.35, y, Math.sin(i * 0.6) * 0.42);
      const mat = spectralBeams[i % spectralBeams.length];
      const beam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pCenter, end]), 16, 0.036, 8, false), mat);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeHologramTileTexture(e.digit, isPaper ? '#1D4ED8' : '#5CE1FF', isPaper), transparent: true }));
      sp.scale.set(0.68, 0.68, 1);
      sp.position.copy(end);
      dynGroup.add(beam, sp);
      dynItems.push(beam, sp);
    });
  };

  return {
    needsFloor: true,
    floorY: -0.02,
    accentHex: isPaper ? 0xd9480f : 0xffd180,
    defaultOrbit: { yaw: 0.24, pitch: 0.24, dist: 12.8 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      prismGlass.uniforms.uTime.value = t;
      goldBeam.uniforms.uTime.value = t;
      spectralBeams.forEach((m) => (m.uniforms.uTime.value = t));
      prism.rotation.y = t * 0.36;
      const bd = payload.baseData;
      const key = bd ? `${bd.response.input}_${bd.response.inBase}_${bd.response.outBase}_${bd.response.value}` : '';
      if (key !== lastKey) {
        lastKey = key;
        rebuild(payload);
      }
      lookTarget.set(0, 1.35, 0);
    },
    dispose: () => {
      clearDyn();
      disposables.forEach((d) => d.dispose());
    }
  };
}
