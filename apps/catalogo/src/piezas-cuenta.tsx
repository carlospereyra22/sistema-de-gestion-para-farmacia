import { useState, type FormEvent, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";

/**
 * Piezas de las pantallas de cuenta del catálogo: ingresar, registrarse,
 * confirmar el correo y la contraseña (SISTEMA-107 y SISTEMA-172).
 */

export const clasesCampo =
  "mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-[15px] outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100";

export const clasesBotonPrincipal =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-[15px] font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60";

export const clasesEnlace =
  "text-center text-sm font-medium text-teal-700 hover:text-teal-900";

/** La tarjeta centrada con ícono, título y bajada. Con `onSubmit` es un formulario. */
export function TarjetaCuenta({
  icono,
  titulo,
  bajada,
  onSubmit,
  children,
}: {
  icono: ReactNode;
  titulo: string;
  bajada?: ReactNode;
  onSubmit?: () => void;
  children: ReactNode;
}) {
  const clases =
    "flex w-full max-w-sm flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8";
  const contenido = (
    <>
      <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 text-white">
        {icono}
      </span>
      <div>
        <h1 className="text-2xl font-bold">{titulo}</h1>
        {bajada ? (
          <p className="mt-1 text-sm text-slate-600">{bajada}</p>
        ) : null}
      </div>
      {children}
    </>
  );
  return (
    <div className="flex justify-center py-4 sm:py-10">
      {onSubmit ? (
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            onSubmit();
          }}
          className={clases}
        >
          {contenido}
        </form>
      ) : (
        <div className={clases}>{contenido}</div>
      )}
    </div>
  );
}

export function CampoContrasena({
  label,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (valor: string) => void;
  autoComplete: "current-password" | "new-password";
}) {
  const [ver, setVer] = useState(false);
  return (
    <label className="text-sm font-medium">
      {label}
      <span className="relative block">
        <input
          type={ver ? "text" : "password"}
          required
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`${clasesCampo} pr-11`}
        />
        <button
          type="button"
          aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}
          onClick={() => setVer(!ver)}
          className="absolute right-2 top-[calc(50%+3px)] -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700"
        >
          {ver ? (
            <EyeOff size={18} aria-hidden />
          ) : (
            <Eye size={18} aria-hidden />
          )}
        </button>
      </span>
    </label>
  );
}

export function AvisoError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
      {children}
    </p>
  );
}

export function AvisoBien({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"
    >
      {children}
    </p>
  );
}

/** Línea "o" entre el botón de Google y el formulario. */
export function SeparadorO() {
  return (
    <div className="flex items-center gap-3 text-xs text-slate-400">
      <span className="h-px flex-1 bg-slate-200" />o
      <span className="h-px flex-1 bg-slate-200" />
    </div>
  );
}
