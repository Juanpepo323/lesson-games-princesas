# Informe comparativo de voz

Fecha: 16/12/2026. Reproducible con `npm run bench:models && npm run bench:synth && npm run bench -- --asr none`.

## Qué se pudo medir y qué no

| Parte | Estado |
| --- | --- |
| Captura/segmentación (VAD, pre-roll, pausas, guarda tras la narración) | **Medida** con corpus sintético. |
| Regla de evaluación (70 %, pares mínimos, números, eco) | **Medida** sobre el texto de referencia (como si la transcripción fuera perfecta) y con 41 casos unitarios. |
| Transcripción con Whisper (base o small) | **No ejecutada.** El entorno de desarrollo no tenía acceso a Hugging Face y no se autorizó habilitarlo. El arnés está listo: `npm run bench -- --asr whisper-base`. |
| Web Speech (navegador) | **No medida.** No funciona en Chromium sin interfaz. |
| ASR por servidor | Adaptador y límites probados con un proveedor **simulado** (7 pruebas). Sin credenciales: no hay resultados reales. |
| Voces infantiles reales | **No hay corpus.** No se usó ninguna grabación privada. Ninguna cifra de este informe es de un chico real. |
| Latencia p50/p95 | **No medida** (requiere el ASR). La Zona adulta la calcula en cada equipo con las partidas reales. |
| Dispositivos | Solo Chromium headless en Linux (prueba de flujo). Falta Android/Chrome, iPhone/Safari y escritorio con micrófono físico. |

## Corpus sintético

640 clips generados con `espeak-ng` (6 variantes de voz por idioma) y `ffmpeg` (tono y formantes ×1,2 para aproximar un tracto vocal corto). **No es voz humana ni infantil**: sirve para comparar la captura y la decisión de forma reproducible, no para estimar cuánto acierta con una nena.

- 460 respuestas correctas, 60 equivocadas, 120 sin respuesta (silencio, ruido, cola y eco de la narración).
- Juegos: imágenes (etapas 1 y 5), lectura (2 y 6), matemática (2 y 5); castellano e inglés.
- Condiciones: adulto claro, agudo claro, agudo bajito (−44 dBFS RMS), agudo con ruido rosa (SNR ≈ 10 dB), respuesta inmediata (30 ms después de abrir la escucha), lectura con pausas de 1,2–1,6 s, respuesta equivocada, silencio, ruido grave/zumbido 50 Hz, cola de la narración, narración completa captada.
- Cada clip tiene 1 s de ambiente antes de abrir la escucha (en la app el micrófono se abre antes de narrar).
- Hablantes 0–1 → ajuste (248 clips); 2–5 → prueba (392). Los parámetros de V2 no se ajustaron con este corpus salvo los dos arreglos de abajo.

## Pipelines comparados

- **base≈**: reimplementación **aproximada** de la captura de la base según `DOCUMENTACION_COMPLETA.md` (pasaaltos 140 Hz, energía de banda completa, pre-roll 320 ms, fin tras 1,4 s, máx. 8 s), y evaluador «similitud ≥ 0,70 o número exacto». El código original no estaba en esta entrega, así que no es la base exacta.
- **v2-energía** (la que usa la app): energía en la banda 250–4000 Hz con piso de ruido adaptativo, umbral con histéresis, pre-roll 500 ms, fin por actividad (imágenes 1,3 s; lectura 2 s; frases 2,4 s; matemática 1,6 s), guarda de 250 ms tras la narración y evaluador V2.
- **v2-silero**: lo mismo con Silero VAD v6.3 (ONNX).

## Resultados (n = 640 clips por pipeline)

