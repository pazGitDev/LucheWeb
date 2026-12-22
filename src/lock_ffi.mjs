import * as THREE from "three";
import {
  createSnow,
  makePolygonGeometry,
  makeQuadGeometry,
  playSound,
  requestMotionPermission,
  startLoop,
  stopLoop,
  toTexture,
  unlockAudio,
  wrapText,
} from "./fx_ffi.mjs";

// ================= AJUSTES (puedes tocarlos) =================
const MAX_YAW = THREE.MathUtils.degToRad(60);   // giro máximo horizontal de la cámara
const MAX_PITCH = THREE.MathUtils.degToRad(7);  // giro vertical suave con ratón en PC
const MAX_ROLL = THREE.MathUtils.degToRad(3.2); // inclinación lateral suave al mirar a los lados
const PHONE_SENSITIVITY = 1.5; // móvil: 1.5 = giras 40° y la cámara gira 60°
const PHONE_DIRECTION = 1;     // si en el móvil gira al revés, cámbialo a -1
const SMOOTH = 0.08;           // suavidad del giro de cámara

const MAX_DIGITS = 6;
const KEYPAD_SCALE = 0.78; // tamaño general del teclado
const PAPER_Z = 3.4;       // más alto = papeles más hacia los lados (más cerca de ti)
const WALL_H = 24;         // altura de las paredes

const KEY_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["back", "0", "enter"],
];
const LABELS = { back: "⌫", enter: "↵" };
const COL_X = [-0.86, 0.0, 0.86];
const ROW_Y = [0.64, -0.05, -0.74, -1.46];
const KEY_TRAVEL = 0.10; // cuánto se hunde una tecla al pulsarla

// Polígonos irregulares (en sentido antihorario: sup-izq, inf-izq, inf-der, sup-der)
const PANEL_POLY = [[-1.78, 1.32], [-1.78, -1.96], [1.80, -2.18], [1.80, 1.48]];
const DISPLAY_HOUSING_POLY = [[-1.42, 2.66], [-1.42, 1.62], [1.46, 1.72], [1.44, 2.54]];
const DISPLAY_SCREEN_POLY = [[-1.24, 2.48], [-1.24, 1.76], [1.28, 1.84], [1.26, 2.38]];

const KEY_POLYS = {
  "1": [[-0.35, 0.25], [-0.33, -0.24], [0.34, -0.21], [0.33, 0.22]],
  "2": [[-0.33, 0.19], [-0.34, -0.22], [0.34, -0.20], [0.35, 0.26]],
  "3": [[-0.34, 0.21], [-0.32, -0.21], [0.37, -0.25], [0.38, 0.27]],
  "4": [[-0.34, 0.23], [-0.33, -0.25], [0.34, -0.19], [0.33, 0.19]],
  "5": [[-0.33, 0.21], [-0.34, -0.20], [0.33, -0.22], [0.34, 0.24]],
  "6": [[-0.33, 0.23], [-0.33, -0.20], [0.38, -0.27], [0.37, 0.19]],
  "7": [[-0.35, 0.24], [-0.34, -0.24], [0.33, -0.21], [0.33, 0.21]],
  "8": [[-0.34, 0.20], [-0.33, -0.23], [0.34, -0.21], [0.35, 0.25]],
  "9": [[-0.33, 0.25], [-0.33, -0.21], [0.37, -0.23], [0.38, 0.20]],
  back: [[-0.35, 0.26], [-0.34, -0.27], [0.33, -0.22], [0.32, 0.21]],
  "0": [[-0.34, 0.21], [-0.33, -0.23], [0.36, -0.24], [0.34, 0.23]],
  enter: [[-0.33, 0.23], [-0.34, -0.25], [0.38, -0.28], [0.39, 0.24]],
};

function panelGradientTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, "#cc529d");
  grad.addColorStop(0.52, "#a13689");
  grad.addColorStop(1, "#6e1f71");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return toTexture(c, 4);
}

function keyTexture(text, topColor, bottomColor, fg) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 180;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 256, 180);
  grad.addColorStop(0, topColor);
  grad.addColorStop(1, bottomColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 180);
  ctx.fillStyle = fg;
  ctx.font = "600 84px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 94);
  return toTexture(c);
}

