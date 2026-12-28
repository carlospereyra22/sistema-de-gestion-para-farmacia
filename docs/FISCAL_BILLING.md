# Facturación electrónica: A, B, C y sus notas

Emite facturas A, B y C y sus notas de débito (`NOTAS_DEBITO.md`) y de crédito (`NOTAS_CREDITO.md`), con CAE y QR (A y B: SISTEMA-207, 27/12/2026). Esto NO significa que estén publicados o activados. Ver PRODUCTION_FISCAL_CHECKLIST.md. La activación permanece bloqueada por defecto.

## Un solo motor para pruebas y facturas reales (SISTEMA-207)

Todo comprobante que nace de una venta va en `FiscalDocument`, con su ambiente (`HOMOLOGATION` o `PRODUCTION`), y lo maneja `EmisionFiscalService` (`fiscal/emision-fiscal.service.ts`). Lo que se prueba en homologación es el mismo código que corre en producción. `FiscalTrial` queda para la factura de prueba suelta de la configuración y como historial.

**Regla al programar:** toda consulta a `FiscalDocument` dice de qué ambiente es. `consultas-por-ambiente.spec.ts` recorre el código de la API y falla si alguna se lo olvida. El QR y la validez fiscal existen sólo en `PRODUCTION`.

**Cómo avanza un comprobante:**

1. `QUEUED`: se guardó junto con la venta. Todavía no tiene número.
2. `PENDING`: tomó el turno del punto, le preguntó a ARCA el último número y anotó el envío en `FiscalAttempt` antes de mandarlo. Si falla antes de tener número, vuelve a la cola: no se mandó nada.
3. `AUTHORIZED` o `REJECTED`: ARCA contestó por ese comprobante exacto.
4. `UNCERTAIN`: no hubo respuesta segura. Se le pregunta a ARCA qué pasó; nunca se reenvía a ciegas.
5. `REVIEW`: ARCA tiene ese número con otra fecha, otro cliente u otro total. Lo resuelve una persona con permiso de configuración fiscal y dejando el motivo: `POST organizations/:org/comprobantes/:id/revisar`. Vuelve a consultar a ARCA y lo confirma o lo libera.

**Series.** Una serie es ambiente + CUIT + punto + tipo de comprobante. Uno sin confirmar frena sólo su serie: una factura dudosa no frena las notas de crédito del mismo punto. El turno para numerar se toma por punto (`turno-de-numeracion.ts`).

**Diferencias de numeración, sólo en producción.** Si ARCA va por un número menor que el último que nos autorizó, no se numera y queda en cola con el aviso «Hay una diferencia de numeración». Si va por uno mayor, otro sistema usó ese punto: se sigue y queda la auditoría `SALTO_DE_NUMERACION`.

**Respuestas que llegan tarde.** Cada envío lleva su número de intento. Una respuesta que llega cuando el comprobante ya se resolvió de otra forma no lo pisa: queda en su `FiscalAttempt` y en la auditoría `RESPUESTA_TARDIA`.

**Volver a la versión anterior.** La base impide que la versión vieja mande a ARCA real una factura de prueba (dos CHECK sobre `contentHash`). Lo que no anda si se vuelve atrás es el detalle de las ventas **de prueba** hechas con la versión nueva; las reales sí.

## Qué factura sale (SISTEMA-207)

La letra la decide el sistema; quien cobra no la elige. Las reglas están en `packages/fiscal` y las usan la API, la web y el catálogo.

| Quién vende               | A quién                                                         | Factura | Nota de débito | Nota de crédito |
| ------------------------- | --------------------------------------------------------------- | ------- | -------------- | --------------- |
| Monotributista o exenta   | Cualquiera                                                      | C (11)  | 12             | 13              |
| Responsable inscripta     | Responsable inscripto o monotributista (receptor 1, 6, 13 y 16) | A (1)   | 2              | 3               |
| Responsable inscripta     | Consumidor final, exento, no alcanzado                          | B (6)   | 7              | 8               |
| Inscripta «con retención» | Los de la A                                                     | A (51)  | 52             | 53              |

- **La A pide CUIT.** Si el cliente elegido tiene CUIT y no es consumidor final, la inscripta propone facturar a su nombre; se puede cambiar.
- **Quien cobra ve qué va a salir** antes de confirmar («Factura A a Comercio SRL, punto 00003»). La web manda ese tipo (`voucherType`): si el servidor calcula otro, porque alguien cambió el cliente o la empresa, contesta `CAMBIO_LA_LETRA` y no registra nada. La pantalla muestra la letra nueva para confirmar de nuevo.
- **Con Mercado Pago QR** no se manda el tipo: la plata ya entró y la venta no se puede frenar.

### IVA

- El precio ya lo tiene adentro. Se separa por alícuota y se redondea al centavo, de modo que neto + IVA + exento sea siempre el total cobrado. Lo exige también la base (`FiscalDocument_iva_check`).
- Cada renglón guarda el IVA con el que se vendió (`SaleItem.vatRate`): cambiarlo después en el producto no toca la factura ni sus notas.
- Si el producto no lo tiene elegido: medicamentos exentos, el resto 21 %.
- **La inscripta confirma el IVA de sus productos una vez**, antes de activar (`Organization.vatConfirmedAt`; `GET` y `POST vinculo-arca/iva`).
- La C nunca discrimina IVA.
- Quedan afuera por ahora: «no gravado», 0 %, percepciones y otros tributos, y moneda extranjera.

