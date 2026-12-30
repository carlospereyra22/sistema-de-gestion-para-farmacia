# Pagos online del catálogo: tarjetas, billeteras, cuotas y convenios

SISTEMA-179, etapa 2 (21/12/2026). Este documento sigue a «Formas de pago configurables» de
`CATALOGO_ONLINE.md`, donde están el efectivo y la transferencia. Acá están los cobros
online: tarjeta de crédito o débito dentro del catálogo, la billetera de Mercado Pago,
cuotas, convenios con bancos y billeteras. Desde SISTEMA-225 (28/12/2026) también MODO, y
la cuenta de Payway se puede conectar aunque todavía no cobra. Más abajo está qué queda
pendiente para Payway, Naranja X, Getnet y Nave.

## Qué ve cada uno

**Cliente.** En el carrito elige «Tarjeta de crédito o débito», «Mercado Pago» o «MODO y
Apps Bancarias» (sólo las que el local ofrece). Al confirmar va a su pedido y paga ahí:

- **Tarjeta.** Carga los datos en el formulario seguro de Mercado Pago (Card Payment
  Brick). El formulario muestra los planes de cuotas con el valor de cada cuota, el total,
  el CFT y la TEA. El número y el código de la tarjeta nunca pasan por el catálogo ni por
  la API: la API recibe sólo un token.
- **Validación del banco (3DS).** Si el banco la pide, se muestra dentro del catálogo.
  Terminarla no da el pedido por pagado: después se consulta el estado real.
- **Mercado Pago.** Paga con su cuenta en la página de Mercado Pago y vuelve al pedido.
  Volver no lo da por pagado: se confirma por consulta o por aviso.
- **MODO.** Toca «Ir a pagar» y se abre la página de MODO: en la computadora muestra un QR
  para escanear con la app de MODO o la del banco; en el celular se elige la app. Paga en
  un pago y vuelve al pedido, que se actualiza solo. Cada pago vence a los 10 minutos y se
  puede volver a intentar mientras el pedido siga vigente.
- **Importe.** Junto al botón ve cuánto va a pagar: el total menos sus puntos y, si
  corresponde, un descuento inmediato. Un reintegro del banco se muestra aparte y no baja
  lo que paga.
- **Algo bajo receta o sin stock.** El pedido se envía sin cobrar y el cliente paga desde
  Mis pedidos cuando el local lo confirma.
- **Rechazos.** Si la tarjeta es rechazada, prueba con otra o elige otro medio sin perder
  el pedido.

**Gestión.**

- **Organización → Medios de cobro.** Un solo lugar para conectar las cuentas de la empresa,
  con una pestaña por cuenta (pedido del usuario, 28/12/2026); con Mercado Pago solo, va
  directo. Cada una conserva su dirección (`seccion=mercadopago|modo|payway`).
- **Mercado Pago.**
  - «Habilitar en el catálogo», aparte de las cajas QR: no hace falta ninguna caja para
    cobrar online.
  - «Probar conexión»: consulta la cuenta sin hacer ningún cargo.
- **MODO y Payway** (cada una si la plataforma la habilitó).
  Se cargan las claves que da el proveedor, se prueban sin cobrar y se prende «Cobrar en la
  tienda online». Payway por ahora sólo se conecta y se prueba.
- **Catálogo online → Formas de pago.**
  - Los medios en grupos: tarjetas y billeteras, y otros medios.
  - El estado del procesador (verificado, pendiente o deshabilitado) y la acción que falta.
  - Cuotas y financiación, y convenios y beneficios.
- **Pedidos.**
  - El cobro tiene una etiqueta aparte del estado del pedido: «Pendiente de pago»,
    «Pagado online · Visa crédito, 3 cuotas sin interés», «Requiere revisión» o «Devuelto».
  - Un pedido que espera el pago no se confirma ni se entrega.
  - Rechazar uno pagado avisa cuánto se devuelve.

## Reglas (la API es la autoridad)

