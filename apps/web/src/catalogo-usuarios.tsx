import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRecordado } from "./lib/recordado";
import {
  Plus,
  RotateCcw,
  Save,
  ShoppingBag,
  UserRound,
  Users,
  X,
} from "lucide-react";

import { Boton } from "./boton";

import { getParties, type Party } from "./lib/api";
import {
  asignarGrupoDeCliente,
  cambiarUsuarioPortal,
  crearUsuarioPortal,
  getGruposDeClientes,
  getUsuariosPortal,
  type GrupoDeClientes,
  type UsuarioPortal,
} from "./lib/catalogo-online-api";
import { CatalogoGrupos } from "./catalogo-grupos";
import { minimoParaEscribir } from "./lib/catalogo-online";
import { pesosAMinor } from "./lib/oferta-formulario";
import { MoneyInput } from "./money-input";
import { ProductFilterSelect } from "./product-filter-select";
import { StatusToast } from "./status-toast";
import { VentanaPopup } from "./ventana-popup";
import { origenDelUsuario } from "./lib/catalogo-registro";
import { SinRespuesta } from "./sin-respuesta";
import { useReintento } from "./lib/use-reintento";

const SIN_GRUPOS: GrupoDeClientes[] = [];

const pesos = (minor: string) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  }).format(Number(minor) / 100);

const fecha = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date(iso))
    : "Nunca";

const campo =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm";

