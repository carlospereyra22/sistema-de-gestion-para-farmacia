import { describe, expect, it } from "vitest";

import {
  cbuLegible,
  cuitLegible,
  avisoDeTransferencia,
  despuesDeConfirmar,
  encabezadoDeCuentas,
  esLaCuentaTransferida,
  resumenDeCuenta,
  filasDeTransferencia,
  tituloDeCuenta,
  formaInicial,
  opcionesDePago,
  sePagaOnline,
  problemaDeComprobante,
} from "./formas-de-pago";

describe("opcionesDePago", () => {
  it("muestra sólo lo que acepta la farmacia, y la cuenta corriente al final", () => {
    expect(opcionesDePago(["TRANSFER", "CASH"], false)).toEqual([
      "CASH",
      "TRANSFER",
    ]);
    expect(opcionesDePago(["TRANSFER"], true)).toEqual(["TRANSFER", "ACCOUNT"]);
    expect(opcionesDePago([], false)).toEqual([]);
    expect(opcionesDePago(undefined, true)).toEqual(["ACCOUNT"]);
  });

  it("tarjeta y Mercado Pago primero, cuando el local los acepta (SISTEMA-179)", () => {
    expect(opcionesDePago(["CASH", "MERCADO_PAGO", "CARD"], false)).toEqual([
      "CARD",
      "MERCADO_PAGO",
      "CASH",
    ]);
  });

  it("el efectivo, sólo con la entrega que el local acepta (SISTEMA-182)", () => {
    const soloRetiro = { envio: false, retiro: true };
    expect(
      opcionesDePago(["CASH", "TRANSFER"], false, "DELIVERY", soloRetiro),
    ).toEqual(["TRANSFER"]);
    expect(
      opcionesDePago(["CASH", "TRANSFER"], false, "PICKUP", soloRetiro),
    ).toEqual(["CASH", "TRANSFER"]);
    // Sin entrega elegida todavía, se muestra.
    expect(opcionesDePago(["CASH"], false, "", soloRetiro)).toEqual(["CASH"]);
  });

  it("después de confirmar, con tarjeta o Mercado Pago se paga en el paso siguiente", () => {
    expect(despuesDeConfirmar("CARD")).toMatch(/pagás con tarjeta/);
    expect(despuesDeConfirmar("MERCADO_PAGO")).toMatch(/Mercado Pago/);
  });

  it("elige sola la forma sólo si hay una", () => {
    expect(formaInicial(["TRANSFER"])).toBe("TRANSFER");
    expect(formaInicial(["CASH", "TRANSFER"])).toBe("");
    expect(formaInicial([])).toBe("");
  });
});

describe("datos para transferir", () => {
  it("arma las filas con CBU o CVU legibles y lo que se copia", () => {
    const filas = filasDeTransferencia({
      cbu: "0000003110000000001239",
      alias: "farmacia.sol",
      titular: "Farmacia Sol SRL",
      cuit: "30500010912",
      banco: null,
      nota: null,
    });
    expect(filas).toEqual([
      {
        etiqueta: "CVU",
        valor: "0000 0031 1000 0000 0012 39",
        copiar: "0000003110000000001239",
      },
      { etiqueta: "Alias", valor: "farmacia.sol", copiar: "farmacia.sol" },
      { etiqueta: "Titular", valor: "Farmacia Sol SRL", copiar: null },
      { etiqueta: "CUIT", valor: "30-50001091-2", copiar: "30500010912" },
    ]);
  });

  it("titula cada cuenta con su banco y arma el encabezado", () => {
    const cuenta = {
      cbu: null,
      alias: "farmacia.sol",
      titular: "Sol",
      cuit: "30500010912",
      banco: null,
      nota: null,
    };
    expect(tituloDeCuenta({ ...cuenta, banco: "Mercado Pago" }, 1, 2)).toBe(
      "Mercado Pago",
    );
    expect(tituloDeCuenta(cuenta, 1, 2)).toBe("Cuenta 2");
    expect(tituloDeCuenta(cuenta, 0, 1)).toBe("Cuenta");
    expect(encabezadoDeCuentas(1, "$ 100,00")).toBe(
      "Transferí $ 100,00 a esta cuenta",
    );
    expect(encabezadoDeCuentas(2, null)).toBe(
      "Transferí a cualquiera de estas cuentas",
    );
  });

  it("formatea CBU y CUIT", () => {
    expect(cbuLegible("2850590940090418135201")).toBe(
      "2850 5909 4009 0418 1352 01",
    );
    expect(cuitLegible("30500010912")).toBe("30-50001091-2");
    expect(cuitLegible("123")).toBe("123");
  });
});

