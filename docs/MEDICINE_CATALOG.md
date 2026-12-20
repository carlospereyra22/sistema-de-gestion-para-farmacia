# Base de medicamentos (SISTEMA-26)

Base propia de medicamentos dentro de la base principal, compartida por todas las
organizaciones porque es información pública. Se usa al crear productos y en la
actualización de precios de las 09:00 y 17:00. Es distinta del catálogo externo de no
medicamentos (`EXTERNAL_PRODUCT_CATALOG.md`), que no se modifica.

## Última actualización en Productos

El encabezado de Productos muestra la última lectura de un precio de esta base
(`MAX(priceCheckedAt)`, `GET catalog/medicine-status`), no los productos vinculados de
cada farmacia. Cada ambiente muestra su propia base. La fecha cambia aunque ningún precio
haya cambiado, y no garantiza que todos los productos se hayan leído en esa corrida.
Productos ya no tiene botón para actualizar; la revisión es la de las 09:00 y 17:00.

## Qué contiene

| Tabla                     | Contenido                                                       |
| ------------------------- | --------------------------------------------------------------- |
| `MedicineCatalogItem`     | Producto, fuente del precio, precio en centavos, link y marcas  |
| `MedicineCatalogBarcode`  | Códigos de cada producto, también los de dígito de control malo |
| `MedicineLaboratoryAlias` | Equivalencias de laboratorio entre la base y las fuentes        |
| `MedicineCatalogPending`  | Productos sin precio ni link, guardados hasta conseguirlos      |

Solo entran a la referencia productos con precio y link. Los demás se guardan en
`MedicineCatalogPending` (05/11/2026, SISTEMA-35): no se muestran, ninguna búsqueda los
encuentra y la corrida de precios no los lee. Cuando una carga trae el producto con
precio y link, entra a la base y sale de pendientes. El Excel de productos sin link
sigue sirviendo para revisarlos.

Carga del 04/11/2026: 17.848 productos (padrón 16.441, Precios de Remedios 1.398,
AlfaBeta 9), 109 dados de baja en el padrón y 141 laboratorios.

## Precios de Remedios ya no se consulta (18/12/2026, SISTEMA-165)

Desde el 17/12/2026 el sitio rechaza la lectura automática (403) y, peor, responde 200
con filas inventadas. No se lo consulta más: ni en la corrida, ni por nombre, ni al
buscar en Nuevo producto. Tampoco se esquiva el bloqueo: si vuelve a detectar la
lectura puede mandar precios falsos con nombres reales, y no habría cómo notarlo.

- Sus fichas **se conservan** y se siguen buscando por nombre o código en la base propia,
  con su último precio y su fecha.
- Si el padrón incorpora una (por CLAVE o código), la ficha y los productos vinculados
  **pasan solos al padrón** (`pasarDeFuente`, auditado `EXTERNAL_REFERENCE_SOURCE_UPDATED`).
- El resto conserva su precio. No se vuelve a aplicar el guardado, así no pisa el que
  cargue la farmacia. Se ven en Listas de precios → Para revisar → «Sin actualización
  automática», y avisan como cualquier otro producto cuando sube el costo.
- El link de cada ficha (`referenceUrl`) se conserva. En esa lista, «Ver precio» lo abre
  en el navegador de la persona, que mira el precio y lo carga; el sistema no lo lee.
- Las que publican IOMA, SIAFAR, FEB o AlfaBeta vuelven a ser automáticas (secciones siguientes). Las reglas de
  abajo sobre leer Precios de Remedios quedan como historial.

## Listas completas: IOMA, SIAFAR y FEB (19/12/2026, SISTEMA-166)

Van después del padrón y antes que AlfaBeta (`listas-precios.ts`, fuente `listas`). Son
precios de venta al público y cada una es **un solo pedido** por corrida.

- **IOMA:** `https://sistemas.ioma.gba.gov.ar/vademecum/` carga de una vez su vademécum
  completo, unos 7.090 medicamentos. Se usa `precio_venta`, no lo que cubre
  IOMA (la columna «IOMA» del buscador de FEB) ni lo que paga el afiliado. De los
  que comparte con el padrón coincide en 5.738 de 5.743.
