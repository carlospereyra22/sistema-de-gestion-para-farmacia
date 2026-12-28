# Finanzas: Tesorería y Contabilidad (SISTEMA-151)

Sección nueva del menú lateral, **Finanzas**: un renglón que abre al costado
**Tesorería** y **Contabilidad**. Cada una tiene su permiso de ver y de operar.

| Permiso             | Qué habilita                                                            |
| ------------------- | ----------------------------------------------------------------------- |
| `TREASURY_READ`     | Ver cuentas, movimientos y cierres de caja                              |
| `TREASURY_MANAGE`   | Cuentas, movimientos, transferencias, ajustes, retiros                  |
| `ACCOUNTING_READ`   | Ver libro diario, sumas y saldos, plan de cuentas y mayores             |
| `ACCOUNTING_MANAGE` | Generar y cargar asientos, editar el plan, cerrar períodos y ejercicios |

La migración los da a OWNER y ADMIN de cada farmacia; los demás roles se
habilitan desde Roles y permisos (módulos Tesorería y Contabilidad).

Todo se explica en la pantalla, para quien no es contador: cada pestaña,
tarjeta, columna y campo tiene su «?» (o el aviso al pasar el mouse en los
botones y la línea de detalle en los menús de acciones) con qué significa en
palabras simples.

## Tesorería

### Cuentas

Cada lugar donde hay plata es una **cuenta**: `CAJA` (una por caja de Caja,
creada sola), `BANCO`, `BILLETERA`, `TARJETAS` u `OTRA`. Al entrar por primera
vez se crean también las cuentas que reciben cada medio por defecto (**rol**):

| Rol             | Cuenta que se crea     | Recibe                                     |
| --------------- | ---------------------- | ------------------------------------------ |
| `TARJETAS`      | Tarjetas a acreditar   | Cobros con débito y crédito                |
| `TRANSFERENCIA` | Banco                  | Transferencias y cheques                   |
| `MERCADO_PAGO`  | Billetera / QR         | Cobros con Mercado Pago                    |
| `OTROS`         | Otros medios           | Medios sin cuenta propia                   |
| `EFECTIVO`      | Efectivo fuera de caja | Efectivo cobrado sin caja (preventa, etc.) |

Un rol se puede pasar a otra cuenta (Editar → «Recibe por defecto»): desde ese
momento lo nuevo entra ahí; lo ya registrado no se mueve. Una cuenta sólo se
desactiva con saldo cero y sin rol; su historial queda.

La tarjeta de cada cuenta muestra el saldo, lo que entró y salió hoy y, en las
cajas, si están abiertas. Acciones: Transferir, Ajustar, Movimientos y el menú ⋮
(Editar, Ingreso o egreso, Acreditar liquidación en Tarjetas, Saldo inicial,
Desactivar).

### De dónde salen los movimientos

Tesorería **no reemplaza** a Ventas, Caja, Cuentas corrientes ni Cuentas por
pagar: copia lo que ellos ya registraron a su libro (`MovimientoTesoreria`),
una vez y sin duplicar (clave única organización + origen + id + clave). La
copia corre en una transacción con un candado por farmacia cada vez que se
abre Tesorería y antes de generar asientos.

| Origen             | Qué se copia                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `SALE_PAYMENT`     | Cobros de ventas, a la cuenta de su caja (efectivo) o de su medio. Si la venta se anula, la reversión con la fecha de la anulación |
| `ACCOUNT_RECEIPT`  | Cobros de cuenta corriente que no son efectivo (el efectivo ya es un movimiento de caja)                                           |
| `CASH_MOVEMENT`    | Ingresos y egresos de caja: manuales, cobros pendientes asignados, pagos a proveedor en efectivo, operaciones de Tesorería         |
| `CASH_CLOSURE`     | Faltante o sobrante de cada cierre                                                                                                 |
| `CUSTOMER_RETURN`  | Devoluciones de notas de crédito que no fueron en efectivo                                                                         |
| `SUPPLIER_PAYMENT` | Pagos a proveedor (y su anulación) que no salieron de una caja                                                                     |
| `PREVENTA_PAYMENT` | Cobros de preventa entregados sin venta                                                                                            |
| `MP_LIQUIDACION`   | Lo que descontó Mercado Pago de cada cobro ya vendido (comisión, cuotas sin interés, retenciones), de la cuenta Mercado Pago       |

