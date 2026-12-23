import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Prisma } from "@prisma/client";
import { AuditService } from "../src/audit/audit.service";
import { CatalogService } from "../src/catalog/catalog.service";
import type { TramoRedondeo } from "../src/catalog/reglas-redondeo";
import {
  ReglasRedondeoService,
  type DatosDeRegla,
} from "../src/catalog/reglas-redondeo.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { SalesService } from "../src/sales/sales.service";

// Reglas de redondeo (SISTEMA-184), en un esquema aislado de gestion_dev que
// se borra al final.
describe("reglas de redondeo (esquema aislado)", () => {
  let db: PrismaService;
  let catalog: CatalogService;
  let reglas: ReglasRedondeoService;
  const schema = `redondeo_${randomUUID().replaceAll("-", "")}`;

  const cien: TramoRedondeo = {
    hasta: null,
    paso: 10000,
    modo: "CERCANO",
    terminacion: 0,
  };
  const datos = (cambios: Partial<DatosDeRegla>): DatosDeRegla => ({
    nombre: "De $ 100 en $ 100",
    activa: true,
    alcance: "TODO",
    redondea: true,
    tramos: [cien],
    conPvp: "NO",
    todasLasListas: true,
    destinos: [],
    ...cambios,
  });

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
        timeout: 180000,
        stdio: "pipe",
      },
    );
    if (result.status !== 0)
      throw new Error("No se pudo preparar el esquema aislado");
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
    catalog = new CatalogService(db);
    reglas = new ReglasRedondeoService(db, catalog, new AuditService(db));
  }, 240000);

  afterAll(async () => {
    if (db) {
      await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await db.$disconnect();
    }
  }, 60000);

  async function empresa() {
    const org = await db.organization.create({ data: { name: "Redondeo" } });
    const usuario = async (codigos: string[]) => {
      const user = await db.user.create({
        data: {
          email: `${randomUUID()}@example.invalid`,
          passwordHash: "test-only",
        },
      });
      const role = await db.role.create({
        data: {
          organizationId: org.id,
          name: randomUUID(),
          code: randomUUID(),
        },
      });
      for (const code of codigos) {
        const permiso = await db.permission.upsert({
          where: { code },
          update: {},
          create: { code, description: code },
        });
        await db.rolePermission.create({
          data: { roleId: role.id, permissionId: permiso.id },
        });
      }
      await db.userOrganization.create({
        data: {
          organizationId: org.id,
          userId: user.id,
          roles: { create: { roleId: role.id } },
        },
      });
      return user.id;
    };
    const dueno = await usuario([
      "CATALOG_READ",
      "CATALOG_MANAGE",
      "CATALOG_PRICE",
      "SALE_MANAGE",
    ]);
    const cajera = await usuario(["CATALOG_READ"]);
    const lista = (name: string) =>
      db.priceList.create({ data: { organizationId: org.id, name } });
    const general = await lista("Precio general");
    const mayorista = await lista("Mayorista");
    const categoria = (name: string, parentId?: string) =>
      db.category.create({ data: { organizationId: org.id, name, parentId } });
    const perfumeria = await categoria("Perfumería");
    const cremas = await categoria("Cremas", perfumeria.id);
    const lab = await db.laboratory.create({
      data: { organizationId: org.id, name: "Lab" },
    });
    const producto = async (
      name: string,
      precio: bigint,
      extra: Partial<Prisma.ProductUncheckedCreateInput> = {},
      enMayorista?: bigint,
    ) => {
      const p = await db.product.create({
        data: { organizationId: org.id, name, ...extra },
      });
      await db.productPrice.createMany({
        data: [
          { productId: p.id, priceListId: general.id, amountMinor: precio },
          ...(enMayorista === undefined
            ? []
            : [
                {
                  productId: p.id,
                  priceListId: mayorista.id,
                  amountMinor: enMayorista,
                },
              ]),
        ],
      });
      return p.id;
    };
    const precio = async (productId: string, priceListId = general.id) =>
      (
        await db.productPrice.findUniqueOrThrow({
          where: { productId_priceListId: { productId, priceListId } },
        })
      ).amountMinor;
    return {
      org: org.id,
      dueno,
      cajera,
      general: general.id,
      mayorista: mayorista.id,
      perfumeria: perfumeria.id,
      cremas: cremas.id,
      lab: lab.id,
      producto,
      precio,
    };
  }

  /** Una caja abierta y el producto con stock: lo que hace falta para vender. */
  async function mostrador(e: Awaited<ReturnType<typeof empresa>>) {
    const branch = await db.branch.create({
      data: { organizationId: e.org, name: "Central", code: "CEN" },
    });
    await db.userBranch.create({
      data: { userId: e.dueno, branchId: branch.id },
    });
    const caja = await db.cashRegister.create({
      data: { branchId: branch.id, name: "Caja" },
    });
    const sesion = await db.cashSession.create({
      data: {
        cashRegisterId: caja.id,
        openedById: e.dueno,
        openingAmountMinor: 0n,
      },
    });
    const ventas = new SalesService(db, new AuditService(db));
    const pedido = (
      productId: string,
      precio: bigint,
      priceListId?: string,
    ) => ({
      clientOperationId: randomUUID(),
      ...(priceListId ? { priceListId } : {}),
      items: [
        { productId, quantity: 1, expectedUnitPriceMinor: precio.toString() },
      ],
      payments: [
        {
          method: "CASH" as const,
          amountMinor: Number(precio),
          cashSessionId: sesion.id,
        },
      ],
    });
    return {
      stock: (productId: string) =>
        db.productLot.create({
          data: {
            organizationId: e.org,
            branchId: branch.id,
            productId,
            number: "L1",
            quantity: 50,
            unitCostMinor: 100n,
            expiresAt: new Date("2035-01-01"),
          },
        }),
      vender: async (productId: string, precio: bigint, lista?: string) => {
        const venta = await ventas.complete(
          e.dueno,
          e.org,
          branch.id,
          pedido(productId, precio, lista),
        );
        return (
          await db.saleItem.findFirstOrThrow({ where: { saleId: venta.id } })
        ).unitPriceMinor;
      },
      /** Vendida sin conexión: qué quedó para revisar. */
      sincronizar: async (productId: string, precio: bigint) =>
        (
          await ventas.completeOffline(e.dueno, e.org, branch.id, {
            ...pedido(productId, precio),
            occurredAt: new Date().toISOString(),
            deviceId: randomUUID(),
          })
        ).offlineIssues.map((aviso) => aviso.kind),
      entregarPedido: async (productId: string, precio: bigint) => {
        const venta = await ventas.completeFromModule(
          e.dueno,
          e.org,
          branch.id,
          pedido(productId, precio),
        );
        return (
          await db.saleItem.findFirstOrThrow({ where: { saleId: venta.id } })
        ).unitPriceMinor;
      },
    };
  }

  it("redondea sólo al vender; el producto queda exacto y apagar la regla vuelve atrás", async () => {
    const e = await empresa();
    const m = await mostrador(e);
    const regla = await reglas.guardar(
      e.dueno,
      e.org,
      datos({
        nombre: "Perfumería",
        alcance: "CATEGORIAS",
        destinos: [e.perfumeria],
        todasLasListas: false,
      }),
    );
    // Lo que se guarda en la ficha queda como se escribió.
    const { id: crema } = await catalog.create(e.dueno, e.org, {
      name: "Crema",
      priceMinor: 700100,
      categoryId: e.cremas,
    });
    await catalog.updateProduct(e.dueno, e.org, crema, { priceMinor: 756000 });
    expect(await e.precio(crema)).toBe(756000n);
    await db.productPrice.create({
      data: {
        productId: crema,
        priceListId: e.mayorista,
        amountMinor: 612300n,
      },
    });
    await m.stock(crema);
    // Se vende redondeado (la subcategoría hereda la regla) y el exacto no pasa.
    expect(await m.vender(crema, 760000n)).toBe(760000n);
    await expect(m.vender(crema, 756000n)).rejects.toThrow("El precio cambió");
    // Sin conexión la PC cobró redondeado: no hay nada para revisar.
    expect(await m.sincronizar(crema, 760000n)).toEqual([]);
    expect(await m.sincronizar(crema, 756000n)).toEqual(["PRECIO_DISTINTO"]);
    // La regla es sólo del Precio general: la otra lista va exacta.
    expect(await m.vender(crema, 612300n, e.mayorista)).toBe(612300n);
    // Un pedido de otro módulo ya tiene su precio acordado.
    expect(await m.entregarPedido(crema, 756000n)).toBe(756000n);
    expect(await e.precio(crema)).toBe(756000n);
    // Apagada, vuelve al precio de siempre.
    const { destinos, ...resto } = regla;
    await reglas.guardar(
      e.dueno,
      e.org,
      { ...resto, activa: false, destinos: destinos.map((d) => d.id) },
      regla.id,
    );
    expect(await m.vender(crema, 756000n)).toBe(756000n);
    expect(await reglas.paraVentas(e.cajera, e.org)).toEqual([]);
  }, 60000);

  it("un medicamento con PVP se vende exacto salvo que la regla lo incluya", async () => {
    const e = await empresa();
    const m = await mostrador(e);
    const remedio = await e.producto("Remedio", 756000n, {
      isMedication: true,
      externalReferenceSource: "official",
      externalReferenceName: "REMEDIO",
    });
    await m.stock(remedio);
    const regla = await reglas.guardar(e.dueno, e.org, datos({}));
    expect(await m.vender(remedio, 756000n)).toBe(756000n);
    await reglas.guardar(e.dueno, e.org, datos({ conPvp: "TODOS" }), regla.id);
    expect(await m.vender(remedio, 760000n)).toBe(760000n);
  }, 60000);

  it("avisa los cruces entre reglas, pide permiso y borra sin tocar precios", async () => {
    const e = await empresa();
    const crema = await e.producto("Crema", 756000n, {
      categoryId: e.perfumeria,
    });
    const regla = await reglas.guardar(
      e.dueno,
      e.org,
      datos({
        nombre: "Perfumería",
        alcance: "CATEGORIAS",
        destinos: [e.perfumeria],
      }),
    );
    expect(regla.destinos).toEqual([
      { id: e.perfumeria, nombre: "Perfumería", detalle: null },
    ]);
    await expect(
      reglas.guardar(
        e.dueno,
        e.org,
        datos({ alcance: "CATEGORIAS", destinos: [e.perfumeria] }),
      ),
    ).rejects.toThrow("Perfumería ya está en la regla «Perfumería»");
    await reglas.guardar(e.dueno, e.org, datos({ nombre: "General" }));
    await expect(reglas.guardar(e.dueno, e.org, datos({}))).rejects.toThrow(
      "Ya hay una regla para todo el catálogo: «General»",
    );
    // Un destino de otra empresa no existe para esta.
    const ajena = await empresa();
    await expect(
      reglas.guardar(
        e.dueno,
        e.org,
        datos({ alcance: "CATEGORIAS", destinos: [ajena.cremas] }),
      ),
    ).rejects.toThrow("ya no existe");
    await expect(
      reglas.guardar(ajena.dueno, ajena.org, datos({}), regla.id),
    ).rejects.toThrow("ya no existe");
    await expect(reglas.guardar(e.cajera, e.org, datos({}))).rejects.toThrow(
      "permiso",
    );
    expect(await reglas.listar(e.cajera, e.org)).toHaveLength(2);
    const mandan = async () =>
      (await reglas.paraVentas(e.cajera, e.org)).map((r) => r.nombre);
    expect(await mandan()).toEqual(["Perfumería", "General"]);
    await reglas.borrar(e.dueno, e.org, regla.id);
    expect(await mandan()).toEqual(["General"]);
    expect(await e.precio(crema)).toBe(756000n);
  }, 60000);
});
