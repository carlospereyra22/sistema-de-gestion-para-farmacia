import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { Prisma, type FiscalDocument } from "@prisma/client";
import { leerDesglose } from "@gestion/fiscal";
import { AppModule } from "../src/app.module";
import type { ArcaConnectionService } from "../src/fiscal/arca-connection.service";
import { IvaDeProductosService } from "../src/fiscal/iva-de-productos.service";
import type { PadronService } from "../src/fiscal/padron.service";
import { VinculosFiscalesService } from "../src/fiscal/vinculos-fiscales.service";
import { OrganizationsService } from "../src/organizations/organizations.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { dentroDeLaTransaccion } from "./support/arca-simulada";
import {
  farmaciaQueFactura,
  type FarmaciaQueFactura,
} from "./support/farmacia-que-factura";

const CUIT = "20111111112";
const CUIT_CLIENTE = "30222222229";
const PUNTO = 99990;

// SISTEMA-207, etapa 3: la letra según quién factura y a quién, con el IVA de
// cada renglón. La ARCA simulada rechaza lo que no cierra, como la real.
describe("facturas A, B y C con su IVA (base local con rollback)", () => {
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

  /** Corre el caso en una transacción que siempre se deshace. */
  const caso =
    (cuerpo: (tx: Prisma.TransactionClient) => Promise<void>) => async () => {
      const deshacer = new Error("ROLLBACK_COMPROBANTES_IVA");
      await expect(
        prisma.$transaction(
          async (tx) => {
            await cuerpo(tx);
            throw deshacer;
          },
          { timeout: 60_000 },
        ),
      ).rejects.toBe(deshacer);
    };

  const inscripta = (tx: Prisma.TransactionClient, aConRetencion = false) =>
    farmaciaQueFactura(tx, {
      cuit: CUIT,
      punto: PUNTO,
      condicionIva: "REGISTERED",
      aConRetencion,
    });
  const cliente = (
    tx: Prisma.TransactionClient,
    f: FarmaciaQueFactura,
    billingVatCondition: string,
  ) =>
    tx.customer.create({
      data: {
        organizationId: f.org.id,
        name: "Comercio de prueba",
        billingName: "Comercio de prueba SRL",
        billingVatCondition,
        billingTaxId: CUIT_CLIENTE,
      },
    });
  const pago = (f: FarmaciaQueFactura, amountMinor: number) => [
    { method: "CASH" as const, amountMinor, cashSessionId: f.sesion.id },
  ];
  const importes = (doc: FiscalDocument) => [
    doc.netMinor,
    doc.vatMinor,
    doc.exemptMinor,
  ];
  const foto = (doc: FiscalDocument) =>
    (doc.saleSnapshot as { items: { vatRate: string; netMinor?: string }[] })
      .items;

  it(
    "una venta mixta a consumidor final sale B, con cada IVA separado",
    caso(async (tx) => {
      const f = await inscripta(tx);
      const remedio = await f.producto(
        { name: "Amoxicilina 500", isMedication: true },
        50_000n,
      );
      const crema = await f.producto({ name: "Crema de manos" }, 12_100n);
      const leche = await f.producto(
        { name: "Leche de fórmula", vatRate: "IVA_10_5" },
        11_050n,
      );
      const venta = await f.vender({
        fiscalOptions: { recipient: "FINAL_CONSUMER", voucherType: 6 },
        items: [
          { productId: remedio.product.id, quantity: 1 },
          { productId: crema.product.id, quantity: 2, discountMinor: 2_420 },
          { productId: leche.product.id, quantity: 1 },
          {
            description: "Aplicación de inyección",
            unitPriceMinor: 24_200,
            quantity: 1,
            isService: true,
          },
        ],
        payments: pago(f, 50_000 + 21_780 + 11_050 + 24_200),
      });
      const doc = await f.factura(venta.id);
      expect(doc).toMatchObject({
        status: "AUTHORIZED",
        voucherType: 6,
        number: 1,
        totalMinor: 107_030n,
        // Productos y un servicio.
        concept: 3,
        serviceDate: doc.date,
      });
      expect(importes(doc)).toEqual([48_000n, 9_030n, 50_000n]);
      expect(leerDesglose(doc.vatDetail)?.alicuotas).toEqual([
        { alicuota: "IVA_21", baseMinor: "38000", ivaMinor: "7980" },
        { alicuota: "IVA_10_5", baseMinor: "10000", ivaMinor: "1050" },
      ]);
      // El IVA queda en cada renglón vendido, no sólo en la factura.
      expect(
        (
          await tx.saleItem.findMany({
            where: { saleId: venta.id },
            select: { description: true, vatRate: true, isService: true },
            orderBy: { unitPriceMinor: "desc" },
          })
        ).map(({ vatRate, isService }) => [vatRate, isService]),
      ).toEqual([
        ["EXENTO", false],
        ["IVA_21", true],
        ["IVA_21", false],
        ["IVA_10_5", false],
      ]);
      // La web recibe el detalle sin ningún BigInt suelto.
      expect(() => JSON.stringify(f.emision.present(doc))).not.toThrow();
    }),
    70_000,
  );

  it(
    "a un inscripto o monotributista sale A, numerada aparte de la B",
    caso(async (tx) => {
      const f = await inscripta(tx);
      const b = await f.vender({
        fiscalOptions: { recipient: "FINAL_CONSUMER" },
      });
      for (const condicion of ["Responsable inscripto", "Monotributista"]) {
        const comprador = await cliente(tx, f, condicion);
        await f.vender({
          customerId: comprador.id,
          fiscalOptions: { recipient: "CUSTOMER", voucherType: 1 },
        });
      }
      const exento = await cliente(tx, f, "Exento");
      await f.vender({
        customerId: exento.id,
        fiscalOptions: { recipient: "CUSTOMER", voucherType: 6 },
      });
      expect(await f.factura(b.id)).toMatchObject({ voucherType: 6 });
      const docs = await tx.fiscalDocument.findMany({
        where: { organizationId: f.org.id, environment: "PRODUCTION" },
        orderBy: { createdAt: "asc" },
      });
      expect(
        docs.map(({ voucherType, number, status, recipientVatId }) => [
          voucherType,
          number,
          status,
          recipientVatId,
        ]),
      ).toEqual([
        [6, 1, "AUTHORIZED", 5],
        [1, 1, "AUTHORIZED", 1],
        [1, 2, "AUTHORIZED", 6],
        [6, 2, "AUTHORIZED", 4],
      ]);
      // El neto de cada renglón, para imprimir la A con precios sin IVA.
      expect(foto(docs[1]!)).toMatchObject([
        { vatRate: "IVA_21", netMinor: "8264" },
      ]);
    }),
    70_000,
  );

  it(
    "con «operación sujeta a retención» la A es la 51 y la B no cambia",
    caso(async (tx) => {
      const f = await inscripta(tx, true);
      const comprador = await cliente(tx, f, "Responsable inscripto");
      const a = await f.vender({
        customerId: comprador.id,
        fiscalOptions: { recipient: "CUSTOMER", voucherType: 51 },
      });
      const b = await f.vender({
        fiscalOptions: { recipient: "FINAL_CONSUMER", voucherType: 6 },
      });
      expect((await f.factura(a.id)).voucherType).toBe(51);
      expect((await f.factura(b.id)).voucherType).toBe(6);
    }),
    70_000,
  );

  it(
    "si la letra de la pantalla ya no corresponde avisa y no registra la venta",
    caso(async (tx) => {
      const f = await inscripta(tx);
      const comprador = await cliente(tx, f, "Responsable inscripto");
      await expect(
        f.vender({
          customerId: comprador.id,
          fiscalOptions: { recipient: "CUSTOMER", voucherType: 6 },
        }),
      ).rejects.toMatchObject({
        response: { error: "CAMBIO_LA_LETRA", details: { voucherType: 1 } },
      });
      expect(f.envios()).toBe(0);
    }),
    70_000,
  );

  it(
    "monotributista y exenta siguen con la C, sin IVA discriminado",
    caso(async (tx) => {
      for (const condicionIva of ["MONOTAX", "EXEMPT"] as const) {
        const f = await farmaciaQueFactura(tx, {
          cuit: condicionIva === "MONOTAX" ? CUIT : "27222222228",
          punto: PUNTO,
          condicionIva,
        });
        const comprador = await cliente(tx, f, "Responsable inscripto");
        const venta = await f.vender({
          customerId: comprador.id,
          fiscalOptions: { recipient: "CUSTOMER", voucherType: 11 },
        });
        const doc = await f.factura(venta.id);
        expect(doc).toMatchObject({
          status: "AUTHORIZED",
          voucherType: 11,
          concept: 1,
          vatDetail: null,
        });
        expect(importes(doc)).toEqual([null, null, null]);
      }
    }),
    70_000,
  );

  it(
    "una empresa sin productos cobra sólo servicios y los factura",
    caso(async (tx) => {
      const f = await farmaciaQueFactura(tx, { cuit: CUIT, punto: PUNTO });
      // La lista general nace con el primer producto: acá todavía no existe.
      const deLaEmpresa = { organizationId: f.org.id };
      await tx.productPrice.deleteMany({ where: { product: deLaEmpresa } });
      await tx.priceList.deleteMany({ where: deLaEmpresa });
      const consulta = () =>
        f.vender({
          items: [
            {
              description: "Consulta clínica",
              quantity: 1,
              unitPriceMinor: 10000,
              isService: true,
            },
          ],
        });
      const venta = await consulta();
      expect(await f.factura(venta.id)).toMatchObject({
        status: "AUTHORIZED",
        voucherType: 11,
        concept: 2,
      });
      await consulta();
      expect(await tx.priceList.count({ where: deLaEmpresa })).toBe(1);
    }),
    70_000,
  );

  it(
    "cada sucursal elige con qué comprobante empieza cada cobro",
    caso(async (tx) => {
      const f = await farmaciaQueFactura(tx, { cuit: CUIT, punto: PUNTO });
      const db = dentroDeLaTransaccion(tx);
      const vinculos = new VinculosFiscalesService(
        db,
        new OrganizationsService(db),
        f.connection as unknown as ArcaConnectionService,
        { disponible: async () => false } as unknown as PadronService,
      );
      const norte = await tx.branch.create({
        data: { organizationId: f.org.id, name: "Norte", code: "NOR" },
      });
      await tx.fiscalProductionConfiguration.create({
        data: {
          organizationId: f.org.id,
          branchId: norte.id,
          point: PUNTO + 1,
          issuerCuit: CUIT,
          credentialVersion: 1,
          enabled: true,
          exclusiveConfirmed: true,
          activatedAt: new Date(),
        },
      });
      const otra = await farmaciaQueFactura(tx, {
        cuit: CUIT_CLIENTE,
        punto: PUNTO,
      });
      const alCobrar = async (de: FarmaciaQueFactura, sucursal: string) =>
        (await de.sales.fiscalOptions(de.user.id, de.org.id, sucursal))
          .facturaPorDefecto;
      const todas = async () => [
        await alCobrar(f, f.branch.id),
        await alCobrar(f, norte.id),
        await alCobrar(otra, otra.branch.id),
      ];
      // Viene en comprobante interno.
      expect(await todas()).toEqual([false, false, false]);
      const elegir = (quien: string, sucursal: string, factura: boolean) =>
        vinculos.elegirComprobanteHabitual(quien, f.org.id, sucursal, factura);
      // Quien cobra lo cambia en su venta, no para toda la sucursal.
      await expect(elegir(f.user.id, norte.id, true)).rejects.toThrow();
      const encargado = await f.usuario(["FISCAL_MANAGE"]);
      const { sucursales } = await elegir(encargado.id, norte.id, true);
      expect(
        sucursales.map(({ nombre, facturaPorDefecto }) => [
          nombre,
          facturaPorDefecto,
        ]),
      ).toEqual([
        ["Central", false],
        ["Norte", true],
      ]);
      // Ni la otra sucursal ni la otra empresa cambian.
      expect(await todas()).toEqual([false, true, false]);
      // Tampoco se puede tocar la sucursal de otra empresa.
      await expect(elegir(encargado.id, otra.branch.id, true)).rejects.toThrow(
        "La sucursal no está disponible.",
      );
      // Repetir lo mismo no ensucia el historial.
      await elegir(encargado.id, norte.id, true);
      await elegir(encargado.id, norte.id, false);
      expect(await todas()).toEqual([false, false, false]);
      const historial = await vinculos.historial(encargado.id, f.org.id);
      expect(
        historial.map(({ que, sucursal }) => `${sucursal}: ${que}`).sort(),
      ).toEqual([
        "Norte: Cada cobro pasó a empezar con Factura.",
        "Norte: Cada cobro pasó a empezar con comprobante interno.",
      ]);
    }),
    70_000,
  );

  it(
    "la inscripta no factura hasta confirmar el IVA de sus productos",
    caso(async (tx) => {
      const f = await inscripta(tx);
      await tx.organization.update({
        where: { id: f.org.id },
        data: { vatConfirmedAt: null },
      });
      await expect(
        f.vender({ fiscalOptions: { recipient: "FINAL_CONSUMER" } }),
      ).rejects.toThrow("confirmá el IVA");
    }),
    70_000,
  );

  it(
    "confirmar el IVA cuenta los productos como se van a facturar y habilita",
    caso(async (tx) => {
      const f = await inscripta(tx);
      await tx.organization.update({
        where: { id: f.org.id },
        data: { vatConfirmedAt: null },
      });
      await f.producto({ name: "Amoxicilina 500", isMedication: true });
      await f.producto({
        name: "Ibuprofeno 600",
        vatRate: "EXENTO",
        isMedication: true,
      });
      await f.producto({ name: "Leche de fórmula", vatRate: "IVA_10_5" });
      const encargado = await f.usuario(["FISCAL_MANAGE"]);
      const db = dentroDeLaTransaccion(tx);
      const iva = new IvaDeProductosService(db, new OrganizationsService(db));
      expect(await iva.resumen(encargado.id, f.org.id)).toEqual([
        { esMedicamento: true, alicuota: "EXENTO", cantidad: 2 },
        expect.objectContaining({ esMedicamento: false, cantidad: 1 }),
        expect.objectContaining({ esMedicamento: false, cantidad: 1 }),
      ]);
      // El cajero no lo puede ver ni confirmar.
      await expect(iva.confirmar(f.user.id, f.org.id)).rejects.toThrow();
      await iva.confirmar(encargado.id, f.org.id);
      await iva.confirmar(encargado.id, f.org.id);
      expect(
        await tx.auditLog.count({
          where: {
            organizationId: f.org.id,
            action: "IVA_DE_PRODUCTOS_CONFIRMADO",
          },
        }),
      ).toBe(1);
      const venta = await f.vender({
        fiscalOptions: { recipient: "FINAL_CONSUMER", voucherType: 6 },
      });
      expect((await f.factura(venta.id)).status).toBe("AUTHORIZED");
    }),
    70_000,
  );

  it(
    "corregir la condición del cliente y reintentar cambia la letra y el IVA",
    caso(async (tx) => {
      const f = await inscripta(tx);
      const comprador = await cliente(tx, f, "Exento");
      f.arca.estado.envio = "rechaza";
      const venta = await f.vender({
        customerId: comprador.id,
        fiscalOptions: { recipient: "CUSTOMER", voucherType: 6 },
      });
      expect(await f.factura(venta.id)).toMatchObject({
        status: "REJECTED",
        voucherType: 6,
      });
      f.arca.estado.envio = "ok";
      await tx.customer.update({
        where: { id: comprador.id },
        data: { billingVatCondition: "Responsable inscripto" },
      });
      const reintentar = (voucherType: number) =>
        f.sales.requeueInvoice(f.user.id, f.org.id, f.branch.id, venta.id, {
          recipient: "CUSTOMER",
          voucherType,
        });
      await expect(reintentar(6)).rejects.toMatchObject({
        response: { error: "CAMBIO_LA_LETRA" },
      });
      expect(await reintentar(1)).toMatchObject({
        status: "AUTHORIZED",
        voucherType: 1,
        number: 1,
      });
      expect(importes(await f.factura(venta.id))).toEqual([8264n, 1736n, 0n]);
    }),
    70_000,
  );

  it(
    "un comprobante interno se factura después con el IVA de cuando se vendió",
    caso(async (tx) => {
      const f = await inscripta(tx);
      const interna = () =>
        f.vender({
          documentType: "INTERNAL",
          fiscalEnvironment: undefined,
          confirmProduction: undefined,
          fiscalOptions: undefined,
        });
      const facturar = (saleId: string) =>
        f.sales.invoiceInternal(f.user.id, f.org.id, f.branch.id, saleId, {
          fiscalEnvironment: "PRODUCTION",
          confirmProduction: true,
          fiscalOptions: { recipient: "FINAL_CONSUMER", voucherType: 6 },
        });
      const nueva = await interna();
      // Como una venta de antes de esta versión: sin el IVA guardado.
      const vieja = await interna();
      await tx.saleItem.updateMany({
        where: { saleId: vieja.id },
        data: { vatRate: null },
      });
      await tx.product.update({
        where: { id: f.product.id },
        data: { vatRate: "IVA_10_5" },
      });
      await facturar(nueva.id);
      await facturar(vieja.id);
      expect(importes(await f.factura(nueva.id))).toEqual([8264n, 1736n, 0n]);
      expect(importes(await f.factura(vieja.id))).toEqual([9050n, 950n, 0n]);
      // La vieja toma el de hoy y queda fijo, para sus notas de crédito.
      expect(
        await tx.saleItem.findFirst({
          where: { saleId: vieja.id },
          select: { vatRate: true },
        }),
      ).toEqual({ vatRate: "IVA_10_5" });
    }),
    70_000,
  );

  it(
    "las notas de crédito parciales suman el mismo IVA que su factura",
    caso(async (tx) => {
      const f = await inscripta(tx);
      const { product } = await f.producto(
        { name: "Protector solar" },
        33_333n,
      );
      const venta = await f.vender({
        fiscalOptions: { recipient: "FINAL_CONSUMER", voucherType: 6 },
        items: [{ productId: product.id, quantity: 3 }],
        payments: pago(f, 99_999),
      });
      const factura = await f.factura(venta.id);
      const renglon = await tx.saleItem.findFirstOrThrow({
        where: { saleId: venta.id },
      });
      for (let i = 0; i < 3; i++)
        await f.notas.crear(f.user.id, f.org.id, f.branch.id, venta.id, {
          requestId: randomUUID(),
          reason: "Devuelve una unidad",
          confirmProduction: true,
          refundMethod: "CASH",
          cashSessionId: f.sesion.id,
          items: [{ saleItemId: renglon.id, quantity: 1, reponer: true }],
        });
      const notas = await tx.fiscalDocument.findMany({
        where: { originalId: factura.id, environment: "PRODUCTION" },
        orderBy: { createdAt: "asc" },
      });
      expect(
        notas.map(({ voucherType, number, status }) => [
          voucherType,
          number,
          status,
        ]),
      ).toEqual([
        [8, 1, "AUTHORIZED"],
        [8, 2, "AUTHORIZED"],
        [8, 3, "AUTHORIZED"],
      ]);
      const suma = (campo: "netMinor" | "vatMinor") =>
        notas.reduce((s, nota) => s + nota[campo]!, 0n);
      expect(suma("netMinor")).toBe(factura.netMinor);
      expect(suma("vatMinor")).toBe(factura.vatMinor);
    }),
    70_000,
  );

  it(
    "recupera una A que quedó sin respuesta",
    caso(async (tx) => {
      const f = await inscripta(tx);
      const comprador = await cliente(tx, f, "Responsable inscripto");
      f.arca.estado.envio = "respuesta-perdida";
      const venta = await f.vender({
        customerId: comprador.id,
        fiscalOptions: { recipient: "CUSTOMER", voucherType: 1 },
      });
      expect((await f.factura(venta.id)).status).toBe("UNCERTAIN");
      expect(await f.procesar(venta.id)).toMatchObject({
        status: "AUTHORIZED",
        number: 1,
        cae: f.arca.caeDe(1, 1),
      });
      expect(f.envios()).toBe(1);
    }),
    70_000,
  );
});
