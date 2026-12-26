import { useContext } from "react";
import { Layers, PaintBucket, RectangleHorizontal } from "lucide-react";
import type {
  AvanceDiseno,
  OrigenProductosDiseno,
  PasaSolaDiseno,
  SeccionDiseno,
} from "@gestion/contracts";
import { LIMITES_DISENO } from "@gestion/contracts";

import {
  AreaTexto,
  Campo,
  CampoTexto,
  EditorBoton,
  EditorDestino,
  ElegirColor,
  ElegirIcono,
  ElegirImagen,
  Llave,
  ListaDeElementos,
  OtroColor,
  LlaveBannersDeEjemplo,
  Segmentos,
} from "./catalogo-diseno-piezas";
import { ElegirGrupos } from "./elegir-grupos";
import {
  ENCUADRES,
  esColorPropio,
  FONDOS,
  MUESTRA_BANNER,
  MUESTRA_MOSAICO,
} from "./lib/catalogo-diseno";

/** En el selector de fondo, "Otro color" (el color va al lado). */
const PROPIO = "PROPIO";
import { EditorContexto } from "./lib/editor-diseno-contexto";
import { ProductFilterSelect } from "./product-filter-select";
import { useTextosDelRubro } from "./lib/empresas";

/**
 * Lo que se edita de cada sección del diseño propio (SISTEMA-139): lo común
 * (título, fondo, espacio, ancho, grupos) y lo de cada tipo.
 */
export function EditorSeccion({
  seccion,
  onCambiar,
}: {
  seccion: SeccionDiseno;
  onCambiar: (seccion: SeccionDiseno) => void;
}) {
  const { grupos } = useContext(EditorContexto);
  const cambiar = (cambio: Partial<SeccionDiseno>) =>
    onCambiar({ ...seccion, ...cambio } as SeccionDiseno);
  const sinTitulo = seccion.tipo === "ESPACIO";
  return (
    <div className="flex flex-col gap-4">
      {!sinTitulo ? (
        <div className="grid gap-3">
          <CampoTexto
            etiqueta="Título"
            explica="El texto grande arriba de la sección (o de la tarjeta, acceso o ventanita). Si lo dejás vacío, no se muestra."
            ayuda="Vacío, la sección va sin título."
            valor={seccion.titulo}
            max={LIMITES_DISENO.titulo}
            onCambiar={(titulo) => cambiar({ titulo })}
          />
          <CampoTexto
            etiqueta="Subtítulo"
            explica="Una línea más chica debajo del título, para explicar o invitar (por ejemplo: “Precios especiales hasta el domingo”)."
            valor={seccion.subtitulo}
            max={LIMITES_DISENO.subtitulo}
            onCambiar={(subtitulo) => cambiar({ subtitulo })}
          />
        </div>
      ) : null}

      <Cuerpo seccion={seccion} onCambiar={onCambiar} />

      <details className="group rounded-xl ring-1 ring-slate-200">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-medium text-slate-700">
          <PaintBucket size={15} aria-hidden className="text-teal-600" />
          Fondo, espacio y quién la ve
          <span className="ml-auto text-xs text-slate-400 group-open:hidden">
            Mostrar
          </span>
        </summary>
        <div className="flex flex-col gap-3 border-t border-slate-100 p-3">
          <Campo etiqueta="Fondo">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <ProductFilterSelect
                  compact
                  flotante
                  label="Fondo"
                  value={esColorPropio(seccion.fondo) ? PROPIO : seccion.fondo}
                  icon={<PaintBucket size={16} aria-hidden />}
                  options={[...FONDOS, { value: PROPIO, label: "Otro color" }]}
                  onChange={(fondo) =>
                    cambiar({
                      fondo:
                        fondo === PROPIO
                          ? esColorPropio(seccion.fondo)
                            ? seccion.fondo
                            : "#0f766e"
                          : (fondo as SeccionDiseno["fondo"]),
                    })
                  }
                />
              </div>
              {/* Cualquier color (SISTEMA-140): con "Otro color", al lado. */}
              {esColorPropio(seccion.fondo) ? (
                <OtroColor
                  valor={seccion.fondo}
                  onCambiar={(fondo) => cambiar({ fondo })}
                  etiqueta="Color del fondo"
                  className="h-10 w-12 rounded-lg"
                />
              ) : null}
            </div>
          </Campo>
          <ElegirImagen
            etiqueta="Imagen de fondo"
            explica="Una foto o dibujo propio detrás de toda la sección. Se recorta para llenar el ancho, así que dejá lo importante en el centro. El color de arriba se ve mientras carga y decide el color de los títulos: con un fondo oscuro van en blanco."
            ayuda="Opcional. Sin imagen, se ve el color."
            imagen={seccion.fondoImagen ?? null}
            proporcion="aspect-[3/1]"
            onCambiar={(fondoImagen) => cambiar({ fondoImagen })}
          />
          {seccion.tipo !== "ESPACIO" ? (
            <Segmentos
              etiqueta="Espacio arriba y abajo"
              explica="Cuánto aire deja la sección arriba y abajo, para separarla de las demás."
              valor={seccion.espacio}
              opciones={[
                { value: "COMPACTO", label: "Poco" },
                { value: "NORMAL", label: "Normal" },
                { value: "AMPLIO", label: "Mucho" },
              ]}
              onCambiar={(espacio) => cambiar({ espacio })}
            />
          ) : null}
          {seccion.tipo !== "ESPACIO" && seccion.tipo !== "CATALOGO" ? (
            <Segmentos
              etiqueta="Ancho"
              explica="“Como el resto”: el contenido usa el ancho elegido en Estilo. “De lado a lado”: ocupa toda la pantalla (queda bien en carruseles y banners)."
              valor={seccion.ancho}
              opciones={[
                { value: "CONTENIDO", label: "Como el resto" },
                { value: "COMPLETO", label: "De lado a lado" },
              ]}
              onCambiar={(ancho) => cambiar({ ancho })}
            />
          ) : null}
          {grupos.length ? (
            <ElegirGrupos
              grupos={grupos}
              elegidos={seccion.grupos}
              onCambiar={(elegidos) => cambiar({ grupos: elegidos })}
              etiqueta="Qué clientes la ven"
            />
          ) : null}
        </div>
      </details>
    </div>
  );
}

