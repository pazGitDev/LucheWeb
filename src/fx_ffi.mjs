import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const SOUND_URLS = {
  tecla: "sounds/tecla.wav",
  aceptar: "sounds/aceptar.wav",
  error: "sounds/error.wav",
  sala: "sounds/sala.wav",
  tarjeta: "sounds/tarjeta.wav",
};

const MINI_FILL_HEX = "#101016";
const MINI_EDGE_HEX = "#e8e4f3";

let audioCtx = null;
const soundBuffers = {};
const activeLoops = {};
const desiredLoops = {};
let soundsLoading = false;
let motionAsked = false;

export function isMobileDevice() {
  return (
    (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    )
  );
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
    src.start(0);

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
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  if (soundsLoading) return;
  soundsLoading = true;

  for (const [name, url] of Object.entries(SOUND_URLS)) {
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr ? audioCtx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (!buf) return;
        soundBuffers[name] = buf;
        if (desiredLoops[name] && !activeLoops[name]) {
          beginLoopFromBuffer(name, buf, desiredLoops[name]);
        }
      })
      .catch(() => {});
  }
}

export function playSound(name) {
  if (!audioCtx) return;
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  const buf = soundBuffers[name];
  if (!buf) return;
  try {
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(audioCtx.destination);
    src.start(0);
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
    audioCtx.resume().catch(() => {});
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

  // Mismo relleno que el resto de elementos dentro de la pantalla, diferenciado por su contorno
  ctx.fillStyle = MINI_FILL_HEX;
  ctx.fill();
  ctx.lineJoin = "round";
  ctx.lineWidth = 7;
  ctx.strokeStyle = MINI_EDGE_HEX;
  ctx.stroke();

  return toTexture(c, 4);
}

/**
 * Construye una geometría 3D extruida a partir de un polígono [x, y] con UVs normalizadas en [0, 1].
 */
export function makePolygonGeometry(points, depth, bevel = 0.02) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });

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
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = THREE.MathUtils.clamp((pos.getX(i) - minX) / spanX, 0, 1);
    const v = THREE.MathUtils.clamp((pos.getY(i) - minY) / spanY, 0, 1);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Construye una cara plana poligonal con UVs normalizadas en [0, 1].
 */
export function makeQuadGeometry(points) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape);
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
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - minX) / spanX, (pos.getY(i) - minY) / spanY);
  }
  uv.needsUpdate = true;
  return geo;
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

