import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRight, RefreshCw, Store, Truck } from "lucide-react";

import { Boton } from "./boton";
import {
  DetallePedidoCatalogo,
  FORMA_DE_PAGO,
} from "./catalogo-pedido-detalle";
import {
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableEsperando,
  DataTableRow,
} from "./data-table";
import { EstadoDeFila, ICONO_ENTREGADO } from "./estado-de-fila";
import { Pagination } from "./pagination";
import { ProductFilterSelect } from "./product-filter-select";
import {
  recordarRespuesta,
  ultimaRespuesta,
  useEnPantalla,
} from "./lib/en-pantalla";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import {
  decidirPedido,
  getPedidosCatalogo,
  marcarPedidosVistos,
  PEDIDOS_POR_PAGINA,
  type EstadoPedido,
  type PaginaDePedidos,
  type PedidoDeLaFarmacia,
} from "./lib/catalogo-online-api";
import {
  empezarVisita,
  esPedidoNuevo,
  terminarVisita,
} from "./lib/pedidos-catalogo-sin-ver";
import { ESTADOS_PEDIDO, numeroDePedido, pesos } from "./lib/catalogo-online";
import { etiquetaDelCobro } from "./lib/cobro-online";
import { fechaYHora } from "./lib/finanzas";
import { paginaALaQueIr } from "./lib/pagina-que-existe";
import { SinRespuesta } from "./sin-respuesta";

const FILTROS: { id: EstadoPedido | ""; label: string }[] = [
  { id: "", label: "Todos" },
  { id: "RECEIVED", label: "Por confirmar" },
  { id: "CONFIRMED", label: "Confirmados" },
  { id: "DELIVERED", label: "Entregados" },
  { id: "REJECTED", label: "Rechazados" },
  { id: "CANCELLED", label: "Cancelados" },
];

const TONO_DE_FILA = {
  aviso: "ambar",
  info: "azul",
  bien: "verde",
  mal: "rojo",
  neutro: "gris",
} as const;

const COLOR_DEL_COBRO = {
  bien: "text-emerald-700",
  atencion: "text-amber-700",
  mal: "text-rose-700",
  neutro: "text-slate-500",
};

