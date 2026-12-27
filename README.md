# Reino de Estrellas V2 (lesson games princesas)

Juegos de aprendizaje por voz para chicas y chicos de 5 a 10 años, en castellano (es-AR) e inglés (en-US):

- **¿Qué ves?** Nombrar dibujos: de animales y objetos a categorías, colores, cantidades, dos elementos y acciones.
- **Leé en voz alta.** De palabras cortas y fáciles a palabras largas, grupos consonánticos, minúsculas, frases y oraciones.
- **Hacé la cuenta.** Conteo, sumas y restas, decenas y llevadas, grupos, reparto y problemas de dos pasos.

Cada juego tiene 8 etapas con 20 tarjetas por etapa e idioma, más repaso y dificultad que se adapta. La primera vez que se entra a un juego en un idioma se ofrece una **prueba de nivel** de hasta 10 preguntas (2 por cada una de las etapas 1–5) para saltear lo que ya se sabe.

Las estrellas se gastan en dos mundos a elección, con las mismas estrellas: **princesas** (Luna, Mila y Sol, vestidor; se empieza con el vestido remendado) o **superhéroes** (Rayo, Cometa y Volcán, cuartel de héroes; se empieza con pijama y una toalla de capa). Se elige la primera vez en la pantalla de inicio y se cambia en el vestidor. No hay dinero real.

## Jugar en el celular (Android o iPhone)

No hay que instalar nada aparte del juego:

1. Abrí **https://juanpepo323.github.io/lesson-games-princesas/** en Chrome (Android) o Safari (iPhone).
2. Para tenerlo como app: en Android, menú ⋮ → «Agregar a pantalla principal» o «Instalar app»; en iPhone, botón Compartir → «Agregar a inicio». Queda con ícono y se abre a pantalla completa.
3. La primera vez el navegador pide permiso para el micrófono.

La web se publica sola en GitHub Pages con cada cambio en `main` (`.github/workflows/pages.yml`). Para que funcione, el repositorio tiene que ser público y en Settings → Pages → «Source» tiene que estar elegido **GitHub Actions**.

Por defecto se usa el reconocimiento del sistema (Google en Android, Apple en iPhone), como hace Duolingo: entiende mejor las palabras cortas, pero **el audio se envía a Google o Apple**. Para que no salga del teléfono, en Zona adulta elegí «Whisper en el dispositivo» (descarga unos 80 MB y es menos preciso con palabras cortas).

## Abrirlo en tu computadora (para desarrollo o pruebas)

Necesitás **Node.js 22 o más nuevo** (https://nodejs.org, versión LTS) y **Git**.

```bash
git clone https://github.com/Juanpepo323/lesson-games-princesas.git
```

```bash
cd lesson-games-princesas
```

```bash
npm install
```

```bash
npm start
```

Después abrí **http://127.0.0.1:8787/** en Chrome o Edge. `npm start` compila y deja el servidor andando hasta que cierres la ventana o aprietes Ctrl+C. La próxima vez alcanza con `npm start`.

- El micrófono funciona en `127.0.0.1`/`localhost` sin https. Desde otro equipo o un celular hace falta https: usar el enlace de GitHub Pages.
- Por defecto usa el reconocimiento del navegador (Chrome/Edge/Safari), que envía el audio al fabricante. Si se elige Whisper en el dispositivo, la primera vez **se descarga de Hugging Face** (~80 MB); no se promete funcionamiento sin conexión.
- Si el modelo local no carga, la pantalla ofrece «Usar el reconocimiento del navegador» (Chrome/Edge, que envía el audio al servicio del fabricante) o «Responder escribiendo».
- La **Zona adulta** (abajo en el inicio) tiene la prueba de micrófono, el motor de voz, perfiles, exportar/importar y cómo traer el progreso de la versión anterior.

Qué probar con la familia: `docs/CHECKLIST_FAMILIA.md`.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm start` | Compila y sirve la web en http://127.0.0.1:8787/ |
| `npm run dev` | Modo desarrollo con recarga (http://localhost:5173/) |
| `npm run build` | Chequeo de tipos + build en `dist/` |
| `npm run serve` | Sirve `dist/` y la API (`/api/health`, `/api/transcribe`) |
| `npm test` | Pruebas unitarias y de flujo (Vitest) |
| `npm run test:e2e` | Prueba en Chromium real con micrófono falso (requiere `npm run build` y Playwright) |
| `npm run bench:models` | Descarga Silero VAD v6.3 (verificado por hash) para el banco |
| `npm run bench:synth` | Genera el corpus sintético (requiere `espeak-ng` y `ffmpeg`) |
| `npm run bench -- --asr none` | Compara captura/evaluación base≈ vs V2; `--asr whisper-base` agrega transcripción real |

## Stack

TypeScript + React 19 + Vite. Sin framework de estado: `GameStore` (localStorage con bloqueo y respaldo en memoria). Voz: captura propia (AudioWorklet → 16 kHz), VAD de energía en banda de voz, Whisper con Transformers.js 4.3.2 en un worker (WebGPU si hay, si no WASM), Web Speech como alternativa y un adaptador de servidor opcional. Servidor: Node sin dependencias (`server/`).

## Documentación

- `docs/DIAGNOSTICO.md`: qué había en la base y qué fallaba, con prioridades.
- `docs/ARQUITECTURA_VOZ.md`: máquina de estados, captura, VAD, motores y reglas de evaluación (el 70 %).
- `docs/INFORME_VOZ.md`: resultados medidos, tamaños de muestra y lo que **no** se pudo ejecutar.
- `docs/PROGRESION.md`: etapas, dominio, estrellas y la prueba de nivel.
- `docs/ARTE_NANOBANANA.md`: prompts para generar el arte de los personajes y cómo se agrega al juego (`scripts/arte.py`).
- `docs/MIGRACION.md`: cómo se conserva el progreso y el inventario de la versión anterior.
- `docs/DESPLIEGUE.md`: publicar con https y el reconocimiento por servidor (`.env.example`).
- `docs/CHECKLIST_FAMILIA.md`: lista de prueba manual y problemas pendientes.

## Licencias de terceros

Dependencias npm con sus licencias (ver `node_modules/*/LICENSE`). Modelos que **no** se incluyen en el repositorio y se descargan al usarlos: Whisper (OpenAI, MIT) en su conversión ONNX de Xenova/onnx-community; Silero VAD (MIT, solo para el banco).
