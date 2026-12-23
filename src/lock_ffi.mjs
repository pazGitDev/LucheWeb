import * as THREE from "three";
import {
  CREAM_CSS,
  CREAM_HEX,
  KEYPAD,
  circlePoints,
  getImage,
  isMobileDevice,
  makePolygonGeometry,
  makeQuadGeometry,
  playSound,
  requestMotionPermission,
  roundedRectPoints,
  startLoop,
  stopLoop,
  toTexture,
  unlockAudio,
} from "./fx_ffi.mjs";

// ================= AJUSTES (puedes tocarlos) =================
const MAX_YAW = THREE.MathUtils.degToRad(60);   // giro máximo horizontal de la cámara
const MAX_PITCH = THREE.MathUtils.degToRad(7);  // giro vertical suave con ratón en PC
const MAX_ROLL = THREE.MathUtils.degToRad(3.2); // inclinación lateral suave al mirar a los lados
const PHONE_SENSITIVITY = 1.5; // móvil: 1.5 = giras 40° y la cámara gira 60°
const PHONE_DIRECTION = 1;     // si en el móvil gira al revés, cámbialo a -1
const SMOOTH = 0.08;           // suavidad del giro de cámara

const MAX_DIGITS = 6;
const KEYPAD_SCALE = 0.72;     // tamaño general del teclado
const KEYPAD_GLOW = 0.5;       // brillo base del teclado (más alto = más "plano" y claro)
const KEY_TRAVEL = 0.1;        // cuánto se hunde una tecla al pulsarla

// Grabados (PNG) en las paredes laterales
const ART_Z = 3.4;             // posición a lo largo de la pared (más alto = más cerca de ti)
const ART_Y = 0.3;             // altura del centro del grabado
const ART_HEIGHT = 3.4;        // alto del grabado (el ancho se calcula con su proporción original)
const ART_MAX_WIDTH = 4.2;     // ancho máximo permitido
const ART_GLOW = 0.25;         // legibilidad extra del grabado en la oscuridad

// Habitación
const BACK_W = 10;             // ancho de la pared del fondo
const SIDE_LEN = 9;            // profundidad de las paredes laterales
const WALL_H = 12;             // alto de las paredes (no hace falta más: no se ve el techo ni el suelo)
const SIDE_Z = 4.5;            // centro de las paredes laterales en Z

// Luces navideñas (parte alta de las 3 paredes)
const STRAND_Y = 2.35;
const STRAND_SAG = 0.3;

const UNLOCK_TIME = 2.2;       // segundos que dura la transición al desbloquear

const KEY_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["back", "0", "enter"],
];

// Colores de las teclas (normal / iluminada / color del grabado)
const KEY_STYLE = {
  num: { top: "#ffd400", bot: "#e8872a", litTop: "#fff7b8", litBot: "#ffd34d", ink: "#9a4a00" },
  back: { top: "#ff8c00", bot: "#e3441f", litTop: "#ffd2a6", litBot: "#ff9a5c", ink: "#6a1a05" },
  enter: { top: "#d9ff00", bot: "#4fd428", litTop: "#f7ffb8", litBot: "#b5ff7a", ink: "#2c6600" },
};

const BULB_COLORS = [0xff4040, 0xffd23f, 0x3bff7a, 0x3fa9ff, 0xff7ac6];

// ================= Texturas con canvas =================
function gradientTexture(w, h, [x0, y0, x1, y1], stops) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return toTexture(c, 4);
}

function keyFaceTexture(name, lit) {
  const st = KEY_STYLE[name === "back" ? "back" : name === "enter" ? "enter" : "num"];
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, lit ? st.litTop : st.top);
  g.addColorStop(1, lit ? st.litBot : st.bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // Grabado: oscuro suave en reposo, negro puro cuando la tecla se ilumina (LED)
  const ink = lit ? "#000000" : st.ink;
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (name === "back") {
    ctx.beginPath();
    ctx.moveTo(92, 64);
    ctx.lineTo(38, 64);
    ctx.moveTo(60, 42);
    ctx.lineTo(38, 64);
    ctx.lineTo(60, 86);
    ctx.stroke();
  } else if (name === "enter") {
    ctx.beginPath();
    ctx.moveTo(90, 36);
    ctx.lineTo(90, 78);
    ctx.lineTo(40, 78);
    ctx.moveTo(62, 56);
    ctx.lineTo(40, 78);
    ctx.lineTo(62, 100);
    ctx.stroke();
  } else {
    ctx.font = '700 80px system-ui, "Segoe UI", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(name, S / 2, S / 2 + 4);
  }
  return toTexture(c, 4);
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.6)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return toTexture(c, 1);
}

