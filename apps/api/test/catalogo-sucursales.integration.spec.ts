import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";

import { AccountsService } from "../src/accounts/accounts.service";
import { AppModule } from "../src/app.module";
import { AuditService } from "../src/audit/audit.service";
import { CatalogoChatService } from "../src/catalogo-online/catalogo-chat.service";
import { CatalogoOnlineService } from "../src/catalogo-online/catalogo-online.service";
import { CatalogoFormasPagoService } from "../src/catalogo-online/catalogo-formas-pago.service";
import { CatalogoPublicoService } from "../src/catalogo-online/catalogo-publico.service";
import { CatalogoSucursalesService } from "../src/catalogo-online/catalogo-sucursales.service";
import { BuscadorDeDirecciones } from "../src/catalogo-online/direcciones";
import {
  conSucursalActual,
  conSucursalPedida,
} from "../src/catalogo-online/sucursal-pedida";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";

// Posadas, Misiones (aprox.): plaza 9 de Julio, costanera y Villa Cabello.
const PLAZA = { latitud: -27.3671, longitud: -55.8961 };
const COSTANERA = { latitud: -27.3585, longitud: -55.8853 };
const CABELLO = { latitud: -27.3992, longitud: -55.9306 };

/** Catálogo con varias sucursales (SISTEMA-173) contra un esquema aislado. */
describe("catálogo con varias sucursales", () => {
  let app: TestingModule, db: PrismaService;
  let gestion: CatalogoOnlineService, publico: CatalogoPublicoService;
  let formasDePago: CatalogoFormasPagoService;
  let chat: CatalogoChatService, sucursales: CatalogoSucursalesService;
  const schema = `catalogo_sucursales_${randomUUID().replaceAll("-", "")}`;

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
    gestion = new CatalogoOnlineService(db);
    formasDePago = new CatalogoFormasPagoService(db, gestion);
    publico = new CatalogoPublicoService(
      db,
      new AccountsService(db, new AuditService(db)),
    );
    chat = new CatalogoChatService(db, publico, gestion);
    sucursales = new CatalogoSucursalesService(
      db,
      gestion,
      new BuscadorDeDirecciones(),
    );
  }, 100000);

  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^catalogo_sucursales_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function farmacia() {
    const slug = `suc-${randomUUID().slice(0, 8)}`;
    const org = await db.organization.create({
      data: { name: "Farmacia " + slug, catalogEnabled: true },
    });
    const [centro, cabello] = await Promise.all(
      [
        ["Centro", "C", "San Martín 2180"],
        ["Villa Cabello", "VC", "Av. Cabello 3500"],
      ].map(([name, code, address]) =>
        db.branch.create({
          data: {
            organizationId: org.id,
            name: name!,
            code: code!,
            address: address!,
            city: "Posadas",
            province: "Misiones",
          },
        }),
      ),
    );
    const permisos = await Promise.all(
      [
        "ORGANIZATION_MANAGE",
        "CATALOGO_ONLINE_MANAGE",
        "PREVENTA_MANAGE",
        "SALE_READ",
        "SALE_MANAGE",
      ].map((code) =>
        db.permission.upsert({
          where: { code },
          create: { code, description: code },
          update: {},
        }),
      ),
    );
    const rol = await db.role.create({
      data: {
        organizationId: org.id,
        code: "ADMIN",
        name: "Admin",
        permissions: { create: permisos.map((p) => ({ permissionId: p.id })) },
      },
    });
    // "Ver todas las sucursales del catálogo" (SISTEMA-173): sólo el dueño.
    const todas = await db.permission.upsert({
      where: { code: "CATALOGO_TODAS_SUCURSALES" },
      create: { code: "CATALOGO_TODAS_SUCURSALES", description: "Todas" },
      update: {},
    });
    const rolDueno = await db.role.create({
      data: {
        organizationId: org.id,
        code: "DUENO",
        name: "Dueño",
        permissions: {
          create: [...permisos, todas].map((p) => ({ permissionId: p.id })),
        },
      },
    });
    const usuario = async (sucursalesAsignadas: string[], esDueno = false) => {
      const user = await db.user.create({
        data: { email: randomUUID() + "@example.invalid", passwordHash: "x" },
      });
      await db.userOrganization.create({
        data: {
          userId: user.id,
          organizationId: org.id,
          roles: { create: { roleId: esDueno ? rolDueno.id : rol.id } },
        },
      });
      await db.userBranch.createMany({
        data: sucursalesAsignadas.map((branchId) => ({
          userId: user.id,
          branchId,
        })),
      });
      return user;
    };
    const dueno = await usuario([centro!.id, cabello!.id], true);
    const delCentro = await usuario([centro!.id]);
    // Con las dos sucursales asignadas pero sin el permiso.
    const deLasDos = await usuario([centro!.id, cabello!.id]);
    const general = await db.priceList.create({
      data: { organizationId: org.id, name: "Precio general" },
    });
    const producto = async (name: string, stock: [string, number][]) => {
      const p = await db.product.create({
        data: {
          organizationId: org.id,
          name,
          prices: {
            create: [{ priceListId: general.id, amountMinor: 1000n }],
          },
        },
      });
      for (const [branchId, quantity] of stock)
        await db.productLot.create({
          data: {
            organizationId: org.id,
            branchId,
            productId: p.id,
            number: "L1",
            quantity,
            unitCostMinor: 1n,
          },
        });
      return p;
    };
    const soloCentro = await producto("Aspirina", [[centro!.id, 5]]);
    const soloCabello = await producto("Bronceador", [[cabello!.id, 3]]);
    const enLasDos = await producto("Curitas", [
      [centro!.id, 2],
      [cabello!.id, 4],
    ]);
    const cliente = await db.customer.create({
      data: { organizationId: org.id, name: "Ana Pérez" },
    });
    const configuracion = {
      slug,
      branchId: centro!.id,
      published: false,
      displayName: "Farmacia " + slug,
      requireLogin: false,
      showPricesPublic: true,
      showOutOfStock: false,
      priceListId: null,
      pickupEnabled: true,
      deliveryEnabled: true,
      deductStockOnDelivery: false,
      showPrescription: false,
    };
    // Sin una forma de pago no se publica (SISTEMA-179).
    await gestion.guardarConfiguracion(dueno.id, org.id, configuracion);
    await formasDePago.guardar(dueno.id, org.id, {
      cashEnabled: true,
      transferEnabled: false,
      cardEnabled: false,
      mercadoPagoEnabled: false,
      cuentas: [],
    });
    await gestion.guardarConfiguracion(dueno.id, org.id, {
      ...configuracion,
      published: true,
    });
    await db.catalogSettings.update({
      where: { organizationId: org.id },
      data: { chatEnabled: true },
    });
    await gestion.crearUsuario(dueno.id, org.id, {
      customerId: cliente.id,
      name: "Ana",
      email: "ana@ejemplo.test",
      password: "clave-segura-1",
    });
    const cookie = await publico.ingresar(
      slug,
      "ana@ejemplo.test",
      "clave-segura-1",
    );
    return {
      slug,
      org,
      centro: centro!,
      cabello: cabello!,
      dueno,
      delCentro,
      deLasDos,
      soloCentro,
      soloCabello,
      enLasDos,
      cookie,
    };
  }

  /** Pasa la farmacia a varias sucursales: Centro hasta 3 km, Cabello hasta 1 km. */
  async function variasSucursales(f: Awaited<ReturnType<typeof farmacia>>) {
    const fila = (
      branchId: string,
      punto: { latitud: number; longitud: number },
      radio: number,
    ) => ({
      branchId,
      enabled: true,
      pickupEnabled: true,
      deliveryEnabled: true,
      deliveryRadiusKm: radio,
      ...punto,
    });
    await sucursales.guardar(f.dueno.id, f.org.id, {
      modo: "VARIAS",
      sucursales: [fila(f.centro.id, PLAZA, 3), fila(f.cabello.id, CABELLO, 1)],
    });
  }

  const nombres = async (slug: string, sucursal: string | null) =>
    (
      await conSucursalPedida(sucursal, () =>
        publico.productos(slug, undefined, {}),
      )
    ).items.map((p) => p.name);

  it("con una sucursal todo sigue como antes", async () => {
    const f = await farmacia();
    expect(await nombres(f.slug, null)).toEqual(["Aspirina", "Curitas"]);
    // En UNICA el encabezado no cambia nada.
    expect(await nombres(f.slug, f.cabello.id)).toEqual([
      "Aspirina",
      "Curitas",
    ]);
  });

  it("la configuración pide ubicación de cada sucursal prendida", async () => {
    const f = await farmacia();
    await expect(
      sucursales.guardar(f.dueno.id, f.org.id, {
        modo: "VARIAS",
        sucursales: [
          {
            branchId: f.centro.id,
            enabled: true,
            pickupEnabled: true,
            deliveryEnabled: false,
            deliveryRadiusKm: null,
            latitud: null,
            longitud: null,
          },
        ],
      }),
    ).rejects.toThrow(/Marcá en el mapa dónde está Centro/);
    await variasSucursales(f);
    const leido = await sucursales.leer(f.dueno.id, f.org.id);
    expect(leido.modo).toBe("VARIAS");
    expect(leido.sucursales.find((s) => s.nombre === "Centro")).toMatchObject({
      latitud: PLAZA.latitud,
      deliveryRadiusKm: 3,
    });
    const auditoria = await db.auditLog.count({
      where: { organizationId: f.org.id, action: "CATALOG_BRANCHES_UPDATED" },
    });
    expect(auditoria).toBe(1);
  });

  it("sin elegir se ve lo de todas; con una sucursal, sólo lo suyo", async () => {
    const f = await farmacia();
    await variasSucursales(f);
    expect(await nombres(f.slug, null)).toEqual([
      "Aspirina",
      "Bronceador",
      "Curitas",
    ]);
    expect(await nombres(f.slug, f.centro.id)).toEqual(["Aspirina", "Curitas"]);
    expect(await nombres(f.slug, f.cabello.id)).toEqual([
      "Bronceador",
      "Curitas",
    ]);
    // Una id que no es del catálogo: lo de todas.
    expect(await nombres(f.slug, randomUUID())).toHaveLength(3);
    // Las sucursales, de la más cercana a la más lejana.
    const cerca = await publico.sucursales(f.slug, CABELLO);
    expect(cerca.sucursales.map((s) => [s.nombre, s.llegaEnvio])).toEqual([
      ["Villa Cabello", true],
      ["Centro", false],
    ]);
  });

  it("el pedido va a la sucursal elegida y respeta el radio del envío", async () => {
    const f = await farmacia();
    await variasSucursales(f);
    const pedido = (extra: Record<string, unknown> = {}) => ({
      requestId: randomUUID(),
      items: [{ productId: f.enLasDos.id, quantity: 1 }],
      delivery: "PICKUP" as const,
      paymentMethod: "CASH" as const,
      ...extra,
    });
    await expect(
      conSucursalPedida(null, () =>
        publico.crearPedido(f.slug, f.cookie, pedido()),
      ),
    ).rejects.toThrow(/Elegí la sucursal/);

    const retiro = await conSucursalPedida(f.cabello.id, () =>
      publico.crearPedido(f.slug, f.cookie, pedido()),
    );
    expect(retiro.sucursal?.nombre).toBe("Villa Cabello");

    // Cabello llega hasta 1 km: la costanera le queda lejos.
    await expect(
      conSucursalPedida(f.cabello.id, () =>
        publico.crearPedido(
          f.slug,
          f.cookie,
          pedido({
            delivery: "DELIVERY",
            deliveryAddress: "Costanera 100",
            deliveryLatitude: COSTANERA.latitud,
            deliveryLongitude: COSTANERA.longitud,
          }),
        ),
      ),
    ).rejects.toThrow(/Villa Cabello no llega a tu dirección/);

    const envio = await conSucursalPedida(f.centro.id, () =>
      publico.crearPedido(
        f.slug,
        f.cookie,
        pedido({
          delivery: "DELIVERY",
          deliveryAddress: "Costanera 100",
          deliveryLatitude: COSTANERA.latitud,
          deliveryLongitude: COSTANERA.longitud,
        }),
      ),
    );
    const guardado = await db.catalogOrder.findUniqueOrThrow({
      where: { id: envio.id },
    });
    expect(guardado.branchId).toBe(f.centro.id);
    expect(Number(guardado.deliveryLatitude)).toBeCloseTo(COSTANERA.latitud, 5);

    // La gestión: cada uno ve los de sus sucursales.
    const delDueno = await gestion.pedidos(f.dueno.id, f.org.id, {});
    expect(delDueno.items).toHaveLength(2);
    const delCentro = await gestion.pedidos(f.delCentro.id, f.org.id, {});
    expect(delCentro.items.map((p) => p.branchName)).toEqual(["Centro"]);

    // De a páginas (SISTEMA-211): ninguno se repite ni falta, y el total es
    // el de todas las páginas.
    const paginas = await Promise.all(
      [1, 2, 3].map((pagina) =>
        gestion.pedidos(f.dueno.id, f.org.id, { pagina, porPagina: 1 }),
      ),
    );
    expect(paginas.map((p) => p.total)).toEqual([2, 2, 2]);
    expect(paginas.flatMap((p) => p.items.map((i) => i.id))).toEqual(
      delDueno.items.map((p) => p.id),
    );
    // «Ver pedido»: uno solo, y nunca el de una sucursal ajena.
    const uno = { pedido: retiro.id, pagina: 1 };
    expect(
      (await gestion.pedidos(f.dueno.id, f.org.id, uno)).items.map((p) => p.id),
    ).toEqual([retiro.id]);
    expect(
      (await gestion.pedidos(f.delCentro.id, f.org.id, uno)).items,
    ).toHaveLength(0);
    expect(
      (await gestion.pedidosSinVer(f.delCentro.id, f.org.id)).cantidad,
    ).toBe(0);
    await expect(
      gestion.decidir(f.delCentro.id, f.org.id, retiro.id, "confirmar", {
        expectedStatus: "RECEIVED",
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("una conversación por sucursal; cada empleado ve las de sus sucursales", async () => {
    const f = await farmacia();
    await variasSucursales(f);
    // Sin sucursal elegida no se puede escribir.
    await expect(
      conSucursalPedida(null, () =>
        chat.escribirComoFarmacia(f.slug, f.cookie, {
          requestId: randomUUID(),
          body: "Hola",
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    const sinElegir = await conSucursalPedida(null, () =>
      chat.chatDeLaFarmacia(f.slug, f.cookie, { leer: false }),
    );
    expect(sinElegir.elegirSucursal).toBe(true);

    for (const [sucursal, texto] of [
      [f.centro.id, "¿Tienen aspirinas?"],
      [f.cabello.id, "¿Abren el domingo?"],
    ] as const)
      await conSucursalPedida(sucursal, () =>
        chat.escribirComoFarmacia(f.slug, f.cookie, {
          requestId: randomUUID(),
          body: texto,
        }),
      );
    const conCentro = await conSucursalPedida(f.centro.id, () =>
      chat.chatDeLaFarmacia(f.slug, f.cookie, { leer: false }),
    );
    expect(conCentro.mensajes.map((m) => m.body)).toEqual([
      "¿Tienen aspirinas?",
    ]);
    expect(conCentro.sucursal?.nombre).toBe("Centro");

    const todas = await chat.bandeja(f.dueno.id, f.org.id);
    expect(todas.map((c) => c.branchName).sort()).toEqual([
      "Centro",
      "Villa Cabello",
    ]);
    // Sin la IA del catálogo, la gestión no ofrece el asistente (SISTEMA-194).
    expect(todas.map((c) => c.asistente)).toEqual([false, false]);
    await db.organization.update({
      where: { id: f.org.id },
      data: { iaCatalogoEnabled: true },
    });
    expect(
      (await chat.bandeja(f.dueno.id, f.org.id)).map((c) => c.asistente),
    ).toEqual([true, true]);
    const deCabello = await chat.bandeja(f.dueno.id, f.org.id, f.cabello.id);
    expect(deCabello.map((c) => c.lastMessagePreview)).toEqual([
      "¿Abren el domingo?",
    ]);

    const soloCentro = await chat.bandeja(f.delCentro.id, f.org.id);
    expect(soloCentro.map((c) => c.branchName)).toEqual(["Centro"]);
    expect((await chat.resumenSinLeer(f.delCentro.id, f.org.id)).chats).toBe(1);
    await expect(
      chat.conversacion(f.delCentro.id, f.org.id, deCabello[0]!.id, {
        leer: false,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      chat.responder(f.delCentro.id, f.org.id, deCabello[0]!.id, {
        requestId: randomUUID(),
        body: "Sí",
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("guarda lo que eligió el cliente con sesión", async () => {
    const f = await farmacia();
    await variasSucursales(f);
    await publico.guardarUbicacion(f.slug, f.cookie, {
      sucursalId: f.cabello.id,
      entrega: "PICKUP",
      direccion: null,
      latitud: CABELLO.latitud,
      longitud: CABELLO.longitud,
    });
    const portada = await conSucursalPedida(null, () =>
      publico.portada(f.slug, f.cookie),
    );
    expect(portada.sucursales.modo).toBe("VARIAS");
    expect(portada.sucursales.elegida).toBeNull();
    expect(portada.sucursales.guardada).toMatchObject({
      sucursalId: f.cabello.id,
      entrega: "PICKUP",
    });
    const conCabello = await conSucursalPedida(f.cabello.id, () =>
      publico.portada(f.slug, f.cookie),
    );
    expect(conCabello.address).toBe("Av. Cabello 3500, Posadas");
  });

  it("sin el permiso, cada uno ve los pedidos y mensajes de la sucursal en la que trabaja", async () => {
    const f = await farmacia();
    await variasSucursales(f);
    for (const [sucursal, texto] of [
      [f.centro.id, "Hola Centro"],
      [f.cabello.id, "Hola Cabello"],
    ] as const) {
      await conSucursalPedida(sucursal, () =>
        publico.crearPedido(f.slug, f.cookie, {
          requestId: randomUUID(),
          items: [{ productId: f.enLasDos.id, quantity: 1 }],
          delivery: "PICKUP",
          paymentMethod: "CASH",
        }),
      );
      await conSucursalPedida(sucursal, () =>
        chat.escribirComoFarmacia(f.slug, f.cookie, {
          requestId: randomUUID(),
          body: texto,
        }),
      );
    }
    // Trabaja en Cabello: sólo lo de Cabello, aunque tenga las dos.
    const enCabello = await conSucursalActual(f.cabello.id, async () => ({
      pedidos: await gestion.pedidos(f.deLasDos.id, f.org.id, {}),
      bandeja: await chat.bandeja(f.deLasDos.id, f.org.id),
      sinVer: await gestion.pedidosSinVer(f.deLasDos.id, f.org.id),
    }));
    expect(enCabello.pedidos.items.map((p) => p.branchName)).toEqual([
      "Villa Cabello",
    ]);
    expect(enCabello.bandeja.map((c) => c.branchName)).toEqual([
      "Villa Cabello",
    ]);
    // Pedir la otra con el filtro no la muestra.
    const conFiltro = await conSucursalActual(f.cabello.id, () =>
      gestion.pedidos(f.deLasDos.id, f.org.id, { sucursal: f.centro.id }),
    );
    expect(conFiltro.items).toHaveLength(0);
    // El dueño, en cualquier sucursal, ve todo y filtra.
    const delDueno = await conSucursalActual(f.cabello.id, async () => ({
      pedidos: await gestion.pedidos(f.dueno.id, f.org.id, {}),
      bandeja: await chat.bandeja(f.dueno.id, f.org.id),
      centro: await gestion.pedidos(f.dueno.id, f.org.id, {
        sucursal: f.centro.id,
      }),
    }));
    expect(delDueno.pedidos.items).toHaveLength(2);
    expect(delDueno.bandeja).toHaveLength(2);
    expect(delDueno.centro.items.map((p) => p.branchName)).toEqual(["Centro"]);
  });
});
