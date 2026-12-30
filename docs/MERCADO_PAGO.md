# Mercado Pago en Ventas

SISTEMA-136 (10/12/2026). Cobro en el mostrador con un **QR por el importe exacto**: el
cliente escanea, se acredita y la venta se registra sola. Cada farmacia cobra en **su
propia cuenta**. Point (posnet), catálogo online, preventa y cobros de cuenta corriente
quedan para después, sobre esta misma base.

## Cómo se usa

1. **Plataforma**: se habilita por farmacia en Módulos → Mercado Pago.
   Si el servidor no tiene cargada la aplicación (`MP_APP_ID` y las demás), no deja
   habilitarlo y dice por qué: antes la empresa veía una pantalla que no andaba.
2. **Organización → Medios de cobro → Mercado Pago**: una guía de tres pasos, como la de ARCA. Cada
   farmacia lo hace sola: «Conectar con Mercado Pago» (lo hace
   quien administra la farmacia, con su cuenta) y «Activar cobro con QR» en cada
   sucursal. Mercado Pago exige la ubicación: provincia y ciudad salen de **su** lista (en
   Capital, el barrio) y el punto se marca en el mapa.
   **«Estoy en el local»** toma la ubicación del navegador y completa provincia, ciudad,
   calle y número: queda sólo «Activar cobro con QR» (SISTEMA-218). Tocar el mapa hace lo
   mismo, sin pisar una calle y un número ya escritos.
3. **Ventas → Cobrar venta → Mercado Pago** (tecla 5) → «Confirmar y mostrar QR».

## Reglas

- **Primero se ensaya la venta** (`SalesService.ensayar`): se hace completa y se deshace.
  Si el precio, el stock, la caja, el crédito o la factura no dan, se avisa antes de
  cobrar.
- **Una venta sólo queda pagada con Mercado Pago si tiene su cobro acreditado**, de la
  misma farmacia, sucursal y operación, por el mismo importe y sin usar (`usarCobro`,
  dentro de la transacción de la venta). El medio no se puede cargar a mano.
- **Pago mixto**: un solo cobro con QR por venta. El QR sale al confirmar, con los demás
  medios ya cargados.
- **Comprobante**: al elegir Mercado Pago se marca **Factura** sola, aunque la sucursal haya elegido empezar con comprobante interno; quien cobra la puede
  cambiar y vale para esa venta. Con los demás medios no cambia, y sin facturación
  configurada sigue el comprobante interno. Primero se cobra y después va a ARCA.
- **Una sola ventana** (SISTEMA-218): el QR y los datos de la factura ocupan el lugar de
  «Cobrar venta», no se abren encima. Al cancelar vuelve como estaba.
- **Desde $15** (`MINIMO_QR_MINOR`): Mercado Pago no acepta menos en un QR. Se avisa antes
  de pedirlo, en la web y en la API. Los rechazos de Mercado Pago, que llegan en inglés, se
  muestran en palabras (`rechazoEnPalabras`); el texto original queda en el registro.
- El QR dura 5 minutos. Cancelarlo lo anula en Mercado Pago; si el cliente pagó en ese
  instante, gana el pago y la venta sigue.
- **Nunca se pierde un pago**: si la PC se cierra o la venta no se puede registrar, queda en
  «Cobros de Mercado Pago sin venta» (aviso en Ventas y en la campanita) para registrar
  la venta o devolver la plata.
- **Al anular** hay que decidir si la plata vuelve por Mercado Pago (viene marcado) o se
  devolvió de otra forma; la API lo exige y queda en la auditoría. En la **nota de
  crédito** es una forma más de devolver, hasta lo que queda de ese cobro.
- **Sin internet** no se puede cobrar con Mercado Pago y esas ventas nunca van a la
  bandeja sin conexión.
- En caja tiene su propio total y no entra al efectivo esperado. Sin caja abierta queda en
  Cobros pendientes, como la tarjeta.
- Como soporte no se puede cambiar la cuenta ni devolver plata.
- No se puede cambiar ni desconectar la cuenta con cobros sin venta o devoluciones
  pendientes. Un cobro sólo se devuelve desde la cuenta que lo cobró.

