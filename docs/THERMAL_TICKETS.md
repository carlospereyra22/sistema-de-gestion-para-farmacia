# Tickets RAW integrados en Gestión

Organización permite subir un logo PNG/JPG/WebP de hasta 5 MB. Se convierte, conservando proporciones y fondo blanco, a raster monocromo de 128 × 128; la vista previa muestra el mismo raster que imprime ESC/POS. Se guarda en `Organization.ticketHeader.logoRaster` (4096 caracteres hex validados), con los permisos y auditoría del encabezado, sin migración. Guardar encabezado confirma el cambio para ventas y cobros. Sin logo personalizado se conserva el original. El componente de impresión debe reiniciarse para cargar esta actualización; no se reenvían tickets pendientes.

Logo a color y grises (SISTEMA-110, 19/11/2026): al subir el logo se guardan dos versiones. `logoImage` es la imagen original achicada (lado mayor ≤ 192 px, WebP o PNG, ≤ 60 KB; la API acepta hasta 90 KB de `data:image/png|webp|jpeg`) y se usa en la cabecera, la pestaña y la configuración; en la auditoría sólo queda que hay imagen. `logoRaster` sigue siendo el de la impresora, pero los grises y colores intermedios se simulan con puntos (difusión de error de Floyd-Steinberg) en vez de un corte fijo: antes todo lo más oscuro que un gris claro salía negro y un logo con relleno de color quedaba una mancha. Los logos cargados antes sólo tienen el raster: hay que volver a subirlos para verlos con color.

Historial de ventas: 10 registros por página sobre las últimas 200 ventas que devuelve el endpoint existente; CSV conserva todos los resultados cargados y filtrados. El detalle se abre en diálogo con impresión, total, motivo y acciones existentes; no se eliminan ventas históricas. Los filtros vuelven a la primera página y las operaciones muestran su respuesta dentro del diálogo.

## Impresión actual — 14/09/2026

Se recupera el generador ESC/POS V21 validado por el usuario: logo y nombre bitmap, cuerpo 1x1 bold, signos $ sin bold, TOTAL doble, barcode y corte. Se mantienen las alineaciones corregidas y los datos reales de Organización/Usuarios. La densidad física 4 no se modifica. Esta decisión reemplaza el circuito HTML del navegador.

Un clic en Imprimir ticket desde venta confirmada, historial de ventas, cobro o historial de cobros monta `DirectTicketPrint` y envía automáticamente el ticket. No hay vista previa obligatoria ni diálogo de Windows. Un aviso no modal informa el envío o error, incluso sobre el diálogo de cobro. Éxito significa aceptado por el spooler, no salida de papel comprobada. No se marca una operación comercial como impresa.

## Componente administrado

- Instalación por usuario: `scripts/configurar-impresion-automatica.ps1`, tarea `Gestion-Impresion-<hash de carpeta>`. Arranca al entrar a Windows, con nivel limitado y sin contraseña almacenada. Windows reintenta si el supervisor termina con error (cada minuto, hasta 999 intentos).
- La tarea inicia `supervisor-impresora.ps1` / `thermal-agent/supervisor.js`. Una named pipe evita supervisores duplicados. Cada 5 segundos comprueba salud; reinicia su propio proceso hijo si termina o tras tres comprobaciones fallidas. Nunca mata procesos ajenos ni reenvía tickets. Si otro proceso ocupa el puerto, requiere atención.
- El inicio de Gestión también prepara el supervisor como respaldo. Cerrar la página o detener la API no detiene la impresión. No requiere abrir una consola diariamente.
- Indicador en Gestión consulta `/status`: componente conectado e impresora instalada. No garantiza papel, tinta, cola sin errores ni conectividad física. Si el navegador bloquea red local/origen, debe autorizarse el sitio confiable.
- Escucha solo en 127.0.0.1:17890, orígenes exactos configurados. Sin endpoints de ejecución arbitraria o instalación desde la web.
- Configuración de impresora/orígenes: `scripts/thermal-agent/config.json`. Registros: `.cache/thermal-agent`. La tarea depende de que esta carpeta y Node no se muevan.
- Quitar inicio automático: ejecutar `scripts/configurar-impresion-automatica.ps1 -Remove`; no borra registros comerciales ni de impresión. Revisar procesos hijos si se utilizó un arranque manual independiente.

