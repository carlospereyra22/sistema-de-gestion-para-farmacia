# Reportes interactivos - plan de tareas

Especificacion completa: `docs/REPORTS_INTERACTIVE_SPEC.md`.
Referencias visuales (no versionadas, ~12 MB): `C:\reportes\REFERENCIAS_VISUALES\`.
Las imagenes son guia de composicion; los colores son los del sistema (verde/teal
`#087f70`, `#008b7c`, `#31826a`, bordes `#dce7ef`, cards como `.cash-card`), no el
verde de las imagenes ni el azul `#315da8` que usa hoy la pantalla de Reportes.

## Animación del Resumen (SISTEMA-87, 11/11/2026)

La primera vez que se abre Reportes en la sesión del navegador, los KPI suben desde 0 y
las tarjetas y los paneles aparecen de a uno (`reportes-animado`, `reportes-entrada` en
`index.css`); los gráficos se dibujan con la animación de ECharts (`conAnimacion`). Las
entradas siguientes muestran todo directo; un cambio de filtros sólo hace una transición
corta en los gráficos. Sin conexión, con la copia guardada o con "reducir movimiento" no
hay animación. Lógica en `lib/animacion-reportes.ts`.

### Movimiento afinado (SISTEMA-90, 11/11/2026)

Sólo presentación: no cambia datos, cálculos, consultas ni la API.

- **Tiempos centralizados** en `MOVIMIENTO` (`lib/animacion-reportes.ts`).
- **KPI**: cuentan desde 0 en 2,3 s con `easeOutPower` (`1 - (1 - t)^3,2`: al 35 % del
  tiempo ya recorrió ~75 %, después desacelera sin saltos), escalonados 65 ms. Los cuadros
  intermedios se redondean al centavo; el último muestra el dato original exacto. El lector
  de pantalla lee sólo el valor final. Un 0 real no se anima.
- **Cambio de filtros**: el Resumen sigue mostrando lo anterior (atenuado, con
  "Actualizando…" si tarda más de 150 ms) en vez del esqueleto; al llegar lo nuevo los
  números van del valor visible al nuevo en 700 ms y los gráficos interpolan en 500 ms.
  Con error o de otra organización nunca se muestra lo viejo.
- **Primera entrada a pantalla** (`useEntrada`, `IntersectionObserver` al 12 %): cada
  tarjeta/panel lleva `data-entrada` (`pendiente` → `entrando` → `lista`); sólo en
  `entrando` hay animación CSS, así los widgets de abajo aparecen cuando se ven y un
  filtro, una página o un re-render no repiten nada. Los gráficos se montan recién ahí.
- **Gráficos** (`opcionAnimada`, ECharts): la línea se dibuja de izquierda a derecha en
  2,1 s y la comparativa, punteada, 250 ms después. Las barras crecen desde el eje en
  1,6–1,9 s con desfase de 50–90 ms según cantidad. Desde el 13/11/2026 (SISTEMA-105, pedido
  del usuario) usan la misma curva que los números (`easeOutPower`: rápido y después más
  lento); como ECharts hace aparecer cada punto de la línea a ritmo constante según su X,
  el retraso de cada punto se calcula con la inversa de la curva (`tiempoParaLlegar`) para
  que aparezca cuando el trazo llega. Todo termina antes de 2,5 s. Ejes y escalas no se
  tocan. Cada barra lleva su nombre: al cambiar filtros ECharts la reconoce y la anima
  desde su largo anterior.
- **Reportes oculto** (SISTEMA-105): al ir a otra página Reportes queda montado pero
  oculto y sus gráficos miden 0. Antes se achicaban a 0 con animación y al volver se
  agrandaban ("van para atrás y vuelven"). `ajusteDeTamano` ignora el tamaño 0 y, al
  volver, sólo ajusta si el tamaño cambió mientras tanto, sin animación.
- **Tablas, alertas y cierres**: las filas aparecen con 3 px y 200 ms (tope 180 ms de
  desfase) sólo en la primera entrada; sus cifras nunca cuentan. Los tres totales de
  cierres cuentan 2,1 s con su signo real. Las alertas tienen hover de 1 px.
- **Pestañas**: el contenido entra con 220 ms al cambiar de pestaña (no en la primera carga).
- CSS con `backwards` (no `both`): al terminar no queda transformación que tape tooltips.

## Punto de partida (31/10/2026)

- API: `apps/api/src/reports/` con `GET .../branches/:branchId/reports/summary` y
  `.../detail?from&to`. Permiso `REPORT_READ`. Solo una sucursal por consulta.
- Web: funcion `Reports` dentro de `apps/web/src/workspace-shell.tsx` (una pantalla,
  4 KPIs, top productos, medios de pago). Sin libreria de graficos.

## Mapa de metricas (SISTEMA-2, 31/10/2026)

Fuente unica para todas las pestanas: tarjetas, graficos, tablas y exportaciones usan
estas definiciones. Tipos compartidos en `packages/contracts/src/reports.ts`.

### Reglas comunes

- **Periodo**: `from`/`to` son fechas civiles de Argentina, ambas inclusivas para el
  usuario. La API consulta `[from 00:00 -03:00, to+1 00:00 -03:00)`. Por defecto,
  ultimos 30 dias. Rango maximo 366 dias.
- **Comparacion**: `previous` = periodo anterior de igual duracion; `yearAgo` = mismas
  fechas del ano anterior; `none`. Si el valor anterior es 0 o falta, `changePct` es
  `null` y la UI muestra "Sin base de comparacion".