## Cómo está hecho

Módulo `apps/api/src/mercado-pago/`, con el patrón de `ESCALABILIDAD.md`,
«Integraciones externas»: guardar, confirmar, llamar con la transacción cerrada y
guardar la respuesta. Usa `fetch`, sin SDK.

| Archivo                   | Qué hace                                                      |
| ------------------------- | ------------------------------------------------------------- |
| `mercado-pago-cliente.ts` | Únicas llamadas a Mercado Pago (Orders API, OAuth, locales)   |
| `conexion.service.ts`     | Cuenta de la farmacia, sucursales y renovación del permiso    |
| `cobros.service.ts`       | Pedir, consultar, cancelar y conciliar cobros                 |
| `cobro-en-venta.ts`       | Enlace con la venta y alta de devoluciones, en su transacción |
| `devoluciones.service.ts` | Pide la devolución y la reintenta                             |
| `tareas.service.ts`       | Tarea del worker, cada minuto (`MERCADO_PAGO_WORKER=off`)     |

- **Estados del cobro**: `CREANDO` (se pidió y no llegó la respuesta: se repite el mismo
  pedido), `PENDIENTE`, `PAGADO`, `CANCELADO`, `VENCIDO`, `RECHAZADO`, `DEVUELTO`. Un índice
  único parcial impide dos cobros vivos de la misma venta.
- **Idempotencia**: el id del cobro y el de la devolución son la clave
  (`X-Idempotency-Key`). Antes de repetir una devolución se mira si ya está hecha.
- **Avisos** (`POST /api/v1/mercado-pago/avisos`): se valida la firma y aun así el cuerpo no
  se cree; sólo dice qué orden consultar. Repetir un aviso no cambia nada, por eso no se
  controla su antigüedad. La pantalla consulta cada 2,5 s y el worker cada minuto:
  funciona aunque los avisos no lleguen.
- **Permiso (OAuth con PKCE)**: Mercado Pago vuelve a la web, `/mercado-pago/vuelta`, que
  saca el código de la dirección y lo manda con la sesión del dueño. Sirve una vez, 15
  minutos, sólo para la persona y la farmacia que empezaron. Dura 180 días; el worker lo
  renueva 30 días antes. Si Mercado Pago lo rechaza, se pide volver a conectar.
- **Tokens** cifrados con `CredentialVault` (la clave de las credenciales fiscales). Nunca
  van a la web, a los logs ni a la auditoría.

## Catálogo online (SISTEMA-179)

La misma cuenta cobra también las compras del catálogo online, con su propio interruptor
«Habilitar en el catálogo» (no hace falta ninguna caja QR) y «Probar conexión» (sin
cargos). La clave pública del vendedor llega con el permiso y con cada renovación. Los
cobros online van en `CatalogPayment`, aparte de los QR (`MercadoPagoCobro`): no se
mezclan ni se confunden con cobros sin venta. Detalle en `PAGOS_ONLINE.md`.

## Variables del servidor

| Variable            | Qué es                                                        |
| ------------------- | ------------------------------------------------------------- |
| `MP_APP_ID`         | Número de la aplicación de Farmatec en Mercado Pago           |
| `MP_CLIENT_SECRET`  | Su clave secreta                                              |
| `MP_REDIRECT_URI`   | `https://<la web>/mercado-pago/vuelta`, igual que en el panel |
| `MP_WEBHOOK_SECRET` | Clave de firma de los avisos                                  |

Van en `/etc/gestion-api/environment` y `/etc/gestion-preprod/environment`. **La
misma aplicación sirve para test y producción** (comprobado el 28/12/2026): en el panel se
cargan las dos direcciones de vuelta, la de test y
`https://farmatec.cosmostec.com.ar/mercado-pago/vuelta`. En el
panel: PKCE activado, avisos del evento «Order» a
`https://<la web>/api/v1/mercado-pago/avisos`.

## Probar en la PC

