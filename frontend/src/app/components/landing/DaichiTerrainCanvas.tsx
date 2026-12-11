"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import * as THREE from "three";

interface DaichiTerrainCanvasProps {
  scrollProgressRef: MutableRefObject<number>;
}

/**
 * RECOMMENDED FOR TRUE PHOTOREALISM (AHS Hotel Assets technique):
 * Place a crisp landscape photo (e.g. golden-hour Bangladeshi rice fields) at
 * `frontend/public/images/daichi-hero.jpg` and set:
 *   const HERO_IMAGE_SRC: string | null = "/images/daichi-hero.jpg";
 *
 * Leave as `null` to run the upgraded built-in 3D scene (reflective paddy water,
 * 9,500 wind-swept rice stalks, horizon tree silhouettes, birds, and parting mist).
 */
const HERO_IMAGE_SRC: string | null = "/daichi-hero.jpg";

/* -------------------------------------------------------------------------- */
/*  Shared Shaders (Sky, Volumetric Parting Mist, 2.5D Photo Parallax)        */
/* -------------------------------------------------------------------------- */
const MIST_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MIST_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSeed;
  varying vec2 vUv;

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
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    float n = fbm(vec2(uv.x * 3.2 + uTime * 0.03 + uSeed, uv.y * 2.1 + uSeed));
    float edgeX = smoothstep(0.0, 0.28, uv.x) * smoothstep(1.0, 0.72, uv.x);
    float edgeY = smoothstep(0.0, 0.35, uv.y) * smoothstep(1.0, 0.55, uv.y);
    float alpha = smoothstep(0.32, 0.76, n) * edgeX * edgeY * uOpacity;
    gl_FragColor = vec4(0.972, 0.958, 0.928, alpha);
  }
`;

const PHOTO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PHOTO_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTexture;
  uniform vec2 uViewport;
  uniform vec2 uImageSize;
  uniform vec2 uPointer;
  uniform float uScroll;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    // Aspect-ratio-preserving cover crop with subtle zoom headroom
    float viewAspect = uViewport.x / max(1.0, uViewport.y);
    float imgAspect = uImageSize.x / max(1.0, uImageSize.y);
    vec2 scale = vec2(1.0);
    if (viewAspect > imgAspect) {
      scale.y = imgAspect / viewAspect;
    } else {
      scale.x = viewAspect / imgAspect;
    }

    // Gentle optical dolly-in as the user scrolls through the arch
    float zoom = 1.08 + uScroll * 0.14;
    vec2 uv = (vUv - 0.5) * (scale / zoom) + 0.5;

    // 2.5D depth parallax: foreground crops shift slightly more than distant sky
    float depth = smoothstep(0.85, 0.12, vUv.y);
    uv.x += uPointer.x * (0.012 + depth * 0.018);
    uv.y += uPointer.y * (0.008 + depth * 0.012) - uScroll * 0.035;

    // Subtle organic wind ripple strictly across lower field foliage
    float canopyMask = smoothstep(0.56, 0.18, vUv.y);
    float breeze = sin(vUv.x * 16.0 + uTime * 1.4) * cos(vUv.y * 10.0 - uTime * 0.9);
    uv.x += breeze * 0.0014 * canopyMask;

    vec4 col = texture2D(uTexture, clamp(uv, 0.001, 0.999));

    // Warm golden-hour atmospheric lift near top horizon
    float sunWash = smoothstep(0.45, 0.95, vUv.y) * 0.08;
    col.rgb = mix(col.rgb, vec3(0.98, 0.94, 0.86), sunWash);

    gl_FragColor = col;
  }
`;

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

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
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 zenith  = vec3(0.76, 0.83, 0.86); // Clear morning sky blue-mist
    vec3 midSky  = vec3(0.92, 0.91, 0.87); // Soft warm parchment
    vec3 horizon = vec3(0.97, 0.89, 0.77); // Golden sunrise glow

    vec3 col = mix(horizon, midSky, smoothstep(0.08, 0.48, vUv.y));
    col = mix(col, zenith, smoothstep(0.45, 1.0, vUv.y));

    // Soft layered high-altitude clouds
    float cloudNoise = fbm(vec2(vUv.x * 4.5 + uTime * 0.008, vUv.y * 6.0));
    float cloudBand = smoothstep(0.32, 0.65, vUv.y) * smoothstep(0.95, 0.62, vUv.y);
    float cloudMask = smoothstep(0.48, 0.78, cloudNoise) * cloudBand;
    col = mix(col, vec3(0.99, 0.97, 0.93), cloudMask * 0.65);

    // Golden-hour sun disc & scattering halo
    float sunDist = distance(vUv, vec2(0.55, 0.36));
    col += vec3(1.0, 0.74, 0.46) * exp(-sunDist * 5.0) * 0.42;
    col = mix(col, vec3(1.0, 0.97, 0.90), smoothstep(0.055, 0.012, sunDist) * 0.85);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const WATER_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uFogColor;
  varying vec3 vWorldPos;

  void main() {
    vec2 p = vWorldPos.xz;
    float ripple1 = sin(p.x * 2.8 + uTime * 1.1) * cos(p.y * 3.1 - uTime * 0.85);
    float ripple2 = sin(p.x * 6.4 - uTime * 1.5 + p.y * 4.2) * 0.5;
    vec3 normal = normalize(vec3((ripple1 + ripple2) * 0.045, 1.0, (ripple1 - ripple2) * 0.045));

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 sunDir = normalize(vec3(0.24, 0.32, -0.92));

    float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.2);
    vec3 shallowTint = vec3(0.16, 0.27, 0.22);
    vec3 skyReflect  = vec3(0.93, 0.88, 0.79);
    vec3 col = mix(shallowTint, skyReflect, clamp(fresnel * 0.88 + 0.16, 0.0, 1.0));

    // Shimmering sunlit path reflected across flooded paddy pools
    vec3 halfVec = normalize(sunDir + viewDir);
    float spec = pow(max(dot(normal, halfVec), 0.0), 90.0);
    col += vec3(1.0, 0.92, 0.74) * spec * 1.15;

    float dist = length(cameraPosition - vWorldPos);
    float fog = 1.0 - exp(-pow(dist * 0.032, 1.8));
    gl_FragColor = vec4(mix(col, uFogColor, clamp(fog, 0.0, 1.0)), 0.92);
  }
