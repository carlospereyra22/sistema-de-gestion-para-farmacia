# Catálogo externo de productos

## Alcance y almacenamiento

Las excepciones de fotografías con un GTIN diferente en el nombre del archivo se conservan en `reviewed_images.py`: requieren asociación exacta fuente/SKU/código/URL/etiqueta y revisión visual de presentación. Se conserva el motivo original y no se equiparan códigos ni se concede verificación física. Una imagen nueva o una asociación distinta vuelve a requerir revisión. La revisión de Nivea 4005808516674 recupera la foto publicada para ese SKU (FPS 60, 150 ml). La revisión del 05/11/2026 asocia la foto del cofre Adolfo Dominguez Bambú (EDP 120 ml, desodorante 150 ml y EDP 10 ml) al SKU Farmalife 19502 / EAN 8410190629523: la etiqueta de la imagen contiene otro número, pero la ficha del SKU y el envase visible coinciden. No se considera equivalente ese otro GTIN.

La adaptación de categorías no suma especificidad por nombres de raíces generales: una ruta concreta de protección solar prevalece sobre “Cuidado personal”, manteniendo la revisión manual entre alternativas específicas ambiguas.

Catálogo de referencia no medicinal, independiente de productos comerciales, ventas, precios y existencias. PostgreSQL `catalogo_juncos_external` conserva las fichas y evidencias; no tiene claves foráneas al maestro comercial. No se mueve el directorio físico de PostgreSQL al repositorio ni se introduce otro motor.

Las herramientas están en `scripts/external-catalog/`. Los datos de trabajo se mantienen exclusivamente en `data/external-catalog/`, ignorado por Git:

- `baseline/candidates.jsonl`: evidencias originales de SEPA, Excel, v6 y Open Beauty Facts.
- `libros/`: todo lo visto de cada tienda, una línea por dirección (SISTEMA-164).
- `sources/`: capturas completas hechas a mano (antes de SISTEMA-164).
- `current/`: preparación instalada, inventario, manifiesto y verificaciones vigentes.
- `images/`: caché reutilizable de fotografías descargadas.
- `staging/`: preparación pendiente de validar; nunca equivale a una importación.

Se reutilizan esas ubicaciones. No se generan Excel ni copias fechadas de entregables automáticamente: `retail_export.py` se ejecuta sólo por pedido del usuario. Los respaldos previos se conservan fuera del proyecto, en `%LOCALAPPDATA%/FarmaciaJuncos/RespaldosLocales`. Los antiguos archivos de `Downloads/salida_catalogo_juncos` se retiraron a ese área después de verificar un archivo ZIP por SHA-256.

## Fuentes y cobertura

Actualización 28/10/2026: los suplementos con categoría explícita de la tienda se admiten como no medicinales; “cápsulas” o “comprimidos” no basta para descartarlos. El modo `--full-retail-catalog` amplía las tiendas a sus departamentos no medicinales explícitos, incluidos hogar/alimentos; mantiene separados los medicamentos y los registros sin GTIN válido. El filtro reducido de SEPA no se amplía. La cobertura de descarga y la admisión son cifras distintas: los registros descargados pero no consultables conservan su motivo en `inventory.jsonl`.

