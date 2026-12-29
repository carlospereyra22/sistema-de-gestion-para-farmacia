# Modo oscuro (SISTEMA-105, rehecho en SISTEMA-223)

## Para el usuario

- Se activa desde el menú de la cuenta (arriba a la derecha): **Modo oscuro**, con
  un switch. El cambio es inmediato y el menú queda abierto.
- Lo elige cada navegador, no cada usuario: queda guardado en esa PC
  (`localStorage`, clave `gestion:tema`), sobrevive a cerrar sesión y ya se ve en la
  pantalla de ingreso. Otras pestañas abiertas cambian solas.
- Por defecto, claro. Los tickets, comprobantes A4 y etiquetas se siguen viendo en
  papel blanco.

## Cómo funciona

La web no tiene una versión oscura de cada pantalla. Todos los colores salen de
variables CSS (`--color-slate-200`, `--color-teal-600`, `--color-white`, y los
propios `--color-marca-535`, `--color-niebla-913`...). Cuando `<html>` tiene la
clase `dark`, `src/tema-oscuro.css` redefine esas variables y toda la aplicación
cambia sola, incluidas las pantallas que se agreguen después.

- `src/tema.css`: colores propios del sistema (fuente de verdad, en `@theme
static`), variante `dark:` de Tailwind y ajustes del modo oscuro.
- `src/tema-oscuro.css`: **generado** por `apps/web/scripts/generar-tema-oscuro.mjs`;
  no editar a mano.
- `src/lib/tema.ts`: leer, guardar y aplicar el tema. `index.html` aplica el tema
  guardado antes de pintar, para que no haya un destello claro al abrir.
- `src/use-tema.ts` y `src/tema-switch.tsx`: el switch del menú de la cuenta.
- Gráficos de Reportes (ECharts no lee variables CSS): `lib/report-chart-theme.ts`
  tiene un tema oscuro y `adaptarOpcionAlTema` cambia los colores claros conocidos
  de cada opción por su par oscuro. Al cambiar de tema el gráfico se vuelve a crear.

### La conversión

El generador calcula cada par en OKLCH. Conserva el tono y elige la luminosidad
según para qué se usa el color. Las tablas están al principio del script:

- **Superficies**: grafito azulado, neutro. De más oscuro a más claro: marco (menú y
  barra de arriba), `fondo`, `white` (tarjetas y diálogos). Los bordes son finos y
  apenas más claros que la tarjeta.
- **Tintes** (tonos 50 a 300): la tarjeta aclarada con algo del color. Así verde,
  ámbar, rojo y celeste se distinguen sin ensuciarse.
- **Textos e íconos** (`text-*`, tonos 300 en adelante): claros y con la saturación
  limitada, para que los importes no se vean fluorescentes.
- **Rellenos** (`bg-*`, `from-*`, `via-*`, `to-*`, tonos 400 en adelante): colores
  llenos con letra blanca. Un botón `bg-teal-700 text-white` es verde con texto
  blanco en los dos temas.

El mismo nombre da dos colores (`text-teal-700` claro, `bg-teal-700` lleno) porque
Tailwind busca primero `--background-color-teal-700` y `--text-color-white` antes que
`--color-*`. En claro esas variables apuntan al `--color-*` de siempre: el modo claro
no cambia.

Tres nombres son a mano: `fondo`, `velo` (detrás de los diálogos y letra sobre
ámbar, siempre oscuro) y `blanco` (siempre blanco: perillas de los interruptores y
transparencias sobre un relleno).

El menú y la barra de arriba son lisos. El ítem activo (`aria-current="page"`) lleva
un tinte de marca y una barra de acento.

## Paleta de la farmacia (SISTEMA-124)

Con paleta, `@gestion/tema` pisa las variables de la familia de marca
(`--color-teal-*`, `--color-marca-*` y sus rellenos `--background-color-*`), también
en oscuro: los rellenos se acercan al color principal sin perder contraste con la
letra blanca. Ver `COLORES.md`. Los degradés de marca usan `degrade-1/2/3`.

## Reglas para código nuevo

- **No usar hex sueltos** en clases (`bg-[#e8faf5]`) ni `#fff`/`white` en
  `index.css`: no cambian con el tema. Usar la paleta de Tailwind o los colores
  propios (`bg-marca-970`, `border-niebla-913`). `src/tema-colores.test.ts` falla si
  aparece uno.
- Colores desde `style` (tarjetas de indicadores): `"var(--color-azul-487)"`. En SVG
  van en `style={{ stroke: color }}`, no en el atributo `stroke`, que no acepta
  `var()`.
- Un color propio nuevo: agregarlo en `@theme static` de `src/tema.css` y correr,
  desde `apps/web`, `node scripts/generar-tema-oscuro.mjs`. Lo mismo al usar por
  primera vez una familia de Tailwind (`lime`, `pink`...). El número del nombre es
  la luminosidad: más alto, más claro.
- Velos de diálogos: `backdrop:bg-velo/40` o `bg-velo/35`, no `bg-slate-950/40`
  (en oscuro `slate-950` es casi blanco).
- Blanco: `bg-white` es la tarjeta (oscura en modo oscuro). Para un blanco que no
  cambia, o una transparencia sobre un color lleno, `bg-blanco` o `bg-blanco/15`
  (también `ring-` y `border-`). `text-white` siempre es blanco.
- Letra sobre ámbar lleno (`bg-amber-400`): `text-velo`, no `text-slate-900`.
- `hover` sobre un botón de color suave: `hover:bg-current/10`, no `bg-black/5`.
- `tema-claro`: la zona conserva los colores del tema claro. Para vistas previas de
  papel hechas con `div` y paneles de marca que ya son oscuros con texto blanco
  (panel izquierdo del ingreso, encabezados de Ofertas). Los `iframe` de tickets y
  A4 no la necesitan.
- Para algo puntual que deba verse distinto en oscuro existe la variante `dark:`;
  casi nunca hace falta.

## Validación

SISTEMA-223 (29/12/2026): se recorrieron en oscuro todos los módulos de la gestión,
sus pestañas y ventanas, el panel de plataforma y el celular (390 px), midiendo el
contraste de los textos; también con cuatro paletas propias (azul marino, bordó,
naranja y violeta). En claro se compararon píxel a píxel las 22 pantallas del menú
con la versión anterior: iguales, salvo el número de los contadores ámbar de
Preventa, apenas más oscuro.
