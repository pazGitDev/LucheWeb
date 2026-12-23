import * as THREE from "three";
import {
  CREAM_CSS,
  CREAM_HEX,
  easeOutElastic,
  getImage,
  isMobileDevice,
  playSound,
  startLoop,
  stopLoop,
  toTexture,
  wrapText,
} from "./fx_ffi.mjs";

// ================= AJUSTES (puedes tocarlos) =================
const CARD_W = 2;
const CARD_H = 3;
const CARD_D = 0.02;
const TEX_W = 1024;
const TEX_H = 1536;
const MARGIN = 80;
const INNER_BG = "#f6efe2";
const FRAME_BG = "#fcf7ec";
const GOLD_BORDER = "#cfa856";

const MAGENTA = "#b53e8b";       // color de las esquinas triangulares
const MAGENTA_LIGHT = "#d56aae";
const CORNER_SIZE = 210;         // tamaño de las esquinas triangulares

const GIFT_RED = 0xd2232a;
const GIFT_RIBBON = 0xb53e8b;    // cinta y moño (magenta satinado)

const FRONT_CAPTION_SIZE = 46;   // texto pequeño de la cara delantera
const BACK_TEXT_SIZE = 50;       // mensaje de la cara trasera
const BACK_SUBTEXT_SIZE = 34;    // línea más pequeña bajo el mensaje

const HOLO_STRENGTH = 1.0;       // intensidad del brillo holográfico (0 = apagado)

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

// ================= Texturas de la tarjeta =================
function makeCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  return canvas;
}

function paintCardFrame(ctx) {
  const x = MARGIN;
  const y = MARGIN;
  const w = TEX_W - 2 * MARGIN;
  const h = TEX_H - 2 * MARGIN;

  ctx.fillStyle = FRAME_BG;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  ctx.strokeStyle = GOLD_BORDER;
  ctx.lineWidth = 6;
  ctx.strokeRect(x - 10, y - 10, w + 20, h + 20);

  ctx.fillStyle = INNER_BG;
  ctx.fillRect(x, y, w, h);

  return { x, y, w, h };
}

function paintCorners(ctx) {
  const L = CORNER_SIZE;
  const corners = [
    [0, 0, 1, 1],
    [TEX_W, 0, -1, 1],
    [0, TEX_H, 1, -1],
    [TEX_W, TEX_H, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);

    const g = ctx.createLinearGradient(0, 0, L, L);
    g.addColorStop(0, MAGENTA_LIGHT);
    g.addColorStop(1, MAGENTA);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(L, 0);
    ctx.lineTo(0, L);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 230, 170, 0.9)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(L + 18, 0);
    ctx.lineTo(0, L + 18);
    ctx.stroke();
    ctx.restore();
  }
}

function frontTexture(imageUrl, caption) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext("2d");
  const { x, y, w, h } = paintCardFrame(ctx);

  const img = getImage(imageUrl);
  if (img) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const sw = w / scale;
    const sh = h / scale;
    const sx = (img.naturalWidth - sw) / 2;
    const sy = (img.naturalHeight - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  } else {
    ctx.fillStyle = "#2a201b";
    ctx.font = `56px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("Imagen aquí", TEX_W / 2, TEX_H / 2);
  }

  if (caption) {
    const scrimH = 260;
    const grad = ctx.createLinearGradient(0, y + h - scrimH, 0, y + h);
    grad.addColorStop(0, "rgba(25, 10, 30, 0)");
    grad.addColorStop(1, "rgba(25, 10, 30, 0.68)");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y + h - scrimH, w, scrimH);

    ctx.fillStyle = "#fff8ec";
    ctx.font = `600 ${FRONT_CAPTION_SIZE}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const lines = wrapText(ctx, caption, w - 220);
    const lh = FRONT_CAPTION_SIZE * 1.3;
    const lastY = y + h - 52;
    lines.forEach((l, i) => ctx.fillText(l, TEX_W / 2, lastY - (lines.length - 1 - i) * lh));
  }

  paintCorners(ctx);
  return toTexture(canvas, 8);
}

