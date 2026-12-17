import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* ---------- Modelli: finiture del braciere ---------- */

export const FINISHES = [
  { body: '#8f4523', rim: '#5a2c18', metalness: 0.55, roughness: 0.62 }, // Tondo — corten
  { body: '#202024', rim: '#35353b', metalness: 0.92, roughness: 0.4 }, // Alto — ghisa nera
  { body: '#b08a3e', rim: '#e0bd75', metalness: 1.0, roughness: 0.2 }, // Luna — ottone brunito
];

/* ---------- Shader: fiamma ---------- */

const NOISE_GLSL = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.02 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }
`;

const FLAME_VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.x += sin(p.y * 1.6 + uTime * 2.2) * 0.07 * smoothstep(-1.8, 1.8, p.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FLAME_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uIntensity;
  uniform float uHot;
  varying vec2 vUv;
  ${NOISE_GLSL}
  void main() {
    float t = uTime;
    vec2 uv = vUv;
    float y = uv.y;

    float sway = (fbm(vec2(0.0, y * 2.2 - t * 1.4)) - 0.5) * 0.38 * y;
    float x = uv.x - 0.5 + sway;

    float width = mix(0.30, 0.055, pow(y, 1.2))
                * smoothstep(0.0, 0.13, y)
                * (1.0 - smoothstep(0.68, 1.0, y));

    vec2 q = vec2(x * 5.0, y * 3.2 - t * 1.9);
    float n = fbm(q + vec2(0.0, fbm(q * 1.3 + vec2(0.0, -t)) * 1.1));

    float w = max(width, 0.001);
    float body = 1.0 - smoothstep(w * 0.12, w, abs(x));
    float f = body * (0.42 + 0.9 * n);
    f *= smoothstep(0.0, 0.07, y) * (1.0 - smoothstep(0.86, 1.0, y));
    f = pow(clamp(f * 1.3, 0.0, 1.0), 1.3);

    vec3 col = mix(vec3(0.68, 0.06, 0.004), vec3(1.0, 0.32, 0.03), smoothstep(0.04, 0.42, f));
    col = mix(col, vec3(1.0, 0.76, 0.36), smoothstep(0.52, 0.9, f));
    col = mix(col, vec3(1.0, 0.92, 0.7), uHot * smoothstep(0.35, 0.8, f));

    float a = f * uIntensity;
    gl_FragColor = vec4(col * a * (2.0 + uHot * 1.6), a);
  }
`;

/* ---------- Shader: letto di braci ---------- */

const COAL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const COAL_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  varying vec2 vUv;
  ${NOISE_GLSL}
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float n = fbm(vUv * 7.0 + vec2(0.0, -uTime * 0.07));
    float n2 = fbm(vUv * 16.0 + vec2(uTime * 0.05, 0.0));
    float heat = smoothstep(0.45, 0.72, n * 0.75 + n2 * 0.35);
    heat *= 1.0 - smoothstep(0.8, 1.0, r);
    vec3 col = mix(vec3(0.03, 0.012, 0.008), vec3(1.0, 0.3, 0.04), heat);
    col = mix(col, vec3(1.0, 0.72, 0.32), smoothstep(0.55, 1.0, heat) * 0.85);
    gl_FragColor = vec4(col * (0.5 + heat * 2.2), 1.0);
  }
`;

/* ---------- Shader: braci volanti ---------- */

const EMBER_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute vec3 aSeed;
  varying float vLife;
  void main() {
    float life = fract(aSeed.x + uTime * (0.055 + aSeed.y * 0.09));
    vLife = life;
    vec3 p = position;
    p.y += life * (4.8 + aSeed.y * 2.2);
    float amp = 0.22 + life * 1.05;
    p.x += sin(uTime * (0.5 + aSeed.y) + aSeed.x * 24.0 + life * 6.5) * amp;
    p.z += cos(uTime * (0.42 + aSeed.y * 1.4) + aSeed.x * 17.0 + life * 5.5) * amp * 0.85;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSeed.z * (1.0 + life * 0.7) * 46.0 * uPixelRatio / max(1.0, -mv.z);
    gl_PointSize = clamp(gl_PointSize, 1.0, 42.0);
  }
`;

const EMBER_FRAG = /* glsl */ `
  precision highp float;
  varying float vLife;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float c = smoothstep(0.5, 0.0, d);
    float fade = smoothstep(0.0, 0.06, vLife) * (1.0 - smoothstep(0.5, 1.0, vLife));
    vec3 col = mix(vec3(1.0, 0.74, 0.34), vec3(1.0, 0.2, 0.02), smoothstep(0.0, 0.72, vLife));
    float a = c * fade * mix(1.0, 0.3, vLife);
    gl_FragColor = vec4(col * a * 3.2, a);
  }
`;