Sólo se copia lo ocurrido desde que la farmacia activó Tesorería
(`FinanzasConfig.tesoreriaDesde`, el primer ingreso). Lo que ya había en cada
cuenta se carga con **Saldo inicial** (una vez por cuenta; después se corrige
con Ajustar). Las cajas no lo necesitan: su efectivo sale de Caja. Mientras
haya cuentas sin revisar, Cuentas muestra un aviso con cada una y dos botones:
**Cargar saldo** o **Empezó sin plata** (marca `saldoInicialCero`, queda en
Auditoría). El aviso se va cuando todas están revisadas.

### Operaciones propias

Todas son idempotentes (`requestId`): un reintento no duplica.

- **Ingreso / egreso**: entra o sale plata con una descripción, contraparte y,
  opcional, la cuenta contable de la contrapartida (si no, Otros ingresos o
  Gastos generales).
- **Transferencia** entre dos cuentas.
- **Ajuste**: se carga el saldo real; se registra la diferencia. Si el saldo
  cambió mientras se escribía, la API responde 409 y hay que revisar.
- **Acreditar liquidación** (cuenta de tarjetas): total liquidado, comisión y
  retenciones; llega al banco el neto. Comisión y retenciones van a sus cuentas
  contables.
- **Retiro** (Cierres de caja): lo que se sacó de la caja al cerrarla y adónde
  fue. Uno por cierre, hasta lo contado, nunca hacia otra caja.

**Nunca queda en negativo** una cuenta que no sea banco: un egreso, una
transferencia o una liquidación que se lleva más de lo que hay se rechaza
(«No alcanza el saldo de …»). El banco sí puede quedar en descubierto: la
pantalla lo avisa antes de guardar. La caja se controla contra el efectivo de
su sesión, como siempre.

Cuando una operación toca una **caja**, necesita su sesión abierta: se crea un
movimiento de caja (categoría `TREASURY`) y se controla que alcance el efectivo.
Así el cierre de Caja lo ve. La fecha es la de hoy (no se elige).

### Movimientos

Listado con filtros de cuenta, tipo, conciliado, fechas y búsqueda, de a 50,
con el saldo que va dejando cada movimiento. La columna **Conciliado** marca lo
ya controlado contra el extracto. Se exporta a CSV para Excel.

### Cierres de caja

Los cierres con esperado, contado, diferencia y retiro. «Registrar retiro»
aparece en los cierres posteriores a la activación que tienen efectivo contado.

### Mercado Pago (SISTEMA-179)

Pestaña con cada cobro por Mercado Pago (QR de Ventas y catálogo online) de los
últimos 30 días o del período elegido: medio y cuotas, lo cobrado, lo que
descontó Mercado Pago (comisión, costo de cuotas sin interés y retenciones), el
neto y si está **a liberar** (con la fecha), **acreditado** o **devuelto**.
Arriba, los totales; abajo, **lo que te cobra Mercado Pago**: el porcentaje de
comisión y de cuotas sin interés por cantidad de cuotas, calculado con los
cobros reales de los últimos 90 días (Mercado Pago no tiene una API de tarifas).

- **De dónde salen los datos.** El worker consulta cada cobro acreditado en
  Mercado Pago (`/v1/payments/search` por la referencia) cada 5 vueltas y lo
  guarda en `MercadoPagoLiquidacion`. Lo vuelve a mirar cada 6 horas hasta que
  se libera la plata, una vez al mes después y enseguida después de una
  devolución. «Consultar en Mercado Pago» hace lo mismo en el momento, sólo
  para esa farmacia. Nada se carga a mano. Un cobro que Mercado Pago todavía no
  informó queda **sin datos** y no suma a los totales: nunca se muestra $0.
- **Qué está documentado y qué no.** La referencia oficial «Obtener pago»
  documenta `net_received_amount` (neto), `total_paid_amount`,
  `transaction_amount_refunded` y `money_release_date`. El detalle de cargos
  (`charges_details`: `mercadopago_fee` y `financing_fee`, con quién lo paga y
  cuánto se devolvió) no está en esa referencia, pero llega en los pagos reales
  (comprobado con la cuenta de prueba el 21/12/2026) y coincide con el reporte
  de dinero en cuenta (`FEE_AMOUNT`, `FINANCING_FEE_AMOUNT` = costo por ofrecer
  cuotas sin interés). Sólo cuentan los cargos que paga el vendedor
  (`collector`): el interés que paga el comprador no es un costo del local.
