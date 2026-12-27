# Presentación de Caja

La pantalla se implementa en `apps/web/src/cash-workspace.tsx`. Tiene una barra de estado y tres pestañas: Sesión, Historial y Todas las cajas. En pantallas pequeñas todo se apila.

## Barra de estado

Con más de una caja en la sucursal muestra un selector; con una sola, su nombre. Cambiar de caja descarta lo escrito en los formularios de apertura y movimiento, para no registrarlo en otra caja. El selector cerrado muestra sólo el nombre de la caja; la lista desplegada agrega el estado de cada una y quién la abrió (SISTEMA-211). La barra muestra al lado quién abrió la elegida, desde cuándo está abierta y el responsable. Un usuario sin nombre cargado se identifica por su email.

Cobros pendientes está siempre a la vista, con cantidad y total. Abre el diálogo donde se asigna la caja y se incorpora el cobro a una sesión, con los cobros de la caja elegida primero.

Al abrir una caja con cobros asignados, ese diálogo se abre solo. No incorpora nada: cada cobro sigue necesitando su confirmación.

Cada cobro muestra el usuario que estaba logueado al hacerlo.

Cada acción abre un popup que pregunta si se quiere hacer y dice qué pasa con el dinero:

- **Asignar caja:** elegirla en la lista del cobro. No ingresa dinero.
- **Incorporar a {caja}:** botón directo, visible cuando la caja asignada está abierta. Ingresa el efectivo a su sesión y no se puede deshacer.
- **Quitar caja:** deja el cobro sin caja mientras no se incorporó. Después se puede asignar otra.

## Pestaña Sesión

La caja abierta y la cerrada usan la misma estructura: una fila de cuatro datos y debajo las tarjetas de trabajo. Abierta muestra Últimos movimientos, Movimiento manual y Cerrar caja. Cerrada no tiene Movimiento manual: Últimos movimientos ocupa su lugar, junto a Abrir caja.

Con la caja cerrada, los cuatro datos muestran el último cierre y Últimos movimientos muestra los últimos 7 días de la caja elegida, sin cierres eliminados del listado y con hasta 100 movimientos y 100 ventas. Si el último cierre tiene efectivo contado, debajo del fondo inicial aparece una fila con ese importe y el botón Usar; nunca se completa solo.

Se pueden abrir varias cajas con el mismo usuario: se elige otra en la barra de estado y se abre. El equipo queda trabajando con la última que abrió o eligió, y Ventas cobra en esa. La confirmación del cierre dice qué caja se cierra.

Con la caja abierta, los cuatro datos son los totales de la sesión:

- **Efectivo esperado:** `expectedAmountMinor`, calculado por la API. El detalle desglosa fondo, ingresos manuales y salidas.
- **Efectivo cobrado:** ventas netas de vuelto más cobros de cuenta corriente y cobros incorporados.
- **Tarjeta y Transferencia:** informativos, no entran al efectivo.
- **Últimos movimientos:** ventas en efectivo, vueltos, cobros y movimientos manuales, del más reciente al más antiguo, con conceptos legibles. Con el fondo inicial explican el esperado.

El resumen corresponde a la sesión abierta, no al día civil. No se inventan cantidades de cobros ni usuarios ausentes en la respuesta: la venta no guarda quién cobró, así que esas filas no muestran usuario.

Antes de cerrar, la confirmación avisa si la caja tiene cobros asignados sin incorporar. No impide el cierre.

## Pestaña Historial

Muestra las fechas que se aplican (por defecto, los últimos 30 días) y filtra por caja y, para administradores, por Estado. Todos los filtros se aplican al cambiarlos. Faltante, Sobrante y Sin diferencia se distinguen con texto y color. Conserva Ver cierre y Eliminar/Restaurar.

## Pestaña Todas las cajas

Lista las cajas de las sucursales asignadas al usuario, sin cambiar de sucursal: caja, sucursal, estado, quién la abrió, desde cuándo y responsable. Filtra por sucursal y por estado, e incluye las cajas deshabilitadas. Sólo informa: para operar una caja hay que entrar a su sucursal.

