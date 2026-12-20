import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { ForbiddenException } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";

import { AppModule } from "../src/app.module";
import { CatalogoOnlineService } from "../src/catalogo-online/catalogo-online.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";

/**
 * Pedidos del catálogo sin ver (SISTEMA-132): el numerito del menú cuenta lo
 * que llegó desde la última vez que cada usuario abrió la lista.
 */
describe("pedidos del catálogo sin ver", () => {
  // Migra y borra un esquema propio: en una PC cargada tarda más de 5 s.
  jest.setTimeout(60000);

  let app: TestingModule, db: PrismaService, catalogo: CatalogoOnlineService;
  const schema = `pedidos_sin_ver_${randomUUID().replaceAll("-", "")}`;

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
      throw new Error(
        "Could not prepare isolated schema: " +
          String(result.stderr).replaceAll(url.toString(), "[database]"),
      );
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
    catalogo = new CatalogoOnlineService(db);
  }, 100000);

  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^pedidos_sin_ver_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function usuario(organizationId: string, codigos: string[]) {
    const permisos = await Promise.all(
      codigos.map((code) =>
        db.permission.upsert({
          where: { code },
          create: { code, description: code },
          update: {},
        }),
      ),
    );
    const rol = await db.role.create({
      data: {
        organizationId,
        code: randomUUID().slice(0, 8),
        name: codigos.join(" "),
        permissions: {
          create: permisos.map(({ id }) => ({ permissionId: id })),
        },
      },
    });
    const user = await db.user.create({
      data: { email: randomUUID() + "@example.invalid", passwordHash: "x" },
    });
    await db.userOrganization.create({
      data: {
        userId: user.id,
        organizationId,
        roles: { create: { roleId: rol.id } },
      },
    });
    // Ve los pedidos de sus sucursales (SISTEMA-173): todas las de la farmacia.
    await db.userBranch.createMany({
      data: (
        await db.branch.findMany({ where: { organizationId: organizationId } })
      ).map((b) => ({ userId: user.id, branchId: b.id })),
    });
    return user;
  }

  it("cuenta lo que llegó después de abrir la lista, por usuario", async () => {
    const org = await db.organization.create({
      data: { name: "Farmacia Avisos", catalogEnabled: true },
    });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Central", code: "C" },
    });
    const lista = await db.priceList.create({
      data: { organizationId: org.id, name: "Precio general" },
    });
    const cliente = await db.customer.create({
      data: { organizationId: org.id, name: "Ana Pérez" },
    });
    const portal = await db.catalogPortalUser.create({
      data: {
        organizationId: org.id,
        customerId: cliente.id,
        name: "Ana",
        email: randomUUID() + "@example.invalid",
        passwordHash: "x",
      },
    });
    let numero = 0;
    const pedido = (status: "RECEIVED" | "CANCELLED" = "RECEIVED") =>
      db.catalogOrder.create({
        data: {
          organizationId: org.id,
          branchId: branch.id,
          number: ++numero,
          customerId: cliente.id,
          portalUserId: portal.id,
          status,
          delivery: "PICKUP",
          priceListId: lista.id,
          totalMinor: 150000n,
          requestId: randomUUID(),
          requestHash: "x",
        },
      });
    const mostrador = await usuario(org.id, ["SALE_READ"]);
    const otro = await usuario(org.id, ["SALE_READ"]);
    const sinPermiso = await usuario(org.id, ["PRODUCT_READ"]);

    // Lo que había antes de la primera consulta no cuenta como nuevo.
    await pedido();
    expect((await catalogo.pedidosSinVer(mostrador.id, org.id)).cantidad).toBe(
      0,
    );
    expect((await catalogo.pedidosSinVer(otro.id, org.id)).cantidad).toBe(0);

    await pedido();
    await pedido("CANCELLED"); // cancelado: no avisa
    const sinVer = await catalogo.pedidosSinVer(mostrador.id, org.id);
    expect(sinVer.cantidad).toBe(1);
    expect(sinVer.ultimos).toEqual([
      expect.objectContaining({ number: 2, customerName: "Ana Pérez" }),
    ]);

    // Abrir la lista lo marca para ese usuario; al otro le sigue contando.
    const visita = await catalogo.marcarPedidosVistos(mostrador.id, org.id);
    expect(visita.anterior).toBe(sinVer.vistosHasta);
    expect((await catalogo.pedidosSinVer(mostrador.id, org.id)).cantidad).toBe(
      0,
    );
    expect((await catalogo.pedidosSinVer(otro.id, org.id)).cantidad).toBe(1);

    await expect(
      catalogo.pedidosSinVer(sinPermiso.id, org.id),
    ).rejects.toBeInstanceOf(ForbiddenException);
  }, 60000);
});
