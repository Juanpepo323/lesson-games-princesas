# Migración del progreso

## Mismo origen web

Si la V2 se publica en la **misma dirección** que la versión anterior, al abrirla lee automáticamente:

- `loro-club/jugador/v2`: progreso, personaje, compras y conjuntos;
- `loro-club/progreso/v1`: solo si no hay v2;
- `loro-club/narration/v1`: voz del juego;
- `loro-club/reconocedor/v1`: `device` → local, `browser` → navegador.

Reglas (`src/state/migrate.ts`, con pruebas en `tests/state.test.ts`):

- **No se borra nada.** Las claves viejas quedan y se guarda una copia literal en `reino-estrellas/respaldo/…`.
- **IDs del vestidor.** Se conservan los IDs de la documentación: `lilac`, `pink`, `sky`, `midnight`, `bow`, `tiara`, `ruby`, `moon`, `none`, `wand`, `flowers` y `bag`. Un ID desconocido se guarda como `legacy:<id>` y se informa en Zona adulta → Datos. Los IDs que no son `lilac`, `bow` ni `none` se tomaron de la documentación: hay que confirmarlos contra `wardrobe-data.mjs` cuando esté disponible.
- **Estrellas.** El saldo se conserva: lo ganado en la base suma como estrellas heredadas y las compras restan su precio.
- **Niveles.** Los 6 niveles de la base habilitan etapas V2 en proporción (`1 + ⌊niveles × 8 / 6⌋`) sin marcarlas como dominadas.

## Otra dirección web (por ejemplo `127.0.0.1` o un hosting nuevo)

Una web no puede leer el `localStorage` de otra dirección. Hay que pasar el guardado a mano:

1. Abrir la versión anterior en Chrome o Edge de esa computadora o celular.
2. Apretar F12 → Console y ejecutar: `copy(localStorage.getItem('loro-club/jugador/v2'))`.
3. En la V2: Zona adulta → Datos → «Traer el progreso de la versión anterior», pegar y tocar «Traer».

Se crea un perfil «Versión anterior» con sus estrellas, compras y conjuntos, sin tocar los demás perfiles.

Entre dos copias de la V2, usar «Exportar progreso» / «Importar…». El archivo lleva una suma de control y se guarda una copia antes de reemplazar.

## Futura sincronización

`GameStore` usa la interfaz `StorageBackend` (`get`, `set`, `remove`). Para sincronizar alcanza con otro backend, por ejemplo IndexedDB o un servidor con una cuenta del adulto. Las compras ya son idempotentes, pero en un servidor el saldo tiene que validarse allí.
