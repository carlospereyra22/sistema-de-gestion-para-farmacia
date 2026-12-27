# Notas de débito

SISTEMA-207 (27/12/2026, pedido del usuario). Le suma un importe a una venta ya hecha: un interés por pago tarde, un flete, algo que se cobró de menos. Es lo contrario de una nota de crédito (`NOTAS_CREDITO.md`).

- **Sobre una factura** que ARCA ya autorizó, va a ARCA.
- **Sobre un comprobante interno** es interna, como él: se cobra igual y no se manda a ARCA (pedido del usuario del 27/12/2026).

## Dónde se hace

Ventas → Historial → detalle de la venta → **Nota de débito**. El botón aparece en una venta con comprobante interno o con la factura ya autorizada.

La ventana pide:

- **Qué se cobra** (3 a 160 caracteres). Sale impreso como el único renglón.
- **Importe**, con el IVA adentro.
- **IVA**, sólo sobre una factura A o B. Propone el de la venta, si fue uno solo; si no, 21 %.
- **Se cobra con**: efectivo, tarjeta o transferencia, en una caja abierta; o cuenta corriente, si el cliente la tiene habilitada.
- Con factura real, la casilla que confirma que se emite una nota de débito real.

Al terminar muestra cuánto cobrar y, si va a ARCA, cómo quedó. Si la venta ya tiene, el botón dice **Ver nota de débito** y las lista, con **Ver / imprimir** en cada una y **Hacer otra**.

## Cómo se guarda

Es **una venta más**, sin productos, con `Sale.debitNoteOfId` apuntando a la original. Por eso la caja, la cuenta corriente, la tesorería, la contabilidad, el IVA y los reportes la suman solos, el día en que se hace. No toca stock, no suma puntos ni da tickets de juegos.

Sobre una factura, su comprobante es un `FiscalDocument` con `kind: "DEBIT_NOTE"` y `originalId` en la factura. Sale igual que ella: mismo ambiente, punto de venta, emisor, cliente y letra (`notaDeDebitoDe` en `packages/fiscal`).

| Factura | Nota de débito | Nota de crédito que la corrige |
| ------- | -------------- | ------------------------------ |
| A (1)   | 2              | 3                              |
| B (6)   | 7              | 8                              |
| C (11)  | 12             | 13                             |
| A (51)  | 52             | 53                             |

La interna queda con `documentType: "INTERNAL"`, sin `FiscalDocument`. Guarda el IVA de la venta, por si después se manda a ARCA.

ARCA exige que la nota nombre un comprobante de su misma letra (validación 10040 del manual WSFEv1); el sistema lo controla antes de enviarla.

## Mandar a ARCA una interna

Desde su detalle, **Enviar a ARCA**, hasta 30 días después, como cualquier comprobante interno. Primero tiene que estar facturada la venta original: la nota sale detrás de esa factura, con su letra y a nombre del mismo cliente. Si la venta todavía no tiene factura, el botón está apagado y dice por qué.

Facturar la venta original no manda sola sus notas internas. Las que se hagan desde ese momento ya van a ARCA.

## Dónde se ve

- En el historial es una fila propia («ND B 00003-00000004», «De Fact. B …»), con su filtro en **Comprobante**. La interna dice «Nota de débito» y «De la venta …». La venta original dice «1 nota de débito».
- El cliente la ve en Mi cuenta del catálogo como «Nota de débito», y abre su comprobante.
- Se imprime en 80 mm y A4 con el mismo diseño de la factura y el número de la factura a la que se suma. La interna, con el del comprobante interno, el código de su venta y «no válido como factura».

## Si algo sale mal

- **ARCA no contesta:** el cobro queda registrado y la nota se envía sola, como una factura.
- **ARCA la rechaza:** desde su detalle, **Volver a emitir**, o se anula. Al reintentar no cambian el cliente ni la letra: son los de la factura.
- **Interna y estaba mal:** se anula desde su detalle, mientras la caja siga abierta, o se corrige con una nota de crédito.
- **Ya autorizada y estaba mal:** se corrige con una nota de crédito sobre ella. La factura original no cambia y se puede devolver entera aunque tenga notas de débito.

## Cuándo no se puede

- La venta está anulada o tiene una factura sin autorizar.
- La venta ya es una nota de débito: se hace otra desde la venta original.
- La factura es de prueba y la sucursal ya factura de verdad.
- Sin caja abierta, salvo a cuenta corriente.
- A consumidor final sin identificar, desde el tope de ARCA (`FISCAL_BILLING.md`).

Una venta con una nota de débito vigente no se anula: primero se anula la nota.

## Permisos

`SALE_MANAGE` y `SALE_MANUAL_ITEM` (cobrar conceptos a mano); a cuenta corriente, además `SALE_ACCOUNT`. Verlas, `SALE_READ`. Soporte no puede hacerlas.

## API

Bajo `organizations/:organizationId/branches/:branchId/sales/:saleId`:

- `GET notas-debito`: si se puede (`tipo`) o por qué no (`motivo`), si admite cuenta corriente, el IVA sugerido y las notas hechas.
- `POST notas-debito`: `requestId`, `reason`, `amountMinor`, `vatRate`, `method` (CASH, CARD, TRANSFER o ACCOUNT), `cashSessionId`, `confirmProduction`. Repetir el `requestId` devuelve la misma nota; con otros datos lo rechaza.

Con el `saleId` de la nota sirven las rutas de cualquier venta: `invoice`, `invoice/process`, `invoice/reencolar` y `cancel`. `GET sales/history` acepta `documentType=NOTA_DEBITO` y devuelve `notasDebito` (cuántas vigentes tiene) y `notaDeDebitoDe`.

El código está en `sales/notas-debito.service.ts`; las pruebas, en `test/notas-debito.integration.spec.ts`.

## Quedó afuera

Cobrar la nota con Mercado Pago o con varios medios a la vez, y hacerla sin internet.
