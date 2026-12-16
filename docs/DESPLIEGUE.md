# Despliegue

**No se publicó nada.** El sitio original no se tocó.

## Local

`npm start` compila y sirve en http://127.0.0.1:8787/. Escucha solo en la computadora. Para verlo desde otro equipo de la red: `HOST=0.0.0.0 npm run serve`. Ojo: sin https, el celular no va a dar permiso de micrófono.

## GitHub Pages (publicación actual)

El workflow `.github/workflows/pages.yml` corre las pruebas, compila y publica `dist/` en https://juanpepo323.github.io/lesson-games-princesas/ con cada push a `main`. Requisitos, una sola vez:

1. Settings → General → «Change visibility» → Public (en la cuenta gratuita, Pages necesita un repositorio público).
2. Settings → Pages → «Build and deployment» → Source: **GitHub Actions**.
3. Actions → «Publicar en GitHub Pages» → «Run workflow» (o cualquier push a `main`).

Es una dirección distinta del sitio original, que no se toca. El progreso no pasa solo de una dirección a otra: ver `MIGRACION.md`.

## Otro hosting estático con https

El juego funciona sin servidor propio con el reconocimiento local o el del navegador:

1. Ejecutar `npm run build`.
2. Subir la carpeta `dist/` a cualquier hosting estático con https (Netlify, Cloudflare Pages, GitHub Pages, etc.).
3. Las rutas usan `#`, así que no hace falta configurar reescrituras.
4. Servir los `.wasm` como `application/wasm` y los `.js` como `text/javascript`.

El modelo de reconocimiento se descarga desde `huggingface.co` en el navegador de cada usuario.

## Con reconocimiento por servidor (opcional)

1. Copiar `.env.example` a `.env` en el servidor; `.env` no se sube a git.
2. Completar `ASR_API_KEY` y, si hace falta, `ASR_BASE_URL` y `ASR_MODEL`. Sirve cualquier servicio compatible con `POST /audio/transcriptions`.
3. Ejecutar `npm run build && npm run serve` detrás de un proxy https (Caddy, nginx) o en una plataforma Node.
4. En la Zona adulta, elegir el motor «Servidor».

Límites por defecto:
- 20 s y 1 MB por audio;
- 30 pedidos por minuto por IP;
- 4 pedidos en paralelo;
- 15 s de espera máxima al proveedor.

Sin clave configurada responde `503 not-configured`: la app lo muestra y ofrece las otras opciones. No se guarda audio ni texto en el servidor ni en los logs. Avisar a las familias que en este modo el audio se envía al proveedor elegido.