- **Farmalife y Farmaplus:** API pública VTEX por categorías, con rutas completas para subcategorías; conciliación contra todos los sitemaps de productos y particiones independientes por marca (`vtex_brand_audit.py`). Si un total incluye posiciones sin producto, se revisa cada posición y se documenta la discrepancia. Cada variante conserva su EAN e imagen. Un SKU interno no sustituye el EAN.
- **Farmar:** listado general y todas las categorías del catálogo público, cotejando identificadores con `totalCount`. La búsqueda general ignora categorías: se usa el endpoint público de categorías que utiliza la web. Su credencial de visitante anónimo permanece sólo en memoria. La captura corresponde a la sucursal que presenta públicamente la tienda.
- **Farmacorp:** feed público Shopify, todas las páginas hasta una respuesta vacía. Fuente boliviana: la presencia allí no demuestra comercialización argentina. GTIN exacto para deduplicar; Farmalife/Farmar tienen prioridad sobre esta fuente.
- **Farmamix:** todas las URL de productos del sitemap, producto principal JSON-LD y lista completa `LS.variants`. Nunca se toman productos relacionados como la ficha solicitada. Se conserva SKU validado, variante, categoría e imagen específica. Diario reanudable de hechos y huellas originales; no se acumulan miles de HTML completos.
- **SEPA:** datos reales con indicador EAN y validación de checksum. Se conserva cantidad/unidad informada; los errores y descripciones abreviadas no se corrigen inventando atributos.
- **Excel/v6:** aportes originales del usuario; sólo filas con códigos válidos. No se cuenta dos veces una hoja que repite productos.
- **Open Beauty Facts:** exclusivamente registros con etiqueta `en:argentina`, en `beauty_odbl` y con atribución ODbL-1.0. No se fusionan campos ni fotos con la colección de otras fuentes.
- **Distribuidores autorizados:** CSV UTF-8 `code,name,brand,category,presentation,source_ref`, mediante el importador con `--source` y `--authorization` real. Sin acceso a catálogos privados no autorizados.

“Cobertura completa” significa todos los identificadores públicos de una captura comprobada, no productos privados ni futuras altas. Todo registro recibe un estado; sólo los no medicinales admitidos y con GTIN válido se ofrecen al escanear. Las fichas sin código o fuera del alcance quedan en `reference_catalog.source_record` con su motivo. No se afirma que una descarga parcial está completa. Los fallos de fuente se conservan, aun cuando otra ruta permita recuperar la ficha.

## Normalización e imágenes

GTIN-8/12/13/14 ASCII, checksum módulo 10, rechazo de códigos vacíos, todo-cero, internos o restringidos. La comparación usa GTIN14 con ceros a izquierda; no se corrige el checksum ni se aproxima un código.

Una proyección canónica por GTIN conserva todas las evidencias originales. Selecciona una fila íntegra para nombre y presentación, priorizando Excel y fichas argentinas; las discrepancias de marca, contenido o tipo permanecen señaladas. Desde 27/10/2026 puede completar una marca faltante cuando las evidencias compatibles del mismo GTIN acuerdan una única marca, y una ruta de categorías faltante desde una fuente explícita, con procedencia por atributo. No enriquece entre conflictos ni mezcla ODbL. Ninguna importación concede verificación física. El usuario debe cotejar el envase.

`retail_metadata.py` conserva rutas completas VTEX, reconstruye Farmar por identificadores padre/hijo y conserva breadcrumbs de Farmamix. `farmar_metadata_download.py` revisa fichas incompletas, valida identificador y GTIN, registra hechos y huella en un diario reanudable y se detiene ante HTTP 429. Los tags de Farmacorp se conservan como etiquetas sin inventar una jerarquía; su campo vendor queda identificado en la procedencia de marca. `metadata_prepare.py` enriquece la captura en staging sin cambiar el conjunto de GTIN admitidos ni descargar imágenes nuevamente. `metadata-audit.json` documenta cobertura por fuente, faltantes por código y fallos remotos. Al confirmar una ficha, el servidor busca una raíz existente por la ruta explícita y equivalencias acotadas de las tiendas (por ejemplo Capilar → Cabello, Cuidado oral → Higiene bucal). Prioriza la raíz más específica; reutiliza o crea únicamente los descendientes explícitos faltantes, en una transacción con bloqueo organizacional y auditoría. No crea raíces ni reclasifica productos existentes. Ante conflicto de identidad/tipo o falta de coincidencia, deja elegir manualmente. Una discrepancia sólo de presentación mantiene su advertencia pero no bloquea la categoría explícita de la ficha confirmada. Equivalencias como Dermo/Dermocosmética y Protector solar/Protectores solares reutilizan categorías; grupos conocidos sin raíz propia se adaptan debajo de una raíz existente apropiada, sin crear raíces nuevas. Una categoría ya elegida en el borrador se conserva.

Las fotografías se descargan antes de consultar el código. Se permite sólo una lista explícita de dominios y redirecciones, con límites de 10 MB y 20 millones de píxeles. Se guardan JPEG sin EXIF de hasta 800 px y 60 KB, con URL y huellas. No se comparte una foto genérica entre variantes ambiguas. Puede completarse una foto faltante desde evidencia compatible del mismo GTIN. Una falla de imagen no impide usar los datos y queda documentada. La visibilidad pública no concede licencia abierta; se conservan fuente y condiciones.

