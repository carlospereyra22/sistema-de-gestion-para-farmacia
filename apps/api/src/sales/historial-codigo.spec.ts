import { SalesService } from "./sales.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit/audit.service";

// SISTEMA-180: con conexión la web ya no tiene el catálogo entero; el
// historial trae el nombre y el código principal de cada producto.
describe("historial de ventas con nombre y código del producto", () => {
  it("manda el código principal y nada en un concepto manual", async () => {
    const renglon = {
      unitPriceMinor: 1000n,
      discountMinor: 0n,
      offerDiscountMinor: 0n,
      pointsDiscountMinor: 0n,
      quantity: 1,
    };
    const prisma = {
      userOrganization: {
        findUnique: jest.fn().mockResolvedValue({
          active: true,
          roles: [
            { role: { permissions: [{ permission: { code: "SALE_READ" } }] } },
          ],
        }),
      },
      $transaction: jest.fn((pedidos: Promise<unknown>[]) =>
        Promise.all(pedidos),
      ),
      sale: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([
          {
            id: "venta",
            catalogOrderId: null,
            totalMinor: 2000n,
            pointsDiscountMinor: 0n,
            items: [
              { ...renglon, id: "r1", productId: "ibu" },
              { ...renglon, id: "r2", productId: null, description: "Envío" },
            ],
            payments: [],
            offers: [],
            fiscalDocuments: [
              { environment: "HOMOLOGATION", status: "AUTHORIZED", number: 7 },
            ],
            customerReturns: [],
            debitNotes: [],
            debitNoteOf: null,
          },
        ]),
      },
      product: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: "ibu", name: "Ibuprofeno 400", barcodes: [{ code: "779" }] },
          ]),
      },
      catalogOrder: { findMany: jest.fn().mockResolvedValue([]) },
      preventaOrder: { findMany: jest.fn().mockResolvedValue([]) },
      offlineOperation: { findMany: jest.fn().mockResolvedValue([]) },
      // Detalle del pago por Mercado Pago (SISTEMA-179): sin cobros.
      catalogPayment: { findMany: jest.fn().mockResolvedValue([]) },
      mercadoPagoCobro: { findMany: jest.fn().mockResolvedValue([]) },
      mercadoPagoConexion: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const service = new SalesService(
      prisma as unknown as PrismaService,
      {} as AuditService,
    );
    const { items } = await service.history("u", "o", "b", {}, 1, 20);
    expect(
      items[0]!.items.map(({ productName, productCode }) => ({
        productName,
        productCode,
      })),
    ).toEqual([
      { productName: "Ibuprofeno 400", productCode: "779" },
      { productName: null, productCode: null },
    ]);
    // La factura de prueba nunca se muestra como real (SISTEMA-207).
    expect(items[0]).toMatchObject({
      fiscalTrial: { number: 7 },
      fiscalDocuments: [],
    });
    // El principal primero.
    expect(prisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          barcodes: expect.objectContaining({
            orderBy: [{ primary: "desc" }, { code: "asc" }],
            take: 1,
          }),
        }),
      }),
    );
  });
});
