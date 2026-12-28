import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  Eye,
  Glasses,
  Plus,
  Search,
  type LucideIcon,
} from "lucide-react";
import {
  ESTADOS_DE_TRABAJO,
  type CobroParaVentas,
  type RecetaDeOptica,
  type TrabajoDeOptica,
} from "@gestion/contracts";

import { Boton } from "./boton";
import { useEnPantalla } from "./lib/en-pantalla";
import { fechaCorta, pesos } from "./lib/finanzas";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import {
  aCargoDelCliente,
  cuandoSeEntrega,
  graduacionEnTexto,
  nombreDeEstado,
  nombreDeUso,
  TONO_DE_ESTADO,
} from "./lib/optica";
import {
  getAvisos,
  getCoberturas,
  getRecetas,
  getTrabajo,
  getTrabajos,
  type FiltroDeTrabajos,
} from "./lib/optica-api";
import { useListado } from "./lib/use-listado";
import { SinActualizar, Vacio } from "./mascotas-workspace";
import { AvisosDeOptica } from "./optica-avisos";
import { LibroRecetarioVista } from "./optica-libro";
import { ObrasSociales } from "./optica-obras-sociales";
import { EditorDeReceta } from "./optica-receta";
import { DetalleDeReceta } from "./optica-receta-detalle";
import { EditorDeTrabajo } from "./optica-trabajo-editor";
import { FichaDeTrabajoVista, Marca } from "./optica-trabajo-ficha";
import { Pagination } from "./pagination";
import { SinRespuesta } from "./sin-respuesta";
import { StatusToast } from "./status-toast";
import { field } from "./supplier-payables/dialog";

/** Lo que comparten las pestañas de una óptica. */
export type SesionDeOptica = {
  token: string;
  organizationId: string;
  branchId: string;
  /** El nombre que va en lo que se imprime. */
  empresa: string;
  veCostos: boolean;
  onCobrar?: (cobro: CobroParaVentas) => void;
  onAbrir: (id: string) => void;
  onAviso: (mensaje: string) => void;
};

const PESTANAS = [
  ["trabajos", "Trabajos"],
  ["recetas", "Recetas"],
  ["avisar", "Para avisar"],
  ["obras", "Obras sociales"],
  ["libro", "Libro recetario"],
] as const;
type Pestana = (typeof PESTANAS)[number][0];

/**
 * Recetas y trabajos de una óptica (SISTEMA-206): lo encargado al laboratorio,
 * a quién avisarle, lo que pagan las obras sociales y el libro. Pide conexión.
 */
