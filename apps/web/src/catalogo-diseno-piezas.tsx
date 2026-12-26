import { useTextosDelRubro } from "./lib/empresas";
import { useContext, useId, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  Ban,
  FileText,
  FileUp,
  Globe,
  Link2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type {
  ColorDiseno,
  ColorPropioDiseno,
  DestinoDiseno,
  FondoMenuDiseno,
  IconoDiseno,
} from "@gestion/contracts";
import { ICONOS_DISENO, LIMITES_DISENO } from "@gestion/contracts";

import { Boton } from "./boton";
import { ElegirVarios, ListaParaMarcar } from "./catalogo-vitrina";
import { confirmadoVacio } from "./lib/opciones-destino";
import { ICONO_DISENO } from "./iconos-diseno";
import { alternarElegido } from "./lib/catalogo-banners";
import {
  COLORES,
  COLORES_MENU,
  destinoNuevo,
  esColorPropio,
  faltaEnDestino,
  NOMBRE_ICONO,
  PAGINAS,
  tipoDeDestino,
  TIPOS_DE_DESTINO,
  type TipoDestinoEditor,
} from "./lib/catalogo-diseno";
import { Ayuda } from "./ayuda";
import { ProductFilterSelect } from "./product-filter-select";
import { campo, EditorContexto } from "./lib/editor-diseno-contexto";

/**
 * Piezas del editor del diseño propio del catálogo (SISTEMA-139): campos,
 * elegir imagen, ícono, color y a dónde lleva cada elemento.
 */

/** Etiqueta con su ayuda y el campo abajo. */
/**
 * El nombre de una opción con su "?" (pedido del usuario: que cada opción
 * explique para qué sirve y qué cambia en el catálogo).
 */
export function Rotulo({
  etiqueta,
  explica,
  htmlFor,
}: {
  etiqueta: string;
  explica?: string;
  htmlFor?: string;
}) {
  return (
    <span className="flex items-center gap-1.5">
      {htmlFor ? <label htmlFor={htmlFor}>{etiqueta}</label> : etiqueta}
      {explica ? <Ayuda titulo={etiqueta}>{explica}</Ayuda> : null}
    </span>
  );
}

export function Campo({
  etiqueta,
  ayuda,
  explica,
  children,
  className = "",
}: {
  etiqueta: string;
  ayuda?: string;
  /** Explicación del "?". */
  explica?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`text-sm font-medium text-slate-700 ${className}`}>
      <Rotulo etiqueta={etiqueta} explica={explica} />
      {ayuda ? (
        <span className="block text-xs font-normal text-slate-500">
          {ayuda}
        </span>
      ) : null}
      <div className="mt-1 font-normal">{children}</div>
    </div>
  );
}

export function CampoTexto({
  etiqueta,
  ayuda,
  explica,
  valor,
  onCambiar,
  max,
  placeholder,
  className,
}: {
  etiqueta: string;
  ayuda?: string;
  explica?: string;
  valor: string;
  onCambiar: (valor: string) => void;
  max: number;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={`text-sm font-medium text-slate-700 ${className ?? ""}`}>
      <Rotulo etiqueta={etiqueta} explica={explica} htmlFor={id} />
      {ayuda ? (
        <span className="block text-xs font-normal text-slate-500">
          {ayuda}
        </span>
      ) : null}
      <input
        id={id}
        className={`${campo} mt-1 font-normal`}
        value={valor}
        maxLength={max}
        placeholder={placeholder}
        onChange={(event) => onCambiar(event.target.value)}
      />
    </div>
  );
}

