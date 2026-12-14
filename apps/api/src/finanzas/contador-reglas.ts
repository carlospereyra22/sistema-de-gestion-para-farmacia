import { createHash, randomBytes } from "node:crypto";

/**
 * Link para el contador (SISTEMA-151). El dueño genera un link, se lo pasa al
 * contador y elige si sólo ve Finanzas o también registra. Reglas puras.
 */

export const ACCESOS_CONTADOR = ["VER", "MODIFICAR"] as const;
export type AccesoContador = (typeof ACCESOS_CONTADOR)[number];

/** El link vale una semana y una sola vez. */
export const DIAS_DE_VIGENCIA = 7;

/** Rol de cada acceso: se crea la primera vez que hace falta. */
export const ROLES_CONTADOR: Record<
  AccesoContador,
  { code: string; name: string; description: string; permisos: string[] }
> = {
  VER: {
    code: "CONTADOR_LECTURA",
    name: "Contador (sólo ver)",
    description:
      "El contador de la farmacia: ve Tesorería y Contabilidad, sin registrar nada.",
    permisos: ["TREASURY_READ", "ACCOUNTING_READ"],
  },
  MODIFICAR: {
    code: "CONTADOR",
    name: "Contador (puede modificar)",
    description:
      "El contador de la farmacia: ve y registra en Tesorería y Contabilidad.",
    permisos: [
      "TREASURY_READ",
      "TREASURY_MANAGE",
      "ACCOUNTING_READ",
      "ACCOUNTING_MANAGE",
    ],
  },
};

export const CODIGOS_ROL_CONTADOR = Object.values(ROLES_CONTADOR).map(
  (rol) => rol.code,
);

/** El acceso que dan los roles de un usuario, o null si no es contador. */
export function accesoDeRoles(
  codigos: readonly string[],
): AccesoContador | null {
  if (codigos.includes(ROLES_CONTADOR.MODIFICAR.code)) return "MODIFICAR";
  if (codigos.includes(ROLES_CONTADOR.VER.code)) return "VER";
  return null;
}

/** Código del link: 32 bytes al azar, en base64url (43 caracteres). */
export const nuevoCodigo = () => randomBytes(32).toString("base64url");

export const CODIGO_VALIDO = /^[A-Za-z0-9_-]{43}$/;

/** Lo que se guarda: la huella del código, nunca el código. */
export const huellaDeCodigo = (codigo: string) =>
  createHash("sha256").update(codigo).digest("hex");

export type EstadoInvitacion = "VIGENTE" | "USADA" | "ANULADA" | "VENCIDA";

export function estadoDeInvitacion(
  invitacion: {
    usadaAt: Date | null;
    revocadaAt: Date | null;
    expiraAt: Date;
  },
  ahora = new Date(),
): EstadoInvitacion {
  if (invitacion.usadaAt) return "USADA";
  if (invitacion.revocadaAt) return "ANULADA";
  if (invitacion.expiraAt.getTime() <= ahora.getTime()) return "VENCIDA";
  return "VIGENTE";
}

export const MENSAJE_DE_ESTADO: Record<
  Exclude<EstadoInvitacion, "VIGENTE">,
  string
> = {
  USADA:
    "Este link ya se usó. Si sos el contador, entrá con tu email y contraseña.",
  ANULADA: "Este link fue anulado. Pedile uno nuevo a la farmacia.",
  VENCIDA: "Este link venció. Pedile uno nuevo a la farmacia.",
};

export const vencimientoDesde = (ahora: Date) =>
  new Date(ahora.getTime() + DIAS_DE_VIGENCIA * 24 * 3600_000);
