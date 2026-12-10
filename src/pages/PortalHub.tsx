import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowUpRight, Sparkles, Orbit, Atom, Gauge, MousePointerClick } from 'lucide-react';
import { CursorState, EXPERIMENTS, RouteId } from '../types';
import { createLuxuryPostStack } from '../utils/studioEnv';
import { soundEngine } from '../utils/sound';

interface PortalHubProps {
  onNavigate: (route: RouteId) => void;
  setCursorState: React.Dispatch<React.SetStateAction<CursorState>>;
}

const LIQUID_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uMorphMode;
  uniform float uSurge;
  uniform vec2 uMouse;

  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying float vDisplacement;
  varying vec3 vWorldPos;

  // Simplex-inspired 3D harmonic noise
  float gyroid(vec3 p) {
    return dot(sin(p), cos(p.yzx));
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * gyroid(p);
      p = p * 2.07 + vec3(1.7, 9.2, 3.4);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 pos = position;
    vec3 norm = normalize(normal);

    float freq = mix(2.1, 4.2, clamp(uMorphMode * 0.45, 0.0, 1.0));
    float speed = uTime * (0.85 + uSurge * 1.6);

    float n1 = fbm(pos * freq + vec3(speed * 0.6, -speed * 0.45, speed * 0.35));
    float facet = sin(pos.x * 8.0 + uTime * 2.0) * cos(pos.y * 8.0 - uTime * 1.8) * 0.16;
    float modeMix = smoothstep(1.5, 3.0, uMorphMode);

    float disp = mix(n1 * 0.38, facet + n1 * 0.24, modeMix);
    disp *= (1.0 + uSurge * 0.85);

    // Cursor magnetic pull
    vec3 cursorDir = normalize(vec3(uMouse.x * 2.2, uMouse.y * 1.8, 1.4));
    float pull = max(0.0, dot(norm, cursorDir));
    disp += pow(pull, 3.0) * (0.28 + uSurge * 0.35);

    vec3 displaced = pos + norm * disp;

    vDisplacement = disp;
    vNormal = normalize(normalMatrix * norm);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    vWorldPos = (modelMatrix * vec4(displaced, 1.0)).xyz;

    gl_Position = projectionMatrix * mvPos;
  }
`;

const LIQUID_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  uniform float uSurge;

  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying float vDisplacement;
  varying vec3 vWorldPos;

  // Cosine iridescent palette
  vec3 iridescence(float t) {
    vec3 a = vec3(0.52, 0.50, 0.58);
    vec3 b = vec3(0.48, 0.46, 0.50);
    vec3 c = vec3(1.0, 1.0, 1.0);
    vec3 d = vec3(0.00, 0.33, 0.67);
    return a + b * cos(6.28318 * (c * t + d));
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);
    float spec1 = pow(max(dot(reflect(-normalize(vec3(3.0, 4.0, 5.0)), N), V), 0.0), 36.0);
    float spec2 = pow(max(dot(reflect(-normalize(vec3(-4.0, -2.0, 3.0)), N), V), 0.0), 20.0);

    float band = vDisplacement * 2.4 + fresnel * 1.35 - uTime * 0.18;
    vec3 iri = iridescence(band);

    vec3 baseDark = vec3(0.025, 0.03, 0.065);
    vec3 accentGrad = mix(uColorA, uColorB, clamp(vDisplacement * 1.5 + 0.5, 0.0, 1.0));
    accentGrad = mix(accentGrad, uColorC, fresnel * 0.7);

    vec3 col = baseDark;
    col += accentGrad * (0.22 + vDisplacement * 0.42);
    col = mix(col, iri * 0.72, fresnel * 0.48);
    col += uColorA * spec1 * 0.35 + uColorC * spec2 * 0.22;
    col += accentGrad * uSurge * 0.18;

    gl_FragColor = vec4(col, 0.96);
  }
`;