## Adaptación a categorías comerciales

La resolución utiliza el nombre, subcategoría y ruta de la ficha confirmada del servidor, nunca una clasificación enviada libremente por el cliente. Familias concretas como repelentes, salud sexual, hisopos y tests se adaptan a raíces existentes; hogar se separa en higiene del hogar y accesorios cuando corresponde. No se asignan alimentos a Suplementos para evitar campos vacíos. Se priorizan raíces específicas existentes y se reutilizan los hijos equivalentes. Las discrepancias de identidad/tipo requieren selección manual. Las reglas sólo actúan al confirmar la ficha: no cambian productos guardados ni crean categorías masivamente.

Después de compilar la API, `node scripts/external-catalog/category-coverage.cjs data/external-catalog/current <categorias-activas.json>` audita todos los GTIN únicos con las mismas reglas y actualiza únicamente `current/classification-audit.json`, con cantidades, porcentaje y detalle de pendientes. Prefiere la ficha de referencia sobre la alternativa ODbL como hace la interfaz; no cuenta dos veces el mismo código.

## Importación y controles

`install.py` admite únicamente localhost/gestion_dev como origen de credenciales y escribe exclusivamente la base externa. Respalda la base previa con `pg_dump` y comprueba `pg_restore --list`. Usa una transacción y bloqueo de importación; conserva evidencias históricas, deshabilita proyecciones sustituidas y actualiza el inventario público. Compara cantidades comerciales antes/después. Nunca hace seed/reset comercial.

Desde la raíz (PowerShell):

```powershell
uv run --python 3.12 --with playwright python scripts/external-catalog/retail_download.py farmar --output data/external-catalog/sources
uv run --python 3.12 --with httpx python scripts/external-catalog/farmamix_download.py --output data/external-catalog/sources
uv run --python 3.12 --with openpyxl python scripts/external-catalog/retail_prepare.py --retail data/external-catalog/sources --baseline data/external-catalog/baseline/candidates.jsonl --previous data/external-catalog/current/candidates.jsonl --output data/external-catalog/staging/prepared --full-retail-catalog
uv run --python 3.12 --with pillow --with httpx python scripts/external-catalog/retail_images.py data/external-catalog/staging/prepared --cache data/external-catalog/images
uv run --python 3.12 --with openpyxl python scripts/external-catalog/coverage_audit.py data/external-catalog/sources data/external-catalog/staging/prepared
uv run --python 3.12 --with "psycopg[binary]" python scripts/external-catalog/install.py data/external-catalog/staging/prepared --manifest data/external-catalog/staging/prepared/manifest.json
uv run --python 3.12 --with "psycopg[binary]" --with pillow python scripts/external-catalog/catalog_readiness.py data/external-catalog/staging/prepared
uv run --python 3.12 --with openpyxl --with pillow --with httpx python -m unittest discover -s scripts/external-catalog -p "test_*.py"
```

`retail_download.py` también admite farmalife, farmaplus y farmacorp. Una captura existente se reanuda; una actualización nueva se prepara temporalmente en `staging` y sustituye la anterior sólo tras conciliar cobertura. Tras instalar y auditar se promueve la preparación a `current`. No se ejecuta exportación Excel en este flujo.

`--previous` conserva referencias válidas de capturas anteriores cuando el código ya no aparece en el nuevo listado, señalándolas como históricas. No rescata códigos que la captura actual excluye ni productos fuera del alcance. En la primera instalación se omite ese argumento. Las fotos VTEX nuevas se solicitan en la variante de 800 px del mismo identificador de imagen; se conservan URL de origen y de descarga.

## Actualización por novedades (SISTEMA-164)

Reemplaza a la actualización mensual (SISTEMA-113), que bajaba las 5 tiendas enteras y, si fallaban dos, no instalaba nada hasta el mes siguiente. Ahora `actualizar_mensual.py --datos <carpeta>` corre **todos los días** y pide **sólo lo que no tenemos**.

