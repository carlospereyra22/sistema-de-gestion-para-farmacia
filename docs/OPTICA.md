# Ópticas

SISTEMA-206 (26/12/2026). Módulo `OPTICA` («Recetas y trabajos»), que existe sólo en el rubro Óptica
(`MODULO_SOLO_DE`, ver `EMPRESAS.md`). El superadmin crea la empresa eligiendo **Óptica** y sale lista: categorías,
textos, dibujo de Inicio y catálogo online del rubro. En el menú aparece **Trabajos**.

## Qué se puede hacer

- **Recetas**: graduación de cada ojo (esfera, cilindro, eje, adición, distancia pupilar y, si hace falta, altura y
  prisma), para lejos, cerca, bifocal, multifocal u ocupacional; o lentes de contacto, con curva base, diámetro y color.
  Con médico, matrícula, fecha y próximo control. Propone pasar el cilindro al otro signo. Se imprime una copia.
- **Trabajos**: qué se encargó (anteojos, lentes de contacto, reparación u otro), con qué receta, cristal, material,
  tratamientos, armazón del stock o escrito a mano, laboratorio, medidas, indicaciones y para cuándo se prometió. Cada
  sucursal los numera desde el 1.
- **Por dónde va**: Para mandar, En el laboratorio, Listo para retirar y Entregado. Se puede volver un paso atrás o
  anular con motivo. Si algo se atrasa, se ve en el listado.
- **Para el laboratorio**: hoja para imprimir o texto para pegar en un mensaje. No lleva precios, teléfono, obra social
  ni notas internas.
- **Para el cliente**: comprobante de retiro con lo pagado y lo que resta. No es una factura.
- **Cobrar**: abre Ventas con todo cargado (ver abajo).
- **Obras sociales**: lo que falta cargarle a cada una, para juntar varios trabajos en una sola venta.
- **Para avisar**: listos para retirar, atrasados, control de la vista y reposición de lentes. «Avisar» abre WhatsApp con
  el mensaje armado y anota que se avisó. No hay envíos automáticos.
- **Libro recetario**: los trabajos con receta entre dos fechas, para imprimir apaisado, con lugar para la firma del
  óptico técnico.
- **Hacer otro igual**: repite un trabajo, para reponer lentes o hacer un segundo par.
- **Ficha del cliente**: sus últimas recetas y trabajos, para abrirlos o cargar otros.

## Cómo se cobra

El trabajo no cobra ni mueve stock: lo hace una venta común, que queda enlazada. Así Caja, reportes, factura y cuentas
corrientes funcionan como siempre.

1. «Cobrar» lleva a Ventas el armazón (con su stock) y lo demás como concepto (`SALE_MANUAL_CONCEPTS.md`).
2. En el carrito, lo del trabajo va con el precio y la cantidad acordados, sin ofertas. Si se quita un renglón o se cambia
   el cliente, sale el trabajo entero. Se pueden sumar otros productos, pero no uno igual al del trabajo.
3. **Seña**: se carga lo que entrega y el resto pasa a Cuenta corriente. Lo que falta se cobra después desde Cuentas
   corrientes con «Pagar todo». La venta ya deja definido qué se debe de cada artículo (`pendienteDeLaSenia`): no hay que
   conciliarla a mano, como otras compras con pago combinado.
4. **Obra social**: es un cliente más. Su parte va en otra venta a su nombre, a cuenta hasta que pague.
5. Si se anula la venta, o se le hace la nota de crédito por todo, el trabajo vuelve a quedar sin cobrar. Con una
   devolución parcial sigue cobrado.

El stock del armazón baja con la venta del cliente; si la obra social lo cubre entero, con la de ella.

## Reglas

- **A cuenta sin crédito**: lo que resta de un trabajo puede quedar a cuenta aunque el cliente no tenga cuenta corriente
  habilitada y quien cobra no tenga permiso para fiar. Hasta el total acordado de ese trabajo y no más. Fuera de un trabajo
  no cambia nada.
- Los productos del stock van al precio de Ventas: el de la lista del cliente y con las reglas de redondeo. Si cambia el
  cliente, cambia el precio que nadie tocó; el escrito a mano queda.
- Cobrar pide el permiso de vender: un Cajero cobra trabajos aunque no los pueda cargar ni entregar. Los conceptos del trabajo no piden el de conceptos manuales. Bajar el precio de un
  producto del stock al cargar el trabajo pide el de descuentos; subirlo, el de aumentar precios.
- Permisos: `PARTY_READ` para ver y `PARTY_MANAGE` para cargar y cambiar. Lo que cobra el laboratorio lo ve sólo quien
  tiene `COST_READ`. El óptico técnico lo cambia quien administra la organización.
- Las recetas son de la empresa; los trabajos, de una sucursal, y se ven sólo con acceso a ella.
- No se elimina un cliente ni una obra social con trabajos sin entregar o sin cobrar.
- Nada se borra: recetas y trabajos se anulan con motivo. Anular un trabajo ya cobrado no devuelve la plata ni el stock: la
  venta se anula aparte, o se le hace la nota de crédito, desde el historial de Ventas. La pantalla lo avisa.
- Una vez cobrado no cambian los precios, lo que lleva ni la obra social; el resto sí.
- La API controla que la venta lleve exactamente lo acordado. Dos cajas a la vez cobran el trabajo una sola vez, y
  reintentar no duplica nada.
- Las medidas y los importes se guardan como enteros. La API rechaza lo imposible (cilindro sin eje, eje mayor a 180,
  esfera que no va de a 0,25). Un signo mal copiado no lo puede detectar.
- Necesita conexión: no guarda copia en la PC ni se cobra un trabajo sin internet.

## Lo legal: a confirmar

El libro toma lo que pide el Decreto 419/1971 de la provincia de Buenos Aires: paciente, domicilio, número de trabajo,
fecha, médico, corrección de los dos ojos, distancia entre pupilas y entrega; en lentes de contacto, también curva,
diámetro y color. Es de una sola provincia. **Cada óptica tiene que confirmar con su Colegio** si acepta estas hojas o
si hay que pasarlas al libro rubricado. El sistema no reemplaza el archivo de la receta original.

## Qué no hace

Turnos, foto de la receta, conexión con obras sociales, avisos automáticos y herramientas de óptica en el asistente. El
costo del laboratorio se anota en el trabajo, pero no entra en los márgenes de Reportes ni crea la deuda: la factura del
laboratorio se carga en Compras o en Cuentas por pagar.

## Código

- API: `apps/api/src/optica/`, rutas bajo `/api/v1/organizations/:org/optica`. El enlace con la venta está en
  `cobro-de-trabajos.ts` y lo llama `sales.service.ts` dentro de la misma transacción.
- Web: `trabajos-workspace.tsx`, `optica-*.tsx`, `elegir-cliente.tsx`, `lib/optica*.ts` y `lib/trabajo-en-venta.ts`
  (lo que cambia en Ventas).
- Pruebas: `reglas.spec.ts`, `test/optica.integration.spec.ts`, `lib/optica.test.ts`, `lib/trabajo-en-venta.test.ts` y
  `trabajos.test.tsx`.
- Entorno de prueba: `scripts/fluidez/entorno.mjs`, cuenta `optica@fluidez.local`.
