import { periodoAlDia } from "./lib/periodo-al-dia";
import { useRecordado } from "./lib/recordado";
import { fechasPedidos } from "./lib/precarga-menu";
import { useRef } from "react";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  BellRing,
  ChevronRight,
  ClipboardList,
  CloudOff,
  FilterX,
  Layers,
  ReceiptText,
  RefreshCw,
  Route,
  Search,
  Store,
  Truck,
  UserRound,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { EstadoDeFila, ICONO_ENTREGADO } from "./estado-de-fila";
import { paginaALaQueIr } from "./lib/pagina-que-existe";
import { Pagination } from "./pagination";
import { DetallePedidoCatalogo } from "./catalogo-pedido-detalle";
import {
  CellText,
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableEsperando,
  DataTableRow,
} from "./data-table";
import { decidirPedido, marcarPedidosVistos } from "./lib/catalogo-online-api";
import {
  empezarVisita,
  esPedidoNuevo,
  terminarVisita,
} from "./lib/pedidos-catalogo-sin-ver";
import { useConectividad } from "./lib/conectividad";
import {
  DETALLE_GRUPO,
  GRUPOS,
  ORIGENES,
  ORIGEN_CORTO,
  claveDe,
  cobroPendiente,
  detalleDe,
  estadoDe,
  numeroDe,
  paraReparto,
} from "./lib/pedidos";
import {
  getPedidosUnificados,
  PEDIDOS_UNIFICADOS_POR_PAGINA,
  type GrupoPedidos,
  type ListaPedidosUnificados,
  type OrigenPedido,
  type PedidoUnificado,
} from "./lib/pedidos-api";
import { diaLocal, fechaHora, mensajeDe, pesos } from "./lib/preventa";
import { avisoDeEntrega } from "./lib/use-comprobante-del-pedido";
import {
  preventaApi,
  type ContextoPreventa,
  type MiembroEquipo,
  type PedidoPreventa,
} from "./lib/preventa-api";
import { ProductFilterSelect } from "./product-filter-select";
import {
  DialogoAsignar,
  PreventaPedidoDetalle,
} from "./preventa-pedido-detalle";
import { Aviso } from "./preventa-ui";
import { usePestanaALaVista } from "./use-pestana-a-la-vista";
import { SelectorFecha } from "./selector-fecha";
import { SinRespuesta } from "./sin-respuesta";
import {
  recordarRespuesta,
  ultimaRespuesta,
  useEnPantalla,
} from "./lib/en-pantalla";

const SIN_EQUIPO: MiembroEquipo[] = [];

type Filtro = {
  grupo: GrupoPedidos | "";
  origen: OrigenPedido | "";
  desde: string;
  hasta: string;
  /** Cuándo se eligió: «hasta hoy» sigue siendo hoy al otro día. */
  dia: string;
  vendedor: string;
};

const filtroInicial = (): Filtro => ({
  grupo: "",
  origen: "",
  ...fechasPedidos(29),
  dia: diaLocal(0),
  vendedor: "",
});

/** Lo abierto se ve sin importar las fechas (lo decide la API). */
const grupoSinFechas = (grupo: Filtro["grupo"]) =>
  grupo === "por-atender" || grupo === "en-curso";

const ICONO_ORIGEN: Record<OrigenPedido, typeof Store> = {
  catalogo: Store,
  preventa: Route,
};

const TONO_DE_FILA = {
  warning: "ambar",
  info: "azul",
  ok: "verde",
  danger: "rojo",
  muted: "gris",
} as const;

const COLOR_ORIGEN: Record<OrigenPedido, string> = {
  catalogo: "bg-marca-970 text-marca-535",
  preventa: "bg-sky-50 text-sky-700",
};

export interface PedidosPrevistos {
  catalogo: boolean;
  preventa: boolean;
  administraPreventa: boolean;
}

/**
 * Pedidos del catálogo online y de preventa en una sola pantalla
 * (SISTEMA-119). Cada pedido se resuelve con las acciones de su módulo; la
 * lista sólo los junta. Ver docs/PEDIDOS.md.
 */
