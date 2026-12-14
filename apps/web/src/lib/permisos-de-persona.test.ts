import { describe, expect, it } from "vitest";

import {
  ajustesDesde,
  permisosEfectivos,
  textoDeAjustes,
} from "./permisos-de-persona";

const cajero = ["CASH_MANAGE", "SALE_MANAGE", "SALE_READ"];

describe("permisos de una persona (SISTEMA-152)", () => {
  it("suma y saca respecto del rol", () => {
    expect(
      permisosEfectivos(cajero, ["SALE_DISCOUNT"], ["CASH_MANAGE"]),
    ).toEqual(["SALE_DISCOUNT", "SALE_MANAGE", "SALE_READ"]);
  });

  it("calcula la diferencia y la cuenta en palabras", () => {
    const ajustes = ajustesDesde(cajero, [
      "SALE_READ",
      "SALE_MANAGE",
      "SALE_DISCOUNT",
    ]);
    expect(ajustes).toEqual({
      agregados: ["SALE_DISCOUNT"],
      quitados: ["CASH_MANAGE"],
    });
    expect(textoDeAjustes(ajustes)).toBe(
      "1 permiso más y 1 permiso menos que el rol",
    );
    expect(textoDeAjustes({ agregados: [], quitados: [] })).toBe("Como el rol");
  });
});