- **Sucursal**: `branchId` de una sucursal autorizada o `"all"`. `"all"` = sucursales
  activas del usuario (`UserBranch`) al momento de consultar: una sucursal nueva aparece
  sola. La UI muestra "Todas las sucursales" + nombres solo si hay 2 o mas; con 1, su
  nombre.
- **Dinero**: centavos enteros como string (`"123456"` = $1.234,56), como el resto de la
  API. Nunca float. Formato `es-AR`/ARS solo en la UI.
- **Ventas validas**: `Sale.status = COMPLETED`, fecha `completedAt`. `DRAFT` y
  `CANCELLED` (anuladas) se excluyen siempre.
- **Unidades**: `SaleItem.quantity` esta en la unidad de venta de cada producto
  (`Product.saleUnit`: caja, blister o unidad). No hay conversion: la UI dice "unidades
  de venta".

### Ventas

| Metrica              | Formula y fuente                                                                                                                                                                                               | Limitacion                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Ventas brutas        | `Σ SaleItem.unitPriceMinor × quantity` de ventas validas                                                                                                                                                       | `unitPriceMinor` ya incluye el descuento especial por producto |
| Descuentos           | `Σ SaleItem.discountMinor`. Incluye el descuento general, que la web reparte en las lineas (`apps/web/src/lib/sale-discount.ts`)                                                                               | No se separa descuento de linea y descuento general            |
| Ventas facturadas    | `Σ Sale.totalMinor` = brutas − descuentos                                                                                                                                                                      |                                                                |
| Devoluciones         | Por `CustomerReturnItem`: `(unitPriceMinor × quantity − discountMinor) × cantidadDevuelta / quantity` del `SaleItem`. Fecha `CustomerReturn.createdAt`: se restan en el periodo en que ocurren                 | No guardan importe; se calcula con el precio neto de la linea  |
| **Ventas netas**     | Ventas facturadas − devoluciones del periodo                                                                                                                                                                   |                                                                |
| Tickets              | Cantidad de ventas validas. Una venta devuelta por completo sigue contando                                                                                                                                     |                                                                |
| Ticket promedio      | Ventas facturadas / tickets; `null` sin tickets                                                                                                                                                                |                                                                |
| Unidades vendidas    | `Σ SaleItem.quantity` de lineas con producto, menos unidades devueltas                                                                                                                                         | Mezcla cajas, blisteres y unidades                             |
| Ventas por dia/hora  | Ventas facturadas por `completedAt` en hora de Argentina                                                                                                                                                       |                                                                |
| Ventas por medio     | `Σ SalePayment.amountMinor` por `method`, restando el vuelto al efectivo: `vuelto = Σ pagos − Sale.totalMinor`. `ACCOUNT` = vendido a cuenta corriente, no es cobro. La suma de los medios = ventas facturadas | Ver nota del vuelto abajo                                      |
| Por categoria / lab. | Linea neta (`unitPriceMinor × quantity − discountMinor`) por `Product.categoryId` / `laboratoryId`. El filtro de categoria incluye descendientes                                                               | Conceptos manuales (sin producto) van a "Sin producto"         |
| Por sucursal         | `Sale.branchId` de la venta, no la sucursal actual del usuario                                                                                                                                                 |                                                                |
| Por vendedor         | **No disponible**: `Sale` no guarda quien vendio                                                                                                                                                               | Requiere registrar el dato a futuro                            |

Nota del vuelto (probado 31/10/2026 en local): `SalePayment` guarda lo que entrego el
cliente. El vuelto se registra aparte: `CashMovement` OUT con caja abierta, o
`CashPendingCollection.changeMinor` sin caja. Venta de $1.980 pagada con $2.000: la
pantalla actual de Reportes muestra Facturacion $1.980 y Efectivo $2.000. Los reportes
nuevos usan la formula de arriba. La pantalla vieja queda sin corregir hasta que se
reemplace.

### Rentabilidad

| Metrica             | Formula y fuente                                                                                     | Limitacion                                                                                                               |
| ------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Costo de ventas     | `Σ ProductLot.unitCostMinor × SaleItem.quantity` via `SaleItem.lotId`, menos el costo de lo devuelto | **Estimado**: usa el costo actual del lote (si se corrigio, el corregido). Lineas sin lote no tienen costo y se excluyen |
| Ganancia bruta      | Ventas netas con costo − costo de ventas                                                             | No es ganancia neta: no descuenta sueldos, alquiler ni impuestos                                                         |
| Margen bruto %      | Ganancia bruta / ventas netas con costo × 100. Ponderado por importe, nunca promedio de porcentajes  |                                                                                                                          |
| Cobertura de costo  | Ventas netas con costo / ventas netas × 100. Indica cuanto de la venta tiene costo conocido          |                                                                                                                          |
| Ganancia por ticket | Ganancia bruta / tickets                                                                             |                                                                                                                          |
| Variacion de margen | Margen actual − margen anterior en **puntos porcentuales** (`pp`), separada de la variacion %        |                                                                                                                          |

### Productos

| Metrica           | Formula y fuente                                                                                                                                   | Limitacion                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Productos activos | `Product.active = true`, sin los archivados de la sucursal (`ProductBranchState`)                                                                  |                                     |
| Top vendidos      | Por unidades, ventas netas o ganancia (selector), nunca mezclados                                                                                  |                                     |
| Sin movimiento    | Productos activos con stock > 0 sin ventas en los ultimos **N dias** (por defecto 30, editable)                                                    |                                     |
| Rotacion          | Unidades vendidas / stock promedio del periodo, reconstruido con `InventoryMovement`. Si no se puede, usa el stock actual y se rotula "aproximada" | Aproximada hasta validar el calculo |

