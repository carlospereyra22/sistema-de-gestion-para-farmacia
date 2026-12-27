import { afterEach, describe, expect, it, vi } from "vitest";
import { VentaYaRegistradaError, createSale } from "./api";

// Una venta repetida con otros productos o pagos (SISTEMA-207): la caja tiene
// que enterarse de que la primera ya entró.
describe("la clave del carrito ya es de otra venta", () => {
  afterEach(() => vi.unstubAllGlobals());

  const responder = (cuerpo: object) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(cuerpo, { status: 409 })),
    );
  const vender = () =>
    createSale("token", "empresa", "sucursal", { items: [], payments: [] });

  it("la distingue de otros conflictos y conserva el aviso", async () => {
    responder({
      code: "VENTA_CON_OTROS_DATOS",
      message: "Esta venta ya quedó registrada con otros productos o pagos.",
    });
    const causa = await vender().catch((error: unknown) => error);
    expect(causa).toBeInstanceOf(VentaYaRegistradaError);
    expect((causa as Error).message).toContain("ya quedó registrada");
  });

  it("otro conflicto no renueva la clave", async () => {
    responder({ message: "No hay stock suficiente." });
    const causa = await vender().catch((error: unknown) => error);
    expect(causa).not.toBeInstanceOf(VentaYaRegistradaError);
    expect((causa as Error).message).toContain("No hay stock");
  });
});
