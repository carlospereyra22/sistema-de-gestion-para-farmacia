# Juegos del catálogo online (SISTEMA-132, 02/12/2026)

Pedido del usuario: un apartado de juegos en el catálogo online, parecido a la
ruleta de campaña de Farmacia Juncos, pero con varios juegos y administrado desde
la gestión. El cliente juega con **tickets** (que gana comprando) o con **puntos**,
y puede ganar premios.

## Cómo funciona

1. **Tickets:** con un cliente cargado, cada compra suma un ticket por cada monto
   configurado ("un ticket cada $100.000"). La base es la misma que la de los
   puntos (`PUNTOS.md`): lo cobrado en el momento, sin la parte a cuenta corriente,
   ya neto de ofertas y descuentos. Lo que sobra no se arrastra a la próxima compra.
   Cuenta en la farmacia (ventas del POS) y en el catálogo (al entregar un pedido y
   registrar su venta), cada canal con su interruptor.
2. **Jugar:** en el catálogo, con la sesión del cliente, "Juegos" muestra los juegos
   activos, sus premios con la probabilidad de cada uno, los tickets y los puntos
   disponibles. Cada juego define si se juega con tickets, con puntos o con los dos,
   cuánto cuesta y cuántas veces por día (opcional).
3. **Sorteo en el servidor:** el premio sale por pesos (`peso / suma de pesos`) con
   `crypto.randomInt`. La animación (ruleta, raspadita o cajas) sólo muestra lo que
   ya sorteó la API. Un premio con cupo deja de salir cuando se agota.
4. **Premio:**
   - **Puntos** o **tickets**: se suman solos al saldo del cliente.
   - **% de descuento, $ de descuento, envío gratis o premio propio**: un **código
     de canje** (`XXXX-XXXX`, sin letras que se confunden) que vence a los días que
     diga el juego. Se ve en el resultado y en "Mis premios".
   - **Premio propio** (`REGALO` en la base): lo que la farmacia quiera regalar (un
     producto, una muestra, un servicio). Se escribe el nombre y, debajo, **"Qué se
     lleva"** (`JuegoPremio.descripcion`, hasta 200 caracteres; en los demás premios
     son condiciones opcionales, "en compras desde $20.000"). La jugada guarda una
     copia (`JuegoJugada.premioDescripcion`), así editar el premio no cambia lo que
     ya se ganó. El cliente la ve en las probabilidades, en el resultado y en "Mis
     premios".
   - **Seguí participando**: no gana nada.

   En la gestión, cada campo del editor y cada columna de premios tiene un **"?"**
   (`apps/web/src/ayuda.tsx`) que explica qué es al pasar el mouse, al enfocarlo o
   al tocarlo; "Agregar premio" muestra cada tipo con su explicación.

5. **Canje en el mostrador:** Catálogo online → Juegos → "Canjear un premio": se
   escribe el código, se ve el premio, el cliente y el vencimiento, y "Entregar
   premio" lo marca como entregado una sola vez (con auditoría).
6. **Canje en Ventas** (03/12/2026): menú **⋯ → Canjear premio**. La opción aparece
   sólo si el cliente elegido tiene cuenta activa en el catálogo online (con Público
   general no está). Con el código, un descuento (% o $) se aplica a la venta en
   curso; un premio propio o un envío gratis se entrega desde ahí mismo. Si el código
   es de otro cliente, avisa de quién es y no deja usarlo.
   - La API lo valida al cobrar (`prizeCode`, `expectedPrizeDiscountMinor`): para
     canjear, sin vencer y del cliente de la venta. Se descuenta después de las
     ofertas y del descuento general y antes de los puntos, repartido entre los
     renglones. Se usa una sola vez y necesita conexión.
   - No puede cubrir toda la compra: una venta necesita algún cobro.
   - La jugada guarda `saleId` y `descuentoMinor`. **Anular la venta devuelve el
     premio**, con su vencimiento de siempre. Una nota de crédito no lo devuelve.

## Juegos

Cinco juegos (pedido del usuario: al menos cinco). El sorteo es el mismo; cambia lo
que ve el cliente. El escenario usa los colores de la farmacia (degradé) y dorado.

| Tipo                 | Qué ve el cliente                                                      |
| -------------------- | ---------------------------------------------------------------------- |
| Ruleta               | Aro con lamparitas; gajos del tamaño de su probabilidad; botón GIRAR.  |
| Raspadita            | Billete "RASPÁ Y GANÁ"; se raspa con el dedo (o "Ver sin raspar").     |
| Caja sorpresa        | Tres cajas de regalo; la elegida tiembla y se abre con el premio.      |
| Máquina de pelotitas | Gachapón: se gira la manija, cae una pelotita y se abre con el premio. |
| Huevo sorpresa       | Se toca cinco veces: se resquebraja y se abre con el premio.           |

El tragamonedas se probó y se sacó (pedido del usuario: hacía acordar al casino); la
migración `20261202210000_juego_huevo` lo renombra a `HUEVO`.

El resultado reemplaza al juego dentro del mismo escenario (nunca queda una ventana
encima de otra). En el catálogo, Juegos tiene dos apartados: **Juegos** y **Mis
premios** (`/juegos/premios`, los para canjear primero), y usa todo el ancho de la
pantalla.

## Interruptores

