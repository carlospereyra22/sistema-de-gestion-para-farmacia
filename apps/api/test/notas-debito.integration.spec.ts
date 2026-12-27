import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import type { Prisma } from "@prisma/client";
import { leerDesglose } from "@gestion/fiscal";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import {
  NotasDebitoService,
  type NotaDebitoInput,
} from "../src/sales/notas-debito.service";
import { dentroDeLaTransaccion } from "./support/arca-simulada";
import {
  farmaciaQueFactura,
  type FarmaciaQueFactura,
} from "./support/farmacia-que-factura";

const CUIT = "20111111112";
const CUIT_CLIENTE = "30222222229";
const PUNTO = 99990;

// SISTEMA-207: un cargo que se suma a una factura ya autorizada. Es otra venta,
// sin productos, con su propio comprobante de ARCA.
describe("notas de débito (base local con rollback)", () => {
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
      const deshacer = new Error("ROLLBACK_NOTAS_DEBITO");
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

  /** La farmacia, con el servicio de notas de débito y un pedido completo. */
  const farmacia = async (
    tx: Prisma.TransactionClient,
    datos: Partial<Parameters<typeof farmaciaQueFactura>[1]> = {},
  ) => {
    const f = await farmaciaQueFactura(tx, {
      cuit: CUIT,
      punto: PUNTO,
      ...datos,
    });
    const debito = new NotasDebitoService(dentroDeLaTransaccion(tx), f.sales);
    const pedir = (
      saleId: string,
      cambios: Partial<NotaDebitoInput> = {},
      actor = f.user.id,
    ) =>
      debito.crear(actor, f.org.id, f.branch.id, saleId, {
        requestId: randomUUID(),
        reason: "Interés por pago tarde",
        amountMinor: 2_420,
        method: "CASH",
        cashSessionId: f.sesion.id,
        confirmProduction: true,
        ...cambios,
      });
    const nota = (saleId: string) =>
      tx.fiscalDocument.findFirstOrThrow({
        where: { sourceSaleId: saleId, kind: "DEBIT_NOTE" },
      });
    const ver = (saleId: string) =>
      debito.detalle(f.user.id, f.org.id, f.branch.id, saleId);
    /** Una venta con comprobante interno. */
    const venderInterna = () =>
      f.vender({
        documentType: "INTERNAL",
        fiscalEnvironment: undefined,
        confirmProduction: undefined,
        confirmHomologation: undefined,
        fiscalOptions: undefined,
      });
    const anular = (saleId: string) =>
      f.sales.cancel(f.user.id, f.org.id, f.branch.id, saleId, "Se cargó mal");
    /** «Enviar a ARCA» de una venta hecha con comprobante interno. */
    const mandarAArca = (saleId: string) =>
      f.sales.invoiceInternal(f.user.id, f.org.id, f.branch.id, saleId, {
        fiscalEnvironment: "PRODUCTION",
        confirmProduction: true,
      });
    return { ...f, pedir, nota, ver, venderInterna, anular, mandarAArca };
  };
  const cliente = (
    tx: Prisma.TransactionClient,
    f: FarmaciaQueFactura,
    datos: Partial<Prisma.CustomerUncheckedCreateInput> = {},
  ) =>
    tx.customer.create({
      data: {
        organizationId: f.org.id,
        name: "Comercio de prueba",
        billingName: "Comercio de prueba SRL",
        billingVatCondition: "Responsable inscripto",
        billingTaxId: CUIT_CLIENTE,
        ...datos,
      },
    });

  it(
    "una C se cobra en la caja, nombra a su factura y no toca el stock",
    caso(async (tx) => {
      const f = await farmacia(tx);
      const venta = await f.vender();
      const factura = await f.factura(venta.id);
      const stock = () =>
        tx.productLot.findUniqueOrThrow({
          where: { id: f.lot.id },
          select: { quantity: true },
        });
      const antes = await stock();
      expect(await f.ver(venta.id)).toMatchObject({
        tipo: "FACTURA",
        motivo: null,
        cuentaCorriente: false,
        // La C no lleva IVA: no se pregunta.
        alicuotaSugerida: null,
        notas: [],
      });

      const requestId = randomUUID();
      const hecha = await f.pedir(venta.id, { requestId });
      const doc = await f.nota(hecha.notaId);
      expect(doc).toMatchObject({
        status: "AUTHORIZED",
        environment: "PRODUCTION",
        voucherType: 12,
        // Numera aparte de las facturas.
        number: 1,
        point: PUNTO,
        totalMinor: 2_420n,
        originalId: factura.id,
        docType: factura.docType,
        docNumber: factura.docNumber,
        vatDetail: null,
        concept: 1,
      });
      expect(doc.saleSnapshot).toMatchObject({
        cashier: "Ana",
        originalNumber: "99990-00000001",
        items: [{ name: "Interés por pago tarde", amountMinor: "2420" }],
      });
      expect(
        await tx.sale.findUniqueOrThrow({
          where: { id: hecha.notaId },
          include: { payments: true, items: true },
        }),
      ).toMatchObject({
        debitNoteOfId: venta.id,
        documentType: "INVOICE",
        totalMinor: 2_420n,
        pointsEarned: 0,
        payments: [
          { method: "CASH", amountMinor: 2_420n, cashSessionId: f.sesion.id },
        ],
        items: [{ productId: null, lotId: null, quantity: 1 }],
      });
      expect(await stock()).toEqual(antes);
      expect(hecha.notas).toMatchObject([
        {
          saleId: hecha.notaId,
          reason: "Interés por pago tarde",
          totalMinor: "2420",
          method: "CASH",
          cancelled: false,
          fiscal: { status: "AUTHORIZED", voucherType: 12, number: 1 },
        },
      ]);

      // El mismo pedido otra vez devuelve la misma nota.
      const envios = f.envios();
      expect((await f.pedir(venta.id, { requestId })).notaId).toBe(
        hecha.notaId,
      );
      expect(f.envios()).toBe(envios);
      // Con esa clave, otro importe u otra factura es otra nota.
      await expect(
        f.pedir(venta.id, { requestId, amountMinor: 9_999 }),
      ).rejects.toThrow("ya quedó registrada");
      const otra = await f.vender();
      await expect(f.pedir(otra.id, { requestId })).rejects.toThrow(
        "ya pertenece",
      );

      // Como cualquier venta con factura, se ve e imprime desde ella.
      const impresa = await f.sales.invoice(
        f.user.id,
        f.org.id,
        f.branch.id,
        hecha.notaId,
      );
      expect(impresa).toMatchObject({ kind: "DEBIT_NOTE", voucherType: 12 });
      expect(impresa.qrUrl).toContain("https://");
      expect(impresa.ticket.items).toMatchObject([
        { name: "Interés por pago tarde", quantity: 1, amountMinor: "2420" },
      ]);
      // Y el historial dice de qué factura es.
      const historial = await f.sales.history(
        f.user.id,
        f.org.id,
        f.branch.id,
        { documentType: "NOTA_DEBITO" },
        1,
        10,
      );
      expect(historial.items).toMatchObject([
        {
          id: hecha.notaId,
          notaDeDebitoDe: {
            saleId: venta.id,
            factura: "Fact. C 99990-00000001",
          },
        },
      ]);
      expect(
        (
          await f.sales.history(
            f.user.id,
            f.org.id,
            f.branch.id,
            { documentType: "INVOICE" },
            1,
            10,
          )
        ).items.map((item) => [item.id, item.notasDebito]),
      ).toEqual([
        [otra.id, 0],
        [venta.id, 1],
      ]);
    }),
    70_000,
  );

  it(
    "la de una A o una B lleva su letra y el IVA elegido",
    caso(async (tx) => {
      const f = await farmacia(tx, { condicionIva: "REGISTERED" });
      const comprador = await cliente(tx, f);
      const a = await f.vender({
        customerId: comprador.id,
        fiscalOptions: { recipient: "CUSTOMER", voucherType: 1 },
      });
      const b = await f.vender({
        fiscalOptions: { recipient: "FINAL_CONSUMER", voucherType: 6 },
      });
      // Se propone el IVA con el que se vendió todo.
      expect((await f.ver(a.id)).alicuotaSugerida).toBe("IVA_21");
      await expect(f.pedir(a.id)).rejects.toThrow("Elegí el IVA");

      const notaA = await f.nota(
        (await f.pedir(a.id, { vatRate: "IVA_21" })).notaId,
      );
      expect(notaA).toMatchObject({
        status: "AUTHORIZED",
        voucherType: 2,
        docType: 80,
        docNumber: CUIT_CLIENTE,
        netMinor: 2_000n,
        vatMinor: 420n,
        exemptMinor: 0n,
      });
      expect(leerDesglose(notaA.vatDetail)?.alicuotas).toEqual([
        { alicuota: "IVA_21", baseMinor: "2000", ivaMinor: "420" },
      ]);
      const notaB = await f.nota(
        (await f.pedir(b.id, { vatRate: "EXENTO" })).notaId,
      );
      expect(notaB).toMatchObject({
        status: "AUTHORIZED",
        voucherType: 7,
        netMinor: 0n,
        vatMinor: 0n,
        exemptMinor: 2_420n,
      });
    }),
    70_000,
  );

  it(
    "va a la cuenta corriente del cliente sin pedir caja",
    caso(async (tx) => {
      const f = await farmacia(tx);
      const comprador = await cliente(tx, f, {
        creditEnabled: true,
        creditLimitMinor: 50_000n,
      });
      const venta = await f.vender({
        customerId: comprador.id,
        fiscalOptions: { recipient: "CUSTOMER", voucherType: 11 },
        payments: [{ method: "ACCOUNT", amountMinor: 10_000 }],
      });
      expect((await f.ver(venta.id)).cuentaCorriente).toBe(true);
      const { notaId } = await f.pedir(venta.id, {
        method: "ACCOUNT",
        cashSessionId: undefined,
      });
      expect(await f.nota(notaId)).toMatchObject({
        status: "AUTHORIZED",
        docNumber: CUIT_CLIENTE,
      });
      expect(
        await tx.customerAccountMovement.findMany({
          where: { customerId: comprador.id },
          select: { type: true, amountMinor: true, saleId: true },
          orderBy: { createdAt: "asc" },
        }),
      ).toEqual([
        { type: "DEBIT", amountMinor: 10_000n, saleId: venta.id },
        { type: "DEBIT", amountMinor: 2_420n, saleId: notaId },
      ]);

      // Sin cuenta habilitada no se le carga, pero se puede cobrar.
      await tx.customer.update({
        where: { id: comprador.id },
        data: { creditEnabled: false },
      });
      await expect(
        f.pedir(venta.id, { method: "ACCOUNT", cashSessionId: undefined }),
      ).rejects.toThrow("cuenta corriente");
      await f.pedir(venta.id, { method: "TRANSFER" });
    }),
    70_000,
  );

  it(
    "no descuenta de la factura, y ella misma se corrige con una de crédito",
    caso(async (tx) => {
      const f = await farmacia(tx, { condicionIva: "REGISTERED" });
      const venta = await f.vender({
        fiscalOptions: { recipient: "FINAL_CONSUMER", voucherType: 6 },
      });
      const { notaId } = await f.pedir(venta.id, { vatRate: "IVA_21" });
      const acreditar = async (saleId: string) => {
        const [renglon] = await tx.saleItem.findMany({ where: { saleId } });
        return f.notas.crear(f.user.id, f.org.id, f.branch.id, saleId, {
          requestId: randomUUID(),
          reason: "Se cobró de más",
          items: [{ saleItemId: renglon!.id, quantity: 1, reponer: false }],
          refundMethod: "CASH",
          cashSessionId: f.sesion.id,
          confirmProduction: true,
        });
      };
      // La factura se puede devolver entera aunque tenga una nota de débito.
      expect((await acreditar(venta.id)).notas).toMatchObject([
        { totalMinor: "10000", fiscal: { status: "AUTHORIZED" } },
      ]);
      expect((await acreditar(notaId)).notas).toMatchObject([
        { totalMinor: "2420", fiscal: { status: "AUTHORIZED" } },
      ]);
      const debito = await f.nota(notaId);
      expect(
        await tx.fiscalDocument.findFirstOrThrow({
          where: { sourceSaleId: notaId, kind: "CREDIT_NOTE" },
        }),
      ).toMatchObject({
        voucherType: 8,
        originalId: debito.id,
        netMinor: debito.netMinor,
        vatMinor: debito.vatMinor,
        saleSnapshot: { originalNumber: "99990-00000001" },
      });
      // Autorizada no se anula.
      await expect(
        f.sales.cancel(f.user.id, f.org.id, f.branch.id, notaId, "error"),
      ).rejects.toThrow("nota de crédito");
    }),
    70_000,
  );

  it(
    "si ARCA la rechaza queda registrada y se reenvía o se anula",
    caso(async (tx) => {
      const f = await farmacia(tx);
      const venta = await f.vender();
      const factura = await f.factura(venta.id);
      f.arca.estado.envio = "rechaza";
      const { notaId } = await f.pedir(venta.id);
      expect(await f.nota(notaId)).toMatchObject({ status: "REJECTED" });
      f.arca.estado.envio = "ok";
      // Reintentar no le cambia el receptor, aunque se pida otro.
      await f.sales.requeueInvoice(f.user.id, f.org.id, f.branch.id, notaId, {
        recipient: "FINAL_CONSUMER",
        consumerName: "Otra persona",
      });
      expect(await f.nota(notaId)).toMatchObject({
        status: "AUTHORIZED",
        voucherType: 12,
        originalId: factura.id,
        saleSnapshot: { recipient: { name: "Consumidor final" } },
      });

      f.arca.estado.envio = "rechaza";
      const segunda = await f.pedir(venta.id, { requestId: randomUUID() });
      await f.sales.cancel(
        f.user.id,
        f.org.id,
        f.branch.id,
        segunda.notaId,
        "No correspondía",
      );
      expect((await f.ver(venta.id)).notas).toMatchObject([
        { saleId: segunda.notaId, cancelled: true },
        { saleId: notaId, cancelled: false },
      ]);
    }),
    70_000,
  );

  it(
    "se corta la respuesta y se recupera sin emitirla de nuevo",
    caso(async (tx) => {
      const f = await farmacia(tx);
      const venta = await f.vender();
      f.arca.estado.envio = "respuesta-perdida";
      const { notaId } = await f.pedir(venta.id);
      expect(await f.nota(notaId)).toMatchObject({
        status: "UNCERTAIN",
        number: 1,
      });
      f.arca.estado.envio = "ok";
      const envios = f.envios();
      await f.procesar(notaId);
      expect(await f.nota(notaId)).toMatchObject({
        status: "AUTHORIZED",
        number: 1,
      });
      expect(f.envios()).toBe(envios);
    }),
    70_000,
  );

  it(
    "avisa cuando no se puede y no registra nada",
    caso(async (tx) => {
      const f = await farmacia(tx);
      const venta = await f.vender();
      const { notaId } = await f.pedir(venta.id);
      f.arca.estado.envio = "respuesta-perdida";
      const enDuda = await f.vender();
      f.arca.estado.envio = "ok";
      const ventas = await tx.sale.count({
        where: { organizationId: f.org.id },
      });
      for (const [saleId, cambios, motivo] of [
        [enDuda.id, {}, "esperando la respuesta de ARCA"],
        [notaId, {}, "Ya es una nota de débito"],
        [venta.id, { confirmProduction: undefined }, "Confirmá"],
        [venta.id, { cashSessionId: undefined }, "caja abierta"],
        [venta.id, { cashSessionId: randomUUID() }, "no está abierta"],
        [venta.id, { reason: "  a " }, "descripción de 3 a 160"],
      ] as const)
        await expect(f.pedir(saleId, cambios)).rejects.toThrow(motivo);
      const cajera = await f.usuario(["SALE_READ", "SALE_MANAGE"]);
      await expect(f.pedir(venta.id, {}, cajera.id)).rejects.toThrow(
        "No tenés permiso",
      );
      expect(await tx.sale.count({ where: { organizationId: f.org.id } })).toBe(
        ventas,
      );
      // A un consumidor final sin identificar, por debajo del tope de ARCA. Se
      // controla con la venta ya armada: falla y se deshace todo junto.
      await expect(
        f.pedir(venta.id, { amountMinor: 1_000_000_000 }),
      ).rejects.toThrow("menor a $10.000.000");
    }),
    70_000,
  );

  it(
    "sobre una factura de prueba sale de prueba, y no si ya factura de verdad",
    caso(async (tx) => {
      const f = await farmacia(tx, { ambiente: "HOMOLOGATION" });
      const venta = await f.vender();
      expect((await f.ver(venta.id)).tipo).toBe("FACTURA_PRUEBA");
      const { notaId } = await f.pedir(venta.id, {
        confirmProduction: undefined,
      });
      expect(await f.nota(notaId)).toMatchObject({
        status: "AUTHORIZED",
        environment: "HOMOLOGATION",
      });
      await tx.fiscalProductionConfiguration.create({
        data: {
          organizationId: f.org.id,
          branchId: f.branch.id,
          point: PUNTO,
          issuerCuit: CUIT,
          credentialVersion: 1,
          enabled: true,
          exclusiveConfirmed: true,
          activatedAt: new Date(),
        },
      });
      await expect(f.pedir(venta.id)).rejects.toThrow("es de prueba");
    }),
    70_000,
  );

  it(
    "sobre un comprobante interno es interna: se cobra igual y no va a ARCA",
    caso(async (tx) => {
      const f = await farmacia(tx);
      const venta = await f.venderInterna();
      expect(await f.ver(venta.id)).toMatchObject({
        tipo: "INTERNA",
        motivo: null,
        alicuotaSugerida: null,
      });
      const requestId = randomUUID();
      const pedido = { requestId, confirmProduction: undefined };
      const { notaId, notas } = await f.pedir(venta.id, pedido);
      expect(notas).toMatchObject([
        { saleId: notaId, totalMinor: "2420", method: "CASH", fiscal: null },
      ]);
      // Repetir el pedido no la cobra dos veces.
      expect((await f.pedir(venta.id, pedido)).notaId).toBe(notaId);
      expect(
        await tx.sale.findUniqueOrThrow({
          where: { id: notaId },
          include: { payments: true, items: true },
        }),
      ).toMatchObject({
        debitNoteOfId: venta.id,
        documentType: "INTERNAL",
        payments: [
          { method: "CASH", amountMinor: 2_420n, cashSessionId: f.sesion.id },
        ],
        items: [{ productId: null, lotId: null }],
      });
      expect(f.envios()).toBe(0);
      expect(
        await tx.fiscalDocument.count({ where: { organizationId: f.org.id } }),
      ).toBe(0);
      expect(
        await f.sales.ticket(f.user.id, f.org.id, f.branch.id, notaId),
      ).toMatchObject({
        debitNote: true,
        note: `NOTA DE DÉBITO DE LA VENTA #${venta.id.slice(0, 8).toUpperCase()} · COMPROBANTE INTERNO · NO VÁLIDO COMO FACTURA`,
        items: [{ name: "Interés por pago tarde", amountMinor: "2420" }],
      });
      const { items } = await f.sales.history(
        f.user.id,
        f.org.id,
        f.branch.id,
        { documentType: "NOTA_DEBITO" },
        1,
        10,
      );
      expect(items).toMatchObject([
        { id: notaId, notaDeDebitoDe: { saleId: venta.id } },
      ]);
      expect(items[0]?.notaDeDebitoDe?.factura ?? null).toBeNull();

      await expect(f.pedir(notaId)).rejects.toThrow("Ya es una nota de débito");
      // La venta no se anula con un cargo vigente; sin él, sí.
      await expect(f.anular(venta.id)).rejects.toThrow("Anulá primero la nota");
      await f.anular(notaId);
      expect((await f.ver(venta.id)).notas).toMatchObject([
        { cancelled: true },
      ]);
      await f.anular(venta.id);
      await expect(f.pedir(venta.id)).rejects.toThrow("está anulada");
    }),
    70_000,
  );

  it(
    "la interna se manda a ARCA después, detrás de la factura de su venta",
    caso(async (tx) => {
      const f = await farmacia(tx, { condicionIva: "REGISTERED" });
      const comprador = await cliente(tx, f, { creditEnabled: true });
      const venta = await f.venderInterna();
      await tx.sale.update({
        where: { id: venta.id },
        data: { customerId: comprador.id },
      });
      const { notaId } = await f.pedir(venta.id, {
        confirmProduction: undefined,
      });
      await expect(f.mandarAArca(notaId)).rejects.toThrow(
        "Primero enviá a ARCA la venta original",
      );
      await f.sales.invoiceInternal(
        f.user.id,
        f.org.id,
        f.branch.id,
        venta.id,
        {
          fiscalEnvironment: "PRODUCTION",
          confirmProduction: true,
          fiscalOptions: { recipient: "CUSTOMER" },
        },
      );
      const factura = await f.factura(venta.id);
      expect(factura).toMatchObject({ status: "AUTHORIZED", voucherType: 1 });
      expect(await f.mandarAArca(notaId)).toMatchObject({
        kind: "DEBIT_NOTE",
        status: "AUTHORIZED",
      });
      const doc = await f.nota(notaId);
      expect(doc).toMatchObject({
        voucherType: 2,
        originalId: factura.id,
        docNumber: CUIT_CLIENTE,
        deferredReason: "COMPROBANTE_INTERNO",
        totalMinor: 2_420n,
      });
      // El mismo envío otra vez no emite otra.
      const envios = f.envios();
      await f.mandarAArca(notaId);
      expect(f.envios()).toBe(envios);
      // Con la venta ya facturada, la próxima nota va a ARCA.
      expect((await f.ver(venta.id)).tipo).toBe("FACTURA");
    }),
    70_000,
  );

  it(
    "la interna también va a la cuenta corriente y se corrige con una de crédito",
    caso(async (tx) => {
      const f = await farmacia(tx);
      const comprador = await cliente(tx, f, {
        creditEnabled: true,
        creditLimitMinor: 1_000_000n,
      });
      const venta = await f.venderInterna();
      await tx.sale.update({
        where: { id: venta.id },
        data: { customerId: comprador.id },
      });
      expect((await f.ver(venta.id)).cuentaCorriente).toBe(true);
      const { notaId } = await f.pedir(venta.id, {
        method: "ACCOUNT",
        cashSessionId: undefined,
        confirmProduction: undefined,
      });
      const deuda = () =>
        tx.customerAccountMovement.findMany({
          where: { organizationId: f.org.id, customerId: comprador.id },
          // En la misma transacción la fecha es igual para todos.
          orderBy: { type: "asc" },
          select: { type: true, amountMinor: true },
        });
      expect(await deuda()).toEqual([{ type: "DEBIT", amountMinor: 2_420n }]);
      const [renglon] = await tx.saleItem.findMany({
        where: { saleId: notaId },
      });
      await f.notas.crear(f.user.id, f.org.id, f.branch.id, notaId, {
        requestId: randomUUID(),
        reason: "Se cobró de más",
        items: [{ saleItemId: renglon!.id, quantity: 1, reponer: false }],
      });
      expect(await deuda()).toEqual([
        { type: "DEBIT", amountMinor: 2_420n },
        { type: "CREDIT", amountMinor: 2_420n },
      ]);
      expect(f.envios()).toBe(0);
    }),
    70_000,
  );
});
