# Arte de personajes: prompts para Nano Banana y cómo se agrega al juego

## Cómo trabajar (leer primero)

El juego arma al personaje **por capas**: personaje con su vestido o traje + corona o máscara + accesorio. Por eso no hace falta una imagen por cada combinación:

| Qué | Cantidad | Formato |
|---|---|---|
| Cada personaje con cada vestido o traje (sin corona ni nada en las manos) | 6 personajes × 8 = **48** | vertical 2:3 |
| Cada corona, máscara, casco o accesorio, suelto, como figurita | 14 princesas + 14 héroes = **28** | cuadrado 1:1 |

**Pasos:**

1. **Un chat nuevo de Gemini para cada personaje** (6 chats). Así mantiene la misma cara y la misma pose.
   - Primer mensaje: pegá el bloque **ESTILO GENERAL** + el bloque de su **MUNDO** + el bloque del **PERSONAJE** + su **vestido o traje inicial**.
   - Regenerá hasta que te guste: esa imagen es la referencia de todo lo demás.
2. **En ese mismo chat**, pedí los otros 7 vestidos o trajes, uno por mensaje, con la frase de **CAMBIO DE ROPA**.
3. **Un chat para las figuritas de princesas y otro para las de héroes.** Primero pegá el bloque **FIGURITAS**, después un objeto por mensaje.
4. **Descargá cada imagen** y poné el nombre exacto que figura al lado de cada prompt (por ejemplo `luna__pink.png` o `tiara.png`).
5. **Subilas a GitHub:** repositorio `lesson-games-princesas` → *Add file* → *Upload files*, en una carpeta `arte/originales/`. Avisame cuando estén y yo hago lo siguiente:
   - recortar el fondo;
   - achicarlas para el celular;
   - ubicar coronas y accesorios en cada personaje;
   - actualizar nombres y descripciones del catálogo.

   Lo que falte se sigue viendo con el dibujo actual.

**Consejos:**
- Si Gemini no deja elegir la proporción y sale cuadrada, no pasa nada: la recorto yo. Lo importante es que el personaje entre entero, de la cabeza a los pies.
- Si le agrega corona, sombrero o algo en la mano a la imagen del personaje, pedile «quitá eso». Esas piezas van aparte.
- Si cambia la cara o la pose, decile: «mismo personaje y misma pose que la primera imagen de este chat».
- Si aparece la estrellita de Gemini en una esquina, no importa: queda sobre el fondo y la borro al recortar.
- No hay nombres de marcas en los prompts: así las herramientas no los rechazan y los personajes son propios del juego. El «look muñeca fashion» y el «look cómic o anime de acción» están descritos con palabras.

---

## ESTILO GENERAL (pegar al principio de cada chat)

```
You are creating character art for an original children's learning game for kids aged 5 to 8. Every image must follow this exact style:
- Bright, glossy 2D cartoon illustration with the polish of a big animated movie: clean bold dark outlines around the whole figure, soft cel shading, vivid saturated colors, shine and sparkles where they fit.
- One single character, full body from head to toe, facing the viewer, centered, standing on an invisible floor, with a small empty margin above the head and below the feet. Keep exactly the same size and framing in every image of this character.
- Neutral pose, identical in every image: legs slightly apart; both arms slightly away from the body; the hand on the RIGHT side of the image is open at hip height, a little away from the body (accessories will be placed there later); the other hand relaxed at the side.
- Pure flat white background (#FFFFFF). No floor, no shadow, no scenery, no gradient, no frame, no text, no logo, no signature.
- Vertical 2:3 image.
- Original design: not based on any existing brand, toy, movie, comic or anime character.
- Age-appropriate: the character looks about 12 to 14 years old, friendly, with modest outfits.
- Do NOT draw any crown, hair bow, hat, mask, helmet or anything held in the hands: those are added later as separate pieces.
```

## MUNDO: PRINCESAS (pegar en los chats de Luna, Mila y Sol)

```
World style: glamorous fashion-doll princess look. Big expressive sparkly eyes with long lashes, rosy cheeks, glossy voluminous hair with highlights, elegant ball gowns with layered skirts, glitter, gems, ribbons and sparkles. Graceful, cheerful and confident.
```

## MUNDO: SUPERHÉROES (pegar en los chats de Rayo, Cometa y Volcán)