### Productos y servicios

Todo lo del catálogo es producto. Un concepto a mano puede ser producto o servicio (ver `SALE_MANUAL_CONCEPTS.md`). La factura informa a ARCA si lleva productos, servicios o las dos cosas y, con algún servicio, la fecha en que se prestó: la de la venta.

### Qué dice el papel

- La A lleva también el domicilio del cliente: sale de sus datos de facturación y queda guardado en la factura. Si falta, se avisa antes de cobrar y no se bloquea.
- La A discrimina el neto y el IVA, y muestra los precios sin IVA. La B muestra el precio final y el recuadro «Régimen de Transparencia Fiscal al Consumidor».
- La A a un monotributista lleva la leyenda de la Ley 27.618; la 51, «OPERACIÓN SUJETA A RETENCIÓN».
- Con la ARCA de prueba dice que no tiene validez fiscal y no lleva QR.

### Con qué comprobante empieza cada cobro

Organización → Facturación → Puntos de venta → **Al cobrar, empezar con**: Comprobante interno (así viene) o Factura. Lo elige **cada sucursal** (`Branch.invoiceByDefault`): cambiarlo en una no toca a las demás ni a las otras empresas. Lo cambia quien tiene `FISCAL_MANAGE` (`PUT vinculo-arca/comprobante-habitual/:branchId`) y queda en el historial con la sucursal. Vale en Ventas y al entregar los pedidos de esa sucursal. Quien cobra lo puede cambiar, sólo para esa venta: la siguiente vuelve a empezar igual. Una sucursal que todavía no factura sigue con comprobante interno, y el cobro con Mercado Pago propone siempre Factura.

### Pedidos del catálogo y de preventa

Al entregar un pedido que registra una venta se elige Factura o comprobante interno, igual que al cobrar. `GET …/catalogo-online/pedidos/:orderId/facturacion` y `GET …/preventa/pedidos/:orderId/facturacion` dicen qué puede salir; la elección viaja en `factura` al entregar. Si la empresa no factura, no se pregunta nada. Lo que se cobra y espera la caja factura cuando el cobro entra a una; lo demás lo envía la cola.

## Cómo se conecta cada empresa con ARCA (SISTEMA-207)

Hay dos formas. La empresa elige una y puede pasar a la otra sin dejar de facturar.

- **Autorización (`DELEGATED`), la recomendada.** El dueño entra a ARCA con su clave fiscal y autoriza al proveedor del sistema para «Facturación Electrónica». El sistema firma con **un solo certificado**, el del proveedor, y manda en cada pedido el CUIT de la empresa que factura. La empresa no genera, no sube ni renueva nada.
- **Certificado propio (`OWN`).** Como hasta ahora: la empresa pide su certificado en ARCA y lo carga. Es lo que vale para quien no eligió nada, así que las empresas que ya facturaban no cambian.

**Nunca se cambia sola de una a la otra.** Quien factura con su certificado y empieza el trámite de la autorización sigue con el suyo hasta que la autorización anda y toca «Empezar a usar la autorización».

### Tres respuestas separadas

`FiscalLink` guarda por separado quién dijo qué. Ninguna reemplaza a otra:

1. **La empresa avisa** («Ya hice la autorización», `declaredCuit`). Sólo avisa: no habilita nada.
2. **La plataforma aprueba** (`approvedCuit`). Comprueba que ese CUIT sea de esa empresa. Pide la constancia de ARCA (F3283/E) o un motivo escrito, salvo en la ARCA de prueba. Si otra empresa de **otro dueño** ya factura con ese CUIT, no se aprueba sin confirmarlo aparte.
3. **ARCA responde** (`connection`: PENDING, CONNECTED o DENIED). Se le piden los puntos de venta de ese CUIT, sin emitir nada.

La aprobación es para un CUIT. Si la empresa cambia el de sus datos, la aprobación deja de valer y hay que hacer todo de nuevo.

### El mismo CUIT en varias empresas o sucursales

- **En ARCA** la autorización es una por CUIT. La segunda empresa del mismo dueño no repite el trámite: se le ofrece copiar los datos fiscales, con el domicilio, y se aprueba en un paso.
- **Cada sucursal lleva su punto de venta.** Uno en uso no se puede elegir en otra sucursal ni en otra empresa con ese CUIT, tampoco en la de prueba (`puntosTomados`). Así dos cajas nunca piden el mismo número.
- **La condición de IVA** es del CUIT: si no coincide entre empresas, la segunda no se activa.

### Seguir la numeración de otro programa

La numeración la lleva ARCA: cada factura tiene que ser la que sigue a la última de ese punto y tipo, y cualquier otro número lo rechaza (error 10016). Por eso no se carga a mano.

- **Con el mismo punto** que usaba el otro programa, el sistema sigue donde quedó. Al elegirlo muestra la última factura y con qué número sale la próxima (`GET vinculo-arca/puntos/:sucursal/series?punto=`), y al activar vuelve a mostrarlo. El otro programa tiene que dejar de usarlo.
- **Con un punto nuevo** se empieza en 1. Conviene si el otro programa va a seguir facturando.

### Quién decide si se puede facturar

