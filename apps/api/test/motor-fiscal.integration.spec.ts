import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import type { Prisma } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { DIFERENCIA_DE_NUMERACION } from "../src/fiscal/emision-fiscal.service";
import { envejecer } from "./support/arca-simulada";
import { farmaciaQueFactura } from "./support/farmacia-que-factura";

const CUIT_A = "20111111112";
const CUIT_B = "27111111117";
const PUNTO = 99990;

// SISTEMA-207: numerar, recuperar y revisar comprobantes con un solo motor.
describe("motor único de facturación (base local con rollback, ARCA simulada)", () => {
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
      const deshacer = new Error("ROLLBACK_MOTOR_FISCAL");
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

  /** El caso de referencia: el 126 ya existe y la respuesta del 127 se pierde. */
  async function conElUltimoEn126(tx: Prisma.TransactionClient) {
    const f = await farmaciaQueFactura(tx, { cuit: CUIT_A, punto: PUNTO });
    f.arca.deOtroSistema(11, 126);
    return f;
  }

  it(
    "126/127/128: recupera el 127 perdido y recién después numera el 128",
    caso(async (tx) => {
      const f = await conElUltimoEn126(tx);
      f.arca.estado.envio = "respuesta-perdida";
      const cajaA = await f.vender();
      expect(await f.factura(cajaA.id)).toMatchObject({
        status: "UNCERTAIN",
        number: 127,
      });
      f.arca.estado.envio = "ok";
      const cajaB = await f.vender();
      expect(await f.factura(cajaB.id)).toMatchObject({
        status: "QUEUED",
        number: null,
      });
      expect(f.envios()).toBe(1);

      // La cola lo resuelve sola: primero consulta el 127, después manda el 128.
      expect(
        await f.cola.procesarPendientes({
          organizationId: f.org.id,
          ahora: () => Date.now() + 10 * 60_000,
        }),
      ).toMatchObject({ intentados: 2, autorizados: 2 });
      expect(await f.factura(cajaA.id)).toMatchObject({
        status: "AUTHORIZED",
        number: 127,
        cae: f.arca.caeDe(11, 127),
      });
      expect(await f.factura(cajaB.id)).toMatchObject({
        status: "AUTHORIZED",
        number: 128,
        cae: f.arca.caeDe(11, 128),
      });
      expect(f.envios()).toBe(2);

      // Dos ventas, dos comprobantes, dos cobros y el stock de las dos ventas.
      const org = { organizationId: f.org.id };
      expect(await tx.sale.count({ where: org })).toBe(2);
      expect(await tx.fiscalDocument.count({ where: org })).toBe(2);
      expect(
        await tx.salePayment.count({ where: { cashSessionId: f.sesion.id } }),
      ).toBe(2);
      expect(await tx.inventoryMovement.count({ where: org })).toBe(2);
      expect(
        (await tx.productLot.findUniqueOrThrow({ where: { id: f.lot.id } }))
          .quantity,
      ).toBe(98);
    }),
    70_000,
  );

  it(
    "si el 127 de ARCA tiene otro total queda en revisión, sin frenar a otra farmacia",
    caso(async (tx) => {
      const f = await conElUltimoEn126(tx);
      f.arca.estado.envio = "no-llega";
      const cajaA = await f.vender();
      f.arca.estado.envio = "ok";
      // Mientras tanto otro programa usó el 127 en el mismo punto de venta.
      f.arca.deOtroSistema(11, 127);
      const cajaB = await f.vender();
      const dudosa = await f.factura(cajaA.id);
      expect(await f.procesar(cajaA.id)).toMatchObject({
        status: "REVIEW",
        number: 127,
        cae: null,
      });
      expect((await f.factura(cajaA.id)).detail).toContain("999.99");

      // La caja B espera; la cola no insiste con ninguna de las dos.
      const masTarde = () => Date.now() + 60 * 60_000;
      expect(
        (
          await f.cola.procesarPendientes({
            organizationId: f.org.id,
            ahora: masTarde,
          })
        ).intentados,
      ).toBe(0);
      expect((await f.factura(cajaB.id)).status).toBe("QUEUED");
      expect(f.envios()).toBe(1);

      // Otra farmacia, con el mismo número de punto, sigue facturando.
      const otra = await farmaciaQueFactura(tx, { cuit: CUIT_B, punto: PUNTO });
      const venta = await otra.vender();
      expect(await otra.factura(venta.id)).toMatchObject({
        status: "AUTHORIZED",
        number: 1,
      });

      // Lo resuelve alguien con permiso fiscal, y queda el motivo.
      const motivo = "Vimos en ARCA que lo hizo el sistema anterior";
      await expect(
        f.emision.resolverRevision(f.user.id, f.org.id, dudosa.id, motivo),
      ).rejects.toThrow();
      const encargado = await f.usuario(["FISCAL_MANAGE"]);
      await expect(
        f.emision.resolverRevision(encargado.id, f.org.id, dudosa.id, " "),
      ).rejects.toThrow("qué revisaste");
      expect(
        await f.emision.resolverRevision(
          encargado.id,
          f.org.id,
          dudosa.id,
          motivo,
        ),
      ).toMatchObject({ status: "REJECTED" });
      expect(
        await tx.auditLog.findFirstOrThrow({
          where: { entityId: dudosa.id, action: "REJECTED" },
        }),
      ).toMatchObject({ actorId: encargado.id, after: { motivo } });
      await expect(
        f.emision.resolverRevision(encargado.id, f.org.id, dudosa.id, motivo),
      ).rejects.toThrow("no está en revisión");

      // La serie sigue desde el 128 y la venta original conserva su registro.
      expect(await f.procesar(cajaB.id)).toMatchObject({
        status: "AUTHORIZED",
        number: 128,
      });
      expect(
        await f.sales.requeueInvoice(
          f.user.id,
          f.org.id,
          f.branch.id,
          cajaA.id,
        ),
      ).toMatchObject({ id: dudosa.id, status: "AUTHORIZED", number: 129 });
      expect(
        (await f.intentos(dudosa.id)).map(({ sequence, number, result }) => [
          sequence,
          number,
          result,
        ]),
      ).toEqual([
        [1, 127, "NOT_ISSUED"],
        [2, 129, "AUTHORIZED"],
      ]);
    }),
    70_000,
  );

  it(
    "no numera si ARCA va por un número menor al nuestro y anota si va por uno mayor",
    caso(async (tx) => {
      const f = await farmaciaQueFactura(tx, { cuit: CUIT_A, punto: PUNTO });
      await f.vender();
      const segunda = await f.vender();
      expect((await f.factura(segunda.id)).number).toBe(2);
      f.arca.olvidar(11, 2);
      const frenada = await f.vender();
      expect(await f.factura(frenada.id)).toMatchObject({
        status: "QUEUED",
        number: null,
        detail: DIFERENCIA_DE_NUMERACION,
      });
      expect(f.envios()).toBe(2);
      expect(await f.intentos((await f.factura(frenada.id)).id)).toEqual([]);

      f.arca.deOtroSistema(11, 2);
      f.arca.deOtroSistema(11, 3);
      expect(await f.procesar(frenada.id)).toMatchObject({
        status: "AUTHORIZED",
        number: 4,
      });
      expect(
        (
          await tx.auditLog.findFirstOrThrow({
            where: {
              organizationId: f.org.id,
              action: "SALTO_DE_NUMERACION",
            },
          })
        ).after,
      ).toMatchObject({ ultimoPropio: 2, ultimoEnArca: 3 });
    }),
    70_000,
  );

  it(
    "si falla antes de tener número no manda nada y vuelve sola a la cola",
    caso(async (tx) => {
      const f = await farmaciaQueFactura(tx, { cuit: CUIT_A, punto: PUNTO });
      f.llamadas.mockRejectedValueOnce(new Error("Se cortó la conexión"));
      const venta = await f.vender();
      const enCola = await f.factura(venta.id);
      expect(enCola).toMatchObject({
        status: "QUEUED",
        number: null,
        contentHash: null,
      });
      expect(enCola.detail).toContain("se vuelve a intentar solo");
      expect(f.envios()).toBe(0);
      expect(await f.intentos(enCola.id)).toEqual([]);
      expect(await f.procesar(venta.id)).toMatchObject({
        status: "AUTHORIZED",
        number: 1,
      });
    }),
    70_000,
  );

  it(
    "una respuesta que llega tarde no pisa lo que ya se resolvió",
    caso(async (tx) => {
      const f = await farmaciaQueFactura(tx, { cuit: CUIT_A, punto: PUNTO });
      let contestar!: () => void;
      const demora = new Promise<void>((resolve) => (contestar = resolve));
      let llego!: () => void;
      const enviado = new Promise<void>((resolve) => (llego = resolve));
      let demorado: Parameters<typeof f.arca.call> | null = null;
      f.llamadas.mockImplementation(async (kind, operation, body) => {
        if (operation === "FECAESolicitar" && !demorado) {
          demorado = [kind, operation, body];
          llego();
          await demora;
        }
        return f.arca.call(kind, operation, body);
      });
      f.arca.estado.envio = "ok";
      const vendiendo = f.vender();
      await enviado;
      const doc = await tx.fiscalDocument.findFirstOrThrow({
        where: { organizationId: f.org.id, environment: "PRODUCTION" },
      });
      expect(doc).toMatchObject({ status: "PENDING", number: 1 });

      // Pasan 11 minutos: ARCA dice que el 1 no existe y se libera.
      await envejecer(tx, "FiscalDocument", doc.id);
      expect(await f.procesar(doc.sourceSaleId)).toMatchObject({
        status: "REJECTED",
      });
      // ARCA recién ahora registra aquel pedido, y la farmacia vuelve a emitir.
      await f.arca.call(...demorado!);
      expect(
        await f.sales.requeueInvoice(
          f.user.id,
          f.org.id,
          f.branch.id,
          doc.sourceSaleId,
        ),
      ).toMatchObject({ status: "AUTHORIZED", number: 2 });
      contestar();
      await vendiendo;

      expect(await f.factura(doc.sourceSaleId)).toMatchObject({
        status: "AUTHORIZED",
        number: 2,
        cae: f.arca.caeDe(11, 2),
      });
      expect(
        (await f.intentos(doc.id)).map(({ number, result }) => [
          number,
          result,
        ]),
      ).toEqual([
        [1, "AUTHORIZED"],
        [2, "AUTHORIZED"],
      ]);
      // Queda avisado: ese 1 también tiene CAE y hay que corregirlo.
      expect(
        (
          await tx.auditLog.findFirstOrThrow({
            where: { entityId: doc.id, action: "RESPUESTA_TARDIA" },
          })
        ).after,
      ).toMatchObject({ number: 1, cae: f.arca.caeDe(11, 1) });
    }),
    70_000,
  );

  it(
    "una factura sin confirmar no frena las notas del mismo punto",
    caso(async (tx) => {
      const f = await farmaciaQueFactura(tx, { cuit: CUIT_A, punto: PUNTO });
      const primera = await f.vender();
      f.arca.estado.envio = "no-llega";
      const dudosa = await f.vender();
      expect((await f.factura(dudosa.id)).status).toBe("UNCERTAIN");
      f.arca.estado.envio = "ok";
      const renglon = await tx.saleItem.findFirstOrThrow({
        where: { saleId: primera.id },
      });
      const nota = await f.notas.crear(
        f.user.id,
        f.org.id,
        f.branch.id,
        primera.id,
        {
          requestId: randomUUID(),
          reason: "Se equivocó de producto",
          confirmProduction: true,
          refundMethod: "CASH",
          cashSessionId: f.sesion.id,
          items: [{ saleItemId: renglon.id, quantity: 1, reponer: true }],
        },
      );
      expect(nota.notas[0]?.fiscal).toMatchObject({
        status: "AUTHORIZED",
        voucherType: 13,
        number: 1,
      });
    }),
    70_000,
  );

  it(
    "guarda qué se mandó y qué contestó ARCA, sin permisos ni firmas",
    caso(async (tx) => {
      const f = await farmaciaQueFactura(tx, { cuit: CUIT_A, punto: PUNTO });
      f.arca.estado.envio = "rechaza";
      const venta = await f.vender();
      const doc = await f.factura(venta.id);
      expect(doc.status).toBe("REJECTED");
      const [intento] = await f.intentos(doc.id);
      expect(intento).toMatchObject({
        sequence: 1,
        number: 1,
        result: "REJECTED",
        codes: "10015",
        actorId: f.user.id,
        contentHash: doc.contentHash,
        content: {
          cuit: CUIT_A,
          punto: PUNTO,
          tipo: 11,
          total: "10000",
          neto: "10000",
          iva: "0",
        },
      });
      expect(intento!.finishedAt).not.toBeNull();
      expect(JSON.stringify(intento)).not.toContain("secreta");
      // Lo que ve la web no trae datos internos del motor.
      expect(JSON.stringify(f.emision.present(doc))).not.toContain(
        doc.contentHash,
      );
    }),
    70_000,
  );

  it(
    "la prueba y la real pueden tener el mismo número; dos reales, no",
    caso(async (tx) => {
      const prueba = await farmaciaQueFactura(tx, {
        cuit: CUIT_A,
        punto: PUNTO,
        ambiente: "HOMOLOGATION",
      });
      const real = await farmaciaQueFactura(tx, { cuit: CUIT_A, punto: PUNTO });
      const deReal = await real.factura((await real.vender()).id);
      const deTesteo = await prueba.factura((await prueba.vender()).id);
      expect(deReal).toMatchObject({ status: "AUTHORIZED", number: 1 });
      expect(deTesteo).toMatchObject({ status: "AUTHORIZED", number: 1 });
      expect(real.emision.present(deReal).qrUrl).toContain("arca.gob.ar");
      expect(prueba.emision.present(deTesteo).qrUrl).toBeNull();

      const otra = await real.factura((await real.vender()).id);
      await expect(
        tx.fiscalDocument.update({
          where: { id: otra.id },
          data: { number: 1 },
        }),
      ).rejects.toMatchObject({ code: "P2002" });
    }),
    70_000,
  );
});