// ================= Pantalla de la combinación =================
export function show_lock(leftArt, rightArt, addDigit, removeDigit, isCorrect, onUnlock) {
  const mobile = isMobileDevice();
  const ownedTextures = [];
  const own = (t) => {
    ownedTextures.push(t);
    return t;
  };

  // ---------- Renderer, escena y cámara ----------
  const renderer = new THREE.WebGLRenderer({
    antialias: !mobile,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
  const dom = renderer.domElement;
  dom.style.touchAction = "none";
  document.body.style.background = "#050408";
  document.body.appendChild(dom);

  const BG_DARK = new THREE.Color(0x050408);
  const BG_CREAM = new THREE.Color(CREAM_HEX);
  const scene = new THREE.Scene();
  scene.background = BG_DARK.clone();

  // Iluminación base muy baja para mantener el cuarto casi a oscuras
  scene.add(new THREE.AmbientLight(0x281c36, 0.24));

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 6.5);
  camera.rotation.order = "YXZ";

  // ---------- "Lámpara de lava" a los pies de la cámara (solo 3 luces) ----------
  const lavaRig = new THREE.Group();
  lavaRig.position.copy(camera.position);
  scene.add(lavaRig);

  const COL_CELESTE = new THREE.Color(0x78e2ff);
  const COL_ROSA_CELESTE = new THREE.Color(0xf09eff);
  const COL_PURPURA = new THREE.Color(0x9d3dff);
  const COL_MAGENTA = new THREE.Color(0xff2a9d);

  const lavaBeam = new THREE.SpotLight(0xd966ff, 28, 16, Math.PI / 2.9, 0.88, 1.35);
  lavaBeam.position.set(0, -2.55, -0.35);
  lavaBeam.target.position.set(0, 0.2, -6.5);

  const blobMagenta = new THREE.PointLight(0xff2a9d, 16, 15, 1.35);
  blobMagenta.position.set(0.6, -2.4, -1.0);

  const blobCyanPink = new THREE.PointLight(0xb8c4ff, 15, 15, 1.35);
  blobCyanPink.position.set(0, -2.7, -0.65);

  lavaRig.add(lavaBeam, lavaBeam.target, blobMagenta, blobCyanPink);

  // ---------- Habitación: solo las 3 paredes que se ven (sin techo, sin suelo) ----------
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x3a3844 });

  const roomBack = new THREE.Group();
  roomBack.add(new THREE.Mesh(new THREE.PlaneGeometry(BACK_W, WALL_H), wallMat));

  const roomLeft = new THREE.Group();
  roomLeft.position.set(-BACK_W / 2, 0, SIDE_Z);
  roomLeft.rotation.y = Math.PI / 2;
  roomLeft.add(new THREE.Mesh(new THREE.PlaneGeometry(SIDE_LEN, WALL_H), wallMat));

  const roomRight = new THREE.Group();
  roomRight.position.set(BACK_W / 2, 0, SIDE_Z);
  roomRight.rotation.y = -Math.PI / 2;
  roomRight.add(new THREE.Mesh(new THREE.PlaneGeometry(SIDE_LEN, WALL_H), wallMat));

  scene.add(roomBack, roomLeft, roomRight);

  // ---------- Grabados PNG sobre las paredes laterales ----------
  function addArt(group, url, localX) {
    const img = getImage(url);
    if (!img) return;
    const aspect = img.naturalWidth / img.naturalHeight;
    let h = ART_HEIGHT;
    let w = h * aspect;
    if (w > ART_MAX_WIDTH) {
      w = ART_MAX_WIDTH;
      h = w / aspect;
    }
    const tex = own(new THREE.Texture(img));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;

    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshLambertMaterial({
        map: tex,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: ART_GLOW,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    mesh.position.set(localX, ART_Y, 0.012);
    group.add(mesh);
  }
  // En la pared izquierda el eje local X apunta hacia -Z; en la derecha, hacia +Z
  addArt(roomLeft, leftArt, SIDE_Z - ART_Z);
  addArt(roomRight, rightArt, ART_Z - SIDE_Z);

  // ---------- Luces navideñas (una guirnalda por pared) ----------
  const glowTex = own(glowTexture());
  const bulbMat = new THREE.PointsMaterial({
    size: 0.46,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x12301c });
  const strands = [];

  function addStrand(group, width, swags) {
    const SEG = 18;
    const PER = 5;
    const wire = [];
    const pos = [];
    for (let s = 0; s < swags; s++) {
      for (let i = 0; i <= SEG; i++) {
        const f = i / SEG;
        wire.push(new THREE.Vector3(-width / 2 + (s + f) * (width / swags), STRAND_Y - STRAND_SAG * 4 * f * (1 - f), 0.05));
      }
      for (let b = 0; b < PER; b++) {
        const f = (b + 0.5) / PER;
        pos.push(-width / 2 + (s + f) * (width / swags), STRAND_Y - STRAND_SAG * 4 * f * (1 - f) - 0.07, 0.08);
      }
    }
    const n = pos.length / 3;
    const base = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      c.setHex(BULB_COLORS[i % BULB_COLORS.length]);
      base.set([c.r, c.g, c.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    group.add(new THREE.Points(geo, bulbMat));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wire), wireMat));
    strands.push({ n, base, col, attr: geo.attributes.color });
  }
  addStrand(roomBack, BACK_W, 4);
  addStrand(roomLeft, SIDE_LEN, 3);
  addStrand(roomRight, SIDE_LEN, 3);

  function updateBulbs(now) {
    let k = 0;
    for (const s of strands) {
      for (let i = 0; i < s.n; i++, k++) {
        // Parpadeo suave con efecto "persecución" entre bombillas
        const b = 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(now * 1.9 + (k % 4) * 1.6 + k * 0.35));
        s.col[i * 3] = s.base[i * 3] * b;
        s.col[i * 3 + 1] = s.base[i * 3 + 1] * b;
        s.col[i * 3 + 2] = s.base[i * 3 + 2] * b;
      }
      s.attr.needsUpdate = true;
    }
  }

  // ---------- Teclado 3D (diseño nuevo) ----------
  const K = KEYPAD;
  const keypad = new THREE.Group();
  keypad.scale.setScalar(KEYPAD_SCALE);
  keypad.position.y = -K.centerY * KEYPAD_SCALE;
  roomBack.add(keypad);

  function litMat(tex, glow = KEYPAD_GLOW) {
    return new THREE.MeshLambertMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: glow,
    });
  }

  // Panel principal (degradado rosa → morado)
  const panelTex = own(
    gradientTexture(256, 256, [0, 256, 256, 0], [
      [0, "#d572b6"],
      [0.5, "#ae52b0"],
      [1, "#8d3dae"],
    ]),
  );
  const housingTex = own(
    gradientTexture(256, 128, [0, 128, 256, 0], [
      [0, "#c968b4"],
      [1, "#9b44b0"],
    ]),
  );
  const panelSideMat = new THREE.MeshLambertMaterial({ color: 0x8e3a92, emissive: 0x3a1040, emissiveIntensity: 0.5 });

  const lowerPanel = new THREE.Mesh(
    makePolygonGeometry(roundedRectPoints(K.panelW, K.panelH, K.panelR, 5), 0.22, 0.03),
    [litMat(panelTex), panelSideMat],
  );
  lowerPanel.rotation.z = -0.015;
  keypad.add(lowerPanel);

  // Conectores azul acero entre la pantalla y el panel
  const connTex = own(
    gradientTexture(8, 64, [0, 0, 0, 64], [
      [0, "#7284b0"],
      [1, "#171d33"],
    ]),
  );
  const connMat = litMat(connTex, 0.7);
  for (const c of K.connectors) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(c.w, K.connH, 0.1), connMat);
    post.position.set(c.x, K.connY, 0.06);
    keypad.add(post);
  }

  // Carcasa superior inclinada + pantalla de dígitos
  const housing = new THREE.Group();
  housing.position.set(0, K.housingY, 0);
  housing.rotation.z = 0.045;
  keypad.add(housing);
  housing.add(
    new THREE.Mesh(
      makePolygonGeometry(roundedRectPoints(K.housingW, K.housingH, K.housingR, 5), 0.2, 0.03),
      [litMat(housingTex), panelSideMat],
    ),
  );

  const dispCanvas = document.createElement("canvas");
  dispCanvas.width = 512;
  dispCanvas.height = 150;
  const dispTex = own(toTexture(dispCanvas));
  const display = new THREE.Mesh(
    makeQuadGeometry(roundedRectPoints(K.screenW, K.screenH, K.screenR, 5)),
    new THREE.MeshBasicMaterial({ map: dispTex }),
  );
  display.position.z = 0.236;
  housing.add(display);

  function drawDisplay(value, state = "normal") {
    const ctx = dispCanvas.getContext("2d");
    ctx.fillStyle = state === "error" ? "#5a1530" : state === "ok" ? "#12402c" : "#2b2840";
    ctx.fillRect(0, 0, 512, 150);
    ctx.font = "bold 84px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const slot = 512 / MAX_DIGITS;
    for (let i = 0; i < MAX_DIGITS; i++) {
      const filled = i < value.length;
      ctx.fillStyle = filled
        ? state === "error" ? "#ff8aa6" : state === "ok" ? "#8ff2c4" : "#fdf1d0"
        : state === "error" ? "#97405c" : "#6a6485";
      ctx.fillText(filled ? value[i] : "–", slot * i + slot / 2, 78);
    }
    dispTex.needsUpdate = true;
  }

  // 12 teclas redondas (con LED interno al pulsarlas)
  const keyMeshes = [];
  const keyByName = {};
  const baseZ = 0.25;
  const keyGeo = makePolygonGeometry(circlePoints(K.keyR, 24), 0.14, 0.02);
  const haloGeo = new THREE.CircleGeometry(K.keyR * 1.9, 20);

  KEY_ROWS.forEach((row, r) => {
    row.forEach((name, c) => {
      const kind = name === "back" ? "back" : name === "enter" ? "enter" : "num";
      const texOff = own(keyFaceTexture(name, false));
      const texLit = own(keyFaceTexture(name, true));
      const frontMat = litMat(texOff);
      const sideMat = new THREE.MeshLambertMaterial({
        color: kind === "back" ? 0xb8340f : kind === "enter" ? 0x3aa11d : 0xc9701a,
        emissive: 0x201000,
        emissiveIntensity: 0.4,
      });

      const mesh = new THREE.Mesh(keyGeo, [frontMat, sideMat]);
      mesh.position.set(K.colX[c], K.rowY[r], baseZ);

      // Halo de luz sobre el panel cuando la tecla está encendida
      const halo = new THREE.Mesh(
        haloGeo,
        new THREE.MeshBasicMaterial({
          map: glowTex,
          color: kind === "enter" ? 0xc8ff6a : 0xffd45a,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      halo.position.set(K.colX[c], K.rowY[r], 0.262);
      halo.visible = false;
      keypad.add(halo);

      mesh.userData = { key: name, baseZ, pulse: 0, glow: 0, isLit: false, frontMat, texOff, texLit, halo };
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
    playSound("tecla", { vary: 0.06 }); // pitch con variación aleatoria leve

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

  // Transición: la pantalla se vuelve crema, la pared del fondo sube y las laterales se alejan
  let unlocking = false;
  let unlockT0 = 0;
  function unlock() {
    stopLoop("sala", { fadeOut: 1.4 });
    unlocking = true;
    unlockT0 = clock.elapsedTime;
  }

  function finish() {
    document.body.style.background = CREAM_CSS;
    onUnlock();
    cleanup();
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
  const clamp = (v) => Math.max(-MAX_YAW, Math.min(MAX_YAW, v));

  function onPointerDown(e) {
    downX = e.clientX;
    downY = e.clientY;
    moved = false;
    held = keyAt(e);
  }

  function onPointerMove(e) {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) moved = true;
    // Solo el ratón mueve la cámara en PC. En móvil lo hace el giroscopio.
    if (e.pointerType === "mouse") {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      targetYaw = -nx * MAX_YAW;     // ratón a la izquierda → cámara a la izquierda
      targetPitch = -ny * MAX_PITCH; // ratón arriba → ligera mirada hacia arriba
      dom.style.cursor = keyAt(e) ? "pointer" : "default"; // manita solo al pasar sobre una tecla
    }
  }

  function onPointerUp(e) {
    if (held && !moved && keyAt(e) === held) press(held.userData.key);
    held = null;
  }

  function onPointerCancel() { held = null; }

  dom.addEventListener("pointerdown", onPointerDown);
  dom.addEventListener("pointermove", onPointerMove);
  dom.addEventListener("pointerup", onPointerUp);
  dom.addEventListener("pointercancel", onPointerCancel);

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
    const k = keyByName[name].userData;
    k.pulse = 1;
    k.glow = 1;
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
  const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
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

    blobMagenta.position.x = Math.cos(now * 0.55) * 0.72;
    blobMagenta.position.y = -2.45 + Math.cos(now * 0.52) * 0.35;
    blobMagenta.intensity = 14.5 + Math.cos(now * 1.05) * 3.5;

    blobCyanPink.position.x = Math.sin(now * 0.45 + 1.4) * 0.55;
    blobCyanPink.position.y = -2.65 + Math.sin(now * 0.62 + 2.1) * 0.28;
    blobCyanPink.color.lerpColors(COL_CELESTE, COL_ROSA_CELESTE, 0.5 + 0.5 * Math.sin(now * 0.7));
    blobCyanPink.intensity = 13.5 + Math.sin(now * 0.8 + 1) * 3;

    lavaBeam.color.lerpColors(COL_PURPURA, COL_MAGENTA, 0.5 + 0.5 * Math.sin(now * 0.5));

    updateBulbs(now);

    // Teclas: se hunden y se iluminan como si tuvieran un LED dentro
    for (const k of keyMeshes) {
      const d = k.userData;
      const pressed = k === held;
      d.pulse = Math.max(0, d.pulse - dt * 8);
      d.glow = pressed ? 1 : Math.max(0, d.glow - dt * 3);
      const depth = pressed ? 1 : d.pulse;
      k.position.z += (d.baseZ - depth * KEY_TRAVEL - k.position.z) * 0.4;

      const lit = d.glow > 0.02;
      if (lit !== d.isLit) {
        d.isLit = lit;
        const tex = lit ? d.texLit : d.texOff;
        d.frontMat.map = tex;
        d.frontMat.emissiveMap = tex;
        d.halo.visible = lit;
      }
      if (lit) {
        d.frontMat.emissiveIntensity = KEYPAD_GLOW + d.glow * 1.1;
        d.halo.material.opacity = d.glow * 0.85;
      } else {
        d.frontMat.emissiveIntensity = KEYPAD_GLOW;
      }
    }

    const shake = Math.max(0, shakeEnd - now) / 0.4;
    keypad.position.x = Math.sin(now * 60) * 0.08 * shake;

    // Transición de desbloqueo
    if (unlocking) {
      const u = Math.min((now - unlockT0) / UNLOCK_TIME, 1);
      const e = easeInOut(u);
      roomBack.position.y = e * (WALL_H / 2 + 7);        // la pared del fondo sube
      roomLeft.position.x = -BACK_W / 2 - e * 16;        // las laterales se alejan
      roomRight.position.x = BACK_W / 2 + e * 16;
      const mix = THREE.MathUtils.smoothstep(u, 0.05, 0.9);
      scene.background.copy(BG_DARK).lerp(BG_CREAM, mix); // el fondo se vuelve crema
      if (u >= 1) {
        finish();
        return;
      }
    }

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
    if (debugEl) debugEl.remove();
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
      }
    });
    ownedTextures.forEach((t) => t.dispose());
    renderer.dispose();
    dom.remove();
  }
}