1. **Disponibilidad.** MODO necesita lo mismo con su propia cuenta: habilitado por la
   plataforma, claves aceptadas y del entorno del servidor, «Cobrar en la tienda online» y
   el interruptor «MODO» en Formas de pago. Tarjeta y billetera necesitan:
   - el módulo Mercado Pago habilitado por la plataforma;
   - la cuenta conectada y activa, con clave pública (la tarjeta);
   - «Habilitar en el catálogo» prendido;
   - el interruptor de la forma en Formas de pago.

   La API vuelve a controlar todo esto al crear el pedido y al cobrar, aunque el navegador
   pida un medio oculto.

2. **Cuándo se cobra.** Al enviar el pedido (`paymentStatus = ESPERANDO_PAGO`, 30 minutos
   para pagar). Si tiene algo bajo receta o sin stock confirmado, primero lo confirma el
   local (`ESPERANDO_CONFIRMACION`); después hay 48 horas para pagar. Vencido el plazo sin
   pagar, el worker cancela el pedido (`VENCIDO`) y los puntos y las ofertas con tope dejan
   de estar apartados.
3. **Intento de cobro (`CatalogPayment`).**
   - Se guarda antes de llamar al proveedor; su id es la clave de idempotencia y la
     referencia externa.
   - Un índice único deja un solo intento vivo por pedido (`CREANDO`, `PENDIENTE`,
     `VALIDANDO`, `PAGADO` o `REVISAR`).
   - Sin respuesta, queda `CREANDO`: se consulta por la referencia
     (`/v1/payments/search`) y un reintento con otra tarjeta usa la misma clave. Nunca se
     abre otro cobro con uno incierto.
   - Ninguna llamada al proveedor se hace con una transacción de la base abierta.
4. **Pagado.**
   - Sólo con lo que informa Mercado Pago por consulta o aviso firmado, verificando
     referencia, importe pedido, moneda y cuenta receptora. Con MODO, sólo por consulta con
     la cuenta de la empresa (ver «MODO»).
   - Un pago que no coincide, que el proveedor no termina en 24 h o con contracargo queda
     `REVISAR` y el pedido no avanza.
   - **Resolver revisión** (SISTEMA-182, 22/12/2026): `REVISAR` no sale solo. En el detalle
     del pedido (Catálogo online → Pedidos, permiso `SALE_MANAGE`) la farmacia ve lo
     guardado y lo que dice hoy Mercado Pago, lo compara con su cuenta y elige **Se cobró**
     (pasa a pagado por el mismo camino que un pago normal: si el pedido ya no sigue, se
     devuelve solo) o **No se cobró** (el cobro se cierra y un pedido que sigue vuelve a
     esperar el pago; si no se paga a tiempo, el worker lo cancela). Auditoría
     `COBRO_ONLINE_REVISADO`. Rutas `GET|POST …/catalogo-online/pedidos/:id/revision`.
   - Una billetera que se acredita tarde se acredita igual. Si el pedido ya tenía otro
     pago, se devuelve.
5. **Importe.**
   - Se cobra el total del pedido menos los puntos (la misma cuenta que la venta al
     entregar) y menos un descuento inmediato confirmado.
   - El cliente manda el importe que vio (`importeEsperadoMinor`). Si cambió, la API
     responde 409 `IMPORTE_CAMBIO` y no cobra.
   - Ningún campo del navegador fija un precio, una tasa ni un descuento.
6. **Cuotas.**
   - Al proveedor se le manda el precio de contado y la cantidad de cuotas; el interés lo
     suma el emisor (comprobado: `total_paid_amount` trae lo que pagó el cliente).
   - Se guardan las dos cosas: `amountMinor` (lo que entra a la cuenta) y `paidTotalMinor`
     (lo que pagó el cliente).
   - Un plan sin interés de la farmacia: el cliente paga el precio de contado y el costo se
     ve en la liquidación, no se descuenta del pedido.
   - Una compra en cuotas es un solo pago: no hay cobros mensuales ni deuda en cuenta
     corriente.