`buscarConexion` (`fiscal/conexion-fiscal.ts`) es la única función que contesta cómo se conecta una empresa o por qué no puede. La usan la activación, las ventas, la cola, el padrón y la pantalla.

| Código            | Qué pasa                                   | La venta con factura                           |
| ----------------- | ------------------------------------------ | ---------------------------------------------- |
| `SIN_CERTIFICADO` | No hay certificado propio vigente          | No se registra: dice el motivo                 |
| `CAMBIO_DE_CUIT`  | El certificado se probó con otro CUIT      | No se registra                                 |
| `SIN_APROBAR`     | Falta que la plataforma la apruebe         | No se registra                                 |
| `EMPRESA_PAUSADA` | La plataforma frenó a esa empresa          | No se registra                                 |
| `PROVEEDOR`       | El problema es del certificado del sistema | **Se registra y la factura espera en la cola** |

El último caso no es culpa de la empresa ni lo puede arreglar: la venta y el cobro quedan hechos y la factura sale sola cuando se resuelve. Quien cobra ve que no hay que repetir la venta.

Con conexión, además ARCA tiene que haber contestado por ese CUIT y no haberlo negado después (`motivoParaNoEmitir`).

### Permisos de acceso

ARCA da un permiso por certificado y servicio, por 12 horas, con la lista de los CUIT que lo autorizaron. `PermisosArcaService` lo guarda cifrado en `FiscalAccessTicket` y lo comparten todos los procesos y todas las empresas que usan ese certificado.

- Lo renueva un solo proceso por vez, con el turno guardado en la base. No queda ninguna transacción abierta mientras se espera a ARCA.
- Una empresa recién autorizada aparece al pedir un permiso nuevo. ARCA no da otro enseguida (2 minutos en real, 10 en prueba): mientras tanto se contesta «ARCA todavía no la muestra» y desde qué hora probar.
- **Un corte nunca cuenta como autorización revocada.** Sólo pasa a DENIED si ARCA contesta que ese CUIT no autorizó. Desde ahí la venta con factura dice el motivo, y lo que estaba en la cola vuelve a probar una vez por hora, por si fue pasajero.

### Rutas de la empresa

Bajo `organizations/:organizationId/vinculo-arca`, con FISCAL_MANAGE. Ninguna emite. Las que cambian algo devuelven el estado nuevo.

| Ruta                                                | Para qué                                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `GET /`                                             | Estado completo (`VinculoArca` en `packages/contracts`)                               |
| `GET /historial`                                    | Qué se cambió, quién y cuándo                                                         |
| `GET /otras-empresas`                               | Datos fiscales de las otras empresas del dueño, sólo de las que administra quien mira |
| `POST /modalidad`                                   | Elegir autorización o certificado propio                                              |
| `POST /aviso`                                       | «Ya hice la autorización»                                                             |
| `POST /constancias?nombre=`, `GET /constancias/:id` | Subir y ver la constancia: PDF o foto, hasta 10 MB y 10 archivos                      |
| `POST /verificar`                                   | Preguntarle a ARCA si la reconoce                                                     |
| `POST /desvincular`                                 | Dejar de usarla. Las facturas hechas se conservan                                     |
| `GET /puntos`, `PUT /puntos/:branchId`              | Leer los puntos de ARCA y asignar uno a una sucursal                                  |
| `GET /puntos/:branchId/series`                      | Por qué número va cada comprobante                                                    |

Con la ARCA real, soporte recibe 403 en todas. Las rutas `fiscal-setup` y `fiscal-points` quedan para una web anterior.

El lado de la plataforma (su certificado, aprobar, pausar) está en `PLATFORM.md`.

### Un ambiente por instalación

Lo dice el servidor (`ambienteDelAlta`): con `FISCAL_LOCAL_TESTING=true` (la PC y preproducción) todo es con la ARCA de prueba; si no, con la real. La pantalla no deja elegir. En prueba el último paso es una factura de $100 sin validez; en real se activa la sucursal y **no se emite nada para probar**.

### Puntos de venta

- Se leen de ARCA y se elige uno por sucursal. Los que no sirven se muestran con el motivo: de contingencia, bloqueados, dados de baja o creados para otra condición de IVA. ARCA no informa los que no son de web service.
- Un punto es de una sola sucursal y de una sola empresa. Dos empresas con el mismo CUIT no pueden compartirlo.
- Al asignarlo se confirma que no lo usa ningún otro programa.
- Si falta crear alguno, la pantalla da el número sugerido, la opción a elegir en «Sistema» y el domicilio, con «Copiar para mi contador». ARCA pide informarlo al menos 3 días hábiles antes de usarlo.
- Cambiar el punto de una sucursal que ya factura pide una segunda confirmación. Los comprobantes hechos, y los que estaban por salir, conservan el punto con el que se vendieron.

### Cuando el certificado propio vence

Renovarlo no obliga a activar de nuevo cada sucursal: alcanza con cargarlo y probar la conexión. Desde que se genera la solicitud nueva hasta que se carga y se prueba no se puede vender con factura; la pantalla lo avisa antes de empezar.

## Producción implementada

