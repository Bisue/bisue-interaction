import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import { Zap, Tornado, Magnet, ShieldAlert, Palette } from 'lucide-react';
import { CursorState } from '../types';
import { createLuxuryPostStack } from '../utils/studioEnv';
import { soundEngine } from '../utils/sound';

interface NebulaUniverseProps {
  setCursorState: React.Dispatch<React.SetStateAction<CursorState>>;
}

type FormationId = 0 | 1 | 2 | 3 | 4;
type ForceMode = 'vortex' | 'repulse' | 'attract';

const FORMATIONS: Array<{ id: FormationId; name: string; kor: string }> = [
  { id: 0, name: 'SINGULARITY', kor: '퀀텀 구체' },
  { id: 1, name: 'BISUE TYPO', kor: '입체 타이포' },
  { id: 2, name: 'SPIRAL GALAXY', kor: '나선 은하' },
  { id: 3, name: 'TORUS KNOT', kor: '토러스 매듭' },
  { id: 4, name: 'FLUID TERRAIN', kor: '유체 파동해' },
];

const PALETTES = [
  { name: 'IRIDESCENT', a: '#4cf2ff', b: '#a855f7', c: '#f43f8e' },
  { name: 'SUPERNOVA', a: '#fef08a', b: '#fb7185', c: '#7c3aed' },
  { name: 'CYBER FLUX', a: '#22d3ee', b: '#3b82f6', c: '#e879f9' },
  { name: 'AURORA', a: '#34d399', b: '#22d3ee', c: '#a78bfa' },
];

// Fullscreen Domain-Warped Fluid Nebula Background Shader
const FLUID_BG_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const FLUID_BG_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uShock;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  uniform vec2 uResolution;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    vec2 p = (vUv - 0.5) * aspect * 2.4;
    vec2 m = uMouse * aspect * 1.2;

    float dMouse = length(p - m);
    vec2 swirl = vec2(-(p.y - m.y), p.x - m.x) * exp(-dMouse * 1.8) * (0.45 + uShock * 0.9);
    p += swirl;

    vec2 q = vec2(
      fbm(p + vec2(0.0, 0.0) + uTime * 0.07),
      fbm(p + vec2(5.2, 1.3) - uTime * 0.06)
    );

    vec2 r = vec2(
      fbm(p + 3.2 * q + vec2(1.7, 9.2) + uTime * 0.09),
      fbm(p + 3.2 * q + vec2(8.3, 2.8) - uTime * 0.08)
    );

    float f = fbm(p + 3.4 * r);

    vec3 col = vec3(0.012, 0.015, 0.035);
    col = mix(col, uColorA * 0.22, clamp(f * f * 2.2, 0.0, 1.0));
    col = mix(col, uColorB * 0.26, clamp(length(q) * 0.85, 0.0, 1.0));
    col = mix(col, uColorC * 0.28, clamp(r.x * r.y * 1.9, 0.0, 1.0));

    // Shockwave fluid ring
    float ring = exp(-abs(dMouse - uShock * 2.8) * 9.0) * smoothstep(0.02, 0.25, uShock) * (1.0 - uShock * 0.65);
    col += mix(uColorA, uColorC, 0.5) * ring * 0.55;

    gl_FragColor = vec4(col, 1.0);
  }
