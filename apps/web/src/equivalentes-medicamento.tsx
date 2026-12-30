import { ArrowLeftRight, ChevronDown, Layers, ListTree, X } from "lucide-react";
import { chipInfo, chipTexto } from "./lib/chip-venta";
import { useEffect, useId, useRef, useState } from "react";
import { ProductFilterSelect } from "./product-filter-select";
import { useEquivalentes, type EstadoEquivalentes } from "./use-equivalentes";
import {
  diferenciaPorUnidad,
  mejorPorUnidad,
  precioAlternativa,
  precioPorUnidad,
  alternativaConStock,
  filtrarEquivalentesPorStock,
  unidadesDe,
  type Alternativa,
  type ConsultaEquivalentes,
  type Equivalentes,
  type FiltroStockEquivalentes,
} from "./lib/equivalentes";

const money = (minor: string) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );

function Diferencia({ porcentaje }: { porcentaje: number | null }) {
  if (porcentaje === null) return null;
  const color =
    porcentaje < 0
      ? "bg-emerald-50 text-emerald-700"
      : porcentaje > 0
        ? "bg-rose-50 text-rose-700"
        : "bg-slate-100 text-slate-600";
  return (
    <span
      title="Diferencia por unidad contra el producto elegido"
      className={`ml-1.5 rounded px-1 text-[10px] font-semibold ${color}`}
    >
      {porcentaje > 0 ? "+" : porcentaje < 0 ? "−" : "±"}
      {Math.abs(porcentaje)}%
    </span>
  );
}

function Fila({
  fila,
  mejor,
  onElegir,
  referenciaPorUnidad,
  comparable,
}: {
  fila: Alternativa;
  mejor: boolean;
  onElegir?: (productId: string) => void;
  referenciaPorUnidad?: string | null;
  /** Misma dosis y forma: tiene sentido comparar el precio por unidad. */
  comparable: boolean;
}) {
  const stock = fila.producto?.stock ?? 0;
  const elegible = !!onElegir && !!fila.producto && stock > 0;
  return (
    <li className={`${COLUMNAS} rounded-lg px-2 py-2 hover:bg-slate-50`}>
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-slate-800">
            {fila.nombre}
          </span>
          {mejor && (
            <span className="shrink-0 rounded bg-emerald-50 px-1.5 text-[10px] font-semibold leading-4 text-emerald-700">
              Mejor $/u
            </span>
          )}
        </span>
        <span className="block truncate text-xs text-slate-500">
          {fila.presentacion}
          {fila.laboratorio && (
            <span className="text-slate-400"> · {fila.laboratorio}</span>
          )}
        </span>
        {fila.aviso && (
          <span className="block text-[11px] text-amber-700">{fila.aviso}</span>
        )}
      </span>
      <span className="text-right tabular-nums">
        <span className="block text-sm font-semibold text-slate-800">
          {money(precioAlternativa(fila))}
        </span>
        <span className="block text-[11px] text-slate-500">
          {fila.precioPorUnidadMinor ? (
            <>
              {money(fila.precioPorUnidadMinor)} / u
              {comparable && (
                <Diferencia
                  porcentaje={diferenciaPorUnidad(fila, referenciaPorUnidad)}
                />
              )}
            </>
          ) : (
            " "
          )}
        </span>
      </span>
      <span className="flex flex-col items-end justify-center gap-0.5 text-right">
        {elegible ? (
          <>
            <button
              type="button"
              onClick={() => onElegir!(fila.producto!.id)}
              className="h-7 w-full rounded-md border border-marca-619 bg-white text-xs font-semibold text-marca-535 hover:bg-teal-50"
            >
              Elegir
            </button>
            <span className="text-[11px] tabular-nums text-teal-700">
              {stock} en stock
            </span>
          </>
        ) : fila.producto ? (
          <span
            data-signo="bien"
            className={`text-xs font-semibold ${stock > 0 ? "text-teal-700" : "text-amber-700"}`}
          >
            {stock > 0 ? `${stock} en stock` : "Sin stock"}
          </span>
        ) : (
          <span className="text-xs text-slate-400">No cargado</span>
        )}
      </span>
    </li>
  );
}