- **SIAFAR:** la Confederación Farmacéutica Argentina publica un PDF por día con unos 13.850
  precios en `https://siafar.com/precios/pdf/`. Cada celda es texto con su posición y sin
  comprimir, así que se lee sin librerías. La columna de PAMI se descarta. Coincide con el
  padrón en el 97 %.
- **FEB:** el buscador público de la Federación de Educadores Bonaerenses
  (`https://feb.org.ar/buscador-de-medicamentos/`) entrega su tabla completa, unos 20.280
  medicamentos. Se usa «Precio de lista», sin centavos. Tiene casi toda la base y coincide con
  el padrón salvo en los cambios de los últimos uno o dos días. Cubrió 611 de los 627 que
  dependían de AlfaBeta, incluidos los 32 que tenían cargados las farmacias (19/12/2026).
- **Hasta qué día está al día** (`alDiaHasta`): ni FEB ni IOMA informan la fecha de su lista. Se
  mide en cada corrida con lo que también trae el padrón, agrupado por la fecha de cambio del
  mapa de AlfaBeta. Si uno cargado por una farmacia cambió después de ese día, se lee de
  AlfaBeta. Así el atraso de una lista no deja un precio viejo. Queda en el mensaje de la
  corrida («Listas al día hasta»).
- **Precio discutido** (`PRECIO_DISCUTIDO`): Precios de Remedios llegó a dar precios cruzados
  entre dosis (AMPIGEN SIMPLE 500 y 1000 mg, WEZLANA 45 y 90 mg) o inflados. Si una lista da
  menos que un precio de esa fuente, se confirma en AlfaBeta aunque el mapa no informe cambios.
- **Lista probada** (`listaProbada`): si el último cambio que informa el mapa es anterior al día
  hasta el que la lista está al día, su precio corrige al guardado sin abrir AlfaBeta. Es la
  única forma en que una lista baja un precio, y sólo uno de Precios de Remedios. Medido contra
  el padrón: 13.248 coincidencias de 13.265.
- **El «+» del nombre cuenta** (`nameKey`, `igualSignoMas`): ENARGY GEL y ENARGY GEL + son dos
  productos. AlfaBeta quita el signo del enlace y el sistema había tomado el precio del otro.
- **Cruce:** ninguna trae código de barras. Se usa nombre y presentación: enteros si la lista no
  los corta; si no, iguales hasta donde SIAFAR los corta (25 y 24 letras). FEB no trae laboratorio. Si se repiten, además el laboratorio.
- **Escrito distinto:** «SEPTICIDE 500» figura como «SEPTICIDE». Se enlaza sólo si coinciden
  marca, dosis, cantidad, forma y **precio**, con un único renglón posible. Ese renglón
  queda en `sourceRowKey` y se sigue aunque después cambie el precio.
- **Cada renglón es de su ficha (SISTEMA-171):** si un renglón lleva el nombre exacto de otra ficha
  de la base, es de ella, aunque coincidan marca, dosis, cantidad y precio. «IBU 400 400mg
  blist.comp.x 10» ($ 1.913) había quedado con el precio de «IBU 400 400 mg comp.x 10» ($ 3.640).
  La que ya quedó cruzada toma el de su propio renglón, aunque sea menor. Era la única entre
  2.263 enlazadas (19/12/2026).
- **No bajan un precio** salvo que esté probado o estuviera cruzado (arriba). Cuando difieren del padrón casi siempre es porque están
  atrasadas. Un precio menor no se usa y esa ficha se lee de AlfaBeta. Más del doble tampoco.
- A lo leído de AlfaBeta sólo lo confirman. Desde ahí la ficha pasa a `listas`, y se vuelve a
  leer en AlfaBeta si éste informa un cambio posterior o si dejan de confirmarla tres días.
- **Controles:** se rechaza una lista incompleta (menos de 4.000 en IOMA, 8.000 en SIAFAR, 14.000 en FEB) o,
  en SIAFAR, de más de 7 días. Si discrepa en más del 30 % de las fichas, no se aplica nada.
