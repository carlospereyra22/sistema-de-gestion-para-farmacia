import {
  beneficiosDeLaCompra,
  descuentoInmediatoAplicable,
  evaluarConvenio,
  fechaArgentina,
  leerParticipantes,
  mismoEmisor,
  problemaDelConvenio,
  type Compra,
  type Convenio,
} from "./beneficios";

/** Ejemplos ficticios: no son campañas reales. */
const base: Convenio = {
  id: "c1",
  entity: "Banco de prueba",
  type: "REINTEGRO",
  channel: "TARJETA",
  provider: null,
  cardBrand: null,
  issuerName: null,
  cardType: null,
  percentBps: 2000,
  capMinor: 1_000_000n,
  minPurchaseMinor: null,
  installments: null,
  weekdays: [],
  validFrom: "2026-12-01",
  validTo: "2026-12-31",
  branchIds: [],
  excludedCategoryIds: [],
  excludedProductIds: [],
  activation: null,
  stackable: false,
  priority: 0,
  terms: null,
  source: "DECLARADO_COMERCIO",
  status: "ACTIVO",
  confirmedAt: new Date("2026-12-01T12:00:00Z"),
};

const compra: Compra = {
  // Domingo 20/12/2026, 15 h en Argentina.
  ahora: new Date("2026-12-20T18:00:00Z"),
  branchId: "sucursal-1",
  canal: "TARJETA",
  proveedor: "MERCADO_PAGO",
  marca: "visa",
  tipo: "credit_card",
  emisor: null,
  cuotas: 1,
  items: [{ productId: "p1", categoryId: "cat1", totalMinor: 10_000_000n }],
};

