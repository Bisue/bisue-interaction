import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Bomb, Plus, Type, Magnet, Globe2, Feather, Sparkles, RotateCcw } from 'lucide-react';
import { CursorState } from '../types';
import { createLuxuryPostStack, createLuxuryStudioEnv } from '../utils/studioEnv';
import { soundEngine } from '../utils/sound';

interface GravityPlaygroundProps {
  setCursorState: React.Dispatch<React.SetStateAction<CursorState>>;
}

type GravityMode = 'earth' | 'zerog' | 'blackhole' | 'bounce';

/**
 * Builds bold geometric 3D extruded letter geometries for B, I, S, U, E
 * without requiring any external font JSON network requests.
 */
function createLetterGeometry(letter: 'B' | 'I' | 'S' | 'U' | 'E'): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();

  if (letter === 'B') {
    s.moveTo(-0.75, -1.0);
    s.lineTo(0.25, -1.0);
    s.quadraticCurveTo(0.78, -1.0, 0.78, -0.5);
    s.quadraticCurveTo(0.78, -0.1, 0.35, 0.02);
    s.quadraticCurveTo(0.72, 0.14, 0.72, 0.52);
    s.quadraticCurveTo(0.72, 1.0, 0.2, 1.0);
    s.lineTo(-0.75, 1.0);
    s.closePath();

    const topHole = new THREE.Path();
    topHole.moveTo(-0.3, 0.22);
    topHole.lineTo(0.14, 0.22);
    topHole.quadraticCurveTo(0.3, 0.22, 0.3, 0.44);
    topHole.quadraticCurveTo(0.3, 0.64, 0.14, 0.64);
    topHole.lineTo(-0.3, 0.64);
    topHole.closePath();

    const botHole = new THREE.Path();
    botHole.moveTo(-0.3, -0.64);
    botHole.lineTo(0.18, -0.64);
    botHole.quadraticCurveTo(0.35, -0.64, 0.35, -0.4);
    botHole.quadraticCurveTo(0.35, -0.16, 0.18, -0.16);
    botHole.lineTo(-0.3, -0.16);
    botHole.closePath();

    s.holes.push(topHole, botHole);
  } else if (letter === 'I') {
    s.moveTo(-0.32, -1.0);
    s.lineTo(0.32, -1.0);
    s.lineTo(0.32, 1.0);
    s.lineTo(-0.32, 1.0);
    s.closePath();
  } else if (letter === 'S') {
    // Bold geometric designer S
    s.moveTo(-0.72, -1.0);
    s.lineTo(0.45, -1.0);
    s.quadraticCurveTo(0.76, -1.0, 0.76, -0.45);
    s.quadraticCurveTo(0.76, 0.12, 0.2, 0.18);
    s.lineTo(-0.24, 0.22);
    s.quadraticCurveTo(-0.32, 0.24, -0.32, 0.44);
    s.quadraticCurveTo(-0.32, 0.62, -0.12, 0.62);
    s.lineTo(0.68, 0.62);
    s.lineTo(0.68, 1.0);
    s.lineTo(-0.38, 1.0);
    s.quadraticCurveTo(-0.76, 1.0, -0.76, 0.46);
    s.quadraticCurveTo(-0.76, -0.1, -0.2, -0.16);
    s.lineTo(0.24, -0.2);
    s.quadraticCurveTo(0.34, -0.22, 0.34, -0.44);
    s.quadraticCurveTo(0.34, -0.62, 0.14, -0.62);
    s.lineTo(-0.72, -0.62);
    s.closePath();
  } else if (letter === 'U') {
    s.moveTo(-0.76, 1.0);
    s.lineTo(-0.3, 1.0);
    s.lineTo(-0.3, -0.34);
    s.quadraticCurveTo(-0.3, -0.62, 0.0, -0.62);
    s.quadraticCurveTo(0.3, -0.62, 0.3, -0.34);
    s.lineTo(0.3, 1.0);
    s.lineTo(0.76, 1.0);
    s.lineTo(0.76, -0.38);
    s.quadraticCurveTo(0.76, -1.02, 0.0, -1.02);
    s.quadraticCurveTo(-0.76, -1.02, -0.76, -0.38);
    s.closePath();
  } else {
    // E
    s.moveTo(-0.7, -1.0);
    s.lineTo(0.7, -1.0);
    s.lineTo(0.7, -0.6);
    s.lineTo(-0.24, -0.6);
    s.lineTo(-0.24, -0.18);
    s.lineTo(0.54, -0.18);
    s.lineTo(0.54, 0.2);
    s.lineTo(-0.24, 0.2);
    s.lineTo(-0.24, 0.6);
    s.lineTo(0.7, 0.6);
    s.lineTo(0.7, 1.0);
    s.lineTo(-0.7, 1.0);
    s.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.56,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.08,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.center();
  return geo;
}