`;

// 32,000 Custom GLSL Morphing Particles Shader
const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aTarget;
  attribute float aSeed;
  attribute float aScale;

  uniform float uTime;
  uniform float uMorph;
  uniform float uFormationId;
  uniform vec3 uPointer3D;
  uniform float uForceMode; // 0 = vortex, 1 = repulse, 2 = attract
  uniform float uHoldCharge;
  uniform float uShockRadius;
  uniform float uShockStrength;
  uniform float uPixelRatio;

  varying float vEnergy;
  varying float vSeed;

  // 3D pseudo curl displacement
  vec3 curlOffset(vec3 p, float t) {
    float x = sin(p.y * 0.75 + t) + cos(p.z * 0.65 - t * 0.8);
    float y = sin(p.z * 0.75 + t * 0.9) + cos(p.x * 0.65 + t);
    float z = sin(p.x * 0.75 - t * 0.7) + cos(p.y * 0.65 + t * 1.1);
    return vec3(x, y, z);
  }

  void main() {
    vSeed = aSeed;

    // Stagger morph per particle seed for organic wave transition
    float localMorph = smoothstep(0.0, 1.0, clamp((uMorph * 1.28) - aSeed * 0.28, 0.0, 1.0));
    vec3 pos = mix(position, aTarget, localMorph);

    // Mid-transition curl turbulence burst
    float transitionArc = sin(localMorph * 3.14159265);
    pos += curlOffset(pos * 0.6, uTime * 1.6 + aSeed * 6.28) * transitionArc * 1.45;

    // Ambient living fluid motion
    pos += curlOffset(pos * 0.42, uTime * 0.65 + aSeed * 3.1) * 0.14;

    // Extra wave motion when in FLUID TERRAIN mode (id == 4)
    if (uFormationId > 3.5 && localMorph > 0.5) {
      float wave = sin(pos.x * 0.85 + uTime * 2.1) * cos(pos.z * 0.85 - uTime * 1.6) * 0.65;
      pos.y += wave * localMorph;
    }

    // 3D Interactive Pointer Force Field
    vec3 toParticle = pos - uPointer3D;
    float dist = length(toParticle) + 0.001;
    vec3 dir = toParticle / dist;
    float radius = 3.4 + uHoldCharge * 2.6;
    float influence = exp(- (dist * dist) / (radius * radius * 0.45));

    float energy = transitionArc * 0.65;

    if (uHoldCharge > 0.02) {
      // Black hole singularity charge when holding mouse down
      vec3 tangent = normalize(cross(vec3(0.0, 0.0, 1.0), dir) + vec3(0.001));
      pos -= dir * influence * uHoldCharge * 2.4;
      pos += tangent * influence * uHoldCharge * 1.9;
      energy += influence * uHoldCharge * 1.6;
    } else if (uForceMode < 0.5) {
      // VORTEX swirl
      vec3 tangent = normalize(cross(vec3(0.0, 0.25, 1.0), dir) + vec3(0.001));
      pos += tangent * influence * 1.45 + dir * influence * 0.35;
      energy += influence * 1.1;
    } else if (uForceMode < 1.5) {
      // REPULSE shield
      pos += dir * influence * 2.15;
      energy += influence * 1.3;
    } else {
      // ATTRACT gravity well
      vec3 tangent = normalize(cross(vec3(0.0, 1.0, 0.2), dir) + vec3(0.001));
      pos -= dir * influence * 1.35;
      pos += tangent * influence * 0.65;
      energy += influence * 1.15;
    }

    // Supernova Expanding Spherical Shockwave
    if (uShockStrength > 0.01) {
      float ringDist = abs(dist - uShockRadius);
      float shockBand = exp(-ringDist * 1.6) * uShockStrength;
      pos += dir * shockBand * 2.8;
      energy += shockBand * 1.8;
    }

    vEnergy = clamp(energy, 0.0, 1.6);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float pSize = (13.0 * aScale + vEnergy * 9.0) * uPixelRatio;
    gl_PointSize = clamp(pSize / max(-mvPosition.z, 0.5), 1.0, 20.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;

  varying float vEnergy;
  varying float vSeed;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float core = smoothstep(0.5, 0.04, d);
    float hotCenter = pow(max(0.0, 1.0 - d * 2.1), 3.0);

    vec3 baseCol = mix(uColorA, uColorB, vSeed);
    baseCol = mix(baseCol, uColorC, clamp(vEnergy * 0.65, 0.0, 1.0));
    baseCol += vec3(1.0) * hotCenter * (0.16 + vEnergy * 0.22);

    float alpha = core * (0.44 + min(vEnergy, 1.0) * 0.24);
    gl_FragColor = vec4(baseCol, alpha);
  }
`;

/**
 * Rasterizes "BISUE" on an offscreen 2D canvas to sample thousands of 3D volumetric text particle coordinates
 */