function backTexture(text, subtext) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext("2d");
  const { x, y, w, h } = paintCardFrame(ctx);

  const maxW = w - 160;
  const areaTop = y + 150;
  const areaBottom = y + h - 330;
  const maxH = areaBottom - areaTop;

  let size = BACK_TEXT_SIZE;
  let lines;
  let lh;
  for (; size >= 28; size -= 2) {
    ctx.font = `${size}px ${FONT}`;
    lines = wrapText(ctx, text, maxW);
    lh = size * 1.36;
    if (lines.length * lh <= maxH) break;
  }

  ctx.fillStyle = "#1d2a22";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const midY = areaTop + maxH / 2;
  const startY = midY - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => ctx.fillText(l, TEX_W / 2, startY + i * lh));

  if (subtext) {
    const lineY = y + h - 250;
    ctx.strokeStyle = GOLD_BORDER;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(TEX_W / 2 - 90, lineY);
    ctx.lineTo(TEX_W / 2 + 90, lineY);
    ctx.stroke();

    ctx.fillStyle = "#6b5a49";
    ctx.font = `italic ${BACK_SUBTEXT_SIZE}px ${FONT}`;
    const subLines = wrapText(ctx, subtext, w - 220);
    subLines.forEach((l, i) => ctx.fillText(l, TEX_W / 2, lineY + 60 + i * BACK_SUBTEXT_SIZE * 1.35));
  }

  paintCorners(ctx);
  return toTexture(canvas, 8);
}

