# Progresión: etapas, dominio, estrellas y prueba de nivel

Código: `src/progress/engine.ts` (etapas y estrellas) y `src/progress/placement.ts` (prueba de nivel). Todo es por juego **y** por idioma: el progreso de «Leé en voz alta» en castellano no cambia el de inglés.

## Etapas y dominio
- Cada juego tiene 8 etapas con requisitos (ver `STAGES` en `src/content/`). Una etapa se abre cuando están dominadas sus requisitos.
- Etapa dominada: al menos 12 tarjetas **distintas** resueltas sin ayuda y ≥ 70 % de aciertos sin ayuda en los últimos 10 intentos.
- Solo «correcta» e «incorrecta» cuentan para el dominio. «No se entendió», «no hubo voz» y fallos técnicos se registran aparte y no bajan nada.
- Pistas y «Escuchar cómo se lee» son ayuda: la estrella sale igual, pero la tarjeta no cuenta como «sin ayuda».

## Estrellas
- 1 estrella la primera vez que se resuelve cada tarjeta y +5 al dominar una etapa. Claves idempotentes: un evento repetido o un doble toque no suma dos veces.
- Las estrellas son una sola bolsa para los dos mundos del vestidor (princesas y superhéroes).

## Prueba de nivel (nivelador)
Se ofrece la primera vez que se abre el mapa de un juego en un idioma, si no hay nada jugado ni progreso traído de la versión anterior.

- Hasta **10 preguntas**: 2 por cada una de las etapas 1 a 5, en orden, de dificultad media-alta dentro de cada etapa.
- Cada pregunta tiene **2 intentos** (por si el reconocedor oyó mal). «No se entendió» no gasta intento.
- Sin pistas ni ejemplo de lectura. «No sé» cuenta como no resuelta.
- Una etapa se saltea solo con sus **2 preguntas bien**. La prueba termina en la primera pregunta que no sale: no se sigue con cosas más difíciles.
- Resultado: las etapas salteadas quedan dominadas y marcadas «Salteada por la prueba de nivel» (se pueden repasar) y se empieza en la siguiente. No dan las +5 estrellas de etapa; cada respuesta correcta de la prueba da 1 estrella, una sola vez por tarjeta.
- Nunca quita progreso. Si se sale a la mitad, se vuelve a ofrecer. Con «Empezar desde el principio» no se vuelve a preguntar, pero el mapa muestra el botón «Prueba de nivel» mientras no haya ninguna etapa dominada.
- Se guarda en el progreso de cada juego e idioma (`placement`: fecha, etapas salteadas, preguntas y aciertos) y viaja con exportar/importar.

Las etapas 1–5 de los tres juegos tienen requisitos solo anteriores, así que saltear 1..k siempre abre la k+1. Es una estimación rápida, no un examen: está pensada para que un chico o chica que ya suma no tenga que pasar por «Contar».
