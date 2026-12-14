import type {
  PlatformNewOrganization,
  PlatformPlan,
  PlatformPromocion,
} from "./platform-api";

/**
 * Alta de farmacia paso a paso (SISTEMA-152): el borrador vive en memoria y
 * sólo se valida para guiar. La API vuelve a validar todo y crea todo o nada.
 * Se crea sólo el dueño: él crea a sus usuarios desde Administración, hasta el
 * cupo que se contrata acá (pedido del usuario).
 */

export type BorradorDeAlta = {
  organizationName: string;
  contactName: string;
  contactPhone: string;
  planId: string;
  sucursales: string[];
  ownerEmail: string;
  ownerName: string;
  /** Usuarios contratados por encima de los que trae el plan. */
  usuariosExtra: number;
  promocion: PlatformPromocion;
};

export const pasosDelAlta = [
  { clave: "farmacia", titulo: "Farmacia", ayuda: "Nombre y contacto" },
  { clave: "plan", titulo: "Plan", ayuda: "Qué contrata" },
  { clave: "sucursales", titulo: "Sucursales", ayuda: "Dónde atiende" },
  { clave: "usuarios", titulo: "Usuarios", ayuda: "Quiénes entran" },
  { clave: "resumen", titulo: "Resumen", ayuda: "Promoción y total" },
] as const;

export type PasoDelAlta = (typeof pasosDelAlta)[number]["clave"];

export function borradorInicial(
  planes: readonly PlatformPlan[],
  promocion: PlatformPromocion,
): BorradorDeAlta {
  return {
    organizationName: "",
    contactName: "",
    contactPhone: "",
    planId: planesOfrecidos(planes)[0]?.id ?? "",
    sucursales: ["Casa Central"],
    ownerEmail: "",
    ownerName: "",
    usuariosExtra: 0,
    promocion,
  };
}

/** Los planes que se venden hoy, en el orden del folleto. */
export const planesOfrecidos = (planes: readonly PlatformPlan[]) =>
  planes
    .filter((plan) => plan.offered !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lo que falta en un paso para seguir; vacío si está completo. */
export function faltantes(
  borrador: BorradorDeAlta,
  paso: PasoDelAlta,
): string[] {
  const errores: string[] = [];
  if (paso === "farmacia" && borrador.organizationName.trim().length < 2)
    errores.push("Escribí el nombre de la farmacia.");
  if (paso === "plan" && !borrador.planId) errores.push("Elegí un plan.");
  if (paso === "sucursales") {
    if (borrador.sucursales.some((nombre) => nombre.trim().length < 2))
      errores.push("Cada sucursal necesita un nombre de al menos 2 letras.");
    const nombres = borrador.sucursales.map((nombre) =>
      nombre.trim().toLocaleLowerCase("es-AR"),
    );
    if (new Set(nombres).size !== nombres.length)
      errores.push("Hay sucursales con el mismo nombre.");
  }
  if (paso === "usuarios" && !CORREO.test(borrador.ownerEmail.trim()))
    errores.push("Escribí el correo del dueño.");
  return errores;
}

/** El primer paso incompleto antes de `paso`, para no saltear ninguno. */
export function primerPasoIncompleto(
  borrador: BorradorDeAlta,
): PasoDelAlta | null {
  return (
    pasosDelAlta.find(({ clave }) => faltantes(borrador, clave).length > 0)
      ?.clave ?? null
  );
}

export function pedidoDeAlta(
  borrador: BorradorDeAlta,
): PlatformNewOrganization {
  const [principal = "", ...otras] = borrador.sucursales.map((nombre) =>
    nombre.trim(),
  );
  return {
    organizationName: borrador.organizationName.trim(),
    contactName: borrador.contactName.trim(),
    contactPhone: borrador.contactPhone.trim(),
    planId: borrador.planId,
    branchName: principal,
    extraBranchNames: otras,
    ownerEmail: borrador.ownerEmail.trim(),
    ownerName: borrador.ownerName.trim(),
    extraUsers: borrador.usuariosExtra,
    trialDays: borrador.promocion.trialDays,
    discountPercent: borrador.promocion.discountPercent,
    discountedCharges: borrador.promocion.discountedCharges,
  };
}

/** Fecha civil + días, para mostrar cuándo termina la prueba ("2027-01-13"). */
export function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00.000Z`) + dias * 86_400_000)
    .toISOString()
    .slice(0, 10);
}