- **Neto después de una devolución.** Mercado Pago sigue informando el neto
  original (comprobado el 21/12/2026 con un pago de prueba devuelto entero):
  la pantalla muestra el neto menos lo devuelto, nunca negativo.
- **Retenciones.** No se adivinan por nombre: son lo cobrado menos el neto, la
  comisión y el costo de cuotas originales. Con los pagos reales de prueba dan 0.
- **En la cuenta Mercado Pago.** Cuando el cobro ya es una venta (su plata
  entró por `SALE_PAYMENT`), lo descontado sale de la cuenta Mercado Pago como
  «Comisiones de Mercado Pago» (`COSTOS_MP`). Si después cambia (una devolución
  le devuelve la comisión), se agrega un ajuste por la diferencia
  (`AJUSTE-1`, `AJUSTE-2`…): el movimiento anterior no se reescribe.

### Pagos a proveedores

Al registrar un pago en Cuentas por pagar se puede elegir **Sale de** (si el
usuario ve Tesorería): una caja abierta de la sucursal (sólo efectivo) o
cualquier otra cuenta. Si sale de una caja, se registra el egreso en la sesión y
cuenta en el efectivo esperado; anular el pago lo devuelve a la caja. Sin elegir,
el pago va a la cuenta del rol de su medio, como dato de Tesorería, sin tocar
Caja (como antes). Sin conexión con la caja cerrada, el pago se guarda sin cuenta
y avisa (`PAGO_SIN_CAJA`).

## Contabilidad

### Plan de cuentas

Cada farmacia arranca con un plan básico (Activo, Pasivo, Patrimonio neto,
Ingresos y Gastos) que se crea la primera vez. Los códigos son números separados
por puntos (`5.3.08`): una cuenta con subcuentas **agrupa**; sólo las
**imputables** reciben asientos. Las marcadas **Sistema** las usan los asientos
automáticos (Caja, Bancos, Deudores por ventas, Tarjetas a cobrar, Mercaderías,
Proveedores, Ventas, Costo de mercadería vendida, Comisiones de tarjetas,
Diferencias de caja, etc.): se renombran, pero no se desactivan ni reciben
subcuentas. Una cuenta con asientos no puede pasar a agrupar.

Además de lo que usan los asientos automáticos, el plan trae las cuentas que
el contador necesita para los asientos manuales: bienes de uso (instalaciones,
equipos de computación) con su **amortización acumulada** (1.2.01.90, resta
del activo) y el gasto de amortizaciones (5.3.09); préstamos bancarios y
tarjetas de crédito a pagar (2.1.04) y préstamos a largo plazo (2.2.01);
**retiros del titular** (3.1.02, resta del patrimonio); plazos fijos (1.1.05);
intereses ganados (4.2.02) y pagados (5.5.01); costo de cuotas sin interés
(5.5.02, Sistema, lo usa la liquidación de Mercado Pago); publicidad, seguros y
mantenimiento. Un plan ya creado recibe las cuentas que se agregan al plan
inicial la próxima vez que se abre (si el código está libre y su madre
agrupa); los códigos no se editan y las cuentas no se borran, así que nada se
duplica. En los estados, las cuentas que restan (amortización acumulada,
retiros) aparecen en negativo dentro de su grupo.

Para la mercadería que pasa entre empresas del mismo dueño (SISTEMA-203) hay dos
cuentas de Sistema: **Créditos con otras empresas del dueño** (1.1.02.04) y
**Deudas con otras empresas del dueño** (2.1.01.02). Son los números que sugería el
alta de cuentas, así que una empresa pudo haberlos usado para otra cosa: en ese
caso van al siguiente libre y la cuenta propia no se toca. Una cuenta de Sistema
que se sume a un código así lleva `buscaLugar` en `plan-de-cuentas.ts`; sin eso,
la cuenta que ya esté en ese código recibe la marca.

### Libro diario y generación por período

Los asientos de la operación **no se escriben al vender**: se generan por mes.
El diario muestra un aviso con los documentos sin asiento de los últimos tres
meses y el botón **Generar**. Generar arma, para cada documento sin asiento:

| Documento                    | Asiento                                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Venta                        | Cobros (caja, banco, tarjetas, deudores) a Ventas; Costo de mercadería vendida a Mercaderías con el **costo del lote** |
| Anulación de venta           | El inverso                                                                                                             |
| Cobro de cuenta corriente    | Medio a Deudores por ventas                                                                                            |
| Ajuste de cuenta corriente   | Deudores contra Ajustes de cuentas corrientes                                                                          |
| Nota de crédito              | Devoluciones a medio o deudores; mercadería que vuelve al stock                                                        |
| Factura de proveedor         | Mercaderías a Proveedores                                                                                              |
| Pago / anulación a proveedor | Proveedores a la cuenta de donde salió, o el inverso                                                                   |
| Movimiento manual de caja    | Caja contra Otros ingresos o Gastos generales                                                                          |
| Diferencia de caja           | Caja contra Diferencias de caja                                                                                        |
| Ajuste manual de stock       | Baja: Mermas y diferencias de stock a Mercaderías, al costo del lote; una suma, el inverso                             |
| Operación de Tesorería       | Las cuentas de las cuentas de Tesorería y la contrapartida elegida                                                     |
| Cobro de preventa            | Medio a Ventas                                                                                                         |
| Liquidación de Mercado Pago  | Comisiones de tarjetas, Costo de cuotas sin interés y Retenciones a la cuenta de Mercado Pago; un ajuste, a Comisiones |
| Mercadería a otra empresa    | En la que envía, Créditos con otras empresas a Mercaderías; en la que recibe, Mercaderías a Deudas con otras empresas  |

- Una venta cuyos lotes no tienen costo **no inventa** el costo: el asiento
  sale sin esa parte y el resultado lo informa («N ventas sin costo de lote»).
- La mercadería que pasa a otra empresa del mismo dueño (SISTEMA-203) va al
  **costo con que salió**, con la fecha en que se recibió: lo que está en camino o
  se canceló no lleva asiento. Las dos anotan el mismo importe, cada una cuando
  genera su mes. No es una venta ni deja ganancia. Si después se la pagan, se carga
  en Tesorería como ingreso en una y egreso en la otra, eligiendo como cuenta
  contable la de créditos o la de deudas. Lo que no tenía costo cargado no se
  inventa: queda sin asiento.
- **Ajustes de stock** (SISTEMA-217): roturas, vencidos y diferencias de conteo que se
  cargan en Inventario → «Ajustar» van a **Mermas y diferencias de stock** (5.4.03,
  cuenta de Sistema). Son los mismos que suma Reportes → Inventario en «Mermas y
  ajustes». No llevan asiento: lo que no tiene costo de lote, una suma con costo
  cargado (es mercadería que entra, no una corrección), abrir cajas, la distribución,
  las devoluciones al proveedor ni sacar un producto de la sucursal.
- Un documento que no balancea queda afuera y se informa.
- Un asiento por documento (único por origen): generar dos veces no duplica.
- Numeración correlativa por farmacia, con bloqueo.

**Nuevo asiento** carga uno manual (de 2 a 60 líneas, cada una al debe o al
haber, tiene que balancear). Sólo los manuales se **anulan**: se registra hoy el
asiento inverso; nada se borra.

### Períodos y ejercicios

Un mes **cerrado** no admite asientos nuevos, anulaciones ni generación. Sólo se
cierra un mes terminado y sin documentos pendientes. Se puede reabrir, salvo que
su ejercicio esté cerrado.

El **ejercicio contable** dura doce meses y se identifica por el año en que
termina. El mes de cierre se configura (diciembre por defecto, por ejemplo junio
para un ejercicio de julio a junio) mientras no haya ningún ejercicio cerrado.

**Cerrar ejercicio**, como hace un contador:

1. Exige que haya terminado, que el anterior (si tuvo asientos) esté cerrado y
   que no queden documentos sin asiento en ninguno de sus meses.
2. Cierra sus doce meses.
3. Registra el último día el **asiento de refundición** (origen
   `CIERRE_EJERCICIO`): cada cuenta de ingreso y gasto queda en cero y la
   diferencia va a **3.2.02 Resultado del ejercicio** (ganancia al haber,
   pérdida al debe). La asignación posterior del resultado (a Resultados no
   asignados, retiros, etc.) es un asiento manual del contador.

**Reabrir** sólo el último ejercicio cerrado: un asiento
`REAPERTURA_EJERCICIO` anula la refundición (nada se borra) y se reabre su último
mes para corregir; al volver a cerrarlo se arma una refundición nueva.