function Cuerpo({
  seccion,
  onCambiar,
}: {
  seccion: SeccionDiseno;
  onCambiar: (seccion: SeccionDiseno) => void;
}) {
  const t = useTextosDelRubro();
  const { bannersDeEjemplo } = useContext(EditorContexto);
  switch (seccion.tipo) {
    case "CARRUSEL":
      return (
        <>
          <p className="rounded-xl bg-marca-970 px-3 py-2 text-xs text-slate-600">
            Muestra los banners de la pestaña Vitrina. Ahí los cargás, los
            ordenás y elegís a dónde lleva cada uno.
          </p>
          {bannersDeEjemplo ? (
            <LlaveBannersDeEjemplo
              valor={bannersDeEjemplo.valor}
              onCambiar={bannersDeEjemplo.cambiar}
            />
          ) : null}
          <Segmentos
            etiqueta="Alto"
            explica="Qué tan alto se ve. En el carrusel, la forma de los banners (más bajo = más apaisado); en un espacio, cuánto aire deja."
            valor={seccion.alto}
            opciones={[
              { value: "BAJO", label: "Bajo (4 a 1)" },
              { value: "MEDIO", label: "Medio (3 a 1)" },
              { value: "ALTO", label: "Alto (12 a 5)" },
            ]}
            onCambiar={(alto) => onCambiar({ ...seccion, alto })}
          />
        </>
      );
    case "ACCESOS":
      return (
        <>
          <Segmentos
            etiqueta="Cómo se ven"
            explica="La forma de los accesos: en tarjetas con borde, simples (ícono y texto sueltos) o con el ícono en un círculo de color."
            valor={seccion.estilo}
            opciones={[
              { value: "TARJETA", label: "Tarjetas" },
              { value: "SIMPLE", label: "Simples" },
              { value: "CIRCULO", label: "En círculo" },
            ]}
            onCambiar={(estilo) => onCambiar({ ...seccion, estilo })}
          />
          <Llave
            etiqueta="Íconos rellenos"
            explica="Los íconos de la lista se ven rellenos, más grandes y llamativos, en vez de en línea fina. No cambia los que subas vos."
            valor={seccion.macizos ?? false}
            onCambiar={(macizos) => onCambiar({ ...seccion, macizos })}
          />
          <ListaDeElementos
            elementos={seccion.items}
            max={LIMITES_DISENO.accesos}
            nombre="acceso"
            nuevo={() => ({
              icono: "estrella" as const,
              titulo: "",
              texto: "",
              destino: null,
            })}
            onCambiar={(items) => onCambiar({ ...seccion, items })}
          >
            {(item, cambiar) => (
              <>
                <ElegirIcono
                  valor={item.icono}
                  // Elegir uno de la lista saca el propio.
                  onCambiar={(icono) => cambiar({ icono, imagenIcono: null })}
                  imagen={item.imagenIcono ?? null}
                  onImagen={(imagenIcono) => cambiar({ imagenIcono })}
                />
                <CampoTexto
                  etiqueta="Título"
                  explica="El texto grande arriba de la sección (o de la tarjeta, acceso o ventanita). Si lo dejás vacío, no se muestra."
                  valor={item.titulo}
                  max={LIMITES_DISENO.textoCorto}
                  placeholder="Envíos a domicilio"
                  onCambiar={(titulo) => cambiar({ titulo })}
                />
                <CampoTexto
                  etiqueta="Texto chico"
                  explica="Una línea corta debajo del título del acceso, por ejemplo “En el día” o “Sin costo”."
                  valor={item.texto}
                  max={LIMITES_DISENO.textoCorto}
                  placeholder="En el día"
                  onCambiar={(texto) => cambiar({ texto })}
                />
                <EditorDestino
                  destino={item.destino}
                  onCambiar={(destino) => cambiar({ destino })}
                />
              </>
            )}
          </ListaDeElementos>
        </>
      );
    case "MOSAICO":
      return (
        <>
          <Columnas
            valor={seccion.columnas}
            onCambiar={(columnas) => onCambiar({ ...seccion, columnas })}
          />
          <Segmentos
            etiqueta="Forma"
            explica="La forma de las tarjetas o de los títulos, según dónde estés. Probá y mirá el cambio en la vista previa."
            valor={seccion.forma}
            opciones={[
              { value: "CUADRADO", label: "Cuadrada" },
              { value: "APAISADO", label: "Apaisada" },
              { value: "VERTICAL", label: "Vertical" },
              { value: "CIRCULO", label: "Círculo" },
              { value: "PANORAMICO", label: "Panorámica" },
              { value: "BOTON", label: "Botón" },
            ]}
            onCambiar={(forma) => onCambiar({ ...seccion, forma })}
          />
          {seccion.forma !== "CIRCULO" && seccion.forma !== "BOTON" ? (
            <Segmentos
              etiqueta="Dónde va el título"
              explica="Dónde se escribe el título sobre la tarjeta: arriba, al centro o abajo (sobre una foto se agrega una sombra para que se lea), o en una banda del color de la tarjeta, encima de la foto."
              valor={seccion.textoEn}
              opciones={[
                { value: "ARRIBA", label: "Arriba" },
                { value: "CENTRO", label: "Al centro" },
                { value: "ABAJO", label: "Abajo" },
                { value: "BANDA", label: "En una banda" },
              ]}
              onCambiar={(textoEn) => onCambiar({ ...seccion, textoEn })}
            />
          ) : null}
          <ListaDeElementos
            elementos={seccion.items}
            max={LIMITES_DISENO.mosaico}
            nombre="tarjeta"
            nuevo={() => ({
              titulo: "",
              imagen: null,
              color: "MARCA_CLARO" as const,
              destino: null,
            })}
            onCambiar={(items) => onCambiar({ ...seccion, items })}
          >
            {(item, cambiar) => (
              <>
                <CampoTexto
                  etiqueta="Título"
                  explica="El texto grande arriba de la sección (o de la tarjeta, acceso o ventanita). Si lo dejás vacío, no se muestra."
                  valor={item.titulo}
                  max={LIMITES_DISENO.textoCorto}
                  placeholder="Dermocosmética"
                  onCambiar={(titulo) => cambiar({ titulo })}
                />
                {seccion.forma === "BOTON" ? null : (
                  <>
                    <ElegirImagen
                      etiqueta="Imagen"
                      explica={`La foto que se muestra, con la forma de la tarjeta: así como la ves acá se ve en el catálogo. Para que no se recorte nada, usá una de ${MUESTRA_MOSAICO[seccion.forma].medida} píxeles (o con esa forma).`}
                      ayuda="Opcional. Sin imagen, se ve el color."
                      imagen={item.imagen}
                      proporcion={MUESTRA_MOSAICO[seccion.forma].proporcion}
                      ajuste={
                        ENCUADRES.find(
                          (e) => e.value === (item.encuadre ?? "CENTRO"),
                        )?.clase
                      }
                      onCambiar={(imagen) => cambiar({ imagen })}
                    />
                    {item.imagen ? (
                      <Segmentos
                        etiqueta="Encuadre"
                        explica="Si la foto no tiene la forma de la tarjeta, se recorta. Elegí qué parte se ve: arriba, el centro o abajo. “Entera” no recorta nada: lo que sobra se completa con la misma foto desenfocada. Si la imagen trae un marco liso alrededor, se le saca al subirla."
                        valor={item.encuadre ?? "CENTRO"}
                        opciones={ENCUADRES}
                        onCambiar={(encuadre) => cambiar({ encuadre })}
                      />
                    ) : null}
                  </>
                )}
                <ElegirColor
                  valor={item.color}
                  onCambiar={(color) => cambiar({ color })}
                />
                <EditorDestino
                  destino={item.destino}
                  onCambiar={(destino) => cambiar({ destino })}
                />
              </>
            )}
          </ListaDeElementos>
        </>
      );
    case "MARCAS":
      return (
        <>
          <Segmentos
            etiqueta="Cómo se muestran"
            explica="En fila que se desliza: una sola fila con flechas, ocupa poco lugar. En grilla: todos a la vista, en varias filas."
            valor={seccion.modo}
            opciones={[
              { value: "CARRUSEL", label: "En fila que se desliza" },
              { value: "GRILLA", label: "En grilla" },
            ]}
            onCambiar={(modo) => onCambiar({ ...seccion, modo })}
          />
          {seccion.modo === "CARRUSEL" ? (
            <Segmentos
              etiqueta="Se pasa sola"
              explica="Las marcas pasan solas en una cinta sin fin, como la franja de avisos (también si entran todas en la pantalla). Se frena mientras el cliente tiene el mouse encima."
              valor={seccion.pasaSola}
              opciones={[
                { value: "NO", label: "No" },
                { value: "LENTO", label: "Lento" },
                { value: "NORMAL", label: "Normal" },
                { value: "RAPIDO", label: "Rápido" },
              ]}
              onCambiar={(pasaSola) => onCambiar({ ...seccion, pasaSola })}
            />
          ) : null}
          <Llave
            etiqueta="Cada logo en su recuadro"
            explica="Prendido, cada marca va en una tarjeta con borde. Apagado, los logos van sueltos sobre el fondo."
            valor={seccion.borde ?? true}
            onCambiar={(borde) => onCambiar({ ...seccion, borde })}
          />
          <ListaDeElementos
            elementos={seccion.items}
            max={LIMITES_DISENO.marcas}
            nombre="marca"
            nuevo={() => ({ nombre: "", imagen: null, destino: null })}
            onCambiar={(items) => onCambiar({ ...seccion, items })}
          >
            {(item, cambiar) => (
              <>
                <CampoTexto
                  etiqueta="Nombre"
                  explica="El nombre de la marca o del banner. Si no hay imagen se muestra este texto; si hay, lo leen quienes no pueden ver imágenes."
                  valor={item.nombre}
                  max={LIMITES_DISENO.textoCorto}
                  placeholder="La Roche-Posay"
                  onCambiar={(nombre) => cambiar({ nombre })}
                />
                <ElegirImagen
                  etiqueta="Logo"
                  explica="El logo de la marca. Queda mejor un PNG con fondo transparente."
                  ayuda="PNG con fondo transparente queda mejor."
                  imagen={item.imagen}
                  proporcion="aspect-[2/1]"
                  onCambiar={(imagen) => cambiar({ imagen })}
                />
                <EditorDestino
                  destino={item.destino}
                  onCambiar={(destino) => cambiar({ destino })}
                />
              </>
            )}
          </ListaDeElementos>
        </>
      );
    case "BANNERS": {
      const enFila = seccion.modo === "CARRUSEL";
      return (
        <>
          <Segmentos
            etiqueta="Cómo se muestran"
            explica="En grilla: todos a la vista. En fila que se desliza: una sola fila con flechas, para mostrar muchos (por ejemplo, tus medios de pago) en poco lugar."
            valor={seccion.modo ?? "GRILLA"}
            opciones={[
              { value: "GRILLA", label: "En grilla" },
              { value: "CARRUSEL", label: "En fila que se desliza" },
            ]}
            onCambiar={(modo) => onCambiar({ ...seccion, modo })}
          />
          {enFila ? (
            <PasaSola
              valor={seccion.pasaSola ?? "NO"}
              avance={seccion.avance}
              onCambiar={(cambio) => onCambiar({ ...seccion, ...cambio })}
            />
          ) : null}
          {enFila ? (
            <Segmentos
              etiqueta="En el celular se pasa sola"
              explica="En el celular no entran todos: la fila avanza de a uno y vuelve a empezar. El cliente la puede mover con el dedo o frenarla con el botón de pausa. Elegí «No» para dejarla quieta."
              valor={
                seccion.pasaSolaCelular ??
                (!seccion.pasaSola || seccion.pasaSola === "NO"
                  ? "NORMAL"
                  : seccion.pasaSola)
              }
              opciones={[
                { value: "NO", label: "No" },
                { value: "LENTO", label: "6 seg" },
                { value: "NORMAL", label: "4 seg" },
                { value: "RAPIDO", label: "2,5 seg" },
              ]}
              onCambiar={(pasaSolaCelular) =>
                onCambiar({ ...seccion, pasaSolaCelular })
              }
            />
          ) : null}
          <Columnas
            valor={seccion.columnas}
            onCambiar={(columnas) => onCambiar({ ...seccion, columnas })}
          />
          <Campo
            etiqueta="Forma"
            explica="La forma de cada banner. Hacé las imágenes con la medida que se indica para que no se recorten."
          >
            <ProductFilterSelect
              compact
              flotante
              label="Forma de los banners"
              value={seccion.proporcion}
              icon={<RectangleHorizontal size={16} aria-hidden />}
              options={FORMAS_BANNER.map(({ value, label }) => ({
                value,
                label: `${label} · ${MUESTRA_BANNER[value].medida}`,
              }))}
              onChange={(valor) =>
                onCambiar({
                  ...seccion,
                  proporcion: valor as typeof seccion.proporcion,
                })
              }
            />
          </Campo>
          {enFila ? null : (
            <>
              <Segmentos
                etiqueta="Separación"
                explica="Con aire entre uno y otro, o pegados como si fueran una sola franja."
                valor={seccion.separacion ?? "NORMAL"}
                opciones={[
                  { value: "NORMAL", label: "Separados" },
                  { value: "PEGADOS", label: "Pegados" },
                ]}
                onCambiar={(separacion) =>
                  onCambiar({ ...seccion, separacion })
                }
              />
              <EditorBoton
                etiqueta="Botón al centro"
                explica="Un botón encima de los banners, al centro de todos. Queda bien con dos banners pegados."
                boton={seccion.boton}
                onCambiar={(boton) => onCambiar({ ...seccion, boton })}
              />
            </>
          )}
          <Llave
            etiqueta="Con borde"
            explica="Una línea fina alrededor de cada banner. Sirve para los de fondo blanco, como los de medios de pago."
            valor={seccion.borde ?? false}
            onCambiar={(borde) => onCambiar({ ...seccion, borde })}
          />
          <ListaDeElementos
            elementos={seccion.items}
            max={LIMITES_DISENO.banners}
            nombre="banner"
            nuevo={() => ({ imagen: "", titulo: "", destino: null })}
            onCambiar={(items) => onCambiar({ ...seccion, items })}
          >
            {(item, cambiar) => (
              <>
                <ElegirImagen
                  etiqueta="Imagen"
                  explica={`La foto que se muestra, con la forma del banner. Para que no se recorte, usá una de ${MUESTRA_BANNER[seccion.proporcion].medida} píxeles.`}
                  ayuda="Opcional. Sin imagen, se ve el título sobre un color."
                  imagen={item.imagen || null}
                  proporcion={MUESTRA_BANNER[seccion.proporcion].proporcion}
                  onCambiar={(imagen) => cambiar({ imagen: imagen ?? "" })}
                />
                <CampoTexto
                  etiqueta="Título"
                  explica="Sin imagen, es lo que se lee en el banner. Con imagen, lo leen quienes no pueden verla."
                  valor={item.titulo}
                  max={LIMITES_DISENO.titulo}
                  placeholder="2x1 en protectores solares"
                  onCambiar={(titulo) => cambiar({ titulo })}
                />
                {item.imagen ? null : (
                  <>
                    <CampoTexto
                      etiqueta="Detalle"
                      explica="Una línea más chica debajo del título."
                      valor={item.detalle ?? ""}
                      max={LIMITES_DISENO.titulo}
                      placeholder="Hasta el domingo"
                      onCambiar={(detalle) => cambiar({ detalle })}
                    />
                    <ElegirColor
                      valor={item.color ?? "MARCA"}
                      onCambiar={(color) => cambiar({ color })}
                    />
                  </>
                )}
                <AreaTexto
                  etiqueta="Bases y condiciones"
                  explica="Agrega “Ver legal” en el banner, que abre este texto. Usalo para las promos de bancos o con fecha."
                  ayuda="Opcional."
                  valor={item.legal ?? ""}
                  max={LIMITES_DISENO.texto}
                  onCambiar={(legal) => cambiar({ legal })}
                />
                <EditorDestino
                  destino={item.destino}
                  onCambiar={(destino) => cambiar({ destino })}
                />
              </>
            )}
          </ListaDeElementos>
        </>
      );
    }
    case "PRODUCTOS":
      return (
        <>
          <EditorOrigen
            origen={seccion.origen}
            onCambiar={(origen) => onCambiar({ ...seccion, origen })}
          />
          <Segmentos
            etiqueta="Cuántos productos"
            explica="Cuántos productos muestra como máximo la sección."
            valor={seccion.cantidad}
            opciones={[4, 6, 8, 12, 16, 24].map((n) => ({
              value: n,
              label: String(n),
            }))}
            onCambiar={(cantidad) => onCambiar({ ...seccion, cantidad })}
          />
          <Segmentos
            etiqueta="Cómo se muestran"
            explica="En fila que se desliza: una sola fila con flechas, ocupa poco lugar. En grilla: todos a la vista, en varias filas."
            valor={seccion.modo}
            opciones={[
              { value: "CARRUSEL", label: "En fila que se desliza" },
              { value: "GRILLA", label: "En grilla" },
            ]}
            onCambiar={(modo) => onCambiar({ ...seccion, modo })}
          />
          {seccion.modo === "CARRUSEL" ? (
            <PasaSola
              valor={seccion.pasaSola}
              avance={seccion.avance}
              onCambiar={(cambio) => onCambiar({ ...seccion, ...cambio })}
            />
          ) : null}
          <Llave
            etiqueta="Botón “Ver todos”"
            explica="Agrega un enlace “Ver todos” al lado del título que lleva al catálogo con esos mismos productos."
            ayuda="Lleva al catálogo con esos productos."
            valor={seccion.verTodos}
            onCambiar={(verTodos) => onCambiar({ ...seccion, verTodos })}
          />
          {seccion.modo === "CARRUSEL" ? (
            <Llave
              etiqueta="Puntitos abajo"
              explica="Unos puntitos debajo de la fila que muestran cuántas pantallas hay y en cuál se está."
              valor={seccion.puntos ?? false}
              onCambiar={(puntos) => onCambiar({ ...seccion, puntos })}
            />
          ) : null}
          <CampoTexto
            etiqueta="Cartelito en cada producto"
            explica="Un texto corto sobre la foto de cada producto de esta sección, por ejemplo “Exclusivo online”."
            ayuda="Vacío, sin cartelito."
            valor={seccion.etiqueta ?? ""}
            max={30}
            placeholder="Exclusivo online"
            onCambiar={(etiqueta) => onCambiar({ ...seccion, etiqueta })}
          />
          <Llave
            etiqueta="Banner al costado"
            explica="Un banner vertical al lado de los productos (en la compu; en el celular no se ve, para dejar lugar a los productos)."
            valor={Boolean(seccion.banner)}
            onCambiar={(con) =>
              onCambiar({
                ...seccion,
                banner: con
                  ? {
                      imagen: null,
                      titulo: seccion.titulo,
                      destino: null,
                      lado: "IZQUIERDA",
                    }
                  : null,
              })
            }
          />
          {seccion.banner ? (
            <BannerAlCostado
              banner={seccion.banner}
              onCambiar={(banner) => onCambiar({ ...seccion, banner })}
            />
          ) : null}
        </>
      );
    case "IMAGEN_TEXTO":
      return (
        <>
          <ElegirImagen
            etiqueta="Imagen"
            explica="La foto que se muestra. Se recorta para llenar el espacio, así que dejá lo importante en el centro."
            imagen={seccion.imagen}
            proporcion="aspect-[4/3]"
            onCambiar={(imagen) => onCambiar({ ...seccion, imagen })}
          />
          <Segmentos
            etiqueta="La imagen va"
            explica="De qué lado de la pantalla va la foto; el texto va del otro lado. En el celular, la foto va arriba."
            valor={seccion.lado}
            opciones={[
              { value: "IZQUIERDA", label: "A la izquierda" },
              { value: "DERECHA", label: "A la derecha" },
            ]}
            onCambiar={(lado) => onCambiar({ ...seccion, lado })}
          />
          <AreaTexto
            etiqueta="Texto"
            explica="El texto que se lee. Dejá un renglón en blanco entre párrafos para separarlos."
            ayuda="Dejá un renglón en blanco para separar párrafos."
            valor={seccion.texto}
            max={LIMITES_DISENO.texto}
            onCambiar={(texto) => onCambiar({ ...seccion, texto })}
          />
          <EditorBoton
            explica="Agrega un botón debajo del texto que lleva a donde elijas."
            boton={seccion.boton}
            onCambiar={(boton) => onCambiar({ ...seccion, boton })}
          />
        </>
      );
    case "TEXTO":
      return (
        <>
          <AreaTexto
            etiqueta="Texto"
            explica="El texto que se lee. Dejá un renglón en blanco entre párrafos para separarlos."
            ayuda="Dejá un renglón en blanco para separar párrafos."
            valor={seccion.texto}
            max={LIMITES_DISENO.texto}
            filas={6}
            onCambiar={(texto) => onCambiar({ ...seccion, texto })}
          />
          <Segmentos
            etiqueta="Alineación"
            explica="Si el texto va pegado a la izquierda o centrado."
            valor={seccion.alineacion}
            opciones={[
              { value: "IZQUIERDA", label: "A la izquierda" },
              { value: "CENTRO", label: "Centrado" },
            ]}
            onCambiar={(alineacion) => onCambiar({ ...seccion, alineacion })}
          />
        </>
      );
    case "CATALOGO":
      return (
        <>
          <p className="rounded-xl bg-marca-970 px-3 py-2 text-xs text-slate-600">
            La grilla de siempre, con el buscador y la paginación. Sin esta
            sección, el catálogo completo queda en su propia página (“Catálogo”
            en el menú).
          </p>
          <Llave
            etiqueta="Columna de filtros"
            explica={t(
              "La columna de la izquierda con ofertas, categorías y laboratorios para filtrar (sólo en la compu; en el celular hay un botón de filtros).",
            )}
            ayuda={t(
              "Categorías, laboratorios y ofertas a la izquierda (en la compu).",
            )}
            valor={seccion.filtros}
            onCambiar={(filtros) => onCambiar({ ...seccion, filtros })}
          />
          <Llave
            etiqueta="Ofertas destacadas"
            explica="La columna de la derecha con las ofertas para agregar rápido (sólo en pantallas grandes)."
            ayuda="La columna de ofertas a la derecha (en pantallas grandes)."
            valor={seccion.destacadas}
            onCambiar={(destacadas) => onCambiar({ ...seccion, destacadas })}
          />
        </>
      );
    case "ESPACIO":
      return (
        <>
          <Segmentos
            etiqueta="Alto"
            explica="Qué tan alto se ve. En el carrusel, la forma de los banners (más bajo = más apaisado); en un espacio, cuánto aire deja."
            valor={seccion.alto}
            opciones={[
              { value: "CHICO", label: "Chico" },
              { value: "MEDIO", label: "Medio" },
              { value: "GRANDE", label: "Grande" },
            ]}
            onCambiar={(alto) => onCambiar({ ...seccion, alto })}
          />
          <Llave
            etiqueta="Con una línea"
            explica="Dibuja una línea fina en el medio del espacio, para separar."
            valor={seccion.linea}
            onCambiar={(linea) => onCambiar({ ...seccion, linea })}
          />
        </>
      );
  }
}

