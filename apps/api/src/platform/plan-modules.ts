/**
 * Módulos que dependen del plan (SISTEMA-152): el catálogo online viene con
 * E-commerce e Intelligence, y la IA (del catálogo y de la gestión) sólo con
 * Intelligence. Preventa, puntos, juegos y Mercado Pago no dependen del plan.
 * Una farmacia exenta no tiene restricciones.
 */
export type PlanModuleFlags = {
  catalogIncluded: boolean;
  iaIncluded: boolean;
};

export type PlanModule =
  "catalogEnabled" | "iaCatalogoEnabled" | "iaGestionEnabled";

const MODULE_NAMES: Record<PlanModule, string> = {
  catalogEnabled: "el catálogo online",
  iaCatalogoEnabled: "la IA del catálogo",
  iaGestionEnabled: "el asistente con IA",
};

export function includedInPlan(plan: PlanModuleFlags, module: PlanModule) {
  return module === "catalogEnabled" ? plan.catalogIncluded : plan.iaIncluded;
}

/** Cómo quedan los módulos del plan al pasar a él: lo incluido prendido, lo demás apagado. */
export function modulesForPlan(
  plan: PlanModuleFlags,
): Record<PlanModule, boolean> {
  return {
    catalogEnabled: plan.catalogIncluded,
    iaCatalogoEnabled: plan.iaIncluded,
    iaGestionEnabled: plan.iaIncluded,
  };
}

/** Mensaje si se intenta prender un módulo que el plan no incluye; null si se puede. */
export function moduleOutsidePlan(
  plan: PlanModuleFlags & { name: string },
  exempt: boolean,
  input: Partial<Record<PlanModule, boolean>>,
): string | null {
  if (exempt) return null;
  for (const module of Object.keys(MODULE_NAMES) as PlanModule[])
    if (input[module] === true && !includedInPlan(plan, module))
      return `El plan ${plan.name} no incluye ${MODULE_NAMES[module]}. Pasá la farmacia a un plan que lo tenga.`;
  return null;
}
