# SISTEMA-181 · Revisión de fluidez para Claude Code

Trabajo local sobre `feature/SISTEMA-181`, base `ad6c6d7` de `main` (SISTEMA-180).
La rama de pagos SISTEMA-179 queda aparte. Los cambios de esta revisión siguen en el directorio de trabajo, incluidos archivos nuevos. Otra PC que sólo descargue la rama remota no los recibirá hasta que se suban. Esta revisión abarca web, API, tipos de respuestas compartidos y pruebas con datos sintéticos. No hay migraciones nuevas ni despliegues externos.

## Pendientes para retomar · 22/12/2026

**Empezá por el punto 1.** Es el que mejor reproduce lo que vio Carlos al navegar enseguida. Las casillas abiertas representan verificaciones pendientes o mejoras por evaluar. Los cuatro fallos del punto 7 sí están reproducidos. El detalle técnico y los comandos de referencia están en la sección siguiente.

### Prioridad alta · primera entrada y confianza en los datos

- [ ] **1. Medir desde el primer clic en una PC nueva.** Con un perfil vacío y 250 ms de latencia, entrar a Inventario, Tesorería o Contabilidad apenas se habilita el menú. Usar una sesión nueva por destino. Repetir tras aparecer el resumen y con las copias listas. Registrar cuatro momentos por separado, desde el clic hasta la respuesta visual, la primera fila o saldo correcto, la confirmación del servidor y la habilitación de las acciones. Probar también una empresa sin movimientos. El recorrido automático actual espera el resumen y el visual deja 20 s para la precarga. Para cubrir el clic más temprano hay que ampliar la prueba o hacerlo manualmente.
  - **Referencia de Inventario.** Con 60.000 productos se midieron 363 ms hasta las diez filas y 34 ms al volver. Confirmar un único pedido de página y que búsqueda, lotes y costos respeten la sucursal y los permisos.
  - **Referencia de Finanzas.** Con 553 productos las vistas llegaron a los 459 y 777 ms desde que se abrió el menú. Con la precarga terminada se vieron el saldo y el asiento en 35 y 34 ms. Verificar qué pasa al elegir antes de que lleguen, con ratón, teclado y toque. Mantener la validación de las operaciones y comprobar que la precarga no escriba datos.
- [ ] **2. Buscar parpadeos durante el uso real.** Alternar rápidamente Productos, Ofertas, Inventario, Listas de precios y Cuentas por pagar. Entrar y salir mientras cargan, escribir, borrar filtros, paginar y abrir formularios y diálogos de Compras y Distribución. Revisar el foco, la posición de la tabla y los botones a 1.600 y 1.920 px. Guardar una grabación o secuencia de cuadros si hay saltos. Con datos válidos, las filas y los totales deben seguir visibles al actualizarse. Sin datos previos, evitar ceros o mensajes de lista vacía hasta confirmar el resultado. Conservar el menú sin indicador de copia.
- [ ] **3. Probar respuestas tardías, cortes y cambios de usuario.** Invertir el orden de dos búsquedas, cambiar de sucursal y de operador con permisos distintos, interrumpir la primera copia y una renovación, cerrar la pestaña y reconectar. Ensayar dos escaneos seguidos en Ventas y un pago y cierre de caja simulados. Verificar precios, cantidades, saldos, permisos y conciliación al volver la red. Ninguna respuesta anterior debe restaurar datos viejos, mostrar información ajena ni duplicar operaciones. El ensayo sin conexión ya comprobó que se guarda el cierre. Falta verificar la conciliación posterior.

### Prioridad media · equipos, duración y carga simultánea

- [ ] **4. Repetir en una PC de recursos limitados.** Comparar una ejecución normal con otra con CPU limitada en el navegador y otra en un equipo de menor capacidad, si está disponible. Mantener iguales catálogo y latencia. Medir tareas largas, memoria de la pestaña, RAM libre de Windows y duración de las copias. El parámetro `--memoria-base 768` limita PostgreSQL, no simula una PC lenta. No provocar paginación deliberada en esta PC.
- [ ] **5. Simular una jornada de trabajo.** Empezar por `--vueltas 25` y `--reinicio`. Después variar códigos escaneados, clientes con deuda, filtros y pestañas durante un turno completo. Registrar al inicio, durante el turno y al final la memoria tras reposo, los pedidos pendientes, la respuesta del teclado y las filas visibles. Investigar crecimiento sostenido, tareas duplicadas o deterioro de tiempos. Veinticinco vueltas por las mismas páginas cubren sólo parte del caso.
- [ ] **6. Medir varios operadores y catálogos grandes.** En un entorno aislado comparar uno y varios operadores simultáneos, primero en la misma sucursal y luego en sucursales distintas. Combinar ventas simuladas, consultas y cambios de stock. Registrar errores, tiempos de API y esperas de base de datos. Conciliar stock y saldos al terminar. El recorrido secuencial de volumen no mide concurrencia. Repetir con 80.000 productos y reservar 200.000 para un equipo con margen de memoria. Investigar los picos antes de cambiar la estrategia de copias.

### Trabajo independiente · pruebas generales

- [x] **7. Resolver cuatro fallos previos de la API.** Resuelto en SISTEMA-186 (22/12/2026). Ninguno era un error de la API: las cuatro pruebas habían quedado viejas. No se tocó código de `src/` ni se aflojaron permisos, límites o validaciones. Reproducido y verificado en PostgreSQL 18 descartable, migrado y con el seed, como `gestion_dev`.
  - [x] Catálogo online. El tope del banner es 2400 × 1200 desde SISTEMA-143 (antes 2000). La prueba ahora manda 2600 × 600 y espera el mensaje vigente.
  - [x] Asistente. El vendedor sin `REPORT_READ` sigue sin ver reportes; sólo cambió el texto («No puedo ver los reportes: tu usuario no tiene permiso para eso.», de `herramientas.ts`). La prueba controla el texto exacto.
  - [x] Asistente. El tope de 20 mensajes por minuto vive en memoria del servicio y la prueba reutiliza la instancia, así que el dueño acumulaba mensajes entre casos. Cada caso arranca con el contador en cero. El tope de la API no cambió.
  - [x] Cuentas corrientes. Los 14 permisos existen (los base salen del seed y los detallados de `20261214180000_permisos_detallados`); el 5 era de octubre. Además la prueba armaba `new SalesService(scoped, audit)` sin `AccountsService`, así que la venta no frenaba por deuda vencida (SISTEMA-137). En la API real `SalesModule` importa `AccountsModule` y el freno funciona. La prueba ahora le pasa las cuentas, como el módulo.
  - [x] Además, la suite completa (663 pruebas, 22/12/2026 de noche) mostró otras dos que tampoco eran errores de la API. `juegos.integration.spec.ts` publicaba el catálogo sin forma de pago, que se exige desde SISTEMA-179: ahora prende el efectivo antes, como la prueba del catálogo. `platform-planes-farmatec.integration.spec.ts` armaba la fecha del pago en UTC y, de 21 a 24 h de Argentina, el servidor la rechazaba por futura: ahora usa `commercialToday`, igual que el servidor.

### Cómo cerrar cada punto

Usar datos sintéticos y una base descartable. Respetar los límites de memoria de `AGENTS.md` y correr las pruebas pesadas de a una en esta PC. Comparar varias ejecuciones en condiciones equivalentes. Registrar la cantidad de muestras, la mediana y el peor caso. Los tiempos anteriores son referencias de corridas individuales. El recorrido estándar controla 300 ms de respuesta, 200 ms por tarea larga y 3 s para completar la pantalla en los pasos a los que aplica. Revisar también las filas, los totales y el momento en que se puede operar.

Marcar una casilla sólo con evidencia y dejar el próximo paso si algo quedó pendiente. Si aparece un fallo, guardar cómo reproducirlo, agregar una prueba de regresión y repetir el mismo escenario después de corregirlo.

| Fecha y versión | Punto y escenario | Equipo, datos, red y repeticiones | Resultado antes y después | Evidencia y pendiente |
| --------------- | ----------------- | --------------------------------- | ------------------------- | --------------------- |
|                 |                   |                                   |                           |                       |

**Prompt breve para Claude Code**

> Leé AGENTS.md y la sección «Pendientes para retomar» de docs/SISTEMA-181.md. Revisá el estado local antes de editar y conservá el trabajo existente. Empezá por la primera casilla abierta de prioridad alta. Separá el clic inmediato de la visita con precarga terminada y la aparición de datos de la habilitación para operar. Reproducí con datos sintéticos, corregí sólo problemas confirmados y conservá el diseño, los permisos y las validaciones del servidor. Usá los comandos y los casos detallados de este informe. Actualizá la tabla, las casillas y el próximo paso con evidencia. Dejá los fallos generales en una tarea separada. No publiques ni uses operaciones reales.

## Primera entrada a Inventario y Finanzas · 22/12/2026

Esta medición reemplaza la excepción de Finanzas y el tiempo de Inventario de la revisión anterior. Los resultados históricos se conservan abajo para comparar.

- Inventario usa un solo GET a `branches/:branchId/inventory/pagina` para las diez filas, sus lotes y el total. El servidor reutiliza la búsqueda de catálogo y la lectura de stock de la sucursal, incluidos los controles de costos. Una página sin resultados también valida el acceso. Si la ruta no existe (404) se vuelve al circuito anterior. Los demás errores no disparan la segunda vía.
- La cola del menú pide `finanzas/tesoreria/vista-previa` y `finanzas/contabilidad/vista-previa` con prioridad baja y según los permisos de cada pantalla. Las vistas reutilizan consultas de lectura y sólo ofrecen datos ya guardados. No inicializan ni sincronizan la empresa. Quedan en memoria de la sesión y una respuesta tardía no reemplaza los datos confirmados al abrir.
- El aviso de monotributo de Inicio usaba la misma inicialización que el módulo. En una empresa nueva eso fijaba la fecha de incorporación de movimientos a Tesorería. Ahora el aviso y la lectura de documentos pendientes usan los valores iniciales en memoria cuando corresponde. Las fechas y escalas guardadas se respetan.
- Al entrar se mantienen las consultas normales. Pueden crear el plan, sumar cuentas automáticas o incorporar movimientos pendientes. Las acciones sobre los datos anticipados esperan confirmación. Si la empresa aún no tiene registros, se abre antes de terminar la precarga o la lectura falla, la vista inicial depende del servidor. En el ensayo apareció la cuenta existente desde el primer dibujo y luego se agregaron las cuentas automáticas. El saldo siguió visible.
- La prueba compara recuentos y el máximo de `xmin` en seis tablas de la base descartable antes de iniciar y tras la espera de fondo. Comprueba ambas rutas de vista previa y la ausencia de consultas normales de cuentas, asientos, pendientes y plan antes de abrir Finanzas. Es una comprobación acotada a esas tablas y a esos recorridos.

