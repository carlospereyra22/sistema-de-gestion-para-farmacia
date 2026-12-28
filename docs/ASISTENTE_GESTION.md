# Asistente con IA de la gestión (SISTEMA-135)

Traído de la droguería (DRO-46 y DRO-47, `gestiona-ar/sistema-de-drogueria`) y
adaptado a farmacia el 09/12/2026. Pedido del usuario: que la IA conteste preguntas
y prepare tareas **sin inventar nada**, con lo que farmacia realmente tiene. Lo que
farmacia no tiene (cotizaciones, remitos, reparto de la droguería) no se trajo.

Se ve como el chat del catálogo: botón redondo flotante abajo a la derecha y una
ventanita de chat, en todas las pantallas. En Ventas no flota (SISTEMA-137,
pedido del usuario: tapaba el pie de cobro): es un botón más de la barra de
arriba, «Asistente / Con IA», al lado de «Ventas / Historial». La ventanita se
abre abajo a la derecha, como en el resto, y mientras está abierta tapa el pie de
cobro (SISTEMA-163, pedido del usuario: colgada debajo de la barra tapaba el
carrito); se cierra con el mismo botón.

El botón flotante **se puede correr** (SISTEMA-191, pedido del usuario: tapaba
«Guardar usuario»): se lo mantiene apretado, el mouse muestra la manito cerrada y
queda donde se lo suelta, siempre entero dentro de la ventana. Un click común lo
sigue abriendo, y la ventanita aparece a su lado, hacia donde haya lugar. El lugar
se recuerda en esa PC como parte del recorrido (no en píxeles), así al cambiar el
tamaño de la ventana sigue en el mismo rincón. Cuentas en
`lib/lugar-del-asistente.ts`; eventos en `boton-asistente-movible.ts`.

## Regla central: la IA no ejecuta nada

1. **Entiende**: la IA lee el mensaje y devuelve un JSON con una intención y sus
   datos (validado con zod).
2. **Resuelve**: el sistema busca el cliente, el proveedor, los productos o la oferta
   con los servicios de siempre y **con el usuario que pregunta** (valen sus
   permisos). Con varias coincidencias repregunta con botones; no adivina.
3. **Responde**:
   - **Consulta**: el sistema arma el texto con los datos; la IA puede redactarlo,
     pero si escribe un número que no está en los datos (`numeroSinRespaldo`), va el
     texto del sistema.
   - **Operación**: devuelve un **borrador**. Se confirma en una ventana o se abre la
     pantalla de siempre, y se guarda con **el mismo endpoint que la pantalla
     manual** (permisos, validaciones, idempotencia y auditoría de cada módulo). El
     asistente no tiene ningún endpoint que registre operaciones.

## Herramientas «tipo MCP» (`apps/api/src/asistente-gestion/herramientas.ts`)

Pedido del usuario: el asistente sabe qué tiene configurado **esa** farmacia. Cada
herramienta lleva los permisos que exige y, si corresponde, el módulo. En cada mensaje
se arma la lista con los módulos de la organización (`catalogEnabled`,
`preventaEnabled`, `pointsEnabled`) y los permisos del usuario:

- A la IA se le describen todas, marcando las que no están disponibles.
- Si piden una no disponible, el asistente dice el motivo real («No puedo cargar un
  pedido de preventa: el módulo Preventa no está habilitado en esta farmacia», «tu
  usuario no tiene permiso para eso») y no inventa otro camino.
- El servidor lo vuelve a comprobar y cada servicio aplica sus propios permisos.

**Venta y preventa son cosas distintas** (decisión del usuario): «armame una venta
con…» es `crear_venta`; «pedido de preventa para…» o «tomale un pedido a…» es
`crear_pedido`, sólo con el módulo Preventa. Casi todas las ventas son a consumidor
final: el cliente de una venta es opcional y no se pregunta.

### Consultas

