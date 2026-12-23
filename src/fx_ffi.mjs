import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// ================= AJUSTES COMPARTIDOS =================
export const CREAM_HEX = 0xf6efdf; // color crema claro (fondo de la sala de la tarjeta)
export const CREAM_CSS = "#f6efdf";

const SOUND_URLS = {
  tecla: "sounds/tecla.wav",
  aceptar: "sounds/aceptar.wav",
  error: "sounds/error.wav",
  sala: "sounds/sala.wav",
  tarjeta: "sounds/tarjeta.wav",
  regalo: "sounds/regalo.wav",
  confeti: "sounds/confeti.wav",
  voltear: "sounds/voltear.wav",
};

const TRIM_SILENCE_SOUNDS = new Set(["tecla", "aceptar", "error", "confeti", "voltear"]);

const DEVICE_SCALE = 0.98;   // tamaño del móvil / monitor del tutorial
const MIN_LOADER_MS = 2000;  // tiempo mínimo que se ve el corazón de carga

const MINI_FILL_HEX = "#101016";
const MINI_EDGE_HEX = "#e8e4f3";

// Medidas del teclado 3D (las usan la sala y la miniatura del tutorial)
export const KEYPAD = {
  panelW: 3.2, panelH: 3.72, panelR: 0.34,
  housingW: 2.66, housingH: 1.14, housingR: 0.36, housingY: 2.92,
  screenW: 2.38, screenH: 0.7, screenR: 0.35,
  connectors: [
    { x: -0.65, w: 0.48 },
    { x: 0.21, w: 0.37 },
    { x: 0.63, w: 0.23 },
  ],
  connY: 2.09, connH: 0.66,
  colX: [-0.98, -0.03, 0.95],
  rowY: [1.2, 0.4, -0.38, -1.21],
  keyR: 0.335,
  centerY: 0.82, // centro vertical del conjunto completo
};

let audioCtx = null;
const soundBuffers = {};
const activeLoops = {};
const desiredLoops = {};
let soundsLoading = false;
let soundsPromise = Promise.resolve();
let motionAsked = false;

export function isMobileDevice() {
  return (
    (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    )
  );
}

// ================= Animaciones (easing) =================
export function easeOutBounce(x) {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
}

export function easeOutElastic(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -9 * x) * Math.sin((x * 9 - 0.75) * c4) + 1;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrames = (n) =>
  new Promise((resolve) => {
    const step = () => (--n <= 0 ? resolve() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  });

// ================= Precarga de imágenes =================
const imageCache = new Map();

/**
 * Descarga y decodifica todas las imágenes. Nunca falla: si una no carga, queda como null.
 */
export function preloadImages(urls) {
  return Promise.all(
    urls.filter(Boolean).map((url) => {
      if (imageCache.has(url)) return Promise.resolve(imageCache.get(url));
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const done = () => {
            imageCache.set(url, img);
            resolve(img);
          };
          if (img.decode) img.decode().then(done, done);
          else done();
        };
        img.onerror = () => {
          console.warn("No se pudo cargar la imagen:", url);
          imageCache.set(url, null);
          resolve(null);
        };
        img.src = url;
      });
    }),
  );
}

/** Devuelve una imagen ya precargada (o null si no existe). */
export function getImage(url) {
  return imageCache.get(url) || null;
}

// ================= Audio =================
/** Recorta el silencio inicial de un efecto para que suene al instante. */
function trimLeadingSilence(ctx, buffer, threshold = 0.015) {
  const chCount = buffer.numberOfChannels;
  const len = buffer.length;
  let start = len;

  for (let c = 0; c < chCount; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < Math.min(start, len); i++) {
      if (Math.abs(data[i]) > threshold) {
        start = i;
        break;
      }
    }
  }

  // Si no hay silencio inicial apreciable (< 5 ms), deja el buffer tal cual
  if (start <= Math.floor(buffer.sampleRate * 0.005) || start >= len) return buffer;

  const newLen = len - start;
  const out = ctx.createBuffer(chCount, newLen, buffer.sampleRate);
  for (let c = 0; c < chCount; c++) {
    out.getChannelData(c).set(buffer.getChannelData(c).subarray(start));
  }
  return out;
}

