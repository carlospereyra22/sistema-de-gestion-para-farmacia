import type {
  AvisosDiseno,
  SeparacionCinta,
  DisenoCatalogo,
  EncabezadoDiseno,
  EnlaceDiseno,
  PieDiseno,
  TarjetaProductoDiseno,
} from "@gestion/contracts";
import { LIMITES_DISENO } from "@gestion/contracts";

import { SEPARACIONES_AVISO } from "./lib/catalogo-banners";

import {
  AreaTexto,
  CampoTexto,
  EditorBoton,
  EditorDestino,
  ElegirColorMenu,
  ElegirImagen,
  Grupo,
  ListaDeElementos,
  Llave,
  Segmentos,
} from "./catalogo-diseno-piezas";
import {
  franjaEnLaBarra,
  BARRA_INICIAL,
  ENTRADA_INICIAL,
  esDeLaRed,
  esMail,
  PIE_INICIAL,
  REDES,
  REDES_INICIAL,
  TARJETA_INICIAL,
} from "./lib/catalogo-diseno";

/**
 * Lo que rodea a la página en el editor del diseño (SISTEMA-189): la barra de
 * arriba, el logo y el buscador, la tarjeta de producto, las redes, el pie, la
 * ventana de entrada y el botón para volver arriba. Los diseños de antes no
 * tienen estas partes: se editan desde su valor apagado.
 */

/** La parte de la pestaña "Pie y más" que se toca (se remarca en la vista). */
export type PartePie = "pie" | "entrada";

/** Enlaces de un submenú o de una columna del pie. */
export function ListaDeEnlaces({
  enlaces,
  max,
  nombre = "enlace",
  onCambiar,
}: {
  enlaces: EnlaceDiseno[];
  max: number;
  nombre?: string;
  onCambiar: (enlaces: EnlaceDiseno[]) => void;
}) {
  return (
    <ListaDeElementos
      elementos={enlaces}
      max={max}
      nombre={nombre}
      nuevo={() => ({ texto: "", destino: null })}
      onCambiar={onCambiar}
    >
      {(enlace, cambiar) => (
        <>
          <CampoTexto
            etiqueta="Texto"
            explica="Lo que se lee en el enlace."
            valor={enlace.texto}
            max={LIMITES_DISENO.textoCorto}
            placeholder="Preguntas frecuentes"
            onCambiar={(texto) => cambiar({ texto })}
          />
          <EditorDestino
            destino={enlace.destino}
            onCambiar={(destino) => cambiar({ destino })}
          />
        </>
      )}
    </ListaDeElementos>
  );
}

// --- Estilo -----------------------------------------------------------------------

