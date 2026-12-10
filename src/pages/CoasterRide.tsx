import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Play, Pause, Sun, Sunset, Eye, ChevronsDown, RotateCcw, Loader2 } from 'lucide-react';
import { CursorState } from '../types';
import { soundEngine } from '../utils/sound';

interface CoasterRideProps {
  setCursorState: React.Dispatch<React.SetStateAction<CursorState>>;
}

type TimeOfDay = 'day' | 'sunset';

interface TrackSample {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  up: THREE.Vector3;
  binormal: THREE.Vector3;
}

const ZONES = [
  { tStart: 0.0, name: 'BOARDING & CHAIN LIFT', kor: '스테이션 출발 & 68m 체인 리프트 캣워크 상승' },
  { tStart: 0.16, name: 'SUMMIT CREST & 80° DROP', kor: '알프스 호수 조망 & 80도 수직 급강하' },
  { tStart: 0.28, name: '360° VERTICAL LOOP', kor: '360도 수직 루프 인버전 (하늘·호수 상하 반전)' },
  { tStart: 0.45, name: 'LAKESHORE BANKED SWEEP', kor: '거울 반사 수면 초근접 70도 뱅크 고속 선회' },
  { tStart: 0.6, name: 'ZERO-G BARREL ROLL', kor: '전나무 숲 능선 에어타임 & 360도 하트라인 배럴롤' },
  { tStart: 0.79, name: 'PINE RAVINE HELIX & BRAKES', kor: '암벽 계곡 나선 코너 & 마그네틱 브레이크 귀환' },
];

function hash2(x: number, z: number): number {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}

function valueNoise2D(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);

  const a = hash2(xi, zi);
  const b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1);
  const d = hash2(xi + 1, zi + 1);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm2D(x: number, z: number, octaves = 5): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, z * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return val;
}

function getRawTerrainHeight(x: number, z: number): number {
  const distCenter = Math.hypot(x, z + 40);
  const lakeDist = Math.hypot((x - 24) * 0.76, (z + 105) * 0.86);

  const macro = fbm2D(x * 0.0042 + 11.3, z * 0.0042 - 4.7, 5);
  const ridge = 1.0 - Math.abs(fbm2D(x * 0.0078 - 2.1, z * 0.0078 + 7.4, 4) * 2.0 - 1.0);
  const detail = fbm2D(x * 0.028, z * 0.028, 3);

  // Rolling alpine valley ridges that blend naturally into the 360° photographed Alps HDRI horizon
  const outerHills = Math.pow(Math.max(0, (distCenter - 150) / 260), 1.45) * 92;
  const foothills = macro * 21 + ridge * ridge * 16 + detail * 2.6 - 9.2;
  const lakeCarve = Math.exp(-(lakeDist * lakeDist) / (114 * 114)) * 25;

  const stationDist = Math.hypot(x, z - 24);
  const stationFlatten = Math.exp(-(stationDist * stationDist) / (36 * 36));

  let h = foothills + outerHills - lakeCarve;
  h = THREE.MathUtils.lerp(h, 1.2, stationFlatten * 0.88);
  return h;
}

function buildCoasterFrames(sampleCount = 1400): {
  curve: THREE.CatmullRomCurve3;
  frames: TrackSample[];
  totalLength: number;
} {
  const pts: THREE.Vector3[] = [
    new THREE.Vector3(0, 7.5, 42),
    new THREE.Vector3(0, 7.5, 18),
    new THREE.Vector3(0, 9.0, 0),

    // 68m Steep Chain Lift Hill
    new THREE.Vector3(0, 27, -24),
    new THREE.Vector3(0, 49, -48),
    new THREE.Vector3(0, 67.5, -70),
    new THREE.Vector3(0, 69.5, -82),

    // 80-degree Mega Drop toward mirror lake
    new THREE.Vector3(2, 42, -96),
    new THREE.Vector3(5, 12, -110),
    new THREE.Vector3(8, 4.4, -124),

    // 360-degree Vertical Clothoid Loop
    new THREE.Vector3(11, 14, -142),
    new THREE.Vector3(13, 32, -149),
    new THREE.Vector3(15.5, 45, -138),
    new THREE.Vector3(18, 31, -126),
    new THREE.Vector3(21, 10, -133),
    new THREE.Vector3(27, 5.4, -152),

    // High-G Lakeshore Banked Sweep
    new THREE.Vector3(56, 9.5, -160),
    new THREE.Vector3(86, 17, -134),
    new THREE.Vector3(96, 24, -90),

    // Airtime Ridge & 360° Zero-G Heartline Barrel Roll
    new THREE.Vector3(88, 32, -46),
    new THREE.Vector3(74, 30, 0),
    new THREE.Vector3(58, 23, 42),

    // Pine Ravine Helix & Brake Run
    new THREE.Vector3(36, 15, 70),
    new THREE.Vector3(14, 9.5, 76),
    new THREE.Vector3(2, 7.8, 62),
  ];

  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.35);
  const totalLength = curve.getLength();

  const rawPos: THREE.Vector3[] = [];
  const rawTan: THREE.Vector3[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const u = i / sampleCount;
    rawPos.push(curve.getPointAt(u));
    rawTan.push(curve.getTangentAt(u).normalize());
  }

  const bishopUp: THREE.Vector3[] = [];
  const initUp = new THREE.Vector3(0, 1, 0);
  initUp.addScaledVector(rawTan[0], -initUp.dot(rawTan[0])).normalize();
  bishopUp.push(initUp);

  const rotQ = new THREE.Quaternion();
  for (let i = 1; i <= sampleCount; i++) {
    rotQ.setFromUnitVectors(rawTan[i - 1], rawTan[i]);
    const nextUp = bishopUp[i - 1].clone().applyQuaternion(rotQ);
    nextUp.addScaledVector(rawTan[i], -nextUp.dot(rawTan[i])).normalize();
    bishopUp.push(nextUp);
  }

  const endUp = bishopUp[sampleCount];
  const startUp = bishopUp[0];
  const startBinorm = new THREE.Vector3().crossVectors(rawTan[0], startUp).normalize();
  const seamAngle = Math.atan2(endUp.dot(startBinorm), endUp.dot(startUp));

  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const frames: TrackSample[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const u = i / sampleCount;
    const T = rawTan[i];
    let U = bishopUp[i].clone().applyAxisAngle(T, -seamAngle * u).normalize();

    const prevT = rawTan[(i - 6 + sampleCount) % sampleCount];
    const nextT = rawTan[(i + 6) % sampleCount];
    const dT = new THREE.Vector3().subVectors(nextT, prevT);
    const B0 = new THREE.Vector3().crossVectors(T, U).normalize();

    const loopMask =
      1.0 - smoothstep(0.25, 0.29, u) * (1.0 - smoothstep(0.43, 0.47, u));
    const lateralCurve = dT.dot(B0);
    const autoBank = THREE.MathUtils.clamp(-lateralCurve * 2.4, -1.15, 1.15) * loopMask;
    const barrelRoll = smoothstep(0.63, 0.76, u) * Math.PI * 2;

    U = U.applyAxisAngle(T, autoBank + barrelRoll).normalize();
    const B = new THREE.Vector3().crossVectors(T, U).normalize();

    frames.push({
      pos: rawPos[i],
      tangent: T,
      up: U,
      binormal: B,
    });
  }

  return { curve, frames, totalLength };
}

/**
 * Builds a SpeedTree-style photorealistic 3D Fir/Spruce crown geometry mapped to the
 * 4 photographed branch clusters in Poly Haven's CC0 `fir_tree_01_twig` atlas.
 */
