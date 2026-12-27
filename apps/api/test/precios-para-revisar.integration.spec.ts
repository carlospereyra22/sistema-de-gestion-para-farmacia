import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Test, type TestingModule } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { AuditService } from "../src/audit/audit.service";
import { CatalogService } from "../src/catalog/catalog.service";
import { PreciosParaRevisarService } from "../src/catalog/precios-para-revisar.service";
import { PriceListUpdates } from "../src/catalog/price-list-updates";
import type { EnvironmentService } from "../src/config/environment.service";
import { InventoryService } from "../src/inventory/inventory.service";
import { PrismaService } from "../src/prisma/prisma.service";

// SISTEMA-161: un ingreso más caro de un producto cuyo precio no sigue al PVP
// queda para revisar; mantener el margen sube el Precio general y las otras
// listas que tienen el producto en la misma proporción.
describe("precios para revisar por aumento de costo (esquema aislado)", () => {
  let app: TestingModule;
  let db: PrismaService;
  const schema = `precios_revisar_${randomUUID().replaceAll("-", "")}`;
  beforeAll(async () => {
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Local test DB only");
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
      throw new Error("Could not prepare isolated schema");
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
  }, 100000);
  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^precios_revisar_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function fixture() {
    const org = await db.organization.create({ data: { name: "Farmacia" } });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Centro", code: "CEN" },
    });
    const usuario = async (codigos: string[]) => {
      const user = await db.user.create({
        data: { email: `${randomUUID()}@example.invalid`, passwordHash: "t" },
      });
      const permisos = await Promise.all(
        codigos.map((code) =>
          db.permission.upsert({
            where: { code },
            update: {},
            create: { code, description: code },
          }),
        ),
      );
      const role = await db.role.create({
        data: {
          organizationId: org.id,
          code: randomUUID(),
          name: "Prueba",
          permissions: {
            create: permisos.map((p) => ({ permissionId: p.id })),
          },
        },
      });
      await db.userOrganization.create({
        data: {
          organizationId: org.id,
          userId: user.id,
          roles: { create: { roleId: role.id } },
        },
      });
      await db.userBranch.create({
        data: { userId: user.id, branchId: branch.id },
      });
      return user.id;
    };
    const dueño = await usuario([
      "INVENTORY_MANAGE",
      "CATALOG_PRICE",
      "COST_READ",
    ]);
    const sinCostos = await usuario(["CATALOG_PRICE"]);
    const general = await db.priceList.create({
      data: { organizationId: org.id, name: "Precio general" },
    });
    const mayorista = await db.priceList.create({
      data: { organizationId: org.id, name: "Mayorista" },
    });
    const shampoo = await db.product.create({
      data: { organizationId: org.id, name: "Shampoo", saleUnit: "UNIT" },
    });
    const vinculado = await db.product.create({
      data: {
        organizationId: org.id,
        name: "Ibuprofeno",
        isMedication: true,
        externalReferenceSource: "official",
        externalReferenceName: "IBUPROFENO",
        externalReferencePriceMinor: 500000n,
      },
    });
    await db.productPrice.createMany({
      data: [
        {
          productId: shampoo.id,
          priceListId: general.id,
          amountMinor: 1675000n,
        },
        {
          productId: shampoo.id,
          priceListId: mayorista.id,
          amountMinor: 1500000n,
        },
        {
          productId: vinculado.id,
          priceListId: general.id,
          amountMinor: 500000n,
        },
      ],
    });
    const inventario = new InventoryService(db, new AuditService(db));
    const revisar = new PreciosParaRevisarService(db, new CatalogService(db));
    const ingreso = (productId: string, lote: string, costo: number) =>
      inventario.receive(dueño, {
        organizationId: org.id,
        branchId: branch.id,
        productId,
        supplierId: null,
        lotNumber: lote,
        quantity: 5,
        unitCostMinor: costo,
      });
    const precio = async (lista: string, producto: string) =>
      (
        await db.productPrice.findUnique({
          where: {
            productId_priceListId: { productId: producto, priceListId: lista },
          },
        })
      )?.amountMinor ?? null;
    return {
      org: org.id,
      dueño,
      sinCostos,
      general: general.id,
      mayorista: mayorista.id,
      shampoo: shampoo.id,
      vinculado: vinculado.id,
      ingreso,
      revisar,
      precio,
      db,
    };
  }

  it("avisa sólo cuando sube el costo de lo que no sigue al PVP", async () => {
    const f = await fixture();
    await f.ingreso(f.shampoo, "A", 1139000);
    await f.ingreso(f.vinculado, "A", 300000);
    // La primera compra no tiene costo anterior: no avisa.
    expect((await f.revisar.cantidad(f.dueño, f.org)).cantidad).toBe(0);
    await f.ingreso(f.shampoo, "B", 1200000);
    await f.ingreso(f.vinculado, "B", 400000);
    await f.ingreso(f.shampoo, "C", 1252900);
    const filas = await f.revisar.listar(f.dueño, f.org);
    expect(filas).toHaveLength(1);
    // Un renglón por producto: el primer "antes" y el último "después".
    expect(filas[0]).toMatchObject({
      productId: f.shampoo,
      anteriorMinor: "1139000",
      nuevoMinor: "1252900",
      aumentoBps: 1000,
      precioGeneralMinor: "1675000",
      propuestoMinor: "1842500",
    });
    // Sin permiso de costos sólo viaja cuánto subió.
    const [ciego] = await f.revisar.listar(f.sinCostos, f.org);
    expect(ciego).toMatchObject({ anteriorMinor: null, aumentoBps: 1000 });
    // Si el costo vuelve a lo de antes, se cierra solo.
    await f.ingreso(f.shampoo, "D", 1100000);
    expect((await f.revisar.cantidad(f.dueño, f.org)).cantidad).toBe(0);
  }, 60000);

  it("mantener el margen sube el Precio general y la otra lista; repetir no duplica", async () => {
    const f = await fixture();
    await f.ingreso(f.shampoo, "A", 1139000);
    await f.ingreso(f.shampoo, "B", 1252900);
    const [fila] = await f.revisar.listar(f.dueño, f.org);
    const pedido = {
      requestId: randomUUID(),
      items: [
        {
          id: fila!.id,
          accion: "AJUSTAR" as const,
          expectedGeneralMinor: "1675000",
        },
      ],
    };
    const hecho = await f.revisar.resolver(f.dueño, f.org, pedido);
    expect(hecho.listas).toEqual([{ nombre: "Mayorista", productos: 1 }]);
    expect(await f.precio(f.general, f.shampoo)).toBe(1842500n);
    expect(await f.precio(f.mayorista, f.shampoo)).toBe(1650000n);
    expect(await f.revisar.resolver(f.dueño, f.org, pedido)).toMatchObject({
      repetido: true,
    });
    expect(await f.precio(f.general, f.shampoo)).toBe(1842500n);
    expect((await f.revisar.cantidad(f.dueño, f.org)).cantidad).toBe(0);
  }, 60000);

  it("dejar el precio no lo cambia y el precio visto viejo se rechaza", async () => {
    const f = await fixture();
    await f.ingreso(f.shampoo, "A", 1000000);
    await f.ingreso(f.shampoo, "B", 1100000);
    const [fila] = await f.revisar.listar(f.dueño, f.org);
    await expect(
      f.revisar.resolver(f.dueño, f.org, {
        requestId: randomUUID(),
        items: [{ id: fila!.id, accion: "DEJAR", expectedGeneralMinor: "1" }],
      }),
    ).rejects.toThrow("Los precios cambiaron");
    await f.revisar.resolver(f.dueño, f.org, {
      requestId: randomUUID(),
      items: [
        { id: fila!.id, accion: "DEJAR", expectedGeneralMinor: "1675000" },
      ],
    });
    expect(await f.precio(f.general, f.shampoo)).toBe(1675000n);
    expect(await f.precio(f.mayorista, f.shampoo)).toBe(1500000n);
    expect((await f.revisar.cantidad(f.dueño, f.org)).cantidad).toBe(0);
  }, 60000);

  it("cuenta los que cada usuario no vio (SISTEMA-209)", async () => {
    const f = await fixture();
    const sinVer = async (usuario: string) =>
      (await f.revisar.cantidad(usuario, f.org)).sinVer;
    expect(await sinVer(f.dueño)).toBe(0);
    await f.ingreso(f.shampoo, "A", 1139000);
    await f.ingreso(f.shampoo, "B", 1200000);
    expect(await sinVer(f.dueño)).toBe(1);
    // Abrir la pestaña lo marca visto sólo para quien la abrió: sigue pendiente.
    await f.revisar.marcarVistos(f.dueño, f.org);
    expect(await f.revisar.cantidad(f.dueño, f.org)).toMatchObject({
      cantidad: 1,
      sinVer: 0,
    });
    expect(await sinVer(f.sinCostos)).toBe(1);
    // Otra compra más cara de lo mismo vuelve a avisar.
    await f.ingreso(f.shampoo, "C", 1252900);
    expect(await sinVer(f.dueño)).toBe(1);
    await f.revisar.marcarVistos(f.dueño, f.org);
    // Los que no se actualizan solos no tienen fecha: se compara cuántos había.
    const congelado = (nombre: string) =>
      f.db.product.create({
        data: {
          organizationId: f.org,
          name: nombre,
          isMedication: true,
          externalReferenceSource: "preciosderemedios",
          externalReferenceName: nombre,
          externalReferencePriceMinor: 1000000n,
        },
      });
    const magnesio = await congelado("MAGNESIO");
    expect(await sinVer(f.dueño)).toBe(1);
    await f.revisar.marcarVistos(f.dueño, f.org);
    expect(await sinVer(f.dueño)).toBe(0);
    // Uno se resuelve y después aparece otro: ese otro es nuevo.
    await f.db.product.update({
      where: { id: magnesio.id },
      data: { active: false },
    });
    expect(await sinVer(f.dueño)).toBe(0);
    await congelado("ZINC");
    expect(await sinVer(f.dueño)).toBe(1);
  }, 60000);

  it("una compra en $0 no es costo: manda el costo a mano", async () => {
    const f = await fixture();
    // Stock de muestra cargado en $0 y el costo escrito a mano después.
    await f.ingreso(f.shampoo, "MUESTRA", 0);
    await f.db.product.update({
      where: { id: f.shampoo },
      data: { manualCostMinor: 1000000n },
    });
    await f.ingreso(f.shampoo, "A", 1100000);
    const [fila] = await f.revisar.listar(f.dueño, f.org);
    expect(fila).toMatchObject({
      anteriorMinor: "1000000",
      nuevoMinor: "1100000",
      propuestoMinor: "1842500",
    });
  }, 60000);

  it("en el Precio general se baja un vinculado y sigue al PVP con su proporción", async () => {
    const f = await fixture();
    const listas = new PriceListUpdates(f.db, new CatalogService(f.db));
    await listas.save(f.dueño, f.org, f.general, {
      requestId: randomUUID(),
      changes: [
        {
          productId: f.vinculado,
          expectedMinor: "500000",
          amountMinor: "450000",
        },
        {
          productId: f.shampoo,
          expectedMinor: "1675000",
          amountMinor: "1700000",
        },
      ],
    });
    expect(await f.precio(f.general, f.vinculado)).toBe(450000n);
    expect(await f.precio(f.general, f.shampoo)).toBe(1700000n);
    const [vinculado, shampoo] = await Promise.all(
      [f.vinculado, f.shampoo].map((id) =>
        f.db.product.findUniqueOrThrow({ where: { id } }),
      ),
    );
    // El vinculado sigue al PVP con su proporción (SISTEMA-205); el de margen
    // no cambia de tipo.
    expect(vinculado!.priceManual).toBe(false);
    expect(vinculado!.aumentoPrecioMinor).toBe(450000n);
    expect(vinculado!.aumentoPvpMinor).toBe(
      vinculado!.externalReferencePriceMinor,
    );
    expect(shampoo!.priceManual).toBe(false);
  }, 60000);

  it("un vinculado a Precios de Remedios se lista, avisa si sube el costo y queda a mano (SISTEMA-165)", async () => {
    const f = await fixture();
    const congelado = await f.db.product.create({
      data: {
        organizationId: f.org,
        name: "Magnesio",
        isMedication: true,
        externalReferenceSource: "preciosderemedios",
        externalReferenceName: "MAGNESIO",
        externalReferencePriceMinor: 1000000n,
        prices: { create: { priceListId: f.general, amountMinor: 1000000n } },
      },
    });
    const link = "https://preciosderemedios.com.ar/result/?busqueda=magnesio";
    await f.db.medicineCatalogItem.createMany({
      data: [
        { presentation: "", referenceUrl: link },
        { presentation: "comp.x 30", referenceUrl: `${link}&combo=otra` },
      ].map((ficha) => ({
        ...ficha,
        externalKey: `ab-${randomUUID()}`,
        name: "MAGNESIO",
        priceSource: "preciosderemedios",
        priceMinor: 1000000n,
      })),
    });
    const lista = await f.revisar.sinActualizar(f.dueño, f.org);
    expect(lista.priceListId).toBe(f.general);
    expect(lista.productos).toMatchObject([
      { productId: congelado.id, precioGeneralMinor: "1000000", link },
    ]);
    expect(await f.revisar.cantidad(f.dueño, f.org)).toMatchObject({
      cantidad: 0,
      sinActualizar: 1,
    });
    await f.ingreso(congelado.id, "A", 500000);
    await f.ingreso(congelado.id, "B", 550000);
    const [fila] = await f.revisar.listar(f.dueño, f.org);
    expect(fila).toMatchObject({
      productId: congelado.id,
      propuestoMinor: "1100000",
    });
    await f.revisar.resolver(f.dueño, f.org, {
      requestId: randomUUID(),
      items: [
        { id: fila!.id, accion: "AJUSTAR", expectedGeneralMinor: "1000000" },
      ],
    });
    expect(await f.precio(f.general, congelado.id)).toBe(1100000n);
    expect(await f.revisar.cantidad(f.dueño, f.org)).toMatchObject({
      cantidad: 0,
      sinActualizar: 0,
    });
  }, 60000);

  it("avisa de un oficial que el padrón dejó de traer (SISTEMA-168)", async () => {
    const f = await fixture();
    const crear = (name: string, codigo: string | null) =>
      f.db.product.create({
        data: {
          organizationId: f.org,
          name,
          isMedication: true,
          externalReferenceSource: "official",
          externalReferenceName: name,
          externalReferencePresentation: "x 60 unid.",
          externalReferenceBarcode: codigo,
          externalReferencePriceMinor: 1000000n,
          prices: { create: { priceListId: f.general, amountMinor: 1000000n } },
        },
      });
    const porNombre = await crear("SALIO UPL", null);
    const porCodigo = await crear("OTRO NOMBRE", "7798187300084");
    await crear("SIGUE", null);
    const ficha = (name: string, dias: number, codigo: string) =>
      f.db.medicineCatalogItem.create({
        data: {
          externalKey: `ab-${randomUUID()}`,
          name,
          presentation: "x 60 unid.",
          priceSource: "official",
          priceMinor: 1000000n,
          priceCheckedAt: new Date(Date.now() - dias * 24 * 3600_000),
          barcodes: { create: { barcode: codigo } },
        },
      });
    await ficha("SALIO UPL", 5, "7798187300084");
    await ficha("SIGUE", 0, "7798187300053");
    const lista = await f.revisar.sinActualizar(f.dueño, f.org);
    expect(lista.productos.map((p) => p.productId).sort()).toEqual(
      [porNombre.id, porCodigo.id].sort(),
    );
  }, 60000);

  it("lo recién visto no vuelve a contar como nuevo por el minuto que se reusa (SISTEMA-210)", async () => {
    const f = await fixture();
    await f.db.product.create({
      data: {
        organizationId: f.org,
        name: "Zolom",
        isMedication: true,
        externalReferenceSource: "listas",
        externalReferenceName: "ZOLOM",
        externalReferencePresentation: "",
        externalReferencePriceMinor: 1000n,
        saleUnit: "BOX",
      },
    });
    // El contador lee la base antes de que la ficha quede trabada.
    expect(await f.revisar.cantidad(f.dueño, f.org)).toMatchObject({
      sinActualizar: 0,
      sinVer: 0,
    });
    await f.db.medicineCatalogItem.create({
      data: {
        externalKey: "trabada",
        name: "ZOLOM",
        presentation: "",
        priceSource: "listas",
        priceMinor: 1000n,
        referenceUrl: "https://siafar.com/precios/pdf/",
        reviewReason: "PRUEBA",
      },
    });
    await f.revisar.marcarVistos(f.dueño, f.org);
    const visto = () =>
      f.db.preciosRevisarVistos.findFirstOrThrow({
        where: { organizationId: f.org, userId: f.dueño },
      });
    expect((await visto()).sinActualizarVistos).toBe(1);
    expect(await f.revisar.cantidad(f.dueño, f.org)).toMatchObject({
      sinActualizar: 1,
      sinVer: 0,
    });
    expect((await visto()).sinActualizarVistos).toBe(1);
  }, 60000);

  it("avisa si hace más de un día que no se aplica el padrón (SISTEMA-165)", async () => {
    const f = await fixture();
    const atraso = async () =>
      (await f.revisar.cantidad(f.dueño, f.org)).padronAtrasadoDesde;
    expect(await atraso()).toBeNull();
    const vieja = new Date(Date.now() - 30 * 3600_000);
    const corrida = { trigger: "SCHEDULED", status: "SUCCEEDED" };
    await f.db.priceRefreshRun.create({
      data: { ...corrida, startedAt: vieja, snapshotRows: 16000 },
    });
    // Una corrida que no pudo leer el padrón no cuenta.
    await f.db.priceRefreshRun.create({
      data: { trigger: "SCHEDULED", status: "PARTIAL" },
    });
    expect(await atraso()).toBe(vieja.toISOString());
    await f.db.priceRefreshRun.create({
      data: { ...corrida, snapshotRows: 16000 },
    });
    expect(await atraso()).toBeNull();
    // SIAFAR sin actualizar también avisa (SISTEMA-166).
    await f.db.medicineCatalogItem.create({
      data: {
        externalKey: "siafar-vieja",
        name: "ZOLOM",
        presentation: "x 30",
        priceSource: "listas",
        priceMinor: 1000n,
        referenceUrl: "https://siafar.com/precios/pdf/",
        priceCheckedAt: vieja,
      },
    });
    // El contador reusa un minuto lo que leyó de la base común (SISTEMA-210).
    expect(await atraso()).toBeNull();
    const otroProceso = new PreciosParaRevisarService(
      f.db,
      new CatalogService(f.db),
    );
    expect(
      (await otroProceso.cantidad(f.dueño, f.org)).padronAtrasadoDesde,
    ).toBe(vieja.toISOString());
  }, 60000);
});