// ================= Material holográfico =================
function holoMaterial(texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uTime: { value: 0 },
      uTilt: { value: 0 },
      uPointer: { value: new THREE.Vector2() },
      uStrength: { value: HOLO_STRENGTH },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uTilt;
      uniform vec2 uPointer;
      uniform float uStrength;
      varying vec2 vUv;

      vec3 hsv2rgb(vec3 c) {
        vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
        vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
        return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
      }
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        vec4 base = texture2D(uMap, vUv);

        float shift = uTilt * 0.3 + uPointer.x * 0.35 + uPointer.y * 0.2 + uTime * 0.045;
        float band = vUv.x * 0.85 + vUv.y * 1.25 + shift;
        vec3 rainbow = hsv2rgb(vec3(fract(band), 0.6, 1.0));
        float stripe = 0.5 + 0.5 * sin((vUv.x * 0.7 - vUv.y) * 14.0 + shift * 9.0);
        float foil = (0.22 + 0.38 * stripe) * uStrength;

        vec3 col = 1.0 - (1.0 - base.rgb) * (1.0 - rainbow * foil * 0.9);

        float s = fract(vUv.x * 0.55 + vUv.y * 0.45 - uTime * 0.16 + uPointer.x * 0.3);
        float sweep = smoothstep(0.0, 0.08, s) * (1.0 - smoothstep(0.08, 0.22, s));
        col += vec3(1.0, 0.97, 0.9) * sweep * 0.26 * uStrength;

        vec2 cell = floor(vUv * vec2(150.0, 225.0));
        float r = hash(cell);
        float tw = 0.5 + 0.5 * sin(uTime * (2.0 + r * 5.0) + r * 40.0 + uTilt * 4.0);
        float spark = step(0.965, r) * pow(tw, 6.0);
        col += vec3(1.0) * spark * 0.85 * uStrength;

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

// ================= Regalo y moño de cinta satinada =================
/** Crea un lazo hueco y suave de cinta satinada (doble cara), inclinado hacia arriba y afuera. */
function makeRibbonLoopGeometry(side = 1) {
  const segs = 36;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const t = u * Math.PI * 2;

    // Contorno en gota abierta que nace y vuelve al nudo central
    const x = side * (0.04 + 0.72 * Math.pow(Math.sin(t * 0.5), 0.82));
    const y = 0.04 + 0.24 * Math.sin(t * 0.5) + 0.22 * Math.sin(t);
    const z = 0.03 + 0.14 * Math.sin(t * 0.5);

    // Ancho de la cinta: angosto en el nudo, más ancho en el arco exterior
    const halfW = 0.055 + 0.125 * Math.pow(Math.sin(u * Math.PI), 0.75);

    // Ligera torsión para que la luz satinada cree reflejos como en una cinta real
    const tilt = 0.28 + 0.35 * Math.cos(t * 0.5);
    const wy = Math.cos(tilt) * halfW * 0.22;
    const wz = Math.cos(tilt) * halfW;

    positions.push(x, y - wy, z - wz);
    positions.push(x, y + wy, z + wz);
    uvs.push(u, 0, u, 1);

    if (i < segs) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Crea una cola plana que cae por delante de la tapa con corte en "V" (cola de golondrina). */
function makeRibbonTailGeometry(side = 1) {
  const segs = 12;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;

    // Trayectoria suave hacia afuera y abajo, siempre por delante de la tapa (z > 0.96)
    const cx = side * (0.1 + u * 0.42);
    const cy = 0.0 - u * 0.48;
    const cz = 0.97 + Math.sin(u * Math.PI) * 0.05;

    const halfW = 0.1 + u * 0.05;
    // Dirección perpendicular en el plano XY para que la cinta gire con la curva
    const angle = side * (0.18 + u * 0.28);
    const dx = Math.cos(angle) * halfW;
    const dy = Math.sin(angle) * halfW;

    // Tres puntos por fila (izq, centro, der) para poder formar el corte en "V" al final
    const notch = u === 1 ? 0.14 : 0;
    const nx = -Math.sin(angle) * notch * side;
    const ny = Math.cos(angle) * notch;

    positions.push(cx - dx, cy - dy, cz);
    positions.push(cx + nx, cy + ny, cz + 0.01);
    positions.push(cx + dx, cy + dy, cz);

    uvs.push(0, u, 0.5, u, 1, u);

    if (i < segs) {
      const a = i * 3;
      const b = a + 3;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
      indices.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildGift() {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshLambertMaterial({ color: GIFT_RED });
  const lidMat = new THREE.MeshLambertMaterial({ color: 0xe02a32 });

  /// Cinta magenta satinada y más luminosa
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: GIFT_RIBBON,
    emissive: 0x3f0e30,
    emissiveIntensity: 0.28,
    roughness: 0.22,
    metalness: 0.45,
    side: THREE.DoubleSide,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.25, 1.7), boxMat);
  body.position.y = -0.35;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.4, 1.86), lidMat);
  lid.position.y = 0.45;

  // Cintas en cruz sobre la caja y la tapa
  const bands = [
    [0.34, 1.26, 1.74, 0, -0.35],
    [1.74, 1.26, 0.34, 0, -0.35],
    [0.34, 0.42, 1.9, 0, 0.45],
    [1.9, 0.42, 0.34, 0, 0.45],
  ];
  g.add(body, lid);
  for (const [w, h, d, x, y] of bands) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ribbonMat);
    m.position.set(x, y, 0);
    g.add(m);
  }

  // Moño: lazos erguidos y huecos, nudo redondeado y colas en "V" al frente
  const bow = new THREE.Group();
  bow.position.set(0, 0.66, 0.0);

  const loopL = new THREE.Mesh(makeRibbonLoopGeometry(-1), ribbonMat);
  loopL.rotation.set(0.08, 0.06, 0.08);
  const loopR = new THREE.Mesh(makeRibbonLoopGeometry(1), ribbonMat);
  loopR.rotation.set(0.08, -0.06, -0.08);

  const knot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.24, 20),
    ribbonMat,
  );
  knot.rotation.z = Math.PI / 2;
  knot.scale.set(0.95, 1.0, 1.15);
  knot.position.set(0, 0.09, 0.08);

  bow.add(loopL, loopR, knot);
  g.add(bow);

  // Colas en "V" pegadas al frente de la tapa
  const tailL = new THREE.Mesh(makeRibbonTailGeometry(-1), ribbonMat);
  tailL.position.y = 0.66;
  const tailR = new THREE.Mesh(makeRibbonTailGeometry(1), ribbonMat);
  tailR.position.y = 0.66;
  g.add(tailL, tailR);

  return g;
}

function raysTexture() {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S / 2);
  grad.addColorStop(0, "rgba(255, 200, 90, 0.75)");
  grad.addColorStop(0.55, "rgba(255, 200, 90, 0.28)");
  grad.addColorStop(1, "rgba(255, 200, 90, 0)");
  ctx.fillStyle = grad;
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(S / 2, S / 2);
    ctx.arc(S / 2, S / 2, S / 2, a0, a0 + (Math.PI * 2) / N / 2.1);
    ctx.closePath();
    ctx.fill();
  }
  return toTexture(c, 2);
}

function softGlowTexture(inner, outer) {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.55, outer);
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  return toTexture(c, 1);
}

