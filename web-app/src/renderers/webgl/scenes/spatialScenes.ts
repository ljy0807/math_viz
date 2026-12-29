import * as THREE from 'three';
import type { PaletteColors } from '../../../types/math';
import { clamp } from '../../../utils/format';
import {
  createBokehStarfield,
  createCrystalGlassMaterial,
  createPlasmaBeamMaterial
} from '../cinemaKit';
import type { SceneController, ScenePayload } from './types';

/** linear3d: Cathedral Dichroic Fresnel Glass Planes + Plasma Laser Beams + Gold Gyroscopic Beacon */
export function buildLinear3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const planeColors = [
    new THREE.Color(pal.primary).getHex(),
    new THREE.Color(pal.curve).getHex(),
    new THREE.Color(pal.race).getHex()
  ];
  const planeMeshes: THREE.Mesh[] = [];
  const planeMats: THREE.ShaderMaterial[] = [];
  const pGeo = track(new THREE.PlaneGeometry(8.2, 8.2, 1, 1));
  for (let i = 0; i < 3; i++) {
    const mat = track(createCrystalGlassMaterial(planeColors[i], isPaper, planeColors[i]));
    planeMats.push(mat);
    const mesh = new THREE.Mesh(pGeo, mat);
    scene.add(mesh);
    planeMeshes.push(mesh);
  }

  // Volumetric plasma intersection laser beams + streaming emerald photons
  const beamGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 10.2, 12, 1, true));
  const beamMat = track(createPlasmaBeamMaterial(isPaper ? 0x1e293b : 0xaef6ff, isPaper));
  const beamMeshes: THREE.Mesh[] = [];
  const pulseGeo = track(new THREE.SphereGeometry(0.09, 14, 14));
  const pulses: { mesh: THREE.Mesh; lineIdx: number; phase: number; sgn: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const bm = new THREE.Mesh(beamGeo, beamMat);
    scene.add(bm);
    beamMeshes.push(bm);

    for (let k = 0; k < 2; k++) {
      const pm = new THREE.Mesh(
        pulseGeo,
        track(new THREE.MeshBasicMaterial({ color: isPaper ? 0x0d9488 : 0x5ef2c4 }))
      );
      scene.add(pm);
      pulses.push({ mesh: pm, lineIdx: i, phase: k * 0.5 + i * 0.18, sgn: k === 0 ? 1 : -1 });
    }
  }

  // PBR Brushed-Gold Gyroscopic Gimbal + Emerald Plasma Solution Beacon
  const beaconGroup = new THREE.Group();
  const core = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.24, 32, 32)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(pal.ok),
        emissive: new THREE.Color(pal.ok),
        emissiveIntensity: isPaper ? 0.2 : 1.15,
        roughness: 0.1,
        metalness: 0.2
      })
    )
  );
  const goldMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isPaper ? 0xd9480f : 0xffd180,
      metalness: 0.9,
      roughness: 0.14,
      clearcoat: 1.0
    })
  );
  const ringA = new THREE.Mesh(track(new THREE.TorusGeometry(0.72, 0.036, 16, 64)), goldMat);
  const ringB = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.02, 0.022, 14, 64)),
    track(new THREE.MeshPhysicalMaterial({ color: new THREE.Color(pal.curve), metalness: 0.85, roughness: 0.16, clearcoat: 1.0 }))
  );
  beaconGroup.add(core, ringA, ringB);
  scene.add(beaconGroup);

  const dropLineGeo = track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]));
  const dropLine = new THREE.Line(
    dropLineGeo,
    track(new THREE.LineDashedMaterial({ color: new THREE.Color(pal.ok), dashSize: 0.24, gapSize: 0.16, transparent: true, opacity: 0.72 }))
  );
  const floorRippleMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.ok),
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  const floorRipple = new THREE.Mesh(track(new THREE.RingGeometry(0.32, 0.42, 48)), floorRippleMat);
  floorRipple.rotation.x = -Math.PI / 2;
  scene.add(dropLine, floorRipple);

  const tmpNormal = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const yAxis = new THREE.Vector3(0, 1, 0);
  const tmpSol = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  return {
    needsFloor: true,
    floorY: -2.6,
    accentHex: isPaper ? 0x1d4ed8 : 0x5ce1ff,
    defaultOrbit: { yaw: 0.78, pitch: 0.36, dist: 11.2 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      beamMat.uniforms.uTime.value = t;
      planeMats.forEach((m) => (m.uniforms.uTime.value = t));
      const ld = payload.linearData;
      if (ld && ld.planes.length === 3) {
        tmpSol.set(ld.x[0], ld.x[1], ld.x[2]);
        lookTarget.copy(tmpSol).multiplyScalar(0.5);
        beaconGroup.position.lerp(tmpSol, 0.16);
        ld.planes.forEach((pl, i) => {
          tmpNormal.set(pl.nx, pl.ny, pl.nz).normalize();
          tmpQuat.setFromUnitVectors(zAxis, tmpNormal);
          planeMeshes[i].quaternion.slerp(tmpQuat, 0.16);
          planeMeshes[i].position.lerp(tmpSol, 0.16);
          planeMeshes[i].visible = true;
        });
        ld.lines.forEach((ln, i) => {
          if (!ln.valid || i >= beamMeshes.length) {
            if (beamMeshes[i]) beamMeshes[i].visible = false;
            return;
          }
          beamMeshes[i].visible = true;
          tmpDir.set(ln.dx, ln.dy, ln.dz).normalize();
          tmpQuat.setFromUnitVectors(yAxis, tmpDir);
          beamMeshes[i].quaternion.copy(tmpQuat);
          beamMeshes[i].position.copy(beaconGroup.position);
        });
        pulses.forEach((p) => {
          const ln = ld.lines[p.lineIdx];
          if (!ln || !ln.valid) {
            p.mesh.visible = false;
            return;
          }
          p.mesh.visible = true;
          tmpDir.set(ln.dx, ln.dy, ln.dz).normalize();
          const phase = (((t * 0.45 + p.phase) % 1.0) + 1.0) % 1.0;
          const dist = (1 - phase) * 4.6 * p.sgn;
          p.mesh.position.copy(beaconGroup.position).addScaledVector(tmpDir, dist);
        });
      }

      ringA.rotation.x = t * 0.9;
      ringA.rotation.y = t * 0.55;
      ringB.rotation.y = -t * 0.72;
      ringB.rotation.z = t * 0.4;

      const da = dropLineGeo.attributes.position as THREE.BufferAttribute;
      da.setXYZ(0, beaconGroup.position.x, beaconGroup.position.y, beaconGroup.position.z);
      da.setXYZ(1, beaconGroup.position.x, -2.58, beaconGroup.position.z);
      da.needsUpdate = true;
      dropLine.computeLineDistances();

      const rp = (((t * 0.65) % 1.0) + 1.0) % 1.0;
      floorRipple.position.set(beaconGroup.position.x, -2.56, beaconGroup.position.z);
      floorRipple.scale.setScalar(0.6 + rp * 3.8);
      floorRippleMat.opacity = (1 - rp) * (isPaper ? 0.35 : 0.65);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    }
  };
}