### Inventario

| Metrica               | Formula y fuente                                                                                                                     | Limitacion                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| Stock actual          | `Σ ProductLot.quantity` por producto y sucursal. Fisico incluye vencidos; vendible los excluye                                       |                                                      |
| Valor del stock       | `Σ ProductLot.quantity × unitCostMinor`. Valor a costo, no a precio de venta                                                         |                                                      |
| Stock bajo            | Stock vendible > 0 y ≤ umbral (por defecto **5**, editable)                                                                          | No existe minimo por producto; el umbral es uno solo |
| Sin stock             | Productos activos de la sucursal con stock vendible = 0                                                                              |                                                      |
| Vencidos / por vencer | Lotes con `quantity > 0`: vencido si `expiresAt` < hoy; por vencer dentro de la ventana (30/60/90; por defecto 90, igual que Ventas) | Lotes sin vencimiento no cuentan                     |
| Evolucion del stock   | Solo si se reconstruye con `InventoryMovement` (fuente historica). Si no, "Historico no disponible"                                  | A validar en la pestana Inventario                   |
| Deposito              | **No disponible**: no hay depositos dentro de una sucursal                                                                           |                                                      |

### Compras y proveedores

| Metrica                | Formula y fuente                                                                                                                               | Limitacion                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Compras recibidas      | `Σ PurchaseReceiptItem.quantity × unitCostMinor` por `PurchaseReceipt.createdAt`. Metrica principal: lo que entro                              | No incluye pedidos sin recibir          |
| Facturado proveedores  | `Σ SupplierPayableInvoice.amountMinor` por `issuedOn`. Se muestra separado de lo recibido; nunca se suman                                      | Solo facturas cargadas en el sistema    |
| Facturas pendientes    | Por cuota: `SupplierPayableDue.amountMinor − Σ allocations` de pagos con `voidedAt = null`. Vencida si `dueOn` < hoy (vence hoy no es vencida) |                                         |
| Recepciones pendientes | Por `PurchaseItem`: `orderedQuantity − receivedQuantity − cancelledQuantity` > 0, en compras `ORDERED` o `PARTIALLY_RECEIVED`                  |                                         |
| Aumento de costo       | Por producto: ultimo `PurchaseReceiptItem.unitCostMinor` del periodo vs. ultimo anterior al periodo                                            | Solo productos con recepciones en ambos |
| Proveedores activos    | Proveedores con al menos una recepcion o factura en el periodo                                                                                 |                                         |

### Clientes y cuentas corrientes

| Metrica                | Formula y fuente                                                                                                                                                | Limitacion                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Clientes con compras   | Clientes distintos con ventas validas en el periodo                                                                                                             |                                                         |
| Saldo cuenta corriente | `Σ DEBIT − Σ CREDIT` de `CustomerAccountMovement`, por cliente y sucursal del movimiento                                                                        |                                                         |
| Clientes con deuda     | Clientes con saldo > 0                                                                                                                                          |                                                         |
| Cobrado en el periodo  | `Σ CREDIT` **con `paymentMethod`** por `createdAt`. Los creditos sin medio son anulaciones o notas de credito fiscales: bajan la deuda pero no son cobros       |                                                         |
| Antiguedad de saldos   | Saldo pendiente por venta segun `Sale.accountDueDate`: al dia, 1–30, 31–60, 61–90, 91–120 y >120 dias de atraso. Atrasada desde el dia siguiente al vencimiento | Ventas sin fecha de vencimiento van a "Sin vencimiento" |
| Top clientes           | Ventas facturadas por `Sale.customerId`. No suma cobros                                                                                                         |                                                         |
| Tipo de cliente        | **No disponible**: no existe clasificacion de clientes                                                                                                          |                                                         |

Privacidad: DNI, CUIT y telefono no se muestran en vistas generales ni exportaciones.

### Permisos

| Que se ve                                                    | Permiso                                                          |
| ------------------------------------------------------------ | ---------------------------------------------------------------- |
| Reportes de ventas, productos e inventario                   | `REPORT_READ` (existente)                                        |
| Costos, ganancia y margen (Rentabilidad y columnas de costo) | Nuevo `REPORT_PROFIT_READ`: "Ver costos y ganancias en reportes" |
| Compras y proveedores                                        | `REPORT_READ` + `PURCHASE_READ` (existente)                      |
| Clientes y cuentas corrientes                                | `REPORT_READ` + `ACCOUNT_READ` (existente)                       |
| Exportar                                                     | Nuevo `REPORT_EXPORT`: "Exportar reportes"                       |

Los permisos nuevos se crean en SISTEMA-3 (migracion `20261031000000_report_permissions`,
seed y bootstrap de produccion) y se asignan a OWNER y ADMIN; el dueno los ajusta por
rol en Configuracion → Roles y permisos.

## API base (SISTEMA-3)

- Rutas nuevas a nivel organizacion: `organizations/:organizationId/reports/...`, solo
  con `JwtAccessGuard`. No usan `BranchAccessGuard` porque pueden abarcar varias
  sucursales: cada endpoint llama a `ReportAccessService.scope()`, que valida permiso y
  sucursales contra `UserBranch`. Las rutas viejas
  `organizations/:organizationId/branches/:branchId/reports/{summary,detail}` siguen
  igual (las usa Inicio).
- `GET organizations/:organizationId/reports/filter-options` → `ReportFilterOptions`:
  sucursales activas asignadas, categorias, laboratorios, proveedores (solo con
  `PURCHASE_READ`) y `access` con lo que el usuario puede ver.