| | base≈ | v2-energía | v2-silero |
| --- | --- | --- | --- |
| Respuestas con voz detectadas | 520/520 | 520/520 | 505/520 |
| Agudo bajito detectado | 90/90 | 90/90 | 82/90 |
| Respuesta inmediata detectada | 90/90 | 90/90 | 84/90 |
| Inicio cortado > 40 ms | 0 | 0 | 5 |
| Final cortado > 120 ms | 1 | 0 | 3 |
| Lectura lenta partida en dos o más respuestas | **10/10** | 0/10 | 0/10 |
| Disparos con silencio | 0/30 | 0/30 | 0/30 |
| Disparos con ruido grave/zumbido | **30/30** | 0/30 | 0/30 |
| Disparos con la cola de la narración | **29/30** | 0/30 | 27/30 |
| Texto de referencia: correctas aceptadas | 460/460 | 460/460 | 460/460 |
| Texto de referencia: equivocadas aceptadas | **8/60 (13 %)** | 0/60 | 0/60 |
| Narración captada aceptada como respuesta | 0/30 | 0/30 | 0/30 |

Lectura de la tabla:

1. **Pausas en la lectura.** Con la base≈ la lectura por sílabas se cortaba tras la primera pausa: el juego evaluaba «ma» en lugar de «mariposa». V2 espera más en lectura y además une una lectura cortada con su continuación.
2. **Ruido y cola del altavoz.** El detector de banda completa se disparaba con ruido grave y zumbido y con la cola de la narración. V2 no se disparó en ningún caso.
3. **Pares mínimos.** Las 8 falsas aceptaciones de la base≈ son lecturas en castellano del tipo GATO/PATO, donde una letra distinta da 75 % y pasa el 70 %. V2 las rechaza con la regla de pares mínimos. Las palabras dichas bien se siguen aceptando (460/460).
4. **Silero no se adoptó.** En este corpus detectó menos voz bajita y se disparó con la cola de la narración. Es un corpus de voz sintética, que puede perjudicar a un modelo entrenado con voz real: **queda para medir con grabaciones reales** con el mismo arnés.

## Arreglos que surgieron del banco y de la prueba en navegador

- La primera versión de V2 perdía el inicio cuando la respuesta llegaba en el mismo instante en que se abría la escucha. Solo detectaba 39 de 90 clips: el piso de ruido aprendía la propia voz y la guarda descartaba el audio. Se corrigió así:
  - 300 ms de calentamiento antes de escuchar;
  - el piso de ruido se aprende durante la preparación y se congela solo mientras habla el juego;
  - la guarda conserva el audio en el pre-roll.

  Después del arreglo detectó 90/90. Hay prueba unitaria.
- En Chromium real, con la narración silenciada, la devolución parpadeaba y no se veía. Ahora queda visible 1,3 s.
- Si el modelo fallaba mientras se abría el micrófono, el error real quedaba tapado por «aborted» y el micrófono seguía encendido. Ahora se ve el error del modelo y se suelta el micrófono.

## Metas del encargo

| Meta | Estado |
| --- | --- |
| ≥ 90 % de correctas aceptadas | **Sin medir** con ASR ni voces reales. |
| ≤ 3 % de falsas aceptaciones | La regla da 0/60 sobre texto sintético; **falta medirlo con ASR real**. |
| p95 ≤ 6 s con motor caliente | **Sin medir.** |

## Cómo medir con voces reales (privado)

1. Grabar WAV (cualquier frecuencia, mono) en `bench/private/`, que git ignora. Usar códigos de hablante («h01»), nunca nombres.
2. Escribir `bench/private/manifest.json` con el formato de `bench/lib/manifest.ts`. Por clip: archivo, idioma, juego, `itemId`, etiqueta humana (`correct` / `incorrect` / `no-speech`), lo que se dijo, condición, hablante, `tune`/`test` (separar por hablante) y, opcionalmente, el equipo.
3. Ejecutar `npm run bench -- --manifest bench/private/manifest.json --asr whisper-base --split test`, y repetir con `whisper-small`.
4. El informe sale en `bench/out/` (también ignorado). Con 20 correctas + 20 incorrectas por juego e idioma, un 90 % tiene un margen de unos ±13 puntos: reportar el tamaño de la muestra.

El audio no sale de la computadora: Whisper corre localmente en Node.