### Sumas y saldos, estados contables y mayor

Entre dos fechas (por defecto desde el 1 de enero; «Ejercicio en curso» lo pone
desde el inicio del ejercicio), tres vistas:

- **Sumas y saldos**: para cada cuenta, **saldo anterior** (todo lo previo a la
  fecha desde, con su lado D o A), debe y haber del período y saldo final deudor
  o acreedor. Las agrupadoras suman a sus subcuentas. Debe = haber y deudor =
  acreedor (si no, avisa «No balancea»).
- **Resultados** (estado de resultados): ingresos y gastos movidos en el
  período y la ganancia o pérdida.
- **Situación patrimonial**: activo, pasivo y patrimonio neto a la fecha hasta,
  más el resultado del ejercicio todavía no refundido; controla que activo =
  pasivo + patrimonio neto.

El asiento de refundición dentro del rango no cuenta como movimiento (si no, el
estado de resultados daría cero); los anteriores a la fecha desde sí, por eso
ingresos y gastos arrancan en cero en cada ejercicio. Si hay ejercicios
terminados sin cerrar, avisa: sus resultados siguen sumando.

El nombre de una cuenta imputable abre su **mayor**: saldo anterior, cada línea
y el saldo que va quedando. Todo se exporta a CSV.

### Impuestos

Pestaña **Impuestos** de Contabilidad. Arriba se elige la condición ante ARCA
(monotributo o responsable inscripto), la categoría del monotributo y la
alícuota de ingresos brutos (en %; se guarda en centésimos de por ciento).
Guardar pide `ACCOUNTING_MANAGE` y queda en Auditoría.

**Monotributo.** Compara los ingresos de los últimos 12 meses con el tope de
la categoría:

- Lo **facturado** son los comprobantes electrónicos autorizados en producción
  (las notas de crédito restan). Lo **vendido** son las ventas netas de
  anulaciones y devoluciones. Si se vendió más de lo facturado, se avisa:
  para ARCA cuentan todos los ingresos.
- Niveles: hasta 80 % bien; desde 80 % atención; desde 95 % alerta; pasado el
  tope «excede la categoría» (recategorizar); pasado el tope de la K,
  exclusión.
- Muestra la categoría que corresponde, la cuota, cuánto margen queda y en
  cuántos meses se llega al tope al ritmo actual.
- La escala (topes y cuota de venta de bienes) viene cargada con la vigente
  desde el 01/08/2026 y se actualiza a mano con «Actualizar escala» cuando
  ARCA publica la nueva (cada seis meses). Los topes tienen que crecer de A a K.
- Fuera del monotributo pesan también superficie, energía y alquileres: eso
  no lo controla el sistema.
- **Aviso:** con atención o más, Inicio, Ventas y Contabilidad muestran un
  aviso a quien tiene `ACCOUNTING_READ` o `ACCOUNTING_MANAGE`. Toma lo mayor
  entre facturado y vendido. Se cierra por sesión del navegador.
- Al generar los asientos de un mes terminado se registra la cuota: Monotributo
  (5.3.08) contra Impuestos a pagar.

**Responsable inscripto.** Posición de IVA por mes:

- Débito fiscal: IVA contenido en lo vendido según la alícuota de cada
  producto, menos el de las devoluciones. Productos sin alícuota se toman al
  21 % y se avisa cuánto fue.
- Crédito fiscal y percepciones: del **libro IVA compras**, donde se carga por
  factura de proveedor el neto gravado, el IVA, las percepciones de IVA e
  ingresos brutos y lo no gravado. Tiene que sumar el total de la factura. Al
  escribir el neto se sugiere el IVA al 21 %. Una factura ya contabilizada o de
  un mes cerrado no se edita.
- A pagar = débito − crédito − percepciones − saldo a favor anterior; si da
  negativo, queda saldo a favor para el mes siguiente.
- Asientos: cada factura con IVA cargado pasa el IVA de Mercaderías a IVA
  crédito fiscal (y las percepciones a sus cuentas). Al terminar el mes:
  IVA de ventas (Ventas a IVA débito fiscal) y liquidación (débito contra
  crédito, percepciones y saldo a favor, con IVA a pagar o saldo a favor).
