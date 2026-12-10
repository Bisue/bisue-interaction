import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Play, Pause, Rocket, ChevronsDown, RotateCcw } from 'lucide-react';
import { CursorState } from '../types';
import { createLuxuryPostStack, createLuxuryStudioEnv } from '../utils/studioEnv';
import { soundEngine } from '../utils/sound';

interface OdysseyTourProps {
  setCursorState: React.Dispatch<React.SetStateAction<CursorState>>;
}

interface ChapterInfo {
  index: number;
  code: string;
  title: string;
  korTitle: string;
  desc: string;
  tStart: number;
  tTarget: number;
  accent: string;
}

const CHAPTERS: ChapterInfo[] = [
  {
    index: 0,
    code: 'CH.01',
    title: 'OBSIDIAN MONOLITHS',
    korTitle: '흑요석 모놀리스 회랑',
    desc: '무중력 공간에 부유하는 거대한 크롬·흑요석 모놀리스 사이로 시네마틱 여정이 시작됩니다.',
    tStart: 0.0,
    tTarget: 0.05,
    accent: '#4cf2ff',
  },
  {
    index: 1,
    code: 'CH.02',
    title: 'PRISM REFRACTION GATES',
    korTitle: '프리즘 굴절 포털 게이트',
    desc: '이리데슨트 광학 유리와 홀로그램 링이 교차 회전하는 다중 굴절 관문을 정면으로 관통합니다.',
    tStart: 0.2,
    tTarget: 0.28,
    accent: '#a855f7',
  },
  {
    index: 2,
    code: 'CH.03',
    title: 'CELESTIAL GYRO CORE',
    korTitle: '초차원 다이슨 자이로 코어',
    desc: '맥동하는 에너지 핵과 수십 개의 크리스탈 파편이 공전하는 거대 천체 기관을 선회합니다.',
    tStart: 0.42,
    tTarget: 0.52,
    accent: '#f43f8e',
  },
  {
    index: 3,
    code: 'CH.04',
    title: 'HARMONIC DATA CATHEDRAL',
    korTitle: '하모닉 데이터 대성당',
    desc: '실시간 파동 함수로 솟아오르는 160개의 발광 데이터 기둥 사이를 저공 비행합니다.',
    tStart: 0.64,
    tTarget: 0.74,
    accent: '#38bdf8',
  },
  {
    index: 4,
    code: 'CH.05',
    title: 'HYPERDRIVE HORIZON',
    korTitle: '하이퍼드라이브 워프 터널',
    desc: '시야각(FOV)이 확장되며 광속 나선 터널을 지나 특이점 너머의 차원으로 도약합니다.',
    tStart: 0.84,
    tTarget: 0.94,
    accent: '#fef08a',
  },
];

