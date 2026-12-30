import { formatearCuit } from "./cuit";

const actionLabels: Record<string, string> = {
  PLATFORM_ADMIN_GRANTED: "Cuenta de plataforma creada",
  SOPORTE_ENTRO: "Entró como usuario (soporte)",
  SOPORTE_SALIO: "Volvió al panel (soporte)",
  PLATFORM_ADMIN_REVOKED: "Cuenta de plataforma revocada",
  PLATFORM_TOTP_ENROLLED: "Código configurado",
  PLATFORM_TOTP_VERIFIED: "Ingreso con código",
  PLATFORM_TOTP_FAILED: "Código incorrecto",
  PLATFORM_TOTP_LOCKED: "Código bloqueado por intentos",
  PLATFORM_TOTP_RESET: "Código reseteado",
  PLATFORM_ORGANIZATION_CREATED: "Empresa creada",
  PLATFORM_USER_CREATED: "Usuario creado",
  PLATFORM_USER_LINKED: "Usuario con cuenta sumado a otra empresa",
  PLATFORM_GESTION_UPDATED: "Rubro o módulos de la gestión actualizados",
  PLATFORM_BRANCH_CREATED: "Sucursal creada",
  PLATFORM_PASSWORD_RESET: "Clave reseteada",
  PLATFORM_SUBSCRIPTION_UPDATED: "Plan de una empresa actualizado",
  PLATFORM_PLAN_UPDATED: "Precios actualizados",
  PLATFORM_PAYMENT_REGISTERED: "Pago registrado",
  PLATFORM_PAYMENT_VOIDED: "Pago anulado",
  PLATFORM_CHARGE_WAIVED: "Cargo condonado",
  PLATFORM_EXTENSION_GRANTED: "Prórroga otorgada",
  PLATFORM_EXTENSION_REMOVED: "Prórroga quitada",
  PLATFORM_ORGANIZATION_SUSPENDED: "Empresa suspendida",
  PLATFORM_ORGANIZATION_CANCELLED: "Empresa dada de baja",
  PLATFORM_ORGANIZATION_REACTIVATED: "Empresa reactivada",
  PADRON_CERTIFICADO_SOLICITUD: "Solicitud de certificado del padrón de ARCA",
  PADRON_CERTIFICADO_CARGADO: "Certificado del padrón de ARCA cargado",
  FISCAL_PROVEEDOR_GUARDADO:
    "A nombre de quién autorizan las empresas, guardado",
  FISCAL_CERTIFICADO_SOLICITUD: "Solicitud de certificado para facturar",
  FISCAL_CERTIFICADO_CARGADO: "Certificado para facturar cargado",
  FISCAL_CERTIFICADO_ACTIVADO: "Certificado para facturar en uso",
  FISCAL_FACTURACION_FRENADA: "Facturación de las empresas frenada",
  FISCAL_FACTURACION_REANUDADA: "Facturación de las empresas reanudada",
  FISCAL_EMPRESA_PASOS: "Pasos en ARCA de una empresa marcados",
  FISCAL_EMPRESA_APROBADA: "Empresa aprobada para facturar",
  FISCAL_EMPRESA_CORRECCION_PEDIDA: "Corrección pedida a una empresa",
  FISCAL_EMPRESA_PAUSADA: "Facturación de una empresa pausada",
  FISCAL_EMPRESA_REANUDADA: "Facturación de una empresa reanudada",
  PLATFORM_TOKEN_ISSUED: "Sesión del panel abierta",
  PLATFORM_TOKEN_RENEWED: "Sesión del panel renovada",
  PLATFORM_TOKEN_REVOKED: "Sesión del panel cerrada",
  PLATFORM_TOKEN_REVOKED_ALL: "Las demás sesiones del panel cerradas",
  PLATFORM_PALETA_UPDATED: "Colores de una empresa actualizados",
  PLATFORM_PROMOCION_UPDATED: "Promoción de alta actualizada",
};

