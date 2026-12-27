import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import type { FacturaDelPedido } from "@gestion/contracts";
import type { PaymentMethod, Prisma } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { CatalogoOnlineService } from "../src/catalogo-online/catalogo-online.service";
import { PreventaPedidosService } from "../src/preventa/preventa-pedidos.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { dentroDeLaTransaccion } from "./support/arca-simulada";
import {
  farmaciaQueFactura,
  type FarmaciaQueFactura,
} from "./support/farmacia-que-factura";

const CUIT = "20111111112";
const CUIT_CLIENTE = "30222222229";
const TOTAL = 12_100n;

// SISTEMA-207: al entregar un pedido se elige factura o comprobante interno.
describe("factura al entregar un pedido (base local con rollback)", () => {
  let app: TestingModule;
  let prisma: PrismaService;
  const emision = process.env.FISCAL_PRODUCTION_ISSUANCE;
  beforeAll(async () => {
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1", "::1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Sólo base local de desarrollo");
    prisma = app.get(PrismaService);
    await prisma.$connect();
    process.env.FISCAL_PRODUCTION_ISSUANCE = "enabled";
  });
  afterAll(async () => {
    await app?.close();
    if (emision === undefined) delete process.env.FISCAL_PRODUCTION_ISSUANCE;
    else process.env.FISCAL_PRODUCTION_ISSUANCE = emision;
  });

  /** Una inscripta con un cliente inscripto; todo se deshace al terminar. */
  const caso =
    (
      cuerpo: (
        f: FarmaciaQueFactura,
        tx: Prisma.TransactionClient,
        customerId: string,
      ) => Promise<void>,
    ) =>
    async () => {
      const deshacer = new Error("ROLLBACK_FACTURA_DEL_PEDIDO");
      await expect(
        prisma.$transaction(
          async (tx) => {
            const f = await farmaciaQueFactura(tx, {
              cuit: CUIT,
              punto: 99980,
              condicionIva: "REGISTERED",
            });
            await tx.organization.update({
              where: { id: f.org.id },
              data: { catalogEnabled: true, preventaEnabled: true },
            });
            const { id } = await tx.customer.create({
              data: {
                organizationId: f.org.id,
                name: "Comercio de prueba",
                billingName: "Comercio de prueba SRL",
                billingVatCondition: "Responsable inscripto",
                billingTaxId: CUIT_CLIENTE,
                creditEnabled: true,
                creditLimitMinor: 1_000_000n,
              },
            });
            await cuerpo(f, tx, id);
            throw deshacer;
          },
          { timeout: 60_000 },
        ),
      ).rejects.toBe(deshacer);
    };

  const renglon = async (f: FarmaciaQueFactura) => {
    const { product } = await f.producto({ name: "Crema de manos" }, TOTAL);
    return {
      productId: product.id,
      productName: product.name,
      quantity: 1,
      unitPriceMinor: TOTAL,
      totalMinor: TOTAL,
    };
  };
  const listaDe = async (f: FarmaciaQueFactura, tx: Prisma.TransactionClient) =>
    (
      await tx.priceList.findFirstOrThrow({
        where: { organizationId: f.org.id },
      })
    ).id;
  const comunes = async (
    f: FarmaciaQueFactura,
    tx: Prisma.TransactionClient,
    customerId: string,
  ) => ({
    organizationId: f.org.id,
    branchId: f.branch.id,
    number: 1,
    customerId,
    priceListId: await listaDe(f, tx),
    totalMinor: TOTAL,
    requestId: randomUUID(),
    requestHash: "0".repeat(64),
  });

  const delCatalogo = async (
    f: FarmaciaQueFactura,
    tx: Prisma.TransactionClient,
    customerId: string,
    paymentMethod: PaymentMethod | null = "CASH",
  ) => {
    const cuenta = await tx.catalogPortalUser.create({
      data: {
        organizationId: f.org.id,
        customerId,
        name: "Comprador",
        email: `${randomUUID()}@example.invalid`,
      },
    });
    const pedido = await tx.catalogOrder.create({
      data: {
        ...(await comunes(f, tx, customerId)),
        portalUserId: cuenta.id,
        status: "CONFIRMED",
        delivery: "PICKUP",
        paymentMethod,
        items: { create: await renglon(f) },
      },
    });
    const catalogo = new CatalogoOnlineService(
      dentroDeLaTransaccion(tx),
      f.sales,
    );
    return {
      pedido,
      facturacion: () =>
        catalogo.facturacionDelPedido(f.user.id, f.org.id, pedido.id),
      entregar: (factura?: FacturaDelPedido, cashRegisterId?: string) =>
        catalogo.decidir(f.user.id, f.org.id, pedido.id, "entregar", {
          expectedStatus: "CONFIRMED",
          factura,
          cashRegisterId,
        }),
    };
  };

  const dePreventa = async (
    f: FarmaciaQueFactura,
    tx: Prisma.TransactionClient,
    customerId: string,
    deliveryEffect: "SALE" | "STOCK" = "SALE",
  ) => {
    // Quien reparte no maneja Ventas: sólo entrega pedidos.
    const repartidor = await f.usuario(["PREVENTA_DELIVER"]);
    await tx.preventaSettings.create({
      data: {
        organizationId: f.org.id,
        branchId: f.branch.id,
        deliveryEffect,
      },
    });
    const pedido = await tx.preventaOrder.create({
      data: {
        ...(await comunes(f, tx, customerId)),
        sellerId: f.user.id,
        delivererId: repartidor.id,
        status: "IN_DELIVERY",
        items: {
          create: { ...(await renglon(f)), listUnitPriceMinor: TOTAL },
        },
      },
    });
    const preventa = new PreventaPedidosService(
      dentroDeLaTransaccion(tx),
      f.sales,
    );
    return {
      pedido,
      facturacion: () =>
        preventa.facturacion(repartidor.id, f.org.id, pedido.id),
      entregar: (collectedMinor: bigint, factura?: FacturaDelPedido) =>
        preventa.entregar(repartidor.id, f.org.id, pedido.id, {
          expectedStatus: "IN_DELIVERY",
          requestId: randomUUID(),
          collectedMinor: collectedMinor.toString(),
          factura,
        }),
    };
  };

  const aSuNombre = (voucherType: number): FacturaDelPedido => ({
    environment: "PRODUCTION",
    options: { recipient: "CUSTOMER", voucherType },
  });
  const ventaDe = (tx: Prisma.TransactionClient, pedidoId: string) =>
    tx.sale.findFirstOrThrow({ where: { clientOperationId: pedidoId } });

  it(
    "el pedido del catálogo sale con Factura A a nombre del cliente",
    caso(async (f, tx, customerId) => {
      const { pedido, facturacion, entregar } = await delCatalogo(
        f,
        tx,
        customerId,
      );
      expect(await facturacion()).toMatchObject({
        capabilities: {
          environment: "PRODUCTION",
          emisor: { condicionIva: "REGISTERED" },
          point: 99980,
        },
        cliente: {
          billingName: "Comercio de prueba SRL",
          billingTaxId: CUIT_CLIENTE,
        },
        // Hay una caja abierta: la factura sale en el momento.
        esperaCaja: false,
      });
      await entregar(aSuNombre(1));
      const venta = await ventaDe(tx, pedido.id);
      expect(venta.documentType).toBe("INVOICE");
      expect(await f.factura(venta.id)).toMatchObject({
        status: "AUTHORIZED",
        voucherType: 1,
        docNumber: CUIT_CLIENTE,
        netMinor: 10_000n,
        vatMinor: 2_100n,
      });
    }),
    70_000,
  );

  it(
    "sin elegir factura sigue saliendo con comprobante interno",
    caso(async (f, tx, customerId) => {
      const { pedido, entregar } = await delCatalogo(f, tx, customerId);
      await entregar();
      expect((await ventaDe(tx, pedido.id)).documentType).toBe("INTERNAL");
      expect(f.envios()).toBe(0);
    }),
    70_000,
  );

  it(
    "con varias cajas de la misma persona, el pedido entra a la que eligió el equipo",
    caso(async (f, tx, customerId) => {
      // Se abrió después: sin saber qué eligió el equipo, iba siempre a ésta.
      const caja = await tx.cashRegister.create({
        data: { branchId: f.branch.id, name: "Perfumería" },
      });
      const ultima = await tx.cashSession.create({
        data: {
          cashRegisterId: caja.id,
          openedById: f.user.id,
          openingAmountMinor: 0n,
          openedAt: new Date(Date.now() + 1000),
        },
      });
      let numero = 1;
      const entraEn = async (elegida?: string) => {
        const { pedido, entregar } = await delCatalogo(f, tx, customerId);
        await entregar(undefined, elegida);
        const { id } = await ventaDe(tx, pedido.id);
        // Los pedidos de esta prueba nacen con el número 1: se lo deja libre.
        await tx.catalogOrder.update({
          where: { id: pedido.id },
          data: { number: ++numero },
        });
        return (
          await tx.salePayment.findFirstOrThrow({ where: { saleId: id } })
        ).cashSessionId;
      };
      expect(await entraEn(f.sesion.cashRegisterId)).toBe(f.sesion.id);
      expect(await entraEn(caja.id)).toBe(ultima.id);
      // Una caja cerrada o de otra sucursal no se usa: sigue con la última suya.
      expect(await entraEn(randomUUID())).toBe(ultima.id);
      expect(await entraEn()).toBe(ultima.id);
    }),
    70_000,
  );

  it(
    "si cambió la letra no entrega: avisa cuál corresponde",
    caso(async (f, tx, customerId) => {
      const { pedido, entregar } = await delCatalogo(f, tx, customerId);
      await expect(entregar(aSuNombre(6))).rejects.toMatchObject({
        response: { error: "CAMBIO_LA_LETRA", details: { voucherType: 1 } },
      });
      expect(f.envios()).toBe(0);
      expect(
        (await tx.catalogOrder.findUniqueOrThrow({ where: { id: pedido.id } }))
          .status,
      ).toBe("CONFIRMED");
    }),
    70_000,
  );

  it(
    "un pedido que no registra venta no acepta factura",
    caso(async (f, tx, customerId) => {
      const catalogo = await delCatalogo(f, tx, customerId, null);
      await expect(catalogo.entregar(aSuNombre(1))).rejects.toThrow(
        "no lleva factura",
      );
      const preventa = await dePreventa(f, tx, customerId, "STOCK");
      await expect(preventa.entregar(TOTAL, aSuNombre(1))).rejects.toThrow(
        "no lleva factura",
      );
    }),
    70_000,
  );

  it(
    "en preventa, lo que cobra quien reparte espera la caja y lo que va a cuenta sale ya",
    caso(async (f, tx, customerId) => {
      const cobrado = await dePreventa(f, tx, customerId);
      expect((await cobrado.facturacion()).esperaCaja).toBe(true);
      await cobrado.entregar(TOTAL, aSuNombre(1));
      const venta = await ventaDe(tx, cobrado.pedido.id);
      expect(await f.factura(venta.id)).toMatchObject({
        status: "HELD",
        voucherType: 1,
        number: null,
      });
      expect(f.envios()).toBe(0);
    }),
    70_000,
  );

  it(
    "en preventa, si va todo a cuenta corriente la factura queda para enviar",
    caso(async (f, tx, customerId) => {
      const aCuenta = await dePreventa(f, tx, customerId);
      await aCuenta.entregar(0n, aSuNombre(1));
      const venta = await ventaDe(tx, aCuenta.pedido.id);
      // Quien reparte no tiene permiso para mandarla a ARCA: la manda la cola.
      expect((await f.factura(venta.id)).status).toBe("QUEUED");
      await f.cola.procesarPendientes({
        organizationId: f.org.id,
        // La cola deja pasar un minuto por si la manda la pantalla.
        ahora: () => Date.now() + 120_000,
      });
      expect((await f.factura(venta.id)).status).toBe("AUTHORIZED");
    }),
    70_000,
  );
});