function sampleTextFormation(count: number): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 220;
  const ctx = canvas.getContext('2d');
  const out = new Float32Array(count * 3);

  const validPixels: Array<[number, number]> = [];
  if (ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 148px "Syne", "Arial Black", sans-serif';
    ctx.fillText('BISUE', canvas.width / 2, canvas.height / 2 + 4);

    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let y = 0; y < canvas.height; y += 2) {
      for (let x = 0; x < canvas.width; x += 2) {
        const idx = (y * canvas.width + x) * 4;
        if (img[idx] > 128) {
          validPixels.push([x, y]);
        }
      }
    }
  }

  const textQuota = Math.floor(count * 0.78);
  for (let i = 0; i < count; i++) {
    if (i < textQuota && validPixels.length > 0) {
      const [px, py] = validPixels[Math.floor(Math.random() * validPixels.length)];
      const nx = ((px / canvas.width) - 0.5) * 9.2;
      const ny = (0.5 - (py / canvas.height)) * 2.95;
      const nz = (Math.random() - 0.5) * 0.85;
      out[i * 3] = nx + (Math.random() - 0.5) * 0.05;
      out[i * 3 + 1] = ny + (Math.random() - 0.5) * 0.05;
      out[i * 3 + 2] = nz;
    } else {
      // Surrounding holographic orbital halo ring
      const angle = Math.random() * Math.PI * 2;
      const rx = 5.35 + (Math.random() - 0.5) * 0.8;
      const ry = 2.35 + (Math.random() - 0.5) * 0.7;
      out[i * 3] = Math.cos(angle) * rx;
      out[i * 3 + 1] = Math.sin(angle) * ry;
      out[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
    }
  }
  return out;
}

function buildAllFormations(count: number): Float32Array[] {
  // 0: Quantum Sphere + Orbital Rings
  const sphere = new Float32Array(count * 3);
  const sphereCoreCount = Math.floor(count * 0.65);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    if (i < sphereCoreCount) {
      const y = 1 - (i / (sphereCoreCount - 1)) * 2;
      const radius = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      const r = 3.0 + (Math.random() - 0.5) * 0.26;
      sphere[i * 3] = Math.cos(theta) * radius * r;
      sphere[i * 3 + 1] = y * r;
      sphere[i * 3 + 2] = Math.sin(theta) * radius * r;
    } else {
      const ringIdx = i % 2;
      const a = Math.random() * Math.PI * 2;
      const r = (ringIdx === 0 ? 4.5 : 5.4) + (Math.random() - 0.5) * 0.45;
      let x = Math.cos(a) * r;
      let y = (Math.random() - 0.5) * 0.16;
      let z = Math.sin(a) * r;
      const tilt = ringIdx === 0 ? 0.48 : -0.62;
      const cy = y * Math.cos(tilt) - z * Math.sin(tilt);
      const cz = y * Math.sin(tilt) + z * Math.cos(tilt);
      sphere[i * 3] = x;
      sphere[i * 3 + 1] = cy;
      sphere[i * 3 + 2] = cz;
    }
  }

  // 1: Volumetric "BISUE" Typography
  const typo = sampleTextFormation(count);

  // 2: 4-Arm Logarithmic Spiral Galaxy
  const galaxy = new Float32Array(count * 3);
  const arms = 4;
  for (let i = 0; i < count; i++) {
    const r = Math.pow(Math.random(), 0.72) * 6.4;
    const spinAngle = r * 1.15;
    const branchAngle = ((i % arms) / arms) * Math.PI * 2;
    const spread = (0.18 + r * 0.08);
    const rx = (Math.random() - 0.5) * spread * 2.2;
    const ry = (Math.random() - 0.5) * (0.55 / (1 + r * 0.45));
    const rz = (Math.random() - 0.5) * spread * 2.2;

    const x = Math.cos(branchAngle + spinAngle) * r + rx;
    const y = ry;
    const z = Math.sin(branchAngle + spinAngle) * r + rz;

    // Tilt galaxy toward viewer
    const tilt = 0.56;
    galaxy[i * 3] = x;
    galaxy[i * 3 + 1] = y * Math.cos(tilt) - z * Math.sin(tilt);
    galaxy[i * 3 + 2] = y * Math.sin(tilt) + z * Math.cos(tilt);
  }

  // 3: 3D (3, 7) Torus Knot
  const knot = new Float32Array(count * 3);
  const p = 3;
  const q = 7;
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const R = 2.65;
    const r = 1.15;
    const cosQ = Math.cos(q * t);
    const sinQ = Math.sin(q * t);
    const cx = (R + r * cosQ) * Math.cos(p * t);
    const cy = (R + r * cosQ) * Math.sin(p * t);
    const cz = r * sinQ * 1.35;

    // Volumetric tube scatter
    const tubeAngle = Math.random() * Math.PI * 2;
    const tubeRad = Math.random() * 0.46;
    knot[i * 3] = cx + Math.cos(tubeAngle) * tubeRad;
    knot[i * 3 + 1] = cy + Math.sin(tubeAngle) * tubeRad;
    knot[i * 3 + 2] = cz + (Math.random() - 0.5) * 0.46;
  }

  // 4: Cyber Topographic Fluid Sea
  const terrain = new Float32Array(count * 3);
  const side = Math.ceil(Math.sqrt(count));
  for (let i = 0; i < count; i++) {
    const gx = (i % side) / side - 0.5;
    const gz = Math.floor(i / side) / side - 0.5;
    const x = gx * 14.5 + (Math.random() - 0.5) * 0.12;
    const z = gz * 11.5 + (Math.random() - 0.5) * 0.12;
    const y = Math.sin(x * 0.8) * Math.cos(z * 0.8) * 0.9 - 0.6;
    terrain[i * 3] = x;
    terrain[i * 3 + 1] = y;
    terrain[i * 3 + 2] = z;
  }

  return [sphere, typo, galaxy, knot, terrain];
}

