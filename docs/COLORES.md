# Colores de cada farmacia (SISTEMA-124, 28/11/2026)

Viene de DRO-23 del sistema de droguerías (27/11/2026), igual en farmacias.

Pedido del usuario: desde la cuenta de superadmin, elegir qué color predomina en
cada farmacia para darle una experiencia propia; un color principal y que el
sistema sugiera otros 9 que tengan sentido (10 en total), cada uno editable a mano,
y que los degradés también los usen.

## Para el superadmin

**Plataforma → Farmacias → (una) → Colores de la farmacia**:

1. Elegir el **principal** (diez sugeridos, probados con texto blanco, u "Otro").
2. Los otros 9 se sugieren solos; **Sugerir de nuevo** los recalcula y cada uno se
   cambia tocándolo. La vista previa muestra el degradé, los botones, el acento y
   un gráfico.
3. **Guardar colores**. La farmacia los ve al volver a entrar o recargar.
   **Volver a los de siempre** borra la paleta (el verde azulado de siempre).

Avisa si el principal es tan claro que el texto blanco de los botones no se lee,
o si algún color casi no se ve sobre blanco. Queda en la auditoría de plataforma
(`PLATFORM_PALETA_UPDATED`, con la paleta anterior y la nueva).

## Los 10 colores

| Color         | Dónde                                                                     |
| ------------- | ------------------------------------------------------------------------- |
| Principal     | Tiñe todo: botones, menú, enlaces, encabezados; acento de los documentos  |
| Degradé 1/2/3 | Degradés de marca (tarjetas destacadas, encabezados de ofertas, catálogo) |
| Acento        | Ofertas del catálogo (etiquetas, precios, Ofertas destacadas, vitrina)    |
| Gráfico 1 a 5 | Series por categoría de Reportes                                          |

Sugerencia (`sugerirPaleta`, en OKLCH): degradé análogo (el tono del principal
±30°, de oscuro a claro), acento de ofertas y cinco tonos de gráfico repartidos a
partir del principal con la misma luminosidad.