/** Pedidos que llegan del catálogo online (SISTEMA-107). */
export function CatalogoPedidos({
  token,
  organizationId,
  branches = [],
  canManage,
  pedidoInicial,
  onPedidoInicialUsado,
  onError,
}: {
  token: string;
  organizationId: string;
  /** Sus sucursales (SISTEMA-173): con más de una, se puede filtrar. */
  branches?: { id: string; name: string }[];
  canManage: boolean;
  /** Pedido para abrir al entrar (SISTEMA-182, «Ver pedido»). */
  pedidoInicial?: string;
  /** Ya se abrió: volver a la pestaña no lo abre de nuevo. */
  onPedidoInicialUsado?: () => void;
  onError: (message: string) => void;
}) {
  const memoria = useMemoriaDePantallas();
  const [filtro, setFiltro] = useEnPantalla<EstadoPedido | "">(
    "pedidos-catalogo.estado",
    "",
  );
  const [sucursal, setSucursal] = useEnPantalla(
    "pedidos-catalogo.sucursal",
    "",
  );
  const [pagina, setPagina] = useEnPantalla("pedidos-catalogo.pagina", 1);
  const consulta = JSON.stringify([filtro, sucursal, pagina]);
  const [anterior] = useState(() =>
    ultimaRespuesta<PaginaDePedidos>(memoria, "pedidos-catalogo", consulta),
  );
  const variasSucursales = branches.length > 1;
  const [pedidos, setPedidos] = useState<PedidoDeLaFarmacia[]>(
    anterior?.items ?? [],
  );
  const [recibidos, setRecibidos] = useState(anterior?.recibidos ?? 0);
  const [total, setTotal] = useState(anterior?.total);
  // El que se ve en la ventana. Se guarda entero: puede salir de la lista
  // (otra página, o ya no es del estado elegido) sin que se cierre.
  const [abierto, setAbierto] = useState<PedidoDeLaFarmacia>();
  const [cargando, setCargando] = useState(true);
  // Con qué filtro se trajo lo que se ve: «No hay pedidos» queda quieto
  // mientras se actualiza o se cambia de filtro (SISTEMA-194).
  const [traidos, setTraidos] = useState(anterior ? filtro : undefined);
  const turno = useRef(0);
  const [descuentaStock, setDescuentaStock] = useState(
    anterior?.descuentaStock ?? false,
  );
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

  // En segundo plano no muestra "cargando": sólo trae lo nuevo.
  const cargar = useCallback(
    async (silencioso = false) => {
      // Si se cambia de filtro antes de que conteste, vale lo último pedido.
      const solicitud = ++turno.current;
      if (!silencioso) setCargando(true);
      try {
        const datos = await getPedidosCatalogo(token, organizationId, {
          estado: filtro || undefined,
          sucursal: sucursal || undefined,
          pagina,
        });
        if (turno.current !== solicitud) return;
        const otra = paginaALaQueIr(pagina, datos.total, PEDIDOS_POR_PAGINA);
        if (otra) return setPagina(otra);
        recordarRespuesta(memoria, "pedidos-catalogo", consulta, datos);
        setPedidos(datos.items);
        setTotal(datos.total);
        setTraidos(filtro);
        setRecibidos(datos.recibidos);
        setDescuentaStock(datos.descuentaStock);
      } catch (cause) {
        if (!silencioso && turno.current === solicitud)
          onError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (turno.current === solicitud) setCargando(false);
      }
    },
    [
      token,
      organizationId,
      filtro,
      sucursal,
      pagina,
      setPagina,
      onError,
      memoria,
      consulta,
    ],
  );

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Los pedidos nuevos aparecen solos, sin recargar la pantalla.
  useEffect(() => {
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === "visible") void cargar(true);
    }, 20_000);
    return () => window.clearInterval(intervalo);
  }, [cargar]);

  // «Ver pedido» desde otra pantalla: se pide ése, esté en la página que esté.
  useEffect(() => {
    if (!pedidoInicial) return;
    let vigente = true;
    void getPedidosCatalogo(token, organizationId, { pedido: pedidoInicial })
      .then(({ items, descuentaStock: descuenta }) => {
        if (!vigente) return;
        if (items[0]) {
          setDescuentaStock(descuenta);
          setAbierto(items[0]);
        } else onError("No encontramos ese pedido en tus sucursales.");
        onPedidoInicialUsado?.();
      })
      .catch((causa: unknown) => {
        if (vigente)
          onError(causa instanceof Error ? causa.message : String(causa));
      });
    return () => {
      vigente = false;
    };
  }, [token, organizationId, pedidoInicial, onPedidoInicialUsado, onError]);

  // Lo que trae la lista es más nuevo que lo guardado al abrirlo.
  const pedido =
    abierto && (pedidos.find(({ id }) => id === abierto.id) ?? abierto);

  const actualizar = (nuevo: PedidoDeLaFarmacia) => {
    setPedidos((lista) =>
      lista.map((item) => (item.id === nuevo.id ? nuevo : item)),
    );
    setAbierto((actual) => (actual?.id === nuevo.id ? nuevo : actual));
  };

  const ultima = Math.max(1, Math.ceil((total ?? 0) / PEDIDOS_POR_PAGINA));
  const columnas = 8;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div
          role="group"
          aria-label="Estado de los pedidos"
          className="flex flex-wrap gap-1"
        >
          {FILTROS.map(({ id, label }) => (
            <button
              key={id || "todos"}
              type="button"
              aria-pressed={filtro === id}
              onClick={() => {
                setFiltro(id);
                setPagina(1);
              }}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600 ${
                filtro === id
                  ? "border-marca-908 bg-marca-970 text-marca-535"
                  : "border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              {/* En un span: "font: inherit" de los botones pisa la letra. */}
              <span
                className={`text-sm ${filtro === id ? "font-semibold" : ""}`}
              >
                {label}
              </span>
              {id === "RECEIVED" && recibidos > 0 ? (
                <span className="rounded-md bg-amber-100 px-1.5 text-xs font-semibold tabular-nums text-amber-800">
                  {recibidos}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {variasSucursales ? (
            <div className="w-56">
              <ProductFilterSelect
                compact
                label="Sucursal"
                value={sucursal}
                icon={<Store size={16} aria-hidden />}
                options={[
                  { value: "", label: "Todas las sucursales" },
                  ...branches.map((b) => ({ value: b.id, label: b.name })),
                ]}
                onChange={(valor) => {
                  setSucursal(valor);
                  setPagina(1);
                }}
              />
            </div>
          ) : null}
          <Boton
            icono={
              <RefreshCw
                size={15}
                className={cargando ? "gira-si-tarda" : ""}
              />
            }
            aria-label="Actualizar pedidos"
            onClick={() => void cargar()}
          >
            Actualizar
          </Boton>
        </div>
      </div>

      <DataTable
        label="Pedidos de la tienda online"
        minWidthClass="min-w-225"
        columns={[
          { label: "Pedido", className: "w-40" },
          { label: "Cliente" },
          { label: "Entrega" },
          { label: "Pago" },
          { label: "Estado", className: "w-36" },
          { label: "Fecha", className: "w-40" },
          { label: "Total", align: "right", className: "w-36" },
          // Sin texto: cada botón ya dice qué pedido abre.
          { label: "", className: "w-12" },
        ]}
        footer={
          <Pagination
            integrated
            sinDatos={total === undefined}
            total={total ?? 0}
            currentPage={Math.min(pagina, ultima)}
            totalPages={ultima}
            pageSize={PEDIDOS_POR_PAGINA}
            noun={total === 1 ? "pedido" : "pedidos"}
            label="Páginas de pedidos"
            onChange={setPagina}
          />
        }
      >
        {pedidos.map((item) => {
          const envio = item.delivery === "DELIVERY";
          const cobro = etiquetaDelCobro(item.paymentStatus);
          return (
            <DataTableRow key={item.id} onToggle={() => setAbierto(item)}>
              <DataTableCell numeric>
                <span className="font-semibold text-slate-800">
                  {numeroDePedido(item.number)}
                </span>
                {esPedidoNuevo(item, nuevosDesde) ? (
                  <span
                    className="pedido-nuevo ml-2 rounded-md border border-marca-908 bg-marca-970 px-1.5 py-px text-[11px] font-semibold text-marca-535"
                    title="Llegó desde la última vez que entraste"
                  >
                    Nuevo
                  </span>
                ) : null}
              </DataTableCell>
              <DataTableCell>
                <span className="font-medium text-slate-800">
                  {item.customerName}
                </span>
              </DataTableCell>
              <DataTableCell>
                <span className="flex items-center gap-2.5">
                  <span
                    aria-hidden
                    className="grid size-8 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535"
                  >
                    {envio ? <Truck size={16} /> : <Store size={16} />}
                  </span>
                  <span>
                    <span className="block text-slate-800">
                      {envio ? "Envío" : "Retiro"}
                    </span>
                    {variasSucursales ? (
                      <span className="block text-xs text-slate-500">
                        {item.branchName}
                      </span>
                    ) : null}
                  </span>
                </span>
              </DataTableCell>
              <DataTableCell>
                {item.paymentMethod ? (
                  FORMA_DE_PAGO[item.paymentMethod]
                ) : (
                  <span className="text-slate-400">—</span>
                )}
                {cobro ? (
                  <span
                    className={`block text-xs font-medium ${COLOR_DEL_COBRO[cobro.tono]}`}
                  >
                    {cobro.texto}
                  </span>
                ) : null}
              </DataTableCell>
              <DataTableCell>
                <EstadoDeFila
                  tono={TONO_DE_FILA[ESTADOS_PEDIDO[item.status].tono]}
                  icono={
                    item.status === "DELIVERED" ? ICONO_ENTREGADO : undefined
                  }
                >
                  {ESTADOS_PEDIDO[item.status].farmacia}
                </EstadoDeFila>
              </DataTableCell>
              <DataTableCell numeric className="text-slate-600">
                {fechaYHora(item.createdAt)}
              </DataTableCell>
              <DataTableCell
                align="right"
                numeric
                className="font-semibold text-slate-900"
              >
                {pesos(item.totalMinor)}
              </DataTableCell>
              <DataTableCell align="right">
                <button
                  type="button"
                  aria-label={`Abrir pedido ${numeroDePedido(item.number)}`}
                  onClick={() => setAbierto(item)}
                  className="grid size-8 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-marca-970 hover:text-marca-535 focus-visible:outline-2 focus-visible:outline-teal-600"
                >
                  <ChevronRight size={17} aria-hidden />
                </button>
              </DataTableCell>
            </DataTableRow>
          );
        })}
        {!pedidos.length && traidos === undefined ? (
          cargando ? (
            <DataTableEsperando
              filas={PEDIDOS_POR_PAGINA}
              columnas={columnas}
            />
          ) : (
            <DataTableEmpty colSpan={columnas}>
              <SinRespuesta onReintentar={() => void cargar()} />
            </DataTableEmpty>
          )
        ) : null}
        {!pedidos.length && traidos !== undefined ? (
          <DataTableEmpty colSpan={columnas}>
            {traidos === "RECEIVED"
              ? "No hay pedidos por confirmar."
              : "No hay pedidos para mostrar."}
          </DataTableEmpty>
        ) : null}
      </DataTable>

      {pedido ? (
        <DetallePedidoCatalogo
          key={pedido.id}
          pedido={pedido}
          canManage={canManage}
          descuentaStock={descuentaStock}
          onDecidir={async (accion, datos) => {
            try {
              actualizar(
                await decidirPedido(
                  token,
                  organizationId,
                  pedido,
                  accion,
                  datos,
                ),
              );
            } finally {
              // Bien o mal, la lista y los contadores los dice la API.
              void cargar(true);
            }
          }}
          acceso={{ token, organizationId, onActualizado: actualizar, onError }}
          onClose={() => setAbierto(undefined)}
        />
      ) : null}
    </div>
  );
}
