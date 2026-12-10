import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * Generates a high-contrast iridescent studio environment cubemap via PMREMGenerator
 * so chrome, glass, and metallic objects gleam with cyan, violet, magenta, and pearl highlights.
 */
export function createLuxuryStudioEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#04050a');

  const panels: Array<{ pos: [number, number, number]; scale: [number, number, number]; color: string; intensity: number }> = [
    { pos: [0, 14, 0], scale: [18, 0.4, 10], color: '#e2e8f0', intensity: 1.9 },
    { pos: [-14, 5, 8], scale: [0.5, 10, 14], color: '#4cf2ff', intensity: 2.2 },
    { pos: [14, 4, -6], scale: [0.5, 10, 14], color: '#f43f8e', intensity: 2.0 },
    { pos: [0, -10, 10], scale: [16, 0.5, 8], color: '#9d5cff', intensity: 1.8 },
    { pos: [8, 9, 12], scale: [6, 4, 0.5], color: '#fef08a', intensity: 1.5 },
  ];

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  for (const p of panels) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.color).multiplyScalar(p.intensity),
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...p.pos);
    mesh.scale.set(...p.scale);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    geometries.push(geo);
    materials.push(mat);
  }

  const rt = pmrem.fromScene(envScene, 0.065);
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  pmrem.dispose();

  return rt.texture;
}

/**
 * Custom Chromatic Aberration + Vignette Post-Processing Shader
 */
export const LuxuryLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAberration: { value: 0.0022 },
    uVignette: { value: 0.36 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAberration;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec2 dir = vUv - vec2(0.5);
      float dist = length(dir);
      vec2 offset = dir * dist * uAberration;

      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;

      vec3 col = vec3(r, g, b);
      float vig = smoothstep(0.95, 0.25, dist * (0.65 + uVignette));
      col *= mix(0.68, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface PostStack {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  lensPass: ShaderPass;
  resize: (w: number, h: number) => void;
  dispose: () => void;
}

export function createLuxuryPostStack(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  options?: { bloomStrength?: number; bloomRadius?: number; bloomThreshold?: number; aberration?: number }
): PostStack {
  const w = window.innerWidth;
  const h = window.innerHeight;

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  composer.setSize(w, h);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(w, h),
    options?.bloomStrength ?? 0.34,
    options?.bloomRadius ?? 0.45,
    options?.bloomThreshold ?? 0.58
  );
  composer.addPass(bloomPass);

  const lensPass = new ShaderPass(LuxuryLensShader);
  lensPass.uniforms.uAberration.value = options?.aberration ?? 0.0024;
  composer.addPass(lensPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    composer,
    bloomPass,
    lensPass,
    resize: (nw: number, nh: number) => {
      composer.setSize(nw, nh);
      bloomPass.setSize(nw, nh);
    },
    dispose: () => {
      composer.dispose();
    },
  };
}