function beginLoopFromBuffer(name, buf, { volume = 0.45, fadeIn = 0.8 } = {}) {
  if (!audioCtx || activeLoops[name]) return;
  try {
    const now = audioCtx.currentTime;
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + fadeIn);
    gain.connect(audioCtx.destination);

    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(gain);
    src.start(now);

    activeLoops[name] = { src, gain };
  } catch {
    // Ignora errores si el navegador bloquea la reproducción
  }
}

/**
 * Desbloquea Web Audio API dentro de un gesto del usuario y precarga los WAV.
 */
export function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!audioCtx) {
    try {
      audioCtx = new AC({ latencyHint: "interactive" });
    } catch {
      audioCtx = new AC();
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => { });
  }
  if (soundsLoading) return;
  soundsLoading = true;

  soundsPromise = Promise.allSettled(
    Object.entries(SOUND_URLS).map(([name, url]) =>
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr ? audioCtx.decodeAudioData(arr) : null))
        .then((buf) => {
          if (!buf) return;
          soundBuffers[name] = TRIM_SILENCE_SOUNDS.has(name)
            ? trimLeadingSilence(audioCtx, buf)
            : buf;
          if (desiredLoops[name] && !activeLoops[name]) {
            beginLoopFromBuffer(name, soundBuffers[name], desiredLoops[name]);
          }
        })
        .catch(() => { }),
    ),
  );
}

/** Promesa que se cumple cuando todos los sonidos terminaron de cargar (o fallaron). */
export function soundsReady() {
  return soundsPromise;
}

/**
 * Reproduce un efecto al instante (permite múltiples superpuestos si se pulsa rápido).
 * `vary` = variación aleatoria del pitch (0.05 = ±5 %).
 */
export function playSound(name, { vary = 0 } = {}) {
  if (!audioCtx) return;
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => { });
  }
  const buf = soundBuffers[name];
  if (!buf) return;
  try {
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    if (vary > 0) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * vary;
    src.connect(audioCtx.destination);
    src.onended = () => {
      try {
        src.disconnect();
      } catch {
        // Ignora
      }
    };
    src.start(audioCtx.currentTime);
  } catch {
    // Ignora fallos puntuales de reproducción
  }
}

/**
 * Inicia un sonido en bucle con entrada suave (espera al buffer si aún está cargando).
 */
export function startLoop(name, opts = {}) {
  const cfg = { volume: 0.45, fadeIn: 0.8, ...opts };
  desiredLoops[name] = cfg;
  if (!audioCtx) return;
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => { });
  }
  if (soundBuffers[name] && !activeLoops[name]) {
    beginLoopFromBuffer(name, soundBuffers[name], cfg);
  }
}

/**
 * Detiene un sonido en bucle con desvanecimiento suave.
 */
export function stopLoop(name, { fadeOut = 0.6 } = {}) {
  delete desiredLoops[name];
  const entry = activeLoops[name];
  if (!entry || !audioCtx) return;
  delete activeLoops[name];

  const { src, gain } = entry;
  const now = audioCtx.currentTime;
  try {
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0.0001, now + fadeOut);
    setTimeout(() => {
      try {
        src.stop();
        src.disconnect();
        gain.disconnect();
      } catch {
        // Ignora si ya se detuvo
      }
    }, Math.ceil(fadeOut * 1000) + 60);
  } catch {
    // Ignora errores de limpieza
  }
}

/**
 * Solicita permiso de orientación en iOS dentro de un gesto del usuario.
 */
export function requestMotionPermission() {
  if (motionAsked) return;
  const D = window.DeviceOrientationEvent;
  if (D && typeof D.requestPermission === "function") {
    motionAsked = true;
    D.requestPermission()
      .then((state) => {
        if (state !== "granted") motionAsked = false;
      })
      .catch(() => {
        motionAsked = false;
      });
  }
}

// ================= Nieve compartida =================
function makeSnowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(240,244,255,0.75)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return toTexture(c, 1);
}

/**
 * Sistema de nieve suave con THREE.Points.
 * Permite llamar a `setSpawning(false)` para dejar de generar nuevos copos.
 */
