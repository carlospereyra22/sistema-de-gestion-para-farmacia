import type { ModuloDeGestion, Rubro } from "@gestion/contracts";
import { apiBaseUrl, type SesionAbierta } from "./api";
import { renovarTrasRechazo, tokenVigente } from "./token-vigente";

/*
 * Token de plataforma de esta pestaña (SISTEMA-94). Lo entrega el servidor al
 * ingresar el código y vive SÓLO en la memoria de la pestaña: nunca en
 * cookies, localStorage ni sessionStorage. Otra pestaña con la misma sesión
 * no lo tiene; recargar o cerrar la pestaña lo pierde y se pide el código.
 */
let tokenDePlataforma: string | undefined;

/** Encabezado con el token de plataforma, si esta pestaña lo tiene. */
export function encabezadoDePlataforma(): Record<string, string> {
  return tokenDePlataforma ? { "X-Plataforma": tokenDePlataforma } : {};
}

export function tieneTokenDePlataforma(): boolean {
  return !!tokenDePlataforma;
}

export function olvidarTokenDePlataforma(): void {
  tokenDePlataforma = undefined;
}

/** Sólo para tests y para guardar el que entrega el servidor. */
export function usarTokenDePlataforma(token: string | undefined): void {
  tokenDePlataforma = token;
}
import type { SubscriptionStage } from "./platform-subscription";

export class PlatformApiError extends Error {
  readonly status: number;
  readonly code?: string;
  /** Código de falla de ARCA, para el detalle técnico. */
  readonly falla?: string;

  constructor(message: string, status: number, code?: string, falla?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.falla = falla;
  }
}