| Pregunta                                                                                                                                                                                                                                                                   | Con qué                                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Saldo de un cliente y compras por pagar                                                                                                                                                                                                                                    | `AccountsService.list` y `dueDates` (como Cuentas corrientes → Vencimientos); lo vencido de todas las sucursales en la primera línea, sin redactar (SISTEMA-137)                            |
| Puntos de un cliente (módulo Puntos)                                                                                                                                                                                                                                       | `PuntosService.cliente`                                                                                                                                                                     |
| Ventas de un período: hoy, ayer, semanas, meses, años, «los últimos 60 días» o fechas dichas                                                                                                                                                                               | Ventas completadas y medios de pago de la sucursal, como Inicio (sin restar devoluciones); con `REPORT_READ`, además Reportes → Resumen de todas las sucursales, con ganancia (SISTEMA-137) |
| Ventas puntuales, como el Historial: la última, las últimas o las más grandes; por número (código interno o factura), cliente, medio de pago, comprobante o anuladas. El período sólo si se nombra: «la última venta» es la última de todas; «la última de hoy», la de hoy | Ventas de la sucursal con su factura o comprobante interno, cliente, origen, total y pagos                                                                                                  |
| Pedidos del catálogo y de preventa; por estado («¿qué pedidos están pendientes?»)                                                                                                                                                                                          | `CatalogOrder` y `PreventaPedidosService` (según módulos y permisos)                                                                                                                        |
| Producto: precio de venta, stock, último costo                                                                                                                                                                                                                             | Precio general (PVP del padrón o manual), lotes de la sucursal, último costo con `COST_READ`                                                                                                |
| Lotes por vencer (90 días)                                                                                                                                                                                                                                                 | `InventoryService.expiring`                                                                                                                                                                 |
| Estado de la caja                                                                                                                                                                                                                                                          | `CashService.list`                                                                                                                                                                          |
| Compras, deuda con proveedores, ofertas                                                                                                                                                                                                                                    | `PurchasesService`, `SupplierPayablesService`, `OffersService`                                                                                                                              |
| Preguntas del negocio (SISTEMA-137)                                                                                                                                                                                                                                        | Las pestañas de Reportes: ver «Preguntas del negocio» abajo                                                                                                                                 |
| «¿Cómo hago…?»                                                                                                                                                                                                                                                             | La guía del sistema                                                                                                                                                                         |

### Operaciones

| Pide                                                         | Qué hace                                                                                                                                                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Venta                                                        | Abre **Ventas** con el carrito cargado (con el control de stock de siempre); cobro, caja y factura se hacen ahí                                                                                        |
| Pedido de preventa (módulo Preventa)                         | Carga el carrito de «Nuevo pedido» del cliente y lo abre directo (sin «Retomar pedido»), con los avisos de lo que falta                                                                                |
| Cobrar a un cliente                                          | Ventana con importe, medio y caja abierta; se registra como «Cobrar» de Cuentas corrientes, imputado a las compras más viejas. Si la sucursal exige caja y no hay una abierta, lo avisa y lleva a Caja |
| Pagar a un proveedor                                         | Pago de Cuentas por pagar                                                                                                                                                                              |
| Cambiar un precio                                            | Ver abajo                                                                                                                                                                                              |
| Publicar, pausar, reanudar o finalizar una oferta; crear una | Acción de la oferta; la nueva se abre en Ofertas precargada                                                                                                                                            |
| Crear o cambiar un cliente o un proveedor                    | Las mismas funciones de Clientes y Proveedores (`PARTY_MANAGE`)                                                                                                                                        |
| Compra escrita en el chat (SISTEMA-137)                      | Proveedor y renglones (cantidad, costo, lote, vencimiento) por el mismo camino que una factura en archivo: abre **Compras → Nueva compra** precargada                                                  |
| Mover stock escrito en el chat (SISTEMA-137)                 | Pide `INVENTORY_MANAGE`; pregunta si es ingreso o ajuste y si suma o resta, como un archivo de mercadería, y abre **Inventario** precargado                                                            |

**Precios en farmacia** (aclaración del usuario): un medicamento vinculado al padrón
vende al **PVP**, que se actualiza solo a las 9 y a las 17; los productos sin PVP
tienen costo y un **precio de venta manual**. Por eso:

