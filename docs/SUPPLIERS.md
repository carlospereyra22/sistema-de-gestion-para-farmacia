# Proveedores

## Baja recuperable (23/10/2026)

Navegación: la vista visitada se conserva en memoria dentro de WorkspaceShell, limitada a la organización y sesión actuales. Al volver se revalida el listado en segundo plano sin vaciar filas ni mostrar otra carga; conserva búsqueda, filtros y página. No persiste contactos en almacenamiento del navegador. La primera carga muestra un esqueleto estático. Eliminados se ubica en la cabecera secundaria de la tabla y las acciones se centran.

Eliminar da de baja lógica al proveedor (`active=false`); Eliminados permite restaurarlo. Ambas acciones requieren PARTY_MANAGE y guardan auditoría en una transacción con bloqueo de la ficha. No borran compras, recepciones, deudas ni pagos, ni cancelan obligaciones pendientes. No se ofrece para nuevas compras, pero se conserva el acceso al historial. Esta decisión reemplaza la ausencia de baja descrita en el alcance inicial más abajo.

La ficha organizacional admite nombre, teléfono, correo, persona de contacto, dirección y observaciones. Los datos de contacto son opcionales; los proveedores existentes se conservan con esos campos vacíos. La migración aditiva `20261022000000_supplier_profile` no modifica condiciones, compras ni deudas anteriores.

PARTY_READ protege la consulta y PARTY_MANAGE el alta y la edición. El servidor valida longitudes y correo, normaliza espacios y guarda ficha y auditoría en una transacción. La edición comparte el bloqueo y la versión `expectedUpdatedAt` de las condiciones de pago; una edición desactualizada se rechaza. Cambiar plazo o cuenta corriente sólo influye en las propuestas futuras, no recalcula deudas confirmadas. No se agrega eliminación de proveedores históricos.

La pantalla presenta título con camión, búsqueda por nombre/contacto/correo/documento, filtros por cuenta corriente, tabla y la paginación común de 10 registros. Hacer clic en la fila abre la ficha del proveedor (ver abajo), o la ficha de solo lectura si el proveedor está eliminado; Editar y Nuevo proveedor usan el mismo formulario. El teléfono se carga con selector de país, igual que en Clientes (ver `CUSTOMERS.md`). La exportación CSV incluye todos los resultados filtrados, no sólo la página visible, escapando celdas y prefijos de fórmulas. No exporta operaciones, saldos ni secretos.

El listado carga los proveedores de la organización y filtra/pagina en cliente; para catálogos de gran volumen se deberá migrar a paginación y búsqueda en servidor. No hay eliminación, mensajes automáticos, envíos de correo ni integración externa.

## Ficha del proveedor (17/12/2026, SISTEMA-163)

Reemplaza a la ficha lateral: una pantalla propia, como la de Clientes ("Proveedores" o Esc vuelven al listado), con lo que le compro y cómo estoy con él.

- Arriba, los datos del proveedor a la vista (CUIT, contacto, teléfono, correo, dirección y plazo habitual; lo que falta dice "Sin cargar"), las observaciones y un botón de WhatsApp.
- Indicadores: cuánto le debo (y cuánto está vencido o cuándo vence lo próximo), lo comprado en 12 meses contra los 12 anteriores, lo pagado en 12 meses (o las notas de crédito que espero) y la última compra con los pedidos por recibir.
- Un solo bloque "Compras y pagos", del alto de la pantalla, con los 10 movimientos más recientes y los botones Todo / Compras / Pagos para separarlos. Cada compra abre en Compras (muestra lo recibido contra lo pedido) y cada pago abre su deuda en Cuentas por pagar. "Ver historial completo" abre todas las compras (paginadas de a 20) o los últimos 100 pagos.
- El gráfico de lo recibido por mes va ancho, arriba del bloque de compras y pagos. A la derecha: deudas (primero las que tienen saldo) y notas de crédito.
- "Lo que más le compro": unidades, último costo y cuánto subió o bajó en el año (contra el primer costo de los últimos 12 meses).
- Deudas, notas de crédito y "Lo que más le compro" muestran 5 renglones; si hay más, "Ver más" (arriba a la derecha del bloque) abre la lista completa: hasta 100 deudas, 30 notas y 50 productos (18/12/2026, SISTEMA-164). Es la pieza `TarjetaConMas` (`apps/web/src/tarjeta-con-mas.tsx`), la misma de la ficha del cliente.