/** La tarjeta de producto de todo el catálogo. */
export function GrupoTarjeta({
  tarjeta = TARJETA_INICIAL,
  onCambiar,
}: {
  tarjeta?: TarjetaProductoDiseno;
  onCambiar: (tarjeta: TarjetaProductoDiseno) => void;
}) {
  const cambiar = (cambio: Partial<TarjetaProductoDiseno>) =>
    onCambiar({ ...tarjeta, ...cambio });
  return (
    <Grupo
      titulo="Tarjeta de producto"
      explica="Cómo se ve cada producto en todo el catálogo: el inicio, las búsquedas y las ofertas."
    >
      <Segmentos
        etiqueta="Texto de la tarjeta"
        explica="Si el nombre y el precio van a la izquierda o centrados."
        valor={tarjeta.alineacion}
        opciones={[
          { value: "IZQUIERDA", label: "A la izquierda" },
          { value: "CENTRO", label: "Centrado" },
        ]}
        onCambiar={(alineacion) => cambiar({ alineacion })}
      />
      <Segmentos
        etiqueta="Para comprar"
        explica="Un botón “Agregar” (después se elige cuántos), o un campo con la cantidad y el botón al lado."
        valor={tarjeta.comprar}
        opciones={[
          { value: "AGREGAR", label: "Un botón" },
          { value: "CANTIDAD", label: "Cantidad y botón" },
        ]}
        onCambiar={(comprar) => cambiar({ comprar })}
      />
      <CampoTexto
        etiqueta="Texto del botón"
        explica="Lo que dice el botón de cada producto."
        ayuda={`Vacío, dice “${tarjeta.comprar === "CANTIDAD" ? "Comprar" : "Agregar"}”.`}
        valor={tarjeta.textoBoton}
        max={20}
        placeholder={tarjeta.comprar === "CANTIDAD" ? "Comprar" : "Agregar"}
        onCambiar={(textoBoton) => cambiar({ textoBoton })}
      />
      <Segmentos
        etiqueta="Etiqueta del descuento"
        explica="Cómo se ve el descuento sobre la foto: chica y suave, o grande y de color pleno."
        valor={tarjeta.descuento}
        opciones={[
          { value: "SUAVE", label: "Suave" },
          { value: "SOLIDO", label: "Grande" },
        ]}
        onCambiar={(descuento) => cambiar({ descuento })}
      />
      <Segmentos
        etiqueta="Mostrar en cuotas"
        explica="Muestra el precio dividido en esa cantidad de cuotas sin interés. Es sólo un texto: ponelo si de verdad ofrecés esas cuotas en tus formas de pago."
        valor={tarjeta.cuotas}
        opciones={[0, 2, 3, 6, 9, 12].map((n) => ({
          value: n,
          label: n ? String(n) : "No",
        }))}
        onCambiar={(cuotas) => cambiar({ cuotas })}
      />
      {tarjeta.cuotas ? (
        <>
          <CampoTexto
            etiqueta="Texto de las cuotas"
            explica="Lo que sigue a “6 cuotas de $1.000”."
            ayuda="Vacío, dice “sin interés”."
            valor={tarjeta.textoCuotas}
            max={LIMITES_DISENO.textoCorto}
            placeholder="sin interés"
            onCambiar={(textoCuotas) => cambiar({ textoCuotas })}
          />
          <ElegirColorMenu
            etiqueta="Color de las cuotas"
            explica="El color del recuadro de las cuotas."
            valor={tarjeta.colorCuotas}
            onCambiar={(colorCuotas) => cambiar({ colorCuotas })}
          />
        </>
      ) : null}
      <Llave
        etiqueta="Precio sin impuestos nacionales"
        explica="Muestra abajo, en chico, el precio sin el IVA. Sale solo en los productos que tienen su IVA cargado en la ficha."
        ayuda="En los productos con su IVA cargado."
        valor={tarjeta.sinImpuestos}
        onCambiar={(sinImpuestos) => cambiar({ sinImpuestos })}
      />
    </Grupo>
  );
}

// --- Encabezado -------------------------------------------------------------------

/**
 * Velocidad, separación y letra de lo que pasa en movimiento. Las usan la barra
 * de arriba y la franja de avisos (SISTEMA-200): los mismos controles y nombres.
 */
export function OpcionesDeCinta({
  velocidad,
  onVelocidad,
  separacion,
  onSeparacion,
  tamano,
  onTamano,
}: {
  velocidad: AvisosDiseno["velocidad"];
  onVelocidad: (valor: AvisosDiseno["velocidad"]) => void;
  /** Sin él no se muestra: la de los avisos se guarda con sus textos. */
  separacion?: SeparacionCinta;
  onSeparacion?: (valor: SeparacionCinta) => void;
  tamano: AvisosDiseno["tamano"];
  onTamano: (valor: AvisosDiseno["tamano"]) => void;
}) {
  return (
    <>
      <Segmentos
        etiqueta="Velocidad"
        explica="Qué tan rápido pasa. Lenta se lee más cómodo; rápida llama más la atención."
        valor={velocidad}
        opciones={[
          { value: "LENTA", label: "Lenta" },
          { value: "NORMAL", label: "Normal" },
          { value: "RAPIDA", label: "Rápida" },
        ]}
        onCambiar={onVelocidad}
      />
      {separacion && onSeparacion ? (
        <Segmentos
          etiqueta="Separación"
          explica="El espacio entre un texto y el siguiente."
          valor={separacion}
          opciones={SEPARACIONES_AVISO}
          onCambiar={onSeparacion}
        />
      ) : null}
      <Segmentos
        etiqueta="Tamaño de la letra"
        explica="La cinta se hace más alta o más baja con la letra."
        valor={tamano}
        opciones={[
          { value: "CHICO", label: "Chica" },
          { value: "NORMAL", label: "Normal" },
          { value: "GRANDE", label: "Grande" },
        ]}
        onCambiar={onTamano}
      />
    </>
  );
}

