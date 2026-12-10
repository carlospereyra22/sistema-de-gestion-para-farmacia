import { describe, expect, it } from "vitest";

import type { ProductoPreventa } from "./preventa-api";

import {
  CHARLA_VENCE_MS,
  charlaVencida,
  MENSAJES_EN_PANTALLA,
  sumarALaCharla,
  sumarAlCarrito,
  avisosDelPedido,
  facturacionDelCliente,
  charlaParaEnviar,
  importeInicial,
  lineasDeLaCompra,
  lotesDeLaCompra,
  pedidoCompleto,
  problemaDelPago,
  renglonesDelPedido,
  tituloDelBorrador,
  TURNOS_DE_CHARLA,
  type MensajeDelPanel,
} from "./asistente-gestion";

describe("asistente de la gestión (DRO-46)", () => {
  it("manda los últimos turnos sin los errores", () => {
    const mensajes: MensajeDelPanel[] = Array.from({ length: 12 }, (_, i) => ({
      id: String(i),
      quien: i % 2 ? "asistente" : "usuario",
      texto: `mensaje ${i}`,
      ...(i === 11 ? { error: true } : {}),
    }));
    const charla = charlaParaEnviar(mensajes);
    expect(charla).toHaveLength(TURNOS_DE_CHARLA);
    expect(charla.at(-1)).toEqual({ quien: "usuario", texto: "mensaje 10" });
  });

  it("la charla no crece sin fin y vence después de unas horas", () => {
    const muchos: MensajeDelPanel[] = Array.from({ length: 70 }, (_, i) => ({
      id: String(i),
      quien: "usuario",
      texto: String(i),
    }));
    const charla = sumarALaCharla(muchos, {
      id: "x",
      quien: "asistente",
      texto: "último",
    });
    expect(charla).toHaveLength(MENSAJES_EN_PANTALLA);
    expect(charla.at(-1)?.texto).toBe("último");
    const ahora = Date.now();
    expect(charlaVencida(null, ahora)).toBe(false);
    expect(charlaVencida(ahora - 60_000, ahora)).toBe(false);
    expect(charlaVencida(ahora - CHARLA_VENCE_MS - 1, ahora)).toBe(true);
  });

  it("el importe del borrador va al campo con puntos y coma", () => {
    expect(importeInicial("1250050")).toBe("12.500,50");
    expect(importeInicial(null)).toBe("");
  });

  it("junta los renglones del mismo producto y deja afuera los sin elegir", () => {
    expect(
      renglonesDelPedido([
        { productId: "a", cantidad: 2 },
        { productId: null, cantidad: 1 },
        { productId: "a", cantidad: 3 },
        { productId: "b", cantidad: 0 },
      ]),
    ).toEqual([{ productId: "a", quantity: 5 }]);
  });

  it("suma al carrito de Nuevo pedido sin pisar lo que ya tenía", () => {
    const producto = (id: string) => ({ id, name: id }) as ProductoPreventa;
    const carrito = sumarAlCarrito(
      {
        renglones: [{ productId: "a", quantity: 2 }],
        notas: "urgente",
        productos: { a: producto("a") },
        actualizado: 1,
      },
      [
        { productId: "a", quantity: 3 },
        { productId: "b", quantity: 10 },
      ],
      [producto("b")],
      99,
    );
    expect(carrito.renglones).toEqual([
      { productId: "a", quantity: 5 },
      { productId: "b", quantity: 10 },
    ]);
    expect(Object.keys(carrito.productos)).toEqual(["a", "b"]);
    expect(carrito.notas).toBe("urgente");
    expect(carrito.actualizado).toBe(99);
  });

  it("avisa en Nuevo pedido lo que tiene varias presentaciones o no está", () => {
    const opcion = (n: number) => ({
      id: `p${n}`,
      nombre: `Actron ${n}`,
      detalle: null,
    });
    expect(
      avisosDelPedido({
        renglones: [
          {
            busqueda: "ibuprofeno 400",
            cantidad: 5,
            productId: "x",
            opciones: [],
          },
          {
            busqueda: "actron",
            cantidad: 10,
            productId: null,
            opciones: [1, 2, 3, 4, 5].map(opcion),
          },
        ],
        noEncontrados: ["aspirineta"],
        sinStock: ["AGIOLAX env.x 100 g"],
      }),
    ).toEqual([
      "«actron» (10 u.): hay 5 presentaciones (Actron 1, Actron 2, Actron 3 y 2 más). Buscalo y elegí el que va.",
      "«AGIOLAX env.x 100 g»: sin stock, no lo cargué.",
      "«aspirineta»: no lo encontré en el catálogo. Buscalo con otro nombre.",
    ]);
  });

  it("el cliente nuevo manda sólo los datos de facturación que dio", () => {
    expect(
      facturacionDelCliente({
        tipo: "crear_cliente",
        nombre: "Farmacia Nueva",
        documento: "30712345678",
        razonSocial: null,
        condicionIva: "Monotributo",
        direccion: null,
        ciudad: "Corrientes",
        provincia: null,
        email: null,
        telefono: "3794 123456",
        parecidos: [],
      }),
    ).toEqual({
      billingTaxId: "30712345678",
      billingVatCondition: "Monotributo",
      billingCity: "Corrientes",
      billingPhone: "3794 123456",
    });
  });

  it("el pedido se guarda sólo con todo elegido", () => {
    expect(pedidoCompleto([{ productId: "a", cantidad: 1 }])).toBe(true);
    expect(
      pedidoCompleto([
        { productId: "a", cantidad: 1 },
        { productId: null, cantidad: 1 },
      ]),
    ).toBe(false);
    expect(pedidoCompleto([])).toBe(false);
  });

  it("el pago necesita factura, importe y no pasarse del saldo", () => {
    expect(problemaDelPago(1000, undefined)).toMatch(/factura/);
    expect(problemaDelPago(null, "5000")).toMatch(/importe/);
    expect(problemaDelPago(6000, "5000")).toMatch(/\$ 50,00/);
    expect(problemaDelPago(5000, "5000")).toBeNull();
  });

  it("títulos de los borradores", () => {
    expect(
      tituloDelBorrador({
        tipo: "cambiar_oferta",
        offerId: "1",
        offerName: "2x1 Bagó",
        estado: "PUBLISHED",
        accion: "pausar",
      }),
    ).toBe("Pausar «2x1 Bagó»");
    expect(
      tituloDelBorrador({
        tipo: "cobrar_cliente",
        customerId: "1",
        customerName: "Juan Pérez",
        saldoMinor: null,
        amountMinor: null,
        method: "CASH",
        cajas: [],
        requiereCaja: false,
      }),
    ).toBe("Cobro a Juan Pérez");
  });
});

describe("compra en TXT o CSV desde el asistente", () => {
  it("los renglones de Nueva compra, con el costo en pesos", () => {
    expect(
      lineasDeLaCompra([
        { productId: "p1", cantidad: 12, costoMinor: "150000" },
        { productId: "p2", cantidad: 8, costoMinor: null },
      ]),
    ).toEqual([
      { productId: "p1", quantity: "12", cost: "1500.00" },
      { productId: "p2", quantity: "8", cost: "" },
    ]);
  });
});

describe("lotes del archivo para recibir la compra", () => {
  it("por producto, sólo los que traen lote o vencimiento", () => {
    const lotes = lotesDeLaCompra([
      {
        productId: "p1",
        cantidad: 12,
        costoMinor: null,
        lote: "AM555",
        vence: "2027-11-30",
      },
      { productId: "p2", cantidad: 8, costoMinor: null },
    ]);
    expect(lotes.get("p1")).toEqual([
      { lotNumber: "AM555", expiresAt: "2027-11-30", quantity: 12 },
    ]);
    expect(lotes.has("p2")).toBe(false);
  });
});
