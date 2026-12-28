import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { Prisma } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { AuditService } from "../src/audit/audit.service";
import { AccountsService } from "../src/accounts/accounts.service";
import { JuegosTicketsService } from "../src/accounts/juegos-tickets.service";
import { PuntosService } from "../src/accounts/puntos.service";
import { SalesService } from "../src/sales/sales.service";
import { NotasCreditoService } from "../src/sales/notas-credito.service";
import { EmisionFiscalService } from "../src/fiscal/emision-fiscal.service";
import { CatalogoOnlineService } from "../src/catalogo-online/catalogo-online.service";
import { NotasFiscalesService } from "../src/fiscal/notas-fiscales.service";

// Puntos de clientes (SISTEMA-129): suma por lo cobrado en cualquier
// sucursal, cuenta corriente al cobrarse, canje como descuento, anulación,
// nota de crédito, pausa, pedido del catálogo y vencimiento. Todo dentro de
// una transacción que se deshace.
describe("Puntos de clientes", () => {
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

  it("suma, canjea, revierte y vence con un solo saldo para todas las sucursales", async () => {
    const rollback = new Error("ROLLBACK_PUNTOS");
    await expect(
      prisma.$transaction(
        async (tx) => {
          const org = await tx.organization.create({
            data: {
              name: "Puntos fixture",
              pointsEnabled: true,
              catalogEnabled: true,
            },
          });
          const [centro, norte] = await Promise.all(
            ["CENTRO", "NORTE"].map((code) =>
              tx.branch.create({
                data: { organizationId: org.id, name: code, code },
              }),
            ),
          );
          const user = await tx.user.create({
            data: {
              email: randomUUID() + "@example.invalid",
              passwordHash: "test",
            },
          });
          const permissions = await tx.permission.findMany({
            where: {
              code: {
                in: [
                  "SALE_MANAGE",
                  "SALE_DISCOUNT",
                  "SALE_PRICE_OVERRIDE",
                  "SALE_MANUAL_ITEM",
                  "SALE_ACCOUNT",
                  "SALE_CANCEL",
                  "SALE_RETURN",
                  "SALE_READ",
                  "ACCOUNT_MANAGE",
                  "ACCOUNT_COLLECT",
                  "ACCOUNT_READ",
                  "ORGANIZATION_MANAGE",
                  "CATALOGO_ONLINE_MANAGE",
                  "POINTS_MANAGE",
                  "MERCADO_PAGO_MANAGE",
                  "FISCAL_MANAGE",
                  "PARTY_READ",
                ],
              },
            },
          });
          const role = await tx.role.create({
            data: {
              organizationId: org.id,
              name: "Dueño",
              code: "TEST",
              permissions: {
                create: permissions.map((p) => ({ permissionId: p.id })),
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
          // Ve los pedidos de sus sucursales (SISTEMA-173).
          await tx.userBranch.createMany({
            data: [centro!, norte!].map((b) => ({
              userId: user.id,
              branchId: b.id,
            })),
          });
          const customer = await tx.customer.create({
            data: {
              organizationId: org.id,
              name: "Cliente fiel",
              creditEnabled: true,
              creditLimitMinor: null,
            },
          });
          const product = await tx.product.create({
            data: { organizationId: org.id, name: "Ibuprofeno" },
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
          const sesiones = new Map<string, string>();
          for (const branch of [centro!, norte!]) {
            await tx.productLot.create({
              data: {
                organizationId: org.id,
                branchId: branch.id,
                productId: product.id,
                number: "L-" + branch.code,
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
            sesiones.set(branch.id, session.id);
          }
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
          const audit = new AuditService(scoped);
          const puntos = new PuntosService(scoped, audit);
          const tickets = new JuegosTicketsService(scoped);
          const accounts = new AccountsService(scoped, audit, puntos);
          const sales = new SalesService(
            scoped,
            audit,
            undefined,
            undefined,
            accounts,
            puntos,
            tickets,
          );
          const notas = new NotasCreditoService(
            scoped,
            audit,
            sales,
            accounts,
            app.get(EmisionFiscalService),
            app.get(NotasFiscalesService),
            puntos,
            undefined,
            tickets,
          );
          const saldo = async () =>
            (await puntos.saldoDe(scoped, org.id, customer.id)).saldo;
          const vender = (
            branchId: string,
            cantidad: number,
            pagos: { method: "CASH" | "ACCOUNT"; amountMinor: number }[],
            extra: {
              pointsToRedeem?: number;
              expectedPointsDiscountMinor?: string;
              catalogOrderId?: string;
              clientOperationId?: string;
            } = {},
          ) =>
            sales.complete(user.id, org.id, branchId, {
              clientOperationId: extra.clientOperationId ?? randomUUID(),
              customerId: customer.id,
              items: [{ productId: product.id, quantity: cantidad }],
              payments: pagos.map((pago) => ({
                ...pago,
                ...(pago.method === "CASH"
                  ? { cashSessionId: sesiones.get(branchId) }
                  : {}),
              })),
              ...extra,
            });

          {
            // Sin configurar no suma (el módulo está habilitado pero la
            // farmacia todavía no lo configuró).
            const antes = await vender(centro!.id, 1, [
              { method: "CASH", amountMinor: 10000 },
            ]);
            expect(antes.pointsEarned).toBe(0);
            expect(await saldo()).toBe(0);

            await puntos.guardarConfiguracion(user.id, org.id, {
              paused: false,
              posActive: true,
              catalogActive: true,
              earnMode: "PERCENT",
              earnPercentBps: 1000,
              earnStepMinor: null,
              pointValueMinor: "100",
              minRedeemPoints: 0,
              maxRedeemPercentBps: 5000,
              expiryMonths: 6,
            });

            await tx.organization.update({
              where: { id: org.id },
              data: { juegosEnabled: true },
            });
            await tx.juegosConfiguracion.create({
              data: {
                organizationId: org.id,
                ticketsActivos: true,
                ticketCadaMinor: 10000n,
                ticketsEnFarmacia: true,
              },
            });

            // 1. Efectivo en Centro: 10 % de $200 = 20 puntos de $1.
            const operacion = randomUUID();
            const efectivo = await vender(
              centro!.id,
              2,
              [{ method: "CASH", amountMinor: 20000 }],
              { clientOperationId: operacion },
            );
            expect(efectivo.pointsEarned).toBe(20);
            expect(efectivo).toMatchObject({
              points: { earned: 20, redeemed: 0, balance: 20 },
            });
            // Reintento de la misma venta: no suma dos veces.
            await vender(
              centro!.id,
              2,
              [{ method: "CASH", amountMinor: 20000 }],
              {
                clientOperationId: operacion,
              },
            );
            expect(await saldo()).toBe(20);

            // 2. Mixta en Norte: sólo la parte en efectivo suma ahora.
            await vender(norte!.id, 2, [
              { method: "CASH", amountMinor: 10000 },
              { method: "ACCOUNT", amountMinor: 10000 },
            ]);
            expect(await saldo()).toBe(30);

            // 3. Cobro de la cuenta corriente: suma al cobrarse.
            const cobro = await accounts.pay(
              user.id,
              org.id,
              norte!.id,
              customer.id,
              10000,
              "CASH",
              undefined,
              sesiones.get(norte!.id),
              randomUUID(),
            );
            expect(cobro).toMatchObject({
              points: { earned: 10, balance: 40 },
            });

            // 4. Canje en Centro: 20 puntos = $20 de descuento, que se
            // reparte en los renglones; suma por lo que pagó ($80 → 8).
            await expect(
              vender(centro!.id, 1, [{ method: "CASH", amountMinor: 8000 }], {
                pointsToRedeem: 20,
                expectedPointsDiscountMinor: "1500",
              }),
            ).rejects.toMatchObject({ status: 409 });
            const canje = await vender(
              centro!.id,
              1,
              [{ method: "CASH", amountMinor: 8000 }],
              { pointsToRedeem: 20, expectedPointsDiscountMinor: "2000" },
            );
            expect(canje).toMatchObject({
              totalMinor: "8000",
              pointsRedeemed: 20,
              pointsDiscountMinor: "2000",
              pointsEarned: 8,
            });
            expect(
              canje.items.reduce(
                (suma, item) => suma + BigInt(item.pointsDiscountMinor),
                0n,
              ),
            ).toBe(2000n);
            expect(await saldo()).toBe(28);
            // Más del tope (50 % de $100 = 50 puntos) o del saldo: no.
            await expect(
              vender(centro!.id, 1, [{ method: "CASH", amountMinor: 7100 }], {
                pointsToRedeem: 29,
              }),
            ).rejects.toThrow("no tiene esos puntos");

            // 5. Anular el canje: vuelven los 20 y se van los 8.
            await sales.cancel(user.id, org.id, centro!.id, canje.id, "Error");
            expect(await saldo()).toBe(40);

            // 6. Nota de crédito por 1 de las 2 unidades de la primera venta:
            // se revierte la mitad de lo sumado.
            const renglon = await tx.saleItem.findFirstOrThrow({
              where: { saleId: efectivo.id },
            });
            await notas.crear(user.id, org.id, centro!.id, efectivo.id, {
              requestId: randomUUID(),
              reason: "Devolución",
              items: [{ saleItemId: renglon.id, quantity: 1, reponer: true }],
              refundMethod: "CASH",
              cashSessionId: sesiones.get(centro!.id),
            });
            expect(await saldo()).toBe(30);
            // Los tickets de juego también: de 2 queda 1, y nada más sin
            // devoluciones nuevas (SISTEMA-216).
            const ticketsDeLaVenta = async () =>
              (
                await tx.juegoTicketMovimiento.aggregate({
                  where: { saleId: efectivo.id },
                  _sum: { tickets: true },
                })
              )._sum.tickets;
            expect(await ticketsDeLaVenta()).toBe(1);
            await tickets.revertirVenta(scoped, {
              org: org.id,
              branchId: centro!.id,
              saleId: efectivo.id,
              actorId: user.id,
              porDevolucion: true,
            });
            expect(await ticketsDeLaVenta()).toBe(1);

            // 7. Pedido del catálogo con puntos apartados: el disponible baja
            // y la venta del pedido los usa aunque no estén "libres".
            const portal = await tx.catalogPortalUser.create({
              data: {
                organizationId: org.id,
                customerId: customer.id,
                name: "Cliente",
                email: randomUUID() + "@example.invalid",
                passwordHash: "x",
              },
            });
            const pedido = await tx.catalogOrder.create({
              data: {
                organizationId: org.id,
                branchId: centro!.id,
                number: 1,
                customerId: customer.id,
                portalUserId: portal.id,
                status: "CONFIRMED",
                delivery: "PICKUP",
                priceListId: list.id,
                totalMinor: 10000n,
                requestId: randomUUID(),
                requestHash: "x",
                pointsReserved: 25,
              },
            });
            expect(
              await puntos.saldoDe(scoped, org.id, customer.id),
            ).toMatchObject({ saldo: 30, reservado: 25, disponible: 5 });
            await expect(
              vender(centro!.id, 1, [{ method: "CASH", amountMinor: 9000 }], {
                pointsToRedeem: 10,
              }),
            ).rejects.toThrow("no tiene esos puntos");
            const delPedido = await vender(
              centro!.id,
              1,
              [{ method: "CASH", amountMinor: 7500 }],
              { pointsToRedeem: 25, catalogOrderId: pedido.id },
            );
            expect(delPedido).toMatchObject({
              catalogOrderId: pedido.id,
              pointsRedeemed: 25,
              pointsEarned: 7,
            });
            expect(
              await tx.customerPointsMovement.findFirst({
                where: { saleId: delPedido.id, type: "EARN" },
              }),
            ).toMatchObject({ channel: "CATALOG" });
            expect(
              await puntos.saldoDe(scoped, org.id, customer.id),
            ).toMatchObject({ saldo: 12, reservado: 0 });
            await expect(
              vender(centro!.id, 1, [{ method: "CASH", amountMinor: 10000 }], {
                catalogOrderId: pedido.id,
              }),
            ).rejects.toThrow("ya se vendió");

            // 7b. Pedido con forma de pago: al entregarlo se registra la venta
            // sola, en la caja abierta, con los puntos apartados.
            const gestion = new CatalogoOnlineService(scoped, sales, puntos);
            const conPago = async (
              number: number,
              paymentMethod: "CASH" | "ACCOUNT",
              pointsReserved: number,
            ) =>
              tx.catalogOrder.create({
                data: {
                  organizationId: org.id,
                  branchId: centro!.id,
                  number,
                  customerId: customer.id,
                  portalUserId: portal.id,
                  status: "CONFIRMED",
                  delivery: "PICKUP",
                  priceListId: list.id,
                  totalMinor: 10000n,
                  requestId: randomUUID(),
                  requestHash: "x",
                  pointsReserved,
                  paymentMethod,
                  items: {
                    create: {
                      productId: product.id,
                      productName: "Ibuprofeno",
                      quantity: 1,
                      unitPriceMinor: 10000n,
                      totalMinor: 10000n,
                    },
                  },
                },
              });
            const efectivoCatalogo = await conPago(2, "CASH", 10);
            const entregado = await gestion.decidir(
              user.id,
              org.id,
              efectivoCatalogo.id,
              "entregar",
              { expectedStatus: "CONFIRMED" },
            );
            expect(entregado.status).toBe("DELIVERED");
            const ventaCatalogo = await tx.sale.findFirstOrThrow({
              where: { catalogOrderId: efectivoCatalogo.id },
              include: { payments: true },
            });
            expect(ventaCatalogo).toMatchObject({
              totalMinor: 9000n,
              pointsRedeemed: 10,
              pointsEarned: 9,
            });
            expect(ventaCatalogo.payments[0]).toMatchObject({
              method: "CASH",
              amountMinor: 9000n,
              cashSessionId: sesiones.get(centro!.id),
            });
            expect(await saldo()).toBe(11);
            // Ya vendido: el POS no lo ofrece para vender a mano.
            expect(
              (await puntos.cliente(user.id, org.id, customer.id))
                .pedidosCatalogo,
            ).toEqual([]);
            // A cuenta corriente: deuda al entregar, los puntos al cobrarla.
            const aCuenta = await conPago(3, "ACCOUNT", 0);
            await gestion.decidir(user.id, org.id, aCuenta.id, "entregar", {
              expectedStatus: "CONFIRMED",
            });
            const ventaCuenta = await tx.sale.findFirstOrThrow({
              where: { catalogOrderId: aCuenta.id },
            });
            expect(ventaCuenta.pointsEarned).toBe(0);
            expect(
              await tx.customerAccountMovement.findFirst({
                where: { saleId: ventaCuenta.id, type: "DEBIT" },
              }),
            ).toMatchObject({ amountMinor: 10000n });
            expect(await saldo()).toBe(11);

            // 8. Pausa: no suma ni canjea; el saldo queda.
            await puntos.guardarConfiguracion(user.id, org.id, {
              paused: true,
              posActive: true,
              catalogActive: true,
              earnMode: "PER_AMOUNT",
              earnStepMinor: "100000",
              pointValueMinor: "100",
              minRedeemPoints: 0,
              maxRedeemPercentBps: 5000,
              expiryMonths: 6,
            });
            const pausada = await vender(norte!.id, 1, [
              { method: "CASH", amountMinor: 10000 },
            ]);
            expect(pausada.pointsEarned).toBe(0);
            await expect(
              vender(norte!.id, 1, [{ method: "CASH", amountMinor: 9000 }], {
                pointsToRedeem: 10,
              }),
            ).rejects.toThrow("pausa");
            expect(await saldo()).toBe(11);

            // 9. Vencimiento: pasados los 6 meses no queda nada.
            const vencidos = await puntos.vencer(
              new Date(Date.now() + 200 * 24 * 60 * 60 * 1000),
            );
            expect(vencidos).toBeGreaterThan(0);
            expect(await saldo()).toBe(0);

            // Ajuste manual con motivo, en la ficha.
            await puntos.ajustar(user.id, org.id, customer.id, {
              points: 15,
              note: "Bienvenida",
            });
            // La respuesta se perdió y vuelve a llegar: resta una sola vez.
            const repetido = {
              points: -5,
              note: "Corrección",
              requestId: randomUUID(),
            };
            for (const saldo of [10, 10])
              expect(
                await puntos.ajustar(user.id, org.id, customer.id, repetido),
              ).toEqual({ id: repetido.requestId, saldo });
            await puntos.ajustar(user.id, org.id, customer.id, {
              points: 5,
              note: "Bienvenida",
            });
            const ficha = await puntos.cliente(user.id, org.id, customer.id);
            expect(ficha).toMatchObject({ saldo: 15, disponible: 15 });
            expect(ficha.movimientos[0]).toMatchObject({
              type: "ADJUSTMENT",
              points: 5,
            });
          }
          throw rollback;
        },
        { timeout: 120000 },
      ),
    ).rejects.toBe(rollback);
  });
});
