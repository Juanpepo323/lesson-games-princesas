# Lista de prueba para la familia

Marcá cada punto y anotá el equipo (por ejemplo «notebook Windows + Chrome», «Android + Chrome», «iPhone + Safari»). No hace falta grabar nada: el juego no guarda audio.

## Antes de empezar
- [ ] `npm start` y abrir http://127.0.0.1:8787/.
- [ ] Zona adulta → «Probar micrófono» con los tres perfiles (procesada / cruda / solo ganancia). Anotá cuál entiende mejor la voz de la nena y dejalo elegido.
- [ ] La primera partida con voz tarda mientras se descarga el modelo (se ve el progreso). Anotá cuánto tardó.

## Turnos y primera respuesta
- [ ] La tarjeta aparece recién cuando dice «Te escucho»; antes no.
- [ ] Mientras el juego habla, si la nena contesta, no cuenta (no se responde a sí mismo).
- [ ] Responder apenas termina la consigna: ¿se entiende la primera palabra?
- [ ] Con 🔇 silenciado se sigue viendo la devolución (★ o ↺).

## Voz de la nena (lo más importante)
- [ ] Hablar bajito: ¿aparece «Se escucha bajito» y aun así lo entiende?
- [ ] Leer despacio, por sílabas («ma… ri… po… sa»): ¿espera hasta que termina?
- [ ] Palabras cortas: GATO/PATO, CAT/CAP, SOL/SAL. Decir la incorrecta a propósito: **no** debe aceptarla.
- [ ] Números: si la respuesta es 3 y dice «seis», debe ser incorrecta. Probar «sixty six» vs «sixty nine».
- [ ] Con la tele o un ventilador prendido: ¿se dispara solo? ¿entiende?
- [ ] Si no entiende, debe pedir repetir **sin** marcarlo como error. Anotá cuántas veces pasó por juego.
- [ ] «Qué escuchó el juego» muestra la transcripción y el parecido de letras (no es nota de pronunciación).
- [ ] Repetir la misma prueba con voz adulta para comparar.

## Juego y premios
- [ ] Elegir idioma antes de cada juego; cambiar de idioma no mezcla el progreso.
- [ ] «Pista» y «Escuchar cómo se lee» quedan como ayuda (la estrella sale igual, el dominio no sube).
- [ ] Doble toque en «Responder» o en «Comprar» no da dos estrellas ni cobra dos veces.
- [ ] Recargar la página: estrellas, etapas y compras siguen.
- [ ] Vestidor: comprar algo con estrellas, ponérselo a Luna y otra cosa a Mila; cada una guarda su conjunto.
- [ ] Perfil nuevo: la pantalla de inicio pregunta «¿Con quién querés jugar?». Elegir superhéroes: aparece Rayo y el botón «Cuartel de héroes».
- [ ] Cuartel de héroes: solo se ven trajes, máscaras/cascos y equipo de héroes; lo comprado para un mundo no se le pone al otro, pero las estrellas son las mismas.
- [ ] Cambiar de mundo con las pestañas «Princesas / Superhéroes» del vestidor: no se pierde nada de lo comprado.

## Prueba de nivel
- [ ] La primera vez en un juego e idioma aparece «¿Hacemos una prueba de nivel?». Con «Empezar desde el principio» no vuelve a preguntar (queda el botón «Prueba de nivel» en el mapa mientras no haya etapas dominadas).
- [ ] Hacerla con un chico o chica que ya sabe: ¿cuántas etapas saltea? ¿Es razonable para su edad? Anotá juego, idioma y resultado.
- [ ] Una pregunta mal dos veces, o «No sé», termina la prueba; «No te entendí» no gasta intento.
- [ ] No hay pistas ni «Escuchar cómo se lee» durante la prueba.
- [ ] Al terminar dice en qué etapa empieza; en el mapa las anteriores figuran «Salteada por la prueba de nivel» y se pueden repasar.
- [ ] Salir a la mitad: la próxima vez se vuelve a ofrecer.
- [ ] Salir en medio de una partida: se apaga el indicador del micrófono del navegador.

## Datos
- [ ] Exportar progreso, abrir en otro navegador, importar: queda igual.
- [ ] Traer el progreso de la versión anterior (Zona adulta → Datos): aparecen sus estrellas y el vestido remendado.

## Problemas conocidos / pendientes
- El reconocimiento local (Whisper base) **no se pudo ejecutar en el entorno de desarrollo** (sin acceso a Hugging Face): esta prueba en casa es la primera real.
- No hay corpus de voces infantiles reales: los porcentajes de `INFORME_VOZ.md` son de voz sintética.
- Whisper no está entrenado para voces infantiles; con voz muy baja puede transcribir cualquier cosa (en la base: «and the phone» por «elephant»). El juego lo trata como «no se entendió» o incorrecto, nunca lo inventa como correcto.
- En iPhone/Safari el modelo local puede ser lento; falta medirlo.
- El vestidor usa solo ilustraciones en imagen; todavía hay pocas prendas por mundo (ver docs/ARTE_NANOBANANA.md, «Qué hay en el juego y qué falta»).
- La prueba de nivel usa 2 preguntas por etapa: es una estimación rápida, no un examen. Si saltea de más, se puede repasar cualquier etapa salteada; si saltea de menos, las etapas se dominan rápido igual.