export function AreaTexto({
  etiqueta,
  ayuda,
  explica,
  valor,
  onCambiar,
  max,
  placeholder,
  filas = 4,
}: {
  etiqueta: string;
  ayuda?: string;
  explica?: string;
  valor: string;
  onCambiar: (valor: string) => void;
  max: number;
  placeholder?: string;
  filas?: number;
}) {
  const id = useId();
  return (
    <div className="text-sm font-medium text-slate-700">
      <Rotulo etiqueta={etiqueta} explica={explica} htmlFor={id} />
      {ayuda ? (
        <span className="block text-xs font-normal text-slate-500">
          {ayuda}
        </span>
      ) : null}
      <textarea
        id={id}
        rows={filas}
        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
        value={valor}
        maxLength={max}
        placeholder={placeholder}
        onChange={(event) => onCambiar(event.target.value)}
      />
      <span className="block text-right text-[11px] font-normal tabular-nums text-slate-400">
        {valor.length} / {max}
      </span>
    </div>
  );
}

/** Opciones cortas en fila, una elegida (como pestañas chicas). */
export function Segmentos<T extends string | number>({
  etiqueta,
  explica,
  valor,
  opciones,
  onCambiar,
}: {
  etiqueta: string;
  explica?: string;
  valor: T;
  opciones: { value: T; label: string }[];
  onCambiar: (valor: T) => void;
}) {
  return (
    <div className="text-sm font-medium text-slate-700">
      <Rotulo etiqueta={etiqueta} explica={explica} />
      <div
        role="radiogroup"
        aria-label={etiqueta}
        className="mt-1 flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1"
      >
        {opciones.map((opcion) => {
          const activa = opcion.value === valor;
          return (
            <button
              key={String(opcion.value)}
              type="button"
              role="radio"
              aria-checked={activa}
              onClick={() => onCambiar(opcion.value)}
              className={`min-w-0 flex-1 rounded-lg px-2.5 py-1.5 ${
                activa
                  ? "bg-white text-marca-535 shadow-sm ring-1 ring-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span className="block truncate text-xs font-semibold">
                {opcion.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Interruptor con texto y ayuda (como los de la configuración). */
export function Llave({
  etiqueta,
  ayuda,
  explica,
  valor,
  onCambiar,
}: {
  etiqueta: string;
  ayuda?: string;
  explica?: string;
  valor: boolean;
  onCambiar: (valor: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <span className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
          <label htmlFor={id} className="cursor-pointer">
            {etiqueta}
          </label>
          {explica ? <Ayuda titulo={etiqueta}>{explica}</Ayuda> : null}
        </span>
        {ayuda ? (
          <label
            htmlFor={id}
            className="block cursor-pointer text-xs text-slate-500"
          >
            {ayuda}
          </label>
        ) : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={valor}
        onClick={() => onCambiar(!valor)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          valor ? "bg-teal-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${
            valor ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

/** Los banners listos que trae cada diseño (SISTEMA-194). */
export function LlaveBannersDeEjemplo({
  valor,
  onCambiar,
}: {
  valor: boolean;
  onCambiar: (valor: boolean) => void;
}) {
  return (
    <Llave
      etiqueta="Imágenes de ejemplo"
      ayuda="Se ven sólo hasta que cargues las tuyas."
      explica="Tres banners listos y un dibujo en cada tarjeta sin foto, con los colores de tu empresa, para que el catálogo luzca completo desde el principio. Apagadas y sin banners propios, el carrusel no se ve."
      valor={valor}
      onCambiar={onCambiar}
    />
  );
}

/** Imagen subida para el diseño: la muestra y deja cambiarla o sacarla. */
export function ElegirImagen({
  etiqueta,
  ayuda,
  explica = "Subí una imagen JPG, PNG o WebP. Se achica sola para que el catálogo cargue rápido. Los PNG con fondo transparente (logos) mantienen la transparencia.",
  imagen,
  onCambiar,
  proporcion = "aspect-[16/9]",
  ajuste = "object-contain",
  opcional = true,
}: {
  etiqueta: string;
  ayuda?: string;
  explica?: string;
  imagen: string | null;
  onCambiar: (imagen: string | null) => void;
  proporcion?: string;
  /**
   * Cómo entra la imagen en la muestra: entera (de siempre) o recortada como
   * en el catálogo, para ver de antemano qué parte se va a ver.
   */
  ajuste?: string;
  opcional?: boolean;
}) {
  const { subirImagen, urlImagen } = useContext(EditorContexto);
  const archivo = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const elegir = async (file: File | undefined) => {
    if (!file) return;
    setSubiendo(true);
    setError("");
    try {
      onCambiar(await subirImagen(file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSubiendo(false);
      if (archivo.current) archivo.current.value = "";
    }
  };
  return (
    <div className="text-sm font-medium text-slate-700">
      <Rotulo etiqueta={etiqueta} explica={explica} />
      {ayuda ? (
        <span className="block text-xs font-normal text-slate-500">
          {ayuda}
        </span>
      ) : null}
      <input
        ref={archivo}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={etiqueta}
        className="hidden"
        onChange={(event) => void elegir(event.target.files?.[0])}
      />
      <div className="mt-1 flex items-center gap-3">
        <button
          type="button"
          disabled={subiendo}
          onClick={() => archivo.current?.click()}
          aria-label={imagen ? `Cambiar ${etiqueta}` : `Elegir ${etiqueta}`}
          className={`relative grid w-32 shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-200 hover:ring-teal-400 ${proporcion}`}
        >
          {imagen ? (
            <img
              src={urlImagen(imagen)}
              alt=""
              className={`absolute inset-0 size-full ${ajuste}`}
            />
          ) : (
            <FileUp size={20} aria-hidden className="text-slate-400" />
          )}
        </button>
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <Boton
            variante="suave"
            icono={<FileUp size={15} />}
            disabled={subiendo}
            onClick={() => archivo.current?.click()}
          >
            {subiendo ? "Subiendo…" : imagen ? "Cambiar" : "Elegir imagen"}
          </Boton>
          {imagen && opcional ? (
            <button
              type="button"
              onClick={() => onCambiar(null)}
              className="text-xs text-slate-500 underline-offset-2 hover:text-rose-700 hover:underline"
            >
              <span className="text-xs">Sacar la imagen</span>
            </button>
          ) : null}
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-1 text-xs font-normal text-rose-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Grilla de íconos para un acceso rápido. */
export function ElegirIcono<T extends IconoDiseno | null>({
  valor,
  onCambiar,
  permitirNinguno = false,
  explica = "El dibujito que acompaña al acceso. Tocalo para ver todos y elegir otro.",
  imagen = null,
  onImagen,
}: {
  valor: T;
  onCambiar: (icono: T) => void;
  /** Ofrece "Sin ícono" (sólo si el valor puede ser null). */
  permitirNinguno?: T extends null ? boolean : false;
  explica?: string;
  /** Ícono propio subido (id de imagen); va en lugar del de la lista. */
  imagen?: string | null;
  /** Con esto se ofrece "Subir mi ícono". */
  onImagen?: (imagen: string | null) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const { subirImagen, urlImagen } = useContext(EditorContexto);
  const archivo = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const subir = async (file: File | undefined) => {
    if (!file || !onImagen) return;
    setSubiendo(true);
    setError("");
    try {
      onImagen(await subirImagen(file));
      setAbierto(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSubiendo(false);
      if (archivo.current) archivo.current.value = "";
    }
  };
  const elegido: IconoDiseno | null = valor;
  const Actual = elegido ? ICONO_DISENO[elegido] : null;
  return (
    <div className="text-sm font-medium text-slate-700">
      <Rotulo etiqueta="Ícono" explica={explica} />
      <div className="mt-1">
        <button
          type="button"
          aria-expanded={abierto}
          onClick={() => setAbierto(!abierto)}
          className="flex h-10 items-center gap-2 rounded-xl px-2 ring-1 ring-slate-200 hover:ring-teal-400"
        >
          <span className="grid size-7 place-items-center rounded-lg bg-marca-970 text-marca-535">
            {imagen ? (
              <img
                src={urlImagen(imagen)}
                alt=""
                className="size-5 object-contain"
              />
            ) : Actual ? (
              <Actual size={17} aria-hidden />
            ) : (
              <Ban size={15} aria-hidden className="text-slate-400" />
            )}
          </span>
          <span className="pr-1 text-sm">
            {imagen
              ? "Tu ícono"
              : elegido
                ? NOMBRE_ICONO[elegido]
                : "Sin ícono"}
          </span>
        </button>
        {abierto ? (
          <div
            role="radiogroup"
            aria-label="Íconos"
            className="mt-2 grid grid-cols-7 gap-1 rounded-xl bg-slate-50 p-2 ring-1 ring-slate-200"
          >
            {permitirNinguno ? (
              <button
                type="button"
                role="radio"
                aria-checked={valor === null && !imagen}
                title="Sin ícono"
                aria-label="Sin ícono"
                onClick={() => {
                  onCambiar(null as T);
                  onImagen?.(null);
                  setAbierto(false);
                }}
                className={`grid aspect-square place-items-center rounded-lg ${
                  valor === null && !imagen
                    ? "bg-white text-marca-535 ring-2 ring-teal-600"
                    : "text-slate-400 hover:bg-white"
                }`}
              >
                <Ban size={18} aria-hidden />
              </button>
            ) : null}
            {ICONOS_DISENO.map((icono) => {
              const Icono = ICONO_DISENO[icono];
              const activo = !imagen && icono === valor;
              return (
                <button
                  key={icono}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  title={NOMBRE_ICONO[icono]}
                  aria-label={NOMBRE_ICONO[icono]}
                  onClick={() => {
                    onCambiar(icono as T);
                    setAbierto(false);
                  }}
                  className={`grid aspect-square place-items-center rounded-lg ${
                    activo
                      ? "bg-white text-marca-535 ring-2 ring-teal-600"
                      : "text-slate-600 hover:bg-white"
                  }`}
                >
                  <Icono size={18} aria-hidden />
                </button>
              );
            })}
            {onImagen ? (
              <div className="col-span-full mt-1 flex flex-col gap-1.5 border-t border-slate-200 pt-2">
                <input
                  ref={archivo}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  aria-label="Subir mi ícono"
                  onChange={(event) => void subir(event.target.files?.[0])}
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={subiendo}
                    onClick={() => archivo.current?.click()}
                    className="flex h-9 flex-1 items-center justify-center gap-2 rounded-lg bg-white text-sm font-semibold text-marca-535 ring-1 ring-slate-200 hover:ring-teal-400 disabled:opacity-50"
                  >
                    <FileUp size={15} aria-hidden />
                    {subiendo
                      ? "Subiendo…"
                      : imagen
                        ? "Cambiar mi ícono"
                        : "Subir mi ícono"}
                  </button>
                  {imagen ? (
                    <button
                      type="button"
                      onClick={() => {
                        onImagen(null);
                        setAbierto(false);
                      }}
                      className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm text-slate-600 ring-1 ring-slate-200 hover:bg-white hover:text-rose-600"
                    >
                      <Trash2 size={15} aria-hidden />
                      Quitar
                    </button>
                  ) : null}
                </div>
                <p className="text-xs font-normal text-slate-500">
                  Un PNG cuadrado con fondo transparente queda mejor. Se ve
                  chiquito, al lado del texto.
                </p>
                {error ? (
                  <p className="text-xs font-normal text-rose-700">{error}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Colores de la paleta de la farmacia, como pastillas. */
/**
 * "Otro color" (SISTEMA-140, libertad completa en el catálogo): cualquier
 * color, con el selector del navegador. Sin color elegido se ve un arcoíris;
 * con uno, ese color.
 */
export function OtroColor({
  valor,
  onCambiar,
  etiqueta = "Otro color",
  className = "size-8 rounded-full",
}: {
  /** El color propio elegido; null si hoy va uno de la paleta. */
  valor: ColorPropioDiseno | null;
  onCambiar: (color: ColorPropioDiseno) => void;
  etiqueta?: string;
  className?: string;
}) {
  return (
    <label
      title={valor ? `${etiqueta}: ${valor}` : etiqueta}
      className={`relative inline-block shrink-0 cursor-pointer overflow-hidden ${className} ${
        valor
          ? "outline-2 outline-offset-2 outline-teal-600"
          : "bg-gradient-to-br from-rose-500 via-amber-300 to-sky-500 ring-1 ring-slate-200"
      }`}
      // El color que eligió la farmacia: el único lugar con un color suelto.
      style={valor ? { backgroundColor: valor } : undefined}
    >
      <input
        type="color"
        aria-label={etiqueta}
        value={valor ?? "#0f766e"}
        onChange={(event) =>
          onCambiar(event.target.value.toLowerCase() as ColorPropioDiseno)
        }
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </label>
  );
}

export function ElegirColor({
  valor,
  onCambiar,
}: {
  valor: ColorDiseno | ColorPropioDiseno;
  onCambiar: (color: ColorDiseno | ColorPropioDiseno) => void;
}) {
  return (
    <div className="text-sm font-medium text-slate-700">
      <Rotulo
        etiqueta="Color"
        explica="Color de fondo de la tarjeta cuando no tiene imagen (o mientras carga). Los primeros son los colores del catálogo; el último, cualquier color que quieras."
      />
      <div
        role="radiogroup"
        aria-label="Color"
        className="mt-1.5 flex flex-wrap gap-2"
      >
        {COLORES.map((color) => (
          <button
            key={color.value}
            type="button"
            role="radio"
            aria-checked={color.value === valor}
            title={color.label}
            aria-label={color.label}
            onClick={() => onCambiar(color.value)}
            className={`size-8 rounded-full ${color.clase} ${
              color.value === valor
                ? "outline-2 outline-offset-2 outline-teal-600"
                : ""
            }`}
          />
        ))}
        <OtroColor
          valor={esColorPropio(valor) ? valor : null}
          onCambiar={onCambiar}
        />
      </div>
    </div>
  );
}

const NOMBRE_DESTINO = {
  LABORATORY: "Laboratorios",
  CATEGORY: "Categorías",
  PRODUCT: "Productos",
} as const;

/** "Al tocarlo lleva a": el tipo y lo que hay que completar de cada uno. */
export function EditorDestino({
  destino,
  onCambiar,
  etiqueta = "Al tocarlo lleva a",
  explica = "Qué pasa cuando el cliente lo toca: ir a una página del catálogo, ver ciertos productos (ofertas, categorías, laboratorios, una búsqueda), abrir una ventanita con un texto (por ejemplo, medios de pago) o abrir otra página web.",
  soloValores = false,
}: {
  destino: DestinoDiseno;
  onCambiar: (destino: DestinoDiseno) => void;
  etiqueta?: string;
  explica?: string;
  /** Sin elegir el tipo (ya elegido afuera): sólo qué ofertas, cuáles, qué texto. */
  soloValores?: boolean;
}) {
  const t = useTextosDelRubro();
  const { opciones, productos } = useContext(EditorContexto);
  const tipo = tipoDeDestino(destino);
  const falta = faltaEnDestino(destino);
  return (
    <div className="flex flex-col gap-2">
      {!soloValores ? (
        <Campo etiqueta={etiqueta} explica={t(explica)}>
          <ProductFilterSelect
            compact
            flotante
            label={etiqueta}
            value={tipo}
            icon={<Link2 size={16} aria-hidden />}
            options={TIPOS_DE_DESTINO.map((opcion) => ({
              ...opcion,
              label: t(opcion.label),
            }))}
            onChange={(valor) =>
              onCambiar(destinoNuevo(valor as TipoDestinoEditor))
            }
          />
        </Campo>
      ) : null}
      {destino?.tipo === "PAGINA" ? (
        <ProductFilterSelect
          compact
          flotante
          label="Página"
          value={destino.pagina}
          icon={<FileText size={16} aria-hidden />}
          options={PAGINAS}
          onChange={(pagina) =>
            onCambiar({
              tipo: "PAGINA",
              pagina: pagina as (typeof PAGINAS)[number]["value"],
            })
          }
        />
      ) : null}
      {destino?.tipo === "ALL_OFFERS" || destino?.tipo === "OFFER" ? (
        <ListaParaMarcar
          etiqueta="Ofertas"
          todas={destino.tipo === "ALL_OFFERS"}
          onTodas={(todas) =>
            onCambiar(
              todas ? { tipo: "ALL_OFFERS" } : { tipo: "OFFER", valores: [] },
            )
          }
          textoTodas="Todas las ofertas"
          ayudaTodas="El apartado Ofertas, con las vigentes en cada momento."
          opciones={opciones.OFFER}
          elegidos={destino.tipo === "OFFER" ? destino.valores : []}
          onAlternar={(id) =>
            onCambiar({
              tipo: "OFFER",
              valores: alternarElegido(
                destino.tipo === "OFFER" ? destino.valores : [],
                id,
              ),
            })
          }
          vacio="No hay ofertas del catálogo online. Creá una en Ofertas con canal Catálogo online o Ambos."
        />
      ) : null}
      {destino?.tipo === "LABORATORY" ||
      destino?.tipo === "CATEGORY" ||
      destino?.tipo === "PRODUCT" ? (
        destino.tipo === "PRODUCT" ||
        !confirmadoVacio(opciones[destino.tipo]) ? (
          <ElegirVarios
            buscador={destino.tipo === "PRODUCT" ? productos : undefined}
            etiqueta={t(NOMBRE_DESTINO[destino.tipo])}
            placeholder={
              destino.tipo === "PRODUCT"
                ? "Buscá por nombre o código y sumalo"
                : "Buscá por nombre y sumalo"
            }
            maxResults={destino.tipo === "PRODUCT" ? 50 : undefined}
            opciones={opciones[destino.tipo]}
            elegidos={destino.valores}
            onCambiar={(valores) => onCambiar({ tipo: destino.tipo, valores })}
          />
        ) : (
          <p className="text-xs text-amber-700">
            No hay ninguno cargado todavía.
          </p>
        )
      ) : null}
      {destino?.tipo === "SEARCH" ? (
        <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 focus-within:border-teal-500">
          <Search size={15} aria-hidden className="text-slate-400" />
          <input
            aria-label="Qué se busca"
            className="h-full w-full border-0 bg-transparent text-sm outline-none focus:shadow-none"
            value={destino.texto}
            maxLength={80}
            placeholder="protector solar"
            onChange={(event) =>
              onCambiar({ tipo: "SEARCH", texto: event.target.value })
            }
          />
        </label>
      ) : null}
      {destino?.tipo === "TEXTO" ? (
        <>
          <CampoTexto
            etiqueta="Título de la ventanita"
            valor={destino.titulo}
            max={LIMITES_DISENO.titulo}
            placeholder="Medios de pago"
            onCambiar={(titulo) => onCambiar({ ...destino, titulo })}
          />
          <AreaTexto
            etiqueta="Texto"
            ayuda="Dejá un renglón en blanco para separar párrafos."
            valor={destino.texto}
            max={LIMITES_DISENO.texto}
            placeholder="Aceptamos efectivo, transferencia y Mercado Pago."
            onCambiar={(texto) => onCambiar({ ...destino, texto })}
          />
        </>
      ) : null}
      {destino?.tipo === "ENLACE" ? (
        <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 focus-within:border-teal-500">
          <Globe size={15} aria-hidden className="text-slate-400" />
          <input
            aria-label="Dirección de la página"
            className="h-full w-full border-0 bg-transparent text-sm outline-none focus:shadow-none"
            value={destino.url}
            maxLength={LIMITES_DISENO.url}
            placeholder="https://wa.me/5491100000000"
            onChange={(event) =>
              onCambiar({ tipo: "ENLACE", url: event.target.value })
            }
          />
        </label>
      ) : null}
      {falta && tipo !== "OFERTAS" ? (
        <p className="text-xs text-amber-700">{falta}</p>
      ) : null}
      {falta && destino?.tipo === "OFFER" ? (
        <p className="text-xs text-amber-700">
          Marcá una oferta o Todas las ofertas.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Lista de elementos de una sección (accesos, tarjetas, marcas, banners):
 * cada uno en su tarjeta, con subir, bajar y borrar, y "Agregar" al final.
 */
export function ListaDeElementos<T>({
  elementos,
  max,
  nombre,
  nuevo,
  onCambiar,
  children,
}: {
  elementos: T[];
  max: number;
  /** "acceso", "tarjeta", "marca", "banner". */
  nombre: string;
  nuevo: () => T;
  onCambiar: (elementos: T[]) => void;
  children: (elemento: T, cambiar: (cambio: Partial<T>) => void) => ReactNode;
}) {
  const cambiarEn = (i: number, cambio: Partial<T>) =>
    onCambiar(elementos.map((e, j) => (j === i ? { ...e, ...cambio } : e)));
  const mover = (i: number, paso: -1 | 1) => {
    const copia = [...elementos];
    const [e] = copia.splice(i, 1);
    copia.splice(i + paso, 0, e as T);
    onCambiar(copia);
  };
  const boton =
    "grid size-7 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30";
  return (
    <div className="flex flex-col gap-2">
      {elementos.map((elemento, i) => (
        <div
          key={i}
          className="rounded-xl bg-slate-50/70 p-3 ring-1 ring-slate-200"
        >
          <div className="mb-2 flex items-center gap-1">
            <span className="mr-auto text-xs font-semibold uppercase tracking-wide text-slate-500">
              {nombre} {i + 1}
            </span>
            <button
              type="button"
              aria-label={`Subir ${nombre} ${i + 1}`}
              disabled={i === 0}
              onClick={() => mover(i, -1)}
              className={boton}
            >
              <ArrowUp size={15} aria-hidden />
            </button>
            <button
              type="button"
              aria-label={`Bajar ${nombre} ${i + 1}`}
              disabled={i === elementos.length - 1}
              onClick={() => mover(i, 1)}
              className={boton}
            >
              <ArrowDown size={15} aria-hidden />
            </button>
            <button
              type="button"
              aria-label={`Borrar ${nombre} ${i + 1}`}
              onClick={() => onCambiar(elementos.filter((_, j) => j !== i))}
              className={`${boton} hover:bg-rose-50 hover:text-rose-700`}
            >
              <Trash2 size={15} aria-hidden />
            </button>
          </div>
          <div className="flex flex-col gap-3">
            {children(elemento, (cambio) => cambiarEn(i, cambio))}
          </div>
        </div>
      ))}
      {elementos.length < max ? (
        <button
          type="button"
          onClick={() => onCambiar([...elementos, nuevo()])}
          className="flex h-10 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 text-slate-600 hover:border-teal-400 hover:text-marca-535"
        >
          <Plus size={16} aria-hidden />
          <span className="text-sm font-medium">Agregar {nombre}</span>
        </button>
      ) : (
        <p className="text-xs text-slate-500">Llegaste al máximo de {max}.</p>
      )}
    </div>
  );
}

/** Botón chico de una fila (ícono solo, con su nombre para leer). */
export function BotonChico({
  etiqueta,
  onClick,
  children,
  peligro = false,
  disabled = false,
  activo = false,
}: {
  etiqueta: string;
  onClick: () => void;
  children: ReactNode;
  peligro?: boolean;
  disabled?: boolean;
  activo?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={`grid size-8 shrink-0 place-items-center rounded-lg disabled:opacity-30 ${
        peligro
          ? "text-slate-500 hover:bg-rose-50 hover:text-rose-700"
          : activo
            ? "text-marca-535 hover:bg-marca-970"
            : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

/** Un grupo de opciones con su título. */
export function Grupo({
  titulo,
  explica,
  onActivar,
  children,
}: {
  titulo: string;
  explica?: string;
  /** Al tocar algo del grupo (para remarcar esa parte en la vista previa). */
  onActivar?: () => void;
  children: ReactNode;
}) {
  return (
    <section
      onPointerDownCapture={onActivar}
      onFocusCapture={onActivar}
      className="flex flex-col gap-3 rounded-xl p-3 ring-1 ring-slate-200"
    >
      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {titulo}
        {explica ? <Ayuda titulo={titulo}>{explica}</Ayuda> : null}
      </h3>
      {children}
    </section>
  );
}

/** Color de la barra del menú: muestras de la paleta de la farmacia. */
export function ElegirColorMenu({
  valor,
  onCambiar,
  etiqueta = "Color de la barra",
  explica = "El color de la barra del menú. Son los colores de tu empresa; con los oscuros, los enlaces van en blanco.",
}: {
  valor: FondoMenuDiseno | ColorPropioDiseno;
  onCambiar: (valor: FondoMenuDiseno | ColorPropioDiseno) => void;
  etiqueta?: string;
  explica?: string;
}) {
  const propio = esColorPropio(valor) ? valor : null;
  return (
    <div className="text-sm font-medium text-slate-700">
      <Rotulo etiqueta={etiqueta} explica={explica} />
      <div
        role="radiogroup"
        aria-label={etiqueta}
        className="mt-1 grid grid-cols-3 gap-2"
      >
        {COLORES_MENU.map((color) => {
          const activo = color.value === valor;
          return (
            <button
              key={color.value}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => onCambiar(color.value)}
              className={`flex items-center gap-2 rounded-xl p-2 text-left ring-1 ${
                activo
                  ? "bg-marca-970 ring-2 ring-teal-600"
                  : "ring-slate-200 hover:ring-slate-300"
              }`}
            >
              <span
                aria-hidden
                className={`h-5 w-7 shrink-0 rounded-md ${color.clase}`}
              />
              <span className="truncate text-xs font-semibold text-slate-700">
                {color.label}
              </span>
            </button>
          );
        })}
        {/* Cualquier color (SISTEMA-140). */}
        <div
          className={`flex items-center gap-2 rounded-xl p-2 ring-1 ${
            propio
              ? "bg-marca-970 ring-2 ring-teal-600"
              : "ring-slate-200 hover:ring-slate-300"
          }`}
        >
          <OtroColor
            valor={propio}
            onCambiar={onCambiar}
            etiqueta={`${etiqueta}: otro color`}
            className="h-5 w-7 rounded-md"
          />
          <span className="truncate text-xs font-semibold text-slate-700">
            {propio ? propio : "Otro"}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Un botón que se prende y se apaga, con lo que dice y a dónde lleva. */
export function EditorBoton({
  boton,
  onCambiar,
  etiqueta = "Con botón",
  explica = "Agrega un botón que lleva a donde elijas.",
}: {
  boton: { texto: string; destino: DestinoDiseno } | null | undefined;
  onCambiar: (boton: { texto: string; destino: DestinoDiseno } | null) => void;
  etiqueta?: string;
  explica?: string;
}) {
  return (
    <>
      <Llave
        etiqueta={etiqueta}
        explica={explica}
        valor={Boolean(boton)}
        onCambiar={(con) =>
          onCambiar(con ? { texto: "Ver más", destino: null } : null)
        }
      />
      {boton ? (
        <>
          <CampoTexto
            etiqueta="Texto del botón"
            explica="Lo que dice el botón, por ejemplo “Ver más” o “Comprar ahora”."
            valor={boton.texto}
            max={LIMITES_DISENO.textoCorto}
            onCambiar={(texto) => onCambiar({ ...boton, texto })}
          />
          <EditorDestino
            destino={boton.destino}
            onCambiar={(destino) => onCambiar({ ...boton, destino })}
          />
        </>
      ) : null}
    </>
  );
}