**Leer (todos los días, `novedades.py`).** Cada tienda publica en su sitemap la lista de sus productos. Se compara con el libro de la tienda (`libros/<tienda>.jsonl`: todo lo visto, también lo descartado) y se piden sólo las páginas nuevas, más un repaso de hasta 150 fichas de más de 90 días. La primera vez el libro se arma solo con `reference_catalog.source_record`.

- Cada tienda va por su cuenta: si una falla, las demás avanzan igual. Lo leído se guarda página por página; el día siguiente sigue donde quedó.
- Cupo de 2.500 páginas y 3 horas por tienda y por día: un atraso grande se completa en varios días.
- Se identifica como `CatalogoJuncos/1.0`, de a una página por vez y con pausa. Un 429 espera lo que pide la tienda (hasta 3 veces); un 403 corta la tienda por ese día. No se intenta esquivar un bloqueo.
- **Farmar** y **Farmacorp** se leen por la página pública de cada producto, que su `robots.txt` permite. La API interna de Farmar responde 403 desde el 17/12/2026 y `products.json` de Farmacorp responde 429 desde el primer pedido: no se usan más. La página de Farmar no trae la categoría: un repaso conserva la conocida y una ficha nueva se clasifica por el nombre.
- Una ficha que falta 7 días en la lista pasa a histórica (no se borra). Si la lista trae menos del 70 % de lo conocido, no se dan bajas.

**Instalar (una vez por semana, o antes con 300 novedades).** Prepara con `--previous`, completa la caché con las fotos ya instaladas (no se vuelven a bajar), baja las nuevas, audita, respalda, instala y verifica. No instala, y deja el motivo en el resumen, si:

- faltarían más del 1 % (mínimo 50) de los códigos vigentes;
- quedarían menos del 98 % de las fotos que hay hoy;
- falla la preparación, las fotos, la auditoría o la instalación (la transacción no se confirma).

Al instalar bien no queda nada repetido en el disco: se borran la caché de fotos, la preparación y las descargas, que ya están en la base. Quedan los libros, la lista instalada y los últimos dos respaldos.

Opciones: `--instalar-ya`, `--sin-instalar` (prepara y audita), `--tienda farmar` (sólo esa, se repite) y `--maximo 50` (páginas por tienda).

**Seguimiento.** `resumenes/<fecha>.json` (últimos 60) dice por tienda cuántas publica, cuántas nuevas se leyeron, cuántas faltan y el motivo si se cortó; `estado.json` guarda la última lectura buena. Una tienda sin leer por más de 10 días hace fallar el servicio, para que se vea en `systemctl --failed`.

Corrección de SISTEMA-164: `catalog_readiness.py` buscaba la conexión de la PC (`apps/api/.env`), así que en el servidor la verificación posterior habría fallado siempre, aun con las 5 tiendas.

Prueba del 18/12/2026 con las fichas reales del servidor en una base temporal: las 5 tiendas leídas, 2.319 direcciones que no teníamos (Farmaplus 746, Farmar 574, Farmacorp 541, Farmamix 348, Farmalife 110), instalación y verificación bien, sin perder ninguno de los 28.519 códigos. Se leyeron 12 fichas por tienda y no se bajaron todas las fotos.

En el servidor corre a las 04:00 de Argentina con un temporizador de systemd, sin Docker, con usuario propio y la conexión en `CATALOGO_DATABASE_URL` (sólo `localhost`/`127.0.0.1` y esta base; nunca la comercial) y los respaldos en `CATALOGO_RESPALDOS`. Instalación y operación: `deploy/oracle/catalogo-mensual/README.md`. Los descargadores completos (`retail_download.py`, `farmamix_download.py`) quedan para uso manual.

## API y formulario

`GET /api/v1/organizations/:organizationId/catalog/external-products/barcode/:code` requiere JWT, CATALOG_MANAGE y que la empresa esté conectada. **Toda farmacia y toda pañalera, actual o nueva, se conecta sola por su rubro (SISTEMA-194, pedido del usuario)**, sin tocar el servidor; otro comercio, si tiene prendida la base (`BASE_PVP`) o figura en `EXTERNAL_CATALOG_ORGANIZATION_ID`, que admite varias separadas por coma. La vista previa local requiere `EXTERNAL_CATALOG_PREVIEW=true`. Sin URL explícita, la conexión externa se deriva en memoria únicamente desde localhost/gestion_dev; una URL explícita inválida falla sin fallback. No se copian credenciales a documentación.