/* ---------- Helper: texture procedurali ---------- */

function makeGlowTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.5)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeEnvTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#0a0d16');
  g.addColorStop(0.4, '#1c1411');
  g.addColorStop(0.5, '#593215');
  g.addColorStop(0.58, '#1a0e08');
  g.addColorStop(1, '#050403');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // riflesso caldo del fuoco
  const warm = ctx.createRadialGradient(256, 128, 0, 256, 128, 110);
  warm.addColorStop(0, 'rgba(255,150,60,0.95)');
  warm.addColorStop(0.4, 'rgba(255,90,20,0.35)');
  warm.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, 512, 256);

  // luce fredda laterale
  const cool = ctx.createRadialGradient(90, 60, 0, 90, 60, 95);
  cool.addColorStop(0, 'rgba(150,180,255,0.5)');
  cool.addColorStop(1, 'rgba(150,180,255,0)');
  ctx.fillStyle = cool;
  ctx.fillRect(0, 0, 512, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBumpTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = 128 + (Math.random() - 0.5) * 90;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3);
  return tex;
}

/* ---------- Camera: keyframe lungo lo scroll ---------- */

const CAMERA_KEYS = [
  { p: 0.0, pos: [0.0, 0.9, 8.8], look: [0.0, 1.5, 0.0] },
  { p: 0.22, pos: [2.6, 1.5, 7.2], look: [2.3, 1.2, 0.0] },
  { p: 0.46, pos: [-1.4, 1.0, 6.4], look: [1.9, 1.05, 0.0] },
  { p: 0.66, pos: [2.4, 3.4, 7.6], look: [0.0, 1.0, 0.0] },
  { p: 0.83, pos: [-2.4, 1.4, 6.8], look: [-2.1, 1.2, 0.0] },
  { p: 1.0, pos: [0.0, 0.8, 9.8], look: [0.0, 1.4, 0.0] },
];

const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;

function sampleCamera(p) {
  const keys = CAMERA_KEYS;
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1].p) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const t = smooth(clamp01((p - a.p) / (b.p - a.p)));
  return {
    pos: [lerp(a.pos[0], b.pos[0], t), lerp(a.pos[1], b.pos[1], t), lerp(a.pos[2], b.pos[2], t)],
    look: [lerp(a.look[0], b.look[0], t), lerp(a.look[1], b.look[1], t), lerp(a.look[2], b.look[2], t)],
  };
}

/* ---------- Scena ---------- */