export type PlatformSession = { enrolled: boolean; verified: boolean };
export type PlatformEnrollment = { secret: string; uri: string };
export type PlatformAuditEntry = {
  id: string;
  action: string;
  actorEmail: string | null;
  createdAt: string;
  /** Farmacia del registro, si es de una (SISTEMA-89). */
  organizationName?: string | null;
  /** Datos del cambio; en soporte, el correo del usuario. */
  after?: unknown;
};
export type PlatformSubscription = {
  stage: SubscriptionStage;
  access: "FULL" | "READ_ONLY" | "BLOCKED";
  daysOverdue: number;
  nextCut: {
    access: "READ_ONLY" | "BLOCKED";
    on: string;
    inDays: number;
  } | null;
  exempt: boolean;
  trialEndsAt: string | null;
  paidThrough: string | null;
  extendedUntil: string | null;
  extendedReason: string | null;
  extraUsers: number;
  extraBranches: number;
  agreedPriceMinor: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  feeMinor: string;
  quota: { users: number; branches: number };
  /** Planes Farmatec (SISTEMA-152): renglones de lista, promoción y plan. */
  feeLines?: PlatformFeeLine[];
  discountPercent?: number;
  discountedCharges?: number;
  plan?: {
    id: string;
    code: string;
    name: string;
    catalogIncluded: boolean;
    iaIncluded: boolean;
    offered: boolean;
  };
};
export type PlatformFeeLine = {
  concept: "BASE" | "SECOND_BRANCH" | "EXTRA_BRANCHES" | "EXTRA_USERS";
  quantity: number;
  unitMinor: string;
  amountMinor: string;
};
export type PlatformOrganization = {
  id: string;
  name: string;
  /** Rubro de la empresa (SISTEMA-178). */
  rubro?: Rubro;
  createdAt: string;
  balanceMinor: string;
  activeBranches: number;
  activeUsers: number;
  /** Usuarios sumados en los últimos 30 días (SISTEMA-152). */
  newUsers?: number;
  /** Sucursales activas, para el selector de Soporte. */
  branches?: { id: string; name: string }[];
  subscription: PlatformSubscription | null;
};
export type PlatformCharge = {
  id: string;
  periodStart: string;
  periodEnd: string;
  amountMinor: string;
  paidMinor: string;
  balanceMinor: string;
  waived: boolean;
  waiveReason: string | null;
};
export type PlatformPayment = {
  id: string;
  amountMinor: string;
  paidOn: string;
  method: string;
  reference: string | null;
  voided: boolean;
  voidReason: string | null;
};
export type PlatformBilling = {
  today: string;
  balanceMinor: string;
  creditMinor: string;
  charges: PlatformCharge[];
  payments: PlatformPayment[];
};
export type PlatformPaymentInput = {
  operationId: string;
  amountMinor: string;
  paidOn: string;
  method: string;
  reference: string;
};
export type PlatformRecentPayment = PlatformPayment & {
  organizationId: string;
  organizationName: string;
};
export type PlatformPaymentsOverview = {
  collectedThisMonthMinor: string;
  /** Lo cobrado en cada uno de los últimos 12 meses ("2026-11"). */
  monthly?: { month: string; amountMinor: string }[];
  payments: PlatformRecentPayment[];
};
export type PlatformOrganizationDetail = {
  id: string;
  name: string;
  createdAt: string;
  /** Rubro y módulos de la gestión apagados (SISTEMA-178). */
  rubro?: Rubro;
  modulosApagados?: ModuloDeGestion[];
  /** Módulo Catálogo online habilitado (SISTEMA-107). */
  catalogEnabled?: boolean;
  /** Módulo Preventa habilitado (SISTEMA-108). */
  preventaEnabled?: boolean;
  /** Módulo Puntos de clientes habilitado (SISTEMA-129). */
  pointsEnabled?: boolean;
  /** Módulo Juegos del catálogo habilitado (SISTEMA-133). */
  juegosEnabled?: boolean;
  /** IA del chat del catálogo (SISTEMA-135). */
  iaCatalogoEnabled?: boolean;
  /** IA del asistente de la gestión (SISTEMA-135). */
  iaGestionEnabled?: boolean;
  mercadoPagoEnabled?: boolean;
  /** Cuentas de MODO y de Payway (SISTEMA-225). */
  modoEnabled?: boolean;
  paywayEnabled?: boolean;
  /** Colores de la farmacia (SISTEMA-124); null = los de siempre. */
  paleta?: unknown;
  billing: PlatformBilling;
  subscription: PlatformSubscription | null;
  branches: {
    id: string;
    name: string;
    code: string;
    active: boolean;
    createdAt?: string;
  }[];
  roles: { code: string; name: string }[];
  users: {
    id: string;
    email: string;
    active: boolean;
    displayName: string | null;
    /** Desde cuándo está en la farmacia (SISTEMA-152). */
    createdAt?: string;
    /** Sucursales de la farmacia a las que tiene acceso. */
    branchIds?: string[];
    mustChangePassword: boolean;
    roles: { code: string; name: string }[];
  }[];
};
export type PlatformTemporaryAccess = {
  email: string;
  /** null: ya tenía cuenta y entra con su clave de siempre (SISTEMA-178). */
  temporaryPassword: string | null;
};
/** De quién es un correo, para sumarle una empresa (SISTEMA-178). */
export type PlatformCuenta =
  | { existe: false }
  | {
      existe: true;
      email: string;
      sePuedeUsar: boolean;
      nombre: string | null;
      /** El rubro, para mostrarla con su ícono (SISTEMA-178). */
      empresas: { id: string; name: string; rubro?: Rubro }[];
    };
export type PlatformOrganizationCreated = PlatformTemporaryAccess & {
  id: string;
  name: string;
  /** Claves de todos los usuarios del alta (SISTEMA-152). */
  users?: (PlatformTemporaryAccess & { role: string })[];
};
export type PlatformPlan = {
  id: string;
  code: string;
  name: string;
  baseMinor: string;
  extraUserMinor: string;
  extraBranchMinor: string;
  includedUsers: number;
  includedBranches: number;
  /** Planes Farmatec (SISTEMA-152). */
  secondBranchMinor?: string | null;
  usersPerExtraBranch?: number;
  catalogIncluded?: boolean;
  iaIncluded?: boolean;
  offered?: boolean;
  sortOrder?: number;
  description?: string | null;
};
/** Promoción de alta (SISTEMA-152): cada alta copia la vigente. */
export type PlatformPromocion = {
  trialDays: number;
  discountPercent: number;
  discountedCharges: number;
};
export type PlatformNewOrganization = {
  organizationName: string;
  rubro?: Rubro;
  /** El dueño ya tiene cuenta: se le suma esta empresa (SISTEMA-178). */
  usarCuentaExistente?: boolean;
  branchName: string;
  ownerEmail: string;
  trialDays: number;
  contactName: string;
  contactPhone: string;
  planId?: string;
  ownerName?: string;
  extraBranchNames?: string[];
  users?: { email: string; displayName: string; roleCode: string }[];
  /** Usuarios contratados de más, que el dueño crea después. */
  extraUsers?: number;
  discountPercent?: number;
  discountedCharges?: number;
};

