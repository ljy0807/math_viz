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

/**
 * Real 3D WebGL stage via Three.js:
 * - linear3d: renders the 3 ACTUAL equation planes (a*x+b*y+c*z=d) & pairwise intersection lines from C++
 * - matrix3d: renders the unit cube + 3D lattice smoothly transforming I -> M from C++ matrix
 * Falls back gracefully to a crisp High-DPI 2D orthographic 3D projection if WebGL is unavailable.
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

  const orbit = useRef({ yaw: 0.72, pitch: 0.45, dist: 11, dragging: false, lastX: 0, lastY: 0 });
  const renderNowRef = useRef<(() => void) | null>(null);

  // WebGL Three.js scene lifecycle
  useEffect(() => {
    if (webglFailed || !containerRef.current) return;
    const container = containerRef.current;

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
    renderer.setClearColor(new THREE.Color(palette.bgCanvas), 1);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.cursor = 'grab';
    container.innerHTML = '';
    container.appendChild(canvas);
    canvasRefOut?.(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, (container.clientWidth || 800) / (container.clientHeight || 600), 0.1, 200);

    const lookTarget = new THREE.Vector3(0, 0, 0);
    const updateCamera = () => {
      const { yaw, pitch, dist } = orbit.current;
      const cx = lookTarget.x + dist * Math.cos(pitch) * Math.sin(yaw);
      const cy = lookTarget.y + dist * Math.sin(pitch);
      const cz = lookTarget.z + dist * Math.cos(pitch) * Math.cos(yaw);
      camera.position.set(cx, cy, cz);
      camera.lookAt(lookTarget);
    };

    const disposeGroup = (group: THREE.Group) => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      scene.remove(group);
    };

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // Coordinate axes & ground reference grid
    const axesHelper = new THREE.AxesHelper(6);
    worldGroup.add(axesHelper);
    const grid = new THREE.GridHelper(12, 12, new THREE.Color(palette.gridMajor), new THREE.Color(palette.gridMinor));
    grid.position.y = -0.01;
    worldGroup.add(grid);

    if (mode === 'linear3d' && linearData && linearData.planes.length === 3) {
      const sol = new THREE.Vector3(linearData.x[0], linearData.x[1], linearData.x[2]);
      const planeColors = [palette.primary, palette.curve, palette.race];
      const planeSize = 7.5;

      // Render each ACTUAL equation plane a*x + b*y + c*z = d passing through solution sol
      linearData.planes.forEach((pl, i) => {
        const normal = new THREE.Vector3(pl.nx, pl.ny, pl.nz).normalize();
        const geom = new THREE.PlaneGeometry(planeSize, planeSize, 1, 1);
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(planeColors[i]),
          transparent: true,
          opacity: palette.isPaper ? 0.16 : 0.22,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(geom, mat);
        // Align PlaneGeometry's default +Z normal to C++ normalized normal
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
        mesh.position.copy(sol);
        worldGroup.add(mesh);

        const edges = new THREE.EdgesGeometry(geom);
        const line = new THREE.LineSegments(
          edges,
          new THREE.LineBasicMaterial({ color: new THREE.Color(planeColors[i]), transparent: true, opacity: 0.78 })
        );
        line.quaternion.copy(mesh.quaternion);
        line.position.copy(sol);
        worldGroup.add(line);
      });

      // Pairwise intersection lines from C++
      linearData.lines.forEach((ln) => {
        if (!ln.valid) return;
        const dir = new THREE.Vector3(ln.dx, ln.dy, ln.dz).normalize();
        const p1 = sol.clone().addScaledVector(dir, -4.5);
        const p2 = sol.clone().addScaledVector(dir, 4.5);
        const lGeom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
        const lMat = new THREE.LineBasicMaterial({ color: new THREE.Color(palette.ink), transparent: true, opacity: 0.5 });
        worldGroup.add(new THREE.Line(lGeom, lMat));
      });

      // Intersection beacon sphere at C++ solution x*
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 28, 28),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(palette.ok) })
      );
      beacon.position.copy(sol);
      worldGroup.add(beacon);

      // Center camera orbit gently on the real solution intersection so it sits dead-center in frame
      lookTarget.copy(sol).multiplyScalar(0.65);
      const maxCoord = Math.max(2, Math.abs(sol.x), Math.abs(sol.y), Math.abs(sol.z));
      orbit.current.dist = Math.max(10.5, maxCoord * 1.9 + 5.5);
    } else if (mode === 'matrix3d' && matrixData && matrixData.rows === 3 && matrixData.cols === 3) {
      const mVals = matrixData.values.map(Number);
      const t = clamp(morphT, 0, 1);
      // Interpolate from identity I -> C++ matrix M
      const mat3 = (i: number, j: number) => {
        const target = Number.isFinite(mVals[i * 3 + j]) ? mVals[i * 3 + j] : (i === j ? 1 : 0);
        const base = i === j ? 1 : 0;
        return base + (target - base) * t;
      };
      const applyM = (x: number, y: number, z: number) =>
        new THREE.Vector3(
          mat3(0, 0) * x + mat3(0, 1) * y + mat3(0, 2) * z,
          mat3(1, 0) * x + mat3(1, 1) * y + mat3(1, 2) * z,
          mat3(2, 0) * x + mat3(2, 1) * y + mat3(2, 2) * z
        );

      // Transformed unit cube wireframe
      const corners = [
        [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
        [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]
      ].map(([x, y, z]) => applyM(x, y, z));
      const edgePairs = [
        [0, 1], [1, 2], [2, 3], [3, 0],
        [4, 5], [5, 6], [6, 7], [7, 4],
        [0, 4], [1, 5], [2, 6], [3, 7]
      ];
      const linePts: THREE.Vector3[] = [];
      edgePairs.forEach(([a, b]) => { linePts.push(corners[a], corners[b]); });
      worldGroup.add(
        new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(linePts),
          new THREE.LineBasicMaterial({ color: new THREE.Color(palette.primary) })
        )
      );

      // Basis vectors e1, e2, e3
      const origin = new THREE.Vector3(0, 0, 0);
      [
        { v: applyM(1, 0, 0), c: palette.primary },
        { v: applyM(0, 1, 0), c: palette.ok },
        { v: applyM(0, 0, 1), c: palette.curve }
      ].forEach(({ v, c }) => {
        const len = v.length();
        if (len > 1e-6) {
          const arrow = new THREE.ArrowHelper(v.clone().normalize(), origin, len, new THREE.Color(c).getHex(), 0.25, 0.14);
          worldGroup.add(arrow);
        }
      });

      const maxMag = Math.max(2, ...corners.map(c => c.length()));
      orbit.current.dist = Math.max(6, maxMag * 2.5 + 2.5);
    }

    const doRender = () => {
      updateCamera();
      renderer.render(scene, camera);
    };
    renderNowRef.current = doRender;
    doRender();

    const onResize = () => {
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      doRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const onPointerDown = (e: PointerEvent) => {
      orbit.current.dragging = true;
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
      orbit.current.yaw -= dx * 0.008;
      orbit.current.pitch = clamp(orbit.current.pitch + dy * 0.008, -1.35, 1.35);
      doRender();
    };
    const onPointerUp = () => {
      orbit.current.dragging = false;
      canvas.style.cursor = 'grab';
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.current.dist = clamp(orbit.current.dist * (e.deltaY > 0 ? 1.09 : 0.92), 3, 40);
      doRender();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      disposeGroup(worldGroup);
      renderer.dispose();
    };
  }, [webglFailed, mode, linearData, matrixData, morphT, palette, canvasRefOut]);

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

      // Draw coordinate axes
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
          pts.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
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
        const at = (i: number, j: number) => (i === j ? 1 : 0) + ((Number.isFinite(m[i * 3 + j]) ? m[i * 3 + j] : 0) - (i === j ? 1 : 0)) * t;
        const ap = (x: number, y: number, z: number) =>
          project(
            at(0, 0) * x + at(0, 1) * y + at(0, 2) * z,
            at(1, 0) * x + at(1, 1) * y + at(1, 2) * z,
            at(2, 0) * x + at(2, 1) * y + at(2, 2) * z
          );
        const c = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(p => ap(p[0], p[1], p[2]));
        const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
        ctx.strokeStyle = palette.primary;
        ctx.lineWidth = 1.8;
        edges.forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(c[a].x, c[a].y); ctx.lineTo(c[b].x, c[b].y); ctx.stroke(); });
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
      <div className="pointer-events-none absolute left-5 top-[72px] flex flex-col gap-1">
        <span className="mono-num text-[11px] text-[var(--signal-primary)]">
          {mode === 'linear3d' && linearData
            ? `真实 3D 方程平面交会 · x* = (${linearData.x.map(v => formatNum(v, 5)).join(', ')})`
            : `3D 空间线性变换 I → M (t=${morphT.toFixed(2)})`}
        </span>
        <span className="text-[11px] text-[var(--ink-muted)]">
          {webglFailed ? '2D 投影降级视图' : '拖拽旋转视角 · 滚轮缩放'}
        </span>
      </div>
    </div>
  );
}