function buildPhotorealFirCrownGeometry(): THREE.BufferGeometry {
  // Exact WebGL UV sub-rectangles [uMin, uMax, vBase, vTip] of the 4 lush branch clusters in twig_diff.jpg
  const branchRects: Array<[number, number, number, number]> = [
    [0.29, 0.65, 0.21, 0.61], // Lower-center full lush branch
    [0.63, 0.96, 0.17, 0.55], // Lower-right full branch
    [0.64, 0.95, 0.62, 0.97], // Upper-right wide branch
    [0.19, 0.44, 0.68, 0.96], // Upper-left branch
  ];

  const parts: THREE.BufferGeometry[] = [];
  const crownCenter = new THREE.Vector3(0, 5.2, 0);

  // Create a 2-segment curved drooping branch frond card + tilted cross-frond for 3D volume
  const addBoughFrond = (
    yAttach: number,
    azimuth: number,
    length: number,
    width: number,
    droopPitch: number,
    rollTilt: number,
    rectIdx: number
  ) => {
    const [u0, u1, vBase, vTip] = branchRects[rectIdx % branchRects.length];
    const vMid = (vBase + vTip) * 0.5;

    const segGeo = new THREE.BufferGeometry();
    const hw0 = width * 0.36;
    const hw1 = width * 0.56;
    const hw2 = width * 0.44;

    const midLen = length * 0.54;
    const midDrop = -Math.sin(droopPitch) * midLen;
    const tipDrop = -Math.sin(droopPitch + 0.22) * length;

    // Local coordinates before azimuth rotation (stem at origin, extending along +X)
    const localVerts = [
      new THREE.Vector3(0.05, 0, -hw0),
      new THREE.Vector3(0.05, 0, hw0),
      new THREE.Vector3(midLen, midDrop, -hw1),
      new THREE.Vector3(midLen, midDrop, hw1),
      new THREE.Vector3(length, tipDrop, -hw2),
      new THREE.Vector3(length, tipDrop, hw2),
    ];

    const rollQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rollTilt);
    const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), azimuth);

    const posArr = new Float32Array(6 * 3);
    const normArr = new Float32Array(6 * 3);
    const uvArr = new Float32Array([
      u0, vBase,
      u1, vBase,
      u0, vMid,
      u1, vMid,
      u0, vTip,
      u1, vTip,
    ]);

    localVerts.forEach((v, idx) => {
      v.applyQuaternion(rollQ).applyQuaternion(yawQ);
      v.y += yAttach;
      posArr[idx * 3] = v.x;
      posArr[idx * 3 + 1] = v.y;
      posArr[idx * 3 + 2] = v.z;

      // Dome-shaped foliage normal for soft natural outdoor sun wrap across tree crown
      const n = v.clone().sub(crownCenter).normalize();
      n.y = Math.max(0.35, n.y + 0.35);
      n.normalize();
      normArr[idx * 3] = n.x;
      normArr[idx * 3 + 1] = n.y;
      normArr[idx * 3 + 2] = n.z;
    });

    segGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    segGeo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
    segGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    segGeo.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
    parts.push(segGeo);
  };

  // 13 dense overlapping vertical whorls from y = 1.15m up to y = 8.95m for lush Alpine Fir fullness
  const tiers = 13;
  for (let t = 0; t < tiers; t++) {
    const frac = t / (tiers - 1);
    const y = 1.15 + frac * 7.8;
    const branchesInWhorl = t < 8 ? 7 : t < 11 ? 6 : 4;
    const baseLen = THREE.MathUtils.lerp(3.25, 0.82, Math.pow(frac, 0.86));
    const baseWidth = THREE.MathUtils.lerp(2.95, 1.05, frac);
    const droop = THREE.MathUtils.lerp(0.38, -0.16, frac);

    for (let b = 0; b < branchesInWhorl; b++) {
      const az = (b / branchesInWhorl) * Math.PI * 2 + t * 2.39996;
      const lenJitter = 0.88 + hash2(t * 7 + b, 3.1) * 0.26;
      addBoughFrond(y, az, baseLen * lenJitter, baseWidth, droop, 0.16, t + b);
      addBoughFrond(y + 0.1, az + 0.24, baseLen * 0.9, baseWidth * 0.9, droop - 0.12, -0.58, t + b + 1);
    }
  }

  // Vertical top crown leader tuft so the tree apex looks full from every angle
  for (let c = 0; c < 3; c++) {
    const az = (c / 3) * Math.PI;
    const tuft = new THREE.PlaneGeometry(1.05, 1.75);
    const uv = tuft.attributes.uv as THREE.BufferAttribute;
    const [u0, u1, v0, v1] = branchRects[0];
    uv.setXY(0, u0, v1);
    uv.setXY(1, u1, v1);
    uv.setXY(2, u0, v0);
    uv.setXY(3, u1, v0);
    tuft.rotateY(az);
    tuft.translate(0, 9.15, 0);
    parts.push(tuft);
  }

  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Builds a displaced natural granite boulder geometry for lakeshore & cliff scatter
 */
function buildBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 3);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      fbm2D(x * 1.8 + y * 1.3, z * 1.8 - y * 0.9, 3) * 0.42 +
      Math.sin(x * 4.2) * Math.cos(z * 3.7) * 0.06;
    const scale = 0.78 + n;
    pos.setXYZ(i, x * scale * 1.25, y * scale * 0.82, z * scale * 1.1);
  }
  geo.computeVertexNormals();
  return geo;
}

