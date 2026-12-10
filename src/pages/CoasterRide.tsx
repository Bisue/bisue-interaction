import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Play, Pause, Sun, Sunset, Eye, ChevronsDown, RotateCcw } from 'lucide-react';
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
  { tStart: 0.0, name: 'BOARDING & CHAIN LIFT', kor: '스테이션 출발 & 68m 체인 리프트 상승' },
  { tStart: 0.16, name: 'SUMMIT CREST & 80° DROP', kor: '정상 조망 & 호수 방향 80도 수직 급강하' },
  { tStart: 0.28, name: '360° VERTICAL LOOP', kor: '360도 수직 루프 인버전 (하늘·호수 상하 반전)' },
  { tStart: 0.45, name: 'LAKESHORE BANKED SWEEP', kor: '수면 초근접 70도 뱅크 고속 선회' },
  { tStart: 0.6, name: 'ZERO-G BARREL ROLL', kor: '소나무 능선 에어타임 & 360도 하트라인 배럴롤' },
  { tStart: 0.79, name: 'PINE RAVINE HELIX & BRAKES', kor: '숲속 계곡 나선 코너 & 마그네틱 브레이크 귀환' },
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

/**
 * Base alpine coastal valley elevation before track right-of-way clearance carving
 */
function getRawTerrainHeight(x: number, z: number): number {
  const distCenter = Math.hypot(x, z + 40);
  const lakeDist = Math.hypot((x - 24) * 0.78, (z + 102) * 0.88);

  const macro = fbm2D(x * 0.0042 + 11.3, z * 0.0042 - 4.7, 5);
  const ridge = 1.0 - Math.abs(fbm2D(x * 0.0075 - 2.1, z * 0.0075 + 7.4, 4) * 2.0 - 1.0);
  const detail = fbm2D(x * 0.026, z * 0.026, 3);

  const mountainRing = Math.pow(Math.max(0, (distCenter - 135) / 205), 1.65) * 155;
  const foothills = macro * 20 + ridge * ridge * 15 + detail * 2.4 - 9.5;

  // Wide scenic alpine lake bay beneath the drop, loop, and lakeshore sweep
  const lakeCarve = Math.exp(-(lakeDist * lakeDist) / (108 * 108)) * 24;

  const stationDist = Math.hypot(x, z - 24);
  const stationFlatten = Math.exp(-(stationDist * stationDist) / (36 * 36));

  let h = foothills + mountainRing - lakeCarve;
  h = THREE.MathUtils.lerp(h, 1.2, stationFlatten * 0.88);
  return h;
}

/**
 * Closed 3D Roller Coaster Spline with Gimbal-Lock-Free Parallel-Transport (Bishop) Frame
 */