const FORMAS_BANNER = [
  { value: "FRANJA", label: "Franja" },
  { value: "ANCHA", label: "Ancha" },
  { value: "APAISADA", label: "Apaisada" },
  { value: "TARJETA", label: "Tarjeta" },
  { value: "CUADRADA", label: "Cuadrada" },
  { value: "VERTICAL", label: "Vertical" },
] as const;

function PasaSola({
  valor,
  avance = "UNO",
  onCambiar,
}: {
  valor: PasaSolaDiseno;
  avance?: AvanceDiseno;
  onCambiar: (cambio: {
    pasaSola: PasaSolaDiseno;
    avance: AvanceDiseno;
  }) => void;
}) {
  const juntos = avance === "PANTALLA";
  return (
    <>
      <Segmentos
        etiqueta="Se pasa sola"
        explica="La fila avanza sola y al terminar vuelve a empezar. Se frena mientras el cliente tiene el mouse encima o la toca."
        valor={valor === "NO" ? "NO" : avance}
        opciones={[
          { value: "NO", label: "No" },
          { value: "UNO", label: "De a uno" },
          { value: "PANTALLA", label: "Todos juntos" },
        ]}
        onCambiar={(como) =>
          onCambiar(
            como === "NO"
              ? { pasaSola: "NO", avance }
              : { pasaSola: valor === "NO" ? "LENTO" : valor, avance: como },
          )
        }
      />
      {valor === "NO" ? null : (
        <Segmentos
          etiqueta="Cada cuánto pasa"
          explica="El tiempo que la fila se queda quieta antes de avanzar."
          valor={valor}
          opciones={[
            { value: "LENTO", label: juntos ? "10 seg" : "6 seg" },
            { value: "NORMAL", label: juntos ? "7 seg" : "4 seg" },
            { value: "RAPIDO", label: juntos ? "5 seg" : "2,5 seg" },
          ]}
          onCambiar={(pasaSola) => onCambiar({ pasaSola, avance })}
        />
      )}
    </>
  );
}