- Con PVP del padrón: el asistente no lo cambia; explica que en Productos se le pone un
  aumento sobre el PVP y lleva a Productos.
- Fraccionado: su precio sale del precio base; se cambia en Productos.
- Precio manual: el Precio general se cambia como en el editor de Productos
  (`PATCH …/catalog/products/:id/details` con `priceMinor`).
- Una lista personalizada: como en Listas de precios.

**Precio de un medicamento no cargado** (17/12/2026, SISTEMA-163, pedido del usuario):
si lo que se busca no está entre los productos de la farmacia, el asistente lo busca
en el padrón de medicamentos, igual que el buscador de Inicio, y contesta el PVP de
hasta 5 presentaciones con su laboratorio. Si tampoco está en el padrón, lo dice.
Si lo cargado se encontró sólo con una palabra de la búsqueda («ibuprofeno 600»
encuentra los ACTRON por «ibuprofeno»), muestra el PVP del padrón de lo pedido y,
aparte, lo cargado, sin redactar (SISTEMA-164: antes decía que no había precio).

### Archivos (PDF, Excel, CSV o TXT, hasta 10 MB)

- Factura de proveedor: abre Compras con el archivo en el importador (TXT o CSV: abre
  Nueva compra con los renglones).
- Lista de precios de un proveedor: compara con el último costo y no cambia nada.
- Mercadería para el stock: abre Inventario («Ajustar» o «Recibir») de a un producto;
  el chat pregunta lote y vencimiento.
- Lista de un cliente: pregunta «Como venta» o «Como pedido de preventa» (esto último
  sólo con Preventa).

## Preguntas del negocio (SISTEMA-137)

Portado de DRO-48 de la droguería (pedido del usuario: «la IA de gestión super
pulida»). El asistente contesta las preguntas del negocio («¿cómo venimos este
mes?», «¿qué producto vendo más?», «¿cuál me deja más ganancia?», «¿qué tengo con
poco stock?», «¿qué cliente me debe más?», «¿a qué droguería le compramos más?»)
con **las mismas pestañas de Reportes**, no con consultas propias
(`consultas-reportes.ts`, que usa los servicios de `reports/`):

| Pestaña      | Qué contesta                                                                                                    |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| Resumen      | «¿Cómo venimos?»: ventas netas, ganancia, ticket, más vendidos, categorías, medios de pago, sucursales, alertas |
| Ventas       | Días, hora pico, día de la semana, más vendidos, devoluciones, descuentos, con factura o comprobante interno    |
| Rentabilidad | Ganancia y margen, productos, categorías y laboratorios que más dejan, lo vendido debajo del costo              |
| Productos    | Más vendidos, en alza y en caída, los que no se mueven, Pareto y ABC, laboratorios                              |
| Inventario   | Valor del stock, poco stock y qué reponer, sin stock, próximos a vencer, sobrestock                             |
| Compras      | A qué droguería le compramos, facturas pendientes, calendario de pagos, aumentos de costo, a quién conviene     |
| Clientes     | Clientes que más compran y que más deben (fiado), atraso de la deuda, cobranzas, los que dejaron de comprar     |

- La IA elige hasta 3 pestañas (`temas`) y el período: hoy, ayer, esta semana,
  la pasada, este mes, el pasado, este año, el pasado, cualquier cantidad de días
  hacia atrás («los últimos 60 días», hasta 366; los lee el sistema del mensaje)
  o fechas dichas («en noviembre»). «¿Y en los últimos 60 días?» repite la última
  pregunta de Reportes de la charla con el período nuevo. Sin período, los
  últimos 30 días (como Reportes). Todas las sucursales del usuario; se compara
  con el período anterior.
- Si la IA no la clasifica, el sistema la reconoce por sus palabras
  (`temasPorReglas`) y la manda igual a Reportes.
