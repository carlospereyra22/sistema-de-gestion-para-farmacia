import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  BadgePercent,
  Barcode,
  Bold,
  Building2,
  ChevronDown,
  Columns2,
  Hash,
  Image,
  Minus,
  MoveHorizontal,
  Package,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Tag,
  TextCursorInput,
  Type,
  X,
} from "lucide-react";
import {
  FORMAS_DE_ETIQUETA,
  LIMITES_DE_ETIQUETA as LIMITES,
  type AlineacionDeEtiqueta,
  type BloqueDeEtiqueta,
  type EstiloDeBloque,
  type FormaDeEtiqueta,
  type MedidaDeEtiqueta,
  type PlantillaDeEtiqueta,
} from "@gestion/contracts";
import { Boton } from "./boton";
import { BotonChico, CampoTexto, Segmentos } from "./catalogo-diseno-piezas";
import { FilaConLlave } from "./fila-con-llave";
import { IconoLaboratorio } from "./icono-laboratorio";
import {
  barraMasFina,
  laCintaTapa,
  medidasDeEtiqueta,
  muestraDeEtiquetaHtml,
  porHoja,
  seSaleDeLaEtiqueta,
  type NegocioDeEtiqueta,
  type ProductoDeEtiqueta,
} from "./lib/barcode-labels";
import {
  agujeroDeForma,
  contornoDeForma,
  MEDIDA_DE_FORMA,
  NOMBRE_DE_FORMA,
} from "./lib/formas-de-etiqueta";
import {
  aplicarDiseno,
  bloquesConLugar,
  DISENOS_CON_LOGO,
  DISENOS_LISTOS,
  lugarDelPrecio,
  logoJunto,
  OFERTA_INICIAL,
  LUGARES_DEL_PRECIO,
  moverBloque,
  NOMBRE_DE_BLOQUE,
  PLANTILLA_INICIAL,
  problemaDelDiseno,
  reordenar,
  ubicarPrecio,
  type LugarDelPrecio,
} from "./lib/plantilla-etiqueta";
import { useUnaVez } from "./lib/una-vez";

const ICONO: Record<BloqueDeEtiqueta, ReactNode> = {
  logo: <Image size={18} />,
  empresa: <Building2 size={18} />,
  nombre: <Type size={18} />,
  presentacion: <Package size={18} />,
  marca: <IconoLaboratorio size={18} />,
  barras: <Barcode size={18} />,
  codigo: <Hash size={18} />,
  precio: <Tag size={18} />,
  texto: <TextCursorInput size={18} />,
};
const ALINEACIONES: {
  valor: AlineacionDeEtiqueta;
  nombre: string;
  icono: ReactNode;
}[] = [
  {
    valor: "izquierda",
    nombre: "A la izquierda",
    icono: <AlignLeft size={15} />,
  },
  { valor: "centro", nombre: "Al centro", icono: <AlignCenter size={15} /> },
  { valor: "derecha", nombre: "A la derecha", icono: <AlignRight size={15} /> },
];
const EJEMPLO: ProductoDeEtiqueta = {
  nombre: "Producto de ejemplo 400 mg",
  codigo: "SG000000000000",
  presentacion: "x 30 comprimidos",
  marca: "Marca",
  precioMinor: "1250000",
};
/** Lugar de la vista previa, en píxeles. */
const VISTA = { ancho: 400, alto: 300 };
/** Diseños que se ven antes de «Ver más». */
const A_LA_VISTA = 3;
/** Lugar de cada diseño de la galería, en píxeles. */
const MINIATURA = { ancho: 150, alto: 92 };
const PX_POR_MM = 96 / 25.4;
/** Milímetros de la barra más fina que se leen sin problema (0,25 con margen). */
const BARRA_MINIMA = 0.245;

/**
 * Configurar la etiqueta de códigos internos (SISTEMA-208, pedido del usuario):
 * qué datos lleva, en qué orden, con qué letra y qué medida, mirando cómo
 * queda. Vale para toda la empresa.
 */
