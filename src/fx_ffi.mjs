import * as THREE from "three";

const SOUND_URLS = {
  tecla: "sounds/tecla.wav",
  aceptar: "sounds/aceptar.wav",
  error: "sounds/error.wav",
};

let audioCtx = null;
const soundBuffers = {};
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
        if (buf) soundBuffers[name] = buf;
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

export function show_intro(pcText, mobileText, onStart) {
  const mobile = isMobileDevice();

  // Precarga la fuente manuscrita mientras el usuario lee el tutorial
  if (document.fonts && document.fonts.load) {
    document.fonts.load('600 52px "Caveat"').catch(() => {});
  }

  const overlay = document.createElement("div");
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:30;background:#000000;color:#f5f0e6;" +
    "display:flex;flex-direction:column;align-items:center;justify-content:center;" +
    "padding:28px;text-align:center;cursor:pointer;opacity:1;" +
    "transition:opacity 0.6s ease;box-sizing:border-box;";

  const msg = document.createElement("p");
  msg.textContent = mobile ? mobileText : pcText;
  msg.style.cssText =
    "margin:0;max-width:540px;font-size:clamp(19px,3vw,26px);" +
    "line-height:1.5;font-weight:400;letter-spacing:0.01em;";

  const hint = document.createElement("span");
  hint.textContent = mobile
    ? "Toca la pantalla para comenzar"
    : "Haz clic para comenzar";
  hint.style.cssText =
    "margin-top:28px;font-size:14px;letter-spacing:0.08em;" +
    "text-transform:uppercase;color:rgba(240,217,168,0.72);";

  hint.animate(
    [{ opacity: 0.45 }, { opacity: 0.95 }, { opacity: 0.45 }],
    { duration: 2200, iterations: Infinity, easing: "ease-in-out" },
  );

  overlay.append(msg, hint);
  document.body.appendChild(overlay);

  let started = false;
  function begin() {
    if (started) return;
    started = true;
    window.removeEventListener("keydown", onKeyStart);

    // Se ejecutan dentro del gesto para desbloquear audio y giroscopio en iOS
    unlockAudio();
    requestMotionPermission();

    onStart();

    overlay.style.pointerEvents = "none";
    requestAnimationFrame(() => {
      overlay.style.opacity = "0";
    });
    setTimeout(() => overlay.remove(), 650);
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
