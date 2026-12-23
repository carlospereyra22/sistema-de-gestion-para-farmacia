# Precio unitario especial en Ventas

La celda Precio unit. admite edición directa para productos del catálogo. Al entrar se selecciona el importe sin separador de miles; Enter o salir del campo confirma, Esc cancela. Acepta pesos y centavos. El precio se presenta centrado, con tamaño y peso equivalentes al subtotal; el borde aparece al pasar el cursor o editar. Escribir el precio de lista restablece el valor original. También se puede escribir un precio mayor que el de lista (SISTEMA-184), con el permiso SALE_PRICE_OVERRIDE.

Al pasar el cursor o enfocar se muestra una tarjeta con el costo registrado por unidad de stock de los lotes vendibles de la sucursal, identificando cada lote. No se calcula un costo promedio ni se convierte el costo por el divisor comercial de precio. Si no hay lotes disponibles se informa que no hay costo disponible (un costo guardado en cero sí se muestra). Se muestran hasta cuatro lotes y se informa si hay más para consultar en Inventario. Es una referencia del stock consultado, no una asignación definitiva de los lotes de la venta. La tarjeta se renderiza fuera del área desplazable para evitar recortes y se cierra al desplazar, desenfocar o retirar el cursor.

La tarjeta de costo se oculta automáticamente a los dos segundos, incluso manteniendo el cursor encima. Esta duración es independiente de las notificaciones generales. Volver a entrar con el cursor permite mostrarla nuevamente. Sólo puede haber una tarjeta visible: entrar en otro producto cierra la anterior inmediatamente. Salir, desplazar o desmontar el campo cancela su temporizador; la limpieza de una fila anterior no afecta al aviso más reciente.

Abrir el menú de cuenta descarta cualquier tarjeta de costo visible y bloquea nuevas tarjetas por hover o foco hasta cerrarlo. Cerrar o desmontar el menú libera el bloqueo sin reabrir automáticamente un costo anterior. Se aplica a todos los anchos de pantalla, incluida la vista compacta.

El backend resuelve el precio vigente de la lista y sus respaldos, valida `requestedUnitPriceMinor` contra el importe original y exige `expectedUnitPriceMinor`. El campo es opcional, compatible con clientes anteriores, y no se permite combinarlo con un concepto manual. La operación utiliza los permisos, transacción y FEFO existentes. No hay migración ni cambio de ProductPrice.

SaleItem conserva el precio especial efectivamente vendido; los descuentos generales siguen en discountMinor. La auditoría COMPLETED conserva priceOverrides con precio original, nuevo, cantidad y motivo, junto con el actor. Tickets (incluida agrupación por lotes), instantáneas fiscales, saldos y devoluciones usan los importes históricos vendidos.

El subtotal se recalcula al editar. Si el descuento general ya aplicado supera el nuevo subtotal de la fila, se pide corregirlo antes. Los pagos se revisan con el mismo criterio del descuento general: sólo puede reducirse la financiación pendiente; no se cambian silenciosamente efectivo/tarjeta/transferencia. Al cambiar los precios efectivos o la selección comercial se retiran precios especiales del borrador y se revisan pagos.

El campo usa la detección de ráfaga del control de cantidad: un escaneo rápido terminado en Enter intenta agregar el producto y no aplicar el código como precio; Enter/Esc devuelven el foco al buscador. La lectura física debe verificarse con el escáner instalado.

Pruebas: límites/precio obsoleto en servidor; venta descontada repartida en dos lotes con descuento general, ticket, catálogo intacto, auditoría y anulación; instantánea fiscal de homologación con SOAP simulado; presentación accesible del editor. Ninguna prueba emite en ARCA real.

# Descuento por producto en el carrito

La columna Descuento permite ingresar porcentaje (0–100, hasta dos decimales) o pesos por unidad sobre el precio original de la lista. Convierte la entrada al precio especial existente; no suma una segunda rebaja. Cambiar de unidad sólo cambia la presentación. Precio unitario sigue siendo editable y ambos campos se sincronizan. El precio original aparece tachado cuando hay rebaja.

Se confirma al salir del campo o con Enter; Escape descarta la edición. Vacío o cero restaura el precio original. Se mantienen las validaciones transaccionales del precio especial, los pagos y el descuento general posterior. Los conceptos manuales no incorporan este control. El porcentaje se redondea a centavos sobre el precio final; no se guarda un porcentaje adicional ni se modifica el catálogo.

# Descuento o aumento: el signo − / + (SISTEMA-184, 22/12/2026)

La columna Descuento y el Descuento general tienen a la izquierda un signo que arranca en **−** (descuento). Con **+** lo escrito, en % o en $, aumenta el precio sólo en esa venta. El + aparece con el permiso SALE_PRICE_OVERRIDE y el − con SALE_DISCOUNT. Un aumento en porcentaje admite hasta 1000 %. El signo va dentro del campo, en el renglón y en el general: aparte ensanchaba el pie y mandaba el total y Cobrar a otra fila en notebooks.

- **Por producto**: usa el precio especial de siempre (`requestedUnitPriceMinor`), ahora también por encima de la lista. Como todo precio manual, reemplaza la oferta de ese producto.
- **General**: `lib/recargo-general.ts` reparte el aumento entre los renglones y lo manda por unidad en `surchargeUnitMinor`. La API lo suma al precio después de calcular las ofertas. En un concepto manual sube directamente su importe.
- **Centavos**: el aumento va adentro del precio unitario, que es entero en centavos. Si ningún producto tiene cantidad 1 puede quedar unos centavos por debajo ($ 100 en 3 unidades suma $ 99,99). La pantalla muestra lo que realmente se cobra.
- **Ticket y factura**: `SaleItem.listUnitPriceMinor` guarda el precio de lista cuando la cajera lo cambió. `sales/renglon-impreso.ts` (y su par en `lib/descuentos-venta.ts`, para el ticket sin conexión y el historial) muestra la rebaja como descuento y el aumento sólo como precio final. La instantánea fiscal guarda lo mismo; el importe de cada renglón y el total no cambian. Las ventas anteriores no tienen el dato y se siguen imprimiendo como antes.
- En pantalla la cajera sí ve cuánto aumentó, en el carrito y en el pie.
