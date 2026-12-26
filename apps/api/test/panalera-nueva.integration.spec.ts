import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";
import type { Rubro } from "@gestion/contracts";
import { of } from "rxjs";

import { AppModule } from "../src/app.module";
import { AuditService } from "../src/audit/audit.service";
import { AuthService } from "../src/auth/auth.service";
import { CatalogService } from "../src/catalog/catalog.service";
import { EquivalentesController } from "../src/catalog/equivalentes.controller";
import { ExternalCatalogService } from "../src/catalog/external-catalog.service";
import { MedicineReferenceController } from "../src/catalog/medicine-reference.controller";
import { ModelosService } from "../src/catalog/modelos.service";
import { PreciosParaRevisarController } from "../src/catalog/precios-para-revisar.controller";
import { PreciosParaRevisarService } from "../src/catalog/precios-para-revisar.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { InventoryService } from "../src/inventory/inventory.service";
import { MascotasController } from "../src/mascotas/mascotas.controller";
import { OpticaController } from "../src/optica/optica.controller";
import { ModuloInterceptor } from "../src/organizations/modulos";
import { PlatformBillingService } from "../src/platform/platform-billing.service";
import { PlatformOrganizationsService } from "../src/platform/platform-organizations.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { ReportAccessService } from "../src/reports/report-access.service";
import { ReportDetalleData } from "../src/reports/report-detalle-data";
import { ReportSalesData } from "../src/reports/report-sales-data";
import { ReportSalesService } from "../src/reports/report-sales.service";
import { SeguimientosPanelController } from "../src/seguimientos/panel.controller";
import { SeguimientosController } from "../src/seguimientos/seguimientos.controller";

