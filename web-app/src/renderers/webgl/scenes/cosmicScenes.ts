import * as THREE from 'three';
import type { PaletteColors } from '../../../types/math';
import { clamp } from '../../../utils/format';
import {
  createBokehStarfield,
  createPlasmaBeamMaterial,
  createVolumetricGodRayMaterial,
  makeCrispGlyphTexture,
  makeHologramTileTexture
} from '../cinemaKit';
import type { SceneController, ScenePayload } from './types';

const SOLAR_VERT = `
varying vec3 vN;
varying vec3 vV;
varying vec3 vLocal;
void main() {
  vLocal = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const SOLAR_FRAG = `
uniform float uTime;
uniform float uPaper;
varying vec3 vN;
varying vec3 vV;
varying vec3 vLocal;
void main() {
  float ndv = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.3);
  float gran = sin(vLocal.x * 9.0 + uTime * 1.5) * cos(vLocal.y * 8.5 - uTime * 1.2) * sin(vLocal.z * 9.5 + uTime * 0.9);
  gran = gran * 0.5 + 0.5;
  if (uPaper > 0.5) {
    vec3 col = mix(vec3(0.82, 0.26, 0.05), vec3(0.98, 0.62, 0.24), pow(ndv, 1.3) + gran * 0.14);
    gl_FragColor = vec4(col, 0.96);
    return;
  }
  vec3 deepAmber = vec3(0.56, 0.30, 0.05);
  vec3 gold = vec3(0.96, 0.68, 0.24);
  vec3 rim = vec3(1.0, 0.91, 0.68);
  vec3 col = mix(deepAmber, gold, pow(ndv, 1.2) * 0.8 + gran * 0.22);
  col = mix(col, rim, fresnel * 0.92);
  gl_FragColor = vec4(col, 0.96);
}
`;

/**
 * e3d: Golden-Spiral Exponential Cathedral (ZERO virus sticks!)
 * Central solar 'e' core radiates 20 curved ascending logarithmic energy arcs
 * converging up toward an emerald-gold convergence crown over an Obsidian Mirror Floor!
 */
export function buildE3DScene(scene: THREE.Scene, pal: PaletteColors, dpr: number): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const eGroup = new THREE.Group();
  scene.add(eGroup);

  const sunCoreMat = track(
    new THREE.ShaderMaterial({
      vertexShader: SOLAR_VERT,
      fragmentShader: SOLAR_FRAG,
      transparent: true,
      uniforms: { uTime: { value: 0 }, uPaper: { value: isPaper ? 1.0 : 0.0 } }
    })
  );
  const sunCore = new THREE.Mesh(track(new THREE.SphereGeometry(0.68, 44, 44)), sunCoreMat);
  sunCore.position.y = 0.05;

  const godRayMat = track(createVolumetricGodRayMaterial(isPaper ? 0xd9480f : 0xffd180, isPaper, 0.48));
  const pillar = new THREE.Mesh(track(new THREE.CylinderGeometry(1.15, 0.32, 5.2, 28, 1, true)), godRayMat);
  pillar.position.y = 1.9;

  const eSprite = new THREE.Sprite(
    track(new THREE.SpriteMaterial({ map: track(makeCrispGlyphTexture('e', isPaper ? '#FFFFFF' : '#FFF9E8', 118, false)), transparent: true, depthTest: false }))
  );
  eSprite.scale.set(1.12, 1.12, 1);
  eSprite.position.y = 0.05;
  eSprite.renderOrder = 10;

  const goldMat = track(
    new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xd9480f : 0xffd180, metalness: 0.9, roughness: 0.14, clearcoat: 1.0 })
  );
  const halo1 = new THREE.Mesh(track(new THREE.TorusGeometry(1.28, 0.032, 16, 96)), goldMat);
  const halo2 = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.66, 0.02, 14, 96)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff, metalness: 0.85, roughness: 0.16, clearcoat: 1.0 }))
  );
  halo2.rotation.set(0.82, 0.3, 0);

  const crownMat = track(createPlasmaBeamMaterial(isPaper ? 0x0d9488 : 0x5ef2c4, isPaper));
  const crown = new THREE.Mesh(track(new THREE.TorusGeometry(2.65, 0.04, 16, 128)), crownMat);
  crown.rotation.x = Math.PI / 2;
  crown.position.y = 2.85;

  eGroup.add(sunCore, pillar, eSprite, halo1, halo2, crown);

  // 20 Ascending Curved Golden-Spiral Energy Ribbons (driven by exact C++ frames[k].term)
  const beamGold = track(createPlasmaBeamMaterial(isPaper ? 0xd9480f : 0xffd180, isPaper));
  const beamCyan = track(createPlasmaBeamMaterial(isPaper ? 0x1d4ed8 : 0x5ce1ff, isPaper));
  const beamRose = track(createPlasmaBeamMaterial(isPaper ? 0xbe123c : 0xff8fb8, isPaper));
  const ribbons: { mesh: THREE.Mesh; orb: THREE.Mesh; curve: THREE.CatmullRomCurve3 }[] = [];
  const orbGeo = track(new THREE.SphereGeometry(0.085, 16, 16));

  for (let k = 0; k < 20; k++) {
    const baseAng = (k / 20) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 24; s++) {
      const u = s / 24;
      const r = 0.72 + Math.pow(u, 0.85) * 1.93;
      const ang = baseAng + u * 2.25;
      const y = -0.35 + Math.pow(u, 0.92) * 3.2;
      pts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const mat = k % 3 === 0 ? beamGold : k % 3 === 1 ? beamCyan : beamRose;
    const mesh = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 36, 0.024, 8, false)), mat);
    const orb = new THREE.Mesh(orbGeo, track(new THREE.MeshBasicMaterial({ color: isPaper ? 0x0d9488 : 0xffffff })));
    eGroup.add(mesh, orb);
    ribbons.push({ mesh, orb, curve });
  }

  // Swirling ascending bokeh dust vortex
  const vCount = 480;
  const vBase = new Float32Array(vCount * 3);
  const vPos = new Float32Array(vCount * 3);
  const vCol = new Float32Array(vCount * 3);
  const vSize = new Float32Array(vCount);
  const tmpC = new THREE.Color();
  for (let i = 0; i < vCount; i++) {
    const u = i / vCount;
    const ang = u * Math.PI * 18;
    const r = 0.9 + ((i * 17.3) % 100) / 100 * 3.2;
    const y = -1.6 + u * 4.8;
    vBase[i * 3] = ang; vBase[i * 3 + 1] = r; vBase[i * 3 + 2] = y;
    vPos[i * 3] = Math.cos(ang) * r; vPos[i * 3 + 1] = y; vPos[i * 3 + 2] = Math.sin(ang) * r;
    tmpC.setHex(i % 3 === 0 ? 0xffd180 : i % 3 === 1 ? 0x5ce1ff : 0x5ef2c4);
    vCol[i * 3] = tmpC.r; vCol[i * 3 + 1] = tmpC.g; vCol[i * 3 + 2] = tmpC.b;
    vSize[i] = 0.14 + (i % 6) * 0.018;
  }
  const vortex = createBokehStarfield({
    count: vCount, radius: 4, colors: [0xffd180], isPaper, dpr, sizeScale: 0.72,
    customPositions: vPos, customColors: vCol, customSizes: vSize
  });
  eGroup.add(vortex.points);

  return {
    needsFloor: true,
    floorY: -1.85,
    accentHex: isPaper ? 0xd9480f : 0xffd180,
    defaultOrbit: { yaw: 0.35, pitch: 0.24, dist: 10.8 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      sunCoreMat.uniforms.uTime.value = t;
      godRayMat.uniforms.uTime.value = t;
      crownMat.uniforms.uTime.value = t;
      beamGold.uniforms.uTime.value = t;
      beamCyan.uniforms.uTime.value = t;
      beamRose.uniforms.uTime.value = t;
      vortex.material.uniforms.uTime.value = t;

      const ed = payload.eData;
      const eLimit = ed ? Math.min(ed.frames.length - 1, payload.eActiveIndex ?? 0) : -1;
      ribbons.forEach((rb, k) => {
        const visible = !!ed && k <= eLimit;
        rb.mesh.visible = visible;
        rb.orb.visible = visible;
        if (!visible) return;
        const term = ed!.frames[k].term;
        const logMag = Math.max(0.28, (Math.log10(Math.max(term, 1e-18)) + 18) / 18);
        rb.mesh.scale.set(0.85 + logMag * 0.25, 0.8 + logMag * 0.25, 0.85 + logMag * 0.25);
        const phase = (((t * (0.28 + (k % 5) * 0.04) + k * 0.13) % 1.0) + 1.0) % 1.0;
        rb.curve.getPoint(phase, rb.orb.position);
        rb.orb.position.multiply(rb.mesh.scale);
        rb.orb.scale.setScalar(0.65 + logMag * 0.75);
      });

      const pa = vortex.points.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < vCount; i++) {
        const ang = vBase[i * 3] + t * 0.22;
        const r = vBase[i * 3 + 1];
        const y = -1.6 + (((vBase[i * 3 + 2] + 1.6 + t * 0.24) % 4.8) + 4.8) % 4.8;
        pa.setXYZ(i, Math.cos(ang) * r, y, Math.sin(ang) * r);
      }
      pa.needsUpdate = true;

      halo1.rotation.x = t * 0.34;
      halo1.rotation.y = t * 0.25;
      halo2.rotation.y = -t * 0.3;
      crown.rotation.z = t * 0.18;
      lookTarget.set(0, 0.95, 0);
    },
    dispose: () => {
      vortex.dispose();
      disposables.forEach((d) => d.dispose());
    }
  };
}

const DIGIT_COLORS_DARK = [
  '#8FCBFF', '#5CE1FF', '#5EF2C4', '#FFD180', '#FF9AC4',
  '#B69CFF', '#7EE0FF', '#FFE099', '#75F7B8', '#FFA3B8'
];
const DIGIT_COLORS_LIGHT = [
  '#1D4ED8', '#0284C7', '#0D9488', '#D9480F', '#BE123C',
  '#4338CA', '#0369A1', '#B45309', '#0F766E', '#9F1239'
];

function makeInfinityTubeCurve(scale = 1.0): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * Math.PI * 2;
    const d = 1 + Math.sin(t) * Math.sin(t);
    pts.push(new THREE.Vector3((Math.cos(t) / d) * 1.55 * scale, ((Math.sin(t) * Math.cos(t)) / d) * 1.15 * scale, Math.sin(t * 2) * 0.34 * scale));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

/**
 * high3d: Quantum-Helix Digit Tower + Colossal PBR Liquid-Gold Möbius ∞
 * ZERO flat gray disc, ZERO bulky keycaps! Sleek translucent digit shards climb a towering double-helix!
 */
export function buildHigh3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const highGroup = new THREE.Group();
  const digitGroup = new THREE.Group();
  scene.add(highGroup);

  // Volumetric emerald-gold core light pillar (NO dull solid disc!)
  const coreRayMat = track(createVolumetricGodRayMaterial(isPaper ? 0xd9480f : 0x5ef2c4, isPaper, 0.42));
  const corePillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.72, 7.6, 28, 1, true)), coreRayMat);
  corePillar.position.y = 0.2;

  const infCurve = makeInfinityTubeCurve(0.95);
  const infSculpt = new THREE.Mesh(
    track(new THREE.TubeGeometry(infCurve, 96, 0.11, 20, true)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: isPaper ? 0xd9480f : 0xffd180,
        metalness: 0.92,
        roughness: 0.12,
        clearcoat: 1.0,
        emissive: new THREE.Color(isPaper ? 0xd9480f : 0xffbd5e),
        emissiveIntensity: isPaper ? 0.08 : 0.38
      })
    )
  );
  const infBead = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.15, 16, 16)),
    track(new THREE.MeshBasicMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff }))
  );

  // Twin ascending golden & cyan helical backbone rails
  const helixMatA = track(createPlasmaBeamMaterial(isPaper ? 0xd9480f : 0xffd180, isPaper));
  const helixMatB = track(createPlasmaBeamMaterial(isPaper ? 0x1d4ed8 : 0x5ce1ff, isPaper));
  [0, Math.PI].forEach((offset, idx) => {
    const hPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 72; i++) {
      const u = i / 72;
      const a = u * Math.PI * 4.5 + offset;
      hPts.push(new THREE.Vector3(Math.cos(a) * 2.55, -2.55 + u * 5.2, Math.sin(a) * 2.55));
    }
    highGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hPts), 96, 0.022, 8, false)), idx === 0 ? helixMatA : helixMatB));
  });

  highGroup.add(corePillar, infSculpt, infBead, digitGroup);

  const dCols = isPaper ? DIGIT_COLORS_LIGHT : DIGIT_COLORS_DARK;
  const digitTextures: THREE.CanvasTexture[] = [];
  for (let d = 0; d <= 9; d++) {
    digitTextures.push(track(makeHologramTileTexture(String(d), dCols[d], isPaper)));
  }
  digitTextures.push(track(makeHologramTileTexture('−', isPaper ? '#DC2626' : '#FF8FB8', isPaper)));

  const digitSprites: { sprite: THREE.Sprite; u: number; strand: number }[] = [];
  let lastDigits = '';

  const rebuildDigits = (raw: string) => {
    digitSprites.forEach((ds) => {
      (ds.sprite.material as THREE.SpriteMaterial).dispose();
      digitGroup.remove(ds.sprite);
    });
    digitSprites.length = 0;
    const chars = raw.slice(0, 84).split('');
    chars.forEach((ch, i) => {
      const u = i / Math.max(1, chars.length - 1);
      const texIdx = ch === '-' ? 10 : clamp(parseInt(ch, 10) || 0, 0, 9);
      const mat = new THREE.SpriteMaterial({
        map: digitTextures[texIdx],
        transparent: true,
        depthWrite: false,
        opacity: 0.96
      });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(0.56, 0.56, 1);
      digitGroup.add(sp);
      digitSprites.push({ sprite: sp, u, strand: i % 2 });
    });
  };

  return {
    needsFloor: true,
    floorY: -2.85,
    accentHex: isPaper ? 0xd9480f : 0xffd180,
    defaultOrbit: { yaw: 0.3, pitch: 0.16, dist: 10.6 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      coreRayMat.uniforms.uTime.value = t;
      helixMatA.uniforms.uTime.value = t;
      helixMatB.uniforms.uTime.value = t;
      const val = payload.highData?.response?.value ?? '0';
      if (val !== lastDigits) {
        lastDigits = val;
        rebuildDigits(val);
      }
      infCurve.getPoint((((t * 0.28) % 1.0) + 1.0) % 1.0, infBead.position);
      infSculpt.rotation.y = Math.sin(t * 0.38) * 0.25;

      digitSprites.forEach((ds) => {
        const a = ds.u * Math.PI * 4.5 + (ds.strand === 0 ? 0 : Math.PI) + t * 0.16;
        ds.sprite.position.set(Math.cos(a) * 2.55, -2.55 + ds.u * 5.2, Math.sin(a) * 2.55);
      });
      lookTarget.set(0, 0.05, 0);
    },
    dispose: () => {
      digitSprites.forEach((ds) => (ds.sprite.material as THREE.SpriteMaterial).dispose());
      disposables.forEach((d) => d.dispose());
    }
  };
}