### Comparación reproducible

```powershell
pnpm --filter @gestion/api build
node scripts/probar-fluidez.mjs --productos 553 --clientes 30 --memoria-base 768 --visual --latencia-inicial 250 --finanzas-inicial
node scripts/probar-fluidez.mjs --productos 553 --clientes 30 --memoria-base 768 --visual --unificados --sin-compilar
node scripts/probar-fluidez.mjs --memoria-base 768 --sin-compilar --reingreso --inventario-inicial --latencia-inicial 250
```

En esta PC, con perfil limpio, 60.000 productos, 3.000 clientes y 250 ms de latencia inicial, se pulsó Inventario al aparecer el resumen de Inicio. La primera página pasó de 646 ms a 363 ms (283 ms menos, cerca del 44 %). La pantalla respondió a los 34 ms y el único pedido de página tardó 263 ms. Al volver se vieron diez filas en 34 ms antes de recibir la respuesta. Pasaron los 44 pasos con y sin conexión. El menú quedó habilitado a los 830 ms, el resumen se confirmó a los 1.624 ms y la copia llegó al 100 % a los 26.261 ms de enviar la clave. Archivo local `.cache/fluidez/2026-12-22T20-34-00-254Z.json`. Son observaciones individuales en el mismo entorno, no percentiles.

En la empresa de 553 productos y 30 clientes, el recorrido con Inventario al entrar registró una respuesta de Tesorería a los 7.869 ms de enviar la clave y de Contabilidad a los 8.413 ms. Las lecturas esperaron su turno en segundo plano. Después de la preparación de 20 s, con 450 ms de latencia simulada se vieron el saldo en 36 ms y el asiento en 35 ms desde el clic. Archivo local `.cache/fluidez/2026-12-22T20-38-58-054Z.json`. La prueba con una empresa sin configuración financiera también pasó el control de las seis tablas en `.cache/fluidez/2026-12-22T20-29-16-128Z.json`.

El botón Finanzas ahora señala el interés del usuario al mantener el puntero, recibir el foco o abrirse. Adelanta las lecturas autorizadas que ya estaban en la cola. En otra ejecución se abrió el menú al aparecer el resumen, con la latencia de 250 ms aún activa. Tesorería terminó su consulta a los 459 ms de abrir el menú (2.209 ms desde la clave) y Contabilidad a los 777 ms (2.527 ms desde la clave). Si se elige antes de recibir la vista, la pantalla usa directamente su consulta habitual. Esta medición de la red se distingue del recorrido visual posterior, que volvió a esperar la preparación y agregó 450 ms de latencia. En ese recorrido pasaron las 48 aperturas. En el primer dibujo de Tesorería se vio el saldo a los 35 ms y en Contabilidad se vio el asiento a los 34 ms. Archivo local `.cache/fluidez/2026-12-22T20-48-16-817Z.json`.

### Comprobaciones de esta revisión

- Compilaron API, contratos y web. Pasaron ESLint y TypeScript de esos paquetes. La compilación web avisó por el tamaño de archivos y la carga de módulos.
- Pasaron los 38 casos específicos de la web. En la suite web pasaron 2.348 de 2.349 en la primera ejecución con `VITE_API_URL=/api/v1` heredado del build. Una prueba de cierres de caja en `record-maintenance.test.tsx` interpreta la ruta con `new URL` sin base. Al repetir el archivo con la configuración de desarrollo pasaron sus nueve pruebas, incluido ese caso.
- En Edge con un perfil nuevo, el ensayo de `probar-sin-conexion.mjs` usó la API y PostgreSQL descartables en 3010 y 5440, el navegador en 4274 y una caja de prueba abierta. En la primera ejecución faltaba esa caja. Al sembrarla pasaron los 31 controles, incluido el cierre pendiente local. Informe en `.cache/prueba-sin-conexion-181-23524/informe.txt`.
- Jest sobre PostgreSQL 18 local descartable, con la configuración de autenticación de prueba, dio 2.849 pruebas aprobadas, 3 omitidas y 4 fallidas. Las cuatro se reprodujeron al repetir los tres archivos afectados sin caché de Jest, leyendo para la transformación de TypeScript las nueve fuentes modificadas de la API desde `ad6c6d7`. En esa comparación pasaron 33 y fallaron las mismas cuatro. Revisarlas como tarea aparte sin relajar permisos, límites ni validaciones.
  - `catalogo-online.integration.spec.ts` espera que se rechace un banner de 2400 × 600 que se admite.
  - `asistente-gestion.integration.spec.ts` espera otra redacción de la denegación de Reportes y en otro caso alcanza el límite de mensajes por minuto.
  - `accounts.integration.spec.ts` pide 14 permisos y espera 5.
- Se reconstruyó la API de Docker local. Se comprobaron las tres rutas en ambas instancias y la respuesta de salud de los puertos 3000 y 3002, además de la web en 5173. No se publicó ni se reemplazó la base de trabajo.

## Revisión visual del menú del 22/12/2026 (medición anterior)

La prueba anterior podía aprobar aunque la primera imagen no tuviera los datos. En Finanzas sólo abría el menú. Tampoco ejercitaba una empresa con Catálogo online y Preventa habilitados. El recorrido nuevo comprueba el contenido visible, además del tiempo de respuesta. Usá el mismo compilado para comparar las dos configuraciones.

```powershell
node scripts/probar-fluidez.mjs --productos 553 --clientes 30 --memoria-base 768 --visual
node scripts/probar-fluidez.mjs --productos 553 --clientes 30 --memoria-base 768 --visual --unificados --sin-compilar
```

La opción `--visual` agrega datos sintéticos en el PostgreSQL descartable. Recorre dos veces 22 destinos de escritorio y los dos diálogos de Distribución. La variante `--unificados` recorre Inicio y Pedidos dos veces con la otra configuración de la empresa. Las pantallas tienen 450 ms de demora de red. El recorrido empieza después del inicio de sesión y de 20 s reservados para las copias. Mide desde el clic hasta la primera lectura después de dos cuadros, vuelve a leer a los 135 ms y al estabilizarse la red. Entre lecturas registra las filas, la opacidad del cuerpo de las tablas, los efectos que detecta el navegador y textos elegidos de cada vista. No mide el tiempo de todos los controles hasta quedar habilitados, ni compara píxeles o todo el contenido de los diálogos. En la prueba estándar con y sin conexión se mantienen los límites de 300 ms de respuesta, 200 ms por tarea larga y 3 s para completar la pantalla.

| Pantallas                                                                                                         | Hallazgo y corrección                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ventas                                                                                                            | Esperaba búsqueda, lotes y precios. Se anticipa hasta una página de 100 productos con stock para el mostrador general. Se descuentan las unidades pendientes locales. La primera página es de lectura y no habilita elegir filas. Se usa el catálogo de trabajo para operar.                                            |
| Clientes, Cuentas corrientes, Proveedores                                                                         | Reutilizan lo que ya se pedía para trabajar sin conexión, incluidos vencimientos. Se evitan totales ficticios con las consultas en curso. En la referencia se veían 0 clientes y $ 0,00 antes de llegar 30 clientes y $ 7.850,20.                                                                                       |
| Catálogo online, Preventa, Pedidos                                                                                | La cola prepara la bandeja de mensajes, el contexto y el listado inicial según permisos y modalidad. El período es parte de la clave. Preparar la pantalla no abre conversaciones ni marca pedidos vistos. Una respuesta anterior no reemplaza el resultado de un filtro posterior.                                     |
| Caja                                                                                                              | Faltaba la configuración. Se mostraba un aviso de falta de permiso y desaparecía el formulario manual. Ahora se reutilizan reglas, gestión y resumen de cobros. Los movimientos y el cierre esperan los permisos de la pantalla.                                                                                        |
| Transferencias                                                                                                    | Una transferencia en estado DRAFT no tenía presentación y el componente fallaba al leer el icono. Se muestra como Borrador, sin acción de despacho. La prueba incluye un borrador y un envío preparado.                                                                                                                 |
| Distribución                                                                                                      | Se solicita el historial al abrir el diálogo, se conserva el último resultado y se vuelve a consultar al abrir el historial. Una salida invalida la lista anterior. La prueba espera a que se estabilice el diálogo antes de abrir su historial.                                                                        |
| Reportes                                                                                                          | Se aprovechan los filtros y el resumen precargados sólo si coinciden la empresa, sucursal, período y comparación. Se eliminó la entrada escalonada de tarjetas y cifras. En los historiales de Ventas y Notas de crédito se quitó la atenuación de la tabla.                                                            |
| Tesorería y Contabilidad                                                                                          | La primera entrada espera la API. La lectura de cuentas puede sincronizar movimientos y la de Contabilidad puede crear el plan. No ejecutar al iniciar sesión. Al volver se conservan los saldos, controles y aviso de asientos pendientes. En Tesorería el grupo de cuentas queda deshabilitado hasta la confirmación. |
| Usuarios, Roles y permisos, Organización                                                                          | Se preparan los usuarios, opciones y módulos de la empresa. Se reutiliza el encabezado que ya pide el logo. El formulario espera su propia validación para guardar.                                                                                                                                                     |
| Inicio, Productos, Categorías y laboratorios, Listas de precios, Ofertas, Inventario, Compras y Cuentas por pagar | Se comprueban los datos iniciales y la vuelta. Los ensayos de filtros, latencia de 900 ms y funcionamiento sin conexión siguen separados en `--reingreso`.                                                                                                                                                              |

### Comprobaciones de esta revisión

El 22/12/2026 pasaron 48 aperturas en la empresa con módulos separados y 4 en la variante unificada. Son 25 vistas distintas contando ambos pasos de Distribución. Se registraron 2.474 cuadros mediante `requestAnimationFrame` después del primer dibujo. En la primera visita a Tesorería y Contabilidad se exigió el contenido al terminar y al volver se exigió desde el primer dibujo. En las otras 50 aperturas se comprobaron los indicadores desde el primer dibujo. Los archivos locales son `.cache/fluidez/2026-12-22T19-25-56-146Z.json` y `.cache/fluidez/2026-12-22T19-26-49-159Z.json`.