export function createSnow(scene, opts = {}) {
  const {
    count = isMobileDevice() ? 140 : 220,
    areaX = 11,
    areaY = 9,
    minZ = 0.4,
    maxZ = 6.2,
    speedMin = 0.45,
    speedMax = 1.05,
    size = 0.14,
    opacity = 0.85,
  } = opts;

  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count);
  const drift = new Float32Array(count);
  const phase = new Float32Array(count);
  const active = new Uint8Array(count);

  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * areaX;
    pos[i * 3 + 1] = (Math.random() - 0.5) * areaY;
    pos[i * 3 + 2] = minZ + Math.random() * (maxZ - minZ);
    vel[i] = speedMin + Math.random() * (speedMax - speedMin);
    drift[i] = 0.25 + Math.random() * 0.45;
    phase[i] = Math.random() * Math.PI * 2;
    active[i] = 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));

  const tex = makeSnowTexture();
  const mat = new THREE.PointsMaterial({
    size,
    map: tex,
    color: 0xf4f2ff,
    transparent: true,
    opacity,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  let spawning = true;
  const topY = areaY / 2 + 0.5;
  const botY = -areaY / 2 - 0.5;

  return {
    points,
    setSpawning(value) {
      spawning = Boolean(value);
    },
    update(dt, t) {
      for (let i = 0; i < count; i++) {
        if (!active[i]) continue;
        pos[i * 3 + 1] -= vel[i] * dt;
        pos[i * 3] += Math.sin(t * drift[i] + phase[i]) * 0.28 * dt;
        if (pos[i * 3 + 1] < botY) {
          if (spawning) {
            pos[i * 3] = (Math.random() - 0.5) * areaX;
            pos[i * 3 + 1] = topY;
            pos[i * 3 + 2] = minZ + Math.random() * (maxZ - minZ);
          } else {
            active[i] = 0;
            pos[i * 3 + 1] = -999; // fuera de cámara
          }
        }
      }
      geo.attributes.position.needsUpdate = true;
    },
    dispose() {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

// ================= Geometrías compartidas =================

/** Puntos (antihorarios) de un rectángulo con esquinas redondeadas centrado en el origen. */
export function roundedRectPoints(w, h, r, seg = 6) {
  const pts = [];
  const hx = w / 2 - r;
  const hy = h / 2 - r;
  const corners = [
    [hx, hy, 0],
    [-hx, hy, Math.PI / 2],
    [-hx, -hy, Math.PI],
    [hx, -hy, Math.PI * 1.5],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  }
  return pts;
}

/** Puntos de un círculo centrado en el origen. */
export function circlePoints(r, n = 24) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

function boundsOf(points) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, spanX: maxX - minX || 1, spanY: maxY - minY || 1 };
}

function shapeFrom(points) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  return shape;
}

/**
 * Geometría 3D extruida a partir de un polígono [x, y] con UVs normalizadas en [0, 1].
 * Grupo 0 = caras frontal/trasera, grupo 1 = laterales.
 */
export function makePolygonGeometry(points, depth, bevel = 0.02) {
  const geo = new THREE.ExtrudeGeometry(shapeFrom(points), {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 1,
  });
  const { minX, minY, spanX, spanY } = boundsOf(points);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(
      i,
      THREE.MathUtils.clamp((pos.getX(i) - minX) / spanX, 0, 1),
      THREE.MathUtils.clamp((pos.getY(i) - minY) / spanY, 0, 1),
    );
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Cara plana poligonal con UVs normalizadas en [0, 1].
 */
export function makeQuadGeometry(points) {
  const geo = new THREE.ShapeGeometry(shapeFrom(points), 1);
  const { minX, minY, spanX, spanY } = boundsOf(points);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - minX) / spanX, (pos.getY(i) - minY) / spanY);
  }
  uv.needsUpdate = true;
  return geo;
}

export function toTexture(canvas, anisotropy = 4) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

export function wrapText(ctx, text, maxWidth) {
  const lines = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    lines.push(line);
  }
  return lines;
}

// ================= Tutorial: escena 3D del dispositivo =================
function makeCursorTexture() {
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 128;
  const ctx = c.getContext("2d");

  ctx.beginPath();
  ctx.moveTo(16, 12);
  ctx.lineTo(16, 98);
  ctx.lineTo(38, 76);
  ctx.lineTo(54, 112);
  ctx.lineTo(68, 106);
  ctx.lineTo(52, 70);
  ctx.lineTo(82, 70);
  ctx.closePath();

  ctx.fillStyle = MINI_FILL_HEX;
  ctx.fill();
  ctx.lineJoin = "round";
  ctx.lineWidth = 7;
  ctx.strokeStyle = MINI_EDGE_HEX;
  ctx.stroke();

  return toTexture(c, 4);
}