- **Otros sitios revisados:** remedi.ar publica la lista de SIAFAR;
  `preciosdemedicamentos.com.ar`, `farmatools.com.ar` y `turemedio.org` usan el padrón. AMPROSA
  y Droguería EyG no publican precios; OSUNR no permite leerlo; PAMI abierto es mensual. Pricely
  coincide bien por código de barras, pero su precio es el de Farmacity: no se usa sin
  decisión del usuario, que descartó las farmacias online.
  Previta (`previta.4hc.ai`) bloquea a los programas con una verificación de navegador y usa los
  precios y claves del padrón: no agrega nada. `farmacias.com.ar` también bloquea. IOSFA no
  publica precios y `cuantocuestalamedicina.com` usa los de PAMI.

## AlfaBeta: precio de lo que no está en el padrón (18/12/2026, SISTEMA-165)

Tercera fuente de la corrida de las 09:00 y 17:00, después del padrón y de las listas
(`refreshLinkedSources`, reglas en `alfabeta-precios.ts`).

- **Mapa:** `sitemap.xml` lista unas 10.250 fichas con la fecha de su último precio. Con
  ese único pedido se sabe cuáles cambiaron y se abren sólo ésas.
- **Enlace:** se arma con el nombre. El sitio quita eñes, acentos y signos sin
  reemplazarlos («MEJORAL PARA NIÑOS» es `mejoral-para-nios`, «L-GLUTAMINA» `lglutamina`).
  El título de la página y la presentación exacta tienen que coincidir; si no, no se usa.
- **Sólo lo que cambió (SISTEMA-166):** si el mapa no informa un cambio desde la última
  revisión, el precio guardado sigue vigente y la página no se abre. Los que alguna farmacia
  tiene cargados se abren igual una vez, para enlazarlos, y se repasan una vez por mes.
- **Cupo:** 100 páginas por día. Lo que tienen cargado las farmacias puede usarlo entero en una
  corrida; el resto, hasta 30 por corrida. El sitio admite
  unas 100 páginas diarias por conexión y test y producción comparten la suya.
- **No usar una cuenta registrada:** el sitio amplía el límite a quien se registra, pero a
  las 18 fichas pide un captcha (probado el 18/12/2026). Es para personas; automatizarla
  arriesga que la bloqueen. Ante un captcha la corrida se corta y no se resuelve.
- **Alcanza en el día:** medido el 18/12/2026, cambian de 1 a 30 páginas de la base por
  día. En los cambios de mes hubo hasta 131 (30/11): ese día van primero las
  de las farmacias y el resto al siguiente. No se reparten pedidos entre varias
  direcciones IP para eludir el límite.
- **En uso y sin leer (SISTEMA-166):** si uno que tiene una farmacia cambió y no entró en el
  cupo, aparece ese mismo día en «Sin actualización automática» con el aviso y su link
  (`CAMBIO_PENDIENTE`). Se quita solo al leerlo, primero en la corrida siguiente.
- **Nombres con signos:** el mapa y los listados del sitio omiten los que llevan `+ . % -`
  o eñe (unos 85 de la base), aunque su ficha existe. Se busca directo por el link
  deducido y se repasa cada día si alguna farmacia lo tiene; si no, cada semana.
- **Límite del sitio:** al agotarse responde 200 con un aviso. Se reconoce
  (`LimiteAlfaBetaError`), se guarda lo leído y se sigue al día siguiente, sin reintentos.
- **Orden:** (1) las que alguna farmacia tiene cargadas y cambiaron o nunca se leyeron;
  (2) el repaso mensual de ésas; (3) las demás que cambiaron.
- **Lecturas:** `PlatformSetting` `alfabeta.lecturas` guarda por ficha la fecha del mapa y
  el día de lectura. Se anota después de guardar los precios: si algo falla se relee.
- Al coincidir, la ficha y los productos vinculados pasan a la fuente `alfabeta`. Los que
  salen del padrón (tres días sin aparecer) también se buscan acá.
- Si AlfaBeta no publica la presentación o da un precio muy distinto, queda en
  `reviewReason`, se relee cuando la página cambie y el producto aparece en «Sin
  actualización automática».

