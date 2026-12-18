import { describe, expect, it } from "vitest";

import {
  formatearMesAnio,
  leerMesAnio,
  mesAnioDe,
  sumarMesesA,
  textoMesAnio,
  ultimoDiaDelMes,
} from "./vencimiento-mes";

describe("vencimiento por mes y año", () => {
  it("guarda el último día del mes, también en febrero bisiesto", () => {
    expect(ultimoDiaDelMes({ anio: 2027, mes: 5 })).toBe("2027-05-31");
    expect(ultimoDiaDelMes({ anio: 2028, mes: 2 })).toBe("2028-02-29");
    expect(ultimoDiaDelMes({ anio: 2027, mes: 2 })).toBe("2027-02-28");
  });

  it("muestra mes y año de un vencimiento guardado, aunque tenga día u hora", () => {
    expect(textoMesAnio("2027-05-18")).toBe("05/2027");
    expect(textoMesAnio("2027-05-18T00:00:00.000Z")).toBe("05/2027");
    expect(textoMesAnio("")).toBe("");
    expect(mesAnioDe("2027-13-01")).toBeNull();
  });

  it("ordena lo que se tipea", () => {
    expect(formatearMesAnio("0527")).toBe("05/27");
    expect(formatearMesAnio("05/2027")).toBe("05/2027");
    expect(formatearMesAnio("05")).toBe("05");
    expect(formatearMesAnio("0520271")).toBe("05/2027");
    // Un mes de una cifra no se mezcla con el año (antes "2/2027" quedaba
    // "22/027" y se borraba al salir).
    expect(formatearMesAnio("2/2027")).toBe("02/2027");
    expect(formatearMesAnio("2")).toBe("02");
    expect(formatearMesAnio("22027")).toBe("02/2027");
    expect(formatearMesAnio("1")).toBe("1");
    expect(formatearMesAnio("12")).toBe("12");
    expect(formatearMesAnio("02/")).toBe("02/");
    expect(formatearMesAnio("")).toBe("");
  });

  it("entiende el año de dos o de cuatro cifras y rechaza meses que no existen", () => {
    expect(leerMesAnio("05/27")).toEqual({ anio: 2027, mes: 5 });
    expect(leerMesAnio("0527")).toEqual({ anio: 2027, mes: 5 });
    expect(leerMesAnio("5/2027")).toEqual({ anio: 2027, mes: 5 });
    expect(leerMesAnio("13/27")).toBeNull();
    expect(leerMesAnio("05/2")).toBeNull();
  });

  it("pasa de diciembre a enero del año siguiente", () => {
    expect(sumarMesesA({ anio: 2026, mes: 12 }, 1)).toEqual({
      anio: 2027,
      mes: 1,
    });
    expect(sumarMesesA({ anio: 2027, mes: 1 }, -1)).toEqual({
      anio: 2026,
      mes: 12,
    });
  });
});