function addOutlined(parent, geometry, fillMat, edgeMat, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(geometry, fillMat);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edgeMat);
  group.add(mesh, edges);
  group.position.set(...pos);
  group.rotation.set(...rot);
  parent.add(group);
  return group;
}

/** Escala con rebote: 0 → gran tamaño → menor al normal → tamaño normal (1). */
function popScale(u) {
  if (u <= 0) return 0.001;
  if (u >= 1) return 1;
  if (u < 0.34) {
    const p = u / 0.34;
    return 1.24 * (1 - Math.pow(1 - p, 3));
  }
  if (u < 0.68) {
    const p = (u - 0.34) / 0.34;
    return THREE.MathUtils.lerp(1.24, 0.9, 0.5 - 0.5 * Math.cos(Math.PI * p));
  }
  const p = (u - 0.68) / 0.32;
  return THREE.MathUtils.lerp(0.9, 1.0, 0.5 - 0.5 * Math.cos(Math.PI * p));
}

/**
 * Escena en miniatura de 3 paredes (fondo, izquierda y derecha) con relleno uniforme y contornos.
 */
function createMiniRoom() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(MINI_FILL_HEX);

  const fillMat = new THREE.MeshBasicMaterial({
    color: MINI_FILL_HEX,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: MINI_EDGE_HEX });

  addOutlined(scene, new THREE.PlaneGeometry(8, 6), fillMat, edgeMat, [0, 0, 0]);
  addOutlined(scene, new THREE.PlaneGeometry(7, 6), fillMat, edgeMat, [-4, 0, 3.5], [0, Math.PI / 2, 0]);
  addOutlined(scene, new THREE.PlaneGeometry(7, 6), fillMat, edgeMat, [4, 0, 3.5], [0, -Math.PI / 2, 0]);

  // Mini teclado con la misma silueta del teclado real
  const K = KEYPAD;
  const miniKeypad = new THREE.Group();
  miniKeypad.scale.setScalar(0.5);
  miniKeypad.position.set(0, -0.05 - K.centerY * 0.5, 0.02);
  scene.add(miniKeypad);

  addOutlined(
    miniKeypad,
    makePolygonGeometry(roundedRectPoints(K.panelW, K.panelH, K.panelR, 4), 0.2, 0),
    fillMat, edgeMat, [0, 0, 0], [0, 0, -0.015],
  );
  addOutlined(
    miniKeypad,
    makePolygonGeometry(roundedRectPoints(K.housingW, K.housingH, K.housingR, 4), 0.2, 0),
    fillMat, edgeMat, [0, K.housingY, 0], [0, 0, 0.045],
  );
  addOutlined(
    miniKeypad,
    makeQuadGeometry(roundedRectPoints(K.screenW, K.screenH, K.screenR, 4)),
    fillMat, edgeMat, [0, K.housingY, 0.22], [0, 0, 0.045],
  );
  for (const c of K.connectors) {
    addOutlined(miniKeypad, new THREE.BoxGeometry(c.w, K.connH, 0.1), fillMat, edgeMat, [c.x, K.connY, 0.06]);
  }
  const keyGeo = makePolygonGeometry(circlePoints(K.keyR, 16), 0.12, 0);
  K.rowY.forEach((ry) => {
    K.colX.forEach((cx) => addOutlined(miniKeypad, keyGeo, fillMat, edgeMat, [cx, ry, 0.22]));
  });

  // Mini grabados laterales (mismo relleno, solo contorno)
  addOutlined(scene, new THREE.PlaneGeometry(1.5, 2.0), fillMat, edgeMat, [-3.95, 0.15, 2.4], [0, Math.PI / 2, 0]);
  addOutlined(scene, new THREE.PlaneGeometry(1.5, 2.0), fillMat, edgeMat, [3.95, 0.15, 2.4], [0, -Math.PI / 2, 0]);

  const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 30);
  camera.position.set(0, 0, 4.9);
  camera.rotation.order = "YXZ";

  return { scene, camera };
}