// Mismas columnas en el encabezado y en todas las filas.
const COLUMNAS =
  "grid grid-cols-[minmax(0,1fr)_10rem_6rem] items-center gap-x-5";

export function ListaEquivalentes({
  datos: todosLosDatos,
  onElegir,
  referenciaPorUnidad,
  unidadesBase,
  filtroInicial = "con",
}: {
  datos: Equivalentes;
  onElegir?: (productId: string) => void;
  /** Precio por unidad del producto elegido, para comparar. */
  referenciaPorUnidad?: string | null;
  /** Unidades del envase elegido: separa los equivalentes del mismo tamaño. */
  unidadesBase?: number | null;
  /** Arranca en "Con stock": lo que se puede vender ya. */
  filtroInicial?: FiltroStockEquivalentes;
}) {
  const [filtro, setFiltro] = useState<FiltroStockEquivalentes>(filtroInicial);
  const todas = [...todosLosDatos.equivalentes, ...todosLosDatos.mismaDroga];
  const conStock = todas.filter(alternativaConStock).length;
  const opciones: {
    valor: FiltroStockEquivalentes;
    texto: string;
    n: number;
  }[] = [
    { valor: "todos", texto: "Todos", n: todas.length },
    { valor: "con", texto: "Con stock", n: conStock },
    { valor: "sin", texto: "Sin stock", n: todas.length - conStock },
  ];
  const datos = filtrarEquivalentesPorStock(todosLosDatos, filtro);
  const confirmados = datos.equivalentes.filter((fila) => !fila.aviso);
  const aConfirmar = datos.equivalentes.filter((fila) => fila.aviso);
  // Primero los del mismo tamaño que el elegido; después los demás (SISTEMA-127).
  const mismoTamano = unidadesBase
    ? confirmados.filter((fila) => fila.unidades === unidadesBase)
    : [];
  const otrosTamanos = confirmados.filter(
    (fila) => !mismoTamano.includes(fila),
  );
  const grupos = [
    {
      titulo: `Mismo tamaño (x ${unidadesBase})`,
      detalle: "Misma droga, concentración, forma y cantidad. Cambia la marca.",
      filas: mismoTamano,
      comparable: true,
    },
    {
      titulo: mismoTamano.length ? "Otros tamaños" : "Equivalentes",
      detalle:
        "Misma droga, concentración y forma. Cambia la marca o el envase.",
      filas: otrosTamanos,
      comparable: true,
    },
    {
      titulo: "Para confirmar",
      detalle:
        "Misma droga y forma, pero falta un dato para asegurar que es la misma concentración.",
      filas: aConfirmar,
      comparable: false,
    },
    {
      titulo: datos.composicionAbierta
        ? "Productos relacionados"
        : `Otros con ${datos.principioActivo}`,
      detalle: datos.composicionAbierta
        ? "Fórmulas parecidas: la composición puede variar entre marcas."
        : "Otra concentración, forma o liberación, o sin la concentración publicada para comparar.",
      filas: datos.mismaDroga,
      comparable: false,
    },
  ].filter((grupo) => grupo.filas.length);
  // Grupos cerrados (todos arrancan abiertos) y "Ir a": abre el grupo y lo
  // lleva arriba dentro del mismo diálogo.
  const [cerrados, setCerrados] = useState<ReadonlySet<string>>(new Set());
  const prefijo = useId();
  const idDe = (titulo: string) =>
    `${prefijo}-${grupos.findIndex((grupo) => grupo.titulo === titulo)}`;
  const alternar = (titulo: string) =>
    setCerrados((antes) => {
      const despues = new Set(antes);
      if (!despues.delete(titulo)) despues.add(titulo);
      return despues;
    });
  const irA = (titulo: string) => {
    if (!titulo) return;
    setCerrados((antes) => {
      const despues = new Set(antes);
      despues.delete(titulo);
      return despues;
    });
    window.requestAnimationFrame(() =>
      document
        .getElementById(idDe(titulo))
        ?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };
  if (!todas.length)
    return (
      <p className="text-sm text-slate-500">
        No hay otras presentaciones con esta droga en la base.
      </p>
    );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {/* Filtro de stock (SISTEMA-127): arranca en "Con stock"; "Sin stock" incluye los no cargados. */}
        <div
          role="radiogroup"
          aria-label="Filtrar por stock"
          className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
        >
          {opciones.map((opcion) => (
            <button
              key={opcion.valor}
              type="button"
              role="radio"
              aria-checked={filtro === opcion.valor}
              onClick={() => setFiltro(opcion.valor)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors ${
                filtro === opcion.valor
                  ? "bg-white text-teal-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-800"
              }`}
            >
              {opcion.texto}
              <span className="min-w-[2ch] text-right tabular-nums text-xs text-slate-400">
                {opcion.n}
              </span>
            </button>
          ))}
        </div>
        {grupos.length > 1 && (
          <div className="w-60">
            <ProductFilterSelect
              compact
              label="Ir a"
              icon={<ListTree size={16} aria-hidden />}
              value=""
              options={[
                { value: "", label: "Elegí un grupo" },
                ...grupos.map((grupo) => ({
                  value: grupo.titulo,
                  label: grupo.titulo,
                })),
              ]}
              onChange={irA}
            />
          </div>
        )}
      </div>
      {!grupos.length ? (
        <p className="text-sm text-slate-500">
          {filtro === "con"
            ? "Ninguna alternativa tiene stock en esta sucursal."
            : "Todas las alternativas tienen stock."}
        </p>
      ) : (
        <>
          <div
            aria-hidden
            className={`${COLUMNAS} border-b border-slate-200 px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400`}
          >
            <span>Producto</span>
            <span className="text-right">Precio</span>
            <span className="text-right">Stock</span>
          </div>
          {grupos.map((grupo) => (
            <Grupo
              key={grupo.titulo}
              {...grupo}
              id={idDe(grupo.titulo)}
              abierto={!cerrados.has(grupo.titulo)}
              onAlternar={() => alternar(grupo.titulo)}
              onElegir={onElegir}
              referenciaPorUnidad={referenciaPorUnidad}
              unidadesBase={unidadesBase}
            />
          ))}
        </>
      )}
    </div>
  );
}

function Grupo({
  titulo,
  detalle,
  filas,
  comparable,
  id,
  abierto,
  onAlternar,
  onElegir,
  referenciaPorUnidad,
  unidadesBase,
}: {
  titulo: string;
  detalle: string;
  filas: Alternativa[];
  comparable: boolean;
  id: string;
  /** Se despliega tocando el título; lo maneja la lista para "Ir a". */
  abierto: boolean;
  onAlternar: () => void;
  onElegir?: (productId: string) => void;
  referenciaPorUnidad?: string | null;
  unidadesBase?: number | null;
}) {
  const mejor = comparable ? mejorPorUnidad(filas, unidadesBase) : undefined;
  return (
    <section id={id} aria-label={titulo} className="scroll-mt-2">
      {/* Cada grupo con su título centrado entre dos líneas: se ve dónde
          termina uno y empieza el otro (SISTEMA-127). */}
      <div className="mb-2 px-2 pt-2">
        <button
          type="button"
          aria-expanded={abierto}
          onClick={onAlternar}
          className="group flex w-full items-center gap-3"
        >
          <span aria-hidden className="h-px flex-1 bg-slate-300" />
          <h4 className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-slate-600 group-hover:text-slate-800">
            {titulo}
            <ChevronDown
              size={14}
              aria-hidden
              className={`transition-transform ${abierto ? "rotate-180" : ""}`}
            />
          </h4>
          <span aria-hidden className="h-px flex-1 bg-slate-300" />
        </button>
        <p className="mt-1 text-center text-xs text-slate-500">{detalle}</p>
      </div>
      {abierto && (
        <ul className="divide-y divide-slate-100">
          {filas.map((fila) => (
            <Fila
              key={fila.itemId}
              fila={fila}
              mejor={fila.itemId === mejor}
              onElegir={onElegir}
              referenciaPorUnidad={referenciaPorUnidad}
              comparable={comparable}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

// Bloque para la ficha del producto y el buscador de Inicio.
export function EquivalentesPanel({
  estado,
}: {
  estado: EstadoEquivalentes | undefined;
}) {
  if (!estado) return null;
  if (estado.tipo === "cargando")
    return (
      <p className="aparece-si-tarda text-sm text-slate-500">
        Buscando equivalentes…
      </p>
    );
  if (estado.tipo === "error")
    return <p className="text-sm text-red-700">{estado.mensaje}</p>;
  return <ListaEquivalentes datos={estado.datos} />;
}

export function EquivalentesSeccion(props: {
  token: string;
  organizationId: string;
  branchId?: string;
  consulta?: ConsultaEquivalentes;
}) {
  const estado = useEquivalentes(
    props.token,
    props.organizationId,
    props.branchId,
    props.consulta,
  );
  if (!estado) return null;
  return (
    <section
      aria-label="Equivalentes del medicamento"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
    >
      <h3 className="mb-2 flex items-center gap-2.5 text-sm font-semibold text-slate-700">
        <Layers size={17} className="text-teal-700" aria-hidden />
        Equivalentes y productos relacionados
      </h3>
      <EquivalentesPanel estado={estado} />
    </section>
  );
}

// Ventas: una pastilla chica junto al nombre que abre el panel aparte. Sin
// equivalentes no se muestra nada, para no cambiar la caja del producto.
export function EquivalentesPastilla({
  token,
  organizationId,
  branchId,
  consulta,
  nombre,
  actual,
  onElegir,
}: {
  token: string;
  organizationId: string;
  branchId?: string;
  consulta?: ConsultaEquivalentes;
  nombre: string;
  /** El producto elegido en la venta, arriba del panel para comparar. */
  actual?: {
    presentacion?: string | null;
    laboratorio?: string | null;
    precioMinor?: string;
    disponibles?: number;
  };
  onElegir: (productId: string) => void;
}) {
  const consultado = useEquivalentes(token, organizationId, branchId, consulta);
  const [abierto, setAbierto] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);
  // Al volver a la ventana (Alt+Tab) se renueva la sesión y se vuelve a
  // consultar: mientras tanto queda lo último del mismo producto, así el botón
  // y el diálogo no desaparecen y quedan trabados.
  const clave = consulta ? JSON.stringify(consulta) : "";
  const ultimo = useRef<{ clave: string; estado: EstadoEquivalentes }>(
    undefined,
  );
  if (consultado?.tipo === "listo")
    ultimo.current = { clave, estado: consultado };
  const estado =
    consultado?.tipo === "cargando" && ultimo.current?.clave === clave
      ? ultimo.current.estado
      : consultado;
  // Sin dependencias: si el diálogo se volvió a crear estando abierto, se abre.
  useEffect(() => {
    const elemento = dialogo.current;
    if (!elemento) return;
    if (abierto && !elemento.open) elemento.showModal();
    else if (!abierto && elemento.open) elemento.close();
  });
  if (estado?.tipo !== "listo") return null;
  const referencia = precioPorUnidad(actual?.precioMinor, actual?.presentacion);
  const confirmados = estado.datos.equivalentes.filter(
    (fila) => !fila.aviso,
  ).length;
  const cantidad =
    confirmados ||
    estado.datos.equivalentes.length ||
    estado.datos.mismaDroga.length;
  if (!cantidad) return null;
  // Lo que dice la pastilla: equivalentes seguros, si no los que hay que
  // confirmar, si no los relacionados.
  const palabra = confirmados
    ? "equiv."
    : estado.datos.equivalentes.length
      ? "a confirmar"
      : "relac.";
  return (
    <>
      <button
        type="button"
        title={
          confirmados
            ? `Ver ${cantidad} equivalentes para comparar`
            : estado.datos.equivalentes.length
              ? `Ver ${cantidad} posibles equivalentes (falta confirmar la dosis)`
              : `Ver ${cantidad} productos relacionados`
        }
        onClick={() => setAbierto(true)}
        className={chipInfo}
      >
        <ArrowLeftRight size={13} aria-hidden />
        {/* La letra va en el span: `button { font: inherit }` le gana a la
            clase puesta en el botón (diseno-sistema, SISTEMA-137). */}
        {/* En la tarjeta angosta queda el número; la palabra, para lectores. */}
        <span className={chipTexto}>
          {cantidad}
          <span className="@max-[32rem]/detalle:sr-only"> {palabra}</span>
        </span>
      </button>
      <dialog
        ref={dialogo}
        aria-label={`Equivalentes de ${nombre}`}
        onCancel={(event) => {
          event.preventDefault();
          setAbierto(false);
        }}
        // Chrome puede cerrarlo con Esc sin pasar por onCancel: si el estado
        // quedara en abierto, el botón ya no lo volvería a abrir.
        onClose={() => setAbierto(false)}
        className="m-auto h-[88dvh] w-[calc(100%-2rem)] max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-velo/40 backdrop:backdrop-blur-sm"
      >
        {/* Alto fijo: filtrar o tener pocas alternativas no cambia el tamaño. */}
        <div className="flex h-full flex-col">
          <header className="border-b border-slate-100 px-6 pb-4 pt-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 text-base font-semibold text-slate-800">
                <span className="rounded-lg bg-teal-50 p-1.5 text-teal-700">
                  <ArrowLeftRight size={16} aria-hidden />
                </span>
                Alternativas para comparar
              </h3>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setAbierto(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-xl border border-teal-100 bg-teal-50/60 px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-700">
                  Elegido en la venta
                </p>
                <p className="truncate text-lg font-semibold text-slate-900">
                  {nombre}
                </p>
                <p className="truncate text-sm text-slate-600">
                  {[actual?.presentacion, actual?.laboratorio]
                    .filter(Boolean)
                    .join(" · ") || "Presentación no informada"}
                  {actual?.disponibles !== undefined && (
                    <span className="text-teal-700">
                      {" "}
                      · {actual.disponibles} disponibles
                    </span>
                  )}
                </p>
              </div>
              <div className="text-right tabular-nums">
                <p className="text-xl font-bold text-teal-800">
                  {actual?.precioMinor ? money(actual.precioMinor) : "—"}
                </p>
                {referencia && (
                  <p className="text-xs text-slate-600">
                    {money(referencia)} / u
                  </p>
                )}
              </div>
            </div>
          </header>
          <div
            data-product-editor-body
            className="min-h-0 flex-1 overflow-y-auto px-6 py-4"
          >
            <ListaEquivalentes
              datos={estado.datos}
              referenciaPorUnidad={referencia}
              unidadesBase={unidadesDe(actual?.presentacion)}
              onElegir={(productId) => {
                setAbierto(false);
                onElegir(productId);
              }}
            />
          </div>
        </div>
      </dialog>
    </>
  );
}

// Inicio: se consulta recién cuando el usuario lo pide.
export function EquivalentesDesplegable({
  token,
  organizationId,
  branchId,
  consulta,
}: {
  token: string;
  organizationId: string;
  branchId?: string;
  consulta: ConsultaEquivalentes;
}) {
  const [abierto, setAbierto] = useState(false);
  const estado = useEquivalentes(
    token,
    organizationId,
    branchId,
    consulta,
    abierto,
  );
  if (!branchId) return null;
  return (
    <div className="border-t border-slate-100 py-3">
      <button
        type="button"
        aria-expanded={abierto}
        onClick={() => setAbierto((actual) => !actual)}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800"
      >
        <ArrowLeftRight size={13} aria-hidden />
        {abierto
          ? "Ocultar equivalentes"
          : "Ver equivalentes y productos relacionados"}
      </button>
      {abierto && (
        <div className="mt-3">
          <EquivalentesPanel estado={estado} />
        </div>
      )}
    </div>
  );
}
