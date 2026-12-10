import { createHmac } from "node:crypto";
import {
  disponibleParaDevolver,
  esperaDeDevolucionMs,
  estadoDeOrden,
  firmaDeAvisoValida,
  importeDeMp,
  importeParaMp,
} from "./reglas";

describe("reglas de Mercado Pago", () => {
  it("pasa centavos a texto y vuelve sin perder nada", () => {
    expect(importeParaMp(15000n)).toBe("150.00");
    expect(importeParaMp(5n)).toBe("0.05");
    expect(importeParaMp(900719925474099301n)).toBe("9007199254740993.01");
    expect(() => importeParaMp(0n)).toThrow(RangeError);
    for (const minor of [1n, 99n, 100n, 123456789n])
      expect(importeDeMp(importeParaMp(minor))).toBe(minor);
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
