import type { NextFunction, Request, Response } from "express";

import {
  conAvisoDePeso,
  RUTA_ARCHIVOS_CHAT,
  RUTA_COMPROBANTES_PEDIDO,
  RUTA_CONSTANCIA_ARCA,
  RUTA_CAMBIOS_DE_PRECIOS,
  RUTA_DE_LA_GESTION,
  RUTA_FOTOS_PRODUCTO,
  RUTA_STICKERS,
} from "./rutas-con-cuerpo-grande";

const ID = "0b5c3a8e-6a4f-4f1e-9a0e-2a7b9c1d2e3f";

describe("rutas del chat con cuerpo grande (DRO-39)", () => {
  it("sólo las de subir stickers y archivos", () => {
    expect(
      RUTA_STICKERS.test(`/api/v1/organizations/${ID}/mensajes/stickers`),
    ).toBe(true);
    expect(
      RUTA_STICKERS.test(`/api/v1/organizations/${ID}/mensajes/${ID}`),
    ).toBe(false);
    expect(
      RUTA_ARCHIVOS_CHAT.test("/api/v1/catalogo/drogueria-sur/chat/archivos"),
    ).toBe(true);
    expect(
      RUTA_ARCHIVOS_CHAT.test(
        `/api/v1/organizations/${ID}/mensajes/${ID}/archivos`,
      ),
    ).toBe(true);
    expect(RUTA_ARCHIVOS_CHAT.test("/api/v1/catalogo/drogueria-sur/chat")).toBe(
      false,
    );
    expect(
      RUTA_ARCHIVOS_CHAT.test(`/api/v1/organizations/${ID}/ventas/archivos`),
    ).toBe(false);
  });

  it("si se pasa del tope contesta 413 en castellano; si no, sigue", () => {
    const pesado = conAvisoDePeso(
      (_req, _res, next) => next({ type: "entity.too.large" }),
      "Muy pesado.",
    );
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const next = jest.fn();
    pesado(
      {} as Request,
      { status } as unknown as Response,
      next as NextFunction,
    );
    expect(status).toHaveBeenCalledWith(413);
    expect(json).toHaveBeenCalledWith({
      code: "Payload Too Large",
      message: "Muy pesado.",
    });
    expect(next).not.toHaveBeenCalled();

    const liviano = conAvisoDePeso((_req, _res, siga) => siga(), "x");
    liviano({} as Request, {} as Response, next as NextFunction);
    expect(next).toHaveBeenCalledWith(undefined);
  });
});

describe("lo que manda la gestión acepta 1 MB (SISTEMA-216)", () => {
  it("cualquier pedido de una empresa; lo público sigue en 100 KB", () => {
    for (const ruta of ["branches/x/purchases", "catalogo-online/productos"])
      expect(
        RUTA_DE_LA_GESTION.test(`/api/v1/organizations/${ID}/${ruta}`),
      ).toBe(true);
    for (const ruta of ["auth/login", "catalogo/juncos/pedidos"])
      expect(RUTA_DE_LA_GESTION.test(`/api/v1/${ruta}`)).toBe(false);
  });
});

describe("ajuste masivo de precios con muchos productos (SISTEMA-175)", () => {
  it("guardar, vista previa y la cola sin conexión aceptan 1 MB", () => {
    for (const ruta of [
      `/api/v1/organizations/${ID}/catalog/price-lists/${ID}/changes`,
      `/api/v1/organizations/${ID}/catalog/price-lists/${ID}/preview`,
      `/api/v1/organizations/${ID}/catalog/price-lists/${ID}/ajuste`,
      `/api/v1/organizations/${ID}/catalog/price-lists/${ID}/ajuste/vista-previa`,
      `/api/v1/organizations/${ID}/branches/${ID}/catalog/offline`,
      `/api/v1/organizations/${ID}/branches/${ID}/catalog/offline/firmada`,
    ])
      expect(RUTA_CAMBIOS_DE_PRECIOS.test(ruta)).toBe(true);
    expect(
      RUTA_CAMBIOS_DE_PRECIOS.test(
        `/api/v1/organizations/${ID}/catalog/price-lists`,
      ),
    ).toBe(false);
    expect(
      RUTA_CAMBIOS_DE_PRECIOS.test(
        `/api/v1/organizations/${ID}/sales/${ID}/changes`,
      ),
    ).toBe(false);
  });
});

describe("comprobantes de transferencia (SISTEMA-179)", () => {
  it("sólo la ruta de subir el comprobante de un pedido", () => {
    expect(
      RUTA_COMPROBANTES_PEDIDO.test(
        `/api/v1/catalogo/juncos-prueba/pedidos/${ID}/comprobantes`,
      ),
    ).toBe(true);
    expect(
      RUTA_COMPROBANTES_PEDIDO.test(
        `/api/v1/catalogo/juncos-prueba/pedidos/${ID}/comprobantes/${ID}`,
      ),
    ).toBe(false);
    expect(
      RUTA_COMPROBANTES_PEDIDO.test(`/api/v1/catalogo/juncos-prueba/pedidos`),
    ).toBe(false);
  });
});

describe("constancia de la autorización en ARCA (SISTEMA-207)", () => {
  it("sólo la ruta de subirla, no la de verla", () => {
    const base = `/api/v1/organizations/${ID}/vinculo-arca`;
    expect(RUTA_CONSTANCIA_ARCA.test(`${base}/constancias`)).toBe(true);
    for (const ruta of [base, `${base}/constancias/${ID}`, `${base}/aviso`])
      expect(RUTA_CONSTANCIA_ARCA.test(ruta)).toBe(false);
  });
});

describe("fotos de un producto (SISTEMA-184)", () => {
  it("las fotos y el alta o edición de talles aceptan 1 MB; el resto no", () => {
    const base = `/api/v1/organizations/${ID}/catalog`;
    for (const ruta of [
      `${base}/products/${ID}/fotos`,
      `${base}/modelos`,
      `${base}/modelos/${ID}`,
    ])
      expect(RUTA_FOTOS_PRODUCTO.test(ruta)).toBe(true);
    for (const ruta of [`${base}/products/${ID}`, `${base}/modelos/codigos`])
      expect(RUTA_FOTOS_PRODUCTO.test(ruta)).toBe(false);
  });
});