/** matrix3d: Colossal Iridescent Crystal Parallelepiped (NO white corner balls!) + Mirror Floor + 900 Bokeh Flow Tracers */
export function buildMatrix3DScene(scene: THREE.Scene, pal: PaletteColors, dpr: number): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const cubeCornerIdx = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  const edgePairs = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
  const faceIdx = [0,1,2,0,2,3,4,6,5,4,7,6,0,4,5,0,5,1,2,6,7,2,7,3,0,3,7,0,7,4,1,5,6,1,6,2];

  const ceGeo = track(new THREE.BufferGeometry());
  ceGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edgePairs.length * 2 * 3), 3));
  const cubeEdges = new THREE.LineSegments(
    ceGeo,
    track(new THREE.LineBasicMaterial({ color: isPaper ? 0xd9480f : 0xffdf9a }))
  );
  scene.add(cubeEdges);

  // Sleek thick glowing golden tube edges (zero white balls!)
  const tubeEdgeMat = track(createPlasmaBeamMaterial(isPaper ? 0xd9480f : 0xffd180, isPaper));
  const edgeCylGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 1, 8, 1, true));
  const edgeTubes: THREE.Mesh[] = edgePairs.map(() => {
    const m = new THREE.Mesh(edgeCylGeo, tubeEdgeMat);
    scene.add(m);
    return m;
  });

  const cfGeo = track(new THREE.BufferGeometry());
  cfGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(faceIdx.length * 3), 3));
  cfGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(faceIdx.length * 2), 2));
  const fillMat = track(createCrystalGlassMaterial(isPaper ? 0x0d9488 : 0x39d5ff, isPaper, isPaper ? 0xd9480f : 0xffdf9a));
  const cubeFill = new THREE.Mesh(cfGeo, fillMat);
  scene.add(cubeFill);

  const latGeo = track(new THREE.BufferGeometry());
  latGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 9 * 2 * 3), 3));
  const latticeLines = new THREE.LineSegments(
    latGeo,
    track(new THREE.LineBasicMaterial({ color: isPaper ? 0x1d4ed8 : 0x4fd9ff, transparent: true, opacity: isPaper ? 0.24 : 0.34 }))
  );
  scene.add(latticeLines);

  const count = 900;
  const cloudBase = new Float32Array(count * 3);
  const cloudPos = new Float32Array(count * 3);
  const cloudCol = new Float32Array(count * 3);
  const cloudSize = new Float32Array(count);
  const tmpC = new THREE.Color();
  const cPalette = isPaper ? [0x0d9488, 0x1d4ed8, 0xd9480f] : [0x5ef2c4, 0x5ce1ff, 0xffd180];
  for (let i = 0; i < count; i++) {
    const bx = ((i * 19.3) % 200) / 100 - 1;
    const by = ((i * 37.7) % 200) / 100 - 1;
    const bz = ((i * 53.1) % 200) / 100 - 1;
    cloudBase[i * 3] = bx; cloudBase[i * 3 + 1] = by; cloudBase[i * 3 + 2] = bz;
    cloudPos[i * 3] = bx; cloudPos[i * 3 + 1] = by; cloudPos[i * 3 + 2] = bz;
    tmpC.setHex(cPalette[i % cPalette.length]);
    cloudCol[i * 3] = tmpC.r; cloudCol[i * 3 + 1] = tmpC.g; cloudCol[i * 3 + 2] = tmpC.b;
    cloudSize[i] = 0.14 + (i % 5) * 0.022;
  }
  const bokehCloud = createBokehStarfield({
    count, radius: 3, colors: cPalette, isPaper, dpr, sizeScale: 0.72,
    customPositions: cloudPos, customColors: cloudCol, customSizes: cloudSize
  });
  scene.add(bokehCloud.points);

  const basisShafts = [pal.primary, pal.ok, pal.race].map((col) => {
    const arr = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, new THREE.Color(col).getHex(), 0.34, 0.17);
    scene.add(arr);
    return arr;
  });

  const curMat = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const origin = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vMid = new THREE.Vector3();
  const vDiff = new THREE.Vector3();

  return {
    needsFloor: true,
    floorY: -0.02,
    accentHex: isPaper ? 0x0d9488 : 0x5ef2c4,
    defaultOrbit: { yaw: 0.74, pitch: 0.34, dist: 7.4 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      bokehCloud.material.uniforms.uTime.value = t;
      fillMat.uniforms.uTime.value = t;
      tubeEdgeMat.uniforms.uTime.value = t;
      const md = payload.matrixData;
      if (!md || md.rows !== 3 || md.cols !== 3) return;
      const vals = md.values.map(Number);
      if (!vals.every(Number.isFinite)) return;
      const norm = Math.max(1, Math.max(...vals.map((v) => Math.abs(v))) / 2.6);
      const sVals = vals.map((v) => v / norm);
      const phase = clamp(payload.morphT, 0, 1);
      const target = [
        1 + (sVals[0] - 1) * phase, sVals[1] * phase, sVals[2] * phase,
        sVals[3] * phase, 1 + (sVals[4] - 1) * phase, sVals[5] * phase,
        sVals[6] * phase, sVals[7] * phase, 1 + (sVals[8] - 1) * phase
      ];
      for (let k = 0; k < 9; k++) curMat[k] += (target[k] - curMat[k]) * 0.16;
      const m = curMat;
      const tx = (x: number, y: number, z: number) => m[0] * x + m[1] * y + m[2] * z;
      const ty = (x: number, y: number, z: number) => m[3] * x + m[4] * y + m[5] * z;
      const tz = (x: number, y: number, z: number) => m[6] * x + m[7] * y + m[8] * z;

      const corners = cubeCornerIdx.map(([x, y, z]) => [tx(x, y, z), ty(x, y, z), tz(x, y, z)]);
      const ea = ceGeo.attributes.position as THREE.BufferAttribute;
      edgePairs.forEach(([a, b], i) => {
        ea.setXYZ(i * 2, corners[a][0], corners[a][1], corners[a][2]);
        ea.setXYZ(i * 2 + 1, corners[b][0], corners[b][1], corners[b][2]);
        vA.set(corners[a][0], corners[a][1], corners[a][2]);
        vB.set(corners[b][0], corners[b][1], corners[b][2]);
        vMid.addVectors(vA, vB).multiplyScalar(0.5);
        vDiff.subVectors(vB, vA);
        const len = Math.max(0.01, vDiff.length());
        edgeTubes[i].position.copy(vMid);
        edgeTubes[i].scale.set(1, len, 1);
        edgeTubes[i].quaternion.setFromUnitVectors(yAxis, vDiff.normalize());
      });
      ea.needsUpdate = true;

      const fa = cfGeo.attributes.position as THREE.BufferAttribute;
      const uva = cfGeo.attributes.uv as THREE.BufferAttribute;
      faceIdx.forEach((idx, i) => {
        fa.setXYZ(i, corners[idx][0], corners[idx][1], corners[idx][2]);
        const tri = i % 6;
        uva.setXY(i, tri === 1 || tri === 2 || tri === 4 ? 1 : 0, tri === 2 || tri === 4 || tri === 5 ? 1 : 0);
      });
      fa.needsUpdate = true;
      uva.needsUpdate = true;
      cfGeo.computeVertexNormals();

      const la = latGeo.attributes.position as THREE.BufferAttribute;
      let li = 0;
      for (const a of [-1, 0, 1]) {
        for (const b of [-1, 0, 1]) {
          la.setXYZ(li++, tx(-1.6, a, b), ty(-1.6, a, b), tz(-1.6, a, b));
          la.setXYZ(li++, tx(1.6, a, b), ty(1.6, a, b), tz(1.6, a, b));
          la.setXYZ(li++, tx(a, -1.6, b), ty(a, -1.6, b), tz(a, -1.6, b));
          la.setXYZ(li++, tx(a, 1.6, b), ty(a, 1.6, b), tz(a, 1.6, b));
          la.setXYZ(li++, tx(a, b, -1.6), ty(a, b, -1.6), tz(a, b, -1.6));
          la.setXYZ(li++, tx(a, b, 1.6), ty(a, b, 1.6), tz(a, b, 1.6));
        }
      }
      la.needsUpdate = true;

      const pa = bokehCloud.points.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < count; i++) {
        const bx = cloudBase[i * 3];
        const by = cloudBase[i * 3 + 1];
        const bz = cloudBase[i * 3 + 2];
        pa.setXYZ(i, tx(bx, by, bz), ty(bx, by, bz), tz(bx, by, bz));
      }
      pa.needsUpdate = true;

      [[1,0,0],[0,1,0],[0,0,1]].forEach(([vx, vy, vz], i) => {
        const vec = new THREE.Vector3(tx(vx, vy, vz), ty(vx, vy, vz), tz(vx, vy, vz));
        const len = Math.max(0.05, vec.length());
        basisShafts[i].position.copy(origin);
        basisShafts[i].setDirection(vec.normalize());
        basisShafts[i].setLength(len * 1.15, Math.min(0.32, len * 0.25), 0.14);
      });
      lookTarget.set(0.65, 0.55, 0.55);
    },
    dispose: () => {
      bokehCloud.dispose();
      disposables.forEach((d) => d.dispose());
    }
  };
}