**Vinculados sin ficha (SISTEMA-166):** un producto que tomaba el precio de Precios de
Remedios y no tenía ficha en la base la recibe al empezar la corrida (`agregarVinculados`),
para que las listas o AlfaBeta le den precio como a los demás.

**Oficiales que el padrón nunca trajo (SISTEMA-166):** 232 fichas de la carga inicial del
02/12/2026 figuraban como oficiales sin estar en el padrón y conservaban aquel precio sin
aviso. Pasados 3 días sin que el padrón las traiga, las cubren las listas o AlfaBeta, igual
que a las que salen de él.

**Cruce de productos sin código de barras (SISTEMA-167):** se vinculan por nombre y
presentación. Una ficha con varios códigos cuenta como un solo medicamento, y se ignora la
condición de venta que AlfaBeta agrega al final, como «(VL)». Antes esos productos dependían
de buscar en AlfaBeta y no se actualizaban cuando su límite diario estaba agotado. Si dos
laboratorios comparten nombre y presentación sigue siendo ambiguo y no se aplica nada.

**Presentación escrita de otra forma (SISTEMA-168):** si un medicamento es el único con su
nombre en la base y en la lista, se reconoce aunque la presentación cambie («fco.got. x 15 g»
y «emul.der.fco.got.x15g»). Con otro precio tienen que coincidir medidas y forma; con el mismo
precio alcanza con una. Medido contra el padrón (19/12/2026): 207 enlaces, todos del mismo
producto; 6 con otro precio por atraso de la lista.

**Los que nadie confirma (SISTEMA-168):** lo que no trae el padrón ni una lista se lee una vez
en AlfaBeta aunque ninguna farmacia lo use y el mapa no informe cambios, después de todo lo
demás. Si un producto sigue vinculado a un oficial que el padrón dejó de traer hace más de 3
días y nadie más le da precio, aparece en «Sin actualización automática».

**Medicamentos nuevos:** los del padrón con precio, vigentes, y que no estén por CLAVE ni
por código entran solos en cada corrida (81 en la primera, 18/12/2026).

**Los que sólo publica FEB (SISTEMA-169):** la base toma también lo que el padrón no trae y FEB
sí (2.366 el 19/12/2026), con su «Precio de lista» y su droga. Entran solos en cada corrida
(`medicamentosQueFaltan`), con `externalKey` `feb-…`, y desde ahí se actualizan como los demás.

- **Sin repetidos:** no se agrega el que la base ya tiene escrito de otra forma, ni un nombre
  que FEB trae con dos precios. Si falta más del 20 % de la lista, no se agrega nada: no es la
  lista de siempre.
- **No se distinguen los discontinuados:** FEB no lo informa. Unos 600 no cambian de precio desde
  antes de 2026 según AlfaBeta.
- **Entran sin código de barras ni laboratorio:** FEB, SIAFAR e IOMA no publican el código. Al
  elegirlos en Nuevo producto se avisa «Sin código de barras: escaneá el de la caja».
- **Código:** en la corrida siguiente la base toma el que cargó la farmacia en el producto
  vinculado, y desde ahí lo encuentran todas al escanear (`tomarCodigosDeFarmacias`, auditado
  `MEDICINE_CATALOG_BARCODE_ADDED`). Sólo si es de la caja entera, si todas cargaron el mismo, y
  si no es interno ni de otro medicamento. Vale para toda ficha sin código.
- **Códigos confirmados (SISTEMA-174):** búsqueda única del 19/12/2026 en ANMAT, tiendas, Precios
  Claros y el registro del fabricante. De 2.466 fichas sin código se cargan 242
  (`codigos-confirmados.ts`, `cargarCodigosConfirmados`): los que coinciden en dos fuentes sin
  relación entre sí o salen del fabricante por número de artículo. Con códigos conocidos la regla
  acertó en 1.651 de 1.657. Sólo van a fichas sin código, nunca pisan el de una farmacia y no tocan
  el precio. También corrige el de Artrosil Magnesio roll-on. Esas fuentes no se consultan más.
- **Si el padrón lo incorpora**, la misma ficha recibe su CLAVE, código, laboratorio y precio
  oficial; no se crea otra. De los dados de baja en el padrón se toma sólo el código.