describe("comprobante y textos", () => {
  it("avisa antes de subir un archivo que no va", () => {
    expect(problemaDeComprobante({ name: "pago.pdf", size: 1000 })).toBeNull();
    expect(problemaDeComprobante({ name: "foto.JPEG", size: 1000 })).toBeNull();
    expect(problemaDeComprobante({ name: "pago.docx", size: 10 })).toMatch(
      /foto/,
    );
    expect(
      problemaDeComprobante({ name: "pago.pdf", size: 11 * 1024 * 1024 }),
    ).toMatch(/10 MB/);
    expect(problemaDeComprobante({ name: "pago.pdf", size: 0 })).toMatch(
      /vacío/,
    );
  });

  it("en el carrito avisa que las cuentas se ven al confirmar", () => {
    const cuenta = {
      cbu: null,
      alias: "farmacia.sol",
      titular: "Sol",
      cuit: "30500010912",
      banco: "Banco Macro",
      nota: null,
    };
    expect(
      avisoDeTransferencia([cuenta, { ...cuenta, banco: "Mercado Pago" }]),
    ).toBe(
      "Al confirmar te mostramos las cuentas para transferir (Banco Macro o Mercado Pago) y podés adjuntar el comprobante.",
    );
    expect(avisoDeTransferencia([{ ...cuenta, banco: null }])).toBe(
      "Al confirmar te mostramos la cuenta para transferir y podés adjuntar el comprobante.",
    );
  });

  it("explica qué pasa después según cómo paga", () => {
    expect(despuesDeConfirmar("TRANSFER")).toMatch(/después de confirmar/);
    expect(despuesDeConfirmar("ACCOUNT")).toMatch(/cuenta corriente/);
    expect(despuesDeConfirmar("")).toMatch(/Pagás al retirarlo/);
    expect(despuesDeConfirmar("MODO")).toMatch(/app de MODO.*en un pago/);
  });

  it("MODO va con lo que se paga online, si el local lo acepta", () => {
    expect(opcionesDePago(["CASH", "MODO", "CARD"], true)).toEqual([
      "CARD",
      "MODO",
      "CASH",
      "ACCOUNT",
    ]);
    expect(sePagaOnline("MODO")).toBe(true);
    expect(sePagaOnline("CARD")).toBe(true);
    expect(sePagaOnline("TRANSFER")).toBe(false);
    expect(sePagaOnline("")).toBe(false);
  });
});

describe("cuenta a la que transfirió", () => {
  const mp = {
    cbu: "0000003110000000001239",
    alias: "farmacia.mp",
    titular: "Sol",
    cuit: "30500010912",
    banco: "Mercado Pago",
    nota: null,
  };
  it("reconoce la cuenta indicada y la resume", () => {
    expect(esLaCuentaTransferida(mp, { ...mp })).toBe(true);
    expect(esLaCuentaTransferida(mp, { ...mp, cbu: null })).toBe(false);
    expect(esLaCuentaTransferida(mp, null)).toBe(false);
    expect(resumenDeCuenta(mp)).toBe("Mercado Pago · CVU terminado en 1239");
    expect(resumenDeCuenta({ ...mp, cbu: null, banco: null })).toBe(
      "alias farmacia.mp",
    );
  });
});