/** Pide algo del panel con el token de plataforma, y avisa por qué no se pudo. */
async function platformFetch(
  token: string,
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
): Promise<Response> {
  const pedir = (headers: HeadersInit) =>
    fetch(`${apiBaseUrl}/platform${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => {
      throw new Error("No hubo respuesta del servidor. Revisá la conexión.");
    });
  const headers = {
    Authorization: `Bearer ${tokenVigente(token)}`,
    "Content-Type": "application/json",
    ...encabezadoDePlataforma(),
  };
  let response = await pedir(headers);
  if (response.status === 401) {
    const renovados = await renovarTrasRechazo(headers);
    if (renovados) response = await pedir(renovados);
  }
  if (response.ok) return response;
  const result = (await response.json().catch(() => ({}))) as {
    message?: string | string[];
    code?: string;
    details?: { codigo?: unknown };
  };
  // Venció o se revocó: el token ya no sirve, se pide el código otra vez.
  if (result.code === "PLATFORM_VERIFICATION_REQUIRED")
    olvidarTokenDePlataforma();
  // La API responde 404 a quien no tiene acceso: su texto no le sirve al usuario.
  const message =
    response.status === 404
      ? "Tu acceso a la plataforma ya no está disponible. Volvé a iniciar sesión."
      : response.status >= 500
        ? "El servidor no pudo completar la operación."
        : Array.isArray(result.message)
          ? result.message.join(", ")
          : (result.message ?? "No se pudo completar la operación.");
  throw new PlatformApiError(
    message,
    response.status,
    result.code,
    typeof result.details?.codigo === "string"
      ? result.details.codigo
      : undefined,
  );
}

export async function platformRequest<T>(
  token: string,
  path: string,
  body?: object,
  method?: string,
): Promise<T> {
  const response = await platformFetch(token, path, body, method);
  return response.status === 204
    ? (undefined as T)
    : ((await response.json()) as T);
}

/** Un archivo del panel: se baja con la sesión, un enlace común no la manda. */
export const platformFile = async (token: string, path: string) =>
  (await platformFetch(token, path)).blob();

export const getPlatformSession = (token: string) =>
  platformRequest<PlatformSession>(token, "/session");

export const enrollPlatformCode = (token: string) =>
  platformRequest<PlatformEnrollment>(token, "/totp/enroll", {});

/** Con el código bien ingresado, el servidor entrega el token de la pestaña. */
async function conCodigo(token: string, ruta: string, code: string) {
  const result = await platformRequest<{ verified: boolean; token?: string }>(
    token,
    ruta,
    { code },
  );
  usarTokenDePlataforma(result.token);
  return { verified: result.verified };
}

export const confirmPlatformCode = (token: string, code: string) =>
  conCodigo(token, "/totp/confirm", code);

export const verifyPlatformCode = (token: string, code: string) =>
  conCodigo(token, "/totp/verify", code);

/**
 * "Salir del panel": revoca el token de esta pestaña en el servidor y lo
 * borra de la memoria. Después se cierra la sesión del navegador.
 */
export async function salirDelPanel(token: string): Promise<void> {
  try {
    if (tokenDePlataforma)
      await platformRequest<void>(token, "/token/salir", {});
  } finally {
    olvidarTokenDePlataforma();
  }
}

/** Sesiones del panel abiertas (pestañas con el código ingresado). */
export const listarSesionesDelPanel = (token: string) =>
  platformRequest<SesionAbierta[]>(token, "/tokens");

export const cerrarSesionDelPanel = (token: string, id: string) =>
  platformRequest<{ cerradas: number }>(
    token,
    `/tokens/${id}`,
    undefined,
    "DELETE",
  );

export const cerrarOtrasSesionesDelPanel = (token: string) =>
  platformRequest<{ cerradas: number }>(token, "/tokens/close-others", {});

export const getPlatformAudit = (token: string) =>
  platformRequest<PlatformAuditEntry[]>(token, "/audit");

interface PlatformUso {
  totalBytes: number;
  libreBytes: number;
  usadoPorcentaje: number;
  nivel: "ok" | "alerta" | "critico";
}

/** Disco (SISTEMA-150) y memoria (SISTEMA-210) del servidor. */
export interface PlatformDisco extends PlatformUso {
  /** Una API anterior no la manda. */
  memoria?: PlatformUso;
}

export const getPlatformDisco = (token: string) =>
  platformRequest<PlatformDisco>(token, "/server/disk");

export const getPlatformOrganizations = (token: string) =>
  platformRequest<PlatformOrganization[]>(token, "/organizations");

export const getPlatformOrganization = (token: string, id: string) =>
  platformRequest<PlatformOrganizationDetail>(token, `/organizations/${id}`);

export const createPlatformOrganization = (
  token: string,
  input: PlatformNewOrganization,
) =>
  platformRequest<PlatformOrganizationCreated>(token, "/organizations", input);

export const getPlatformCuenta = (token: string, correo: string) =>
  platformRequest<PlatformCuenta>(
    token,
    `/cuentas?correo=${encodeURIComponent(correo)}`,
  );

/** Cambia el rubro o un módulo de la gestión (SISTEMA-178). */
export const updatePlatformGestion = (
  token: string,
  organizationId: string,
  input: { rubro: Rubro } | { modulo: ModuloDeGestion; prendido: boolean },
) =>
  platformRequest<{ rubro: Rubro; modulosApagados: ModuloDeGestion[] }>(
    token,
    `/organizations/${organizationId}/gestion`,
    input,
    "PATCH",
  );

export const addPlatformUser = (
  token: string,
  organizationId: string,
  input: {
    email: string;
    displayName: string;
    roleCode: string;
    /** Con el cupo lleno, contrata un usuario extra. */
    expandQuota?: boolean;
    /** Sucursales a las que entra (SISTEMA-152); sin indicar, todas. */
    branchIds?: string[];
    /** Ya tiene cuenta: se le suma esta empresa (SISTEMA-178). */
    usarCuentaExistente?: boolean;
  },
) =>
  platformRequest<PlatformTemporaryAccess>(
    token,
    `/organizations/${organizationId}/users`,
    input,
  );

export const addPlatformBranch = (
  token: string,
  organizationId: string,
  input: { name: string; expandQuota?: boolean },
) =>
  platformRequest<{ id: string }>(
    token,
    `/organizations/${organizationId}/branches`,
    input,
  );

export const resetPlatformUserPassword = (
  token: string,
  organizationId: string,
  userId: string,
) =>
  platformRequest<PlatformTemporaryAccess>(
    token,
    `/organizations/${organizationId}/users/${userId}/reset-password`,
    {},
  );

export const updatePlatformSubscription = (
  token: string,
  organizationId: string,
  input: {
    extraUsers: number;
    extraBranches: number;
    agreedPriceMinor: string | null;
    planId?: string;
    contactName: string;
    contactPhone: string;
    contactEmail: string;
  },
) =>
  platformRequest<PlatformSubscription>(
    token,
    `/organizations/${organizationId}/subscription`,
    input,
    "PATCH",
  );

/** Prende o apaga los módulos aparte del abono (SISTEMA-107, 108, 129, 133 y las IA de SISTEMA-135). */
export const updatePlatformModules = (
  token: string,
  organizationId: string,
  input: {
    catalogEnabled?: boolean;
    preventaEnabled?: boolean;
    pointsEnabled?: boolean;
    juegosEnabled?: boolean;
    iaCatalogoEnabled?: boolean;
    iaGestionEnabled?: boolean;
    mercadoPagoEnabled?: boolean;
    modoEnabled?: boolean;
    paywayEnabled?: boolean;
  },
) =>
  platformRequest<{
    catalogEnabled: boolean;
    preventaEnabled: boolean;
    pointsEnabled: boolean;
    juegosEnabled: boolean;
    iaCatalogoEnabled: boolean;
    iaGestionEnabled: boolean;
    mercadoPagoEnabled: boolean;
    modoEnabled: boolean;
    paywayEnabled: boolean;
  }>(token, `/organizations/${organizationId}/modules`, input, "PATCH");

/** Guarda la paleta de la farmacia (SISTEMA-124); null vuelve a los colores de siempre. */
export const updatePlatformPaleta = (
  token: string,
  organizationId: string,
  paleta: Record<string, string> | null,
) =>
  platformRequest<{ paleta: Record<string, string> | null }>(
    token,
    `/organizations/${organizationId}/paleta`,
    { paleta },
    "PUT",
  );

export const getPlatformPayments = (token: string) =>
  platformRequest<PlatformPaymentsOverview>(token, "/payments");

export const registerPlatformPayment = (
  token: string,
  organizationId: string,
  input: PlatformPaymentInput,
) =>
  platformRequest<{ id: string }>(
    token,
    `/organizations/${organizationId}/payments`,
    input,
  );

export const voidPlatformPayment = (
  token: string,
  organizationId: string,
  paymentId: string,
  reason: string,
) =>
  platformRequest<{ id: string }>(
    token,
    `/organizations/${organizationId}/payments/${paymentId}/void`,
    { reason },
  );

export const waivePlatformCharge = (
  token: string,
  organizationId: string,
  chargeId: string,
  reason: string,
) =>
  platformRequest<{ id: string }>(
    token,
    `/organizations/${organizationId}/charges/${chargeId}/waive`,
    { reason },
  );

export const extendPlatformSubscription = (
  token: string,
  organizationId: string,
  input: { until: string | null; reason: string },
) =>
  platformRequest<{ extendedUntil: string | null }>(
    token,
    `/organizations/${organizationId}/extension`,
    input,
  );

/** Suspender, dar de baja o reactivar una farmacia, con motivo (SISTEMA-89). */
export type PlatformStatusAction = "SUSPEND" | "CANCEL" | "REACTIVATE";
export const changePlatformOrganizationStatus = (
  token: string,
  organizationId: string,
  input: { action: PlatformStatusAction; reason: string },
) =>
  platformRequest<{ action: PlatformStatusAction }>(
    token,
    `/organizations/${organizationId}/status`,
    input,
  );

export const getPlatformPlans = (token: string) =>
  platformRequest<PlatformPlan[]>(token, "/plans");

export const updatePlatformPlan = (
  token: string,
  planId: string,
  input: {
    baseMinor: string;
    extraUserMinor: string;
    extraBranchMinor: string;
    secondBranchMinor?: string | null;
    includedUsers?: number;
    usersPerExtraBranch?: number;
  },
) => platformRequest<{ id: string }>(token, `/plans/${planId}`, input, "PATCH");

export const getPlatformPromocion = (token: string) =>
  platformRequest<PlatformPromocion>(token, "/promocion");

export const updatePlatformPromocion = (
  token: string,
  input: PlatformPromocion,
) => platformRequest<PlatformPromocion>(token, "/promocion", input, "PUT");

/** Certificado de Farmatec para el padrón de ARCA (SISTEMA-70). */
export type PadronAmbiente = "HOMOLOGATION" | "PRODUCTION";
export type PlatformPadronStatus = {
  environment: PadronAmbiente;
  cuit: string;
  version: number;
  hasRequest: boolean;
  hasCertificate: boolean;
  fingerprint: string | null;
  expiresAt: string | null;
  storage: string;
};

export const getPlatformPadron = (token: string, environment: PadronAmbiente) =>
  platformRequest<PlatformPadronStatus>(
    token,
    `/padron-certificado?environment=${environment}`,
  );

export const preparePlatformPadron = (
  token: string,
  input: {
    environment: PadronAmbiente;
    cuit: string;
    expectedVersion: number;
    replace?: boolean;
  },
) =>
  platformRequest<PlatformPadronStatus>(
    token,
    "/padron-certificado/solicitud",
    input,
  );

export const getPlatformPadronRequest = (
  token: string,
  environment: PadronAmbiente,
) =>
  platformRequest<{ csr: string; filename: string }>(
    token,
    `/padron-certificado/solicitud?environment=${environment}`,
  );

export const uploadPlatformPadron = (
  token: string,
  input: {
    environment: PadronAmbiente;
    certificate: string;
    expectedVersion: number;
  },
) =>
  platformRequest<PlatformPadronStatus>(
    token,
    "/padron-certificado/certificado",
    input,
  );

/** Sesión de soporte: el superadmin entra como un usuario de una farmacia (SISTEMA-89). */
export type SesionSoporte = {
  accessToken: string;
  sessionId: string;
  expiresAt: string;
};

export const entrarComoUsuario = (
  token: string,
  organizationId: string,
  userId: string,
) =>
  platformRequest<SesionSoporte>(
    token,
    `/organizations/${organizationId}/users/${userId}/soporte`,
    {},
  );

/** Volver al panel: la sesión de soporte deja de servir en el servidor. */
export async function salirDeSoporte(token: string, sessionId: string) {
  const response = await fetch(
    `${apiBaseUrl}/platform/soporte/${sessionId}/salir`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenVigente(token)}`,
        ...encabezadoDePlataforma(),
      },
    },
  );
  if (!response.ok && response.status !== 404)
    throw new Error("No se pudo cerrar la sesión de soporte.");
}