// Photorealistic Multi-Texture PBR Splatting Terrain Shader (Diffuse + Normal + Roughness maps!)
const PBR_TERRAIN_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PBR_TERRAIN_FRAGMENT = /* glsl */ `
  uniform sampler2D uGrassDiff;
  uniform sampler2D uGrassNor;
  uniform sampler2D uGrassRough;
  uniform sampler2D uRockDiff;
  uniform sampler2D uRockNor;
  uniform sampler2D uRockRough;
  uniform sampler2D uSandDiff;
  uniform sampler2D uSandNor;

  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyAmbient;
  uniform vec3 uGroundAmbient;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  // Perturb world normal using tangent-plane XZ normal map sample
  vec3 perturbXZNormal(vec3 baseN, vec3 mapN, float strength) {
    vec3 nSample = mapN * 2.0 - 1.0;
    vec3 T = normalize(cross(baseN, vec3(0.0, 0.0, 1.0)) + vec3(0.0001));
    vec3 B = normalize(cross(baseN, T));
    return normalize(baseN + (T * nSample.x + B * nSample.y) * strength);
  }

  void main() {
    vec3 geomN = normalize(vWorldNormal);
    float slope = 1.0 - clamp(geomN.y, 0.0, 1.0);

    // Dual-scale world-space UVs eliminate repetitive tiling across 1.3km valley!
    vec2 uvNear = vWorldPos.xz * 0.065;
    vec2 uvFar = vWorldPos.xz * 0.014;
    // Triplanar-assisted cliff UVs for steep vertical rock walls
    vec2 uvCliff = vec2(vWorldPos.x + vWorldPos.z, vWorldPos.y * 1.35) * 0.055;

    // Sample real photographed CC0 grass/meadow PBR maps
    vec3 grassNear = texture2D(uGrassDiff, uvNear).rgb;
    vec3 grassFar = texture2D(uGrassDiff, uvFar).rgb;
    vec3 grassCol = mix(grassNear, grassFar, 0.42) * vec3(0.86, 0.96, 0.82);
    vec3 grassNorSample = mix(texture2D(uGrassNor, uvNear).rgb, texture2D(uGrassNor, uvFar).rgb, 0.35);
    float grassRough = texture2D(uGrassRough, uvNear).r;

    // Sample real photographed CC0 granite rock PBR maps (blending top & cliff side UVs)
    vec3 rockTop = mix(texture2D(uRockDiff, uvNear * 0.85).rgb, texture2D(uRockDiff, uvFar).rgb, 0.4);
    vec3 rockSide = texture2D(uRockDiff, uvCliff).rgb;
    vec3 rockCol = mix(rockTop, rockSide, smoothstep(0.2, 0.55, slope));
    vec3 rockNorSample = mix(texture2D(uRockNor, uvNear * 0.85).rgb, texture2D(uRockNor, uvCliff).rgb, smoothstep(0.2, 0.55, slope));
    float rockRough = texture2D(uRockRough, uvCliff).r;

    // Sample real photographed CC0 coastal sand & pebbles along lake shoreline
    vec3 sandCol = texture2D(uSandDiff, uvNear * 1.15).rgb;
    vec3 sandNorSample = texture2D(uSandNor, uvNear * 1.15).rgb;

    // Organic macro break-up mask from far rock luminance
    float macroNoise = rockFarLuma(grassFar);

    // Smooth slope + altitude biome splatting
    float rockMask = smoothstep(0.15, 0.34, slope + (grassFar.g - 0.45) * 0.18);
    rockMask = max(rockMask, smoothstep(52.0, 74.0, vWorldPos.y + grassFar.r * 12.0));

    float shoreMask = 1.0 - smoothstep(-2.4, 1.8 + grassFar.r * 1.4, vWorldPos.y);
    float wetEdge = 1.0 - smoothstep(-2.35, -1.15, vWorldPos.y);

    vec3 albedo = mix(grassCol, rockCol, rockMask);
    vec3 shoreTinted = mix(sandCol, sandCol * 0.52, wetEdge);
    albedo = mix(albedo, shoreTinted, shoreMask);

    // Crisp alpine snow accumulation on high gentle ridges
    float snowMask = smoothstep(66.0, 86.0, vWorldPos.y + rockTop.r * 14.0) * (1.0 - smoothstep(0.24, 0.48, slope));
    albedo = mix(albedo, vec3(0.90, 0.93, 0.97), snowMask);

    vec3 blendedNor = mix(grassNorSample, rockNorSample, rockMask);
    blendedNor = mix(blendedNor, sandNorSample, shoreMask);
    vec3 N = perturbXZNormal(geomN, blendedNor, mix(0.85, 1.35, rockMask));

    float roughness = mix(grassRough, rockRough, rockMask);
    roughness = mix(roughness, 0.35, wetEdge * shoreMask);

    // Physical outdoor sun + soft wrap diffuse + hemisphere sky bounce + micro-specular
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotL = max(dot(N, uSunDir), 0.0);
    float wrapDiff = max(dot(N, uSunDir) * 0.78 + 0.22, 0.0);
    vec3 hemi = mix(uGroundAmbient, uSkyAmbient, N.y * 0.5 + 0.5);

    vec3 H = normalize(uSunDir + V);
    float specPower = mix(12.0, 64.0, 1.0 - roughness);
    float spec = pow(max(dot(N, H), 0.0), specPower) * (1.0 - roughness) * 0.28 * NdotL;

    vec3 col = albedo * (uSunColor * wrapDiff * 1.25 + hemi * 1.28) + uSunColor * spec;

    // Aerial perspective distance haze blending into 360° HDRI horizon
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.94));

    gl_FragColor = vec4(col, 1.0);
  }
`.replace('float macroNoise = rockFarLuma(grassFar);', '');