/**
 * Crea la escena en miniatura de 3 paredes (fondo, izquierda y derecha) con relleno uniforme y contornos.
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

  // Solo tres paredes (fondo, izquierda y derecha)
  addOutlined(scene, new THREE.PlaneGeometry(8, 6), fillMat, edgeMat, [0, 0, 0]);
  addOutlined(scene, new THREE.PlaneGeometry(7, 6), fillMat, edgeMat, [-4, 0, 3.5], [0, Math.PI / 2, 0]);
  addOutlined(scene, new THREE.PlaneGeometry(7, 6), fillMat, edgeMat, [4, 0, 3.5], [0, -Math.PI / 2, 0]);

  // Mini teclado con la misma silueta irregular (pantalla separada arriba + soportes + panel + 12 teclas)
  const miniKeypad = new THREE.Group();
  miniKeypad.scale.setScalar(0.5);
  miniKeypad.position.set(0, -0.05, 0.02);
  scene.add(miniKeypad);

  addOutlined(
    miniKeypad,
    makePolygonGeometry([[-1.42, 2.66], [-1.42, 1.62], [1.46, 1.72], [1.44, 2.54]], 0.18, 0),
    fillMat,
    edgeMat,
    [0, 0, 0.02],
  );
  addOutlined(
    miniKeypad,
    makeQuadGeometry([[-1.24, 2.48], [-1.24, 1.76], [1.28, 1.84], [1.26, 2.38]]),
    fillMat,
    edgeMat,
    [0, 0, 0.21],
  );

  // Conectores entre pantalla superior y panel inferior
  addOutlined(miniKeypad, new THREE.BoxGeometry(0.42, 0.44, 0.12), fillMat, edgeMat, [-0.76, 1.5, 0.08], [0, 0, 0.06]);
  addOutlined(miniKeypad, new THREE.BoxGeometry(0.24, 0.42, 0.12), fillMat, edgeMat, [0.54, 1.55, 0.08], [0, 0, -0.04]);
  addOutlined(miniKeypad, new THREE.BoxGeometry(0.11, 0.42, 0.12), fillMat, edgeMat, [0.86, 1.56, 0.08], [0, 0, -0.04]);

  // Panel inferior irregular + 4 tornillos en esquinas
  addOutlined(
    miniKeypad,
    makePolygonGeometry([[-1.78, 1.32], [-1.78, -1.96], [1.80, -2.18], [1.80, 1.48]], 0.2, 0),
    fillMat,
    edgeMat,
    [0, 0, 0.02],
  );
  for (const [sx, sy] of [[-1.52, 1.15], [1.54, 1.28], [-1.52, -1.78], [1.54, -1.98]]) {
    addOutlined(miniKeypad, new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10), fillMat, edgeMat, [sx, sy, 0.24], [Math.PI / 2, 0, 0]);
  }

  // 12 teclas irregulares en miniatura
  const miniRows = [0.64, -0.05, -0.74, -1.46];
  const miniCols = [-0.86, 0.0, 0.86];
  const miniTilt = [
    [[-0.33, 0.24], [-0.31, -0.22], [0.32, -0.20], [0.31, 0.20]],
    [[-0.31, 0.19], [-0.32, -0.21], [0.33, -0.19], [0.34, 0.25]],
    [[-0.33, 0.21], [-0.31, -0.21], [0.35, -0.24], [0.36, 0.26]],
  ];
  miniRows.forEach((ry, r) => {
    miniCols.forEach((cx, c) => {
      const basePts = miniTilt[(c + r) % miniTilt.length];
      addOutlined(miniKeypad, makePolygonGeometry(basePts, 0.12, 0), fillMat, edgeMat, [cx, ry, 0.22]);
    });
  });

  // Mini papeles laterales (mismo relleno, solo contorno)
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
  scene.add(new THREE.AmbientLight(0xd8d0e8, 0.9));

  const rimLight = new THREE.DirectionalLight(0xf3d9ff, 1.5);
  rimLight.position.set(3, 4, 5);
  const sideLight = new THREE.DirectionalLight(0x7ee8ff, 0.8);
  sideLight.position.set(-4, -1, 3);
  scene.add(rimLight, sideLight);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 0, 6.2);

  const deviceGroup = new THREE.Group();
  scene.add(deviceGroup);

  const screenMat = new THREE.MeshBasicMaterial({ map: miniRT.texture });
  let cursorMesh = null;

  if (mobile) {
    // Modelo 3D de teléfono inteligente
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
    // Modelo 3D de monitor de computadora de escritorio
    const bezel = new THREE.Mesh(
      new RoundedBoxGeometry(3.38, 2.18, 0.14, 4, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x23252f, roughness: 0.4, metalness: 0.35 }),
    );
    bezel.position.y = 0.28;

    const screenW = 3.12;
    const screenH = 1.94;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), screenMat);
    screen.position.set(0, 0.28, 0.074);

    const cursorTex = makeCursorTexture();
    cursorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.24),
      new THREE.MeshBasicMaterial({ map: cursorTex, transparent: true, depthTest: false }),
    );
    cursorMesh.renderOrder = 10;
    cursorMesh.position.set(0, 0.28, 0.082);

    const led = new THREE.Mesh(
      new THREE.CircleGeometry(0.025, 16),
      new THREE.MeshBasicMaterial({ color: 0x7be0ff }),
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

    if (mobile) {
      const swing = Math.sin(t * 1.15);
      deviceGroup.rotation.y = swing * THREE.MathUtils.degToRad(26);
      deviceGroup.rotation.z = swing * THREE.MathUtils.degToRad(10);
      deviceGroup.position.y = Math.sin(t * 0.9) * 0.05;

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
      // Curva cuadrática de Bézier en Y para pasar por alturas aleatorias suaves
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

export function show_intro(pcText, mobileText, onStart) {
  const mobile = isMobileDevice();

  // Precarga la fuente manuscrita mientras el usuario lee el tutorial
  if (document.fonts && document.fonts.load) {
    document.fonts.load('600 52px "Caveat"').catch(() => {});
  }

  const overlay = document.createElement("div");
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:30;background:#000000;color:#e8e2d6;" +
    "cursor:pointer;opacity:1;transition:opacity 0.9s ease-in-out;";

  const introBody = document.createElement("div");
  introBody.style.cssText =
    "position:absolute;inset:0;display:flex;flex-direction:column;" +
    "align-items:center;justify-content:space-between;box-sizing:border-box;" +
    "opacity:1;transition:opacity 0.35s ease;";

  const stage = document.createElement("div");
  stage.style.cssText = "flex:1;width:100%;min-height:0;";

  const footer = document.createElement("div");
  footer.style.cssText =
    "flex-shrink:0;width:100%;display:flex;flex-direction:column;align-items:center;" +
    "text-align:center;padding:8px 24px max(28px, env(safe-area-inset-bottom));box-sizing:border-box;";

  const msg = document.createElement("p");
  msg.textContent = mobile ? mobileText : pcText;
  msg.style.cssText =
    "margin:0;max-width:480px;font-size:clamp(14px,2vw,18px);" +
    "line-height:1.45;font-weight:400;letter-spacing:0.01em;color:#e8e2d6;";

  const hint = document.createElement("span");
  hint.textContent = mobile
    ? "Toca la pantalla para comenzar"
    : "Haz clic para comenzar";
  hint.style.cssText =
    "margin-top:12px;font-size:12px;letter-spacing:0.09em;" +
    "text-transform:uppercase;color:rgba(240,217,168,0.72);";

  hint.animate(
    [{ opacity: 0.42 }, { opacity: 0.95 }, { opacity: 0.42 }],
    { duration: 2200, iterations: Infinity, easing: "ease-in-out" },
  );

  // Icono de carga centrado que aparece brevemente durante la transición
  const loader = document.createElement("div");
  loader.style.cssText =
    "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;" +
    "pointer-events:none;opacity:0;transition:opacity 0.25s ease;";

  loader.innerHTML =
    '<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">' +
    '<circle cx="20" cy="20" r="15" fill="none" stroke="rgba(232,226,214,0.16)" stroke-width="2.5"/>' +
    '<path d="M20 5a15 15 0 0 1 15 15" fill="none" stroke="#e8e2d6" stroke-width="2.5" stroke-linecap="round"/>' +
    "</svg>";

  loader.firstElementChild.animate(
    [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }],
    { duration: 900, iterations: Infinity, easing: "linear" },
  );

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

    // 1. Desvanece el tutorial hacia negro y muestra el icono de carga
    introBody.style.opacity = "0";
    loader.style.opacity = "1";

    // 2. Cuando el tutorial desapareció, libera su WebGL y monta la sala detrás del negro
    setTimeout(() => {
      disposeScene();
      introBody.remove();
      onStart();

      // 3. Da tiempo a compilar shaders antes de desvanecer el telón negro hacia la sala
      setTimeout(() => {
        loader.style.opacity = "0";
        requestAnimationFrame(() => {
          overlay.style.opacity = "0";
        });
        setTimeout(() => overlay.remove(), 950);
      }, 280);
    }, 380);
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

function makeSnowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,0.95)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return toTexture(c, 1);
}

/**
 * Crea un sistema ligero de nieve cayendo suavemente en la escena.
 */