export const OdysseyTour: React.FC<OdysseyTourProps> = ({ setCursorState }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [activeChapter, setActiveChapter] = useState<number>(0);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [autoCruise, setAutoCruise] = useState<boolean>(false);
  const [boosting, setBoosting] = useState<boolean>(false);

  const autoCruiseRef = useRef(false);
  const boostingRef = useRef(false);
  const scrollTargetRef = useRef(0.02);

  useEffect(() => {
    autoCruiseRef.current = autoCruise;
  }, [autoCruise]);

  useEffect(() => {
    boostingRef.current = boosting;
  }, [boosting]);

  const jumpToChapter = (ch: ChapterInfo) => {
    soundEngine.playWarp();
    scrollTargetRef.current = ch.tTarget;
    setActiveChapter(ch.index);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#04050a');
    scene.fog = new THREE.FogExp2('#04050a', 0.022);

    const camera = new THREE.PerspectiveCamera(
      54,
      window.innerWidth / window.innerHeight,
      0.1,
      220
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    container.appendChild(renderer.domElement);

    const envTex = createLuxuryStudioEnv(renderer);
    scene.environment = envTex;

    const post = createLuxuryPostStack(renderer, scene, camera, {
      bloomStrength: 0.32,
      bloomRadius: 0.46,
      bloomThreshold: 0.62,
      aberration: 0.0016,
    });

    const disposables: Array<{ dispose: () => void }> = [envTex];

    // Cinematic Winding 3D Spline Rail (Z: 0 -> -260)
    const splinePoints = [
      new THREE.Vector3(0, 2.2, 6),
      new THREE.Vector3(0, 2.0, -18),
      new THREE.Vector3(5.5, 3.2, -45),
      new THREE.Vector3(2.0, 4.0, -74),
      new THREE.Vector3(-6.5, 5.2, -108),
      new THREE.Vector3(-8.0, 4.5, -138),
      new THREE.Vector3(0.0, 2.6, -172),
      new THREE.Vector3(0.0, 2.4, -204),
      new THREE.Vector3(0.0, 3.0, -238),
      new THREE.Vector3(0.0, 3.2, -264),
    ];
    const railCurve = new THREE.CatmullRomCurve3(splinePoints, false, 'catmullrom', 0.5);

    // Subtle glowing guide rail threads below camera
    const railGeo = new THREE.TubeGeometry(railCurve, 280, 0.025, 6, false);
    const railMat = new THREE.MeshBasicMaterial({
      color: '#4cf2ff',
      transparent: true,
      opacity: 0.24,
    });
    const railMeshLeft = new THREE.Mesh(railGeo, railMat);
    railMeshLeft.position.set(-1.3, -1.6, 0);
    const railMeshRight = new THREE.Mesh(railGeo, railMat);
    railMeshRight.position.set(1.3, -1.6, 0);
    scene.add(railMeshLeft, railMeshRight);
    disposables.push(railGeo, railMat);

    // Moving Camera Point Light
    const headLight = new THREE.PointLight('#7ef6ff', 7, 34, 1.6);
    scene.add(headLight);

    // Subtle Infinite Cyber Horizon Grid
    const gridHelper = new THREE.GridHelper(360, 140, '#1e293b', '#0f172a');
    gridHelper.position.set(0, -3.5, -130);
    scene.add(gridHelper);
    disposables.push(gridHelper.geometry, gridHelper.material as THREE.Material);

    // Shared luxury materials
    const obsidianChromeMat = new THREE.MeshStandardMaterial({
      color: '#0e1324',
      metalness: 0.85,
      roughness: 0.28,
      envMapIntensity: 1.05,
    });
    const iridescentGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#e2e8f0',
      metalness: 0.08,
      roughness: 0.16,
      transmission: 0.82,
      thickness: 1.0,
      ior: 1.46,
      iridescence: 0.65,
      iridescenceIOR: 1.55,
      envMapIntensity: 1.1,
      transparent: true,
    });
    const neonCyanMat = new THREE.MeshBasicMaterial({ color: '#4cf2ff' });
    const neonVioletMat = new THREE.MeshBasicMaterial({ color: '#c084fc' });
    const neonRoseMat = new THREE.MeshBasicMaterial({ color: '#f43f8e' });
    const neonGoldMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    disposables.push(
      obsidianChromeMat,
      iridescentGlassMat,
      neonCyanMat,
      neonVioletMat,
      neonRoseMat,
      neonGoldMat
    );

    // =========================================================================
    // CHAPTER 1: OBSIDIAN MONOLITHS (t = 0.02 .. 0.20)
    // =========================================================================
    const monoliths: THREE.Group[] = [];
    const slabGeo = new THREE.BoxGeometry(2.2, 9.5, 0.75);
    const trimGeo = new THREE.BoxGeometry(2.26, 9.56, 0.06);
    disposables.push(slabGeo, trimGeo);

    for (let i = 0; i < 14; i++) {
      const t = 0.02 + (i / 14) * 0.17;
      const pt = railCurve.getPointAt(t);
      const side = i % 2 === 0 ? -1 : 1;

      const group = new THREE.Group();
      const slab = new THREE.Mesh(slabGeo, obsidianChromeMat);
      const trim = new THREE.Mesh(trimGeo, i % 3 === 0 ? neonVioletMat : neonCyanMat);
      trim.position.z = 0.38;
      group.add(slab, trim);

      group.position.set(
        pt.x + side * (4.4 + (i % 3) * 1.1),
        pt.y + ((i % 3) - 1) * 0.9,
        pt.z
      );
      group.rotation.z = side * 0.14;
      group.rotation.y = -side * 0.32;
      scene.add(group);
      monoliths.push(group);
    }

    // =========================================================================
    // CHAPTER 2: PRISM REFRACTION GATES (t = 0.21 .. 0.41)
    // =========================================================================
    const prismGates: THREE.Group[] = [];
    const gateTorusGeo = new THREE.TorusGeometry(4.2, 0.28, 20, 8); // Octagonal crystal gates
    const innerRingGeo = new THREE.TorusGeometry(3.1, 0.045, 12, 64);
    disposables.push(gateTorusGeo, innerRingGeo);

    for (let i = 0; i < 9; i++) {
      const t = 0.21 + (i / 9) * 0.19;
      const pt = railCurve.getPointAt(t);
      const tangent = railCurve.getTangentAt(t);

      const gate = new THREE.Group();
      gate.position.copy(pt);
      gate.lookAt(pt.clone().add(tangent));

      const glassOct = new THREE.Mesh(gateTorusGeo, iridescentGlassMat);
      const neonInner = new THREE.Mesh(
        innerRingGeo,
        i % 2 === 0 ? neonVioletMat : neonCyanMat
      );
      gate.add(glassOct, neonInner);
      scene.add(gate);
      prismGates.push(gate);
    }

    // =========================================================================
    // CHAPTER 3: CELESTIAL GYRO CORE (around t = 0.52)
    // =========================================================================
    const coreAnchor = railCurve.getPointAt(0.52);
    const gyroCenter = coreAnchor.clone().add(new THREE.Vector3(6.8, 1.2, -4));
    const gyroGroup = new THREE.Group();
    gyroGroup.position.copy(gyroCenter);
    scene.add(gyroGroup);

    const sunGeo = new THREE.IcosahedronGeometry(2.6, 3);
    const sunMat = new THREE.MeshStandardMaterial({
      color: '#e11d74',
      emissive: new THREE.Color('#be185d'),
      emissiveIntensity: 0.85,
      metalness: 0.4,
      roughness: 0.35,
      wireframe: false,
    });
    const sunWireMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    });
    const sunCore = new THREE.Mesh(sunGeo, sunMat);
    const sunWire = new THREE.Mesh(sunGeo, sunWireMat);
    sunWire.scale.setScalar(1.12);
    gyroGroup.add(sunCore, sunWire);
    disposables.push(sunGeo, sunMat, sunWireMat);

    const gyroRings: THREE.Mesh[] = [];
    [4.2, 5.6, 7.1, 8.6].forEach((rad, idx) => {
      const rg = new THREE.TorusGeometry(rad, idx % 2 === 0 ? 0.08 : 0.14, 16, 96);
      const rm =
        idx === 0
          ? neonRoseMat
          : idx === 1
          ? iridescentGlassMat
          : idx === 2
          ? neonCyanMat
          : obsidianChromeMat;
      const mesh = new THREE.Mesh(rg, rm);
      mesh.rotation.set(idx * 0.6, idx * 0.4, idx * 0.3);
      gyroGroup.add(mesh);
      gyroRings.push(mesh);
      disposables.push(rg);
    });

    // Orbiting Instanced Shards around Gyro Core
    const shardCount = 90;
    const shardGeo = new THREE.OctahedronGeometry(0.32, 0);
    const shardInst = new THREE.InstancedMesh(shardGeo, iridescentGlassMat, shardCount);
    gyroGroup.add(shardInst);
    disposables.push(shardGeo);

    const shardData = Array.from({ length: shardCount }, (_, i) => ({
      radius: 5.0 + (i % 6) * 1.15,
      angle: (i / shardCount) * Math.PI * 2,
      speed: 0.35 + (i % 5) * 0.12,
      yOffset: ((i % 7) - 3) * 0.85,
    }));

    // =========================================================================
    // CHAPTER 4: HARMONIC DATA CATHEDRAL (t = 0.65 .. 0.83)
    // =========================================================================
    const pillarRows = 26;
    const pillarCols = 6; // 3 left, 3 right
    const totalPillars = pillarRows * pillarCols;
    const pillarGeo = new THREE.BoxGeometry(0.65, 1, 0.65);
    const pillarInst = new THREE.InstancedMesh(pillarGeo, obsidianChromeMat, totalPillars);
    const capGeo = new THREE.BoxGeometry(0.7, 0.14, 0.7);
    const capInst = new THREE.InstancedMesh(capGeo, neonCyanMat, totalPillars);
    scene.add(pillarInst, capInst);
    disposables.push(pillarGeo, capGeo);

    const pillarCoords: Array<{ base: THREE.Vector3; row: number; col: number }> = [];
    for (let r = 0; r < pillarRows; r++) {
      const t = 0.65 + (r / pillarRows) * 0.18;
      const pt = railCurve.getPointAt(t);
      for (let c = 0; c < pillarCols; c++) {
        const side = c < 3 ? -1 : 1;
        const lane = (c % 3) + 1;
        pillarCoords.push({
          base: new THREE.Vector3(pt.x + side * (2.6 + lane * 1.85), -3.5, pt.z),
          row: r,
          col: c,
        });
      }
    }

    // =========================================================================
    // CHAPTER 5: HYPERDRIVE HORIZON TUNNEL (t = 0.84 .. 0.99)
    // =========================================================================
    const warpRings: THREE.Mesh[] = [];
    const warpRingGeo = new THREE.TorusGeometry(3.8, 0.055, 12, 6); // Hexagonal warp tunnel
    disposables.push(warpRingGeo);

    for (let i = 0; i < 24; i++) {
      const t = 0.84 + (i / 24) * 0.155;
      const pt = railCurve.getPointAt(t);
      const tangent = railCurve.getTangentAt(t);
      const mat = i % 3 === 0 ? neonGoldMat : i % 3 === 1 ? neonRoseMat : neonCyanMat;
      const ring = new THREE.Mesh(warpRingGeo, mat);
      ring.position.copy(pt);
      ring.lookAt(pt.clone().add(tangent));
      ring.rotation.z = i * 0.22;
      scene.add(ring);
      warpRings.push(ring);
    }

    // Horizon Finale Portal Disc at end of tunnel
    const finalePt = railCurve.getPointAt(0.998);
    const portalDiscGeo = new THREE.RingGeometry(0.2, 5.2, 64);
    const portalDiscMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    });
    const portalDisc = new THREE.Mesh(portalDiscGeo, portalDiscMat);
    portalDisc.position.copy(finalePt).add(new THREE.Vector3(0, 0, -4));
    scene.add(portalDisc);
    disposables.push(portalDiscGeo, portalDiscMat);

    // Global Starfield Warp Particles along entire corridor
    const starCount = 2600;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 75;
      starPos[i * 3 + 1] = (Math.random() - 0.3) * 42;
      starPos[i * 3 + 2] = 10 - Math.random() * 290;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#94a3b8',
      size: 0.085,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);
    disposables.push(starGeo, starMat);

    // =========================================================================
    // SCROLL, TOUCH & KEYBOARD FLIGHT CONTROLS
    // =========================================================================
    let currentProgress = 0.01;
    const mouseParallax = new THREE.Vector2(0, 0);
    let touchLastY = 0;

    const onWheel = (e: WheelEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      if (autoCruiseRef.current) setAutoCruise(false);
      scrollTargetRef.current = THREE.MathUtils.clamp(
        scrollTargetRef.current + e.deltaY * 0.00028,
        0.005,
        0.985
      );
    };

    const onTouchStart = (e: TouchEvent) => {
      touchLastY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? touchLastY;
      const dy = touchLastY - y;
      touchLastY = y;
      scrollTargetRef.current = THREE.MathUtils.clamp(
        scrollTargetRef.current + dy * 0.0009,
        0.005,
        0.985
      );
    };

    const onPointerMove = (e: PointerEvent) => {
      mouseParallax.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseParallax.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        scrollTargetRef.current = THREE.MathUtils.clamp(scrollTargetRef.current + 0.045, 0.005, 0.985);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        scrollTargetRef.current = THREE.MathUtils.clamp(scrollTargetRef.current - 0.045, 0.005, 0.985);
      }
    };

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      post.resize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);

    const dummy = new THREE.Object3D();
    const camPos = new THREE.Vector3();
    const lookAheadPos = new THREE.Vector3();
    const clock = new THREE.Clock();
    let lastReportedChapter = 0;
    let uiSyncFrame = 0;
    let rafId = 0;

    const animate = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      // Auto-cruise or Hyper-boost progression
      if (autoCruiseRef.current || boostingRef.current) {
        const speed = boostingRef.current ? 0.085 : 0.028;
        scrollTargetRef.current += dt * speed;
        if (scrollTargetRef.current > 0.985) {
          scrollTargetRef.current = 0.01;
        }
      }

      const prevProgress = currentProgress;
      currentProgress = THREE.MathUtils.lerp(currentProgress, scrollTargetRef.current, 0.065);
      const velocity = Math.abs(currentProgress - prevProgress) / Math.max(dt, 0.001);

      // Position camera along CatmullRom spline
      const safeT = THREE.MathUtils.clamp(currentProgress, 0.002, 0.988);
      const lookT = THREE.MathUtils.clamp(safeT + 0.014, 0.005, 0.998);

      railCurve.getPointAt(safeT, camPos);
      railCurve.getPointAt(lookT, lookAheadPos);

      camera.position.set(
        camPos.x + mouseParallax.x * 0.9,
        camPos.y + mouseParallax.y * 0.55,
        camPos.z
      );
      camera.lookAt(
        lookAheadPos.x + mouseParallax.x * 0.4,
        lookAheadPos.y + mouseParallax.y * 0.3,
        lookAheadPos.z
      );

      // Dynamic Camera Banking Roll & Hyper-Speed FOV Stretch
      const curveTurn = (lookAheadPos.x - camPos.x) * 0.06;
      camera.rotation.z = THREE.MathUtils.lerp(
        camera.rotation.z,
        -curveTurn - mouseParallax.x * 0.045,
        0.08
      );

      const warpFactor = safeT > 0.82 ? (safeT - 0.82) / 0.17 : 0;
      const targetFov = 54 + Math.min(velocity * 140, 16) + warpFactor * 18 + (boostingRef.current ? 12 : 0);
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 0.08);
      camera.updateProjectionMatrix();

      headLight.position.copy(camera.position).add(new THREE.Vector3(0, 1, -4));

      // Animate Chapter 1 Monoliths
      monoliths.forEach((m, i) => {
        m.position.y += Math.sin(elapsed * 1.1 + i) * 0.004;
        m.rotation.y += Math.sin(elapsed * 0.5 + i) * 0.001;
      });

      // Animate Chapter 2 Prism Gates
      prismGates.forEach((g, i) => {
        const dir = i % 2 === 0 ? 1 : -1;
        g.children[0].rotation.z = elapsed * 0.32 * dir + i * 0.4;
        g.children[1].rotation.z = -elapsed * 0.65 * dir;
      });

      // Animate Chapter 3 Celestial Gyro Core
      sunCore.rotation.y = elapsed * 0.5;
      sunWire.rotation.x = -elapsed * 0.4;
      gyroRings.forEach((r, idx) => {
        r.rotation.x += dt * (0.25 + idx * 0.08) * (idx % 2 === 0 ? 1 : -1);
        r.rotation.y += dt * (0.32 - idx * 0.05);
      });
      for (let i = 0; i < shardCount; i++) {
        const sd = shardData[i];
        const a = sd.angle + elapsed * sd.speed;
        dummy.position.set(
          Math.cos(a) * sd.radius,
          sd.yOffset + Math.sin(elapsed * 1.5 + i) * 0.45,
          Math.sin(a) * sd.radius
        );
        dummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        shardInst.setMatrixAt(i, dummy.matrix);
      }
      shardInst.instanceMatrix.needsUpdate = true;

      // Animate Chapter 4 Harmonic Data Cathedral Equalizer Pillars
      for (let i = 0; i < totalPillars; i++) {
        const pc = pillarCoords[i];
        const h =
          3.4 +
          Math.sin(pc.row * 0.48 - elapsed * 2.6 + pc.col * 0.7) * 2.1 +
          Math.cos(pc.row * 0.25 + elapsed * 1.7) * 1.1;
        dummy.position.set(pc.base.x, pc.base.y + h * 0.5, pc.base.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        pillarInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(pc.base.x, pc.base.y + h + 0.12, pc.base.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        capInst.setMatrixAt(i, dummy.matrix);
      }
      pillarInst.instanceMatrix.needsUpdate = true;
      capInst.instanceMatrix.needsUpdate = true;

      // Animate Chapter 5 Hyperdrive Tunnel
      warpRings.forEach((wr, i) => {
        wr.rotation.z += dt * (0.8 + (i % 4) * 0.25) * (i % 2 === 0 ? 1 : -1);
      });
      portalDisc.scale.setScalar(1 + Math.sin(elapsed * 3.5) * 0.08);

      // Post-processing dynamic speed surge
      post.lensPass.uniforms.uAberration.value =
        0.002 + Math.min(velocity * 0.04, 0.006) + warpFactor * 0.004;
      post.composer.render();

      // Update React HUD state throttled
      uiSyncFrame++;
      if (uiSyncFrame % 4 === 0) {
        setProgressPct(Math.round(safeT * 100));
        let chIdx = 0;
        for (let i = CHAPTERS.length - 1; i >= 0; i--) {
          if (safeT >= CHAPTERS[i].tStart) {
            chIdx = i;
            break;
          }
        }
        if (chIdx !== lastReportedChapter) {
          lastReportedChapter = chIdx;
          setActiveChapter(chIdx);
        }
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
      window.removeEventListener('resize', onResize);

      disposables.forEach((d) => d.dispose());
      post.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const currentCh = CHAPTERS[activeChapter] || CHAPTERS[0];

  return (
    <section
      className="relative h-full w-full overflow-hidden select-none"
      onMouseEnter={() => setCursorState({ label: 'SCROLL', active: false, accent: currentCh.accent })}
    >
      {/* 3D Spline World Canvas */}
      <div ref={mountRef} className="absolute inset-0 z-0" />

      {/* Chapter Narrative Kinetic HUD (Bottom-Left) */}
      <div className="pointer-events-none fixed bottom-20 left-5 z-20 max-w-md rounded-2xl border border-white/[0.08] bg-[#04050a]/72 p-4 backdrop-blur-lg shadow-[0_16px_40px_rgba(0,0,0,0.75)] sm:bottom-8 sm:left-8 sm:p-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: currentCh.accent, boxShadow: `0 0 10px ${currentCh.accent}` }}
          />
          <span className="font-mono text-[10px] font-bold tracking-[0.24em] text-white/90">
            {currentCh.code} / 05 • DEPTH {progressPct}%
          </span>
        </div>

        <h1
          key={currentCh.code}
          className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
        >
          {currentCh.title}
        </h1>
        <div
          className="mt-0.5 font-sans text-sm font-semibold"
          style={{ color: currentCh.accent }}
        >
          {currentCh.korTitle}
        </div>
        <p className="mt-1.5 break-keep text-xs leading-relaxed text-slate-200/85 sm:text-sm">
          {currentCh.desc}
        </p>
      </div>

      {/* Right-Side Interactive Flight Rail Chapter Scrubber */}
      <aside className="pointer-events-auto fixed right-4 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-2.5 rounded-2xl glass-panel p-2.5 sm:flex sm:right-7">
        {CHAPTERS.map((ch) => {
          const isCurrent = ch.index === activeChapter;
          return (
            <button
              key={ch.code}
              type="button"
              aria-label={`${ch.code} ${ch.korTitle} 챕터로 이동`}
              onClick={() => jumpToChapter(ch)}
              onMouseEnter={() => setCursorState({ label: ch.code, active: true, accent: ch.accent })}
              onMouseLeave={() => setCursorState({ label: 'SCROLL', active: false })}
              className={`group flex items-center justify-end gap-2.5 rounded-xl px-2.5 py-1.5 text-right transition ${
                isCurrent ? 'bg-white/12 text-white' : 'text-white/45 hover:bg-white/5 hover:text-white/85'
              }`}
            >
              <div className="hidden lg:block">
                <div className="font-mono text-[9px] tracking-widest opacity-60">{ch.code}</div>
                <div className="text-[11px] font-medium">{ch.korTitle}</div>
              </div>
              <span
                className="h-2.5 w-2.5 rounded-full transition-transform duration-300"
                style={{
                  backgroundColor: isCurrent ? ch.accent : 'rgba(255,255,255,0.22)',
                  transform: isCurrent ? 'scale(1.25)' : 'scale(1)',
                  boxShadow: isCurrent ? `0 0 12px ${ch.accent}` : 'none',
                }}
              />
            </button>
          );
        })}
      </aside>

      {/* Bottom Flight Controls Bar */}
      <div className="pointer-events-auto fixed bottom-4 right-5 z-30 flex items-center gap-2 sm:bottom-8 sm:right-8">
        <div className="hidden items-center gap-1.5 rounded-full glass-pill px-3 py-1.5 font-mono text-[10px] tracking-widest text-white/55 md:flex">
          <ChevronsDown className="h-3.5 w-3.5 text-cyan-300/80" />
          <span>SCROLL TO FLY</span>
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playHover();
            setAutoCruise((prev) => !prev);
          }}
          onMouseEnter={() => setCursorState({ label: 'CRUISE', active: true, accent: '#c084fc' })}
          onMouseLeave={() => setCursorState({ label: 'SCROLL', active: false })}
          className={`flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-2 font-mono text-[10px] font-bold tracking-wider transition ${
            autoCruise
              ? 'border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-200 shadow-[0_0_18px_rgba(192,132,252,0.3)]'
              : 'text-white/75 hover:text-white'
          }`}
        >
          {autoCruise ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{autoCruise ? 'CRUISING' : 'AUTO-CRUISE'}</span>
        </button>

        <button
          type="button"
          onPointerDown={() => {
            soundEngine.playWarp();
            setBoosting(true);
          }}
          onPointerUp={() => setBoosting(false)}
          onPointerLeave={() => setBoosting(false)}
          onMouseEnter={() => setCursorState({ label: 'WARP', active: true, accent: '#fef08a' })}
          onMouseLeave={() => setCursorState({ label: 'SCROLL', active: false })}
          className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2 font-mono text-[10px] font-bold tracking-wider backdrop-blur-md transition ${
            boosting
              ? 'border-amber-300 bg-[#080a14]/90 text-amber-200 shadow-[0_0_25px_rgba(254,240,138,0.5)] scale-95'
              : 'border-amber-300/45 bg-[#080a14]/80 text-amber-200 hover:border-amber-300 hover:text-amber-100'
          }`}
        >
          <Rocket className="h-3.5 w-3.5" />
          <span>HOLD BOOST</span>
        </button>

        {progressPct > 90 && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playWarp();
              scrollTargetRef.current = 0.01;
            }}
            className="flex items-center gap-1 rounded-full glass-pill px-3 py-2 font-mono text-[10px] text-cyan-200 hover:text-white"
            aria-label="처음으로 귀환"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>REWIND</span>
          </button>
        )}
      </div>
    </section>
  );
};
