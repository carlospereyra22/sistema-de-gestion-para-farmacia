import { useEffect, useState, type FormEvent } from "react";
import {
  CircleCheck,
  Eye,
  EyeOff,
  Landmark,
  LogIn,
  TriangleAlert,
} from "lucide-react";
import { fechaYHora } from "../lib/finanzas";
import {
  aceptarInvitacion,
  verInvitacion,
  type AccesoContador,
} from "./contador-api";

/**
 * Página del link del contador (SISTEMA-151), sin sesión: el contador crea su
 * usuario (o usa el que ya tiene) y queda con acceso sólo a Finanzas.
 */

const campo =
  "mt-1.5 h-11 w-full rounded-lg border border-niebla-913 bg-white px-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-petroleo-558 focus:outline-none focus:ring-2 focus:ring-petroleo-558/20";

/** Qué va a poder hacer, con o sin Tesorería (SISTEMA-160). */
const quePuede = (acceso: AccesoContador, conTesoreria: boolean) => {
  const donde = conTesoreria ? "Tesorería y Contabilidad" : "Contabilidad";
  return acceso === "VER"
    ? `Vas a poder ver ${donde} (libro diario, sumas y saldos, estados, impuestos) y exportarlos.`
    : `Vas a poder ver y registrar en ${donde}: asientos, cierres de mes y de ejercicio e impuestos.`;
};