export const PortalHub: React.FC<PortalHubProps> = ({ onNavigate, setCursorState }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number>(0);
  const hoveredIdxRef = useRef<number>(0);

  const showcaseCards = EXPERIMENTS.slice(1); // 01, 02, 03

  useEffect(() => {
    hoveredIdxRef.current = hoveredIdx;
  }, [hoveredIdx]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#04050a', 0.042);

    const camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / window.innerHeight,
      0.1,
      120
    );
    camera.position.set(0, 0.2, 8.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    container.appendChild(renderer.domElement);

    const post = createLuxuryPostStack(renderer, scene, camera, {
      bloomStrength: 0.32,
      bloomRadius: 0.48,
      bloomThreshold: 0.62,
      aberration: 0.0014,
    });

    // Central Iridescent Liquid Core
    const coreGeo = new THREE.IcosahedronGeometry(1.75, 64);
    const coreUniforms = {
      uTime: { value: 0 },
      uMorphMode: { value: 0 },
      uSurge: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uColorA: { value: new THREE.Color('#4cf2ff') },
      uColorB: { value: new THREE.Color('#9d5cff') },
      uColorC: { value: new THREE.Color('#f43f8e') },
    };

    const coreMat = new THREE.ShaderMaterial({
      uniforms: coreUniforms,
      vertexShader: LIQUID_VERTEX_SHADER,
      fragmentShader: LIQUID_FRAGMENT_SHADER,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(0, 0.35, 0);
    scene.add(coreMesh);

    // Gyroscopic Holographic Portal Rings
    const ringGroup = new THREE.Group();
    ringGroup.position.copy(coreMesh.position);
    scene.add(ringGroup);

    const ringConfigs = [
      { radius: 2.65, tube: 0.014, color: '#4cf2ff', rot: [0.5, 0.2, 0] },
      { radius: 3.15, tube: 0.011, color: '#a855f7', rot: [-0.4, 0.6, 0.3] },
      { radius: 3.68, tube: 0.009, color: '#f43f8e', rot: [0.9, -0.3, 0.5] },
    ];
    const rings: THREE.Mesh[] = [];
    const ringDisposables: Array<THREE.BufferGeometry | THREE.Material> = [];

    ringConfigs.forEach((rc) => {
      const rGeo = new THREE.TorusGeometry(rc.radius, rc.tube, 16, 160);
      const rMat = new THREE.MeshBasicMaterial({
        color: rc.color,
        transparent: true,
        opacity: 0.52,
      });
      const rMesh = new THREE.Mesh(rGeo, rMat);
      rMesh.rotation.set(rc.rot[0], rc.rot[1], rc.rot[2]);
      ringGroup.add(rMesh);
      rings.push(rMesh);
      ringDisposables.push(rGeo, rMat);
    });

    // Ambient Cosmic Dust Field
    const dustCount = 1600;
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(dustCount * 3);
    const dustCol = new Float32Array(dustCount * 3);
    const palette = [
      new THREE.Color('#4cf2ff'),
      new THREE.Color('#c084fc'),
      new THREE.Color('#fb7185'),
      new THREE.Color('#fef08a'),
    ];

    for (let i = 0; i < dustCount; i++) {
      const r = 3.2 + Math.random() * 14;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      dustPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      dustPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      dustPos[i * 3 + 2] = r * Math.cos(phi) - 2;

      const c = palette[i % palette.length];
      dustCol[i * 3] = c.r;
      dustCol[i * 3 + 1] = c.g;
      dustCol[i * 3 + 2] = c.b;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));

    const dustMat = new THREE.PointsMaterial({
      size: 0.034,
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Palette targets per hovered card (0 = default, 1 = nebula, 2 = odyssey, 3 = gravity, 4 = coaster)
    const palettes = [
      ['#4cf2ff', '#9d5cff', '#f43f8e'],
      ['#38bdf8', '#4cf2ff', '#818cf8'],
      ['#c084fc', '#f43f8e', '#4cf2ff'],
      ['#fb7185', '#fef08a', '#a855f7'],
      ['#34d399', '#38bdf8', '#818cf8'],
    ].map((arr) => arr.map((hex) => new THREE.Color(hex)));

    const mouseTarget = new THREE.Vector2(0, 0);
    let pointerDown = false;

    const onPointerMove = (e: PointerEvent) => {
      mouseTarget.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseTarget.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    const onPointerDown = () => {
      pointerDown = true;
    };
    const onPointerUp = () => {
      pointerDown = false;
    };
    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      post.resize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      coreUniforms.uTime.value = elapsed;
      coreUniforms.uMouse.value.lerp(mouseTarget, 0.08);

      const mode = hoveredIdxRef.current;
      coreUniforms.uMorphMode.value = THREE.MathUtils.lerp(
        coreUniforms.uMorphMode.value,
        mode,
        0.06
      );

      const targetSurge = pointerDown ? 1.0 : mode > 0 ? 0.28 : 0.0;
      coreUniforms.uSurge.value = THREE.MathUtils.lerp(
        coreUniforms.uSurge.value,
        targetSurge,
        0.08
      );

      const targetPal = palettes[mode] || palettes[0];
      coreUniforms.uColorA.value.lerp(targetPal[0], 0.06);
      coreUniforms.uColorB.value.lerp(targetPal[1], 0.06);
      coreUniforms.uColorC.value.lerp(targetPal[2], 0.06);

      coreMesh.rotation.y = elapsed * 0.22 + coreUniforms.uMouse.value.x * 0.45;
      coreMesh.rotation.x = Math.sin(elapsed * 0.35) * 0.15 - coreUniforms.uMouse.value.y * 0.3;

      const ringSpeed = 1 + coreUniforms.uSurge.value * 2.2 + (mode === 2 ? 1.4 : 0);
      rings[0].rotation.z += dt * 0.38 * ringSpeed;
      rings[0].rotation.x += dt * 0.16 * ringSpeed;
      rings[1].rotation.y -= dt * 0.32 * ringSpeed;
      rings[1].rotation.z += dt * 0.21 * ringSpeed;
      rings[2].rotation.x -= dt * 0.28 * ringSpeed;
      rings[2].rotation.y += dt * 0.24 * ringSpeed;

      dustPoints.rotation.y = elapsed * 0.035;
      dustPoints.rotation.x = coreUniforms.uMouse.value.y * 0.08;

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, mouseTarget.x * 0.65, 0.05);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 0.2 + mouseTarget.y * 0.4, 0.05);
      camera.lookAt(0, 0.1, 0);

      post.lensPass.uniforms.uAberration.value = 0.002 + coreUniforms.uSurge.value * 0.0035;
      post.composer.render();

      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);

      coreGeo.dispose();
      coreMat.dispose();
      ringDisposables.forEach((d) => d.dispose());
      dustGeo.dispose();
      dustMat.dispose();
      post.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const cardIcons = [
    <Sparkles key="s" className="h-5 w-5 text-cyan-300" />,
    <Orbit key="o" className="h-5 w-5 text-fuchsia-300" />,
    <Atom key="a" className="h-5 w-5 text-rose-300" />,
    <Gauge key="g" className="h-5 w-5 text-emerald-300" />,
  ];

  const handleCardTilt = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - y) * 12;
    const ry = (x - 0.5) * 14;
    e.currentTarget.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-6px)`;
    e.currentTarget.style.setProperty('--mx', `${x * 100}%`);
    e.currentTarget.style.setProperty('--my', `${y * 100}%`);
  };

  const resetCardTilt = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px)';
  };

  return (
    <section className="relative h-full w-full overflow-hidden select-none">
      {/* Fullscreen 3D Iridescent Core Canvas */}
      <div ref={mountRef} className="absolute inset-0 z-0" />

      {/* Radial Vignette Overlay for crisp legibility */}
      <div
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, rgba(4,5,10,0.05) 0%, rgba(4,5,10,0.58) 68%, rgba(4,5,10,0.9) 100%)',
        }}
      />

      {/* Foreground Content Layout */}
      <div className="pointer-events-none relative z-20 flex h-full flex-col justify-between px-5 pb-6 pt-20 sm:px-10 sm:pb-9 sm:pt-24">
        {/* Hero Title Cluster */}
        <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_10px_#4cf2ff]" />
            <span className="font-mono text-[10px] font-medium tracking-[0.26em] text-cyan-200/90">
              EXPERIMENTAL WEBGL SHOWCASE // 04 WORLDS
            </span>
          </div>

          <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-6xl md:text-7xl">
            <span className="inline-block tracking-[0.08em] text-white drop-shadow-[0_6px_30px_rgba(0,0,0,0.7)]">
              BISUE{' '}
            </span>
            <span className="text-iridescent inline-block tracking-[0.08em]">LAB</span>
          </h1>

          <p className="mt-2.5 max-w-xl break-keep text-xs font-normal leading-relaxed text-slate-300/85 sm:text-sm">
            수만 개의 GLSL 유체 파티클, 스크롤로 관통하는 시네마틱 3D 아키텍처, 그리고 직접 집어 던지는
            입체 물리 엔진까지 — 브라우저의 한계를 실험하는 인터랙티브 디지털 아트 아카이브.
          </p>

          <div className="mt-3 hidden items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-white/45 sm:inline-flex">
            <MousePointerClick className="h-3.5 w-3.5 text-cyan-300/75" />
            <span>배경을 클릭·홀드하면 코어 에너지가 증폭됩니다 • 키보드 [1]~[4] 즉시 워프</span>
          </div>
        </div>

        {/* 4 Interactive Dimension Portal Cards */}
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 md:gap-4">
          {showcaseCards.map((exp, idx) => (
            <button
              key={exp.id}
              type="button"
              onClick={() => onNavigate(exp.id)}
              onMouseMove={handleCardTilt}
              onMouseEnter={() => {
                setHoveredIdx(idx + 1);
                soundEngine.playHover();
                setCursorState({
                  label: 'ENTER',
                  active: true,
                  accent: exp.accentHex,
                });
              }}
              onMouseLeave={(e) => {
                resetCardTilt(e);
                setHoveredIdx(0);
                setCursorState({ label: '', active: false });
              }}
              className="pointer-events-auto group relative overflow-hidden rounded-2xl glass-panel border-iridescent p-5 text-left transition-transform duration-200 ease-out sm:p-6"
            >
              {/* Dynamic Radial Spotlight Glare */}
              <div
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                style={{
                  background: `radial-gradient(380px circle at var(--mx, 50%) var(--my, 50%), ${exp.accentHex}12, transparent 65%)`,
                }}
              />

              <div className="relative z-10 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05]">
                    {cardIcons[idx]}
                  </span>
                  <div>
                    <div className="font-mono text-[10px] tracking-[0.22em] text-white/45">
                      EXPERIMENT {exp.code}
                    </div>
                    <div className="font-mono text-xs font-bold tracking-[0.16em] text-white">
                      {exp.label}
                    </div>
                  </div>
                </div>

                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/70 transition-all duration-300 group-hover:scale-110 group-hover:border-white/30 group-hover:text-white"
                  style={{
                    boxShadow: hoveredIdx === idx + 1 ? `0 0 18px ${exp.accentHex}55` : undefined,
                  }}
                >
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </div>

              <div className="relative z-10 mt-4">
                <h2 className="break-keep font-display text-base font-bold tracking-wide text-white sm:text-lg">
                  {exp.korTitle}
                </h2>
                <p className="mt-1.5 line-clamp-2 break-keep text-xs leading-relaxed text-slate-300/75">
                  {exp.subtitle}
                </p>
              </div>

              <div className="relative z-10 mt-4 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
                <span
                  className="truncate font-mono text-[10px] font-medium tracking-[0.14em]"
                  style={{ color: exp.accentHex }}
                >
                  {exp.techBadge}
                </span>
                <span className="shrink-0 whitespace-nowrap font-mono text-[10px] tracking-widest text-white/45 transition group-hover:text-white">
                  LAUNCH →
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