- **Módulo de la plataforma** (SISTEMA-133, 05/12/2026): Juegos se contrata aparte,
  como el catálogo online, la preventa y los puntos. Lo prende el superadmin en
  Plataforma → farmacia → Módulos → "Juegos" (`Organization.juegosEnabled`,
  **apagado por defecto**, auditado como `PLATFORM_JUEGOS_ENABLED`/`DISABLED`).
  Apagado: no está la pestaña Juegos en Catálogo online ni en Pedidos, ni "Premio" en
  Ventas; la API responde 403 a la gestión de juegos, al canje y al premio en una
  venta; el catálogo no muestra el apartado, no deja jugar y "Mis premios" viene
  vacío; las compras no suman tickets. No se borra nada: al prenderlo vuelve como
  estaba. La migración lo deja prendido en las farmacias que ya habían armado juegos
  o su configuración, para no cortarles lo que usaban.
- **Cada juego**, en su tarjeta de la gestión: activo o apagado, sin abrir el editor
  (`PATCH juegos/:id/activo`, auditado).
- **Todo el módulo**: "Mostrar los juegos en el catálogo"
  (`JuegosConfiguracion.juegosVisibles`, `PUT juegos/visible`). Oculto, el catálogo
  no muestra el apartado ni deja jugar; los premios ya ganados se siguen viendo y
  canjeando en el mostrador.

## Reglas

- **Idempotencia:** cada intento manda un `requestId`. Reintentar devuelve la misma
  jugada sin cobrar de nuevo; dos pestañas con el mismo intento ven la misma.
- **Todo en una transacción** (`Serializable`): cobra (tickets o puntos), sortea con
  el juego bloqueado (`FOR UPDATE`, así el cupo no se pasa), guarda la jugada con la
  foto del premio, suma `entregados` y acredita puntos o tickets. Si algo falla no
  se cobra.
- **Saldo:** antes de cobrar se bloquea al cliente. Sin saldo suficiente: "Necesitás
  N tickets y tenés M".
- **Puntos:** jugar con puntos es un canje del canal Catálogo (`REDEEM` con la nota
  del juego); necesita el programa de puntos activo en el catálogo y respeta lo
  apartado en pedidos abiertos. Un premio de puntos es un lote nuevo (`ADJUSTMENT`)
  con el vencimiento de la configuración de puntos.
- **Límite diario:** por cliente y por juego, con el día de Argentina.
- **Anular una venta** saca los tickets que sumó (`REVERSAL`). Si ya los había usado,
  el saldo queda negativo y no deja jugar hasta volver a sumar. **Una nota de
  crédito** saca la parte de lo devuelto, como los puntos: si devuelve todo, todos
  (SISTEMA-216).
- **Nada se borra:** un juego con jugadas no se borra (se apaga); un premio que se
  saca de un juego y ya salió en alguna jugada queda apagado. Las jugadas guardan
  nombre, tipo y valor del premio tal como se ganó.
- **Las probabilidades se muestran al cliente** (en cada tarjeta, "Premios y
  probabilidades").

## Quién hace qué

- **Configurar** tickets y juegos: `ORGANIZATION_MANAGE` (quien configura el
  catálogo).
- **Ver la pestaña, buscar y entregar premios:** también `SALE_MANAGE` (la cajera).
- Todo requiere el módulo Catálogo online habilitado.

## Datos

- `JuegosConfiguracion` (una fila por organización): `ticketsActivos`,
  `ticketCadaMinor`, `ticketsEnFarmacia`, `ticketsEnCatalogo`.
- `Juego` y `JuegoPremio` (nombre, tipo, valor en centésimos de %, centavos, puntos
  o tickets, peso, cupo, entregados, color, orden, activo).
- `JuegoJugada`: quién, con qué pagó, la foto del premio, estado (`SIN_PREMIO`,
  `ACREDITADO`, `PENDIENTE`, `CANJEADO`; vencido se calcula), código, vencimiento y
  canje. Única por `(organizationId, requestId)`.
- `JuegoTicketMovimiento`: libro de tickets (`EARN`, `USE`, `REVERSAL`, `PRIZE`,
  `ADJUSTMENT`); el saldo es la suma. Una venta suma una sola vez (índice único
  parcial).
- Migración `20261202190000_juegos_catalogo` (sólo tablas nuevas, con CHECK de
  costos, pesos, cupos y valores).

## API

Gestión (`organizations/:org/catalogo-online/juegos`): `GET` (panel), `PUT
configuracion`, `POST` / `PUT :id` / `DELETE :id`, `GET premios?codigo=`, `POST
premios/canje`.

Catálogo (`catalogo/:slug/juegos`): `GET` (juegos y saldos), `GET premios` (mis
premios), `POST :juegoId/jugar` `{ requestId, pago: "TICKETS" | "PUNTOS" }`. La
portada trae `hayJuegos` para mostrar el apartado.

## Pendiente (no está en esta versión)

- Aplicar el descuento ganado en el carrito del catálogo (en Ventas ya se canjea).
- Que las notas de crédito saquen tickets en proporción y que los cobros de cuenta
  corriente y la preventa sumen tickets.
- Vencimiento de los tickets y ajuste manual de tickets desde la ficha del cliente.
- Que el ticket de la venta diga cuántos tickets sumó (la API ya lo devuelve como
  `gameTickets`).