7. **Venta al entregar.**
   - `ventaDelPedido` vende al precio pagado: no aplica el «si la lista bajó, el de hoy».
   - El descuento del convenio se reparte entre los renglones que participaron.
   - El pago se enlaza al intento con `usarPagoOnline`, en la misma transacción que la
     venta y con las mismas garantías que el QR (misma farmacia, mismo importe, sin usar,
     `FOR UPDATE`).
   - En caja entra como Mercado Pago. Lo cobrado con MODO entra como **Tarjeta** («Tarjetas
     a acreditar» en Tesorería), porque la plata llega con la liquidación del procesador.
     El detalle de la venta dice «MODO, Visa crédito» y en qué cuenta.
   - Si el total ya no coincide con lo cobrado (por ejemplo, cambió el saldo de puntos),
     no se vende distinto en silencio: la gestión avisa y el pedido se puede rechazar con
     devolución.
8. **Devoluciones (`CatalogPaymentRefund`).**
   - Se anotan en la misma transacción que el rechazo, la cancelación, la anulación o la
     nota de crédito, y se piden después.
   - El worker las reintenta: 1, 2, 4… hasta 60 minutos.
   - Anular una venta o hacer una nota de crédito pregunta si la plata vuelve por quien la
     cobró (Mercado Pago o MODO) o de otra forma. No se puede elegir uno que no cobró.
   - Siempre salen de la cuenta que cobró. Si la empresa cambió de cuenta, quedan
     rechazadas con el motivo.
   - Mientras haya cobros online en curso, pagados sin entregar, para revisar o
     devoluciones pendientes, no se puede cambiar ni desconectar la cuenta. El diálogo
     de Desconectar lista cada pedido con qué hacer y hasta cuándo (un cobro en curso
     se cierra solo al vencer, como mucho 45 minutos) y «Ver pedido» lo abre
     (`GET …/mercado-pago/pendientes-de-cuenta`, `?pagina=catalogo&pedido=<id>`).
9. **Aislamiento.** El pedido se resuelve por slug, sesión del portal y dueño. La gestión,
   por organización, sucursales del usuario y permiso. Un aviso de otra cuenta no acredita
   nada: el aviso sólo dice qué consultar.

## Cuotas y financiación

| Opción                               | Dónde se activa                                                                | Quién paga                     | Qué manda la API |
| ------------------------------------ | ------------------------------------------------------------------------------ | ------------------------------ | ---------------- |
| Un pago                              | Siempre (crédito y débito)                                                     | —                              | Contado, 1 cuota |
| Cuotas con interés para el comprador | Las cotiza Mercado Pago para la tarjeta y el importe                           | El comprador, al emisor        | Contado + cuotas |
| Cuotas sin interés de la farmacia    | Cuenta de Mercado Pago → Tu negocio → Costos y cuotas (no por API)             | La farmacia, en la liquidación | Contado + cuotas |
| Cuotas sin interés por convenio      | Las aplica el procesador; en Farmatec se cargan como convenio para informarlas | Según el acuerdo               | Contado + cuotas |

- **Desde Farmatec se controla:**
  - crédito, débito o los dos;
  - el tope de cuotas (`minInstallments`/`maxInstallments` del Brick: sólo limita
    cantidades, no vuelve gratis un plan).
- **«Verificar configuración».** Consulta
  `/v1/payment_methods/installments` con el token del vendedor para Visa, Mastercard,
  Amex, Naranja y Cabal sobre $100.000 y guarda qué planes salen sin interés (tasa 0) y el
  CFT/TEA de los demás, con la fecha.
  - Nada se muestra como «Activo» por guardar una preferencia en Farmatec.
  - La tabla muestra sólo lo que el formulario va a ofrecer con lo elegido en pantalla
    (crédito prendido y dentro del tope), aunque no esté guardado, con un aviso de
    cuántos planes activos deja afuera el tope (SISTEMA-182, `planesQueSeOfrecen`).
  - El costo para el local se muestra «pendiente de confirmar»: no hay consulta oficial
    previa al cobro.
- **Ejemplos comprobados con el simulador** (`catalogo-cobros-online.integration.spec.ts`):
  - **6 cuotas con interés:** la API recibe $120.000 y el plan, y el cliente paga
    $138.000.
  - **3 cuotas sin interés:** el cliente paga $120.000.

  Contra la cuenta de prueba real: 6 cuotas sobre $1.200 → `total_paid_amount` 1585,68.