export function createSnow(scene, opts = {}) {
  const {
    count = 100,
    width = 9,
    height = 9,
    zMin = 0,
    zMax = 5,
    size = 0.1,
    speedMin = 0.3,
    speedMax = 0.7,
    opacity = 0.6,
  } = opts;

  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * width;
    positions[i * 3 + 1] = (Math.random() - 0.5) * height;
    positions[i * 3 + 2] = zMin + Math.random() * (zMax - zMin);
    speeds[i] = speedMin + Math.random() * (speedMax - speedMin);
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const map = makeSnowTexture();
  const material = new THREE.PointsMaterial({
    map,
    color: 0xfffaf2,
    size,
    transparent: true,
    opacity,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  scene.add(points);

  const halfH = height / 2;
  const halfW = width / 2;

  return {
    update(elapsed, dt) {
      const pos = geometry.attributes.position.array;
      for (let i = 0; i < count; i++) {
        const ix = i * 3;
        pos[ix + 1] -= speeds[i] * dt;
        pos[ix] += Math.sin(elapsed * 0.9 + phases[i]) * 0.14 * dt;

        if (pos[ix + 1] < -halfH) {
          pos[ix + 1] = halfH;
          pos[ix] = (Math.random() - 0.5) * width;
        }
        if (pos[ix] > halfW) pos[ix] = -halfW;
        else if (pos[ix] < -halfW) pos[ix] = halfW;
      }
      geometry.attributes.position.needsUpdate = true;
    },
    dispose() {
      scene.remove(points);
      geometry.dispose();
      map.dispose();
      material.dispose();
    },
  };
}
