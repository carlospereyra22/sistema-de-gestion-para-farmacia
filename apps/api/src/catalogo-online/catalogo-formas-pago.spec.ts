import {
  aliasValido,
  cbuValido,
  comprobanteDeTransferencia,
  cuentaElegida,
  cuentasNuevas,
  cuitValido,
  efectivoNoVale,
  efectivoVale,
  formasDisponibles,
  fotoDeCuenta,
  leerCuentaTransferida,
  listaDeFormas,
  MAXIMO_CUENTAS,
  motivoNoDisponible,
  problemaDelEfectivo,
  type AjustesDePago,
  type CuentasDeCobro,
} from "./catalogo-formas-pago";

const apagado: AjustesDePago = {
  cashEnabled: false,
  transferEnabled: false,
  cardEnabled: false,
  mercadoPagoEnabled: false,
  modoEnabled: false,
  cuentasDeTransferencia: 0,
};

const sinModo = {
  habilitado: false,
  motivo: "MODO no está habilitado para la empresa.",
};
/** Sólo con Mercado Pago, como hasta SISTEMA-225. */
const conMercadoPago = (
  cambios: Partial<CuentasDeCobro["mercadoPago"]> = {},
): CuentasDeCobro => ({
  mercadoPago: {
    habilitado: true,
    conectada: true,
    conClavePublica: true,
    enCatalogo: true,
    ...cambios,
  },
  modo: sinModo,
});
const mercadoPagoListo = conMercadoPago();
const sinMercadoPago = conMercadoPago({
  habilitado: false,
  conectada: false,
  conClavePublica: false,
  enCatalogo: false,
});
const todoListo = { tarjeta: true, mercadoPago: true };

const macro = {
  cbu: "2850 5909 4009 0418 1352 01",
  titular: "Farmacia Juncos SRL",
  cuit: "30-50001091-2",
  banco: "Banco Macro",
};
const mercadoPago = {
  cbu: "0000003110000000001239",
  alias: "farmacia.juncos.mp",
  titular: "Farmacia Juncos SRL",
  cuit: "30500010912",
  banco: "Mercado Pago",
};

describe("validadores de transferencia", () => {
  it("acepta un CBU y un CVU con sus dígitos verificadores", () => {
    expect(cbuValido("2850590940090418135201")).toBe(true);
    expect(cbuValido("0170099220000067797370")).toBe(true);
    expect(cbuValido("0000003110000000001239")).toBe(true);
  });

  it("rechaza un CBU con un número cambiado o de otro largo", () => {
    expect(cbuValido("2850590940090418135202")).toBe(false);
    expect(cbuValido("2850590840090418135201")).toBe(false);
    expect(cbuValido("285059094009041813520")).toBe(false);
    expect(cbuValido("28505909400904181352a1")).toBe(false);
  });

  it("acepta alias de 6 a 20 letras, números, puntos o guiones", () => {
    expect(aliasValido("farmacia.juncos")).toBe(true);
    expect(aliasValido("FARMA-2026.MP")).toBe(true);
    expect(aliasValido("corto")).toBe(false);
    expect(aliasValido("con espacio.uno")).toBe(false);
    expect(aliasValido("un.alias.demasiado.largo")).toBe(false);
  });

  it("valida el CUIT con el cálculo de ARCA", () => {
    expect(cuitValido("30500010912")).toBe(true);
    expect(cuitValido("20426413095")).toBe(true);
    expect(cuitValido("20426413096")).toBe(false);
    expect(cuitValido("2042641309")).toBe(false);
  });
});

