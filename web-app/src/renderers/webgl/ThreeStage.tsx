import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type {
  BigBatchResponse,
  BigIntStep,
  CurveData,
  EBatchResponse,
  IntegralBatchResponse,
  LinearBatchResponse,
  MatrixBatchResponse,
  PaletteColors,
  PiBatchResponse,
  QuadraticBatchResponse
} from '../../types/math';
import { clamp } from '../../utils/format';
import {
  createBokehStarfield,
  createCinemaComposer,
  createCinemaEnvironment,
  createInfiniteFloorGrid,
  createNebulaDome
} from './cinemaKit';
import { buildIntegral3DScene, buildPi3DScene, buildQuadratic3DScene } from './scenes/analyticScenes';
import { buildE3DScene, buildHigh3DScene } from './scenes/cosmicScenes';
import { buildLinear3DScene, buildMatrix3DScene } from './scenes/spatialScenes';
import type { SceneController, ScenePayload, ThreeMode } from './scenes/types';

export type { ThreeMode };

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
  morphT: number;
  palette: PaletteColors;
  stageOffsetX?: number;
  canvasRefOut?: (canvas: HTMLCanvasElement | null) => void;
}

/**
 * Persistent 60fps Full-Bleed WebGL2 Cinema Engine (7 Modes):
 * Uses RoomEnvironment PBR IBL, Nebula Dome, Circular Bokeh Starfield,
 * Infinite Analytic Shader Floor, Selective HDR UnrealBloomPass + CinematicFinishPass,
 * and dynamic camera framing via setViewOffset so subjects center cleanly between floating HUD panels.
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
  morphT,
  palette,
  stageOffsetX = 0,
  canvasRefOut
}: ThreeStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fallbackRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const payloadRef = useRef<ScenePayload>({
    linearData, matrixData, eData, eActiveIndex, highData, highActiveIndex,
    integralData, quadraticData, piData, morphT, palette
  });
  payloadRef.current = {
    linearData, matrixData, eData, eActiveIndex, highData, highActiveIndex,
    integralData, quadraticData, piData, morphT, palette
  };

  const offsetRef = useRef(stageOffsetX);
  offsetRef.current = stageOffsetX;

  const orbit = useRef({
    yaw: 0.76, pitch: 0.4, dist: 11.2,
    targetYaw: 0.76, targetPitch: 0.4, targetDist: 11.2,
    dragging: false, lastX: 0, lastY: 0, autoOrbit: true
  });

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
    renderer.setClearColor(new THREE.Color(isPaper ? '#F6F3EA' : '#030712'), 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isPaper ? 1.0 : 0.96;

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

    // Mount active modular mathematical sculpture scene
    let ctrl: SceneController;
    switch (mode) {
      case 'linear3d': ctrl = buildLinear3DScene(scene, pal); break;
      case 'matrix3d': ctrl = buildMatrix3DScene(scene, pal, dpr); break;
      case 'e3d': ctrl = buildE3DScene(scene, pal, dpr); break;
      case 'high3d': ctrl = buildHigh3DScene(scene, pal); break;
      case 'integral3d': ctrl = buildIntegral3DScene(scene, pal, dpr); break;
      case 'quadratic3d': ctrl = buildQuadratic3DScene(scene, pal); break;
      case 'pi3d': ctrl = buildPi3DScene(scene, pal); break;
    }

    orbit.current.yaw = ctrl.defaultOrbit.yaw;
    orbit.current.pitch = ctrl.defaultOrbit.pitch;
    orbit.current.dist = ctrl.defaultOrbit.dist;
    orbit.current.targetYaw = ctrl.defaultOrbit.yaw;
    orbit.current.targetPitch = ctrl.defaultOrbit.pitch;
    orbit.current.targetDist = ctrl.defaultOrbit.dist;
    orbit.current.autoOrbit = true;

    // Shared deep-space nebula dome & circular diffraction bokeh stars
    const nebula = createNebulaDome(isPaper, ctrl.accentHex);
    scene.add(nebula.mesh);

    const stars = createBokehStarfield({
      count: isPaper ? 280 : 1200,
      radius: 34,
      colors: isPaper
        ? [0x1d4ed8, 0xd9480f, 0x0d9488]
        : [0x5ce1ff, 0xffd180, 0x5ef2c4, 0xff9ac4, 0xe8f3ff],
      isPaper,
      dpr,
      sizeScale: isPaper ? 0.6 : 0.88
    });
    scene.add(stars.points);

    const floor = ctrl.needsFloor ? createInfiniteFloorGrid(isPaper, ctrl.accentHex) : null;
    if (floor) scene.add(floor.mesh);

    // Subtle key & rim lights complementing PBR RoomEnvironment IBL
    const keyLight = new THREE.DirectionalLight(0xfff5e0, isPaper ? 1.4 : 1.1);
    keyLight.position.set(8, 12, 8);
    const rimLight = new THREE.DirectionalLight(0x6bdcff, isPaper ? 0.5 : 0.9);
    rimLight.position.set(-10, 6, -8);
    scene.add(keyLight, rimLight);

    // Selective HDR Bloom + Cinematic Chromatic Aberration / Vignette / Grain
    const bloomStrength =
      mode === 'e3d' ? 0.28 :
      mode === 'matrix3d' ? 0.22 :
      mode === 'integral3d' || mode === 'quadratic3d' || mode === 'pi3d' ? 0.24 :
      0.0;
    const cinema = bloomStrength > 0
      ? createCinemaComposer(renderer, scene, camera, w0, h0, dpr, {
          isPaper,
          bloomStrength,
          bloomRadius: 0.34,
          bloomThreshold: 0.78,
          chroma: 0.0012,
          vignette: 0.22,
          grain: 0.012
        })
      : null;

    // Gentle framing shift so hero sculpture centers in the clear aperture between floating HUD panels
    const applyCameraOffset = (w: number, h: number, ox: number) => {
      if (Math.abs(ox) < 2) {
        camera.clearViewOffset();
      } else {
        camera.setViewOffset(w, h, -ox, 0, w, h);
      }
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

      // Smoothly ease aperture center when floating panels expand/collapse
      if (Math.abs(offsetRef.current - curOffsetX) > 0.5) {
        curOffsetX += (offsetRef.current - curOffsetX) * 0.14;
        applyCameraOffset(cw, ch, curOffsetX);
      }

      if (!reduced && orbit.current.autoOrbit && !orbit.current.dragging) {
        orbit.current.targetYaw += mode === 'e3d' || mode === 'high3d' ? 0.0014 : 0.002;
      }

      orbit.current.yaw += (orbit.current.targetYaw - orbit.current.yaw) * 0.12;
      orbit.current.pitch += (orbit.current.targetPitch - orbit.current.pitch) * 0.12;
      orbit.current.dist += (orbit.current.targetDist - orbit.current.dist) * 0.12;

      nebula.tick(t, 0.04);
      stars.material.uniforms.uTime.value = t;
      stars.points.rotation.y = reduced ? 0 : t * 0.015;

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
      orbit.current.targetPitch = clamp(orbit.current.targetPitch + dy * 0.007, -1.25, 1.38);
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
      orbit.current.targetYaw = ctrl.defaultOrbit.yaw;
      orbit.current.targetPitch = ctrl.defaultOrbit.pitch;
      orbit.current.targetDist = ctrl.defaultOrbit.dist;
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
      if (floor) floor.dispose();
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
    <div ref={containerRef} className="relative h-full w-full select-none" aria-label="WebGL2 三维星穹剧场" />
  );
}
