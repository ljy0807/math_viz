import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { LinearBatchResponse, MatrixBatchResponse, PaletteColors } from '../../types/math';
import { clamp, formatNum, withAlpha } from '../../utils/format';

interface ThreeStageProps {
  mode: 'linear3d' | 'matrix3d';
  linearData?: LinearBatchResponse;
  matrixData?: MatrixBatchResponse;
  morphT: number; // 0..1 for matrix I -> M interpolation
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

  // Subtle etched coordinate grid on the glass plane (WebGL1/2 safe, zero extension warnings)
  vec2 gCell = abs(fract(vUv * 10.0 - 0.5) - 0.5);
  float gLine = max(smoothstep(0.032, 0.004, gCell.x), smoothstep(0.032, 0.004, gCell.y));

  // View-dependent Fresnel sheen
  vec3 viewDir = normalize(cameraPosition - vPosW);
  float ndv = abs(dot(normalize(vNormalW), viewDir));
  float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.2);

  // Radial optical falloff near center intersection
  float centerGlow = exp(-dot(p, p) * 2.2) * 0.25;

  float alpha = uOpacity * (0.58 + 0.52 * fresnel + centerGlow) + gLine * 0.14 + border * 0.58;
  alpha = clamp(alpha, 0.0, uPaper > 0.5 ? 0.55 : 0.78);
  vec3 col = uColor * (0.9 + 0.35 * fresnel + border * 0.65);
  gl_FragColor = vec4(col, alpha);
}
`;

/**
 * Persistent 60fps Cinema Three.js Studio:
 * - Mounts WebGLRenderer / Scene / Camera / rAF loop ONCE per (mode, isPaper).
 * - When linearData or matrixData updates live from C++ WASM, lerps planes, beacon,
 *   lattice, and basis vectors smoothly in real time without tearing down WebGL!
 * - Falls back cleanly to a High-DPI 2D orthographic 3D projection if WebGL fails.
 */
export function ThreeStage({
  mode,
  linearData,
  matrixData,
  morphT,
  palette,
  canvasRefOut
}: ThreeStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fallbackRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const orbit = useRef({
    yaw: 0.76,
    pitch: 0.42,
    dist: 12,
    targetYaw: 0.76,
    targetPitch: 0.42,
    targetDist: 12,
    dragging: false,
    lastX: 0,
    lastY: 0,
    autoOrbit: true
  });

  // Live reactive targets held in refs (updated without re-creating WebGL context!)
  const linearRef = useRef(linearData);
  const matrixRef = useRef(matrixData);
  const morphRef = useRef(morphT);
  const paletteRef = useRef(palette);
  linearRef.current = linearData;
  matrixRef.current = matrixData;
  morphRef.current = morphT;
  paletteRef.current = palette;

  // Persistent WebGL studio lifecycle
  useEffect(() => {
    if (webglFailed || !containerRef.current) return;
    const container = containerRef.current;
    const pal = paletteRef.current;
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

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.setClearColor(new THREE.Color(pal.bgCanvas), 1);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.cursor = 'grab';
    container.innerHTML = '';
    container.appendChild(canvas);
    canvasRefOut?.(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600),
      0.1,
      200
    );

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(d: T): T => {
      disposables.push(d);
      return d;
    };

    // Floor reference grid + faint coordinate axes
    const grid = new THREE.GridHelper(16, 16, new THREE.Color(pal.gridMajor), new THREE.Color(pal.gridMinor));
    grid.position.y = -0.02;
    scene.add(grid);
    const axes = new THREE.AxesHelper(7);
    scene.add(axes);

    // Subtle floating ambient depth dust particles
    const partCount = 180;
    const partPos = new Float32Array(partCount * 3);
    for (let i = 0; i < partCount; i++) {
      partPos[i * 3] = Math.sin(i * 12.9898) * 10;
      partPos[i * 3 + 1] = ((i * 7.13) % 10) - 2.5;
      partPos[i * 3 + 2] = Math.cos(i * 78.233) * 10;
    }
    const pGeom = track(new THREE.BufferGeometry());
    pGeom.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
    const pMat = track(
      new THREE.PointsMaterial({
        color: new THREE.Color(pal.curve),
        size: 0.06,
        transparent: true,
        opacity: pal.isPaper ? 0.16 : 0.34,
        depthWrite: false
      })
    );
    const particles = new THREE.Points(pGeom, pMat);
    scene.add(particles);

    const lookTarget = new THREE.Vector3(0, 0, 0);
    const curLook = new THREE.Vector3(0, 0, 0);

    // ---- linear3d persistent scene objects ----
    const planeMeshes: THREE.Mesh[] = [];
    const lineMeshes: THREE.Line[] = [];
    const beaconGroup = new THREE.Group();
    const dropLineGeom = track(new THREE.BufferGeometry());
    const dropLineMat = track(
      new THREE.LineDashedMaterial({
        color: new THREE.Color(pal.ok),
        dashSize: 0.25,
        gapSize: 0.18,
        transparent: true,
        opacity: 0.65
      })
    );
    const dropLine = new THREE.Line(dropLineGeom, dropLineMat);
    let beaconRing: THREE.Mesh | null = null;
    let beaconHalo: THREE.Mesh | null = null;

    if (mode === 'linear3d') {
      const planeColors = [pal.primary, pal.curve, pal.race];
      const planeSize = 7.6;
      const pGeo = track(new THREE.PlaneGeometry(planeSize, planeSize, 1, 1));
      for (let i = 0; i < 3; i++) {
        const shaderMat = track(
          new THREE.ShaderMaterial({
            vertexShader: PLANE_VERT,
            fragmentShader: PLANE_FRAG,
            uniforms: {
              uColor: { value: new THREE.Color(planeColors[i]) },
              uOpacity: { value: pal.isPaper ? 0.17 : 0.24 },
              uPaper: { value: pal.isPaper ? 1.0 : 0.0 }
            },
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        const mesh = new THREE.Mesh(pGeo, shaderMat);
        scene.add(mesh);
        planeMeshes.push(mesh);
      }

      for (let i = 0; i < 3; i++) {
        const lg = track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]));
        const lm = track(
          new THREE.LineBasicMaterial({
            color: new THREE.Color(pal.isPaper ? '#1f2937' : '#ffffff'),
            transparent: true,
            opacity: pal.isPaper ? 0.45 : 0.72
          })
        );
        const ln = new THREE.Line(lg, lm);
        scene.add(ln);
        lineMeshes.push(ln);
      }

      // Volumetric emerald intersection beacon + halo + orbital precision ring
      const core = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.18, 28, 28)),
        track(new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.ok) }))
      );
      beaconHalo = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.42, 24, 24)),
        track(
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(pal.ok),
            transparent: true,
            opacity: pal.isPaper ? 0.18 : 0.26,
            depthWrite: false
          })
        )
      );
      beaconRing = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.62, 0.022, 12, 64)),
        track(
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(pal.ok),
            transparent: true,
            opacity: 0.78
          })
        )
      );
      beaconGroup.add(core, beaconHalo, beaconRing);
      scene.add(beaconGroup);
      scene.add(dropLine);
    }

    // ---- matrix3d persistent scene objects ----
    const curMat = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    let cubeEdges: THREE.LineSegments | null = null;
    let cubeFill: THREE.Mesh | null = null;
    let latticeLines: THREE.LineSegments | null = null;
    const basisShafts: THREE.ArrowHelper[] = [];
    const cubeCornerIdx = [
      [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
      [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]
    ];
    const edgePairs = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7]
    ];
    const faceIdx = [
      0, 1, 2, 0, 2, 3,
      4, 6, 5, 4, 7, 6,
      0, 4, 5, 0, 5, 1,
      2, 6, 7, 2, 7, 3,
      0, 3, 7, 0, 7, 4,
      1, 5, 6, 1, 6, 2
    ];

    if (mode === 'matrix3d') {
      const ceGeo = track(new THREE.BufferGeometry());
      ceGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edgePairs.length * 2 * 3), 3));
      cubeEdges = new THREE.LineSegments(
        ceGeo,
        track(new THREE.LineBasicMaterial({ color: new THREE.Color(pal.primary) }))
      );
      scene.add(cubeEdges);

      const cfGeo = track(new THREE.BufferGeometry());
      cfGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(faceIdx.length * 3), 3));
      cubeFill = new THREE.Mesh(
        cfGeo,
        track(
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(pal.primary),
            transparent: true,
            opacity: pal.isPaper ? 0.14 : 0.18,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        )
      );
      scene.add(cubeFill);

      // 3D deformed sub-lattice (-1..1 along each axis)
      const latCount = 3 * 9 * 2;
      const latGeo = track(new THREE.BufferGeometry());
      latGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(latCount * 3), 3));
      latticeLines = new THREE.LineSegments(
        latGeo,
        track(
          new THREE.LineBasicMaterial({
            color: new THREE.Color(pal.curve),
            transparent: true,
            opacity: pal.isPaper ? 0.22 : 0.28
          })
        )
      );
      scene.add(latticeLines);

      [pal.primary, pal.ok, pal.curve].forEach((col) => {
        const arr = new THREE.ArrowHelper(
          new THREE.Vector3(1, 0, 0),
          new THREE.Vector3(0, 0, 0),
          1,
          new THREE.Color(col).getHex(),
          0.26,
          0.14
        );
        basisShafts.push(arr);
        scene.add(arr);
      });
    }

    const tmpNormal = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const zAxis = new THREE.Vector3(0, 0, 1);
    const tmpSol = new THREE.Vector3();
    const tmpDir = new THREE.Vector3();
    const tmpP1 = new THREE.Vector3();
    const tmpP2 = new THREE.Vector3();
    const origin = new THREE.Vector3(0, 0, 0);

    let raf = 0;
    const t0 = performance.now();

    const tick = (now: number) => {
      const t = (now - t0) * 0.001;
      const p = paletteRef.current;

      if (!reduced && orbit.current.autoOrbit && !orbit.current.dragging) {
        orbit.current.targetYaw += 0.0018;
      }

      // Smooth inertial orbit damping
      orbit.current.yaw += (orbit.current.targetYaw - orbit.current.yaw) * 0.12;
      orbit.current.pitch += (orbit.current.targetPitch - orbit.current.pitch) * 0.12;
      orbit.current.dist += (orbit.current.targetDist - orbit.current.dist) * 0.12;

      particles.rotation.y = reduced ? 0 : t * 0.02;

      if (mode === 'linear3d') {
        const ld = linearRef.current;
        if (ld && ld.planes.length === 3) {
          tmpSol.set(ld.x[0], ld.x[1], ld.x[2]);
          lookTarget.copy(tmpSol).multiplyScalar(0.55);
          const maxCoord = Math.max(2, Math.abs(tmpSol.x), Math.abs(tmpSol.y), Math.abs(tmpSol.z));
          orbit.current.targetDist = clamp(orbit.current.targetDist, 4, 38);
          if (!orbit.current.dragging && Math.abs(orbit.current.dist - 12) < 0.05 && maxCoord > 3) {
            orbit.current.targetDist = Math.max(11, maxCoord * 1.9 + 5.5);
          }

          ld.planes.forEach((pl, i) => {
            tmpNormal.set(pl.nx, pl.ny, pl.nz).normalize();
            tmpQuat.setFromUnitVectors(zAxis, tmpNormal);
            planeMeshes[i].quaternion.slerp(tmpQuat, 0.14);
            planeMeshes[i].position.lerp(tmpSol, 0.14);
            planeMeshes[i].visible = true;
          });

          ld.lines.forEach((ln, i) => {
            if (!ln.valid || i >= lineMeshes.length) {
              if (lineMeshes[i]) lineMeshes[i].visible = false;
              return;
            }
            lineMeshes[i].visible = true;
            tmpDir.set(ln.dx, ln.dy, ln.dz).normalize();
            tmpP1.copy(beaconGroup.position).addScaledVector(tmpDir, -4.6);
            tmpP2.copy(beaconGroup.position).addScaledVector(tmpDir, 4.6);
            const attr = lineMeshes[i].geometry.getAttribute('position') as THREE.BufferAttribute;
            attr.setXYZ(0, tmpP1.x, tmpP1.y, tmpP1.z);
            attr.setXYZ(1, tmpP2.x, tmpP2.y, tmpP2.z);
            attr.needsUpdate = true;
          });

          beaconGroup.position.lerp(tmpSol, 0.16);
          if (beaconRing) {
            beaconRing.rotation.x = Math.PI * 0.5 + Math.sin(t * 0.9) * 0.3;
            beaconRing.rotation.z = reduced ? 0 : t * 0.95;
          }
          if (beaconHalo) {
            const s = reduced ? 1 : 0.92 + Math.sin(t * 2.8) * 0.18;
            beaconHalo.scale.setScalar(s);
          }
          dropLineGeom.setFromPoints([
            beaconGroup.position.clone(),
            new THREE.Vector3(beaconGroup.position.x, -0.02, beaconGroup.position.z)
          ]);
          dropLine.computeLineDistances();
        }
      } else if (mode === 'matrix3d') {
        const md = matrixRef.current;
        const mVals = md && md.rows === 3 && md.cols === 3 ? md.values.map(Number) : [1, 0, 0, 0, 1, 0, 0, 0, 1];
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
              const a1 = ap(-1, u, v), b1 = ap(1, u, v);
              attr.setXYZ(k++, a1[0], a1[1], a1[2]);
              attr.setXYZ(k++, b1[0], b1[1], b1[2]);
              const a2 = ap(u, -1, v), b2 = ap(u, 1, v);
              attr.setXYZ(k++, a2[0], a2[1], a2[2]);
              attr.setXYZ(k++, b2[0], b2[1], b2[2]);
              const a3 = ap(u, v, -1), b3 = ap(u, v, 1);
              attr.setXYZ(k++, a3[0], a3[1], a3[2]);
              attr.setXYZ(k++, b3[0], b3[1], b3[2]);
            }
          }
          attr.needsUpdate = true;
        }
        const basisCols = [
          ap(1, 0, 0),
          ap(0, 1, 0),
          ap(0, 0, 1)
        ];
        basisCols.forEach((v, i) => {
          const vec = new THREE.Vector3(v[0], v[1], v[2]);
          const len = vec.length();
          basisShafts[i].visible = len > 1e-4;
          if (len > 1e-4) {
            basisShafts[i].position.copy(origin);
            basisShafts[i].setDirection(vec.clone().normalize());
            basisShafts[i].setLength(len, Math.min(0.28, len * 0.28), 0.14);
          }
        });
        lookTarget.set(0.5, 0.5, 0.5);
      }

      curLook.lerp(lookTarget, 0.1);
      const { yaw, pitch, dist } = orbit.current;
      camera.position.set(
        curLook.x + dist * Math.cos(pitch) * Math.sin(yaw),
        curLook.y + dist * Math.sin(pitch),
        curLook.z + dist * Math.cos(pitch) * Math.cos(yaw)
      );
      camera.lookAt(curLook);
      renderer.render(scene, camera);

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    const onResize = () => {
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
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
      orbit.current.targetDist = clamp(orbit.current.targetDist * (e.deltaY > 0 ? 1.09 : 0.92), 3.2, 42);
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
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [webglFailed, mode, palette.isPaper, canvasRefOut]);

  // Crisp 2D orthographic 3D projection fallback if WebGL is unavailable
  useEffect(() => {
    if (!webglFailed || !fallbackRef.current) return;
    const canvas = fallbackRef.current;
    canvasRefOut?.(canvas);
    const draw = () => {
      const w = canvas.clientWidth || 800;
      const h = canvas.clientHeight || 600;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = palette.bgCanvas;
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const scale = Math.min(w, h) * 0.085;
      const project = (x: number, y: number, z: number) => {
        const { yaw, pitch } = orbit.current;
        const rx = x * Math.cos(yaw) + z * Math.sin(yaw);
        const rz = -x * Math.sin(yaw) + z * Math.cos(yaw);
        const ry = y * Math.cos(pitch) - rz * Math.sin(pitch);
        return { x: cx + rx * scale, y: cy - ry * scale };
      };

      const axisPairs: [number[], number[], string][] = [
        [[-4, 0, 0], [4, 0, 0], palette.primary],
        [[0, -4, 0], [0, 4, 0], palette.ok],
        [[0, 0, -4], [0, 0, 4], palette.curve]
      ];
      axisPairs.forEach(([a, b, c]) => {
        const p1 = project(a[0], a[1], a[2]);
        const p2 = project(b[0], b[1], b[2]);
        ctx.strokeStyle = withAlpha(c, 0.45);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      });

      if (mode === 'linear3d' && linearData && linearData.planes.length === 3) {
        const [sx, sy, sz] = linearData.x;
        const colors = [palette.primary, palette.curve, palette.race];
        linearData.planes.forEach((pl, i) => {
          const n = [pl.nx, pl.ny, pl.nz];
          const ref = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
          const ux = n[1] * ref[2] - n[2] * ref[1];
          const uy = n[2] * ref[0] - n[0] * ref[2];
          const uz = n[0] * ref[1] - n[1] * ref[0];
          const ul = Math.hypot(ux, uy, uz) || 1;
          const u = [ux / ul, uy / ul, uz / ul];
          const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
          const s = 3.2;
          const pts = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([a, b]) =>
            project(sx + u[0] * a + v[0] * b, sy + u[1] * a + v[1] * b, sz + u[2] * a + v[2] * b)
          );
          ctx.beginPath();
          pts.forEach((pt, k) => (k === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
          ctx.closePath();
          ctx.fillStyle = withAlpha(colors[i], 0.16);
          ctx.fill();
          ctx.strokeStyle = colors[i];
          ctx.lineWidth = 1.4;
          ctx.stroke();
        });
        const sp = project(sx, sy, sz);
        ctx.fillStyle = palette.ok;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (mode === 'matrix3d' && matrixData) {
        const m = matrixData.values.map(Number);
        const t = clamp(morphT, 0, 1);
        const at = (i: number, j: number) =>
          (i === j ? 1 : 0) + ((Number.isFinite(m[i * 3 + j]) ? m[i * 3 + j] : 0) - (i === j ? 1 : 0)) * t;
        const ap = (x: number, y: number, z: number) =>
          project(
            at(0, 0) * x + at(0, 1) * y + at(0, 2) * z,
            at(1, 0) * x + at(1, 1) * y + at(1, 2) * z,
            at(2, 0) * x + at(2, 1) * y + at(2, 2) * z
          );
        const c = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(p =>
          ap(p[0], p[1], p[2])
        );
        const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
        ctx.strokeStyle = palette.primary;
        ctx.lineWidth = 1.8;
        edges.forEach(([a, b]) => {
          ctx.beginPath();
          ctx.moveTo(c[a].x, c[a].y);
          ctx.lineTo(c[b].x, c[b].y);
          ctx.stroke();
        });
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [webglFailed, mode, linearData, matrixData, morphT, palette, canvasRefOut]);

  return (
    <div className="relative h-full w-full">
      {!webglFailed ? (
        <div ref={containerRef} className="h-full w-full" />
      ) : (
        <canvas ref={fallbackRef} className="h-full w-full block" />
      )}
      <div className="pointer-events-none absolute left-5 top-[22px] flex flex-col gap-1">
        <span className="mono-num text-[11.5px] font-medium text-[var(--signal-primary)]">
          {mode === 'linear3d' && linearData
            ? `3D 菲涅尔方程平面交会 · x* = (${linearData.x.map(v => formatNum(v, 5)).join(', ')})`
            : `3D 空间线性变换 I → M (t=${morphT.toFixed(2)})`}
        </span>
        <span className="text-[11px] text-[var(--ink-muted)]">
          {webglFailed ? '2D 投影降级视图' : '拖拽自由环绕 · 滚轮缩放 · 修改右侧参数实时插值过渡'}
        </span>
      </div>
    </div>
  );
}