export function TrabajosWorkspace({
  token,
  organizationId,
  branchId,
  sucursal,
  empresa,
  veCostos,
  administra,
  trabajoInicial,
  onTrabajoInicialUsado,
  onCobrar,
}: Pick<SesionDeOptica, "token" | "organizationId" | "empresa" | "veCostos"> & {
  branchId?: string;
  sucursal: string;
  /** Puede cambiar el óptico técnico. */
  administra: boolean;
  onCobrar?: (cobro: CobroParaVentas) => void;
  /** Viene de la ficha del cliente: abre ese trabajo. */
  trabajoInicial?: string;
  onTrabajoInicialUsado?: () => void;
}) {
  const [guardado, setAbierto] = useEnPantalla<string | null>(
    "trabajos.abierto",
    null,
  );
  const abierto = trabajoInicial ?? guardado;
  const [pestana, setPestana] = useEnPantalla<Pestana>(
    "trabajos.pestana",
    "trabajos",
  );
  const [nota, setNota] = useState<{ id: number; mensaje: string }>();
  const numero = useRef(0);
  const avisar = useCallback(
    (mensaje: string) => setNota({ id: ++numero.current, mensaje }),
    [],
  );
  useEffect(() => {
    if (!trabajoInicial) return;
    setAbierto(trabajoInicial);
    onTrabajoInicialUsado?.();
  }, [trabajoInicial, onTrabajoInicialUsado, setAbierto]);
  // La ficha se lee antes de pasar: mientras tanto sigue lo que se estaba
  // viendo, en vez de una pantalla vacía. La última que se toca gana.
  const memoria = useMemoriaDePantallas();
  const pedido = useRef(0);
  const abrir = useCallback(
    async (id: string) => {
      const turno = ++pedido.current;
      const llave = JSON.stringify(["trabajo", id]);
      if (memoria && !memoria.vistas?.has(llave))
        await getTrabajo(token, organizationId, id)
          .then((ficha) => {
            (memoria.vistas ??= new Map()).set(llave, ficha);
          })
          // Sin respuesta pasa igual: la ficha lo dice y deja reintentar.
          .catch(() => undefined);
      if (pedido.current === turno) setAbierto(id);
    },
    [memoria, token, organizationId, setAbierto],
  );
  // Las otras pestañas se dejan listas de fondo: al abrirlas ya están.
  useEffect(() => {
    if (!memoria || !branchId) return;
    const dejar = (clave: string[], pedir: () => Promise<unknown>) => {
      const llave = JSON.stringify(clave);
      if (memoria.vistas?.has(llave)) return;
      void pedir()
        .then((leida) => {
          memoria.vistas ??= new Map();
          if (!memoria.vistas.has(llave)) memoria.vistas.set(llave, leida);
        })
        .catch(() => undefined);
    };
    dejar(["optica.avisos"], async () => ({
      ...(await getAvisos(token, organizationId, branchId, "RETIRAR", 1)),
      filtro: "RETIRAR",
    }));
    dejar(["recetas"], async () => ({
      ...(await getRecetas(token, organizationId, { buscar: "", pagina: 1 })),
      filtro: { buscar: "" },
    }));
    dejar(["optica.coberturas", branchId], () =>
      getCoberturas(token, organizationId, branchId),
    );
  }, [memoria, token, organizationId, branchId]);
  const volver = useCallback(() => {
    pedido.current++;
    setAbierto(null);
  }, [setAbierto]);

  if (!branchId)
    return (
      <p className="text-sm text-slate-500">
        Elegí una sucursal para ver sus trabajos.
      </p>
    );
  const sesion: SesionDeOptica = {
    token,
    organizationId,
    branchId,
    empresa,
    veCostos,
    ...(onCobrar ? { onCobrar } : {}),
    onAbrir: (id) => void abrir(id),
    onAviso: avisar,
  };
  return (
    <div className="flex min-h-[calc(100dvh-120px)] flex-col gap-4">
      {abierto ? (
        <FichaDeTrabajoVista
          key={`ficha:${abierto}`}
          {...sesion}
          id={abierto}
          onVolver={volver}
        />
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Trabajos, recetas, avisos, obras sociales y libro"
            className="pestanas-deslizables flex flex-wrap gap-4 border-b border-slate-200"
          >
            {PESTANAS.map(([clave, texto]) => (
              <button
                key={clave}
                type="button"
                role="tab"
                aria-selected={pestana === clave}
                onClick={() => {
                  pedido.current++;
                  setPestana(clave);
                }}
                className={`border-b-2 px-1 pb-3 text-sm whitespace-nowrap ${pestana === clave ? "border-teal-600 font-semibold text-teal-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}
              >
                {texto}
              </button>
            ))}
          </div>
          {pestana === "trabajos" ? (
            <Listado key={branchId} {...sesion} />
          ) : pestana === "recetas" ? (
            <Recetas {...sesion} />
          ) : pestana === "avisar" ? (
            <AvisosDeOptica key={branchId} {...sesion} />
          ) : pestana === "obras" ? (
            <ObrasSociales key={branchId} {...sesion} />
          ) : (
            <LibroRecetarioVista
              key={branchId}
              {...sesion}
              sucursal={sucursal}
              administra={administra}
            />
          )}
        </>
      )}
      {nota ? (
        <StatusToast
          key={nota.id}
          message={nota.mensaje}
          onClose={() => setNota(undefined)}
        />
      ) : null}
    </div>
  );
}

const FILTROS: readonly (readonly [FiltroDeTrabajos, string])[] = [
  ["ABIERTOS", "En curso"],
  ["A_PEDIR", "Para mandar"],
  ["EN_LABORATORIO", "En el laboratorio"],
  ["LISTO", "Listos"],
  ["ENTREGADO", "Entregados"],
  ["ANULADO", "Anulados"],
  ["TODOS", "Todos"],
];

function Listado({
  token,
  organizationId,
  branchId,
  veCostos,
  onAbrir,
  onAviso,
}: SesionDeOptica) {
  const [buscar, setBuscar] = useEnPantalla("trabajos.buscar", "");
  const [estado, setEstado] = useEnPantalla<FiltroDeTrabajos>(
    "trabajos.estado",
    "ABIERTOS",
  );
  const [pagina, setPagina] = useEnPantalla("trabajos.pagina", 1);
  const [nuevo, setNuevo] = useState(false);
  const { leida, fallo, reintentar } = useListado({
    clave: "trabajos",
    filtro: { buscar, estado },
    pagina,
    setPagina,
    pedir: (filtro, pagina) =>
      getTrabajos(token, organizationId, { branchId, ...filtro, pagina }),
  });
  const cuantos = (filtro: FiltroDeTrabajos) => {
    if (!leida) return "\u00a0";
    const { cuenta } = leida;
    if (filtro !== "TODOS" && filtro !== "ABIERTOS") return cuenta[filtro];
    return ESTADOS_DE_TRABAJO.reduce(
      (suma, { codigo }) =>
        filtro === "ABIERTOS" &&
        (codigo === "ENTREGADO" || codigo === "ANULADO")
          ? suma
          : suma + cuenta[codigo],
      0,
    );
  };
  const total = leida?.total ?? 0;
  return (
    <section className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3">
        <Buscador
          etiqueta="Buscar trabajos"
          placeholder="Buscá por número, cliente, documento o teléfono…"
          valor={buscar}
          onCambiar={(valor) => {
            setBuscar(valor);
            setPagina(1);
          }}
        />
        {leida?.puedeCambiar ? (
          <Boton
            variante="primario"
            icono={<Plus size={15} />}
            onClick={() => setNuevo(true)}
          >
            Nuevo trabajo
          </Boton>
        ) : null}
        <div
          role="tablist"
          aria-label="Cómo van"
          className="flex w-fit max-w-full basis-full gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 lg:basis-auto"
        >
          {FILTROS.map(([valor, texto]) => (
            <button
              key={valor}
              type="button"
              role="tab"
              aria-selected={estado === valor}
              onClick={() => {
                setEstado(valor);
                setPagina(1);
              }}
              className={`flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 max-sm:px-2 ${estado === valor ? "bg-white text-teal-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
            >
              <span className="text-sm font-medium">{texto}</span>
              <span className="min-w-6 rounded bg-slate-200/70 px-1.5 text-center text-xs text-slate-600">
                {cuantos(valor)}
              </span>
            </button>
          ))}
        </div>
      </div>
      {fallo && leida ? <SinActualizar onReintentar={reintentar} /> : null}
      {leida?.items.length ? (
        <ul className="flex-1 divide-y divide-slate-100">
          {leida.items.map((t) => (
            <RenglonDeTrabajo
              key={t.id}
              trabajo={t}
              onAbrir={() => onAbrir(t.id)}
            />
          ))}
        </ul>
      ) : (
        <Vacio>
          {leida ? (
            leida.filtro.buscar.trim() ? (
              "No hay trabajos con esa búsqueda."
            ) : leida.filtro.estado !== "ABIERTOS" &&
              leida.filtro.estado !== "TODOS" ? (
              `No hay trabajos en «${FILTROS.find(([valor]) => valor === leida.filtro.estado)![1]}».`
            ) : leida.puedeCambiar ? (
              "No hay trabajos en curso. Cargá uno con «Nuevo trabajo»."
            ) : (
              "No hay trabajos en curso."
            )
          ) : fallo ? (
            <SinRespuesta onReintentar={reintentar} />
          ) : (
            <span className="aparece-si-tarda">Cargando…</span>
          )}
        </Vacio>
      )}
      <Pagination
        integrated
        total={total}
        currentPage={leida?.pagina ?? 1}
        totalPages={Math.max(1, Math.ceil(total / (leida?.porPagina ?? 20)))}
        pageSize={leida?.porPagina ?? 20}
        noun={total === 1 ? "trabajo" : "trabajos"}
        label="Páginas de trabajos"
        onChange={setPagina}
        sinDatos={!leida}
      />
      {nuevo ? (
        <EditorDeTrabajo
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          veCostos={veCostos}
          onCerrar={() => setNuevo(false)}
          onGuardado={(mensaje, id) => {
            // Recién cargado, lo que sigue es cobrarlo o imprimirlo.
            setNuevo(false);
            onAviso(mensaje);
            onAbrir(id);
            return Promise.resolve();
          }}
        />
      ) : null}
    </section>
  );
}

export function RenglonDeTrabajo({
  trabajo: t,
  onAbrir,
}: {
  trabajo: TrabajoDeOptica;
  onAbrir: () => void;
}) {
  const entrega = cuandoSeEntrega(t.estado, t.dias);
  const suyo = aCargoDelCliente(t);
  return (
    <li>
      <button
        type="button"
        onClick={onAbrir}
        aria-label={`Abrir el trabajo N° ${t.numero}, de ${t.cliente.name}`}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 text-left hover:bg-marca-970 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_110px_auto]"
      >
        <span className="flex min-w-0 items-center gap-3">
          <Redondo icono={Glasses} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-slate-900">
              {t.cliente.name}
            </span>
            <span className="block truncate text-xs text-slate-500">
              N° {t.numero} · {t.resumen}
            </span>
          </span>
        </span>
        <span className="flex min-w-0 flex-wrap gap-1 max-md:order-3 max-md:col-span-2">
          <Marca tono={TONO_DE_ESTADO[t.estado]}>
            {nombreDeEstado(t.estado)}
          </Marca>
          {entrega ? <Marca tono={entrega.tono}>{entrega.texto}</Marca> : null}
        </span>
        <span className="min-w-0 max-md:order-4">
          <span className="block truncate text-sm text-slate-800">
            {t.prometidoPara
              ? `Para el ${fechaCorta(t.prometidoPara)}`
              : "Sin fecha prometida"}
          </span>
          <span className="block truncate text-xs text-slate-500">
            {t.laboratorio?.name ?? "Sin laboratorio"}
          </span>
        </span>
        <span className="min-w-0 text-right max-md:order-5">
          <span className="block text-sm font-medium whitespace-nowrap text-slate-900 tabular-nums">
            {pesos(suyo)}
          </span>
          {t.estado !== "ANULADO" && suyo > 0n ? (
            <span
              className={`block text-xs ${t.cobrado && !t.quedoACuenta ? "text-emerald-700" : "text-amber-700"}`}
            >
              {!t.cobrado
                ? "Sin cobrar"
                : t.quedoACuenta
                  ? "Dejó a cuenta"
                  : "Cobrado"}
            </span>
          ) : null}
        </span>
        <ChevronRight
          size={16}
          aria-hidden
          className="text-slate-400 max-md:order-2 max-md:justify-self-end"
        />
      </button>
    </li>
  );
}

function Redondo({ icono: Icono }: { icono: LucideIcon }) {
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-50 text-teal-700"
    >
      <Icono size={18} />
    </span>
  );
}

function Buscador({
  etiqueta,
  placeholder,
  valor,
  onCambiar,
}: {
  etiqueta: string;
  placeholder: string;
  valor: string;
  onCambiar: (valor: string) => void;
}) {
  return (
    <label className="relative min-w-0 flex-1 basis-60">
      <Search
        size={16}
        aria-hidden
        className="absolute top-3 left-3 text-slate-400"
      />
      <input
        aria-label={etiqueta}
        placeholder={placeholder}
        maxLength={100}
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
        className={`${field} pl-9`}
      />
    </label>
  );
}

function Recetas(sesion: SesionDeOptica) {
  const { token, organizationId, branchId, onAviso } = sesion;
  const [buscar, setBuscar] = useEnPantalla("recetas.buscar", "");
  const [pagina, setPagina] = useEnPantalla("recetas.pagina", 1);
  const [nueva, setNueva] = useState(false);
  const [vista, setVista] = useState<RecetaDeOptica>();
  const { leida, fallo, reintentar, leer } = useListado({
    clave: "recetas",
    filtro: { buscar },
    pagina,
    setPagina,
    pedir: (filtro, pagina) =>
      getRecetas(token, organizationId, { ...filtro, pagina }),
  });
  const total = leida?.total ?? 0;
  const listo = async (mensaje: string) => {
    await leer().catch(() => undefined);
    setNueva(false);
    setVista(undefined);
    onAviso(mensaje);
  };
  return (
    <section className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3">
        <Buscador
          etiqueta="Buscar recetas"
          placeholder="Buscá por cliente, documento, teléfono o médico…"
          valor={buscar}
          onCambiar={(valor) => {
            setBuscar(valor);
            setPagina(1);
          }}
        />
        {leida?.puedeCambiar ? (
          <Boton
            variante="primario"
            icono={<Plus size={15} />}
            onClick={() => setNueva(true)}
          >
            Nueva receta
          </Boton>
        ) : null}
      </div>
      {fallo && leida ? <SinActualizar onReintentar={reintentar} /> : null}
      {leida?.items.length ? (
        <ul className="flex-1 divide-y divide-slate-100">
          {leida.items.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setVista(r)}
                aria-label={`Ver la receta de ${r.cliente.name} del ${fechaCorta(r.fecha)}`}
                className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-marca-970 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)_auto]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Redondo icono={Eye} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900">
                      {r.cliente.name}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {fechaCorta(r.fecha)}
                      {r.medico ? ` · ${r.medico}` : ""}
                    </span>
                  </span>
                </span>
                <span className="flex min-w-0 flex-wrap gap-1 max-md:order-3 max-md:col-span-2">
                  <Marca tono="marca">{nombreDeUso(r.uso)}</Marca>
                  {r.anulada ? <Marca tono="rojo">Anulada</Marca> : null}
                </span>
                <span
                  className={`min-w-0 text-sm tabular-nums max-md:order-4 max-md:col-span-2 ${r.anulada ? "text-slate-500 line-through" : "text-slate-700"}`}
                >
                  {graduacionEnTexto(r.graduacion)}
                </span>
                <ChevronRight
                  size={16}
                  aria-hidden
                  className="text-slate-400"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Vacio>
          {leida ? (
            leida.filtro.buscar.trim() ? (
              "No hay recetas con esa búsqueda."
            ) : leida.puedeCambiar ? (
              "Todavía no hay recetas. Cargá la primera con «Nueva receta»."
            ) : (
              "Todavía no hay recetas."
            )
          ) : fallo ? (
            <SinRespuesta onReintentar={reintentar} />
          ) : (
            <span className="aparece-si-tarda">Cargando…</span>
          )}
        </Vacio>
      )}
      <Pagination
        integrated
        total={total}
        currentPage={leida?.pagina ?? 1}
        totalPages={Math.max(1, Math.ceil(total / (leida?.porPagina ?? 20)))}
        pageSize={leida?.porPagina ?? 20}
        noun={total === 1 ? "receta" : "recetas"}
        label="Páginas de recetas"
        onChange={setPagina}
        sinDatos={!leida}
      />
      {nueva ? (
        <EditorDeReceta
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          onCerrar={() => setNueva(false)}
          onGuardada={listo}
        />
      ) : null}
      {vista ? (
        <DetalleDeReceta
          {...sesion}
          receta={vista}
          puedeCambiar={Boolean(leida?.puedeCambiar)}
          onCerrar={() => setVista(undefined)}
          onCambio={listo}
        />
      ) : null}
    </section>
  );
}