- **Conciliación (pendiente, etapa I):** en el reporte de dinero en cuenta,
  `FEE_AMOUNT` ya incluye `FINANCING_FEE_AMOUNT`; no se resta dos veces.
  - Ejemplo: venta de $120.000 con comisión total de $12.000, de la que $9.600 es
    financiación → neto $108.000.
  - Hoy se guarda por cobro lo que entra (`amountMinor`) y lo que pagó el cliente.
  - La importación de liquidaciones y el tarifario no están hechos.

## Convenios y beneficios

- Los contrata cada empresa. En Farmatec se cargan como **Declarado por el comercio**
  (`PaymentBenefit`): ningún proveedor tiene hoy una API de convenios.
- Se guardan:
  - entidad, tipo (descuento inmediato, reintegro o cuotas sin interés) y canal (tarjeta,
    MODO o billetera);
  - marca, emisor y tipo de tarjeta;
  - porcentaje, tope por compra, compra mínima y cuotas;
  - días y vigencia (fecha de Argentina);
  - sucursales, categorías y productos excluidos;
  - qué tiene que activar el cliente, si se acumula, prioridad, términos y referencia.
- Arrancan en **borrador**. Para activarlos, alguien confirma que el acuerdo está vigente:
  queda quién y cuándo, en la auditoría. Editar vuelve a borrador. Vencido sale de la
  fecha.
- **En el catálogo:**
  - Con `onBinChange` del Brick, el SDK oficial (`getPaymentMethods`) da marca, tipo y
    emisor en el navegador. El BIN no viaja a la API ni se guarda.
  - La API evalúa y devuelve lo `CONFIRMADO`, lo `POSIBLE` (falta un dato o algo que sólo
    sabe el banco) y lo que no aplica con el motivo.
  - Una respuesta tardía de una tarjeta anterior se descarta, y al borrar la tarjeta el
    aviso desaparece enseguida.
- **Reintegro:** sólo se informa, con el tope; nunca baja lo que se cobra.
- **Descuento inmediato:** baja el cobro sólo si está confirmado con datos que garantiza el
  proveedor (marca y tipo, que Mercado Pago controla contra el token) y **no exige un banco
  emisor**. Uno que exige emisor se informa y se cobra el total.
  - Ejemplo comprobado: 10 % con Visa sobre $120.000 → un único cobro de $108.000, y la
    venta suma lo mismo.
- **MODO exclusivo:** con tarjeta directa se avisa «Para acceder a este beneficio, elegí
  MODO» y no se aplica.
- Los pedidos guardan la foto del convenio aplicado (`CatalogPayment.benefit`): editarlo
  después no cambia pedidos viejos.

## Matriz por proveedor

| Proveedor            | Estado                             | Validar cuenta                              | Consultar convenios | Detectar la tarjeta en vivo               | Verificación final                                 |
| -------------------- | ---------------------------------- | ------------------------------------------- | ------------------- | ----------------------------------------- | -------------------------------------------------- |
| Mercado Pago         | **Hecho** (tarjeta y billetera)    | OAuth + `GET /users/me` («Probar conexión») | No hay API: manual  | `onBinChange` + `getPaymentMethods` (SDK) | Orden/pago consultado: referencia, importe, cuenta |
| Payway Ventas Online | Se conecta; todavía no cobra       | Consulta sin cargo con la clave privada     | No documentada      | Sin probar                                | Sin probar                                         |
| MODO                 | **Hecho**; falta probar con cuenta | Permiso + un pago de prueba que nadie paga  | No documentada      | No: la tarjeta se elige en la app         | Pago consultado: id propio e importe               |
| Naranja X            | Como tarjeta en Mercado Pago       | La de Mercado Pago                          | No hay API: manual  | Sí, como marca `naranja` (`credit_card`)  | La de Mercado Pago                                 |
| Getnet / Nave        | Extensión futura                   | —                                           | —                   | —                                         | —                                                  |

- **Qué es manual:**
  - los convenios (declarados por el comercio);
  - activar cuotas sin interés en el panel del procesador;
  - el costo de financiación antes de la liquidación.
- **Qué sólo se sabe dentro de la billetera o después del pago:**
  - en la billetera de Mercado Pago y en MODO, el instrumento y las cuotas;
  - el costo efectivo y el neto (en la liquidación).