describe("cuentasNuevas", () => {
  it("guarda una o varias cuentas, sólo con números en CBU y CUIT", () => {
    const { cuentas, problema } = cuentasNuevas([macro, mercadoPago], true);
    expect(problema).toBeNull();
    expect(cuentas).toEqual([
      {
        cbu: "2850590940090418135201",
        alias: null,
        titular: "Farmacia Juncos SRL",
        cuit: "30500010912",
        banco: "Banco Macro",
        nota: null,
      },
      {
        cbu: "0000003110000000001239",
        alias: "farmacia.juncos.mp",
        titular: "Farmacia Juncos SRL",
        cuit: "30500010912",
        banco: "Mercado Pago",
        nota: null,
      },
    ]);
  });

  it("las cuentas que quedaron vacías no cuentan", () => {
    expect(
      cuentasNuevas([{ cbu: " ", titular: "" }, macro], true).cuentas,
    ).toHaveLength(1);
  });

  it("toda cuenta cargada tiene que estar completa, y dice cuál falla", () => {
    expect(cuentasNuevas([{ alias: "farmacia.sol" }], false).problema).toBe(
      "Escribí a nombre de quién está la cuenta.",
    );
    expect(
      cuentasNuevas([macro, { ...mercadoPago, cuit: "30500010913" }], true)
        .problema,
    ).toBe("Cuenta 2: revisá el CUIT: el dígito verificador no coincide.");
    expect(
      cuentasNuevas([{ ...macro, cbu: "2850590940090418135202" }], true)
        .problema,
    ).toMatch(/dígitos verificadores/);
    expect(
      cuentasNuevas([{ titular: "Sol", cuit: "30500010912" }], true).problema,
    ).toMatch(/CBU, el CVU o el alias/);
  });

  it("con la transferencia prendida pide al menos una cuenta; apagada, no", () => {
    expect(cuentasNuevas([], true).problema).toMatch(/al menos una cuenta/);
    expect(cuentasNuevas([], false).problema).toBeNull();
  });

  it(`hasta ${MAXIMO_CUENTAS} cuentas`, () => {
    expect(
      cuentasNuevas(
        Array.from({ length: MAXIMO_CUENTAS + 1 }, () => macro),
        true,
      ).problema,
    ).toMatch(/hasta 5 cuentas/);
  });
});

describe("formasDisponibles", () => {
  it("de entrada no ofrece ninguna (todo apagado)", () => {
    expect(formasDisponibles(apagado, mercadoPagoListo, todoListo)).toEqual([]);
  });

  it("efectivo sólo si está prendido", () => {
    expect(
      formasDisponibles(
        { ...apagado, cashEnabled: true },
        sinMercadoPago,
        todoListo,
      ),
    ).toEqual(["CASH"]);
  });

  it("transferencia prendida sin cuentas no se ofrece", () => {
    const sinCuentas = { ...apagado, transferEnabled: true };
    expect(formasDisponibles(sinCuentas, sinMercadoPago)).toEqual([]);
    expect(motivoNoDisponible("TRANSFER", sinCuentas, sinMercadoPago)).toMatch(
      /al menos una cuenta/,
    );
    expect(
      formasDisponibles(
        { ...sinCuentas, cuentasDeTransferencia: 2 },
        sinMercadoPago,
      ),
    ).toEqual(["TRANSFER"]);
  });

  it("tarjeta y Mercado Pago piden el módulo y la cuenta conectada", () => {
    const prendidas = {
      ...apagado,
      cardEnabled: true,
      mercadoPagoEnabled: true,
    };
    expect(formasDisponibles(prendidas, sinMercadoPago, todoListo)).toEqual([]);
    expect(
      motivoNoDisponible("CARD", prendidas, sinMercadoPago, todoListo),
    ).toMatch(/no está habilitado/);
    expect(
      motivoNoDisponible(
        "MERCADO_PAGO",
        prendidas,
        conMercadoPago({
          conectada: false,
          conClavePublica: false,
          enCatalogo: false,
        }),
        todoListo,
      ),
    ).toMatch(/Conectá la cuenta/);
    // Sin clave pública no hay formulario de tarjeta, pero sí billetera.
    expect(
      formasDisponibles(
        prendidas,
        conMercadoPago({ conClavePublica: false }),
        todoListo,
      ),
    ).toEqual(["MERCADO_PAGO"]);
    // Conectada para el QR pero sin habilitarla en el catálogo: nada online.
    expect(
      formasDisponibles(
        prendidas,
        conMercadoPago({ enCatalogo: false }),
        todoListo,
      ),
    ).toEqual([]);
    expect(
      motivoNoDisponible(
        "CARD",
        prendidas,
        conMercadoPago({ enCatalogo: false }),
        todoListo,
      ),
    ).toMatch(/Habilitá la cuenta para la tienda/);
    expect(formasDisponibles(prendidas, mercadoPagoListo, todoListo)).toEqual([
      "CARD",
      "MERCADO_PAGO",
    ]);
  });

  it("MODO va por su cuenta: no depende de Mercado Pago ni al revés", () => {
    const prendida = { ...apagado, modoEnabled: true };
    expect(formasDisponibles(prendida, mercadoPagoListo)).toEqual([]);
    expect(motivoNoDisponible("MODO", prendida, mercadoPagoListo)).toBe(
      sinModo.motivo,
    );
    const modoListo = {
      ...sinMercadoPago,
      modo: { habilitado: true, motivo: null },
    };
    expect(formasDisponibles(prendida, modoListo)).toEqual(["MODO"]);
    expect(formasDisponibles(apagado, modoListo)).toEqual([]);
  });

  it("mientras el cobro online no está listo, tarjeta y Mercado Pago no se ofrecen", () => {
    const prendidas = {
      ...apagado,
      cardEnabled: true,
      mercadoPagoEnabled: true,
    };
    expect(
      formasDisponibles(prendidas, mercadoPagoListo, {
        tarjeta: false,
        mercadoPago: false,
      }),
    ).toEqual([]);
  });
});