## Tamaños

La caja abierta y la cerrada ocupan lo mismo, para que la pantalla no salte al cambiar de estado: las variables `--cash-metrics-height` y `--cash-row-height` de `index.css` las definen. La lista de movimientos se desplaza por dentro de su tarjeta.

## Imprimir (SISTEMA-211)

Pedido del usuario (27/12/2026): imprimir los movimientos de caja «con el template que ya venimos trabajando» y «que pueda filtrar por fecha y todo eso». El botón está arriba, al lado de Configurar cajas; alcanza con poder ver Caja.

- **Una sola ventana** (`imprimir-caja-dialog.tsx`): los filtros a la izquierda y la hoja A4 a la derecha, que cambia al elegir. Filtra por período (los atajos de Reportes) o Desde/Hasta, caja, usuario y tipo de movimiento. Arranca en lo que se está mirando: la caja abierta desde que abrió, su último cierre si está cerrada, o las fechas y la caja del Historial.
- **Movimientos:** fecha, concepto, usuario, ingreso, egreso y saldo. La apertura (con el fondo) y el cierre (contado, esperado y diferencia) son renglones con su fecha y su usuario. Si la caja venía de días anteriores empieza con «Saldo anterior». Con un filtro de usuario o tipo no hay columna de saldo: no sería el de la caja.
- **Total por caja:** un interruptor (prendido al abrir) suma, al terminar cada caja y antes de pasar a la siguiente, un renglón con el total de ingresos y el de egresos. No aplica a Cierres.
- **Cierres:** un renglón por apertura y cierre. La que sigue abierta figura, pero no suma en los totales.
- Arriba, la caja con cuándo abrió y cerró (si es una sola sesión) y el efectivo del período por concepto. Sin leyendas ni firmas: el usuario pidió sólo los datos.
- `GET cash/impresion?from&to` devuelve enteras las sesiones que estuvieron abiertas algún rato entre esos días, también la abierta, hasta un año. El esperado, el contado y la diferencia son los guardados al cerrar; la web (`lib/caja-para-imprimir.ts`) sólo acumula el saldo.
- Quien no cargó su nombre figura con su correo, también en los cierres que guardaron «Usuario sin nombre configurado».

## Configurar cajas

Abre un popup con las pestañas Cajas, Reglas operativas y Cierres y arqueos. Crear una caja usa la sucursal activa, no abre una sesión y bloquea envíos simultáneos. Los errores se muestran dentro del popup.

Sin cajas (SISTEMA-160): en Sesión no se muestra el hueco de los indicadores ni «Abrir caja», que no tiene qué abrir. En su lugar, un recuadro dice «Todavía no hay cajas en esta sucursal» (o «No hay cajas habilitadas» si sólo hay eliminadas), con el botón «Crear caja» que abre este popup en Cajas. Sin permiso para configurar, pide que la cree quien administra. En el popup, la lista vacía ocupa lo mismo que el formulario y señala dónde crearla.

Primera caja (26/12/2026): la ventana «Crear nueva caja» de SISTEMA-204, que salía sola en Caja y en Ventas, se quitó en SISTEMA-205 a pedido del usuario. Alcanza con el recuadro de arriba y su botón «Crear caja».

Editar y Eliminar caja abren su confirmación (`MaintenanceDialog`). Hasta SISTEMA-160, en modo desarrollo, el `close` del desmontaje doble de React llegaba cuando el popup ya se había vuelto a abrir y lo quitaba al instante: los botones parecían no hacer nada. Ahora el aviso de cierre sólo cuenta si el popup quedó cerrado.

Ventas muestra la caja donde se cobra y, con varias abiertas, permite cambiarla. Cuenta corriente y notas de crédito identifican las sesiones por el nombre de la caja y sugieren la elegida en el equipo o, si no hay, la que abrió el usuario; si abrió varias, hay que elegirla.

## Actualización de datos

Al volver a la ventana, o cada 12 minutos, se renueva el token y la pantalla vuelve a consultar. Los datos anteriores quedan a la vista hasta que llega la respuesta: vaciarlos antes hacía parpadear los importes.