export function GrupoBarraSuperior({
  diseno,
  onCambiar,
  onActivar,
}: {
  diseno: DisenoCatalogo;
  onCambiar: (diseno: DisenoCatalogo) => void;
  onActivar: () => void;
}) {
  const barra = diseno.barraSuperior ?? BARRA_INICIAL;
  const cambiar = (cambio: Partial<typeof barra>) =>
    onCambiar({ ...diseno, barraSuperior: { ...barra, ...cambio } });
  const conAvisos = franjaEnLaBarra(diseno);
  return (
    <Grupo
      titulo="Barra de arriba"
      onActivar={onActivar}
      explica="Una barra fina arriba de todo, con un texto, una promo al centro y tus redes. Quieta o en movimiento."
    >
      <Llave
        etiqueta="Mostrar la barra"
        valor={barra.visible}
        onCambiar={(visible) => cambiar({ visible })}
      />
      {barra.visible ? (
        <>
          <ElegirColorMenu
            explica="El color de la barra de arriba; con los oscuros, el texto va en blanco."
            valor={barra.color}
            onCambiar={(color) => cambiar({ color })}
          />
          <CampoTexto
            etiqueta="Texto"
            explica="A la izquierda. En el celular se ve sólo si no hay promo."
            valor={barra.texto}
            max={LIMITES_DISENO.titulo}
            placeholder="Retirá tu pedido en el local"
            onCambiar={(texto) => cambiar({ texto })}
          />
          <CampoTexto
            etiqueta="Promo"
            explica="Al centro, en negrita."
            valor={barra.promo}
            max={LIMITES_DISENO.titulo}
            placeholder="Mirá las ofertas de la semana"
            onCambiar={(promo) => cambiar({ promo })}
          />
          {barra.promo ? (
            <EditorDestino
              etiqueta="La promo lleva a"
              destino={barra.destino}
              onCambiar={(destino) => cambiar({ destino })}
            />
          ) : null}
          {conAvisos ? (
            <p className="rounded-lg bg-marca-970 px-3 py-2 text-xs text-marca-535">
              Tus avisos pasan en esta misma cinta, porque la franja de avisos
              está «Arriba de todo».
            </p>
          ) : (
            <Llave
              etiqueta="En movimiento"
              explica="El texto y la promo pasan de derecha a izquierda, como la franja de avisos. Tus redes quedan fijas a la derecha. Si la promo lleva a algún lado, se frena al pasar el mouse para poder tocarla."
              // Apagada, sus opciones no están: que no parezca que faltan
              // (SISTEMA-201).
              ayuda={
                barra.movimiento
                  ? undefined
                  : "Prendela para elegir la velocidad, la separación y el tamaño de la letra."
              }
              valor={Boolean(barra.movimiento)}
              onCambiar={(si) =>
                cambiar({ movimiento: si ? "NORMAL" : undefined })
              }
            />
          )}
          {barra.movimiento || conAvisos ? (
            <OpcionesDeCinta
              velocidad={barra.movimiento ?? diseno.avisos.velocidad}
              onVelocidad={(movimiento) => cambiar({ movimiento })}
              separacion={barra.separacion ?? "NORMAL"}
              onSeparacion={(separacion) => cambiar({ separacion })}
              tamano={barra.tamano ?? "NORMAL"}
              onTamano={(tamano) => cambiar({ tamano })}
            />
          ) : null}
          <Llave
            etiqueta="Con tus redes"
            explica="Los íconos de tus redes a la derecha. Las direcciones se cargan acá abajo, en “Tus redes”."
            ayuda="Se cargan abajo, en “Tus redes”."
            valor={barra.redes}
            onCambiar={(redes) => cambiar({ redes })}
          />
        </>
      ) : null}
    </Grupo>
  );
}

