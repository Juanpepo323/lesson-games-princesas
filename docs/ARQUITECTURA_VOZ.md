# Arquitectura de voz y evaluación

```text
BrowserAudioInput (getUserMedia + AudioWorklet → 16 kHz, tramas de 20 ms)
  → EnergyVAD (banda 250–4000 Hz, piso adaptativo; congelado mientras narra el juego)
  → Segmenter (pre-roll 500 ms, inicio 60 ms, fin según la actividad, máximo 9–20 s)
  → normalizeGain (RMS objetivo 0,06, hasta 16×, limitador suave)
  → motor: Whisper local (worker) | navegador (Web Speech) | servidor (/api/transcribe)
  → evaluate() → correcta | incorrecta | no se entendió | sin voz | fallo técnico
  → GameSession (estrellas, dominio, repaso) → narración de la devolución → siguiente turno
```

Archivos: `src/voice/{capture-browser,vad,segmenter en vad.ts,dsp,engines,whisper.worker,narrator,session-machine,controller}.ts`, `src/core/evaluator.ts`, `src/game/session.ts`.

## Máquina de estados (`session-machine.ts`)

Estados: `idle`, `requesting-permission`, `loading-model`, `warming-up`, `narrating`, `ready`, `capturing`, `processing`, `feedback`, `paused`, `error`, `completed`.

Es un reductor puro que devuelve efectos (abrir micrófono, preparar el motor, hablar, armar o desarmar la escucha, transcribir, soltar recursos). El controlador ejecuta esos efectos.

- **Escucha y tarjeta.** «Te escucho» y la tarjeta aparecen solo con micrófono abierto, audio real (300 ms de calentamiento), motor listo y la consigna terminada.
- **Narración.** Mientras el juego habla, la escucha está desarmada. Después de narrar hay una guarda de 250 ms: no puede *empezar* una respuesta, pero el audio queda en el pre-roll.
- **Resultados tardíos.** Cada intento lleva `sesión:pregunta:intento`. Lo que llega tarde se descarta antes de tocar la interfaz o las estrellas.
- **Respuestas durante el procesamiento.** Si se responde mientras se procesa, se guarda una sola respuesta en cola: no se pierde.
- **Pausa y salida.**
  - Pausa (pestaña oculta): suelta el micrófono.
  - Salida: suelta el micrófono, el AudioContext, el worklet, los temporizadores y la transcripción en curso.
  - Error del motor: suelta el micrófono; «Reintentar» lo vuelve a abrir.
- **Ajustes efectivos del micrófono.** La Zona adulta muestra lo **efectivo** (`track.getSettings()`), no solo lo pedido, para los tres perfiles: procesada (eco + ruido + ganancia), cruda y solo ganancia.

## Motores

| Motor | Dónde | Estado |
| --- | --- | --- |
| Whisper base q8 (Transformers.js 4.3.2, WebGPU o WASM) | En el dispositivo, tras descargar unos 80 MB | Por defecto. **No ejecutado en el entorno de desarrollo**: probar en casa |
| Whisper small | En el dispositivo, unos 250 MB | Opcional (Zona adulta) |
| Web Speech | Servicio del fabricante del navegador | Alternativa; hasta 3 alternativas |
| Servidor (API compatible con OpenAI) | Servicio configurado por un adulto | Probado con proveedor simulado; requiere `.env` |

Contrato común (`src/voice/types.ts`): `VoiceOutcome` (transcript con alternativas y confianza opcional, no-speech, unintelligible, technical-error con código tipado) y `AttemptResult` (IDs, idioma, motor, tiempos, calidad, resultado).

No se usa sesgo de vocabulario en el ASR. El texto esperado nunca se usa como evidencia acústica.

## Regla de evaluación (`src/core/evaluator.ts`)

**Similitud.** `similitud = (máx(|a|,|b|) − distancia OSA) / máx(|a|,|b|)`, sobre el texto normalizado:
- minúsculas, sin tildes (se conserva la ñ), sin puntuación;
- se quitan las muletillas al principio y al final («okay», «eh», «um»);
- se quitan fórmulas solo al principio («es un», «the answer is»).

Se acepta desde **0,70**. Es parecido de letras del texto transcripto, **no** pronunciación. La confianza del ASR es otro campo: menos de 0,15 → pedir repetir.

**Veredictos.** Correcta / incorrecta / no se entendió / sin voz / fallo técnico. Los tres últimos piden repetir y no cuentan como error de aprendizaje.

**Equivalencias fonéticas** (clave exacta, no aproximada):
- es-AR: seseo (c/s/z), yeísmo (ll/y), b = v, h muda, qu = k;
- inglés: lista explícita de homófonos.

**Palabras de 4 letras o menos** (pares mínimos):
- si cambia la primera letra con el mismo largo (gato → pato, cat → bat), es **incorrecta**;
- si falta la primera letra (gato → ato), puede ser un corte de inicio: se **pide repetir**;
- si la palabra oída es otra palabra del juego igual de parecida o más, es incorrecta.

**Frases.**
- Alineación palabra por palabra; se toleran pausas, repeticiones y autocorrecciones («la ca… la casa»).
- En frases de 4 palabras o más se tolera una inserción.
- En frases de 3 palabras o más se tolera un artículo omitido.
- Agregar una negación hace la respuesta incorrecta. Las negaciones nunca se eliminan.
- Si falta solo el final, se trata como posible corte: se sigue escuchando y se une con la continuación.

**Números.**
- Se interpretan números de 0 a 999 (cifras o palabras, ES/EN). Vale el último número dicho y debe coincidir **exactamente**.
- Otro número → incorrecta. Repetir la cuenta («dos más tres») → pedir repetir.
- Las alternativas secundarias del ASR solo valen si todas coinciden. Nunca convierten un número distinto en correcto.

**Eco.** Una transcripción parecida a la última narración del juego se trata como «no se entendió».

**Respuesta escrita.** Coincidencia exacta tras normalizar (más alias y homófonos).