`POST organizations/:id/fiscal-production/activate` exige ORGANIZATION_MANAGE, sucursal activa, punto exclusivo confirmado y consultado en ARCA, perfil completo con IIBB (y, si es responsable inscripta, el IVA de sus productos confirmado), credencial productiva vigente/verificada, custodio AES y flags `FISCAL_PRODUCTION_ISSUANCE=enabled` y `FISCAL_RECOVERY_VERIFIED=yes`. El segundo flag certifica una comprobación operativa de respaldo/restauración; no debe establecerse para sortear el bloqueo. Reemplazar credenciales exige revalidar y reactivar. No se reasigna un punto existente a otro CUIT/sucursal. La consulta de conexión no activa por sí misma.

Ventas consulta capacidades por sucursal y presenta Factura o Factura · prueba según el ambiente. En producción solicita confirmProduction y fiscalEnvironment:PRODUCTION, conserva el receptor y emite en pesos la letra que corresponda (ver «Qué factura sale»). Límite técnico por documento: $21.474.836,47. Consumidor final requiere identificación desde $10.000.000 según la regla oficial revisada. Las notas de débito todavía no están.

Venta, cobros, stock y solicitud QUEUED se guardan atómicamente. La solicitud reserva numeración antes del envío; AUTHORIZED requiere respuesta coincidente y CAE válido. PENDING/UNCERTAIN bloquea su serie y sólo permite conciliación por consulta. No repetir la venta ante problemas fiscales. La bandera de emisión puede desactivarse conservando consulta/reimpresión de documentos existentes.

Cola fiscal (SISTEMA-61, 07/11/2026): `ColaFiscalService` revisa cada minuto, dentro del proceso de la API (patrón de `PlatformBillingService`), las facturas y notas de crédito QUEUED/PENDING/UNCERTAIN de los dos ambientes. Por serie concilia primero lo que la traba y después envía lo que está en cola, del más viejo al más nuevo (`cola-fiscal-plan.ts`). Salta ventas anuladas, respeta un envío en curso de menos de 2 minutos, deja 1 minuto a la venta recién hecha, espera cada vez más entre reintentos de un mismo comprobante (`nextAttemptAt`) y frena la serie tras 3 fallos seguidos. Desde SISTEMA-207 atiende varias empresas a la vez, con un tope de envíos para cada una: una farmacia con muchos pendientes no demora a las demás. Envía como `PROCESO_AUTOMATICO` (`actor-fiscal.ts`): no chequea permisos de usuario, sólo puede enviar comprobantes de ventas y audita con `actorId` nulo y `origen: AUTOMATICO`. Producción sólo corre con `FISCAL_PRODUCTION_ISSUANCE=enabled`. Emite también para farmacias bloqueadas por falta de pago, porque son ventas ya hechas. `FISCAL_QUEUE_WORKER=off` la apaga (tests HTTP y comandos de servidor). Guía de pruebas: `FISCAL_PRUEBAS.md`.

Facturas de ventas hechas sin conexión (SISTEMA-63): se encolan al sincronizar sin enviarse en el momento; la cola fiscal las emite. `ConfiguracionFiscalService.emisor(..., requireIssuance=false)` permite dejarlas en cola aunque la emisión esté apagada en ese momento (la venta ya ocurrió); emitir sigue exigiendo `FISCAL_PRODUCTION_ISSUANCE=enabled`. Si no se puede preparar (sin facturación configurada o la sucursal pasó a producción), la venta queda como ticket con aviso `FACTURA_NO_PREPARADA`.

Comprobantes que no llegaron a ARCA (SISTEMA-59, 07/11/2026): antes un comprobante incierto que nunca llegó a ARCA quedaba UNCERTAIN para siempre y trababa todo el punto. Ahora la conciliación (`resolucion-incierta.ts`) lo declara "no emitido" sólo si se cumplen las tres condiciones a la vez: pasaron 10 minutos desde el último intento, `FECompConsultar` responde 602 (no existe) y `FECompUltimoAutorizado` es menor al número reservado. Entonces pasa a REJECTED con el detalle "No llegó a ARCA" y libera el punto. Si ARCA tiene el número, nunca se libera: se recupera el CAE si coincide o queda para revisión. Consultar antes de la espera no modifica el registro, así no se reinicia el reloj. Una respuesta de `FECAESolicitar` que sólo trae errores pasa por la misma verificación. `FECompUltimoAutorizado` queda disponible en producción aunque la emisión esté apagada, porque es una consulta; `FECAESolicitar` sigue siendo la única operación que emite y requiere la bandera. `POST sales/:saleId/invoice/reencolar` (SALE_MANAGE) vuelve a poner en cola una factura REJECTED en el mismo registro (la venta conserva una sola factura), limpia número y CAE, audita `REENCOLADO` con los datos anteriores y la envía. Homologación aplica las mismas reglas.

Facturar después de la venta (SISTEMA-65, decisiones del usuario del 08/11/2026). La factura siempre lleva la fecha del día en que se emite, porque ARCA no acepta una fecha anterior a la última del punto de venta. La venta conserva su fecha y el comprobante queda marcado con `deferredReason`:

- **Caja cerrada (`CAJA_CERRADA`)**: una venta con Factura cuyo cobro queda pendiente de caja crea la factura en estado `HELD` (en espera). La cola fiscal no la toma y `process()` no contacta a ARCA. Al incorporar el cobro a una sesión (`CashService.assignCollection`), `liberarFacturaEnEspera` la pasa a `QUEUED` en la misma transacción, con `releasedAt` y auditoría `LIBERADA`. La web pide el envío enseguida y, si no puede, la cola la envía en su vuelta. Asignar sólo la caja de destino no la libera. Anular la venta mientras espera no emite nada. Una venta cobrada toda a cuenta corriente no deja cobro pendiente y se factura en el momento. Las ventas sin conexión que llegan con la caja cerrada siguen la misma regla.
- **Comprobante interno (`COMPROBANTE_INTERNO`)**: `POST sales/:saleId/invoice/emitir` (SALE_MANAGE, con la confirmación del ambiente como al vender) emite la factura de una venta hecha con comprobante interno, con la letra que corresponda. Usa el IVA guardado en la venta; en las anteriores a SISTEMA-207, el actual de cada producto, y lo avisa antes de enviar.
  - Condiciones: hasta 30 días después de la venta, venta completa y sin devoluciones, receptor consumidor final por defecto o el cliente activo.
  - Cambia `Sale.documentType` a INVOICE y audita `FACTURADA_DESPUES` con el tipo anterior. El cajero del comprobante es quien hizo la venta.
  - Si el cobro sigue sin caja, la factura queda `HELD` como en el caso anterior.
  - Repetir el pedido devuelve la misma factura.
  - Nunca se hace solo.
- **Impresos**: el comprobante interno lleva "COMPROBANTE INTERNO · NO VÁLIDO COMO FACTURA". El de una factura en espera lleva además que se emite al entrar el cobro a una caja. La factura diferida imprime "Facturada después · venta del dd/mm/aaaa hh:mm".
- **Migración `20261108060000_factura_en_espera`**: agrega `HELD` a los CHECK de estado de `FiscalDocument` y `FiscalTrial`, las columnas `deferredReason` y `releasedAt`, y dos CHECK: sólo una factura diferida puede esperar, y mientras espera no tiene número.

Desde SISTEMA-110 la nota productiva se crea en `POST sales/:saleId/notas-credito`, en la misma transacción que la devolución de plata y stock, y nace liquidada (ver `NOTAS_CREDITO.md`). Rutas anteriores, bajo organización/sucursal y venta, con SALE_MANAGE y BranchAccessGuard (GET/POST `sales/:saleId/credits` se quitaron): POST `.../credits/:documentId/process`, GET/POST `.../credits/:documentId/settlement`. Cada nota lleva la letra y el IVA de su factura, que tiene que estar autorizada; cantidades e importes no pueden exceder lo facturado menos notas no rechazadas. UUID identifica la solicitud. Se distribuyen descuentos en centavos acumulados. La liquidación separada exige confirmación: reduce deuda pendiente asignada al artículo y devuelve el resto; rechaza saldos sin conciliación. Efectivo registra salida en caja abierta; tarjeta/transferencia no envían dinero al banco, registran lo confirmado por el operador. Mercadería recibida queda NO REPUESTA, sin stock vendible automático. La liquidación es Serializable e idempotente.

El encabezado térmico comienza por el nombre comercial (Farmacia Juncos si está configurado), comparte estructura con ticket y agrega datos fiscales obligatorios, CAE y QR. Notas identifican la factura asociada. Se usa impresión del navegador; RAW directo no admite comprobantes fiscales. Las pruebas controlan módulos del QR y contenido; no sustituyen lectura del QR impreso ni prueba física de corte/ancho.

## Homologación y configuración compartida

- Organización → Facturación guarda un perfil fiscal independiente del encabezado del ticket interno. Los campos pueden quedar incompletos; CUIT y fecha se validan si se informan.
- Lectura y modificación requieren permisos de organización. Guardado y auditoría son transaccionales, sin reemplazar datos de otras organizaciones ni del ticket.
- Ventas permite elegir Ticket interno o Factura · prueba. La factura de homologación requiere confirmación explícita de que modifica stock y cobros locales. Clientes anteriores que omiten la selección conservan el flujo interno.
- La maqueta del perfil sigue siendo ilustrativa. Las pruebas autorizadas tienen una vista imprimible de 80 mm con número, CAE y vencimiento recibidos de homologación, siempre marcada SIN VALIDEZ FISCAL. Se imprime por el diálogo del navegador; no cambia el renderer RAW del ticket interno. No se inventan autorizaciones ni QR fiscales.
- Guardar el perfil NO habilita emisión. La clave fiscal personal nunca se solicita ni se guarda. Los archivos técnicos se gestionan por separado en Conexión ARCA.

## Asistente y prueba disponible (no producción)

Desde SISTEMA-207 no hay una sección aparte para producción: la misma pantalla
trabaja con la ARCA de prueba o con la real según la instalación (ver «Un ambiente
por instalación»). Las rutas organizations/:id/fiscal-production exigen
FISCAL_MANAGE. Preparar credenciales y consultar no activa emisión; la activación
es una operación separada con los requisitos anteriores.
En producción se requiere AES-256-GCM: FISCAL_VAULT_KEY o
FISCAL_VAULT_KEY_FILE (archivo externo protegido). No preparar certificados
reales en la instancia local con DPAPI. En Oracle la configuración de la clave
se prepara sin reemplazar claves previas ni emitir facturas.