/** El logo y el buscador del encabezado, y la pestaña de categorías. */
export function OpcionesDeTienda({
  encabezado,
  onCambiar,
}: {
  encabezado: EncabezadoDiseno;
  onCambiar: (cambio: Partial<EncabezadoDiseno>) => void;
}) {
  const categorias = encabezado.categorias ?? { visible: false, texto: "" };
  return (
    <>
      <Segmentos
        etiqueta="Tamaño del logo"
        explica="Normal: chico, con su marco. Grande: suelto y más alto; al bajar por la página se achica solo."
        valor={encabezado.tamanoLogo ?? "NORMAL"}
        opciones={[
          { value: "NORMAL", label: "Normal" },
          { value: "GRANDE", label: "Grande" },
        ]}
        onCambiar={(tamanoLogo) => onCambiar({ tamanoLogo })}
      />
      {encabezado.disposicion === "BUSCADOR" ? (
        <>
          <Segmentos
            etiqueta="Buscador"
            explica="Redondo con una lupa, o rectangular con el botón “Buscar”."
            valor={encabezado.buscador ?? "REDONDO"}
            opciones={[
              { value: "REDONDO", label: "Redondo" },
              { value: "BOTON", label: "Con botón" },
            ]}
            onCambiar={(buscador) => onCambiar({ buscador })}
          />
          <CampoTexto
            etiqueta="Texto del buscador"
            explica="Lo que se lee antes de escribir."
            ayuda="Vacío, el de siempre."
            valor={encabezado.textoBuscador ?? ""}
            max={LIMITES_DISENO.textoCorto}
            placeholder="Buscar productos, marcas…"
            onCambiar={(textoBuscador) => onCambiar({ textoBuscador })}
          />
        </>
      ) : null}
      <Llave
        etiqueta="Pestaña de categorías"
        explica="Un botón al comienzo de la barra que despliega todas tus categorías con productos. Se arma sola."
        ayuda="Despliega todas tus categorías."
        valor={categorias.visible}
        onCambiar={(visible) =>
          onCambiar({ categorias: { ...categorias, visible } })
        }
      />
      {categorias.visible ? (
        <CampoTexto
          etiqueta="Texto de la pestaña"
          explica="Lo que dice el botón."
          ayuda="Vacío, dice “Categorías”."
          valor={categorias.texto}
          max={LIMITES_DISENO.textoCorto}
          placeholder="Categorías"
          onCambiar={(texto) =>
            onCambiar({ categorias: { ...categorias, texto } })
          }
        />
      ) : null}
      <Llave
        etiqueta="Menú en mayúsculas"
        explica="Los enlaces de la barra en mayúsculas y negrita."
        valor={encabezado.mayusculas ?? false}
        onCambiar={(mayusculas) => onCambiar({ mayusculas })}
      />
      <Llave
        etiqueta="De punta a punta"
        explica="La barra de arriba, el encabezado, el menú y el pie usan todo el ancho de la pantalla. El contenido sigue con el ancho elegido en Estilo."
        ayuda="El encabezado y el pie usan todo el ancho."
        valor={encabezado.anchoCompleto ?? false}
        onCambiar={(anchoCompleto) => onCambiar({ anchoCompleto })}
      />
      {encabezado.disposicion === "BUSCADOR" ? (
        <Llave
          etiqueta="Cuenta y carrito con íconos"
          explica="Un muñequito y una bolsa rellenos, en vez del botón “Ingresar”."
          valor={encabezado.iconosPlenos ?? false}
          onCambiar={(iconosPlenos) => onCambiar({ iconosPlenos })}
        />
      ) : null}
    </>
  );
}

// --- Pie y más --------------------------------------------------------------------