- **Naranja X / Plan Z:** Mercado Pago la acepta como tarjeta de crédito con sus planes
  (comprobado: 1, 3 y 6 cuotas en la cuenta de prueba). Plan Z no aparece en Checkout API;
  no se ofrece ni se simula.

### Extensión a otros proveedores

`apps/api/src/cobros-online/proveedor.ts` define la interfaz por capacidades:

- `estado` y `configPublica`;
- `cobrarTarjeta` e `iniciarEnPagina` (la billetera y MODO, que se pagan en su página);
- `consultar` y `devolver`;
- `verificarCuotas`.

Un proveedor nuevo es otro adaptador registrado en `CobrosOnlineService`. Sus credenciales
privadas van en `CredentialVault` con contexto `<proveedor>:v1:<entorno>:<finalidad>:<org>`
y se suman a `scripts/docker-local-recifrar.cjs`. No hay adaptadores de mentira: un
proveedor sin credenciales no aparece.

### Cuentas propias de cada empresa (`CobroConexion`, SISTEMA-225)

- Una fila por empresa y proveedor: entorno, cuenta, claves cifradas, estado y si cobra en
  la tienda. Las claves nunca vuelven a la pantalla, a la auditoría ni a los registros.
- La habilita la plataforma, cada una por separado (`Organization.modoEnabled` y
  `paywayEnabled`). La conecta quien tenga «Conectar medios de cobro»
  (`MERCADO_PAGO_MANAGE`).
- **Entorno.** Lo decide el servidor: con `COBROS_ONLINE_REALES=on` acepta cuentas reales
  (sólo producción); sin ella, sólo de prueba.
- Con cobros o devoluciones pendientes no se cambia de cuenta ni se desconecta.
- Rutas: `…/cobros-online/:proveedor` (ver, guardar, `probar`, `tienda`, `pendientes` y
  `desconectar`).

### MODO

- **Qué pide a la empresa:** estar dada de alta en un procesador (Payway, Fiserv o Getnet)
  y completar el formulario «MODO en tu tienda online». MODO manda por correo usuario,
  contraseña y código de procesador, en unas 48 horas hábiles.
- **Cobro.** Un pago (`1CSI`); las cuotas quedan para después. MODO ya no permite mostrar
  su QR dentro de otra página: el cliente sale a la de MODO y vuelve.
- **Permiso.** Dura 7 días y MODO limita cuántos se piden (10 cada 10 minutos), así que se
  guarda cifrado y se renueva solo.
- **Cómo se sabe que se pagó.** Se le pregunta a MODO al volver el cliente, cada 6 segundos
  con el pedido abierto, cada minuto en el worker y cuando avisa
  (`POST /catalogo/avisos/modo`). El aviso va firmado y aun así sólo dice qué pago mirar.
- **Pago tardío.** Un pago vencido se vuelve a mirar cada 10 minutos durante 2 horas: si
  aparece pagado, el pedido lo toma o la plata vuelve sola.
- **Devoluciones.** El pedido de MODO no tiene clave para repetirlo sin riesgo: antes de
  reintentar uno sin respuesta se compara con lo que MODO ya devolvió. Según el procesador,
  una parcial puede tener que esperar al día siguiente o no poder hacerse.
- **Topes del procesador.** El mínimo por pago depende de cada uno ($30 o $400 según la
  documentación de MODO). Si lo rechaza, el cliente puede elegir otra forma de pago.
- **Falta probar** con una cuenta de prueba real de MODO: hoy está probado con respuestas
  simuladas (`cobros-online-modo.integration.spec.ts`). No habilitarlo a ninguna empresa
  hasta haber cobrado y devuelto con esa cuenta.

### Payway

- Hoy se conecta (Site ID, clave pública y clave privada) y se prueba, pero la tienda no
  cobra con ella: `COBRA_EN_LA_TIENDA.PAYWAY` está en `false`.
- Antes de programar el cobro hay que confirmar con las claves de prueba cómo se sabe qué
  pedido se pagó con su link, cuánto dura y si se puede pagar dos veces.
- La clave privada vive sólo en el servidor.

### Naranja X

No tiene documentación pública para integrarse. Se acepta como tarjeta, dentro de Mercado
Pago, MODO o Payway.

### Mostrador

