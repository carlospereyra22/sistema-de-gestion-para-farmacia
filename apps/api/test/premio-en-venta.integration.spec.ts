import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { Prisma } from "@prisma/client";

import { JuegosTicketsService } from "../src/accounts/juegos-tickets.service";
import { AppModule } from "../src/app.module";
import { AuditService } from "../src/audit/audit.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { SalesService } from "../src/sales/sales.service";

// Premio de descuento de los juegos canjeado en Ventas (SISTEMA-132): se
// valida con el cliente, descuenta del total, se usa una sola vez y anular la
// venta lo devuelve. Todo dentro de una transacción que se deshace.
describe("Premio de los juegos en una venta", () => {
  let app: TestingModule;
  let prisma: PrismaService;
  beforeAll(async () => {
    process.env.POINTS_EXPIRY_SCHEDULER = "off";
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
    if (
      !["localhost", "127.0.0.1", "::1"].includes(
        new URL(process.env.DATABASE_URL!).hostname,
      )
    )
      throw new Error("Local DB only");
    prisma = app.get(PrismaService);
    await prisma.$connect();
  });
  afterAll(async () => {
    await app?.close();
  });

  it("descuenta el premio del cliente, una sola vez, y vuelve al anular", async () => {
    const rollback = new Error("ROLLBACK_PREMIO");
    await expect(
      prisma.$transaction(
        async (tx) => {
          const org = await tx.organization.create({
            // Juegos es un módulo aparte (SISTEMA-133).
            data: {
              name: "Premio fixture",
              catalogEnabled: true,
              juegosEnabled: true,
            },
          });
          const branch = await tx.branch.create({
            data: { organizationId: org.id, name: "Centro", code: "C" },
          });
          const user = await tx.user.create({
            data: {
              email: randomUUID() + "@example.invalid",
              passwordHash: "test",
            },
          });
          const permisos = await Promise.all(
            [
              "SALE_MANAGE",
              "SALE_DISCOUNT",
              "SALE_PRICE_OVERRIDE",
              "SALE_MANUAL_ITEM",
              "SALE_ACCOUNT",
              "SALE_CANCEL",
              "SALE_RETURN",
              "SALE_READ",
              "PARTY_READ",
            ].map((code) =>
              tx.permission.upsert({
                where: { code },
                create: { code, description: code },
                update: {},
              }),
            ),
          );
          const role = await tx.role.create({
            data: {
              organizationId: org.id,
              name: "Caja",
              code: "TEST",
              permissions: {
                create: permisos.map((p) => ({ permissionId: p.id })),
              },
            },
          });
          await tx.userOrganization.create({
            data: {
              organizationId: org.id,
              userId: user.id,
              roles: { create: { roleId: role.id } },
            },
          });
          const [ana, otro] = await Promise.all(
            ["Ana Pérez", "Otro cliente"].map((name) =>
              tx.customer.create({ data: { organizationId: org.id, name } }),
            ),
          );
          const product = await tx.product.create({
            data: { organizationId: org.id, name: "Protector solar" },
          });
          const list = await tx.priceList.create({
            data: { organizationId: org.id, name: "Precio general" },
          });
          await tx.productPrice.create({
            data: {
              productId: product.id,
              priceListId: list.id,
              amountMinor: 10000n,
            },
          });
          await tx.productLot.create({
            data: {
              organizationId: org.id,
              branchId: branch.id,
              productId: product.id,
              number: "L-1",
              quantity: 50,
              unitCostMinor: 5000n,
            },
          });
          const register = await tx.cashRegister.create({
            data: { branchId: branch.id, name: "Caja" },
          });
          const session = await tx.cashSession.create({
            data: {
              cashRegisterId: register.id,
              openedById: user.id,
              openingAmountMinor: 0n,
            },
          });
          const juego = await tx.juego.create({
            data: {
              organizationId: org.id,
              tipo: "RULETA",
              nombre: "Ruleta",
              activo: true,
              costoTickets: 1,
            },
          });
          const premio = (
            codigo: string,
            tipo: "DESCUENTO_PORCENTAJE" | "DESCUENTO_MONTO" | "REGALO",
            valor: bigint | null,
            venceEn = new Date(Date.now() + 86_400_000),
          ) =>
            tx.juegoJugada.create({
              data: {
                organizationId: org.id,
                juegoId: juego.id,
                customerId: ana!.id,
                requestId: randomUUID(),
                pago: "TICKETS",
                costo: 1,
                premioNombre: "Premio",
                premioTipo: tipo,
                premioValor: valor,
                estado: "PENDIENTE",
                codigo,
                venceEn,
              },
            });
          await premio("AAAA-2222", "DESCUENTO_PORCENTAJE", 1000n); // 10 %
          await premio("BBBB-3333", "REGALO", null);
          await premio(
            "CCCC-4444",
            "DESCUENTO_PORCENTAJE",
            1000n,
            new Date(Date.now() - 1000),
          );

          await premio("DDDD-5555", "DESCUENTO_MONTO", 20000n); // todo el total

          const scoped = new Proxy(tx, {
            get(target, key) {
              return key === "$transaction"
                ? (
                    fn:
                      | ((client: Prisma.TransactionClient) => Promise<unknown>)
                      | Promise<unknown>[],
                  ) => (Array.isArray(fn) ? Promise.all(fn) : fn(tx))
                : Reflect.get(target, key);
            },
          }) as unknown as PrismaService;
          const sales = new SalesService(
            scoped,
            new AuditService(scoped),
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            new JuegosTicketsService(scoped),
          );
          // Dos unidades de $100: el 10 % son $20.
          const vender = (
            customerId: string | undefined,
            extra: { prizeCode?: string; expectedPrizeDiscountMinor?: string },
            cobro = 18000,
          ) =>
            sales.complete(user.id, org.id, branch.id, {
              clientOperationId: randomUUID(),
              customerId,
              items: [{ productId: product.id, quantity: 2 }],
              payments: [
                {
                  method: "CASH",
                  amountMinor: cobro,
                  cashSessionId: session.id,
                },
              ],
              ...extra,
            });

          // De otro cliente, sin cliente, vencido o que no es descuento: no.
          await expect(
            vender(otro!.id, { prizeCode: "AAAA-2222" }),
          ).rejects.toThrow("otro cliente");
          await expect(
            vender(undefined, { prizeCode: "AAAA-2222" }),
          ).rejects.toThrow("elegí al cliente");
          await expect(
            vender(ana!.id, { prizeCode: "CCCC-4444" }),
          ).rejects.toThrow("venció");
          await expect(
            vender(ana!.id, { prizeCode: "BBBB-3333" }),
          ).rejects.toThrow("no es un descuento");
          await expect(
            vender(ana!.id, { prizeCode: "DDDD-5555" }),
          ).rejects.toThrow("cubre toda la compra");
          // Si la cajera vio otro descuento, avisa.
          await expect(
            vender(ana!.id, {
              prizeCode: "AAAA-2222",
              expectedPrizeDiscountMinor: "1000",
            }),
          ).rejects.toThrow("cambió");

          // Con el cliente correcto descuenta $20 (lo tipea como sea).
          const venta = await vender(ana!.id, {
            prizeCode: "aaaa 2222",
            expectedPrizeDiscountMinor: "2000",
          });
          expect(venta.totalMinor).toBe("18000");
          expect(venta).toMatchObject({
            prize: { code: "AAAA-2222", discountMinor: "2000" },
          });
          const usada = await tx.juegoJugada.findFirstOrThrow({
            where: { codigo: "AAAA-2222" },
          });
          expect(usada).toMatchObject({
            estado: "CANJEADO",
            saleId: venta.id,
            descuentoMinor: 2000n,
          });
          // Una sola vez.
          await expect(
            vender(ana!.id, { prizeCode: "AAAA-2222" }),
          ).rejects.toThrow("ya se usó");

          // Anular la venta lo devuelve.
          await sales.cancel(
            user.id,
            org.id,
            branch.id,
            venta.id,
            "Se equivocó de producto",
          );
          expect(
            await tx.juegoJugada.findFirstOrThrow({
              where: { codigo: "AAAA-2222" },
            }),
          ).toMatchObject({ estado: "PENDIENTE", saleId: null });
          throw rollback;
        },
        { timeout: 120000 },
      ),
    ).rejects.toBe(rollback);
  }, 150000);
});
