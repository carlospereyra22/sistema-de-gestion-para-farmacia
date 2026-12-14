import { modulesForPlan, moduleOutsidePlan } from "./plan-modules";

const gestion = { name: "Gestión", catalogIncluded: false, iaIncluded: false };
const ecommerce = {
  name: "E-commerce",
  catalogIncluded: true,
  iaIncluded: false,
};
const intelligence = {
  name: "Intelligence",
  catalogIncluded: true,
  iaIncluded: true,
};

describe("módulos según el plan", () => {
  it("al pasar a un plan prende lo incluido y apaga lo demás", () => {
    expect(modulesForPlan(gestion)).toEqual({
      catalogEnabled: false,
      iaCatalogoEnabled: false,
      iaGestionEnabled: false,
    });
    expect(modulesForPlan(ecommerce)).toEqual({
      catalogEnabled: true,
      iaCatalogoEnabled: false,
      iaGestionEnabled: false,
    });
    expect(modulesForPlan(intelligence)).toEqual({
      catalogEnabled: true,
      iaCatalogoEnabled: true,
      iaGestionEnabled: true,
    });
  });

  it("no deja prender el catálogo con Gestión", () => {
    expect(
      moduleOutsidePlan(gestion, false, { catalogEnabled: true }),
    ).toContain("no incluye el catálogo online");
  });

  it("no deja prender la IA con E-commerce", () => {
    expect(
      moduleOutsidePlan(ecommerce, false, { iaGestionEnabled: true }),
    ).toContain("no incluye el asistente con IA");
  });

  it("apagar siempre se puede", () => {
    expect(
      moduleOutsidePlan(gestion, false, {
        catalogEnabled: false,
        iaCatalogoEnabled: false,
      }),
    ).toBeNull();
  });

  it("una farmacia exenta prende cualquier módulo", () => {
    expect(
      moduleOutsidePlan(gestion, true, { iaCatalogoEnabled: true }),
    ).toBeNull();
  });
});