interface SyncedEntity {
  mesh: THREE.Mesh;
  body: CANNON.Body;
}

export const GravityPlayground: React.FC<GravityPlaygroundProps> = ({ setCursorState }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<GravityMode>('earth');
  const [bodyCount, setBodyCount] = useState<number>(0);

  const controlsRef = useRef<{
    setGravityMode: (m: GravityMode) => void;
    spawnShapes: (n?: number) => void;
    dropBisue: () => void;
    megaExplode: () => void;
    resetStage: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. THREE.JS SCENE & STUDIO LIGHTING
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#04050a');
    scene.fog = new THREE.FogExp2('#04050a', 0.028);

    const camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      120
    );
    camera.position.set(0, 2.4, 15.2);
    camera.lookAt(0, 0.4, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    container.appendChild(renderer.domElement);

    const envTex = createLuxuryStudioEnv(renderer);
    scene.environment = envTex;

    const post = createLuxuryPostStack(renderer, scene, camera, {
      bloomStrength: 0.24,
      bloomRadius: 0.4,
      bloomThreshold: 0.78,
      aberration: 0.0012,
    });

    const disposables: Array<{ dispose: () => void }> = [envTex];

    const keyLight = new THREE.DirectionalLight('#f8fafc', 1.25);
    keyLight.position.set(7, 14, 10);
    const cyanRim = new THREE.PointLight('#4cf2ff', 6.5, 30);
    cyanRim.position.set(-9, 5, 4);
    const roseRim = new THREE.PointLight('#f43f8e', 6.5, 30);
    roseRim.position.set(9, 3, -3);
    scene.add(keyLight, cyanRim, roseRim);

    // 2. LIVE KINETIC TYPOGRAPHY WALL IN 3D SCENE (refracted by glass objects!)
    const wallCanvas = document.createElement('canvas');
    wallCanvas.width = 2048;
    wallCanvas.height = 1024;
    const wallCtx = wallCanvas.getContext('2d');
    const wallTex = new THREE.CanvasTexture(wallCanvas);
    wallTex.wrapS = THREE.RepeatWrapping;
    wallTex.wrapT = THREE.ClampToEdgeWrapping;

    const wallGeo = new THREE.PlaneGeometry(34, 17);
    const wallMat = new THREE.MeshBasicMaterial({
      map: wallTex,
      transparent: true,
      opacity: 0.88,
    });
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.position.set(0, 2.2, -5.8);
    scene.add(wallMesh);
    disposables.push(wallTex, wallGeo, wallMat);

    // Sleek Stage Floor & Shockwave Ring
    const floorGeo = new THREE.PlaneGeometry(40, 24);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#070913',
      metalness: 0.88,
      roughness: 0.22,
      envMapIntensity: 1.1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -4.2;
    scene.add(floorMesh);

    const floorGrid = new THREE.GridHelper(32, 32, '#22d3ee', '#1e293b');
    floorGrid.position.y = -4.18;
    (floorGrid.material as THREE.Material).transparent = true;
    (floorGrid.material as THREE.Material).opacity = 0.25;
    scene.add(floorGrid);

    const shockRingGeo = new THREE.RingGeometry(0.75, 0.95, 64);
    const shockRingMat = new THREE.MeshBasicMaterial({
      color: '#4cf2ff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const shockRing = new THREE.Mesh(shockRingGeo, shockRingMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.position.y = -4.12;
    scene.add(shockRing);
    disposables.push(
      floorGeo,
      floorMat,
      floorGrid.geometry,
      floorGrid.material as THREE.Material,
      shockRingGeo,
      shockRingMat
    );

    // 3. LUXURY SATIN & SOFT-GLASS MATERIALS PALETTE
    const mirrorChromeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.86,
      roughness: 0.24,
      envMapIntensity: 1.05,
    });
    const refractiveGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#e2e8f0',
      metalness: 0.04,
      roughness: 0.16,
      transmission: 0.88,
      thickness: 1.4,
      ior: 1.45,
      iridescence: 0.55,
      iridescenceIOR: 1.5,
      envMapIntensity: 1.0,
    });
    const holoVioletMat = new THREE.MeshPhysicalMaterial({
      color: '#8b5cf6',
      metalness: 0.72,
      roughness: 0.26,
      iridescence: 0.45,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
      envMapIntensity: 1.05,
    });
    const hyperRoseMat = new THREE.MeshStandardMaterial({
      color: '#e11d74',
      emissive: new THREE.Color('#4c0519'),
      emissiveIntensity: 0.25,
      metalness: 0.62,
      roughness: 0.28,
      envMapIntensity: 1.0,
    });
    const cyberCyanMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      emissive: new THREE.Color('#082f49'),
      emissiveIntensity: 0.28,
      metalness: 0.65,
      roughness: 0.26,
      envMapIntensity: 1.05,
    });
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      metalness: 0.82,
      roughness: 0.26,
      envMapIntensity: 1.05,
    });
    const materialsList = [
      mirrorChromeMat,
      refractiveGlassMat,
      holoVioletMat,
      hyperRoseMat,
      cyberCyanMat,
      obsidianMat,
    ];
    disposables.push(...materialsList);

    // Pre-build reusable geometries
    const letterKeys: Array<'B' | 'I' | 'S' | 'U' | 'E'> = ['B', 'I', 'S', 'U', 'E'];
    const letterGeos = letterKeys.map((k) => createLetterGeometry(k));
    const sphereGeo = new THREE.SphereGeometry(0.76, 36, 36);
    const torusGeo = new THREE.TorusGeometry(0.66, 0.26, 22, 48);
    const octGeo = new THREE.OctahedronGeometry(0.84, 0);
    const boxGeo = new THREE.BoxGeometry(1.18, 1.18, 1.18);
    const capsuleGeo = new THREE.CapsuleGeometry(0.46, 0.85, 12, 24);
    disposables.push(...letterGeos, sphereGeo, torusGeo, octGeo, boxGeo, capsuleGeo);

    // 4. CANNON-ES 3D RIGID-BODY PHYSICS WORLD
    const world = new CANNON.World();
    world.gravity.set(0, -18, 0);
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.allowSleep = false;

    const physMat = new CANNON.Material('luxury');
    const contactMat = new CANNON.ContactMaterial(physMat, physMat, {
      friction: 0.32,
      restitution: 0.52,
    });
    world.addContactMaterial(contactMat);

    // Invisible Arena Boundaries (Floor, Ceiling, Left, Right, Front, Back)
    const addWall = (pos: [number, number, number], rotAxis?: [number, number, number], angle = 0) => {
      const b = new CANNON.Body({ mass: 0, material: physMat, shape: new CANNON.Plane() });
      b.position.set(...pos);
      if (rotAxis) {
        b.quaternion.setFromAxisAngle(new CANNON.Vec3(...rotAxis), angle);
      }
      world.addBody(b);
    };
    addWall([0, -4.2, 0], [1, 0, 0], -Math.PI / 2); // Floor
    addWall([0, 9.5, 0], [1, 0, 0], Math.PI / 2); // Ceiling
    addWall([-8.5, 0, 0], [0, 1, 0], Math.PI / 2); // Left
    addWall([8.5, 0, 0], [0, 1, 0], -Math.PI / 2); // Right
    addWall([0, 0, -4.2], [0, 1, 0], 0); // Back
    addWall([0, 0, 3.8], [0, 1, 0], Math.PI); // Front glass wall

    // Kinematic Cursor Repulsor Sphere
    const cursorBody = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: physMat,
      shape: new CANNON.Sphere(0.95),
    });
    cursorBody.position.set(0, 20, 0);
    world.addBody(cursorBody);

    const entities: SyncedEntity[] = [];
    const MAX_BODIES = 44;

    const registerEntity = (mesh: THREE.Mesh, body: CANNON.Body) => {
      if (entities.length >= MAX_BODIES) {
        const oldest = entities.shift();
        if (oldest) {
          scene.remove(oldest.mesh);
          world.removeBody(oldest.body);
        }
      }
      body.addEventListener('collide', (ev: { contact: CANNON.ContactEquation }) => {
        const impact = Math.abs(ev.contact.getImpactVelocityAlongNormal());
        if (impact > 2.6) {
          soundEngine.playCollision(Math.min(1, impact / 18));
        }
      });
      scene.add(mesh);
      world.addBody(body);
      entities.push({ mesh, body });
      setBodyCount(entities.length);
    };

    const dropBisue = () => {
      soundEngine.playMorph(1);
      const mats = [
        mirrorChromeMat,
        refractiveGlassMat,
        hyperRoseMat,
        cyberCyanMat,
        holoVioletMat,
      ];
      letterKeys.forEach((key, idx) => {
        const geo = letterGeos[idx];
        const mat = mats[idx % mats.length];
        const mesh = new THREE.Mesh(geo, mat);
        const scale = 1.25;
        mesh.scale.setScalar(scale);

        const halfW = (key === 'I' ? 0.36 : 0.78) * scale;
        const halfH = 1.02 * scale;
        const halfD = 0.36 * scale;

        const body = new CANNON.Body({
          mass: 2.4,
          material: physMat,
          linearDamping: 0.08,
          angularDamping: 0.12,
          shape: new CANNON.Box(new CANNON.Vec3(halfW, halfH, halfD)),
        });

        body.position.set((idx - 2) * 2.25, 3.6 + idx * 0.45, (Math.random() - 0.5) * 0.8);
        body.angularVelocity.set(
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 1.4
        );
        registerEntity(mesh, body);
      });
    };

    const spawnShapes = (count = 8) => {
      soundEngine.playHover();
      for (let i = 0; i < count; i++) {
        const kind = Math.floor(Math.random() * 5);
        const mat = materialsList[Math.floor(Math.random() * materialsList.length)];
        let geo: THREE.BufferGeometry = sphereGeo;
        let shape: CANNON.Shape = new CANNON.Sphere(0.76);

        if (kind === 1) {
          geo = torusGeo;
          shape = new CANNON.Box(new CANNON.Vec3(0.85, 0.85, 0.32));
        } else if (kind === 2) {
          geo = octGeo;
          shape = new CANNON.Sphere(0.78);
        } else if (kind === 3) {
          geo = boxGeo;
          shape = new CANNON.Box(new CANNON.Vec3(0.59, 0.59, 0.59));
        } else if (kind === 4) {
          geo = capsuleGeo;
          shape = new CANNON.Box(new CANNON.Vec3(0.46, 0.88, 0.46));
        }

        const mesh = new THREE.Mesh(geo, mat);
        const body = new CANNON.Body({
          mass: 1.5,
          material: physMat,
          linearDamping: 0.08,
          angularDamping: 0.1,
          shape,
        });

        body.position.set(
          (Math.random() - 0.5) * 10,
          4.0 + Math.random() * 4.5,
          (Math.random() - 0.5) * 2.8
        );
        body.angularVelocity.set(
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4
        );
        registerEntity(mesh, body);
      }
    };

    let shockAnim = 0;
    const triggerExplosionAt = (origin: THREE.Vector3, power = 26) => {
      soundEngine.playShockwave();
      shockRing.position.set(origin.x, -4.1, THREE.MathUtils.clamp(origin.z, -3, 3));
      shockAnim = 1.0;

      entities.forEach(({ body }) => {
        const dx = body.position.x - origin.x;
        const dy = body.position.y - origin.y;
        const dz = body.position.z - origin.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.4;
        const strength = (power / Math.max(dist * 0.65, 0.9)) * body.mass;

        body.applyImpulse(
          new CANNON.Vec3(
            (dx / dist) * strength + (Math.random() - 0.5) * 6,
            Math.abs(dy / dist) * strength * 0.85 + power * 0.55,
            (dz / dist) * strength
          )
        );
        body.angularVelocity.set(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9
        );
      });
    };

    const megaExplode = () => {
      triggerExplosionAt(new THREE.Vector3(0, -2.5, 0), 34);
    };

    let activeMode: GravityMode = 'earth';
    const setGravityMode = (m: GravityMode) => {
      activeMode = m;
      soundEngine.playMorph(2);
      if (m === 'earth') {
        world.gravity.set(0, -18, 0);
        contactMat.restitution = 0.52;
      } else if (m === 'zerog') {
        world.gravity.set(0, 0, 0);
        contactMat.restitution = 0.78;
        entities.forEach(({ body }) => {
          body.applyImpulse(
            new CANNON.Vec3(
              (Math.random() - 0.5) * 6,
              3 + Math.random() * 5,
              (Math.random() - 0.5) * 3
            )
          );
        });
      } else if (m === 'blackhole') {
        world.gravity.set(0, 0, 0);
        contactMat.restitution = 0.4;
      } else if (m === 'bounce') {
        world.gravity.set(0, -20, 0);
        contactMat.restitution = 0.96;
        entities.forEach(({ body }) => {
          body.applyImpulse(new CANNON.Vec3((Math.random() - 0.5) * 8, 16, 0));
        });
      }
    };

    const resetStage = () => {
      while (entities.length > 0) {
        const item = entities.pop();
        if (item) {
          scene.remove(item.mesh);
          world.removeBody(item.body);
        }
      }
      dropBisue();
      spawnShapes(12);
    };

    controlsRef.current = {
      setGravityMode,
      spawnShapes,
      dropBisue,
      megaExplode,
      resetStage,
    };

    // Initial dramatic drop!
    dropBisue();
    spawnShapes(12);

    // 5. RAYCAST 3D GRAB, DRAG & FLING INTERACTION
    const raycaster = new THREE.Raycaster();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const ndc = new THREE.Vector2(0, 0);
    const pointerWorld = new THREE.Vector3(0, 0, 0);
    let grabbedEntity: SyncedEntity | null = null;
    let pointerVelocity = 0;
    let lastNdcX = 0;

    const onPointerMove = (e: PointerEvent) => {
      ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
      ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      pointerVelocity = Math.min(2.0, Math.abs(ndc.x - lastNdcX) * 24);
      lastNdcX = ndc.x;

      raycaster.setFromCamera(ndc, camera);
      raycaster.ray.intersectPlane(dragPlane, pointerWorld);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if ((e.target as HTMLElement)?.closest('button, nav, header')) return;

      ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
      ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      const meshes = entities.map((en) => en.mesh);
      const hits = raycaster.intersectObjects(meshes, false);

      if (hits.length > 0) {
        const hitMesh = hits[0].object as THREE.Mesh;
        const found = entities.find((en) => en.mesh === hitMesh) || null;
        if (found) {
          grabbedEntity = found;
          dragPlane.setFromNormalAndCoplanarPoint(
            new THREE.Vector3(0, 0, 1),
            hits[0].point
          );
          raycaster.ray.intersectPlane(dragPlane, pointerWorld);
          setCursorState({ label: 'FLING', active: true, accent: '#fef08a' });
          soundEngine.playHover();
        }
      } else {
        // Clicked empty space -> fire radial shockwave at projected Z=0 plane!
        dragPlane.set(new THREE.Vector3(0, 0, 1), 0);
        raycaster.ray.intersectPlane(dragPlane, pointerWorld);
        triggerExplosionAt(pointerWorld, 22);
      }
    };

    const onPointerUp = () => {
      if (grabbedEntity) {
        grabbedEntity = null;
        dragPlane.set(new THREE.Vector3(0, 0, 1), 0);
        setCursorState({ label: 'GRAB', active: false, accent: '#fb7185' });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        megaExplode();
      }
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
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);

    // Kinetic Typography Canvas Wall Renderer
    let marqueeScroll = 0;
    let smoothedEnergy = 0;

    const drawKineticWall = (elapsed: number, energy: number) => {
      if (!wallCtx) return;
      const w = wallCanvas.width;
      const h = wallCanvas.height;
      wallCtx.clearRect(0, 0, w, h);

      const rows = [
        { text: 'BISUE LAB • KINETIC GRAVITY • ', y: 230, dir: 1, fill: false, color: 'rgba(76, 242, 255, 0.22)' },
        { text: 'THROW • COLLIDE • REFRACT • ', y: 520, dir: -1, fill: true, color: 'rgba(192, 132, 252, 0.13)' },
        { text: 'RIGID BODY 3D PLAYGROUND • ', y: 810, dir: 1, fill: false, color: 'rgba(244, 63, 142, 0.22)' },
      ];

      const skew = Math.sin(elapsed * 1.4) * 0.08 + (ndc.x * 0.18) + Math.min(energy * 0.002, 0.28);

      rows.forEach((row, idx) => {
        wallCtx.save();
        wallCtx.font = '800 168px "Syne", "Space Grotesk", sans-serif';
        wallCtx.textBaseline = 'middle';
        const offset = ((marqueeScroll * row.dir * (1 + idx * 0.2)) % 1400);
        wallCtx.setTransform(1, 0, skew * row.dir, 1 + Math.min(energy * 0.0012, 0.22), offset, row.y);

        const repeated = row.text + row.text + row.text;
        if (row.fill) {
          wallCtx.fillStyle = row.color;
          wallCtx.fillText(repeated, -1400, 0);
        } else {
          wallCtx.strokeStyle = row.color;
          wallCtx.lineWidth = 3;
          wallCtx.strokeText(repeated, -1400, 0);
        }
        wallCtx.restore();
      });

      wallTex.needsUpdate = true;
    };

    const clock = new THREE.Clock();
    let frameIdx = 0;
    let rafId = 0;

    const animate = () => {
      const dt = Math.min(clock.getDelta(), 0.033);
      const elapsed = clock.getElapsedTime();

      // Grabbed spring force OR passive kinematic cursor collider
      if (grabbedEntity) {
        cursorBody.position.set(0, 25, 0); // Move passive sphere out of the way while dragging
        const b = grabbedEntity.body;
        const stiffness = 62;
        const damping = 7.5;
        const fx = (pointerWorld.x - b.position.x) * stiffness - b.velocity.x * damping;
        const fy = (pointerWorld.y - b.position.y) * stiffness - b.velocity.y * damping;
        const fz = (pointerWorld.z - b.position.z) * stiffness - b.velocity.z * damping;
        b.applyForce(new CANNON.Vec3(fx * b.mass, fy * b.mass, fz * b.mass));
      } else {
        cursorBody.position.set(
          THREE.MathUtils.clamp(pointerWorld.x, -8, 8),
          THREE.MathUtils.clamp(pointerWorld.y, -3.5, 8),
          0
        );
      }

      // Black Hole central magnetic vortex force
      if (activeMode === 'blackhole') {
        const center = new CANNON.Vec3(0, 1.0, 0);
        entities.forEach(({ body }) => {
          const dx = center.x - body.position.x;
          const dy = center.y - body.position.y;
          const dz = center.z - body.position.z;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.25;
          const pull = 28 * body.mass;
          // Tangential swirl + inward pull
          body.applyForce(
            new CANNON.Vec3(
              (dx / dist) * pull - (dz / dist) * 7,
              (dy / dist) * pull,
              (dz / dist) * pull + (dx / dist) * 7
            )
          );
          body.velocity.scale(0.975, body.velocity);
        });
      }

      world.step(1 / 60, dt, 3);

      // Sync Three.js meshes & compute total kinetic energy
      let totalSpeed = 0;
      for (let i = 0; i < entities.length; i++) {
        const { mesh, body } = entities[i];
        mesh.position.set(body.position.x, body.position.y, body.position.z);
        mesh.quaternion.set(
          body.quaternion.x,
          body.quaternion.y,
          body.quaternion.z,
          body.quaternion.w
        );
        totalSpeed += body.velocity.length();
      }

      smoothedEnergy = THREE.MathUtils.lerp(
        smoothedEnergy,
        totalSpeed + pointerVelocity * 25,
        0.08
      );
      pointerVelocity *= 0.92;
      marqueeScroll += 2.2 + smoothedEnergy * 0.08;

      // Redraw kinetic background wall every 2 frames for silky 60fps
      frameIdx++;
      if (frameIdx % 2 === 0) {
        drawKineticWall(elapsed, smoothedEnergy);
      }

      // Animate floor shockwave ring
      if (shockAnim > 0.01) {
        shockAnim = THREE.MathUtils.lerp(shockAnim, 0, 0.09);
        const s = 1 + (1 - shockAnim) * 9.5;
        shockRing.scale.setScalar(s);
        shockRingMat.opacity = shockAnim * 0.85;
      } else {
        shockRingMat.opacity = 0;
      }

      // Subtle camera parallax
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, ndc.x * 0.9, 0.05);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 2.4 + ndc.y * 0.55, 0.05);
      camera.lookAt(0, 0.2, 0);

      post.composer.render();
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);

      disposables.forEach((d) => d.dispose());
      post.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [setCursorState]);

  const handleModeChange = (m: GravityMode) => {
    setMode(m);
    controlsRef.current?.setGravityMode(m);
  };

  return (
    <section
      className="relative h-full w-full overflow-hidden select-none"
      onMouseEnter={() => setCursorState({ label: 'GRAB', active: false, accent: '#fb7185' })}
    >
      {/* 3D Physics & Refractive Kinetic Typo Canvas */}
      <div ref={mountRef} className="absolute inset-0 z-0" />

      {/* Top-Left Experiment Title & Guide */}
      <div className="pointer-events-none absolute left-5 top-20 z-20 max-w-sm sm:left-8 sm:top-24">
        <div className="font-mono text-[10px] tracking-[0.26em] text-rose-300/85">
          EXP 03 // RIGID-BODY 3D • {bodyCount} ACTIVE BODIES
        </div>
        <h1 className="mt-1 font-display text-2xl font-extrabold tracking-wide text-white sm:text-3xl">
          GRAVITY & KINETIC LAB
        </h1>
        <p className="mt-1 break-keep text-xs leading-relaxed text-slate-300/85">
          입체 <strong className="text-amber-200">BISUE</strong> 글자와 오브젝트를{' '}
          <strong className="text-rose-300">마우스로 집어 던지거나</strong>, 빈 공간을 클릭해 충격파를 터뜨려 보세요.
        </p>
      </div>

      {/* Bottom Interactive Physics Control Dock */}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex flex-col items-center gap-2.5 px-4 sm:bottom-6">
        {/* Gravity Environment Switcher */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl glass-panel p-1.5 sm:rounded-full">
          <button
            type="button"
            onClick={() => handleModeChange('earth')}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[10px] font-bold tracking-wider transition ${
              mode === 'earth'
                ? 'bg-white/15 text-cyan-200 border border-cyan-300/40 shadow-[0_0_16px_rgba(76,242,255,0.2)]'
                : 'text-white/60 hover:text-white border border-transparent'
            }`}
          >
            <Globe2 className="h-3.5 w-3.5" />
            <span>EARTH 1G</span>
          </button>

          <button
            type="button"
            onClick={() => handleModeChange('zerog')}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[10px] font-bold tracking-wider transition ${
              mode === 'zerog'
                ? 'bg-white/15 text-violet-200 border border-violet-300/40 shadow-[0_0_16px_rgba(168,85,247,0.25)]'
                : 'text-white/60 hover:text-white border border-transparent'
            }`}
          >
            <Feather className="h-3.5 w-3.5" />
            <span>ZERO-G</span>
          </button>

          <button
            type="button"
            onClick={() => handleModeChange('blackhole')}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[10px] font-bold tracking-wider transition ${
              mode === 'blackhole'
                ? 'bg-white/15 text-fuchsia-200 border border-fuchsia-300/40 shadow-[0_0_16px_rgba(232,121,249,0.28)]'
                : 'text-white/60 hover:text-white border border-transparent'
            }`}
          >
            <Magnet className="h-3.5 w-3.5" />
            <span>BLACK HOLE</span>
          </button>

          <button
            type="button"
            onClick={() => handleModeChange('bounce')}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[10px] font-bold tracking-wider transition ${
              mode === 'bounce'
                ? 'bg-white/15 text-amber-200 border border-amber-300/40 shadow-[0_0_16px_rgba(254,240,138,0.25)]'
                : 'text-white/60 hover:text-white border border-transparent'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>HYPER BOUNCE</span>
          </button>
        </div>

        {/* Object Spawners & Detonation Bar */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => controlsRef.current?.dropBisue()}
            onMouseEnter={() => setCursorState({ label: 'DROP', active: true, accent: '#4cf2ff' })}
            onMouseLeave={() => setCursorState({ label: 'GRAB', active: false })}
            className="flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-1.5 font-mono text-[10px] font-bold tracking-wider text-cyan-200 transition hover:border-cyan-300/50 hover:text-white"
          >
            <Type className="h-3.5 w-3.5" />
            <span>DROP &quot;BISUE&quot;</span>
          </button>

          <button
            type="button"
            onClick={() => controlsRef.current?.spawnShapes(8)}
            onMouseEnter={() => setCursorState({ label: 'SPAWN', active: true, accent: '#c084fc' })}
            onMouseLeave={() => setCursorState({ label: 'GRAB', active: false })}
            className="flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-1.5 font-mono text-[10px] font-bold tracking-wider text-violet-200 transition hover:border-violet-300/50 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>SPAWN TOYS</span>
          </button>

          <button
            type="button"
            onClick={() => controlsRef.current?.megaExplode()}
            onMouseEnter={() => setCursorState({ label: 'BOOM', active: true, accent: '#f43f8e' })}
            onMouseLeave={() => setCursorState({ label: 'GRAB', active: false })}
            className="flex items-center gap-1.5 rounded-full border border-rose-400/45 bg-rose-500/20 px-4 py-1.5 font-mono text-[10px] font-bold tracking-wider text-rose-100 shadow-[0_0_20px_rgba(244,63,142,0.3)] transition hover:bg-rose-500/35"
          >
            <Bomb className="h-3.5 w-3.5" />
            <span>EXPLODE [SPACE]</span>
          </button>

          <button
            type="button"
            onClick={() => controlsRef.current?.resetStage()}
            className="flex items-center gap-1 rounded-full glass-pill px-3 py-1.5 font-mono text-[10px] text-white/65 transition hover:text-white"
            aria-label="스테이지 초기화"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>RESET</span>
          </button>
        </div>
      </div>
    </section>
  );
};