La API es `GET /organizations/:id/suppliers/:supplierId/ficha?pagina=` (`apps/api/src/parties/fichas.service.ts`, reglas en `ficha-proveedor.ts`). Pide PARTY_READ; las compras sólo con PURCHASE_READ y la cuenta sólo con PAYABLE_READ, siempre en las sucursales del usuario. El saldo es el mismo de Cuentas por pagar (pagos y notas de crédito recibidas que descuentan); las notas esperadas se muestran aparte. "Comprado" es lo recibido a costo de compra; los borradores no cuentan. No agrega tablas ni migraciones.

## Compra mínima (18/12/2026, SISTEMA-164)

Al crear o editar un proveedor se elige si tiene compra mínima y, si tiene, el importe. Se ve en la ficha, en el listado y en el CSV. Se guarda en centavos en `Supplier.minimumPurchaseMinor` (nulo: no tiene; nunca cero) con los mismos permisos, auditoría y modo sin conexión que el resto de los datos. Es informativa: no bloquea ni avisa al cargar una compra. Los proveedores de antes quedan en "No tiene" aunque el mínimo esté escrito en Observaciones: hay que cargarlo. El asistente todavía no la carga ni la cambia (la conserva).

## Plazos por producto (26/12/2026, SISTEMA-204)

En la ficha, «Plazos por producto», al lado de «Editar proveedor», abre la lista de excepciones. También está en la ventana de editar o de alta, al lado de los días, y ahí se guarda junto con el proveedor (SISTEMA-211): un producto, un laboratorio o una categoría, con sus días. Manda la más puntual (producto, laboratorio, categoría) y después el habitual, que tiene que estar cargado. Hasta 500 excepciones y 35 plazos distintos por proveedor.

- `PUT /organizations/:id/suppliers/:supplierId/plazos` con `{ plazos: [{ tipo, id, dias }], expectedUpdatedAt }` reemplaza la lista entera. Pide `SUPPLIER_MANAGE`; si el proveedor cambió mientras tanto, lo rechaza. Auditoría `SUPPLIER_PRODUCT_TERMS_UPDATED`.
- El listado de proveedores devuelve `plazos`, y cada categoría trae las subcategorías que la heredan, así la PC los aplica también sin conexión. Editarlos pide conexión.
- Se usan al recibir una compra o un ingreso de Inventario (ver `SUPPLIER_PAYABLES.md`). «Registrar deuda» a mano no tiene productos y sigue con el plazo habitual.
- Código: `apps/api/src/parties/plazos-proveedor.ts` y `apps/web/src/plazos-de-proveedor.tsx`.

## Sin conexión (10/11/2026, SISTEMA-73)

Alta, edición, baja y restauración funcionan sin internet: quedan en la PC con la etiqueta "Por enviar" y se registran solas al volver, con su hora real. El proveedor nuevo se usa enseguida en Compras y Cuentas por pagar. Si otra PC cambió lo mismo después, queda ese cambio y un aviso. Ver `OFFLINE.md`.

## Verificación local

Migración probada primero en esquema aislado y aplicada a gestion_dev después del respaldo `compras-v2-20261021-213020.dump` (387233 bytes, índice verificado; sin restauración completa). No se desplegó producción. Las pruebas de integración cubren contactos, permisos, versión esperada, auditoría y alta; las unitarias validan datos opcionales y límites. Edge headless a 1366×768, con API simulada, verificó listado, filtros, ficha, precarga/guardado de edición y apertura de alta. Capturas locales `.cache/suppliers-list.png` y `.cache/suppliers-editor.png`. Se retiraron las páginas temporales; no se crearon proveedores de prueba en los datos comerciales.
