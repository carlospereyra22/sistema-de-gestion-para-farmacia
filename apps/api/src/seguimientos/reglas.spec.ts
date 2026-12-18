import {
  armarMensaje,
  horaArgentina,
  MENSAJE_POR_DEFECTO,
  numeroDeWhatsapp,
  primerNombre,
  sugerencia,
  textoParaPlantilla,
  tocaAvisar,
} from "./reglas";

describe("reglas de seguimientos", () => {
  it("saluda con el primer nombre, venga como venga cargado", () => {
    expect(primerNombre("PEREZ, ROSA MARIA")).toBe("Rosa");
    expect(primerNombre("rosa pérez")).toBe("Rosa");
    expect(primerNombre("  ")).toBe("");
  });

  it("arma el mensaje con las variables y deja las desconocidas a la vista", () => {
    expect(
      armarMensaje(MENSAJE_POR_DEFECTO, {
        cliente: "PEREZ, ROSA",
        producto: "LOSARTAN 50 MG",
        farmacia: "Farmacia Central",
        fecha: "2026-12-31",
      }),
    ).toBe(
      "Hola Rosa! Te escribimos de Farmacia Central. Ya te toca reponer LOSARTAN 50 MG. Si querés, te lo separamos y pasás a buscarlo.",
    );
    expect(
      armarMensaje("Te toca el {fecha}. {otra}", {
        cliente: "",
        producto: "",
        farmacia: "",
        fecha: "2026-12-31",
      }),
    ).toBe("Te toca el 31/12. {otra}");
  });

  it("deja el texto en una línea para la plantilla de Meta", () => {
    expect(textoParaPlantilla("Hola\n\nRosa\t   chau ")).toBe("Hola Rosa chau");
  });

  it("acepta sólo números con código de país", () => {
    expect(numeroDeWhatsapp("+54 9 376 412-3456")).toBe("5493764123456");
    expect(numeroDeWhatsapp("376 412-3456")).toBeNull();
    expect(numeroDeWhatsapp(null)).toBeNull();
  });

  it("pasa la hora a la de Argentina", () => {
    expect(horaArgentina(new Date("2026-12-17T13:30:00Z"))).toBe(10);
    expect(horaArgentina(new Date("2026-12-17T01:00:00Z"))).toBe(22);
  });

  it("avisa solo en los días anteriores y hasta un mes de atraso", () => {
    expect(tocaAvisar({ estado: "PRONTO", dias: 1 }, 1)).toBe(true);
    expect(tocaAvisar({ estado: "PRONTO", dias: 2 }, 1)).toBe(false);
    expect(tocaAvisar({ estado: "ATRASADO", dias: -30 }, 1)).toBe(true);
    expect(tocaAvisar({ estado: "ATRASADO", dias: -31 }, 1)).toBe(false);
    expect(tocaAvisar({ estado: "TERMINADO", dias: null }, 1)).toBe(false);
  });

  it("sugiere con 3 días de compra, salvo que ya lo haya dejado", () => {
    const hoy = new Date("2026-12-17T15:00:00Z");
    expect(
      sugerencia({ dias: 3, primera: "2026-10-18", ultima: "2026-12-17" }, hoy),
    ).toEqual({ cadaDias: 30, proxima: "2027-01-16", dias: 30 });
    expect(
      sugerencia({ dias: 3, primera: "2026-10-01", ultima: "2026-11-20" }, hoy),
    ).toEqual({ cadaDias: 25, proxima: "2026-12-15", dias: -2 });
    expect(
      sugerencia({ dias: 2, primera: "2026-11-01", ultima: "2026-11-20" }, hoy),
    ).toBeNull();
    expect(
      sugerencia({ dias: 4, primera: "2025-01-01", ultima: "2025-06-01" }, hoy),
    ).toBeNull();
  });
});
