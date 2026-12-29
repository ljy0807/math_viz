import * as THREE from 'three';
import type { PaletteColors } from '../../../types/math';
import { clamp } from '../../../utils/format';
import { createBokehStarfield } from '../cinemaKit';
import type { SceneController, ScenePayload } from './types';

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
uniform float uTime;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float edgeDist = max(abs(p.x), abs(p.y));
  float border = smoothstep(0.955, 0.996, edgeDist);
  vec2 gCell = abs(fract(vUv * 10.0 - 0.5) - 0.5);
  float gLine = max(smoothstep(0.032, 0.004, gCell.x), smoothstep(0.032, 0.004, gCell.y));
  float scan = smoothstep(0.92, 1.0, sin((vUv.y - uTime * 0.14) * 18.0)) * 0.08;
  vec3 viewDir = normalize(cameraPosition - vPosW);
  float ndv = abs(dot(normalize(vNormalW), viewDir));
  float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.1);
  float centerGlow = exp(-dot(p, p) * 2.1) * 0.16;
  float alpha = uOpacity * (0.48 + 0.44 * fresnel + centerGlow) + gLine * 0.14 + scan + border * 0.56;
  alpha = clamp(alpha, 0.0, uPaper > 0.5 ? 0.48 : 0.50);
  vec3 col = uColor * (0.68 + 0.34 * fresnel + border * 0.48);
  gl_FragColor = vec4(col, alpha);
}
`;

/** linear3d: Dichroic Fresnel Glass Planes + Volumetric Intersection Laser Beams + Gold Gyroscopic Beacon */
export function buildLinear3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const planeColors = [pal.primary, pal.curve, pal.race];
  const planeMeshes: THREE.Mesh[] = [];
  const planeMats: THREE.ShaderMaterial[] = [];
  const pGeo = track(new THREE.PlaneGeometry(8.0, 8.0, 1, 1));
  for (let i = 0; i < 3; i++) {
    const mat = track(
      new THREE.ShaderMaterial({
        vertexShader: PLANE_VERT,
        fragmentShader: PLANE_FRAG,
        uniforms: {
          uColor: { value: new THREE.Color(planeColors[i]) },
          uOpacity: { value: isPaper ? 0.17 : 0.19 },
          uPaper: { value: isPaper ? 1.0 : 0.0 },
          uTime: { value: 0 }
        },
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    planeMats.push(mat);
    const mesh = new THREE.Mesh(pGeo, mat);
    scene.add(mesh);
    planeMeshes.push(mesh);
  }

  // Volumetric cylinder intersection laser beams + 6 flowing photon pulses
  const beamGeo = track(new THREE.CylinderGeometry(0.026, 0.026, 9.6, 12, 1, true));
  const beamMeshes: THREE.Mesh[] = [];
  const pulseGeo = track(new THREE.SphereGeometry(0.08, 12, 12));
  const pulses: { mesh: THREE.Mesh; lineIdx: number; phase: number; sgn: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const bm = new THREE.Mesh(
      beamGeo,
      track(
        new THREE.MeshBasicMaterial({
          color: isPaper ? 0x1e293b : 0xeefbff,
          transparent: true,
          opacity: isPaper ? 0.42 : 0.82,
          blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending,
          depthWrite: false
        })
      )
    );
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
    track(new THREE.SphereGeometry(0.22, 32, 32)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(pal.ok),
        emissive: new THREE.Color(pal.ok),
        emissiveIntensity: isPaper ? 0.2 : 1.05,
        roughness: 0.12,
        metalness: 0.25
      })
    )
  );
  const halo = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.52, 24, 24)),
    track(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(pal.ok),
        transparent: true,
        opacity: isPaper ? 0.14 : 0.26,
        depthWrite: false,
        blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending
      })
    )
  );
  const goldMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isPaper ? 0xd9480f : 0xffd180,
      metalness: 0.88,
      roughness: 0.16,
      clearcoat: 1.0
    })
  );
  const ringA = new THREE.Mesh(track(new THREE.TorusGeometry(0.68, 0.032, 16, 64)), goldMat);
  const ringB = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.95, 0.02, 12, 64)),
    track(new THREE.MeshPhysicalMaterial({ color: new THREE.Color(pal.curve), metalness: 0.82, roughness: 0.18, clearcoat: 1.0 }))
  );
  beaconGroup.add(core, halo, ringA, ringB);
  scene.add(beaconGroup);

  // Vertical dashed laser drop-beam + expanding floor sonar ring
  const dropLineGeo = track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]));
  const dropLine = new THREE.Line(
    dropLineGeo,
    track(new THREE.LineDashedMaterial({ color: new THREE.Color(pal.ok), dashSize: 0.22, gapSize: 0.16, transparent: true, opacity: 0.72 }))
  );
  const floorRippleMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.ok),
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  const floorRipple = new THREE.Mesh(track(new THREE.RingGeometry(0.32, 0.4, 48)), floorRippleMat);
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
    accentHex: isPaper ? 0x1d4ed8 : 0x5ce1ff,
    defaultOrbit: { yaw: 0.76, pitch: 0.42, dist: 11.6 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      planeMats.forEach((m) => {
        m.uniforms.uTime.value = t;
      });
      const ld = payload.linearData;
      if (ld && ld.planes.length === 3) {
        tmpSol.set(ld.x[0], ld.x[1], ld.x[2]);
        lookTarget.copy(tmpSol).multiplyScalar(0.55);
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
          const dist = (1 - ((t * 0.45 + p.phase) % 1.0)) * 4.4 * p.sgn;
          p.mesh.position.copy(beaconGroup.position).addScaledVector(tmpDir, dist);
        });
      }

      ringA.rotation.x = t * 0.9;
      ringA.rotation.y = t * 0.55;
      ringB.rotation.y = -t * 0.72;
      ringB.rotation.z = t * 0.4;
      halo.scale.setScalar(1 + 0.14 * Math.sin(t * 2.6));

      const da = dropLineGeo.attributes.position as THREE.BufferAttribute;
      da.setXYZ(0, beaconGroup.position.x, beaconGroup.position.y, beaconGroup.position.z);
      da.setXYZ(1, beaconGroup.position.x, -0.02, beaconGroup.position.z);
      da.needsUpdate = true;
      dropLine.computeLineDistances();

      const rp = (t * 0.65) % 1.0;
      floorRipple.position.set(beaconGroup.position.x, 0.0, beaconGroup.position.z);
      floorRipple.scale.setScalar(0.6 + rp * 3.4);
      floorRippleMat.opacity = (1 - rp) * (isPaper ? 0.35 : 0.62);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    }
  };
}

/** matrix3d: Iridescent PBR Crystal Parallelepiped + Deformed Lattice + 600 Bokeh Flow Tracers */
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
    track(new THREE.LineBasicMaterial({ color: new THREE.Color(pal.primary) }))
  );
  scene.add(cubeEdges);

  const cfGeo = track(new THREE.BufferGeometry());
  cfGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(faceIdx.length * 3), 3));
  const cubeFill = new THREE.Mesh(
    cfGeo,
    track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(pal.primary),
        metalness: 0.25,
        roughness: 0.14,
        clearcoat: 1.0,
        iridescence: 0.85,
        iridescenceIOR: 1.4,
        transparent: true,
        opacity: isPaper ? 0.24 : 0.34,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    )
  );
  scene.add(cubeFill);

  // Corner crystal vertex beads
  const beadGeo = track(new THREE.SphereGeometry(0.085, 16, 16));
  const beadMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isPaper ? 0xd9480f : 0xffdf9a,
      emissive: new THREE.Color(isPaper ? 0xd9480f : 0xffd180),
      emissiveIntensity: isPaper ? 0.12 : 0.72,
      roughness: 0.15,
      metalness: 0.65
    })
  );
  const cornerBeads: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const bm = new THREE.Mesh(beadGeo, beadMat);
    scene.add(bm);
    cornerBeads.push(bm);
  }

  // Deformed volumetric space-time lattice cage
  const latGeo = track(new THREE.BufferGeometry());
  latGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 9 * 2 * 3), 3));
  const latticeLines = new THREE.LineSegments(
    latGeo,
    track(new THREE.LineBasicMaterial({ color: new THREE.Color(pal.curve), transparent: true, opacity: isPaper ? 0.26 : 0.38 }))
  );
  scene.add(latticeLines);

  // 600 circular bokeh flow tracers (ZERO square PointsMaterial dots!)
  const count = 600;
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
    cloudBase[i * 3] = bx;
    cloudBase[i * 3 + 1] = by;
    cloudBase[i * 3 + 2] = bz;
    cloudPos[i * 3] = bx;
    cloudPos[i * 3 + 1] = by;
    cloudPos[i * 3 + 2] = bz;
    tmpC.setHex(cPalette[i % cPalette.length]);
    cloudCol[i * 3] = tmpC.r;
    cloudCol[i * 3 + 1] = tmpC.g;
    cloudCol[i * 3 + 2] = tmpC.b;
    cloudSize[i] = 0.14 + (i % 5) * 0.025;
  }
  const bokehCloud = createBokehStarfield({
    count,
    radius: 3,
    colors: cPalette,
    isPaper,
    dpr,
    sizeScale: 0.72,
    customPositions: cloudPos,
    customColors: cloudCol,
    customSizes: cloudSize
  });
  scene.add(bokehCloud.points);

  const basisShafts = [pal.primary, pal.ok, pal.race].map((col) => {
    const arr = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, new THREE.Color(col).getHex(), 0.3, 0.16);
    scene.add(arr);
    return arr;
  });

  const curMat = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const origin = new THREE.Vector3();

  return {
    needsFloor: true,
    accentHex: isPaper ? 0x0d9488 : 0x5ef2c4,
    defaultOrbit: { yaw: 0.78, pitch: 0.42, dist: 11.4 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      bokehCloud.material.uniforms.uTime.value = t;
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
      cornerBeads.forEach((bm, i) => bm.position.set(corners[i][0], corners[i][1], corners[i][2]));

      const ea = ceGeo.attributes.position as THREE.BufferAttribute;
      edgePairs.forEach(([a, b], i) => {
        ea.setXYZ(i * 2, corners[a][0], corners[a][1], corners[a][2]);
        ea.setXYZ(i * 2 + 1, corners[b][0], corners[b][1], corners[b][2]);
      });
      ea.needsUpdate = true;

      const fa = cfGeo.attributes.position as THREE.BufferAttribute;
      faceIdx.forEach((idx, i) => fa.setXYZ(i, corners[idx][0], corners[idx][1], corners[idx][2]));
      fa.needsUpdate = true;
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
      lookTarget.set(0.6, 0.6, 0.6);
    },
    dispose: () => {
      bokehCloud.dispose();
      disposables.forEach((d) => d.dispose());
    }
  };
}