export function PanelPie({
  diseno,
  onCambiar,
  onParte,
}: {
  diseno: DisenoCatalogo;
  onCambiar: (diseno: DisenoCatalogo) => void;
  onParte: (parte: PartePie) => void;
}) {
  const pie = diseno.pie ?? PIE_INICIAL;
  const enElPie = () => onParte("pie");
  const cambiarPie = (cambio: Partial<PieDiseno>) =>
    onCambiar({ ...diseno, pie: { ...pie, ...cambio } });
  return (
    <div className="flex flex-col gap-4">
      <GrupoRedes diseno={diseno} onCambiar={onCambiar} onActivar={enElPie} />
      <Grupo
        titulo="Pie de página"
        onActivar={enElPie}
        explica="Lo que va al final de todas las páginas. Apagado, se ve el simple de siempre, con tu dirección y teléfono."
      >
        <Llave
          etiqueta="Pie completo"
          ayuda="Con enlaces, contacto, logos y novedades."
          valor={pie.visible}
          onCambiar={(visible) => cambiarPie({ visible })}
        />
        {pie.visible ? (
          <>
            <ElegirColorMenu
              etiqueta="Color del pie"
              explica="El color de fondo del pie; con los oscuros, el texto va en blanco."
              valor={pie.color}
              onCambiar={(color) => cambiarPie({ color })}
            />
            <Llave
              etiqueta="Con tus redes"
              explica="Los íconos de tus redes, en la franja de arriba del pie."
              valor={pie.redes}
              onCambiar={(redes) => cambiarPie({ redes })}
            />
            <CampoTexto
              etiqueta="Línea final"
              explica="El último renglón de la página."
              ayuda="Vacío, dice © el año y el nombre de tu empresa."
              valor={pie.legal}
              max={LIMITES_DISENO.legal}
              onCambiar={(legal) => cambiarPie({ legal })}
            />
          </>
        ) : null}
      </Grupo>
      {pie.visible ? (
        <PartesDelPie pie={pie} onCambiar={cambiarPie} onActivar={enElPie} />
      ) : null}
      <GrupoEntrada
        diseno={diseno}
        onCambiar={onCambiar}
        onActivar={() => onParte("entrada")}
      />
      <Grupo titulo="Volver arriba">
        <Llave
          etiqueta="Botón para volver arriba"
          explica="Un botón redondo abajo a la derecha que aparece al bajar por la página."
          valor={diseno.botonSubir ?? false}
          onCambiar={(botonSubir) => onCambiar({ ...diseno, botonSubir })}
        />
      </Grupo>
    </div>
  );
}

/** Las direcciones de las redes. Está en Encabezado y en Pie: son las mismas. */
export function GrupoRedes({
  diseno,
  onCambiar,
  onActivar,
}: {
  diseno: DisenoCatalogo;
  onCambiar: (diseno: DisenoCatalogo) => void;
  onActivar: () => void;
}) {
  const redes = diseno.redes ?? REDES_INICIAL;
  return (
    <Grupo
      titulo="Tus redes"
      onActivar={onActivar}
      explica="Pegá la dirección de tu página en cada red. Se muestran en la barra de arriba y en el pie, si los tenés prendidos."
    >
      {REDES.map(({ red, nombre, ejemplo }) => {
        const mal = Boolean(redes[red].trim()) && !esDeLaRed(red, redes[red]);
        return (
          <div key={red}>
            <CampoTexto
              etiqueta={nombre}
              valor={redes[red]}
              max={LIMITES_DISENO.url}
              placeholder={ejemplo}
              onCambiar={(valor) =>
                onCambiar({ ...diseno, redes: { ...redes, [red]: valor } })
              }
            />
            {mal ? (
              <p role="alert" className="mt-1 text-xs text-rose-700">
                Tiene que ser la dirección de tu página en {nombre} y empezar
                con https://
              </p>
            ) : null}
          </div>
        );
      })}
    </Grupo>
  );
}

