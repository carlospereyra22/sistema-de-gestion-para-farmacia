import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Test, type TestingModule } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { AuditService } from "../src/audit/audit.service";
import { SupplierPayablesService } from "../src/supplier-payables/supplier-payables.service";
import type { CreditNoteInput } from "../src/supplier-payables/credit-note-rules";
import { documentosDelPeriodo } from "../src/finanzas/contabilidad-documentos";
import { concederDerivados } from "./support/permisos-derivados";

/**
 * Notas de crédito de proveedores (SISTEMA-163): el proveedor facturó el
 * pedido entero y manda la nota por lo que no llegó.
 */
describe("notas de crédito de proveedores (esquema aislado)", () => {
  let app: TestingModule, db: PrismaService;
  const schema = `notas_credito_${randomUUID().replaceAll("-", "")}`;
  beforeAll(async () => {
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Sólo la base local de pruebas");
    url.searchParams.set("schema", schema);
    const result = spawnSync(
      process.execPath,
      [require.resolve("prisma/build/index.js"), "migrate", "deploy"],
      {
        env: { ...process.env, DATABASE_URL: url.toString() },
        timeout: 90000,
        stdio: "pipe",
      },
    );
    if (result.status !== 0)
      throw new Error(
        "No se pudo preparar el esquema: " +
          String(result.stderr).replaceAll(url.toString(), "[database]"),
      );
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
  }, 100000);
  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^notas_credito_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  /** Pidió 10 a $300, llegaron 5 y canceló el resto: faltaron $1.500. */
  async function compraConFaltantes(importeDeuda: string) {
    const org = await db.organization.create({ data: { name: "Farmacia" } });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Central", code: "C" },
    });
    const user = await db.user.create({
      data: {
        email: randomUUID() + "@example.invalid",
        passwordHash: "x",
      },
    });
    const permisos = await db.permission.findMany({
      where: {
        code: { in: ["PAYABLE_READ", "PAYABLE_MANAGE", "PAYABLE_PAY"] },
      },
    });
    const role = await db.role.create({
      data: {
        organizationId: org.id,
        code: "ADMIN",
        name: "Admin",
        permissions: {
          create: permisos.map((p) => ({ permissionId: p.id })),
        },
      },
    });
    await concederDerivados(db, role.id);
    await db.userOrganization.create({
      data: {
        userId: user.id,
        organizationId: org.id,
        displayName: "Operador",
        roles: { create: { roleId: role.id } },
      },
    });
    await db.userBranch.create({
      data: { userId: user.id, branchId: branch.id },
    });
    const supplier = await db.supplier.create({
      data: { organizationId: org.id, name: "Droguería" },
    });
    const product = await db.product.create({
      data: { organizationId: org.id, name: "ACTRON", presentation: "x 10" },
    });
    const purchase = await db.purchase.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        supplierId: supplier.id,
        status: "CANCELLED",
        closedAt: new Date(),
        closedReason: "No llegó el resto",
        items: {
          create: {
            productId: product.id,
            orderedQuantity: 10,
            receivedQuantity: 5,
            cancelledQuantity: 5,
            unitCostMinor: 30000,
          },
        },
      },
    });
    const service = new SupplierPayablesService(db, new AuditService(db));
    const args = [user.id, org.id, branch.id] as const;
    const deuda = await service.create(...args, {
      operationId: randomUUID(),
      supplierId: supplier.id,
      purchaseId: purchase.id,
      documentType: "FACTURA_A",
      pointOfSale: "0003",
      documentNumber: randomUUID().slice(0, 8),
      issuedOn: "2020-03-01",
      amountMinor: importeDeuda,
      dues: [{ dueOn: "2020-04-01", amountMinor: importeDeuda }],
    });
    return { org, service, args, deuda, purchase, product };
  }
  const notaDeFaltantes = (
    productId: string,
    extra: Partial<CreditNoteInput> = {},
  ): CreditNoteInput => ({
    operationId: randomUUID(),
    status: "EXPECTED",
    reason: "MISSING",
    appliesToBalance: true,
    amountMinor: "150000",
    expectedBalanceMinor: "300000",
    items: [
      {
        productId,
        productName: "ACTRON",
        quantity: 5,
        unitCostMinor: "30000",
      },
    ],
    ...extra,
  });

  it("la nota esperada no baja el saldo; cuando llega, sí, y se puede pagar el resto", async () => {
    const f = await compraConFaltantes("300000");
    const antes = await f.service.detail(...f.args, f.deuda.id);
    expect(antes.faltantes).toMatchObject({
      totalMinor: "150000",
      incluidosEnLaDeuda: true,
      nota: null,
    });
    expect(antes.productos).toMatchObject([
      {
        name: "ACTRON",
        presentation: "x 10",
        orderedQuantity: 10,
        quantity: 5,
        cancelledQuantity: 5,
      },
    ]);

    const { id } = await f.service.createCreditNote(
      ...f.args,
      f.deuda.id,
      notaDeFaltantes(f.product.id),
    );
    const esperando = await f.service.detail(...f.args, f.deuda.id);
    expect(esperando.balanceMinor).toBe("300000");
    expect(esperando.expectedCreditMinor).toBe("150000");
    expect(esperando.faltantes?.nota).toMatchObject({ id, status: "EXPECTED" });
    const alCancelar = await f.service.faltantesDeLaCompra(
      ...f.args,
      f.purchase.id,
    );
    expect(alCancelar.deuda?.id).toBe(f.deuda.id);

    await f.service.receiveCreditNote(...f.args, f.deuda.id, id, {
      amountMinor: "150000",
      issuedOn: "2020-03-10",
      pointOfSale: "0003",
      documentNumber: "00000077",
    });
    const llegada = await f.service.detail(...f.args, f.deuda.id);
    expect(llegada.balanceMinor).toBe("150000");
    expect(llegada.creditedMinor).toBe("150000");
    expect(llegada.dues[0]!.balanceMinor).toBe("150000");

    await f.service.pay(...f.args, f.deuda.id, {
      operationId: randomUUID(),
      amountMinor: "150000",
      expectedBalanceMinor: "150000",
      paidOn: "2020-03-15",
      method: "TRANSFER",
    });
    const pagada = await f.service.detail(...f.args, f.deuda.id);
    expect(pagada.balanceMinor).toBe("0");
    expect(pagada.paymentStatus).toBe("PAID");
    expect(pagada.paidMinor).toBe("150000");

    // Anular la nota vuelve a abrir la deuda por lo que acreditaba.
    await f.service.voidCreditNote(
      ...f.args,
      f.deuda.id,
      id,
      "Cargada por error",
    );
    expect((await f.service.detail(...f.args, f.deuda.id)).balanceMinor).toBe(
      "150000",
    );

    // Contabilidad: la nota es la factura al revés, y la anulación la revierte.
    const docs = await db.$transaction((tx) =>
      documentosDelPeriodo(tx, f.org.id, {
        desde: new Date("2020-03-01T03:00:00Z"),
        hasta: new Date("2099-01-01T03:00:00Z"),
        primerDia: "2020-03-01",
        ultimoDia: "2098-12-31",
      }),
    );
    expect(
      docs
        .filter((d) => d.origenId === id)
        .map((d) => d.origenTipo)
        .sort(),
    ).toEqual(["ANULACION_NC_PROVEEDOR", "NOTA_CREDITO_PROVEEDOR"]);
  });

  it("controla el saldo, los datos repetidos y la nota que no descuenta", async () => {
    const f = await compraConFaltantes("150000");
    // Se cargó sólo por lo recibido: los faltantes no están en la deuda.
    expect(
      (await f.service.detail(...f.args, f.deuda.id)).faltantes
        ?.incluidosEnLaDeuda,
    ).toBe(false);
    const recibida = {
      status: "RECEIVED" as const,
      issuedOn: "2020-03-05",
      expectedBalanceMinor: "150000",
    };
    // El saldo que vio la pantalla tiene que ser el de ahora.
    await expect(
      f.service.createCreditNote(
        ...f.args,
        f.deuda.id,
        notaDeFaltantes(f.product.id, {
          ...recibida,
          expectedBalanceMinor: "999",
        }),
      ),
    ).rejects.toThrow("El saldo cambió");
    // Una que descuenta no puede superar el saldo.
    await expect(
      f.service.createCreditNote(
        ...f.args,
        f.deuda.id,
        notaDeFaltantes(f.product.id, { ...recibida, amountMinor: "150001" }),
      ),
    ).rejects.toThrow("supera el saldo");
    // Recibida sin fecha, no.
    await expect(
      f.service.createCreditNote(
        ...f.args,
        f.deuda.id,
        notaDeFaltantes(f.product.id, {
          status: "RECEIVED",
          expectedBalanceMinor: "150000",
        }),
      ),
    ).rejects.toThrow("fecha");

    // Para el control: queda registrada y no toca el saldo.
    const control = notaDeFaltantes(f.product.id, {
      ...recibida,
      appliesToBalance: false,
    });
    const nota = await f.service.createCreditNote(
      ...f.args,
      f.deuda.id,
      control,
    );
    // Reintentar la misma solicitud no duplica; con otros datos, se rechaza.
    expect(
      await f.service.createCreditNote(...f.args, f.deuda.id, control),
    ).toEqual(nota);
    await expect(
      f.service.createCreditNote(...f.args, f.deuda.id, {
        ...control,
        amountMinor: "1",
      }),
    ).rejects.toThrow("otros datos");
    const detalle = await f.service.detail(...f.args, f.deuda.id);
    expect(detalle.balanceMinor).toBe("150000");
    expect(detalle.creditedMinor).toBe("0");
    expect(detalle.creditNotes).toHaveLength(1);
    expect(detalle.creditNotes[0]!.items).toEqual([
      {
        productId: f.product.id,
        productName: "ACTRON",
        quantity: 5,
        unitCostMinor: "30000",
      },
    ]);
    expect(
      await db.auditLog.count({
        where: { entityId: nota.id, action: "CREDIT_NOTE_RECEIVED" },
      }),
    ).toBe(1);
  });
});