- `ReportFiltersQuery` (`apps/api/src/reports/report-filters.dto.ts`): DTO comun de
  filtros para los endpoints de cada pestana. Listas como `?categoryIds=a,b`.
- `parseReportPeriod` (`report-period.ts`): fechas → `[start, end)` en hora de
  Argentina, periodo de comparacion, validaciones (400 con mensaje en espanol): fecha
  invalida, Desde > Hasta, Hasta futura, mas de 366 dias.
- Errores: sin `REPORT_READ` o sucursal no autorizada → 403.
- Tests: `report-period.spec.ts` y `test/report-access.integration.spec.ts`
  (aislamiento entre sucursales y organizaciones, sucursal nueva, inactivas, permisos).

## Web base (SISTEMA-4)

- `reports-workspace.tsx`: titulo "Reportes" en la barra superior (sin encabezado
  grande), 7 pestanas compactas (las restringidas muestran candado), barra de filtros y
  contenido de la pestana activa. La vista vive en la URL: `seccion` (pestana),
  `periodo`, `desde`, `hasta`, `sucursal`, `comparar`; al cambiar de pantalla se borran.
- `report-filters-bar.tsx`: periodo (Hoy … Este ano, Personalizado), Desde/Hasta siempre
  editables (al tocarlas pasa a Personalizado y aplica si el rango es valido), sucursal
  ("Todas las sucursales" solo con 2 o mas), comparar con y Restablecer. Usa el
  desplegable del sistema (`ProductFilterSelect`), no el `select` nativo.
- Componentes: `report-kpi.tsx` (valor, variacion con color segun si subir es bueno,
  ayuda de la formula, "estimado"), `report-states.tsx` (vacio, error con reintento,
  carga), `report-chart.tsx` (ECharts). Logica en `lib/report-view.ts`,
  `lib/report-format.ts`, `lib/report-chart-theme.ts`, `lib/reports-api.ts`.
- Durante SISTEMA-4 el Resumen mostro la vista anterior; SISTEMA-5 la reemplazo
  (`report-legacy-overview.tsx` se elimino). `reports/detail` queda sin uso en la web
  (sigue existiendo; `unitsSold` se agrego ahi en SISTEMA-4).
- **ECharts** (`echarts@6.1.0`, Apache-2.0): imports modulares y carga diferida; queda
  en su propio archivo (`report-chart-*.js`) que se descarga solo al abrir Reportes.
  Produccion: no requiere instalacion manual. `Publicar Produccion.cmd` lo instala con
  `pnpm install --frozen-lockfile` y lo incluye en el build de `SUBIR-A-NETLIFY`; el
  servidor Oracle instala solo dependencias de la API. Despues de traer el cambio,
  cada desarrollador corre `pnpm install` una vez.

## Pestana Resumen (SISTEMA-5)

- API `GET organizations/:organizationId/reports/overview` (`report-overview.service.ts`),
  filtros `from`, `to`, `branchId`, `comparison`, `lowStockThreshold`,
  `expiryWindowDays`; otros filtros devuelven 400. Sumas en PostgreSQL con
  `Prisma.sql` parametrizado; todo sale de las mismas consultas por sucursal, por eso
  KPIs, tabla por sucursal, evolucion y categorias concilian.
- KPIs: Ventas netas (facturado − devoluciones del periodo), Ganancia bruta estimada
  (solo con `REPORT_PROFIT_READ`; si falta, no viaja), Ticket promedio (facturado /
  tickets) y Unidades vendidas, con variacion contra el periodo comparado. Aviso de
  cobertura cuando parte de la venta no tiene costo de lote.
- Graficos: evolucion de ventas **netas** por dia (hasta 92 dias) o por mes, con el
  periodo anterior punteado; medios de pago en barras sobre lo **facturado** (vuelto
  restado del efectivo; la suma = facturado, no las netas); ventas netas por categoria;
  top 10 productos por unidades netas.
- Tablas: resumen por sucursal (solo con 2 o mas sucursales), alertas de inventario
  (vencidos, por vencer en 90 dias, stock bajo ≤ 5; estado actual) y cierres de caja
  por dia y mes con paginado (`report-cash-closures.ts`, compartido con la vista vieja).
- Web: `report-overview.tsx` (`ReportOverviewTab` carga, `ReportOverviewContent`
  muestra), `report-cash-closures.tsx`, `lib/report-charts.ts`. Tooltip de ayuda
  `ReportHelp` con el estilo del sistema.
- Tests: `report-math.spec.ts`, `test/report-overview.integration.spec.ts` (pago mixto
  con vuelto, devolucion, anulada, 23:59 vs 00:00, dos sucursales, periodo anterior,
  cierre de caja, permisos), `report-overview.test.tsx`, `lib/report-charts.test.ts`.
- Datos de demostracion: para probar localmente se cargaron ventas demo (mayo a
  octubre 2026, marca `DEMO`, "Sucursal Norte (demo)") con un script fuera del repo.
  No forman parte del sistema ni de las migraciones.

## Pestana Ventas (SISTEMA-115, 22/11/2026)

- API `GET organizations/:organizationId/reports/sales` (`report-sales.service.ts`),
  filtros `from`, `to`, `branchId`, `comparison` y `granularity` (`day`, `week`,
  `month`; `hour` da 400 porque las horas tienen su grafico). Otros filtros dan 400.
