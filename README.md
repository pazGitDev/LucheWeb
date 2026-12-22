# card3d — Tarjeta 3D con cerrojo interactivo

Guía completa para instalar, entender, personalizar y publicar **card3d**, pensada paso a paso para que cualquier persona pueda usarla aunque tenga poca o ninguna experiencia programando.

---

## 1. Qué es el proyecto

**card3d** es una página web interactiva en 3D con ambientación navideña compuesta por una pantalla inicial de bienvenida y dos escenas consecutivas:

0. **Pantalla inicial — Tutorial 3D en negro:** Antes de entrar en la habitación, aparece una pantalla negra con una vista previa animada en 3D arriba y un texto compacto en la parte inferior según el dispositivo:
   - En **PC**: Muestra un monitor de escritorio 3D cuya pantalla contiene una mini habitación de 3 paredes (con todos los elementos del mismo color de relleno, diferenciados únicamente por su contorno) y un puntero moviéndose de izquierda a derecha a distintas alturas aleatorias mientras la vista gira, junto al texto *"Mueve el mouse para ver a los lados y haz clic para interactuar"*.
   - En **móvil**: Muestra un teléfono 3D inclinándose de izquierda a derecha con la misma mini habitación de 3 paredes en su pantalla (sin cursor), junto al texto *"Mueve el teléfono para mirar a los lados y pulsa con el dedo para interactuar"*.
   Al hacer clic o tocar la pantalla se activa el audio, se solicita el permiso de movimiento en iOS, aparece brevemente un icono de carga sobre el fondo negro mientras se prepara la escena y esta se revela con un desvanecimiento suave.
1. **Pantalla 1 — El cerrojo 3D en sala oscura:** Apareces en una habitación prácticamente a oscuras con paredes neutras oscuras, nieve suave cayendo y una iluminación tipo **lámpara de lava a los pies de la cámara** (luces en tonos púrpura, magenta y celeste medio rosa que emergen desde abajo y siguen tu rotación).
   - En la pared del fondo hay un **teclado numérico 3D de formas irregulares** (estética orquídea-ciruela y lavanda pastel con tornillos y soportes en oro rosa metálico) dividido en una pantallita superior conectada a un panel inferior con 12 teclas asimétricas.
   - En las paredes de la izquierda y la derecha cuelgan **dos papeles con letra manuscrita** (*Caveat*) y cinta roja con pistas o mensajes editables.
   - Puedes girar la cámara hacia los lados (con una ligera inclinación lateral natural): en computadora moviendo el ratón (horizontal y ligeramente vertical), y en móvil girando físicamente el teléfono (giroscopio).
   - Mientras permaneces en la sala suena un audio ambiental en bucle (`sala.wav`).
   - Para desbloquear, hay que introducir la combinación secreta de 6 dígitos (por defecto **`250825`**) y pulsar **Enter** (`↵`).
2. **Pantalla 2 — La tarjeta 3D:** Al desbloquear, la música de la sala se desvanece, comienza el audio en bucle de la tarjeta (`tarjeta.wav`) y aparece una tarjeta vertical navideña (proporción `2:3`) con marco cálido y borde dorado flotando entre copos de nieve.
   - La **cara frontal** muestra una fotografía.
   - Al hacer clic o tocar la tarjeta, gira media vuelta sobre su **eje vertical** (como una puerta) y muestra la **cara trasera** con un texto personalizado. Cada clic la vuelve a girar 180°, siempre en el mismo sentido.
   - La tarjeta flota suavemente hacia arriba y abajo en bucle, y en computadora el cursor cambia a una "manita" al pasar por encima.

El proyecto está preparado para publicarse gratis en **GitHub Pages**.

> [!WARNING]
> **Aviso de seguridad:** Esto **no** es un sistema de seguridad real. Al ser una web estática, la combinación secreta (`250825`) queda dentro de `docs/bundle.js` y cualquier persona que inspeccione el código o la URL de la imagen podrá verla. Úsalo para una sorpresa, regalo o detalle entre conocidos, nunca para proteger información privada o sensible.

---

## 2. Cómo funciona (visión general)

El proyecto combina dos mundos: uno que **piensa las reglas** y otro que **dibuja en 3D**.