| Vista                    | Primer dibujo en ms | Al volver en ms | Dato de control                                       |
| ------------------------ | ------------------: | --------------: | ----------------------------------------------------- |
| Ventas                   |                 122 |              60 | 91 filas, sin esperar la confirmación para mostrarlas |
| Productos                |                  43 |              38 | 10 filas                                              |
| Listas de precios        |                  44 |              29 | 10 filas                                              |
| Ofertas                  |                  36 |              35 | 3 filas                                               |
| Inventario               |                  40 |              26 | 10 filas                                              |
| Caja                     |                  41 |              29 | Ingreso disponible en pantalla y efectivo esperado    |
| Cuentas corrientes       |                  34 |              37 | $ 7.850,20                                            |
| Cuentas por pagar        |                  36 |              35 | 2 deudas por $ 5.461,33                               |
| Pedidos unificados       |                  36 |              30 | 2 pedidos por $ 5.800,00 y filtro de preventista      |
| Tesorería y Contabilidad |   Consulta en curso |  35 en cada una | Saldo y asiento por $ 8.290,00                        |

La referencia anterior a las correcciones quedó en `2026-12-22T19-09-12-273Z.json` y `2026-12-22T19-11-32-684Z.json`. Se agregaron un chat, un borrador y una distribución a los datos de prueba y las cantidades de lotes se sortean. Comparar presencia y continuidad de los datos dentro de cada corrida. En una corrida intermedia la prueba contó el cierre del diálogo de distribución como una pérdida de datos. Se corrigió el orden para detener la medición antes del cierre.

La precarga agrega tráfico. En la primera referencia se registraron 62 solicitudes en el paso de ingreso y 34 en el período de fondo. La nueva prueba con ambos módulos separados registró 74 y 36. El menú se habilitó 145 ms después de enviar la clave y el resumen de Inicio se confirmó a los 362 ms. El total del paso de ingreso incluye además la espera hasta que deja de haber tráfico. Comparar también en la red de destino.

### Volumen y corte de red en esta versión

```powershell
node scripts/probar-fluidez.mjs --solo-ficha
node scripts/probar-fluidez.mjs --memoria-base 768 --sin-compilar --reingreso --inventario-inicial --latencia-inicial 250
```

Pasaron los 44 pasos con 60.000 productos y 3.000 clientes. El menú se habilitó a los 787 ms y el resumen llegó a los 1.585 ms de enviar la clave. Con la demora inicial de 250 ms aún activa, Inventario respondió en 112 ms y mostró diez filas en 646 ms desde el clic inmediato. La copia informó 100 % a los 26.269 ms. Ese tiempo no equivale a estar listo para cualquier operación externa ni garantiza que se haya guardado cada comprobante.

Tras la preparación, con 900 ms de demora, se vieron 2 deudas y el saldo en 29 ms, 10 productos y 3 imágenes sintéticas en 66 ms y 3 ofertas en 33 ms. Al volver a Inventario se vieron diez filas en 34 ms. Pasaron la comprobación de filtros de Ofertas y la revalidación compartida. La respuesta más lenta de los 42 pasos posteriores al ingreso y al trabajo de fondo fue de 149 ms en Caja. El mayor tiempo para completar un paso fue de 1.606 ms en Transferencias. Al cortar la red, Inventario respondió en 93 ms y completó la carga en 649 ms. Resultado local en `.cache/fluidez/2026-12-22T19-30-07-960Z.json`. La prueba separada de IndexedDB verificó 24.992 productos.

ESLint y TypeScript pasaron. En la primera ejecución de Vitest pasaron 2.341 pruebas y fallaron dos de Proveedores. Ambas suponían que una consulta sin respuesta ya era un directorio vacío. Las dos comprobaciones de «0 proveedores» y paginación ahora reciben un resultado vacío confirmado. Un caso adicional verifica que no se muestre ese total antes de la respuesta. Pasaron los 26 casos específicos al repetirlos. En la repetición final pasaron las 2.344 pruebas de la web en 469 archivos.

La compilación web con `VITE_API_URL=/api/v1` terminó con los avisos conocidos de Vite por tamaños de archivos y por la importación tanto estática como dinámica de `subscription-status.ts`. La prueba con corte de red usa una sesión ya abierta. No se repitió en esta revisión el arranque con el servidor apagado ni la integración en PostgreSQL nativo. Las pruebas anteriores aparecen más abajo con su propio alcance. Quedan fuera de esta medición el hardware, las operaciones reales del mostrador, las variantes de roles restringidos y el recorrido exhaustivo de formularios, diálogos y filtros. No hubo publicación ni cambios en la base de la farmacia.

## Cuentas por pagar · primera página y saldo

La vista mostraba «Consultando facturas…» y «0 facturas» mientras esperaba 150 ms y luego consultaba. La copia para trabajar sin conexión ya se descargaba en segundo plano. Ahora la pantalla aprovecha esa descarga al entrar por primera vez.

- En `supplier-payables/api.ts`, la precarga prepara la primera página sin filtros y el saldo con el mismo orden e importes en centavos que la consulta. Se conserva la información de la bandeja cuando corresponde. Si la copia alcanza el límite de 100 facturas saldadas, con conexión y sin operaciones pendientes se pide la página al servidor para obtener el total completo. Revisar ese límite si cambia `SALDADAS_EN_COPIA` en la API.
- `lib/lectura-de-inicio.ts` comparte las consultas en curso. Se aplica tanto a Productos como a Cuentas por pagar. La memoria pertenece a la sesión, empresa, sucursal y permisos activos. Las altas, pagos, notas de crédito, anulaciones y cambios de bandeja invalidan los pedidos anteriores y el listado guardado.
- `supplier-payables/workspace.tsx` conserva las filas y el saldo visibles durante la actualización. El pago se habilita tras validar la página y las opciones para el contexto actual. Al abrir un pago se sigue consultando el detalle. Los filtros se consultan aparte. El retardo de 150 ms sólo se usa al escribir. Al limpiar se recupera de inmediato el listado general, si está disponible.
- Si aún no llegó la primera copia, se reserva espacio con dos filas estáticas y se omite el paginador hasta contar con datos. Se conserva el mensaje de error si falla una consulta. No se agregaron textos ni animaciones al menú.

### Medición en Edge con dos deudas de prueba

```powershell
node scripts/probar-fluidez.mjs --productos 553 --clientes 30 --memoria-base 768 --reingreso
```

Se usaron una base descartable, dos deudas sintéticas de $ 1.500,00 y $ 3.961,33, 20 s de trabajo de fondo y luego 900 ms de demora simulada. Antes, el primer dibujo a los 33 ms no tenía datos y las filas se comprobaron a los 1.118 ms. Después, ambas filas y los $ 5.461,33 estuvieron presentes en el primer dibujo a los 34 ms y a los 53 ms al volver. Se comprobó que se compartió una sola consulta, que los botones de pago esperaron la validación y que al filtrar por Beta el saldo cambió a $ 3.961,33. Al borrar el texto se recuperó el saldo completo antes de recibir la respuesta nueva. No se registraron pagos en la base del usuario.

Pasaron los 44 pasos con y sin conexión. En el paso sin internet la respuesta de la pantalla fue de 25 ms. Los tiempos de apertura con la copia lista no corresponden a entrar inmediatamente después de iniciar sesión. Archivo local `.cache/fluidez/2026-12-22T13-37-30-527Z.json`.

La suite de la web pasó con 2.334 pruebas en 467 archivos. Se agregó después una prueba para impedir que una respuesta anterior restaure permisos de pago y pasaron los 24 casos específicos al repetirlos. Pasaron ESLint, tipos y compilación. Vite mantiene las advertencias de tamaño y de importaciones.

## Productos · demora inicial y filas atenuadas

En Productos se combinaban dos efectos. Al abrir por primera vez, la pantalla esperaba primero los diez productos y después sus lotes y costos. Al volver, incluso con filas en memoria, `DataTable` aplicaba una transición de opacidad desde el 50 % hasta el 100 % durante cada actualización.

- `workspace-shell.tsx` prepara la primera página en la cola de fondo si hay acceso a Productos y conexión. Aprovecha las métricas de Inicio y las ofertas de la precarga de Ventas cuando ya están disponibles. Las fotos de esos diez productos se preparan de a una, con prioridad baja. Se reutiliza la caché de imágenes de la sesión por empresa, producto y versión. Las filas nunca esperan las imágenes.
- `lib/pagina-productos.ts` y `lib/use-productos-paginados.ts` comparten las consultas en curso de la primera página y sus contadores. Tras cambiar de sesión se comprueba el contexto antes de solicitar los lotes y los costos. Una respuesta vieja no reemplaza una revisión posterior. Los filtros, las listas de precios y otras páginas tienen consultas cancelables independientes. Los costos salen con las filas y se piden sólo con permiso.
- `data-table.tsx` permite conservar el estado accesible de actualización sin cambiar la opacidad. Se aplica sólo en Productos. Si se entra antes de completar la precarga se reserva el espacio de la tabla con filas estáticas. El pie espera el resultado para evitar mostrar cero productos durante la primera consulta. Al trabajar sin conexión se usa el catálogo local.

### Prueba en Edge con 553 productos

```powershell
node scripts/probar-fluidez.mjs --productos 553 --clientes 30 --memoria-base 768 --reingreso
```

Se dejó trabajar la cola durante 20 s antes de abrir la pantalla y se aplicaron 900 ms de demora de red por consulta. Las cifras de apertura corresponden a la primera comprobación tras el dibujo. El recorrido histórico sólo comprobaba que hubiera filas al volver y pasaba aunque estuvieran atenuadas.

| Prueba                                    | Antes                          | Después                              |
| ----------------------------------------- | ------------------------------ | ------------------------------------ |
| Primer dibujo de Productos                | 34 ms, sin filas ni contadores | 51 ms, diez filas y cinco contadores |
| Primera comprobación de diez filas        | 1.882 ms                       | 51 ms                                |
| Al volver rápidamente                     | 35 ms con opacidad al 50 %     | 70 ms con opacidad al 100 %          |
| Búsquedas de la página al entrar y volver | 2                              | 1                                    |