- **Permisos:** hace falta `REPORT_READ`; Rentabilidad pide además
  `REPORT_PROFIT_READ`, Compras `PURCHASE_READ` y Clientes `ACCOUNT_READ`, como en
  la pantalla. Lo que el rol no ve se dice («tu usuario no tiene permiso para ver
  esta parte»), no se calcula.
- Los pedidos de preventa por preventista y estado están en Ventas sólo si la
  farmacia tiene el módulo Preventa.
- La IA redacta sólo con los números de la pestaña. Si escribe un número que no
  está, se le pide **una vez** que lo corrija; si vuelve a inventar, va el texto
  del sistema. Botón «Ir a Reportes».
- Ruteo: las reglas del mensaje van primero y se suman las pestañas que elige la
  IA. «¿Cómo cargo…?» explica la pantalla aunque nombre algo con datos; «¿cómo
  venimos?» no es una pregunta de «cómo se hace». «¿A qué proveedor le compramos
  más?» va a Reportes → Compras, no a la lista de compras.
- Pedidos por estado: «pendientes» o «sin entregar» son los de preventa
  pendientes y en reparto y los del catálogo por confirmar y confirmados, con la
  cuenta de cada estado.
- Estilo de la redacción: una oración completa con el período, como mucho 12
  renglones y listas de hasta 10. No compara contra un período sin movimiento ni
  deduce lo que no está en los datos.

## Compra o stock escritos (SISTEMA-137)

«Cargá una compra a Droguería del Sur: 100 amoxidal 500 a 1.500, lote A12 vence
05/2027» o «llegaron 20 ibuprofeno 400»: la IA sólo separa los renglones
(`crear_compra`, `mover_stock`). El sistema arma con ellos una tabla como la de un
archivo y sigue **el mismo camino que el clip** (`compraDelArchivo`,
`ingresoDelArchivo`): mismas búsquedas, mismas dudas y mismas pantallas. La
respuesta trae `archivoDeTexto` («lo que escribiste.txt») para que las preguntas
siguientes (ingreso o ajuste, sumar o restar) se contesten como con un archivo.
No se registra nada hasta guardar en la pantalla. La cotización escrita de la
droguería no se portó: la farmacia no tiene cotizaciones.

## Seguir la charla y no entender (SISTEMA-137)

- El saldo de un cliente dice siempre, en la primera línea, cuánto tiene vencido
  (en todas las sucursales, la misma cuenta que frena la venta a cuenta) y desde
  cuándo la compra más atrasada de la sucursal, o que no tiene nada vencido. Si
  no tiene «Permitir seguir comprando con deuda vencida», lo avisa. Va con el
  texto exacto del sistema, sin redactar: en la droguería, al resumirlo, la IA
  dejaba afuera lo vencido.
- Una pregunta corta sobre la cuenta que no nombra al cliente («¿está vencida?»,
  «¿y cuánto debe?», «¿cuánto fiado tiene?») toma el cliente más reciente de la
  charla, aunque la IA no ande (`esSeguimientoDeCuenta` y `clienteDeLaCharla` en
  `asistente-gestion-reglas.ts`).
- Cuando no entiende contesta corto y pide decirlo de otra forma
  (`NO_TE_ENTENDI`); un saludo también (`SALUDO`). La lista entera de lo que hace
  va sólo si se pide («ayuda», «¿qué podés hacer?», `pideLaAyuda`).
- El saludo va **sólo** a un saludo suelto (`esSaludo`: «hola», «buen día»,
  «¿cómo andás?»), y «gracias», «dale» reciben `DE_NADA` (SISTEMA-146). Si la IA
  llama «ayuda» o «desconocida» a una pregunta de verdad, la guía del sistema la
  contesta cuando habla del tema (`como_hago`); si no, `NO_TE_ENTENDI`. Antes,
  «necesito cargar un proveedor nuevo, ¿me enseñás?» recibía el «¡Hola!».
- «¿Cómo se hace?» se reconoce en cualquier parte del mensaje, no sólo al
  principio: «…¿me enseñás?», «no sé cómo…», «quiero saber cómo…», «cómo
  cargo/creo/abro…» (`preguntaComoSeHace`, SISTEMA-146). Tolera los tipeos más
  comunes («comoo cargo una conpra», «kaja»: `sinTipeos`), también en la guía.
