import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { CatalogService } from "../src/catalog/catalog.service";
import {
  FOTOS_MAXIMAS,
  FotosProductoService,
  PRINCIPAL,
} from "../src/catalog/fotos-producto.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";

// Fotos de un producto (SISTEMA-184): la primera es la principal, la que ya
// usan las listas, Ventas y el catálogo online; las demás la siguen en orden.
describe("varias fotos por producto (esquema aislado)", () => {
  let app: TestingModule;
  let db: PrismaService;
  const schema = `fotos_${randomUUID().replaceAll("-", "")}`;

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
    if (app && /^fotos_[a-f0-9]{32}$/.test(schema))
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
    const fotos = new FotosProductoService(db, catalogo);
    const { id } = await db.product.create({
      data: { organizationId: org.id, name: "Mamadera" },
    });
    return {
      id,
      ver: () => fotos.ver(user.id, org.id, id),
      guardar: (elegidas: Parameters<FotosProductoService["guardar"]>[3]) =>
        fotos.guardar(user.id, org.id, id, elegidas),
      quitarPrincipal: () =>
        catalogo.updateProduct(user.id, org.id, id, { imageDataUrl: null }),
      ajeno: (otro: string) => fotos.guardar(user.id, org.id, otro, []),
    };
  }

  /** Un JPEG mínimo; el número lo hace distinto de los otros. */
  const foto = (n: number) =>
    `data:image/jpeg;base64,${Buffer.from([
      0xff,
      0xd8,
      0xff,
      0xc0,
      0,
      11,
      8,
      0,
      n,
      0,
      1,
      1,
      1,
      17,
      0,
      0xff,
      0xda,
      0,
      8,
      1,
      1,
      0,
      0,
      63,
      0,
      0xff,
      0xd9,
    ]).toString("base64")}`;

  it("guarda varias, cambia el orden y la primera es la principal", async () => {
    const f = await fixture();
    await f.guardar([1, 2, 3].map((n) => ({ imageDataUrl: foto(n) })));
    let vistas = await f.ver();
    expect(vistas.map((v) => v.dataUrl)).toEqual([foto(1), foto(2), foto(3)]);
    expect(vistas[0]!.id).toBe(PRINCIPAL);
    const [, segunda, tercera] = vistas;
    // La tercera pasa a principal, la principal baja y se suma una nueva.
    await f.guardar([
      { id: tercera!.id },
      { id: PRINCIPAL },
      { id: segunda!.id },
      { imageDataUrl: foto(4) },
    ]);
    vistas = await f.ver();
    expect(vistas.map((v) => v.dataUrl)).toEqual([
      foto(3),
      foto(1),
      foto(2),
      foto(4),
    ]);
    // La que no cambió conserva su id: el navegador no la vuelve a pedir.
    expect(vistas[2]!.id).toBe(segunda!.id);
    expect(await db.productImage.count({ where: { productId: f.id } })).toBe(1);
  });

  it("al quitar la principal, la que sigue ocupa su lugar", async () => {
    const f = await fixture();
    await f.guardar([{ imageDataUrl: foto(1) }, { imageDataUrl: foto(2) }]);
    await f.quitarPrincipal();
    expect((await f.ver()).map((v) => v.dataUrl)).toEqual([foto(2)]);
    await f.guardar([]);
    expect(await f.ver()).toEqual([]);
    expect(await db.productImage.count({ where: { productId: f.id } })).toBe(0);
  });

  it("no guarda fotos de más, repetidas, que ya no están ni de otra empresa", async () => {
    const f = await fixture();
    const muchas = Array.from({ length: FOTOS_MAXIMAS + 1 }, (_, n) => ({
      imageDataUrl: foto(n + 1),
    }));
    await expect(f.guardar(muchas)).rejects.toThrow("hasta 8");
    await f.guardar(muchas.slice(1));
    expect(await f.ver()).toHaveLength(FOTOS_MAXIMAS);
    await expect(
      f.guardar([{ id: PRINCIPAL }, { id: PRINCIPAL }]),
    ).rejects.toThrow("Revisá");
    await expect(f.guardar([{ id: randomUUID() }])).rejects.toThrow("otra PC");
    expect(await f.ver()).toHaveLength(FOTOS_MAXIMAS);
    const otra = await fixture();
    await expect(f.ajeno(otra.id)).rejects.toThrow("no disponible");
    const soloLee = await fixture(["CATALOG_READ"]);
    await expect(soloLee.guardar([])).rejects.toThrow("permiso");
  });
});
