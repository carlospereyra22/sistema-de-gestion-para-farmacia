import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { PayableDialog, primary, secondary } from "./supplier-payables/dialog";

type Acceso = {
  email: string;
  /** null: ya tenía cuenta y entra con su clave de siempre (SISTEMA-178). */
  temporaryPassword: string | null;
  role?: string;
};

/** Texto para pegar en un mensaje: correo, rol y clave de cada uno. */
function textoDeAccesos(accesos: readonly Acceso[]): string {
  return accesos
    .map(
      ({ email, role, temporaryPassword }) =>
        `${email}${role ? ` (${role})` : ""}: ${temporaryPassword ?? "su clave de siempre"}`,
    )
    .join("\n");
}

/** La clave no se guarda en ningún lado que se pueda volver a consultar. */
export function PlatformCredentialsDialog({
  title,
  email,
  password,
  users,
  onClose,
}: {
  title: string;
  email: string;
  password: string | null;
  /** Alta con varios usuarios (SISTEMA-152): las claves de todos. */
  users?: readonly Acceso[];
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const accesos: readonly Acceso[] =
    users && users.length > 0
      ? users
      : [{ email, temporaryPassword: password }];
  const varios = accesos.length > 1;
  const conClave = accesos.filter(({ temporaryPassword }) => temporaryPassword);
  return (
    <PayableDialog title={title} onClose={onClose}>
      {conClave.length < accesos.length && (
        <p className="mb-2 text-sm leading-6 text-slate-600">
          Quien ya tenía cuenta entra con <strong>su clave de siempre</strong> y
          pasa de una empresa a otra desde su menú, arriba a la derecha.
        </p>
      )}
      {conClave.length > 0 && (
        <p className="text-sm leading-6 text-slate-600">
          {conClave.length > 1
            ? "Estas claves se muestran"
            : "Esta clave se muestra"}{" "}
          <strong>una sola vez</strong>. Pasalas en persona o por un medio
          seguro: al entrar cada uno va a tener que cambiarla por una propia.
        </p>
      )}
      <ul className="mt-4 space-y-2">
        {accesos.map((acceso) => (
          <li key={acceso.email}>
            <dl className="space-y-1.5 rounded-xl bg-slate-50 p-4 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-slate-500">
                  Correo{acceso.role ? ` · ${acceso.role}` : ""}
                </dt>
                <dd className="min-w-0 break-all text-right font-medium">
                  {acceso.email}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-slate-500">
                  {acceso.temporaryPassword ? "Clave temporal" : "Clave"}
                </dt>
                <dd
                  className={`min-w-0 break-all text-right ${acceso.temporaryPassword ? "font-mono font-semibold" : "font-medium"}`}
                >
                  {acceso.temporaryPassword ?? "La de siempre"}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {conClave.length > 0 && (
          <button
            type="button"
            className={secondary}
            onClick={() => {
              void navigator.clipboard
                .writeText(
                  varios
                    ? textoDeAccesos(accesos)
                    : (accesos[0]!.temporaryPassword ?? ""),
                )
                .then(() => {
                  setCopied(true);
                });
            }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? "Copiado" : varios ? "Copiar todas" : "Copiar clave"}
          </button>
        )}
        <button type="button" className={primary} onClick={onClose}>
          Listo
        </button>
      </div>
    </PayableDialog>
  );
}