function buildCoasterFrames(sampleCount = 1400): {
  curve: THREE.CatmullRomCurve3;
  frames: TrackSample[];
  totalLength: number;
} {
  const pts: THREE.Vector3[] = [
    // Station & launch flat (heading -Z)
    new THREE.Vector3(0, 7.5, 42),
    new THREE.Vector3(0, 7.5, 18),
    new THREE.Vector3(0, 9.0, 0),

    // Steep 68m Chain Lift Hill
    new THREE.Vector3(0, 27, -24),
    new THREE.Vector3(0, 49, -48),
    new THREE.Vector3(0, 67.5, -70),
    new THREE.Vector3(0, 69.5, -82), // Summit crest overlooking lake!

    // 80-degree Mega Drop toward lake surface (water is at y = -2.2)
    new THREE.Vector3(2, 42, -96),
    new THREE.Vector3(5, 12, -110),
    new THREE.Vector3(8, 4.2, -124), // Pull-out skim above water!

    // True 360-degree Vertical Clothoid Loop
    new THREE.Vector3(11, 14, -142),
    new THREE.Vector3(13, 32, -149),
    new THREE.Vector3(15.5, 45, -138), // UPSIDE-DOWN APEX of 360° loop!
    new THREE.Vector3(18, 31, -126),
    new THREE.Vector3(21, 10, -133),
    new THREE.Vector3(27, 5.2, -152),

    // High-G Sweeping Lakeshore Turn (generous elevation above shoreline)
    new THREE.Vector3(56, 9.5, -160),
    new THREE.Vector3(86, 17, -134),
    new THREE.Vector3(96, 24, -90),

    // Airtime Hill & Zero-G Heartline Barrel Roll Corridor
    new THREE.Vector3(88, 32, -46),
    new THREE.Vector3(74, 30, 0),
    new THREE.Vector3(58, 23, 42),

    // Pine Ravine Helix & Final Magnetic Brake Run back to Station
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

// Per-Pixel Multi-Biome Realistic Alpine Terrain GLSL Shader (zero blocky vertex triangles!)
const TERRAIN_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const TERRAIN_FRAGMENT = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyAmbient;
  uniform vec3 uGroundAmbient;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.07;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    float slope = 1.0 - clamp(N.y, 0.0, 1.0);

    // Multi-scale procedural surface detail
    float nMacro = fbm(vWorldPos.xz * 0.025);
    float nMicro = fbm(vWorldPos.xz * 0.22);
    float strata = noise(vec2(vWorldPos.x * 0.08, vWorldPos.y * 0.35));

    // Natural biome palettes
    vec3 wetSand = vec3(0.24, 0.21, 0.17);
    vec3 drySand = vec3(0.46, 0.41, 0.33);
    vec3 deepGrass = vec3(0.11, 0.21, 0.09);
    vec3 meadowGrass = vec3(0.20, 0.30, 0.13);
    vec3 graniteLight = vec3(0.32, 0.33, 0.35);
    vec3 graniteDark = vec3(0.17, 0.18, 0.20);
    vec3 alpineSnow = vec3(0.84, 0.88, 0.93);

    // Grass base with organic micro-variation
    vec3 grassCol = mix(deepGrass, meadowGrass, clamp(nMacro * 1.2 + nMicro * 0.35 - 0.2, 0.0, 1.0));

    // Granite rock with horizontal geological strata
    vec3 rockCol = mix(graniteDark, graniteLight, clamp(strata * 0.75 + nMicro * 0.4, 0.0, 1.0));

    // Slope-based cliff transition (smooth per-pixel!)
    float rockMask = smoothstep(0.18, 0.36, slope + (nMacro - 0.5) * 0.12);
    vec3 albedo = mix(grassCol, rockCol, rockMask);

    // Shoreline sand & wet water edge near y = -2.2
    float beachMask = 1.0 - smoothstep(-2.4, 1.4 + nMacro * 1.1, vWorldPos.y);
    vec3 shoreCol = mix(drySand, wetSand, 1.0 - smoothstep(-2.3, -1.2, vWorldPos.y));
    albedo = mix(albedo, shoreCol, beachMask);

    // Per-pixel organic snowline on high alpine peaks (above y = 76m, clinging to flatter ridges)
    float snowHeight = vWorldPos.y + (nMacro - 0.5) * 18.0 + (nMicro - 0.5) * 5.0;
    float snowSlopeMask = 1.0 - smoothstep(0.26, 0.52, slope);
    float snowMask = smoothstep(74.0, 96.0, snowHeight) * snowSlopeMask;
    albedo = mix(albedo, alpineSnow, snowMask);

    // Realistic outdoor directional sun + sky/ground hemisphere bounce lighting
    float sunDiff = max(dot(N, uSunDir), 0.0);
    vec3 hemi = mix(uGroundAmbient, uSkyAmbient, N.y * 0.5 + 0.5);
    vec3 lighting = uSunColor * sunDiff * 1.15 + hemi * 0.85;

    vec3 col = albedo * lighting;

    // Subtle snow sun sheen
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 H = normalize(uSunDir + V);
    float snowSpec = pow(max(dot(N, H), 0.0), 28.0) * snowMask * 0.18;
    col += uSunColor * snowSpec;

    // Distance atmospheric aerial perspective
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Realistic Animated Lake Water Shader
const WATER_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyZenith;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec3 vWorldPos;

  float wave(vec2 p, vec2 dir, float freq, float speed) {
    return sin(dot(p, dir) * freq + uTime * speed);
  }

  vec3 calcWaterNormal(vec2 p) {
    float eps = 0.18;
    vec2 d1 = normalize(vec2(0.8, 0.6));
    vec2 d2 = normalize(vec2(-0.5, 0.86));
    vec2 d3 = normalize(vec2(0.3, -0.95));
    vec2 d4 = normalize(vec2(-0.92, -0.39));

    float h0 = wave(p, d1, 0.55, 1.6) * 0.12
             + wave(p, d2, 1.15, 2.2) * 0.06
             + wave(p, d3, 2.4, 3.1) * 0.03
             + wave(p, d4, 4.8, 4.2) * 0.012;

    float hx = wave(p + vec2(eps, 0.0), d1, 0.55, 1.6) * 0.12
             + wave(p + vec2(eps, 0.0), d2, 1.15, 2.2) * 0.06
             + wave(p + vec2(eps, 0.0), d3, 2.4, 3.1) * 0.03
             + wave(p + vec2(eps, 0.0), d4, 4.8, 4.2) * 0.012;

    float hz = wave(p + vec2(0.0, eps), d1, 0.55, 1.6) * 0.12
             + wave(p + vec2(0.0, eps), d2, 1.15, 2.2) * 0.06
             + wave(p + vec2(0.0, eps), d3, 2.4, 3.1) * 0.03
             + wave(p + vec2(0.0, eps), d4, 4.8, 4.2) * 0.012;

    return normalize(vec3(-(hx - h0) / eps, 1.0, -(hz - h0) / eps));
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 N = calcWaterNormal(vWorldPos.xz);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.2);
    fresnel = clamp(0.05 + fresnel * 0.88, 0.0, 1.0);

    vec3 R = reflect(-V, N);
    vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(R.y * 0.85 + 0.15, 0.0, 1.0));

    vec3 waterBody = mix(uShallowColor, uDeepColor, clamp(dot(N, V), 0.0, 1.0));
    vec3 col = mix(waterBody, skyRefl, fresnel);

    vec3 H = normalize(uSunDir + V);
    float spec = pow(max(dot(N, H), 0.0), 240.0) * 1.1 + pow(max(dot(N, H), 0.0), 40.0) * 0.14;
    col += uSunColor * spec;

    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, 0.95);
  }