function PartesDelPie({
  pie,
  onCambiar,
  onActivar,
}: {
  pie: PieDiseno;
  onCambiar: (cambio: Partial<PieDiseno>) => void;
  onActivar: () => void;
}) {
  const { novedades, contacto } = pie;
  const cambiarContacto = (cambio: Partial<PieDiseno["contacto"]>) =>
    onCambiar({ contacto: { ...contacto, ...cambio } });
  return (
    <>
      <Grupo
        titulo="Novedades por mail"
        onActivar={onActivar}
        explica="Un campo para que tus clientes dejen su mail. Los ves en Catálogo online → Contactos. El sistema no les escribe solo."
      >
        <Llave
          etiqueta="Pedir el mail"
          ayuda="Los ves en Catálogo online → Contactos."
          valor={novedades.visible}
          onCambiar={(visible) =>
            onCambiar({ novedades: { ...novedades, visible } })
          }
        />
        {novedades.visible ? (
          <CampoTexto
            etiqueta="Texto"
            valor={novedades.texto}
            max={LIMITES_DISENO.subtitulo}
            placeholder="Dejanos tu mail y enterate de nuestras novedades"
            onCambiar={(texto) =>
              onCambiar({ novedades: { ...novedades, texto } })
            }
          />
        ) : null}
        {novedades.visible || pie.redes ? (
          <ElegirColorMenu
            etiqueta="Color de la franja"
            explica="El color de la franja del mail y las redes, arriba del pie."
            valor={novedades.color}
            onCambiar={(color) =>
              onCambiar({ novedades: { ...novedades, color } })
            }
          />
        ) : null}
      </Grupo>
      <Grupo
        titulo="Columnas de enlaces"
        onActivar={onActivar}
        explica="Listas de enlaces con su título: “Institucional”, “Tienda online”."
      >
        <ListaDeElementos
          elementos={pie.columnas}
          max={LIMITES_DISENO.columnasPie}
          nombre="columna"
          nuevo={() => ({ titulo: "", enlaces: [] })}
          onCambiar={(columnas) => onCambiar({ columnas })}
        >
          {(columna, cambiar) => (
            <>
              <CampoTexto
                etiqueta="Título"
                valor={columna.titulo}
                max={LIMITES_DISENO.textoCorto}
                placeholder="Tienda online"
                onCambiar={(titulo) => cambiar({ titulo })}
              />
              <ListaDeEnlaces
                enlaces={columna.enlaces}
                max={LIMITES_DISENO.enlacesPie}
                onCambiar={(enlaces) => cambiar({ enlaces })}
              />
            </>
          )}
        </ListaDeElementos>
      </Grupo>
      <Grupo
        titulo="Contacto"
        onActivar={onActivar}
        explica="La dirección y el teléfono son los de la configuración del catálogo; acá se agrega el resto."
      >
        <Llave
          etiqueta="Mostrar el contacto"
          ayuda="Con la dirección y el teléfono de la configuración."
          valor={contacto.visible}
          onCambiar={(visible) => cambiarContacto({ visible })}
        />
        {contacto.visible ? (
          <>
            <CampoTexto
              etiqueta="Título"
              valor={contacto.titulo}
              max={LIMITES_DISENO.textoCorto}
              placeholder="Contactanos"
              onCambiar={(titulo) => cambiarContacto({ titulo })}
            />
            <CampoTexto
              etiqueta="Nombre"
              ayuda="Vacío, el de tu empresa."
              valor={contacto.nombre}
              max={LIMITES_DISENO.titulo}
              onCambiar={(nombre) => cambiarContacto({ nombre })}
            />
            <div>
              <CampoTexto
                etiqueta="Mail"
                valor={contacto.mail}
                max={120}
                placeholder="hola@tunegocio.com.ar"
                onCambiar={(mail) => cambiarContacto({ mail })}
              />
              {contacto.mail.trim() && !esMail(contacto.mail) ? (
                <p role="alert" className="mt-1 text-xs text-rose-700">
                  Revisá el mail.
                </p>
              ) : null}
            </div>
            <CampoTexto
              etiqueta="Horario"
              valor={contacto.horario}
              max={LIMITES_DISENO.subtitulo}
              placeholder="Lunes a sábado de 9 a 20 h"
              onCambiar={(horario) => cambiarContacto({ horario })}
            />
          </>
        ) : null}
        <Llave
          etiqueta="Botón de arrepentimiento"
          explica="Abre un formulario para que el cliente pida cancelar una compra y le da un código de trámite. Los pedidos los ves en Catálogo online → Contactos: no cancela ni devuelve nada solo."
          ayuda="Los pedidos llegan a Catálogo online → Contactos."
          valor={pie.arrepentimiento}
          onCambiar={(arrepentimiento) => onCambiar({ arrepentimiento })}
        />
      </Grupo>
      <Grupo
        titulo="Logos"
        onActivar={onActivar}
        explica="Grupos de logos: tus medios de pago, el Data Fiscal de ARCA (con su enlace) o las cámaras a las que pertenecés."
      >
        <ListaDeElementos
          elementos={pie.logos}
          max={LIMITES_DISENO.gruposLogos}
          nombre="grupo"
          nuevo={() => ({ titulo: "", items: [] })}
          onCambiar={(logos) => onCambiar({ logos })}
        >
          {(grupo, cambiar) => (
            <>
              <CampoTexto
                etiqueta="Título"
                valor={grupo.titulo}
                max={LIMITES_DISENO.textoCorto}
                placeholder="Medios de pago"
                onCambiar={(titulo) => cambiar({ titulo })}
              />
              <ListaDeElementos
                elementos={grupo.items}
                max={LIMITES_DISENO.logosPie}
                nombre="logo"
                nuevo={() => ({ imagen: "", nombre: "", destino: null })}
                onCambiar={(items) => cambiar({ items })}
              >
                {(logo, cambiarLogo) => (
                  <>
                    <ElegirImagen
                      etiqueta="Logo"
                      explica="Queda mejor un PNG con fondo transparente."
                      imagen={logo.imagen || null}
                      opcional={false}
                      proporcion="aspect-[2/1]"
                      onCambiar={(imagen) =>
                        cambiarLogo({ imagen: imagen ?? "" })
                      }
                    />
                    <CampoTexto
                      etiqueta="Nombre"
                      ayuda="Lo leen quienes no ven la imagen."
                      valor={logo.nombre}
                      max={LIMITES_DISENO.textoCorto}
                      placeholder="Visa"
                      onCambiar={(nombre) => cambiarLogo({ nombre })}
                    />
                    <EditorDestino
                      destino={logo.destino}
                      onCambiar={(destino) => cambiarLogo({ destino })}
                    />
                  </>
                )}
              </ListaDeElementos>
            </>
          )}
        </ListaDeElementos>
      </Grupo>
    </>
  );
}

