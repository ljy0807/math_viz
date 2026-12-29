import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type {
  BigBatchResponse,
  BigIntStep,
  CurveData,
  DerivativeBatchResponse,
  EBatchResponse,
  ExtremumBatchResponse,
  IntegralBatchResponse,
  LinearBatchResponse,
  MatrixBatchResponse,
  PaletteColors,
  PiBatchResponse,
  QuadraticBatchResponse,
  RadixBatchResponse,
  ZeroBatchResponse
} from '../../types/math';
import { clamp } from '../../utils/format';
import {
  createBokehStarfield,
  createCinemaComposer,
  createCinemaEnvironment,
  createNebulaDome,
  createObsidianMirrorFloor
} from './cinemaKit';
import { buildIntegral3DScene, buildPi3DScene, buildQuadratic3DScene } from './scenes/analyticScenes';
import { buildE3DScene, buildHigh3DScene } from './scenes/cosmicScenes';
import { buildBase3DScene, buildDerivative3DScene, buildExtremum3DScene, buildRoot3DScene } from './scenes/extraScenes';
import { buildLinear3DScene, buildMatrix3DScene } from './scenes/spatialScenes';
import type { SceneController, ScenePayload, ThreeMode } from './scenes/types';

export type { ThreeMode };
export type CameraPreset = 'orbit' | 'top' | 'reset';

interface ThreeStageProps {
  mode: ThreeMode;
  linearData?: LinearBatchResponse;
  matrixData?: MatrixBatchResponse;
  eData?: EBatchResponse;
  eActiveIndex?: number;
  highData?: { response: BigBatchResponse; steps: BigIntStep[]; expression: string };
  highActiveIndex?: number;
  integralData?: { response: IntegralBatchResponse; curve?: CurveData; activeIndex: number };
  quadraticData?: { response: QuadraticBatchResponse; curve?: CurveData };
  piData?: { response: PiBatchResponse; activeIndex: number };
  derivativeData?: { response: DerivativeBatchResponse; curve?: CurveData; activeIndex: number };
  rootData?: { response: ZeroBatchResponse; curve?: CurveData; activeIndex: number };
  extremumData?: { response: ExtremumBatchResponse; curve?: CurveData; activeIndex: number };
  baseData?: { response: RadixBatchResponse; activeIndex: number };
  morphT: number;
  palette: PaletteColors;
  stageOffsetX?: number;
  cameraCmd?: { preset: CameraPreset; nonce: number } | null;
  canvasRefOut?: (canvas: HTMLCanvasElement | null) => void;
}

/**
 * Persistent 60fps Full-Bleed WebGL2 Mirror-Floor Cinema Engine (ALL 11 Modes):
 * RoomEnvironment PBR IBL + Real-Time Obsidian Mirror Floor (Reflector.js) + Velvet Nebula Dome
 * + Circular Bokeh Stars + Selective HDR UnrealBloomPass + CinematicFinishPass + Camera Presets.
 */