- **Mismas consultas que el Resumen**: `report-sales-data.ts` (`ReportSalesData`)
  tiene totales por sucursal, tendencia, categorias y medios de pago; las dos
  pestanas lo usan, asi Ventas netas, ticket promedio, unidades y medios de pago
  coinciden siempre (el test de integracion lo compara).
- KPIs: Ventas netas, Tickets, Ticket promedio y Unidades vendidas, con variacion.
- Lectura rapida (`report-sales-insights.ts`): hora pico y dia de la semana mas
  fuerte (sobre lo facturado), sucursal que mas vende (solo con 2 o mas),
  descuentos otorgados y devoluciones con su variacion y su % sobre lo facturado,
  y unidades por ticket.
- Graficos: evolucion de ventas netas por dia, semana (desde el lunes) o mes, con
  tickets en el tooltip y el periodo comparado punteado; con 2 o mas sucursales,
  "Por sucursal" muestra una linea por sucursal (hasta 8, las que mas venden);
  medios de pago en torta (sobre lo facturado); ventas por hora (columnas, con el
  periodo comparado); mapa de calor dia de la semana x hora (facturado y tickets);
  categorias por importe o unidades.
- Hora y dia de la semana usan lo **facturado** por la hora local de cobro: las
  devoluciones no tienen hora de venta. Por eso suman lo facturado, no las netas.
- Tabla por sucursal (con 2 o mas): ventas netas, variacion contra el periodo
  comparado, tickets, ticket promedio, unidades y %.
- Web: `report-sales.tsx`. Piezas comunes de todas las pestanas en
  `report-panel.tsx` (`ReportPanel`, `ReportPanelChart`, `ReportSegmented`,
  `ReportWarnings`, `ReportUpdatingFrame`) y `lib/use-report-result.ts` (carga con
  "Actualizando..." y la entrada animada de la sesion). Graficos en
  `lib/report-charts-ventas.ts`; animaciones nuevas `torta` y `mapa` en
  `lib/animacion-reportes.ts`, con la misma curva que el resto.
- Solo con conexion: sin internet avisa en vez de mostrar datos viejos.
- Pendiente para la tarea de Interaccion: filtros cruzados (clic en una hora o
  medio de pago) y detalle de tickets.

## Rentabilidad, Productos, Inventario, Compras y Clientes (SISTEMA-116, 22/11/2026)

Endpoints `organizations/:organizationId/reports/{profitability,products,inventory,purchases,customers}`
(`report-*.service.ts`), con la forma comun de `report-tab-helpers.ts`: rechazan los
filtros que no usan, exigen su permiso **en la API** (403) y devuelven `meta`, `kpis`,
`charts` y `tables`. Web: `report-<pestana>.tsx` con `ReportTabLoader`,
`ReportInsightList` y `ReportTable` (`report-panel.tsx`); graficos en
`lib/report-charts-tabs.ts`. Todas con "Lectura rapida" (lo que mas conviene mirar),
el estilo y la animacion del Resumen, y funcionan con una o varias sucursales.

- **Rentabilidad** (`REPORT_PROFIT_READ`): ganancia bruta, margen ponderado (variacion
  en pp), costo de ventas y ganancia por ticket, todo **estimado** con el costo del lote
  y con aviso de cobertura. Ganancia y margen en el tiempo (columnas + linea, dos ejes),
  productos mas rentables por ganancia o por margen (por margen, solo con 3 o mas
  unidades), margen por categoria, ganancia por sucursal y tabla ingresos/costo/ganancia
  con variacion en pp. **Margen objetivo 20 %**: productos con 2 o mas unidades por
  debajo aparecen en "margen bajo"; el sistema no cambia precios.
- **Productos**: activos (no archivados en todas las sucursales del alcance),
  **cuantos productos hacen el 80 % de la venta** (Pareto), sin movimiento en N dias
  (activos con stock, por defecto 30) y stock bajo. Top por unidades, facturacion o
  ganancia; participacion por categoria; rotacion (unidades / stock actual,
  **aproximada**) contra margen o ventas con cortes en el promedio; tabla de productos
  parados con su valor a costo.
- **Inventario**: valor del stock a costo (sin permiso de costos: unidades), stock bajo,
  **sin stock = productos vendidos en los ultimos 90 dias que hoy no tienen stock
  vendible** (no todo el catalogo nunca comprado) y lotes por vencer. **Evolucion
  reconstruida**: stock al cierre de cada tramo = stock actual menos los movimientos
  posteriores (`InventoryMovement`, con signo y lote); el valor usa el costo actual del
  lote. Capital por categoria, **stock critico con dias de cobertura** (stock / venta
  diaria de los ultimos 30 dias) y vencimientos (vencidos primero).
- **Compras** (`PURCHASE_READ`): recibido (cantidad recibida x costo, por fecha de
  recepcion), proveedores activos, facturas con saldo y **variacion de costos
  ponderada por lo comprado** (ultimo costo del periodo contra el ultimo anterior).
  Lo facturado por proveedores se informa **aparte** y nunca se suma a lo recibido.
  Evolucion, por proveedor, mayores aumentos, facturas pendientes con mora y
  recepciones pendientes con dias de espera.
- **Clientes** (`ACCOUNT_READ`): clientes con compras, saldo de cuenta corriente,
  cobrado (creditos con medio de pago) y clientes con deuda. **Vendido a cuenta contra
  cobrado** en el tiempo, mejores clientes, **antiguedad de saldos por vencimiento de
  cada venta, imputando el saldo de la venta mas nueva a la mas vieja (FIFO: lo cobrado
  salda primero lo mas viejo)**, mayores deudores con vencido y ultimo pago, y ultimos
  cobros. Sin DNI, CUIT ni telefono.