`;

const RICE_VERTEX_SHADER = /* glsl */ `
  attribute float aRandom;
  uniform float uTime;
  varying float vTip;
  varying float vRandom;
  varying vec3 vWorldPos;

  void main() {
    vTip = uv.y;
    vRandom = aRandom;

    vec3 pos = position;
    vec4 baseWorld = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);

    // Rolling gusts travelling diagonally across the paddy field
    float wave = sin(baseWorld.x * 0.45 + baseWorld.z * 0.35 + uTime * 1.85 + aRandom * 6.28);
    float gust = sin(baseWorld.x * 0.14 - baseWorld.z * 0.18 + uTime * 0.85) * 0.6 + 0.4;
    float bend = (wave * 0.14 + gust * 0.12) * uv.y * uv.y;

    pos.x += bend;
    pos.z += bend * 0.55;

    vec4 worldPos = modelMatrix * instanceMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const RICE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uFogColor;
  varying float vTip;
  varying float vRandom;
  varying vec3 vWorldPos;

  void main() {
    vec3 rootColor  = vec3(0.11, 0.21, 0.14);
    vec3 leafColor  = mix(vec3(0.24, 0.42, 0.23), vec3(0.36, 0.52, 0.26), vRandom);
    vec3 goldenHead = vec3(0.84, 0.76, 0.45);

    vec3 col = mix(rootColor, leafColor, smoothstep(0.0, 0.65, vTip));
    // Sun-kissed golden rice grain tips on taller stalks
    float ripe = smoothstep(0.62, 1.0, vTip) * smoothstep(0.35, 0.95, vRandom);
    col = mix(col, goldenHead, ripe * 0.72);

    // Subtle warm backlit translucency near tips
    col += vec3(0.20, 0.18, 0.08) * vTip * vTip;

    float dist = length(cameraPosition - vWorldPos);
    float fog = 1.0 - exp(-pow(dist * 0.036, 1.75));
    gl_FragColor = vec4(mix(col, uFogColor, clamp(fog, 0.0, 1.0)), 1.0);
  }
