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
±30°, de oscuro a claro), acento complementario dividido (+150°) y cinco tonos de
gráfico repartidos a partir del principal con la misma luminosidad.

## Cómo se aplica

`packages/tema` (`@gestion/tema`). Los colores de la gestión y del catálogo salen
de variables CSS (por el modo oscuro, ver `MODO_OSCURO.md`). Con paleta, se pisan
las de la familia de marca (`--color-teal-*` y `--color-marca-*`, incluidos los
degradés del modo oscuro `--color-marca-oscuro-*`) con `teñirDeMarca`:

- **El principal se ve tal cual** (pedido del usuario, 28/11/2026: con un azul marino
  los botones salían azul mediano). `teal-700`, el color de los botones y del menú
  activo, es el ancla: pasa a ser exactamente el principal. El resto de la escala
  se acomoda alrededor: lo más oscuro se escala hacia abajo y lo más claro se reparte
  entre el principal y el blanco, así los fondos suaves siguen claros y el orden se
  mantiene.
- En modo oscuro se conserva la luminosidad de cada pieza (ahí los botones son
  claros) y sólo cambian el tono y la saturación. Se recalcula al cambiar de tema.
- Los colores de estado (verde de cobrado o completado, ámbar, rojo) no cambian. Un
  verde usado como decoración de marca tiene que ir con `teal`, no con `emerald`.
- Dibujos (la ilustración de Inicio): los colores van con `style` y variables de la
  familia de marca, no con hex fijos.

Sin paleta no se toca nada.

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
