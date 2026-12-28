import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { useRecordado } from "./lib/recordado";
import {
  KeyRound,
  Plus,
  Power,
  PowerOff,
  RotateCcw,
  Save,
  ShoppingBag,
  Trash2,
  UserPlus,
  UserRound,
  UserX,
  Users,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { BotonConAyuda } from "./boton-con-ayuda";
import { CellText, DataTable, DataTableCell, DataTableRow } from "./data-table";
import { EstadoDeFila } from "./estado-de-fila";

import { getParties, type Party } from "./lib/api";
import {
  asignarGrupoDeCliente,
  cambiarUsuarioPortal,
  crearUsuarioPortal,
  eliminarUsuarioPortal,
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

const mensajeDe = (cause: unknown) =>
  cause instanceof Error ? cause.message : String(cause);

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
  const [claveDe, setClaveDe] = useState<UsuarioPortal>();
  const [eliminando, setEliminando] = useState<UsuarioPortal>();
  const [cambiando, setCambiando] = useState<string>();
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

  const alternarAcceso = async (usuario: UsuarioPortal) => {
    setCambiando(usuario.id);
    try {
      reemplazar(
        await cambiarUsuarioPortal(token, organizationId, usuario.id, {
          active: !usuario.active,
        }),
      );
      setGuardado(
        usuario.active
          ? `${usuario.name} ya no puede entrar al catálogo.`
          : `${usuario.name} puede entrar al catálogo.`,
      );
    } catch (cause) {
      falla(cause);
    } finally {
      setCambiando(undefined);
    }
  };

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
          <Boton
            variante="primario"
            icono={<Plus size={15} />}
            onClick={() => setCreando(true)}
          >
            Agregar usuario
          </Boton>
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
              setGuardado(`${datos.name.trim()} ya puede entrar al catálogo.`);
            } catch (cause) {
              return mensajeDe(cause);
            }
          }}
        />
      ) : null}
      <div
        data-posicion="usuarios-del-portal"
        className="relative flex min-h-0 flex-1 flex-col overflow-auto"
      >
        <DataTable
          llena
          label="Usuarios del portal"
          minWidthClass="min-w-235"
          columns={[
            { label: "Usuario" },
            { label: "Cliente" },
            ...(grupos.length ? [{ label: "Grupo" }] : []),
            { label: "Acceso" },
            { label: "Pedido mínimo" },
            { label: "Último ingreso" },
            { label: "Acciones", align: "right" as const },
          ]}
        >
          {usuarios.map((usuario) => (
            <DataTableRow key={usuario.id}>
              <DataTableCell>
                <CellText primary={usuario.name} secondary={usuario.email} />
              </DataTableCell>
              <DataTableCell>{usuario.customerName}</DataTableCell>
              {grupos.length ? (
                <DataTableCell className="w-52">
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
                </DataTableCell>
              ) : null}
              <DataTableCell>
                <EstadoDeFila
                  tono={usuario.active ? "verde" : "gris"}
                  // Cómo se creó (SISTEMA-172).
                  detalle={origenDelUsuario(
                    usuario.signupSource,
                    usuario.google,
                  )}
                >
                  {usuario.active ? "Activo" : "Desactivado"}
                </EstadoDeFila>
              </DataTableCell>
              <DataTableCell numeric>
                {usuario.minimumOrderMinor ? (
                  <span className="font-medium text-slate-800">
                    {pesos(usuario.minimumOrderMinor)}
                  </span>
                ) : (
                  <span className="text-slate-500">El de la empresa</span>
                )}
              </DataTableCell>
              <DataTableCell numeric>
                {fecha(usuario.lastLoginAt)}
              </DataTableCell>
              <DataTableCell>
                <div className="flex justify-end gap-1">
                  <BotonConAyuda
                    label={`Pedido mínimo de ${usuario.name}`}
                    title="Pedido mínimo"
                    description="Ponerle uno propio, distinto al de la empresa."
                    icon={ShoppingBag}
                    onClick={() => setMinimoDe(usuario)}
                  />
                  <BotonConAyuda
                    label={`Cambiar la contraseña de ${usuario.name}`}
                    title="Cambiar contraseña"
                    icon={KeyRound}
                    onClick={() => setClaveDe(usuario)}
                  />
                  <BotonConAyuda
                    label={`${usuario.active ? "Desactivar" : "Activar"} a ${usuario.name}`}
                    title={usuario.active ? "Desactivar" : "Activar"}
                    description={
                      usuario.active
                        ? "No puede entrar hasta que lo actives de nuevo."
                        : "Vuelve a entrar con sus mismos datos."
                    }
                    icon={usuario.active ? PowerOff : Power}
                    disabled={cambiando === usuario.id}
                    onClick={() => void alternarAcceso(usuario)}
                  />
                  <BotonConAyuda
                    label={`Eliminar a ${usuario.name}`}
                    title="Eliminar"
                    icon={Trash2}
                    tone="danger"
                    onClick={() => setEliminando(usuario)}
                  />
                </div>
              </DataTableCell>
            </DataTableRow>
          ))}
        </DataTable>
        {!leidos && fallo ? (
          <p className="absolute inset-x-0 top-12 p-10 text-center">
            <SinRespuesta onReintentar={reintentar} />
          </p>
        ) : null}
        {leidos && !usuarios.length ? (
          <div className="absolute inset-x-0 top-12 flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-500">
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
      {claveDe ? (
        <NuevaClave
          usuario={claveDe}
          onCancelar={() => setClaveDe(undefined)}
          onGuardar={async (password) => {
            try {
              reemplazar(
                await cambiarUsuarioPortal(token, organizationId, claveDe.id, {
                  password,
                }),
              );
              setClaveDe(undefined);
              setGuardado(`Cambiaste la contraseña de ${claveDe.name}.`);
            } catch (cause) {
              return mensajeDe(cause);
            }
          }}
        />
      ) : null}
      {eliminando ? (
        <EliminarUsuario
          usuario={eliminando}
          onCancelar={() => setEliminando(undefined)}
          onEliminar={async () => {
            try {
              await eliminarUsuarioPortal(token, organizationId, eliminando.id);
              setUsuarios((lista) =>
                lista?.filter(({ id }) => id !== eliminando.id),
              );
              setEliminando(undefined);
              setGuardado(`Eliminaste a ${eliminando.name}.`);
            } catch (cause) {
              return mensajeDe(cause);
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

/** Lo que salió mal, en el pie de la ventana: no se cierra ni tapa otra. */
function ErrorEnElPie({ children }: { children: string }) {
  return children ? (
    <p
      role="alert"
      className="mr-auto min-w-0 flex-1 basis-40 text-sm text-rose-700"
    >
      {children}
    </p>
  ) : null;
}

/** Guarda y, si no se pudo, devuelve qué pasó. */
type Guardar<T extends unknown[]> = (
  ...datos: T
) => Promise<string | undefined>;

function useGuardar() {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const correr = async (accion: () => Promise<string | undefined>) => {
    setOcupado(true);
    setError("");
    const fallo = await accion();
    if (!fallo) return;
    setError(fallo);
    setOcupado(false);
  };
  return { ocupado, error, correr };
}

function NuevoUsuario({
  clientes,
  onCancelar,
  onGuardar,
}: {
  clientes: Party[];
  onCancelar: () => void;
  onGuardar: Guardar<
    [{ customerId: string; name: string; email: string; password: string }]
  >;
}) {
  const [customerId, setCustomerId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const formulario = useId();
  const { ocupado, error, correr } = useGuardar();
  const enviar = (event: FormEvent) => {
    event.preventDefault();
    void correr(() => onGuardar({ customerId, name, email, password }));
  };
  return (
    <VentanaPopup
      titulo="Nuevo usuario del catálogo"
      icono={<UserPlus size={20} />}
      ancho="640px"
      ocupado={ocupado}
      onCerrar={onCancelar}
      pie={
        <>
          <ErrorEnElPie>{error}</ErrorEnElPie>
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={ocupado}
            onClick={onCancelar}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            type="submit"
            form={formulario}
            disabled={ocupado || !customerId}
          >
            Crear usuario
          </Boton>
        </>
      }
    >
      <form
        id={formulario}
        onSubmit={enviar}
        className="grid gap-3 sm:grid-cols-2"
      >
        <div className="text-sm font-medium text-slate-700">
          Cliente
          <div className="mt-1">
            <ProductFilterSelect
              compact
              flotante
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
          Contraseña inicial (mínimo 8 caracteres)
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
      </form>
    </VentanaPopup>
  );
}

function NuevaClave({
  usuario,
  onCancelar,
  onGuardar,
}: {
  usuario: UsuarioPortal;
  onCancelar: () => void;
  onGuardar: Guardar<[string]>;
}) {
  const [password, setPassword] = useState("");
  const formulario = useId();
  const { ocupado, error, correr } = useGuardar();
  return (
    <VentanaPopup
      titulo="Cambiar contraseña"
      subtitulo={`${usuario.name} · ${usuario.email}`}
      icono={<KeyRound size={20} />}
      ancho="640px"
      ocupado={ocupado}
      onCerrar={onCancelar}
      pie={
        <>
          <ErrorEnElPie>{error}</ErrorEnElPie>
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={ocupado}
            onClick={onCancelar}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            type="submit"
            form={formulario}
            disabled={ocupado}
          >
            Guardar
          </Boton>
        </>
      }
    >
      <form
        id={formulario}
        onSubmit={(event) => {
          event.preventDefault();
          void correr(() => onGuardar(password));
        }}
      >
        <label className="text-sm font-medium text-slate-700">
          Contraseña nueva (mínimo 8 caracteres)
          <input
            className={campo}
            type="password"
            autoFocus
            minLength={8}
            required
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
      </form>
    </VentanaPopup>
  );
}

/** Eliminar un usuario del catálogo (SISTEMA-216). */
export function EliminarUsuario({
  usuario,
  onCancelar,
  onEliminar,
}: {
  usuario: UsuarioPortal;
  onCancelar: () => void;
  onEliminar: Guardar<[]>;
}) {
  const { ocupado, error, correr } = useGuardar();
  return (
    <VentanaPopup
      titulo={`¿Eliminar a ${usuario.name}?`}
      subtitulo={usuario.email}
      icono={<UserX size={20} />}
      ancho="640px"
      ocupado={ocupado}
      onCerrar={onCancelar}
      pie={
        <>
          <ErrorEnElPie>{error}</ErrorEnElPie>
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={ocupado}
            onClick={onCancelar}
          >
            Cancelar
          </Boton>
          <Boton
            variante="peligro"
            icono={<Trash2 size={15} />}
            disabled={ocupado}
            onClick={() => void correr(onEliminar)}
          >
            Eliminar
          </Boton>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        Ya no va a poder entrar al catálogo. Sus pedidos y su ficha en Clientes
        quedan.
      </p>
    </VentanaPopup>
  );
}
