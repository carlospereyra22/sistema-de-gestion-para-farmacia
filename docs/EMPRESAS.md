# Empresas de cualquier rubro

SISTEMA-178 (20/12/2026). El sistema deja de ser sólo para farmacias: desde el panel de plataforma
se crea una **empresa** de un rubro, con los módulos que le corresponden, y una misma persona puede
manejar varias. Las farmacias que ya existían quedan como rubro Farmacia, con todo prendido y sin
ningún cambio.

## Qué es una empresa

Cada empresa es una `Organization` aparte: sus productos, stock, clientes, caja, CUIT, colores, plan y
abono. Entre empresas no se mezcla nada. Lo único que se comparte es la **cuenta de la persona**: entra
con el mismo correo y la misma clave a todas, y en cada una tiene su rol y sus sucursales. Entre las del
mismo dueño se puede pasar mercadería, siempre con una transferencia (ver
[Transferencias entre empresas](#transferencias-entre-empresas)).

## Rubros y módulos

`RUBROS` y `MODULOS_DE_GESTION` están en `packages/contracts/src/index.ts`.

| Rubro            | Arranca sin                              |
| ---------------- | ---------------------------------------- |
| Farmacia         | (tiene todo)                             |
| Pañalera         | Medicamentos                             |
| Veterinaria      | Medicamentos, Base de medicamentos y PVP |
| Óptica           | Medicamentos, Base de medicamentos y PVP |
| Comercio general | Medicamentos, Base de medicamentos y PVP |

| Módulo                     | Qué incluye                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| Medicamentos               | Receta, droga, laboratorio y genéricos                                                   |
| Base de medicamentos y PVP | Buscar en la base (Inicio, Productos y Compras), tomar el PVP y precios para revisar     |
| Seguimientos               | Seguimientos de clientes                                                                 |
| Ofertas                    | Ofertas y promociones                                                                    |
| Compras                    | Compras, proveedores y lo que se les debe                                                |
| Transferencias             | Mercadería entre sucursales y entre empresas del mismo dueño                             |
| Finanzas                   | Tesorería y Contabilidad                                                                 |
| Mascotas                   | Ficha, historia clínica y avisos a los dueños (sólo veterinarias, ver `MASCOTAS.md`)     |
| Recetas y trabajos         | Recetas, trabajos al laboratorio, obras sociales y libro (sólo ópticas, ver `OPTICA.md`) |

- El rubro decide con qué **arranca** la empresa. Después el superadmin prende o apaga cada módulo
  en el detalle de la empresa; cambiar el rubro no toca los módulos.
- **Mascotas existe sólo en Veterinaria** (SISTEMA-202) **y Recetas y trabajos sólo en Óptica** (SISTEMA-206), con la misma regla que Medicamentos: qué módulo es de un
  solo rubro está en `MODULO_SOLO_DE` (`packages/contracts`).
- **Medicamentos existe sólo en Farmacia** (SISTEMA-192). En una pañalera o un comercio
  cuenta siempre como apagado aunque la base lo tenga prendido, no se ofrece en el panel y la API rechaza
  prenderlo. Así nunca aparecen laboratorio, droga, receta ni «Es medicamento», y siempre están Marca y
  [Talles y colores](TALLES_Y_COLORES.md). La **Base de medicamentos y PVP** es otro módulo: la pañalera la usa
  en Inicio y al crear productos. En el código se lee con `modulosQueNoTiene()`, nunca la columna sola.
- La base guarda **sólo los apagados** (`Organization.modulosApagados`): un módulo nuevo del sistema
  queda prendido para todos sin migrar nada.
- Los módulos que se contratan aparte (Catálogo online, Preventa, Puntos, Juegos, IA, Mercado Pago)
  siguen igual, ver `PLATFORM.md`.

### Categorías con las que arranca (SISTEMA-189)

Cada rubro arranca con sus categorías (`apps/api/src/catalog/categorias-iniciales.ts`): la pañalera con
Pañales, Toallitas húmedas, Ropa de bebé, etc.; el comercio general con Alimentos, Bebidas, Limpieza, Bazar y
hogar, etc. (SISTEMA-215: antes salía con las de farmacia, Medicamentos incluida). Una
empresa ya creada que tiene las de farmacia **sin usar ni cambiar** pasa sola a las de su rubro al entrar a
Productos o Categorías: las que sobran se archivan, no se borran. Si alguna tiene productos, ofertas,
mínimos o cambios, no se toca nada.

Las crea la API la primera vez que las pide alguien que administra el catálogo. En la web las pide
`opcionesDelRubro` (`lib/opciones-del-rubro.ts`), que usan Productos, Categorías y la carga de productos
desde una compra: antes lo hacía sólo Productos, y quien entraba directo a Categorías en una empresa nueva
veía «Todavía no hay categorías».

**Pocas principales y lo parecido adentro** (SISTEMA-194, pedido del usuario): como mucho diez principales
por rubro. Antes de sumar una, ver si entra en otra como subcategoría. La pañalera sale con Pañales
(Pañales para bebé, Pañales para adultos), Toallitas húmedas, Higiene (Higiene del bebé, Higiene personal),
Cremas y óleos (Protección solar), Leches y alimentación, Mamaderas y chupetes, Ropa de bebé, Juguetes y
accesorios, Mamá y maternidad y Perfumería.

Las pañaleras que habían salido con doce sueltas se acomodan solas la próxima vez que alguien que
administra el catálogo entra a Productos o Categorías: las categorías cambian de lugar con sus productos y
no se archiva ninguna. Si la empresa ya las había cambiado, o alguna tiene ofertas, mínimos o redondeos,
quedan como están.

### Cómo corta un módulo apagado

- En la API, `@RequiereModulo("OFERTAS")` marca las rutas que **empiezan** algo nuevo y
  `ModuloInterceptor` responde 403 con `error: "MODULO_APAGADO"`. Lo que **termina** algo ya empezado
  (recibir una compra, pagarle a un proveedor, anular) no lleva la marca: apagar un módulo no deja nada
  trabado.
- En la web, `useModulo()` y `permisosEnEmpresa()` (`apps/web/src/lib/empresas.ts`) esconden el menú, los
  campos y los filtros. Es sólo lo que se muestra: la que decide es la API.
- Apagar un módulo no borra datos. Al prenderlo vuelve todo como estaba.

### Palabras

- Sin Medicamentos (o sea, siempre fuera de una farmacia), el laboratorio de un producto se llama **Marca** en la gestión
  (`useTextosDelRubro()`) y en el catálogo online (`palabra()`). Es el mismo dato.
- Los ejemplos («Ej.: Sancor Bebé 1…») y los textos del seguimiento de clientes salen del **rubro**, aunque
  Medicamentos esté prendido: `TEXTOS_DEL_RUBRO` en `apps/web/src/lib/empresas.ts` (SISTEMA-189).
- Los textos comunes a todos dicen "empresa" o "local", no "farmacia".
- La IA (asistente de la gestión y chat del catálogo) se presenta según el rubro con
  `instruccionesDelRubro()`. Una farmacia recibe las instrucciones de siempre, sin cambiar una coma.

### Inicio

Con la base de medicamentos y PVP, Inicio lleva el mismo buscador que la farmacia. Sin ella, uno de los
productos propios (SISTEMA-184). Ver
`DASHBOARD_OVERVIEW.md`.

### Base de medicamentos y PVP sin el resto de Medicamentos

SISTEMA-184 (22/12/2026, pedido del usuario): una pañalera vende productos que tienen PVP (leches,
cremas). El módulo `BASE_PVP` se separó de Medicamentos y queda prendido en farmacias y pañaleras; en un
comercio nuevo arranca apagado. Con él:

- Inicio lleva el mismo buscador que la farmacia (AlfaBeta, FEB, Vademécum y nuestra base).
- El alta y la edición de productos buscan en la base por nombre o código y vinculan. Lo vinculado se guarda
  como medicamento (la API lo exige) y toma el PVP de las 09:00 y las 17:00, con las reglas de siempre: lleva
  lote. En el formulario el interruptor se llama «Con PVP de la base»; apagarlo quita el vínculo.
- Fuera de la farmacia lo vinculado no pasa a la categoría Medicamentos y se vende por unidad salvo que se
  cambie. Por unidad también sigue al PVP, con el aumento que le ponga el negocio (SISTEMA-205).
- Compras también usa la base (SISTEMA-193): reconoce los renglones de una factura, sugiere el producto con su
  PVP y sabe cuántas unidades trae la caja. Lo que se crea desde ahí queda por unidad y sin la categoría
  Medicamentos, como en Nuevo producto.
- «Para revisar» (Listas de precios) y su aviso en la campana funcionan con Medicamentos **o** con la base
  (SISTEMA-193): `@RequiereModulo("MEDICAMENTOS", "BASE_PVP")` deja pasar con tener uno.
- En la web, lo que busca en la base o sigue sus precios pregunta `useConBase()`; `useModulo("MEDICAMENTOS")`
  queda sólo para receta, droga, laboratorio y genéricos. Confundirlos le sacó Compras y «Para revisar» a la
  pañalera en SISTEMA-192 (corregido antes de publicarse).

### Con qué sale una empresa nueva

Todo lo de un rubro se define **por rubro**, nunca para una empresa en particular: así la próxima pañalera sale
igual que la primera, sin prender ni corregir nada. `apps/api/test/panalera-nueva.integration.spec.ts` crea una
desde el panel y controla módulos, base con PVP, precios para revisar, seguimiento, categorías y talles; también
que la farmacia siga como siempre. Al ajustar algo de un rubro, sumarlo a esa prueba.

### Agregar un rubro

1. Sumarlo a `RUBROS` con los módulos que arrancan apagados.
2. Migración aditiva que agregue el valor al enum `Rubro`.
3. Su frase en `QUE_ES` (`apps/api/src/organizations/modulos.ts`); TypeScript avisa si falta.
4. Lo que TypeScript también exige: sus textos en `TEXTOS_DEL_RUBRO` (`apps/web/src/lib/empresas.ts`) y su ícono en
   `platform-rubro.tsx`.
5. Lo que **no** avisa y hay que mirar: categorías iniciales (`categorias-iniciales.ts`), dibujo de Inicio
   (`dashboard-welcome.tsx`), diseños del catálogo (`LO_SUYO` en `lib/catalogo-diseno-rubro.ts`) y banners de ejemplo
   (`apps/catalogo/src/lib/ejemplos.ts`). Sin eso sale como un comercio general.
6. Si tiene un módulo propio, va en `MODULO_SOLO_DE`: como la base guarda sólo los apagados, uno nuevo queda prendido
   para todos.
7. Un caso en `apps/api/test/panalera-nueva.integration.spec.ts`.

Transferencias entre empresas no pide ningún paso: su prueba recorre `RUBROS`, así que el nuevo se prueba solo.

## Varias empresas con la misma cuenta

- Para sumarle un negocio al dueño de una empresa, en su ficha del panel: **Crear otra empresa para este
  dueño**. Abre el alta con su correo ya cargado y su cuenta confirmada. En la ficha, el tipo de negocio
  se muestra fijo y se cambia aparte con «Cambiar»: no es una lista de empresas.
- En el alta, si el correo del dueño ya tiene cuenta, el panel muestra en qué empresas está y pide
  confirmar para sumarle la nueva. Entra con la clave de siempre: no se genera otra ni se le cambia.
  Sin confirmar, el correo repetido se rechaza. Una cuenta de plataforma o desactivada no se puede usar.
- El menú de la cuenta muestra **Empresa** arriba de Sucursal sólo a quien entra a más de una. Al
  elegir otra cambia todo: menú, colores, logo, permisos, módulos y sucursales.
- Con una venta a medio cargar, avisa antes de cambiar. Las ventas hechas sin conexión se siguen
  enviando aunque se cambie de empresa. Los pedidos de preventa sin enviar quedan guardados en su
  empresa y salen al volver a ella; el menú de Preventa lo avisa.
- La última elegida se recuerda en ese navegador. Dos pestañas pueden estar en empresas distintas.
- Si una empresa está bloqueada por el abono, desde esa misma pantalla se puede pasar a otra.

## Transferencias entre empresas

SISTEMA-203 (24/12/2026, pedido del usuario). Desde Transferencias se puede mandar mercadería a otra empresa del
mismo dueño, por ejemplo de la farmacia a la pañalera. Las reglas de negocio están en `BUSINESS_RULES.md`; acá,
cómo funciona.

**Sirve para cualquier empresa, también las que se creen después.** En el código no hay nombres de empresas ni
listas de rubros. A quién se puede mandar sale de quién es el dueño; el PVP, del vínculo de cada producto; el aviso
de receta, de si el rubro lleva Medicamentos; la categoría, del nombre. Una empresa nueva con la misma cuenta
aparece sola como destino.

### Los pasos

1. **Preparar.** En «Nueva transferencia» se cargan todos los productos que se mandan juntos.
   Muestra **Empresa destino** sólo si el dueño tiene más de una; por defecto queda la actual. Si va algo bajo receta a una que no es farmacia, avisa y se acepta o se cancela.
2. **Despachar.** Un resumen para confirmar, con lugar para anotar el remito o la factura. Baja el stock de quien
   envía y queda fijo el costo con que salió.
3. **Recibir.** La campana de la otra empresa avisa «Mercadería por recibir». Al tocar «Recibir» se ve, producto por
   producto, a cuál entra. Con varios, cada uno va resumido (si se crea o a cuál entra, y si le cambia el precio) y
   se abre con «Cambiar»; arrancan abiertos sólo los que piden una decisión.
4. **Cancelar.** Quien envía, mientras no se haya recibido: el stock vuelve al mismo lote. Vale también dentro de
   una misma empresa.

### A qué producto entra

Cada empresa tiene su catálogo: el mismo producto es otra ficha, con otro precio. Se lo reconoce, en este orden,
por:

1. **lo que ya entró antes** entre esas dos empresas, en cualquiera de los dos sentidos;
2. el **código de barras** (los internos `SG…` no cuentan: son de cada empresa);
3. el **mismo PVP**, si hay uno solo que se vende igual.

Por el **nombre** sólo se sugiere y decide la persona, porque sumarlo al que no es mezclaría dos productos. Si no hay
ninguno, se crea con los datos y la foto de quien envía. No viajan el proveedor, las ofertas, las listas de precios,
el código interno, en qué se abre ni el modelo de talles.

### El precio y el PVP

El vínculo con el PVP es de cada producto y la corrida de las 09:00 y las 17:00 no mira módulos ni rubros. Por eso
alcanza con copiarlo: ese producto sigue el PVP aunque la empresa no tenga la base prendida, y no se le prende nada.

| Lo que llega                        | Qué pasa en la que recibe                                            |
| ----------------------------------- | -------------------------------------------------------------------- |
| Con PVP, y allá no existe           | Se crea vinculado, con el PVP                                        |
| Con PVP, y allá existe sin PVP      | «Seguir el PVP» viene marcado, con el precio de ahora y el que queda |
| Con PVP, y allá ya lo sigue         | Sólo entra el stock                                                  |
| Con PVP, y allá el precio es a mano | Se respeta el precio a mano                                          |
| Sin PVP, nuevo                      | Entra con el precio de quien envía, que se puede cambiar             |
| Sin PVP, ya existe                  | Su precio no cambia                                                  |

Sigue el PVP lo que se vende por caja, fraccionado o, si quien envía lo vende así, por unidad. Lleva el aumento
sobre el PVP de quien envía (SISTEMA-205).

### La plata

Pasa **al costo** y no es una venta: ninguna de las dos gana ni pierde, y los reportes no la suman a las ventas.
«Cuánto se pasaron», arriba en Transferencias, muestra cuánto se pasó con cada una (pide ver costos). En Contabilidad las dos
lo anotan con el mismo importe (ver `FINANZAS.md`). La factura entre CUIT distintos se hace por fuera: una venta del
sistema bajaría el stock dos veces.

### En el código

| Qué                                                             | Dónde (`apps/api/src/transfers/`) |
| --------------------------------------------------------------- | --------------------------------- |
| Los pasos: preparar, despachar, recibir y cancelar              | `transfers.service.ts`            |
| Destinos, qué falta recibir, recepción, buscador y resumen      | `entre-empresas.service.ts`       |
| De quién es cada empresa y si ahora puede recibir               | `empresas-del-dueno.ts`           |
| A qué producto entra, crearlo y vincularlo al PVP               | `producto-en-destino.ts`          |
| Lote, vencimiento y costo al entrar; devolver lo que se canceló | `stock-entre-empresas.ts`         |

Los asientos los arma `apps/api/src/finanzas/contabilidad-documentos.ts`. En la web, `transferencias.tsx` junta la
lista (`transfer-list.tsx`) y la ventana para armarla (`nueva-transferencia.tsx`, con sus renglones en
`lib/renglones-de-transferencia.ts`). La ventana para recibir es `recibir-de-otra-empresa.tsx` y su lógica está en
`lib/recepcion-entre-empresas.ts`.

La prueba es `apps/api/test/transferencias-entre-empresas.integration.spec.ts`: todos los rubros contra todos, con
empresas creadas desde el panel y sin configurarles nada.

## Reportes de varias empresas

Quien ve reportes en dos o más empresas tiene el filtro **Empresa** antes de Sucursal:

- **Una empresa**: todas las pestañas con los datos de esa, por sucursal o todas, sin salir de la
  empresa en la que está trabajando.
- **Todas las empresas**: el Resumen suma ventas, ganancia, ticket promedio y medios de pago; compara las
  empresas entre sí, con sus sucursales, y muestra los cierres de caja de cada una. Las demás pestañas
  son de cada empresa (productos, stock y clientes distintos) y piden elegir una.

`GET /api/v1/reports/empresas?from&to&comparison` (`ReportEmpresasService`) usa las mismas consultas que
el Resumen, así que cada renglón coincide con el Resumen de esa empresa. La API decide cuáles entran:

- sólo aquellas donde la persona sigue activa, tiene `REPORT_READ` y alguna sucursal asignada;
- la ganancia suma sólo donde tiene `REPORT_PROFIT_READ`, y avisa cuál falta;
- una empresa bloqueada por falta de pago no se suma y se avisa.

El reporte conjunto necesita conexión. El Resumen de cada empresa sigue saliendo sin internet con lo
guardado en la PC.
