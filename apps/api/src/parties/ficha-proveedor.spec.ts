import { productosDelProveedor } from "./ficha-proveedor";

const hoy = new Date("2026-12-17T15:00:00Z");
const renglon = (
  productId: string,
  fecha: string,
  quantity: number,
  costo: bigint,
) => ({
  productId,
  productName: productId.toUpperCase(),
  receivedAt: new Date(`${fecha}T15:00:00Z`),
  quantity,
  unitCostMinor: costo,
});

describe("ficha del proveedor (SISTEMA-163)", () => {
  it("lo que más le compro, con el último costo y cuánto subió en el año", () => {
    const productos = productosDelProveedor(
      [
        // Viejo: no cuenta para el cambio del año.
        renglon("actron", "2025-01-10", 10, 20000n),
        renglon("actron", "2026-02-01", 10, 30000n),
        renglon("actron", "2026-11-01", 5, 33000n),
        renglon("ibu", "2026-06-01", 4, 1000n),
      ],
      hoy,
    );
    expect(productos.map((p) => p.productId)).toEqual(["actron", "ibu"]);
    expect(productos[0]).toMatchObject({
      productName: "ACTRON",
      unidades: 25,
      totalMinor: "665000",
      ultimoCostoMinor: "33000",
      ultimaCompra: "2026-11-01",
      cambioCostoPorcentaje: 10,
    });
    // Comprado una sola vez en el año: sin cambio para mostrar.
    expect(productos[1]!.cambioCostoPorcentaje).toBeNull();
  });
});
