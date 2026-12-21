import { describe, expect, it } from "vitest";

import {
  avisoAlias,
  avisoCbu,
  cbuLegible,
  cbuValido,
  cuentasParaGuardar,
  cuentaVacia,
  digitosCbu,
  firmaDeFormas,
  problemaDeFormasDePago,
  resumenDeCuenta,
} from "./catalogo-formas-pago";
import type { FormasDePagoParaGuardar } from "./catalogo-online-api";

const apagadas: FormasDePagoParaGuardar = {
  cashEnabled: false,
  transferEnabled: false,
  cardEnabled: false,
  mercadoPagoEnabled: false,
  cardMaxInstallments: null,
  cardCreditEnabled: true,
  cardDebitEnabled: true,
  cuentas: [],
};
const macro = {
  ...cuentaVacia(),
  cbu: "2850 5909 4009 0418 1352 01",
  titular: "Farmacia Sol",
  cuit: "30-50001091-2",
  banco: "Banco Macro",
};
const billetera = {
  ...cuentaVacia(),
  alias: "farmacia.sol",
  titular: "Farmacia Sol",
  cuit: "30500010912",
  banco: "Mercado Pago",
};

describe("CBU, CVU y alias", () => {
  it("valida los dígitos verificadores como la API", () => {
    expect(cbuValido("2850590940090418135201")).toBe(true);
    expect(cbuValido("0000003110000000001239")).toBe(true);
    expect(cbuValido("2850590940090418135202")).toBe(false);
  });

  it("avisa mientras se escribe", () => {
    expect(avisoCbu("")).toBeNull();
    expect(avisoCbu("285059094009041813520")).toBe("Falta 1 número.");
    expect(avisoCbu("2850")).toBe("Faltan 18 números.");
    expect(avisoCbu("2850590940090418135202")).toMatch(/verificadores/);
    expect(avisoCbu("2850590940090418135201")).toBeNull();
    expect(avisoAlias("farmacia.sol")).toBeNull();
    expect(avisoAlias("sol")).toMatch(/de 6 a 20/);
  });

  it("deja sólo los números del CBU y lo muestra en grupos de cuatro", () => {
    expect(digitosCbu("2850 5909 4009 0418 1352 01")).toBe(
      "2850590940090418135201",
    );
    expect(cbuLegible("2850590940090418135201")).toBe(
      "2850 5909 4009 0418 1352 01",
    );
  });
});

describe("problemaDeFormasDePago", () => {
  it("todo apagado se puede guardar", () => {
    expect(problemaDeFormasDePago(apagadas)).toBeNull();
    expect(
      problemaDeFormasDePago({ ...apagadas, cashEnabled: true }),
    ).toBeNull();
  });

  it("transferencia prendida pide al menos una cuenta completa", () => {
    const prendida = { ...apagadas, transferEnabled: true };
    expect(problemaDeFormasDePago(prendida)).toMatch(/al menos una cuenta/);
    expect(
      problemaDeFormasDePago({ ...prendida, cuentas: [cuentaVacia()] }),
    ).toMatch(/al menos una cuenta/);
    expect(
      problemaDeFormasDePago({
        ...prendida,
        cuentas: [{ ...cuentaVacia(), alias: "farmacia.sol" }],
      }),
    ).toMatch(/a nombre de quién/);
    expect(
      problemaDeFormasDePago({ ...prendida, cuentas: [macro, billetera] }),
    ).toBeNull();
  });

  it("con varias cuentas dice cuál falla", () => {
    expect(
      problemaDeFormasDePago({
        ...apagadas,
        transferEnabled: true,
        cuentas: [macro, { ...billetera, cuit: "30500010913" }],
      }),
    ).toBe("Cuenta 2: revisá el CUIT: el dígito verificador no coincide.");
  });

  it("hasta 5 cuentas", () => {
    expect(
      problemaDeFormasDePago({
        ...apagadas,
        cuentas: Array.from({ length: 6 }, () => macro),
      }),
    ).toMatch(/hasta 5/);
  });
});

describe("cuentasParaGuardar y firmaDeFormas", () => {
  it("manda sólo números, vacíos como null y sin las cuentas vacías", () => {
    expect(cuentasParaGuardar([macro, cuentaVacia()])).toEqual([
      {
        ...cuentaVacia(),
        cbu: "2850590940090418135201",
        titular: "Farmacia Sol",
        cuit: "30500010912",
        banco: "Banco Macro",
      },
    ]);
  });

  it("escribir el mismo CUIT con guiones o agregar una cuenta vacía no cuenta como cambio", () => {
    const con = { ...apagadas, cuentas: [macro] };
    const sin = {
      ...apagadas,
      cuentas: [{ ...macro, cuit: "30500010912" }, cuentaVacia()],
    };
    expect(firmaDeFormas(con)).toBe(firmaDeFormas(sin));
  });
});

describe("resumenDeCuenta", () => {
  it("dice el banco y el final del CBU o CVU, o el alias", () => {
    expect(
      resumenDeCuenta({
        banco: "Mercado Pago",
        cbu: "0000003110000000001239",
        alias: "farmacia.mp",
      }),
    ).toBe("Mercado Pago · CVU terminado en 1239");
    expect(
      resumenDeCuenta({
        banco: "Banco Macro",
        cbu: "2850590940090418135201",
        alias: null,
      }),
    ).toBe("Banco Macro · CBU terminado en 5201");
    expect(
      resumenDeCuenta({ banco: null, cbu: null, alias: "sol.pagos" }),
    ).toBe("alias sol.pagos");
  });
});