En Conexión ARCA, «Probar conexión con ARCA» obtiene o reutiliza un acceso WSAA para `wsfe` y consulta `FEParamGetPtosVenta`. Sólo usa URLs HTTPS fijas de homologación, sin redirecciones, con timeout de 20 segundos por llamada y respuesta XML limitada. Se rechazan DTD/entidades y XML malformado. El CMS se firma con SHA-256; las credenciales de acceso se cifran en base con contexto de organización y versión, nunca se devuelven al cliente ni se registran en logs. Reemplazar certificado invalida la caché. La configuración guarda cuándo se comprobó la conexión; esto no habilita producción.

Si ARCA devuelve 602 (sin resultados), no se declara una lista de puntos habilitados: la interfaz permite indicar explícitamente un punto sólo para homologación. Se consulta su último número antes de emitir. Esto no registra ni configura puntos de venta reales. Si ARCA sí devuelve un catálogo, sólo se aceptan sus puntos activos de tipo CAE. No se asocian sucursales automáticamente.

La prueba es una operación ficticia de bienes a consumidor final, distinta de ventas: C por $100 para perfiles MONOTAX/EXEMPT; B por $121 ($100 netos + $21 de IVA) para REGISTERED. La tasa 21% es exclusivamente del ejemplo, nunca una regla general para productos farmacéuticos. No descuenta stock, registra pagos, genera deuda ni modifica caja. El usuario confirma explícitamente antes del envío.

`FiscalTrial` conserva la instantánea del emisor, importes en centavos, fecha argentina, punto, tipo, numeración reservada, estado, CAE y vencimiento. Su ambiente tiene restricción HOMOLOGATION en base. No se eliminan registros. La solicitud lleva UUID idempotente por organización; la reserva y auditoría son transaccionales y un bloqueo serializa intentos. Un PENDING/UNCERTAIN impide nuevas emisiones en la organización. La llamada externa se realiza después de persistir la reserva; una respuesta perdida no se trata como rechazo. «Consultar resultado» utiliza FECompConsultar, valida identidad e importes y nunca reenvía. Si no se confirma coincidencia conserva UNCERTAIN para revisión. Un resultado terminal no se sobrescribe. Usar un punto de homologación dedicado a estas pruebas; ARCA no recibe nuestro UUID y no puede distinguir un comprobante idéntico enviado desde otro cliente.

API con ORGANIZATION_MANAGE: `POST organizations/:id/fiscal-testing/connect`, `GET .../trials`, `POST .../trials` (requestId, point, confirmHomologation:true) y `POST .../trials/:id/reconcile`. Producción y ventas reales no están accesibles desde estas rutas. El historial muestra los 30 intentos más recientes; todos se conservan en base. Se reimprime desde la instantánea sin nuevas solicitudes fiscales.

Verificación del 27/09/2026: autenticación WSAA y consulta WSFE reales; homologación autorizó una factura C 00001-00000001 por $100, conservada en el historial local de pruebas. No se verificó impresión física ni se emitieron comprobantes en producción. Tests de transporte, generación CMS, aislamiento, idempotencia, rechazo, timeout/conciliación y escape del documento usan fixtures, sin contactar ARCA.

### Pantalla Organización → Facturación (SISTEMA-207)

Reemplaza al asistente de SISTEMA-95 a 98. Todo sale de `GET vinculo-arca`: recorrer los pasos no marca nada como hecho, y se puede dejar y seguir otro día. No consulta nada hasta que se abre la pestaña, y vuelve a leer cuando la persona vuelve de la página de ARCA. No hay consultas periódicas.

**Mientras falta terminar el alta** (`alta-fiscal.tsx`) los pasos van arriba, en una línea (`alta-fiscal-pasos.tsx`, SISTEMA-215); en pantallas angostas, «Paso 3 de 7» que se despliega. Los pasos que dependen de uno anterior están cerrados.

| Paso                                                   | Con la autorización | Con certificado propio |
| ------------------------------------------------------ | ------------------- | ---------------------- |
| Datos de la empresa                                    | Sí                  | Sí                     |
| Cómo te conectás                                       | Sí                  | Sí                     |
| Autorización en ARCA, Nuestra aprobación, Verificación | Sí                  | —                      |
| Tu certificado                                         | —                   | Sí                     |
| Punto de venta                                         | Sí                  | Sí                     |
| Activación (o Factura de prueba)                       | Sí                  | Sí                     |

- **Autorización en ARCA:** muestra el CUIT para copiar, el nombre que va a aparecer y los pasos con los nombres exactos de los botones de ARCA. Aclara que «Adherir Servicio» no sirve. Si ese CUIT ya autorizó por otra empresa del mismo dueño, el paso se reduce a pedir la aprobación.
- **Nuestra aprobación:** mientras espera, la empresa ya puede crear su punto de venta con los datos que se le dan.
- **Activación:** muestra con qué número sigue cada comprobante. Si el punto ya tenía facturas de otro programa, dice cuál fue la última y pide confirmar que ese programa ya no lo usa.

**Terminada el alta** (`resumen-fiscal.tsx`) la pantalla pasa a ser un resumen: si se puede facturar, qué lo impide y dónde se resuelve, y las pestañas Puntos de venta, Datos fiscales, Conexión con ARCA, Factura de prueba (sólo en prueba) e Historial.

La lógica está en `lib/alta-fiscal.ts` (pasos y avisos), `lib/puntos-de-venta.ts` y `lib/errores-arca.ts`, con sus pruebas.