MODO, Payway y Naranja X en Ventas van por la terminal de Payway, en otra tarea. Hoy el
mostrador cobra con QR sólo por Mercado Pago (ver `MERCADO_PAGO.md`).

## Qué hace Farmatec y qué hace cada empresa

**Farmatec:**

- tiene la aplicación de Mercado Pago (OAuth) con `MP_APP_ID`, `MP_CLIENT_SECRET` y
  `MP_REDIRECT_URI`;
- tiene la URL de avisos con `MP_WEBHOOK_SECRET`;
- opcionalmente, `MP_AVISOS_URL` para los avisos de la billetera;
- tiene `CATALOGO_ORIGIN` (la vuelta de la billetera);
- habilita a la empresa Mercado Pago, MODO o Payway, cada uno por separado;
- para MODO y Payway no necesita cuenta propia: sólo claves de prueba para desarrollar.

**Cada empresa:**

1. Conecta su cuenta en Organización → Medios de cobro. La clave pública llega con el permiso;
   una conexión de antes la completa en la próxima renovación o con «Volver a conectar».
2. Prende «Habilitar en el catálogo».
3. En Catálogo online → Formas de pago, prende Tarjeta y/o Mercado Pago y elige las
   tarjetas y el tope de cuotas.
4. Si quiere cuotas sin interés, las activa en su cuenta de Mercado Pago y toca
   «Verificar configuración».
5. Carga sus convenios y los activa.

Para MODO: pide sus claves a MODO, las carga en Organización → Medios de cobro → MODO, prende «Cobrar en la
tienda online» y después «MODO» en Formas de pago.

## Variables

No hay variables nuevas obligatorias.

- El worker de cobros online usa la misma llave que Mercado Pago (`MERCADO_PAGO_WORKER=off`
  la apaga en las copias de la API).
- `COBROS_ONLINE_REALES=on` (sólo producción, en la API y en el worker): acepta cuentas
  reales de MODO y de Payway. Sin ella, sólo de prueba. La sonda de los ambientes lo
  controla (`modo-y-payway`).
- `MP_AVISOS_URL` (opcional) va en la preferencia de la billetera.
- `MP_PRUEBA_PUBLIC_KEY` (sólo PC) da la clave pública de la cuenta de prueba al comando
  `mercado-pago-prueba`: `/users/me` no la devuelve.

## Probado, simulado y pendiente

- **Contra Mercado Pago real con la cuenta de prueba (20/12/2026):**
  - **Órdenes online:**
    - aprobada;
    - rechazada (HTTP 402 con la orden: el cliente la toma como respuesta);
    - 3DS (`action_required`/`pending_challenge` con `transaction_security.url`);
    - 6 cuotas con interés.
  - **Devolución en cuotas:** parcial sobre el contado; una segunda inmediata da 409
    `post_processing_operation_pending`, que se reintenta.
  - **Consultas y billetera:**
    - búsqueda de pagos por referencia;
    - consulta de cuotas con CFT/TEA;
    - preferencia de billetera.
- **Simulado (tests automáticos):** todo el flujo en
  `apps/api/test/catalogo-cobros-online.integration.spec.ts`, que cubre:
  - disponibilidad;
  - cuotas con y sin interés;
  - rechazo y reintento;
  - respuesta perdida;
  - 3DS;
  - rechazo con devolución;
  - pago tardío de un pedido cancelado;
  - receta;
  - vencimiento;
  - datos manipulados;
  - otra organización;
  - descuento inmediato y reintegro;
  - billetera;
  - pago de otra cuenta;
  - cambio de cuenta bloqueado;
  - verificar cuotas.
- **Sin verificar en navegador:**
  - el Brick con la clave pública de la cuenta de prueba (hace falta cargarla en
    `MP_PRUEBA_PUBLIC_KEY`);
  - el iframe 3DS;
  - la vuelta de la billetera.

  Los avisos y la vuelta de la billetera necesitan HTTPS: se prueban en preproducción.

- **Pendiente de credenciales o de otra etapa:**
  - Payway, MODO, Getnet y Nave;
  - Plan Z;
  - importar el reporte de dinero en cuenta (la conciliación automática por pago ya
    está: ver «Liquidaciones» y FINANZAS.md).

## Liquidaciones, tarifario y contabilidad

