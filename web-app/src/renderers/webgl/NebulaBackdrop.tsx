import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { ThemeMode } from '../../types/math';
import { createBokehStarfield, createNebulaDome } from './cinemaKit';

interface NebulaBackdropProps {
  theme: ThemeMode;
  accentHex: string;
}

/**
 * Lightweight full-bleed GPU WebGL2 Nebula + Bokeh Starfield + Orbital Ring Backdrop
 * Mounted behind transparent 2D Canvas stages so Act III shares the exact same cosmic depth as 3D stages.
 * Strictly unmounted when ThreeStage is active (guarantees 1 active WebGL context app-wide).
 */
export function NebulaBackdrop({ theme, accentHex }: NebulaBackdropProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const tintRef = useRef(new THREE.Color(accentHex).getHex());
  const mouseRef = useRef({ tx: 0, ty: 0, x: 0, y: 0 });
  tintRef.current = new THREE.Color(accentHex).getHex();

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
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const w0 = host.clientWidth || window.innerWidth;
    const h0 = host.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w0, h0);
    renderer.setClearColor(new THREE.Color(isPaper ? '#F6F3EA' : '#040814'), 1);

    host.innerHTML = '';
    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, w0 / Math.max(1, h0), 0.1, 140);
    camera.position.set(0, 0, 12);

    const dome = createNebulaDome(isPaper, tintRef.current);
    scene.add(dome.mesh);

    const stars = createBokehStarfield({
      count: isPaper ? 260 : 920,
      radius: 26,
      colors: isPaper
        ? [0x1d4ed8, 0xd9480f, 0x0d9488]
        : [0x5ce1ff, 0xffd180, 0x5ef2c4, 0xff9ac4, 0xe8f3ff],
      isPaper,
      dpr,
      sizeScale: isPaper ? 0.55 : 0.85
    });
    scene.add(stars.points);

    // Subtle drifting astronomical rings deep behind the 2D math stage
    const ringGrp = new THREE.Group();
    const r1Geo = new THREE.TorusGeometry(6.8, 0.012, 8, 96);
    const r1Mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(tintRef.current),
      transparent: true,
      opacity: isPaper ? 0.06 : 0.12
    });
    const r1 = new THREE.Mesh(r1Geo, r1Mat);
    r1.rotation.set(1.18, 0.25, 0);
    const r2Geo = new THREE.TorusGeometry(8.9, 0.008, 8, 96);
    const r2Mat = new THREE.MeshBasicMaterial({
      color: isPaper ? 0xd9480f : 0xffd180,
      transparent: true,
      opacity: isPaper ? 0.05 : 0.09
    });
    const r2 = new THREE.Mesh(r2Geo, r2Mat);
    r2.rotation.set(-0.92, 0.42, 0);
    ringGrp.add(r1, r2);
    ringGrp.position.z = -4;
    scene.add(ringGrp);

    let raf = 0;
    const t0 = performance.now();

    const draw = (now: number) => {
      const t = reduced ? 0.6 : Math.max(0, (now - t0) * 0.001);
      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.04;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.04;

      dome.setTint(tintRef.current);
      dome.tick(t, 0.06);
      r1Mat.color.lerp(new THREE.Color(tintRef.current), 0.05);

      stars.material.uniforms.uTime.value = t;
      stars.points.rotation.y = t * 0.014;
      stars.points.rotation.x = t * 0.006;

      ringGrp.rotation.z = t * 0.025;
      camera.position.x = mouseRef.current.x * 0.45;
      camera.position.y = -mouseRef.current.y * 0.32;
      camera.lookAt(0, 0, -2);

      renderer!.render(scene, camera);
      if (!reduced) raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);

    const onResize = () => {
      const nw = host.clientWidth || window.innerWidth;
      const nh = host.clientHeight || window.innerHeight;
      camera.aspect = nw / Math.max(1, nh);
      camera.updateProjectionMatrix();
      renderer!.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      dome.dispose();
      stars.dispose();
      r1Geo.dispose(); r1Mat.dispose();
      r2Geo.dispose(); r2Mat.dispose();
      renderer!.dispose();
    };
  }, [theme]);

  return <div ref={hostRef} className="pointer-events-none fixed inset-0 z-0 h-full w-full" aria-hidden="true" />;
}