**Datos de la empresa.**

- **CUIT primero.** Con **Buscar en ARCA** se completan razón social, domicilio, localidad, provincia, código postal y condición de IVA, y se confirman en «¿Estos son tus datos?». El botón aparece si el servidor puede usar el padrón (`buscaEnArca`). Si falla, se cargan a mano.
- **Otra empresa del mismo dueño:** se ofrece copiar sus datos en lugar de escribirlos de nuevo.
- **Cambiar el CUIT** de una empresa conectada o que factura pide confirmación: hay que hacer de nuevo la conexión, el punto y la activación.
- **Validación:** `lib/datos-fiscales.ts` revisa el dígito verificador, la fecha de inicio y el código postal. Es una ayuda: valida el servidor al guardar.
- **Responsable inscripta:** suma el paso «IVA de tus productos», que muestra cuántos hay con cada alícuota y pide confirmarlo.

**Certificado propio** (`fiscal-certificate-setup.tsx`, de SISTEMA-97).

- **Con uno vigente** se ve hasta cuándo vale, si ARCA ya lo reconoció y dos botones: probarlo o cambiarlo. Los pasos para conseguirlo aparecen si falta o si se cambia.
- **Pregunta inicial:** «Es la primera vez» o «Ya tengo el certificado y la clave».
- **La guía** (`guia-certificado.tsx`) tiene casillas que sólo ayudan a no perderse: no guardan nada.
- **Probar la conexión** prueba siempre el certificado de la empresa, aunque hoy facture con la autorización (`accesoConCertificado`). Muestra el resultado en palabras simples (`lib/errores-arca.ts`), con qué hacer y el detalle técnico aparte.
- **Un rechazo de ARCA no es un corte de internet:** las rutas contestan 422 con `ARCA_RECHAZO` o `ARCA_SIN_RESPUESTA`, nunca 502 (`arca-rechazo.ts`).
- **Seguridad:** la clave privada nunca vuelve al navegador, no se pide la clave fiscal, se confirma antes de reemplazar archivos, sólo se aceptan archivos PEM y la contraseña del archivo vive sólo en memoria.

**Factura de prueba.** De $100, sin tocar ventas, stock ni caja. Si ARCA no respondió se consulta, nunca se reenvía, y no se puede hacer otra hasta resolver esa.

### Preparación y carga de archivos

Con certificado propio, la pantalla permite elegir «Es la primera vez» o «Ya tengo el certificado y la clave». El primer camino genera una clave RSA de 2048 bits y una solicitud PKCS#10 firmada con SHA-256. Usa la razón social guardada y pide el CUIT del titular que ingresará a WSASS; puede diferir del CUIT de la organización representada. Sólo descarga la solicitud pública; la clave privada nunca vuelve al navegador. La guía indica cómo obtener el certificado y autorizar el servicio en el portal oficial. El sistema no tramita esa autorización en nombre del usuario.

El segundo camino acepta un certificado PEM y su clave PEM correspondiente, con contraseña opcional del archivo (sólo en memoria). También permite cargar el certificado para la solicitud ya preparada usando la clave protegida en el servidor. No acepta PDF, imágenes, DER ni PFX. Valida formato, tamaño, RSA, coincidencia de claves, CUIT del titular, vigencia y que no sea un certificado de autoridad certificante. **No verifica todavía la cadena de confianza de ARCA, ambiente del certificado ni autorización del servicio**; un estado de archivos validados es exclusivamente local y nunca habilita facturas.

`FiscalCredential` guarda configuración versionada por organización y ambiente HOMOLOGATION/PRODUCTION. Las rutas de credenciales exigen FISCAL_MANAGE y responden con Cache-Control: no-store. No exponen la clave privada. Generar/reemplazar requiere control de versión, confirmación explícita cuando hay archivos previos y transacción con bloqueo por organización. Un archivo inválido no reemplaza los datos guardados. La auditoría sólo contiene metadatos, nunca archivos ni contraseñas.

### Custodia y despliegue

La clave técnica se guarda **cifrada**, nunca en archivos planos, logs ni repositorio. En Windows no productivo se usa DPAPI CurrentUser con contexto por organización: sólo el mismo usuario de Windows puede abrirla. Copiar la base a otra máquina no basta para recuperar esas claves; usar esta modalidad sólo para pruebas locales. No existe todavía un flujo de exportación/rotación de claves: en otra instalación se debe generar una solicitud nueva o importar un par disponible y volver a autorizarlo cuando corresponda.

En servidor definitivo se requiere `FISCAL_VAULT_KEY` de 64 caracteres hexadecimales, suministrada mediante gestión externa de secretos; no agregar su valor al repositorio. Se utiliza AES-256-GCM con nonce aleatorio y contexto autenticado por organización y ambiente. Respaldar la clave maestra separadamente y con acceso restringido; perderla o cambiarla sin una migración de recifrado impide recuperar las claves existentes. Esta configuración de infraestructura corresponde al administrador del despliegue, no al comercio. Sin custodio disponible se bloquea la operación.

La carga requiere HTTPS. Fuera de producción alcanza con entrar por `localhost`, también con la API en Docker, donde el pedido llega desde la red interna. Un proxy TLS debe reenviar `X-Forwarded-Proto: https` y conectarse a la API por loopback; no se confía en ese encabezado desde direcciones remotas. No registrar cuerpos de estas rutas en proxies, APM ni logs. La validación local y las pruebas automatizadas no sustituyen una revisión de seguridad del despliegue ni una prueba real de autorización de ARCA.

