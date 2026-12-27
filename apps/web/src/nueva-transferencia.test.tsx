import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { BranchListItem, CatalogProduct, StockLot } from "./lib/api";
import { TOKEN_SIN_CONEXION } from "./lib/cache-local";
import { NuevaTransferencia } from "./nueva-transferencia";

const producto = (id: string, name: string) =>
  ({
    id,
    name,
    active: true,
    saleUnit: "UNIT",
    barcodes: [{ code: `779000000000${id}` }],
  }) as unknown as CatalogProduct;
const lote = (id: string, productId: string, quantity: number) =>
  ({
    id,
    productId,
    productName: productId,
    number: `L-${id}`,
    quantity,
    expiresAt: "2028-08-01T00:00:00.000Z",
    expiryStatus: "OK",
    unitCostMinor: "100",
  }) as unknown as StockLot;

type Opciones = Partial<ComponentProps<typeof NuevaTransferencia>>;
const ventana = (opciones: Opciones = {}) =>
  renderToStaticMarkup(
    <NuevaTransferencia
      sucursal={{
        token: TOKEN_SIN_CONEXION,
        organizationId: "empresa",
        branchId: "central",
      }}
      branches={
        [
          { id: "central", name: "Casa Central", active: true },
          { id: "sur", name: "Sucursal Sur", active: true },
        ] as BranchListItem[]
      }
      deOtrasEmpresas={{
        empresas: [],
        fallo: false,
        reintentar: () => undefined,
      }}
      products={[
        producto("1", "Actrón 400"),
        producto("2", "Bayaspirina"),
        producto("3", "Sin nada en stock"),
      ]}
      stock={[lote("a", "1", 6), lote("b", "1", 4), lote("c", "2", 9)]}
      alcance={undefined}
      renglones={[]}
      onRenglones={() => undefined}
      onPreparada={async () => undefined}
      onCerrar={() => undefined}
      {...opciones}
    />,
  );

describe("NuevaTransferencia", () => {
  it("ofrece «Cargar» en cada producto con stock y dice cuánto hay", () => {
    const html = ventana();
    expect(html).toContain('aria-label="Cargar Actrón 400"');
    expect(html).toContain('aria-label="Cargar Bayaspirina"');
    // Los dos lotes juntos.
    expect(html).toContain("10 en stock");
    expect(html).not.toContain("Sin nada en stock");
    expect(html).toContain("Todavía no cargaste nada");
    expect(html).not.toContain("Descartar");
  });

  it("el cargado queda marcado y a la derecha va con su lote y su cantidad", () => {
    const html = ventana({
      renglones: [
        {
          productId: "1",
          nombre: "Actrón 400",
          detalle: "Sin laboratorio · Unidad",
          lotId: "a",
          lote: "Lote L-a",
          cantidad: "2",
        },
      ],
    });
    expect(html).toContain("Actrón 400 ya está cargado");
    expect(html).not.toContain('aria-label="Cargar Actrón 400"');
    expect(html).toContain('aria-label="Cantidad a enviar de Actrón 400');
    expect(html).toContain("Te quedan 4 de 6 en este lote");
    expect(html).toContain("Sumar otro lote");
    expect(html).toContain("1 producto · 2 unidades");
  });

  it("marca el que lleva más de lo que hay en su lote", () => {
    const html = ventana({
      renglones: [
        {
          productId: "2",
          nombre: "Bayaspirina",
          detalle: "",
          lotId: "c",
          lote: "Lote L-c",
          cantidad: "99",
        },
      ],
    });
    expect(html).toContain("Hay 9 en este lote.");
    expect(html).toContain('aria-invalid="true"');
  });
});