- Tests: `report-tabs.spec.ts` (reglas puras), integracion en
  `test/report-overview.integration.spec.ts` (Rentabilidad concilia con el Resumen,
  permisos 403) y `report-tabs.test.tsx`.
- Pendiente (tarea 11): filtros cruzados y detalle de transacciones. La exportacion se
  hizo en SISTEMA-217.

## Identidad propia de cada pestana y Fidelidad (SISTEMA-117, 22/11/2026)

Pedido del usuario: que las pestanas no se vean todas iguales, con mejores colores y
lecturas, y que Clientes estudie la fidelidad. Cada pestana tiene una **pieza
central** propia (`report-visuals.tsx`: `ReportSection`, `ReportRing`,
`ReportStackedBar`, `ReportStat`, `ReportHero`, `ReportCohortTable`):

- **Ventas**: "Cuando se vende": mapa de calor dia x hora junto a ventas por hora.
- **Rentabilidad**: cascada ventas con costo -> costo -> ganancia (y ventas sin costo
  aparte), anillo de margen, recargo sobre el costo (distinto del margen).
- **Productos**: curva de Pareto (ventas por producto y % acumulado con la marca del
  80 %) y clasificacion **ABC** (A hasta el 80 % de la venta, B hasta el 95 %, C el
  resto; la clase la decide donde arranca el producto en la curva).
- **Inventario**: salud del stock (cada producto en su peor estado: sano, stock bajo,
  por vencer, con vencidos, sin stock) y vencimientos por mes (6 meses y lo vencido).
- **Compras**: calendario de pagos (vencido, esta semana, 2 semanas, el mes, 2 meses,
  mas adelante, sin vencimiento; vence hoy = esta semana).
- **Clientes**: seccion **Fidelidad** primero y **Cuenta corriente** despues.

Colores: paleta categorica `reportCategorical` (sin orden: medios de pago,
categorias, proveedores) y de estados `reportStatus` (bien, atencion, mal), con su par
oscuro en `report-chart-theme.ts`. Barras HTML con animacion `reportes-barra`.

**Fidelidad** (`report-loyalty.ts`, solo ventas con cliente identificado; la pantalla
muestra que parte de lo facturado tiene cliente):

- Visitas = **dias distintos con compra** (dos tickets la misma tarde son una visita).
  Frecuencia habitual = dias entre la primera y la ultima visita / (visitas - 1),
  minimo 1.
- Recompra = clientes del periodo que ya habian comprado antes / clientes del periodo.
  Retencion = de los clientes del periodo comparado, cuantos compraron en este.
- Segmentos (al fin del periodo): **perdido** mas de 120 dias sin comprar; **en
  riesgo** paso 1,5 veces su frecuencia (minimo 30 dias) o compro una vez y no volvio
  en 60; **nuevo** primera compra en el periodo; **frecuente** 4 o mas visitas cada 30
  dias o menos; **regular** el resto.
- Nuevos contra recurrentes por tramo, distribucion de frecuencia, **cohortes** por mes
  de primera compra (% que volvio cada mes siguiente, hasta 5; los meses que no
  llegaron no se muestran) y **clientes para recuperar** (en riesgo o perdidos, los que
  mas compraron primero).

## Colores suaves, lectura rapida arriba y Cuentas corrientes aparte (SISTEMA-118, 22/11/2026)

Pedido del usuario:

- **Colores profundos y apagados** (el anillo exterior de una rueda de color; ni
  fuertes ni pastel): `reportCategorical` (verde azulado oscuro, azul profundo, naranja
  tostado, vino, mostaza, verde bosque, ciruela, pizarra) y `reportStatus` (verde
  profundo, mostaza, naranja tostado, ladrillo), con un par mas claro para el modo
  oscuro. Las barras HTML (estados, salud del stock, "de cada $100") usan esos mismos
  colores.
- **Graficos para decidir**: Ventas suma tickets por importe y venta promedio por dia
  de la semana (facturado del dia / veces que cayo ese dia hasta hoy); Rentabilidad,
  "donde se gano y donde se perdio" (productos cuya ganancia mas cambio contra el
  periodo comparado); Productos, "en alza y en caida" (unidades contra el comparado);
  Inventario, dias de stock por categoria (unidades / venta diaria de 30 dias; mas de
  90 sobrestock, menos de 15 faltante; mas de un año se dibuja con tope) en lugar del
  stock por categoria que repetia el capital, y "Vendio en 30 dias" en stock critico
  en vez de una venta diaria decimal; Compras, lo recibido contra el costo de lo
  vendido (con permiso de costos).
- **Orden fijo en todas las pestanas**: KPIs, debajo la "Lectura rapida" y despues la
  pieza central y el resto.
- **Rentabilidad**: la cuenta (vendiste - te costo la mercaderia = ganaste) en una
  sola tarjeta suave, con la barra "de cada $100 que vendes" en pastel.
- **Productos**: la curva de Pareto muestra todos los productos vendidos (hasta 300),
  cada uno con el color de su clase; la linea cruza el 80 % donde termina la clase A.
  Al lado, la clasificacion ABC explicada: A imprescindibles, B importantes, C
  complementarios, con cuantos productos son, que parte de la venta hacen y que
  hacer.
- **Cuentas corrientes es una pestana propia** (`report-accounts.tsx`, slug
  `cuentas-corrientes`, mismo permiso y mismos datos de `reports/customers`): saldo,
  deuda vencida, cobrado y deudores; fiado y cobrado, antiguedad, mayores deudores y
  ultimos cobros. **Clientes** queda para la fidelidad (KPIs de recompra, retencion y
  frecuencia; estados, nuevos y recurrentes, cohortes, para recuperar y mejores
  clientes).

