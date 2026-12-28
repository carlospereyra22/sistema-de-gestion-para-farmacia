import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { CatalogService } from "../src/catalog/catalog.service";
import { PriceListUpdates } from "../src/catalog/price-list-updates";
import { StockMinimosService } from "../src/inventory/stock-minimos.service";

// SISTEMA-177: Productos busca, filtra, cuenta y pagina en el servidor con las
// mismas reglas que tenía el navegador.
describe("buscar productos en el servidor (esquema aislado)", () => {
  let app: TestingModule;
  let db: PrismaService;
  let catalogo: CatalogService;
  const schema = `buscar_productos_${randomUUID().replaceAll("-", "")}`;
  const org = randomUUID();
  const ajena = randomUUID();
  const sucursal = randomUUID();
  const usuario = randomUUID();
  const ids: Record<string, string> = {};
  let padre = "";

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Sólo base local de desarrollo");
    url.searchParams.set("schema", schema);
    const result = spawnSync(
      process.execPath,
      [require.resolve("prisma/build/index.js"), "migrate", "deploy"],
      {
        env: { ...process.env, DATABASE_URL: url.toString() },
        timeout: 120000,
        stdio: "pipe",
      },
    );
    if (result.status !== 0)
      throw new Error("No se pudo preparar el esquema aislado");
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
    app = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(db)
      .compile();
    catalogo = app.get(CatalogService);

    await db.organization.createMany({
      data: [
        { id: org, name: "Farmacia" },
        { id: ajena, name: "Otra" },
      ],
    });
    await db.branch.create({
      data: { id: sucursal, organizationId: org, name: "Central", code: "C" },
    });
    await db.user.create({
      data: {
        id: usuario,
        email: `${usuario}@example.invalid`,
        passwordHash: "x",
      },
    });
    const permiso = await db.permission.upsert({
      where: { code: "CATALOG_READ" },
      update: {},
      create: { code: "CATALOG_READ", description: "CATALOG_READ" },
    });
    const rol = await db.role.create({
      data: {
        organizationId: org,
        code: "MOSTRADOR",
        name: "Mostrador",
        permissions: { create: [{ permissionId: permiso.id }] },
      },
    });
    await db.userOrganization.create({
      data: {
        organizationId: org,
        userId: usuario,
        roles: { create: { roleId: rol.id } },
      },
    });
    await db.userBranch.create({
      data: { userId: usuario, branchId: sucursal },
    });

    padre = (
      await db.category.create({
        data: { organizationId: org, name: "Medicamentos" },
      })
    ).id;
    const hija = await db.category.create({
      data: { organizationId: org, name: "Analgésicos", parentId: padre },
    });
    const bago = await db.laboratory.create({
      data: { organizationId: org, name: "Bagó" },
    });
    const crear = async (
      clave: string,
      datos: { name: string; categoryId?: string; laboratoryId?: string },
      organizationId = org,
    ) => {
      ids[clave] = (
        await db.product.create({ data: { organizationId, ...datos } })
      ).id;
    };
    await crear("a", {
      name: "Ibuprofeno 400",
      categoryId: hija.id,
      laboratoryId: bago.id,
    });
    await crear("b", { name: "Ibuprofeno 600" });
    await crear("c", { name: "Paracetamol 500" });
    await crear("d", { name: "Amoxicilina 500" });
    await crear("e", { name: "Ibuprofeno inactivo" });
    await crear("f", { name: "Ibuprofeno borrado" });
    await crear("x", { name: "Ibuprofeno 400" }, ajena);
    await db.productBarcode.create({
      data: { organizationId: org, productId: ids.a!, code: "7790001" },
    });
    await db.productBranchState.createMany({
      data: [
        {
          organizationId: org,
          branchId: sucursal,
          productId: ids.e!,
          status: "ARCHIVED",
        },
        {
          organizationId: org,
          branchId: sucursal,
          productId: ids.f!,
          status: "DELETED",
        },
      ],
    });
    const dia = 86_400_000;
    const lote = (
      clave: string,
      number: string,
      quantity: number,
      expiresAt: Date | null,
    ) => ({
      organizationId: org,
      branchId: sucursal,
      productId: ids[clave]!,
      number,
      quantity,
      expiresAt,
      unitCostMinor: 100n,
    });
    await db.productLot.createMany({
      data: [
        lote("a", "A1", 10, new Date(Date.now() + 400 * dia)),
        lote("c", "C1", 3, new Date(Date.now() + 400 * dia)),
        lote("c", "C2", 5, new Date(Date.now() - 10 * dia)),
        lote("d", "L-2304", 4, new Date(Date.now() + 20 * dia)),
      ],
    });
  }, 300000);

  afterAll(async () => {
    if (/^buscar_productos_[a-f0-9]{32}$/.test(schema))
      await db?.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await db?.$disconnect();
    await app?.close();
  }, 120000);

  const buscar = (consulta: Parameters<CatalogService["buscarProductos"]>[2]) =>
    catalogo.buscarProductos(usuario, org, { branchId: sucursal, ...consulta });
  const nombres = async (
    consulta: Parameters<CatalogService["buscarProductos"]>[2],
  ) => (await buscar(consulta)).items.map((p) => p.name);

  it("busca cada palabra en cualquier orden, sólo en la farmacia y sólo activos", async () => {
    const resultado = await buscar({ texto: "400 IBUPRO" });
    expect(resultado.items.map((p) => p.id)).toEqual([ids.a]);
    expect(resultado.total).toBe(1);
    expect(resultado.items[0]?.category?.name).toBe("Analgésicos");
    expect(resultado.items[0]?.laboratory?.name).toBe("Bagó");
    expect(resultado.stock).toEqual([
      { productId: ids.a, fisico: 10, vendible: 10 },
    ]);
    expect(await nombres({ texto: "ibuprofeno" })).toEqual([
      "Ibuprofeno 400",
      "Ibuprofeno 600",
    ]);
    expect(await nombres({ texto: "bago" })).toEqual(["Ibuprofeno 400"]);
    expect(await nombres({ texto: "7790001" })).toEqual(["Ibuprofeno 400"]);
  });

  it("filtra inactivos de la sucursal y nunca muestra lo borrado", async () => {
    expect(await nombres({ estado: "inactive" })).toEqual([
      "Ibuprofeno inactivo",
    ]);
    expect(await nombres({ texto: "borrado" })).toEqual([]);
  });

  it("filtra por categoría con sus subcategorías", async () => {
    expect(await nombres({ categoryId: padre })).toEqual(["Ibuprofeno 400"]);
  });

  it("sólo los que tienen código interno, para imprimir etiquetas", async () => {
    // El del envase no cuenta.
    expect(await nombres({ codigo: "internal" })).toEqual([]);
    const interno = await db.productBarcode.create({
      data: {
        organizationId: org,
        productId: ids.a!,
        code: "SG123456789012",
        kind: "INTERNAL",
      },
    });
    const resultado = await buscar({ codigo: "internal", estado: "active" });
    expect(resultado.items.map((p) => p.name)).toEqual(["Ibuprofeno 400"]);
    expect(resultado.items[0]?.barcodes).toContainEqual(
      expect.objectContaining({ code: "SG123456789012", kind: "INTERNAL" }),
    );
    // Los del envase, aparte: uno que sólo tiene el interno no entra.
    const delEnvase = await buscar({ codigo: "package", estado: "active" });
    expect(delEnvase.total).toBeGreaterThan(0);
    for (const { barcodes } of delEnvase.items)
      expect(barcodes.some(({ kind }) => kind === "PACKAGE")).toBe(true);
    const envases = await db.productBarcode.findMany({
      where: { productId: ids.a!, kind: "PACKAGE" },
    });
    await db.productBarcode.deleteMany({
      where: { productId: ids.a!, kind: "PACKAGE" },
    });
    expect(await nombres({ codigo: "package" })).not.toContain(
      "Ibuprofeno 400",
    );
    await db.productBarcode.createMany({ data: envases });
    await db.productBarcode.delete({ where: { id: interno.id } });
  });

  it("filtra por stock con las mismas reglas que la pantalla", async () => {
    expect(await nombres({ stock: "out" })).toEqual(["Ibuprofeno 600"]);
    // Paracetamol: 8 físicas pero sólo 3 vendibles (un lote vencido).
    expect(await nombres({ stock: "low" })).toEqual([
      "Amoxicilina 500",
      "Paracetamol 500",
    ]);
    expect(await nombres({ stock: "available" })).toEqual([
      "Amoxicilina 500",
      "Ibuprofeno 400",
      "Paracetamol 500",
    ]);
  });

  it("filtra por vencimiento y por número de lote", async () => {
    expect(await nombres({ vencimiento: "expired" })).toEqual([
      "Paracetamol 500",
    ]);
    expect(await nombres({ vencimiento: "expiring-30" })).toEqual([
      "Amoxicilina 500",
    ]);
    expect(await nombres({ lote: "l 2304" })).toEqual(["Amoxicilina 500"]);
  });

  it("pagina y cuenta", async () => {
    const segunda = await buscar({ porPagina: 2, pagina: 2 });
    expect(segunda.total).toBe(4);
    expect(segunda.items.map((p) => p.name)).toEqual([
      "Ibuprofeno 600",
      "Paracetamol 500",
    ]);
  });

  it("sin sucursal no filtra por stock", async () => {
    await expect(
      catalogo.buscarProductos(usuario, org, { stock: "out" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("devuelve productos por id en ese orden y por código, sin los de otra farmacia", async () => {
    const productos = await catalogo.productosPorIds(usuario, org, sucursal, [
      ids.d!,
      ids.x!,
      ids.a!,
    ]);
    expect(productos.map((p) => p.id)).toEqual([ids.d, ids.a]);
    expect(
      (await catalogo.productoPorCodigo(usuario, org, sucursal, " 7790001 "))
        ?.id,
    ).toBe(ids.a);
    expect(
      await catalogo.productoPorCodigo(usuario, org, sucursal, "000"),
    ).toBeNull();
  });

  it("cuenta los indicadores de la sucursal y los actualiza al cambiar el stock", async () => {
    expect(await catalogo.metricasProductos(usuario, org, sucursal)).toEqual({
      // a, b, c y d activos; e archivado; f borrado de la sucursal no cuenta.
      total: 4,
      archivados: 1,
      out: 1,
      low: 2,
      expiring: 1,
      expired: 1,
    });
    // Ingresa stock del que no tenía: deja de estar sin stock.
    await db.productLot.create({
      data: {
        organizationId: org,
        branchId: sucursal,
        productId: ids.b!,
        number: "B1",
        quantity: 50,
        unitCostMinor: 100n,
      },
    });
    expect((await catalogo.metricasProductos(usuario, org, sucursal)).out).toBe(
      0,
    );
  });

  it("da los precios efectivos sólo de los productos pedidos", async () => {
    const general = await db.priceList.create({
      data: { organizationId: org, name: "Precio general" },
    });
    await db.productPrice.createMany({
      data: [ids.a!, ids.b!, ids.c!].map((productId) => ({
        productId,
        priceListId: general.id,
        amountMinor: 1000n,
      })),
    });
    const precios = await app
      .get(PriceListUpdates)
      .effective(usuario, org, undefined, undefined, [ids.a!, ids.c!]);
    expect(precios.prices.map((p) => p.productId).sort()).toEqual(
      [ids.a!, ids.c!].sort(),
    );
    expect(precios.prices.every((p) => p.amountMinor === "1000")).toBe(true);
  });

  it("busca por droga, marca, concentración, presentación y laboratorio, como antes", async () => {
    const lab = await db.laboratory.create({
      data: { organizationId: org, name: "Genomma Lab" },
    });
    await db.product.create({
      data: {
        organizationId: org,
        name: "Tafirol",
        brand: "Tafirol Flex",
        activeIngredient: "Paracetamol",
        concentration: "650 mg",
        presentation: "Comprimidos x 30",
        laboratoryId: lab.id,
      },
    });
    for (const texto of [
      "tafirol",
      "PARACETAMOL tafi",
      "flex",
      "650 mg",
      "comprimidos 30",
      "genomma",
      "genomma paracetamol 650",
    ])
      expect(await nombres({ texto })).toContain("Tafirol");
    // Por droga aparece también el que se llama como la droga.
    expect(await nombres({ texto: "paracetamol" })).toEqual([
      "Paracetamol 500",
      "Tafirol",
    ]);
    expect(await nombres({ texto: "tafirol ibuprofeno" })).toEqual([]);
  });

  it("Listas de precios: cantidad, página con precio, lo que falta agregar y el PDF", async () => {
    const lista = await db.priceList.create({
      data: { organizationId: org, name: "Mayorista" },
    });
    await db.productPrice.createMany({
      data: [
        { productId: ids.a!, priceListId: lista.id, amountMinor: 900n },
        { productId: ids.d!, priceListId: lista.id, amountMinor: 500n },
      ],
    });
    const listas = await catalogo.priceLists(usuario, org, true);
    const mayorista = listas.find((l) => l.id === lista.id);
    expect(mayorista && "cantidad" in mayorista && mayorista.cantidad).toBe(2);
    expect(mayorista?.prices).toEqual([]);

    const pagina = await catalogo.productosDeLista(usuario, org, lista.id, {});
    expect(pagina.items.map((p) => p.name)).toEqual([
      "Amoxicilina 500",
      "Ibuprofeno 400",
    ]);
    expect(pagina.precios).toEqual(
      expect.arrayContaining([
        { productId: ids.a, amountMinor: "900" },
        { productId: ids.d, amountMinor: "500" },
      ]),
    );
    expect(
      (
        await catalogo.productosDeLista(usuario, org, lista.id, {
          texto: "bago",
        })
      ).items.map((p) => p.name),
    ).toEqual(["Ibuprofeno 400"]);
    const fuera = await catalogo.productosDeLista(usuario, org, lista.id, {
      texto: "ibuprofeno",
      fuera: true,
    });
    expect(fuera.items.map((p) => p.name)).not.toContain("Ibuprofeno 400");
    expect(fuera.items.map((p) => p.name)).toContain("Ibuprofeno 600");

    const pdf = await catalogo.exportarLista(usuario, org, lista.id);
    expect(pdf).toEqual([
      {
        name: "Amoxicilina 500",
        category: "Sin categoría",
        amountMinor: "500",
        generalMinor: null,
      },
      {
        name: "Ibuprofeno 400",
        category: expect.stringContaining("Analgésicos"),
        amountMinor: "900",
        generalMinor: "1000",
      },
    ]);
  });

  it("ficha de venta: partes con código, precio y disponible; la versión cambia sólo donde se tocó", async () => {
    const antes = await catalogo.fichaVersiones(usuario, org, sucursal);
    expect(Object.keys(antes.partes)).toHaveLength(256);
    expect("categorias" in antes.diccionario).toBe(true);
    const sinDiccionario = await catalogo.fichaVersiones(
      usuario,
      org,
      sucursal,
      antes.diccionario.version,
    );
    expect("categorias" in sinDiccionario.diccionario).toBe(false);

    const parteA = ids.a!.slice(0, 2);
    const parteF = ids.f!.slice(0, 2);
    const { productos, versiones } = await catalogo.fichaPartes(
      usuario,
      org,
      sucursal,
      [parteA, parteF],
    );
    expect(versiones[parteA]).toBe(antes.partes[parteA]);
    const a = productos.find((p) => p.id === ids.a);
    expect(a).toMatchObject({
      nombre: "Ibuprofeno 400",
      codigos: ["7790001"],
      precio: "1000",
      disponible: 10,
      activo: true,
    });
    // Lo borrado de la sucursal no viaja.
    expect(productos.some((p) => p.id === ids.f)).toBe(false);
    // El precio en las otras listas, para vender sin conexión con ellas.
    const mayorista = antes.listas.find((l) => l.name === "Mayorista")!;
    expect(a?.listas).toEqual({ [mayorista.id]: "900" });
    await db.productPrice.updateMany({
      where: { productId: ids.a!, priceListId: mayorista.id },
      data: { amountMinor: 950n },
    });
    const conLista = await catalogo.fichaVersiones(usuario, org, sucursal);
    expect(conLista.partes[parteA]).not.toBe(antes.partes[parteA]);

    // Una venta (baja el lote) cambia sólo la parte de ese producto.
    await db.productLot.updateMany({
      where: { productId: ids.a!, branchId: sucursal },
      data: { quantity: { decrement: 1 } },
    });
    const despues = await catalogo.fichaVersiones(usuario, org, sucursal);
    expect(despues.partes[parteA]).not.toBe(conLista.partes[parteA]);
    const otras = Object.keys(antes.partes).filter((p) => p !== parteA);
    expect(otras.every((p) => despues.partes[p] === antes.partes[p])).toBe(
      true,
    );
  });

  it("avisos de la campanita: sin stock, stock bajo con el mínimo, vencidos y por vencer", async () => {
    const alertas = await catalogo.alertasDeStock(usuario, org, sucursal, 5);
    expect(alertas.sinStock).toEqual({
      total: 1,
      items: [
        { id: expect.any(String), name: "Tafirol", disponible: 0, minimo: 5 },
      ],
    });
    expect(alertas.bajo.items.map((p) => [p.name, p.disponible])).toEqual([
      ["Amoxicilina 500", 4],
      ["Paracetamol 500", 3],
    ]);
    expect(alertas.vencidos.items.map((l) => [l.name, l.number])).toEqual([
      ["Paracetamol 500", "C2"],
    ]);
    expect(alertas.porVencer.items.map((l) => l.number)).toEqual(["L-2304"]);
    // Con mínimo 3 sólo queda el de 3 unidades.
    expect(
      (await catalogo.alertasDeStock(usuario, org, sucursal, 3)).bajo.total,
    ).toBe(1);
  });

  it("Inventario: por vencimiento del lote que manda, con lo archivado que todavía tiene unidades", async () => {
    await db.productLot.create({
      data: {
        organizationId: org,
        branchId: sucursal,
        productId: ids.e!,
        number: "E1",
        quantity: 2,
        expiresAt: new Date(Date.now() + 500 * 86_400_000),
        unitCostMinor: 100n,
      },
    });
    const pagina = await buscar({ inventario: true, porPagina: 20 });
    expect(pagina.items.map((p) => p.name)).toEqual([
      "Amoxicilina 500",
      "Ibuprofeno 400",
      "Paracetamol 500",
      "Ibuprofeno inactivo",
      "Ibuprofeno 600",
      "Tafirol",
    ]);
    expect(
      (await buscar({ inventario: true, texto: "ibuprofeno" })).items.map(
        (p) => p.name,
      ),
    ).toEqual(["Ibuprofeno 400", "Ibuprofeno inactivo", "Ibuprofeno 600"]);
  });

  it("candidatos para reconocer una factura: por código (con o sin ceros) y por nombre, sólo de la farmacia", async () => {
    const porCodigo = await catalogo.candidatosParaReconocer(
      usuario,
      org,
      sucursal,
      ["0007790001"],
      [],
    );
    expect(porCodigo.map((p) => p.name)).toEqual(["Ibuprofeno 400"]);
    const porNombre = await catalogo.candidatosParaReconocer(
      usuario,
      org,
      sucursal,
      [],
      ["AMOXICILINA 500", "Tafirol"],
    );
    expect(porNombre.map((p) => p.name).sort()).toEqual([
      "Amoxicilina 500",
      "Tafirol",
    ]);
    // "Ibuprofeno 400" también existe en la otra farmacia: no viaja.
    const deLaOtra = await catalogo.candidatosParaReconocer(
      usuario,
      org,
      sucursal,
      [],
      ["ibuprofeno 400"],
    );
    expect(deLaOtra.map((p) => p.id)).toEqual([ids.a]);
  });

  it("stock bajo con los mínimos de la sucursal: producto, laboratorio, categoría heredada y general (SISTEMA-178)", async () => {
    const minimos = app.get(StockMinimosService);
    const manejar = await db.permission.upsert({
      where: { code: "INVENTORY_MANAGE" },
      update: {},
      create: { code: "INVENTORY_MANAGE", description: "INVENTORY_MANAGE" },
    });
    const rol = await db.role.findFirstOrThrow({
      where: { organizationId: org, code: "MOSTRADOR" },
    });
    // Sin permiso para cambiar mínimos, no se puede.
    await expect(
      minimos.guardar(usuario, org, sucursal, { general: 2, reglas: [] }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await db.rolePermission.create({
      data: { roleId: rol.id, permissionId: manejar.id },
    });
    // Un laboratorio de otra empresa no se acepta.
    const ajeno = await db.laboratory.create({
      data: { organizationId: ajena, name: "Ajeno" },
    });
    await expect(
      minimos.guardar(usuario, org, sucursal, {
        general: 2,
        reglas: [{ tipo: "LABORATORIO", destinoId: ajeno.id, minimo: 1 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    // General 2; Medicamentos 20 (Analgésicos lo hereda: Ibuprofeno 400, 10
    // vendibles, queda bajo); Amoxicilina 0 (nunca bajo, tiene 4).
    const guardada = await minimos.guardar(usuario, org, sucursal, {
      general: 2,
      reglas: [
        { tipo: "CATEGORIA", destinoId: padre, minimo: 20 },
        { tipo: "PRODUCTO", destinoId: ids.d!, minimo: 0 },
      ],
    });
    expect(guardada.general).toBe(2);
    expect(guardada.reglas.map((r) => [r.tipo, r.nombre, r.minimo])).toEqual([
      ["PRODUCTO", "Amoxicilina 500", 0],
      ["CATEGORIA", "Medicamentos", 20],
    ]);
    // Analgésicos hereda el de Medicamentos.
    const analgesicos = await db.category.findFirstOrThrow({
      where: { organizationId: org, name: "Analgésicos" },
    });
    expect(guardada.categorias).toEqual({
      [padre]: 20,
      [analgesicos.id]: 20,
    });
    expect(await nombres({ stock: "low" })).toEqual(["Ibuprofeno 400"]);
    expect((await catalogo.metricasProductos(usuario, org, sucursal)).low).toBe(
      1,
    );
    const alertas = await catalogo.alertasDeStock(usuario, org, sucursal);
    expect(alertas.minimo).toBeNull();
    expect(alertas.bajo.items.map((p) => [p.name, p.minimo])).toEqual([
      ["Ibuprofeno 400", 20],
    ]);

    // El laboratorio gana sobre la categoría: Bagó 5 y el Ibuprofeno 400 (10)
    // deja de estar bajo.
    const bago = await db.laboratory.findFirstOrThrow({
      where: { organizationId: org, name: "Bagó" },
    });
    await minimos.guardar(usuario, org, sucursal, {
      general: 2,
      reglas: [
        { tipo: "CATEGORIA", destinoId: padre, minimo: 20 },
        { tipo: "LABORATORIO", destinoId: bago.id, minimo: 5 },
        { tipo: "PRODUCTO", destinoId: ids.d!, minimo: 0 },
      ],
    });
    expect(await nombres({ stock: "low" })).toEqual([]);
    expect((await catalogo.metricasProductos(usuario, org, sucursal)).low).toBe(
      0,
    );
    // El producto gana sobre el laboratorio.
    await minimos.guardar(usuario, org, sucursal, {
      general: 2,
      reglas: [
        { tipo: "LABORATORIO", destinoId: bago.id, minimo: 5 },
        { tipo: "PRODUCTO", destinoId: ids.a!, minimo: 10 },
      ],
    });
    expect(await nombres({ stock: "low" })).toEqual(["Ibuprofeno 400"]);

    // Sin nada configurado vuelve a 5, el de siempre.
    await minimos.guardar(usuario, org, sucursal, {
      general: null,
      reglas: [],
    });
    expect((await minimos.leer(usuario, org, sucursal)).reglas).toEqual([]);
    expect(await nombres({ stock: "low" })).toEqual([
      "Amoxicilina 500",
      "Paracetamol 500",
    ]);
    // Queda registrado quién lo cambió.
    expect(
      await db.auditLog.count({
        where: { organizationId: org, action: "STOCK_MINIMOS_UPDATED" },
      }),
    ).toBe(4);
  });
});
