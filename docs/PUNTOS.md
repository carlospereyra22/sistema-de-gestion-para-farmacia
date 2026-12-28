# Puntos de clientes (SISTEMA-129)

Programa de puntos para fidelizar clientes. Cada compra de un cliente suma puntos, en
cualquier sucursal, y el cliente los usa como descuento en la farmacia o desde el
catálogo online.

**Sólo para clientes cargados.** Los puntos son de un `Customer` de la farmacia: una
venta a "Público general" no suma ni canjea. En el catálogo, el usuario del portal
está atado a su cliente.

## Quién lo prende y quién lo configura

- **Superadmin:** habilita el módulo en el panel de plataforma (Módulos → "Puntos de
  clientes", `Organization.pointsEnabled`), igual que Catálogo online y Preventa.
  Apagado no se borra nada: los saldos quedan y vuelven al prenderlo.
- **Farmacia:** lo configura en **Organización › Datos generales**, tarjeta "Puntos de
  clientes" (permiso `ORGANIZATION_MANAGE`). No va en la configuración del catálogo
  online porque también lo usa el POS y una farmacia puede no tener catálogo. Hasta que
  la farmacia guarda la configuración por primera vez, nadie suma.

## Configuración (`PointsSettings`, una fila por organización)

| Campo                 | Qué es                                                                            |
| --------------------- | --------------------------------------------------------------------------------- |
| `paused`              | Pausa general: nadie suma ni canjea; los saldos se conservan.                     |
| `posActive`           | Canal **Farmacia**: ventas del POS y cobros de cuenta corriente.                  |
| `catalogActive`       | Canal **Catálogo**: ver puntos, apartarlos en el pedido y sumar al venderlo.      |
| `earnMode`            | `PERCENT` (un % de lo cobrado vuelve en puntos) o `PER_AMOUNT` (1 punto cada $X). |
| `earnPercentBps`      | Modo porcentaje: 1000 = 10 %.                                                     |
| `earnStepMinor`       | Modo "1 punto cada $X": X en centavos.                                            |
| `pointValueMinor`     | Cuánto descuentan `pointsPerValue` puntos ("5 puntos = $1").                      |
| `pointsPerValue`      | Cuántos puntos valen `pointValueMinor` (por defecto 1).                           |
| `minRedeemPoints`     | Mínimo para canjear: en pantalla No (desde 1 punto) o Sí con la cantidad.         |
| `maxRedeemPercentBps` | Parte máxima de una compra que se paga con puntos (10000 = 100 %).                |
| `expiryMonths`        | Meses hasta que vencen (null = no vencen).                                        |

Un CHECK de la base exige el parámetro de cada forma de sumar.

## Reglas

**Cuánto suma** (`apps/api/src/accounts/puntos-reglas.ts`, copiado en la web):

- El valor se escribe como equivalencia, "N puntos = $Y" (por ejemplo 5 puntos = $1).
- Porcentaje: `floor(base × porcentaje × N / Y)`. Con 10 % y 1 punto = $1,
  $10.000 suman 1.000 puntos.
- 1 punto cada $X: `floor(base / X)`. Con $1.000, una compra de $3.500 suma 3; lo que
  sobra no se acumula.
- **Base de una venta:** lo cobrado en el momento que no fue a cuenta corriente
  (`total − parte ACCOUNT`), ya neto de ofertas, descuentos y puntos usados.
- **Cuenta corriente:** suma cuando se cobra; la base es el importe del recibo
  (`AccountsService.pay()`). Los ajustes de liquidación, las notas de crédito y el
  saldo a favor no suman.
- Venta mixta: la parte en efectivo o tarjeta suma en la venta y la parte a cuenta, al
  cobrarse.
- Un saldo por cliente para toda la organización: suma y se usa en cualquier sucursal.

**Canje (como descuento):**

- Descuento = puntos × valor del punto, hasta el tope (`maxRedeemPercentBps` del total
  después de ofertas y descuento general) y desde el mínimo.
- Se reparte entre los renglones como un descuento más (`SaleItem.pointsDiscountMinor`,
  dentro de `discountMinor`): la factura de ARCA sale por lo cobrado y las notas de
  crédito lo prorratean solas.
- Necesita cliente y conexión. Sin conexión el POS no deja usar puntos; la venta sin
  conexión suma al sincronizarse.
- La cajera manda `expectedPointsDiscountMinor`; si el valor del punto cambió, la API
  responde 409 `PUNTOS_CAMBIARON`.

**Canales y pausa:** con la pausa general, o con el canal apagado, ese canal no suma
ni canjea. Una venta es del canal Catálogo si vende un pedido del catálogo
(`Sale.catalogOrderId`); si no, del canal Farmacia. Los cobros de cuenta corriente son
del canal Farmacia. Las ventas de Preventa (`completeFromModule`) no suman en esta
versión.

**Reversiones** (valen aunque el programa esté en pausa):

- Anular una venta revierte lo que sumó y devuelve lo que usó. El pedido del catálogo
  que vendía queda libre para venderse de nuevo.
- Una nota de crédito revierte la parte proporcional de lo sumado (por el total
  devuelto) y devuelve la parte de lo usado (por el descuento por puntos de los
  renglones devueltos). Las cuentas son acumuladas: varias notas no pierden redondeos.
- Si los puntos ya se habían usado, el saldo puede quedar negativo: se muestra así y
  no deja canjear hasta volver a sumar. Un lote nuevo primero cubre ese negativo.

**Vencimiento:** cada suma es un lote con `remaining` y `expiresAt`. Canjear, revertir
y vencer consumen primero lo que vence antes (lo que no vence, al final). La tarea
programada del worker (`POINTS_EXPIRY_SCHEDULER`, cada 6 horas) crea un `EXPIRE` por
cada lote vencido con saldo.

**Ajuste manual:** desde la ficha del cliente, con motivo y auditoría
(`ORGANIZATION_MANAGE`).

## Libro de puntos (`CustomerPointsMovement`)

El saldo es la suma de `points`. Tipos: `EARN`, `REDEEM`, `REVERSAL`, `EXPIRE`,
`ADJUSTMENT`. Nada se borra. Índices únicos parciales impiden sumar o canjear dos
veces por la misma venta o el mismo cobro (reintentos idempotentes).

## Catálogo online

- "Mi cuenta" muestra el apartado **Mis puntos** (saldo, lo que vale, lo apartado, lo
  próximo a vencer y los movimientos) a cualquier usuario del portal con el canal
  activo, tenga o no cuenta corriente.
- El carrito dice "Con esta compra vas a sumar X puntos" y deja **usar puntos**: quedan
  apartados en el pedido (`CatalogOrder.pointsReserved`) y dejan de estar disponibles
  mientras el pedido está recibido o confirmado. Rechazado o cancelado, vuelven solos.
- El cliente elige la forma de pago (efectivo, transferencia o cuenta corriente). Al
  marcar el pedido **Entregado** se registra la venta sola: los puntos apartados se
  descuentan, el cobro entra a la caja abierta (o a Cobros pendientes) y la venta suma
  por el canal Catálogo. Un pedido se vende una sola vez. Ventas no elige pedidos del
  catálogo (SISTEMA-131): el selector rompía el pie de la venta y se sacó.

## Juegos del catálogo (SISTEMA-132)

Los puntos también sirven para jugar en el apartado Juegos del catálogo: una jugada
con puntos es un canje del canal Catálogo (`REDEEM` con la nota del juego) y un premio
de puntos suma un lote nuevo (`ADJUSTMENT`) con el vencimiento de siempre. Ver
JUEGOS.md.

## Pantallas

- Plataforma → detalle de la farmacia → Módulos: el switch.
- Organización › Datos generales: la configuración, con un ejemplo en vivo.
- Clientes → ficha: saldo, apartado, por vencer, movimientos y ajuste.
- Ventas: con un cliente elegido, "Puntos del cliente" en el pie de la venta. La
  confirmación y el ticket dicen cuántos sumó.
- Cuentas corrientes: la confirmación del cobro y el recibo dicen cuántos sumó.
- Catálogo: Mi cuenta, carrito y detalle del pedido.
- Un pedido con puntos muestra al local y al cliente **lo que se paga** (total menos
  puntos), también en los datos para transferir y en el chat: `pagosConPuntos` hace la
  misma cuenta que el cobro (SISTEMA-216).

Sin el módulo prendido ninguna pantalla cambia.

## API

- `GET organizations/:org/puntos` — estado y reglas (cualquier usuario de la farmacia).
- `GET|PUT organizations/:org/puntos/configuracion`.
- `GET organizations/:org/puntos/clientes/:customerId?pagina=` — saldo, movimientos y
  pedidos del catálogo para vender.
- `POST organizations/:org/puntos/clientes/:customerId/ajustes`.
- Venta: `pointsToRedeem`, `expectedPointsDiscountMinor`, `catalogOrderId`.
- Catálogo: `GET catalogo/:slug/puntos`; `cotizar` y `pedidos` aceptan
  `pointsToRedeem`.