function createTutorialScene(host, mobile) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%;";
  host.appendChild(renderer.domElement);

  const rtW = mobile ? 320 : 512;
  const rtH = mobile ? 580 : 320;
  const miniRT = new THREE.WebGLRenderTarget(rtW, rtH);
  miniRT.texture.colorSpace = THREE.SRGBColorSpace;

  const mini = createMiniRoom();
  mini.camera.aspect = rtW / rtH;
  mini.camera.updateProjectionMatrix();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  // Paleta de luces más clara, alineada al degradado del corazón
  scene.add(new THREE.AmbientLight(0xfbe4f2, 1.35));

  const pinkKey = new THREE.DirectionalLight(0xffb0df, 2.2);
  pinkKey.position.set(3.2, 4.0, 5.0);
  const goldSide = new THREE.DirectionalLight(0xffe9ad, 1.75);
  goldSide.position.set(-4.0, 1.5, 3.5);
  const plumRim = new THREE.DirectionalLight(0xe084c4, 1.65);
  plumRim.position.set(0.0, -3.5, 2.5);
  scene.add(pinkKey, goldSide, plumRim);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 0, 6.2);

  const deviceGroup = new THREE.Group();
  scene.add(deviceGroup);

  const screenMat = new THREE.MeshBasicMaterial({ map: miniRT.texture });
  let cursorMesh = null;

  if (mobile) {
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(1.56, 3.04, 0.16, 5, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x262936, roughness: 0.35, metalness: 0.45 }),
    );
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 2.76), screenMat);
    screen.position.z = 0.083;

    const speaker = new THREE.Mesh(
      new RoundedBoxGeometry(0.32, 0.05, 0.02, 2, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x0d0e12 }),
    );
    speaker.position.set(0, 1.32, 0.086);

    const sideBtn = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.38, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x454a5e, metalness: 0.5, roughness: 0.3 }),
    );
    sideBtn.position.set(0.79, 0.35, 0);

    deviceGroup.add(body, screen, speaker, sideBtn);
  } else {
    const bezel = new THREE.Mesh(
      new RoundedBoxGeometry(3.38, 2.18, 0.14, 4, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x23252f, roughness: 0.4, metalness: 0.35 }),
    );
    bezel.position.y = 0.28;

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 1.94), screenMat);
    screen.position.set(0, 0.28, 0.074);

    cursorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.24),
      new THREE.MeshBasicMaterial({ map: makeCursorTexture(), transparent: true, depthTest: false }),
    );
    cursorMesh.renderOrder = 10;
    cursorMesh.position.set(0, 0.28, 0.082);

    const led = new THREE.Mesh(
      new THREE.CircleGeometry(0.025, 16),
      new THREE.MeshBasicMaterial({ color: 0xff7ac6 }),
    );
    led.position.set(1.42, -0.74, 0.073);

    const neck = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.58, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x323644, roughness: 0.35, metalness: 0.5 }),
    );
    neck.position.set(0, -1.04, -0.02);

    const base = new THREE.Mesh(
      new RoundedBoxGeometry(1.18, 0.07, 0.68, 3, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x323644, roughness: 0.35, metalness: 0.5 }),
    );
    base.position.set(0, -1.32, 0.08);

    deviceGroup.add(bezel, screen, cursorMesh, led, neck, base);
  }

  function resize() {
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || Math.max(window.innerHeight * 0.72, 240);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const minAspect = mobile ? 0.85 : 1.15;
    camera.position.z = (mobile ? 5.6 : 5.8) * Math.max(1, minAspect / camera.aspect);
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  // Trayectoria aleatoria en altura para el cursor del PC (izq <-> der)
  let segDir = 1;
  let segStart = 0;
  const segDur = 1.6;
  let fromX = -1.2;
  let toX = 1.2;
  let fromY = 0;
  let midY = (Math.random() * 2 - 1) * 0.62;
  let toY = (Math.random() * 2 - 1) * 0.62;

  const clock = new THREE.Clock();
  let raf = 0;

  function animate() {
    raf = requestAnimationFrame(animate);
    const t = clock.getElapsedTime();

    // Generación espontánea con rebote de escala (grande → pequeño → normal)
    const appear = Math.min(t / 0.85, 1);
    deviceGroup.scale.setScalar(DEVICE_SCALE * popScale(appear));
    deviceGroup.position.y = mobile ? Math.sin(t * 0.9) * 0.05 : 0;

    if (mobile) {
      const swing = Math.sin(t * 1.15);
      deviceGroup.rotation.y = swing * THREE.MathUtils.degToRad(26);
      deviceGroup.rotation.z = swing * THREE.MathUtils.degToRad(10);

      mini.camera.rotation.y = swing * THREE.MathUtils.degToRad(52);
      mini.camera.rotation.z = swing * THREE.MathUtils.degToRad(3);
    } else {
      let u = (t - segStart) / segDur;
      if (u >= 1) {
        segStart = t;
        u = 0;
        segDir *= -1;
        fromX = toX;
        toX = segDir * 1.22;
        fromY = toY;
        midY = (Math.random() * 2 - 1) * 0.64;
        toY = (Math.random() * 2 - 1) * 0.64;
      }
      const ease = 0.5 - 0.5 * Math.cos(Math.PI * u);
      const cx = THREE.MathUtils.lerp(fromX, toX, ease);
      const omt = 1 - ease;
      const cy = omt * omt * fromY + 2 * omt * ease * midY + ease * ease * toY;

      cursorMesh.position.x = cx;
      cursorMesh.position.y = 0.28 + cy;

      const nx = cx / 1.22;
      mini.camera.rotation.y = -nx * THREE.MathUtils.degToRad(52);
      mini.camera.rotation.x = -(cy / 0.64) * THREE.MathUtils.degToRad(5);
      mini.camera.rotation.z = (mini.camera.rotation.y / THREE.MathUtils.degToRad(52)) * THREE.MathUtils.degToRad(2.8);

      deviceGroup.rotation.y = Math.sin(t * 0.55) * 0.06;
    }

    renderer.setRenderTarget(miniRT);
    renderer.render(mini.scene, mini.camera);
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }
  animate();

  return function disposeTutorial() {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    miniRT.dispose();
    for (const s of [mini.scene, scene]) {
      s.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            if (m.map) m.map.dispose();
            m.dispose();
          }
        }
      });
    }
    renderer.dispose();
  };
}