export function createScene(canvas) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isSmall = window.innerWidth < 860;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, isSmall ? 1.6 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070504');
  scene.fog = new THREE.FogExp2('#070504', 0.038);

  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 80);
  camera.position.set(0, 0.9, 8.8);

  // Ambiente per i riflessi metallici
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = makeEnvTexture();
  scene.environment = pmrem.fromEquirectangular(envTex).texture;
  envTex.dispose();
  pmrem.dispose();

  /* --- Braciere --- */
  const brazier = new THREE.Group();
  scene.add(brazier);

  const bump = makeBumpTexture();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(FINISHES[0].body),
    metalness: FINISHES[0].metalness,
    roughness: FINISHES[0].roughness,
    envMapIntensity: 1.25,
    bumpMap: bump,
    bumpScale: 0.012,
    side: THREE.DoubleSide,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(FINISHES[0].rim),
    metalness: 1.0,
    roughness: 0.22,
    envMapIntensity: 1.4,
  });

  // Vasca: profilo tornito (cono aperto)
  const profile = [
    [0.001, 0.0],
    [0.42, 0.02],
    [0.78, 0.1],
    [1.08, 0.26],
    [1.28, 0.46],
    [1.38, 0.62],
    [1.4, 0.66],
    [1.36, 0.69],
    [1.27, 0.63],
    [1.06, 0.44],
    [0.74, 0.24],
    [0.34, 0.12],
    [0.001, 0.1],
  ].map(([r, y]) => new THREE.Vector2(r, y));

  const bowl = new THREE.Mesh(new THREE.LatheGeometry(profile, 96), bodyMat);
  bowl.castShadow = false;
  brazier.add(bowl);

  // Bordo in metallo lucido
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.39, 0.036, 20, 120), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.665;
  brazier.add(rim);

  // Puntale / treppiede
  const legGeo = new THREE.CylinderGeometry(0.045, 0.06, 1, 12);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const top = new THREE.Vector3(Math.cos(ang) * 0.42, 0.02, Math.sin(ang) * 0.42);
    const bottom = new THREE.Vector3(Math.cos(ang) * 1.02, -1.32, Math.sin(ang) * 1.02);
    const dir = new THREE.Vector3().subVectors(top, bottom);
    const len = dir.length();
    const leg = new THREE.Mesh(legGeo, bodyMat);
    leg.scale.y = len;
    leg.position.copy(top).add(bottom).multiplyScalar(0.5);
    leg.quaternion.setFromUnitVectors(up, dir.clone().normalize());
    brazier.add(leg);
  }

  // Anello di appoggio
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.035, 16, 96), rimMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = -1.3;
  brazier.add(baseRing);

  /* --- Pavimento --- */
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(26, 64),
    new THREE.MeshStandardMaterial({
      color: 0x0a0806,
      roughness: 0.72,
      metalness: 0.25,
      envMapIntensity: 0.45,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.32;
  scene.add(floor);

  // Alone di luce sul pavimento
  const glowTex = makeGlowTexture();
  const floorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 13),
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xff7a26,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = -1.3;
  scene.add(floorGlow);

  /* --- Braci --- */
  const coalMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: COAL_VERT,
    fragmentShader: COAL_FRAG,
  });
  const coals = new THREE.Mesh(new THREE.CircleGeometry(1.27, 64), coalMat);
  coals.rotation.x = -Math.PI / 2;
  coals.position.y = 0.48;
  brazier.add(coals);

  /* --- Fiamma --- */
  const fireMats = [];
  const makeFlame = (w, h, rotY, hot, xOffset = 0, zOffset = 0) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1 },
        uHot: { value: hot },
      },
      vertexShader: FLAME_VERT,
      fragmentShader: FLAME_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    fireMats.push(mat);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 18, 18), mat);
    mesh.position.set(xOffset, 0.5 + h / 2, zOffset);
    mesh.rotation.y = rotY;
    brazier.add(mesh);
    return mesh;
  };

  makeFlame(3.1, 3.8, 0, 0.0);
  makeFlame(3.1, 3.8, Math.PI / 3, 0.0);
  makeFlame(3.1, 3.8, (Math.PI * 2) / 3, 0.0);
  makeFlame(1.7, 2.5, Math.PI / 6, 1.0, 0, 0.02);
  makeFlame(1.7, 2.5, (Math.PI * 2) / 3 + 0.4, 1.0, 0, -0.02);

  // Bagliore morbido attorno alla fiamma
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff7b28,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    })
  );
  glow.scale.set(8.5, 7, 1);
  glow.position.set(0, 2.0, -0.3);
  scene.add(glow);

  /* --- Braci volanti --- */
  const EMBER_COUNT = reduceMotion || isSmall ? 260 : 520;
  const ePos = new Float32Array(EMBER_COUNT * 3);
  const eSeed = new Float32Array(EMBER_COUNT * 3);
  for (let i = 0; i < EMBER_COUNT; i++) {
    const r = Math.sqrt(Math.random()) * 1.15;
    const a = Math.random() * Math.PI * 2;
    ePos[i * 3] = Math.cos(a) * r;
    ePos[i * 3 + 1] = 0.45 + Math.random() * 0.45;
    ePos[i * 3 + 2] = Math.sin(a) * r;
    eSeed[i * 3] = Math.random();
    eSeed[i * 3 + 1] = Math.random();
    eSeed[i * 3 + 2] = 0.55 + Math.random() * 1.15;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  emberGeo.setAttribute('aSeed', new THREE.BufferAttribute(eSeed, 3));
  const emberMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: EMBER_VERT,
    fragmentShader: EMBER_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  brazier.add(embers);

  /* --- Luci --- */
  scene.add(new THREE.AmbientLight(0x40342a, 0.55));

  const fireLight = new THREE.PointLight(0xff7a2c, 90, 20, 2);
  fireLight.position.set(0, 1.7, 0);
  scene.add(fireLight);

  const warmSide = new THREE.DirectionalLight(0xff9550, 1.1);
  warmSide.position.set(4, 2.5, 4);
  scene.add(warmSide);

  const coolRim = new THREE.DirectionalLight(0x7d96d6, 1.5);
  coolRim.position.set(-5, 5, -5);
  scene.add(coolRim);

  /* --- Post-processing --- */
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    isSmall ? 0.62 : 0.8,
    0.55,
    0.32
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* --- Stato --- */
  const state = {
    scroll: 0,
    smoothScroll: 0,
    pointerX: 0,
    pointerY: 0,
    smoothPX: 0,
    smoothPY: 0,
    small: isSmall,
  };

  const camPos = new THREE.Vector3().fromArray(CAMERA_KEYS[0].pos);
  const camLook = new THREE.Vector3().fromArray(CAMERA_KEYS[0].look);

  const targetBody = new THREE.Color(FINISHES[0].body);
  const targetRim = new THREE.Color(FINISHES[0].rim);
  const targetMetal = { metalness: FINISHES[0].metalness, roughness: FINISHES[0].roughness };

  const clock = new THREE.Clock();
  let elapsed = 0;

  function setFinish(index) {
    const f = FINISHES[index] || FINISHES[0];
    targetBody.set(f.body);
    targetRim.set(f.rim);
    targetMetal.metalness = f.metalness;
    targetMetal.roughness = f.roughness;
  }

  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    state.small = w < 860;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloom.setSize(w, h);
  }

  window.addEventListener('resize', onResize);

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt * (reduceMotion ? 0.3 : 1);
    const t = elapsed;

    // Smorzamento dei valori
    const damp = 1 - Math.exp(-dt * 4.5);
    state.smoothScroll += (state.scroll - state.smoothScroll) * damp;
    state.smoothPX += (state.pointerX - state.smoothPX) * (1 - Math.exp(-dt * 4));
    state.smoothPY += (state.pointerY - state.smoothPY) * (1 - Math.exp(-dt * 4));

    const p = state.smoothScroll;
    const cam = sampleCamera(p);
    const side = state.small ? 0.25 : 1;

    camPos.x += (cam.pos[0] * (state.small ? 0.3 : 1) - camPos.x) * damp;
    camPos.y += (cam.pos[1] - camPos.y) * damp;
    camPos.z += (cam.pos[2] - camPos.z) * damp;

    const px = reduceMotion ? 0 : state.smoothPX;
    const py = reduceMotion ? 0 : state.smoothPY;

    camera.position.set(
      camPos.x + px * 0.55,
      camPos.y - py * 0.35 + Math.sin(t * 0.35) * 0.05,
      camPos.z
    );

    camLook.x += (cam.look[0] * side - camLook.x) * damp;
    camLook.y += (cam.look[1] - camLook.y) * damp;
    camLook.z += (cam.look[2] - camLook.z) * damp;
    camera.lookAt(camLook.x + px * 0.12, camLook.y, camLook.z);

    // Braciere: rotazione lenta, oscillazione e respiro
    brazier.rotation.y = t * 0.14 + p * 2.2;
    brazier.rotation.z = Math.sin(t * 0.5) * 0.012;
    brazier.position.y = Math.sin(t * 0.8) * 0.045;

    // Fiamma e luci pulsano
    const flicker =
      0.88 +
      0.08 * Math.sin(t * 7.3) +
      0.05 * Math.sin(t * 11.7 + 1.3) +
      0.03 * Math.sin(t * 17.1 + 0.4);
    for (const m of fireMats) {
      m.uniforms.uTime.value = t;
      m.uniforms.uIntensity.value = flicker;
    }
    coalMat.uniforms.uTime.value = t;
    emberMat.uniforms.uTime.value = t;

    fireLight.intensity = 90 * flicker;
    fireLight.position.x = Math.sin(t * 3.1) * 0.08;
    fireLight.position.y = 1.75 + Math.sin(t * 5.3) * 0.08;
    glow.material.opacity = 0.5 * flicker;
    floorGlow.material.opacity = 0.4 * flicker;

    // Transizione finitura metallo
    const md = 1 - Math.exp(-dt * 3.5);
    bodyMat.color.lerp(targetBody, md);
    rimMat.color.lerp(targetRim, md);
    bodyMat.metalness += (targetMetal.metalness - bodyMat.metalness) * md;
    bodyMat.roughness += (targetMetal.roughness - bodyMat.roughness) * md;

    composer.render(dt);
  }

  renderer.setAnimationLoop(frame);

  return {
    setScroll(p) {
      state.scroll = clamp01(p);
    },
    setPointer(x, y) {
      state.pointerX = x;
      state.pointerY = y;
    },
    setFinish,
    dispose() {
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', onResize);
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
    },
  };
}
