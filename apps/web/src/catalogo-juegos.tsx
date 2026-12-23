import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import { SinRespuesta } from "./sin-respuesta";
import { useBorrador } from "./lib/use-borrador";
import {
  Egg,
  Gamepad2,
  History,
  Ban,
  Circle,
  Coins,
  Dices,
  Gift,
  PackageOpen,
  Percent,
  Pencil,
  Plus,
  Save,
  Search,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  Truck,
  X,
} from "lucide-react";

import { Ayuda } from "./ayuda";
import { Boton } from "./boton";
import { Interruptor } from "./catalogo-configuracion";
import {
  borradorDe,
  borrarJuego,
  cambiarVisibilidadJuegos,
  cambiarActivoJuego,
  buscarPremio,
  canjearPremio,
  COLORES_DE_PREMIO,
  crearJuego,
  editarJuego,
  getPanelJuegos,
  guardarConfiguracionTickets,
  juegoNuevo,
  juegoParaEnviar,
  NOMBRE_DE_ESTADO,
  NOMBRE_DE_JUEGO,
  NOMBRE_DE_PREMIO,
  premioNuevo,
  probabilidadesDelBorrador,
  type Juego,
  type ConfiguracionTickets,
  type JuegoBorrador,
  type JugadaGestion,
  type PanelJuegos,
  type PremioBorrador,
  type TipoDeJuego,
  type TipoDePremio,
} from "./lib/juegos";
import { pesosAMinor } from "./lib/oferta-formulario";
import { MoneyInput } from "./money-input";
import { ProductFilterSelect } from "./product-filter-select";
import { StatusToast } from "./status-toast";

const campo =
  "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm";
const tarjeta = "rounded-xl border border-slate-200 bg-white p-4";
const fecha = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("es-AR", {
        timeZone: "America/Argentina/Buenos_Aires",
      })
    : "—";
const pesos = (minor: string | null) =>
  minor === null
    ? ""
    : (Number(minor) / 100).toLocaleString("es-AR", {
        maximumFractionDigits: 2,
      });

const ICONO: Record<TipoDeJuego, typeof Dices> = {
  RULETA: Dices,
  RASPADITA: Sparkles,
  CAJAS: PackageOpen,
  GACHAPON: Circle,
  HUEVO: Egg,
};

const UNIDAD: Partial<Record<TipoDePremio, string>> = {
  DESCUENTO_PORCENTAJE: "%",
  DESCUENTO_MONTO: "$",
  PUNTOS: "pts",
  TICKETS: "tickets",
};

/**
 * Juegos del catálogo online (SISTEMA-132): cómo se ganan los tickets, los
 * juegos con sus premios y probabilidades, el canje de premios en el mostrador
 * y las últimas jugadas. Ver docs/JUEGOS.md.
 */
