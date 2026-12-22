import * as THREE from "three";
import { createSnow, startLoop, toTexture, wrapText } from "./fx_ffi.mjs";

const CARD_W = 2;
const CARD_H = 3;
const CARD_D = 0.02;
const TEX_W = 1024;
const TEX_H = 1536;
const MARGIN = 80;
const INNER_BG = "#f6efe2";
const FRAME_BG = "#fcf7ec";
const GOLD_BORDER = "#cfa856";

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

// Cara delantera: marco cálido + imagen (recortada tipo "cover")
function frontTexture(url) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext("2d");
  const texture = toTexture(canvas, 8);
  const { x, y, w, h } = paintCardFrame(ctx);

  ctx.fillStyle = "#2a201b";
  ctx.font = "56px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Imagen aquí", TEX_W / 2, TEX_H / 2);

  const img = new Image();
  img.onload = () => {
    const scale = Math.max(w / img.width, h / img.height);
    const sw = w / scale;
    const sh = h / scale;
    const sx = (img.width - sw) / 2;
    const sy = (img.height - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    texture.needsUpdate = true;
  };
  img.src = url;
  return texture;
}

// Cara trasera: marco cálido + texto centrado con salto de línea automático
function backTexture(text) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext("2d");
  const texture = toTexture(canvas, 8);
  const { w } = paintCardFrame(ctx);

  ctx.fillStyle = "#1d2a22";
  ctx.font = "60px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const lines = wrapText(ctx, text, w - 120);
  const lineHeight = 84;
  const startY = TEX_H / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((l, i) => ctx.fillText(l, TEX_W / 2, startY + i * lineHeight));

  return texture;
}

export function start(imageUrl, backText, nextAngle) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  document.body.style.background = "#13221a";
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x13221a);

  startLoop("tarjeta", { volume: 0.45, fadeIn: 0.9 });

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);

  const snow = createSnow(scene, {
    count: 95,
    width: 8,
    height: 7,
    zMin: -3,
    zMax: 3.5,
    size: 0.09,
    speedMin: 0.3,
    speedMax: 0.65,
    opacity: 0.65,
  });

  const edge = new THREE.MeshBasicMaterial({ color: 0xf7f0e1 });
  const materials = [
    edge, // +x
    edge, // -x
    edge, // +y
    edge, // -y
    new THREE.MeshBasicMaterial({ map: frontTexture(imageUrl) }), // +z (delante)
    new THREE.MeshBasicMaterial({ map: backTexture(backText) }), // -z (detrás)
  ];
  const card = new THREE.Mesh(
    new THREE.BoxGeometry(CARD_W, CARD_H, CARD_D),
    materials,
  );
  scene.add(card);

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / h;
    renderer.setSize(w, h);
    camera.aspect = aspect;
    // En pantallas estrechas (móvil) alejamos la cámara para que quepa la tarjeta
    camera.position.z = 6.5 * Math.max(1, 0.7 / aspect);
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  // Detección de clic sobre la tarjeta
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function isOverCard(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObject(card).length > 0;
  }

  let target = 0; // ángulo objetivo (lo calcula Gleam)
  renderer.domElement.addEventListener("click", (e) => {
    if (isOverCard(e)) target = nextAngle(target);
  });

  let lastPointer = null;
  renderer.domElement.addEventListener("pointermove", (e) => {
    lastPointer = e;
  });
  renderer.domElement.addEventListener("pointerleave", () => {
    lastPointer = null;
  });

  const clock = new THREE.Clock();

  function animate() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    snow.update(t, dt);

    card.rotation.y += (target - card.rotation.y) * 0.08; // giro suave
    card.position.y = Math.sin(t * 1.2) * 0.12;           // flotación
    card.rotation.x = Math.sin(t * 0.8) * 0.04;

    renderer.domElement.style.cursor =
      lastPointer && isOverCard(lastPointer) ? "pointer" : "default";

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }
  animate();
}
