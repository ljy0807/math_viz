import * as THREE from 'three';
import type { PaletteColors } from '../../../types/math';
import { clamp } from '../../../utils/format';
import { createBokehStarfield, makeCrispGlyphTexture, makeHologramTileTexture } from '../cinemaKit';
import type { SceneController, ScenePayload } from './types';

const SOLAR_VERT = `
uniform float uTime;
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
    gl_FragColor = vec4(col, 0.95);
    return;
  }

  vec3 deepAmber = vec3(0.56, 0.31, 0.06);
  vec3 gold = vec3(0.95, 0.68, 0.24);
  vec3 rim = vec3(1.0, 0.89, 0.64);
  vec3 col = mix(deepAmber, gold, pow(ndv, 1.25) * 0.82 + gran * 0.22);
  col = mix(col, rim, fresnel * 0.88);
  gl_FragColor = vec4(col, 0.96);
}
`;

/** e3d: Turbulent Solar-Plasma Core 'e' + 20 Tapered Volumetric Energy Beams + Bokeh Photon Streams */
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
      uniforms: {
        uTime: { value: 0 },
        uPaper: { value: isPaper ? 1.0 : 0.0 }
      }
    })
  );
  const sunCore = new THREE.Mesh(track(new THREE.SphereGeometry(0.68, 44, 44)), sunCoreMat);
  const sunRim = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.96, 36, 36)),
    track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending,
        side: THREE.BackSide,
        uniforms: { uColor: { value: new THREE.Color(isPaper ? 0xd9480f : 0xffcf7a) } },
        vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `uniform vec3 uColor; varying vec3 vN; varying vec3 vV; void main(){ float rim = pow(clamp(1.0 - abs(dot(vN,vV)),0.0,1.0), 2.7); gl_FragColor = vec4(uColor, rim * ${isPaper ? '0.2' : '0.42'}); }`
      })
    )
  );
  const eSprite = new THREE.Sprite(
    track(new THREE.SpriteMaterial({ map: track(makeCrispGlyphTexture('e', isPaper ? '#FFFFFF' : '#FFF9E8', 118, false)), transparent: true, depthTest: false }))
  );
  eSprite.scale.set(1.16, 1.16, 1);
  eSprite.renderOrder = 10;
  eGroup.add(sunCore, sunRim, eSprite);

  const halo1 = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.26, 0.026, 16, 96)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xd9480f : 0xffd180, metalness: 0.88, roughness: 0.16, clearcoat: 1.0 }))
  );
  const halo2 = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.64, 0.018, 14, 96)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff, metalness: 0.82, roughness: 0.18, clearcoat: 1.0 }))
  );
  halo2.rotation.set(0.82, 0.3, 0);
  const horizonRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(3.85, 0.012, 10, 128)),
    track(new THREE.MeshBasicMaterial({ color: isPaper ? 0x0d9488 : 0x5ef2c4, transparent: true, opacity: isPaper ? 0.25 : 0.32 }))
  );
  horizonRing.rotation.x = Math.PI * 0.48;
  eGroup.add(halo1, halo2, horizonRing);

  // 20 Tapered Volumetric Energy Beams scaled by exact C++ term = 1/k!
  const beamGeo = track(new THREE.CylinderGeometry(0.012, 0.036, 1.0, 10, 1, true));
  beamGeo.translate(0, 0.5, 0);
  const tipGeo = track(new THREE.OctahedronGeometry(0.11, 1));
  const spokes: { beam: THREE.Mesh; tip: THREE.Mesh; dir: THREE.Vector3; curLen: number }[] = [];
  const yAxis = new THREE.Vector3(0, 1, 0);

  for (let k = 0; k < 20; k++) {
    const phi = Math.PI * 2 * (k / 20);
    const zTilt = Math.sin(k * 2.39996) * 0.48;
    const dir = new THREE.Vector3(Math.cos(phi), Math.sin(phi), zTilt).normalize();
    const col = k % 3 === 0 ? (isPaper ? 0xd9480f : 0xffd180) : k % 3 === 1 ? (isPaper ? 0xbe123c : 0xff9ac4) : (isPaper ? 0x1d4ed8 : 0x5ce1ff);
    const beam = new THREE.Mesh(
      beamGeo,
      track(
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: isPaper ? 0.55 : 0.72,
          blending: isPaper ? THREE.NormalBlending : THREE.AdditiveBlending,
          depthWrite: false
        })
      )
    );
    beam.quaternion.setFromUnitVectors(yAxis, dir);
    const tip = new THREE.Mesh(
      tipGeo,
      track(
        new THREE.MeshPhysicalMaterial({
          color: col,
          emissive: new THREE.Color(col),
          emissiveIntensity: isPaper ? 0.14 : 0.78,
          metalness: 0.7,
          roughness: 0.15
        })
      )
    );
    eGroup.add(beam, tip);
    spokes.push({ beam, tip, dir, curLen: 0.6 });
  }

  // 60 circular bokeh energy photons traveling outward along the 20 beams
  const pCount = 60;
  const pPos = new Float32Array(pCount * 3);
  const pCol = new Float32Array(pCount * 3);
  const pSize = new Float32Array(pCount);
  const tmpC = new THREE.Color();
  for (let i = 0; i < pCount; i++) {
    const k = i % 20;
    tmpC.setHex(k % 3 === 0 ? 0xffd180 : k % 3 === 1 ? 0xff9ac4 : 0x5ce1ff);
    pCol[i * 3] = tmpC.r; pCol[i * 3 + 1] = tmpC.g; pCol[i * 3 + 2] = tmpC.b;
    pSize[i] = 0.28;
  }
  const photons = createBokehStarfield({
    count: pCount,
    radius: 3,
    colors: [0xffd180],
    isPaper,
    dpr,
    sizeScale: 0.9,
    customPositions: pPos,
    customColors: pCol,
    customSizes: pSize
  });
  eGroup.add(photons.points);

  return {
    needsFloor: false,
    accentHex: isPaper ? 0xd9480f : 0xffd180,
    defaultOrbit: { yaw: 0.16, pitch: 0.26, dist: 9.6 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      sunCoreMat.uniforms.uTime.value = t;
      photons.material.uniforms.uTime.value = t;
      const ed = payload.eData;
      const eLimit = ed ? Math.min(ed.frames.length - 1, payload.eActiveIndex ?? 0) : -1;
      spokes.forEach((sp, k) => {
        if (!ed || k > eLimit) {
          sp.beam.visible = false;
          sp.tip.visible = false;
          return;
        }
        sp.beam.visible = true;
        sp.tip.visible = true;
        const term = ed.frames[k].term;
        const logMag = Math.max(0.18, (Math.log10(Math.max(term, 1e-18)) + 18) / 18);
        const targetLen = 1.05 + logMag * 2.8;
        sp.curLen += (targetLen - sp.curLen) * 0.16;
        sp.beam.scale.set(1, sp.curLen, 1);
        sp.tip.position.copy(sp.dir).multiplyScalar(sp.curLen);
        sp.tip.rotation.y = t * 1.4 + k;
        sp.tip.scale.setScalar(0.65 + logMag * 0.95);
      });

      const pa = photons.points.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pCount; i++) {
        const k = i % 20;
        if (!ed || k > eLimit) {
          pa.setXYZ(i, 999, 999, 999);
          continue;
        }
        const phase = (((t * (0.48 + (k % 5) * 0.08) + i * 0.33) % 1.0) + 1.0) % 1.0;
        const r = 0.72 + phase * Math.max(0.2, spokes[k].curLen - 0.72);
        pa.setXYZ(i, spokes[k].dir.x * r, spokes[k].dir.y * r, spokes[k].dir.z * r);
      }
      pa.needsUpdate = true;

      halo1.rotation.x = t * 0.32;
      halo1.rotation.y = t * 0.24;
      halo2.rotation.y = -t * 0.28;
      eGroup.rotation.z = Math.sin(t * 0.18) * 0.06;
      lookTarget.set(0, 0, 0);
    },
    dispose: () => {
      photons.dispose();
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
    pts.push(new THREE.Vector3((Math.cos(t) / d) * 1.48 * scale, ((Math.sin(t) * Math.cos(t)) / d) * 1.1 * scale, Math.sin(t * 2) * 0.32 * scale));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

/** high3d: Sculptural PBR Metallic-Gold 3D Infinity Loop + Glass-Bevel Hologram Digit Tiles */
export function buildHigh3DScene(scene: THREE.Scene, pal: PaletteColors): SceneController {
  const isPaper = pal.isPaper;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const highGroup = new THREE.Group();
  const digitOrbitGroup = new THREE.Group();
  scene.add(highGroup);

  // Real 3D metallic-gold sculptural infinity loop + orbiting cyan pulse bead
  const infCurve = makeInfinityTubeCurve(0.92);
  const infSculpt = new THREE.Mesh(
    track(new THREE.TubeGeometry(infCurve, 96, 0.095, 18, true)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: isPaper ? 0xd9480f : 0xffd180,
        metalness: 0.9,
        roughness: 0.14,
        clearcoat: 1.0,
        emissive: new THREE.Color(isPaper ? 0xd9480f : 0xffbd5e),
        emissiveIntensity: isPaper ? 0.08 : 0.36
      })
    )
  );
  const infBead = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.14, 16, 16)),
    track(new THREE.MeshBasicMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff }))
  );

  const ringA = new THREE.Mesh(
    track(new THREE.TorusGeometry(2.15, 0.018, 12, 120)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0x1d4ed8 : 0x5ce1ff, metalness: 0.78, roughness: 0.2, transparent: true, opacity: isPaper ? 0.35 : 0.56 }))
  );
  const ringB = new THREE.Mesh(
    track(new THREE.TorusGeometry(3.38, 0.016, 12, 120)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xd9480f : 0xffd180, metalness: 0.8, roughness: 0.2, transparent: true, opacity: isPaper ? 0.32 : 0.5 }))
  );
  const ringC = new THREE.Mesh(
    track(new THREE.TorusGeometry(4.58, 0.014, 10, 120)),
    track(new THREE.MeshPhysicalMaterial({ color: isPaper ? 0xbe123c : 0xff9ac4, metalness: 0.75, roughness: 0.22, transparent: true, opacity: isPaper ? 0.28 : 0.42 }))
  );
  ringB.rotation.x = 0.24;
  ringC.rotation.y = 0.2;

  const pulseRingMat = track(
    new THREE.MeshBasicMaterial({
      color: isPaper ? 0xd9480f : 0x5ce1ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  const pulseRing = new THREE.Mesh(track(new THREE.RingGeometry(0.88, 1.0, 64)), pulseRingMat);

  highGroup.add(infSculpt, infBead, ringA, ringB, ringC, pulseRing, digitOrbitGroup);

  const dCols = isPaper ? DIGIT_COLORS_LIGHT : DIGIT_COLORS_DARK;
  const digitTextures: THREE.CanvasTexture[] = [];
  for (let d = 0; d <= 9; d++) {
    digitTextures.push(track(makeHologramTileTexture(String(d), dCols[d], isPaper)));
  }
  digitTextures.push(track(makeHologramTileTexture('−', isPaper ? '#DC2626' : '#FF8FB8', isPaper)));

  const digitSprites: { sprite: THREE.Sprite; angle: number; r: number; speed: number; yOff: number; ringIdx: number }[] = [];
  let lastDigits = '';
  let shockT = 1;

  const rebuildDigits = (raw: string) => {
    digitSprites.forEach((ds) => {
      (ds.sprite.material as THREE.SpriteMaterial).dispose();
      digitOrbitGroup.remove(ds.sprite);
    });
    digitSprites.length = 0;
    const chars = raw.slice(0, 120).split('');
    const rings = 3;
    chars.forEach((ch, i) => {
      const ringIdx = i % rings;
      const idxInRing = Math.floor(i / rings);
      const totalInRing = Math.max(1, Math.ceil((chars.length - ringIdx) / rings));
      const texIdx = ch === '-' ? 10 : clamp(parseInt(ch, 10) || 0, 0, 9);
      const mat = new THREE.SpriteMaterial({
        map: digitTextures[texIdx],
        transparent: true,
        depthWrite: false,
        opacity: 0.96
      });
      const sp = new THREE.Sprite(mat);
      const size = ringIdx === 0 ? 0.68 : ringIdx === 1 ? 0.58 : 0.48;
      sp.scale.set(size, size, 1);
      const r = ringIdx === 0 ? 2.15 : ringIdx === 1 ? 3.38 : 4.58;
      const angle = (idxInRing / totalInRing) * Math.PI * 2;
      const yOff = Math.sin(angle * 2 + ringIdx) * (0.28 + ringIdx * 0.24);
      digitOrbitGroup.add(sp);
      digitSprites.push({ sprite: sp, angle, r, speed: (ringIdx % 2 === 0 ? 1 : -1) * (0.14 - ringIdx * 0.028), yOff, ringIdx });
    });
    shockT = 0;
  };

  return {
    needsFloor: false,
    accentHex: isPaper ? 0xd9480f : 0xffd180,
    defaultOrbit: { yaw: 0.14, pitch: 0.24, dist: 11.4 },
    update: (t: number, payload: ScenePayload, _camera, lookTarget) => {
      const val = payload.highData?.response?.value ?? '0';
      if (val !== lastDigits) {
        lastDigits = val;
        rebuildDigits(val);
      }
      infCurve.getPoint((((t * 0.28) % 1.0) + 1.0) % 1.0, infBead.position);
      infSculpt.rotation.y = Math.sin(t * 0.35) * 0.22;
      ringA.rotation.z = t * 0.14;
      ringB.rotation.z = -t * 0.09;
      ringC.rotation.z = t * 0.06;

      digitSprites.forEach((ds) => {
        const a = ds.angle + t * ds.speed;
        const tiltX = ds.ringIdx === 1 ? 0.24 : 0;
        const x = Math.cos(a) * ds.r;
        const y0 = Math.sin(a) * ds.r;
        const z = ds.yOff + Math.sin(t * 0.8 + ds.angle) * 0.12;
        ds.sprite.position.set(x, y0 * Math.cos(tiltX) - z * Math.sin(tiltX), y0 * Math.sin(tiltX) + z * Math.cos(tiltX));
      });

      if (shockT < 1) {
        shockT = Math.min(1, shockT + 0.028);
        pulseRing.scale.setScalar(1.1 + shockT * 4.2);
        pulseRingMat.opacity = (1 - shockT) * 0.45;
      } else {
        pulseRingMat.opacity = 0;
      }
      lookTarget.set(0, 0, 0);
    },
    dispose: () => {
      digitSprites.forEach((ds) => (ds.sprite.material as THREE.SpriteMaterial).dispose());
      disposables.forEach((d) => d.dispose());
    }
  };
}
