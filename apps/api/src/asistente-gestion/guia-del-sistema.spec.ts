import { GUIA_DEL_SISTEMA, seccionesParaLaPregunta } from "./guia-del-sistema";

describe("guía del sistema de farmacia para el asistente (SISTEMA-135)", () => {
  it.each([
    ["¿cómo cargo una compra?", "Compras"],
    ["¿cómo abro la caja?", "Caja"],
    ["¿cómo cobro una venta?", "Ventas"],
    ["¿cómo hago una nota de crédito?", "Ventas"],
    ["¿cómo registro un cobro de la cuenta corriente?", "Cuentas corrientes"],
    ["¿cómo pago una factura de un proveedor?", "Cuentas por pagar"],
    ["¿cómo creo una oferta?", "Ofertas"],
    ["¿cómo cambio los permisos de un usuario?", "Administración"],
    ["¿cómo creo un cliente nuevo?", "Clientes"],
    ["¿cómo hago un ajuste de stock?", "Inventario"],
    ["¿por qué no puedo cambiar el pvp?", "Productos"],
    [
      "¿cómo cambio muchos precios de una lista de precios?",
      "Listas de precios",
    ],
  ])("%s → %s", (pregunta, pantalla) => {
    expect(seccionesParaLaPregunta(pregunta)[0]?.pantalla).toBe(pantalla);
  });

  it("si no tiene nada que ver, ninguna", () => {
    expect(seccionesParaLaPregunta("¿va a llover mañana?")).toEqual([]);
  });

  it("sin el módulo, la sección no se usa", () => {
    const sinPreventa = { catalogo: true, preventa: false, puntos: false };
    expect(
      seccionesParaLaPregunta(
        "¿cómo hago un pedido de preventa?",
        2,
        sinPreventa,
      ).map((s) => s.pantalla),
    ).not.toContain("Preventa");
    expect(
      seccionesParaLaPregunta("¿cómo hago un pedido de preventa?")[0]?.pantalla,
    ).toBe("Preventa");
  });
});

describe("la guía nombra los botones como se ven", () => {
  const de = (pantalla: string) =>
    GUIA_DEL_SISTEMA.find((s) => s.pantalla === pantalla)!.texto;

  it("cada pantalla con botones los nombra entre «»", () => {
    for (const seccion of GUIA_DEL_SISTEMA.filter(
      (s) => s.pantalla !== "Reportes",
    ))
      expect(seccion.texto).toMatch(/«[^»]+»/);
  });

  it("el alta de clientes es «Nuevo cliente» con los campos de la ficha", () => {
    const clientes = de("Clientes");
    expect(clientes).toContain("«Nuevo cliente»");
    expect(clientes).toContain("«Domicilio de facturación»");
    expect(clientes).toContain("«Guardar cliente»");
    expect(clientes).not.toMatch(/bot[oó]n de alta/i);
  });

  it("el PVP del padrón es el precio de venta y se actualiza solo", () => {
    const productos = de("Productos");
    expect(productos).toContain("PVP");
    expect(productos).toContain("9 y a las 17");
    expect(productos).toContain("«Volver al automático»");
  });

  it("farmacia no tiene remitos ni cotizaciones", () => {
    for (const seccion of GUIA_DEL_SISTEMA)
      expect(seccion.texto).not.toMatch(/\bremitos?\b(?! \/)|cotizaci/i);
  });
});

describe("la guía contesta lo que la IA no clasificó (SISTEMA-146)", () => {
  it("«necesito cargar un proveedor nuevo me enseñas?» va a Proveedores", () => {
    expect(
      seccionesParaLaPregunta(
        "necesito cargar un proveedor nuevo me enseñas?",
      )[0]?.pantalla,
    ).toBe("Proveedores");
  });
});