- Si la IA dice «ayuda» a «quiero crear un cliente», es un alta igual, y «¿María
  Gómez tiene algo vencido?» tomado como lotes de un producto va al saldo si el
  nombre es de un cliente (SISTEMA-146).

## Sin IA y prueba con frases reales (SISTEMA-146)

- Las correcciones que no consultan la base están en `correcciones-sin-base.ts`
  (`siPreguntaComoSeHace`, `siNoQuedoClaro`, `entenderSinIa`): las usa el
  servicio y también la prueba, así se mide lo mismo que contesta el asistente.
- Cuando la IA no contesta o devuelve algo roto (pasa con los servicios
  gratuitos, sobre todo con muchos mensajes seguidos), `entenderSinIa` lee igual
  una venta o un pedido escritos, un alta o un cambio de datos y las consultas
  comunes (`consultaPorReglas`): saldo y puntos de un cliente, deuda con un
  proveedor, últimas ventas, cuánto se vendió, la caja, ofertas, vencimientos,
  compras, precio y stock de un producto y las preguntas de Reportes. Antes
  contestaba «Los servicios de IA no respondieron».
- También lee sin IA las tareas (`acciones-sin-ia.ts`, SISTEMA-215): cobrarle a un
  cliente, pagarle a un proveedor, cambiar un precio, una oferta, el stock y una compra
  dictada; los saludos, y las preguntas de uso que contesta la guía. Exige la forma
  completa del pedido y, si duda, no entiende. Una prueba sin internet pasa todas las
  frases reales y falla si alguna se toma por una tarea que no es.
- `frases-reales.ts` tiene 187 frases de todos los rubros, con lo
  que tiene que entender. `prueba-ia-real.spec.ts` las pasa por la IA real
  (tarda unos minutos; no corre en `pnpm test`):
  `$env:PRUEBA_IA_REAL = "1"; pnpm --filter @gestion/api exec jest prueba-ia-real`.
  Toma las claves de `.cache/docker-local/asistente-ia.env`, muestra cada frase
  que entendió mal y falla debajo del 97 %. `PRUEBA_IA_PARTE="2/3"` corre una parte
  (alrededor de un minuto); van de a una, porque comparten el límite de los servicios
  gratuitos. El 28/12/2026 entendió 185 de 187. Cada pregunta mal contestada en el
  uso diario se suma a la lista.
- Cada ambiente (PC, test/preprod, producción) contesta igual sólo si tiene los
  mismos servicios de IA configurados (`CHAT_IA_*`, ver arriba); sin ellos queda
  lo que se entiende sin IA.
- Si la IA pasa el cliente con texto de más, la búsqueda toma el cliente cuyo
  nombre entero está adentro (`coincidencias`).
- La IA a veces toma «¿cuánto debe Juan Pérez?» como un cobro o como deuda con un
  proveedor. Se corrige antes de responder: un «cobro» sin importe ni verbo de
  cobrar que pregunta por la cuenta va al saldo; una «deuda o pago a proveedor»
  sin importe ni verbo de pagar, con el nombre de un cliente que no es proveedor,
  también.

## Guía del sistema (`guia-del-sistema.ts`)

Escrita de nuevo para farmacia: cada botón, pestaña y campo entre «» está copiado del
código de `apps/web` (Ventas, Caja, Clientes, Cuentas corrientes, Proveedores,
Compras, Cuentas por pagar, Productos, Listas de precios, Inventario, Ofertas,
Transferencias, Preventa, Catálogo online, Reportes, Organización, Usuarios y permisos)
y, desde SISTEMA-215, Tesorería, Contabilidad, Mascotas, Trabajos de óptica, talles y
colores, etiquetas, Redondeo, Stock mínimo, Puntos, Juegos, Seguimientos, Facturación,
Mercado Pago, Mi cuenta y Sin internet. Las secciones de un módulo apagado o de otro
rubro no se usan. **Si cambia un botón en la web, hay que cambiarlo también en la
guía**: la prueba busca cada «botón» en `apps/web/src` y falla si no existe.

