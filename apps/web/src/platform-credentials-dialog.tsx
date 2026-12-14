import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { PayableDialog, primary, secondary } from "./supplier-payables/dialog";

type Acceso = { email: string; temporaryPassword: string; role?: string };

/** Texto para pegar en un mensaje: correo, rol y clave de cada uno. */
function textoDeAccesos(accesos: readonly Acceso[]): string {
  return accesos
    .map(
      ({ email, role, temporaryPassword }) =>
        `${email}${role ? ` (${role})` : ""}: ${temporaryPassword}`,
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
  password: string;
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
  return (
    <PayableDialog title={title} onClose={onClose}>
      <p className="text-sm leading-6 text-slate-600">
        {varios ? "Estas claves se muestran" : "Esta clave se muestra"}{" "}
        <strong>una sola vez</strong>. Pasalas en persona o por un medio seguro:
        al entrar cada uno va a tener que cambiarla por una propia.
      </p>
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
                <dt className="text-slate-500">Clave temporal</dt>
                <dd className="min-w-0 break-all text-right font-mono font-semibold">
                  {acceso.temporaryPassword}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className={secondary}
          onClick={() => {
            void navigator.clipboard
              .writeText(
                varios
                  ? textoDeAccesos(accesos)
                  : accesos[0]!.temporaryPassword,
              )
              .then(() => {
                setCopied(true);
              });
          }}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? "Copiado" : varios ? "Copiar todas" : "Copiar clave"}
        </button>
        <button type="button" className={primary} onClick={onClose}>
          Listo
        </button>
      </div>
    </PayableDialog>
  );
}