export function PedidosWorkspace({
  token,
  organizationId,
  canManageCatalog,
  previstos,
  onEditarPreventa,
}: {
  token: string;
  organizationId: string;
  /** Lo que se va a ver según los permisos del menú: evita que la pantalla se
   * reacomode al llegar la lista. La API confirma cada cosa. */
  previstos?: PedidosPrevistos;
  /** SALE_MANAGE: confirmar, rechazar y entregar los del catálogo. */
  canManageCatalog: boolean;
  /** Editar un pedido de preventa abre Preventa → Nuevo pedido. */
  onEditarPreventa: (pedido: PedidoPreventa) => void;
}) {
  const memoria = useMemoriaDePantallas();
  const turno = useRef(0);
  const [elegido, setFiltro] = useEnPantalla<Filtro>(
    "pedidos.filtro",
    filtroInicial,
  );
  const hoy = diaLocal(0);
  const filtro = useMemo(() => periodoAlDia(elegido, hoy), [elegido, hoy]);
  const estados = usePestanaALaVista<HTMLElement>(filtro.grupo);
  const [buscar, setBuscar] = useEnPantalla("pedidos.buscar", "");
  // La búsqueda la hace la API en todos los pedidos (SISTEMA-211), cuando se
  // deja de escribir.
  const [buscado, setBuscado] = useEnPantalla("pedidos.buscado", "");
  const [pagina, setPagina] = useEnPantalla("pedidos.pagina", 1);
  useEffect(() => {
    const texto = buscar.trim();
    if (texto === buscado) return;
    const espera = window.setTimeout(
      () => {
        setBuscado(texto);
        setPagina(1);
      },
      texto ? 300 : 0,
    );
    return () => window.clearTimeout(espera);
  }, [buscar, buscado, setBuscado, setPagina]);
  const clave = JSON.stringify({ desde: filtro.desde, hasta: filtro.hasta });
  // Lo preparado de antemano es la lista sin filtrar: con un filtro puesto se
  // vuelve a lo último que se vio con ese filtro, y no a todos (SISTEMA-194).
  const consulta = JSON.stringify({ ...filtro, buscado, pagina });
  const sinFiltros =
    !filtro.grupo &&
    !filtro.origen &&
    !filtro.vendedor &&
    !buscado &&
    pagina === 1;
  const [datos, setDatos] = useState<ListaPedidosUnificados | null>(() =>
    sinFiltros && memoria?.pedidos?.clave === clave
      ? memoria.pedidos.datos
      : (ultimaRespuesta<ListaPedidosUnificados>(
          memoria,
          "pedidos",
          consulta,
        ) ?? null),
  );
  /** Con qué grupo se pidió lo que se ve: de ahí sale el cartel de vacío. */
  const [visto, setVisto] = useState({ grupo: filtro.grupo, buscado });
  const [cargando, setCargando] = useState(!datos);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  // El pedido y no sólo su clave: al confirmarlo puede salir de la lista
  // («Por atender») o quedar en otra página, sin que se cierre la ventana.
  const [abierto, setAbierto] = useState<PedidoUnificado | null>(null);
  // Al volver, los permisos que ya contestó la API: las casillas no se apagan un
  // instante. Se piden de nuevo igual, y la API controla cada acción.
  const [contexto, setContexto] = useState<ContextoPreventa | null>(
    () => memoria?.preventa ?? null,
  );
  const [leidasEquipo, setEquipo] =
    useRecordado<MiembroEquipo[]>("equipo-de-preventa");
  const equipo = leidasEquipo ?? SIN_EQUIPO;
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [asignando, setAsignando] = useState(false);
  const { enLinea } = useConectividad();
  // Pedidos sin ver (SISTEMA-132, como DRO-12 de la droguería): entrar los
  // marca como vistos y los que llegaron desde la visita anterior se ven un
  // momento como "Nuevo".
  const [nuevosDesde, setNuevosDesde] = useState<string | null>(null);
  useEffect(() => {
    let vigente = true;
    const marcar = () => marcarPedidosVistos(token, organizationId);
    void empezarVisita(marcar).then((desde) => {
      if (vigente) setNuevosDesde(desde);
    });
    return () => {
      vigente = false;
      terminarVisita(marcar);
    };
  }, [token, organizationId]);

  // En segundo plano no muestra "cargando" ni errores: sólo trae lo nuevo.
  const cargar = useCallback(
    async (silencioso = false) => {
      const solicitud = ++turno.current;
      if (!silencioso && (!sinFiltros || memoria?.pedidos?.clave !== clave))
        setCargando(true);
      try {
        const lista = await getPedidosUnificados(token, organizationId, {
          grupo: filtro.grupo || undefined,
          origen: filtro.origen || undefined,
          desde: filtro.desde || undefined,
          hasta: filtro.hasta || undefined,
          vendedor: filtro.vendedor || undefined,
          buscar: buscado || undefined,
          pagina,
        });

        if (turno.current !== solicitud) return;
        const otra = paginaALaQueIr(
          pagina,
          lista.total,
          PEDIDOS_UNIFICADOS_POR_PAGINA,
        );
        if (otra) return setPagina(otra);
        recordarRespuesta(memoria, "pedidos", consulta, lista);
        if (
          memoria &&
          sinFiltros &&
          filtro.desde === diaLocal(29) &&
          filtro.hasta === diaLocal(0)
        )
          memoria.pedidos = { clave, datos: lista };
        setDatos(lista);
        setVisto({ grupo: filtro.grupo, buscado });
        setError("");
      } catch (causa) {
        if (turno.current === solicitud && !silencioso)
          setError(mensajeDe(causa));
      } finally {
        if (turno.current === solicitud) setCargando(false);
      }
    },
    [
      token,
      organizationId,
      memoria,
      clave,
      consulta,
      sinFiltros,
      filtro,
      buscado,
      pagina,
      setPagina,
    ],
  );

  useEffect(() => {
    const secuencia = turno;
    void cargar();
    return () => {
      secuencia.current++;
    };
  }, [cargar]);

  // Los pedidos nuevos aparecen solos, como en cada módulo.
  useEffect(() => {
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === "visible") void cargar(true);
    }, 20_000);
    return () => window.clearInterval(intervalo);
  }, [cargar]);

  // Para el detalle de preventa: permisos del usuario y el equipo.
  const origenes = datos?.origenes ?? previstos;
  const veoPreventa = Boolean(origenes?.preventa);
  useEffect(() => {
    if (!veoPreventa) return;
    let vigente = true;
    preventaApi
      .contexto(token, organizationId)
      .then((datos) => {
        if (!vigente) return;
        if (memoria) memoria.preventa = datos;
        setContexto(datos);
      })
      .catch(() => {
        if (vigente) setContexto(null);
      });
    return () => {
      vigente = false;
    };
  }, [token, organizationId, veoPreventa, memoria]);
  // Reservar el filtro del preventista y la columna de tildes sin habilitar
  // acciones hasta que la API confirme los permisos.
  const mostrarFiltro =
    veoPreventa &&
    (contexto?.permisos.administrar ?? previstos?.administraPreventa ?? false);
  const administraPreventa = Boolean(contexto?.permisos.administrar);
  useEffect(() => {
    if (!administraPreventa) return;
    preventaApi
      .equipo(token, organizationId)
      .then(setEquipo)
      .catch(() => setEquipo([]));
  }, [token, organizationId, administraPreventa, setEquipo]);

  const visibles = datos?.items ?? [];
  // Lo que trae la lista es más nuevo que lo guardado al abrirlo.
  const pedidoAbierto =
    abierto &&
    (visibles.find((item) => claveDe(item) === claveDe(abierto)) ?? abierto);
  const ultima = Math.max(
    1,
    Math.ceil((datos?.total ?? 0) / PEDIDOS_UNIFICADOS_POR_PAGINA),
  );
  const veoCatalogo = Boolean(origenes?.catalogo);
  const ambos = veoCatalogo && veoPreventa;
  const porAtender = datos
    ? datos.porAtender.catalogo + datos.porAtender.preventa
    : 0;
  const filtrosActivos =
    Number(Boolean(buscar.trim())) +
    Number(Boolean(filtro.origen)) +
    Number(Boolean(filtro.vendedor)) +
    Number(
      filtro.desde !== filtroInicial().desde ||
        filtro.hasta !== filtroInicial().hasta,
    );
  const elegibles = visibles.filter(paraReparto);
  // La columna de tildes está siempre, vacía si no hay nada para pasar a
  // reparto: la tabla no se corre cuando llegan los pedidos (SISTEMA-194).
  const columnaReparto = mostrarFiltro;
  const columnas = 6 + Number(columnaReparto) + Number(ambos);

  const cambiar = (cambios: Partial<Filtro>) => {
    setFiltro({ ...filtro, ...cambios });
    setPagina(1);
    setElegidos(new Set());
  };

  const reemplazar = (nuevo: PedidoUnificado, mensaje: string) => {
    setDatos((actual) =>
      actual
        ? {
            ...actual,
            items: actual.items.map((item) =>
              claveDe(item) === claveDe(nuevo) ? nuevo : item,
            ),
          }
        : actual,
    );
    setAbierto((actual) =>
      actual && claveDe(actual) === claveDe(nuevo) ? nuevo : actual,
    );
    setAviso(mensaje);
    // Los contadores y el total los recalcula la API.
    void cargar(true);
  };

  const elegir = (id: string, si: boolean) =>
    setElegidos((actual) => {
      const nuevo = new Set(actual);
      if (si) nuevo.add(id);
      else nuevo.delete(id);
      return nuevo;
    });

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!datos && cargando ? (
        // El lugar de las tarjetas: la lista no baja al llegar (SISTEMA-194).
        <div aria-hidden className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from(
            { length: 2 + Number(veoCatalogo) + Number(veoPreventa) },
            (_, lugar) => lugar,
          ).map((lugar) => (
            <div
              key={lugar}
              className="h-[90px] rounded-xl border border-slate-200 bg-white shadow-sm"
            />
          ))}
        </div>
      ) : null}
      {datos ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <TarjetaDato
            icono={<BellRing size={18} aria-hidden />}
            titulo="Por atender"
            valor={String(porAtender)}
            detalle={
              ambos
                ? `${datos.porAtender.catalogo} de la tienda · ${datos.porAtender.preventa} de preventa`
                : "Sin importar la fecha"
            }
            alerta={porAtender > 0}
            activa={filtro.grupo === "por-atender" && !filtro.origen}
            onClick={() => cambiar({ grupo: "por-atender", origen: "" })}
          />
          {veoCatalogo ? (
            <TarjetaDato
              icono={<Store size={18} aria-hidden />}
              titulo="Tienda online por confirmar"
              valor={String(datos.porAtender.catalogo)}
              detalle="Pedidos que hicieron los clientes"
              activa={
                filtro.grupo === "por-atender" && filtro.origen === "catalogo"
              }
              onClick={() =>
                cambiar({
                  grupo: "por-atender",
                  origen: ambos ? "catalogo" : "",
                  vendedor: "",
                })
              }
            />
          ) : null}
          {veoPreventa ? (
            <TarjetaDato
              icono={<Route size={18} aria-hidden />}
              titulo="Preventa pendientes"
              valor={String(datos.porAtender.preventa)}
              detalle="Tomados, falta salir a reparto"
              activa={
                filtro.grupo === "por-atender" && filtro.origen === "preventa"
              }
              onClick={() =>
                cambiar({
                  grupo: "por-atender",
                  origen: ambos ? "preventa" : "",
                })
              }
            />
          ) : null}
          <TarjetaDato
            icono={<ReceiptText size={18} aria-hidden />}
            titulo="En la lista"
            valor={pesos(datos.resumen.totalMinor)}
            detalle={`${datos.resumen.cantidad} pedido${datos.resumen.cantidad === 1 ? "" : "s"} · sin cancelados`}
          />
        </div>
      ) : null}

      <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-r from-white to-teal-50/30 p-4 shadow-[0_8px_20px_-18px_color-mix(in_oklab,var(--color-marca-386)_30%,transparent)]">
        {/* Arriba la búsqueda y las acciones; abajo, los filtros parejos. */}
        <div className="flex flex-wrap gap-3">
          <label className="flex h-12 min-w-[min(100%,16rem)] flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:ring-2 focus-within:ring-teal-500">
            <Search size={17} className="shrink-0 text-teal-600" aria-hidden />
            <input
              aria-label="Buscar pedidos"
              value={buscar}
              onChange={(event) => setBuscar(event.target.value)}
              placeholder="Buscar por cliente o número de pedido…"
              className="h-full w-full min-w-0 border-0 bg-transparent p-0 !text-sm shadow-none outline-none"
            />
            {buscar ? (
              <button
                type="button"
                aria-label="Borrar búsqueda"
                onClick={() => setBuscar("")}
                className="grid size-7 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={15} aria-hidden />
              </button>
            ) : null}
          </label>
          <div className="flex gap-2">
            <Boton
              alto="h-12"
              icono={<FilterX size={15} />}
              disabled={!filtrosActivos}
              onClick={() => {
                setBuscar("");
                setBuscado("");
                cambiar({ ...filtroInicial(), grupo: filtro.grupo });
              }}
            >
              Limpiar
            </Boton>
            <Boton
              alto="h-12"
              icono={
                <RefreshCw
                  size={15}
                  className={cargando ? "gira-si-tarda" : undefined}
                />
              }
              onClick={() => void cargar()}
            >
              Actualizar
            </Boton>
          </div>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {ambos ? (
            <div className="min-w-0">
              <ProductFilterSelect
                label="Origen"
                icon={<Layers size={18} />}
                value={filtro.origen}
                options={[
                  { value: "", label: "Todos" },
                  { value: "catalogo", label: ORIGENES.catalogo },
                  { value: "preventa", label: ORIGENES.preventa },
                ]}
                onChange={(origen) =>
                  cambiar({
                    origen: origen as Filtro["origen"],
                    // El preventista sólo vale para los de preventa.
                    ...(origen === "catalogo" ? { vendedor: "" } : {}),
                  })
                }
              />
            </div>
          ) : null}
          {mostrarFiltro && filtro.origen !== "catalogo" ? (
            <div className="min-w-0">
              <ProductFilterSelect
                label="Preventista"
                icon={<UserRound size={18} />}
                value={filtro.vendedor}
                options={[
                  { value: "", label: "Todos" },
                  ...equipo
                    .filter((miembro) => miembro.vende)
                    .map((miembro) => ({
                      value: miembro.userId,
                      label: miembro.name,
                    })),
                ]}
                onChange={(vendedor) => cambiar({ vendedor })}
              />
            </div>
          ) : null}
          <div
            className="min-w-0"
            title={
              grupoSinFechas(filtro.grupo)
                ? "Lo que está abierto se ve sin importar la fecha."
                : undefined
            }
          >
            <SelectorFecha
              label="Desde"
              value={filtro.desde}
              max={filtro.hasta || undefined}
              vacio="Cualquier fecha"
              disabled={grupoSinFechas(filtro.grupo)}
              onChange={(desde) => cambiar({ desde })}
            />
          </div>
          <div
            className="min-w-0"
            title={
              grupoSinFechas(filtro.grupo)
                ? "Lo que está abierto se ve sin importar la fecha."
                : undefined
            }
          >
            <SelectorFecha
              label="Hasta"
              value={filtro.hasta}
              min={filtro.desde || undefined}
              vacio="Cualquier fecha"
              disabled={grupoSinFechas(filtro.grupo)}
              onChange={(hasta) => cambiar({ hasta })}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <nav
          ref={estados}
          aria-label="Estado de los pedidos"
          className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-slate-200/50 p-1.5"
        >
          {GRUPOS.map(({ id, label }) => (
            <button
              key={id || "todos"}
              type="button"
              aria-pressed={filtro.grupo === id}
              onClick={() => cambiar({ grupo: id })}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 ${
                filtro.grupo === id
                  ? "bg-white text-teal-700 shadow-sm"
                  : "text-slate-500 hover:bg-white/60 hover:text-teal-700"
              }`}
            >
              <span
                className={`text-sm ${filtro.grupo === id ? "font-semibold" : ""}`}
              >
                {label}
              </span>
              {id === "por-atender" && porAtender > 0 ? (
                <span className="min-w-5 rounded-md bg-amber-100 px-1.5 text-center text-xs font-semibold tabular-nums text-amber-800">
                  {porAtender}
                </span>
              ) : null}
            </button>
          ))}
        </nav>
        <p className="text-xs text-slate-500">{DETALLE_GRUPO[filtro.grupo]}</p>
      </div>

      {!enLinea ? (
        <Aviso tipo="info">
          <CloudOff size={14} className="mr-1 inline" aria-hidden />
          Sin conexión: ves los últimos pedidos que se cargaron. Para
          resolverlos hace falta internet.
        </Aviso>
      ) : null}
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {aviso ? <Aviso tipo="bien">{aviso}</Aviso> : null}

      {administraPreventa && elegidos.size ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-marca-908 bg-marca-970 px-4 py-2.5">
          <p className="text-sm font-semibold text-marca-535">
            {elegidos.size} pedido{elegidos.size === 1 ? "" : "s"} de preventa
            elegido{elegidos.size === 1 ? "" : "s"}
          </p>
          <div className="flex gap-2">
            <Boton
              icono={<X size={15} />}
              onClick={() => setElegidos(new Set())}
            >
              Limpiar
            </Boton>
            <Boton
              variante="primario"
              icono={<Truck size={15} />}
              onClick={() => setAsignando(true)}
            >
              Pasar a reparto
            </Boton>
          </div>
        </div>
      ) : null}

      <DataTable
        label="Pedidos"
        minWidthClass="min-w-[56rem] table-fixed"
        columns={[
          ...(columnaReparto
            ? [
                {
                  label: !elegibles.length ? (
                    ""
                  ) : (
                    <input
                      type="checkbox"
                      className="block size-4 accent-teal-700"
                      aria-label="Elegir los pendientes de preventa de esta página"
                      disabled={!administraPreventa}
                      checked={elegibles.every((item) =>
                        elegidos.has(item.pedido.id),
                      )}
                      // Los de esta página; los tildados en otras quedan.
                      onChange={(event) => {
                        for (const item of elegibles)
                          elegir(item.pedido.id, event.target.checked);
                      }}
                    />
                  ),
                  className: "w-12",
                },
              ]
            : []),
          { label: "Pedido", className: "w-28" },
          ...(ambos ? [{ label: "Origen", className: "w-36" }] : []),
          { label: "Cliente" },
          { label: "Estado", className: "w-48" },
          { label: "Fecha", className: "w-40" },
          { label: "Total", align: "right" as const, className: "w-36" },
          // Sin texto: cada botón ya dice qué pedido abre. Un sr-only acá
          // escaparía del desplazamiento de la tabla y movería la página.
          { label: "", className: "w-12" },
        ]}
        footer={
          <Pagination
            integrated
            sinDatos={!datos}
            total={datos?.total ?? 0}
            currentPage={Math.min(pagina, ultima)}
            totalPages={ultima}
            pageSize={PEDIDOS_UNIFICADOS_POR_PAGINA}
            noun={datos?.total === 1 ? "pedido" : "pedidos"}
            label="Páginas de pedidos"
            onChange={setPagina}
          />
        }
      >
        {visibles.map((item) => {
          const clave = claveDe(item);
          const estado = estadoDe(item);
          const cobro = cobroPendiente(item);
          const Icono = ICONO_ORIGEN[item.origen];
          const abrir = () => {
            setAviso("");
            setAbierto(item);
          };
          return (
            <DataTableRow key={clave} onToggle={abrir}>
              {columnaReparto ? (
                <DataTableCell ignoreRowClick>
                  {paraReparto(item) ? (
                    <input
                      type="checkbox"
                      className="size-4 accent-teal-700"
                      aria-label={`Elegir pedido ${numeroDe(item)}`}
                      disabled={!administraPreventa}
                      checked={elegidos.has(item.pedido.id)}
                      onChange={(event) =>
                        elegir(item.pedido.id, event.target.checked)
                      }
                    />
                  ) : null}
                </DataTableCell>
              ) : null}
              <DataTableCell numeric>
                <span className="font-semibold text-slate-800">
                  {numeroDe(item)}
                </span>
                {item.origen === "catalogo" &&
                esPedidoNuevo(item.pedido, nuevosDesde) ? (
                  <span
                    className="pedido-nuevo ml-2 rounded-full border border-marca-908 bg-marca-970 px-1.5 py-px font-sans text-[11px] font-semibold text-marca-535"
                    title="Llegó desde la última vez que entraste"
                  >
                    Nuevo
                  </span>
                ) : null}
              </DataTableCell>
              {ambos ? (
                <DataTableCell>
                  <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-slate-700">
                    <span
                      className={`grid size-7 shrink-0 place-items-center rounded-lg ${COLOR_ORIGEN[item.origen]}`}
                    >
                      <Icono size={15} aria-hidden />
                    </span>
                    {ORIGEN_CORTO[item.origen]}
                  </span>
                </DataTableCell>
              ) : null}
              <DataTableCell>
                <CellText
                  primary={item.pedido.customerName}
                  secondary={detalleDe(item)}
                />
              </DataTableCell>
              <DataTableCell>
                <EstadoDeFila
                  tono={TONO_DE_FILA[estado.tono]}
                  icono={estado.tono === "ok" ? ICONO_ENTREGADO : undefined}
                  detalle={
                    cobro ? (
                      <span
                        data-signo="bien"
                        className={`font-medium ${cobro.tono === "mal" ? "text-rose-700" : "text-teal-700"}`}
                      >
                        {cobro.label}
                      </span>
                    ) : (
                      estado.detalle
                    )
                  }
                >
                  {estado.label}
                </EstadoDeFila>
              </DataTableCell>
              <DataTableCell numeric className="text-slate-600">
                {fechaHora(item.pedido.createdAt)}
              </DataTableCell>
              <DataTableCell
                align="right"
                numeric
                className="font-semibold text-slate-900"
              >
                {pesos(item.pedido.totalMinor)}
              </DataTableCell>
              <DataTableCell align="right">
                <button
                  type="button"
                  aria-label={`Abrir pedido ${numeroDe(item)}`}
                  onClick={abrir}
                  className="grid size-8 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-marca-970 hover:text-marca-535"
                >
                  <ChevronRight size={17} aria-hidden />
                </button>
              </DataTableCell>
            </DataTableRow>
          );
        })}
        {cargando && !datos ? (
          <DataTableEsperando
            filas={PEDIDOS_UNIFICADOS_POR_PAGINA}
            columnas={columnas}
          />
        ) : !datos ? (
          <DataTableEmpty colSpan={columnas}>
            <SinRespuesta onReintentar={() => void cargar()} />
          </DataTableEmpty>
        ) : !visibles.length ? (
          <DataTableEmpty colSpan={columnas}>
            <span className="inline-flex flex-col items-center gap-2">
              <span className="grid size-11 place-items-center rounded-xl bg-marca-970 text-marca-535">
                <ClipboardList size={20} aria-hidden />
              </span>
              <span className="font-medium text-slate-700">
                {visto.buscado
                  ? "No encontramos pedidos con esa búsqueda."
                  : visto.grupo === "por-atender"
                    ? "No hay pedidos por atender."
                    : "No hay pedidos con estos filtros."}
              </span>
              {visto.grupo !== "por-atender" ? (
                <span className="text-xs">
                  Cambiá las fechas, el estado o la búsqueda para ver otros.
                </span>
              ) : null}
            </span>
          </DataTableEmpty>
        ) : null}
      </DataTable>

      {pedidoAbierto?.origen === "catalogo" && datos ? (
        <DetallePedidoCatalogo
          key={`catalogo:${pedidoAbierto.pedido.id}`}
          onClose={() => setAbierto(null)}
          pedido={pedidoAbierto.pedido}
          canManage={canManageCatalog}
          descuentaStock={datos.descuentaStock}
          onDecidir={async (accion, datosDeLaDecision) => {
            try {
              const nuevo = await decidirPedido(
                token,
                organizationId,
                pedidoAbierto.pedido,
                accion,
                datosDeLaDecision,
              );
              reemplazar(
                { origen: "catalogo", pedido: nuevo },
                accion === "confirmar"
                  ? "Pedido confirmado."
                  : accion === "entregar"
                    ? avisoDeEntrega(datosDeLaDecision?.factura)
                    : "Pedido rechazado.",
              );
            } catch (causa) {
              // El motivo se ve en la ventana; la lista se pone al día.
              void cargar(true);
              throw causa;
            }
          }}
          // Comprobantes y «Pago recibido» de la transferencia (SISTEMA-179).
          acceso={{
            token,
            organizationId,
            onActualizado: (nuevo) =>
              reemplazar(
                { origen: "catalogo", pedido: nuevo },
                "Pago recibido.",
              ),
            onError: (mensaje) => setError(mensaje),
          }}
        />
      ) : null}

      {pedidoAbierto?.origen === "preventa" && contexto ? (
        <PreventaPedidoDetalle
          key={`preventa:${pedidoAbierto.pedido.id}`}
          token={token}
          organizationId={organizationId}
          contexto={contexto}
          pedido={pedidoAbierto.pedido}
          equipo={equipo}
          onCambio={(nuevo, mensaje) =>
            reemplazar({ origen: "preventa", pedido: nuevo }, mensaje)
          }
          onEditar={(pedido) => {
            setAbierto(null);
            onEditarPreventa(pedido);
          }}
          onClose={() => setAbierto(null)}
        />
      ) : null}

      {asignando ? (
        <DialogoAsignar
          equipo={equipo}
          actual={null}
          cantidad={elegidos.size}
          onClose={() => setAsignando(false)}
          onConfirmar={async (delivererId) => {
            try {
              await preventaApi.asignar(
                token,
                organizationId,
                [...elegidos],
                delivererId,
              );
              setAviso(
                `${elegidos.size} pedido${elegidos.size === 1 ? "" : "s"} en reparto.`,
              );
              setElegidos(new Set());
            } catch (causa) {
              setError(mensajeDe(causa));
            } finally {
              setAsignando(false);
              void cargar(true);
            }
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Dato de arriba (ícono en su recuadro, título chico y número). Con onClick
 * filtra la lista; la activa queda marcada como el menú.
 */
function TarjetaDato({
  icono,
  titulo,
  valor,
  detalle,
  alerta = false,
  activa = false,
  onClick,
}: {
  icono: ReactNode;
  titulo: string;
  valor: string;
  detalle: string;
  alerta?: boolean;
  activa?: boolean;
  onClick?: () => void;
}) {
  const contenido = (
    <>
      <span
        className={`relative grid size-10 shrink-0 place-items-center rounded-xl ${alerta ? "bg-amber-100 text-amber-700" : "bg-marca-970 text-marca-535"}`}
      >
        {icono}
      </span>
      <span className="min-w-0 text-left">
        <span className="block truncate text-xs text-slate-500">{titulo}</span>
        <span className="block text-xl font-semibold tabular-nums text-slate-900">
          {valor}
        </span>
        <span className="block truncate text-xs text-slate-500">{detalle}</span>
      </span>
    </>
  );
  const clases = `flex min-w-0 items-center gap-3 rounded-xl border bg-white px-4 py-3.5 shadow-sm ${
    activa ? "border-marca-908 ring-1 ring-marca-908" : "border-slate-200"
  }`;
  return onClick ? (
    <button
      type="button"
      aria-pressed={activa}
      onClick={onClick}
      className={`${clases} transition-colors hover:border-marca-908 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600`}
    >
      {contenido}
    </button>
  ) : (
    <div className={clases}>{contenido}</div>
  );
}