- El IVA de cada venta es el que se guardó al vender (SISTEMA-207); en las ventas
  anteriores, el actual del producto.

**Ingresos brutos.** Con alícuota cargada, base imponible por mes (ventas
netas; sin IVA para el responsable inscripto), impuesto y percepciones
sufridas. Al terminar el mes se registra Ingresos brutos (5.2.03) contra IIBB a
pagar.

Todo lo de impuestos ayuda al contador; no reemplaza las declaraciones juradas.
El pago se carga en Tesorería como egreso contra la cuenta a pagar.

## Acceso del contador

Desde Tesorería o Contabilidad, quien administra usuarios (`USER_MANAGE`) usa el
botón **Contador**:

1. Elige qué puede hacer: **Sólo ver** (rol `CONTADOR_LECTURA`: ver Tesorería y
   Contabilidad y exportar) o **Puede modificar** (rol `CONTADOR`: además
   registrar en las dos). Y si además de Contabilidad **ve Tesorería**
   («También ve Tesorería», tildado por defecto; SISTEMA-160). Sin Tesorería
   usa los roles `CONTADOR_LECTURA_CONTABLE` o `CONTADOR_CONTABLE`, que sólo
   tienen los permisos de Contabilidad; los dos de siempre no cambian, para no
   quitársela a los contadores que ya estaban. En la lista, el tilde
   «Tesorería» de cada contador se la da o se la saca sin cambiar lo demás.
2. **Genera un link** (`/contador/<código>`) y lo copia o lo manda por WhatsApp.
   Vale 7 días y una sola vez; se muestra sólo en ese momento. Los links sin usar
   se pueden anular.
3. El contador abre el link (página pública, sin sesión), ve el nombre de la
   farmacia y qué va a poder hacer, y crea su usuario (contraseña de 12 o más
   caracteres) o, si ya atiende otra farmacia en el sistema, entra con el que
   tiene. Queda en todas las sucursales activas.
4. Al entrar ve **sólo Finanzas**: sin Inicio, ventas, stock, clientes ni
   configuración. Se abre directo en Contabilidad (o Tesorería).

En la misma ventana se cambia el acceso de cada contador en cualquier momento:
Sólo ver, Puede modificar o **Sin acceso** (lo suspende: sigue en la lista y se
le puede volver a dar acceso). **Quitar** (el tacho, con confirmación) lo saca
de la farmacia y de la lista (SISTEMA-153): se borran su rol de contador, sus
sucursales y su membresía; su usuario, que puede atender otras farmacias, sus
asientos y la auditoría quedan. Con un link nuevo puede volver. Si además tiene
otros roles en la farmacia, sólo pierde los de contador. Nadie cambia su propio acceso. Un usuario que ya trabaja
en la farmacia con otros roles no puede aceptar un link (se le avisa: se
maneja desde Usuarios). Todo queda en Auditoría (`FINANZAS_CONTADOR`: link
generado, anulado, aceptado, acceso cambiado o quitado).

Seguridad: el código tiene 256 bits al azar y en la base se guarda sólo su
huella (SHA-256); aceptar usa el mismo límite de intentos que el login, y
bloquea la invitación mientras se usa. El contador es un acceso externo: no ocupa
lugar en el cupo de usuarios del plan y se lo puede invitar con el cupo lleno
(SISTEMA-194); sólo lo necesita quien vuelve con roles de empleado. Los roles
del contador se crean solos la primera vez y no se editan desde Roles.

## Guía para el usuario (SISTEMA-191)

Tesorería y Contabilidad tienen cada una su pestaña **Guía**: la explicación de la
pantalla para quien no es contador, con gráficos y ejemplos. La ve todo el que ve
la pantalla, también el contador con «Sólo ver», en cualquier empresa con el
módulo. No consulta la API: se lee aunque no haya datos.

- **Si cambia Finanzas, se actualiza la guía** en el mismo cambio: un botón con
  otro nombre, un campo nuevo, una regla distinta o un asiento automático nuevo.
- **Orden:** «Primero, entenderla», «Cada pestaña» (en el orden de la pantalla) y
  «Para consultar». Ninguna palabra se usa antes de explicarla, y cada sección
  empieza con «En breve».
- **Textos para cualquier rubro:** «empresa», «negocio» o «local», nunca
  «farmacia» (hay una prueba). Los topes y cuotas de ARCA no se escriben: cambian,
  y la guía manda a la escala de la pestaña Impuestos.