describe("convenios de pago", () => {
  it("reintegro del 20 % con tope de $10.000 sobre $100.000: hasta $10.000 y no baja el cargo", () => {
    const b = evaluarConvenio(base, compra);
    expect(b.estado).toBe("CONFIRMADO");
    expect(b.importeMinor).toBe(1_000_000n);
    expect(descuentoInmediatoAplicable(base, b)).toBe(false);
    expect(b.condiciones.join(" ")).toMatch(/lo acredita el banco/);
  });

  it("descuento inmediato del 10 % confirmado: se descuentan $10.000 de $100.000", () => {
    const convenio = {
      ...base,
      type: "DESCUENTO_INMEDIATO" as const,
      percentBps: 1000,
      capMinor: null,
    };
    const b = evaluarConvenio(convenio, compra);
    expect(b.importeMinor).toBe(1_000_000n);
    expect(descuentoInmediatoAplicable(convenio, b)).toBe(true);
  });

  it("un descuento que exige un banco emisor no se descuenta antes del cobro", () => {
    const convenio = {
      ...base,
      type: "DESCUENTO_INMEDIATO" as const,
      issuerName: "Galicia",
    };
    const b = evaluarConvenio(convenio, compra);
    expect(b.estado).toBe("POSIBLE");
    expect(b.motivo).toMatch(/banco emisor/);
    expect(descuentoInmediatoAplicable(convenio, b)).toBe(false);
  });

  it("la marca no es el banco: con sólo la marca, un convenio de emisor queda posible", () => {
    const b = evaluarConvenio({ ...base, issuerName: "Banco Galicia" }, compra);
    expect(b.estado).toBe("POSIBLE");
    expect(
      evaluarConvenio(
        { ...base, issuerName: "Banco Galicia" },
        { ...compra, emisor: "Galicia" },
      ).estado,
    ).toBe("CONFIRMADO");
    expect(
      evaluarConvenio(
        { ...base, issuerName: "Galicia" },
        { ...compra, emisor: "Santander" },
      ).estado,
    ).toBe("NO_APLICA");
  });

  it("de Naranja X a otra tarjeta: el beneficio deja de aplicar", () => {
    const naranja = { ...base, cardBrand: "naranja" };
    expect(
      evaluarConvenio(naranja, { ...compra, marca: "naranja" }).estado,
    ).toBe("CONFIRMADO");
    expect(evaluarConvenio(naranja, { ...compra, marca: "visa" }).estado).toBe(
      "NO_APLICA",
    );
    // Sin tarjeta ingresada todavía: posible.
    expect(evaluarConvenio(naranja, { ...compra, marca: null }).estado).toBe(
      "POSIBLE",
    );
  });

  it("una tarjeta directa no habilita una promo exclusiva de MODO", () => {
    const modo = { ...base, channel: "MODO" as const };
    const b = evaluarConvenio(modo, compra);
    expect(b.estado).toBe("NO_APLICA");
    expect(b.motivo).toBe("Para acceder a este beneficio, elegí MODO.");
    expect(b.elegir).toBe("MODO");
    const { aplican, otros } = beneficiosDeLaCompra([modo], compra);
    expect(aplican).toEqual([]);
    expect(otros.map((o) => o.elegir)).toEqual(["MODO"]);
  });

  it("un borrador, uno pausado, uno vencido o uno de otro día no se ofrecen", () => {
    expect(
      evaluarConvenio({ ...base, status: "BORRADOR" }, compra).estado,
    ).toBe("NO_APLICA");
    expect(evaluarConvenio({ ...base, status: "PAUSADO" }, compra).estado).toBe(
      "NO_APLICA",
    );
    expect(evaluarConvenio({ ...base, confirmedAt: null }, compra).estado).toBe(
      "NO_APLICA",
    );
    expect(
      evaluarConvenio({ ...base, validTo: "2026-12-19" }, compra).motivo,
    ).toBe("Venció.");
    // El 20/12/2026 es domingo (0).
    expect(evaluarConvenio({ ...base, weekdays: [3] }, compra).estado).toBe(
      "NO_APLICA",
    );
    expect(evaluarConvenio({ ...base, weekdays: [0] }, compra).estado).toBe(
      "CONFIRMADO",
    );
  });

  it("límites de fecha en horario argentino", () => {
    // 31/12 a las 23:30 en Argentina ya es 1/1 en UTC: todavía vale.
    expect(fechaArgentina(new Date("2027-01-01T02:30:00Z")).fecha).toBe(
      "2026-12-31",
    );
    expect(
      evaluarConvenio(base, {
        ...compra,
        ahora: new Date("2027-01-01T02:30:00Z"),
      }).estado,
    ).toBe("CONFIRMADO");
    expect(
      evaluarConvenio(base, {
        ...compra,
        ahora: new Date("2027-01-01T03:30:00Z"),
      }).estado,
    ).toBe("NO_APLICA");
  });

  it("dos comercios con la misma tarjeta: sólo el que tiene convenio lo ofrece", () => {
    expect(beneficiosDeLaCompra([base], compra).aplican).toHaveLength(1);
    expect(beneficiosDeLaCompra([], compra).aplican).toHaveLength(0);
  });

  it("compra mínima, exclusiones y sucursal", () => {
    expect(
      evaluarConvenio({ ...base, minPurchaseMinor: 20_000_000n }, compra)
        .estado,
    ).toBe("NO_APLICA");
    expect(
      evaluarConvenio({ ...base, excludedCategoryIds: ["cat1"] }, compra)
        .motivo,
    ).toMatch(/no participan/);
    expect(
      evaluarConvenio({ ...base, branchIds: ["otra"] }, compra).estado,
    ).toBe("NO_APLICA");
  });

  it("acumula sólo si los dos son acumulables; si no, gana el de más prioridad", () => {
    const a = { ...base, id: "a", priority: 1 };
    const b = { ...base, id: "b", percentBps: 3000 };
    expect(
      beneficiosDeLaCompra([a, b], compra).aplican.map((x) => x.id),
    ).toEqual(["a"]);
    const juntos = beneficiosDeLaCompra(
      [
        { ...a, stackable: true },
        { ...b, stackable: true },
      ],
      compra,
    );
    expect(juntos.aplican.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("cuotas sin interés por convenio: se informan y no son un descuento", () => {
    const cuotas = {
      ...base,
      type: "CUOTAS_SIN_INTERES" as const,
      percentBps: null,
      capMinor: null,
      installments: 3,
    };
    const b = evaluarConvenio(cuotas, { ...compra, cuotas: 6 });
    expect(b.importeMinor).toBe(0n);
    expect(b.motivo).toBe("Elegí 3 cuotas para usarlo.");
  });

  it("lo que depende del banco (activar en la app) queda posible", () => {
    expect(
      evaluarConvenio(
        { ...base, activation: "Activalo en la app del banco." },
        compra,
      ).estado,
    ).toBe("POSIBLE");
  });

  it("compara emisores sin importar 'Banco' ni acentos", () => {
    expect(mismoEmisor("Banco Galicia", "galicia")).toBe(true);
    expect(mismoEmisor("Banco Nación", "Banco de la Nacion Argentina")).toBe(
      true,
    );
    expect(mismoEmisor("Banco Galicia", "Santander")).toBe(false);
  });

  it("valida lo que carga la gestión", () => {
    const datos = {
      entity: "Banco",
      type: "REINTEGRO",
      channel: "TARJETA",
      percentBps: 2000,
      installments: null,
      capMinor: null,
      minPurchaseMinor: null,
      validFrom: "2026-12-01",
      validTo: "2026-12-31",
      weekdays: [],
      cardType: null,
    };
    expect(problemaDelConvenio(datos)).toBeNull();
    expect(problemaDelConvenio({ ...datos, percentBps: null })).toMatch(
      /porcentaje/,
    );
    expect(problemaDelConvenio({ ...datos, validTo: "2026-11-30" })).toMatch(
      /posterior/,
    );
    expect(
      problemaDelConvenio({ ...datos, type: "CUOTAS_SIN_INTERES" }),
    ).toMatch(/cuotas/);
  });

  it("lee los productos que participaron del descuento", () => {
    expect(leerParticipantes({ participan: ["p1"] })).toEqual(["p1"]);
    expect(leerParticipantes(null)).toBeNull();
    expect(leerParticipantes({ participan: [1] })).toBeNull();
  });
});