El ensayo posterior suma tres JPEG sintéticos de 2 × 2 píxeles a los primeros productos. Las tres imágenes estaban decodificadas en ambos dibujos. Se comprobó cuadro por cuadro que las filas, las fotos, los contadores y la opacidad se mantuvieran durante la revalidación al volver. Con fotos reales el peso y el tiempo de descarga pueden variar. No extrapolar estas cifras al clic inmediato al iniciar sesión ni a producción. Los 44 pasos del recorrido con y sin red quedaron dentro de los límites. Resultado local en `.cache/fluidez/2026-12-22T13-26-29-658Z.json`.

Después de ese recorrido se ajustó el pie para ocultar el cero durante la primera carga. Pasaron lint, TypeScript, las 2.330 pruebas web de 466 archivos y la compilación. Vite conserva las advertencias de tamaño y de módulos importados de forma estática y dinámica.

## Ofertas · primera entrada con filas reales

El recorrido anterior entraba a Ofertas sin ofertas cargadas en la base temporal. Los tiempos históricos de esa pantalla miden la apertura de la vista vacía. Con tres borradores y 900 ms de latencia simulada, la versión anterior dibujó la pantalla a los 34 ms y recién se comprobaron los tres nombres a los 999 ms. La única fila de carga cambiaba el tamaño de la tabla al llegar la respuesta.

- `workspace-shell.tsx` adelanta la lectura de gestión con acceso al módulo, sesión conectada, empresa y sucursal. `lib/listado-ofertas.ts` comparte el pedido en curso con la pantalla y conserva el último listado sin filtros en `lib/memoria-de-pantallas.ts`. Una apertura anticipada puede iniciar la consulta sin esperar a la cola.
- `ofertas-workspace.tsx` aplica las restricciones de canal y archivo antes de mostrar filas. Al entrar revalida el listado. Una edición, alta o cambio de estado actualiza la memoria con la respuesta del servidor, sin guardar el historial ni las ventas del detalle. Se descartan respuestas anteriores al cambio. Los filtros consultan aparte y al limpiarlos se recupera el listado general.
- Si la persona abre Ofertas antes de completar la precarga, puede ver filas de espera estáticas. El mensaje de listado vacío requiere una respuesta válida. Sin conexión y sin copia se informa el problema. La precarga agrega una consulta de gestión en segundo plano por contexto autorizado. Ventas mantiene su propia consulta de ofertas vigentes.

### Cómo repetir la comprobación en Edge

```powershell
node scripts/probar-fluidez.mjs --productos 553 --clientes 30 --memoria-base 768 --reingreso --latencia-inicial 250 --inventario-inicial --reinicio
```

Se usó una base temporal, tres borradores de distintos tipos y un perfil nuevo. La prueba de Ofertas abre la pantalla después de 20 s de trabajo de fondo y demora la red 900 ms. Con la precarga lista, los tres nombres se leyeron en el primer dibujo a los 34 ms. Al volver de inmediato se leyeron también a los 34 ms. Se comprobó la presencia de las filas en cada cuadro durante 1,2 s, una sola lectura de actualización entre ambas aperturas, la búsqueda de «Higiene» y la recuperación de las tres ofertas al limpiar. Son tiempos locales de esta corrida. No miden la apertura inmediata después de enviar la contraseña ni una red de producción.

Con la misma compilación se repitió el recorrido con `--sin-compilar`. Las tres ofertas aparecieron a los 34 ms y al volver a los 33 ms. La comprobación de actualización y búsqueda pasó en ambas corridas. En la repetición los 44 pasos quedaron dentro de los límites, incluido Ofertas sin conexión.

En la primera de esas dos corridas cinco pasos ajenos a Ofertas superaron los límites. Categorías y laboratorios tardó 376 ms en responder, Clientes 572 ms, Roles y permisos 7.784 ms, Organización 417 ms y la escritura en Productos sin conexión 1.234 ms. En Roles hubo una tarea de navegador de 7.580 ms y un pedido de 193 ms. Al repetir respondió a los 32 ms. La causa de esas pausas intermitentes queda sin confirmar. Si vuelven, capturar el perfil de Edge durante la pausa. Comparar los archivos locales `2026-12-22T13-06-46-263Z.json` y `2026-12-22T13-09-11-336Z.json` de `.cache/fluidez/` si todavía están disponibles.

Pasaron lint, TypeScript, 2.323 pruebas web en 464 archivos y la compilación. Vite mantiene los avisos de tamaño e importaciones. Las pruebas de listado cubren separación de contextos, consulta compartida, error con reintento y respuesta tardía tras una pausa. Las de renderizado distinguen carga inicial, respuesta vacía, canales y archivadas.

## Primera copia y pausas con poca memoria

Las corridas anteriores quedan más abajo como referencia. Esta etapa trabaja en la web y en los ensayos locales. No cambia las consultas del servidor, los importes, el cálculo de disponibilidad ni el formato de los comprobantes.

- En `lib/ficha-local.ts` se identificó el costo de escribir una fila por producto con múltiples índices de palabras. En las nuevas copias se guardan hasta 128 productos de la misma parte por bloque. Se ordenan por id y comparten las entradas repetidas del índice. El código y el prefijo se verifican en cada producto candidato. Para buscar varios ids se deduplican las lecturas, conservando el orden pedido y las repeticiones. Los nombres de laboratorio y categoría se resuelven con dos mapas por sincronización.
- El reemplazo de la parte y el cambio de versión comparten una transacción. Se fuerza el aborto si falla la clonación después de pedir un borrado. Los metadatos nuevos están separados. Se siguen leyendo y actualizando las copias de formato anterior sin forzar una conversión. El cambio se nota sobre todo en una PC nueva. No borrar copias de usuarios reales para probarlo.
- Al perder la conexión se consume cada parte del catálogo desde IndexedDB mientras se prepara la lista ordenada. Se libera la representación de entrada de cada parte y sólo se conserva el último resultado por tipo en la caché de memoria. Ventas reutiliza los códigos al cambiar lista y evita reservar un arreglo por cada código único.
- Inventario conserva los lotes de productos ausentes sin construir un conjunto de todos los ids del catálogo. Calcula el orden por etapas. Transferencias, con más de 4.000 productos sin red, prepara las opciones de productos con unidades en tandas cancelables. Conserva las coincidencias múltiples y el orden. Un escaneo durante la preparación puede esperar a que esté listo el índice.
- Stock y catálogo pueden agrupar hasta 32 partes en pedidos chicos si hay poca actividad. Las fichas respetan el límite de 8. El cambio de tamaño aprovecha los contratos actuales. El ensayo guarda en cada paso la menor memoria libre observada en MiB y el mayor intervalo del proceso Node que maneja Edge, muestreado con una resolución de 50 ms. Ninguno de los dos indicadores cambia el resultado de la prueba.

### Aislamiento del costo de IndexedDB

En Edge, con 24.992 fichas generadas en el navegador y sin API, el guardado pasó de 10.456 a 1.028 ms y el cálculo de precios de 372 a 69 ms. Una segunda medición dio 1.057 y 60 ms. El tiempo incluye la preparación de las fichas de prueba. Es una comparación local. No mide la descarga. Para repetirla usar `node scripts/probar-fluidez.mjs --solo-ficha`. El ensayo también verifica dos sucursales, dos operadores, formato anterior, limpieza, búsqueda y la recuperación frente a un error de clonación.

### Ensayos integrales con 200.000 productos

Se utilizaron 3.000 clientes y 20.000 lotes sintéticos. Comando reproducible en esta PC con la API ya compilada y Docker disponible en WSL.

```powershell
node scripts/probar-fluidez.mjs --productos 200000 --memoria-base 768 --reingreso --diagnosticar-copia
```

La referencia anterior con PostgreSQL limitado a 768 MiB dio 204,13 s de copia y 44 pasos correctos. La primera prueba con bloques dio 76,97 s hasta confirmar las tres copias. El stock terminó sus pedidos a los 29,96 s, el catálogo a los 68,34 s y las fichas a los 76,76 s. Menú a los 1.474 ms y resumen a los 2.027 ms. Al volver aparecieron filas en 38 ms en Inventario, 34 ms en Listas, 60 ms en Productos y 86 ms en Ventas.

En esa primera pasada hubo cinco pasos fuera de límite. En la actividad de fondo se detectó una tarea de 1.005 ms. Con red tardó 2.874 ms responder a una tecla en Productos sin registrar una tarea larga del navegador en ese paso, 1.283 ms responder en Inventario y hubo una tarea de 251 ms en Cuentas por pagar. Sin red Transferencias respondió en 428 ms. Se ajustaron Inventario y Transferencias, se amplió el tamaño de las tandas livianas y se agregó la medición de la PC. No se descartó la corrida ni se cambiaron los límites.

En la segunda pasada la copia tardó 66,42 s. Quedaron fuera de los límites dos pasos con red, Ventas e Inventario. El clic tardó 986 y 1.296 ms respectivamente, con tareas de 461 y 883 ms. En esos dos pasos se registraron mínimos de 1.449 y 1.961 MiB libres y el intervalo de Node llegó a 66 y 67 ms. Un pedido de fichas empezó 1 ms antes del clic en Inventario y duró 1.340 ms. No se puede demostrar que una sola consulta causara la pausa. Sin conexión pasaron las 21 comprobaciones, con 201 ms de respuesta en Transferencias y 131 ms en Inventario.

Después se contemplaron los clics generados sin puntero y los eventos de entrada sin tecla. Si comienza una interacción o un pedido de pantalla durante la descarga, las copias de fondo vuelven a consultar la actividad antes de trabajar con la respuesta. La espera adicional está acotada a 1,5 s y ocurre fuera de las transacciones de IndexedDB. La prueba aislada final, ampliada con un bloque vacío y prefijos ajenos, verificó 24.992 precios en 53 ms, guardado en 982 ms, búsqueda en 4 ms y código en 1 ms.

### Resultado final con 200.000 productos

En la pasada del 21/12/2026 a las 23:56 pasaron los 44 pasos, 21 de ellos sin internet. Desde enviar las credenciales, el menú se habilitó a los 298 ms, el resumen se confirmó a los 585 ms y las tres copias terminaron a los 66,80 s. La primera copia se redujo en 137,33 s, un 67,3 % frente a los 204,13 s de la referencia con el mismo límite de memoria de PostgreSQL. El último pedido de stock terminó a los 30,92 s, el de fichas a los 66,59 s y el de catálogo a los 66,73 s. La espera adicional al terminar el recorrido conectado y la medición de consultas individuales fue de 11 ms.