// ================= Tutorial: textos con animación =================

/** Reparte el texto en letras que suben y bajan en onda, de izquierda a derecha. */
function waveText(el, text) {
  const PERIOD = 1800;
  const STEP = 70;
  el.textContent = "";
  let i = 0;
  const words = text.split(" ");
  words.forEach((word, wi) => {
    const w = document.createElement("span");
    w.style.cssText = "display:inline-block;white-space:nowrap;";
    for (const ch of word) {
      const s = document.createElement("span");
      s.textContent = ch;
      s.style.display = "inline-block";
      const lag = (i * STEP) % PERIOD;
      s.animate(
        [
          { transform: "translateY(0)" },
          { transform: "translateY(-0.16em)" },
          { transform: "translateY(0)" },
        ],
        { duration: PERIOD, delay: lag - PERIOD, iterations: Infinity, easing: "ease-in-out" },
      );
      w.appendChild(s);
      i++;
    }
    el.appendChild(w);
    if (wi < words.length - 1) el.appendChild(document.createTextNode(" "));
  });
}

// ================= Pantalla de carga: corazón que se traza =================
function createHeartLoader() {
  const loader = document.createElement("div");
  loader.style.cssText =
    "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;" +
    "pointer-events:none;opacity:0;transition:opacity 0.65s ease-in-out;";

  const HEART =
    "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09" +
    "C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";

  loader.innerHTML =
    '<svg width="104" height="104" viewBox="0 0 24 24" aria-hidden="true" ' +
    'style="overflow:visible;transform:rotate(-11deg);filter:drop-shadow(0 0 6px rgba(255,110,190,0.55))">' +
    "<defs>" +
    '<linearGradient id="heartGrad" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#b53e8b"/>' +
    '<stop offset="0.35" stop-color="#ff7ac6"/>' +
    '<stop offset="0.7" stop-color="#ffd27a"/>' +
    '<stop offset="1" stop-color="#b53e8b"/>' +
    '<animateTransform attributeName="gradientTransform" type="rotate" ' +
    'from="0 0.5 0.5" to="360 0.5 0.5" dur="2.6s" repeatCount="indefinite"/>' +
    "</linearGradient>" +
    "</defs>" +
    `<path d="${HEART}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path id="heartTrace" d="${HEART}" pathLength="100" fill="none" stroke="url(#heartGrad)" ` +
    'stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="100"/>' +
    "</svg>";

  const trace = loader.querySelector("#heartTrace");
  trace.animate(
    [{ strokeDashoffset: "100px" }, { strokeDashoffset: "0px", offset: 0.5 }, { strokeDashoffset: "-100px" }],
    { duration: 2400, iterations: Infinity, easing: "ease-in-out" },
  );
  return loader;
}