// SISTEMA-193 (pedido del usuario): todo lo que se fue ajustando para la primera
// pañalera tiene que venir puesto en la próxima. Se crea una desde el panel, como
// en la vida real, sin tocarle nada, y se controla con qué sale.
describe("una empresa recién creada, según su rubro (esquema aislado)", () => {
  let app: TestingModule, db: PrismaService;
  const schema = `rubro_nuevo_${randomUUID().replaceAll("-", "")}`;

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
    if (app && /^rubro_nuevo_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function empresaNueva(rubro: Rubro) {
    const admin = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "x" },
    });
    const ownerEmail = `${randomUUID()}@example.invalid`;
    const { id } = await new PlatformOrganizationsService(
      db,
      new PlatformBillingService(db),
    ).create(admin.id, {
      organizationName: `Empresa ${randomUUID().slice(0, 6)}`,
      branchName: "Casa Central",
      ownerEmail,
      trialDays: 30,
      rubro,
    });
    const duenio = await db.user.findUniqueOrThrow({
      where: { email: ownerEmail },
    });
    const branch = await db.branch.findFirstOrThrow({
      where: { organizationId: id },
    });
    const catalogo = new CatalogService(db);
    // El perfil es lo que lee la web para mostrar u ocultar cada cosa.
    const perfil = await new AuthService(
      db,
      undefined as never,
      undefined as never,
    ).getProfile(duenio.id);
    const entra = (controlador: new (...args: never[]) => unknown) =>
      new ModuloInterceptor(db, new Reflector())
        .intercept(
          {
            getType: () => "http",
            getHandler: () => () => undefined,
            getClass: () => controlador,
            switchToHttp: () => ({
              getRequest: () => ({
                params: { organizationId: id },
                auth: { sub: duenio.id },
              }),
            }),
          } as unknown as ExecutionContext,
          { handle: () => of("pasa") },
        )
        .then(
          () => true,
          () => false,
        );
    const { categories } = await catalogo.ensureDefaultCategories(
      duenio.id,
      id,
    );
    return {
      id,
      duenio: duenio.id,
      branchId: branch.id,
      catalogo,
      entra,
      sinModulos: perfil?.organizations[0]?.organization.modulosApagados,
      categorias: categories.map(({ name }) => name),
      crearTalles: () =>
        new ModelosService(db, catalogo).crear(duenio.id, id, {
          id: randomUUID(),
          nombre: "Body manga larga",
          priceMinor: 900000,
          branchId: branch.id,
          combinaciones: [
            { talle: "0-3 meses", color: "Blanco" },
            { talle: "3-6 meses", color: "Rosa" },
          ],
        }),
    };
  }

  /** Las activas, cada una con las que tiene adentro. */
  async function arbol(organizationId: string) {
    const todas = await db.category.findMany({
      where: { organizationId, active: true },
      select: { id: true, name: true, parentId: true },
      orderBy: { name: "asc" },
    });
    return Object.fromEntries(
      todas
        .filter((c) => !c.parentId)
        .map((c) => [
          c.name,
          todas.filter((h) => h.parentId === c.id).map((h) => h.name),
        ]),
    );
  }
  // SISTEMA-194: pocas principales y lo parecido adentro.
  const DE_PANALERA = {
    "Cremas y óleos": ["Protección solar"],
    Higiene: ["Higiene del bebé", "Higiene personal"],
    "Juguetes y accesorios": [],
    "Leches y alimentación": [],
    "Mamaderas y chupetes": [],
    "Mamá y maternidad": [],
    Pañales: ["Pañales para adultos", "Pañales para bebé"],
    Perfumería: [],
    "Ropa de bebé": [],
    "Toallitas húmedas": [],
  };

  const DE_LA_BASE = [
    MedicineReferenceController,
    EquivalentesController,
    PreciosParaRevisarController,
  ];
  const DE_SEGUIMIENTO = [SeguimientosController, SeguimientosPanelController];

  it("la pañalera sale con todo salvo lo propio de farmacia", async () => {
    const f = await empresaNueva("PANALERA");
    // Sólo Medicamentos (receta, droga, laboratorio): la base queda prendida.
    expect(f.sinModulos).toEqual(["MEDICAMENTOS", "MASCOTAS", "OPTICA"]);
    for (const controlador of [...DE_LA_BASE, ...DE_SEGUIMIENTO])
      expect([controlador.name, await f.entra(controlador)]).toEqual([
        controlador.name,
        true,
      ]);
    // Sus categorías, ninguna de farmacia.
    expect(f.categorias).toEqual(
      expect.arrayContaining([
        "Pañales",
        "Ropa de bebé",
        "Mamaderas y chupetes",
      ]),
    );
    expect(f.categorias).not.toContain("Medicamentos");
    expect(await arbol(f.id)).toEqual(DE_PANALERA);
    // Talles y colores sin prender nada.
    expect((await f.crearTalles()).productos).toHaveLength(2);
  }, 60_000);

  it("Ventas agrupa por familia y por talle de pañal, también vacía (SISTEMA-201)", async () => {
    const f = await empresaNueva("PANALERA");
    const reporte = () =>
      new ReportSalesService(
        db,
        new ReportAccessService(db),
        new ReportSalesData(db),
        new ReportDetalleData(db),
      ).sales(
        f.duenio,
        f.id,
        {
          from: "2026-12-01",
          to: "2026-12-24",
          comparison: "none",
        } as never,
        new Date("2026-12-24T15:00:00Z"),
      );
    const vacio = await reporte();
    expect(vacio.charts.families).toEqual([]);
    expect(vacio.charts.trend.length).toBeGreaterThan(0);

    const categoria = async (name: string) =>
      (
        await db.category.findFirstOrThrow({
          where: { organizationId: f.id, name },
        })
      ).id;
    const crear = async (name: string, de: string) =>
      (
        await db.product.create({
          data: {
            organizationId: f.id,
            name,
            saleUnit: "UNIT",
            categoryId: await categoria(de),
          },
        })
      ).id;
    const panal = await crear("Pampers XG x 48", "Pañales para bebé");
    const suelto = await crear("Pañales Estrella XG x 20", "Pañales");
    const toallita = await crear("Toallitas x 80", "Toallitas húmedas");
    const vender = (total: bigint, items: [string, number][]) =>
      db.sale.create({
        data: {
          organizationId: f.id,
          branchId: f.branchId,
          status: "COMPLETED",
          totalMinor: total,
          completedAt: new Date("2026-12-10T15:00:00Z"),
          items: {
            create: items.map(([productId, quantity]) => ({
              productId,
              quantity,
              unitPriceMinor: 1000n,
            })),
          },
        },
      });
    // Dos pañales de la misma familia en un ticket: cuenta uno solo.
    await vender(4000n, [
      [panal, 2],
      [suelto, 1],
      [toallita, 1],
    ]);
    await vender(1000n, [[panal, 1]]);
    const { charts } = await reporte();
    expect(charts.families).toMatchObject([
      {
        name: "Pañales",
        amountMinor: "4000",
        units: 4,
        tickets: 2,
        withOthersPct: 50,
        averageTicketMinor: "2500",
        sharePct: 80,
      },
      { name: "Toallitas húmedas", tickets: 1, withOthersPct: 100 },
    ]);
    expect(charts.variants).toMatchObject([
      { id: "DIAPER", rows: [{ name: "XG", units: 4, amountMinor: "4000" }] },
    ]);
  }, 60_000);

  it("una pañalera que ya tenía las doce sueltas las acomoda sola y no pierde productos", async () => {
    const f = await empresaNueva("PANALERA");
    // Como habían salido las primeras: doce principales y la Higiene de
    // farmacia archivada.
    await db.category.deleteMany({
      where: { organizationId: f.id, parentId: { not: null } },
    });
    await db.category.updateMany({
      where: { organizationId: f.id, name: "Higiene" },
      data: { active: false },
    });
    await db.category.createMany({
      data: [
        "Higiene del bebé",
        "Higiene personal",
        "Pañales para adultos",
      ].map((name) => ({ organizationId: f.id, name })),
    });
    const personal = await db.category.findFirstOrThrow({
      where: { organizationId: f.id, name: "Higiene personal" },
    });
    const jabon = await db.product.create({
      data: {
        organizationId: f.id,
        name: "Jabón",
        saleUnit: "UNIT",
        categoryId: personal.id,
      },
    });
    // Dos pantallas a la vez: se acomoda una sola vez.
    await Promise.all(
      [1, 2].map(() => f.catalogo.ensureDefaultCategories(f.duenio, f.id)),
    );
    expect(await arbol(f.id)).toEqual(DE_PANALERA);
    expect(
      await db.product.findUniqueOrThrow({
        where: { id: jabon.id },
        select: { category: { select: { id: true, parent: true } } },
      }),
    ).toMatchObject({
      category: { id: personal.id, parent: { name: "Higiene", active: true } },
    });
    // Una vez acomodadas, lo que cambie la pañalera queda como lo dejó.
    await db.category.update({
      where: { id: personal.id },
      data: { parentId: null },
    });
    await f.catalogo.ensureDefaultCategories(f.duenio, f.id);
    expect(await arbol(f.id)).toEqual({
      ...DE_PANALERA,
      Higiene: ["Higiene del bebé"],
      "Higiene personal": [],
    });
  }, 60_000);

  it("la pañalera vende productos con el PVP de la base y revisa sus precios", async () => {
    const f = await empresaNueva("PANALERA");
    const lista = await db.priceList.upsert({
      where: {
        organizationId_name: { organizationId: f.id, name: "Precio general" },
      },
      update: {},
      create: { organizationId: f.id, name: "Precio general" },
    });
    const leche = await db.product.create({
      data: {
        organizationId: f.id,
        name: "Sancor Bebé 1",
        saleUnit: "UNIT",
        isMedication: true,
        externalReferenceSource: "preciosderemedios",
        externalReferenceName: "SANCOR BEBE 1",
        externalReferencePriceMinor: 1000000n,
        prices: { create: { priceListId: lista.id, amountMinor: 1000000n } },
      },
    });
    const inventario = new InventoryService(db, new AuditService(db));
    for (const [lotNumber, unitCostMinor] of [
      ["A", 500000],
      ["B", 550000],
    ] as const)
      await inventario.receive(f.duenio, {
        organizationId: f.id,
        branchId: f.branchId,
        productId: leche.id,
        supplierId: null,
        lotNumber,
        quantity: 5,
        unitCostMinor,
      });
    const revisar = new PreciosParaRevisarService(db, f.catalogo);
    expect(await revisar.listar(f.duenio, f.id)).toMatchObject([
      { productId: leche.id, propuestoMinor: "1100000" },
    ]);
  }, 60_000);

  it("la óptica sale con sus recetas, sus categorías y talles para los calibres (SISTEMA-206)", async () => {
    const f = await empresaNueva("OPTICA");
    expect(f.sinModulos).toEqual(["MEDICAMENTOS", "MASCOTAS", "BASE_PVP"]);
    for (const controlador of [OpticaController, ...DE_SEGUIMIENTO])
      expect(await f.entra(controlador)).toBe(true);
    for (const controlador of [MascotasController, ...DE_LA_BASE])
      expect(await f.entra(controlador)).toBe(false);
    expect(await arbol(f.id)).toEqual({
      Accesorios: [
        "Cadenas y cordones",
        "Estuches y paños",
        "Repuestos y plaquetas",
      ],
      "Anteojos de lectura": [],
      "Anteojos de sol": [],
      Armazones: [
        "Armazones de hombre",
        "Armazones de mujer",
        "Armazones infantiles",
      ],
      Cristales: [],
      "Lentes de contacto": [],
      "Líquidos y soluciones": [],
    });
    expect((await f.crearTalles()).productos).toHaveLength(2);
  }, 60_000);

  it("la farmacia sale como siempre: con todo y sin talles", async () => {
    const f = await empresaNueva("FARMACIA");
    // Mascotas existe sólo en una veterinaria (SISTEMA-202) y las recetas de
    // anteojos, sólo en una óptica (SISTEMA-206).
    expect(f.sinModulos).toEqual(["MASCOTAS", "OPTICA"]);
    expect(await f.entra(MascotasController)).toBe(false);
    expect(await f.entra(OpticaController)).toBe(false);
    for (const controlador of [...DE_LA_BASE, ...DE_SEGUIMIENTO])
      expect(await f.entra(controlador)).toBe(true);
    expect(f.categorias).toContain("Medicamentos");
    await expect(f.crearTalles()).rejects.toThrow("no venden medicamentos");
  }, 60_000);

  it("toda farmacia y pañalera nueva queda conectada sola a la base de perfumería y maquillaje", async () => {
    const antes = { ...process.env };
    try {
      process.env.EXTERNAL_CATALOG_PREVIEW = "true";
      delete process.env.EXTERNAL_CATALOG_ORGANIZATION_ID;
      // Con una dirección inválida se ve quién pasa el control, sin otra base.
      process.env.EXTERNAL_CATALOG_DATABASE_URL = "mal";
      const externo = new ExternalCatalogService(db);
      const buscar = async (rubro: Rubro) =>
        externo.lookup("7500435211895", (await empresaNueva(rubro)).id);
      await expect(buscar("PANALERA")).rejects.toThrow("base independiente");
      await expect(buscar("FARMACIA")).rejects.toThrow("base independiente");
      await expect(buscar("COMERCIO")).rejects.toThrow("desactivado");
    } finally {
      for (const clave of [
        "EXTERNAL_CATALOG_PREVIEW",
        "EXTERNAL_CATALOG_ORGANIZATION_ID",
        "EXTERNAL_CATALOG_DATABASE_URL",
      ])
        if (antes[clave] === undefined) delete process.env[clave];
        else process.env[clave] = antes[clave];
    }
  }, 60_000);

  it("elegir productos de la base no llena la pañalera de categorías", async () => {
    const f = await empresaNueva("PANALERA");
    const elegir = async (grupo: string, name: string, ruta: string[] = []) => {
      const { categoryId } = await f.catalogo.resolveExternalCategory(
        f.duenio,
        f.id,
        ruta,
        grupo,
        { name },
      );
      const categoria = await db.category.findUniqueOrThrow({
        where: { id: categoryId! },
        include: { parent: true },
      });
      return [categoria.parent?.name, categoria.name]
        .filter(Boolean)
        .join(" › ");
    };
    // Las rutas de las tiendas (importado, premium, cofres…) no se copian.
    expect(
      await elegir("Perfumería", "Police To Be Edt", [
        "Fragancias",
        "Hombre Importado",
      ]),
    ).toBe("Perfumería");
    expect(
      await elegir("Bebés y maternidad", "Pañales Pampers Pants x30", [
        "Universo Bebé",
        "Pañales",
        "Pants",
      ]),
    ).toBe("Pañales › Pañales para bebé");
    expect(await arbol(f.id)).toEqual(DE_PANALERA);
    // Lo que no tenía lugar suma una subcategoría, una sola vez.
    for (const nombre of ["Esmalte Vogue", "Base de Maquillaje en Polvo"])
      expect(await elegir("Maquillaje y uñas", nombre, ["Uñas"])).toBe(
        "Perfumería › Maquillaje y uñas",
      );
    expect(await arbol(f.id)).toEqual({
      ...DE_PANALERA,
      Perfumería: ["Maquillaje y uñas"],
    });
  }, 60_000);

  it("un comercio sale sin la base ni sus precios", async () => {
    const f = await empresaNueva("COMERCIO");
    expect(f.sinModulos).toEqual([
      "MEDICAMENTOS",
      "MASCOTAS",
      "OPTICA",
      "BASE_PVP",
    ]);
    for (const controlador of DE_LA_BASE)
      expect(await f.entra(controlador)).toBe(false);
    expect((await f.crearTalles()).productos).toHaveLength(2);
  }, 60_000);

  it("la veterinaria sale con mascotas y sus categorías, sin la base de remedios (SISTEMA-202)", async () => {
    const f = await empresaNueva("VETERINARIA");
    expect(f.sinModulos).toEqual(["MEDICAMENTOS", "OPTICA", "BASE_PVP"]);
    for (const controlador of [MascotasController, ...DE_SEGUIMIENTO])
      expect(await f.entra(controlador)).toBe(true);
    for (const controlador of DE_LA_BASE)
      expect(await f.entra(controlador)).toBe(false);
    expect(await arbol(f.id)).toEqual({
      Accesorios: [
        "Camas y transportadoras",
        "Collares y correas",
        "Comederos y bebederos",
        "Ropa para mascotas",
      ],
      Alimentos: [
        "Alimento para gatos",
        "Alimento para perros",
        "Alimento suelto",
        "Aves, peces y roedores",
        "Snacks y premios",
      ],
      "Farmacia veterinaria": [
        "Antiparasitarios",
        "Insumos y descartables",
        "Medicamentos veterinarios",
        "Vacunas",
      ],
      "Higiene y estética": [],
      Juguetes: [],
      "Piedras y arena sanitaria": [],
    });
    // La ropa para mascotas también va por talle y color.
    expect((await f.crearTalles()).productos).toHaveLength(2);
  }, 60_000);
});