En producción se habilita únicamente con `EXTERNAL_CATALOG_ENABLED=true` y `EXTERNAL_CATALOG_DATABASE_URL` apuntando a `catalogo_juncos_external` en `127.0.0.1`. La aplicación se conecta con un rol exclusivo de sólo lectura, con `CONNECT`, `USAGE` de los esquemas y `SELECT` sólo sobre las proyecciones `reference_catalog.product` y `beauty_odbl.product`. El catálogo se restaura independientemente de `gestion_prod`; no recibe claves foráneas, escrituras ni migraciones de la base comercial. La conexión mantiene consultas parametrizadas, transacciones `READ ONLY` y timeouts. La habilitación productiva fue autorizada el 01/11/2026 después de las comprobaciones locales de códigos reales.

**Categorías en una pañalera (SISTEMA-194, pedido del usuario: que no se le creen un montón).** Al elegir una ficha se usa una categoría que ya tiene, según lo que es el producto y después su grupo (`categoria-de-panalera.ts`). Nunca se crea una principal ni se copia la ruta de la tienda; como mucho se suman, una vez, cinco subcategorías: «Maquillaje y uñas» en Perfumería, «Cuidado de la piel» en Cremas y óleos, y «Cuidado del cabello», «Primeros auxilios» e «Higiene del hogar» en Higiene. Lo que no encaja lo elige la persona. En las farmacias sigue como estaba.

La consulta es parametrizada, READ ONLY, con timeout; el parámetro se convierte a `char(14)` para usar el índice de la clave primaria. No hay descargas de tiendas durante el escaneo. En modo automático se prioriza el tipo guardado y después la coincidencia exacta del catálogo no medicinal; sin ella se consulta el padrón. Una selección o clasificación manual impide que una respuesta tardía la sobrescriba.

En Productos > Nuevo producto se escanea en el campo Código de barras. Para no medicamentos se abre una opción compacta; al elegirla se completan los datos disponibles y la foto sin copiar precio ni stock. Si no hay coincidencia, sigue disponible la carga manual. La presentación permanece en Detalles farmacéuticos y se muestra debajo del nombre en la tabla.

La imagen automática no reemplaza una foto elegida o eliminada por el usuario. Cambiar el código retira únicamente la foto autocompletada intacta. La fuente de la foto se conserva al utilizarla. El producto comercial se crea sólo al guardar; las subcategorías se crean al confirmar la ficha de referencia y quedan disponibles aunque se cancele el borrador. La creación manual desde el selector permite elegir una categoría superior; se comparan nombres dentro de esa rama y nunca se elige entre homónimos ambiguos. Marca se conserva en los datos internos y deja de mostrarse en el formulario, listado y filtros.

Una coincidencia oficial medicinal única, vigente y exacta puede completar y vincular el borrador según las reglas existentes. Las alternativas sin EAN requieren elección explícita de presentación. Se conserva el circuito medicinal y sus reglas de precio; un precio ausente nunca se inventa como cero.

Si el padrón oficial no encuentra un GTIN, `reference_catalog.medicine_fallback` ofrece los registros medicinales minoristas descargados y descartados de la proyección no medicinal. Se valida el dígito de control otra vez al consultar. La selección de una ficha de farmacia es manual: completa nombre, presentación y marca, sin precio, receta ni referencia oficial. Después se abre la sección de vinculación y se busca por nombre en el padrón; sólo se ofrecen referencias sin conflicto con el EAN escaneado. Si no hay coincidencia segura o el padrón falla, se consultan alternativas sin EAN de Precios de Remedios. El usuario debe elegir una referencia y cotejar la presentación antes de vincular. La vista requiere `SELECT` adicional para el rol de catálogo de cada ambiente; el `inventory-schema.sql` la crea junto con su índice. Una captura nueva sólo pasa a estar disponible tras importación, respaldo, auditoría y permisos en ese ambiente. Las tiendas no se consultan en vivo durante el escaneo.