export function show_intro(pcText, mobileText, leftArt, rightArt, cardImage, onStart) {
  const mobile = isMobileDevice();

  const overlay = document.createElement("div");
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:30;background:#000000;color:#e8e2d6;" +
    "cursor:pointer;opacity:1;transition:opacity 0.9s ease-in-out;";

  const introBody = document.createElement("div");
  introBody.style.cssText =
    "position:absolute;inset:0;display:flex;flex-direction:column;" +
    "align-items:center;justify-content:space-between;box-sizing:border-box;" +
    "opacity:1;transition:opacity 0.4s ease;";

  const stage = document.createElement("div");
  stage.style.cssText = "flex:1;width:100%;min-height:0;";

  const footer = document.createElement("div");
  footer.style.cssText =
    "flex-shrink:0;width:100%;display:flex;flex-direction:column;align-items:center;" +
    "text-align:center;padding:8px 24px max(30px, env(safe-area-inset-bottom));box-sizing:border-box;";

  // Texto superior: letras en onda
  const msg = document.createElement("p");
  msg.style.cssText =
    "margin:0;max-width:680px;font-size:clamp(20px,3.1vw,30px);" +
    "line-height:1.4;font-weight:400;letter-spacing:0.01em;color:#e8e2d6;";
  waveText(msg, mobile ? mobileText : pcText);

  // Texto inferior: crece y se encoge suavemente
  const hint = document.createElement("span");
  hint.textContent = mobile ? "Toca la pantalla para comenzar" : "Haz clic para comenzar";
  hint.style.cssText =
    "display:inline-block;margin-top:20px;font-size:clamp(15px,2.2vw,20px);letter-spacing:0.09em;" +
    "text-transform:uppercase;color:rgba(240,217,168,0.92);transform-origin:center;";
  hint.animate(
    [
      { transform: "scale(1)", opacity: 0.65 },
      { transform: "scale(1.14)", opacity: 1 },
      { transform: "scale(1)", opacity: 0.65 },
    ],
    { duration: 1700, iterations: Infinity, easing: "ease-in-out" },
  );

  const loader = createHeartLoader();

  footer.append(msg, hint);
  introBody.append(stage, footer);
  overlay.append(introBody, loader);
  document.body.appendChild(overlay);

  const disposeScene = createTutorialScene(stage, mobile);

  let started = false;
  function begin() {
    if (started) return;
    started = true;
    window.removeEventListener("keydown", onKeyStart);
    overlay.style.pointerEvents = "none";
    overlay.style.cursor = "default";

    // Se ejecutan dentro del gesto para desbloquear audio y giroscopio en iOS
    unlockAudio();
    requestMotionPermission();

    // 1. El tutorial se desvanece y aparece el corazón de carga suavemente
    introBody.style.opacity = "0";
    requestAnimationFrame(() => {
      loader.style.opacity = "1";
    });
    const t0 = performance.now();

    // 2. No se avanza hasta tener TODAS las imágenes (y los sonidos) cargados
    const images = preloadImages([leftArt, rightArt, cardImage]);
    const sounds = Promise.race([soundsReady(), wait(6000)]);

    Promise.all([images, sounds, wait(420)])
      .then(() => {
        disposeScene();
        introBody.remove();
        return wait(Math.max(0, MIN_LOADER_MS - (performance.now() - t0)));
      })
      .then(() => {
        // 3. Monta la sala detrás del telón negro y da tiempo a compilar shaders
        onStart();
        return nextFrames(3);
      })
      .then(() => {
        // 4. Desvanece primero el corazón y luego el telón negro
        loader.style.opacity = "0";
        return wait(650);
      })
      .then(() => {
        overlay.style.opacity = "0";
        setTimeout(() => overlay.remove(), 950);
      })
      .catch((err) => {
        console.error(err);
        overlay.remove();
      });
  }

  function onKeyStart(e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      begin();
    }
  }

  overlay.addEventListener("click", begin);
  window.addEventListener("keydown", onKeyStart);
}