type BannerLateral = NonNullable<
  Extract<SeccionDiseno, { tipo: "PRODUCTOS" }>["banner"]
>;

function BannerAlCostado({
  banner,
  onCambiar,
}: {
  banner: BannerLateral;
  onCambiar: (banner: BannerLateral) => void;
}) {
  const cambiar = (cambio: Partial<BannerLateral>) =>
    onCambiar({ ...banner, ...cambio });
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-slate-50/70 p-3 ring-1 ring-slate-200">
      <Segmentos
        etiqueta="El banner va"
        explica="De qué lado de los productos."
        valor={banner.lado}
        opciones={[
          { value: "IZQUIERDA", label: "A la izquierda" },
          { value: "DERECHA", label: "A la derecha" },
        ]}
        onCambiar={(lado) => cambiar({ lado })}
      />
      <ElegirImagen
        etiqueta="Imagen"
        explica="Una foto vertical: 600 × 1000 píxeles queda bien. Se recorta para tener el alto de los productos."
        ayuda="Opcional. Sin imagen, el título va sobre tus colores."
        imagen={banner.imagen}
        proporcion="aspect-[3/5]"
        onCambiar={(imagen) => cambiar({ imagen })}
      />
      <CampoTexto
        etiqueta="Título"
        explica="Sin imagen, es lo que se lee en el banner. Con imagen, lo leen quienes no pueden verla."
        valor={banner.titulo}
        max={LIMITES_DISENO.titulo}
        placeholder="Aprovechá las ofertas"
        onCambiar={(titulo) => cambiar({ titulo })}
      />
      <EditorDestino
        destino={banner.destino}
        onCambiar={(destino) => cambiar({ destino })}
      />
    </div>
  );
}

