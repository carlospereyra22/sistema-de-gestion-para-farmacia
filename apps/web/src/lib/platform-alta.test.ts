import { describe, expect, it } from "vitest";

import type { PlatformPlan } from "./platform-api";
import {
  borradorInicial,
  faltantes,
  pedidoDeAlta,
  planesOfrecidos,
  primerPasoIncompleto,
  sumarDias,
} from "./platform-alta";

const plan = (
  code: string,
  sortOrder: number,
  offered = true,
): PlatformPlan => ({
  id: code,
  code,
  name: code,
  baseMinor: "0",
  extraUserMinor: "0",
  extraBranchMinor: "0",
  includedUsers: 3,
  includedBranches: 1,
  offered,
  sortOrder,
});

const planes = [
  plan("ESTANDAR", 99, false),
  plan("INTELLIGENCE", 3),
  plan("GESTION", 1),
  plan("ECOMMERCE", 2),
];
const promocion = { trialDays: 30, discountPercent: 50, discountedCharges: 1 };

describe("alta paso a paso", () => {
  it("ofrece sólo los planes vigentes, en orden, y arranca con el primero", () => {
    expect(planesOfrecidos(planes).map(({ code }) => code)).toEqual([
      "GESTION",
      "ECOMMERCE",
      "INTELLIGENCE",
    ]);
    expect(borradorInicial(planes, promocion).planId).toBe("GESTION");
  });

  it("pide el nombre antes de seguir", () => {
    const borrador = borradorInicial(planes, promocion);
    expect(faltantes(borrador, "farmacia")).toEqual([
      "Escribí el nombre de la farmacia.",
    ]);
    expect(primerPasoIncompleto(borrador)).toBe("farmacia");
  });

  it("no deja sucursales con el mismo nombre", () => {
    const borrador = {
      ...borradorInicial(planes, promocion),
      sucursales: ["Centro", "centro "],
    };
    expect(faltantes(borrador, "sucursales")).toEqual([
      "Hay sucursales con el mismo nombre.",
    ]);
  });

  it("pide sólo el correo del dueño", () => {
    expect(faltantes(borradorInicial(planes, promocion), "usuarios")).toEqual([
      "Escribí el correo del dueño.",
    ]);
  });

  it("arma el pedido con la sucursal principal aparte", () => {
    const borrador = {
      ...borradorInicial(planes, promocion),
      organizationName: " Farmacia Sur ",
      sucursales: ["Casa Central", "Norte"],
      ownerEmail: "duenio@sur.com",
      usuariosExtra: 2,
    };
    expect(primerPasoIncompleto(borrador)).toBeNull();
    expect(pedidoDeAlta(borrador)).toMatchObject({
      organizationName: "Farmacia Sur",
      planId: "GESTION",
      branchName: "Casa Central",
      extraBranchNames: ["Norte"],
      ownerEmail: "duenio@sur.com",
      extraUsers: 2,
      trialDays: 30,
      discountPercent: 50,
      discountedCharges: 1,
    });
  });

  it("suma días a una fecha", () => {
    expect(sumarDias("2026-12-14", 30)).toBe("2027-01-13");
  });
});