- **El mes de ejemplo es uno solo** (`lib/guia-finanzas.ts`) y lo usan las dos
  guías. Saldos, ganancia y totales se calculan desde ahí, no se escriben a mano;
  las pruebas controlan que cada asiento balancee y que las cuentas existan en
  `plan-de-cuentas.ts`.
- **Ancho:** textos y tablas usan toda la pantalla. En el celular las tablas pasan
  a fichas; no se desplazan de costado.
- **Imprimir guía** arma las hojas A4 con el mismo contenido
  (`lib/guia-impresion.ts`), siempre en claro y con las preguntas abiertas.
- **Gráficos** (`finanzas/guia-graficos.tsx`): HTML con los colores del sistema,
  sin librerías. La combinación de las barras (`teal-600`, `amber-600` e
  `indigo-500`; `rose-500`, `violet-500` y `emerald-600`) se comprobó para
  daltonismo en claro y en oscuro, y cada parte lleva su nombre e importe.

Archivos: `finanzas/guia-tesoreria.tsx`, `guia-contabilidad.tsx` (contenido),
`guia-piezas.tsx` (índice, secciones, tablas y notas). Se cargan sólo al abrir la
pestaña.

## Límites conocidos

- Anular una venta revierte en Tesorería todos sus cobros.
- Los pedidos de preventa entregados sin venta se contabilizan como venta al
  cobrarse.
- La factura de proveedor se contabiliza entera contra Mercaderías. En
  monotributo el IVA de compras es costo; un responsable inscripto separa el
  crédito fiscal cargando la factura en el libro IVA compras.
- Amortizaciones, sueldos, préstamos y previsiones no salen de la operación: se
  cargan como asientos manuales (cuentas 1.2.01.90, 2.1.03, 2.1.04, 5.3.09,
  5.5.01 del plan). Los impuestos del mes
  (cuota del monotributo, IVA, ingresos brutos) sí, desde la pestaña Impuestos.
- El IVA de ventas se calcula con la alícuota actual del producto, no con la
  del día de la venta.
- Tesorería registra desde su activación; lo anterior entra como saldo inicial.
- Es sólo con conexión: sin internet muestra el aviso de que necesita servidor.

## Código

- API: `apps/api/src/finanzas/` (reglas puras en `tesoreria-reglas.ts`,
  `asientos-reglas.ts` y `plan-de-cuentas.ts`; copia en
  `tesoreria-sincronizar.ts`; documentos del período en
  `contabilidad-documentos.ts`). Rutas bajo
  `/organizations/:organizationId/finanzas/`.
- Web: `apps/web/src/finanzas/` y `apps/web/src/lib/finanzas.ts`.
- Esquema: migración `20261214120000_finanzas_tesoreria_contabilidad`
  (incluye `EjercicioContable` y `FinanzasConfig.mesCierreEjercicio`),
  `20261214150000_tesoreria_saldo_inicial_cero` («Empezó sin plata») y
  `20261214160000_finanzas_contador` (`InvitacionContador`).
- Contador: `contador-reglas.ts`, `contador.service.ts` y
  `contador.controller.ts` (rutas `finanzas/contadores` y públicas
  `/invitaciones-contador/:codigo`); web `finanzas/contador.tsx` y
  `finanzas/invitacion-contador.tsx` (se abre desde `main.tsx`).

## Primera apertura desde el menú (SISTEMA-181)

La web puede consultar en segundo plano `finanzas/tesoreria/vista-previa` y `finanzas/contabilidad/vista-previa` dentro de la empresa. Cada ruta exige acceso al módulo y los permisos propios de la pantalla. Permiten mostrar saldos ya registrados, el diario y el aviso de períodos pendientes. Se omiten las vistas sin datos. La memoria de la sesión se descarta al cambiar de contexto y estas respuestas se excluyen de la copia local persistente.

Estas lecturas y el aviso de monotributo de Inicio no deben crear la configuración, la escala, cuentas ni movimientos. Si aún no hay escala guardada el aviso usa los valores iniciales en memoria. Se conserva la fecha de Tesorería que ya tenga la empresa. Al abrir cada sección se sigue consultando la API habitual para sincronizar, inicializar cuando corresponda y validar los datos antes de operar. Esa confirmación puede agregar cuentas automáticas o modificar un saldo previo.
