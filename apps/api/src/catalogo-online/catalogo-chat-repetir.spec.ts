import type { PrismaService } from "../prisma/prisma.service";
import type { Atajo } from "./catalogo-chat-asistente";
import type { MedicineCatalogService } from "../catalog/medicine-catalog.service";
import type { MonografiasService } from "../catalog/monografias.service";
import { CatalogoChatAsistenteService } from "./catalogo-chat-asistente.service";
import type { CatalogoChatService } from "./catalogo-chat.service";
import type { CatalogoOnlineService } from "./catalogo-online.service";
import type { CatalogoPublicoService } from "./catalogo-publico.service";

/** "Mandame lo mismo que la semana pasada" (DRO-40). */
describe("repetir un pedido por el chat", () => {
  const ID = (n: number) =>
    `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const producto = (n: number, nombre: string, extra = {}) => ({
    id: ID(n),
    name: nombre,
    presentation: null,
    priceMinor: "100000",
    inStock: true,
    disponible: 50,
    ofertas: [],
    hasImage: false,
    imageVersion: null,
    ...extra,
  });
  const item = (n: number, nombre: string, cantidad: number) => ({
    productId: ID(n),
    productName: nombre,
    quantity: cantidad,
    unitPriceMinor: "100000",
    discountMinor: "0",
    totalMinor: "100000",
  });
  const pedido = (
    numero: number,
    estado: string,
    items: ReturnType<typeof item>[],
  ) => ({
    id: `p${numero}`,
    number: numero,
    status: estado,
    createdAt: "2026-12-01T13:00:00.000Z",
    deliveryDate: null,
    totalMinor: "100000",
    items,
  });

  function armar(pedidos: ReturnType<typeof pedido>[]) {
    const pedidosIds: string[][] = [];
    const publico = {
      pedidosDelUsuario: jest.fn(async () => pedidos),
      productosParaLaSesion: jest.fn(
        async (_c: unknown, _s: unknown, filtro: { ids: string[] }) => {
          pedidosIds.push(filtro.ids);
          // El 3 ya no está en el catálogo; el 2 no tiene stock.
          return {
            items: [
              producto(1, "Actron 600"),
              producto(2, "Tafirol", { inStock: false, disponible: 0 }),
            ].filter((p) => filtro.ids.includes(p.id)),
            total: 2,
          };
        },
      ),
    };
    const servicio = new CatalogoChatAsistenteService(
      {} as PrismaService,
      {} as CatalogoChatService,
      publico as unknown as CatalogoPublicoService,
      {} as CatalogoOnlineService,
      {} as MonografiasService,
      {} as MedicineCatalogService,
    );
    const repetir = (numero?: number) =>
      (
        servicio as unknown as {
          repetir: (
            numero: number | undefined,
            catalogo: unknown,
            sesion: unknown,
          ) => Promise<{ texto: string; resuelto: boolean; atajos: Atajo[] }>;
        }
      ).repetir(numero, {}, { portalUserId: "u1" });
    return { repetir, pedidosIds };
  }

  it("el último que no se canceló, con el stock de hoy", async () => {
    const { repetir, pedidosIds } = armar([
      pedido(43, "CANCELLED", [item(1, "Actron 600", 9)]),
      pedido(42, "DELIVERED", [
        item(1, "Actron 600", 2),
        item(1, "Actron 600", 1),
        item(2, "Tafirol", 5),
        item(3, "Sertal", 1),
      ]),
    ]);
    const hechos = await repetir();
    expect(pedidosIds).toEqual([[ID(1), ID(2), ID(3)]]);
    expect(hechos.texto).toMatch(
      /^Tu pedido N\.º 42 del .* tenía 3 productos\./,
    );
    expect(hechos.texto).toContain("• 3 × Actron 600");
    expect(hechos.texto).toContain(
      "Sin stock por ahora, no lo sumo:\n• Tafirol",
    );
    expect(hechos.texto).toContain("No encontré «Sertal»");
    expect(hechos.resuelto).toBe(true);
    expect(hechos.atajos).toEqual([
      expect.objectContaining({
        tipo: "agregar",
        renglones: [expect.objectContaining({ productId: ID(1), cantidad: 3 })],
      }),
    ]);
  });

  it("uno por su número, aunque esté cancelado", async () => {
    const { repetir } = armar([
      pedido(43, "CANCELLED", [item(1, "Actron 600", 9)]),
    ]);
    const hechos = await repetir(43);
    expect(hechos.texto).toContain("• 9 × Actron 600");
  });

  it("sin pedidos, o con un número que no es suyo", async () => {
    expect((await armar([]).repetir()).texto).toMatch(
      /^Todavía no tenés pedidos/,
    );
    const otro = await armar([pedido(42, "DELIVERED", [])]).repetir(7);
    expect(otro.texto).toMatch(/^No encontré el pedido N\.º 7/);
    expect(otro.atajos).toEqual([]);
  });
});
