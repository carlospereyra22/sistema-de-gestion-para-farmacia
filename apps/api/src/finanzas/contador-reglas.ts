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

/**
 * Los mismos dos accesos, sólo con Contabilidad (SISTEMA-160): el dueño decide
 * si el contador ve Tesorería. Los roles de arriba la incluyen y no cambian,
 * para no quitársela a los contadores que ya estaban.
 */
export const ROLES_CONTADOR_SIN_TESORERIA: Record<
  AccesoContador,
  { code: string; name: string; description: string; permisos: string[] }
> = {
  VER: {
    code: "CONTADOR_LECTURA_CONTABLE",
    name: "Contador (sólo ver Contabilidad)",
    description:
      "El contador de la farmacia: ve Contabilidad, sin Tesorería ni registrar nada.",
    permisos: ["ACCOUNTING_READ"],
  },
  MODIFICAR: {
    code: "CONTADOR_CONTABLE",
    name: "Contador (Contabilidad)",
    description:
      "El contador de la farmacia: ve y registra en Contabilidad, sin Tesorería.",
    permisos: ["ACCOUNTING_READ", "ACCOUNTING_MANAGE"],
  },
};

/** El rol de un acceso, con o sin Tesorería. */
export const rolContador = (acceso: AccesoContador, conTesoreria: boolean) =>
  (conTesoreria ? ROLES_CONTADOR : ROLES_CONTADOR_SIN_TESORERIA)[acceso];

export const CODIGOS_ROL_CONTADOR = [
  ...Object.values(ROLES_CONTADOR),
  ...Object.values(ROLES_CONTADOR_SIN_TESORERIA),
].map((rol) => rol.code);

/** El acceso que dan los roles de un usuario, o null si no es contador. */
export function accesoDeRoles(
  codigos: readonly string[],
): AccesoContador | null {
  if (
    codigos.includes(ROLES_CONTADOR.MODIFICAR.code) ||
    codigos.includes(ROLES_CONTADOR_SIN_TESORERIA.MODIFICAR.code)
  )
    return "MODIFICAR";
  if (
    codigos.includes(ROLES_CONTADOR.VER.code) ||
    codigos.includes(ROLES_CONTADOR_SIN_TESORERIA.VER.code)
  )
    return "VER";
  return null;
}

/** Si los roles de contador incluyen Tesorería (SISTEMA-160). */
export const tesoreriaDeRoles = (codigos: readonly string[]) =>
  codigos.includes(ROLES_CONTADOR.MODIFICAR.code) ||
  codigos.includes(ROLES_CONTADOR.VER.code);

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