Descartadas: Kairos (responde 403 a un programa), farmacias online (Farmaplus, Farmaonline; decisión del usuario), Precios
Claros/SEPA (6 de 1.243 códigos) y la lista de PAMI (precio PAMI, no PVP).

### Subas de más del doble (19/12/2026, SISTEMA-176)

Un laboratorio puede pasar años sin publicar una caja, y las listas repiten ese último precio:
IBUPIRAC 800 MG x 50 sigue a $ 5.460 desde julio de 2024. Es el vigente y se muestra como
cualquier otro. Cuando publique el nuevo va a subir varias veces, y el tope del doble lo dejaba
trabado. Ahora:

- **Lo informa una lista** (`planLista`, `saltos`): se abre la página de AlfaBeta, una vez por día
  hasta confirmarlo y dentro del mismo tope diario. Se aplica si publica el mismo precio para esa
  caja, con hasta un peso de diferencia.
- **Lo informa AlfaBeta** (`decideSourceRow`): se aplica si la fecha del renglón es posterior a
  nuestro precio.
- Con una sola fuente y sin fecha posterior no se toma, y si una farmacia lo tiene se avisa en
  «Sin actualización automática». Nunca se usa para bajar un precio.

Con las listas del 19/12/2026 no había ninguno trabado.

## Orden de la corrida (18/12/2026, SISTEMA-165)

1. Padrón oficial: se descarga, actualiza la base y **se aplica enseguida** a los productos.
2. SIAFAR, FEB e IOMA, de una sola descarga cada una.
3. AlfaBeta (lo que falta), con tope de 10 minutos y corte a los 5 fallos seguidos. Todas
   se aplican en una segunda pasada.

Antes los precios oficiales esperaban a que terminaran las otras fuentes: una corrida
llegó a durar 11 horas y, cortada en el medio, no actualizaba nada.

- **Fuente sospechosa:** si no aparece la mitad de sus fichas (4 o más revisadas), no se
  aplica ningún precio de esa fuente y la corrida queda `PARTIAL`.
- **Reintentos:** si falla el padrón o la base, a los 15 minutos (dos veces) y después cada
  hora hasta el próximo horario. Si falla sólo una lista o AlfaBeta, dos veces. Un reinicio cierra la corrida en curso y se repite al arrancar.
- **Aviso:** si el padrón, las listas o AlfaBeta no se actualizan hace más de 26 horas, la campanita muestra «Precios
  de medicamentos sin actualizar» a quien cambia precios.

## Reglas

- **Prioridad:** padrón oficial; si no está, IOMA, SIAFAR y FEB; si no, AlfaBeta.
- **Padrón:** cruza por CLAVE (`ab-<CLAVE>`), después por código y, solo para lo que ya
  viene del padrón, por nombre y presentación exactos con una única coincidencia.
- **Dado de baja (`BAJA=1`):** la web oficial lo sigue publicando con precio, así que
  toma el precio del padrón y queda marcado en `officialDelisted`. Sin precio, sigue con
  su otra fuente. Si `BAJA` vuelve a 0, se desmarca.
- **Precios de Remedios y AlfaBeta:** se leen por el link guardado, una vez por link, y
  el precio sale de la fila guardada en `sourceRowKey`. Se recorren las páginas hasta
  encontrar todas las filas buscadas.
- La búsqueda manual de Precios de Remedios sigue las combinaciones de sustancias
  que muestra el sitio antes de leer las presentaciones. Si hay más de diez
  combinaciones, pide precisar el nombre para evitar consultas excesivas.
- Nuevo producto consulta primero la base propia para las opciones Medicamentos y
  Remedios. La opción Remedios se quitó (SISTEMA-165): Medicamentos ya busca en toda
  la base.
- **Laboratorio:** una fila con alias en `duda` o `distinto` no se usa.
- **Control de precio:** un valor menor a la mitad o mayor al doble del anterior no se
  aplica; queda en `reviewReason`.
- **Fuente caída:** se conservan los precios. Con cinco links seguidos sin respuesta se
  deja de consultar esa fuente en la corrida; las demás siguen. El resultado queda en
  `PriceRefreshRun.message`.
