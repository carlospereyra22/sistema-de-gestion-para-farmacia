import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  Link2,
  PencilLine,
  Trash2,
  UserRoundCheck,
  UserRoundPen,
  X,
} from "lucide-react";
import { Ayuda } from "../ayuda";
import { Boton } from "../boton";
import { ProductFilterSelect } from "../product-filter-select";
import { WhatsAppIcon } from "../whatsapp-icon";
import { fechaCorta, fechaYHora } from "../lib/finanzas";
import type { AlcanceFinanzas } from "./api";
import {
  anularInvitacion,
  cambiarAccesoContador,
  invitarContador,
  linkDeInvitacion,
  obtenerContadores,
  quitarContador,
  type AccesoContador,
  type Contador,
  type InvitacionPendiente,
} from "./contador-api";
import { Aviso, Dialogo } from "./piezas";
import { Espera } from "../espera";
import { useRecordado } from "../lib/recordado";

/**
 * El contador de la farmacia (SISTEMA-151): un link para pasarle, y la
 * decisión de si sólo ve Finanzas o también registra. Lo usa quien administra
 * usuarios (USER_MANAGE).
 */

const mensaje = (error: unknown) =>
  error instanceof Error ? error.message : "No se pudo completar la operación.";

const NOMBRE_ACCESO: Record<AccesoContador, string> = {
  VER: "Sólo ver",
  MODIFICAR: "Puede modificar",
};

/** Qué hace cada acceso, con o sin Tesorería (SISTEMA-160). */
const detalleAcceso = (acceso: AccesoContador, conTesoreria: boolean) =>
  acceso === "VER"
    ? `Mira ${conTesoreria ? "Tesorería y Contabilidad" : "Contabilidad"}, exporta y revisa. No registra nada.`
    : `Además carga asientos, genera los del mes y cierra períodos y ejercicios${conTesoreria ? "; también registra en Tesorería" : ""}.`;

/** "Sólo ver · con Tesorería". */
const nombreCompleto = (acceso: AccesoContador, conTesoreria: boolean) =>
  `${NOMBRE_ACCESO[acceso]} · ${conTesoreria ? "con Tesorería" : "sólo Contabilidad"}`;

type Contadores = {
  contadores: Contador[];
  invitaciones: InvitacionPendiente[];
};