## Aportes de las farmacias (SISTEMA-112)

Cuando una farmacia guarda un producto **no medicinal**, activo y con un código de barras GTIN válido que ninguna tienda tiene, el worker lo copia al esquema `aporte_farmacia` de `catalogo_juncos_external`: nombre, marca, presentación, ruta de categorías y foto. Nunca precio, stock, costos ni el nombre de la farmacia. Los códigos internos (`SG...`) y los de circulación restringida (`2...`) no se aportan.

- **Cuándo:** el worker revisa cada 10 minutos los productos cambiados de todas las farmacias (alta, edición, foto nueva o código nuevo), en orden y desde donde quedó (`aporte_farmacia.recoleccion`). Corre aparte del alta: cubre los productos cargados sin conexión y una falla nunca frena una venta. Un bloqueo de PostgreSQL evita dos pasadas a la vez.
- **Ofrecerlo:** al escanear, si ninguna tienda ni Open Beauty Facts tiene el código, se ofrecen hasta 3 aportes de **otras** farmacias del mismo ambiente, con la misma forma que una ficha de tienda y la leyenda "Cargado por una farmacia: revisá el envase". Elegir la categoría funciona igual que con una tienda.
- **Cambios:** si la farmacia lo edita, el aporte se actualiza; si lo pasa a medicamento, le saca el código o lo da de baja, el aporte se apaga (`vigente = false`), no se borra. Si una tienda incorpora el código, se deja de ofrecer el aporte.
- **Ambiente:** test y producción comparten esta base; cada fila guarda `ambiente` (`CATALOG_APORTES_AMBIENTE`: `produccion`, `test`, `local`) y cada ambiente sólo ve los suyos.
- **Permisos:** `scripts/external-catalog/aportes-schema.sql` crea el esquema y da permisos con `psql -v lector=<rol de la API> -v escritor=<rol del worker>`. El lector sólo consulta los aportes; el escritor sólo agrega o actualiza aportes y lee las fichas de las tiendas para no duplicarlas. La API sigue sin poder escribir en las fichas de las tiendas.
- **Variables:** `CATALOG_APORTES_AMBIENTE`, `CATALOG_APORTES_DATABASE_URL` (rol escritor, sólo `localhost`/`127.0.0.1`; en la PC también `db`) y `CATALOG_APORTES_SCHEDULER=off` para apagarlo. Sin ambiente o sin URL, no se recolecta ni se ofrece nada.
- **Publicar una captura nueva:** instalarla **sobre** la base existente (como hace `install.py`). Cambiar la base entera por otra restaurada, como el 01/11/2026, perdería los aportes; si se hace así, primero copiar el esquema `aporte_farmacia`.
- **En la PC (Docker):** `scripts/docker-local.ps1 catalogo-externo` copia las fichas de las tiendas desde el catálogo de Windows a la base de Docker (sin tocar los aportes), crea los roles y deja la configuración en `.cache/docker-local/catalogo-externo.env`. Volver a correrlo después de instalar una captura nueva.

## Fotos de medicamentos (SISTEMA-122)

Las tiendas publican muchos medicamentos (de venta libre y algunos bajo receta) con foto, pero la preparación los descarta del catálogo no medicinal y sus fotos no se usaban. Desde el 23/11/2026 se ponen en los productos que coinciden con la base de medicamentos.