- **Recorrido de enlaces (05/11/2026):** hasta cuatro enlaces se leen en paralelo,
  manteniendo 1,5 segundos entre inicios de solicitudes a las fuentes. El log informa
  el avance cada 50 enlaces. Un error transitorio se reintenta una vez; para un
  timeout de Precios de Remedios se intenta primero la búsqueda por nombre y, si
  ésta falla, se reintenta el enlace original. No se reintentan enlaces inválidos.
  Una fuente con enlaces fallidos, una descarga del padrón
  fallida o un error de la base deja la corrida en `PARTIAL`, con el detalle en
  `PriceRefreshRun.message`; no se informa como exitosa una actualización incompleta.
- **Enlaces amplios de Precios de Remedios (05/11/2026):** si una consulta por
  sustancia agota el tiempo, se conserva el filtro de combinación y se busca primero
  el prefijo compartido de los nombres del grupo (por ejemplo `vitamina c`). Se
  recorren sus páginas hasta hallar las filas exactas. Sólo si falta alguna se
  consulta ese nombre individualmente. Si el sitio responde pero no publica una
  presentación, se cuenta como `sin fila` y se conserva su último precio; nunca se
  asigna el precio de otra presentación. Si tampoco responde la búsqueda acotada,
  el enlace sigue fallido y la corrida queda `PARTIAL`.
- **Enlaces corregidos (06/11/2026):** la migración
  `20261106050000_focus_remedies_links` reemplaza tres búsquedas antiguas
  (`acido` y `vita`) por búsquedas comprobadas de omega 3, alfa hidroxiácidos y
  vitamina C. Las tres páginas nuevas cubren las 11 fichas, incluida la segunda
  página de vitamina C. La importación inicial aplica la misma corrección al
  archivo de catálogo anterior, aunque la migración haya corrido con la base vacía.
- **Nuevas referencias revisadas (06/11/2026):** el archivo versionado incorpora
  227 fichas que estaban pendientes. Se eligió una sola fila con precio por clave,
  conservando la presentación, laboratorio y códigos del catálogo de origen y la
  fila exacta de Precios de Remedios para la actualización. Las 257 opciones de la
  revisión correspondían a 241 claves; 14 no se incorporaron porque faltaba el
  precio publicado o había una diferencia de variante, forma o envase. Ninguna de
  esas 241 claves coincidía por GTIN con el padrón oficial consultado; las
  referencias oficiales con otra clave o código no se asocian por semejanza.
  `importar` agrega las 227 fichas a cada ambiente sin reemplazar precios ya
  actualizados. Los enlaces que apuntan a una página concreta se consultan primero
  allí; si la fila cambió de página, se recorre desde la primera hasta encontrarla.
  Ocho trabajadores procesan enlaces continuamente, manteniendo la pausa de 1,5 s
  entre solicitudes al sitio. En una corrida local completa del 06/11/2026 se
  revisaron 873 enlaces de Remedios y 9 de AlfaBeta en 1578 s, sin enlaces fallidos;
  las 227 fichas nuevas se actualizaron. Tres fichas anteriores no tuvieron fila
  coincidente y conservaron su precio.
- **Xolair y Centrum Silver (07/11/2026):** se revisaron los once GTIN indicados
  contra el archivo y las fuentes. Siete ya estaban vinculados; se agregaron
  Xolair jeringa NSD x1, Centrum Silver x60 y Silver Hombre/Mujer x30. Los dos
  Silver x30 se actualizan por filas distintas de Precios de Remedios; Silver
  común x60 no figura en esa fuente ni en el padrón consultado y se actualiza
  mediante su ficha de AlfaBeta. La jeringa NSD de Xolair conserva el nombre y
  GTIN del catálogo original; la fila correspondiente de Precios de Remedios
  dice «MSD» en lugar de «NSD». Esa fuente no publica GTIN: verificar el envase
  antes de usar la vinculación y revisar la variante si el rótulo cambia.
- **Productos vinculados:** toman el precio de la base por código o por nombre y
  presentación exactos, con las reglas de siempre (divisor, recargo, unidad de venta,
  pausa e historial). Lo que no está en la base sigue con su fuente anterior.