## Habilitación en dos niveles

- `Organization.iaCatalogoEnabled` e `Organization.iaGestionEnabled`: los prende el
  superadmin en Plataforma → Módulos («IA del catálogo» e «IA de la gestión»), con
  auditoría `PLATFORM_IA_CATALOGO_*` / `PLATFORM_IA_GESTION_*`.
- `Organization.asistenteGestionActivo`: lo prende la farmacia en Organización →
  Datos generales → «Asistente con IA» (`ORGANIZATION_MANAGE`, auditado
  `ASISTENTE_GESTION_ACTIVADO` / `_DESACTIVADO`). Ahí también se le enseñan respuestas
  (hasta 60) y se ven las preguntas que no supo contestar.

## Servicios de IA

Cadena de hasta 10 servicios compatibles con `/chat/completions` (Z.ai, Cloudflare,
Groq, NVIDIA, Gemini, OpenRouter…), en `apps/api/src/ia/ia-cadena.ts`. El asistente
lee `GESTION_IA_*` y, sin ellas, los `CHAT_IA_*` del chat del catálogo. 10 segundos
por mensaje entre entender y redactar; 20 mensajes por minuto por usuario.

Desde SISTEMA-164 la IA tiene que responder siempre rápido: Groq (dos cuentas) es
el primer servicio en el archivo de claves, después Gemini, Z.ai y Nemotron de
NVIDIA (sin razonar, 1 a 3 s: con `RAZONAMIENTO=no` en OpenRouter se manda su
campo `reasoning`). Z.ai gratis, que era el primero desde SISTEMA-137,
quedó contestando 429 «sobrecargado». Si un servicio no contesta en 1,5 s se le
pide también al siguiente y vale la primera respuesta (`RELEVO_MS`); cada mensaje
tiene 10 s en total (`PLAZO_DEL_CHAT_MS`) y, si no alcanza, va la respuesta del
sistema. Un servicio que rechaza la clave (401 o 403) se
saltea 15 minutos en lugar de probarlo en cada mensaje. Si la IA, al redactar,
saca los precios que traen los datos, se le pide una vez que los ponga y, si no,
va el texto del sistema (SISTEMA-164).

- PC (Docker): `.cache/docker-local/asistente-ia.env` (fuera de git), las mismas
  credenciales que la droguería.
- Test: las mismas de la PC. Producción: claves propias (tres cuentas de Groq, tres de
  Gemini y tres de OpenRouter), en `.cache/produccion/ia-produccion.env`. Se cargan con
  `scripts/sincronizar-entorno.ps1` (ver [Publicar producción](PUBLICAR_PRODUCCION.md)).
  Sin ellas, el panel avisa que no hay IA configurada.
- Privacidad: al servicio viajan el mensaje, la charla y los datos de la respuesta.
  Los planes gratuitos pueden usarlos para entrenar.

## Código

- Preguntas del negocio: `apps/api/src/asistente-gestion/consultas-reportes.ts`
  (períodos, pestañas y cada reporte pasado a texto).
- API: `apps/api/src/asistente-gestion/` (controlador
  `organizations/:organizationId/asistente-gestion`), `apps/api/src/ia/ia-cadena.ts`.
- Contratos: `packages/contracts/src/asistente-gestion.ts`.
- Web: `asistente-gestion.tsx`, `asistente-gestion-borrador.tsx`,
  `asistente-gestion-config.tsx`, `aprendizaje-asistente.tsx`,
  `lib/asistente-gestion*.ts`, `lib/importes-asistente.ts`, `lib/cola-inventario.ts`;
  enganches en Ventas, Preventa, Clientes, Proveedores, Compras, Ofertas e Inventario.
- Tests: `asistente-gestion/*.spec.ts`, `test/asistente-gestion.integration.spec.ts`
  y los de la web.
