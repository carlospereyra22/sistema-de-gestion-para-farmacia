# Asistente con IA de la gestión (SISTEMA-135)

Traído de la droguería (DRO-46 y DRO-47, `gestiona-ar/sistema-de-drogueria`) y
adaptado a farmacia el 09/12/2026. Pedido del usuario: que la IA conteste preguntas
y prepare tareas **sin inventar nada**, con lo que farmacia realmente tiene. Lo que
farmacia no tiene (cotizaciones, remitos, reparto de la droguería) no se trajo.

Se ve como el chat del catálogo: botón redondo flotante abajo a la derecha y una
ventanita de chat, en todas las pantallas.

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

| Pregunta                                                                                                                                                                                                                                                                   | Con qué                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Saldo de un cliente y compras por pagar                                                                                                                                                                                                                                    | `AccountsService.list` y `dueDates` (como Cuentas corrientes → Vencimientos)                 |
| Puntos de un cliente (módulo Puntos)                                                                                                                                                                                                                                       | `PuntosService.cliente`                                                                      |
| Ventas de un período (sucursal)                                                                                                                                                                                                                                            | Ventas completadas y medios de pago, como Inicio (sin restar devoluciones)                   |
| Ventas puntuales, como el Historial: la última, las últimas o las más grandes; por número (código interno o factura), cliente, medio de pago, comprobante o anuladas. El período sólo si se nombra: «la última venta» es la última de todas; «la última de hoy», la de hoy | Ventas de la sucursal con su factura o comprobante interno, cliente, origen, total y pagos   |
| Pedidos del catálogo y de preventa                                                                                                                                                                                                                                         | `CatalogOrder` y `PreventaPedidosService` (según módulos y permisos)                         |
| Producto: precio de venta, stock, último costo                                                                                                                                                                                                                             | Precio general (PVP del padrón o manual), lotes de la sucursal, último costo con `COST_READ` |
| Lotes por vencer (90 días)                                                                                                                                                                                                                                                 | `InventoryService.expiring`                                                                  |
| Estado de la caja                                                                                                                                                                                                                                                          | `CashService.list`                                                                           |
| Compras, deuda con proveedores, ofertas                                                                                                                                                                                                                                    | `PurchasesService`, `SupplierPayablesService`, `OffersService`                               |
| «¿Cómo hago…?»                                                                                                                                                                                                                                                             | La guía del sistema                                                                          |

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

**Precios en farmacia** (aclaración del usuario): un medicamento vinculado al padrón
vende al **PVP**, que se actualiza solo a las 9 y a las 17; los productos sin PVP
tienen costo y un **precio de venta manual**. Por eso:

- Con PVP del padrón: el asistente no lo cambia; explica que en Productos quedaría fijo
  a mano y lleva a Productos.
- Fraccionado: su precio sale del precio base; se cambia en Productos.
- Precio manual: el Precio general se cambia como en el editor de Productos
  (`PATCH …/catalog/products/:id/details` con `priceMinor`).
- Una lista personalizada: como en Listas de precios.

### Archivos (PDF, Excel, CSV o TXT, hasta 10 MB)

- Factura de proveedor: abre Compras con el archivo en el importador (TXT o CSV: abre
  Nueva compra con los renglones).
- Lista de precios de un proveedor: compara con el último costo y no cambia nada.
- Mercadería para el stock: abre Inventario («Ajustar» o «Recibir») de a un producto;
  el chat pregunta lote y vencimiento.
- Lista de un cliente: pregunta «Como venta» o «Como pedido de preventa» (esto último
  sólo con Preventa).

## Guía del sistema (`guia-del-sistema.ts`)

Escrita de nuevo para farmacia: cada botón, pestaña y campo entre «» está copiado del
código de `apps/web` (Ventas, Caja, Clientes, Cuentas corrientes, Proveedores,
Compras, Cuentas por pagar, Productos, Listas de precios, Inventario, Ofertas,
Transferencias, Preventa, Catálogo online, Reportes, Organización y Administración).
Las secciones de un módulo apagado no se usan. **Si cambia un botón en la web, hay
que cambiarlo también en la guía.**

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
lee `GESTION_IA_*` y, sin ellas, los `CHAT_IA_*` del chat del catálogo. 25 segundos
por mensaje entre entender y redactar; 20 mensajes por minuto por usuario.

- PC (Docker): `.cache/docker-local/asistente-ia.env` (fuera de git), las mismas
  credenciales que la droguería.
- Test y producción: hay que cargar las variables en el servidor (no se hizo en
  SISTEMA-135). Sin ellas, el panel avisa que no hay IA configurada.
- Privacidad: al servicio viajan el mensaje, la charla y los datos de la respuesta.
  Los planes gratuitos pueden usarlos para entrenar.

## Código

- API: `apps/api/src/asistente-gestion/` (controlador
  `organizations/:organizationId/asistente-gestion`), `apps/api/src/ia/ia-cadena.ts`.
- Contratos: `packages/contracts/src/asistente-gestion.ts`.
- Web: `asistente-gestion.tsx`, `asistente-gestion-borrador.tsx`,
  `asistente-gestion-config.tsx`, `aprendizaje-asistente.tsx`,
  `lib/asistente-gestion*.ts`, `lib/importes-asistente.ts`, `lib/cola-inventario.ts`;
  enganches en Ventas, Preventa, Clientes, Proveedores, Compras, Ofertas e Inventario.
- Tests: `asistente-gestion/*.spec.ts`, `test/asistente-gestion.integration.spec.ts`
  y los de la web.