export function CatalogoJuegos({
  token,
  organizationId,
  branchId,
  canConfigure,
  onError,
}: {
  token: string;
  organizationId: string;
  branchId?: string;
  canConfigure: boolean;
  onError: (message: string) => void;
}) {
  const [panel, setPanel] = useRecordado<PanelJuegos>("juegos");
  const [fallo, setFallo] = useState(false);
  const [aviso, setAviso] = useState("");
  const [vista, setVista] = useEnPantalla<"juegos" | "jugadas">(
    "juegos.vista",
    "juegos",
  );
  const [editando, setEditando] = useState<{
    id?: string;
    updatedAt?: string;
    borrador: JuegoBorrador;
  }>();
  const cargar = useCallback(
    () =>
      getPanelJuegos(token, organizationId)
        .then((leido) => {
          setPanel(leido);
          setFallo(false);
        })
        .catch((causa: unknown) => {
          setFallo(true);
          onError(causa instanceof Error ? causa.message : String(causa));
        }),
    [token, organizationId, onError, setPanel],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (!panel)
    return fallo ? (
      <p className="py-10 text-center">
        <SinRespuesta
          onReintentar={() => {
            setFallo(false);
            void cargar();
          }}
        />
      </p>
    ) : (
      <p className="aparece-si-tarda text-sm text-slate-500">
        Cargando los juegos…
      </p>
    );

  if (editando)
    return (
      <EditorDeJuego
        inicial={editando.borrador}
        nuevo={!editando.id}
        puntosEnCatalogo={panel.puntosEnCatalogo}
        onCancelar={() => setEditando(undefined)}
        onGuardar={async (datos) => {
          if (editando.id)
            await editarJuego(token, organizationId, editando.id, {
              ...datos,
              expectedUpdatedAt: editando.updatedAt,
            });
          else await crearJuego(token, organizationId, datos);
          // Se cierra con el juego ya en la lista: al guardar el primero se
          // veía «Todavía no hay juegos» un momento (SISTEMA-194).
          await cargar();
          setEditando(undefined);
          setAviso("Juego guardado.");
        }}
      />
    );

  return (
    <div className="space-y-4">
      {/* Dos vistas: los juegos y las jugadas (pedido del usuario). */}
      <div
        role="tablist"
        aria-label="Vistas de juegos"
        className="flex w-fit gap-1 rounded-xl bg-slate-100 p-1"
      >
        {(
          [
            ["juegos", "Juegos", Dices],
            ["jugadas", "Últimas jugadas", History],
          ] as const
        ).map(([id, texto, Icono]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={vista === id}
            onClick={() => setVista(id)}
            className={`inline-flex h-9 items-center gap-2 rounded-lg px-4 ${vista === id ? "bg-white text-teal-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
          >
            <Icono size={16} aria-hidden />
            <span className="text-sm font-semibold">{texto}</span>
            {id === "jugadas" ? (
              <span className="rounded-full bg-slate-200 px-1.5 text-xs font-semibold text-slate-600">
                {panel.jugadas.length}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      {vista === "jugadas" ? (
        <UltimasJugadas jugadas={panel.jugadas} />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-4">
            <ListaDeJuegos
              juegos={panel.juegos}
              canConfigure={canConfigure}
              onNuevo={(tipo) => setEditando({ borrador: juegoNuevo(tipo) })}
              onEditar={(juego) =>
                setEditando({
                  id: juego.id,
                  updatedAt: juego.updatedAt,
                  borrador: borradorDe(juego),
                })
              }
              onActivo={async (juego, activo) => {
                // Se ve al instante; si falla, vuelve como estaba.
                setPanel(
                  (actual) =>
                    actual && {
                      ...actual,
                      juegos: actual.juegos.map((j) =>
                        j.id === juego.id ? { ...j, activo } : j,
                      ),
                    },
                );
                try {
                  await cambiarActivoJuego(
                    token,
                    organizationId,
                    juego.id,
                    activo,
                  );
                  setAviso(
                    activo
                      ? `${juego.nombre}: activo.`
                      : `${juego.nombre}: apagado.`,
                  );
                } catch (causa) {
                  onError(
                    causa instanceof Error ? causa.message : String(causa),
                  );
                }
                await cargar();
              }}
              onBorrar={async (juego) => {
                try {
                  await borrarJuego(token, organizationId, juego.id);
                  setAviso("Juego borrado.");
                  await cargar();
                } catch (causa) {
                  onError(
                    causa instanceof Error ? causa.message : String(causa),
                  );
                }
              }}
            />
          </div>
          <div className="min-w-0 space-y-4">
            {/* Interruptor de todo el módulo (pedido del usuario). */}
            <section
              className={`${tarjeta} flex items-center gap-3 ${panel.configuracion.juegosVisibles ? "border-teal-200 bg-teal-50/60" : ""}`}
            >
              <span
                className={`grid size-10 shrink-0 place-items-center rounded-lg ${panel.configuracion.juegosVisibles ? "bg-white text-teal-700" : "bg-slate-100 text-slate-500"}`}
              >
                <Gamepad2 size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-800">
                  Mostrar los juegos en el catálogo{" "}
                  <Ayuda titulo="Mostrar los juegos en el catálogo">
                    Prende o apaga todo el apartado Juegos del catálogo, sin
                    tocar cada juego. Apagado, los clientes no lo ven ni pueden
                    jugar; los premios que ya ganaron se siguen entregando acá.
                  </Ayuda>
                </p>
                <p className="text-xs text-slate-500">
                  {panel.configuracion.juegosVisibles
                    ? "Los clientes ven el apartado Juegos."
                    : "Oculto: nadie puede jugar. Los premios ganados se siguen canjeando."}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={panel.configuracion.juegosVisibles}
                aria-label="Mostrar los juegos en el catálogo"
                disabled={!canConfigure}
                onClick={async () => {
                  const visible = !panel.configuracion.juegosVisibles;
                  try {
                    await cambiarVisibilidadJuegos(
                      token,
                      organizationId,
                      visible,
                    );
                    setAviso(
                      visible
                        ? "Los juegos se ven en el catálogo."
                        : "Los juegos quedaron ocultos.",
                    );
                  } catch (causa) {
                    onError(
                      causa instanceof Error ? causa.message : String(causa),
                    );
                  }
                  await cargar();
                }}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${panel.configuracion.juegosVisibles ? "bg-teal-600" : "bg-slate-300"}`}
              >
                <span
                  className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${panel.configuracion.juegosVisibles ? "left-[22px]" : "left-0.5"}`}
                />
              </button>
            </section>
            <CanjeDePremio
              token={token}
              organizationId={organizationId}
              branchId={branchId}
              onCanjeado={() => {
                setAviso("Premio entregado.");
                void cargar();
              }}
            />
            {canConfigure ? (
              <ComoSeGananTickets
                inicial={panel.configuracion}
                onGuardar={async (datos) => {
                  await guardarConfiguracionTickets(
                    token,
                    organizationId,
                    datos,
                  );
                  setAviso("Tickets guardados.");
                  await cargar();
                }}
              />
            ) : null}
          </div>
          {aviso ? (
            <StatusToast
              key={aviso}
              message={aviso}
              onClose={() => setAviso("")}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function ListaDeJuegos({
  juegos,
  canConfigure,
  onNuevo,
  onEditar,
  onBorrar,
  onActivo,
}: {
  juegos: Juego[];
  canConfigure: boolean;
  onNuevo: (tipo: TipoDeJuego) => void;
  onEditar: (juego: Juego) => void;
  onBorrar: (juego: Juego) => void;
  onActivo: (juego: Juego, activo: boolean) => void;
}) {
  const [confirmar, setConfirmar] = useState<string>();
  return (
    <section className={tarjeta}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-800">Juegos</h2>
          <p className="text-xs text-slate-500">
            El cliente los ve en el catálogo y juega con tickets o puntos. El
            sorteo lo hace el sistema con las probabilidades que cargues.
          </p>
        </div>
        {canConfigure ? (
          <div className="flex flex-wrap gap-2">
            {(Object.keys(NOMBRE_DE_JUEGO) as TipoDeJuego[]).map((tipo) => {
              const Icono = ICONO[tipo];
              return (
                <Boton
                  key={tipo}
                  variante="suave"
                  icono={<Icono size={15} />}
                  onClick={() => onNuevo(tipo)}
                >
                  {NOMBRE_DE_JUEGO[tipo]}
                </Boton>
              );
            })}
          </div>
        ) : null}
      </div>
      {juegos.length === 0 ? (
        <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
          Todavía no hay juegos. Elegí uno de arriba: arranca con premios de
          ejemplo que podés cambiar.
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {juegos.map((juego) => {
            const Icono = ICONO[juego.tipo];
            const premios = juego.premios.filter((p) => p.activo);
            return (
              <li
                key={juego.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3"
              >
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535">
                    <Icono size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-800">
                      {juego.nombre}
                    </p>
                    <p className="text-xs text-slate-500">
                      {NOMBRE_DE_JUEGO[juego.tipo]} ·{" "}
                      {[
                        juego.costoTickets
                          ? `${juego.costoTickets} ticket${juego.costoTickets > 1 ? "s" : ""}`
                          : "",
                        juego.costoPuntos ? `${juego.costoPuntos} puntos` : "",
                      ]
                        .filter(Boolean)
                        .join(" o ")}
                      {juego.limiteDiario
                        ? ` · ${juego.limiteDiario} por día`
                        : ""}
                    </p>
                  </div>
                  {/* Prender o apagar rápido, sin abrir el editor. */}
                  <label className="flex shrink-0 cursor-pointer items-center gap-2">
                    <span
                      className={`text-xs font-semibold ${juego.activo ? "text-emerald-700" : "text-slate-500"}`}
                    >
                      {juego.activo ? "Activo" : "Apagado"}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={juego.activo}
                      aria-label={`${juego.activo ? "Apagar" : "Activar"} ${juego.nombre}`}
                      disabled={!canConfigure}
                      onClick={() => onActivo(juego, !juego.activo)}
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${juego.activo ? "bg-teal-600" : "bg-slate-300"}`}
                    >
                      <span
                        className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${juego.activo ? "left-[22px]" : "left-0.5"}`}
                      />
                    </button>
                  </label>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-slate-100">
                  {premios.map((p, i) => (
                    <span
                      key={p.id}
                      title={`${p.nombre}: ${(p.probabilidadBps / 100).toLocaleString("es-AR")} %`}
                      style={{
                        width: `${p.probabilidadBps / 100}%`,
                        // Sin color propio, el de su lugar (como en la ruleta).
                        backgroundColor:
                          p.color ??
                          COLORES_DE_PREMIO[i % COLORES_DE_PREMIO.length],
                      }}
                    />
                  ))}
                </div>
                <p className="text-xs text-slate-500">
                  {premios.length} premios · salieron{" "}
                  {premios.reduce((s, p) => s + p.entregados, 0)} veces
                </p>
                {canConfigure ? (
                  <div className="flex flex-wrap gap-2">
                    <Boton
                      icono={<Pencil size={15} />}
                      onClick={() => onEditar(juego)}
                    >
                      Editar
                    </Boton>
                    {confirmar === juego.id ? (
                      <Boton
                        variante="peligro"
                        icono={<Trash2 size={15} />}
                        onClick={() => {
                          setConfirmar(undefined);
                          onBorrar(juego);
                        }}
                      >
                        Sí, borrar
                      </Boton>
                    ) : (
                      <Boton
                        variante="peligro"
                        icono={<Trash2 size={15} />}
                        onClick={() => setConfirmar(juego.id)}
                      >
                        Borrar
                      </Boton>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const ticketsParaEditar = (guardada: PanelJuegos["configuracion"]) => ({
  activos: guardada.ticketsActivos,
  cada: pesos(guardada.ticketCadaMinor),
  farmacia: guardada.ticketsEnFarmacia,
  catalogo: guardada.ticketsEnCatalogo,
});

function ComoSeGananTickets({
  inicial,
  onGuardar,
}: {
  inicial: PanelJuegos["configuracion"];
  onGuardar: (datos: ConfiguracionTickets) => Promise<void>;
}) {
  // Lo cambiado sin guardar sigue al ir a otra pantalla y volver.
  const { borrador, recibir, cambiar } = useBorrador(
    "tickets-de-juegos",
    ticketsParaEditar,
  );
  useEffect(() => recibir(inicial), [inicial, recibir]);
  const { activos, cada, farmacia, catalogo } =
    borrador ?? ticketsParaEditar(inicial);
  const poner = (cambio: Partial<ReturnType<typeof ticketsParaEditar>>) =>
    cambiar((actual) => ({ ...actual, ...cambio }));
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const enviar = async (event: FormEvent) => {
    event.preventDefault();
    const minor = cada.trim() ? pesosAMinor(cada) : null;
    if (activos && !minor) {
      setError("Escribí cada cuánto de compra se gana un ticket.");
      return;
    }
    setError("");
    setGuardando(true);
    try {
      await onGuardar({
        ticketsActivos: activos,
        ticketCadaMinor: minor ? String(minor) : null,
        ticketsEnFarmacia: farmacia,
        ticketsEnCatalogo: catalogo,
      });
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <form onSubmit={(e) => void enviar(e)} className={tarjeta}>
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
        <Ticket size={18} className="text-teal-600" /> Cómo se ganan los tickets
      </h2>
      <p className="text-xs text-slate-500">
        Con un cliente cargado, cada compra suma un ticket por cada monto. Lo
        que sobra no se acumula para la próxima.
      </p>
      <Interruptor
        label="Las compras suman tickets"
        ayuda="Con un cliente cargado en la venta, cada compra le suma tickets para jugar. Apagado, nadie suma; los tickets que ya tienen se pueden seguir usando."
        hint="Apagado, nadie suma; los que ya tienen se pueden usar."
        checked={activos}
        onChange={(valor) => poner({ activos: valor })}
      />
      <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-700">
        Un ticket cada
        <Ayuda titulo="Un ticket cada">
          Cuántos pesos tiene que gastar el cliente en una compra para sumar un
          ticket. Ej.: con $ 100.000, una compra de $ 250.000 suma 2 tickets; lo
          que sobra no se guarda para la próxima.
        </Ayuda>
      </p>
      <MoneyInput
        label=""
        ariaLabel="Un ticket cada"
        value={cada}
        onChange={(valor) => poner({ cada: valor })}
        required={false}
        labelClassName="mt-2 block text-sm text-slate-700"
      />
      <Interruptor
        label="Compras en el local"
        ayuda="Las ventas del mostrador (Ventas) con un cliente cargado suman tickets."
        hint="Ventas del mostrador con cliente."
        checked={farmacia}
        onChange={(valor) => poner({ farmacia: valor })}
      />
      <Interruptor
        label="Pedidos del catálogo"
        ayuda="Los pedidos del catálogo online suman tickets cuando se entregan y se registra su venta."
        hint="Cuando el pedido se entrega y se registra la venta."
        checked={catalogo}
        onChange={(valor) => poner({ catalogo: valor })}
      />
      {error ? (
        <p role="alert" className="mt-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex justify-end">
        <Boton
          type="submit"
          variante="primario"
          icono={<Save size={15} />}
          disabled={guardando}
        >
          Guardar
        </Boton>
      </div>
    </form>
  );
}

function CanjeDePremio({
  token,
  organizationId,
  branchId,
  onCanjeado,
}: {
  token: string;
  organizationId: string;
  branchId?: string;
  onCanjeado: () => void;
}) {
  const [codigo, setCodigo] = useEnPantalla("juegos.codigo-del-premio", "");
  const [encontrado, setEncontrado] = useState<JugadaGestion>();
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const correr = async (accion: () => Promise<void>) => {
    setError("");
    setOcupado(true);
    try {
      await accion();
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <section className={tarjeta}>
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
        <Gift size={18} className="text-teal-600" /> Canjear un premio
        <Ayuda titulo="Canjear un premio">
          Cuando un cliente gana un descuento, envío gratis o un premio propio,
          recibe un código como ABCD-2345. Escribilo acá, fijate que el nombre
          sea el del cliente y tocá «Entregar premio». Cada código se entrega
          una sola vez.
        </Ayuda>
      </h2>
      <p className="text-xs text-slate-500">
        El cliente muestra el código que le dio el juego. Fijate el nombre antes
        de entregarlo.
      </p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void correr(async () => {
            setEncontrado(await buscarPremio(token, organizationId, codigo));
          });
        }}
      >
        <input
          aria-label="Código del premio"
          value={codigo}
          onChange={(e) => {
            setCodigo(e.target.value.toUpperCase());
            setEncontrado(undefined);
          }}
          placeholder="ABCD-2345"
          className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 font-mono text-sm uppercase tracking-wider"
        />
        <Boton
          type="submit"
          icono={<Search size={15} />}
          disabled={ocupado || codigo.trim().length < 8}
        >
          Buscar
        </Boton>
      </form>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {encontrado ? (
        <div className="mt-3 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
          <p className="text-base font-semibold text-slate-800">
            {encontrado.premio}
          </p>
          <p className="text-slate-600">{encontrado.premioDetalle}</p>
          <p>
            Cliente: <b>{encontrado.cliente}</b>
            {encontrado.documento ? ` · DNI ${encontrado.documento}` : ""}
          </p>
          <p className="text-slate-600">
            {encontrado.juego} · ganado el {fecha(encontrado.createdAt)} · vence
            el {fecha(encontrado.venceEn)}
          </p>
          <p className="font-semibold">
            Estado: {NOMBRE_DE_ESTADO[encontrado.estado]}
            {encontrado.canjeadoEn ? ` el ${fecha(encontrado.canjeadoEn)}` : ""}
          </p>
          {encontrado.estado === "PENDIENTE" ? (
            <div className="pt-2">
              <Boton
                variante="primario"
                icono={<Gift size={15} />}
                disabled={ocupado}
                onClick={() =>
                  void correr(async () => {
                    setEncontrado(
                      await canjearPremio(
                        token,
                        organizationId,
                        encontrado.codigo ?? codigo,
                        branchId,
                      ),
                    );
                    onCanjeado();
                  })
                }
              >
                Entregar premio
              </Boton>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

const COLOR_DE_ESTADO: Record<JugadaGestion["estado"], string> = {
  PENDIENTE: "bg-amber-50 text-amber-800 ring-amber-200",
  CANJEADO: "bg-slate-100 text-slate-600 ring-slate-200",
  ACREDITADO: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  VENCIDO: "bg-rose-50 text-rose-700 ring-rose-200",
  SIN_PREMIO: "bg-slate-50 text-slate-500 ring-slate-200",
};

const FILTROS: { id: "" | JugadaGestion["estado"]; texto: string }[] = [
  { id: "", texto: "Todas" },
  { id: "PENDIENTE", texto: "Para canjear" },
  { id: "CANJEADO", texto: "Entregadas" },
  { id: "ACREDITADO", texto: "Acreditadas" },
  { id: "SIN_PREMIO", texto: "Sin premio" },
  { id: "VENCIDO", texto: "Vencidas" },
];

const fechaYHora = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

/** Últimas jugadas, en su propia vista: filtro por estado y búsqueda. */
function UltimasJugadas({ jugadas }: { jugadas: JugadaGestion[] }) {
  const [estado, setEstado] = useEnPantalla<"" | JugadaGestion["estado"]>(
    "jugadas.estado",
    "",
  );
  const [buscar, setBuscar] = useEnPantalla("jugadas.buscar", "");
  const texto = buscar.trim().toLowerCase();
  const visibles = jugadas.filter(
    (j) =>
      (!estado || j.estado === estado) &&
      (!texto ||
        [j.cliente, j.codigo, j.juego, j.premio].some((v) =>
          v?.toLowerCase().includes(texto),
        )),
  );
  const cuenta = (id: "" | JugadaGestion["estado"]) =>
    id ? jugadas.filter((j) => j.estado === id).length : jugadas.length;
  return (
    <section className={tarjeta}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-800">
            Últimas jugadas
          </h2>
          <p className="text-xs text-slate-500">
            Las 50 más recientes de todos los juegos.
          </p>
        </div>
        <label className="flex h-10 w-full min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 sm:w-72">
          <Search size={16} className="shrink-0 text-teal-600" aria-hidden />
          <input
            aria-label="Buscar jugadas"
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder="Cliente, código, juego o premio"
            className="h-full w-full min-w-0 border-0 bg-transparent p-0 text-sm outline-none"
          />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <button
            key={f.id || "todas"}
            type="button"
            aria-pressed={estado === f.id}
            onClick={() => setEstado(f.id)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 ${estado === f.id ? "border-teal-600 bg-teal-50 text-teal-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
          >
            <span className="text-xs font-semibold">{f.texto}</span>
            <span className="text-xs text-slate-500">{cuenta(f.id)}</span>
          </button>
        ))}
      </div>
      {visibles.length === 0 ? (
        <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
          {jugadas.length
            ? "No hay jugadas con ese filtro."
            : "Todavía nadie jugó."}
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-semibold">Fecha</th>
                <th className="py-2 pr-3 font-semibold">Cliente</th>
                <th className="py-2 pr-3 font-semibold">Juego</th>
                <th className="py-2 pr-3 font-semibold">Pagó con</th>
                <th className="py-2 pr-3 font-semibold">Premio</th>
                <th className="py-2 pr-3 font-semibold">Código</th>
                <th className="py-2 pr-3 font-semibold">Estado</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((j) => (
                <tr key={j.id} className="border-t border-slate-100">
                  <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums text-slate-600">
                    {fechaYHora(j.createdAt)}
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-slate-800">
                    {j.cliente}
                  </td>
                  <td className="py-2.5 pr-3">{j.juego}</td>
                  <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums">
                    {j.costo}{" "}
                    {j.pago === "TICKETS"
                      ? j.costo === 1
                        ? "ticket"
                        : "tickets"
                      : "puntos"}
                  </td>
                  <td className="py-2.5 pr-3">{j.premio}</td>
                  <td className="py-2.5 pr-3 font-mono text-xs text-slate-600">
                    {j.codigo ?? "—"}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${COLOR_DE_ESTADO[j.estado]}`}
                    >
                      {NOMBRE_DE_ESTADO[j.estado]}
                    </span>
                    {j.canjeadoEn ? (
                      <span className="ml-2 text-xs text-slate-500">
                        {fecha(j.canjeadoEn)}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Ícono de cada tipo de premio, en el menú y en el selector de tipo. */
const ICONO_DE_PREMIO: Record<TipoDePremio, typeof Gift> = {
  REGALO: Gift,
  DESCUENTO_PORCENTAJE: Percent,
  DESCUENTO_MONTO: Coins,
  ENVIO_GRATIS: Truck,
  PUNTOS: Star,
  TICKETS: Ticket,
  NADA: Ban,
};

function IconoDeTipo({ tipo }: { tipo: TipoDePremio }) {
  const Icono = ICONO_DE_PREMIO[tipo];
  return <Icono size={16} aria-hidden />;
}

const EXPLICACION_DE_PREMIO: Record<TipoDePremio, string> = {
  REGALO:
    "Lo que vos quieras: un producto, una muestra, un servicio. Da un código.",
  DESCUENTO_PORCENTAJE: "Un % de descuento en la próxima compra. Da un código.",
  DESCUENTO_MONTO: "Pesos de descuento en la próxima compra. Da un código.",
  ENVIO_GRATIS: "El envío del próximo pedido sin cargo. Da un código.",
  PUNTOS: "Puntos que se suman solos a su saldo.",
  TICKETS: "Tickets para volver a jugar, se suman solos.",
  NADA: "No gana nada esta vez. Sirve para que no todos ganen.",
};

/** "Agregar premio": se elige el tipo, con qué es cada uno. */
function AgregarPremio({
  deshabilitado,
  onElegir,
}: {
  deshabilitado: boolean;
  onElegir: (tipo: TipoDePremio) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  // Como los selectores del sistema: se cierra con un clic afuera o con Esc.
  useEffect(() => {
    if (!abierto) return;
    const afuera = (event: PointerEvent) => {
      if (!caja.current?.contains(event.target as Node)) setAbierto(false);
    };
    const tecla = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAbierto(false);
    };
    document.addEventListener("pointerdown", afuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", afuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);
  return (
    <div ref={caja} className="relative">
      <Boton
        icono={<Plus size={15} />}
        disabled={deshabilitado}
        aria-expanded={abierto}
        onClick={() => setAbierto((a) => !a)}
      >
        Agregar premio
      </Boton>
      {abierto ? (
        <ul className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(15,60,80,.25)]">
          {(
            [
              "REGALO",
              "DESCUENTO_PORCENTAJE",
              "DESCUENTO_MONTO",
              "ENVIO_GRATIS",
              "PUNTOS",
              "TICKETS",
              "NADA",
            ] as TipoDePremio[]
          ).map((tipo) => (
            <li key={tipo}>
              <button
                type="button"
                onClick={() => {
                  setAbierto(false);
                  onElegir(tipo);
                }}
                className="group flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-teal-50 focus-visible:bg-teal-50 focus-visible:outline-none"
              >
                <span className="mt-0.5 shrink-0 text-teal-600">
                  <IconoDeTipo tipo={tipo} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-700 group-hover:text-teal-800">
                    {NOMBRE_DE_PREMIO[tipo]}
                  </span>
                  <span className="mt-0.5 block text-xs leading-4 text-slate-500">
                    {EXPLICACION_DE_PREMIO[tipo]}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function EditorDeJuego({
  inicial,
  nuevo,
  puntosEnCatalogo,
  onCancelar,
  onGuardar,
}: {
  inicial: JuegoBorrador;
  nuevo: boolean;
  puntosEnCatalogo: boolean;
  onCancelar: () => void;
  onGuardar: (datos: object) => Promise<void>;
}) {
  const [b, setB] = useState(inicial);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const cambiar = (cambios: Partial<JuegoBorrador>) =>
    setB((actual) => ({ ...actual, ...cambios }));
  const cambiarPremio = (i: number, cambios: Partial<PremioBorrador>) =>
    setB((actual) => ({
      ...actual,
      premios: actual.premios.map((p, j) =>
        j === i ? { ...p, ...cambios } : p,
      ),
    }));
  const probabilidades = probabilidadesDelBorrador(b.premios);
  const enviar = async (event: FormEvent) => {
    event.preventDefault();
    const armado = juegoParaEnviar(b);
    if ("error" in armado) {
      setError(armado.error ?? "Revisá los datos.");
      return;
    }
    setError("");
    setGuardando(true);
    try {
      await onGuardar(armado.datos);
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : String(causa));
      setGuardando(false);
    }
  };
  const Icono = ICONO[b.tipo];
  return (
    <form onSubmit={(e) => void enviar(e)} className="space-y-4">
      <section className={tarjeta}>
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
          <Icono size={18} className="text-teal-600" />
          {nuevo ? "Nuevo juego" : "Editar juego"} · {NOMBRE_DE_JUEGO[b.tipo]}
        </h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <label className="block text-sm text-slate-700">
            <span className="flex items-center gap-1.5">
              Nombre que ve el cliente
              <Ayuda titulo="Nombre que ve el cliente">
                El título del juego en el catálogo. Ej.: «Ruleta de verano».
              </Ayuda>
            </span>
            <input
              value={b.nombre}
              maxLength={80}
              onChange={(e) => cambiar({ nombre: e.target.value })}
              className={campo}
            />
          </label>
          <div className="text-sm text-slate-700">
            <span className="flex items-center gap-1.5">
              Tipo de juego
              <Ayuda titulo="Tipo de juego">
                Cómo se ve: ruleta, raspadita, cajas, máquina de pelotitas o
                huevo. El premio lo sortea el sistema igual en todos: sólo
                cambia la animación.
              </Ayuda>
            </span>
            <div className="mt-1">
              <ProductFilterSelect
                label="Tipo de juego"
                compact
                icon={<Icono size={16} />}
                value={b.tipo}
                options={(Object.keys(NOMBRE_DE_JUEGO) as TipoDeJuego[]).map(
                  (t) => ({ value: t, label: NOMBRE_DE_JUEGO[t] }),
                )}
                onChange={(v) => cambiar({ tipo: v as TipoDeJuego })}
              />
            </div>
          </div>
          <label className="block text-sm text-slate-700 md:col-span-2">
            <span className="flex items-center gap-1.5">
              Descripción (opcional)
              <Ayuda titulo="Descripción (opcional)">
                Una frase corta que aparece debajo del nombre en el catálogo.
                Ej.: «Jugá con tus tickets y ganá descuentos».
              </Ayuda>
            </span>
            <input
              value={b.descripcion}
              maxLength={300}
              placeholder="Ej.: Jugá con tus tickets y ganá descuentos."
              onChange={(e) => cambiar({ descripcion: e.target.value })}
              className={campo}
            />
          </label>
        </div>
        <div className="mt-2 grid gap-x-8 md:grid-cols-2">
          <div>
            <Interruptor
              label="Activo"
              hint="Apagado no se ve en el catálogo."
              ayuda="Si está apagado, el juego no aparece en el catálogo y nadie puede jugarlo. No se borra nada: lo podés prender cuando quieras."
              checked={b.activo}
              onChange={(activo) => cambiar({ activo })}
            />
            <Interruptor
              label="Se juega con tickets"
              hint="Los tickets se ganan comprando."
              ayuda="El cliente gasta tickets para jugar. Los tickets los gana con sus compras (lo configurás en «Cómo se ganan los tickets»). Podés activar tickets, puntos o los dos."
              checked={b.conTickets}
              onChange={(conTickets) => cambiar({ conTickets })}
            />
            {b.conTickets ? (
              <label className="block pb-2 text-sm text-slate-700">
                <span className="flex items-center gap-1.5">
                  Tickets por jugada
                  <Ayuda titulo="Tickets por jugada">
                    Cuántos tickets se descuentan por cada jugada. Ej.: 2 = cada
                    jugada cuesta 2 tickets.
                  </Ayuda>
                </span>
                <input
                  inputMode="numeric"
                  value={b.costoTickets}
                  onChange={(e) => cambiar({ costoTickets: e.target.value })}
                  className={campo}
                />
              </label>
            ) : null}
            <Interruptor
              label="Se juega con puntos"
              hint={
                puntosEnCatalogo
                  ? "Se descuentan del saldo de puntos del cliente."
                  : "Los puntos no están activos en el catálogo: no se va a poder."
              }
              ayuda="El cliente paga la jugada con los puntos del programa de puntos (los que suma con sus compras). Hace falta tener los puntos activos en el catálogo."
              checked={b.conPuntos}
              onChange={(conPuntos) => cambiar({ conPuntos })}
            />
            {b.conPuntos ? (
              <label className="block pb-2 text-sm text-slate-700">
                <span className="flex items-center gap-1.5">
                  Puntos por jugada
                  <Ayuda titulo="Puntos por jugada">
                    Cuántos puntos se descuentan por cada jugada. Ej.: 500.
                  </Ayuda>
                </span>
                <input
                  inputMode="numeric"
                  value={b.costoPuntos}
                  onChange={(e) => cambiar({ costoPuntos: e.target.value })}
                  className={campo}
                />
              </label>
            ) : null}
          </div>
          <div className="space-y-3 pt-3">
            <label className="block text-sm text-slate-700">
              <span className="flex items-center gap-1.5">
                Jugadas por cliente por día
                <Ayuda titulo="Jugadas por cliente por día">
                  Cuántas veces puede jugar este juego cada cliente en un día.
                  Vacío: sin límite. Ej.: 3 = hasta tres veces por día; al otro
                  día puede volver a jugar.
                </Ayuda>
              </span>
              <input
                inputMode="numeric"
                value={b.limiteDiario}
                onChange={(e) => cambiar({ limiteDiario: e.target.value })}
                className={campo}
              />
            </label>
            <label className="block text-sm text-slate-700">
              <span className="flex items-center gap-1.5">
                Días para canjear un premio
                <Ayuda titulo="Días para canjear un premio">
                  Los premios con código (descuentos, envío gratis y premios
                  propios) se retiran en el local. Estos son los días que tiene
                  el cliente para hacerlo; después el código vence.
                </Ayuda>
              </span>
              <input
                inputMode="numeric"
                value={b.venceDias}
                onChange={(e) => cambiar({ venceDias: e.target.value })}
                className={campo}
              />
            </label>
          </div>
        </div>
      </section>

      <section className={tarjeta}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-800">
              Premios y probabilidades
            </h2>
            <p className="text-xs text-slate-500">
              El peso de cada premio define cuántas veces sale: la probabilidad
              es su peso sobre la suma de todos. Un cupo limita cuántos se
              pueden ganar en total.
            </p>
          </div>
          <AgregarPremio
            deshabilitado={b.premios.length >= 12}
            onElegir={(tipo) =>
              cambiar({
                premios: [...b.premios, premioNuevo(tipo, b.premios.length)],
              })
            }
          />
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="w-14 py-2 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    Color
                    <Ayuda titulo="Color">
                      El color del gajo en la ruleta y de la pelotita en la
                      máquina. Sirve para distinguir los premios.
                    </Ayuda>
                  </span>
                </th>
                <th className="py-2 pr-2 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    Premio
                    <Ayuda titulo="Premio">
                      El nombre que ve el cliente. Abajo podés escribir qué se
                      lleva exactamente o las condiciones; lo ve el cliente en
                      su cupón y la cajera al entregarlo.
                    </Ayuda>
                  </span>
                </th>
                <th className="w-56 py-2 pr-2 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    Tipo
                    <Ayuda titulo="Tipo">
                      Qué gana el cliente. «% de descuento», «$ de descuento»,
                      «Envío gratis» y «Premio propio» le dan un código que
                      muestra en el local. «Puntos» y «Tickets» se suman solos a
                      su saldo. «Seguí participando» no gana nada.
                    </Ayuda>
                  </span>
                </th>
                <th className="w-32 py-2 pr-2 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    Valor
                    <Ayuda titulo="Valor">
                      Cuánto vale el premio: el porcentaje (10 = 10 %), el monto
                      en pesos, o la cantidad de puntos o tickets. Envío gratis,
                      premio propio y seguí participando no llevan valor.
                    </Ayuda>
                  </span>
                </th>
                <th className="w-24 py-2 pr-2 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    Peso
                    <Ayuda titulo="Peso">
                      Qué tan seguido sale este premio comparado con los otros.
                      Si uno tiene peso 30 y otro 10, el primero sale tres veces
                      más. No hace falta que sumen 100: el % se calcula solo.
                    </Ayuda>
                  </span>
                </th>
                <th className="w-20 py-2 pr-2 text-right font-semibold">
                  <span className="inline-flex items-center gap-1">
                    %
                    <Ayuda titulo="Probabilidad">
                      La probabilidad real de que salga en cada jugada: su peso
                      dividido la suma de todos los pesos. Es lo que ve el
                      cliente en «Premios y probabilidades».
                    </Ayuda>
                  </span>
                </th>
                <th className="w-24 py-2 pr-2 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    Cupo
                    <Ayuda titulo="Cupo">
                      Cuántas veces se puede ganar este premio en total. Ej.: 10
                      = cuando salió 10 veces deja de salir y su probabilidad
                      pasa a los demás. Vacío: sin límite. Útil para premios
                      caros.
                    </Ayuda>
                  </span>
                </th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {b.premios.map((p, i) => (
                <tr key={i} className="border-t border-slate-100 align-top">
                  <td className="py-2">
                    <input
                      type="color"
                      aria-label={`Color del premio ${i + 1}`}
                      value={p.color}
                      onChange={(e) =>
                        cambiarPremio(i, { color: e.target.value })
                      }
                      className="h-9 w-9 cursor-pointer rounded border border-slate-200"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      aria-label={`Nombre del premio ${i + 1}`}
                      value={p.nombre}
                      maxLength={60}
                      onChange={(e) =>
                        cambiarPremio(i, { nombre: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                    />
                    <input
                      aria-label={`Qué se lleva el cliente con el premio ${i + 1}`}
                      value={p.descripcion}
                      maxLength={200}
                      placeholder={
                        p.tipo === "REGALO"
                          ? "Qué se lleva. Ej.: Protector solar 50 ml de regalo"
                          : "Condiciones (opcional). Ej.: en compras desde $ 20.000"
                      }
                      onChange={(e) =>
                        cambiarPremio(i, { descripcion: e.target.value })
                      }
                      className="mt-1 h-8 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-xs placeholder:text-slate-400"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <ProductFilterSelect
                      label={`Tipo del premio ${i + 1}`}
                      compact
                      flotante
                      icon={<IconoDeTipo tipo={p.tipo} />}
                      value={p.tipo}
                      options={(
                        Object.keys(NOMBRE_DE_PREMIO) as TipoDePremio[]
                      ).map((t) => ({ value: t, label: NOMBRE_DE_PREMIO[t] }))}
                      onChange={(v) =>
                        cambiarPremio(i, { tipo: v as TipoDePremio })
                      }
                    />
                  </td>
                  <td className="py-2 pr-2">
                    {UNIDAD[p.tipo] ? (
                      <span className="flex items-center gap-1">
                        <input
                          aria-label={`Valor del premio ${i + 1}`}
                          inputMode="decimal"
                          value={p.valor}
                          onChange={(e) =>
                            cambiarPremio(i, { valor: e.target.value })
                          }
                          className="h-10 w-full rounded-lg border border-slate-200 px-2 text-sm tabular-nums"
                        />
                        <span className="text-xs text-slate-500">
                          {UNIDAD[p.tipo]}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      aria-label={`Peso del premio ${i + 1}`}
                      inputMode="numeric"
                      value={p.peso}
                      onChange={(e) =>
                        cambiarPremio(i, { peso: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-200 px-2 text-sm tabular-nums"
                    />
                  </td>
                  <td className="py-2 pr-2 text-right font-semibold tabular-nums text-slate-700">
                    {probabilidades[i]!.toLocaleString("es-AR", {
                      maximumFractionDigits: 1,
                    })}{" "}
                    %
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      aria-label={`Cupo del premio ${i + 1}`}
                      inputMode="numeric"
                      placeholder="Sin cupo"
                      value={p.cupo}
                      onChange={(e) =>
                        cambiarPremio(i, { cupo: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-200 px-2 text-sm tabular-nums"
                    />
                  </td>
                  <td className="py-2">
                    <button
                      type="button"
                      aria-label={`Quitar el premio ${i + 1}`}
                      disabled={b.premios.length <= 2}
                      onClick={() =>
                        cambiar({
                          premios: b.premios.filter((_, j) => j !== i),
                        })
                      }
                      className="grid size-9 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-slate-100">
          {b.premios.map((p, i) => (
            <span
              key={i}
              style={{
                width: `${probabilidades[i]}%`,
                backgroundColor: p.color,
              }}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Recomendado: un premio "Seguí participando" para que no todos ganen, y
          cupo en los premios caros. Las probabilidades se muestran al cliente.
        </p>
      </section>

      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Boton
          icono={<X size={15} />}
          onClick={onCancelar}
          disabled={guardando}
        >
          Cancelar
        </Boton>
        <Boton
          type="submit"
          variante="primario"
          icono={<Save size={15} />}
          disabled={guardando}
        >
          Guardar juego
        </Boton>
      </div>
    </form>
  );
}