## Tareas

1. **Mapa de metricas y contratos.** Matriz metrica -> fuente -> formula -> limitaciones;
   tipos de filtros y respuestas en `packages/contracts`.
2. **Base API de reportes.** DTO de filtros (rango `[desde, hasta)` en hora Argentina,
   sucursal o todas las autorizadas, comparacion), autorizacion multi-sucursal y
   permisos (`REPORT_READ` + nuevos para rentabilidad, clientes y exportar).
3. **Base web de reportes.** Sacar `Reports` de `workspace-shell.tsx` a archivos
   `report-*.tsx`, 7 pestanas compactas, barra de filtros, `ReportKpi`, estados
   vacio/error/carga, formato ARS `es-AR`, tema ECharts con la paleta actual.
4. **Pestana Resumen.**
5. **Pestana Ventas** (por dia, por hora, mapa de calor, medios de pago, sucursales).
6. **Pestana Rentabilidad** (costo por lote, margen ponderado, rotulado "estimado").
7. **Pestana Productos** (top, sin movimiento, rotacion vs margen).
8. **Pestana Inventario** (valor, stock bajo/sin stock, vencimientos, stock critico).
9. **Pestana Compras** (por proveedor, facturas pendientes, recepciones pendientes,
   aumento de costos).
10. **Pestana Clientes** (saldos, cobranzas, antiguedad, mayores deudores, ultimos cobros).
11. **Interaccion.** Filtros cruzados, drill-down de tiempo y categoria, `DrilldownDrawer`
    con detalle paginado y links a la operacion original.
12. **Exportacion.** Hecha en Excel (28/12/2026, SISTEMA-217): botón «Exportar» en cada
    pestaña, para quien tiene `REPORT_EXPORT` y puede ver esa pestaña. Un solo formato:
    el CSV perdía los tipos y se abría mal con acentos. Lo arma la API
    (`GET reports/exportar/:pestana`, `report-export.service.ts`) con los mismos
    servicios y filtros que la pantalla, una hoja por cuadro y una primera hoja con
    período, sucursales y fecha. Sin `REPORT_PROFIT_READ` no van las columnas de costo.
    Un texto que empieza con «=» queda como texto. No se ofrece en «Todas las empresas»
    ni sin conexión. El archivo se arma en `planilla-xlsx.ts`, sin dependencia nueva.
13. **Rendimiento y cierre.** Indices necesarios, tests de negocio (pagos mixtos,
    devoluciones, recepciones parciales, aislamiento de sucursales), responsive,
    documentacion y `cerrar-tarea`.

Opcional posterior: "Mis tableros".

Ofertas (SISTEMA-103, pendiente de sumar al reporte interactivo): los datos ya
están en `SaleOffer`/`SaleOfferItem` (ventas no anuladas) y en
`SaleItem.offerDiscountMinor`. `GET organizations/:id/offers/reporte` devuelve
por oferta ventas, unidades, descuento otorgado y facturación, con filtros de
fecha y sucursal. Ver `OFFERS.md`.

## La lectura rápida abre su detalle (SISTEMA-137, de DRO-48)

Cada tarjeta de la lectura rápida que tiene una lista detrás es un botón que abre
la ventana del sistema (`VentanaPopup`) con esa lista, armada con los datos que ya
trae la pestaña (sin pedidos nuevos): hora pico y día más fuerte, sucursales,
productos que más ganan, categorías, productos bajo el margen objetivo, los que
hacen el 80 %, sin ventas y rotación baja, lo primero que se acaba, lotes por
vencer y vencidos, proveedores, aumentos de costo, facturas por pagar, clientes
nuevos y para recuperar, fiado contra cobrado y deudores. Las tarjetas sin lista
detrás siguen sin clic. Pieza común: `ReportInsightList` con `detalle` en
`report-panel.tsx`.

## Detalle de la farmacia en cada pestaña (SISTEMA-137, de DRO-48)

Decisión del usuario: «más detalles pero con datos importantes de la farmacia».
Al final de cada pestaña. Consultas en `report-detalle-data.ts`, cuentas puras en
`report-detalle.ts` (con tests), piezas de la web en `report-detalle.tsx`. Los
campos nuevos del contrato son opcionales: una respuesta guardada sin conexión de
antes se sigue mostrando.

- **Ventas.** Ventas por laboratorio (con la variación contra el período
  comparado); con factura o comprobante interno, parte y evolución; **Pedidos de
  preventa** (sólo con el módulo Preventa y si hubo pedidos en el período):
  totales, por preventista, por estado (pendiente, en reparto, entregado,
  cancelado), días hasta la entrega y lo cancelado.
- **Rentabilidad.** Margen por laboratorio; ganancia por cliente identificado
  (hasta 50, por ganancia o por menor margen); renglones vendidos debajo del
  costo del lote.
- **Productos.** Laboratorios con sus 10 productos más vendidos y el que más
  creció y más cayó; todos los productos vendidos (hasta 300) con laboratorio,
  clase ABC, unidades del período comparado, margen y stock.
- **Inventario.** Faltantes con demanda (sin stock y vendidos en 90 días);
  sobrestock (más stock que el que se vende en 90 días); stock, días de stock y
  vencimientos por laboratorio; stock por sucursal.