function Columnas({
  valor,
  onCambiar,
}: {
  valor: number;
  onCambiar: (columnas: number) => void;
}) {
  return (
    <Segmentos
      etiqueta="Por fila (en la compu)"
      explica="Cuántos entran por fila en una computadora. En el celular se acomodan solos a 1, 2 o 3."
      valor={valor}
      opciones={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))}
      onCambiar={onCambiar}
    />
  );
}

type TipoOrigen =
  "ALL_OFFERS" | "OFFER" | "CATEGORY" | "LABORATORY" | "PRODUCT" | "SEARCH";

const ORIGENES: { value: TipoOrigen; label: string }[] = [
  { value: "ALL_OFFERS", label: "Todas las ofertas" },
  { value: "OFFER", label: "Algunas ofertas" },
  { value: "CATEGORY", label: "Categorías" },
  { value: "LABORATORY", label: "Laboratorios" },
  { value: "PRODUCT", label: "Productos elegidos" },
  { value: "SEARCH", label: "Una búsqueda" },
];

/** De dónde salen los productos de la sección. */
function EditorOrigen({
  origen,
  onCambiar,
}: {
  origen: OrigenProductosDiseno;
  onCambiar: (origen: OrigenProductosDiseno) => void;
}) {
  const t = useTextosDelRubro();
  return (
    <div className="flex flex-col gap-2">
      <Campo
        etiqueta="Qué productos muestra"
        ayuda={
          origen.tipo === "ALL_OFFERS"
            ? "Si no hay ofertas vigentes, muestra tus productos con el título «Nuestros productos»."
            : undefined
        }
      >
        <ProductFilterSelect
          compact
          flotante
          label="Qué productos muestra"
          value={origen.tipo}
          icon={<Layers size={16} aria-hidden />}
          options={ORIGENES.map((opcion) => ({
            ...opcion,
            label: t(opcion.label),
          }))}
          onChange={(valor) => {
            const tipo = valor as TipoOrigen;
            onCambiar(
              tipo === "ALL_OFFERS"
                ? { tipo }
                : tipo === "SEARCH"
                  ? { tipo, texto: "" }
                  : { tipo, valores: [] },
            );
          }}
        />
      </Campo>
      {origen.tipo !== "ALL_OFFERS" ? (
        // Mismos selectores que "a dónde lleva".
        <EditorDestino
          etiqueta="Elegí cuáles"
          explica="Marcá cuáles: la sección muestra sólo esos productos. Si se terminan o no tienen stock, la sección se oculta sola."
          destino={origen}
          onCambiar={(destino) => {
            if (
              destino &&
              (destino.tipo === "OFFER" ||
                destino.tipo === "CATEGORY" ||
                destino.tipo === "LABORATORY" ||
                destino.tipo === "PRODUCT" ||
                destino.tipo === "SEARCH" ||
                destino.tipo === "ALL_OFFERS")
            )
              onCambiar(destino);
          }}
          soloValores
        />
      ) : null}
    </div>
  );
}
