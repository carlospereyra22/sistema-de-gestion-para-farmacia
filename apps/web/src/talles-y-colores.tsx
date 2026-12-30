import {
  Fragment,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { EmpresasContext } from "./lib/empresas";
import { Check, Percent, Plus, Shirt, X } from "lucide-react";

import { Boton } from "./boton";
import { ConAyuda } from "./finanzas/piezas";
import type { AlicuotaIva } from "@gestion/fiscal";
import type { PropuestaDeCodigo } from "./lib/api";
import {
  ALICUOTAS_CON_IVA,
  margenSobreCosto,
  porcentajeABps,
  precioDesdeMargen,
} from "./lib/costo-producto";
import { aCentavos, aTextoDeImporte } from "./lib/finanzas";
import type { Foto } from "./lib/fotos-del-producto";
import {
  alternarFuera,
  celdaDe,
  COMBINACIONES_MAXIMAS,
  claveDe,
  COLORES_SUGERIDOS,
  combinacionesNuevas,
  conCelda,
  conColor,
  conTalle,
  ejesDe,
  fotosDe,
  sinPropuesta,
  tallesSugeridos,
  textoDeCombinacion,
  unidadesDe,
  type BorradorDeModelo,
  type CombinacionGuardada,
} from "./lib/modelos";
import { MoneyInput } from "./money-input";
import { ProductFilterSelect } from "./product-filter-select";
import { ProductImageEditor } from "./product-image";

const AYUDA = {
  talles:
    "Tocá los que tenés. Si falta alguno, escribilo y tocá Agregar. Si es talle único, dejalo vacío y elegí sólo los colores.",
  colores:
    "El mismo modelo en otro color va acá. Si cambia el diseño, la tela o la estampa, cargalo como otro producto.",
  unidades:
    "Cuántas tenés de cada una. Se crean sólo las que tienen stock: las vacías no. Si después te entra otra, la sumás desde «Talles y colores» del producto.",
  combinaciones:
    "Se crean las marcadas. Si una no la trabajás, sacala con la cruz.",
  codigos:
    "Si la prenda ya trae código de barras, escribilo o pasalo por el lector. Si no, usá el interno.",
  fotos:
    "Tocá la foto de un renglón para subir las suyas: las toman los demás talles de ese color. Los que no tienen usan las «Fotos del producto».",
  precios:
    "Lo que cargás en «Todas» vale para todos los talles. Si alguno cuesta o vale distinto, escribilo en su renglón; si lo borrás, vuelve al de todas. Al cambiar el margen se calcula el precio. El IVA es uno solo.",
  internos:
    "Se crea solo y queda guardado con el producto. Sirve para imprimir la etiqueta y pasar la prenda por el lector. La que ya tenga código de barras usa ése.",
};

/** Interruptor del sistema con su texto. */
export function InterruptorDeModelo({
  etiqueta,
  checked,
  disabled,
  onChange,
}: {
  etiqueta: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="relative flex w-fit cursor-pointer items-center gap-2.5 text-sm text-slate-700 has-[:disabled]:cursor-default has-[:disabled]:opacity-60">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        className="peer sr-only"
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden
        className="relative h-5 w-9 shrink-0 rounded-full bg-slate-300 transition before:absolute before:left-0.5 before:top-0.5 before:size-4 before:rounded-full before:bg-blanco before:shadow-sm before:transition-transform peer-checked:bg-marca-535 peer-checked:before:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500 peer-focus-visible:ring-offset-2"
      />
      <span>{etiqueta}</span>
    </label>
  );
}

function Opciones({
  titulo,
  ayuda,
  ejemplo,
  elegidas,
  sugeridas,
  fijas,
  onAgregar,
  onQuitar,
}: {
  titulo: string;
  ayuda: string;
  ejemplo: string;
  elegidas: readonly string[];
  sugeridas: readonly string[];
  /** Ya guardadas en el modelo: no se sacan desde acá. */
  fijas: ReadonlySet<string>;
  onAgregar: (valor: string) => void;
  onQuitar: (valor: string) => void;
}) {
  const [otro, setOtro] = useState("");
  const agregar = () => {
    if (!otro.trim()) return;
    onAgregar(otro);
    setOtro("");
  };
  const igual = (a: string) => (b: string) =>
    a.toLowerCase() === b.toLowerCase();
  const visibles = [
    ...sugeridas,
    ...elegidas.filter((e) => e && !sugeridas.some(igual(e))),
  ];
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-medium text-slate-700">
        <ConAyuda titulo={titulo} ayuda={ayuda}>
          {titulo}
        </ConAyuda>
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {visibles.map((valor) => {
          const elegida = elegidas.some(igual(valor));
          return (
            <button
              key={valor}
              type="button"
              aria-pressed={elegida}
              disabled={fijas.has(valor.toLowerCase())}
              onClick={() => (elegida ? onQuitar(valor) : onAgregar(valor))}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 transition-colors disabled:cursor-default ${elegida ? "border-marca-908 bg-marca-970 text-marca-535" : "border-slate-200 bg-white text-slate-600 hover:border-marca-908 hover:text-marca-535"}`}
            >
              {elegida && <Check size={14} aria-hidden />}
              <span className="text-sm font-medium">{valor}</span>
            </button>
          );
        })}
        <span className="flex gap-1.5">
          <input
            aria-label={`Otro: ${titulo.toLowerCase()}`}
            value={otro}
            maxLength={40}
            placeholder={ejemplo}
            onChange={(e) => setOtro(e.target.value)}
            onKeyDown={(e) => {
              // Enter agrega el talle; no guarda el producto.
              if (e.key !== "Enter") return;
              e.preventDefault();
              agregar();
            }}
            className="h-9 w-32 rounded-lg border border-slate-300 px-3 text-sm placeholder:text-slate-400"
          />
          <button
            type="button"
            aria-label={`Agregar a ${titulo.toLowerCase()}`}
            disabled={!otro.trim()}
            onClick={agregar}
            className="grid size-9 place-items-center rounded-lg border border-slate-200 text-teal-700 hover:bg-marca-970 disabled:opacity-40"
          >
            <Plus size={16} />
          </button>
        </span>
      </div>
    </fieldset>
  );
}

/**
 * Talles, colores y la grilla con las unidades de cada combinación. La usan el
 * alta de un producto y «Talles y colores» de uno ya cargado.
 */
export function TallesYColores({
  valor,
  onChange,
  guardadas = [],
  precioMinor = null,
  iva,
  onIva,
  conCosto = false,
  fotosComunes = [],
  sucursal,
  costo,
  pedirCodigos,
  onCodigos,
}: {
  valor: BorradorDeModelo;
  onChange: (valor: BorradorDeModelo) => void;
  /** Las que el modelo ya tiene: se ven con su stock y no se cargan de nuevo. */
  guardadas?: readonly CombinacionGuardada[];
  /** En un modelo ya cargado, el precio que toman las nuevas. */
  precioMinor?: bigint | null;
  /** En un alta: con la fila «Todas» y su IVA. */
  iva?: AlicuotaIva;
  onIva?: (iva: AlicuotaIva) => void;
  /** Con permiso para ver costos: van también el costo y el margen. */
  conCosto?: boolean;
  /** «Fotos del producto»: las de las que no tienen propias. */
  fotosComunes?: readonly Foto[];
  sucursal: string;
  /** Aviso o campo del costo, cuando hay unidades. */
  costo?: ReactNode;
  /** Códigos internos nuevos, para mostrarlos antes de guardar. */
  pedirCodigos?: (
    cantidad: number,
    signal: AbortSignal,
  ) => Promise<PropuestaDeCodigo[]>;
  onCodigos?: (propuestas: Record<string, PropuestaDeCodigo>) => void;
}) {
  const yaCargadas = new Map(
    guardadas.map((g) => [
      claveDe({ talle: g.talle ?? "", color: g.color ?? "" }),
      g,
    ]),
  );
  const claves = new Set(yaCargadas.keys());
  // Con permiso de Inventario se cargan las unidades que ya hay.
  const pideUnidades = valor.soloConStock;
  const { talles, colores } = ejesDe(valor);
  const nuevas = combinacionesNuevas(valor, claves);
  const unidades = unidadesDe(nuevas, valor);
  const [falloCodigos, setFalloCodigos] = useState(false);
  const faltan = sinPropuesta(nuevas, valor).join("\n");
  useEffect(() => {
    if (!faltan || !pedirCodigos) return;
    const control = new AbortController();
    const claves = faltan.split("\n").slice(0, COMBINACIONES_MAXIMAS);
    pedirCodigos(claves.length, control.signal)
      .then((codigos) => {
        if (control.signal.aborted) return;
        setFalloCodigos(false);
        onCodigos?.(
          Object.fromEntries(claves.map((clave, i) => [clave, codigos[i]!])),
        );
      })
      // Sin respuesta no se traba la carga: el código se crea al guardar.
      .catch(() => {
        if (!control.signal.aborted) setFalloCodigos(true);
      });
    return () => control.abort();
  }, [faltan]); // eslint-disable-line react-hooks/exhaustive-deps
  const { rubro } = useContext(EmpresasContext);
  const hayGrilla = valor.talles.length > 0 || valor.colores.length > 0;
  const fijos = (campo: "talle" | "color") =>
    new Set(guardadas.map((g) => (g[campo] ?? "").toLowerCase()));
  const sin = (lista: string[], que: string) =>
    lista.filter((v) => v.toLowerCase() !== que.toLowerCase());
  return (
    <div className="space-y-5">
      <Opciones
        titulo="Talles"
        ayuda={AYUDA.talles}
        ejemplo="Otro talle"
        elegidas={valor.talles}
        sugeridas={tallesSugeridos(rubro)}
        fijas={fijos("talle")}
        onAgregar={(talle) => onChange(conTalle(valor, talle))}
        onQuitar={(talle) =>
          onChange({ ...valor, talles: sin(valor.talles, talle) })
        }
      />
      <Opciones
        titulo="Colores"
        ayuda={AYUDA.colores}
        ejemplo="Otro color"
        elegidas={valor.colores}
        sugeridas={COLORES_SUGERIDOS}
        fijas={fijos("color")}
        onAgregar={(color) => onChange(conColor(valor, color))}
        onQuitar={(color) =>
          onChange({ ...valor, colores: sin(valor.colores, color) })
        }
      />
      {!hayGrilla && !guardadas.length && (
        <p className="text-sm text-slate-500">
          Elegí los talles o colores para cargar{" "}
          {pideUnidades ? "el stock y " : ""}los códigos de cada uno.
        </p>
      )}
      {hayGrilla && (
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h4 className="text-sm font-medium text-slate-700">
              <ConAyuda
                titulo={pideUnidades ? "Stock inicial" : "Combinaciones"}
                ayuda={pideUnidades ? AYUDA.unidades : AYUDA.combinaciones}
              >
                {pideUnidades
                  ? `Stock inicial en ${sucursal}`
                  : "Combinaciones"}
              </ConAyuda>
            </h4>
            <p className="text-sm tabular-nums text-slate-500" role="status">
              {nuevas.length}{" "}
              {nuevas.length === 1 ? "combinación" : "combinaciones"}
              {guardadas.length ? " para agregar" : ""}
              {unidades > 0 &&
                ` · ${unidades.toLocaleString("es-AR")} ${unidades === 1 ? "unidad" : "unidades"}`}
            </p>
          </div>
          <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th
                    scope="col"
                    className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5 text-left font-semibold"
                  >
                    Talle
                  </th>
                  {colores.map((color) => (
                    <th
                      key={color}
                      scope="col"
                      className="min-w-32 px-2 py-2.5 text-center font-semibold"
                    >
                      {color || (colores.length > 1 ? "Sin color" : "Unidades")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {talles.map((talle) => (
                  <tr key={talle}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 whitespace-nowrap bg-white px-3 py-2 text-left font-medium text-slate-800"
                    >
                      {talle || "Único"}
                    </th>
                    {colores.map((color) => {
                      const c = { talle, color };
                      const clave = claveDe(c);
                      const cual = textoDeCombinacion(c);
                      const guardada = yaCargadas.get(clave);
                      if (guardada)
                        return (
                          <td
                            key={color}
                            className="px-2 py-2 text-center tabular-nums text-slate-500"
                          >
                            {guardada.activo
                              ? `Hay ${guardada.disponible.toLocaleString("es-AR")}`
                              : "Archivada"}
                          </td>
                        );
                      if (!cual) return <td key={color} />;
                      if (!pideUnidades && valor.fuera.includes(clave))
                        return (
                          <td key={color} className="px-2 py-2 text-center">
                            <button
                              type="button"
                              aria-label={`Agregar ${cual}`}
                              onClick={() => onChange(alternarFuera(valor, c))}
                              className="inline-flex h-10 items-center gap-1 rounded-lg px-2 text-slate-500 hover:bg-marca-970 hover:text-marca-535"
                            >
                              <Plus size={14} />
                              <span className="text-sm">Agregar</span>
                            </button>
                          </td>
                        );
                      const { cantidad } = celdaDe(valor, c);
                      return (
                        <td key={color} className="px-2 py-2">
                          <span className="mx-auto flex max-w-40 items-center justify-center gap-1.5">
                            {pideUnidades ? (
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label={`Unidades de ${cual}`}
                                value={cantidad}
                                placeholder="0"
                                onChange={(e) =>
                                  onChange(
                                    conCelda(valor, c, {
                                      cantidad: e.target.value
                                        .replace(/\D/g, "")
                                        // Cero es no tenerla: queda vacía.
                                        .replace(/^0+/, "")
                                        .slice(0, 6),
                                    }),
                                  )
                                }
                                className="h-10 w-full min-w-0 rounded-lg border border-slate-300 px-2 text-center text-sm font-semibold tabular-nums text-teal-800 placeholder:font-normal placeholder:text-slate-400 placeholder-shown:border-dashed [&:not(:placeholder-shown)]:border-marca-908 [&:not(:placeholder-shown)]:bg-marca-970"
                              />
                            ) : (
                              <Check
                                size={16}
                                className="text-teal-700"
                                aria-label="Se crea"
                              />
                            )}
                            <button
                              type="button"
                              aria-label={`Quitar ${cual}`}
                              title="Quitar: no se crea"
                              onClick={(e) => {
                                if (!pideUnidades) {
                                  onChange(alternarFuera(valor, c));
                                  return;
                                }
                                // El botón se va: sigue en su casillero.
                                e.currentTarget.parentElement
                                  ?.querySelector("input")
                                  ?.focus();
                                onChange(conCelda(valor, c, { cantidad: "" }));
                              }}
                              // Vacía no hay qué quitar, pero guarda el lugar
                              // para que el casillero no se mueva al escribir.
                              className={`grid size-8 shrink-0 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 transition-colors hover:border-rose-300 hover:bg-rose-100 ${pideUnidades && !cantidad ? "invisible" : ""}`}
                            >
                              <X size={16} strokeWidth={2.5} aria-hidden />
                            </button>
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pideUnidades && (
            <p className="mt-2 text-sm text-slate-500">
              {nuevas.length
                ? "Se crean sólo las que tienen stock. Las vacías no."
                : "Escribí cuántas tenés de cada una: se crean sólo las que tienen stock."}
            </p>
          )}
          {unidades > 0 && costo}
        </div>
      )}
      {nuevas.length > 0 && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h4 className="text-sm font-medium text-slate-700">
              <ConAyuda
                titulo="Precio, fotos y códigos"
                ayuda={`${AYUDA.precios} ${AYUDA.fotos}`}
              >
                Precio, fotos y códigos
              </ConAyuda>
            </h4>
            <div className="flex items-center gap-1">
              <InterruptorDeModelo
                etiqueta="Crear código interno"
                checked={valor.generarCodigos}
                onChange={(generarCodigos) =>
                  onChange({ ...valor, generarCodigos })
                }
              />
              <ConAyuda titulo="Código interno" ayuda={AYUDA.internos}>
                {null}
              </ConAyuda>
            </div>
          </div>
          <TablaDeCodigos
            precioMinor={onIva ? centavos(valor.comun.precio) : precioMinor}
            costoMinor={centavos(valor.comun.costo)}
            {...(iva && onIva
              ? {
                  todas: {
                    ...valor.comun,
                    iva,
                    onIva,
                    onCambio: (cambio) =>
                      onChange({
                        ...valor,
                        comun: { ...valor.comun, ...cambio },
                      }),
                  },
                }
              : {})}
            filas={nuevas.map((c) => {
              const clave = claveDe(c);
              const celda = celdaDe(valor, c);
              return {
                id: clave,
                ...c,
                foto: (
                  <FotoDeCombinacion
                    nombre={textoDeCombinacion(c)}
                    propias={celda.fotos}
                    comunes={
                      fotosDe(valor, c).length
                        ? fotosDe(valor, c)
                        : fotosComunes
                    }
                    onCambio={(fotos) =>
                      onChange(conCelda(valor, c, { fotos }))
                    }
                  />
                ),
                codigo: celda.codigo,
                interno: !valor.generarCodigos
                  ? undefined
                  : celda.codigo.trim()
                    ? "Usa el de barras"
                    : (valor.propuestas[clave]?.code ??
                      (falloCodigos ? "Se crea al guardar" : "Creando…")),
                precio: celda.precio,
                onPrecio: (nuevo: string) =>
                  onChange(conCelda(valor, c, { precio: nuevo })),
                onCodigo: (nuevo: string) =>
                  onChange(conCelda(valor, c, { codigo: nuevo })),
                ...(conCosto
                  ? {
                      costo: celda.costo,
                      onCosto: (nuevo: string) =>
                        onChange(conCelda(valor, c, { costo: nuevo })),
                    }
                  : {}),
              };
            })}
          />
        </div>
      )}
    </div>
  );
}

/** La misma foto de la lista de Productos; en suave si no es la propia. */
function FotoDeCombinacion({
  nombre,
  propias,
  comunes,
  onCambio,
}: {
  nombre: string;
  propias: readonly Foto[];
  comunes: readonly Foto[];
  onCambio: (fotos: Foto[]) => void;
}) {
  return (
    <span
      className={`shrink-0 ${!propias.length && comunes.length ? "opacity-60" : ""}`}
    >
      <ProductImageEditor
        token=""
        organizationId=""
        name={nombre}
        fotos={propias.length ? propias : comunes}
        onChange={onCambio}
      />
    </span>
  );
}

export type FilaDeCodigos = {
  id: string;
  foto?: ReactNode;
  talle: string;
  color: string;
  /** Al lado del nombre: cuántas quedan, si está archivada. */
  detalle?: string;
  /** Código interno, o qué pasa con él. */
  interno?: string;
  codigo: string;
  onCodigo: (valor: string) => void;
  precio: string;
  onPrecio: (valor: string) => void;
  /** Sin él no van las columnas de costo y margen. */
  costo?: string;
  onCosto?: (valor: string) => void;
};

type FilaDeTodas = {
  costo: string;
  precio: string;
  iva: AlicuotaIva;
  onIva: (iva: AlicuotaIva) => void;
  onCambio: (cambio: { costo?: string; precio?: string }) => void;
};

const OPCIONES_DE_IVA = [
  ...ALICUOTAS_CON_IVA,
  { value: "EXENTO", label: "Sin IVA" },
];

// Con lugar, una tabla; si no, cada renglón es una tarjeta con sus nombres.
const COLUMNAS = {
  precio: "@5xl:grid-cols-[minmax(0,1fr)_9.5rem_12rem_10rem]",
  iva: "@5xl:grid-cols-[minmax(0,1fr)_9.5rem_12rem_10rem_8rem]",
  todo: "@5xl:grid-cols-[minmax(0,1fr)_8.5rem_10rem_8.5rem_6.5rem_8.5rem_7.5rem]",
};
const RENGLON =
  "relative grid grid-cols-2 gap-x-3 gap-y-2.5 px-4 @2xl:grid-cols-3 @5xl:items-center";
const NOMBRE = "block text-sm font-normal text-slate-500 @5xl:sr-only";
const IMPORTE = "block min-w-0 text-sm @5xl:-mt-1";

/** Un renglón por combinación, juntos los de cada talle. */
export function TablaDeCodigos({
  filas,
  todas,
  precioMinor = null,
  costoMinor = null,
  precioFijo = false,
  corta = false,
}: {
  filas: readonly FilaDeCodigos[];
  /** Lo que vale para las que no tienen uno propio, y el IVA. */
  todas?: FilaDeTodas;
  /** Los comunes: se ven en gris donde no hay uno propio. */
  precioMinor?: bigint | null;
  costoMinor?: bigint | null;
  /** Sin permiso para cambiar precios. */
  precioFijo?: boolean;
  /** Con su propio desplazamiento, si hay más cosas debajo. */
  corta?: boolean;
}) {
  const porTalle = filas.some((f) => f.talle && f.color);
  const conCosto = filas.some((f) => f.costo !== undefined);
  const columnas = conCosto
    ? COLUMNAS.todo
    : todas
      ? COLUMNAS.iva
      : COLUMNAS.precio;
  const iva = OPCIONES_DE_IVA.find((o) => o.value === todas?.iva)?.label;
  return (
    <div className="@container mt-2">
      <div
        className={`rounded-xl border border-slate-200 ${corta ? "relative max-h-80 overflow-y-auto" : ""}`}
      >
        <div
          aria-hidden
          className={`hidden gap-x-3 rounded-t-xl border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-600 @5xl:grid ${corta ? "sticky top-0 z-10" : ""} ${columnas}`}
        >
          <span>{porTalle ? "Color" : "Combinación"}</span>
          <span>Código interno</span>
          <span>Código de barras</span>
          {conCosto && <span>Costo</span>}
          {conCosto && <span>Margen</span>}
          <span>Precio de venta</span>
          {todas && <span>IVA</span>}
        </div>
        {todas && (
          <div className={`${RENGLON} py-3 ${columnas}`}>
            <p className="col-span-2 text-sm font-semibold text-slate-800 @2xl:col-span-3">
              Todas
              <span className="ml-2 font-normal text-slate-500">
                Cargalo una vez y cambiá sólo la que sea distinta
              </span>
            </p>
            {conCosto && (
              <>
                <MoneyInput
                  label={<span className={NOMBRE}>Costo</span>}
                  ariaLabel="Costo de todas"
                  labelClassName={IMPORTE}
                  required={false}
                  placeholder="Sin costo"
                  value={todas.costo}
                  onChange={(costo) => todas.onCambio({ costo })}
                />
                <Margen
                  cual="todas"
                  precio={precioMinor}
                  costo={costoMinor}
                  onPrecio={(precio) => todas.onCambio({ precio })}
                />
              </>
            )}
            <MoneyInput
              label={<span className={NOMBRE}>Precio de venta</span>}
              ariaLabel="Precio de todas"
              labelClassName={IMPORTE}
              required={false}
              placeholder="Ej. 9.900"
              value={todas.precio}
              onChange={(precio) => todas.onCambio({ precio })}
            />
            <div className="min-w-0 text-sm">
              <span className={`mb-1 ${NOMBRE}`}>IVA</span>
              <ProductFilterSelect
                compact
                label="IVA de todas"
                icon={<Percent size={14} />}
                value={todas.iva}
                options={OPCIONES_DE_IVA}
                onChange={(valor) => todas.onIva(valor as AlicuotaIva)}
              />
            </div>
          </div>
        )}
        <ul>
          {filas.map((f, i) => {
            const cual = textoDeCombinacion(f);
            const empieza = porTalle && f.talle !== filas[i - 1]?.talle;
            const esCodigo = /^SG\d+$/.test(f.interno ?? "");
            return (
              <Fragment key={f.id}>
                {empieza && (
                  <li
                    className={`bg-marca-970 px-4 py-1.5 text-sm font-semibold text-teal-800 ${i || todas ? "border-t border-slate-200" : ""}`}
                  >
                    {f.talle ? `Talle ${f.talle}` : "Sin talle"}
                  </li>
                )}
                <li
                  className={`${RENGLON} py-2.5 @5xl:py-2 ${columnas} ${empieza || (!i && !todas) ? "" : "border-t border-slate-100"}`}
                >
                  <div className="col-span-2 flex min-w-0 items-center gap-3 text-sm font-medium text-slate-800 @2xl:col-span-3 @5xl:col-span-1">
                    {f.foto}
                    <p className="min-w-0">
                      {porTalle ? f.color || "Sin color" : cual}
                      {f.detalle && (
                        <span className="ml-2 font-normal text-slate-500">
                          {f.detalle}
                        </span>
                      )}
                    </p>
                  </div>
                  <p className="text-sm">
                    <span className={`mb-1 ${NOMBRE}`}>Código interno</span>
                    <span
                      className={
                        esCodigo
                          ? "font-medium tabular-nums text-slate-700"
                          : "text-slate-500"
                      }
                    >
                      {f.interno ?? "—"}
                    </span>
                  </p>
                  <label className="min-w-0">
                    <span className={`mb-1 ${NOMBRE}`}>Código de barras</span>
                    <input
                      aria-label={`Código de barras de ${cual}`}
                      value={f.codigo}
                      maxLength={80}
                      autoComplete="off"
                      placeholder="Si ya trae uno"
                      onChange={(e) => f.onCodigo(e.target.value)}
                      onKeyDown={(e) => {
                        // El lector termina con Enter: no guarda el formulario.
                        if (e.key === "Enter") e.preventDefault();
                      }}
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm placeholder:text-slate-400"
                    />
                  </label>
                  {f.costo !== undefined && (
                    <>
                      <MoneyInput
                        label={<span className={NOMBRE}>Costo</span>}
                        ariaLabel={`Costo de ${cual}`}
                        labelClassName={IMPORTE}
                        required={false}
                        placeholder={comoSeEscribe(costoMinor)}
                        value={f.costo}
                        onChange={(valor) => f.onCosto?.(valor)}
                      />
                      <Margen
                        cual={cual}
                        precio={
                          f.precio.trim() ? centavos(f.precio) : precioMinor
                        }
                        costo={f.costo.trim() ? centavos(f.costo) : costoMinor}
                        comun={!f.precio.trim() && !f.costo.trim()}
                        onPrecio={f.onPrecio}
                      />
                    </>
                  )}
                  <MoneyInput
                    label={<span className={NOMBRE}>Precio de venta</span>}
                    ariaLabel={`Precio de ${cual}`}
                    labelClassName={IMPORTE}
                    required={false}
                    disabled={precioFijo}
                    placeholder={comoSeEscribe(precioMinor)}
                    value={f.precio}
                    onChange={f.onPrecio}
                  />
                  {todas && (
                    <p className="self-end pb-2.5 text-sm text-slate-500 @5xl:self-auto @5xl:pb-0 @5xl:pl-3">
                      <span className="@5xl:sr-only">IVA </span>
                      {iva}
                    </p>
                  )}
                </li>
              </Fragment>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Margen sobre el costo: escribirlo calcula el precio. */
function Margen({
  cual,
  precio,
  costo,
  comun = false,
  onPrecio,
}: {
  cual: string;
  precio: bigint | null;
  costo: bigint | null;
  /** Es el de todas: se ve en gris. */
  comun?: boolean;
  onPrecio: (valor: string) => void;
}) {
  // Lo que se está escribiendo; al salir del campo vuelve a calcularse.
  const [escrito, setEscrito] = useState<string | null>(null);
  const conCosto = costo !== null && costo > 0n;
  const visto =
    escrito ?? (precio === null ? "" : (margenSobreCosto(precio, costo) ?? ""));
  return (
    <label className="min-w-0 text-sm">
      <span className={`mb-1 ${NOMBRE}`}>Margen</span>
      <span className="relative block">
        <input
          type="text"
          inputMode="decimal"
          aria-label={`Margen de ${cual}`}
          title={conCosto ? undefined : "Falta el costo"}
          autoComplete="off"
          disabled={!conCosto}
          value={conCosto ? visto : ""}
          placeholder="—"
          onChange={(e) => {
            setEscrito(e.target.value);
            const bps = porcentajeABps(e.target.value);
            if (conCosto && bps !== null)
              onPrecio(sinCeros(precioDesdeMargen(costo, bps)));
          }}
          onBlur={() => setEscrito(null)}
          className={`h-10 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-sm tabular-nums placeholder:text-slate-400 disabled:bg-slate-50 ${comun && escrito === null ? "text-slate-400" : ""}`}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
        >
          %
        </span>
      </span>
    </label>
  );
}

/** Centavos de lo escrito; null si está vacío o mal. */
function centavos(texto: string) {
  const minor = aCentavos(texto);
  return minor ? BigInt(minor) : null;
}
const comoSeEscribe = (minor: bigint | null) =>
  minor === null ? undefined : sinCeros(minor);
/** "9.500", o "9.500,50" si tiene centavos: entra en el teléfono. */
const sinCeros = (minor: bigint) => aTextoDeImporte(minor).replace(/,00$/, "");

/** Aviso en la ficha de una combinación: lo común se cambia en su modelo. */
export function AvisoDeModelo({
  modelo,
  onVer,
}: {
  modelo: string;
  onVer: () => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-marca-908 bg-marca-970 px-3 py-2.5">
      <p className="min-w-0 flex-1 basis-60 text-sm text-slate-700">
        Es un talle o color de <strong>{modelo}</strong>. El nombre y los demás
        talles se cambian en el modelo.
      </p>
      <Boton icono={<Shirt size={15} />} onClick={onVer}>
        Talles y colores
      </Boton>
    </div>
  );
}
