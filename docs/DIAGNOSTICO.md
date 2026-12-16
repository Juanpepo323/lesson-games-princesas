# Diagnóstico del prototipo (base, commit 10be8fb)

## Material disponible

En esta sesión solo estuvo `DOCUMENTACION_COMPLETA.md`. No estuvieron los fuentes (`repos/loro-club/dist`), el bundle de git, `pruebas/regresion.test.mjs` ni `evidencia/VERIFICACION.md`. El sitio publicado tampoco era accesible desde el entorno de trabajo.

Por eso **la regresión original no se ejecutó** y los fallos se reprodujeron sobre una **reimplementación aproximada** de los parámetros documentados (base≈ en el banco). Para cerrar este punto: subir la entrega completa y correr la regresión original junto con `npm test`.

## Fallos y riesgos, con prioridad

| Prioridad | Problema (base) | Evidencia | V2 |
| --- | --- | --- | --- |
| 1 | La lectura lenta se corta tras la primera pausa (fin a 1,4 s) | base≈: 10/10 lecturas con pausas partidas | Fin por actividad (lectura 2–2,4 s) y continuación de lecturas cortadas: 0/10 |
| 1 | Palabras cortas: una letra distinta pasa el 70 % (GATO/PATO 75 %) | base≈: 8/60 equivocadas aceptadas | Regla de pares mínimos (sustitución inicial → incorrecta; posible corte → repetir): 0/60 |
| 1 | Ruido grave, zumbido y cola del altavoz disparan capturas | base≈: 30/30 y 29/30 | Banda de voz, piso adaptativo y guarda: 0/30 y 0/30 |
| 1 | El audio nuevo se descarta durante la inferencia | Documentado (sección 6.2) | Se guarda una respuesta en cola; el estado «Pensando…» es visible |
| 2 | Sin máquina de estados única: carreras entre narración, micrófono y resultados | Documentado (sección 4) | Máquina de estados pura más IDs de sesión, pregunta e intento; los resultados tardíos se descartan (10 pruebas de flujo) |
| 2 | Un fallo técnico o algo no entendido cuenta como error | Documentado | Cuatro veredictos; «no se entendió» y «fallo técnico» no tocan el dominio |
| 2 | Banco fijo, 6 niveles × 4 aciertos: pasar no asegura dominio | Documentado | 8 etapas × 20 ítems por idioma, dominio por precisión reciente y repaso espaciado |
| 2 | Gato retirado del banco de imágenes | Documentado | Gato/cat vuelve, con pruebas de regresión |
| 3 | Sin exportación; el progreso queda atado al origen web | Documentado | Exportar/importar con suma de control y traer el guardado pegado de la versión anterior |
| 3 | Números solo 0–99 | Documentado | Parser 0–999 (ES/EN); los resultados generados se mantienen en 1–99 |
| 3 | Volumen extremadamente bajo → «and the phone» | Documentado | Ganancia acotada y aviso de voz baja. **No resuelto en el ASR**: sigue pendiente con voces reales |

## Qué se conservó

- Los tres juegos.
- Idioma por partida (es-AR/en-US).
- Narración con silencio.
- La tarjeta oculta hasta poder escuchar.
- Alternativa escrita.
- El 70 % sobre texto.
- Los números exactos.
- Luna, Mila y Sol.
- `lilac` como vestido remendado gratuito.
- Los IDs y precios del catálogo documentado.
- Las claves de `localStorage` como origen de la migración.