function GrupoEntrada({
  diseno,
  onCambiar,
  onActivar,
}: {
  diseno: DisenoCatalogo;
  onCambiar: (diseno: DisenoCatalogo) => void;
  onActivar: () => void;
}) {
  const entrada = diseno.ventanaEntrada ?? ENTRADA_INICIAL;
  const cambiar = (cambio: Partial<typeof entrada>) =>
    onCambiar({ ...diseno, ventanaEntrada: { ...entrada, ...cambio } });
  return (
    <Grupo
      titulo="Ventana al entrar"
      onActivar={onActivar}
      explica="Una promo que sale al abrir el catálogo. El cliente la cierra y sigue. En la vista previa se ve mientras la editás."
    >
      <Llave
        etiqueta="Mostrar una promo al entrar"
        valor={entrada.visible}
        onCambiar={(visible) => cambiar({ visible })}
      />
      {entrada.visible ? (
        <>
          <ElegirImagen
            etiqueta="Imagen"
            explica="La imagen de la promo: 1200 × 1200 píxeles queda bien. Se ve entera, sin recortar."
            ayuda="Opcional. Sin imagen, el texto va sobre tus colores."
            imagen={entrada.imagen}
            proporcion="aspect-square"
            onCambiar={(imagen) => cambiar({ imagen })}
          />
          <CampoTexto
            etiqueta="Título"
            valor={entrada.titulo}
            max={LIMITES_DISENO.titulo}
            placeholder="Semana del bebé"
            onCambiar={(titulo) => cambiar({ titulo })}
          />
          <AreaTexto
            etiqueta="Texto"
            valor={entrada.texto}
            max={LIMITES_DISENO.texto}
            onCambiar={(texto) => cambiar({ texto })}
          />
          <EditorBoton
            boton={entrada.boton}
            onCambiar={(boton) => cambiar({ boton })}
          />
          <Segmentos
            etiqueta="Le sale a cada cliente"
            explica="Una vez por día, o cada vez que entra. Si cambiás la promo, vuelve a salirle a todos."
            valor={entrada.cada}
            opciones={[
              { value: "DIA", label: "Una vez por día" },
              { value: "VISITA", label: "En cada visita" },
            ]}
            onCambiar={(cada) => cambiar({ cada })}
          />
        </>
      ) : null}
    </Grupo>
  );
}
