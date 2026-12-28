import { createHmac } from "node:crypto";
import {
  disponibleParaDevolver,
  esperaDeDevolucionMs,
  estadoDeOrden,
  firmaDeAvisoValida,
  importeDeMp,
  importeParaMp,
  itemsDeOrden,
  medioDePagoDeOrden,
  motivoDelImporte,
  pagadorDeOrden,
  rechazoEnPalabras,
  ordenarPendientes,
  textoDelPendiente,
  type PendienteDeCuenta,
} from "./reglas";
import { direccionParaMercadoPago } from "./ubicaciones";

describe("reglas de Mercado Pago", () => {
  it("pasa centavos a texto y vuelve sin perder nada", () => {
    expect(importeParaMp(15000n)).toBe("150.00");
    expect(importeParaMp(5n)).toBe("0.05");
    expect(importeParaMp(900719925474099301n)).toBe("9007199254740993.01");
    expect(() => importeParaMp(0n)).toThrow(RangeError);
    for (const minor of [1n, 99n, 100n, 123456789n])
      expect(importeDeMp(importeParaMp(minor))).toBe(minor);
  });

  it("avisa el mínimo del QR antes de pedirlo (SISTEMA-218)", () => {
    expect(motivoDelImporte(100n)).toBe(
      "Mercado Pago cobra con QR desde $15. Elegí otro medio de pago.",
    );
    expect(motivoDelImporte(1499n)).toContain("$15");
    expect(motivoDelImporte(1500n)).toBeUndefined();
  });

  it("un rechazo nunca llega en inglés a quien cobra (SISTEMA-218)", () => {
    const minimo = (importe: string) =>
      rechazoEnPalabras(
        `Invalid value for property: Amount must be greater than or equal to ${importe}`,
      );
    expect(minimo("15.00")).toBe(motivoDelImporte(1n));
    // Si Mercado Pago lo sube, vale el suyo.
    expect(minimo("20.50")).toContain("desde $20,50.");
    expect(rechazoEnPalabras("Properties not supported: foo")).toBe(
      "Mercado Pago no aceptó el pedido. Probá de nuevo en unos minutos.",
    );
  });

  it("no inventa un importe si el texto no es válido", () => {
    expect(importeDeMp("150")).toBe(15000n);
    expect(importeDeMp("150.5")).toBe(15050n);
    for (const malo of ["", undefined, null, "-1.00", "1,50", "1.234", "NaN"])
      expect(importeDeMp(malo)).toBeUndefined();
  });

  it.each([
    ["created", "PENDIENTE"],
    ["processed", "PAGADO"],
    ["refunded", "DEVUELTO"],
    ["canceled", "CANCELADO"],
    ["expired", "VENCIDO"],
    ["failed", "RECHAZADO"],
    ["algo_nuevo", "PENDIENTE"],
  ])("la orden %s deja el cobro %s", (status, estado) => {
    expect(estadoDeOrden({ id: "ORD", status })).toBe(estado);
  });

  it("acepta sólo avisos firmados con nuestro secreto", () => {
    const firmar = (id: string, secreto = "secreto") =>
      `ts=1700,v1=${createHmac("sha256", secreto).update(`id:${id};request-id:req;ts:1700;`).digest("hex")}`;
    const aviso = { requestId: "req", dataId: "ORD1A" };
    const valida = (firma?: string, datos = aviso, secreto = "secreto") =>
      firmaDeAvisoValida({ ...datos, firma }, secreto);
    expect(valida(firmar("ORD1A"))).toBe(true);
    expect(valida(firmar("ord1a"))).toBe(true);
    expect(valida(firmar("ORD1A", "otro"))).toBe(false);
    expect(valida(firmar("ORD1A"), { ...aviso, dataId: "ORD2" })).toBe(false);
    expect(valida(firmar("ORD1A"), { ...aviso, requestId: "x" })).toBe(false);
    expect(valida("ts=1700,v1=zz")).toBe(false);
    expect(valida(undefined)).toBe(false);
    expect(valida(firmar("ORD1A", ""), aviso, "")).toBe(false);
  });

  it("no deja devolver más de lo cobrado", () => {
    const dev = (amountMinor: bigint, estado: string) => ({
      amountMinor,
      estado,
    });
    expect(disponibleParaDevolver(100n, [])).toBe(100n);
    expect(
      disponibleParaDevolver(100n, [
        dev(30n, "HECHA"),
        dev(20n, "PENDIENTE"),
        dev(50n, "RECHAZADA"),
      ]),
    ).toBe(50n);
  });

  it("espacia los reintentos hasta una hora", () => {
    expect([1, 2, 3, 20].map((n) => esperaDeDevolucionMs(n) / 60_000)).toEqual([
      1, 2, 4, 60,
    ]);
  });
});

