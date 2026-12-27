import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Barcode,
  Bold,
  Building2,
  Columns2,
  Hash,
  Image,
  Minus,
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
  LIMITES_DE_ETIQUETA as LIMITES,
  type AlineacionDeEtiqueta,
  type BloqueDeEtiqueta,
  type EstiloDeBloque,
  type MedidaDeEtiqueta,
  type PlantillaDeEtiqueta,
} from "@gestion/contracts";
import { Boton } from "./boton";
import { BotonChico, CampoTexto, Segmentos } from "./catalogo-diseno-piezas";
import { FilaConLlave } from "./fila-con-llave";
import { IconoLaboratorio } from "./icono-laboratorio";
import {
  barraMasFina,
  medidasDeEtiqueta,
  muestraDeEtiquetaHtml,
  porHoja,
  seSaleDeLaEtiqueta,
  type NegocioDeEtiqueta,
  type ProductoDeEtiqueta,
} from "./lib/barcode-labels";
import {
  DISENOS_LISTOS,
  lugarDelPrecio,
  LUGARES_DEL_PRECIO,
  moverBloque,
  NOMBRE_DE_BLOQUE,
  PLANTILLA_INICIAL,
  problemaDelDiseno,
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
const PX_POR_MM = 96 / 25.4;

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
  const visible = (tipo: BloqueDeEtiqueta) =>
    diseno.bloques.some((b) => b.tipo === tipo && b.visible);
  const avisos = [
    problema,
    noEntra &&
      "Con un nombre largo no entra todo: achicá la letra, apagá un dato o usá una etiqueta más grande.",
    fina !== undefined &&
      fina < 0.245 &&
      "Las barras quedan muy finas y muchos lectores no las leen: usá una etiqueta más ancha o dejalas en un renglón entero.",
    !visible("barras") && "Sin el código de barras no se puede escanear.",
    visible("logo") &&
      negocio.logo === null &&
      "Tu empresa no tiene logo cargado: subilo en Organización, en Logo del ticket.",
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
      className="m-auto h-[min(94dvh,860px)] w-[min(1000px,calc(100vw-24px))] max-w-none overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-xl backdrop:bg-velo/40"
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
                  if (documento) setNoEntra(seSaleDeLaEtiqueta(documento));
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
            <Parte titulo="Empezar de un diseño">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {DISENOS_LISTOS.map((listo) => (
                  <button
                    key={listo.nombre}
                    type="button"
                    onClick={() =>
                      cambiar({
                        bloques: listo.bloques,
                        renglones: listo.renglones,
                      })
                    }
                    className="h-10 rounded-xl border border-slate-200 bg-white px-2 hover:border-marca-908 hover:bg-marca-970"
                  >
                    <span className="block truncate text-sm font-medium text-slate-700">
                      {listo.nombre}
                    </span>
                  </button>
                ))}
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
                        ([-1, 1] as const).map((paso) => {
                          const movidos = moverBloque(
                            diseno.bloques,
                            bloque.tipo,
                            paso,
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
            <Parte titulo="Medida y estilo">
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
                  etiqueta="Borde"
                  valor={diseno.borde}
                  opciones={[
                    { value: "corte", label: "Para recortar" },
                    { value: "linea", label: "Línea" },
                    { value: "redondeado", label: "Redondeado" },
                    { value: "ninguno", label: "Sin borde" },
                  ]}
                  onCambiar={(borde) => cambiar({ borde })}
                />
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
                  await guardar({ ...diseno, texto: diseno.texto.trim() });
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
      </div>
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
          valor={lugarDelPrecio(diseno.bloques)}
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
            lugar && onDiseno({ bloques: ubicarPrecio(diseno.bloques, lugar) })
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