/** Botón de la barra de Tesorería y Contabilidad; sólo con USER_MANAGE. */
export function BotonContador({
  alcance,
  permissionCodes,
  soloIcono,
}: {
  alcance: AlcanceFinanzas;
  permissionCodes: readonly string[];
  /** Cuándo queda sólo el ícono, según el lugar que haya en la barra. */
  soloIcono?: { boton: string; texto: string };
}) {
  const [abierto, setAbierto] = useState(false);
  const puede = permissionCodes.includes("USER_MANAGE");
  // La lista se pide de antemano: si no, la ventana se abría chica y crecía al
  // llegar (SISTEMA-194). Si falla, la ventana la vuelve a pedir y avisa.
  const [leidos, setLeidos] = useRecordado<Contadores>("contadores");
  const falta = puede && !leidos;
  const { token, organizationId } = alcance;
  useEffect(() => {
    if (!falta) return;
    let vigente = true;
    obtenerContadores({ token, organizationId })
      .then((lista) => vigente && setLeidos(lista))
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [falta, token, organizationId, setLeidos]);
  if (!puede) return null;
  return (
    <>
      <Boton
        icono={<UserRoundPen size={15} />}
        soloIcono={soloIcono}
        onClick={() => setAbierto(true)}
        ayuda="Genera un link para tu contador: entra con su usuario y ve sólo Finanzas. Vos decidís si sólo mira o también puede registrar."
      >
        Contador
      </Boton>
      {abierto && (
        <DialogoContador alcance={alcance} onClose={() => setAbierto(false)} />
      )}
    </>
  );
}

export function DialogoContador({
  alcance,
  onClose,
}: {
  alcance: AlcanceFinanzas;
  onClose: () => void;
}) {
  const [datos, setDatos] = useRecordado<Contadores>("contadores");
  const [acceso, setAcceso] = useState<AccesoContador>("VER");
  // El dueño decide si ve Tesorería (SISTEMA-160); como antes, arranca en sí.
  const [conTesoreria, setConTesoreria] = useState(true);
  const [link, setLink] = useState<{
    url: string;
    acceso: AccesoContador;
    conTesoreria: boolean;
  }>();
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aQuitar, setAQuitar] = useState<string>();
  const { token, organizationId } = alcance;
  useEffect(() => {
    let vigente = true;
    obtenerContadores({ token, organizationId })
      .then((resultado) => vigente && setDatos(resultado))
      .catch((causa: unknown) => vigente && setError(mensaje(causa)));
    return () => {
      vigente = false;
    };
  }, [token, organizationId, setDatos]);
  /** Lo que devuelve `accion` se muestra junto con la lista al día: así la
   * ventana crece una sola vez (SISTEMA-194). */
  const hacer = async (accion: () => Promise<unknown>) => {
    setOcupado(true);
    setError("");
    try {
      const mostrar = await accion();
      const lista = await obtenerContadores({ token, organizationId }).catch(
        () => undefined,
      );
      if (lista) setDatos(lista);
      if (typeof mostrar === "function") mostrar();
    } catch (causa) {
      setError(mensaje(causa));
    } finally {
      setOcupado(false);
    }
  };
  const generar = () =>
    hacer(async () => {
      const invitacion = await invitarContador(alcance, acceso, conTesoreria);
      return () => {
        setLink({
          url: linkDeInvitacion(invitacion.codigo),
          acceso,
          conTesoreria,
        });
        setCopiado(false);
      };
    });
  const copiar = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopiado(true);
    } catch {
      setError("No se pudo copiar: seleccioná el link y copialo a mano.");
    }
  };
  const textoWhatsApp = link
    ? `Hola, te paso el acceso a la contabilidad de la empresa en Farmatec (${nombreCompleto(link.acceso, link.conTesoreria).toLowerCase()}). Abrí este link y creá tu usuario: ${link.url} — vale 7 días.`
    : "";
  return (
    <Dialogo
      titulo="Acceso del contador"
      icono={<UserRoundCheck size={18} />}
      ancho="lg"
      onClose={() => !ocupado && onClose()}
      pie={
        <Boton icono={<X size={15} />} tecla="Esc" onClick={onClose}>
          Cerrar
        </Boton>
      }
    >
      <p className="mb-4 text-sm text-slate-600">
        Generá un link y pasáselo a tu contador. Con él crea su usuario (o usa
        el que ya tiene, si atiende otras empresas) y entra{" "}
        <strong className="font-semibold text-slate-800">
          sólo a Contabilidad y, si querés, a Tesorería
        </strong>
        : no ve ventas, stock, clientes ni la configuración.
      </p>

      <section className="rounded-xl border border-slate-200 p-4">
        <h3 className="mb-3 flex items-center gap-1 text-sm font-semibold text-slate-800">
          Nuevo link
          <Ayuda titulo="Nuevo link">
            Vale 7 días y una sola vez. El link se muestra sólo ahora: si lo
            perdés, generá otro y anulá el anterior.
          </Ayuda>
        </h3>
        <div
          role="radiogroup"
          aria-label="Qué puede hacer el contador"
          className="grid gap-2 sm:grid-cols-2"
        >
          {(["VER", "MODIFICAR"] as const).map((opcion) => (
            <button
              key={opcion}
              type="button"
              role="radio"
              aria-checked={acceso === opcion}
              onClick={() => setAcceso(opcion)}
              className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${acceso === opcion ? "border-marca-535 bg-marca-970" : "border-slate-200 bg-white hover:border-marca-908"}`}
            >
              <span
                aria-hidden
                className={`grid size-8 shrink-0 place-items-center rounded-lg ${acceso === opcion ? "bg-white text-marca-535" : "bg-slate-50 text-slate-500"}`}
              >
                {opcion === "VER" ? (
                  <Eye size={16} />
                ) : (
                  <PencilLine size={16} />
                )}
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-800">
                  {NOMBRE_ACCESO[opcion]}
                </span>
                <span className="mt-0.5 block text-xs leading-4 text-slate-500">
                  {detalleAcceso(opcion, conTesoreria)}
                </span>
              </span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-teal-700"
              checked={conTesoreria}
              onChange={(evento) => setConTesoreria(evento.target.checked)}
            />
            <span>
              <span className="font-semibold text-slate-800">
                También ve Tesorería
              </span>
              <span className="block text-xs text-slate-500">
                Cuentas, saldos, movimientos y cierres de caja. Sin esto, sólo
                Contabilidad.
              </span>
            </span>
          </label>
          <Boton
            variante="primario"
            icono={<Link2 size={15} />}
            disabled={ocupado}
            onClick={() => void generar()}
          >
            Generar link
          </Boton>
        </div>
        {link && (
          <div className="mt-3 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
            <p className="text-sm font-semibold text-slate-800">
              Link listo (
              {nombreCompleto(link.acceso, link.conTesoreria).toLowerCase()})
            </p>
            <input
              readOnly
              aria-label="Link para el contador"
              value={link.url}
              onFocus={(evento) => evento.currentTarget.select()}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-700"
            />
            <div className="flex flex-wrap gap-2">
              <Boton
                variante="suave"
                icono={copiado ? <Check size={14} /> : <Copy size={14} />}
                onClick={() => void copiar()}
              >
                {copiado ? "Copiado" : "Copiar link"}
              </Boton>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(textoWhatsApp)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white pl-1.5 pr-3.5 text-sm font-semibold text-slate-700 shadow-sm hover:border-marca-908 hover:bg-marca-970 hover:text-marca-535"
              >
                <span className="grid size-7 place-items-center rounded-lg bg-slate-50 text-emerald-600">
                  <WhatsAppIcon size={15} />
                </span>
                Enviar por WhatsApp
              </a>
            </div>
            <p className="text-xs text-slate-500">
              Vale 7 días y una sola vez. Se muestra sólo ahora.
            </p>
          </div>
        )}
      </section>

      {error && (
        <div className="mt-3">
          <Aviso>{error}</Aviso>
        </div>
      )}

      <section className="mt-5">
        <h3 className="mb-2 flex items-center gap-1 text-sm font-semibold text-slate-800">
          Contadores
          <Ayuda titulo="Contadores">
            Quiénes entraron con un link. Podés cambiar en cualquier momento si
            sólo ven o también modifican. «Sin acceso» lo suspende y sigue en la
            lista; «Quitar» lo saca de la empresa (sus asientos quedan). Todo
            queda en Auditoría.
          </Ayuda>
        </h3>
        {!datos ? (
          // El lugar de un renglón: la ventana no se corre al llegar.
          <p className="min-h-[46px] py-3 text-sm text-slate-500">
            {error ? (
              "No se pudo traer la información."
            ) : (
              <Espera>Consultando…</Espera>
            )}
          </p>
        ) : !datos.contadores.length ? (
          <p className="rounded-xl border border-dashed border-slate-200 px-4 py-3 text-sm text-slate-500">
            Todavía no hay contadores. Generá un link y pasáselo.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {datos.contadores.map((contador) => (
              <li
                key={contador.userId}
                className="flex flex-wrap items-center gap-3 px-4 py-2.5"
              >
                <span className="min-w-0 flex-1 basis-40">
                  <span className="block truncate text-sm font-medium text-slate-800">
                    {contador.nombre || contador.email}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {contador.nombre ? `${contador.email} · ` : ""}desde el{" "}
                    {fechaCorta(contador.desde)}
                    {contador.otrosRoles
                      ? " · tiene otros roles (ver Usuarios)"
                      : ""}
                    {contador.activo && contador.acceso
                      ? ` · ${contador.conTesoreria ? "con Tesorería" : "sólo Contabilidad"}`
                      : ""}
                  </span>
                </span>
                {aQuitar === contador.userId ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-slate-700">
                      ¿Quitarlo de la empresa?
                    </span>
                    <Boton
                      variante="peligro"
                      icono={<Trash2 size={14} />}
                      disabled={ocupado}
                      onClick={() =>
                        void hacer(() =>
                          quitarContador(alcance, contador.userId),
                        ).then(() => setAQuitar(undefined))
                      }
                    >
                      Sí, quitar
                    </Boton>
                    <Boton
                      icono={<X size={14} />}
                      disabled={ocupado}
                      onClick={() => setAQuitar(undefined)}
                    >
                      Cancelar
                    </Boton>
                  </div>
                ) : (
                  <>
                    {/* Tesorería sí o no, sin cambiar lo que puede hacer (SISTEMA-160). */}
                    <label
                      className={`flex items-center gap-2 text-sm ${contador.activo && contador.acceso ? "cursor-pointer text-slate-700" : "text-slate-400"}`}
                      title="Si además de Contabilidad ve Tesorería."
                    >
                      <input
                        type="checkbox"
                        className="size-4 accent-teal-700"
                        aria-label={`${contador.nombre || contador.email} ve Tesorería`}
                        checked={contador.conTesoreria}
                        disabled={
                          ocupado || !contador.activo || !contador.acceso
                        }
                        onChange={(evento) => {
                          const acceso = contador.acceso;
                          if (!acceso) return;
                          void hacer(() =>
                            cambiarAccesoContador(
                              alcance,
                              contador.userId,
                              acceso,
                              evento.target.checked,
                            ),
                          );
                        }}
                      />
                      Tesorería
                    </label>
                    <div className="w-48">
                      <ProductFilterSelect
                        flotante
                        compact
                        label={`Acceso de ${contador.email}`}
                        icon={null}
                        value={
                          contador.activo && contador.acceso
                            ? contador.acceso
                            : "NINGUNO"
                        }
                        disabled={ocupado}
                        options={[
                          { value: "VER", label: NOMBRE_ACCESO.VER },
                          {
                            value: "MODIFICAR",
                            label: NOMBRE_ACCESO.MODIFICAR,
                          },
                          { value: "NINGUNO", label: "Sin acceso" },
                        ]}
                        onChange={(valor) =>
                          void hacer(() =>
                            cambiarAccesoContador(
                              alcance,
                              contador.userId,
                              valor === "NINGUNO"
                                ? null
                                : (valor as AccesoContador),
                            ),
                          )
                        }
                      />
                    </div>
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => setAQuitar(contador.userId)}
                      aria-label={`Quitar a ${contador.nombre || contador.email}`}
                      title="Quitar de la empresa: deja de figurar acá; su usuario y sus asientos quedan."
                      className="grid size-10 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {datos && datos.invitaciones.length > 0 && (
        <section className="mt-5">
          <h3 className="mb-2 text-sm font-semibold text-slate-800">
            Links sin usar
          </h3>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {datos.invitaciones.map((invitacion) => (
              <li
                key={invitacion.id}
                className="flex flex-wrap items-center gap-3 px-4 py-2.5"
              >
                <span className="min-w-0 flex-1 basis-40 text-sm text-slate-700">
                  {nombreCompleto(invitacion.acceso, invitacion.conTesoreria)}
                  <span className="block text-xs text-slate-500">
                    Lo generó {invitacion.creadoPor} · vence el{" "}
                    {fechaYHora(invitacion.expiraAt)}
                  </span>
                </span>
                <Boton
                  variante="peligro"
                  icono={<X size={14} />}
                  disabled={ocupado}
                  ayuda="El link deja de funcionar. Sirve si lo mandaste a quien no correspondía."
                  onClick={() =>
                    void hacer(() => anularInvitacion(alcance, invitacion.id))
                  }
                >
                  Anular
                </Boton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Dialogo>
  );
}