`;

/* -------------------------------------------------------------------------- */
/*  Deterministic Valley + Paddy Basin Height Function                        */
/* -------------------------------------------------------------------------- */
function getTerrainHeight(x: number, z: number): number {
  const valleySide = Math.max(0, (Math.abs(x) - 3.6) * 0.22);
  const hills =
    Math.sin(x * 0.17 + 0.8) * Math.cos(z * 0.13 - 0.5) * 1.15 +
    Math.sin(x * 0.34 - z * 0.26) * 0.32 +
    Math.max(0, (-z - 12) * 0.14);

  const raw = valleySide * valleySide * 0.36 + hills;

  // Step the lowland into flat paddy basins + subtle earth bunds around y = 0
  const terraceScale = 1.85;
  const stepped = Math.floor(raw * terraceScale) / terraceScale;
  const frac = raw * terraceScale - Math.floor(raw * terraceScale);
  const smoothTerrace = stepped + Math.min(1, frac / 0.26) * (1 / terraceScale) * 0.22;

  // Carve calm shallow water channels through the center valley floor
  const channel = Math.exp(-Math.pow((x - Math.sin(z * 0.14) * 2.4) * 0.38, 2)) * 0.78;
  return raw * 0.45 + smoothTerrace * 0.55 - channel - 0.18;
}

function createRiceBladeGeometry(): THREE.BufferGeometry {
  const levels = [
    { y: 0.0, halfW: 0.036, z: 0.0 },
    { y: 0.28, halfW: 0.028, z: 0.018 },
    { y: 0.58, halfW: 0.016, z: 0.068 },
    { y: 0.88, halfW: 0.003, z: 0.155 },
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  levels.forEach((lv, i) => {
    const v = i / (levels.length - 1);
    positions.push(-lv.halfW, lv.y, lv.z, lv.halfW, lv.y, lv.z);
    uvs.push(0, v, 1, v);
  });

  for (let s = 0; s < levels.length - 1; s++) {
    const i0 = s * 2;
    const i1 = i0 + 1;
    const i2 = i0 + 2;
    const i3 = i0 + 3;
    indices.push(i0, i1, i2, i1, i3, i2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createTreeSilhouetteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  // Soft misty village tree & palm grove silhouette
  ctx.clearRect(0, 0, 256, 256);
  const grad = ctx.createLinearGradient(0, 40, 0, 240);
  grad.addColorStop(0, "rgba(42, 66, 52, 0.85)");
  grad.addColorStop(1, "rgba(26, 44, 34, 0.95)");
  ctx.fillStyle = grad;

  // Trunk
  ctx.fillRect(122, 130, 12, 118);

  // Organic banyan / mango canopy puffs
  const puffs = [
    [128, 118, 56],
    [88, 134, 42],
    [168, 132, 44],
    [106, 94, 40],
    [152, 98, 38],
    [128, 78, 34],
  ];
  puffs.forEach(([cx, cy, r]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export default function DaichiTerrainCanvas({
  scrollProgressRef,
}: DaichiTerrainCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.toneMapping = HERO_IMAGE_SRC
      ? THREE.NoToneMapping
      : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fogColor = new THREE.Color("#EFE9DC");
    scene.background = fogColor;

    const camera = new THREE.PerspectiveCamera(
      42,
      host.clientWidth / Math.max(1, host.clientHeight),
      0.1,
      140
    );
    camera.position.set(0, 2.35, 11.5);

    const disposables: { dispose: () => void }[] = [];

    // Shared volumetric parting mist planes (used in BOTH photo mode and 3D mode)
    const mistGeo = new THREE.PlaneGeometry(18, 6.2);
    disposables.push(mistGeo);
    const mistSpecs = [
      { x: -2.6, y: 2.3, z: 5.5, seed: 1.4, opacity: 0.46, dir: -1 },
      { x: 2.8, y: 2.1, z: 4.4, seed: 5.2, opacity: 0.42, dir: 1 },
      { x: 0.0, y: 2.0, z: -7.0, seed: 9.1, opacity: 0.28, dir: -0.35 },
    ];

    const mistLayers = mistSpecs.map((spec) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: MIST_VERTEX_SHADER,
        fragmentShader: MIST_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: spec.opacity },
          uSeed: { value: spec.seed },
        },
      });
      disposables.push(mat);
      const mesh = new THREE.Mesh(mistGeo, mat);
      mesh.position.set(spec.x, spec.y, spec.z);
      scene.add(mesh);
      return { mesh, mat, spec };
    });

    // Sunlit floating pollen / golden dust motes
    const moteCount = 140;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (Math.random() - 0.5) * 20;
      motePositions[i * 3 + 1] = 0.6 + Math.random() * 5.2;
      motePositions[i * 3 + 2] = -12 + Math.random() * 22;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: new THREE.Color("#FFF4DC"),
      size: 0.075,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);
    disposables.push(moteGeo, moteMat);

    // Optional update hooks depending on active mode
    let photoUniforms: Record<string, THREE.IUniform> | null = null;
    let skyMat: THREE.ShaderMaterial | null = null;
    let waterMat: THREE.ShaderMaterial | null = null;
    let riceMat: THREE.ShaderMaterial | null = null;
    const birds: { group: THREE.Group; leftWing: THREE.Mesh; rightWing: THREE.Mesh; speed: number; baseY: number; phase: number }[] = [];

    if (HERO_IMAGE_SRC) {
      /* -------------------------------------------------------------------- */
      /*  MODE A: PHOTOREALISTIC 2.5D WEBGL PHOTO + PARTING 3D MIST           */
      /* -------------------------------------------------------------------- */
      const loader = new THREE.TextureLoader();
      const photoUniformObj: Record<string, THREE.IUniform> = {
        uTexture: { value: null },
        uViewport: { value: new THREE.Vector2(host.clientWidth, host.clientHeight) },
        uImageSize: { value: new THREE.Vector2(1920, 1080) },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uScroll: { value: 0 },
        uTime: { value: 0 },
      };
      photoUniforms = photoUniformObj;

      const photoGeo = new THREE.PlaneGeometry(2, 2);
      const photoMat = new THREE.ShaderMaterial({
        vertexShader: PHOTO_VERTEX_SHADER,
        fragmentShader: PHOTO_FRAGMENT_SHADER,
        uniforms: photoUniformObj,
        depthWrite: false,
      });

      // Keep the photo fixed cleanly behind the 3D mist and dust particles
      const photoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const photoScene = new THREE.Scene();
      photoScene.add(new THREE.Mesh(photoGeo, photoMat));
      disposables.push(photoGeo, photoMat);

      loader.load(HERO_IMAGE_SRC, (tex) => {
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        photoUniformObj.uTexture.value = tex;
        if (tex.image?.width && tex.image?.height) {
          photoUniformObj.uImageSize.value.set(tex.image.width, tex.image.height);
        }
        disposables.push(tex);
      });

      // Attach overlay render target reference on scene userData
      scene.userData.photoScene = photoScene;
      scene.userData.photoCamera = photoCamera;
      scene.background = null;
      renderer.autoClear = false;
    } else {
      /* -------------------------------------------------------------------- */
      /*  MODE B: UPGRADED LIVING 3D PADDY VALLEY (WATER + RICE + TREES)      */
      /* -------------------------------------------------------------------- */
      const sunLight = new THREE.DirectionalLight("#FFF0D4", 1.7);
      sunLight.position.set(12, 16, -24);
      scene.add(sunLight);

      const hemiLight = new THREE.HemisphereLight("#DCE6E3", "#2A3E32", 0.95);
      scene.add(hemiLight);

      // 1) Golden-hour sky with soft painted cloud bands
      const skyGeo = new THREE.PlaneGeometry(130, 62);
      skyMat = new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        uniforms: { uTime: { value: 0 } },
        depthWrite: false,
      });
      const skyMesh = new THREE.Mesh(skyGeo, skyMat);
      skyMesh.position.set(0, 14, -42);
      scene.add(skyMesh);
      disposables.push(skyGeo, skyMat);

      // 2) Sculpted paddy soil & grassy embankments (CPU heights for exact foliage placement)
      const terrainGeo = new THREE.PlaneGeometry(60, 60, 140, 140);
      terrainGeo.rotateX(-Math.PI / 2);
      const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(posAttr.count * 3);
      const cWetSoil = new THREE.Color("#3D372C");
      const cLush = new THREE.Color("#2D4A38");
      const cSage = new THREE.Color("#56704A");
      const cGold = new THREE.Color("#9B9565");
      const tmp = new THREE.Color();

      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i) - 6;
        const vy = getTerrainHeight(vx, vz);
        posAttr.setY(i, vy);

        if (vy < 0.08) {
          tmp.copy(cWetSoil).lerp(cLush, Math.max(0, (vy + 0.35) / 0.43));
        } else if (vy < 1.3) {
          tmp.copy(cLush).lerp(cSage, (vy - 0.08) / 1.22);
        } else {
          tmp.copy(cSage).lerp(cGold, Math.min(1, (vy - 1.3) / 2.6));
        }
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      terrainGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      terrainGeo.computeVertexNormals();

      const terrainMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02,
      });
      const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
      terrainMesh.position.set(0, 0, -6);
      scene.add(terrainMesh);
      scene.fog = new THREE.FogExp2("#EFE9DC", 0.028);
      disposables.push(terrainGeo, terrainMat);

      // 3) Reflective flooded paddy water plane
      const waterGeo = new THREE.PlaneGeometry(54, 54);
      waterGeo.rotateX(-Math.PI / 2);
      waterMat = new THREE.ShaderMaterial({
        vertexShader: WATER_VERTEX_SHADER,
        fragmentShader: WATER_FRAGMENT_SHADER,
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uFogColor: { value: fogColor },
        },
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.set(0, 0.01, -6);
      scene.add(waterMesh);
      disposables.push(waterGeo, waterMat);

      // 4) 9,500 Instanced Swaying Rice Stalks hugging the terraced paddies
      const bladeCount = 9500;
      const bladeGeo = createRiceBladeGeometry();
      const randoms = new Float32Array(bladeCount);
      for (let i = 0; i < bladeCount; i++) randoms[i] = Math.random();
      bladeGeo.setAttribute("aRandom", new THREE.InstancedBufferAttribute(randoms, 1));

      riceMat = new THREE.ShaderMaterial({
        vertexShader: RICE_VERTEX_SHADER,
        fragmentShader: RICE_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uFogColor: { value: fogColor },
        },
      });

      const riceMesh = new THREE.InstancedMesh(bladeGeo, riceMat, bladeCount);
      const dummy = new THREE.Object3D();
      let placed = 0;
      let attempts = 0;

      while (placed < bladeCount && attempts < bladeCount * 5) {
        attempts++;
        // Concentrate stalks densely through the foreground & midground frame
        const rx = (Math.random() - 0.5) * 26;
        const rz = 9.5 - Math.pow(Math.random(), 0.78) * 28;
        const ry = getTerrainHeight(rx, rz);

        // Grow along wet paddy edges & embankments, leaving open mirror water pools
        if (ry < -0.06 || ry > 2.4) continue;

        const scaleH = 0.62 + Math.random() * 0.75;
        dummy.position.set(rx, ry - 0.02, rz);
        dummy.rotation.set(
          (Math.random() - 0.5) * 0.25,
          Math.random() * Math.PI * 2,
          (Math.random() - 0.5) * 0.25
        );
        dummy.scale.set(0.85 + Math.random() * 0.45, scaleH, 1);
        dummy.updateMatrix();
        riceMesh.setMatrixAt(placed, dummy.matrix);
        placed++;
      }
      riceMesh.count = placed;
      riceMesh.instanceMatrix.needsUpdate = true;
      scene.add(riceMesh);
      disposables.push(bladeGeo, riceMat);

      // 5) Distant misty village tree & banyan silhouettes along the ridges for natural scale
      const treeTex = createTreeSilhouetteTexture();
      const treeMat = new THREE.SpriteMaterial({
        map: treeTex,
        transparent: true,
        opacity: 0.72,
        fog: true,
        depthWrite: false,
      });
      disposables.push(treeTex, treeMat);

      const treeCoords = [
        [-11.5, -13], [-8.8, -16], [-6.2, -19], [-3.4, -22],
        [4.2, -21], [7.5, -17], [10.8, -14], [13.5, -11],
        [-13.5, -8], [12.4, -7], [-1.2, -24], [1.9, -25],
      ];
      treeCoords.forEach(([tx, tz], idx) => {
        const sprite = new THREE.Sprite(treeMat);
        const ty = getTerrainHeight(tx, tz);
        const size = 2.6 + (idx % 3) * 0.95;
        sprite.position.set(tx, ty + size * 0.44, tz);
        sprite.scale.set(size * 1.15, size, 1);
        scene.add(sprite);
      });

      // 6) Distant gliding birds across the sunlit valley sky
      const wingGeo = new THREE.PlaneGeometry(0.28, 0.06);
      wingGeo.translate(0.14, 0, 0);
      const birdMat = new THREE.MeshBasicMaterial({
        color: "#2E3A33",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      });
      disposables.push(wingGeo, birdMat);

      for (let i = 0; i < 6; i++) {
        const group = new THREE.Group();
        const leftWing = new THREE.Mesh(wingGeo, birdMat);
        const rightWing = new THREE.Mesh(wingGeo, birdMat);
        rightWing.scale.x = -1;
        group.add(leftWing, rightWing);
        const baseY = 3.6 + (i % 3) * 0.75;
        group.position.set(-12 + i * 4.5, baseY, -11 - (i % 3) * 4);
        scene.add(group);
        birds.push({
          group,
          leftWing,
          rightWing,
          speed: 0.48 + (i % 3) * 0.14,
          baseY,
          phase: i * 1.3,
        });
      }
    }

    // Smooth pointer parallax tracking
    const pointer = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.targetY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const onResize = () => {
      if (!host) return;
      const w = host.clientWidth;
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (photoUniforms) {
        (photoUniforms.uViewport.value as THREE.Vector2).set(w, h);
      }
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(host);

    const clock = new THREE.Clock();
    let rafId = 0;
    let smoothedScroll = 0;

    const animate = () => {
      const elapsed = prefersReducedMotion ? 0 : clock.getElapsedTime();
      const targetScroll = scrollProgressRef.current;
      smoothedScroll += (targetScroll - smoothedScroll) * 0.08;

      pointer.currentX += (pointer.targetX - pointer.currentX) * 0.045;
      pointer.currentY += (pointer.targetY - pointer.currentY) * 0.045;

      // Foreground mist parts cleanly outward as the user scrolls through the arch
      mistLayers.forEach(({ mesh, mat, spec }, idx) => {
        mat.uniforms.uTime.value = elapsed;
        const partOffset =
          idx < 2
            ? smoothedScroll * 7.2 * spec.dir
            : smoothedScroll * 1.4 * spec.dir;
        mesh.position.x = spec.x + partOffset;
        mat.uniforms.uOpacity.value =
          idx < 2
            ? spec.opacity * Math.max(0, 1 - smoothedScroll * 1.45)
            : spec.opacity;
      });

      motes.position.y = Math.sin(elapsed * 0.35) * 0.16;
      motes.rotation.y = elapsed * 0.012;

      if (photoUniforms && scene.userData.photoScene) {
        photoUniforms.uTime.value = elapsed;
        photoUniforms.uScroll.value = smoothedScroll;
        (photoUniforms.uPointer.value as THREE.Vector2).set(
          pointer.currentX,
          pointer.currentY
        );

        renderer.clear();
        renderer.render(scene.userData.photoScene, scene.userData.photoCamera);
        renderer.clearDepth();
        renderer.render(scene, camera);
      } else {
        if (skyMat) skyMat.uniforms.uTime.value = elapsed;
        if (waterMat) waterMat.uniforms.uTime.value = elapsed;
        if (riceMat) riceMat.uniforms.uTime.value = elapsed;

        // Low eye-level agricultural camera gliding gently forward over the rice stalks
        camera.position.set(
          pointer.currentX * 0.55,
          2.35 - smoothedScroll * 0.9 - pointer.currentY * 0.2,
          11.5 - smoothedScroll * 9.5
        );
        camera.lookAt(
          pointer.currentX * 0.3,
          1.45 - smoothedScroll * 0.35,
          -14.0 - smoothedScroll * 5.0
        );

        birds.forEach((b) => {
          b.group.position.x += b.speed * 0.016;
          if (b.group.position.x > 16) b.group.position.x = -16;
          b.group.position.y = b.baseY + Math.sin(elapsed * 1.4 + b.phase) * 0.24;
          const flap = Math.sin(elapsed * 5.8 + b.phase) * 0.45;
          b.leftWing.rotation.z = flap;
          b.rightWing.rotation.z = -flap;
        });

        renderer.render(scene, camera);
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(animate);
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      resizeObserver.disconnect();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [scrollProgressRef]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="h-full w-full bg-gradient-to-b from-[#F4EFE6] via-[#E5DEC9] to-[#2D4A3E]"
    />
  );
}