export function ConfigurarEtiquetaDialog({
  inicial,
  producto,
  negocio,
  guardar,
  onClose,
}: {
  inicial: PlantillaDeEtiqueta;
  /** Uno de la lista, para verla con datos de verdad. */
  producto?: ProductoDeEtiqueta;
  negocio: NegocioDeEtiqueta;
  guardar: (plantilla: PlantillaDeEtiqueta) => Promise<void>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [diseno, setDiseno] = useState(inicial);
  const [noEntra, setNoEntra] = useState(false);
  const [tapa, setTapa] = useState(false);
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const cambiar = (cambio: Partial<PlantillaDeEtiqueta>) =>
    setDiseno((antes) => ({ ...antes, ...cambio }));
  const cambiarBloque = (
    tipo: BloqueDeEtiqueta,
    cambio: Partial<EstiloDeBloque>,
  ) =>
    setDiseno((antes) => ({
      ...antes,
      bloques: antes.bloques.map((b) =>
        b.tipo === tipo ? { ...b, ...cambio } : b,
      ),
    }));

  const problema = problemaDelDiseno(diseno);
  const medidas = medidasDeEtiqueta(diseno.tamano, diseno);
  const aumento = Math.min(
    (VISTA.ancho - 24) / (medidas.ancho * PX_POR_MM),
    (VISTA.alto - 24) / (medidas.alto * PX_POR_MM),
    4,
  );
  const muestra = useMemo(
    () =>
      muestraDeEtiquetaHtml(
        producto ?? EJEMPLO,
        diseno.tamano,
        diseno,
        negocio,
        aumento,
      ),
    [producto, diseno, negocio, aumento],
  );
  const fina = barraMasFina(diseno.tamano, diseno);
  const oferta = diseno.oferta ?? OFERTA_INICIAL;
  const cambiarOferta = (cambio: Partial<typeof oferta>) =>
    cambiar({ oferta: { ...oferta, ...cambio } });
  const visible = (tipo: BloqueDeEtiqueta) =>
    diseno.bloques.some((b) => b.tipo === tipo && b.visible);
  const avisos = [
    problema,
    noEntra &&
      "Con un nombre largo no entra todo: achicá la letra, apagá un dato o usá una etiqueta más grande.",
    tapa &&
      "La franja tapa el precio, el número o las barras: prendé «Correr los datos» o probá del otro lado.",
    fina !== undefined &&
      fina < BARRA_MINIMA &&
      "Las barras quedan muy finas y muchos lectores no las leen: usá una etiqueta más ancha o dejalas en un renglón entero.",
    !visible("barras") && "Sin el código de barras no se puede escanear.",
    visible("logo") &&
      negocio.logo === null &&
      "Tu empresa no tiene logo cargado: subilo en Organización, en Logo de la organización.",
    visible("texto") &&
      !diseno.texto.trim() &&
      "Falta escribir el texto propio.",
  ].filter(Boolean) as string[];

  const contenido = (
    <dialog
      ref={dialog}
      aria-labelledby="configurar-etiqueta-titulo"
      onCancel={(evento) => {
        evento.preventDefault();
        evento.stopPropagation();
        if (!enviando) onClose();
      }}
      onKeyDown={(evento) => {
        if (evento.key === "Escape") evento.stopPropagation();
      }}
      className="m-auto h-[min(94dvh,860px)] w-[min(1180px,calc(100vw-24px))] max-w-none overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-xl backdrop:bg-velo/40"
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-100 px-5 py-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
            <SlidersHorizontal size={20} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="configurar-etiqueta-titulo"
              className="text-lg font-semibold text-slate-800"
            >
              Configurar etiqueta
            </h2>
            <p className="text-xs text-slate-500">
              Elegí qué lleva y cómo se ve. Queda así para toda la empresa.
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            disabled={enviando}
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-50"
          >
            <X size={19} />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row-reverse">
          <section
            aria-label="Cómo queda"
            className="shrink-0 space-y-2 border-b border-slate-100 bg-niebla-996 p-3 lg:w-[440px] lg:space-y-3 lg:border-b-0 lg:border-l lg:p-5"
          >
            <div className="flex items-baseline justify-between gap-2 text-xs text-slate-500">
              <h3 className="font-semibold uppercase tracking-wide">
                Cómo queda
              </h3>
              <p className="tabular-nums">
                {medidas.ancho.toLocaleString("es-AR")} ×{" "}
                {medidas.alto.toLocaleString("es-AR")} mm ·{" "}
                {porHoja(diseno.tamano, diseno)} por hoja
              </p>
            </div>
            <div className="h-[150px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100 lg:h-[300px]">
              {/* En el celular se ve a la mitad: la cuenta de si entra es la misma. */}
              <iframe
                title="Vista previa de la etiqueta"
                sandbox="allow-same-origin"
                srcDoc={muestra}
                scrolling="no"
                onLoad={(evento) => {
                  const documento = evento.currentTarget.contentDocument;
                  if (!documento) return;
                  setNoEntra(seSaleDeLaEtiqueta(documento));
                  setTapa(laCintaTapa(documento, medidas.ancho));
                }}
                style={{ width: VISTA.ancho, height: VISTA.alto }}
                className="relative left-1/2 origin-top-left -translate-x-1/2 border-0 max-lg:scale-50 max-lg:-translate-x-1/4"
              />
            </div>
            {avisos.map((aviso) => (
              <p
                key={aviso}
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900"
              >
                {aviso}
              </p>
            ))}
          </section>
          <div className="min-h-0 min-w-0 flex-1 space-y-6 overflow-y-auto p-3 sm:p-5">
            <Parte
              titulo="Diseños listos"
              ayuda="Elegí uno y después cambiale lo que quieras."
            >
              <Galeria
                listos={DISENOS_LISTOS}
                diseno={diseno}
                producto={producto ?? EJEMPLO}
                negocio={negocio}
                onElegir={setDiseno}
              />
            </Parte>
            <Parte titulo="Con tu logo">
              <Galeria
                listos={DISENOS_CON_LOGO}
                diseno={diseno}
                producto={producto ?? EJEMPLO}
                negocio={negocio}
                onElegir={setDiseno}
              />
            </Parte>
            <Parte titulo="Forma y color">
              <div className="space-y-4">
                <Formas
                  elegida={diseno.forma}
                  onElegir={(forma) => cambiar(conForma(diseno, forma))}
                />
                <Colores
                  color={diseno.color}
                  deLaEmpresa={negocio.color}
                  onCambio={(color) => cambiar({ color })}
                />
                <Segmentos
                  etiqueta="Borde"
                  valor={diseno.borde}
                  opciones={[
                    { value: "corte", label: "Para recortar" },
                    { value: "linea", label: "Línea" },
                    { value: "ninguno", label: "Sin borde" },
                  ]}
                  onCambiar={(borde) => cambiar({ borde })}
                />
              </div>
            </Parte>
            <Parte
              titulo="Franja de oferta"
              ayuda="Al imprimir la ponés o la sacás en cada producto."
            >
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 px-3">
                  <FilaConLlave
                    icono={<BadgePercent size={18} />}
                    texto="Que ya venga puesta"
                    valor={oferta.visible}
                    onCambio={(visible) => cambiarOferta({ visible })}
                  />
                </div>
                {oferta.visible && (
                  <>
                    <CampoTexto
                      etiqueta="Qué dice la franja"
                      valor={oferta.texto}
                      max={LIMITES.oferta}
                      placeholder={OFERTA_INICIAL.texto}
                      onCambiar={(texto) => cambiarOferta({ texto })}
                    />
                    <Segmentos
                      etiqueta="Dónde va la franja"
                      valor={oferta.lugar}
                      opciones={[
                        { value: "arriba", label: "Arriba" },
                        { value: "abajo", label: "Abajo" },
                        { value: "izquierda", label: "Cruzada izq." },
                        { value: "derecha", label: "Cruzada der." },
                      ]}
                      onCambiar={(lugar) => cambiarOferta({ lugar })}
                    />
                    {(oferta.lugar === "izquierda" ||
                      oferta.lugar === "derecha") && (
                      <div className="rounded-xl border border-slate-200 px-3">
                        <FilaConLlave
                          icono={<MoveHorizontal size={18} />}
                          texto="Correr los datos para que no los tape"
                          valor={Boolean(oferta.correr)}
                          onCambio={(correr) => cambiarOferta({ correr })}
                        />
                      </div>
                    )}
                    <Colores
                      titulo="Color de la franja"
                      color={oferta.color}
                      deLaEmpresa={negocio.color}
                      onCambio={(color) => cambiarOferta({ color })}
                    />
                  </>
                )}
              </div>
            </Parte>
            <Parte titulo="Qué lleva" ayuda="Con las flechas cambiás el orden.">
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-3">
                {diseno.bloques.map((bloque) => (
                  <li key={bloque.tipo} className="py-1">
                    <div className="flex items-center gap-1">
                      <div className="min-w-0 flex-1">
                        <FilaConLlave
                          icono={ICONO[bloque.tipo]}
                          texto={NOMBRE_DE_BLOQUE[bloque.tipo]}
                          valor={bloque.visible}
                          onCambio={(si) =>
                            cambiarBloque(bloque.tipo, { visible: si })
                          }
                        />
                      </div>
                      {/* Apagado no tiene lugar: las flechas aparecen al prenderlo. */}
                      {bloque.visible &&
                        !(bloque.tipo === "logo" && logoJunto(diseno)) &&
                        ([-1, 1] as const).map((paso) => {
                          const movidos = reordenar(diseno, (bloques) =>
                            moverBloque(bloques, bloque.tipo, paso),
                          );
                          return (
                            <BotonChico
                              key={paso}
                              etiqueta={`${paso < 0 ? "Subir" : "Bajar"} ${NOMBRE_DE_BLOQUE[bloque.tipo]}`}
                              disabled={!movidos}
                              onClick={() =>
                                movidos && cambiar({ bloques: movidos })
                              }
                            >
                              {paso < 0 ? (
                                <ArrowUp size={15} />
                              ) : (
                                <ArrowDown size={15} />
                              )}
                            </BotonChico>
                          );
                        })}
                    </div>
                    {bloque.visible && (
                      <AjustesDeBloque
                        bloque={bloque}
                        diseno={diseno}
                        onBloque={(cambio) =>
                          cambiarBloque(bloque.tipo, cambio)
                        }
                        onDiseno={cambiar}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </Parte>
            <Parte titulo="Medida y letra">
              <div className="space-y-4">
                <Segmentos
                  etiqueta="Tamaño que viene elegido"
                  valor={diseno.tamano}
                  opciones={[
                    { value: "chica", label: "Chica" },
                    { value: "mediana", label: "Mediana" },
                    { value: "grande", label: "Grande" },
                    { value: "medida", label: "A medida" },
                  ]}
                  onCambiar={(tamano) => cambiar({ tamano })}
                />
                {diseno.tamano === "medida" && (
                  <Medida
                    medida={diseno.medida}
                    onCambio={(medida) => cambiar({ medida })}
                  />
                )}
                <Segmentos
                  etiqueta="Tipo de letra"
                  valor={diseno.tipografia}
                  opciones={[
                    { value: "normal", label: "Normal" },
                    { value: "condensada", label: "Angosta" },
                    { value: "clasica", label: "Clásica" },
                    { value: "maquina", label: "Máquina" },
                  ]}
                  onCambiar={(tipografia) => cambiar({ tipografia })}
                />
              </div>
            </Parte>
          </div>
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
          {error && (
            <p role="alert" className="w-full text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="mr-auto">
            <Boton
              icono={<RotateCcw size={15} />}
              disabled={enviando}
              onClick={() => setDiseno(PLANTILLA_INICIAL)}
            >
              Volver al original
            </Boton>
          </div>
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={enviando}
            onClick={onClose}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            disabled={enviando || Boolean(problema)}
            onClick={() =>
              void unaVez(async () => {
                setError("");
                try {
                  await guardar({
                    ...diseno,
                    texto: diseno.texto.trim(),
                    oferta: {
                      ...oferta,
                      texto: oferta.texto.trim() || OFERTA_INICIAL.texto,
                    },
                  });
                  onClose();
                } catch (causa) {
                  setError(
                    causa instanceof Error
                      ? causa.message
                      : "No se pudo guardar el diseño de la etiqueta.",
                  );
                }
              })
            }
          >
            Guardar
          </Boton>
        </footer>
      </div>
    </dialog>
  );
  return typeof document === "undefined"
    ? contenido
    : createPortal(contenido, document.body);
}

/** Con otra forma puede no quedar ancho para las barras: ahí toma su medida. */
function conForma(
  diseno: PlantillaDeEtiqueta,
  forma: FormaDeEtiqueta,
): Partial<PlantillaDeEtiqueta> {
  const redondas = forma === "redonda" || forma === "sello";
  const { ancho, alto } = medidasDeEtiqueta(diseno.tamano, diseno);
  const fina = barraMasFina(diseno.tamano, { ...diseno, forma });
  return (fina !== undefined && fina < BARRA_MINIMA) ||
    redondas !== (ancho === alto)
    ? { forma, tamano: "medida", medida: MEDIDA_DE_FORMA[forma] }
    : { forma };
}

/** Los diseños en chico, con el producto y el color de la empresa. */
function Galeria({
  listos,
  diseno,
  producto,
  negocio,
  onElegir,
}: {
  listos: typeof DISENOS_LISTOS;
  diseno: PlantillaDeEtiqueta;
  producto: ProductoDeEtiqueta;
  negocio: NegocioDeEtiqueta;
  onElegir: (diseno: PlantillaDeEtiqueta) => void;
}) {
  const color = diseno.color === "#000000" ? negocio.color : diseno.color;
  const { texto, centavos } = diseno;
  const [todos, setTodos] = useState(false);
  const esElPuesto = (listo: (typeof DISENOS_LISTOS)[number]) =>
    diseno.forma === listo.forma &&
    diseno.tamano === listo.tamano &&
    JSON.stringify(diseno.bloques) === JSON.stringify(listo.bloques);
  // Plegada muestra tres; si el elegido es otro, ocupa el último lugar.
  const elegido = listos.findIndex(esElPuesto);
  const aLaVista = (i: number) =>
    todos || i < A_LA_VISTA - 1 || i === Math.max(elegido, A_LA_VISTA - 1);
  const dibujos = useMemo(
    () =>
      listos.map((listo) => {
        const puesto = aplicarDiseno(
          { ...PLANTILLA_INICIAL, texto, centavos },
          listo,
          color,
        );
        const { ancho, alto } = medidasDeEtiqueta(puesto.tamano, puesto);
        const aumento = Math.min(
          (MINIATURA.ancho - 8) / (ancho * PX_POR_MM),
          (MINIATURA.alto - 8) / (alto * PX_POR_MM),
        );
        return {
          listo,
          html: muestraDeEtiquetaHtml(
            producto,
            puesto.tamano,
            puesto,
            negocio,
            aumento,
          ),
        };
      }),
    [listos, producto, negocio, color, texto, centavos],
  );
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {dibujos.map(({ listo, html }, i) => {
          if (!aLaVista(i)) return null;
          const puesto = i === elegido;
          return (
            <button
              key={listo.nombre}
              type="button"
              aria-label={`Diseño ${listo.nombre}`}
              aria-pressed={puesto}
              onClick={() => onElegir(aplicarDiseno(diseno, listo, color))}
              className={`min-w-0 overflow-hidden rounded-xl border bg-white transition-colors ${puesto ? "border-marca-535 ring-2 ring-marca-908" : "border-slate-200 hover:border-marca-908"}`}
            >
              <span className="grid h-24 place-items-center overflow-hidden bg-white">
                <iframe
                  title={`Diseño ${listo.nombre}`}
                  aria-hidden
                  tabIndex={-1}
                  sandbox=""
                  srcDoc={html}
                  scrolling="no"
                  style={{ width: MINIATURA.ancho, height: MINIATURA.alto }}
                  className="pointer-events-none border-0"
                />
              </span>
              <span
                className={`block truncate border-t border-slate-100 px-2 py-1.5 text-xs font-semibold ${puesto ? "bg-marca-970 text-marca-535" : "text-slate-700"}`}
              >
                {listo.nombre}
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-expanded={todos}
        onClick={() => setTodos(!todos)}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-marca-535 hover:border-marca-908 hover:bg-marca-970"
      >
        {todos ? "Ver menos" : `Ver más (${listos.length - A_LA_VISTA})`}
        <ChevronDown
          size={16}
          aria-hidden
          className={todos ? "rotate-180" : ""}
        />
      </button>
    </div>
  );
}

function Formas({
  elegida,
  onElegir,
}: {
  elegida: FormaDeEtiqueta;
  onElegir: (forma: FormaDeEtiqueta) => void;
}) {
  return (
    <div className="text-sm font-medium text-slate-700">
      Forma
      <div className="mt-1 grid grid-cols-4 gap-2">
        {FORMAS_DE_ETIQUETA.map((forma) => {
          const redonda = forma === "redonda" || forma === "sello";
          const [ancho, alto] = redonda ? [30, 30] : [48, 28];
          const agujero = agujeroDeForma(forma, ancho, alto);
          const activa = forma === elegida;
          return (
            <button
              key={forma}
              type="button"
              aria-pressed={activa}
              aria-label={`Forma ${NOMBRE_DE_FORMA[forma]}`}
              onClick={() => onElegir(forma)}
              className={`grid min-w-0 justify-items-center gap-1 rounded-xl border px-1 py-2 transition-colors ${activa ? "border-marca-908 bg-marca-970 text-marca-535" : "border-slate-200 bg-white text-slate-500 hover:border-marca-908"}`}
            >
              <svg
                aria-hidden
                viewBox={`-1 -1 ${ancho + 2} ${alto + 2}`}
                className="h-7 w-full"
              >
                <path
                  d={contornoDeForma(forma, ancho, alto)}
                  fill="currentColor"
                  fillOpacity={0.12}
                  stroke="currentColor"
                  strokeWidth={1.4}
                />
                {agujero && (
                  <circle
                    cx={agujero.x}
                    cy={agujero.y}
                    r={agujero.radio}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.2}
                  />
                )}
              </svg>
              <span className="block max-w-full truncate text-[11px] font-semibold">
                {NOMBRE_DE_FORMA[forma]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const COLORES = [
  { color: "#000000", nombre: "Negro" },
  { color: "#b91c1c", nombre: "Rojo" },
  { color: "#c2410c", nombre: "Naranja" },
  { color: "#facc15", nombre: "Amarillo" },
  { color: "#15803d", nombre: "Verde" },
  { color: "#1d4ed8", nombre: "Azul" },
  { color: "#7e22ce", nombre: "Violeta" },
  { color: "#be185d", nombre: "Rosa" },
];

function Colores({
  titulo = "Color de lo destacado",
  color,
  deLaEmpresa,
  onCambio,
}: {
  titulo?: string;
  color: string;
  deLaEmpresa?: string;
  onCambio: (color: string) => void;
}) {
  const opciones = [
    ...(deLaEmpresa
      ? [{ color: deLaEmpresa, nombre: "El de tu empresa" }]
      : []),
    ...COLORES.filter((c) => c.color !== deLaEmpresa),
  ];
  return (
    <div className="text-sm font-medium text-slate-700">
      {titulo}
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        {opciones.map((c) => (
          <button
            key={c.color}
            type="button"
            aria-label={`${titulo}: ${c.nombre}`}
            title={c.nombre}
            aria-pressed={c.color === color}
            onClick={() => onCambio(c.color)}
            style={{ backgroundColor: c.color }}
            className={`size-8 rounded-full border-2 border-white shadow-sm ${c.color === color ? "ring-2 ring-slate-700" : "ring-1 ring-slate-200"}`}
          />
        ))}
        <label className="inline-flex items-center gap-2 text-xs font-normal text-slate-600">
          Otro
          <input
            type="color"
            aria-label="Elegir otro color"
            value={color}
            onChange={(e) => onCambio(e.target.value.toLowerCase())}
            className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-white"
          />
        </label>
      </div>
      <p className="mt-1.5 text-xs font-normal text-slate-500">
        En una impresora blanco y negro sale en gris: ahí conviene el negro.
      </p>
    </div>
  );
}

function Parte({
  titulo,
  ayuda,
  children,
}: {
  titulo: string;
  ayuda?: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {titulo}
      </h3>
      {ayuda && <p className="mt-0.5 text-xs text-slate-500">{ayuda}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

/** Un botoncito que queda marcado. */
function Marca({
  nombre,
  activa,
  onClick,
  children,
}: {
  nombre: string;
  activa: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={nombre}
      title={nombre}
      aria-pressed={activa}
      onClick={onClick}
      className={`grid size-8 shrink-0 place-items-center rounded-lg border transition-colors ${activa ? "border-marca-908 bg-marca-970 text-marca-535" : "border-transparent text-slate-500 hover:bg-slate-100"}`}
    >
      {children}
    </button>
  );
}

function AjustesDeBloque({
  bloque,
  diseno,
  onBloque,
  onDiseno,
}: {
  bloque: EstiloDeBloque;
  diseno: PlantillaDeEtiqueta;
  onBloque: (cambio: Partial<EstiloDeBloque>) => void;
  onDiseno: (cambio: Partial<PlantillaDeEtiqueta>) => void;
}) {
  const { tipo } = bloque;
  const nombre = NOMBRE_DE_BLOQUE[tipo];
  const conLetra = tipo !== "barras" && tipo !== "logo";
  const que = conLetra ? "Letra" : "Alto";
  const paso = (cuanto: number) =>
    onBloque({
      letra: Math.min(
        LIMITES.letra.max,
        Math.max(LIMITES.letra.min, bloque.letra + cuanto),
      ),
    });
  return (
    <div className="space-y-2 pb-2 pl-10">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex items-center text-xs text-slate-600">
          <span className="w-8">{que}</span>
          <BotonChico
            etiqueta={`${que} más chica: ${nombre}`.replace(
              "Alto más chica",
              "Menos alto",
            )}
            disabled={bloque.letra <= LIMITES.letra.min}
            onClick={() => paso(-10)}
          >
            <Minus size={14} />
          </BotonChico>
          <output className="w-11 text-center font-semibold tabular-nums text-slate-800">
            {bloque.letra} %
          </output>
          <BotonChico
            etiqueta={`${que} más grande: ${nombre}`.replace(
              "Alto más grande",
              "Más alto",
            )}
            disabled={bloque.letra >= LIMITES.letra.max}
            onClick={() => paso(10)}
          >
            <Plus size={14} />
          </BotonChico>
        </div>
        {!(tipo === "logo" && logoJunto(diseno)) && (
          <div className="flex items-center gap-0.5">
            {conLetra && (
              <Marca
                nombre={`Negrita: ${nombre}`}
                activa={bloque.negrita}
                onClick={() => onBloque({ negrita: !bloque.negrita })}
              >
                <Bold size={15} />
              </Marca>
            )}
            {tipo !== "barras" &&
              ALINEACIONES.map((a) => (
                <Marca
                  key={a.valor}
                  nombre={`${a.nombre}: ${nombre}`}
                  activa={bloque.alinear === a.valor}
                  onClick={() => onBloque({ alinear: a.valor })}
                >
                  {a.icono}
                </Marca>
              ))}
            <Marca
              nombre={`Medio renglón, al lado de otro igual: ${nombre}`}
              activa={bloque.mitad}
              onClick={() => onBloque({ mitad: !bloque.mitad })}
            >
              <Columns2 size={15} />
            </Marca>
          </div>
        )}
      </div>
      {conLetra && (
        <Segmentos
          etiqueta="Destacar"
          valor={bloque.destacar}
          opciones={[
            { value: "no", label: "No" },
            { value: "color", label: "Color" },
            { value: "franja", label: "Franja" },
            { value: "pastilla", label: "Pastilla" },
          ]}
          onCambiar={(destacar) => onBloque({ destacar })}
        />
      )}
      {(tipo === "logo" || tipo === "empresa") && (
        <Segmentos
          etiqueta="Logo y nombre de tu empresa"
          valor={logoJunto(diseno) ?? "no"}
          opciones={[
            { value: "no", label: "Separados" },
            { value: "lado", label: "Juntos" },
            { value: "arriba", label: "Logo arriba" },
          ]}
          onCambiar={(logoConNombre) =>
            onDiseno({
              logoConNombre,
              // Para ir juntos tienen que estar los dos.
              ...(logoConNombre !== "no" && {
                bloques: diseno.bloques.map((b) =>
                  b.tipo === "logo" || b.tipo === "empresa"
                    ? { ...b, visible: true }
                    : b,
                ),
              }),
            })
          }
        />
      )}
      {tipo === "nombre" && (
        <Segmentos
          etiqueta="Hasta cuántos renglones"
          valor={diseno.renglones}
          opciones={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))}
          onCambiar={(renglones) => onDiseno({ renglones })}
        />
      )}
      {tipo === "precio" && (
        <Segmentos<LugarDelPrecio | "">
          etiqueta="Dónde va"
          valor={lugarDelPrecio(bloquesConLugar(diseno))}
          opciones={LUGARES_DEL_PRECIO.filter(
            ({ value }) =>
              (value !== "nombre" && value !== "numero") ||
              diseno.bloques.some(
                (b) =>
                  b.visible &&
                  b.tipo === (value === "nombre" ? "nombre" : "codigo"),
              ),
          )}
          onCambiar={(lugar) =>
            lugar &&
            onDiseno({
              bloques: reordenar(diseno, (b) => ubicarPrecio(b, lugar)),
            })
          }
        />
      )}
      {tipo === "precio" && (
        <Segmentos
          etiqueta="Precios redondos"
          valor={diseno.centavos ? "si" : "no"}
          opciones={[
            { value: "no", label: "$ 1.500" },
            { value: "si", label: "$ 1.500,00" },
          ]}
          onCambiar={(valor) => onDiseno({ centavos: valor === "si" })}
        />
      )}
      {tipo === "texto" && (
        <CampoTexto
          etiqueta="Qué dice"
          valor={diseno.texto}
          max={LIMITES.texto}
          placeholder="Ej.: Precio contado"
          onCambiar={(texto) => onDiseno({ texto })}
        />
      )}
    </div>
  );
}

const CAMPOS_DE_MEDIDA = [
  { clave: "ancho", nombre: "Ancho" },
  { clave: "alto", nombre: "Alto" },
  { clave: "margen", nombre: "Margen de la hoja" },
  { clave: "separacion", nombre: "Separación" },
] as const;

function Medida({
  medida,
  onCambio,
}: {
  medida: MedidaDeEtiqueta;
  onCambio: (medida: MedidaDeEtiqueta) => void;
}) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        {CAMPOS_DE_MEDIDA.map(({ clave, nombre }) => (
          <Milimetros
            key={clave}
            nombre={nombre}
            valor={medida[clave]}
            {...LIMITES[clave]}
            onCambio={(valor) => onCambio({ ...medida, [clave]: valor })}
          />
        ))}
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        En milímetros, sobre una hoja A4. Sirve para planchas de etiquetas
        autoadhesivas: copiá las medidas de la caja.
      </p>
    </div>
  );
}

function Milimetros({
  nombre,
  valor,
  min,
  max,
  onCambio,
}: {
  nombre: string;
  valor: number;
  min: number;
  max: number;
  onCambio: (valor: number) => void;
}) {
  // Mientras se escribe queda lo escrito; vale cuando está entre los límites.
  const [escrito, setEscrito] = useState<string>();
  const leer = (texto: string) =>
    Math.round(Number.parseFloat(texto.replace(",", ".")) * 10) / 10;
  const entra = (n: number) => n >= min && n <= max;
  return (
    <label className="block text-sm text-slate-600">
      {nombre}
      <input
        inputMode="decimal"
        value={escrito ?? valor.toLocaleString("es-AR")}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const texto = e.target.value.replace(/[^\d.,]/g, "");
          setEscrito(texto);
          if (entra(leer(texto))) onCambio(leer(texto));
        }}
        onBlur={() => {
          const n = escrito === undefined ? Number.NaN : leer(escrito);
          if (!Number.isNaN(n) && !entra(n))
            onCambio(Math.min(max, Math.max(min, n)));
          setEscrito(undefined);
        }}
        className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums"
      />
    </label>
  );
}
