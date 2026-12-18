import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Test, type TestingModule } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { AuditService } from "../src/audit/audit.service";
import { FichasService } from "../src/parties/fichas.service";
import type { CredentialVault } from "../src/fiscal/credential-vault";
import { AvisosTareasService } from "../src/seguimientos/avisos-tareas.service";
import { SeguimientosPanelService } from "../src/seguimientos/panel.service";
import { SeguimientosService } from "../src/seguimientos/seguimientos.service";
import type { WhatsappCliente } from "../src/seguimientos/whatsapp-cliente";
import { WhatsappError } from "../src/seguimientos/whatsapp-cliente";
import { WhatsappService } from "../src/seguimientos/whatsapp.service";
import { SupplierPayablesService } from "../src/supplier-payables/supplier-payables.service";
import { concederDerivados } from "./support/permisos-derivados";

/** Fichas de clientes y proveedores (SISTEMA-163), con las consultas reales. */
describe("fichas de clientes y proveedores (esquema aislado)", () => {
  let app: TestingModule, db: PrismaService;
  const schema = `fichas_${randomUUID().replaceAll("-", "")}`;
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
    if (app && /^fichas_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function farmacia(permisos: string[]) {
    const org = await db.organization.create({ data: { name: "Farmacia" } });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Central", code: "C" },
    });
    // Otra sucursal que el usuario no ve.
    const otra = await db.branch.create({
      data: { organizationId: org.id, name: "Norte", code: "N" },
    });
    const user = await db.user.create({
      data: { email: randomUUID() + "@example.invalid", passwordHash: "x" },
    });
    // Los permisos base los crea el seed, no las migraciones.
    for (const code of permisos)
      await db.permission.upsert({
        where: { code },
        create: { code, description: code },
        update: {},
      });
    const role = await db.role.create({
      data: {
        organizationId: org.id,
        code: "ROL",
        name: "Rol",
        permissions: {
          create: (
            await db.permission.findMany({ where: { code: { in: permisos } } })
          ).map((p) => ({ permissionId: p.id })),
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
    const product = await db.product.create({
      data: { organizationId: org.id, name: "LOSARTAN", presentation: "x 30" },
    });
    // WhatsApp simulado y un cofre que sólo marca lo cifrado.
    const enviarPlantilla = jest.fn(async () => "wamid.1");
    const vault = {
      seal: async (texto: string) => `cifrado:${texto}`,
      open: async (sobre: string) => sobre.replace(/^cifrado:/, ""),
    } as unknown as CredentialVault;
    const whatsapp = new WhatsappService(db, vault, {
      enviarPlantilla,
    } as unknown as WhatsappCliente);
    const panel = new SeguimientosPanelService(db, whatsapp);
    const fichas = new FichasService(
      db,
      new SupplierPayablesService(db, new AuditService(db)),
      panel,
    );
    const tareas = new AvisosTareasService(db, whatsapp);
    return {
      org,
      branch,
      otra,
      user,
      product,
      fichas,
      panel,
      whatsapp,
      tareas,
      enviarPlantilla,
    };
  }

  it("la ficha del cliente cuenta sus compras de las sucursales que ve el usuario", async () => {
    const f = await farmacia(["PARTY_READ", "SALE_READ"]);
    const customer = await db.customer.create({
      data: { organizationId: f.org.id, name: "Ana" },
    });
    const vender = async (
      branchId: string,
      fecha: string,
      cantidad: number,
      status: "COMPLETED" | "CANCELLED" = "COMPLETED",
    ) =>
      db.sale.create({
        data: {
          organizationId: f.org.id,
          branchId,
          customerId: customer.id,
          status,
          totalMinor: 100000 * cantidad,
          completedAt: new Date(`${fecha}T15:00:00Z`),
          items: {
            create: {
              productId: f.product.id,
              quantity: cantidad,
              unitPriceMinor: 100000,
            },
          },
          payments: {
            create: { method: "CASH", amountMinor: 100000 * cantidad },
          },
        },
      });
    await vender(f.branch.id, "2026-09-01", 1);
    await vender(f.branch.id, "2026-10-01", 2);
    await vender(f.branch.id, "2026-10-15", 9, "CANCELLED");
    await vender(f.otra.id, "2026-11-01", 5);

    const ficha = await f.fichas.fichaCliente(f.user.id, f.org.id, customer.id);
    expect(ficha.puedeVerVentas).toBe(true);
    if (!("resumen" in ficha)) throw new Error("Debería ver las ventas");
    // Ni la anulada ni la de la sucursal que no ve.
    expect(ficha.resumen).toMatchObject({
      compras: 2,
      totalMinor: "300000",
      unidades: 3,
      ultimaCompra: "2026-10-01",
      frecuenciaDias: 30,
    });
    expect(ficha.productos?.[0]).toMatchObject({
      name: "LOSARTAN",
      presentation: "x 30",
      compras: 2,
      cadaDias: 30,
    });
    expect(ficha.ventas?.items[0]).toMatchObject({
      branchName: "Central",
      totalMinor: "200000",
      pagos: ["CASH"],
      renglones: [{ name: "LOSARTAN", quantity: 2, totalMinor: "200000" }],
    });
    expect(ficha.cuentaCorriente).toBeNull();
  });

  async function venta(
    f: { org: { id: string }; branch: { id: string }; product: { id: string } },
    customerId: string,
    completedAt: Date,
  ) {
    await db.sale.create({
      data: {
        organizationId: f.org.id,
        branchId: f.branch.id,
        customerId,
        status: "COMPLETED",
        totalMinor: 100000,
        completedAt,
        items: {
          create: {
            productId: f.product.id,
            quantity: 1,
            unitPriceMinor: 100000,
          },
        },
      },
    });
  }
  const haceDias = (dias: number, desde = Date.now()) =>
    new Date(desde - dias * 86_400_000);

  it("los seguimientos dicen cuándo le toca, cuánto hay y quién puede cambiarlos", async () => {
    const f = await farmacia([
      "PARTY_READ",
      "PARTY_MANAGE",
      "SALE_READ",
      "INVENTORY_READ",
    ]);
    const customer = await db.customer.create({
      data: { organizationId: f.org.id, name: "PEREZ, ROSA" },
    });
    const seguimientos = new SeguimientosService(db);
    // Hace 40 días compró su losartán y lo toma cada 30: se le pasó.
    await venta(f, customer.id, haceDias(40));
    // 6 en la sucursal que ve y 50 en la que no.
    for (const [branchId, quantity] of [
      [f.branch.id, 6],
      [f.otra.id, 50],
    ] as const)
      await db.productLot.create({
        data: {
          organizationId: f.org.id,
          branchId,
          productId: f.product.id,
          number: "L1",
          quantity,
          unitCostMinor: 50000n,
        },
      });
    const { id } = await seguimientos.crear(f.user.id, f.org.id, customer.id, {
      productId: f.product.id,
      everyDays: 30,
      startsOn: "2020-01-01",
      notes: "Hipertensión",
      message: "Hola {cliente}, te guardamos {producto}.",
    });
    await expect(
      seguimientos.crear(f.user.id, f.org.id, customer.id, {
        productId: f.product.id,
        everyDays: 15,
      }),
    ).rejects.toThrow("Ya tiene un seguimiento de ese producto");

    let lista = await f.panel.lista(f.user.id, f.org.id);
    expect(lista).toMatchObject({ puedeCambiar: true, puedeConfigurar: false });
    expect(lista.seguimientos).toEqual([
      expect.objectContaining({
        id,
        name: "LOSARTAN",
        customer: expect.objectContaining({
          name: "PEREZ, ROSA",
          whatsapp: false,
        }),
        everyDays: 30,
        notes: "Hipertensión",
        mensaje: "Hola Rosa, te guardamos LOSARTAN.",
        stock: 6,
        estado: "ATRASADO",
        dias: -10,
        avisado: false,
      }),
    ]);
    // La ficha sólo dice cuántos hay y cuántos avisar.
    const ficha = await f.fichas.fichaCliente(f.user.id, f.org.id, customer.id);
    expect(ficha).toMatchObject({
      puedeCambiarSeguimientos: true,
      seguimientos: { activos: 1, paraAvisar: 1, productos: [f.product.id] },
    });

    // Avisado a mano: ya no está para avisar.
    await f.panel.avisado(f.user.id, f.org.id, id, "Hola Rosa");
    lista = await f.panel.lista(f.user.id, f.org.id);
    expect(lista.seguimientos[0]).toMatchObject({
      avisado: true,
      ultimoAviso: { canal: "MANUAL", estado: "ENVIADO" },
    });

    await seguimientos.cambiar(f.user.id, f.org.id, customer.id, id, {
      everyDays: 60,
      quantity: 2,
      message: null,
    });
    lista = await f.panel.lista(f.user.id, f.org.id, customer.id);
    expect(lista.seguimientos[0]).toMatchObject({
      everyDays: 60,
      quantity: 2,
      message: null,
      mensaje: expect.stringContaining("Hola Rosa! Te escribimos de Farmacia"),
      estado: "AL_DIA",
      dias: 20,
    });
    await expect(
      seguimientos.cambiar(f.user.id, f.org.id, customer.id, id, {
        endsOn: "2019-12-31",
      }),
    ).rejects.toThrow("no puede terminar antes de empezar");

    await seguimientos.terminar(f.user.id, f.org.id, customer.id, id);
    lista = await f.panel.lista(f.user.id, f.org.id);
    expect(lista.seguimientos).toEqual([]);
    // Terminado no se borra: queda con quién y cuándo, y se puede volver a cargar.
    expect(
      await db.customerFollowUp.findUnique({ where: { id } }),
    ).toMatchObject({ active: false, endedById: f.user.id });
    await seguimientos.crear(f.user.id, f.org.id, customer.id, {
      productId: f.product.id,
      everyDays: 30,
    });
    expect(
      await db.auditLog.count({
        where: { organizationId: f.org.id, entityType: "CustomerFollowUp" },
      }),
    ).toBe(4);
  });

  it("sugiere lo que compra en 3 días distintos y se puede descartar", async () => {
    const f = await farmacia(["PARTY_READ", "PARTY_MANAGE", "SALE_READ"]);
    const [ana, beto] = await Promise.all(
      ["Ana", "Beto"].map((name) =>
        db.customer.create({ data: { organizationId: f.org.id, name } }),
      ),
    );
    // Ana: 3 días distintos cada 25 días (dos ventas el último día).
    for (const dias of [52, 27, 2, 2]) await venta(f, ana!.id, haceDias(dias));
    // Beto: dos ventas el mismo día y otra: son 2 días, no alcanza.
    for (const dias of [30, 30, 5]) await venta(f, beto!.id, haceDias(dias));

    let { sugeridos } = await f.panel.sugeridos(f.user.id, f.org.id);
    expect(sugeridos).toEqual([
      expect.objectContaining({
        customer: expect.objectContaining({ name: "Ana" }),
        productId: f.product.id,
        compras: 3,
        cadaDias: 25,
        dias: 23,
      }),
    ]);
    await f.panel.descartar(f.user.id, f.org.id, ana!.id, f.product.id);
    ({ sugeridos } = await f.panel.sugeridos(f.user.id, f.org.id));
    expect(sugeridos).toEqual([]);
  });

  it("WhatsApp: guarda el token cifrado y no lo devuelve", async () => {
    const f = await farmacia(["PARTY_READ", "ORGANIZATION_MANAGE"]);
    const base = { mensaje: "Hola {cliente}", diasAntes: 2, hora: 9 };
    await expect(
      f.whatsapp.guardar(f.user.id, f.org.id, { ...base, automatico: true }),
    ).rejects.toThrow("cargá el número, el token y la plantilla");
    const vista = await f.whatsapp.guardar(f.user.id, f.org.id, {
      ...base,
      automatico: true,
      phoneNumberId: "123456",
      token: "secreto",
      plantilla: "aviso_seguimiento",
    });
    expect(vista).toMatchObject({
      automatico: true,
      tokenCargado: true,
      cuentaCompleta: true,
      diasAntes: 2,
    });
    expect(JSON.stringify(vista)).not.toContain("secreto");
    expect(
      await db.whatsappConfig.findUnique({
        where: { organizationId: f.org.id },
      }),
    ).toMatchObject({ encryptedToken: "cifrado:secreto" });
  });

  it("el worker avisa solo una vez a los que aceptaron, a la hora elegida", async () => {
    const f = await farmacia([
      "PARTY_READ",
      "PARTY_MANAGE",
      "ORGANIZATION_MANAGE",
    ]);
    await f.whatsapp.guardar(f.user.id, f.org.id, {
      mensaje: "Hola {cliente}, te toca {producto}.",
      diasAntes: 1,
      hora: 10,
      automatico: true,
      phoneNumberId: "123456",
      token: "secreto",
      plantilla: "aviso_seguimiento",
    });
    // Las 11 de Argentina de hoy.
    const ahora = new Date(
      `${new Date().toISOString().slice(0, 10)}T14:00:00Z`,
    );
    const seguimientos = new SeguimientosService(db);
    const clientes = await Promise.all(
      ["Rosa Gomez", "Luis Diaz", "Eva Paz"].map((name) =>
        db.customer.create({
          data: {
            organizationId: f.org.id,
            name,
            billingPhone: "+54 9 376 412-3456",
          },
        }),
      ),
    );
    // Rosa aceptó y se le pasó; Luis no aceptó; Eva aceptó pero le falta.
    for (const [cliente, dias, acepto] of [
      [clientes[0]!, 40, true],
      [clientes[1]!, 40, false],
      [clientes[2]!, 10, true],
    ] as const) {
      await venta(f, cliente.id, haceDias(dias, ahora.getTime()));
      await seguimientos.crear(f.user.id, f.org.id, cliente.id, {
        productId: f.product.id,
        everyDays: 30,
        startsOn: "2020-01-01",
        autoNotify: acepto,
      });
    }
    // A las 9 todavía no.
    expect(
      await f.tareas.procesar(new Date(ahora.getTime() - 2 * 3_600_000)),
    ).toBe(0);
    // Dos copias del worker a la vez: sale uno solo.
    await Promise.all([f.tareas.procesar(ahora), f.tareas.procesar(ahora)]);
    expect(f.enviarPlantilla).toHaveBeenCalledTimes(1);
    expect(f.enviarPlantilla).toHaveBeenCalledWith(
      expect.objectContaining({
        token: "secreto",
        para: "5493764123456",
        plantilla: "aviso_seguimiento",
        texto: "Hola Rosa, te toca LOSARTAN.",
      }),
    );
    await f.tareas.procesar(ahora);
    expect(f.enviarPlantilla).toHaveBeenCalledTimes(1);
    expect(
      await db.customerFollowUpNotice.findMany({
        where: { organizationId: f.org.id },
      }),
    ).toEqual([
      expect.objectContaining({
        channel: "AUTOMATICO",
        status: "ENVIADO",
        externalId: "wamid.1",
        customerId: clientes[0]!.id,
      }),
    ]);

    // Si Meta rechaza por límite, se reintenta en otra vuelta.
    const eva = await db.customerFollowUp.findFirstOrThrow({
      where: { customerId: clientes[2]!.id },
    });
    await db.customerFollowUp.update({
      where: { id: eva.id },
      data: { everyDays: 10 },
    });
    f.enviarPlantilla.mockRejectedValueOnce(
      new WhatsappError("Demasiados mensajes", false, true),
    );
    await f.tareas.procesar(ahora);
    expect(
      await db.customerFollowUpNotice.findFirstOrThrow({
        where: { followUpId: eva.id },
      }),
    ).toMatchObject({ status: "FALLIDO", attempts: 1 });
    // Pasaron 20 minutos (la base anota la hora real).
    await db.$executeRaw`UPDATE "CustomerFollowUpNotice" SET "updatedAt" = ${new Date(ahora.getTime() - 60_000)} WHERE "followUpId" = ${eva.id}::uuid`;
    await f.tareas.procesar(new Date(ahora.getTime() + 20 * 60_000));
    expect(
      await db.customerFollowUpNotice.findFirstOrThrow({
        where: { followUpId: eva.id },
      }),
    ).toMatchObject({ status: "ENVIADO", attempts: 2 });
  });

  it("sin PARTY_MANAGE ve los seguimientos pero no los cambia", async () => {
    const f = await farmacia(["PARTY_READ"]);
    const customer = await db.customer.create({
      data: { organizationId: f.org.id, name: "Luis" },
    });
    await expect(
      new SeguimientosService(db).crear(f.user.id, f.org.id, customer.id, {
        productId: f.product.id,
        everyDays: 30,
      }),
    ).rejects.toThrow("No tenés permiso para cambiar los seguimientos");
    await expect(
      f.panel.descartar(f.user.id, f.org.id, customer.id, f.product.id),
    ).rejects.toThrow("No tenés permiso");
    const ficha = await f.fichas.fichaCliente(f.user.id, f.org.id, customer.id);
    expect(ficha).toMatchObject({
      puedeCambiarSeguimientos: false,
      seguimientos: { activos: 0, paraAvisar: 0 },
    });
  });

  it("sin permiso de ventas muestra sólo lo demás", async () => {
    const f = await farmacia(["PARTY_READ"]);
    const customer = await db.customer.create({
      data: { organizationId: f.org.id, name: "Beto" },
    });
    const ficha = await f.fichas.fichaCliente(f.user.id, f.org.id, customer.id);
    expect(ficha).toMatchObject({ puedeVerVentas: false });
    expect("ventas" in ficha).toBe(false);
  });

  it("la ficha del proveedor suma compras, deudas, pagos y notas de crédito", async () => {
    const f = await farmacia([
      "PARTY_READ",
      "PURCHASE_READ",
      "PAYABLE_READ",
      "PAYABLE_MANAGE",
      "PAYABLE_PAY",
    ]);
    const supplier = await db.supplier.create({
      data: { organizationId: f.org.id, name: "Droguería" },
    });
    const purchase = await db.purchase.create({
      data: {
        organizationId: f.org.id,
        branchId: f.branch.id,
        supplierId: supplier.id,
        status: "PARTIALLY_RECEIVED",
        reference: "2133",
        items: {
          create: {
            productId: f.product.id,
            orderedQuantity: 10,
            receivedQuantity: 5,
            unitCostMinor: 30000,
          },
        },
      },
    });
    const deudas = new SupplierPayablesService(db, new AuditService(db));
    const args = [f.user.id, f.org.id, f.branch.id] as const;
    const deuda = await deudas.create(...args, {
      operationId: randomUUID(),
      supplierId: supplier.id,
      purchaseId: purchase.id,
      documentType: "FACTURA_A",
      pointOfSale: "0003",
      documentNumber: "00000001",
      issuedOn: "2020-01-01",
      amountMinor: "300000",
      dues: [{ dueOn: "2020-02-01", amountMinor: "300000" }],
    });
    await deudas.pay(...args, deuda.id, {
      operationId: randomUUID(),
      amountMinor: "100000",
      expectedBalanceMinor: "300000",
      paidOn: "2020-01-15",
      method: "TRANSFER",
    });
    await deudas.createCreditNote(...args, deuda.id, {
      operationId: randomUUID(),
      status: "EXPECTED",
      reason: "MISSING",
      appliesToBalance: true,
      amountMinor: "150000",
      expectedBalanceMinor: "200000",
    });

    const ficha = await f.fichas.fichaProveedor(
      f.user.id,
      f.org.id,
      supplier.id,
    );
    expect(ficha.compras).toMatchObject({
      porRecibir: 1,
      resumen: { compras: 1, totalMinor: "150000", unidades: 5 },
      lista: {
        total: 1,
        items: [
          {
            reference: "2133",
            status: "PARTIALLY_RECEIVED",
            pedidoMinor: "300000",
            recibidoMinor: "150000",
          },
        ],
      },
    });
    expect(ficha.cuenta).toMatchObject({
      saldoMinor: "200000",
      vencidoMinor: "200000",
      notasEsperadasMinor: "150000",
      deudasAbiertas: 1,
    });
    expect(ficha.cuenta?.pagos).toHaveLength(1);
    expect(ficha.cuenta?.notas[0]).toMatchObject({ status: "EXPECTED" });
  });
});