- **Nuevo producto:** busca por nombre, presentación, laboratorio, droga o código. Por
  código, una coincidencia única se carga y vincula sola, de cualquier fuente. Si el
  código coincide con varios, elige el usuario.
- **Compras:** al revisar una factura o un Excel, "Crear N y agregar todo" da de alta los
  renglones sin producto con los datos de la base. Se crean de a uno; si todos salen
  bien se agregan al pedido, y si alguno falla se muestra cuál y por qué, sin perder los
  creados.
- **Exhibidores de droguería:** códigos que no están en ninguna fuente y equivalen a N
  unidades de un envase (`MedicineCatalogPack`). En Compras, 1 exhibidor suma N unidades
  al producto base y el costo se divide por N. El stock real es el del envase base; los
  exhibidores enteros son los que entraron como tales en cada lote
  (`ProductLot.packFactor` y `packCount`), limitados por stock del lote ÷ N sin decimales: al vender una unidad de un
  exhibidor ya no cuenta como exhibidor. Las cajas sueltas no arman exhibidores, aunque sumen N. Los lotes
  anteriores a esta marca no cuentan como exhibidores. El lote y el vencimiento se cargan al
  recibir, como en cualquier compra. Si se vende un exhibidor entero, su código carga N
  unidades del producto base en la venta. Esas unidades salen de un exhibidor cerrado
  aunque otro lote venza antes, porque es lo que deja el estante; las cajas sueltas siguen
  saliendo de lo que vence antes. Si el nombre dice
  `EXHIB. X20`, se confirma el envase base una vez por código. Es un dato del envase, común
  a todas las farmacias, y queda en auditoría quién lo cargó.
- **Link del padrón:** la web oficial no busca por código ni admite link a un producto,
  así que esas referencias van sin link. El precio exacto llega por la API.

## Limitaciones

- El padrón informa pesos enteros, sin centavos.
- La búsqueda devuelve hasta 30 resultados, sin páginas.
- AlfaBeta limita a unas 100 páginas diarias por IP: ver «Cupo» más arriba.

## Comandos

Local, con la API compilada:

```powershell
pnpm --filter @gestion/api catalogo-medicamentos estado
pnpm --filter @gestion/api catalogo-medicamentos importar <archivo.jsonl>
pnpm --filter @gestion/api catalogo-medicamentos actualizar
```

`actualizar` lee SIAFAR, FEB, IOMA y AlfaBeta sin tocar productos. `importar` solo agrega lo que
falta y no pisa precios ya actualizados; también guarda los pendientes.

## Generar el archivo de carga

Sale de la carpeta de trabajo que tiene `catalogo_precios.db` y `padron_vivo.json`. Queda
en `data/medicine-catalog/`. La carpeta está ignorada por Git, pero `catalogo.jsonl` se
versiona desde el 05/11/2026 (SISTEMA-35): al regenerarlo, commitear el archivo.

```powershell
uv run --python 3.12 python scripts/medicine-catalog/exportar.py <carpeta> data/medicine-catalog/catalogo.jsonl
```

## Fichas de PR Vademécum (SISTEMA-123)