- **Qué fotos:** sólo de Farmalife, Farmaplus, Farmar y Farmamix, en ese orden de preferencia. Farmacorp no: es de Bolivia y el envase puede ser otro aunque el código coincida. Primero se usa la foto de la ficha no medicinal (si es de una de esas tiendas) y si no, la bajada para medicamentos.
- **Coincidencia:** por código de barras exacto. El código del envase del producto (`PACKAGE`) tiene que estar en `MedicineCatalogBarcode`; si el producto está vinculado, ese código tiene que ser del mismo medicamento del vínculo. No se compara por nombre.
- **Bajada:** `medicine_images.py <preparado> --cache data/external-catalog/images` toma las fichas descartadas con código válido y foto que todavía no tienen foto argentina, con las mismas reglas que `retail_images.py` (dominios permitidos, 10 MB, JPEG de hasta 800 px y 60 KB, caché). Deja `medicine-images.jsonl` y `medicine-image-report.json`. Corre dentro de `actualizar_mensual.py`, después de las fotos de siempre.
- **Instalación:** `install.py` valida cada foto (código, tienda, JPEG y huella) y reemplaza completa `reference_catalog.medicine_image` en la misma transacción. La vista `reference_catalog.medicine_photo` junta las dos fuentes con su prioridad; los roles de lectura necesitan `SELECT` sobre ella (`provision-preproduction.sh`, `docker-local.ps1 catalogo-externo` y, en producción, `deploy/oracle/catalogo-mensual/README.md`).
- **Productos existentes:** el worker (`FotosMedicamentosService`, cada hora, `MEDICINE_PHOTOS_SCHEDULER=off` lo apaga) recorre los productos activos sin foto de las farmacias de `EXTERNAL_CATALOG_ORGANIZATION_ID` y les pone la foto. Marca `Product.fotoTiendaEn` y audita `PRODUCT_IMAGE_STORE_SAVED` sin usuario, con código, tienda y huella. Nunca reemplaza una foto, no toca productos a los que se les quitó una foto (`PRODUCT_IMAGE_REMOVED`) y, si después la quitan, no vuelve.
- **Alta:** al escanear un código de la base, la respuesta trae la foto y el formulario la muestra si el producto no tiene foto ni se le eligió o quitó una. Se guarda con el producto, como cualquier foto.
- **Cifras del 23/11/2026 (captura local del 22/11):** 780 fotos nuevas bajadas sin fallas (Farmaplus 442, Farmalife 186, Farmar 85, Farmamix 67). Con las que ya estaban, 3.712 códigos de la base de medicamentos de la PC tienen foto. Sin foto quedan sobre todo los que ninguna tienda vende online.

## Fotos por código de otras tiendas (SISTEMA-163)

El 17/12/2026 había 4.937 fichas vigentes sin foto (de 28.866), casi todas (3.944) llegadas sólo por SEPA, que no trae fotos, y que ninguna de las 5 tiendas capturadas vende. Una muestra mostró que la mayoría está en tiendas que no capturamos enteras.

- **Qué tiendas:** Farmacity, Carrefour, Jumbo y Más Online, en ese orden (`fotos_por_codigo.py`, `CODE_SOURCES` en `image_payload.py`). Sólo aportan la foto: no suman productos ni cambian nombre, marca o presentación.
- **Cómo:** para cada ficha vigente sin foto propia, sin advertencias (`review_reason`) y fuera de Open Beauty, consulta la búsqueda pública de VTEX por EAN (`fq=alternateIds_Ean:<código>`) y usa una foto de la variante cuyo EAN es **exactamente** el código. Misma bajada que `retail_images.py` (dominios permitidos, 10 MB, JPEG de hasta 800 px y 60 KB, caché en `images/`). Pausa de 0,35 s y dos consultas a la vez por tienda; si una tienda responde 429 no se le consulta más en esa corrida.
- **Carteles:** algunas tiendas publican un cartel "Imagen no disponible" como foto. Los conocidos (huella de los bytes en `CARTELES`) se saltean y se prueba la foto o tienda siguiente; además, una imagen idéntica en dos códigos distintos se descarta y queda en `repetidas_descartadas` del informe, para sumarla a `CARTELES`.
- **Mes a mes:** deja `code-images.jsonl` y `code-image-report.json`. Corre en `actualizar_mensual.py` después de las fotos de medicamentos; un código que ya tenía foto el mes anterior la reutiliza sin consultar. Si el paso falla no frena la actualización: se instalan las fotos por código del mes anterior. `install.py` las pone en la ficha (`payload.image`, con `source` de la tienda y licencia `SOURCE_IMAGE_NO_OPEN_LICENSE_GRANTED`) sólo si quedó sin foto propia; nunca pisa una. La API y la gestión las muestran como cualquier foto del catálogo.
- **Prueba del 17/12/2026:** 37 fichas sin foto al azar de la base local: 19 con foto (Carrefour 11, Jumbo 5, Farmacity 2, Más Online 1), revisadas a ojo contra el nombre; dos carteles de Jumbo descartados.