## Protección contra duplicados

La web guarda requestId/estado por comprobante en localStorage antes de enviar y comparte la operación en curso ante doble clic/StrictMode. Si no puede guardar el intento, no imprime. No guarda contenido del comprobante ni datos personales.

Si el resultado anterior fue incierto o ya enviado, otro clic no vuelve a imprimir automáticamente. Reintentar el mismo envío es explícito y conserva requestId. Otra copia exige confirmación y genera uno nuevo. Distintos perfiles/equipos pueden pedir copias independientes; no se promete exactly-once físico.

El agente reserva el ID de forma exclusiva antes del RAW y persiste hash/estado en `.cache/thermal-print-jobs`. Una repetición confirmada no imprime; una reserva pendiente o error parcial requiere revisar cola/papel. Reiniciar el componente conserva estas reservas y NO reproduce trabajos.

## Datos y presentación

- Encabezado: Administración → Organización; nombre del comercio, dirección, ciudad, provincia, CUIT y teléfono. Se guarda por organización en PostgreSQL (`Organization.ticketHeader`), con ORGANIZATION_READ/MANAGE y auditoría transaccional. Sin ejemplos personales en inputs ni fallback del agente. Se omiten campos vacíos. Si no se configuró, se usa solo el nombre administrativo existente.
- Atendió: **nombre y apellido** del usuario que hizo la venta (regla del
  negocio, confirmada el 17/12/2026, SISTEMA-163). Son obligatorios al crear el
  usuario en Administración → Usuarios, y al editarlos se actualiza el nombre
  del ticket (`UserOrganization.displayName` = "Nombre Apellido", hasta 120
  caracteres, propio de cada farmacia). El nombre de usuario y el correo son
  para entrar y nunca salen en el ticket. El cambio se audita dentro de la
  transacción; un usuario de otra farmacia no se puede editar.
- Los tickets recuperan el nombre del actor que registró la venta/cobro según su auditoría, no el nombre de quien reimprime. Si no tiene nombre configurado, se omite Atendió, nunca se sustituye por email. El nombre mostrado es configuración actual, no snapshot histórico.
- Ticket, fecha, atendió, sucursal y cliente se presentan en dos columnas: etiqueta izquierda y valor derecha, con wrap de valores largos.
- Ventas: endpoint `GET .../sales/:saleId/ticket` con JWT, acceso a sucursal y SALE_READ. Precios, cantidades, descuentos, pagos, total y fecha vienen de la venta persistida. Se usa BigInt para subtotal/vuelto; no precios actuales. Nombre actual de producto/cliente y encabezado son metadatos, no snapshots.
- Cobros: endpoint e instantánea histórica existentes, incluidos importes por artículo y saldo al cobrar. Si no existe saldo histórico, se omite. No se inventan cantidades para pagos parciales.
- Referencia visible y barcode Code39: primeros ocho caracteres del UUID, igual al número que ya mostraba el sistema. No se cambia la numeración. El UUID completo permanece en los datos, pero se quitaron del papel las líneas Operación y Comprobante interno / No es factura fiscal, por decisión del usuario. Esto no convierte al ticket en factura fiscal.
- Contrato `ThermalTicket`: centavos en strings. Ninguna impresión modifica stock, caja, pagos, deuda ni ventas.

## Archivos y verificaciones

Impresión: `direct-ticket-print.tsx`, `lib/direct-ticket-print.ts`, `lib/thermal-agent.ts`, `thermal-printer-status.tsx`, `workspace-shell.tsx`, `customer-accounts.tsx`.
Componente: `scripts/thermal-agent/{server,supervisor,recovery,escpos-v2}.js`, bitmaps y helper RAW, scripts de instalación/inicio.
La plantilla HTML y sus utilidades anteriores se conservan, pero no están conectadas a los botones principales.

Pruebas automatizadas: doble clic, StrictMode, confirmación para copias, almacenamiento fallido, desconexión previa, respuesta perdida, reutilización del ID, recuperación de hijo caído/no respondiente, validación de payload, barcode/corte y formato monetario.

Prueba física pendiente: elegir un comprobante real, pulsar Imprimir ticket UNA vez y cotejar con el V21 en papel (logo, nombre, densidad, $, TOTAL, columnas, descuentos, pagos, barcode, corte). No generar ventas ficticias. La integración se aplica localmente, no implica despliegue en producción.