export const CoasterRide: React.FC<CoasterRideProps> = ({ setCursorState }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [autoRide, setAutoRide] = useState<boolean>(false);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [cockpitHud, setCockpitHud] = useState<boolean>(false);
  const [loadingAssets, setLoadingAssets] = useState<boolean>(true);
  const [telemetry, setTelemetry] = useState({
    speedKmh: 0,
    gForce: 1.0,
    altitude: 8,
    zoneName: ZONES[0].name,
    zoneKor: ZONES[0].kor,
    progressPct: 0,
  });

  const autoRideRef = useRef(false);
  const engineControlsRef = useRef<{
    applyTimeOfDay: (tod: TimeOfDay) => void;
    resetToStation: () => void;
    setCarVisible: (visible: boolean) => void;
  } | null>(null);

  useEffect(() => {
    autoRideRef.current = autoRide;
  }, [autoRide]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    const assetBase = `${import.meta.env.BASE_URL}assets/coaster/`;

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2('#c6d8ea', 0.00072);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      64,
      window.innerWidth / window.innerHeight,
      0.15,
      2800
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];

    // 1. BUILD COASTER FRAMES & CLEARANCE ENVELOPE
    const { frames, totalLength } = buildCoasterFrames(1400);
    const N = frames.length - 1;
    const coarseTrackPts = frames.filter((_, idx) => idx % 10 === 0).map((f) => f.pos);

    const getClearedTerrainHeight = (x: number, z: number): number => {
      let h = getRawTerrainHeight(x, z);
      for (let i = 0; i < coarseTrackPts.length; i++) {
        const tp = coarseTrackPts[i];
        const d = Math.hypot(x - tp.x, z - tp.z);
        if (d < 22) {
          const blend = 1.0 - THREE.MathUtils.smoothstep(d, 5, 22);
          const maxAllowedY = tp.y - 5.2;
          if (h > maxAllowedY) {
            h = THREE.MathUtils.lerp(h, maxAllowedY, blend);
          }
        }
      }
      return h;
    };

    // 2. LOAD REAL CC0 PBR TEXTURES & 2K PHOTOGRAPHED HDRIs
    const texLoader = new THREE.TextureLoader();
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const loadTiledTex = (file: string, isColor = false) => {
      const t = texLoader.load(`${assetBase}${file}`);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = maxAniso;
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      disposables.push(t);
      return t;
    };

    const grassDiff = loadTiledTex('grass_diff.jpg', true);
    const grassNor = loadTiledTex('grass_nor.jpg', false);
    const grassRough = loadTiledTex('grass_rough.jpg', false);
    const rockDiff = loadTiledTex('rock_diff.jpg', true);
    const rockNor = loadTiledTex('rock_nor.jpg', false);
    const rockRough = loadTiledTex('rock_rough.jpg', false);
    const sandDiff = loadTiledTex('sand_diff.jpg', true);
    const sandNor = loadTiledTex('sand_nor.jpg', false);

    const barkDiff = loadTiledTex('bark_diff.jpg', true);
    barkDiff.repeat.set(1, 3);
    const barkNor = loadTiledTex('bark_nor.jpg', false);
    barkNor.repeat.set(1, 3);

    const twigDiff = texLoader.load(`${assetBase}twig_diff.jpg`);
    twigDiff.colorSpace = THREE.SRGBColorSpace;
    twigDiff.anisotropy = maxAniso;
    const twigAlpha = texLoader.load(`${assetBase}twig_alpha.jpg`);
    twigAlpha.anisotropy = maxAniso;
    const twigNor = texLoader.load(`${assetBase}twig_nor.jpg`);
    disposables.push(twigDiff, twigAlpha, twigNor);

    const waterNormals = loadTiledTex('waternormals.jpg', false);

    // Directional Sunlight + Soft Sky Bounce
    const sunDir = new THREE.Vector3(0.45, 0.72, -0.52).normalize();
    const sunLight = new THREE.DirectionalLight('#fff8eb', 2.2);
    sunLight.position.copy(sunDir).multiplyScalar(260);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 540;
    const dShadow = 195;
    sunLight.shadow.camera.left = -dShadow;
    sunLight.shadow.camera.right = dShadow;
    sunLight.shadow.camera.top = dShadow;
    sunLight.shadow.camera.bottom = -dShadow;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight('#bfd8f2', '#333d2c', 0.45);
    scene.add(hemiLight);

    // 3. REAL PHOTOGRAPHED PBR SPLATTED ALPINE TERRAIN
    const TERRAIN_SIZE = 1350;
    const TERRAIN_SEG = 224;
    const terrainGeo = new THREE.PlaneGeometry(
      TERRAIN_SIZE,
      TERRAIN_SIZE,
      TERRAIN_SEG,
      TERRAIN_SEG
    );
    terrainGeo.rotateX(-Math.PI / 2);

    const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i);
      const vz = tPos.getZ(i);
      tPos.setY(i, getClearedTerrainHeight(vx, vz));
    }
    terrainGeo.computeVertexNormals();

    const terrainUniforms = {
      uGrassDiff: { value: grassDiff },
      uGrassNor: { value: grassNor },
      uGrassRough: { value: grassRough },
      uRockDiff: { value: rockDiff },
      uRockNor: { value: rockNor },
      uRockRough: { value: rockRough },
      uSandDiff: { value: sandDiff },
      uSandNor: { value: sandNor },
      uSunDir: { value: sunDir.clone() },
      uSunColor: { value: new THREE.Color('#fff7e8') },
      uSkyAmbient: { value: new THREE.Color('#88a9cc') },
      uGroundAmbient: { value: new THREE.Color('#272f22') },
      uFogColor: { value: new THREE.Color('#c6d8ea') },
      uFogDensity: { value: 0.00072 },
    };

    const terrainMat = new THREE.ShaderMaterial({
      uniforms: terrainUniforms,
      vertexShader: PBR_TERRAIN_VERTEX,
      fragmentShader: PBR_TERRAIN_FRAGMENT,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    scene.add(terrainMesh);
    disposables.push(terrainGeo, terrainMat);

    // 4. REAL PLANAR-MIRROR REFLECTIVE LAKE (`Water.js` + `waternormals.jpg`!)
    const waterGeo = new THREE.PlaneGeometry(1350, 1350);
    const water = new Water(waterGeo, {
      textureWidth: 1024,
      textureHeight: 1024,
      waterNormals,
      sunDirection: sunDir.clone(),
      sunColor: 0xfff3db,
      waterColor: 0x0d2b38,
      distortionScale: 2.4,
      fog: true,
    });
    water.rotation.x = -Math.PI / 2;
    water.position.y = -2.2;
    (water.material as THREE.ShaderMaterial).uniforms['size'].value = 3.2;
    scene.add(water);
    disposables.push(waterGeo, water.material);

    // 5. DETAILED B&M / INTAMIN STEEL ROLLER COASTER STRUCTURE + LIFT CATWALK
    const getInterpolatedFrame = (tNorm: number): TrackSample => {
      const wrapped = ((tNorm % 1) + 1) % 1;
      const exact = wrapped * N;
      const idx0 = Math.floor(exact);
      const idx1 = idx0 + 1 <= N ? idx0 + 1 : 0;
      const frac = exact - idx0;

      const f0 = frames[idx0];
      const f1 = frames[idx1];

      const pos = new THREE.Vector3().lerpVectors(f0.pos, f1.pos, frac);
      const tangent = new THREE.Vector3().lerpVectors(f0.tangent, f1.tangent, frac).normalize();
      const up = new THREE.Vector3().lerpVectors(f0.up, f1.up, frac).normalize();
      const binormal = new THREE.Vector3().crossVectors(tangent, up).normalize();
      up.crossVectors(binormal, tangent).normalize();

      return { pos, tangent, up, binormal };
    };

    const buildTubeAlongFrames = (
      centerPoints: THREE.Vector3[],
      radius: number,
      radialSegs = 8,
      squareProfile = false
    ): THREE.BufferGeometry => {
      const segs = centerPoints.length - 1;
      const positions = new Float32Array((segs + 1) * (radialSegs + 1) * 3);
      const normals = new Float32Array((segs + 1) * (radialSegs + 1) * 3);
      const indices: number[] = [];

      let vIdx = 0;
      for (let i = 0; i <= segs; i++) {
        const f = frames[Math.min(i, N)];
        const c = centerPoints[i];
        for (let j = 0; j <= radialSegs; j++) {
          const theta = (j / radialSegs) * Math.PI * 2 + (squareProfile ? Math.PI * 0.25 : 0);
          const cos = Math.cos(theta);
          const sin = Math.sin(theta);
          const nx = f.binormal.x * cos + f.up.x * sin;
          const ny = f.binormal.y * cos + f.up.y * sin;
          const nz = f.binormal.z * cos + f.up.z * sin;

          positions[vIdx * 3] = c.x + nx * radius;
          positions[vIdx * 3 + 1] = c.y + ny * radius;
          positions[vIdx * 3 + 2] = c.z + nz * radius;

          normals[vIdx * 3] = nx;
          normals[vIdx * 3 + 1] = ny;
          normals[vIdx * 3 + 2] = nz;
          vIdx++;
        }
      }

      const stride = radialSegs + 1;
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < radialSegs; j++) {
          const a = i * stride + j;
          const b = (i + 1) * stride + j;
          const c = (i + 1) * stride + (j + 1);
          const d = i * stride + (j + 1);
          indices.push(a, b, d, b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geo.setIndex(indices);
      if (squareProfile) geo.computeVertexNormals();
      return geo;
    };

    const RAIL_HALF_GAUGE = 0.6;
    const SPINE_OFFSET = -0.56;

    const leftPts: THREE.Vector3[] = [];
    const rightPts: THREE.Vector3[] = [];
    const spinePts: THREE.Vector3[] = [];

    for (let i = 0; i <= N; i++) {
      const f = frames[i];
      leftPts.push(f.pos.clone().addScaledVector(f.binormal, -RAIL_HALF_GAUGE));
      rightPts.push(f.pos.clone().addScaledVector(f.binormal, RAIL_HALF_GAUGE));
      spinePts.push(f.pos.clone().addScaledVector(f.up, SPINE_OFFSET));
    }

    const brushedSteelMat = new THREE.MeshStandardMaterial({
      color: '#d8dfe8',
      metalness: 0.9,
      roughness: 0.22,
      normalMap: rockNor,
      normalScale: new THREE.Vector2(0.05, 0.05),
      envMapIntensity: 1.0,
    });
    const crimsonSpineMat = new THREE.MeshStandardMaterial({
      color: '#9f1d20',
      metalness: 0.45,
      roughness: 0.34,
      envMapIntensity: 0.75,
    });
    const darkSteelSupportMat = new THREE.MeshStandardMaterial({
      color: '#232933',
      metalness: 0.55,
      roughness: 0.42,
      envMapIntensity: 0.65,
    });
    const galvanizedCatwalkMat = new THREE.MeshStandardMaterial({
      color: '#8f98a3',
      metalness: 0.65,
      roughness: 0.45,
      envMapIntensity: 0.65,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      map: rockDiff,
      normalMap: rockNor,
      roughness: 0.9,
      metalness: 0.04,
      color: '#9aa0a8',
      envMapIntensity: 0.25,
    });
    disposables.push(
      brushedSteelMat,
      crimsonSpineMat,
      darkSteelSupportMat,
      galvanizedCatwalkMat,
      concreteMat
    );

    const leftRailGeo = buildTubeAlongFrames(leftPts, 0.075, 8, false);
    const rightRailGeo = buildTubeAlongFrames(rightPts, 0.075, 8, false);
    // Authentic B&M square box-girder steel spine!
    const spineGeo = buildTubeAlongFrames(spinePts, 0.3, 4, true);
    disposables.push(leftRailGeo, rightRailGeo, spineGeo);

    const leftRailMesh = new THREE.Mesh(leftRailGeo, brushedSteelMat);
    const rightRailMesh = new THREE.Mesh(rightRailGeo, brushedSteelMat);
    const spineMesh = new THREE.Mesh(spineGeo, crimsonSpineMat);
    leftRailMesh.castShadow = true;
    rightRailMesh.castShadow = true;
    spineMesh.castShadow = true;
    scene.add(leftRailMesh, rightRailMesh, spineMesh);

    // 560 Steel Track Cross-Ties
    const TIE_COUNT = 560;
    const tieShape = new THREE.Shape();
    tieShape.moveTo(-RAIL_HALF_GAUGE, 0);
    tieShape.lineTo(RAIL_HALF_GAUGE, 0);
    tieShape.lineTo(0.22, SPINE_OFFSET);
    tieShape.lineTo(-0.22, SPINE_OFFSET);
    tieShape.closePath();

    const tieGeo = new THREE.ExtrudeGeometry(tieShape, { depth: 0.085, bevelEnabled: false });
    tieGeo.translate(0, 0, -0.0425);
    const tieInst = new THREE.InstancedMesh(tieGeo, crimsonSpineMat, TIE_COUNT);
    tieInst.castShadow = true;
    scene.add(tieInst);
    disposables.push(tieGeo);

    const dummy = new THREE.Object3D();
    const rotMat = new THREE.Matrix4();

    for (let i = 0; i < TIE_COUNT; i++) {
      const f = getInterpolatedFrame(i / TIE_COUNT);
      rotMat.makeBasis(f.binormal, f.up, f.tangent.clone().negate());
      dummy.position.copy(f.pos);
      dummy.quaternion.setFromRotationMatrix(rotMat);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tieInst.setMatrixAt(i, dummy.matrix);
    }
    tieInst.instanceMatrix.needsUpdate = true;

    // Lift-Hill Chain Trough + Steel Maintenance Catwalk & Safety Handrail Posts (u = 0.015 .. 0.168)
    const CATWALK_STEPS = 72;
    const catwalkPlankGeo = new THREE.BoxGeometry(0.62, 0.06, 1.45);
    const handrailPostGeo = new THREE.BoxGeometry(0.045, 1.05, 0.045);
    const chainTroughGeo = new THREE.BoxGeometry(0.22, 0.12, 1.5);

    const catwalkInst = new THREE.InstancedMesh(
      catwalkPlankGeo,
      galvanizedCatwalkMat,
      CATWALK_STEPS
    );
    const postInst = new THREE.InstancedMesh(
      handrailPostGeo,
      galvanizedCatwalkMat,
      CATWALK_STEPS
    );
    const chainInst = new THREE.InstancedMesh(
      chainTroughGeo,
      darkSteelSupportMat,
      CATWALK_STEPS
    );
    scene.add(catwalkInst, postInst, chainInst);
    disposables.push(catwalkPlankGeo, handrailPostGeo, chainTroughGeo);

    for (let i = 0; i < CATWALK_STEPS; i++) {
      const u = 0.014 + (i / CATWALK_STEPS) * 0.155;
      const f = getInterpolatedFrame(u);
      rotMat.makeBasis(f.binormal, f.up, f.tangent.clone().negate());
      dummy.quaternion.setFromRotationMatrix(rotMat);

      // Left-side steel maintenance catwalk deck
      dummy.position
        .copy(f.pos)
        .addScaledVector(f.binormal, -1.08)
        .addScaledVector(f.up, -0.18);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      catwalkInst.setMatrixAt(i, dummy.matrix);

      // Outer safety handrail stanchion post
      dummy.position
        .copy(f.pos)
        .addScaledVector(f.binormal, -1.36)
        .addScaledVector(f.up, 0.36);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);

      // Center mechanical chain-lift trough
      dummy.position.copy(f.pos).addScaledVector(f.up, -0.05);
      dummy.updateMatrix();
      chainInst.setMatrixAt(i, dummy.matrix);
    }
    catwalkInst.instanceMatrix.needsUpdate = true;
    postInst.instanceMatrix.needsUpdate = true;
    chainInst.instanceMatrix.needsUpdate = true;

    // Heavy A-Frame & Vertical Steel Support Columns + Concrete Pier Footings
    const supportCols: Array<{ start: THREE.Vector3; end: THREE.Vector3 }> = [];
    const footerPositions: THREE.Vector3[] = [];
    const SUP_STEPS = 82;

    for (let i = 0; i < SUP_STEPS; i++) {
      const u = i / SUP_STEPS;
      const f = getInterpolatedFrame(u);
      if (u > 0.31 && u < 0.41 && f.up.y < 0.1) continue;

      const top = f.pos.clone().addScaledVector(f.up, SPINE_OFFSET - 0.14);
      const groundY = Math.max(getClearedTerrainHeight(top.x, top.z), -5.5);
      const height = top.y - groundY;
      if (height <= 1.2) continue;

      if (height > 26) {
        // Tall A-frame dual-legged steel truss bents for high lift hill & peaks!
        const spread = Math.min(8.5, height * 0.13);
        const lateral = new THREE.Vector3(f.binormal.x, 0, f.binormal.z).normalize();
        if (lateral.lengthSq() < 0.1) lateral.set(1, 0, 0);

        const baseL = new THREE.Vector3(
          top.x - lateral.x * spread,
          Math.max(getClearedTerrainHeight(top.x - lateral.x * spread, top.z - lateral.z * spread), -5.5),
          top.z - lateral.z * spread
        );
        const baseR = new THREE.Vector3(
          top.x + lateral.x * spread,
          Math.max(getClearedTerrainHeight(top.x + lateral.x * spread, top.z + lateral.z * spread), -5.5),
          top.z + lateral.z * spread
        );
        supportCols.push({ start: top, end: baseL }, { start: top, end: baseR });
        footerPositions.push(baseL, baseR);
      } else {
        const base = new THREE.Vector3(top.x, groundY, top.z);
        supportCols.push({ start: top, end: base });
        footerPositions.push(base);
      }
    }

    const colGeo = new THREE.CylinderGeometry(0.23, 0.32, 1, 12);
    const footerGeo = new THREE.CylinderGeometry(0.68, 0.85, 1.6, 12);
    const colInst = new THREE.InstancedMesh(colGeo, darkSteelSupportMat, supportCols.length);
    const footerInst = new THREE.InstancedMesh(
      footerGeo,
      concreteMat,
      footerPositions.length
    );
    colInst.castShadow = true;
    scene.add(colInst, footerInst);
    disposables.push(colGeo, footerGeo);

    const upAxis = new THREE.Vector3(0, 1, 0);
    const segVec = new THREE.Vector3();
    supportCols.forEach((sc, idx) => {
      segVec.subVectors(sc.start, sc.end);
      const len = segVec.length();
      dummy.position.copy(sc.end).addScaledVector(segVec, 0.5);
      dummy.quaternion.setFromUnitVectors(upAxis, segVec.clone().normalize());
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      colInst.setMatrixAt(idx, dummy.matrix);
    });
    footerPositions.forEach((fp, idx) => {
      dummy.position.set(fp.x, Math.max(fp.y, -2.05) + 0.35, fp.z);
      dummy.quaternion.identity();
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      footerInst.setMatrixAt(idx, dummy.matrix);
    });
    colInst.instanceMatrix.needsUpdate = true;
    footerInst.instanceMatrix.needsUpdate = true;

    // Boarding Station Building
    const stationGroup = new THREE.Group();
    const deckGeo = new THREE.BoxGeometry(10.5, 1.2, 34);
    const leftDeck = new THREE.Mesh(deckGeo, concreteMat);
    leftDeck.position.set(-4.3, 6.1, 26);
    const rightDeck = new THREE.Mesh(deckGeo, concreteMat);
    rightDeck.position.set(4.3, 6.1, 26);

    const roofGeo = new THREE.BoxGeometry(15.8, 0.48, 32);
    const roof = new THREE.Mesh(roofGeo, darkSteelSupportMat);
    roof.position.set(0, 12.7, 26);
    roof.castShadow = true;
    stationGroup.add(leftDeck, rightDeck, roof);

    const stPostGeo = new THREE.CylinderGeometry(0.18, 0.18, 6.4, 10);
    for (const px of [-6.5, 6.5]) {
      for (const pz of [12, 21, 30, 39]) {
        const pMesh = new THREE.Mesh(stPostGeo, galvanizedCatwalkMat);
        pMesh.position.set(px, 9.4, pz);
        stationGroup.add(pMesh);
      }
    }
    scene.add(stationGroup);
    disposables.push(deckGeo, roofGeo, stPostGeo);

    // 6. 1,500 SPEEDTREE-STYLE ALPHA-CUTOUT PHOTOREALISTIC FIR TREES + 280 GRANITE BOULDERS
    const trunkGeo = new THREE.CylinderGeometry(0.05, 0.28, 8.9, 8);
    trunkGeo.translate(0, 4.45, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: barkDiff,
      normalMap: barkNor,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.32,
    });

    const crownGeo = buildPhotorealFirCrownGeometry();
    const crownMat = new THREE.MeshStandardMaterial({
      map: twigDiff,
      alphaMap: twigAlpha,
      normalMap: twigNor,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.38,
    });
    const crownDepthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      alphaMap: twigAlpha,
      alphaTest: 0.36,
    });

    const MAX_TREES = 1500;
    const treeCoords: Array<{ x: number; y: number; z: number; s: number; rot: number; tint: number }> = [];
    let attempts = 0;
    while (treeCoords.length < MAX_TREES && attempts < 11000) {
      attempts++;
      const tx = (hash2(attempts, 1.3) - 0.5) * 760;
      const tz = (hash2(attempts, 7.9) - 0.5) * 760 - 45;
      const ty = getClearedTerrainHeight(tx, tz);

      if (ty < 1.5 || ty > 58) continue;
      if (Math.hypot(tx, tz - 25) < 26) continue;

      let nearTrack = false;
      for (let k = 0; k < coarseTrackPts.length; k++) {
        const tp = coarseTrackPts[k];
        if (Math.hypot(tp.x - tx, tp.z - tz) < 16.5) {
          nearTrack = true;
          break;
        }
      }
      if (nearTrack) continue;

      treeCoords.push({
        x: tx,
        y: ty - 0.15,
        z: tz,
        s: 0.85 + hash2(attempts, 3.7) * 1.15,
        rot: hash2(attempts, 9.1) * Math.PI * 2,
        tint: 0.78 + hash2(attempts, 5.5) * 0.36,
      });
    }

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length);
    crownInst.customDepthMaterial = crownDepthMat;
    trunkInst.castShadow = true;
    crownInst.castShadow = true;
    crownInst.receiveShadow = true;
    scene.add(trunkInst, crownInst);
    disposables.push(trunkGeo, trunkMat, crownGeo, crownMat, crownDepthMat);

    const treeCol = new THREE.Color();
    treeCoords.forEach((tc, i) => {
      dummy.position.set(tc.x, tc.y, tc.z);
      dummy.rotation.set(0, tc.rot, 0);
      dummy.scale.setScalar(tc.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      crownInst.setMatrixAt(i, dummy.matrix);

      treeCol.setRGB(0.82 * tc.tint, 0.92 * tc.tint, 0.78 * tc.tint);
      crownInst.setColorAt(i, treeCol);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;

    // 260 Photorealistic PBR Granite Boulders scattered along rocky shoreline & foothills
    const boulderGeo = buildBoulderGeometry();
    const boulderMat = new THREE.MeshStandardMaterial({
      map: rockDiff,
      normalMap: rockNor,
      roughnessMap: rockRough,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.4,
    });
    const boulderCoords: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
    let bAttempts = 0;
    while (boulderCoords.length < 260 && bAttempts < 4000) {
      bAttempts++;
      const bx = (hash2(bAttempts, 4.1) - 0.5) * 520;
      const bz = (hash2(bAttempts, 8.3) - 0.5) * 520 - 55;
      const by = getClearedTerrainHeight(bx, bz);
      // Cluster boulders preferentially along lakeshore (-2.2 .. +3.5m) and rocky slopes
      if (by < -2.3 || (by > 4.0 && hash2(bAttempts, 2.9) < 0.72)) continue;

      let hitTrack = false;
      for (let k = 0; k < coarseTrackPts.length; k++) {
        const tp = coarseTrackPts[k];
        if (Math.hypot(tp.x - bx, tp.z - bz) < 11) {
          hitTrack = true;
          break;
        }
      }
      if (hitTrack) continue;

      const baseScale = 1.1 + hash2(bAttempts, 6.4) * 2.8;
      boulderCoords.push({
        x: bx,
        y: by - baseScale * 0.25,
        z: bz,
        sx: baseScale * (0.8 + hash2(bAttempts, 1.9) * 0.5),
        sy: baseScale * (0.6 + hash2(bAttempts, 3.3) * 0.45),
        sz: baseScale * (0.8 + hash2(bAttempts, 7.2) * 0.5),
        rot: hash2(bAttempts, 5.1) * Math.PI * 2,
      });
    }

    const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCoords.length);
    boulderInst.castShadow = true;
    boulderInst.receiveShadow = true;
    scene.add(boulderInst);
    disposables.push(boulderGeo, boulderMat);

    boulderCoords.forEach((bc, i) => {
      dummy.position.set(bc.x, bc.y, bc.z);
      dummy.rotation.set(bc.rot * 0.2, bc.rot, 0);
      dummy.scale.set(bc.sx, bc.sy, bc.sz);
      dummy.updateMatrix();
      boulderInst.setMatrixAt(i, dummy.matrix);
    });
    boulderInst.instanceMatrix.needsUpdate = true;

    // 7. OPTIONAL FRONT-ROW COASTER COCKPIT NOSE CONE
    const carGroup = new THREE.Group();
    carGroup.visible = false;
    scene.add(carGroup);

    const carPaintMat = new THREE.MeshPhysicalMaterial({
      color: '#1e2430',
      metalness: 0.7,
      roughness: 0.24,
      clearcoat: 0.8,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.0,
    });
    const carTrimMat = new THREE.MeshStandardMaterial({
      color: '#a81c1c',
      metalness: 0.5,
      roughness: 0.3,
    });
    const restraintMat = new THREE.MeshStandardMaterial({
      color: '#11151d',
      roughness: 0.55,
      metalness: 0.25,
    });

    const hoodGeo = new THREE.CylinderGeometry(0.22, 0.46, 1.35, 22);
    hoodGeo.rotateX(-Math.PI / 2);
    hoodGeo.scale(1.15, 0.62, 1.0);
    const hoodMesh = new THREE.Mesh(hoodGeo, carPaintMat);
    hoodMesh.position.set(0, 0.45, -1.32);

    const noseStripeGeo = new THREE.BoxGeometry(0.14, 0.04, 1.25);
    const noseStripe = new THREE.Mesh(noseStripeGeo, carTrimMat);
    noseStripe.position.set(0, 0.65, -1.28);

    const grabBarGeo = new THREE.TorusGeometry(0.46, 0.028, 12, 32, Math.PI);
    const grabBar = new THREE.Mesh(grabBarGeo, restraintMat);
    grabBar.position.set(0, 0.62, -0.78);
    grabBar.rotation.x = -0.35;

    carGroup.add(hoodMesh, noseStripe, grabBar);
    disposables.push(carPaintMat, carTrimMat, restraintMat, hoodGeo, noseStripeGeo, grabBarGeo);

    // 8. REAL 2K PHOTOGRAPHED 360° HDRI LOADER (`alps_field_2k.hdr` & `belfast_sunset_puresky_2k.hdr`)
    const rgbeLoader = new RGBELoader();
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const hdriCache: Partial<Record<TimeOfDay, { bg: THREE.DataTexture; env: THREE.Texture }>> = {};

    const applyLightingPreset = (tod: TimeOfDay) => {
      if (tod === 'day') {
        // Matches `alps_field_2k.hdr` Swiss Alps daylight panorama!
        sunDir.set(0.42, 0.72, -0.55).normalize();
        sunLight.color.set('#fff9ed');
        sunLight.intensity = 2.15;
        hemiLight.color.set('#c4dcf5');
        hemiLight.groundColor.set('#2e3828');
        hemiLight.intensity = 0.42;

        fog.color.set('#c5d7e8');
        fog.density = 0.00068;
        renderer.toneMappingExposure = 0.92;

        terrainUniforms.uSunColor.value.set('#fff8eb');
        terrainUniforms.uSkyAmbient.value.set('#8ca9c9');
        terrainUniforms.uGroundAmbient.value.set('#262f21');
        terrainUniforms.uFogColor.value.set('#c5d7e8');
        terrainUniforms.uFogDensity.value = 0.00068;

        const wUni = (water.material as THREE.ShaderMaterial).uniforms;
        wUni['sunColor'].value.set('#ffffff');
        wUni['waterColor'].value.set('#0e2f3d');
      } else {
        // Matches `belfast_sunset_puresky_2k.hdr` golden-hour sunset clouds!
        sunDir.set(-0.35, 0.22, -0.91).normalize();
        sunLight.color.set('#ffb870');
        sunLight.intensity = 2.05;
        hemiLight.color.set('#d4a387');
        hemiLight.groundColor.set('#2a2621');
        hemiLight.intensity = 0.42;

        fog.color.set('#c99d82');
        fog.density = 0.00082;
        renderer.toneMappingExposure = 0.88;

        terrainUniforms.uSunColor.value.set('#ffbe7d');
        terrainUniforms.uSkyAmbient.value.set('#8f8499');
        terrainUniforms.uGroundAmbient.value.set('#26211d');
        terrainUniforms.uFogColor.value.set('#c99d82');
        terrainUniforms.uFogDensity.value = 0.00082;

        const wUni = (water.material as THREE.ShaderMaterial).uniforms;
        wUni['sunColor'].value.set('#ffc285');
        wUni['waterColor'].value.set('#142834');
      }

      sunLight.position.copy(sunDir).multiplyScalar(260);
      terrainUniforms.uSunDir.value.copy(sunDir);
      (water.material as THREE.ShaderMaterial).uniforms['sunDirection'].value.copy(sunDir);
    };

    const applyTimeOfDay = (tod: TimeOfDay) => {
      applyLightingPreset(tod);

      const cached = hdriCache[tod];
      if (cached) {
        scene.background = cached.bg;
        scene.environment = cached.env;
        return;
      }

      const file =
        tod === 'day' ? 'alps_field_2k.hdr' : 'belfast_sunset_puresky_2k.hdr';
      setLoadingAssets(true);

      rgbeLoader.load(
        `${assetBase}${file}`,
        (hdrTex) => {
          if (disposed) {
            hdrTex.dispose();
            return;
          }
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
          const envRT = pmrem.fromEquirectangular(hdrTex);
          hdriCache[tod] = { bg: hdrTex, env: envRT.texture };
          disposables.push(hdrTex, envRT);

          scene.background = hdrTex;
          scene.environment = envRT.texture;
          setLoadingAssets(false);
        },
        undefined,
        () => {
          if (!disposed) setLoadingAssets(false);
        }
      );
    };

    applyTimeOfDay('day');

    // 9. SCROLL & REALISTIC COASTER PHYSICS LOOP
    let trackT = 0.005;
    let scrollVelocity = 0;
    let physicsSpeed = 9.0;
    let lastChainTickT = 0;
    const headLook = new THREE.Vector2(0, 0);
    let touchLastY = 0;
    let spaceBoost = false;

    const resetToStation = () => {
      soundEngine.playHover();
      trackT = 0.005;
      scrollVelocity = 0;
      physicsSpeed = 9.0;
    };

    const setCarVisible = (visible: boolean) => {
      carGroup.visible = visible;
    };

    engineControlsRef.current = { applyTimeOfDay, resetToStation, setCarVisible };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (autoRideRef.current) setAutoRide(false);
      scrollVelocity += e.deltaY * 0.000095;
      scrollVelocity = THREE.MathUtils.clamp(scrollVelocity, -0.14, 0.2);
    };

    const onTouchStart = (e: TouchEvent) => {
      touchLastY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? touchLastY;
      const dy = touchLastY - y;
      touchLastY = y;
      if (autoRideRef.current) setAutoRide(false);
      scrollVelocity = THREE.MathUtils.clamp(scrollVelocity + dy * 0.00028, -0.14, 0.2);
    };

    const onPointerMove = (e: PointerEvent) => {
      headLook.x = (e.clientX / window.innerWidth) * 2 - 1;
      headLook.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        scrollVelocity = THREE.MathUtils.clamp(scrollVelocity + 0.025, -0.14, 0.2);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        scrollVelocity = THREE.MathUtils.clamp(scrollVelocity - 0.025, -0.14, 0.2);
      } else if (e.code === 'Space') {
        e.preventDefault();
        spaceBoost = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceBoost = false;
    };

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);

    const basisMat = new THREE.Matrix4();
    const trackQuat = new THREE.Quaternion();
    const smoothLook = new THREE.Vector2(0, 0);
    const headYawQ = new THREE.Quaternion();
    const headPitchQ = new THREE.Quaternion();
    const prevVelocityVec = new THREE.Vector3();

    const clock = new THREE.Clock();
    let uiTick = 0;
    let rafId = 0;

    const animate = () => {
      const dt = Math.min(clock.getDelta(), 0.04);
      const elapsed = clock.getElapsedTime();

      (water.material as THREE.ShaderMaterial).uniforms['time'].value += dt * 0.55;

      const curFrame = getInterpolatedFrame(trackT);
      const slopeSin = curFrame.tangent.y;
      let realMetersPerSec = 0;

      if (autoRideRef.current) {
        if (trackT > 0.015 && trackT < 0.165) {
          physicsSpeed = THREE.MathUtils.lerp(physicsSpeed, 11.5, 0.08);
        } else if (trackT > 0.91) {
          physicsSpeed = THREE.MathUtils.lerp(physicsSpeed, 10.0, 0.06);
        } else {
          physicsSpeed += (-9.81 * 2.45 * slopeSin - physicsSpeed * 0.032) * dt;
          if (spaceBoost) physicsSpeed += 22 * dt;
          physicsSpeed = THREE.MathUtils.clamp(physicsSpeed, 9.5, 44.5);
        }
        trackT = (trackT + (physicsSpeed / totalLength) * dt) % 1;
        realMetersPerSec = physicsSpeed;
      } else {
        if (spaceBoost) {
          scrollVelocity = THREE.MathUtils.clamp(scrollVelocity + 0.08 * dt, -0.14, 0.2);
        }
        if (Math.abs(scrollVelocity) > 0.0015) {
          scrollVelocity += -slopeSin * 0.026 * dt;
        }
        scrollVelocity *= Math.pow(0.24, dt);
        if (Math.abs(scrollVelocity) < 0.00004) scrollVelocity = 0;

        trackT = (((trackT + scrollVelocity * dt) % 1) + 1) % 1;
        realMetersPerSec = Math.abs(scrollVelocity) * totalLength;
      }

      if (trackT > 0.02 && trackT < 0.162 && Math.abs(trackT - lastChainTickT) > 0.0055) {
        lastChainTickT = trackT;
        soundEngine.playCollision(0.16);
      }

      const rideFrame = getInterpolatedFrame(trackT);
      basisMat.makeBasis(
        rideFrame.binormal,
        rideFrame.up,
        rideFrame.tangent.clone().negate()
      );
      trackQuat.setFromRotationMatrix(basisMat);

      carGroup.position.copy(rideFrame.pos);
      carGroup.quaternion.copy(trackQuat);

      const vib =
        realMetersPerSec > 20
          ? Math.sin(elapsed * 44) * 0.008 * ((realMetersPerSec - 20) / 25)
          : 0;

      camera.position
        .copy(rideFrame.pos)
        .addScaledVector(rideFrame.up, 1.38 + vib)
        .addScaledVector(rideFrame.binormal, vib * 0.7);

      smoothLook.lerp(headLook, 0.08);
      headYawQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -smoothLook.x * 0.26);
      headPitchQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.06 + smoothLook.y * 0.18);

      camera.quaternion.copy(trackQuat).multiply(headYawQ).multiply(headPitchQ);

      const speedNorm = THREE.MathUtils.clamp(realMetersPerSec / 42, 0, 1);
      camera.fov = THREE.MathUtils.lerp(camera.fov, 63 + speedNorm * 15, 0.1);
      camera.updateProjectionMatrix();

      const curVelVec = rideFrame.tangent.clone().multiplyScalar(realMetersPerSec);
      const accelVec = curVelVec
        .clone()
        .sub(prevVelocityVec)
        .divideScalar(Math.max(dt, 0.001));
      prevVelocityVec.copy(curVelVec);

      const gFelt = THREE.MathUtils.clamp(
        (9.81 * rideFrame.up.y + accelVec.dot(rideFrame.up) * 0.45) / 9.81,
        -1.4,
        4.6
      );

      renderer.render(scene, camera);

      uiTick++;
      if (uiTick % 4 === 0) {
        const kmh = Math.round(realMetersPerSec * 3.6);
        let zIdx = 0;
        for (let i = ZONES.length - 1; i >= 0; i--) {
          if (trackT >= ZONES[i].tStart) {
            zIdx = i;
            break;
          }
        }
        setTelemetry({
          speedKmh: kmh,
          gForce: Number(gFelt.toFixed(1)),
          altitude: Math.max(0, Math.round(rideFrame.pos.y)),
          zoneName: ZONES[zIdx].name,
          zoneKor: ZONES[zIdx].kor,
          progressPct: Math.round(trackT * 100),
        });
      }

      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);

      pmrem.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    engineControlsRef.current?.setCarVisible(cockpitHud);
  }, [cockpitHud]);

  const handleToggleTimeOfDay = () => {
    const next: TimeOfDay = timeOfDay === 'day' ? 'sunset' : 'day';
    setTimeOfDay(next);
    soundEngine.playHover();
    engineControlsRef.current?.applyTimeOfDay(next);
  };

  return (
    <section
      className="relative h-full w-full overflow-hidden select-none"
      onMouseEnter={() => setCursorState({ label: 'RIDE', active: false, accent: '#38bdf8' })}
    >
      {/* Photorealistic HDRI, PBR Terrain, Planar-Mirror Water & SpeedTree Fir Forest Canvas */}
      <div ref={mountRef} className="absolute inset-0 z-0" />

      {/* Subtle Asset Loading Badge */}
      {loadingAssets && (
        <div className="pointer-events-none fixed right-6 top-20 z-30 flex items-center gap-2 rounded-full border border-white/15 bg-[#060913]/85 px-3.5 py-1.5 font-mono text-[10px] tracking-wider text-sky-200 backdrop-blur-md">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
          <span>LOADING 2K HDRI & PBR TEXTURES...</span>
        </div>
      )}

      {/* Top-Left Coaster Telemetry & Current Track Section Card */}
      <div className="pointer-events-none fixed left-5 top-20 z-20 max-w-sm rounded-2xl border border-white/15 bg-[#060913]/85 p-4 backdrop-blur-lg shadow-[0_16px_40px_rgba(0,0,0,0.65)] sm:left-8 sm:top-24">
        <div className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.22em] text-sky-300">
          <span>EXP 04 // ALPINE HYPER-COASTER</span>
          <span className="text-white/35">•</span>
          <span>{telemetry.progressPct}%</span>
        </div>
        <h1 className="mt-1 font-display text-lg font-extrabold tracking-wide text-white sm:text-xl">
          {telemetry.zoneName}
        </h1>
        <p className="mt-0.5 break-keep text-xs text-slate-200/90">{telemetry.zoneKor}</p>

        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/15 pt-2.5 font-mono">
          <div>
            <div className="text-[9px] tracking-widest text-slate-400">SPEED</div>
            <div className="text-sm font-bold text-white">
              {telemetry.speedKmh} <span className="text-[10px] font-normal text-slate-300">km/h</span>
            </div>
          </div>
          <div>
            <div className="text-[9px] tracking-widest text-slate-400">G-FORCE</div>
            <div
              className={`text-sm font-bold ${
                telemetry.gForce < 0.2
                  ? 'text-sky-300'
                  : telemetry.gForce > 3.2
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }`}
            >
              {telemetry.gForce > 0 ? `+${telemetry.gForce}` : telemetry.gForce} G
            </div>
          </div>
          <div>
            <div className="text-[9px] tracking-widest text-slate-400">ALTITUDE</div>
            <div className="text-sm font-bold text-white">
              {telemetry.altitude} <span className="text-[10px] font-normal text-slate-300">m</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Coaster Control Bar */}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex flex-wrap items-center justify-center gap-2 px-4 sm:bottom-7">
        <div className="pointer-events-auto hidden items-center gap-1.5 rounded-full border border-white/15 bg-[#060913]/85 px-3.5 py-2 font-mono text-[10px] tracking-wider text-slate-200 backdrop-blur-md md:flex">
          <ChevronsDown className="h-3.5 w-3.5 text-sky-300" />
          <span>휠 스크롤로 전진·역주행 (Space 부스트)</span>
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playHover();
            setAutoRide((prev) => !prev);
          }}
          onMouseEnter={() => setCursorState({ label: 'RIDE', active: true, accent: '#34d399' })}
          onMouseLeave={() => setCursorState({ label: 'RIDE', active: false })}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-4 py-2 font-mono text-[11px] font-bold tracking-wider backdrop-blur-md transition ${
            autoRide
              ? 'border-emerald-300/60 bg-emerald-950/90 text-emerald-200'
              : 'border-white/20 bg-[#060913]/85 text-white hover:border-white/40'
          }`}
        >
          {autoRide ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{autoRide ? 'AUTO-RIDE ON (실제 물리)' : 'AUTO-RIDE (자동 탑승)'}</span>
        </button>

        <button
          type="button"
          onClick={handleToggleTimeOfDay}
          onMouseEnter={() => setCursorState({ label: 'HDRI', active: true, accent: '#f59e0b' })}
          onMouseLeave={() => setCursorState({ label: 'RIDE', active: false })}
          className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/15 bg-[#060913]/85 px-3.5 py-2 font-mono text-[11px] tracking-wider text-slate-100 backdrop-blur-md transition hover:border-white/35"
        >
          {timeOfDay === 'day' ? (
            <>
              <Sun className="h-3.5 w-3.5 text-sky-300" />
              <span>ALPS HDRI (주간)</span>
            </>
          ) : (
            <>
              <Sunset className="h-3.5 w-3.5 text-amber-300" />
              <span>SUNSET HDRI (노을)</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => setCockpitHud((prev) => !prev)}
          className="pointer-events-auto hidden items-center gap-1.5 rounded-full border border-white/15 bg-[#060913]/85 px-3.5 py-2 font-mono text-[11px] tracking-wider text-slate-200 backdrop-blur-md transition hover:border-white/35 sm:flex"
        >
          <Eye className="h-3.5 w-3.5 text-slate-300" />
          <span>{cockpitHud ? 'COCKPIT CAR' : 'BUMPER CAM'}</span>
        </button>

        <button
          type="button"
          onClick={() => engineControlsRef.current?.resetToStation()}
          className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/15 bg-[#060913]/85 px-3 py-2 font-mono text-[11px] text-slate-200 backdrop-blur-md transition hover:border-white/35 hover:text-white"
          aria-label="출발역으로 초기화"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>STATION</span>
        </button>
      </div>
    </section>
  );
};