**Acento de ofertas (02/12/2026, SISTEMA-132, pedido del usuario: "casi siempre
no pega y lo cambio a mano").** Antes era el complementario dividido (+150°) con
luminosidad 0,66: caía en ocres, oliva, verde agua o celeste según el principal, y
el texto blanco de las etiquetas quedaba con contraste 2,9 a 3,3. Ahora
`sugerirAcento` elige un tono caliente de oferta: rojo-rosa (16°, el de siempre),
naranja (42°) o fucsia (352°), el primero que esté a 70° o más del principal (si
ninguno, el más alejado; casi empatados, en ese orden), y lo oscurece hasta que el
texto blanco tenga contraste 4,5. Con los sugeridos: verde azulado, azul, índigo,
violeta, verde, celeste y pizarra → rojo-rosa; magenta y bordó → naranja; naranja
→ fucsia. Las paletas ya guardadas no cambian: el acento nuevo sale al elegir el
principal o tocar Sugerir de nuevo.

## Cómo se aplica

`packages/tema` (`@gestion/tema`). Los colores de la gestión y del catálogo salen
de variables CSS (por el modo oscuro, ver `MODO_OSCURO.md`). Con paleta, se pisan
las de la familia de marca (`--color-teal-*`, `--color-marca-*` y sus rellenos
`--background-color-*`) con `teñirDeMarca`:

- **El principal se ve tal cual** (pedido del usuario, 28/11/2026: con un azul marino
  los botones salían azul mediano). `teal-700`, el color de los botones y del menú
  activo, es el ancla: pasa a ser exactamente el principal. El resto de la escala
  se acomoda alrededor: lo más oscuro se escala hacia abajo y lo más claro se reparte
  entre el principal y el blanco, así los fondos suaves siguen claros y el orden se
  mantiene.
- En modo oscuro los textos y los fondos suaves conservan su luminosidad y toman el
  tono de la empresa. Los rellenos (botones, ítems elegidos, degradés) se acercan al
  principal, dentro de un rango en el que la letra blanca se lee (SISTEMA-223). Se
  recalcula al cambiar de tema.
- Los colores de estado (verde de cobrado o completado, ámbar, rojo) no cambian. Un
  verde usado como decoración de marca tiene que ir con `teal`, no con `emerald`.
- Dibujos (la ilustración de Inicio): los colores van con `style` y variables de la
  familia de marca, no con hex fijos.

Sin paleta no se toca nada.

### Que se vea en todas las pantallas (SISTEMA-125, 28/11/2026)

Se recorrieron las 19 vistas del menú, la preventa del celular y el catálogo
online en 1920, 1440, 1280, 1024, 768 y 390 px, en claro y en oscuro, con un
detector que marca todo elemento que siga en el tono verde azulado. Lo que se
encontró y cómo quedó:

- **Modo oscuro sin paleta.** El bloque inyectado era `html:root`
  (especificidad 0,1,1) y el modo oscuro define las variables en `:root.dark`
  (0,2,0), que le ganaba: en oscuro todo seguía verde, en cualquier ancho. Ahora
  el bloque usa `:root:root:root` (0,3,0, `SELECTOR_DE_LA_PALETA`), con test.
- **Soporte del superadmin.** Al entrar a una farmacia como uno de sus usuarios
  se la veía en verde: `SoporteSesion` ahora aplica su paleta y al volver al panel
  deja los colores de siempre.
- **Sombras con verde fijo** (`rgb(8 127 112 / …)` y parecidas) en los botones
  principales, el menú activo, los campos con foco y las barras de filtros: pasan a
  `color-mix(in oklab, var(--color-marca-535) 18%, transparent)` (la variable que
  corresponde a cada color). En Tailwind:
  `shadow-[0_3px_10px_color-mix(in_oklab,var(--color-marca-535)_7%,transparent)]`.
- **`emerald` usado como marca** (no como estado): tarjeta de AlfaBeta del
  buscador de medicamentos (precio, botón, foco), precio de las presentaciones,
  encabezado de la foto del producto, recuadro del total al cobrar y, en la
  preventa, la barra del total y los importes. Pasan a `teal`.
- **Hex en componentes:** el saldo de la ficha de cuenta corriente va con
  `var(--color-rosa-564)` / `var(--color-marca-511)`. El comprobante de preventa
  (imagen para WhatsApp, en canvas) usa el principal como los documentos impresos
  (`coloresDeMarca`).

Quedan con color propio, a propósito: los estados (`emerald` de Activo, Abierta,
Completada, Al día, cobrado; ámbar; rojo), el ícono de Cajas en Inicio, los
colores por categoría (Categorías y laboratorios, secciones de la preventa), los
acentos que se eligen para el Comprobante A4, el punto azul "Estás acá" del mapa,
los gráficos del panel de plataforma (el panel no toma paleta) y el estado de
cuenta impreso (azul propio). Los diálogos se montan en `document.body` y heredan
las variables; las vistas previas en iframe son documentos de papel
(`DOCUMENTOS.md`).

Para revisar algo nuevo: con una paleta bien distinta al verde (por ejemplo
`#be123c` o `#072883`), nada de marca debería quedar en el tono verde azulado (h
150-215 en OKLCH) salvo los estados. Ojo al probar: el Vite de `apps/web` en
marcha puede seguir sirviendo la versión vieja de `packages/tema` después de
editarla (pasó en SISTEMA-125); reiniciarlo antes de mirar.

- Degradés: clases `from-degrade-1 via-degrade-2 to-degrade-3` (variables
  `--color-degrade-*`; sin paleta valen los teal de siempre).
- Ofertas del catálogo: familia `oferta-*` (sin paleta, el rosa de siempre); con
  paleta se tiñe con el **Acento** (`oferta-600` pasa a ser el acento). Los avisos
  de error y de stock siguen en rojo (`rose`). Los banners de Vitrina son imágenes:
  sus colores no cambian.
- Gráficos de Reportes (ECharts no lee variables): `opcionConPaleta` re-tiñe los
  tonos de marca y usa Gráfico 1 a 5 para las categorías.
- Documentos impresos: con paleta, el color de acento es el principal (la API lo
  pone en la plantilla del Comprobante A4 y en los documentos del catálogo).
- La app del celular es la misma web: toma la paleta igual.

## Datos y API

- `Organization.paleta` (JSON con las 10 claves `#rrggbb`, null = los de siempre).
  Migración `20261128002110_paleta_organizacion`.
- `PUT platform/organizations/:id/paleta` `{ paleta | null }` (superadmin).
- La gestión la recibe en `auth/me` (organización); el catálogo, en la portada
  (`paleta`), también en la pantalla de ingreso.