| Tecnología | Papel en el proyecto (analogía) |
|---|---|
| **Gleam** | El "cerebro": define la combinación secreta, el máximo de 6 dígitos, cómo se agregan o borran números, cuánto gira la tarjeta y los textos. Se compila a JavaScript. |
| **JavaScript (`.mjs`, "FFI")** | Las "manos": dibuja todo en 3D usando Three.js y escucha el ratón, los toques, el teclado y el giroscopio. FFI (*Foreign Function Interface*) es el puente que permite a Gleam llamar a funciones de JavaScript. |
| **Three.js** | Librería que permite renderizar gráficos 3D dentro del navegador (WebGL). |
| **esbuild** | La "empacadora": junta el código compilado de Gleam y Three.js en un único archivo listo para el navegador: `docs/bundle.js`. |
| **npm / Node.js** | El gestor que descarga librerías de JavaScript y ejecuta los comandos rápidos (`npm run ...`). |
| **Git y GitHub Pages** | Control de versiones (como puntos de guardado) y alojamiento web gratuito que publica la carpeta `docs/`. |

### Flujo del programa paso a paso
1. El navegador abre `docs/index.html`, carga la fuente manuscrita (*Caveat*) y ejecuta `docs/bundle.js`.
2. `bundle.js` ejecuta la función `main()` escrita en Gleam (`src/card3d.gleam`).
3. `main()` llama a `show_intro(...)` (en `src/fx_ffi.mjs`), que muestra la animación 3D del monitor o teléfono sobre el texto inferior en negro; al hacer clic o tocar, desbloquea el audio WAV y el permiso del giroscopio en iOS.
4. Luego llama a `show_lock(...)` (en `src/lock_ffi.mjs`), que inicia `sala.wav` en bucle y construye la habitación oscura con la lámpara de lava bajo la cámara, los papeles manuscritos, la nieve y el teclado con sonidos.
5. Cuando introduces la combinación correcta y pulsas Enter (`↵`), suena `aceptar.wav`, se desvanece `sala.wav`, libera la memoria gráfica y llama a `start(...)` (en `src/card_ffi.mjs`), que reproduce `tarjeta.wav` en bucle y muestra la tarjeta 3D navideña con nieve.

---

## 3. Requisitos e instalación

Solo necesitas instalar estas herramientas **una vez** en tu computadora:

1. **Git:** [git-scm.com/downloads](https://git-scm.com/downloads) — para guardar versiones y subir el proyecto a GitHub.
2. **Node.js (versión LTS):** [nodejs.org](https://nodejs.org) — incluye `npm` para manejar paquetes y ejecutar scripts.
3. **Gleam:** [gleam.run/install](https://gleam.run/install) — el compilador del lenguaje Gleam.
4. **Editor de código (recomendado):** Visual Studio Code.
5. **Cuenta en GitHub:** [github.com](https://github.com) — para publicar la web gratis.

Para comprobar que todo quedó bien instalado, abre una terminal y ejecuta:

```powershell
git --version
node --version
gleam --version
```

> [!NOTE]
> **Nota para Windows (PowerShell):** Si al usar `npm` ves el error *"la ejecución de scripts está deshabilitada en este sistema"*, ejecuta este comando una sola vez en PowerShell:
> ```powershell
> Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
> ```
> Escribe `S` para confirmar, cierra la terminal y ábrela de nuevo. Como alternativa, puedes usar **CMD** (Símbolo del sistema) en lugar de PowerShell.

### Si partes desde cero (opcional)
Si ya descargaste o clonaste este repositorio, solo necesitas ejecutar `npm install` dentro de la carpeta del proyecto para descargar las dependencias en `node_modules/`.

Si quisieras crear la estructura desde cero en una carpeta corta y sin espacios (por ejemplo `C:\Users\TU_NOMBRE\Documents\GitHub`, fuera de OneDrive o Dropbox):

```powershell
gleam new card3d
cd card3d
npm init -y
npm install three
npm install --save-dev esbuild
mkdir docs
```

- `gleam new card3d`: crea la estructura base de Gleam e inicializa Git.
- `npm init -y`: crea `package.json` con valores por defecto.
- `npm install three`: descarga Three.js en `node_modules/` (la "despensa" de librerías; pesa mucho y **no** se sube a GitHub, por eso debe estar en `.gitignore` como `node_modules/`).
- `npm install --save-dev esbuild`: descarga el empaquetador necesario para construir `bundle.js`.
- `mkdir docs`: crea la carpeta pública que servirá GitHub Pages.

Asegúrate de tener `target = "javascript"` debajo de `version` en `gleam.toml`, y `node_modules/` (sin asteriscos ni puntos delante) en `.gitignore`. **No** ignores `docs/` ni `bundle.js`, porque GitHub Pages los necesita subidos.

---

## 4. Estructura de archivos

```text
card3d/
├─ gleam.toml              ← Configuración de Gleam (incluye target = "javascript")
├─ package.json            ← Lista de librerías JS y comandos (build, serve, dev)
├─ index.js                ← Punto de entrada que usa esbuild para arrancar main()
├─ .gitignore              ← Archivos/carpetas que Git ignora (como node_modules/)
├─ README.md               ← Esta guía de documentación
├─ .agents/skills/         ← Contexto para asistentes de IA que trabajen en el repo
├─ src/
│  ├─ card3d.gleam         ← Lógica principal, tutorial, textos y combinación (Gleam)
│  ├─ fx_ffi.mjs           ← Tutorial 3D (monitor/teléfono), motor de audio WAV/bucles y nieve
│  ├─ lock_ffi.mjs         ← Pantalla 1: sala oscura, lámpara de lava y teclado 3D (Three.js)
│  └─ card_ffi.mjs         ← Pantalla 2: tarjeta 3D navideña (Three.js)
└─ docs/                   ← Carpeta pública para GitHub Pages (¡no renombrar!)
   ├─ index.html           ← Página web que carga fuente Caveat y bundle.js
   ├─ imagen.jpg           ← Foto frontal de la tarjeta (la reemplazas por la tuya)
   ├─ bundle.js            ← Archivo generado por npm run build (no editar a mano)
   └─ sounds/              ← Carpeta donde guardar tus archivos de sonido .wav
      ├─ tecla.wav         ← Sonido al pulsar una tecla
      ├─ aceptar.wav       ← Sonido al acertar la combinación
      ├─ error.wav         ← Sonido al equivocarse de combinación
      ├─ sala.wav          ← Sonido ambiental en bucle dentro de la sala
      └─ tarjeta.wav       ← Sonido ambiental en bucle en la pantalla de la tarjeta
```

> [!IMPORTANT]
> **¿Por qué la carpeta web se llama `docs/`?**
> GitHub Pages (en su modo simple *"Deploy from a branch"*) solo permite elegir entre publicar la raíz del repositorio (`/`) o la carpeta **`/docs`**. Por eso `docs/` contiene la web publicada y esta guía vive en `README.md`.

---

## 5. Ejecutar en local

Abre una terminal dentro de la carpeta `card3d` y ejecuta:

```powershell
npm run dev
```

Este comando compila el proyecto (`gleam build` + `esbuild`) y levanta un servidor web local. La terminal te mostrará una dirección (normalmente `http://localhost:3000`); ábrela en tu navegador. Para detener el servidor, pulsa `Ctrl + C`.

### Otros comandos disponibles

| Comando | Qué hace |
|---|---|
| `npm run build` | Compila Gleam y genera `docs/bundle.js` sin abrir servidor. |
| `npm run serve` | Levanta el servidor local sirviendo la carpeta `docs/` (usa `npx -y serve docs` para no depender de Python). |
| `npm run dev` | Ejecuta `build` y luego `serve`. |

### Detalles importantes al probar en local
- **No recompila automáticamente:** Cada vez que modifiques algo en `src/`, debes volver a ejecutar `npm run build` (o detener y volver a lanzar `npm run dev`) y recargar el navegador con `Ctrl + F5`.
- Si solo cambias `docs/index.html` o reemplazas `docs/imagen.jpg`, no hace falta recompilar.
- **No abras `docs/index.html` con doble clic:** Los navegadores bloquean la carga de texturas/imágenes en WebGL desde `file://`. Usa siempre `npm run serve` o `npm run dev`.
- **Primera compilación:** La primera vez que ejecutes `gleam build`, descargará `gleam_stdlib` desde `https://repo.hex.pm` y creará `manifest.toml`. Si falla por red, revisa VPN/proxy/antivirus o intenta desde otra conexión.
- **Probar desde el móvil en la misma Wi-Fi:** Puedes abrir la IP de red local que muestra `serve` (por ejemplo `http://192.168.1.25:3000`), teniendo en cuenta la limitación del giroscopio explicada en la [Sección 9](#9-uso-en-móvil-y-giroscopio).

---

## 6. Personalización

### Cambios más comunes (en `src/card3d.gleam` y `docs/`)

| Qué quieres cambiar | Dónde editar | Detalles |
|---|---|---|
| **Textos del tutorial inicial** | `src/card3d.gleam` → `pc_tutorial`, `mobile_tutorial` | Mensajes de la pantalla negra inicial para PC y móvil. |
| **Sonidos (.wav)** | `docs/sounds/` | Guarda `tecla.wav` (tecla), `aceptar.wav` (clave correcta), `error.wav` (error), `sala.wav` (bucle en la sala) y `tarjeta.wav` (bucle en la tarjeta). |
| **Combinación secreta** | `src/card3d.gleam` → `secret` | Texto de 6 dígitos (ej. `"250825"`). Si cambias la cantidad de dígitos, ajusta también `max_digits` en `card3d.gleam` y `MAX_DIGITS` en `src/lock_ffi.mjs`. |
| **Texto de los papeles** | `src/card3d.gleam` → `left_note`, `right_note` | Usa `\n` para saltos de línea. Caben unas 8–10 líneas cómodamente. |
| **Foto de la tarjeta** | Copiar imagen a `docs/` y actualizar `start("imagen.jpg", ...)` en `src/card3d.gleam` | Acepta JPG, PNG o WebP (ideal ~`1000×1500 px`, proporción `2:3` y peso ligero). Se recorta automáticamente tipo `cover`. Evita espacios, tildes y mayúsculas en el nombre del archivo. Puedes usar subcarpetas como `"img/foto.jpg"`. |
| **Texto trasero de la tarjeta** | `src/card3d.gleam` → segundo parámetro de `start(...)` | Se centra automáticamente y hace saltos de línea por ancho. |

### Ajustes visuales y de cámara (en `src/card_ffi.mjs` y `src/lock_ffi.mjs`)

| Qué quieres ajustar | Archivo y constante/valor | Efecto |
|---|---|---|
| **Tamaño de la tarjeta** | `src/card_ffi.mjs` → `6.5` en `camera.position.z` | Menor número = tarjeta más grande (no bajar de ~6). |
| **Flotación de la tarjeta** | `src/card_ffi.mjs` → `animate()` | `1.2` controla la velocidad y `0.12` la altura de flotación. |
| **Velocidad de giro de la tarjeta** | `src/card_ffi.mjs` → `0.08` en `card.rotation.y` | Mayor valor = giro más rápido. |
| **Color de fondo (tarjeta)** | `src/card_ffi.mjs` (`0x13221a`) y `document.body.style.background` | Fondo verde pino oscuro detrás de la tarjeta y la nieve. |
| **Tamaño del teclado 3D** | `src/lock_ffi.mjs` → `KEYPAD_SCALE` | `1` = tamaño original, `0.8` = 80%. |
| **Posición de los papeles** | `src/lock_ffi.mjs` → `PAPER_Z` | Mayor valor = papeles más cerca de ti / hacia los bordes. |
| **Altura de las paredes** | `src/lock_ffi.mjs` → `WALL_H` | Altura de la habitación 3D. |
| **Forma y tacto de teclas** | `src/lock_ffi.mjs` → `KEY_POLYS`, `KEY_TRAVEL` | Vértices de los polígonos irregulares de cada tecla y cuánto se hunden al pulsarlas. |
| **Giro e inclinación de cámara** | `src/lock_ffi.mjs` → `MAX_YAW`, `MAX_PITCH`, `MAX_ROLL` | Límites de giro horizontal, vertical en PC e inclinación lateral suave al mirar a los lados. |
| **Sensibilidad en móvil** | `src/lock_ffi.mjs` → `PHONE_SENSITIVITY` | Mayor valor = necesitas girar menos el teléfono para mirar a los lados. |
| **Sentido de giro en móvil** | `src/lock_ffi.mjs` → `PHONE_DIRECTION` | Cámbialo a `-1` si en el móvil gira al revés. |
| **Colores de la habitación/teclado** | `src/lock_ffi.mjs` | Valores hexadecimales `0x...` y `"#..."`. |

---

## 7. Publicar en GitHub Pages

> [!TIP]
> **Git vs. GitHub:** *Git* guarda copias locales de tu proyecto en tu computadora (*commits*, no requieren internet). *GitHub* es la plataforma en la nube donde subes esos commits (*push*) para respaldarlos y publicarlos.

### Paso 1: Crear el repositorio en GitHub
1. Entra a [github.com](https://github.com) y pulsa **New repository**.
2. Ponle un nombre (por ejemplo `card3d` o `tarjeta-3d`), márcalo como **Public** y **no** marques README, `.gitignore` ni licencia.
3. Copia la URL del repositorio (ej. `https://github.com/TU_USUARIO/tarjeta-3d.git`).

### Paso 2: Vincular y subir el proyecto
Desde la carpeta `card3d` en tu terminal:

```powershell
git add .
git commit -m "Tarjeta 3D"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/tarjeta-3d.git
git push -u origin main
```

- `git branch -M main`: renombra la rama principal a `main`.
- `git remote add origin URL`: conecta tu carpeta local con el repositorio en GitHub.
- `git push -u origin main`: sube todo a GitHub (la primera vez te pedirá iniciar sesión; en las siguientes bastará con `git push`).

Verifica en GitHub que `docs/bundle.js`, `docs/index.html` y tu imagen aparecen dentro de `docs/`.

### Paso 3: Activar GitHub Pages
1. En tu repositorio de GitHub, ve a **Settings → Pages**.
2. En **Source**, elige **Deploy from a branch**.
3. En **Branch**, selecciona **`main`** y la carpeta **`/docs`**, y pulsa **Save**.

### Paso 4: Abrir la web publicada
Tras 1 o 2 minutos (recarga la página de **Settings → Pages**), aparecerá tu enlace público con el formato:
`https://TU_USUARIO.github.io/NOMBRE_REPOSITORIO/`

También puedes comprobar el estado del despliegue en la pestaña **Actions** (*pages build and deployment* con un check verde). Si ves un error 404, espera hasta 5 minutos, verifica que seleccionaste `/docs` y no `/ (root)`, y recarga con `Ctrl + F5`.

---

## 8. Actualizar la web

Cada vez que hagas cambios en el código, textos o imagen y quieras actualizar la web pública:

```powershell
npm run build
git add .
git commit -m "Actualización"
git push
```

GitHub Pages volverá a publicar los cambios automáticamente en aproximadamente un minuto.

---

## 9. Uso en móvil y giroscopio

### Comportamiento esperado
- En **PC**, mover el ratón a izquierda o derecha gira la cámara suavemente para leer las notas de las paredes.
- En **móvil**, la cámara **no** se gira arrastrando el dedo: se controla girando físicamente el teléfono (`deviceorientation`). La posición al cargar la página se toma como el "centro". Si el móvil está completamente plano sobre una mesa, se ignora la lectura para evitar saltos.
- En **iPhone (iOS)**, Safari pide permiso para acceder al sensor de movimiento tras el primer toque en la pantalla.

### Problema conocido al probar en local desde el móvil (pendiente de confirmar)
Al abrir la web en un teléfono mediante la IP local (`http://192.168.x.x:3000`), es habitual que **la cámara no gire** aunque todo lo demás funcione.

- **Causa más probable:** Los navegadores modernos (Chrome y Safari) bloquean el giroscopio en direcciones `http://` que no sean `localhost`. Solo entregan los datos del sensor en **contextos seguros (`HTTPS` o `localhost`)**.
- **Cómo comprobarlo con el panel de diagnóstico:** Abre la web añadiendo `?debug` al final de la URL (ej. `http://192.168.1.25:3000/?debug`). Aparecerá un recuadro verde arriba a la izquierda:
  - Si ves `https/seguro: false` y `eventos del sensor: 0` → el navegador está bloqueando el sensor por falta de HTTPS.
  - Si ves `https/seguro: true` y `eventos del sensor: 0` → el sensor está desactivado o bloqueado por permisos del navegador.
  - Si los eventos suben al mover el teléfono → el sensor funciona; revisa `alpha`, `beta`, `gamma` y `yaw`. *(El resultado de esta prueba en dispositivo real está pendiente de confirmar.)*

### Formas de probar el giroscopio con HTTPS
1. **Usar GitHub Pages (la más fácil):** Publica con `npm run build` + `git push` y abre la URL `https://...github.io/...` directamente en el móvil.
2. **Túnel temporal HTTPS (Android e iPhone):** Con `npm run dev` corriendo, abre otra terminal y usa Cloudflare Tunnel:
   ```powershell
   winget install Cloudflare.cloudflared
   cloudflared tunnel --url http://localhost:3000
   ```
   Abre en el móvil la URL `https://...trycloudflare.com` que aparezca en pantalla.
3. **Flag de Chrome en Android:** Entra en `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, añade tu URL exacta (ej. `http://192.168.1.25:3000`), selecciona **Enabled** y reinicia Chrome.
4. **Cable USB (Android):** Activa la depuración USB, abre `chrome://inspect/#devices` en el PC, configura *Port forwarding* (`3000 → localhost:3000`) y abre `http://localhost:3000` en el móvil.

---

## 10. Solución de problemas

| Problema | Causa probable | Solución |
|---|---|---|
| `npm run build` falla por política de scripts en PowerShell | Restricción de ejecución de Windows | Ejecutar `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` una vez y reabrir la terminal, o usar CMD. |
| `gleam build` falla descargando `gleam_stdlib` (`repo.hex.pm`) | Red, VPN, proxy o antivirus | Reintentar, desactivar temporalmente VPN/antivirus, probar otra red o configurar `$env:HTTPS_PROXY`. |
| `npm run serve` dice que no encuentra Python | Script antiguo usando `python3` | Verificar que en `package.json` el script `"serve"` sea `"npx -y serve docs"`. |
| Pantalla gris en blanco | Falta `<script src="bundle.js">` en `docs/index.html`, `bundle.js` no generado o caché | Revisar `docs/index.html`, abrir consola (`F12`), verificar que `npm run build` generó `docs/bundle.js` y recargar con `Ctrl + F5`. |
| Los cambios en el código no se ven | No se recompiló o quedó en caché | Ejecutar `npm run build` y recargar con `Ctrl + F5`. |
| Destello azul o zoom accidental al tocar en móvil | Comportamiento táctil por defecto | Ya mitigado en `docs/index.html` con `-webkit-tap-highlight-color: transparent`, `user-select: none` y `touch-action: manipulation`. |
| La cámara no gira en móvil | Falta de HTTPS o permisos del navegador | Ver [Sección 9](#9-uso-en-móvil-y-giroscopio). |
| `node_modules` aparece para subir a GitHub | Falta o error en `.gitignore` | Escribir `node_modules/` en `.gitignore` (nunca `*.node_modules`). |

---

## 11. Limitaciones y estado actual

- **Seguridad:** Como se indicó al principio, la clave y la imagen son públicas en el navegador.
- **Combinación correcta requiere Enter:** Al completar 6 dígitos *incorrectos*, el teclado muestra error automáticamente. Al completar los 6 dígitos *correctos*, actualmente es necesario pulsar Enter (`↵`) para desbloquear.
- **Giro de la tarjeta:** Siempre suma `+180°` en el mismo sentido al hacer clic.
- **Dígitos visibles:** La pantalla del teclado muestra los números introducidos en lugar de ocultarlos con puntos (`•`).
- **Sin recompilación automática:** Hay que ejecutar `npm run build` manualmente tras editar archivos en `src/`.
- **Ideas futuras no implementadas:** Modelo 3D de candado `.glb` mediante `GLTFLoader` (en `docs/models/`), desbloqueo automático al completar los 6 dígitos correctos, ocultar dígitos como contraseña y giro reversible de la tarjeta.

---

## 12. Glosario

- **Gleam:** Lenguaje de programación tipado que en este proyecto se compila a JavaScript.
- **FFI (*Foreign Function Interface*):** Mecanismo para que Gleam llame a funciones escritas en JavaScript (`.mjs`).
- **Three.js:** Librería de JavaScript para crear escenas y objetos 3D en el navegador.
- **esbuild / bundle:** Herramienta que empaqueta todo el código y librerías en un único archivo (`bundle.js`).
- **npm / `node_modules`:** Gestor de paquetes de JavaScript y carpeta donde se guardan las librerías descargadas.
- **Git / Commit / Push:** Sistema de control de versiones; *commit* guarda cambios en tu PC y *push* los sube a GitHub.
- **GitHub Pages:** Servicio gratuito de GitHub para publicar páginas web estáticas directamente desde una carpeta del repositorio (`/docs`).
- **Giroscopio (`deviceorientation`):** Sensor del teléfono que detecta su rotación física.
- **HTTPS:** Conexión cifrada y segura; requisito de los navegadores para habilitar sensores como el giroscopio.
- **Raycaster:** Técnica de Three.js que lanza un "rayo" desde la cámara hasta el cursor o toque para detectar qué objeto 3D se está señalando.