function starTexture() {
  const S = 64;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.2, "rgba(255,255,255,0.7)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.beginPath();
  ctx.moveTo(32, 2);
  ctx.lineTo(36, 28);
  ctx.lineTo(62, 32);
  ctx.lineTo(36, 36);
  ctx.lineTo(32, 62);
  ctx.lineTo(28, 36);
  ctx.lineTo(2, 32);
  ctx.lineTo(28, 28);
  ctx.closePath();
  ctx.fill();
  return toTexture(c, 1);
}

// ================= Confeti (expulsión radial en todas las direcciones) =================
function createConfetti(scene, origin) {
  const N = isMobileDevice() ? 120 : 185;
  const COLORS = [0xb53e8b, 0xf2b705, 0xe63946, 0x2ec4b6, 0x5b8def, 0xff8fab, 0xff7a1a];
  const geo = new THREE.PlaneGeometry(0.15, 0.09);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false;

  const col = new THREE.Color();
  const parts = [];
  for (let i = 0; i < N; i++) {
    col.setHex(COLORS[i % COLORS.length]);
    mesh.setColorAt(i, col);

    // Dirección aleatoria en 360° (arriba, abajo y a los lados)
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const sp = 3.2 + Math.random() * 5.8;
    const sinPhi = Math.sin(phi);

    parts.push({
      x: origin.x, y: origin.y, z: origin.z,
      vx: sinPhi * Math.cos(theta) * sp,
      vy: Math.cos(phi) * sp,
      vz: sinPhi * Math.sin(theta) * sp * 0.65 + 0.5,
      rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
      sx: (Math.random() - 0.5) * 14, sy: (Math.random() - 0.5) * 14, sz: (Math.random() - 0.5) * 14,
      ph: Math.random() * 6.28,
      s: 0.7 + Math.random() * 0.8,
    });
  }
  mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);

  const dummy = new THREE.Object3D();
  let age = 0;
  return {
    done: false,
    update(dt) {
      age += dt;
      const drag = Math.max(0, 1 - 1.15 * dt);
      for (let i = 0; i < N; i++) {
        const p = parts[i];
        p.vy -= 4.2 * dt; // gravedad más suave para que el estallido radial se aprecie
        p.vx *= drag; p.vy *= drag; p.vz *= drag;
        p.x += (p.vx + Math.sin(age * 6 + p.ph) * 0.45) * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += p.sx * dt; p.ry += p.sy * dt; p.rz += p.sz * dt;
        const fade = age > 2.4 ? Math.max(0, 1 - (age - 2.4)) : 1;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx, p.ry, p.rz);
        dummy.scale.setScalar(p.s * fade);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (age > 3.5 && !this.done) {
        this.done = true;
        scene.remove(mesh);
        mesh.dispose();
        geo.dispose();
        mat.dispose();
      }
    },
  };
}

// ================= Textos en pantalla (HTML) =================
function makeHint(text) {
  const el = document.createElement("div");
  el.textContent = text;
  el.style.cssText =
    "position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom) + 7vh);" +
    "text-align:center;padding:0 24px;pointer-events:none;opacity:0;" +
    `font:600 clamp(17px,2.6vw,24px) ${FONT};letter-spacing:0.04em;color:#8a4a6e;` +
    "text-shadow:0 1px 0 rgba(255,255,255,0.7);z-index:5;";
  document.body.appendChild(el);
  return el;
}