export function InvitacionContador({ codigo }: { codigo: string }) {
  const [invitacion, setInvitacion] = useState<{
    farmacia: string;
    acceso: AccesoContador;
    conTesoreria?: boolean;
    expiraAt: string;
  }>();
  const [problema, setProblema] = useState("");
  const [yaTengo, setYaTengo] = useState(false);
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [repetida, setRepetida] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [listo, setListo] = useState(false);
  useEffect(() => {
    verInvitacion(codigo)
      .then(setInvitacion)
      .catch((causa: unknown) =>
        setProblema(
          causa instanceof Error ? causa.message : "No se pudo abrir el link.",
        ),
      );
  }, [codigo]);
  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (!yaTengo && clave !== repetida) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setOcupado(true);
    setError("");
    try {
      await aceptarInvitacion(codigo, {
        email: email.trim(),
        password: clave,
        ...(nombre.trim() ? { nombre: nombre.trim() } : {}),
      });
      setListo(true);
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : "No se pudo aceptar.");
    } finally {
      setOcupado(false);
    }
  };
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-fondo bg-[radial-gradient(var(--color-niebla-900)_1px,transparent_1px)] px-4 py-8 [background-size:22px_22px]">
      <div className="mb-5 flex items-center gap-2.5">
        <img
          src="/icons/app-192.png"
          alt=""
          className="size-9 rounded-lg bg-white p-0.5 shadow-sm"
        />
        <span className="text-lg font-bold text-petroleo-333">Farmatec</span>
      </div>
      <div className="w-full max-w-md rounded-2xl border border-niebla-913 bg-white p-7 shadow-[0_12px_40px_-20px_rgba(35,58,66,0.35)]">
        {problema ? (
          <div className="text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-full bg-amber-50 text-amber-600">
              <TriangleAlert size={20} aria-hidden />
            </span>
            <h1 className="mt-4 text-xl font-bold text-slate-900">
              No se puede usar este link
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {problema}
            </p>
            <a
              href="/"
              className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-niebla-900 text-sm font-semibold text-petroleo-517 hover:bg-slate-100"
            >
              <LogIn size={16} aria-hidden /> Ir al ingreso
            </a>
          </div>
        ) : !invitacion ? (
          <p className="aparece-si-tarda py-6 text-center text-sm text-slate-500">
            Abriendo el link…
          </p>
        ) : listo ? (
          <div className="text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-full bg-emerald-50 text-emerald-600">
              <CircleCheck size={20} aria-hidden />
            </span>
            <h1 className="mt-4 text-xl font-bold text-slate-900">
              ¡Listo! Ya tenés acceso
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Entrá con <strong>{email.trim().toLowerCase()}</strong> y tu
              contraseña. Vas a ver Finanzas de {invitacion.farmacia}.
            </p>
            <a
              href="/"
              className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-petroleo-517 text-sm font-semibold text-white shadow-sm hover:bg-petroleo-452"
            >
              <LogIn size={16} aria-hidden /> Entrar al sistema
            </a>
          </div>
        ) : (
          <form onSubmit={(evento) => void enviar(evento)}>
            <span className="grid size-11 place-items-center rounded-full bg-niebla-958 text-petroleo-517">
              <Landmark size={20} aria-hidden />
            </span>
            <h1 className="mt-4 text-xl font-bold text-petroleo-333">
              Acceso de contador a {invitacion.farmacia}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {quePuede(invitacion.acceso, invitacion.conTesoreria !== false)}{" "}
              No vas a ver ventas, stock ni la configuración de la empresa.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              El link vence el {fechaYHora(invitacion.expiraAt)} y sirve una
              sola vez.
            </p>

            <div
              role="radiogroup"
              aria-label="¿Ya tenés usuario?"
              className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
            >
              {[
                [false, "Soy nuevo"],
                [true, "Ya tengo usuario"],
              ].map(([valor, texto]) => (
                <button
                  key={String(valor)}
                  type="button"
                  role="radio"
                  aria-checked={yaTengo === valor}
                  onClick={() => {
                    setYaTengo(valor as boolean);
                    setError("");
                  }}
                  className={`h-9 rounded-lg text-sm font-semibold ${yaTengo === valor ? "bg-white text-petroleo-517 shadow-sm" : "text-slate-600"}`}
                >
                  {texto as string}
                </button>
              ))}
            </div>
            {yaTengo && (
              <p className="mt-3 text-xs text-slate-500">
                Si ya entrás a Farmatec por otra empresa, usá ese email y esa
                contraseña: vas a poder elegir la empresa arriba a la derecha.
              </p>
            )}

            {!yaTengo && (
              <label className="mt-4 block text-sm font-medium text-slate-700">
                Tu nombre o el del estudio
                <input
                  className={campo}
                  maxLength={120}
                  autoComplete="name"
                  placeholder="Ej. Estudio Pérez"
                  value={nombre}
                  onChange={(evento) => setNombre(evento.target.value)}
                />
              </label>
            )}
            <label className="mt-4 block text-sm font-medium text-slate-700">
              Correo electrónico
              <input
                required
                type="email"
                autoComplete="username"
                className={campo}
                placeholder="nombre@estudio.com"
                value={email}
                onChange={(evento) => setEmail(evento.target.value)}
              />
            </label>
            <label className="mt-4 block text-sm font-medium text-slate-700">
              {yaTengo ? "Tu contraseña" : "Elegí una contraseña"}
              <span className="relative block">
                <input
                  required
                  type={visible ? "text" : "password"}
                  autoComplete={yaTengo ? "current-password" : "new-password"}
                  minLength={yaTengo ? 1 : 12}
                  className={`${campo} pr-11`}
                  value={clave}
                  onChange={(evento) => setClave(evento.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setVisible(!visible)}
                  aria-label={
                    visible ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  className="absolute inset-y-0 right-0 mt-1.5 grid w-11 place-items-center text-slate-500 hover:text-petroleo-517"
                >
                  {visible ? (
                    <EyeOff size={17} aria-hidden />
                  ) : (
                    <Eye size={17} aria-hidden />
                  )}
                </button>
              </span>
              {!yaTengo && (
                <span className="mt-1 block text-xs font-normal text-slate-500">
                  Al menos 12 caracteres.
                </span>
              )}
            </label>
            {!yaTengo && (
              <label className="mt-4 block text-sm font-medium text-slate-700">
                Repetí la contraseña
                <input
                  required
                  type={visible ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={12}
                  className={campo}
                  value={repetida}
                  onChange={(evento) => setRepetida(evento.target.value)}
                />
              </label>
            )}
            {error && (
              <p
                role="alert"
                className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={ocupado}
              className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-petroleo-517 text-sm font-semibold text-white shadow-sm hover:bg-petroleo-452 disabled:opacity-60"
            >
              <CircleCheck size={16} aria-hidden />
              {ocupado
                ? "Guardando…"
                : yaTengo
                  ? "Sumar esta empresa"
                  : "Crear mi usuario"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