/** Lo que se prende o se apaga en una empresa, con su nombre en pantalla. */
const modulos: Record<string, string> = {
  PLATFORM_POINTS: "Puntos",
  PLATFORM_JUEGOS: "Juegos",
  PLATFORM_CATALOG: "Tienda online",
  PLATFORM_PREVENTA: "Preventa",
  PLATFORM_IA_CATALOGO: "IA de la tienda",
  PLATFORM_IA_GESTION: "IA de la gestión",
  PLATFORM_MERCADO_PAGO: "Mercado Pago",
  PLATFORM_MODO: "MODO",
  PLATFORM_PAYWAY: "Payway",
};

export function platformActionLabel(action: string): string {
  const [, clave = "", estado] = /^(.+)_(ENABLED|DISABLED)$/.exec(action) ?? [];
  const modulo = modulos[clave];
  if (modulo)
    return `${modulo}: ${estado === "ENABLED" ? "habilitado" : "deshabilitado"}`;
  return actionLabels[action] ?? action;
}

/** Los comandos de servidor no tienen un usuario detrás. */
export function platformActorLabel(actorEmail: string | null): string {
  return actorEmail ?? "Comando del servidor";
}

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "America/Argentina/Buenos_Aires",
});

export function platformDateLabel(value: string): string {
  return dateFormat.format(new Date(value));
}

/** Tipos de registro, para filtrar la auditoría. */
export type PlatformAuditGroup =
  "soporte" | "cobros" | "farmacias" | "accesos" | "arca";

export const platformAuditGroups: { value: string; label: string }[] = [
  { value: "ALL", label: "Todos los registros" },
  { value: "soporte", label: "Soporte" },
  { value: "cobros", label: "Cobros y planes" },
  { value: "farmacias", label: "Empresas y usuarios" },
  { value: "accesos", label: "Accesos al panel" },
  { value: "arca", label: "ARCA" },
];

export function platformAuditGroup(action: string): PlatformAuditGroup {
  if (action.startsWith("SOPORTE_")) return "soporte";
  if (/^(PADRON|FISCAL)_/.test(action)) return "arca";
  if (
    /PAYMENT|CHARGE|EXTENSION|PLAN_UPDATED|PROMOCION|SUBSCRIPTION/.test(action)
  )
    return "cobros";
  if (/TOTP|PLATFORM_ADMIN|PLATFORM_TOKEN/.test(action)) return "accesos";
  return "farmacias";
}

/** En soporte, a qué usuario se entró; en una suspensión o baja, el motivo. */
export function platformAuditDetail(entry: {
  action: string;
  after?: unknown;
}): string | undefined {
  const after = entry.after;
  if (entry.action.startsWith("FISCAL_")) return detalleFiscal(after);
  if (
    entry.action.startsWith("PLATFORM_ORGANIZATION_") &&
    after &&
    typeof after === "object" &&
    "reason" in after
  ) {
    const reason = (after as { reason: unknown }).reason;
    return typeof reason === "string" ? `Motivo: ${reason}` : undefined;
  }
  if (!entry.action.startsWith("SOPORTE_")) return undefined;
  if (after && typeof after === "object" && "email" in after) {
    const email = (after as { email: unknown }).email;
    if (typeof email === "string") return `Como ${email}`;
  }
  return undefined;
}

/** Lo que se escribió al decidir, o de qué certificado o CUIT se trata. */
function detalleFiscal(after: unknown): string | undefined {
  const { motivo, nota, cuit, alias } = (after ?? {}) as Record<
    string,
    unknown
  >;
  if (typeof motivo === "string") return `Motivo: ${motivo}`;
  if (typeof nota === "string") return `Se le pidió: ${nota}`;
  if (typeof alias === "string") return `Computador Fiscal ${alias}`;
  return typeof cuit === "string" ? `CUIT ${formatearCuit(cuit)}` : undefined;
}