- **Compras.** Detalle por proveedor (droguería): recepciones, productos,
  unidades, recibido, facturado, deuda y vencido; el mismo producto recibido de 2
  o más proveedores, con el costo promedio de cada uno y lo pagado de más contra
  el más barato; cuánto se tarda en pagar; compras por laboratorio.
- **Clientes.** Qué compra cada uno de los 20 mejores clientes identificados; los
  que más compraron menos y más contra el período comparado.
- **Cuentas corrientes.** Cuánto tardan en pagar los clientes de fiado: los
  créditos se imputan a las ventas a cuenta más viejas; días promedio ponderados
  por importe, plazo acordado y lo cobrado después del vencimiento.

Los gráficos usan la letra Inter explícita: con el SVG de ECharts e «inherit» se
cortaban los nombres.

## Análisis propios de farmacia (SISTEMA-137)

Pedido del usuario: sumar a cada apartado reportes que aporten valor para la
farmacia, como se hizo en la droguería, «no solo en ventas». Eligió venta libre
contra bajo receta, canales de venta, ofertas y puntos, pérdida por vencimientos
«y otros que sumen mucho valor». Consultas en `report-farmacia-data.ts` (cuelga de
`ReportDetalleData.farmacia`, sin cambiar constructores), cuentas puras en
`report-farmacia.ts` (con tests) y paneles en `report-farmacia.tsx`. Todos los
campos son opcionales en el contrato.

- **Ventas.**
  - _Canales de venta:_ mostrador, catálogo online (la venta viene de un pedido
    del catálogo) y preventa (la venta es la entrega de un pedido), con tickets,
    ticket promedio, variación y evolución. No aparece si todo se vendió por
    mostrador.
  - _Bajo receta y venta libre:_ según «Requiere receta» del producto, neto de
    devoluciones; «Otros conceptos» (renglones sin producto) sólo si hubo.
  - _Ofertas y puntos:_ descuento de cada oferta sobre el precio de lista y
    descuento por puntos canjeados.
- **Rentabilidad.**
  - Margen de bajo receta y venta libre.
  - _¿Cuánto margen se va en descuentos?:_ margen a precio de lista contra el
    real, separado en descuentos manuales, ofertas y puntos. Es sobre lo
    facturado con costo de lote, sin restar devoluciones.
- **Productos.** _Productos que se llevan juntos:_ pares del mismo ticket (al
  menos 2 veces, entre los 300 productos con más tickets), con qué parte de los
  tickets de cada uno lleva al otro.
- **Inventario.**
  - _Pérdida por vencimientos y mermas._ Los lotes vencidos quedan en stock hasta
    que se dan de baja, y el tipo de movimiento `EXPIRED` no se usa. Por eso lo
    vencido se mide como las unidades que cada lote tenía el día que venció
    (stock actual menos los movimientos desde el día siguiente), al costo del
    lote, por laboratorio y por lote.
  - Las mermas son los ajustes manuales de stock (`referenceType = ADJUSTMENT`),
    no las salidas por entregas, aperturas de cajas ni distribución.
  - _Riesgo de vencimiento:_ lotes que vencen dentro de la ventana elegida y que,
    al ritmo de venta de los últimos 30 días y despachando primero lo que vence
    antes, no se alcanzan a vender.
  - Sin permiso de costos se ven unidades.
- **Compras.** _Aumento de costos por laboratorio:_ último costo del período
  contra el último anterior, ponderado por lo comprado, y lo pagado de más.
- **Clientes.** _Programa de puntos_ (sólo con puntos habilitados), de toda la
  organización:
  - lo sumado, canjeado y vencido en el período, por canal;
  - el saldo por canjear y lo que vale en descuentos;
  - lo que vence en 30 días;
  - los clientes con más saldo.
- **Cuentas corrientes.** _Uso del crédito_ de toda la organización (el crédito y
  el freno son de la organización), con lo vencido calculado igual que en la
  columna «Vencido» de deudores:
  - frenados por deuda vencida (sin «Permitir seguir comprando con deuda
    vencida»);
  - pasados del límite y cerca del límite (80 % o más);
  - crédito disponible.

  La venta a cuenta decide el freno real con el saldo pendiente de cada venta.

## Varias empresas (SISTEMA-178, 20/12/2026)

Filtro **Empresa** (Todas o una) para quien ve reportes en más de una, en la URL como `empresa`. Con
"Todas" el Resumen es `report-empresas.tsx` sobre `GET reports/empresas`; con una, las pestañas de siempre
con su `organizationId`. Desde y Hasta pasan a `SelectorFecha`. Ver `EMPRESAS.md`.

## Familias, talles y colores, y reportes sin ventas (SISTEMA-201)

Para todos los rubros. Consultas en `report-tienda-data.ts`, cuentas puras en `report-tienda.ts`
(con tests) y paneles en `report-tienda.tsx`.

- **Ventas por familia:** la categoría principal con sus subcategorías. «Llevan algo más» es la parte
  de los tickets con esa familia que suma otra, y el ticket promedio es el de esos tickets enteros.
- **Qué talles y colores se venden:** unidades por talle de pañal, talle y color. El talle de un pañal
  sale del nombre («Pampers XG x 48») si no lo tiene cargado; si no se reconoce, no entra.
  En una farmacia aparece sólo si vendió algo con talle o color.
- **Margen por familia, talle y color**, en Rentabilidad, con el costo del lote.
- **Sin ventas** (pedido del usuario, 24/12/2026): Resumen, Ventas y Rentabilidad muestran igual todos
  los gráficos, en cero, con un aviso de una línea. Antes un cartel los tapaba y parecía que a una
  empresa nueva le faltaban reportes.