## Comprobante A4 (SISTEMA-17, 01/11/2026)

Formato aparte del ticket térmico, que no cambia. Se configura en Organización → Tickets y comprobantes:

- **Formato de impresión predeterminado:** Ticket térmico u Hoja A4 para la organización, y por sucursal «Igual que la organización» o uno propio. Se guarda al elegir. Sin configurar queda Ticket.
- **Comprobante A4:** logo a color, color de acento y pie de página libre (hasta 600 caracteres), con vista previa en vivo y «Ver en tamaño real · PDF».
- **Vistas previas** (SISTEMA-191): el ticket y la hoja A4 muestran la misma venta de ejemplo, con productos y los datos que se están editando (`lib/comprobante-de-ejemplo.ts`, `vista-previa-comprobante.tsx`). El ticket se ve en tamaño real y con el mismo HTML que se imprime.

La hoja (`lib/a4-document.ts`) usa los mismos datos que el ticket (`ThermalTicket` y, si es factura, `trialTicketData`): encabezado con logo y datos del emisor, recuadro con la letra (C factura, X comprobante interno «no válido como factura»), cliente, ítems con títulos repetidos por hoja, forma de pago (sin recibido ni vuelto), totales, CAE y QR, y el pie. Todo texto se escapa; sólo se aceptan colores hexadecimales y logos JPEG. Se imprime con el diálogo del navegador (`a4-preview-dialog.tsx`), donde se elige impresora o «Guardar como PDF».

En Venta confirmada el botón principal es el formato de la sucursal (Enter imprime, Enter siguiente abre una venta nueva) y debajo se ofrece el otro. Pendiente: Imprimir A4 en la ventana de factura y en Historial.

API: `GET/PATCH organizations/:id/document-template` (`?branchId=` devuelve el formato efectivo), `PATCH/DELETE document-logo`, `PATCH branches/:branchId/print-format`. Lectura con ORGANIZATION_READ o SALE_READ; cambios con ORGANIZATION_MANAGE y auditoría.

## Ofertas en el ticket (SISTEMA-103, 12/11/2026)

El contrato `ThermalTicket` suma `offerDiscountMinor`, `offers` (etiqueta, nombre e importe) y `savingsMinor`. ESC/POS, el ticket del navegador y el A4 imprimen un renglón por oferta ("OFERTA 2X1 SHAMPOO − $X"), el resto como DESCUENTO y "USTED AHORRÓ $X" al pie. `discountMinor` sigue siendo el descuento total: un agente anterior ignora los campos nuevos e imprime SUBTOTAL − DESCUENTO = TOTAL. El agrupado de renglones no cambia. El componente de impresión debe reiniciarse para tomar el nuevo renglón.

En el ticket del navegador (vista previa e impresión por navegador), los renglones con importe reservan el ancho completo del número y es el texto el que baja de línea, así una oferta con nombre largo no parte el importe; ofertas y descuento llevan "- " como en ESC/POS (SISTEMA-104).

## Puntos en el ticket (SISTEMA-129, 30/11/2026)

El contrato `ThermalTicket` suma `pointsDiscountMinor` (parte del descuento que vino de puntos canjeados) y `points` (`earned`, `redeemed`, `balance`). ESC/POS y el ticket del navegador imprimen "PUNTOS CANJEADOS (N) − $X" aparte del DESCUENTO y, al pie, "SUMASTE N PUNTOS" con el saldo. El recibo de cuenta corriente también dice cuántos sumó el cobro. Un agente anterior ignora los campos nuevos e imprime los puntos dentro de DESCUENTO, con las mismas cuentas. El saldo del ticket es el del momento de la venta (instantánea de la auditoría). Ver `PUNTOS.md`.

## Descuento por producto en el ticket (SISTEMA-184, 22/12/2026)

Un precio rebajado en el renglón se imprimía ya rebajado, sin decir que hubo descuento. Ahora el renglón sale al precio de lista y la rebaja se suma a DESCUENTO y a USTED AHORRÓ. Un precio aumentado sale sólo como precio final. El contrato `ThermalTicket` no cambia, así que no hace falta actualizar el componente de impresión. Ver `SALE_UNIT_PRICE.md`.