function drawPaper(canvas, text) {
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fdf6e3";
  ctx.fillRect(0, 0, 600, 800);

  // Marco cálido navideño (dorado exterior + línea fina carmesí)
  ctx.strokeStyle = "#d4b982";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 592, 792);
  ctx.strokeStyle = "#9e2a2b";
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 564, 764);

  ctx.fillStyle = "#2a201b";
  ctx.font = '600 52px "Caveat", cursive';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const lines = wrapText(ctx, text, 490);
  const lh = 64;
  const y0 = 400 - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => ctx.fillText(l, 300, y0 + i * lh));
}

function paperTexture(text) {
  const c = document.createElement("canvas");
  c.width = 600;
  c.height = 800;
  drawPaper(c, text);
  const tex = toTexture(c);

  // Si la fuente manuscrita termina de cargar después, redibuja el papel
  if (document.fonts && document.fonts.load) {
    document.fonts
      .load('600 52px "Caveat"')
      .then(() => {
        drawPaper(c, text);
        tex.needsUpdate = true;
      })
      .catch(() => {});
  }
  return tex;
}

// ================= Pantalla de la combinación =================
export function show_lock(leftNote, rightNote, addDigit, removeDigit, isCorrect, onUnlock) {
  // ---------- Renderer, escena y cámara ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const dom = renderer.domElement;
  dom.style.touchAction = "none";
  document.body.style.background = "#050408";
  document.body.appendChild(dom);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050408);
  scene.fog = new THREE.FogExp2(0x050408, 0.055);

  // Iluminación base muy baja para mantener el cuarto casi a oscuras
  scene.add(new THREE.AmbientLight(0x281c36, 0.24));

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 6.5);
  camera.rotation.order = "YXZ";

  // ---------- "Lámpara de lava" a los pies de la cámara ----------
  const lavaRig = new THREE.Group();
  lavaRig.position.copy(camera.position);
  scene.add(lavaRig);

  const COL_CELESTE = new THREE.Color(0x78e2ff);
  const COL_ROSA_CELESTE = new THREE.Color(0xf09eff);
  const COL_PURPURA = new THREE.Color(0x9d3dff);
  const COL_MAGENTA = new THREE.Color(0xff2a9d);

  // Haz principal desde abajo apuntando hacia donde mira el usuario
  const lavaBeam = new THREE.SpotLight(0xd966ff, 28, 16, Math.PI / 2.9, 0.88, 1.35);
  lavaBeam.position.set(0, -2.55, -0.35);
  lavaBeam.target.position.set(0, 0.2, -6.5);
  lavaRig.add(lavaBeam, lavaBeam.target);

  // Burbujas de luz púrpura, magenta y celeste medio rosa bajo la cámara
  const blobPurple = new THREE.PointLight(0x9d3dff, 17, 15, 1.35);
  blobPurple.position.set(-0.65, -2.6, -0.9);

  const blobMagenta = new THREE.PointLight(0xff2a9d, 16, 15, 1.35);
  blobMagenta.position.set(0.6, -2.4, -1.0);

  const blobCyanPink = new THREE.PointLight(0xb8c4ff, 15, 15, 1.35);
  blobCyanPink.position.set(0, -2.7, -0.65);

  lavaRig.add(blobPurple, blobMagenta, blobCyanPink);

  // ---------- Habitación neutra oscura (para reflejar fielmente las luces de color) ----------
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3a3844, roughness: 0.92, metalness: 0.05 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x26242e, roughness: 0.95 });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x18161f, roughness: 1 });

  const back = new THREE.Mesh(new THREE.PlaneGeometry(10, WALL_H), wallMat);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(10, WALL_H), wallMat);
  left.position.set(-5, 0, 5);
  left.rotation.y = Math.PI / 2;
  const right = new THREE.Mesh(new THREE.PlaneGeometry(10, WALL_H), wallMat);
  right.position.set(5, 0, 5);
  right.rotation.y = -Math.PI / 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -WALL_H / 2, 5);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, WALL_H / 2, 5);
  scene.add(back, left, right, floor, ceiling);

  // ---------- Nieve suave en la escena ----------
  const snow = createSnow(scene, {
    count: 110,
    width: 9.2,
    height: 10,
    zMin: 0.6,
    zMax: 5.8,
    size: 0.11,
    speedMin: 0.35,
    speedMax: 0.75,
    opacity: 0.52,
  });

  // ---------- Papeles colgados ----------
  function addPaper(text, x, rotY, z, tilt) {
    const g = new THREE.Group();
    const tex = paperTexture(text);
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 3.2),
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xdfd4f0,
        emissiveIntensity: 0.14,
        roughness: 0.9,
      }),
    );
    const tape = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xb3262e, transparent: true, opacity: 0.9 }),
    );
    tape.position.set(0, 1.6, 0.005);
    g.add(paper, tape);
    g.position.set(x, 0.3, z);
    g.rotation.y = rotY;
    g.rotation.z = tilt;
    scene.add(g);
  }
  addPaper(leftNote, -4.99, Math.PI / 2, PAPER_Z, 0.03);
  addPaper(rightNote, 4.99, -Math.PI / 2, PAPER_Z, -0.03);

  // ---------- Teclado 3D irregular (Orquídea, Lavanda y Oro Rosa) ----------
  const keypad = new THREE.Group();
  keypad.scale.setScalar(KEYPAD_SCALE);
  keypad.position.y = -0.15;
  scene.add(keypad);

  const panelTex = panelGradientTexture();
  const panelFrontMat = new THREE.MeshStandardMaterial({
    map: panelTex,
    emissiveMap: panelTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.16,
    roughness: 0.45,
    metalness: 0.12,
  });
  const panelSideMat = new THREE.MeshStandardMaterial({
    color: 0x7b2575,
    emissive: 0x260824,
    emissiveIntensity: 0.35,
    roughness: 0.45,
    metalness: 0.18,
  });
  const roseGoldMat = new THREE.MeshStandardMaterial({
    color: 0xe8b4a6,
    emissive: 0x3a1c22,
    emissiveIntensity: 0.25,
    metalness: 0.72,
    roughness: 0.28,
  });
  const screwSlotMat = new THREE.MeshStandardMaterial({
    color: 0x5c3430,
    roughness: 0.6,
  });

  // Panel inferior poligonal
  const lowerPanel = new THREE.Mesh(
    makePolygonGeometry(PANEL_POLY, 0.24, 0.02),
    [panelFrontMat, panelSideMat],
  );
  lowerPanel.position.z = 0.02;
  keypad.add(lowerPanel);

  // 4 tornillos sobresalientes en las esquinas
  const screwCollarGeo = new THREE.CylinderGeometry(0.102, 0.112, 0.04, 20);
  const screwDomeGeo = new THREE.SphereGeometry(0.088, 20, 14);
  const screwSlotGeo = new THREE.BoxGeometry(0.11, 0.018, 0.03);
  const screwAngles = [0.4, -0.5, 0.85, -0.25];
  [
    [-1.52, 1.15],
    [1.54, 1.28],
    [-1.52, -1.78],
    [1.54, -1.98],
  ].forEach(([sx, sy], idx) => {
    const screw = new THREE.Group();
    const collar = new THREE.Mesh(screwCollarGeo, roseGoldMat);
    collar.rotation.x = Math.PI / 2;
    const dome = new THREE.Mesh(screwDomeGeo, roseGoldMat);
    dome.scale.set(1, 1, 0.62);
    dome.position.z = 0.03;
    const slot = new THREE.Mesh(screwSlotGeo, screwSlotMat);
    slot.position.z = 0.074;
    slot.rotation.z = screwAngles[idx];
    screw.add(collar, dome, slot);
    screw.position.set(sx, sy, 0.28);
    keypad.add(screw);
  });

  // Conectores entre pantalla superior y panel inferior (1 izquierdo + 2 derechos)
  const brackets = [
    { w: 0.42, h: 0.44, d: 0.14, x: -0.76, y: 1.50, rz: 0.06 },
    { w: 0.24, h: 0.42, d: 0.14, x: 0.54, y: 1.55, rz: -0.04 },
    { w: 0.11, h: 0.42, d: 0.14, x: 0.86, y: 1.56, rz: -0.04 },
  ];
  for (const b of brackets) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), roseGoldMat);
    post.position.set(b.x, b.y, 0.11);
    post.rotation.z = b.rz;
    keypad.add(post);
  }

  // Segmento superior separado de la pantalla
  const displayHousing = new THREE.Mesh(
    makePolygonGeometry(DISPLAY_HOUSING_POLY, 0.22, 0.02),
    [panelFrontMat, panelSideMat],
  );
  displayHousing.position.z = 0.02;
  keypad.add(displayHousing);

  // Pantallita poligonal de dígitos
  const dispCanvas = document.createElement("canvas");
  dispCanvas.width = 512;
  dispCanvas.height = 128;
  const dispTex = toTexture(dispCanvas);
  const display = new THREE.Mesh(
    makeQuadGeometry(DISPLAY_SCREEN_POLY),
    new THREE.MeshBasicMaterial({ map: dispTex }),
  );
  display.position.z = 0.264;
  keypad.add(display);

  function drawDisplay(value, state = "normal") {
    const ctx = dispCanvas.getContext("2d");
    ctx.fillStyle = state === "error" ? "#520d26" : state === "ok" ? "#0f3324" : "#140610";
    ctx.fillRect(0, 0, 512, 128);
    ctx.font = "bold 76px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const slot = 512 / MAX_DIGITS;
    for (let i = 0; i < MAX_DIGITS; i++) {
      const filled = i < value.length;
      ctx.fillStyle = filled
        ? state === "error" ? "#ff85b3" : state === "ok" ? "#96f2d7" : "#ffe2fa"
        : state === "error" ? "#963c5e" : "#63355b";
      ctx.fillText(filled ? value[i] : "–", slot * i + slot / 2, 66);
    }
    dispTex.needsUpdate = true;
  }

  // 12 teclas irregulares en lavanda pastel (y Enter en orquídea rosa)
  const keyMeshes = [];
  const keyByName = {};
  const baseZ = 0.27;

  KEY_ROWS.forEach((row, r) => {
    row.forEach((name, c) => {
      const isEnter = name === "enter";
      const topCol = isEnter ? "#f6a6d3" : "#e6cdff";
      const botCol = isEnter ? "#ca569d" : "#b792f6";
      const fg = isEnter ? "#fff5fc" : "#2b0d38";

      const tex = keyTexture(LABELS[name] ?? name, topCol, botCol, fg);
      const frontMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: isEnter ? 0xffb3df : 0xd9bfff,
        emissiveIntensity: isEnter ? 0.25 : 0.22,
        roughness: 0.42,
      });
      const sideMat = new THREE.MeshStandardMaterial({
        color: isEnter ? 0xa84081 : 0x8e69d9,
        emissive: isEnter ? 0x3b122b : 0x2a1b4f,
        emissiveIntensity: 0.22,
        roughness: 0.45,
      });

      const mesh = new THREE.Mesh(
        makePolygonGeometry(KEY_POLYS[name], 0.16, 0.018),
        [frontMat, sideMat],
      );
      mesh.position.set(COL_X[c], ROW_Y[r], baseZ);
      mesh.userData = { key: name, baseZ, pulse: 0 };
      keypad.add(mesh);
      keyMeshes.push(mesh);
      keyByName[name] = mesh;
    });
  });

  // Inicia el sonido en bucle de la sala
  startLoop("sala", { volume: 0.45, fadeIn: 0.8 });

  // ---------- Lógica de la combinación ----------
  let value = "";
  let busy = false;
  let shakeEnd = 0;
  drawDisplay(value);

  function press(key) {
    if (busy) return;
    unlockAudio();
    playSound("tecla");

    if (key === "back") value = removeDigit(value);
    else if (key === "enter") {
      if (value.length === 0) return;
      return submit();
    } else value = addDigit(value, key);

    drawDisplay(value);
    // Si se llenan los 6 dígitos y son incorrectos, se detecta solo
    if (value.length === MAX_DIGITS && !isCorrect(value)) submit();
  }

  function submit() {
    busy = true;
    if (isCorrect(value)) {
      drawDisplay(value, "ok");
      setTimeout(() => playSound("aceptar"), 85);
      setTimeout(unlock, 700);
    } else {
      setTimeout(() => playSound("error"), 85);
      shakeEnd = clock.elapsedTime + 0.4;
      // 3 parpadeos rojos (cada uno: 250 ms encendido + 250 ms apagado) y se vacía
      let step = 0;
      const blink = () => {
        if (step >= 6) {
          value = "";
          drawDisplay(value);
          busy = false;
          return;
        }
        drawDisplay(value, step % 2 === 0 ? "error" : "normal");
        step++;
        setTimeout(blink, 250);
      };
      blink();
    }
  }

  function unlock() {
    stopLoop("sala", { fadeOut: 0.7 });
    dom.style.transition = "opacity 0.5s ease";
    dom.style.opacity = "0";
    setTimeout(() => {
      cleanup();
      onUnlock();
    }, 500);
  }

  // ---------- Interacción: ratón / toque ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function keyAt(e) {
    const r = dom.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(keyMeshes, false)[0];
    return hit ? hit.object : null;
  }

  let yaw = 0;
  let targetYaw = 0;
  let pitch = 0;
  let targetPitch = 0;
  let roll = 0;
  let held = null;
  let moved = false;
  let downX = 0, downY = 0;
  let lastPointer = null;
  const clamp = (v) => Math.max(-MAX_YAW, Math.min(MAX_YAW, v));

  function onPointerDown(e) {
    downX = e.clientX;
    downY = e.clientY;
    moved = false;
    held = keyAt(e);
  }

  function onPointerMove(e) {
    lastPointer = e;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) moved = true;
    // Solo el ratón mueve la cámara en PC. En móvil lo hace el giroscopio.
    if (e.pointerType === "mouse") {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      targetYaw = -nx * MAX_YAW;     // ratón a la izquierda → cámara a la izquierda
      targetPitch = -ny * MAX_PITCH; // ratón arriba → ligera mirada hacia arriba
    }
  }

  function onPointerUp(e) {
    if (held && !moved && keyAt(e) === held) press(held.userData.key);
    held = null;
  }

  function onPointerCancel() { held = null; }
  function onPointerLeave() { lastPointer = null; }

  dom.addEventListener("pointerdown", onPointerDown);
  dom.addEventListener("pointermove", onPointerMove);
  dom.addEventListener("pointerup", onPointerUp);
  dom.addEventListener("pointercancel", onPointerCancel);
  dom.addEventListener("pointerleave", onPointerLeave);

  // ---------- Interacción: giro del teléfono ----------
  // Panel de diagnóstico: solo aparece si abres la web con ?debug al final
  const debugEl = new URLSearchParams(location.search).has("debug")
    ? document.createElement("div")
    : null;
  if (debugEl) {
    debugEl.style.cssText =
      "position:fixed;top:0;left:0;z-index:20;background:#000c;color:#0f0;" +
      "font:12px monospace;padding:6px;white-space:pre;pointer-events:none";
    document.body.appendChild(debugEl);
  }
  let sensorEvents = 0;
  let lastOri = null;
  let heading0 = null;

  // Hacia dónde apunta la parte trasera del móvil (en el plano horizontal)
  function headingOf(e) {
    const d = Math.PI / 180;
    const a = e.alpha * d, b = e.beta * d, g = e.gamma * d;
    const vx = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g);
    const vy = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
    if (Math.hypot(vx, vy) < 0.15) return null; // móvil casi plano: lectura poco fiable
    return Math.atan2(vx, vy);
  }

  function onOrientation(e) {
    sensorEvents++;
    lastOri = e;
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    const h = headingOf(e);
    if (h === null) return;
    if (heading0 === null) heading0 = h; // la primera posición es el "centro"
    let diff = h - heading0;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff)); // normaliza a -180°..180°
    targetYaw = clamp(-diff * PHONE_SENSITIVITY * PHONE_DIRECTION);
    targetPitch = 0;
  }
  window.addEventListener("deviceorientation", onOrientation);
  window.addEventListener("pointerup", requestMotionPermission);

  // ---------- Teclado físico (PC) ----------
  function onKey(e) {
    let name = null;
    if (/^[0-9]$/.test(e.key)) name = e.key;
    else if (e.key === "Backspace") name = "back";
    else if (e.key === "Enter") name = "enter";
    if (!name) return;
    e.preventDefault();
    keyByName[name].userData.pulse = 1;
    press(name);
  }
  window.addEventListener("keydown", onKey);

  // ---------- Tamaño de pantalla ----------
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // En pantallas estrechas (móvil vertical) ampliamos el campo de visión
    const minAspect = 0.6;
    const half = Math.tan(THREE.MathUtils.degToRad(25));
    camera.fov = camera.aspect < minAspect
      ? THREE.MathUtils.radToDeg(2 * Math.atan((half * minAspect) / camera.aspect))
      : 50;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  // ---------- Bucle de animación ----------
  const clock = new THREE.Clock();
  let raf = 0;
  function animate() {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const now = clock.elapsedTime;

    yaw += (targetYaw - yaw) * SMOOTH;
    pitch += (targetPitch - pitch) * SMOOTH;
    const targetRoll = (yaw / MAX_YAW) * MAX_ROLL;
    roll += (targetRoll - roll) * SMOOTH;
    camera.rotation.set(pitch, yaw, roll, "YXZ");

    // La lámpara de lava sigue el giro de la cámara desde los pies del jugador
    lavaRig.rotation.y = yaw;

    blobPurple.position.x = Math.sin(now * 0.65) * 0.75;
    blobPurple.position.y = -2.55 + Math.sin(now * 0.48) * 0.32;
    blobPurple.intensity = 15 + Math.sin(now * 0.9) * 3.5;

    blobMagenta.position.x = Math.cos(now * 0.55) * 0.72;
    blobMagenta.position.y = -2.45 + Math.cos(now * 0.52) * 0.35;
    blobMagenta.intensity = 14.5 + Math.cos(now * 1.05) * 3.5;

    blobCyanPink.position.x = Math.sin(now * 0.45 + 1.4) * 0.55;
    blobCyanPink.position.y = -2.65 + Math.sin(now * 0.62 + 2.1) * 0.28;
    blobCyanPink.color.lerpColors(COL_CELESTE, COL_ROSA_CELESTE, 0.5 + 0.5 * Math.sin(now * 0.7));
    blobCyanPink.intensity = 13.5 + Math.sin(now * 0.8 + 1) * 3;

    const beamMix = 0.5 + 0.5 * Math.sin(now * 0.5);
    lavaBeam.color.lerpColors(COL_PURPURA, COL_MAGENTA, beamMix);

    snow.update(now, dt);

    for (const k of keyMeshes) {
      const d = k.userData;
      d.pulse = Math.max(0, d.pulse - dt * 8);
      const depth = k === held ? 1 : d.pulse;
      k.position.z += (d.baseZ - depth * KEY_TRAVEL - k.position.z) * 0.4;
    }

    const shake = Math.max(0, shakeEnd - now) / 0.4;
    keypad.position.x = Math.sin(now * 60) * 0.08 * shake;

    dom.style.cursor = lastPointer && keyAt(lastPointer) ? "pointer" : "default";

    if (debugEl) {
      debugEl.textContent =
        `https/seguro: ${window.isSecureContext}\n` +
        `eventos del sensor: ${sensorEvents}\n` +
        `alpha: ${lastOri ? lastOri.alpha?.toFixed(0) : "-"}  beta: ${lastOri ? lastOri.beta?.toFixed(0) : "-"}  gamma: ${lastOri ? lastOri.gamma?.toFixed(0) : "-"}\n` +
        `yaw: ${(yaw * 180 / Math.PI).toFixed(0)}°  roll: ${(roll * 180 / Math.PI).toFixed(1)}°`;
    }

    renderer.render(scene, camera);
  }
  animate();

  // ---------- Limpieza al desbloquear ----------
  function cleanup() {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("deviceorientation", onOrientation);
    window.removeEventListener("pointerup", requestMotionPermission);
    dom.removeEventListener("pointerdown", onPointerDown);
    dom.removeEventListener("pointermove", onPointerMove);
    dom.removeEventListener("pointerup", onPointerUp);
    dom.removeEventListener("pointercancel", onPointerCancel);
    dom.removeEventListener("pointerleave", onPointerLeave);
    if (debugEl) debugEl.remove();
    snow.dispose();
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    });
    renderer.dispose();
    dom.remove();
  }
}