## Estado comprobable

Publicación del 01/11/2026: la base independiente `catalogo_juncos_external` del VPS se actualizó desde la captura local tras un respaldo verificable y una restauración aislada. Preproducción y producción consultan la misma base con roles de sólo lectura separados. Se comprobaron 28.519 GTIN únicos elegibles, 23.928 fichas con imagen y 851 GTIN medicinales en la vista de respaldo; los códigos `8433982028533` y `7798420160383` respondieron bajo ambos roles. La base anterior permanece como `catalogo_juncos_external_prev_20261101` y el respaldo previo está en `/var/backups/gestion-external/catalog-20261102-014921.dump`. La API productiva usa el tag `v1.0.0`, release `20261101-225918-75bfdaa1`; ambas API pasaron salud por HTTPS. La web de preproducción ya sirve ese commit; la web productiva requiere cargar la carpeta `SUBIR-A-NETLIFY` en su sitio de Netlify.

Captura local del 01/11/2026: Farmalife 6.835 productos, Farmar 7.934, Farmaplus 9.415, Farmamix 14.661 variantes y Farmacorp 16.534. La auditoría reconcilió todos los identificadores públicos de esas capturas; una URL de Farmamix figuraba en el sitemap pero la página ya no ofrecía ficha y quedó registrada como no disponible. Se instalaron 28.519 GTIN únicos válidos en la base externa local, con 23.928 imágenes verificadas y 18 enlaces de foto fallidos documentados. La consulta local de `8433982028533` devuelve Benetton Colors Unlimited For Her EDT 80 ml, Perfumería/Fragancias e imagen. El respaldo medicinal conserva 851 GTIN distintos de tiendas, incluido `7798420160383` (Ibu 400), sin presentarlos como padrón oficial. El análisis con las categorías locales asigna 28.200 códigos (98,88%); 319 tienen conflicto de identidad y exigen revisión. Esta captura no actualiza por sí sola preproducción ni producción. Las altas posteriores de cada tienda requieren otra captura y auditoría.

Reorganización autorizada del 28/10/2026: siete raíces generales (Medicamentos, Cuidado personal, Dermocosmética, Perfumería y maquillaje, Bebés y maternidad, Salud y bienestar, Hogar y alimentos). Las categorías anteriores se conservan como descendientes, con sus identificadores y asociaciones de productos. El clasificador reconoce también categorías trasladadas y reconstruye toda su ascendencia; no vuelve a crearlas como raíces. La presentación reconoce cantidades explícitas de cápsulas, comprimidos, sobres y otros envases; usa campos de presentación y etiquetas expresas de la ficha sin convertir dosis o concentraciones en tamaño de envase. No atribuye la descripción general a variantes múltiples.

Revisión del 28/10/2026: la preparación incorpora las rutas recuperadas antes de clasificar. Los tags de Shopify no se convierten en una jerarquía: el departamento Supermercado aporta alcance sólo si no coexiste con Salud y Medicamentos. `refresh/` contiene una actualización temporal de fuentes; una captura fallida no reemplaza la validada.

La raíz Hogar y alimentos fue autorizada por el usuario. Ante diferencias de identidad se puede usar únicamente la categoría compartida por todas las evidencias del GTIN y colección de licencia. Si difieren los hijos se usa el antepasado común; una raíz distinta o evidencia no clasificable deja la resolución manual. Las discrepancias de identidad se conservan: no se consideran resueltas por coincidir la categoría.

`product_type_review.py` contrasta códigos exactos válidos con categorías medicinales de las tiendas, sin decidir por marca o laboratorio. Las contradicciones conservan `isMedication: null` y `type_review_reason`: se muestra la ficha, pero requiere confirmar el tipo antes de completarla. No se autovincula un medicamento para resolver silenciosamente esa contradicción. Open Beauty Facts conserva su colección separada. `readiness.json` registra estos casos; no equivale a validación regulatoria ni física de cada artículo.

Las cifras vigentes se consultan en `current/postgres-result.json`, `current/readiness.json` y `current/coverage-audit.json`; no se duplican en informes históricos con cifras que quedan desactualizadas. `staging` contiene trabajo en curso y no cuenta como importado.