### Ventas de homologación con movimientos locales

La factura usa el mismo generador HTML térmico de 80 mm que el ticket interno: logo, nombre comercial configurado, productos, importes, descuentos, pagos y vuelto. Agrega razón social y demás datos del emisor, numeración y CAE en bloques fiscales. La ventana se monta fuera del grid de Ventas para conservar su ancho. Las nuevas solicitudes guardan nombre/logo del comercio, sucursal y cajero en su instantánea; las anteriores sin esos datos usan el encabezado actual, sin alterar su registro. Los datos fiscales históricos no se reemplazan. La impresión de factura sigue usando el navegador; la salida RAW directa del ticket aún no admite documentos fiscales.

La revisión de puesta en producción está en PRODUCTION_FISCAL_CHECKLIST.md. No se habilita producción ni se reutilizan certificados/puntos de homologación implícitamente.

La interfaz usa un selector compacto Ticket interno / Factura · prueba. Seleccionar factura y confirmar la venta envía confirmHomologation:true; no requiere una casilla adicional. El detalle del ambiente queda en la ayuda del selector y en el comprobante. El botón de confirmar permanece al pie del panel, separado del contenido desplazable.

Requiere los datos fiscales completos, certificado vigente y un único punto activo de homologación asociado a la sucursal. La selección y confirmación se revalidan en servidor, junto con precios, stock y pagos. La venta COMPLETED y su `FiscalDocument` QUEUED (ambiente HOMOLOGATION) se guardan atómicamente; después del commit se intenta autorizar en ARCA. El UUID de la venta impide duplicar stock/cobros ante reintentos. No se debe repetir la venta si la factura falla: consultar desde Ventas → Historial → Ver / imprimir factura de prueba.

GET sales/:saleId/invoice (SALE_READ) y POST sales/:saleId/invoice/process (SALE_MANAGE), bajo organización/sucursal y BranchAccessGuard, permiten leer y recuperar la solicitud. QUEUED se puede enviar; PENDING/UNCERTAIN se concilia sin reenviar. Sólo AUTHORIZED permite impresión fiscal de prueba, usando instantáneas de productos, descuentos y cliente. Una venta INVOICE no usa el endpoint ni renderer de ticket interno. Desde SISTEMA-61 la cola fiscal también envía sola las facturas de prueba de ventas.

La anulación de QUEUED/REJECTED revierte localmente con las reglas habituales de caja. Con la factura AUTHORIZED, la devolución se hace con una nota de crédito de prueba (SISTEMA-110, `NOTAS_CREDITO.md`): fila propia de `FiscalDocument` (kind CREDIT_NOTE, `originalId`, ambiente HOMOLOGATION) enviada con `CbtesAsoc`; la cola fiscal la envía como a las facturas de prueba. Todo movimiento sigue siendo real dentro de la base local, aunque el comprobante carezca de validez fiscal. No usar datos productivos para estas pruebas.

### Alcance del asistente de homologación y límites

El diagnóstico de homologación no indica la activación productiva de la sucursal. Completar una prueba no habilita ventas reales. Producción usa tablas y activación separadas según el apartado inicial.

Los puntos de pruebas se guardan en `FiscalPoint`, restringido a HOMOLOGATION, por organización y sucursal. El número es único por organización y ambiente; una FK compuesta impide sucursales de otra organización. No se reasignan: se desactivan/reactivan con auditoría conservando el registro. Guardarlos NO crea ni verifica puntos de ARCA. Producción usa exclusivamente `FiscalProductionConfiguration`, sin relajar las restricciones históricas.

API anterior, que queda para una web sin actualizar: `GET organizations/:id/fiscal-setup`, `POST organizations/:id/fiscal-points` y `PATCH organizations/:id/fiscal-points/:pointId`. La pantalla nueva usa `vinculo-arca` (ver «Cómo se conecta cada empresa con ARCA»). Estas rutas de configuración no exponen secretos ni emiten solicitudes externas; las rutas fiscal-testing sí consultan homologación.

Para la prueba externa se necesita certificado de testing y autorización de `wsfe` mediante WSASS, separados de producción. No enviar claves por chat; cargar archivos técnicos únicamente en el formulario seguro de Conexión ARCA. No hay simulador que genere CAE ficticios.

Antes de activar: confirmar datos fiscales con el titular/asesor, restaurar respaldo externo, verificar despliegue y permisos, completar ensayos de concurrencia e impresión física y revisar el checklist. La primera emisión productiva debe corresponder a una operación real confirmada; no generar comprobantes ficticios para probar conectividad.

Referencias oficiales consultadas (revalidar requisitos al implementar el conector):

- [Servicios de factura electrónica](https://www.arca.gob.ar/ws/documentacion/ws-factura-electronica.asp)
- [Solicitud de autorización](https://www.arca.gob.ar/fe/emision-autorizacion/solicitud-autorizacion.asp)
- [Certificados](https://www.arca.gob.ar/ws/documentacion/certificados.asp)
- [QR de factura electrónica](https://www.arca.gob.ar/fe/qr/conceptos-generales.asp)