```
World style: powerful super-hero look in the spirit of classic comic books and action anime in general (no specific existing character). Athletic heroic build with broad shoulders and strong arms, still a teenager; confident grin; bold, dramatic hair; sleek suits with glowing details, chest emblems, armor panels, belts, gloves and boots; subtle energy glow effects. Brave and friendly, never scary.
```

---

## PERSONAJES

### Luna — chat 1
```
Character: LUNA, a star explorer princess. Fair skin with a warm peach tone, very long straight dark plum-black hair down to the waist, dark brown eyes.
Outfit for this first image: a worn, faded lilac dress with colorful sewn-on patches and an uneven hem. Humble but cute: this is the dress every adventure starts with. Simple brown shoes.
```
→ `luna__lilac.png`

### Mila — chat 2
```
Character: MILA, a map-inventor princess. Medium brown skin, big voluminous black curly hair, dark eyes, clever smile.
Outfit for this first image: a worn, faded lilac dress with colorful sewn-on patches and an uneven hem. Humble but cute: this is the dress every adventure starts with. Simple brown shoes.
```
→ `mila__lilac.png`

### Sol — chat 3
```
Character: SOL, a forest-guardian princess. Fair skin, very long straight golden-blonde hair with a middle part, brown eyes, warm smile.
Outfit for this first image: a worn, faded lilac dress with colorful sewn-on patches and an uneven hem. Humble but cute: this is the dress every adventure starts with. Simple brown shoes.
```
→ `sol__lilac.png`

### Rayo — chat 4
```
Character: RAYO, a super-fast hero. Fair skin, bright orange-copper spiky hair, brown eyes, energetic grin.
Outfit for this first image: worn light-blue striped pajamas with mismatched buttons and a patch on one knee, an orange striped bath towel tied around the neck as a cape, fluffy blue slippers. Humble and funny: every hero starts like this.
```
→ `rayo__pijama-capa.png`

### Cometa — chat 5
```
Character: COMETA, a spaceship-pilot hero who chases shooting stars. Medium brown skin, short black hair with a cool swoosh, dark eyes, cheerful confident smile.
Outfit for this first image: worn light-blue striped pajamas with mismatched buttons and a patch on one knee, an orange striped bath towel tied around the neck as a cape, fluffy blue slippers. Humble and funny: every hero starts like this.
```
→ `cometa__pijama-capa.png`

### Volcán — chat 6
```
Character: VOLCAN, a strong and calm hero who protects the mountain and the forest. Deep brown skin, big round afro, dark eyes, gentle strong smile, the most muscular of the team.
Outfit for this first image: worn light-blue striped pajamas with mismatched buttons and a patch on one knee, an orange striped bath towel tied around the neck as a cape, fluffy blue slippers. Humble and funny: every hero starts like this.
```
→ `volcan__pijama-capa.png`

---

## CAMBIO DE ROPA (en el mismo chat del personaje, un mensaje por prenda)

Frase base. Reemplazá `<DESCRIPCIÓN>` por la de cada vestido o traje:

```
Same character, same face, same hair, same pose, same size and framing, same pure white background as the first image of this chat. Change ONLY the outfit to: <DESCRIPCIÓN>. No crown, no hat, no mask, nothing in the hands.
```

### Vestidos de princesa (para Luna, Mila y Sol)

Nombre del archivo: `<personaje>__<id>.png`, por ejemplo `mila__sky.png`.

| id | Descripción para pegar |
|---|---|
| `pink` | a pink ball gown with a big satin ribbon bow at the waist, layered tulle skirt and tiny heart-shaped sparkles, matching pink shoes |
| `sky` | a sky-blue gown with flowing chiffon layers like soft clouds, puffed sleeves and little silver stars, silver shoes |
| `forest` | an emerald forest gown with leaf-shaped layered skirt, golden vines and tiny flowers, green-gold shoes |
| `midnight` | a deep midnight-blue gown covered in glowing embroidered stars and a crescent moon, glittering like the night sky |
| `explorer` | an adventurer princess outfit: brown-and-gold cape dress with many pockets, a belt with a brass compass buckle and tall lace-up boots |
| `sunset` | an orange-to-coral ombré gown like a sunset, with gold sequins and a long flowing train |
| `aurora` | a magical aurora gown, iridescent from mint green to purple, with ribbons of glowing light floating around it; the most spectacular dress of all |

### Trajes de superhéroe (para Rayo, Cometa y Volcán)

Nombre del archivo: `<personaje>__<id>.png`, por ejemplo `volcan__traje-azul.png`.