Para que el prospecto y las equivalencias sean exactos, cada marca se vincula con su
ficha publicada en [PR Vademécum Argentina](https://ar.prvademecum.com):
composición, indicaciones, modo de uso y presentaciones del prospecto, con su enlace.

- **Tabla:** `MedicineMonograph` (compartida, una fila por ficha, `source =
"prvademecum"`) y `MedicineCatalogItem.monographId`.
- **Vínculo:** nombre exacto (sin tildes, signos ni espacios: "SINDOL 400 V.L." =
  "SINDOL 400 VL"). Si hay varias fichas con ese nombre, la del mismo laboratorio y
  sólo si es una. Ante cualquier duda, sin ficha: es mejor no mostrar una ficha que
  mostrar la de otro producto.
- **Concentración:** si la presentación no la escribe y no la trajo AlfaBeta, se lee
  de la composición: por unidad ("Cada óvulo contiene 200 mg"), por ml en líquidos o
  por cada 100 g o ml en uso externo ("1.16 g/100 g"). Se guarda en `doseText` con
  `doseSource = "prvademecum"`; las equivalencias la usan como si estuviera escrita.
- **Lector:** `scripts/medicine-catalog/prvademecum.py`. Sólo páginas públicas que
  `robots.txt` permite, de a una por segundo, con caché en disco (se puede cortar y
  retomar). No usa el buscador interno del sitio. Primero arma el índice desde las
  páginas de cada principio activo; después lee sólo las fichas cuyo nombre está en
  la base.

```powershell
# Nombres de la base (uno por línea) y archivo de fichas:
uv run --python 3.12 python scripts/medicine-catalog/prvademecum.py --cache data/medicine-catalog/prvademecum --nombres data/medicine-catalog/nombres.txt --salida data/medicine-catalog/monografias.json
# Carga (también recarga las guías corregidas):
pnpm --filter @gestion/api catalogo-medicamentos guias
pnpm --filter @gestion/api catalogo-medicamentos monografias data/medicine-catalog/monografias.json
```

En test y producción, con el archivo subido al VPS:
`sudo bash import-medicine-catalog.sh <preprod|prod> /tmp/monografias.json monografias`.

## Pasar a otro ambiente

Migraciones de esta funcionalidad, en orden. Son aditivas: no modifican datos existentes.

1. `20261105011859_medicine_catalog`
2. `20261105033000_medicine_catalog_pack`
3. `20261105120000_purchase_pack_lots` (agrega columnas nullable o con valor por defecto a
   `PurchaseItem` y `ProductLot`)

SISTEMA-31 agrega `20261105190000_movement_unit_cost`, también aditiva: la columna
nullable `InventoryMovement.unitCostMinor`.

Los exhibidores no viajan en el archivo de carga: se confirman en Compras en cada ambiente.

Son dos pasos: la migración viaja con la publicación y los datos se cargan después. Con
la base vacía el sistema sigue funcionando como antes, así que entre uno y otro no se
rompe nada.

### Local (cada desarrollador)

```powershell
git checkout main; git pull
pnpm install
pnpm --filter @gestion/api exec prisma migrate deploy
pnpm --filter @gestion/api prisma:generate
pnpm --filter @gestion/api build
pnpm --filter @gestion/api catalogo-medicamentos importar <ruta-absoluta>\catalogo.jsonl
```

`prisma:generate` falla con `EPERM` si la API está corriendo: frenarla antes. El
archivo `catalogo.jsonl` viene con el repositorio.

### Test (hoy llamado preprod)

1. Publicar desde `main` limpio. Hace respaldo, pausa la API y aplica la migración:

   ```powershell
   git checkout main; git pull; git status
   & '.\Publicar Preproduccion.cmd'
   ```

2. Subir el archivo y el script al VPS:

   ```powershell
   scp -i "$env:USERPROFILE\.ssh\oracle-gestion.key" data\medicine-catalog\catalogo.jsonl deploy\oracle\import-medicine-catalog.sh ubuntu@163.176.241.51:/tmp/
   ```

3. Cargar y borrar el archivo temporal:

   ```powershell
   ssh -i "$env:USERPROFILE\.ssh\oracle-gestion.key" ubuntu@163.176.241.51 'sed -i "s/\r$//" /tmp/import-medicine-catalog.sh; sudo -n bash /tmp/import-medicine-catalog.sh preprod /tmp/catalogo.jsonl; rm -f /tmp/catalogo.jsonl /tmp/import-medicine-catalog.sh'
   ```

4. Controlar que el `estado` final informe 17.848 productos y probar Nuevo producto.

### Producción

Igual que test, con autorización explícita, fuera del horario de cobros y desde un tag
ya probado en test (`publicar-ambientes`). Usar `Publicar Produccion.cmd` y `prod` en el
paso 3. Nunca aplicar la migración fuera del publicador.

## Volver atrás

La migración solo crea tablas nuevas. Si hay un problema con los precios, `precios
pausar` frena su aplicación y `precios deshacer <idCorrida>` restaura la corrida
(`PRODUCTS.md`). Las tablas no se borran.