| Pantalla          | Filas al volver con red demorada 900 ms | Respuesta con red | Lista con red | Respuesta sin red | Lista sin red |
| ----------------- | --------------------------------------: | ----------------: | ------------: | ----------------: | ------------: |
| Inventario        |                                   38 ms |             35 ms |        218 ms |            147 ms |        943 ms |
| Listas de precios |                                   45 ms |             32 ms |        329 ms |             64 ms |        448 ms |
| Productos         |                                   45 ms |             52 ms |        301 ms |            171 ms |        283 ms |
| Ventas            |                                   80 ms |             50 ms |        447 ms |             57 ms |        162 ms |
| Transferencias    |                               Sin medir |             34 ms |        200 ms |            146 ms |        243 ms |

La mayor tarea del navegador fue de 135 ms, la respuesta máxima fue de 171 ms y se observaron hasta 488 MB de memoria JavaScript. La menor memoria física libre registrada fue de 2.254 MiB. La prueba que dio dos fallos llegó a tener sólo 1.035 MiB libres. Las condiciones fueron diferentes y no se puede garantizar el mismo comportamiento con memoria agotada.

Los pasos completos de escribir «ibu» con red tardaron 2.715 ms en Ventas y 2.848 ms en Productos, cerca del límite de 3.000 ms. Incluyen las pausas entre letras, la verificación de Ibuprofeno y la actividad de red atribuida al paso. La respuesta a cada letra fue de hasta 53 y 36 ms, respectivamente. No confundir esos tiempos con la espera del resultado de la búsqueda. El archivo local de esta medición es `.cache/fluidez/2026-12-22T02-56-43-215Z.json`.

### Repetición con 553 productos del 22/12/2026

Se usaron los parámetros de la referencia de la segunda etapa con la misma web que en la última pasada de 200.000 productos. La primera corrida del día registró 809 ms de menú, 2.453 ms hasta el resumen, 30 ms de respuesta al clic inicial en Inventario y 713 ms para ver las filas con 250 ms de latencia simulada. La copia terminó en 11,22 s. Al volver con 900 ms de demora, Inventario y Listas mostraron filas en 34 ms cada una, Productos en 42 ms y Ventas en 40 ms.

En esa pasada hubo tres pasos fuera de límite. Al escribir «ibu» en Productos hubo una tarea de 446 ms, Clientes tardó 412 ms en responder con una tarea de 259 ms y Organización sin internet registró una tarea de 258 ms. El mínimo de memoria libre en esos tres pasos superó los 3.100 MiB. La presión de memoria por sí sola no explica todos los picos.

Al repetir con `--perfil "*"` pasaron los 44 pasos. La tarea más larga de esos tres pasos quedó por debajo del umbral de observación de 50 ms en los tres casos. La copia tardó 9,69 s y el menú se habilitó en 817 ms. La primera página de Inventario se vio en 577 ms con la latencia simulada. El perfilador usa una compilación sin minificar y no reprodujo las pausas. No se pudieron atribuir las pausas a una función específica.

Se volvió a compilar la versión normal y se repitió el recorrido. Pasaron los 44 pasos. Con 250 ms de latencia simulada apareció el menú en 806 ms y se confirmó el resumen en 1.627 ms. Inventario respondió al primer clic en 116 ms y se comprobaron las diez filas a los 646 ms. La primera copia terminó en 9,66 s. Al reiniciar con el resumen demorado 900 ms se vio la copia a los 262 ms y la confirmación a los 1.245 ms. El archivo local de esta medición es `.cache/fluidez/2026-12-22T12-41-46-006Z.json`.

| Pantalla          | Filas al volver con 900 ms de demora | Respuesta con red | Respuesta sin red |
| ----------------- | -----------------------------------: | ----------------: | ----------------: |
| Inventario        |                                33 ms |             32 ms |             32 ms |
| Listas de precios |                                32 ms |             28 ms |             41 ms |
| Productos         |                                52 ms |             36 ms |             36 ms |
| Ventas            |                                42 ms |             48 ms |             59 ms |

El máximo de respuesta en la tabla de 44 pasos fue de 99 ms y la mayor tarea duró 76 ms. El acceso inmediato a Inventario es una medición adicional, fuera de esa tabla. En las últimas pasadas con ambos tamaños el único pedido de Inventario sin conexión fue el control de conectividad `/health`. Ese sondeo también influye en el tiempo de espera hasta que no hay tráfico.

En las tres corridas se contaron 55 pedidos de partes (9 de stock, 33 de ficha y 13 de catálogo) frente a 85 en la segunda etapa (18, 33 y 34). Estos pedidos excluyen las consultas de versiones. El ahorro de 30 solicitudes no supone una reducción proporcional del tiempo total.

## Referencia de la segunda etapa con 553 productos

Se repitió el tamaño de la captura con 30 clientes ficticios, perfil nuevo de Edge y 250 ms de latencia simulada durante el ingreso y la primera apertura de Inventario. Se usó `node scripts/probar-fluidez.mjs --productos 553 --clientes 30 --reingreso --reinicio --latencia-inicial 250 --inventario-inicial`. Pasaron los 44 pasos. Son tiempos de una corrida en esta PC. La API y la base descartable corrían en el mismo equipo.

| Qué se midió                                   |                                                  Resultado | Desde cuándo                                                                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------: | ---------------------------------------------------------------------------------------------------------------------------- |
| Menú con Ventas habilitada                     |                                                     820 ms | Envío de credenciales                                                                                                        |
| Resumen inicial confirmado                     |                                                   1.649 ms | Envío de credenciales                                                                                                        |
| Inventario al abrir apenas aparece el resumen  |              31 ms al clic y 579 ms hasta tener diez filas | Clic en Inventario, sin esperar los 20 s del recorrido habitual. El control de filas se repite cada 100 ms                   |
| Copias confirmadas de stock, catálogo y fichas |                                                    11,06 s | Envío de credenciales. La latencia simulada termina al salir del primer Inventario                                           |
| Inventario al volver                           |                                                      34 ms | Clic con 900 ms de demora de red. Se comprobaron el filtro «ibu», la segunda página y el contenido y orden de las diez filas |
| Listas, Productos y Ventas al volver           |                                             50, 34 y 50 ms | Clic con 900 ms de demora. Se vieron 10, 10 y 15 filas respectivamente                                                       |
| Resumen al reabrir la aplicación               | 260 ms hasta mostrar la copia y 1.224 ms hasta confirmarla | Nueva navegación con 900 ms de demora en el resumen                                                                          |

Esto distingue el tiempo hasta poder leer las filas del tiempo hasta que termina la revalidación. En la primera visita, si todavía no hay datos preparados, Inventario necesita consultar productos y luego sus lotes. En el recorrido con 200.000 productos las mediciones variaron con la carga del equipo. Ver las corridas con fallos y la repetición en la sección de escala antes de extrapolar.

## Qué cambia para quien opera el sistema

| Pantalla          | Qué ocurría                                                                                                                       | Cambio y límite                                                                                                                                                                                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inventario        | Al montar se sumaban 200 ms y un ciclo de React entre productos y lotes.                                                          | La consulta arranca al abrir. Pide los lotes de los diez ids y entrega la página junta. Se conserva la última página confirmada junto con los filtros y el número, una sola por contexto. Se revalida y se descartan búsquedas anteriores. Sin precarga aún hay dos viajes al servidor. |
| Listas de precios | El componente ya seguía montado y conservaba selección y borradores. En frío esperaba el resumen para saber qué productos pedir.  | Con permiso y conexión se preparan el resumen y la página inicial en la cola de precarga. Al entrar con selección se actualizan en paralelo. Tras crear una lista se solicita el resumen. Guardar precios también avisa si la lista es personalizada.                                   |
| Ofertas           | Guardaba el listado después de la primera visita. Un filtro lento podía sobrescribir uno más nuevo y dos lecturas podían pisarse. | Se precarga el listado por sesión, empresa, sucursal y permisos. Se aplica el canal al dibujar y se ignoran respuestas vencidas. Los destinos se agregan sobre el estado actual del formulario.                                                                                         |
| Distribución      | Pedía el historial al abrir una salida y después de registrarla aunque estuviera oculto.                                          | Se pide al entrar al historial. Se conserva la actualización manual y tras reversión. El lote usa el selector del sistema dentro del diálogo.                                                                                                                                           |
| Compras           | Compras y proveedores salían juntos pero la tabla esperaba a ambos.                                                               | Las filas llegan independientemente. Cambiar fechas no pide otra vez proveedores. Se conserva el último rango por defecto hasta 1.000 compras y 5.000 renglones, y hasta 1.000 proveedores. Esos topes sólo limitan la reutilización en memoria.                                        |
| Ventas            | Enter rápido podía agregar el primer producto de la búsqueda anterior. Al regresar con un carrito podía seguir el precio viejo.   | Se vincula la página a la consulta. Un escaneo reconocido pide el código exacto y espera stock y precio. Se revalidan los productos al volver y se descartan respuestas de otro contexto. Ante un cambio del precio del carrito se revisa el cobro.                                     |

Los datos conservados sirven para dibujar la pantalla. El servidor sigue validando precios, permisos, stock y operaciones. Una respuesta rápida con una tabla vacía no demuestra que se pueda trabajar.

### Reingreso al resto del menú

La memoria de pantallas vive dentro del shell de la gestión. Al cambiar sesión, usuario, empresa, sucursal o permisos se crea una nueva. No se persisten formularios, saldos ni precios en un almacén nuevo.

- Productos recuerda la primera página sin filtros con sus métricas, lotes y costos según permiso. Categorías y laboratorios reutiliza las opciones del catálogo. Compras y Transferencias aprovechan su precarga. El listado de transferencias queda en memoria hasta 500 documentos.
- Ventas recuerda las filas de la misma consulta, cliente y lista. Mientras se valida muestra «Actualizando…» y deshabilita los clics sobre las filas recordadas. Si todavía no llegaron filas se indica la búsqueda en curso. Las filas anteriores no alimentan el cobro.
- Tesorería vuelve a mostrar el último resumen y revalida los saldos. Contabilidad conserva la primera página del diario y evita los 250 ms al abrir. Se difieren las consultas con texto de búsqueda. Se protegen las operaciones del resumen y la anulación del diario mientras se actualizan.
- Usuarios y Roles comparten el último listado confirmado de administración. Cuentas por pagar deja de tener una copia global identificada sólo por empresa y sucursal.
- Inicio, Caja, Reportes, Cuentas corrientes y Proveedores ya quedaban montados al salir. Clientes ya reutilizaba su última respuesta. En el ensayo con datos sintéticos también se abrieron Tesorería y Contabilidad desde el submenú. El menú efectivo depende de los módulos y permisos de la empresa.