`;

export const CoasterRide: React.FC<CoasterRideProps> = ({ setCursorState }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [autoRide, setAutoRide] = useState<boolean>(false);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('sunset');
  const [cockpitHud, setCockpitHud] = useState<boolean>(false);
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

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2('#cfa98e', 0.0011);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      64,
      window.innerWidth / window.innerHeight,
      0.15,
      2400
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.75;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];

    // 1. BUILD COASTER FRAMES FIRST SO TERRAIN GUARANTEES 100% TRACK CLEARANCE
    const { frames, totalLength } = buildCoasterFrames(1400);
    const N = frames.length - 1;
    const coarseTrackPts = frames.filter((_, idx) => idx % 10 === 0).map((f) => f.pos);

    /**
     * Terrain height with guaranteed coaster right-of-way clearance corridor
     * so hillsides or ground NEVER clip through low-altitude banked turns!
     */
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

    // 2. PHYSICAL ATMOSPHERIC SKY & SUNLIGHT
    const sky = new Sky();
    sky.scale.setScalar(4500);
    scene.add(sky);
    disposables.push(sky.geometry, sky.material);

    const sunDir = new THREE.Vector3();
    const sunLight = new THREE.DirectionalLight('#fff1dc', 1.9);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 520;
    const dShadow = 190;
    sunLight.shadow.camera.left = -dShadow;
    sunLight.shadow.camera.right = dShadow;
    sunLight.shadow.camera.top = dShadow;
    sunLight.shadow.camera.bottom = -dShadow;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight('#bcd7f5', '#394632', 0.5);
    scene.add(hemiLight);

    // Drifting High-Altitude Cumulus Clouds
    const cloudCanvas = document.createElement('canvas');
    cloudCanvas.width = 256;
    cloudCanvas.height = 256;
    const cctx = cloudCanvas.getContext('2d');
    if (cctx) {
      const grad = cctx.createRadialGradient(128, 128, 10, 128, 128, 122);
      grad.addColorStop(0, 'rgba(255,255,255,0.62)');
      grad.addColorStop(0.5, 'rgba(250,248,245,0.26)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      cctx.fillStyle = grad;
      cctx.fillRect(0, 0, 256, 256);
    }
    const cloudTex = new THREE.CanvasTexture(cloudCanvas);
    const cloudGeo = new THREE.PlaneGeometry(190, 95);
    const cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const clouds: THREE.Mesh[] = [];
    for (let i = 0; i < 22; i++) {
      const cm = new THREE.Mesh(cloudGeo, cloudMat);
      const angle = (i / 22) * Math.PI * 2 + (i % 3) * 0.2;
      const rad = 300 + (i % 5) * 115;
      cm.position.set(
        Math.cos(angle) * rad,
        155 + (i % 4) * 24,
        Math.sin(angle) * rad - 60
      );
      cm.rotation.x = Math.PI / 2.15;
      cm.rotation.z = angle;
      cm.scale.set(1 + (i % 3) * 0.5, 1 + (i % 2) * 0.4, 1);
      scene.add(cm);
      clouds.push(cm);
    }
    disposables.push(cloudTex, cloudGeo, cloudMat);

    // 3. PER-PIXEL SHADED ALPINE MOUNTAIN & VALLEY TERRAIN
    const TERRAIN_SIZE = 1350;
    const TERRAIN_SEG = 210;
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
      uSunDir: { value: new THREE.Vector3(0.5, 0.25, -0.8).normalize() },
      uSunColor: { value: new THREE.Color('#ffcf96') },
      uSkyAmbient: { value: new THREE.Color('#8ea8c8') },
      uGroundAmbient: { value: new THREE.Color('#2c3327') },
      uFogColor: { value: new THREE.Color('#cfa98e') },
      uFogDensity: { value: 0.0011 },
    };

    const terrainMat = new THREE.ShaderMaterial({
      uniforms: terrainUniforms,
      vertexShader: TERRAIN_VERTEX,
      fragmentShader: TERRAIN_FRAGMENT,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    scene.add(terrainMesh);
    disposables.push(terrainGeo, terrainMat);

    // 4. REALISTIC ANIMATED LAKE WATER BAY
    const waterGeo = new THREE.PlaneGeometry(1350, 1350, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    const waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.5, 0.25, -0.8).normalize() },
      uSunColor: { value: new THREE.Color('#ffd39b') },
      uSkyHorizon: { value: new THREE.Color('#dfa885') },
      uSkyZenith: { value: new THREE.Color('#3d628c') },
      uDeepColor: { value: new THREE.Color('#0c2836') },
      uShallowColor: { value: new THREE.Color('#1a4e5b') },
      uFogColor: { value: new THREE.Color('#cfa98e') },
      uFogDensity: { value: 0.0011 },
    };
    const waterMat = new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      transparent: true,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = -2.2;
    scene.add(waterMesh);
    disposables.push(waterGeo, waterMat);

    // 5. TUBULAR STEEL ROLLER COASTER RAILS, SPINE, RIBS & GROUNDED SUPPORTS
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

    const buildRailTubeGeometry = (
      centerPoints: THREE.Vector3[],
      radius: number,
      radialSegs = 7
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
          const theta = (j / radialSegs) * Math.PI * 2;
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
      return geo;
    };

    const RAIL_HALF_GAUGE = 0.58;
    const SPINE_OFFSET = -0.52;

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
      color: '#cfd6df',
      metalness: 0.85,
      roughness: 0.25,
      envMapIntensity: 0.8,
    });
    const crimsonSpineMat = new THREE.MeshStandardMaterial({
      color: '#a81c1c',
      metalness: 0.42,
      roughness: 0.38,
      envMapIntensity: 0.55,
    });
    const darkSteelSupportMat = new THREE.MeshStandardMaterial({
      color: '#252b36',
      metalness: 0.5,
      roughness: 0.46,
      envMapIntensity: 0.45,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#6e737b',
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.15,
    });
    disposables.push(brushedSteelMat, crimsonSpineMat, darkSteelSupportMat, concreteMat);

    const leftRailGeo = buildRailTubeGeometry(leftPts, 0.075, 7);
    const rightRailGeo = buildRailTubeGeometry(rightPts, 0.075, 7);
    const spineGeo = buildRailTubeGeometry(spinePts, 0.22, 8);
    disposables.push(leftRailGeo, rightRailGeo, spineGeo);

    const leftRailMesh = new THREE.Mesh(leftRailGeo, brushedSteelMat);
    const rightRailMesh = new THREE.Mesh(rightRailGeo, brushedSteelMat);
    const spineMesh = new THREE.Mesh(spineGeo, crimsonSpineMat);
    leftRailMesh.castShadow = true;
    rightRailMesh.castShadow = true;
    spineMesh.castShadow = true;
    scene.add(leftRailMesh, rightRailMesh, spineMesh);

    const TIE_COUNT = 520;
    const tieShape = new THREE.Shape();
    tieShape.moveTo(-RAIL_HALF_GAUGE, 0);
    tieShape.lineTo(RAIL_HALF_GAUGE, 0);
    tieShape.lineTo(0.18, SPINE_OFFSET);
    tieShape.lineTo(-0.18, SPINE_OFFSET);
    tieShape.closePath();

    const tieGeo = new THREE.ExtrudeGeometry(tieShape, {
      depth: 0.08,
      bevelEnabled: false,
    });
    tieGeo.translate(0, 0, -0.04);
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

    // Grounded Tubular Steel Columns + Concrete Footers
    const supportCandidates: Array<{ top: THREE.Vector3; groundY: number }> = [];
    const SUP_STEPS = 78;
    for (let i = 0; i < SUP_STEPS; i++) {
      const u = i / SUP_STEPS;
      const f = getInterpolatedFrame(u);
      if (u > 0.31 && u < 0.41 && f.up.y < 0.1) continue;

      const top = f.pos.clone().addScaledVector(f.up, SPINE_OFFSET - 0.12);
      const groundY = Math.max(getClearedTerrainHeight(top.x, top.z), -5.5);
      if (top.y - groundY > 1.2) {
        supportCandidates.push({ top, groundY });
      }
    }

    const colGeo = new THREE.CylinderGeometry(0.22, 0.3, 1, 10);
    const footerGeo = new THREE.CylinderGeometry(0.62, 0.78, 1.4, 10);
    const colInst = new THREE.InstancedMesh(
      colGeo,
      darkSteelSupportMat,
      supportCandidates.length
    );
    const footerInst = new THREE.InstancedMesh(
      footerGeo,
      concreteMat,
      supportCandidates.length
    );
    colInst.castShadow = true;
    scene.add(colInst, footerInst);
    disposables.push(colGeo, footerGeo);

    supportCandidates.forEach((sc, idx) => {
      const h = sc.top.y - sc.groundY;
      dummy.position.set(sc.top.x, sc.groundY + h * 0.5, sc.top.z);
      dummy.quaternion.identity();
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      colInst.setMatrixAt(idx, dummy.matrix);

      const footY = Math.max(sc.groundY, -2.0);
      dummy.position.set(sc.top.x, footY + 0.3, sc.top.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      footerInst.setMatrixAt(idx, dummy.matrix);
    });
    colInst.instanceMatrix.needsUpdate = true;
    footerInst.instanceMatrix.needsUpdate = true;

    // Boarding Station Platform & Steel Canopy
    const stationGroup = new THREE.Group();
    const deckGeo = new THREE.BoxGeometry(10.5, 1.2, 34);
    const deckMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.88,
      envMapIntensity: 0.2,
    });
    const leftDeck = new THREE.Mesh(deckGeo, deckMat);
    leftDeck.position.set(-4.2, 6.1, 26);
    const rightDeck = new THREE.Mesh(deckGeo, deckMat);
    rightDeck.position.set(4.2, 6.1, 26);

    const roofGeo = new THREE.BoxGeometry(15.5, 0.45, 32);
    const roofMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.35,
      roughness: 0.55,
      envMapIntensity: 0.3,
    });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, 12.7, 26);
    roof.castShadow = true;
    stationGroup.add(leftDeck, rightDeck, roof);

    const postGeo = new THREE.CylinderGeometry(0.18, 0.18, 6.4, 8);
    for (const px of [-6.4, 6.4]) {
      for (const pz of [12, 21, 30, 39]) {
        const pMesh = new THREE.Mesh(postGeo, darkSteelSupportMat);
        pMesh.position.set(px, 9.4, pz);
        stationGroup.add(pMesh);
      }
    }
    scene.add(stationGroup);
    disposables.push(deckGeo, deckMat, roofGeo, roofMat, postGeo);

    // 6. 1,800 MULTI-TIERED REALISTIC EVERGREEN PINE TREES (Zero track clipping & deep forest shading!)
    const MAX_TREES = 1800;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.3, 2.4, 6);
    trunkGeo.translate(0, 1.2, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#3d2b1f',
      roughness: 0.96,
      envMapIntensity: 0.12,
    });

    // 3 stacked conifer tiers merged into one lush evergreen pine silhouette
    const tier1 = new THREE.ConeGeometry(2.05, 3.3, 7);
    tier1.translate(0, 3.4, 0);
    const tier2 = new THREE.ConeGeometry(1.62, 3.0, 7);
    tier2.translate(0, 5.2, 0);
    const tier3 = new THREE.ConeGeometry(1.1, 2.6, 7);
    tier3.translate(0, 6.8, 0);
    const foliageGeo = mergeGeometries([tier1, tier2, tier3]);
    tier1.dispose();
    tier2.dispose();
    tier3.dispose();

    const foliageMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.14, // Keep sky IBL subtle so trees stay deep rich evergreen!
    });

    const treeCoords: Array<{ x: number; y: number; z: number; s: number; rot: number; shade: number }> = [];
    let attempts = 0;
    while (treeCoords.length < MAX_TREES && attempts < 10000) {
      attempts++;
      const tx = (hash2(attempts, 1.3) - 0.5) * 720;
      const tz = (hash2(attempts, 7.9) - 0.5) * 720 - 40;
      const ty = getClearedTerrainHeight(tx, tz);

      // Keep trees above sandy beach (+1.4m) and below rocky alpine timberline (64m)
      if (ty < 1.4 || ty > 64) continue;
      if (Math.hypot(tx, tz - 25) < 25) continue;

      // Strict 16m horizontal safety clearance around ALL coaster track segments!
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
        y: ty,
        z: tz,
        s: 0.78 + hash2(attempts, 3.7) * 0.95,
        rot: hash2(attempts, 9.1) * Math.PI * 2,
        shade: 0.72 + hash2(attempts, 5.5) * 0.45,
      });
    }

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, treeCoords.length);
    foliageInst.castShadow = true;
    foliageInst.receiveShadow = true;
    scene.add(trunkInst, foliageInst);
    disposables.push(trunkGeo, trunkMat, foliageGeo, foliageMat);

    const pineTint = new THREE.Color();
    treeCoords.forEach((tc, i) => {
      dummy.position.set(tc.x, tc.y, tc.z);
      dummy.rotation.set(0, tc.rot, 0);
      dummy.scale.setScalar(tc.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      foliageInst.setMatrixAt(i, dummy.matrix);

      // Deep realistic alpine spruce / pine green
      pineTint.setRGB(0.085 * tc.shade, 0.19 * tc.shade, 0.08 * tc.shade);
      foliageInst.setColorAt(i, pineTint);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    foliageInst.instanceMatrix.needsUpdate = true;
    if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;

    // 7. LOW-PROFILE FRONT-ROW COASTER BUMPER & LAP BAR (sits cleanly in bottom ~12% of view!)
    const carGroup = new THREE.Group();
    scene.add(carGroup);

    const carPaintMat = new THREE.MeshPhysicalMaterial({
      color: '#1e2430',
      metalness: 0.65,
      roughness: 0.26,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.85,
    });
    const carTrimMat = new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      metalness: 0.48,
      roughness: 0.32,
      envMapIntensity: 0.7,
    });
    const restraintMat = new THREE.MeshStandardMaterial({
      color: '#0f131a',
      roughness: 0.6,
      metalness: 0.25,
      envMapIntensity: 0.4,
    });

    // Tapered aerodynamic front coaster nose cone pointing forward along -Z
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
    carGroup.visible = false;
    disposables.push(
      carPaintMat,
      carTrimMat,
      restraintMat,
      hoodGeo,
      noseStripeGeo,
      grabBarGeo
    );

    // 8. TIME-OF-DAY ATMOSPHERE & REAL SKY PMREM IBL
    let currentEnvRT: THREE.WebGLRenderTarget | null = null;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const applyTimeOfDay = (tod: TimeOfDay) => {
      const skyUniforms = sky.material.uniforms;
      if (tod === 'sunset') {
        skyUniforms['turbidity'].value = 7.2;
        skyUniforms['rayleigh'].value = 2.5;
        skyUniforms['mieCoefficient'].value = 0.0055;
        skyUniforms['mieDirectionalG'].value = 0.82;

        const phi = THREE.MathUtils.degToRad(90 - 8.5);
        const theta = THREE.MathUtils.degToRad(198);
        sunDir.setFromSphericalCoords(1, phi, theta);

        sunLight.color.set('#ffcf96');
        sunLight.intensity = 1.75;
        hemiLight.color.set('#c9a892');
        hemiLight.groundColor.set('#2b3327');
        hemiLight.intensity = 0.45;

        fog.color.set('#cfa98e');
        fog.density = 0.0011;
        renderer.toneMappingExposure = 0.72;

        terrainUniforms.uSunColor.value.set('#ffc98a');
        terrainUniforms.uSkyAmbient.value.set('#8493ad');
        terrainUniforms.uGroundAmbient.value.set('#282622');
        terrainUniforms.uFogColor.value.set('#cfa98e');
        terrainUniforms.uFogDensity.value = 0.0011;

        waterUniforms.uSunColor.value.set('#ffc988');
        waterUniforms.uSkyHorizon.value.set('#dfa885');
        waterUniforms.uSkyZenith.value.set('#3d628c');
        waterUniforms.uFogColor.value.set('#cfa98e');
        waterUniforms.uFogDensity.value = 0.0011;
        cloudMat.color.set('#ffdcc2');
      } else {
        skyUniforms['turbidity'].value = 3.0;
        skyUniforms['rayleigh'].value = 1.25;
        skyUniforms['mieCoefficient'].value = 0.0035;
        skyUniforms['mieDirectionalG'].value = 0.76;

        const phi = THREE.MathUtils.degToRad(90 - 44);
        const theta = THREE.MathUtils.degToRad(165);
        sunDir.setFromSphericalCoords(1, phi, theta);

        sunLight.color.set('#fffaf0');
        sunLight.intensity = 1.95;
        hemiLight.color.set('#9ec5eb');
        hemiLight.groundColor.set('#2f3b2a');
        hemiLight.intensity = 0.48;

        fog.color.set('#b8d2eb');
        fog.density = 0.00085;
        renderer.toneMappingExposure = 0.76;

        terrainUniforms.uSunColor.value.set('#fff8eb');
        terrainUniforms.uSkyAmbient.value.set('#7fa4c9');
        terrainUniforms.uGroundAmbient.value.set('#252e22');
        terrainUniforms.uFogColor.value.set('#b8d2eb');
        terrainUniforms.uFogDensity.value = 0.00085;

        waterUniforms.uSunColor.value.set('#ffffff');
        waterUniforms.uSkyHorizon.value.set('#b8d4ed');
        waterUniforms.uSkyZenith.value.set('#265f9c');
        waterUniforms.uFogColor.value.set('#b8d2eb');
        waterUniforms.uFogDensity.value = 0.00085;
        cloudMat.color.set('#ffffff');
      }

      skyUniforms['sunPosition'].value.copy(sunDir);
      sunLight.position.copy(sunDir).multiplyScalar(260);
      terrainUniforms.uSunDir.value.copy(sunDir);
      waterUniforms.uSunDir.value.copy(sunDir);

      const envScene = new THREE.Scene();
      const skyClone = new Sky();
      skyClone.scale.setScalar(100);
      skyClone.material.uniforms['turbidity'].value = skyUniforms['turbidity'].value;
      skyClone.material.uniforms['rayleigh'].value = skyUniforms['rayleigh'].value;
      skyClone.material.uniforms['mieCoefficient'].value = skyUniforms['mieCoefficient'].value;
      skyClone.material.uniforms['mieDirectionalG'].value = skyUniforms['mieDirectionalG'].value;
      skyClone.material.uniforms['sunPosition'].value.copy(sunDir);
      envScene.add(skyClone);

      const nextRT = pmrem.fromScene(envScene, 0.03);
      currentEnvRT?.dispose();
      currentEnvRT = nextRT;
      scene.environment = nextRT.texture;

      skyClone.geometry.dispose();
      skyClone.material.dispose();
    };

    applyTimeOfDay('sunset');

    // 9. SCROLL & REALISTIC COASTER PHYSICS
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

      waterUniforms.uTime.value = elapsed;

      for (let i = 0; i < clouds.length; i++) {
        clouds[i].position.x += dt * 0.65;
        if (clouds[i].position.x > 650) clouds[i].position.x = -650;
      }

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

      // Elevated unobstructed rider eye level (1.38m above rail centerline) looking slightly forward-down along rails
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
      cancelAnimationFrame(rafId);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);

      currentEnvRT?.dispose();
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
    const next: TimeOfDay = timeOfDay === 'sunset' ? 'day' : 'sunset';
    setTimeOfDay(next);
    soundEngine.playHover();
    engineControlsRef.current?.applyTimeOfDay(next);
  };

  return (
    <section
      className="relative h-full w-full overflow-hidden select-none"
      onMouseEnter={() => setCursorState({ label: 'RIDE', active: false, accent: '#38bdf8' })}
    >
      {/* Photorealistic Sky, Per-Pixel Terrain, Lake & Steel Coaster WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 z-0" />

      {/* Top-Left Coaster Telemetry & Current Track Section Card (High-contrast dark glass) */}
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

        {/* Live Speed / G-Force / Altitude Gauges */}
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
          onMouseEnter={() => setCursorState({ label: 'SKY', active: true, accent: '#f59e0b' })}
          onMouseLeave={() => setCursorState({ label: 'RIDE', active: false })}
          className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/15 bg-[#060913]/85 px-3.5 py-2 font-mono text-[11px] tracking-wider text-slate-100 backdrop-blur-md transition hover:border-white/35"
        >
          {timeOfDay === 'sunset' ? (
            <>
              <Sunset className="h-3.5 w-3.5 text-amber-300" />
              <span>GOLDEN SUNSET</span>
            </>
          ) : (
            <>
              <Sun className="h-3.5 w-3.5 text-sky-300" />
              <span>ALPINE DAY</span>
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