describe("listaDeFormas", () => {
  it("arma la lista para los mensajes", () => {
    expect(listaDeFormas(["CASH"])).toBe("efectivo");
    expect(listaDeFormas(["CASH", "TRANSFER", "ACCOUNT"])).toBe(
      "efectivo, transferencia o cuenta corriente",
    );
    expect(listaDeFormas([])).toBe("");
  });
});

describe("comprobanteDeTransferencia", () => {
  const pdf = Buffer.from("%PDF-1.4 comprobante");
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);

  it("acepta fotos y PDF verdaderos", () => {
    expect(comprobanteDeTransferencia("transferencia.pdf", pdf)).toMatchObject({
      tipo: "application/pdf",
      tamano: pdf.length,
    });
    expect(comprobanteDeTransferencia("Captura.JPG", jpg).tipo).toBe(
      "image/jpeg",
    );
  });

  it("rechaza otros tipos y archivos disfrazados", () => {
    expect(() => comprobanteDeTransferencia("planilla.xlsx", pdf)).toThrow(
      /foto \(JPG, PNG o WebP\) o un PDF/,
    );
    expect(() => comprobanteDeTransferencia("sin-extension", pdf)).toThrow(
      /foto \(JPG, PNG o WebP\) o un PDF/,
    );
    expect(() => comprobanteDeTransferencia("falso.pdf", jpg)).toThrow(
      /no es un \.pdf de verdad/,
    );
    expect(() =>
      comprobanteDeTransferencia("vacio.pdf", Buffer.alloc(0)),
    ).toThrow(/vacío/);
  });
});

describe("cuenta a la que transfirió", () => {
  const cuentas = cuentasNuevas([macro, mercadoPago], true).cuentas;

  it("con una sola cuenta queda indicada sola; con varias, hay que elegir", () => {
    expect(cuentaElegida([cuentas[0]!], undefined)?.banco).toBe("Banco Macro");
    expect(cuentaElegida(cuentas, undefined)).toBeNull();
    expect(cuentaElegida(cuentas, 1)?.banco).toBe("Mercado Pago");
    expect(() => cuentaElegida(cuentas, 5)).toThrow("Esa cuenta ya no está");
  });

  it("guarda una foto sin la aclaración y la vuelve a leer", () => {
    const foto = fotoDeCuenta({ ...cuentas[1]!, nota: "Mandá el comprobante" });
    expect(foto).toEqual({
      banco: "Mercado Pago",
      cbu: "0000003110000000001239",
      alias: "farmacia.juncos.mp",
      titular: "Farmacia Juncos SRL",
      cuit: "30500010912",
    });
    expect(leerCuentaTransferida(JSON.parse(JSON.stringify(foto)))).toEqual(
      foto,
    );
    expect(leerCuentaTransferida(null)).toBeNull();
    expect(leerCuentaTransferida({ banco: "X" })).toBeNull();
    expect(leerCuentaTransferida([1])).toBeNull();
  });
});

describe("efectivo según la entrega (SISTEMA-182)", () => {
  const soloRetiro = { cashDeliveryEnabled: false, cashPickupEnabled: true };
  const soloEnvio = { cashDeliveryEnabled: true, cashPickupEnabled: false };

  it("vale sólo en las entregas prendidas", () => {
    expect(efectivoVale(soloRetiro, "PICKUP")).toBe(true);
    expect(efectivoVale(soloRetiro, "DELIVERY")).toBe(false);
    expect(efectivoVale(soloEnvio, "DELIVERY")).toBe(true);
    expect(efectivoVale(soloEnvio, "PICKUP")).toBe(false);
  });

  it("no deja guardar el efectivo prendido sin ninguna entrega", () => {
    const ninguna = { cashDeliveryEnabled: false, cashPickupEnabled: false };
    expect(problemaDelEfectivo(true, ninguna)).toMatch(/envío, al retirar/);
    // Apagado no importa cómo quedaron las entregas.
    expect(problemaDelEfectivo(false, ninguna)).toBeNull();
    expect(problemaDelEfectivo(true, soloRetiro)).toBeNull();
  });

  it("le dice al cliente en qué entrega sí vale", () => {
    expect(efectivoNoVale("DELIVERY")).toMatch(/sólo al retirar/);
    expect(efectivoNoVale("PICKUP")).toMatch(/sólo con envío/);
  });
});
