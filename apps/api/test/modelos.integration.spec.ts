import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { CatalogService } from "../src/catalog/catalog.service";
import {
  ModelosService,
  type AltaDeModelo,
} from "../src/catalog/modelos.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";

// Talles y colores (SISTEMA-184): cada combinación es un producto común de su
// modelo, y el alta se guarda entera o no se guarda nada.
describe("modelos con talles y colores (esquema aislado)", () => {
  let app: TestingModule;
  let db: PrismaService;
  const schema = `modelos_${randomUUID().replaceAll("-", "")}`;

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
        timeout: 90_000,
        stdio: "pipe",
      },
    );
    if (result.status !== 0) throw new Error("No se pudo preparar el esquema");
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
  }, 100_000);

  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^modelos_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function fixture(
    permisos = [
      "CATALOG_READ",
      "CATALOG_MANAGE",
      "CATALOG_PRICE",
      "INVENTORY_MANAGE",
      "COST_READ",
    ],
    modulosApagados = ["MEDICAMENTOS"],
  ) {
    const org = await db.organization.create({
      data: { name: "Pañalera", modulosApagados },
    });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Centro", code: "CEN" },
    });
    const user = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "x" },
    });
    const codigos = await Promise.all(
      permisos.map((code) =>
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
        code: "ROL",
        name: "Rol",
        permissions: { create: codigos.map((p) => ({ permissionId: p.id })) },
      },
    });
    await db.userOrganization.create({
      data: {
        organizationId: org.id,
        userId: user.id,
        displayName: "Ana",
        roles: { create: { roleId: role.id } },
      },
    });
    await db.userBranch.create({
      data: { userId: user.id, branchId: branch.id },
    });
    const catalogo = new CatalogService(db);
    const modelos = new ModelosService(db, catalogo);
    const alta = (cambio: Partial<AltaDeModelo> = {}): AltaDeModelo => ({
      id: randomUUID(),
      nombre: "Body manga larga",
      priceMinor: 900000,
      manualCostMinor: 400000,
      unitCostMinor: 400000,
      branchId: branch.id,
      combinaciones: [
        { talle: "0-3 meses", color: "Blanco", quantity: 4 },
        { talle: "0-3 meses", color: "Rosa", quantity: 2, priceMinor: 950000 },
        { talle: "3-6 meses", color: "Rosa" },
      ],
      ...cambio,
    });
    return {
      org,
      branch,
      user,
      catalogo,
      alta,
      crear: (datos: AltaDeModelo) => modelos.crear(user.id, org.id, datos),
      editar: (
        id: string,
        datos: Parameters<ModelosService["editar"]>[3],
        organizationId = org.id,
      ) => modelos.editar(user.id, organizationId, id, datos),
      proponer: (cantidad: number) =>
        modelos.proponerCodigos(user.id, org.id, cantidad),
      ver: (id: string) => modelos.ver(user.id, org.id, id, branch.id),
      buscar: (texto?: string) =>
        catalogo.buscarProductos(user.id, org.id, {
          branchId: branch.id,
          texto,
          agrupar: true,
        }),
      productos: () =>
        db.product.findMany({
          where: { organizationId: org.id },
          orderBy: { name: "asc" },
          include: { prices: true, barcodes: true },
        }),
    };
  }

  it("crea un producto por combinación, con su nombre, precio y stock", async () => {
    const f = await fixture();
    const datos = f.alta();
    const { id, productos } = await f.crear(datos);
    expect(productos).toHaveLength(3);
    const guardados = await f.productos();
    expect(guardados.map((p) => [p.name, p.prices[0]?.amountMinor])).toEqual([
      ["Body manga larga · Talle 0-3 meses · Blanco", 900000n],
      ["Body manga larga · Talle 0-3 meses · Rosa", 950000n],
      ["Body manga larga · Talle 3-6 meses · Rosa", 900000n],
    ]);
    expect(guardados.every((p) => p.sinLote && p.sinVencimiento)).toBe(true);
    expect(guardados.every((p) => p.modeloId === id)).toBe(true);
    expect(
      (await f.ver(id)).combinaciones.map((c) => c.disponible).sort(),
    ).toEqual([0, 2, 4]);
    expect(
      await db.inventoryMovement.count({ where: { organizationId: f.org.id } }),
    ).toBe(2);
    // Reintentar el mismo envío no carga dos veces; con otros datos, 409.
    expect((await f.crear(datos)).productos).toHaveLength(3);
    await expect(f.crear({ ...datos, nombre: "Otro" })).rejects.toThrow(
      "ya se guardó",
    );
    expect(await f.productos()).toHaveLength(3);
  });

  it("dos envíos a la vez del mismo alta cargan uno solo", async () => {
    const f = await fixture();
    const datos = f.alta();
    const [a, b] = await Promise.all([f.crear(datos), f.crear(datos)]);
    expect(a.id).toBe(b.id);
    expect(await f.productos()).toHaveLength(3);
  });

  it("no guarda nada si un código ya es de otro producto", async () => {
    const f = await fixture();
    await f.catalogo.create(f.user.id, f.org.id, {
      name: "Mamadera",
      barcode: "7791234567898",
      priceMinor: 1000,
    });
    await expect(
      f.crear(
        f.alta({
          combinaciones: [
            { talle: "1" },
            { talle: "2", barcode: "7791234567898" },
          ],
        }),
      ),
    ).rejects.toThrow("Mamadera");
    expect(await f.productos()).toHaveLength(1);
    expect(
      await db.productoModelo.count({ where: { organizationId: f.org.id } }),
    ).toBe(0);
  });

  it("guarda el código interno que se mostró y el costo propio de un talle", async () => {
    const f = await fixture();
    const [uno, dos] = await f.proponer(2);
    expect(uno!.code).not.toBe(dos!.code);
    const { id } = await f.crear(
      f.alta({
        generarCodigos: true,
        combinaciones: [
          { talle: "1", productId: uno!.productId, quantity: 1 },
          {
            talle: "2",
            productId: dos!.productId,
            quantity: 1,
            costMinor: 450000,
            priceMinor: 990000,
          },
        ],
      }),
    );
    const guardadas = (await f.ver(id)).combinaciones;
    expect(guardadas.map((c) => [c.productId, c.codigoInterno])).toEqual(
      expect.arrayContaining([
        [uno!.productId, uno!.code],
        [dos!.productId, dos!.code],
      ]),
    );
    const costos = new Map(
      (await f.productos()).map((p) => [p.talle, p.manualCostMinor]),
    );
    expect([costos.get("1"), costos.get("2")]).toEqual([400000n, 450000n]);
  });

  it("una farmacia, o quien no carga stock, no puede", async () => {
    const farmacia = await fixture(undefined, []);
    await expect(farmacia.crear(farmacia.alta())).rejects.toThrow(
      "no venden medicamentos",
    );
    const sinStock = await fixture(["CATALOG_MANAGE", "COST_READ"]);
    await expect(sinStock.crear(sinStock.alta())).rejects.toThrow("permiso");
    const sinCosto = await fixture();
    await expect(
      sinCosto.crear(sinCosto.alta({ unitCostMinor: undefined })),
    ).rejects.toThrow("falta el costo");
  });

  it("cambia el nombre en todas, un precio en una y suma un talle", async () => {
    const f = await fixture();
    const { id, productos } = await f.crear(f.alta());
    const rosa = productos.find((p) => p.color === "Rosa")!;
    await f.editar(id, {
      nombre: "Body largo",
      cambios: [{ productId: rosa.id, priceMinor: 990000, barcode: "111" }],
      nuevas: [{ talle: "6-9 meses", color: "Rosa", quantity: 5 }],
      branchId: f.branch.id,
      unitCostMinor: 410000,
      generarCodigos: true,
    });
    const guardados = await f.productos();
    expect(guardados).toHaveLength(4);
    expect(guardados.every((p) => p.name.startsWith("Body largo · "))).toBe(
      true,
    );
    const cambiado = guardados.find((p) => p.id === rosa.id)!;
    expect(cambiado.prices[0]?.amountMinor).toBe(990000n);
    expect(cambiado.barcodes[0]?.code).toBe("111");
    const nuevo = guardados.find((p) => p.talle === "6-9 meses")!;
    expect(nuevo.prices[0]?.amountMinor).toBe(900000n);
    expect(nuevo.manualCostMinor).toBe(400000n);
    expect(nuevo.barcodes[0]?.kind).toBe("INTERNAL");
    // Mandarlo otra vez no lo duplica.
    await expect(
      f.editar(id, { nuevas: [{ talle: "6-9 meses", color: "rosa" }] }),
    ).rejects.toThrow("ya está en el modelo");
  });

  it("una combinación vendida y eliminada se puede volver a cargar (SISTEMA-220)", async () => {
    const f = await fixture();
    const { id, productos } = await f.crear(f.alta());
    const vieja = productos.find(
      (p) => p.talle === "0-3 meses" && p.color === "Rosa",
    )!;
    const otraVez = {
      nuevas: [{ talle: "0-3 Meses", color: "rosa", quantity: 5 }],
      unitCostMinor: 400000,
      branchId: f.branch.id,
      generarCodigos: true,
    };
    // Mientras está cargada no se repite.
    await expect(f.editar(id, otraVez)).rejects.toThrow("ya está en el modelo");
    // Agotada, con lotes y movimientos: al eliminarla la ficha queda guardada.
    await db.productLot.updateMany({
      where: { productId: vieja.id },
      data: { quantity: 0 },
    });
    await f.catalogo.eliminarProducto(f.user.id, f.org.id, vieja.id, 0);
    const movimientos = await db.inventoryMovement.count({
      where: { productId: vieja.id },
    });

    const { productos: nuevos } = await f.editar(id, otraVez);
    expect(nuevos).toHaveLength(1);
    expect(nuevos[0]!.id).not.toBe(vieja.id);
    const { combinaciones } = await f.ver(id);
    expect(combinaciones).toHaveLength(3);
    expect(
      combinaciones.find((c) => c.productId === nuevos[0]!.id),
    ).toMatchObject({ activo: true, disponible: 5 });
    // La vieja conserva nombre e historial, y sigue eliminada.
    expect(
      await db.product.findUniqueOrThrow({
        where: { id: vieja.id },
        include: { branchStates: true },
      }),
    ).toMatchObject({
      name: "Body manga larga · Talle 0-3 meses · Rosa",
      active: false,
      modeloId: null,
      talle: null,
      color: null,
      branchStates: [{ status: "DELETED" }],
    });
    expect(
      await db.inventoryMovement.count({ where: { productId: vieja.id } }),
    ).toBe(movimientos);
    // Y otra vez cargada, no se repite.
    await expect(f.editar(id, otraVez)).rejects.toThrow("ya está en el modelo");
  });

  it("eliminada en una sola sucursal, sigue siendo la misma combinación", async () => {
    const f = await fixture();
    await db.branch.create({
      data: { organizationId: f.org.id, name: "Norte", code: "NOR" },
    });
    const { id, productos } = await f.crear(f.alta());
    await db.productBranchState.create({
      data: {
        organizationId: f.org.id,
        branchId: f.branch.id,
        productId: productos[2]!.id,
        status: "DELETED",
      },
    });
    await expect(
      f.editar(id, {
        nuevas: [{ talle: productos[2]!.talle!, color: productos[2]!.color! }],
      }),
    ).rejects.toThrow("ya está en el modelo");
  });

  it("el nombre de una combinación no se cambia suelto ni pasa a medicamento", async () => {
    const f = await fixture();
    const { productos } = await f.crear(f.alta());
    const editar = (cambio: Parameters<CatalogService["updateProduct"]>[3]) =>
      f.catalogo.updateProduct(f.user.id, f.org.id, productos[0]!.id, cambio);
    await expect(editar({ name: "Otro" })).rejects.toThrow("Talles y colores");
    await expect(editar({ isMedication: true })).rejects.toThrow("medicamento");
    await editar({
      name: "Body manga larga · Talle 0-3 meses · Blanco",
      isMedication: false,
      priceMinor: 880000,
    });
  });

  it("no toca modelos de otra empresa", async () => {
    const f = await fixture();
    const otra = await fixture();
    const { id } = await f.crear(f.alta());
    await expect(otra.editar(id, { nombre: "Ajeno" })).rejects.toThrow(
      "no está disponible",
    );
    await expect(otra.ver(id)).rejects.toThrow("no está disponible");
    await expect(otra.crear(f.alta({ id }))).rejects.toThrow("ya se guardó");
  });

  it("en Ventas el modelo ocupa un renglón con el stock de todas", async () => {
    const f = await fixture();
    await f.catalogo.create(f.user.id, f.org.id, {
      name: "Babero",
      priceMinor: 1000,
    });
    expect((await f.buscar()).grupos).toBeUndefined();
    const { id } = await f.crear(f.alta());
    const todo = await f.buscar();
    expect(todo.total).toBe(2);
    expect(todo.items).toHaveLength(2);
    expect(todo.grupos).toEqual([
      {
        productId: todo.items[1]!.id,
        modeloId: id,
        nombre: "Body manga larga",
        combinaciones: 3,
        disponible: 6,
        variosPrecios: true,
      },
    ]);
    // Por color quedan dos; por talle y color, una sola: se muestra ésa.
    expect((await f.buscar("body rosa")).grupos).toHaveLength(1);
    const una = await f.buscar("body rosa 3-6");
    expect(una.grupos).toEqual([]);
    expect(una.items[0]).toMatchObject({
      talle: "3-6 meses",
      color: "Rosa",
      modelo: { nombre: "Body manga larga" },
    });
  });
});
