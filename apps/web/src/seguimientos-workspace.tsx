import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import {
  AlarmClock,
  Bot,
  CalendarClock,
  MessageCircle,
  MessageSquareText,
  Package,
  PackageX,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Square,
  Users,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { Indicador } from "./ficha-cliente";
import { getParties, type CatalogProduct, type Party } from "./lib/api";
import {
  fechaCorta,
  textoDelSeguimiento,
  textoDelStock,
} from "./lib/ficha-cliente";
import {
  descartarSugerido,
  getSeguimientos,
  getSugeridos,
  type PanelDeSeguimientos,
  type Seguimiento,
  type Sugerido,
} from "./lib/fichas-api";
import {
  filtrarSeguimientos,
  filtrarSugeridos,
  resumenDeSeguimientos,
  textoDelAviso,
  type Pestana,
} from "./lib/seguimientos";
import { ProductThumbnail } from "./product-image";
import {
  AvisarCliente,
  EditorDeSeguimiento,
  TerminarSeguimiento,
  type Edicion,
} from "./seguimientos-cliente";
import { ConfiguracionDeWhatsapp } from "./seguimientos-whatsapp";
import { field } from "./supplier-payables/dialog";

const TONOS = {
  rojo: "bg-rose-50 text-rose-700",
  ambar: "bg-amber-50 text-amber-700",
  verde: "bg-emerald-50 text-emerald-700",
  gris: "bg-slate-100 text-slate-500",
};

const iniciales = (nombre: string) =>
  nombre
    .replace(",", " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

function Cliente({ cliente }: { cliente: Seguimiento["customer"] }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full bg-teal-50 text-xs font-semibold text-teal-700"
      >
        {iniciales(cliente.name)}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900">
          {cliente.name}
        </p>
        <p
          className={`flex items-center gap-1 truncate text-xs ${cliente.whatsapp ? "text-emerald-700" : "text-slate-400"}`}
        >
          <MessageCircle size={12} aria-hidden />
          {cliente.whatsapp ? cliente.phone : "Sin WhatsApp"}
        </p>
      </div>
    </div>
  );
}

function Producto({
  token,
  organizationId,
  item,
  detalle,
}: {
  token: string;
  organizationId: string;
  item: {
    productId: string;
    name: string;
    presentation: string | null;
    imageUpdatedAt: string | null;
  };
  detalle: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <ProductThumbnail
        token={token}
        organizationId={organizationId}
        productId={item.productId}
        name={item.name}
        preview={false}
        {...(item.imageUpdatedAt ? { version: item.imageUpdatedAt } : {})}
      />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900">
          {item.name}
        </p>
        <p className="truncate text-xs text-slate-500">{detalle}</p>
      </div>
    </div>
  );
}

const fila =
  "grid items-center gap-3 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_auto]";
const accionIcono =
  "grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800";

/**
 * Pestaña Seguimientos de Clientes (SISTEMA-163): los medicamentos que cada cliente toma
 * cada tanto, a quién hay que avisarle, lo que el sistema sugiere seguir y el
 * mensaje de WhatsApp (a mano o automático).
 */
export function SeguimientosWorkspace({
  token,
  organizationId,
  productos,
  clienteInicial,
  onClienteUsado,
  clientes: clientesDeLaPantalla,
}: {
  token: string;
  organizationId: string;
  productos: CatalogProduct[];
  /** Los clientes que ya cargó la pantalla de Clientes. */
  clientes?: Party[];
  /** Viene de la ficha del cliente: filtra por él. */
  clienteInicial?: { id: string; name: string } | undefined;
  onClienteUsado?: () => void;
}) {
  const [panel, setPanel] = useRecordado<PanelDeSeguimientos>("seguimientos");
  const [sugeridos, setSugeridos] = useRecordado<Sugerido[]>("sugeridos");
  const [clientes, setClientes] = useState<Party[]>(clientesDeLaPantalla ?? []);
  const [error, setError] = useState("");
  const [pestana, setPestana] = useEnPantalla<Pestana>(
    "seguimientos.pestana",
    "avisar",
  );
  const [busqueda, setBusqueda] = useEnPantalla("seguimientos.buscar", "");
  const [cliente, setCliente] = useState(clienteInicial);
  const [edicion, setEdicion] = useState<Edicion>();
  const [avisando, setAvisando] = useState<Seguimiento>();
  const [terminando, setTerminando] = useState<Seguimiento>();
  const [configurando, setConfigurando] = useState(false);
  const [nota, setNota] = useState("");
  const [recarga, setRecarga] = useState(0);

  // Al llegar desde la ficha, se ven todos los de ese cliente.
  useEffect(() => {
    if (!clienteInicial) return;
    setCliente(clienteInicial);
    setPestana("todos");
    onClienteUsado?.();
  }, [clienteInicial, onClienteUsado, setPestana]);

  // Ya guardado: la ventana se va junto con la lista nueva (SISTEMA-194). Antes
  // se cerraba primero y se veía un instante el seguimiento ya terminado.
  const porCerrar = useRef<string>(undefined);
  useEffect(() => {
    let activo = true;
    setError("");
    void Promise.all([
      getSeguimientos(token, organizationId),
      getSugeridos(token, organizationId).catch(() => ({
        puedeVerVentas: false,
        sugeridos: [] as Sugerido[],
      })),
    ])
      .then(([leido, sugerencias]) => {
        if (!activo) return;
        setPanel(leido);
        setSugeridos(sugerencias.sugeridos);
      })
      .catch((causa: unknown) => {
        if (activo)
          setError(
            causa instanceof Error ? causa.message : "No se pudo cargar.",
          );
      })
      .finally(() => {
        const mensaje = porCerrar.current;
        if (!activo || !mensaje) return;
        porCerrar.current = undefined;
        setEdicion(undefined);
        setAvisando(undefined);
        setTerminando(undefined);
        setConfigurando(false);
        setNota(mensaje);
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, recarga, setPanel, setSugeridos]);

  useEffect(() => {
    if (!nota) return;
    const reloj = setTimeout(() => setNota(""), 4000);
    return () => clearTimeout(reloj);
  }, [nota]);

  const listo = useCallback((mensaje: string) => {
    porCerrar.current = mensaje;
    setRecarga((n) => n + 1);
  }, []);

  const nuevo = (datos: Extract<Edicion, { tipo: "nuevo" }>) => {
    // Los clientes se leen sólo si hace falta elegir uno.
    if (!datos.cliente && !clientes.length)
      void getParties(token, organizationId, "customers")
        .then(setClientes)
        .catch(() => undefined);
    setEdicion(datos);
  };

  const todos = useMemo(() => panel?.seguimientos ?? [], [panel]);
  const resumen = useMemo(() => resumenDeSeguimientos(todos), [todos]);
  const lista = useMemo(
    () =>
      pestana === "sugeridos"
        ? []
        : filtrarSeguimientos(todos, pestana, busqueda, cliente?.id),
    [todos, pestana, busqueda, cliente],
  );
  const sugeridosVisibles = useMemo(
    () => filtrarSugeridos(sugeridos ?? [], busqueda, cliente?.id),
    [sugeridos, busqueda, cliente],
  );
  const cuenta = {
    avisar: filtrarSeguimientos(todos, "avisar", "", cliente?.id).length,
    todos: filtrarSeguimientos(todos, "todos", "", cliente?.id).length,
    // Un cero es una respuesta: hasta leerlos no se muestra ninguno.
    sugeridos: sugeridos
      ? filtrarSugeridos(sugeridos, "", cliente?.id).length
      : "\u00a0",
  };

  if (error)
    return (
      <p
        role="alert"
        className="m-6 rounded-xl bg-rose-50 p-4 text-sm text-rose-700"
      >
        {error}
      </p>
    );
  if (!panel)
    return (
      <p className="aparece-si-tarda p-10 text-center text-sm text-slate-500">
        Cargando…
      </p>
    );

  const whatsapp = panel.whatsapp;
  const general = {
    mensaje: whatsapp.mensaje,
    farmacia: whatsapp.farmacia,
    automatico: whatsapp.automatico,
  };

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador
          titulo="Para avisar"
          valor={String(resumen.paraAvisar)}
          detalle="Les toca pronto o se les pasó"
          icono={<AlarmClock size={15} />}
          tono="marca"
        />
        <Indicador
          titulo="Se les pasó"
          valor={String(resumen.atrasados)}
          detalle="No volvieron a comprar"
          icono={<CalendarClock size={15} />}
        />
        <Indicador
          titulo="En seguimiento"
          valor={String(resumen.activos)}
          detalle={`${resumen.clientes} ${resumen.clientes === 1 ? "cliente" : "clientes"} · ${resumen.automaticos} con aviso solo`}
          icono={<Users size={15} />}
        />
        <Indicador
          titulo="Falta stock"
          valor={String(resumen.sinStock)}
          detalle="No alcanza para lo que llevan"
          icono={<PackageX size={15} />}
        />
      </div>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className={`grid size-10 shrink-0 place-items-center rounded-full ${whatsapp.automatico ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
          >
            <Bot size={19} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-800">
              {whatsapp.automatico
                ? `Aviso automático prendido: sale solo desde las ${whatsapp.hora} h`
                : "Aviso automático apagado: los avisos se mandan desde acá"}
            </p>
            <p className="truncate text-xs text-slate-500">
              {whatsapp.diasAntes === 0
                ? "El mismo día que le toca"
                : `${whatsapp.diasAntes} ${whatsapp.diasAntes === 1 ? "día" : "días"} antes de que le toque`}
              {whatsapp.automatico
                ? ` · ${resumen.automaticos} ${resumen.automaticos === 1 ? "cliente aceptó" : "clientes aceptaron"} el aviso solo`
                : " · prendelo en “WhatsApp y mensaje” para que salga solo"}
            </p>
            {whatsapp.ultimoError ? (
              <p className="text-xs font-medium text-rose-700">
                El último envío falló: {whatsapp.ultimoError}
              </p>
            ) : null}
          </div>
        </div>
        <Boton
          variante="secundario"
          icono={<MessageSquareText size={15} />}
          onClick={() => setConfigurando(true)}
        >
          WhatsApp y mensaje
        </Boton>
      </section>

      <section className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3">
          <div
            role="tablist"
            aria-label="Qué ver"
            className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1"
          >
            {(
              [
                ["avisar", "Para avisar", cuenta.avisar],
                ["todos", "Todos", cuenta.todos],
                ["sugeridos", "Sugeridos", cuenta.sugeridos],
              ] as const
            ).map(([valor, texto, n]) => (
              <button
                key={valor}
                type="button"
                role="tab"
                aria-selected={pestana === valor}
                onClick={() => setPestana(valor)}
                className={`flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition max-sm:px-2 ${pestana === valor ? "bg-white text-teal-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
              >
                {valor === "sugeridos" ? (
                  <Sparkles size={14} aria-hidden />
                ) : null}
                {texto}
                <span
                  className={`rounded px-1.5 text-xs ${pestana === valor ? "bg-teal-50 text-teal-700" : "bg-slate-200/70 text-slate-500"}`}
                >
                  {n}
                </span>
              </button>
            ))}
          </div>
          <label className="relative min-w-56 flex-1">
            <Search
              size={16}
              aria-hidden
              className="absolute top-3 left-3 text-slate-400"
            />
            <input
              aria-label="Buscar cliente o producto"
              placeholder="Buscá un cliente o un producto…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className={`${field} pl-9`}
            />
          </label>
          {cliente ? (
            <span className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-teal-50 pr-1 pl-3 text-sm font-medium text-teal-800">
              {cliente.name}
              <button
                type="button"
                aria-label="Ver todos los clientes"
                onClick={() => setCliente(undefined)}
                className="grid size-7 place-items-center rounded-md hover:bg-teal-100"
              >
                <X size={14} aria-hidden />
              </button>
            </span>
          ) : null}
          {panel.puedeCambiar ? (
            <Boton
              variante="primario"
              icono={<Plus size={15} />}
              onClick={() =>
                nuevo({
                  tipo: "nuevo",
                  ...(cliente
                    ? {
                        cliente: {
                          id: cliente.id,
                          name: cliente.name,
                          phone:
                            todos.find((s) => s.customer.id === cliente.id)
                              ?.customer.phone ?? null,
                        },
                      }
                    : {}),
                })
              }
            >
              Nuevo seguimiento
            </Boton>
          ) : null}
        </div>

        {pestana === "sugeridos" ? (
          <>
            <p className="border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-xs text-slate-500">
              Lo que cada cliente compró en 3 días distintos o más y todavía no
              seguís. Elegí "Seguir" para que te avise cuándo le toca.
            </p>
            {sugeridosVisibles.length ? (
              <ul className="divide-y divide-slate-100">
                {sugeridosVisibles.map((s) => (
                  <FilaDeSugerido
                    key={`${s.customer.id}:${s.productId}`}
                    token={token}
                    organizationId={organizationId}
                    sugerido={s}
                    puedeCambiar={panel.puedeCambiar}
                    onSeguir={() =>
                      nuevo({
                        tipo: "nuevo",
                        cliente: {
                          id: s.customer.id,
                          name: s.customer.name,
                          phone: s.customer.phone,
                        },
                        producto: {
                          id: s.productId,
                          name: s.name,
                          presentation: s.presentation,
                        },
                        everyDays: s.cadaDias,
                      })
                    }
                    onDescartar={() =>
                      void descartarSugerido(
                        token,
                        organizationId,
                        s.customer.id,
                        s.productId,
                      )
                        .then(() => listo("Sugerido descartado."))
                        .catch((causa: unknown) =>
                          setNota(
                            causa instanceof Error
                              ? causa.message
                              : "No se pudo descartar.",
                          ),
                        )
                    }
                  />
                ))}
              </ul>
            ) : (
              <Vacio
                texto={
                  panel.puedeVerVentas
                    ? "No hay sugeridos: cuando un cliente compre lo mismo en 3 días distintos, aparece acá."
                    : "Para ver los sugeridos hace falta el permiso de ver ventas."
                }
              />
            )}
          </>
        ) : lista.length ? (
          <ul className="divide-y divide-slate-100">
            {lista.map((s) => (
              <FilaDeSeguimiento
                key={s.id}
                token={token}
                organizationId={organizationId}
                seguimiento={s}
                puedeCambiar={panel.puedeCambiar}
                onAvisar={() => setAvisando(s)}
                onCambiar={() => setEdicion({ tipo: "cambio", seguimiento: s })}
                onTerminar={() => setTerminando(s)}
              />
            ))}
          </ul>
        ) : (
          <Vacio
            texto={
              todos.length
                ? pestana === "avisar"
                  ? "No hay a quién avisar: a nadie le toca reponer en estos días."
                  : "No hay seguimientos con esa búsqueda."
                : panel.puedeCambiar
                  ? "Todavía no seguís a ningún cliente. Mirá los sugeridos o cargá uno nuevo."
                  : "Todavía no hay seguimientos."
            }
          />
        )}
      </section>

      {nota ? (
        <p
          role="status"
          className="fixed right-6 bottom-6 z-50 rounded-lg bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg"
        >
          {nota}
        </p>
      ) : null}

      {edicion ? (
        <EditorDeSeguimiento
          token={token}
          organizationId={organizationId}
          edicion={edicion}
          productos={productos}
          clientes={clientes}
          general={general}
          onCerrar={() => setEdicion(undefined)}
          onGuardado={listo}
        />
      ) : null}
      {avisando ? (
        <AvisarCliente
          token={token}
          organizationId={organizationId}
          seguimiento={avisando}
          puedeEnviarDirecto={panel.puedeCambiar && whatsapp.cuentaCompleta}
          onCerrar={() => setAvisando(undefined)}
          onAvisado={listo}
        />
      ) : null}
      {terminando ? (
        <TerminarSeguimiento
          token={token}
          organizationId={organizationId}
          seguimiento={terminando}
          onCerrar={() => setTerminando(undefined)}
          onTerminado={listo}
        />
      ) : null}
      {configurando ? (
        <ConfiguracionDeWhatsapp
          token={token}
          organizationId={organizationId}
          onCerrar={() => setConfigurando(false)}
          onGuardado={listo}
        />
      ) : null}
    </div>
  );
}

function Vacio({ texto }: { texto: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-10 text-center">
      <span
        aria-hidden
        className="grid size-12 place-items-center rounded-full bg-teal-50 text-teal-600"
      >
        <AlarmClock size={22} />
      </span>
      <p className="max-w-md text-sm text-slate-500">{texto}</p>
    </div>
  );
}

/** Un seguimiento en la lista: cliente, producto, cuándo le toca y el aviso. */
export function FilaDeSeguimiento({
  token,
  organizationId,
  seguimiento: s,
  puedeCambiar,
  onAvisar,
  onCambiar,
  onTerminar,
}: {
  token: string;
  organizationId: string;
  seguimiento: Seguimiento;
  puedeCambiar: boolean;
  onAvisar: () => void;
  onCambiar: () => void;
  onTerminar: () => void;
}) {
  const estado = textoDelSeguimiento(s);
  const stock = textoDelStock(s.stock, s.quantity);
  const aviso = textoDelAviso(s.ultimoAviso);
  const urgente =
    (s.estado === "ATRASADO" || s.estado === "PRONTO") && !s.avisado;
  return (
    <li
      className={`${fila} ${s.estado === "ATRASADO" && !s.avisado ? "bg-rose-50/30" : ""}`}
    >
      <Cliente cliente={s.customer} />
      <Producto
        token={token}
        organizationId={organizationId}
        item={s}
        detalle={`Cada ${s.everyDays} días · lleva ${s.quantity}${s.notes ? ` · ${s.notes}` : ""}`}
      />
      <div className="flex flex-wrap gap-1.5">
        <span
          className={`rounded-md px-2 py-0.5 text-xs font-medium ${TONOS[estado.tono]}`}
        >
          {estado.texto}
        </span>
        {stock ? (
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${TONOS[stock.tono]}`}
          >
            <Package size={12} aria-hidden />
            {stock.texto}
          </span>
        ) : null}
      </div>
      <div className="min-w-0 text-xs">
        <p
          className={`truncate font-medium ${aviso.tono === "verde" ? "text-emerald-700" : aviso.tono === "rojo" ? "text-rose-700" : aviso.tono === "ambar" ? "text-amber-700" : "text-slate-400"}`}
          {...(s.ultimoAviso?.error ? { title: s.ultimoAviso.error } : {})}
        >
          {aviso.texto}
        </p>
        <p className="truncate text-slate-500">
          {s.autoNotify ? "Aviso solo por WhatsApp" : "Aviso a mano"}
          {s.message ? " · mensaje propio" : ""}
        </p>
      </div>
      <div className="flex justify-end gap-1">
        <Boton
          variante={urgente ? "primario" : "suave"}
          icono={<MessageCircle size={14} />}
          onClick={onAvisar}
          {...(!s.customer.whatsapp ? { disabled: true } : {})}
        >
          Avisar
        </Boton>
        {puedeCambiar ? (
          <>
            <button
              type="button"
              aria-label={`Cambiar el seguimiento de ${s.name} de ${s.customer.name}`}
              title="Cambiar"
              onClick={onCambiar}
              className={accionIcono}
            >
              <Pencil size={15} aria-hidden />
            </button>
            <button
              type="button"
              aria-label={`Terminar el seguimiento de ${s.name} de ${s.customer.name}`}
              title="Terminar"
              onClick={onTerminar}
              className={accionIcono}
            >
              <Square size={15} aria-hidden />
            </button>
          </>
        ) : null}
      </div>
    </li>
  );
}

/** Un sugerido: lo que compra seguido y todavía nadie sigue. */
export function FilaDeSugerido({
  token,
  organizationId,
  sugerido: s,
  puedeCambiar,
  onSeguir,
  onDescartar,
}: {
  token: string;
  organizationId: string;
  sugerido: Sugerido;
  puedeCambiar: boolean;
  onSeguir: () => void;
  onDescartar: () => void;
}) {
  const toca =
    s.dias < 0
      ? {
          texto: `Le tocaba el ${fechaCorta(s.proxima)}`,
          tono: "rojo" as const,
        }
      : {
          texto: `Le toca el ${fechaCorta(s.proxima)}`,
          tono: "verde" as const,
        };
  return (
    <li className={fila}>
      <Cliente cliente={s.customer} />
      <Producto
        token={token}
        organizationId={organizationId}
        item={s}
        detalle={`Lo compró ${s.compras} veces · cada ~${s.cadaDias} días`}
      />
      <p className="text-xs text-slate-500">
        Última compra {fechaCorta(s.ultimaCompra)}
      </p>
      <span
        className={`w-fit rounded-md px-2 py-0.5 text-xs font-medium ${TONOS[toca.tono]}`}
      >
        {toca.texto}
      </span>
      {puedeCambiar ? (
        <div className="flex justify-end gap-1">
          <Boton variante="suave" icono={<Plus size={14} />} onClick={onSeguir}>
            Seguir
          </Boton>
          <button
            type="button"
            aria-label={`Descartar ${s.name} de ${s.customer.name}`}
            title="No sugerirlo más"
            onClick={onDescartar}
            className={accionIcono}
          >
            <X size={15} aria-hidden />
          </button>
        </div>
      ) : (
        <span />
      )}
    </li>
  );
}