/** Usuarios del portal: clientes que entran al catálogo a pedir (SISTEMA-107). */
export function CatalogoUsuarios({
  token,
  organizationId,
  onError,
}: {
  token: string;
  organizationId: string;
  onError: (message: string) => void;
}) {
  const [leidos, setUsuarios] = useRecordado<UsuarioPortal[]>(
    "usuarios-del-portal",
  );
  const usuarios = leidos ?? [];
  const [clientes, setClientes] = useState<Party[]>([]);
  const [creando, setCreando] = useState(false);
  const [claveDe, setClaveDe] = useState<string>();
  // Mínimo propio del usuario (SISTEMA-125).
  const [minimoDe, setMinimoDe] = useState<UsuarioPortal>();
  const [guardado, setGuardado] = useState("");
  // Grupos de clientes (SISTEMA-127): se arman acá y dirigen banners.
  const [leidasGrupos, setGrupos] =
    useRecordado<GrupoDeClientes[]>("grupos-de-clientes");
  const grupos = leidasGrupos ?? SIN_GRUPOS;
  const [viendoGrupos, setViendoGrupos] = useState(false);
  const falla = useCallback(
    (cause: unknown) =>
      onError(cause instanceof Error ? cause.message : String(cause)),
    [onError],
  );

  const cargarGrupos = useCallback(
    () =>
      getGruposDeClientes(token, organizationId).then(setGrupos).catch(falla),
    [token, organizationId, falla, setGrupos],
  );
  useEffect(() => {
    void cargarGrupos();
  }, [cargarGrupos]);

  // El grupo es del cliente: cambia en todos sus usuarios.
  const elegirGrupo = async (usuario: UsuarioPortal, groupId: string) => {
    const grupo = grupos.find((g) => g.id === groupId) ?? null;
    try {
      await asignarGrupoDeCliente(
        token,
        organizationId,
        usuario.customerId,
        grupo?.id ?? null,
      );
      setUsuarios((lista) =>
        lista?.map((u) =>
          u.customerId === usuario.customerId
            ? {
                ...u,
                groupId: grupo?.id ?? null,
                groupName: grupo?.name ?? null,
              }
            : u,
        ),
      );
      await cargarGrupos();
      setGuardado(
        grupo
          ? `${usuario.customerName} está en "${grupo.name}".`
          : `${usuario.customerName} quedó sin grupo.`,
      );
    } catch (cause) {
      falla(cause);
    }
  };

  const { fallo, setFallo, intento, reintentar } = useReintento();
  useEffect(() => {
    void getUsuariosPortal(token, organizationId)
      .then(setUsuarios)
      .catch((cause: unknown) => {
        setFallo(true);
        falla(cause);
      });
    void getParties(token, organizationId, "customers")
      .then((lista) => setClientes(lista.filter((c) => c.active !== false)))
      .catch(falla);
  }, [token, organizationId, falla, setUsuarios, intento, setFallo]);

  const reemplazar = (nuevo: UsuarioPortal) =>
    setUsuarios((lista = []) => {
      const existe = lista.some(({ id }) => id === nuevo.id);
      return existe
        ? lista.map((u) => (u.id === nuevo.id ? nuevo : u))
        : [...lista, nuevo];
    });

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-72 text-sm text-slate-600">
          Cada usuario queda atado a un cliente: pide con la lista de precios de
          ese cliente y sus pedidos aparecen a su nombre.
        </p>
        <div className="flex shrink-0 gap-2">
          <Boton
            icono={<Users size={15} />}
            onClick={() => setViendoGrupos(true)}
          >
            Grupos
          </Boton>
          <button
            type="button"
            onClick={() => setCreando(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <Plus size={16} aria-hidden /> Agregar usuario
          </button>
        </div>
      </div>
      {creando ? (
        <NuevoUsuario
          clientes={clientes}
          onCancelar={() => setCreando(false)}
          onGuardar={async (datos) => {
            try {
              reemplazar(
                await crearUsuarioPortal(token, organizationId, datos),
              );
              setCreando(false);
            } catch (cause) {
              falla(cause);
            }
          }}
        />
      ) : null}
      <div
        data-posicion="usuarios-del-portal"
        className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-white"
      >
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2.5 font-medium">Nombre</th>
              <th className="px-4 py-2.5 font-medium">Correo</th>
              <th className="px-4 py-2.5 font-medium">Cliente</th>
              <th className="px-4 py-2.5 font-medium">Grupo</th>
              <th className="px-4 py-2.5 font-medium">Estado</th>
              <th className="px-4 py-2.5 font-medium">Pedido mínimo</th>
              <th className="px-4 py-2.5 font-medium">Último ingreso</th>
              <th className="px-4 py-2.5 font-medium">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((usuario) => (
              <tr key={usuario.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium text-slate-800">
                  {usuario.name}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {usuario.email}
                  {/* Cómo se creó (SISTEMA-172). */}
                  <span className="block text-[13px] text-slate-500">
                    {origenDelUsuario(usuario.signupSource, usuario.google)}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-700">
                  {usuario.customerName}
                </td>
                <td className="w-52 px-4 py-2">
                  {grupos.length ? (
                    <ProductFilterSelect
                      compact
                      flotante
                      label={`Grupo de ${usuario.customerName}`}
                      icon={null}
                      value={usuario.groupId ?? ""}
                      options={[
                        { value: "", label: "Sin grupo" },
                        ...grupos.map((g) => ({ value: g.id, label: g.name })),
                      ]}
                      onChange={(groupId) => void elegirGrupo(usuario, groupId)}
                    />
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      usuario.active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {usuario.active ? "Activo" : "Inactivo"}
                  </span>
                </td>
                <td className="px-4 py-3 tabular-nums">
                  {usuario.minimumOrderMinor ? (
                    <span className="font-medium text-slate-800">
                      {pesos(usuario.minimumOrderMinor)}
                    </span>
                  ) : (
                    <span className="text-slate-500">El de la empresa</span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {fecha(usuario.lastLoginAt)}
                </td>
                <td className="px-4 py-3">
                  {claveDe === usuario.id ? (
                    <NuevaClave
                      onCancelar={() => setClaveDe(undefined)}
                      onGuardar={async (password) => {
                        try {
                          reemplazar(
                            await cambiarUsuarioPortal(
                              token,
                              organizationId,
                              usuario.id,
                              { password },
                            ),
                          );
                          setClaveDe(undefined);
                        } catch (cause) {
                          falla(cause);
                        }
                      }}
                    />
                  ) : (
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setMinimoDe(usuario)}
                        className="whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1 text-xs hover:bg-slate-50"
                      >
                        Pedido mínimo
                      </button>
                      <button
                        type="button"
                        onClick={() => setClaveDe(usuario.id)}
                        className="whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1 text-xs hover:bg-slate-50"
                      >
                        Cambiar contraseña
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void cambiarUsuarioPortal(
                            token,
                            organizationId,
                            usuario.id,
                            { active: !usuario.active },
                          )
                            .then(reemplazar)
                            .catch(falla)
                        }
                        className="whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1 text-xs hover:bg-slate-50"
                      >
                        {usuario.active ? "Desactivar" : "Activar"}
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!leidos && fallo ? (
          <p className="p-10 text-center">
            <SinRespuesta onReintentar={reintentar} />
          </p>
        ) : null}
        {leidos && !usuarios.length ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-500">
            <UserRound size={28} aria-hidden />
            Todavía no hay usuarios del portal. Agregá uno para que un cliente
            pueda pedir desde el catálogo.
          </div>
        ) : null}
      </div>
      {minimoDe ? (
        <MinimoDelUsuario
          usuario={minimoDe}
          onCerrar={() => setMinimoDe(undefined)}
          onGuardar={async (minimumOrderMinor) => {
            try {
              reemplazar(
                await cambiarUsuarioPortal(token, organizationId, minimoDe.id, {
                  minimumOrderMinor,
                }),
              );
              setMinimoDe(undefined);
              setGuardado(
                minimumOrderMinor
                  ? `Pedido mínimo de ${minimoDe.name}: ${pesos(minimumOrderMinor)}.`
                  : `${minimoDe.name} usa el pedido mínimo de la empresa.`,
              );
            } catch (cause) {
              falla(cause);
            }
          }}
        />
      ) : null}
      {viendoGrupos ? (
        <CatalogoGrupos
          token={token}
          organizationId={organizationId}
          grupos={grupos}
          onCerrar={() => setViendoGrupos(false)}
          onCambio={async (aviso) => {
            await cargarGrupos();
            // Un grupo dado de baja deja a sus clientes sin grupo.
            setUsuarios(await getUsuariosPortal(token, organizationId));
            setGuardado(aviso);
          }}
        />
      ) : null}
      {guardado ? (
        <StatusToast
          key={guardado}
          message={guardado}
          onClose={() => setGuardado("")}
        />
      ) : null}
    </section>
  );
}

/**
 * Pedido mínimo propio de un usuario del catálogo (SISTEMA-125): reemplaza al
 * de la farmacia. Vacío, usa el de la farmacia. Vale según "Aplica a" de la
 * configuración (todos los pedidos o sólo envío a domicilio).
 */
function MinimoDelUsuario({
  usuario,
  onCerrar,
  onGuardar,
}: {
  usuario: UsuarioPortal;
  onCerrar: () => void;
  onGuardar: (minimumOrderMinor: string | null) => Promise<void>;
}) {
  const [monto, setMonto] = useState(
    minimoParaEscribir(usuario.minimumOrderMinor),
  );
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const guardar = async (valor: string | null) => {
    setGuardando(true);
    await onGuardar(valor);
    setGuardando(false);
  };
  return (
    <VentanaPopup
      titulo="Pedido mínimo del usuario"
      subtitulo={`${usuario.name} · ${usuario.customerName}`}
      icono={<ShoppingBag size={20} />}
      ancho="640px"
      ocupado={guardando}
      onCerrar={onCerrar}
      pie={
        <>
          {error ? (
            <p role="alert" className="mr-auto text-sm text-rose-700">
              {error}
            </p>
          ) : null}
          {usuario.minimumOrderMinor ? (
            <Boton
              icono={<RotateCcw size={15} />}
              disabled={guardando}
              onClick={() => void guardar(null)}
            >
              Usar el de la empresa
            </Boton>
          ) : null}
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={guardando}
            onClick={onCerrar}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            disabled={guardando}
            onClick={() => {
              if (!monto.trim()) return void guardar(null);
              const minor = pesosAMinor(monto);
              if (!minor) {
                setError("Escribí el monto en pesos (por ejemplo 50.000).");
                return;
              }
              setError("");
              void guardar(String(minor));
            }}
          >
            Guardar
          </Boton>
        </>
      }
    >
      <div className="flex flex-col gap-2 p-1">
        <MoneyInput
          label="Monto mínimo"
          ariaLabel="Pedido mínimo del usuario"
          labelClassName="block text-sm font-medium text-slate-700"
          value={monto}
          onChange={setMonto}
        />
        <p className="text-xs text-slate-500">
          Reemplaza al pedido mínimo de la empresa para este usuario. Vacío, usa
          el de la empresa. Vale para los pedidos que indica "Aplica a" en
          Configuración.
        </p>
      </div>
    </VentanaPopup>
  );
}

function NuevoUsuario({
  clientes,
  onCancelar,
  onGuardar,
}: {
  clientes: Party[];
  onCancelar: () => void;
  onGuardar: (datos: {
    customerId: string;
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
}) {
  const [customerId, setCustomerId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [enviando, setEnviando] = useState(false);
  const enviar = async (event: FormEvent) => {
    event.preventDefault();
    setEnviando(true);
    try {
      await onGuardar({ customerId, name, email, password });
    } finally {
      setEnviando(false);
    }
  };
  return (
    <form
      onSubmit={(event) => void enviar(event)}
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2 xl:grid-cols-4"
    >
      <div className="text-sm font-medium text-slate-700">
        Cliente
        <div className="mt-1">
          <ProductFilterSelect
            label="Cliente"
            value={customerId}
            icon={<UserRound size={16} aria-hidden />}
            options={[
              { value: "", label: "Elegí un cliente" },
              ...clientes.map((c) => ({ value: c.id, label: c.name })),
            ]}
            onChange={(value) => {
              setCustomerId(value);
              const cliente = clientes.find((c) => c.id === value);
              if (cliente && !name) setName(cliente.name);
              if (cliente?.email && !email) setEmail(cliente.email);
            }}
          />
        </div>
      </div>
      <label className="text-sm font-medium text-slate-700">
        Nombre
        <input
          className={campo}
          value={name}
          maxLength={120}
          required
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="text-sm font-medium text-slate-700">
        Correo
        <input
          className={campo}
          type="email"
          value={email}
          maxLength={254}
          required
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label className="text-sm font-medium text-slate-700">
        Contraseña inicial
        <input
          className={campo}
          type="password"
          value={password}
          minLength={8}
          required
          autoComplete="new-password"
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <div className="flex gap-2 md:col-span-2 xl:col-span-4">
        <button
          type="submit"
          disabled={enviando || !customerId}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
        >
          Crear usuario
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm"
        >
          Cancelar
        </button>
        <p className="self-center text-xs text-slate-500">
          Pasale el correo y la contraseña al cliente. Mínimo 8 caracteres.
        </p>
      </div>
    </form>
  );
}

function NuevaClave({
  onCancelar,
  onGuardar,
}: {
  onCancelar: () => void;
  onGuardar: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void onGuardar(password);
      }}
      className="flex justify-end gap-2"
    >
      <input
        type="password"
        aria-label="Contraseña nueva"
        placeholder="Contraseña nueva"
        minLength={8}
        required
        autoComplete="new-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        className="w-40 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
      />
      <button
        type="submit"
        className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white"
      >
        Guardar
      </button>
      <button
        type="button"
        onClick={onCancelar}
        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
      >
        Cancelar
      </button>
    </form>
  );
}