| id | Descripción para pegar |
|---|---|
| `traje-rojo` | a red super suit with a flowing blue cape, a gold star emblem on the chest, blue gloves and blue boots |
| `traje-azul` | an electric-blue suit with a yellow lightning-bolt chest emblem, glowing yellow lightning lines along the arms and legs and small sparks of electricity around the hands |
| `traje-selva` | a jungle hero suit in green and brown with leaf patterns, a vine belt, wrist wraps and sturdy boots |
| `traje-noche` | a night-patrol suit in deep navy with tiny glowing stars, a long dark cape with a starry lining and a silver moon emblem |
| `traje-explorador` | an explorer hero suit in khaki and olive with armored shoulder pads, many pockets, a utility belt and tall boots |
| `traje-volcan` | a volcano suit made of dark rock-gray armor plates with glowing orange lava cracks and a flame-orange cape |
| `traje-galaxia` | a galaxy suit, iridescent teal to purple and filled with nebulas and stars, with a glowing energy aura around the whole body; the most epic suit of all |

---

## FIGURITAS (un chat para princesas y otro para héroes)

Pegá esto al principio de cada uno de los dos chats:

```
You are creating separate item stickers for an original children's game, matching a glossy 2D cartoon style: clean bold dark outlines, soft cel shading, vivid colors, sparkles where they fit.
Rules for every image:
- One single object, centered, filling about 80% of the image, no person, no hands, no head.
- Pure flat white background (#FFFFFF), no shadow, no scenery, no text, no logo.
- Square 1:1 image.
- Headwear (crowns, bows, masks, helmets) is drawn straight from the FRONT, symmetric, exactly as it would look worn on a head facing the viewer, so it can be placed on a character later.
- Items that are held are drawn upright, as if held in a hand at the bottom of the object.
- Pets and companions are drawn full body, sitting or standing, facing the viewer.
- Original designs, not based on any existing brand.
```

Después, un mensaje por objeto: `Item: <descripción>`.

### Princesas: coronas
| Archivo | Descripción |
|---|---|
| `bow.png` | a red satin hair bow |
| `tiara.png` | a delicate silver tiara with a light-blue gem in the center |
| `flowers-crown.png` | a flower crown with yellow and pink flowers and small green leaves |
| `ruby.png` | a golden princess crown with a big red ruby |
| `helmet.png` | an explorer pith helmet in sand color with a red lucky feather |
| `moon.png` | a silver-and-gold crescent moon crown that glows softly |
| `star.png` | a golden crown made of shining stars, the most special one |

### Princesas: accesorios
| Archivo | Descripción |
|---|---|
| `wand.png` | a magic wand with a glowing crystal star tip and sparkles |
| `flowers.png` | a bouquet of pink and yellow flowers tied with a ribbon |
| `map.png` | an open treasure map with a dotted red path and a red X |
| `bag.png` | a cute brown leather satchel with a golden clasp |
| `lantern.png` | a golden lantern with a warm glowing light inside |
| `owl.png` | a friendly brown owl companion with big round eyes |
| `dragon.png` | a small, friendly green baby dragon with tiny wings and a happy face |

### Superhéroes: máscaras y cascos
| Archivo | Descripción |
|---|---|
| `antifaz-carton.png` | a homemade cardboard eye mask with an elastic band and crayon doodles |
| `antifaz.png` | a black fabric hero eye mask with two red ribbons flying at the sides |
| `vincha-rayo.png` | a yellow headband with a golden lightning bolt in the middle |
| `casco-piloto.png` | a brown leather pilot cap with blue goggles on the forehead |
| `mascara.png` | a blue hero mask covering the upper half of the face, with eye holes and small pointy fins on top |
| `casco-espacial.png` | a round transparent glass space helmet with a silver metal collar |
| `casco-estelar.png` | a shining golden helmet with small wings on the sides and a star on the front |

### Superhéroes: equipo
| Archivo | Descripción |
|---|---|
| `escudo.png` | a hexagonal protective shield in red and gold with a shooting-comet emblem in the center; NOT round and NOT with concentric rings |
| `comunicador.png` | a high-tech wrist communicator with a holographic blue screen floating above it |
| `brujula.png` | a golden magic compass with a glowing needle and floating light symbols around it |
| `mochila-cohete.png` | a silver jetpack with two rockets and orange flames, seen from the front-side so both rockets show |
| `perro-capa.png` | a happy puppy sidekick wearing a little red cape |
| `robot.png` | a small round helper robot with glowing blue eyes and little arms, friendly |
| `aguila.png` | a majestic eagle companion with wings spread open |