export const NebulaUniverse: React.FC<NebulaUniverseProps> = ({ setCursorState }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [activeFormation, setActiveFormation] = useState<FormationId>(0);
  const [forceMode, setForceMode] = useState<ForceMode>('vortex');
  const [paletteIdx, setPaletteIdx] = useState<number>(0);

  const engineRef = useRef<{
    morphTo: (nextId: FormationId) => void;
    setForce: (mode: ForceMode) => void;
    setPalette: (idx: number) => void;
    triggerShockwave: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const PARTICLE_COUNT = 32000;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      50,
      window.innerWidth / window.innerHeight,
      0.1,
      150
    );
    const getResponsiveCamZ = () => {
      const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
      return aspect < 1.25 ? THREE.MathUtils.clamp(11.2 / Math.max(aspect * 0.88, 0.55), 11.2, 17.5) : 11.2;
    };
    camera.position.set(0, 0.6, getResponsiveCamZ());

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);

    const post = createLuxuryPostStack(renderer, scene, camera, {
      bloomStrength: 0.36,
      bloomRadius: 0.45,
      bloomThreshold: 0.55,
      aberration: 0.0016,
    });

    // 1. Background Domain-Warped Fluid Shader Quad
    const bgGeo = new THREE.PlaneGeometry(2, 2);
    const bgUniforms = {
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uShock: { value: 0 },
      uColorA: { value: new THREE.Color(PALETTES[0].a) },
      uColorB: { value: new THREE.Color(PALETTES[0].b) },
      uColorC: { value: new THREE.Color(PALETTES[0].c) },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    };
    const bgMat = new THREE.ShaderMaterial({
      uniforms: bgUniforms,
      vertexShader: FLUID_BG_VERTEX,
      fragmentShader: FLUID_BG_FRAGMENT,
      depthWrite: false,
      depthTest: false,
    });
    const bgMesh = new THREE.Mesh(bgGeo, bgMat);
    bgMesh.frustumCulled = false;
    bgMesh.renderOrder = -10;
    scene.add(bgMesh);

    // 2. 32,000 Morphing GLSL Particles
    const formations = buildAllFormations(PARTICLE_COUNT);
    const geo = new THREE.BufferGeometry();

    const currentPositions = new Float32Array(formations[0]);
    const targetPositions = new Float32Array(formations[0]);
    const seeds = new Float32Array(PARTICLE_COUNT);
    const scales = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      seeds[i] = Math.random();
      scales[i] = 0.55 + Math.random() * 1.15;
    }

    const posAttr = new THREE.BufferAttribute(currentPositions, 3);
    const targetAttr = new THREE.BufferAttribute(targetPositions, 3);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('aTarget', targetAttr);
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

    const particleUniforms = {
      uTime: { value: 0 },
      uMorph: { value: 1 },
      uFormationId: { value: 0 },
      uPointer3D: { value: new THREE.Vector3(0, 0, 0) },
      uForceMode: { value: 0 },
      uHoldCharge: { value: 0 },
      uShockRadius: { value: 0 },
      uShockStrength: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uColorA: { value: new THREE.Color(PALETTES[0].a) },
      uColorB: { value: new THREE.Color(PALETTES[0].b) },
      uColorC: { value: new THREE.Color(PALETTES[0].c) },
    };

    const particleMat = new THREE.ShaderMaterial({
      uniforms: particleUniforms,
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const particlePoints = new THREE.Points(geo, particleMat);
    scene.add(particlePoints);

    // Morph Controller
    let currentFormationIdx: FormationId = 0;
    let morphTween: gsap.core.Tween | null = null;

    const morphTo = (nextId: FormationId) => {
      if (nextId === currentFormationIdx && particleUniforms.uMorph.value >= 0.99) return;
      soundEngine.playMorph(nextId);

      // Bake current interpolated state into position attribute so mid-flight morphs are seamless
      const m = particleUniforms.uMorph.value;
      const posArr = posAttr.array as Float32Array;
      const tgtArr = targetAttr.array as Float32Array;
      for (let i = 0; i < posArr.length; i++) {
        posArr[i] = posArr[i] + (tgtArr[i] - posArr[i]) * m;
      }
      posAttr.needsUpdate = true;

      targetAttr.set(formations[nextId]);
      targetAttr.needsUpdate = true;

      currentFormationIdx = nextId;
      particleUniforms.uFormationId.value = nextId;
      particleUniforms.uMorph.value = 0;

      morphTween?.kill();
      morphTween = gsap.to(particleUniforms.uMorph, {
        value: 1,
        duration: 1.85,
        ease: 'power3.inOut',
      });
    };

    const triggerShockwave = () => {
      soundEngine.playShockwave();
      particleUniforms.uShockRadius.value = 0.1;
      particleUniforms.uShockStrength.value = 1.0;
      bgUniforms.uShock.value = 0.05;

      gsap.to(particleUniforms.uShockRadius, {
        value: 11.0,
        duration: 1.25,
        ease: 'power2.out',
      });
      gsap.to(particleUniforms.uShockStrength, {
        value: 0,
        duration: 1.25,
        ease: 'power2.out',
      });
      gsap.fromTo(
        bgUniforms.uShock,
        { value: 0.05 },
        { value: 1.0, duration: 1.15, ease: 'power2.out', onComplete: () => { bgUniforms.uShock.value = 0; } }
      );
    };

    let targetPalette = PALETTES[0];
    const setPalette = (idx: number) => {
      targetPalette = PALETTES[idx] || PALETTES[0];
      soundEngine.playHover();
    };

    const setForce = (mode: ForceMode) => {
      particleUniforms.uForceMode.value = mode === 'vortex' ? 0 : mode === 'repulse' ? 1 : 2;
      soundEngine.playHover();
    };

    engineRef.current = { morphTo, setForce, setPalette, triggerShockwave };

    // Pointer 3D Projection & Camera Orbit Drag
    const raycaster = new THREE.Raycaster();
    const interactionPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const ndc = new THREE.Vector2(0, 0);
    const hitPoint = new THREE.Vector3(0, 0, 0);

    let isPointerDown = false;
    let pointerDownTime = 0;

    const onPointerMove = (e: PointerEvent) => {
      ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
      ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;

      raycaster.setFromCamera(ndc, camera);
      raycaster.ray.intersectPlane(interactionPlane, hitPoint);
    };

    const onPointerDown = (e: PointerEvent) => {
      // Ignore clicks on UI buttons or open guide modal
      if (document.querySelector('[role="dialog"]')) return;
      if ((e.target as HTMLElement)?.closest('button, nav, header')) return;
      isPointerDown = true;
      pointerDownTime = performance.now();
    };

    const onPointerUp = () => {
      if (!isPointerDown) return;
      isPointerDown = false;
      const heldMs = performance.now() - pointerDownTime;
      if (heldMs > 160 || particleUniforms.uHoldCharge.value > 0.2) {
        triggerShockwave();
      } else {
        triggerShockwave();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (['q', 'w', 'e', 'r', 't'].includes(e.key.toLowerCase())) {
        const map: Record<string, FormationId> = { q: 0, w: 1, e: 2, r: 3, t: 4 };
        const id = map[e.key.toLowerCase()];
        setActiveFormation(id);
        morphTo(id);
      } else if (e.code === 'Space') {
        e.preventDefault();
        triggerShockwave();
      }
    };

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.position.z = getResponsiveCamZ();
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      post.resize(window.innerWidth, window.innerHeight);
      bgUniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);

    const colA = new THREE.Color();
    const colB = new THREE.Color();
    const colC = new THREE.Color();

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      const elapsed = clock.getElapsedTime();

      particleUniforms.uTime.value = elapsed;
      bgUniforms.uTime.value = elapsed;

      bgUniforms.uMouse.value.lerp(ndc, 0.08);
      particleUniforms.uPointer3D.value.lerp(hitPoint, 0.14);

      const targetCharge = isPointerDown ? 1.0 : 0.0;
      particleUniforms.uHoldCharge.value = THREE.MathUtils.lerp(
        particleUniforms.uHoldCharge.value,
        targetCharge,
        isPointerDown ? 0.06 : 0.14
      );

      // Smooth palette transitions
      colA.set(targetPalette.a);
      colB.set(targetPalette.b);
      colC.set(targetPalette.c);
      particleUniforms.uColorA.value.lerp(colA, 0.06);
      particleUniforms.uColorB.value.lerp(colB, 0.06);
      particleUniforms.uColorC.value.lerp(colC, 0.06);
      bgUniforms.uColorA.value.copy(particleUniforms.uColorA.value);
      bgUniforms.uColorB.value.copy(particleUniforms.uColorB.value);
      bgUniforms.uColorC.value.copy(particleUniforms.uColorC.value);

      // Gentle orbital rotation (paused slightly on BISUE typography so letters stay crisp & readable)
      if (currentFormationIdx === 1) {
        particlePoints.rotation.y = THREE.MathUtils.lerp(
          particlePoints.rotation.y,
          ndc.x * 0.28,
          0.06
        );
        particlePoints.rotation.x = THREE.MathUtils.lerp(
          particlePoints.rotation.x,
          -ndc.y * 0.18,
          0.06
        );
      } else {
        particlePoints.rotation.y += 0.0022;
        particlePoints.rotation.x = THREE.MathUtils.lerp(
          particlePoints.rotation.x,
          -ndc.y * 0.22,
          0.05
        );
      }

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, ndc.x * 1.1, 0.04);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 0.5 + ndc.y * 0.75, 0.04);
      camera.lookAt(0, 0, 0);

      post.bloomPass.strength = 0.35 + particleUniforms.uHoldCharge.value * 0.22 + particleUniforms.uShockStrength.value * 0.2;
      post.lensPass.uniforms.uAberration.value =
        0.0014 + particleUniforms.uHoldCharge.value * 0.0028 + particleUniforms.uShockStrength.value * 0.0024;

      post.composer.render();
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      morphTween?.kill();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);

      bgGeo.dispose();
      bgMat.dispose();
      geo.dispose();
      particleMat.dispose();
      post.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleSelectFormation = (id: FormationId) => {
    setActiveFormation(id);
    engineRef.current?.morphTo(id);
  };

  const handleSelectForce = (mode: ForceMode) => {
    setForceMode(mode);
    engineRef.current?.setForce(mode);
  };

  const handleCyclePalette = () => {
    const next = (paletteIdx + 1) % PALETTES.length;
    setPaletteIdx(next);
    engineRef.current?.setPalette(next);
  };

  return (
    <section
      className="relative h-full w-full overflow-hidden select-none"
      onMouseEnter={() => setCursorState({ label: 'FLUID', active: false, accent: '#38bdf8' })}
    >
      {/* WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 z-0" />

      {/* Top-Left Experiment Spec Overlay */}
      <div className="pointer-events-none absolute left-5 top-20 z-20 max-w-sm sm:left-8 sm:top-24">
        <div className="font-mono text-[10px] tracking-[0.26em] text-cyan-300/80">
          EXP 01 // 32,000 CUSTOM GLSL PARTICLES
        </div>
        <h1 className="mt-1 font-display text-2xl font-extrabold tracking-wide text-white sm:text-3xl">
          NEBULA UNIVERSE
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-slate-300/80">
          마우스를 움직여 유체 소용돌이를 일으키고, 화면을 <strong className="text-cyan-300">클릭·홀드 후 떼면</strong>{' '}
          블랙홀 응축과 초신성 충격파가 폭발합니다.
        </p>
      </div>

      {/* Bottom Interactive Control Dock */}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex flex-col items-center gap-2.5 px-4 sm:bottom-6">
        {/* Formation Morph Selector */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl glass-panel p-1.5 sm:rounded-full">
          {FORMATIONS.map((f) => {
            const active = activeFormation === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => handleSelectFormation(f.id)}
                onMouseEnter={() => setCursorState({ label: 'MORPH', active: true, accent: '#38bdf8' })}
                onMouseLeave={() => setCursorState({ label: '', active: false })}
                className={`rounded-xl px-3 py-1.5 text-left transition-all duration-300 sm:rounded-full sm:px-4 ${
                  active
                    ? 'bg-gradient-to-r from-cyan-400/25 via-indigo-400/25 to-fuchsia-400/25 text-white shadow-[0_0_20px_rgba(56,189,248,0.28)] border border-cyan-300/40'
                    : 'text-white/60 hover:bg-white/5 hover:text-white border border-transparent'
                }`}
              >
                <div className="font-mono text-[10px] font-bold tracking-wider">{f.name}</div>
                <div className="text-[10px] text-white/55">{f.kor}</div>
              </button>
            );
          })}
        </div>

        {/* Secondary Force Mode + Palette + Shockwave Toolbar */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
          <div className="flex items-center gap-1 rounded-full glass-pill p-1">
            <button
              type="button"
              onClick={() => handleSelectForce('vortex')}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[10px] tracking-wider transition ${
                forceMode === 'vortex' ? 'bg-white/15 text-cyan-200' : 'text-white/55 hover:text-white'
              }`}
            >
              <Tornado className="h-3 w-3" />
              <span>VORTEX</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectForce('repulse')}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[10px] tracking-wider transition ${
                forceMode === 'repulse' ? 'bg-white/15 text-rose-200' : 'text-white/55 hover:text-white'
              }`}
            >
              <ShieldAlert className="h-3 w-3" />
              <span>REPULSE</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectForce('attract')}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[10px] tracking-wider transition ${
                forceMode === 'attract' ? 'bg-white/15 text-violet-200' : 'text-white/55 hover:text-white'
              }`}
            >
              <Magnet className="h-3 w-3" />
              <span>GRAVITY</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCyclePalette}
            onMouseEnter={() => setCursorState({ label: 'COLOR', active: true, accent: '#c084fc' })}
            onMouseLeave={() => setCursorState({ label: '', active: false })}
            className="flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-1.5 font-mono text-[10px] tracking-wider text-white/80 transition hover:border-violet-400/50 hover:text-white"
          >
            <Palette className="h-3.5 w-3.5 text-violet-300" />
            <span>{PALETTES[paletteIdx].name}</span>
          </button>

          <button
            type="button"
            onClick={() => engineRef.current?.triggerShockwave()}
            onMouseEnter={() => setCursorState({ label: 'BLAST', active: true, accent: '#f43f8e' })}
            onMouseLeave={() => setCursorState({ label: '', active: false })}
            className="flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/15 px-3.5 py-1.5 font-mono text-[10px] font-bold tracking-wider text-rose-200 shadow-[0_0_18px_rgba(244,63,142,0.25)] transition hover:bg-rose-500/30 hover:text-white"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>SHOCKWAVE [SPACE]</span>
          </button>
        </div>
      </div>
    </section>
  );
};
