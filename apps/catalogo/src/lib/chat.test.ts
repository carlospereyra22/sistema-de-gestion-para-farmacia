import { describe, expect, it } from "vitest";

import {
  alturaDelBoton,
  conLoDelChat,
  tocaAvisar,
  diaDelMensaje,
  enlaceDeWhatsapp,
  horaDelMensaje,
  rutaDelAtajo,
  unirMensajes,
  ultimoMomento,
  type Atajo,
  type MensajeChat,
} from "./chat";

const mensaje = (id: string, createdAt: string): MensajeChat => ({
  id,
  author: "CUSTOMER",
  authorName: "Compras",
  body: id,
  createdAt,
});

describe("chat del catálogo (DRO-39)", () => {
  it("cada atajo del asistente lleva a su lugar del catálogo", () => {
    const id = "8a1f0c1e-0000-4000-8000-000000000002";
    const ruta = (atajo: Atajo) => rutaDelAtajo("drogueria-sur", atajo, true);
    expect(
      ruta({
        tipo: "documento",
        saleId: id,
        documento: "factura",
        etiqueta: "Factura A 00003-00000012",
      }),
    ).toBe(`/drogueria-sur/cuenta/comprobante/${id}?doc=factura`);
    expect(ruta({ tipo: "busqueda", q: "ibuprofeno 400", etiqueta: "x" })).toBe(
      "/drogueria-sur?q=ibuprofeno+400",
    );
    expect(ruta({ tipo: "producto", productId: id, etiqueta: "x" })).toBe(
      `/drogueria-sur?ver=${id}`,
    );
    expect(ruta({ tipo: "ofertas", etiqueta: "x" })).toBe(
      "/drogueria-sur/ofertas",
    );
    expect(ruta({ tipo: "ofertas", q: "bagó", etiqueta: "x" })).toBe(
      "/drogueria-sur/ofertas?q=bag%C3%B3",
    );
    expect(ruta({ tipo: "pedido", orderId: id, etiqueta: "x" })).toBe(
      `/drogueria-sur/pedidos/${id}`,
    );
    expect(ruta({ tipo: "pedidos", etiqueta: "x" })).toBe(
      "/drogueria-sur/pedidos",
    );
    expect(ruta({ tipo: "cuenta", seccion: "todos", etiqueta: "x" })).toBe(
      "/drogueria-sur/cuenta?seccion=todos",
    );
    expect(ruta({ tipo: "cuenta", seccion: "cuenta", etiqueta: "x" })).toBe(
      "/drogueria-sur/cuenta",
    );
    expect(ruta({ tipo: "carrito", etiqueta: "x" })).toBe(
      "/drogueria-sur/carrito",
    );
  });

  it("une lo nuevo sin repetir y en orden", () => {
    const a = mensaje("a", "2026-12-07T12:00:00.000Z");
    const b = mensaje("b", "2026-12-07T12:01:00.000Z");
    const c = mensaje("c", "2026-12-07T12:02:00.000Z");
    expect(unirMensajes([a, b], [b, c]).map((m) => m.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(unirMensajes([c], [a]).map((m) => m.id)).toEqual(["a", "c"]);
    expect(ultimoMomento([a, c])).toBe(c.createdAt);
    expect(ultimoMomento([])).toBeUndefined();
  });

  it("muestra la hora y el día de Argentina", () => {
    // 15:05 UTC son las 12:05 en Argentina.
    expect(horaDelMensaje("2026-12-07T15:05:00.000Z")).toBe("12:05");
    const ahora = new Date("2026-12-07T15:00:00.000Z");
    expect(diaDelMensaje("2026-12-07T13:00:00.000Z", ahora)).toBe("Hoy");
    expect(diaDelMensaje("2026-12-06T20:00:00.000Z", ahora)).toBe("Ayer");
    // 02:00 UTC del 7 son las 23:00 del 6 en Argentina: ayer.
    expect(diaDelMensaje("2026-12-07T02:00:00.000Z", ahora)).toBe("Ayer");
    expect(diaDelMensaje("2026-12-01T15:00:00.000Z", ahora)).toMatch(/1/);
  });

  it("el link de WhatsApp sale sólo con un número con código de país", () => {
    expect(enlaceDeWhatsapp("+54 9 376 412-3456")).toBe(
      "https://wa.me/5493764123456",
    );
    expect(enlaceDeWhatsapp("376 412-3456")).toBeNull();
    expect(enlaceDeWhatsapp(null)).toBeNull();
  });

  it("sube el botón sobre la navegación y la tarjeta del carrito", () => {
    expect(alturaDelBoton(true, "NINGUNA")).toContain("bottom-[calc(4.75rem");
    expect(alturaDelBoton(true, "SIMPLE")).toContain("md:bottom-[4.75rem]");
    expect(alturaDelBoton(true, "SIMPLE")).toContain("2xl:bottom-[5.75rem]");
    expect(alturaDelBoton(true, "CON_MINIMO")).toContain("12rem");
    expect(alturaDelBoton(false, "NINGUNA")).toContain("bottom-[calc(1rem");
  });
});

describe("pedir por el chat (DRO-40)", () => {
  const actron = {
    productId: "8a1f0c1e-0000-4000-8000-000000000001",
    cantidad: 2,
    name: "Actron Mujer",
    presentation: "cáps. x 10",
    priceMinor: "309100",
    hasImage: true,
    imageVersion: "abc",
  };
  const alplax = {
    ...actron,
    productId: "8a1f0c1e-0000-4000-8000-000000000002",
    cantidad: 1,
    name: "Alplax 0,5",
    hasImage: false,
    imageVersion: null,
  };

  it("suma lo del botón a lo que ya tenía el carrito", () => {
    const yaTenia = conLoDelChat([], [{ ...actron, cantidad: 1 }]);
    expect(conLoDelChat(yaTenia, [actron, alplax])).toEqual([
      {
        productId: actron.productId,
        name: "Actron Mujer",
        presentation: "cáps. x 10",
        priceMinor: "309100",
        hasImage: true,
        imageVersion: "abc",
        quantity: 3,
      },
      {
        productId: alplax.productId,
        name: "Alplax 0,5",
        presentation: "cáps. x 10",
        priceMinor: "309100",
        hasImage: false,
        imageVersion: null,
        quantity: 1,
      },
    ]);
  });

  it("después de agregar, el botón lleva al carrito", () => {
    expect(
      rutaDelAtajo(
        "drogueria-sur",
        {
          tipo: "agregar",
          renglones: [actron],
          etiqueta: "Agregar al carrito",
        },
        true,
      ),
    ).toBe("/drogueria-sur/carrito");
  });

  it("la búsqueda va a /buscar si el inicio propio no tiene el catálogo", () => {
    expect(
      rutaDelAtajo(
        "farmacia-lider",
        { tipo: "busqueda", q: "ibuprofeno", etiqueta: "x" },
        false,
      ),
    ).toBe("/farmacia-lider/buscar?q=ibuprofeno");
  });
});

describe("está escribiendo (DRO-40)", () => {
  it("avisa con texto y cada 3 segundos como mucho", () => {
    expect(tocaAvisar("hola", 0, 10_000)).toBe(true);
    expect(tocaAvisar("hola", 9_000, 10_000)).toBe(false);
    expect(tocaAvisar("   ", 0, 10_000)).toBe(false);
  });
});
