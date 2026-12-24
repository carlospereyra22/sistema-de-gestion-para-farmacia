# Estado de implementación

## Base técnica V2

La API incorpora cabeceras de seguridad con Helmet, documentación OpenAPI disponible en `/api/docs`, un `requestId` por petición y respuestas de error consistentes. Las rutas de ventas, compras, inventario, caja, transferencias y reportes validan además que el usuario autenticado tenga asignada la sucursal solicitada.

La especificación funcional/visual V2 y su documento técnico se adoptaron como guía de evolución incremental. Aún faltan varias capacidades de V2, entre ellas balances materializados, historial de precios, alertas persistentes, búsqueda global, auditoría consultable y pruebas E2E/concurrencia completas.

## Transferencias y auditoría

Las transferencias entre sucursales ya tienen un flujo operativo: preparación con uno o varios productos, cada uno desde un lote con stock disponible, despacho en la sucursal origen y recepción en la sucursal destino. Cada salida y entrada crea su respectivo movimiento de inventario. La recepción conserva número de lote, vencimiento y costo; si ese lote ya existe para el producto en destino, incrementa su cantidad sin duplicarlo. Desde SISTEMA-203 también van a otra empresa del mismo dueño y se pueden cancelar mientras no se recibieron. Ver `EMPRESAS.md`.

La tabla `AuditLog` registra organización, sucursal opcional, actor, entidad, acción y valores anterior/posterior en JSON. Actualmente cubre compras, recepciones directas, ajustes, transferencias, ventas y cierres de caja. Se extenderá gradualmente a las anulaciones y devoluciones.

## Avances operativos adicionales

Los ajustes de inventario operan sobre un lote existente, exigen un motivo, no permiten que el stock resulte negativo y generan tanto movimiento de inventario como registro de auditoría. Las ventas ya aceptan múltiples cobros desde una pantalla POS de búsqueda, carrito y cobro separados; conservan sus líneas, lotes FEFO y pagos en auditoría. La confirmación usa una clave de operación del cliente para que un reintento no pueda duplicar la venta.

El cierre de caja calcula el efectivo esperado a partir del fondo inicial y los pagos en efectivo de la sesión. El efectivo contado, la diferencia y una explicación opcional quedan registrados en auditoría.

Las sesiones de caja admiten ingresos y egresos manuales con importe y motivo. Estos movimientos se auditan y se incorporan al efectivo esperado del cierre.

## Catálogo y reportes

El catálogo permite incorporar código de barras, categoría, laboratorio, principio activo, forma farmacéutica, concentración y presentación al crear productos. Categorías y laboratorios se administran desde la misma pantalla. Los reportes incluyen filtro de período, ventas por día, cobros por medio de pago, productos más vendidos, próximos vencimientos y valor de costo del stock.

## Pendiente del MVP

Las anulaciones de venta restauran los lotes originales y crean movimientos compensatorios; no se permiten después del cierre de una sesión de caja que tenga cobros de esa venta. Las devoluciones de cliente se registran por renglón y quedan fuera del stock vendible hasta una decisión posterior. Las devoluciones a proveedor descuentan el lote y generan su movimiento de salida.

Siguen pendientes balances materializados, reportes detallados por período y la clasificación posterior de una devolución de cliente (reincorporación, descarte o devolución al proveedor).

# Gestión de productos

- Un producto sin uso comercial puede eliminarse definitivamente, para corregir altas duplicadas o de prueba.
- Si el producto tiene compras, lotes, movimientos, ventas, devoluciones o transferencias, el sistema bloquea la eliminación y se debe desactivar para preservar la trazabilidad.
- La pantalla de Productos permite editar nombre, código de barras principal, categoría, laboratorio, datos farmacéuticos y precio general.

# Ofertas (SISTEMA-103, 12/11/2026)

- API: módulo `offers` (alta, edición con versión y control de concurrencia, publicar, pausar, reanudar, finalizar, duplicar, archivar, detalle con historial y ventas, `vigentes` para el motor, reporte por oferta) y motor puro con tests por tipo.
- Venta: ofertas calculadas al confirmar, 409 `OFERTAS_CAMBIARON`, instantánea `SaleOffer`, reparto entre lotes, tope total con bloqueo, venta sin conexión con avisos, ticket y A4 con ofertas y "Usted ahorró".
- Web: apartado Ofertas, ofertas en el carrito, cobro y venta confirmada, marca en el catálogo de Ventas y en Productos, filtro "Con oferta vigente", "Crear oferta para este producto", permisos en roles y precarga sin conexión.
- Ofertas por medio de pago (proporcional con pago mixto, recalculadas en el cobro) y opción «Todos los productos» (12/11/2026).
- Ofertas por monto de compra (% o pesos desde un mínimo, con sugerencia en el carrito) (12/11/2026).
- Pendiente: condición por cliente, reporte interactivo en Reportes.

## Finanzas (14/12/2026, SISTEMA-151)

Menú Finanzas con Tesorería (cuentas con saldo, movimientos conciliables, transferencias, ajustes, saldo inicial, liquidación de tarjetas, cierres de caja con retiro) y Contabilidad (plan de cuentas inicial editable, libro diario con generación por período, asientos manuales y anulación, meses y ejercicios cerrados con refundición, sumas y saldos con saldo anterior, estado de resultados, situación patrimonial, mayor de cada cuenta y exportación a CSV). El pago a proveedor puede salir de una cuenta de Tesorería. Pestaña Impuestos (monotributo contra el tope, IVA mensual, ingresos brutos, libro IVA compras). Acceso del contador por link, con «sólo ver» o «puede modificar», que entra sólo a Finanzas. Ayudas «?» en cada pestaña, tarjeta, columna y campo. Pestaña Guía en Tesorería y en Contabilidad, con ejemplos, gráficos e impresión en A4, y barra de pestañas y botones en una sola fila (23/12/2026, SISTEMA-191). Ver FINANZAS.md.