// ================= Sala de la tarjeta =================
export function start(imageUrl, frontCaption, backText, backSubtext, giftHintText, flipHintText, nextAngle) {
  const mobile = isMobileDevice();
  const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
  document.body.style.background = CREAM_CSS;
  document.body.appendChild(renderer.domElement);
  const dom = renderer.domElement;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(CREAM_HEX);
  scene.add(new THREE.AmbientLight(0xffffff, 1.9));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(2.5, 4, 5);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);

  // ---------- Regalo, con estela de luz detrás ----------
  const gift = buildGift();
  const giftRoot = new THREE.Group();
  giftRoot.position.y = -0.2;
  giftRoot.rotation.x = 0.10;
  giftRoot.add(gift);
  scene.add(giftRoot);

  const giftHit = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 2.8, 2.3),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  giftHit.position.y = 0.25;
  giftRoot.add(giftHit);

  const raysTex = raysTexture();
  const rays = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ map: raysTex, transparent: true, depthWrite: false, opacity: 0.8 }),
  );
  rays.position.set(0, 0.1, -1.4);
  scene.add(rays);

  const glowTexWarm = softGlowTexture("rgba(255,214,120,0.9)", "rgba(255,190,110,0.35)");
  const giftGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshBasicMaterial({ map: glowTexWarm, transparent: true, depthWrite: false, opacity: 0.9 }),
  );
  giftGlow.position.set(0, 0.1, -1.2);
  scene.add(giftGlow);

  // ---------- Tarjeta (oculta hasta abrir el regalo) ----------
  const frontMat = holoMaterial(frontTexture(imageUrl, frontCaption));
  const backMat = holoMaterial(backTexture(backText, backSubtext));
  const edge = new THREE.MeshBasicMaterial({ color: 0xe9d7a8 });
  const card = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, CARD_H, CARD_D), [
    edge, edge, edge, edge, frontMat, backMat,
  ]);
  card.visible = false;
  scene.add(card);

  const haloTex = softGlowTexture("rgba(255,205,235,0.95)", "rgba(255,215,150,0.45)");
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 7.6),
    new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false, opacity: 0 }),
  );
  halo.position.z = -0.35;
  halo.visible = false;
  scene.add(halo);

  const starTex = starTexture();
  const sparkleGroups = [];
  [0xffc83d, 0xff6fb8, 0xffb347].forEach((color, gi) => {
    const n = 12;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const rx = 1.35 + Math.random() * 1.1;
      const ry = 1.75 + Math.random() * 1.1;
      pos[i * 3] = Math.cos(a) * rx;
      pos[i * 3 + 1] = Math.sin(a) * ry;
      pos[i * 3 + 2] = -0.2 + Math.random() * 0.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.3, map: starTex, color, transparent: true, depthWrite: false, opacity: 0,
    });
    const pts = new THREE.Points(geo, mat);
    pts.visible = false;
    scene.add(pts);
    sparkleGroups.push({ pts, mat, phase: gi * 2.1 });
  });

  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: softGlowTexture("rgba(255,255,255,1)", "rgba(255,225,150,0.6)"),
      transparent: true, depthWrite: false, opacity: 0,
    }),
  );
  flash.position.set(0, 0.2, 0.9);
  flash.visible = false;
  scene.add(flash);

  startLoop("regalo", { volume: 0.5, fadeIn: 0.4 });

  // ---------- Cámara / tamaño ----------
  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / h;
    renderer.setSize(w, h);
    camera.aspect = aspect;
    camera.position.z = 6.5 * Math.max(1, 0.7 / aspect);
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  // ---------- Interacción ----------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function hits(event, object) {
    const rect = dom.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObject(object, true).length > 0;
  }

  let stage = "gift";
  let openT0 = 0;
  let cardT0 = 0;
  let confetti = null;
  let target = 0;

  const giftHint = makeHint(giftHintText);
  giftHint.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, fill: "forwards" });
  setTimeout(() => {
    if (stage === "gift") {
      giftHint.animate(
        [{ opacity: 1 }, { opacity: 0.55 }, { opacity: 1 }],
        { duration: 1800, iterations: Infinity, easing: "ease-in-out" },
      );
    }
  }, 600);

  function openGift() {
    stage = "opening";
    openT0 = clock.elapsedTime;
    stopLoop("regalo", { fadeOut: 0.2 });
    giftHint.getAnimations().forEach((a) => a.cancel());
    giftHint.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" }).finished
      .then(() => giftHint.remove())
      .catch(() => { });
  }

  function showFlipHint() {
    const hint = makeHint(flipHintText);
    hint.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }],
      { duration: 1300, iterations: 3 },
    ).finished
      .then(() => hint.remove())
      .catch(() => hint.remove());
  }

  dom.addEventListener("click", (e) => {
    if (stage === "gift" && hits(e, giftHit)) openGift();
    else if (stage === "card" && hits(e, card)) {
      target = nextAngle(target);
      playSound("voltear");
    }
  });

  let lastPointer = null;
  const pointerNorm = new THREE.Vector2();
  dom.addEventListener("pointermove", (e) => {
    pointerNorm.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    if (e.pointerType === "mouse") lastPointer = e;
  });
  dom.addEventListener("pointerleave", () => {
    lastPointer = null;
  });

  // ---------- Bucle de animación ----------
  const clock = new THREE.Clock();
  const holoPointer = new THREE.Vector2();
  const clamp01 = (v) => Math.min(1, Math.max(0, v));

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    if (stage !== "card") {
      rays.rotation.z += dt * 0.18;

      if (stage === "gift") {
        const enter = easeOutElastic(clamp01(t / 0.9));
        const cycle = 1.9;
        const u = (t % cycle) / cycle;
        let hop = 0;
        let squash = 0;
        if (u < 0.42) {
          const v = u / 0.42;
          hop = 4 * v * (1 - v) * 0.26;
          squash = Math.sin(v * Math.PI) * 0.05;
        } else {
          const tail = (u - 0.42) / 0.58;
          squash = -Math.exp(-7 * tail) * Math.sin(tail * 20) * 0.05;
        }
        gift.position.y = hop;
        gift.scale.set(enter * (1 - squash * 0.6), enter * (1 + squash), enter * (1 - squash * 0.6));
        gift.rotation.z = Math.sin(t * 3.2) * 0.02 * (hop > 0 ? 1 : 0);
        giftGlow.material.opacity = 0.75 + Math.sin(t * 2.4) * 0.15;
      } else {
        const a = t - openT0;
        if (a < 0.16) {
          const s = 1 + (a / 0.16) * 0.22;
          gift.scale.set(s, s, s);
        } else if (gift.visible) {
          gift.visible = false;
          giftHit.visible = false;
          confetti = createConfetti(scene, new THREE.Vector3(0, 0.2, 0.4));
          playSound("confeti");
          flash.visible = true;
          stage = "card";
          cardT0 = t + 0.1;
          setTimeout(showFlipHint, 450);
          startLoop("tarjeta", { volume: 0.45, fadeIn: 0.9 });
        }
      }
    }

    if (stage === "card") {
      const k = clamp01(1 - (t - cardT0 + 0.1) / 0.6);
      rays.material.opacity = 0.8 * k;
      giftGlow.material.opacity = 0.8 * k;
      if (k <= 0) {
        rays.visible = false;
        giftGlow.visible = false;
      } else {
        rays.rotation.z += dt * 0.3;
      }

      const f = clamp01((t - cardT0 + 0.1) / 0.55);
      if (f < 1) {
        flash.scale.setScalar(1 + f * 7);
        flash.material.opacity = (1 - f) * 0.9;
      } else {
        flash.visible = false;
      }

      const a = t - cardT0;
      if (a > 0) {
        if (!card.visible) {
          card.visible = true;
          halo.visible = true;
          sparkleGroups.forEach((s) => (s.pts.visible = true));
        }
        const appear = easeOutElastic(clamp01(a / 1.1));
        card.scale.setScalar(Math.max(0.0001, appear));
        const settle = clamp01(a / 1.1);

        card.rotation.y += (target - card.rotation.y) * 0.08;
        card.position.y = Math.sin(t * 1.2) * 0.12;
        card.rotation.x = Math.sin(t * 0.8) * 0.04;

        holoPointer.lerp(pointerNorm, 0.06);
        for (const m of [frontMat, backMat]) {
          m.uniforms.uTime.value = t;
          m.uniforms.uTilt.value = card.rotation.y;
          m.uniforms.uPointer.value.copy(holoPointer);
        }

        halo.position.y = card.position.y;
        halo.scale.setScalar(0.85 + 0.15 * appear);
        halo.material.opacity = settle * (0.55 + Math.sin(t * 1.7) * 0.12);
        for (const s of sparkleGroups) {
          const tw = 0.5 + 0.5 * Math.sin(t * 2.3 + s.phase);
          s.mat.opacity = settle * (0.25 + 0.75 * tw);
          s.mat.size = 0.2 + 0.16 * tw;
          s.pts.position.y = card.position.y;
          s.pts.rotation.z = Math.sin(t * 0.2 + s.phase) * 0.08;
        }
      }
    }

    if (confetti && !confetti.done) confetti.update(dt);

    if (lastPointer) {
      const over =
        (stage === "gift" && hits(lastPointer, giftHit)) ||
        (stage === "card" && card.visible && hits(lastPointer, card));
      dom.style.cursor = over ? "pointer" : "default";
    }

    renderer.render(scene, camera);
  }
  animate();
}