---

## Qué hay en el juego y qué falta

En el juego solo se venden prendas que tienen imagen: lo dibujado a mano de antes ya no aparece.

**Ya está**
- Princesas: `lilac` (Luna y Mila) y, para las tres, `aurora`, `rosa-brillo` (vestido rosa con moño), `celeste-estrellas` (vestido celeste estrellado) y `exploradora`.
- Héroes, para los tres: `pijama-capa`, `traje-noche`, `traje-rojo` (traje estrella), `traje-azul` (traje eléctrico), `traje-volcan` (armadura volcánica) y `traje-explorador`.
- Figuritas: `bow`, `tiara`, `flowers-crown`, `ruby`, `moon`, `star`, `wand`, `flowers`, `map`, `lantern`, `dragon`, `sombrero-safari`, `casco-piloto`, `bolso`, `brujula`, `buho`, `perro-capa`, `antifaz`, `antifaz-carton`, `vincha-rayo`, `casco-estelar`, `comunicador`, `robot`. Los de exploración, los animales, el mapa y el farol se venden en los dos mundos.

**Lo que más falta**
1. `sol__lilac.png`, el vestido remendado inicial de Sol. Hasta que llegue, a Sol se la ve con el vestido aurora.
2. Más trajes de héroe y más vestidos. Cada uno hace falta para los 3 personajes de su mundo, si no ese vestido no aparece para quien no lo tiene.

Para agregar una prenda nueva al catálogo basta con mandar la imagen y decir cómo se llama; el precio lo ponemos al sumarla.

**Detalles para las próximas imágenes**
- Mantener la misma pose y encuadre que las imágenes iniciales. Así coronas y accesorios caen en su lugar sin medir de nuevo.
- Fondo blanco liso, sin resplandor ni halo de color alrededor del objeto. El farol, la tiara de luna y las chispas del traje eléctrico se arreglaron al procesarlas, pero sin halo el borde queda más limpio.
- Cascos y máscaras: con el hueco de la cara vacío (blanco), no pintado por dentro.
- Accesorios de mano: de frente o apenas inclinados, sin mano dibujada.

---

## Cómo se agrega al juego (para quien mantiene el código)

1. Guardar las imágenes en `arte/originales/` con el nombre exacto (`.jpg` o `.png`).
2. Ejecutar `python3 scripts/arte.py` (necesita `numpy`, `scipy` y `Pillow`). El script:
   - vuelve transparente el fondo blanco conectado con el borde y los huecos de blanco puro encerrados, como entre mechones de pelo. Ojos y dientes se conservan porque tienen sombra;
   - deja los personajes en un cuadro fijo de 600×900 y recorta las figuritas a su contenido;
   - guarda `public/arte/<nombre>.webp` y el manifiesto `src/art/arte-manifest.json`.
3. Personaje nuevo: medir sobre su imagen inicial los puntos de `ANCHORS` en `src/art/raster.ts` (centro de la cara, altura de los ojos, ancho de la cara, apoyo de la corona, las dos manos y el piso) con una grilla.
4. Figurita nueva: su ubicación ya está prevista en `ITEM_PLACE`. Se ajustan `scale`, `hold` o `sink` mirando una captura.
5. `npx vitest run` comprueba que cada imagen corresponda a un personaje, vestido u objeto del catálogo.

Si a un personaje le falta la imagen de un vestido, ese vestido no aparece en su vestidor, y si lo tiene puesto se lo ve con otra de sus ropas. El dibujo vectorial (`Doll.tsx` / `Hero.tsx`) queda solo por si una imagen no carga. Una prenda nueva se agrega a `CATALOG` en `src/state/wardrobe.ts`; las pruebas exigen que todo lo que se vende tenga imagen.

Casos especiales en `scripts/arte.py`: `GLOW` deja semitransparente el resplandor pintado sobre el fondo, y `HOLLOW` vacía el hueco de la cara de un casco (se indica un punto dentro del hueco, en píxeles del original). Si el hueco es del mismo color que el casco, `HOLLOW_POLY` lo marca con un polígono.

Ojo con los diseños que se parecen demasiado a los de una marca, como un escudo redondo de anillos con una estrella. Si sale algo así, conviene regenerarlo con otra forma.