## Copia de la PC

- En `lib/copia-por-partes.ts` la lectura devuelve datos y la escritura indica si hubo cambios. Ya no comparten la misma promesa. Un escritor por base, con coordinación entre pestañas donde hay Web Locks.
- El índice v2 apunta a partes con versión. Se confirma la transacción antes de publicar. Si se corta, sigue disponible el índice anterior. Al reintentar se reutilizan partes completas y se limpian las que sobran. Se comprueba que existan las claves aunque coincida la versión. La primera actualización de v1 descarga nuevamente las partes. Hay que contemplar el espacio temporal para ambas versiones.
- La copia de catálogo, la de stock y la ficha de venta son independientes. Un índice completo no acredita que toda la aplicación pueda trabajar desconectada. El aviso de la pantalla identifica las cargas que fallaron. Caja puede fallar sin descartar productos y stock.
- El cambio de operador invalida tareas en cola y respuestas pendientes. Las consultas sensibles al encabezado de sucursal separan su clave. Una ruta vieja sin sucursal requiere una nueva consulta con conexión.
- Los destinos de banners se piden de a 150 ids distintos. Un error libera esa tanda para la siguiente solicitud.

## Segunda etapa de SISTEMA-181 · arranque y primera copia

- En `lib/pedidos-de-pantalla.ts` se distingue la carga inicial, las precargas habituales, el stock y las otras dos copias grandes. La cola reevalúa si hay actividad cada 50 ms. El teclado, el puntero y la rueda dejan tiempo al usuario. El foco o puntero durante 120 ms puede adelantar una consulta pendiente de Inventario, Listas, Caja, Ventas, Cuentas, Compras, Transferencias o Reportes. No se lanzan consultas adicionales al pasar por el menú. Un pedido que ya salió puede coincidir con una navegación nueva.
- Cuentas corrientes cede la cola entre clientes con deuda. Se descarta el registro de movimientos ya preparados al cambiar de operador. El tope existente sigue en 300 cuentas. Conviene medir una sucursal con deudas reales simuladas, porque una base sin deuda no representa ese costo.
- Inicio permite ver el resumen de los últimos cinco minutos que ya estaba en IndexedDB, del día en Argentina, sólo después de validar identidad, acceso a la sucursal y permiso de reportes. Se señala como preliminar y una respuesta tardía del disco nunca reemplaza la confirmación de la API. Se eliminó el mapa global de Inicio que dependía sólo de empresa y sucursal. No se persiste una nueva copia de tablas, precios ni formularios para el reingreso.
- Las copias grandes esperan inicialmente 1,2 s para stock, 2 s para fichas y 2,5 s para catálogo. Se comienza con cuatro partes, se puede subir a ocho después de dos respuestas rápidas y bajar hasta dos ante actividad, lentitud o volumen. El stock tiene el primer turno y luego alterna con el resto. La ficha puede pedir una sola tanda siguiente mientras guarda la anterior. Si se corta la escritura se descarta la respuesta anticipada. El avance se mide internamente sobre los grupos permitidos. Una escritura fallida queda registrada como pendiente. Se vuelve a intentar al restablecer la conexión y en la actualización periódica. No certifica que se puedan realizar todas las operaciones sin internet.
- La ficha de venta usa Web Locks donde está disponible. Deja una marca de copia incompleta antes de reemplazar partes y confirma las listas al final. Si falla el cambio de diccionario, vuelve a preparar las partes necesarias al reintentar. Para calcular precios sobre la ficha se exige una copia completa y la misma generación antes y después de la lectura. Las copias anteriores sin marca deben tener las 256 partes. Si se corta una renovación de la ficha, puede quedar temporalmente inhabilitada esa fuente de precios hasta terminarla. El catálogo y el stock conservan sus versiones anteriores. El recorrido de precios usa lecturas de 500 registros en una transacción.
- Al perder internet, el catálogo se ordena en bloques de 2.048 y se intercala sin entregar resultados parciales. Productos evita normalizar nombres y códigos cuando no se busca texto. Para más de 4.000 productos la búsqueda escrita se puede cancelar cada 1.000. Para Ventas sin conexión se preparan por tandas el índice por código y los productos con sus precios efectivos. Se cancela la preparación anterior si cambia el contexto y se impide cobrar mientras falta el nuevo resultado. Las ofertas reutilizan el índice por id y evitan recorrer el catálogo para un carrito vacío.
- Se restauró el encabezado original de Operación. El menú conserva su diseño sin mensajes, porcentajes ni nube. El ensayo de [Rendimiento](RENDIMIENTO.md) lee `data-avance-copia` en un elemento oculto fuera de la barra. El primer ensayo a 1.600 px se detuvo a los 180 s porque faltaba el dato al contraer el menú. Ese intento no permite inferir la duración de la sincronización.

### Pruebas durante el ajuste de la segunda etapa

En Edge con un perfil nuevo y 80.000 productos, la primera corrida que midió los tres grupos dio 121 ms hasta ver Ventas habilitada, 376 ms hasta recibir el resumen de Inicio y 141,22 s hasta confirmar stock, catálogo y fichas. Entrar completo dio 4,41 s. Al reiniciar con la respuesta del resumen demorada 900 ms se vio la copia a los 388 ms y el dato confirmado a los 1.339 ms. En el reingreso con 900 ms de demora, Inventario recuperó la segunda página filtrada en 33 ms, Listas en 32 ms, Productos en 75 ms y Ventas en 82 ms. El tiempo hasta ver filas no incluye el fin de la revalidación.

En esa corrida se repitieron 25 vueltas por cuatro pantallas, sin generar ventas. La memoria JavaScript después de forzar la recolección fue de 16 MB en la primera y 17 MB en las vueltas 5, 10, 15, 20 y 25. Las cinco últimas muestras dieron 30 consultas GET por vuelta y siete repeticiones de URL por vuelta entre pantallas. No se deduplicaron a ciegas porque incluyen las revalidaciones. El máximo de tiempo hasta ver filas entre esas seis muestras fue de 114 ms. No reproduce una jornada de ocho horas, un escaneo distinto en cada búsqueda ni la memoria total del navegador.

Al cortar la red después de reiniciar, Productos respondió en 83 ms y en 47 ms al escribir, pero Inicio registró una tarea de 1.116 ms que superó el límite. Se repitió con `--perfil "Sin internet · Inicio" --reinicio`. En esa corrida pasaron los 44 pasos, con una tarea máxima de 53 ms en Inicio. El perfil distribuyó el tiempo de CPU entre lecturas de IndexedDB, armado y comparación del catálogo. No se pudo atribuir el pico aislado a una función. El perfilador usa una compilación diferente. El stock terminó el último pedido de partes a los 49 s, el catálogo a los 79 s y las fichas a los 133 s. Las tres escrituras terminaron a los 138,42 s. Esto motivó alternar el stock y permitir una tanda de ficha anticipada. El límite de 200 ms por tarea sigue intacto.

### Comparación con latencia y reinicio

`node scripts/probar-fluidez.mjs --comparar --productos 80000 --reingreso --reinicio --latencia-inicial 250` completó dos recorridos de 44 pasos con perfiles nuevos. Se inyectaron 250 ms de latencia hasta el primer resumen. El reinicio demora únicamente la respuesta del resumen 900 ms. Mediciones en ms desde enviar la contraseña salvo las dos últimas columnas, medidas desde que vuelve a abrirse la página.

| Productos | Clientes | Menú | Resumen | Copias de stock, catálogo y fichas | Resumen anterior al reiniciar | Confirmación |
| --------: | -------: | ---: | ------: | ---------------------------------: | ----------------------------: | -----------: |
|        10 |       10 |  808 |   1.611 |                              7.142 |                           261 |        1.442 |
|    80.000 |    3.000 |  782 |   1.574 |                            133.145 |                           369 |        1.338 |

En el catálogo grande hubo 36 solicitudes de partes de stock, 36 de fichas y 37 de catálogo. La última de stock terminó a los 114 s, más tarde que en el ensayo anterior. La copia total tardó unos 5 s menos que en el ensayo con perfilador. No son condiciones idénticas. Después de esta comparación se agruparon las escrituras de cada tanda de fondo de stock y catálogo en una sola transacción de IndexedDB. El índice sigue siendo el último paso y se comprobó que una transacción fallida no lo adelanta.

Con 900 ms de demora al volver, Inventario mostró diez filas en 34 ms, Listas en 52 ms, Productos en 56 ms y Ventas en 100 ms. En el recorrido sin red, Inicio respondió en 33 ms, Productos en 63 ms, Inventario en 111 ms y Ventas en 197 ms. Escribir en Ventas dio 80 ms. La mayor tarea del recorrido grande duró 156 ms. Tres resultados conectados se encarecieron al escalar, aunque quedaron dentro del límite de 3 s. Ventas pasó de 160 a 1.348 ms hasta estar lista, escribir en Ventas de 671 a 2.098 ms y Proveedores de 114 a 1.092 ms. Cambia también la cantidad de clientes. No atribuir toda la diferencia a la cantidad de productos.

### Prueba de escala con 200.000 productos

Se mantuvieron 3.000 clientes y 20.000 lotes. La primera pasada no terminó las copias dentro de la espera adicional de 180 s. Se identificó que cada palabra indexada arrastraba las claves largas del operador, empresa y sucursal. En IndexedDB, `gestion-ficha` mantiene un identificador numérico incremental por base nueva. La asignación usa una transacción sobre `meta`. Las copias anteriores conservan las claves originales. Al eliminar la copia de una persona se recorren sus identificadores para borrar todas sus sucursales sin afectar las demás. No hubo cambio de versión del esquema de IndexedDB.

La prueba aislada en Edge cargó el módulo real de ficha en un origen temporal con datos sintéticos. Pasaron el uso de un mismo código por dos operadores y dos sucursales, la lectura de claves anteriores, consultas por código, id, prefijo y palabra, 502 precios en dos tandas de lectura, renovación de una parte y borrado de las dos sucursales de un usuario. Se contaron las 503 filas esperadas de las otras bases tras eliminar la primera. La prueba no cubrió una versión antigua de la app escribiendo simultáneamente en otra pestaña.