Sin HTTPS no se puede dar el permiso ni recibir avisos. Con el **Access Token de prueba**
de la aplicación en `.cache/docker-local/mercado-pago.env`
(`MP_PRUEBA_ACCESS_TOKEN=…`, fuera de git), desde Ubuntu:

```bash
docker compose -f deploy/docker/compose.local.yaml exec api-1 \
  node /app/entrada/mercado-pago-prueba.cli.js <email-del-usuario>
```

Conecta su farmacia con la cuenta de prueba y rechaza cuentas reales. Se paga con la app
de Mercado Pago del celular, con el usuario **Comprador** de prueba.

Para probar el botón «Conectar»: Mercado Pago no acepta `localhost` como dirección de vuelta.
Con `MP_REDIRECT_URI=https://farmatec.example.com/mercado-pago/vuelta` (no existe, a
propósito), cargada igual en el panel, al autorizar el navegador muestra que no encuentra
el sitio: en esa misma pestaña se cambia `https://farmatec.example.com` por
`http://localhost:5173` y sigue. El código dura 10 minutos.

## Comprobado contra Mercado Pago (10/12/2026)

- Una caja admite varios QR abiertos a la vez: alcanza una por sucursal.
- Una orden pagada es `processed` / `accredited`.
- Devolución parcial: `{"transactions":[{"id":"PAY…","amount":"50.00"}]}`. De más, 400
  `refund_amount_exceeds`; repetida con la misma clave, la misma respuesta.
- Cancelar algo que no está abierto, 409.

- «Conectar» (OAuth con PKCE), la vuelta y la renovación del permiso funcionan. Con
  `auth.mercadopago.com.ar` no pregunta el país.
- **No se mezclan cuentas reales y de prueba**: un vendedor de prueba conectado a una
  aplicación de una cuenta real recibe el permiso, pero pedir un QR da 400
  `merchant_order_creation_error`; con `test_token` da 401 porque Orders no acepta
  credenciales `TEST-`. Para probar todo junto, la aplicación también tiene que ser de una
  cuenta de prueba, o las dos reales.
- Con una cuenta **real** conectada por el botón y una aplicación real, el QR se genera bien.

## Comprobado con cuentas reales (22/12/2026, SISTEMA-182)

- Cuenta real conectada con el botón (app real, credenciales de producción) y un cobro
  con tarjeta de $1 aprobado de punta a punta (Mastercard prepaga, 1 pago). La farmacia
  rechazó el pedido y la devolución salió sola en un segundo.
- **Una persona no se puede pagar a sí misma**: con la tarjeta, el DNI y el correo del
  dueño de la cuenta conectada, Mercado Pago responde `required_call_for_authorize`
  siempre. Para probar hace falta la tarjeta de otra persona.
- Con débito o prepaga, mandar `installments` (aunque sea 1) hace que rechace la orden
  entera (400 `unsupported_properties`): sólo va con crédito.
- Un rechazo del banco llega como 402 con `errors[].details` («PAY…: rejected_by_issuer»):
  el cliente ve el motivo traducido (`motivoParaElCliente`) y el detalle queda en el
  registro de la API.

## La dirección del local (SISTEMA-218)

`GET organizations/:org/mercado-pago/direccion?latitud=&longitud=` pasa un punto a una
dirección con OpenStreetMap, con el mismo buscador del catálogo (`DireccionesModule`: una
sola cola, un pedido por segundo). La provincia sale del código ISO y la ciudad tiene que
estar en la lista de Mercado Pago: si no está, queda para elegir.

- Si la calle es la que tiene cargada la sucursal, vale su número y no el del mapa, que
  puede ser el del vecino.
- Si el mapa no tiene la altura, va `S/N` y se puede corregir.
- Una PC sin GPS ni wifi da la ubicación de su proveedor de internet: con más de 100 m de
  error se completa igual y se avisa que la revisen.

## Sin verificar

- Que Mercado Pago acepte `S/N` como número al activar una sucursal.
- La firma de los avisos contra el Mercado Pago real: necesita HTTPS, se prueba en test.
- Un pago con la app de un banco (interoperable) y con tarjeta de crédito.