describe("qué impide cambiar la cuenta (SISTEMA-182)", () => {
  const item = (
    tipo: PendienteDeCuenta["tipo"],
    numero: number,
    orderId = `p${numero}`,
    hasta: string | null = null,
  ): PendienteDeCuenta => ({ tipo, orderId, numero, hasta });

  it("uno por pedido, lo que requiere revisión primero", () => {
    const lista = ordenarPendientes([
      item("PAGADO_SIN_ENTREGAR", 18),
      item("COBRO_EN_CURSO", 20),
      item("REVISAR", 25),
      // El mismo pedido con dos cobros: queda el más importante.
      item("PAGADO_SIN_ENTREGAR", 25),
    ]);
    expect(lista.map((p) => [p.numero, p.tipo])).toEqual([
      [25, "REVISAR"],
      [20, "COBRO_EN_CURSO"],
      [18, "PAGADO_SIN_ENTREGAR"],
    ]);
  });

  it("dice qué hacer y hasta cuándo, en hora de Argentina", () => {
    expect(
      textoDelPendiente(
        item("COBRO_EN_CURSO", 20, "p20", "2026-12-22T02:55:01.000Z"),
      ),
    ).toBe("000020: el cliente está pagando. Se cierra solo a las 23:55.");
    expect(textoDelPendiente(item("REVISAR", 25))).toMatch(
      /requiere revisión\. Resolvelo en Tienda online/,
    );
    expect(textoDelPendiente(item("PAGADO_SIN_ENTREGAR", 18))).toMatch(
      /Entregalo o cancelalo/,
    );
  });
});

describe("medio de pago de la orden con tarjeta (SISTEMA-182)", () => {
  const tarjeta = { token: "tok", metodo: "master", cuotas: 1 };

  it("con débito o prepaga no manda cuotas: Mercado Pago rechazaba la orden", () => {
    expect(medioDePagoDeOrden({ ...tarjeta, tipo: "debit_card" })).toEqual({
      id: "master",
      type: "debit_card",
      token: "tok",
    });
    expect(
      medioDePagoDeOrden({ ...tarjeta, tipo: "prepaid_card" }),
    ).not.toHaveProperty("installments");
  });

  it("con crédito manda las cuotas elegidas", () => {
    expect(
      medioDePagoDeOrden({ ...tarjeta, tipo: "credit_card", cuotas: 6 }),
    ).toMatchObject({ type: "credit_card", installments: 6 });
  });
});

describe("dirección de un punto para Mercado Pago (SISTEMA-218)", () => {
  const lugar = {
    provinciaId: "AR-N",
    localidades: ["Puerto Iguazú", "Iguazú"],
    calle: "Avenida Brasil",
    altura: "",
  };

  it("usa los nombres de la lista de Mercado Pago", () => {
    expect(direccionParaMercadoPago(lugar, ["Iguazú", "Posadas"])).toEqual({
      provincia: "Misiones",
      ciudad: "Iguazú",
      calle: "Avenida Brasil",
      numero: "",
    });
    expect(
      direccionParaMercadoPago(
        { ...lugar, provinciaId: "AR-C", localidades: ["Villa General Mitre"] },
        ["Villa Gral. Mitre"],
      ),
    ).toMatchObject({
      provincia: "Capital Federal",
      ciudad: "Villa Gral. Mitre",
    });
  });

  it("no inventa una ciudad que no está en la lista", () => {
    expect(direccionParaMercadoPago(lugar, ["Posadas"]).ciudad).toBeNull();
    expect(
      direccionParaMercadoPago({ ...lugar, provinciaId: "UY-MO" }, []),
    ).toMatchObject({ provincia: null, ciudad: null });
  });

  it("si rechazan la dirección, dice qué revisar", () => {
    expect(rechazoEnPalabras("location.street_number is invalid")).toContain(
      "no aceptó la dirección",
    );
  });
});

describe("pagador e ítems de la orden con tarjeta (SISTEMA-182)", () => {
  it("manda nombre y documento del formulario, limpios", () => {
    expect(
      pagadorDeOrden("ana@x.com", {
        nombre: "  Ana María   Pérez ",
        documento: { tipo: "dni", numero: "42.641.309" },
      }),
    ).toEqual({
      email: "ana@x.com",
      first_name: "Ana",
      last_name: "María Pérez",
      identification: { type: "DNI", number: "42641309" },
    });
    expect(pagadorDeOrden("ana@x.com")).toEqual({ email: "ana@x.com" });
  });

  it("los ítems van sólo si suman lo que se cobra", () => {
    const items = [
      { titulo: "Ibuprofeno", cantidad: 2, totalMinor: 30_000n },
      { titulo: "Alcohol", cantidad: 1, totalMinor: 10_001n },
    ];
    expect(itemsDeOrden(items, 40_001n)).toEqual([
      { title: "2 × Ibuprofeno", unit_price: "300.00", quantity: 1 },
      { title: "1 × Alcohol", unit_price: "100.01", quantity: 1 },
    ]);
    // Con puntos que descuentan, no cierran: no se mandan.
    expect(itemsDeOrden(items, 35_000n)).toBeUndefined();
    expect(itemsDeOrden([], 0n)).toBeUndefined();
  });
});