En la segunda pasada se completaron las tres copias a los 192,69 s desde enviar la contraseña, con 101,75 s de espera adicional. Los últimos pedidos de partes fueron a los 36 s para stock, 98 s para catálogo y 189 s para fichas. El menú estuvo habilitado en 186 ms y el resumen en 946 ms. Con 900 ms de demora al volver se mostraron las filas de Inventario, Listas, Productos y Ventas en 41, 37, 51 y 118 ms respectivamente. El recorrido encontró tres tareas de más de 200 ms sin internet. Ventas registró 315 ms al abrir, 311 ms al escribir y Listas registró 399 ms al abrir.

A partir de esos datos se separaron los nombres de listas de los precios de todos sus productos. Los selectores pueden recuperar la respuesta liviana. La edición sin conexión pide la copia completa. El límite específico para una respuesta completa por empresa y operador es de 64 MiB como Blob. Si se excede, la PC puede no disponer de esa lista o tener la anterior. Los filtros iniciales de Listas evitan preparar los textos de búsqueda y se recorren una sola vez los productos para las opciones de categoría y laboratorio. Se agregó una preparación cancelable para Ventas y se reemplazó la serialización completa para comparar precios por la comparación de clave, lista, id, importe y procedencia.

La siguiente pasada con 200.000 productos mostró el menú a los 2.137 ms, el resumen a los 2.508 ms y la copia completa a los 207,08 s. Quedaron 12 de 44 pasos fuera de límite. Con red fueron Inicio, escritura en Ventas y Productos, Listas, Clientes y Roles. Sin red fueron Ventas, Productos, Listas, Inventario, Caja y Transferencias. Al reingresar con 900 ms de latencia se vieron las filas en 30, 44, 91 y 87 ms respectivamente en Inventario, Listas, Productos y Ventas. Durante el ensayo se observaron 0,91 GB de memoria física libre en Windows. Los picos también en vistas chicas justificaron repetir con menos memoria para la base temporal. La coincidencia por sí sola no prueba la causa.

Al repetir con el mismo compilado, 200.000 productos, 3.000 clientes y 20.000 lotes, se limitó sólo el PostgreSQL descartable con `--memory=768m --memory-swap=768m` en su `docker run`. Se usaron `--productos 200000 --reingreso --diagnosticar-copia`. No se modificó Docker de desarrollo ni se elevó ningún umbral. Pasaron 44 de 44 pasos. El menú se habilitó en 294 ms y el resumen llegó en 546 ms. La copia terminó en 204,13 s desde enviar la clave, con 105,45 s adicionales después del recorrido conectado y las consultas individuales. Los últimos pedidos de partes terminaron a los 42,12 s en stock, 116,45 s en catálogo y 199,03 s en fichas. El límite de 180 s aplica a la espera adicional. Con `--diagnosticar-copia`, agotarlo mantiene el fallo aunque la copia termine más tarde.

| Pantalla          | Filas al volver con 900 ms de demora | Respuesta con red | Lista con red | Respuesta sin red | Lista sin red |
| ----------------- | -----------------------------------: | ----------------: | ------------: | ----------------: | ------------: |
| Inventario        |                                33 ms |             35 ms |      1.233 ms |            177 ms |        891 ms |
| Listas de precios |                                37 ms |             36 ms |        233 ms |             73 ms |        463 ms |
| Productos         |                                51 ms |             34 ms |      1.714 ms |            201 ms |        274 ms |
| Ventas            |                                98 ms |             49 ms |        430 ms |             54 ms |         92 ms |

La respuesta máxima fue 263 ms en Transferencias sin red y la tarea más larga fue 146 ms en Listas sin red. Se llegó a observar 500 MB de memoria JavaScript en Productos sin red. El resultado muestra que el recorrido puede pasar en esta PC y que el tiempo total de la primera copia sigue cerca de tres minutos y medio a esta escala. Los resultados con memoria escasa siguen siendo relevantes. No extrapolar a la red de producción ni inferir que limitar PostgreSQL resuelve las pausas de Windows.

## Verificación de la primera etapa

- En Edge, prueba puntual con 3.000 productos y 30 clientes ficticios en una base temporal. Se alternaron dos veces Inventario y Listas. En esta corrida las diez filas ya estaban en el primer muestreo, a los 37 ms en las cuatro aperturas. Es una medición con precarga, no una garantía de arranque en frío.
- En la misma prueba se envió un código de 13 dígitos a unos 8 ms entre teclas y Enter en el buscador principal. Con Amoxicilina arriba, quedó una unidad de Vitamina C Plus 002952 a $8.840,55. Tras ir a Productos y cambiar el precio sólo en la base de prueba, al volver tanto la fila como el carrito mostraron $12.345,67, coincidente con la respuesta de precios efectivos. No se confirmó una venta.
- La primera pasada completa de 80.000 productos y 3.000 clientes detectó 305 ms al tocar Inventario sin red y una tarea de 272 ms. Se eliminó el reagrupamiento de lotes y se comparte el cálculo de filas entre la preparación habitual y la preparación por etapas de la copia local. Si se sale de la pantalla se cancela. El recorrido exige filas tanto en Inventario como en Listas.
- En la siguiente corrida, Inventario sin conexión respondió en 96 ms, con una tarea máxima de 54 ms. En esa pasada Ventas sin conexión tardó 320 ms en responder al escribir. Se separó el filtro local del objeto de Ventas que cambia en cada render y se repartió la búsqueda de más de 4.000 productos en tandas de 2.000. Al cambiar texto, cliente o pantalla se evita presentar resultados parciales de la consulta anterior.
- La primera suite web señaló dos pruebas de identidad de paneles. Se restableció la clave de Listas por empresa, porque esa lista es compartida por sucursales y cambiar la clave desmontaba el borrador. En Inventario la clave vuelve a ser la primera propiedad. Se mantuvieron intactas las aserciones.
- La prueba de fluidez usa los campos por su nombre accesible y comprueba que aparezca Ibuprofeno. El menú Finanzas sólo se abre y cierra. Este recorrido no ejercita sus dos subpantallas ni registra movimientos comerciales.

### Prueba de regreso con 553 productos, como en la captura

Se recorrieron 20 destinos en Edge en dos vueltas, primero con respuesta normal y luego demorando la entrega de cada respuesta 550 ms. En la versión anterior Ventas pasaba de cero a 94 filas y Productos de cero a diez. Tras el cambio, en otra base sintética, Ventas mantuvo las 89 filas vendibles de la consulta y Productos las diez. Categorías, Usuarios y los dos apartados de Finanzas ya mostraron los datos previos. El stock de la base de prueba se genera aleatoriamente.

Al ejecutar el control adicional de reingreso con 900 ms de latencia, Inventario recuperó las diez filas de la segunda página de «ibu» en 49 ms, con el mismo contenido y orden. Listas de precios mostró diez filas en 33 ms, Productos diez en 36 ms y Ventas 89 en 81 ms. No había operaciones en varios listados como Ofertas, Compras y Transferencias, de modo que este ensayo sólo cubrió su estado vacío. El paso se reproduce con `node scripts/probar-fluidez.mjs --productos 553 --clientes 30 --reingreso`.

### Medición con el catálogo grande antes de la segunda etapa

En `node scripts/probar-fluidez.mjs --productos 80000 --reingreso` pasaron los 44 pasos y las cuatro comprobaciones adicionales con 900 ms de latencia. Se restauró la segunda página filtrada de Inventario con el mismo orden y los mismos datos. Tiempos en milisegundos.

| Pantalla          | Reingreso antes de la red | Respuesta habitual | Listo con red | Respuesta sin red | Listo sin red |
| ----------------- | ------------------------: | -----------------: | ------------: | ----------------: | ------------: |
| Inventario        |                        41 |                 35 |           198 |               100 |           432 |
| Listas de precios |                        41 |                 33 |           215 |                56 |           314 |
| Productos         |                        39 |                 35 |           197 |               236 |           315 |
| Ventas            |                        86 |                 32 |           294 |               163 |           278 |
| Ofertas           |                 Sin medir |                 33 |           114 |                33 |            98 |
| Compras           |                 Sin medir |                 34 |           132 |                33 |           115 |

El máximo de respuesta fue de 236 ms en Productos sin red. La tarea más larga fue de 197 ms en Inicio sin red, muy cerca del límite de 200 ms. Escribir en Ventas sin red dio 162 ms de respuesta. El paso completo de entrada, incluyendo la espera de red, midió 13,32 s. El pedido de entrada más lento registrado duró 286 ms. Esta versión anterior del script no medía por separado la primera interacción útil del menú. Al terminar de recorrer y medir pedidos con red, la primera sincronización aún necesitó 40,46 s adicionales para publicar ambos índices. No se garantiza que una PC nueva pueda operar sin red desde el primer segundo. Las mediciones de entrada y sincronización varían entre corridas.

### Medición de referencia en Edge antes de ampliar el reingreso

`node scripts/probar-fluidez.mjs --productos 80000`, 3.000 clientes y 20.000 lotes sintéticos, 21 de diciembre de 2026. Pasaron los 44 pasos registrados. «Respuesta» mide hasta el dibujo tras el clic o la tecla. «Listo» incluye la acción y los pedidos registrados de pantalla. La escritura simula pausas entre letras. Son mediciones de esta PC, no percentiles de producción.

| Acción                   | Respuesta con red | Listo con red | Respuesta sin red | Listo sin red |
| ------------------------ | ----------------: | ------------: | ----------------: | ------------: |
| Ventas                   |             79 ms |        848 ms |            147 ms |        260 ms |
| Escribir «ibu» en Ventas |             51 ms |        781 ms |             79 ms |        784 ms |
| Productos                |             34 ms |      1.632 ms |            206 ms |        283 ms |
| Listas de precios        |             33 ms |         98 ms |             43 ms |        317 ms |
| Ofertas                  |             33 ms |        131 ms |             31 ms |        115 ms |
| Inventario               |             37 ms |        116 ms |            114 ms |        479 ms |
| Compras                  |             34 ms |        147 ms |             33 ms |        114 ms |

La respuesta más lenta y la tarea más larga fueron en Productos sin red, 206 y 174 ms respectivamente. Límites de 300 y 200 ms. El límite para completar una pantalla es 3 s. El acceso inicial y la actividad de fondo se miden aparte. El paso «Entrar» midió 9,79 s contando navegación, identificación y espera de red. El pedido registrado más lento de ese paso duró 343 ms. Conviene medir por separado cuándo se puede operar y cuándo se detienen las precargas. La prueba necesitó 24,72 s adicionales para terminar las copias después del recorrido conectado y de la medición de pedidos individuales. Distribución es un diálogo y no tiene una fila propia en esta prueba.