export function ThreeStage({
  mode,
  linearData,
  matrixData,
  eData,
  eActiveIndex = 0,
  highData,
  highActiveIndex = 0,
  integralData,
  quadraticData,
  piData,
  derivativeData,
  rootData,
  extremumData,
  baseData,
  morphT,
  palette,
  stageOffsetX = 0,
  cameraCmd,
  canvasRefOut
}: ThreeStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fallbackRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const payloadRef = useRef<ScenePayload>({
    linearData, matrixData, eData, eActiveIndex, highData, highActiveIndex,
    integralData, quadraticData, piData, derivativeData, rootData, extremumData, baseData,
    morphT, palette
  });
  payloadRef.current = {
    linearData, matrixData, eData, eActiveIndex, highData, highActiveIndex,
    integralData, quadraticData, piData, derivativeData, rootData, extremumData, baseData,
    morphT, palette
  };

  const offsetRef = useRef(stageOffsetX);
  offsetRef.current = stageOffsetX;

  const orbit = useRef({
    yaw: 0.74, pitch: 0.34, dist: 10.6,
    targetYaw: 0.74, targetPitch: 0.34, targetDist: 10.6,
    dragging: false, lastX: 0, lastY: 0, autoOrbit: true
  });
  const defaultOrbitRef = useRef({ yaw: 0.74, pitch: 0.34, dist: 10.6 });

  useEffect(() => {
    if (!cameraCmd) return;
    if (cameraCmd.preset === 'top') {
      orbit.current.targetYaw = 0;
      orbit.current.targetPitch = 1.32;
      orbit.current.targetDist = Math.max(11.5, defaultOrbitRef.current.dist * 1.12);
      orbit.current.autoOrbit = false;
    } else if (cameraCmd.preset === 'orbit') {
      orbit.current.autoOrbit = true;
    } else {
      orbit.current.targetYaw = defaultOrbitRef.current.yaw;
      orbit.current.targetPitch = defaultOrbitRef.current.pitch;
      orbit.current.targetDist = defaultOrbitRef.current.dist;
      orbit.current.autoOrbit = true;
    }
  }, [cameraCmd]);

  useEffect(() => {
    if (webglFailed || !containerRef.current) return;
    const container = containerRef.current;
    const pal = payloadRef.current.palette;
    const isPaper = pal.isPaper;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const w0 = container.clientWidth || window.innerWidth;
    const h0 = container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w0, h0);
    renderer.setClearColor(new THREE.Color(isPaper ? '#F6F3EA' : '#02040a'), 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isPaper ? 1.0 : 1.02;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.cursor = 'grab';
    container.innerHTML = '';
    container.appendChild(canvas);
    canvasRefOut?.(canvas);

    const scene = new THREE.Scene();
    const env = createCinemaEnvironment(renderer);
    if (env) scene.environment = env.envMap;

    const camera = new THREE.PerspectiveCamera(42, w0 / Math.max(1, h0), 0.1, 200);

    let ctrl: SceneController;
    switch (mode) {
      case 'linear3d': ctrl = buildLinear3DScene(scene, pal); break;
      case 'matrix3d': ctrl = buildMatrix3DScene(scene, pal, dpr); break;
      case 'e3d': ctrl = buildE3DScene(scene, pal, dpr); break;
      case 'high3d': ctrl = buildHigh3DScene(scene, pal); break;
      case 'integral3d': ctrl = buildIntegral3DScene(scene, pal, dpr); break;
      case 'quadratic3d': ctrl = buildQuadratic3DScene(scene, pal); break;
      case 'pi3d': ctrl = buildPi3DScene(scene, pal); break;
      case 'derivative3d': ctrl = buildDerivative3DScene(scene, pal); break;
      case 'root3d': ctrl = buildRoot3DScene(scene, pal); break;
      case 'extremum3d': ctrl = buildExtremum3DScene(scene, pal); break;
      case 'base3d': ctrl = buildBase3DScene(scene, pal); break;
    }

    defaultOrbitRef.current = { ...ctrl.defaultOrbit };
    orbit.current.yaw = ctrl.defaultOrbit.yaw;
    orbit.current.pitch = ctrl.defaultOrbit.pitch;
    orbit.current.dist = ctrl.defaultOrbit.dist;
    orbit.current.targetYaw = ctrl.defaultOrbit.yaw;
    orbit.current.targetPitch = ctrl.defaultOrbit.pitch;
    orbit.current.targetDist = ctrl.defaultOrbit.dist;
    orbit.current.autoOrbit = true;

    const nebula = createNebulaDome(isPaper, ctrl.accentHex);
    scene.add(nebula.mesh);

    const stars = createBokehStarfield({
      count: isPaper ? 240 : 1200,
      radius: 34,
      colors: isPaper
        ? [0x1d4ed8, 0xd9480f, 0x0d9488]
        : [0x5ce1ff, 0xffd180, 0x5ef2c4, 0xff9ac4, 0xe8f3ff],
      isPaper,
      dpr,
      sizeScale: isPaper ? 0.55 : 0.88
    });
    scene.add(stars.points);

    const mirrorFloor = ctrl.needsFloor ? createObsidianMirrorFloor(isPaper, ctrl.accentHex) : null;
    if (mirrorFloor) {
      mirrorFloor.group.position.y = ctrl.floorY ?? -0.02;
      scene.add(mirrorFloor.group);
    }

    const keyLight = new THREE.DirectionalLight(0xfff5e0, isPaper ? 1.4 : 1.25);
    keyLight.position.set(8, 12, 8);
    const rimLight = new THREE.DirectionalLight(0x6bdcff, isPaper ? 0.5 : 1.0);
    rimLight.position.set(-10, 6, -8);
    scene.add(keyLight, rimLight);

    // Disable bloom on high3d & linear3d so holographic digit shards & glass planes stay razor-sharp
    const bloomStrength =
      mode === 'linear3d' || mode === 'high3d' ? 0.0 :
      mode === 'e3d' || mode === 'extremum3d' ? 0.34 : 0.28;
    const cinema = bloomStrength > 0
      ? createCinemaComposer(renderer, scene, camera, w0, h0, dpr, {
          isPaper,
          bloomStrength,
          bloomRadius: 0.38,
          bloomThreshold: 0.74,
          chroma: 0.0012,
          vignette: 0.26,
          grain: 0.012
        })
      : null;

    const applyCameraOffset = (w: number, h: number, ox: number) => {
      if (Math.abs(ox) < 2) camera.clearViewOffset();
      else camera.setViewOffset(w, h, -ox, 0, w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    let curOffsetX = offsetRef.current;
    applyCameraOffset(w0, h0, curOffsetX);

    const lookTarget = new THREE.Vector3();
    const curLook = new THREE.Vector3();

    let raf = 0;
    const t0 = performance.now();

    const tick = (now: number) => {
      const t = reduced ? 0.8 : Math.max(0, (now - t0) * 0.001);
      const cw = container.clientWidth || w0;
      const ch = container.clientHeight || h0;

      if (Math.abs(offsetRef.current - curOffsetX) > 0.5) {
        curOffsetX += (offsetRef.current - curOffsetX) * 0.14;
        applyCameraOffset(cw, ch, curOffsetX);
      }

      if (!reduced && orbit.current.autoOrbit && !orbit.current.dragging) {
        orbit.current.targetYaw += mode === 'e3d' || mode === 'high3d' ? 0.0016 : 0.0022;
      }

      orbit.current.yaw += (orbit.current.targetYaw - orbit.current.yaw) * 0.12;
      orbit.current.pitch += (orbit.current.targetPitch - orbit.current.pitch) * 0.12;
      orbit.current.dist += (orbit.current.targetDist - orbit.current.dist) * 0.12;

      nebula.tick(t, 0.04);
      stars.material.uniforms.uTime.value = t;
      stars.points.rotation.y = reduced ? 0 : t * 0.014;

      ctrl.update(t, payloadRef.current, camera, lookTarget);

      curLook.lerp(lookTarget, 0.12);
      const r = orbit.current.dist;
      const p = orbit.current.pitch;
      const y = orbit.current.yaw;
      camera.position.set(
        curLook.x + r * Math.cos(p) * Math.sin(y),
        curLook.y + r * Math.sin(p),
        curLook.z + r * Math.cos(p) * Math.cos(y)
      );
      camera.lookAt(curLook);

      if (cinema) {
        cinema.setTime(t);
        cinema.composer.render();
      } else {
        renderer.render(scene, camera);
      }
      if (!reduced) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    const onDown = (e: PointerEvent) => {
      orbit.current.dragging = true;
      orbit.current.autoOrbit = false;
      orbit.current.lastX = e.clientX;
      orbit.current.lastY = e.clientY;
      canvas.style.cursor = 'grabbing';
      canvas.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!orbit.current.dragging) return;
      const dx = e.clientX - orbit.current.lastX;
      const dy = e.clientY - orbit.current.lastY;
      orbit.current.lastX = e.clientX;
      orbit.current.lastY = e.clientY;
      orbit.current.targetYaw -= dx * 0.008;
      orbit.current.targetPitch = clamp(orbit.current.targetPitch + dy * 0.007, -0.35, 1.42);
    };
    const onUp = () => {
      orbit.current.dragging = false;
      canvas.style.cursor = 'grab';
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.current.targetDist = clamp(orbit.current.targetDist * (e.deltaY > 0 ? 1.09 : 0.92), 4.2, 26);
    };
    const onDbl = () => {
      orbit.current.targetYaw = defaultOrbitRef.current.yaw;
      orbit.current.targetPitch = defaultOrbitRef.current.pitch;
      orbit.current.targetDist = defaultOrbitRef.current.dist;
      orbit.current.autoOrbit = true;
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDbl);

    const ro = new ResizeObserver(() => {
      const nw = container.clientWidth;
      const nh = container.clientHeight;
      if (nw <= 0 || nh <= 0) return;
      renderer.setSize(nw, nh);
      applyCameraOffset(nw, nh, curOffsetX);
      if (cinema) cinema.resize(nw, nh, dpr);
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDbl);
      canvasRefOut?.(null);
      ctrl.dispose();
      nebula.dispose();
      stars.dispose();
      if (mirrorFloor) mirrorFloor.dispose();
      if (cinema) cinema.dispose();
      if (env) env.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, palette.isPaper, webglFailed]);

  if (webglFailed) {
    return <canvas ref={fallbackRef} className="block h-full w-full" aria-label="三维几何降级画布" />;
  }

  return (
    <div ref={containerRef} className="relative h-full w-full select-none" aria-label="WebGL2 镜面三维数学博物馆" />
  );
}