Cada cobro acreditado (catálogo y QR) se consulta en Mercado Pago y queda en
`MercadoPagoLiquidacion`: lo cobrado, la comisión, el costo de las cuotas sin interés
que asume el local, las retenciones, el neto y cuándo se libera. Se ve en **Finanzas →
Tesorería → Mercado Pago**, pasa a la cuenta Mercado Pago de Tesorería y genera el
asiento «Liquidación de Mercado Pago» (cuenta nueva 5.5.02 «Costo de cuotas sin
interés»). El tarifario sale de los cobros reales de los últimos 90 días. Detalle de los
campos, qué está documentado por Mercado Pago y qué se comprobó: FINANZAS.md, «Mercado
Pago».

Ejemplo (pago real de prueba): $165.600 en 6 cuotas con interés del comprador. El
comprador pagó $218.823,84; `financing_fee` $53.223,84 lo paga el comprador (no es costo
del local); `mercadopago_fee` $6.789,60 (4,10 %) lo paga el local; neto $158.810,40;
retenciones $0; se libera el 07/01/2027.

## Reservas, visibilidad y detalle del pago

- **El local ve el pedido cuando está pagado.** Un pedido con tarjeta o Mercado Pago
  que espera el pago no aparece en Pedidos ni en los avisos de la gestión.
- **Reserva de stock.** Lo pagado online aparta sus unidades hasta que se entrega: el
  catálogo resta lo apartado de lo disponible (sólo esas unidades, no el producto
  entero) y, sin «pedir sin stock», se controla antes de cobrar con la sucursal
  bloqueada. El stock se descuenta recién al entregar.
- **Mostrador.** Ventas avisa si lo que se va a vender está apartado por pedidos del
  catálogo y deja vender marcando «Igual las vendo».
- **Historial de ventas.** El pago muestra el detalle («Tarjeta Visa crédito, 6 cuotas»)
  y la cuenta de Mercado Pago que cobró; en caja sigue contando como Mercado Pago.

## Probar en la PC

> Con una cuenta **real** conectada (22/12/2026): el dueño no puede pagarse a sí mismo
> (`required_call_for_authorize`). Se prueba con la tarjeta, el DNI y el correo de otra
> persona; después se cancela el pedido y la devolución sale sola. Ver
> `MERCADO_PAGO.md`, «Comprobado con cuentas reales».

Cuenta de prueba conectada con `mercado-pago-prueba.cli.js` y `MP_PRUEBA_PUBLIC_KEY` en
`.cache/docker-local/mercado-pago.env` (la Public Key «de producción» de la aplicación del
vendedor de prueba: se entra a Developers con ese usuario). Tarjeta Visa
`4509 9535 6623 3704`, vencimiento `11/30`, código `123`, DNI `12345678`. El resultado lo
decide el **nombre del titular**:

| Titular     | Resultado                                                       |
| ----------- | --------------------------------------------------------------- |
| `APRO`      | Aprobado si no pide validación; con validación del banco, falla |
| `OTHE`      | Rechazado                                                       |
| `CONT`      | Pendiente                                                       |
| `APRO-CHOK` | Pide validación del banco y, al tocar Confirmar, se aprueba     |
| `OTHE-CHNO` | Pide validación del banco y queda rechazado                     |
| `APRO-AUTH` | Aprobado sin validación visible                                 |

En la validación del banco de prueba el código es de muestra: se toca «Confirmar» sin
escribir nada. Comprobado el 21/12/2026: con `APRO` y validación, la orden queda `failed`
con `3ds_challenge_failed`.

## Cómo revertir

- **Apagar el cobro online:**
  - en cada empresa, «Habilitar en el catálogo» apagado (o las formas Tarjeta y Mercado
    Pago);
  - o, para todas, `COBRO_ONLINE_LISTO` en `false` (`catalogo-formas-pago.ts`).

  Los cobros en curso terminan solos y las devoluciones se siguen procesando.

- **La migración `20261221010000_catalogo_cobros_online`** es aditiva:
  - agrega tablas y columnas nuevas;
  - amplía el CHECK de `CatalogOrder.paymentMethod`.

  No se borra nada. Volver atrás el código deja esas columnas sin uso.