### Controles de la primera etapa

Lint, tipos y compilación del monorepo correctos. Vite sigue advirtiendo sobre el tamaño de algunos archivos. Después de ampliar el reingreso se repitieron el lint, los tipos y la compilación web. Pasaron las 2.292 pruebas web en 460 archivos, 20 del agente de impresión y 25 de scripts de despliegue. Los tests de scripts no publican nada. No se probaron impresoras físicas, emisores fiscales ni cajas reales.

La prueba de arranque desconectado usó un perfil nuevo de Edge y una base Docker temporal con 120 productos ficticios. En el primer intento faltaba una caja abierta. Al repetir con una caja sintética abierta se verificaron la instalación inicial, la carga de recursos, el apagado del servidor web y el arranque de 12 pantallas sin conexión, incluido el cierre de caja guardado en la PC. Se utilizó el recorrido de `scripts/probar-sin-conexion.mjs` con un puerto independiente, salida aislada y cierre del proceso propio, sin terminar procesos ajenos por puerto. La comprobación de cierre verifica el guardado local, no la conciliación posterior con el servidor.

En la API pasaron 2.226 pruebas unitarias. Se omitió la prueba opcional con IA real. También pasaron 95 pruebas del catálogo público, 5 de la landing, 18 del tema y 9 de documentos. El paquete de contratos no tiene pruebas. No se corrió la suite de integración de `apps/api/test` en PostgreSQL nativo. Los ensayos de navegador usaron la API compilada y PostgreSQL temporal. Falta validar con el hardware de la farmacia y la red real, en especial el lector, los comprobantes y el cambio de turno.

## Controles de la segunda etapa

Pasaron lint, tipos, compilación y 2.308 pruebas web en 463 archivos. Se corrigió el acceso opcional que marcaba ESLint en una prueba de caché y se repitieron lint y las 16 pruebas de ese archivo. Vite mantiene el aviso por archivos de más de 500 kB. Se verificó la sintaxis de la prueba de fluidez con Node 24.23.0. Al comparar dos tamaños, ahora se cuentan también los pasos fuera de límite del catálogo chico. Las comprobaciones de otras aplicaciones corresponden a la primera etapa.

Con la compilación final se repitió la prueba de arranque sin conexión y una base nueva de 120 productos y 30 clientes, con caja abierta. Se comprobó el control de la pestaña por el service worker, la carga de los recursos y la caída efectiva del servidor web. Abrieron sin conexión Inicio, Ventas, Caja, Cuentas, Clientes, Compras, Transferencias, Inventario, Productos, Listas, Proveedores y Cuentas por pagar. Sólo se informó sin copia el sondeo de conectividad `/health`. El cierre de caja ficticio quedó guardado localmente. La prueba no comprueba el envío posterior ni el funcionamiento de todos los botones de cada pantalla.

## Controles de la última etapa del 22/12/2026

Pasaron lint sin advertencias, TypeScript, las 2.316 pruebas web en 463 archivos y la compilación de la web. Vite mantiene los avisos sobre el tamaño de algunos archivos y la importación estática y dinámica de `subscription-status.ts`. Se usaron Node 24.23.0, pnpm 11.0.0, Vitest 3.2.7 y Edge. El servidor de pruebas usó la API compilada sin cambios de código y una base temporal. No se ejecutó la integración con PostgreSQL nativo ni se usaron servicios fiscales, equipos del mostrador o datos reales.

Se volvió a ejecutar el recorrido de `scripts/probar-sin-conexion.mjs` con la compilación final, base temporal de 120 productos y 30 clientes, sesión de caja ficticia, perfil de Edge aislado y puertos propios. Se comprobó que el servidor web dejó de aceptar conexiones antes de iniciar el recorrido sin red. Las 12 pantallas abrieron y el cierre de la caja de prueba quedó guardado en la PC. Sólo se registró sin copia el sondeo de conectividad `/health`. Se revisaron visualmente las capturas de Ventas, Inventario y Listas a 1.600 px. Inventario y Listas mostraron los 120 productos y la hora de la copia. El ensayo no cubre la conciliación posterior del cierre.

## Prompt para continuar en Claude Code

> Seguí las prioridades de «Pendientes para retomar» y consultá «Primera entrada a Inventario y Finanzas» para repetir las mediciones con el compilado actualizado. Compará los resultados por vista, las filas mínimas por cuadro y los datos que se muestran antes de la confirmación. Revisá el caso de una PC que entra enseguida, antes de completar la cola, y el de una red que falla durante la revalidación. Alterná dos operadores con distinto acceso y dos sucursales. Confirmá que en Tesorería y Contabilidad sólo se anticipen los GET de vista previa y que las consultas que sincronizan o crean registros esperen a la apertura. Verificá el pedido único de Inventario y compará filtros y lotes contra la ruta anterior. No cambies el aspecto del menú, no agregues el estado de la copia y no uses la memoria de presentación como autorización de ventas, pagos ni movimientos.

> Revisá el trabajo local de SISTEMA-181 sobre SISTEMA-180. Leé AGENTS.md, las skills de cada área, docs/RENDIMIENTO.md y este documento. Antes de editar revisá git status, los archivos nuevos y el diff. Conservá el trabajo local y la rama de pagos separada. No publiques, migres ni hagas commit. Usá sólo datos sintéticos y bases descartables para reproducir fallos. Respetá el límite de memoria y las demás sesiones. Priorizá exactitud de la venta y continuidad sin red. Para cada punto distinguí un fallo reproducido de una hipótesis. Si se confirma, agregá una regresión que falle primero, corregí la causa y repetí la prueba. No subas los umbrales ni ocultes errores.
>
> 1. En Ventas repetí el caso rápido anterior con dos lecturas, código inexistente, producto sin stock, un exhibidor cuya base todavía no está cargada y cambio de cliente, lista o pantalla durante la espera. Verificá id, cantidades, precio efectivo y total. Probá también volver a Ventas con precio actualizado, descuento o QR pendiente. En el servidor `catalog.service.ts` revisá la equivalencia GTIN con ceros iniciales frente a `equivalent-barcodes.ts` cuando el código exacto no está en memoria. No normalices los códigos internos. No cobres ni emitas comprobantes reales.
> 2. En Inventario y Listas medí con precarga y también entrando inmediatamente después del login con red lenta. Verificá que el indicador termine en filas correctas o un mensaje, no en cero ficticio. Probá cambio de sucursal, filtros rápidos, borradores y un movimiento seguido de reingreso. Confirmá que el pedido único ya implementado incluya los lotes y que sólo se use el circuito anterior ante un 404. Respetá permisos de inventario y costos. En Cuentas por pagar probá una sucursal con más de cien facturas saldadas, un pago pendiente de sincronización, un cambio de permisos y una nota de crédito desde Compras. Confirmá que el saldo y las filas cambien juntos y que una respuesta vieja no revierta el pago. En Productos verificá también el ingreso inmediato, las fotos reales, el costo con y sin permiso, los cambios de sucursal y el filtro por lote. El listado debe mantenerse legible al revalidar. En Ofertas usá tres ofertas con distintos canales. Probá abrir antes y después de la precarga, salir y volver durante la consulta, invertir dos escaneos y dos filtros, pausar desde una búsqueda y limpiar el filtro. Comprobá que una consulta tardía no deshaga la pausa y que al cambiar de empresa no aparezcan filas anteriores. En Distribución revisá el selector de lotes con teclado, la impresión y la reversión. En Compras simulá un proveedor lento y cambios rápidos de fecha.
> 3. Probá un corte en la primera sincronización y durante la renovación con otra copia válida, cerrá y reabrí la pestaña. Verificá cantidad de productos, lotes, caja y acceso de dos operadores, dos sucursales y permisos distintos. La ficha se actualiza por tandas de forma independiente. Revisá en particular el diccionario si falla una tanda. Verificá listas completas con más de 64 MiB y las demás consultas con más de 8 × 1024 × 1024 caracteres. No des por lista toda la PC sólo por tener dos índices.
> 4. Investigá por separado en `catalogo-cambios.ts` el caso de dos transacciones que reservan ids y confirman en orden inverso. Reproducilo con una lectura intermedia y medí si se pierde la invalidación. No cambies la base ni el protocolo sin esa evidencia. Verificá también el crecimiento de productos acumulados en turnos largos y el costo de revalidarlos. El caso de Cuentas con 20.000 y 40.000 clientes del informe anterior queda como hipótesis de escala.
> 5. A 1.600 y 1.920 px verificá que el menú conserve el aspecto original sin indicadores de copia y que las tres copias terminen aun con navegación. Conservá la medición oculta fuera del menú. Probá el reingreso con una respuesta lenta, un cambio de permiso y un corte entre partes de ficha. Confirmá que una lista desconocida o una generación incompleta nunca sirvan para calcular precios. Medí recorridos con códigos distintos en Ventas y con cuentas con deuda. Las vueltas repetidas en las mismas páginas no reproducen esas dos cargas.
> 6. Antes de los ensayos grandes corré `node scripts/probar-fluidez.mjs --solo-ficha`. Verificá además una instalación que ya tuviera la ficha anterior y otra pestaña abierta durante la actualización. No borres datos de la farmacia. Repetí con 200.000 productos y registrá la RAM libre de Windows, el consumo del navegador y los tiempos de cada grupo. En el caso de 12 pasos fuera de límite hubo pausas incluso en Roles. Si se reproduce, perfilá primero Listas y Ventas sin internet y el trabajo de IndexedDB. Separá la presión de memoria del navegador del costo de generar y servir la base local. Revisá si las fichas siguen siendo el último grupo. No cambies la configuración de la farmacia basándote en un ensayo sintético.
> 7. Si se reproducen los picos con 553 productos, compará el resultado sin minificar con la compilación habitual y registrá las tareas largas por pantalla, la memoria libre y las consultas que coinciden. En la corrida del 22/12 con perfilador pasaron los 44 pasos. No asumir que el pico de una ejecución anterior ya no puede ocurrir.
> 8. Cerrá con lint, tipos, pruebas, build y `node scripts/probar-fluidez.mjs --comparar --productos 80000` en serie. Antes de preproducción corré además la prueba de arranque sin conexión según docs/OFFLINE.md en un ambiente aislado. Registrá versiones, mediciones, límites, casos no verificados y cualquier línea MAL. Apagá sólo lo que iniciaste para probar.
