import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Test, type TestingModule } from "@nestjs/testing";

import { AccountsService } from "../src/accounts/accounts.service";
import { JuegosTicketsService } from "../src/accounts/juegos-tickets.service";
import { AppModule } from "../src/app.module";
import { AuditService } from "../src/audit/audit.service";
import { CatalogoFormasPagoService } from "../src/catalogo-online/catalogo-formas-pago.service";
import { CatalogoOnlineService } from "../src/catalogo-online/catalogo-online.service";
import { CatalogoPublicoService } from "../src/catalogo-online/catalogo-publico.service";
import { JuegosService } from "../src/catalogo-online/juegos.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";

/**
 * Juegos del catálogo (SISTEMA-132) contra un esquema aislado de gestion_dev:
 * tickets por compra, jugar, reintento, límite diario, premios acreditados y
 * canje único en el mostrador.
 */
describe("juegos del catálogo", () => {
  // Migra y borra un esquema propio: en una PC cargada tarda más de 5 s.
  jest.setTimeout(60000);

  let app: TestingModule, db: PrismaService;
  let gestion: CatalogoOnlineService, publico: CatalogoPublicoService;
  let formasDePago: CatalogoFormasPagoService;
  let tickets: JuegosTicketsService, juegos: JuegosService;
  const schema = `juegos_${randomUUID().replaceAll("-", "")}`;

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
    tickets = new JuegosTicketsService(db);
    juegos = new JuegosService(db, gestion, publico, tickets);
  }, 100000);

  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^juegos_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function farmacia(slug: string) {
    const org = await db.organization.create({
      data: {
        name: "Farmacia " + slug,
        catalogEnabled: true,
        // Módulo aparte (SISTEMA-133): los casos de abajo lo usan prendido.
        juegosEnabled: true,
      },
    });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Central", code: "C" },
    });
    const user = await db.user.create({
      data: { email: randomUUID() + "@example.invalid", passwordHash: "x" },
    });
    const permissions = await Promise.all(
      [
        "ORGANIZATION_MANAGE",
        "CATALOGO_ONLINE_MANAGE",
        "POINTS_MANAGE",
        "MERCADO_PAGO_MANAGE",
        "FISCAL_MANAGE",
        "SALE_MANAGE",
        "SALE_DISCOUNT",
        "SALE_PRICE_OVERRIDE",
        "SALE_MANUAL_ITEM",
        "SALE_ACCOUNT",
        "SALE_CANCEL",
        "SALE_RETURN",
      ].map((code) =>
        db.permission.upsert({
          where: { code },
          create: { code, description: code },
          update: {},
        }),
      ),
    );
    const role = await db.role.create({
      data: {
        organizationId: org.id,
        code: "ADMIN",
        name: "Admin",
        permissions: {
          create: permissions.map((p) => ({ permissionId: p.id })),
        },
      },
    });
    await db.userOrganization.create({
      data: {
        userId: user.id,
        organizationId: org.id,
        roles: { create: { roleId: role.id } },
      },
    });
    const cliente = await db.customer.create({
      data: { organizationId: org.id, name: "Ana Pérez" },
    });
    const configuracion = {
      slug,
      branchId: branch.id,
      published: false,
      displayName: "Farmacia " + slug,
      requireLogin: false,
      showPricesPublic: true,
      showOutOfStock: false,
      priceListId: null,
      pickupEnabled: true,
      deliveryEnabled: false,
      deductStockOnDelivery: false,
      showPrescription: false,
    };
    // Sin una forma de pago no se publica (SISTEMA-179): se guarda, se prende
    // el efectivo y recién ahí se publica (SISTEMA-186, como el del catálogo).
    await gestion.guardarConfiguracion(user.id, org.id, configuracion);
    await formasDePago.guardar(user.id, org.id, {
      cashEnabled: true,
      transferEnabled: false,
      cardEnabled: false,
      mercadoPagoEnabled: false,
      cuentas: [],
    });
    await gestion.guardarConfiguracion(user.id, org.id, {
      ...configuracion,
      published: true,
    });
    await gestion.crearUsuario(user.id, org.id, {
      customerId: cliente.id,
      name: "Ana",
      email: "ana@" + slug + ".test",
      password: "clave-segura-1",
    });
    const cookie = await publico.ingresar(
      slug,
      "ana@" + slug + ".test",
      "clave-segura-1",
    );
    return { org, branch, user, cliente, cookie };
  }

  it("gana tickets comprando, juega, reintenta sin cobrar dos veces y canjea una vez", async () => {
    const slug = "juegos-" + randomUUID().slice(0, 8);
    const f = await farmacia(slug);
    await juegos.guardarConfiguracion(f.user.id, f.org.id, {
      ticketsActivos: true,
      ticketCadaMinor: "10000000", // un ticket cada $100.000
      ticketsEnFarmacia: true,
      ticketsEnCatalogo: true,
    });
    // Una compra de $250.000 suma 2 tickets (lo que sobra no se arrastra).
    const venta = randomUUID();
    const sumados = await db.$transaction((tx) =>
      tickets.sumarPorVenta(tx, {
        org: f.org.id,
        branchId: f.branch.id,
        customerId: f.cliente.id,
        saleId: venta,
        baseMinor: 25_000_000n,
        canal: "POS",
        actorId: f.user.id,
      }),
    );
    expect(sumados).toBe(2);

    // Siempre sale el regalo: el otro premio tiene peso 0.
    const ruleta = await juegos.crearJuego(f.user.id, f.org.id, {
      tipo: "RULETA",
      nombre: "Ruleta de prueba",
      activo: true,
      costoTickets: 1,
      limiteDiario: 1,
      venceDias: 10,
      premios: [
        {
          nombre: "Crema de regalo",
          tipo: "REGALO",
          descripcion: "  Crema de manos 50 ml  ",
          peso: 1,
        },
        { nombre: "Seguí participando", tipo: "NADA", peso: 0 },
      ],
    });
    const lista = await juegos.juegosPublicos(slug, f.cookie);
    expect(lista.tickets).toBe(2);
    expect(lista.juegos[0]!.premios).toHaveLength(1); // el de peso 0 no se muestra

    const requestId = randomUUID();
    const jugada = await juegos.jugar(slug, f.cookie, ruleta.id, {
      requestId,
      pago: "TICKETS",
    });
    expect(jugada.jugada.estado).toBe("PENDIENTE");
    expect(jugada.jugada.codigo).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    // El premio propio guarda lo que se lleva (recortado) en la jugada.
    expect(jugada.jugada.premioDescripcion).toBe("Crema de manos 50 ml");
    expect(jugada.tickets).toBe(1);
    // Reintento con el mismo intento: la misma jugada, sin cobrar de nuevo.
    const repetida = await juegos.jugar(slug, f.cookie, ruleta.id, {
      requestId,
      pago: "TICKETS",
    });
    expect(repetida.jugada.id).toBe(jugada.jugada.id);
    expect(repetida.tickets).toBe(1);
    // Límite de una por día.
    await expect(
      juegos.jugar(slug, f.cookie, ruleta.id, {
        requestId: randomUUID(),
        pago: "TICKETS",
      }),
    ).rejects.toThrow("Volvé mañana");
    // Con puntos no se puede: este juego es sólo con tickets.
    await expect(
      juegos.jugar(slug, f.cookie, ruleta.id, {
        requestId: randomUUID(),
        pago: "PUNTOS",
      }),
    ).rejects.toThrow();

    // Premio de tickets: se acredita solo. Con cupo 1, después no sale más.
    const caja = await juegos.crearJuego(f.user.id, f.org.id, {
      tipo: "CAJAS",
      nombre: "Cajas de prueba",
      activo: true,
      costoTickets: 1,
      premios: [
        { nombre: "3 tickets", tipo: "TICKETS", valor: "3", peso: 1, cupo: 1 },
        { nombre: "Seguí participando", tipo: "NADA", peso: 0 },
      ],
    });
    const otra = await juegos.jugar(slug, f.cookie, caja.id, {
      requestId: randomUUID(),
      pago: "TICKETS",
    });
    expect(otra.jugada.estado).toBe("ACREDITADO");
    expect(otra.tickets).toBe(3); // 1 - 1 + 3
    await expect(
      juegos.jugar(slug, f.cookie, caja.id, {
        requestId: randomUUID(),
        pago: "TICKETS",
      }),
    ).rejects.toThrow("sin premios");

    // El mostrador busca el código y lo entrega una sola vez.
    const codigo = jugada.jugada.codigo!.toLowerCase().replace("-", " ");
    const buscado = await juegos.buscarPremio(f.user.id, f.org.id, codigo);
    expect(buscado.cliente).toBe("Ana Pérez");
    const canjeado = await juegos.canjear(
      f.user.id,
      f.org.id,
      codigo,
      f.branch.id,
    );
    expect(canjeado.estado).toBe("CANJEADO");
    expect(canjeado.cliente).toBe("Ana Pérez");
    await expect(
      juegos.canjear(f.user.id, f.org.id, codigo, f.branch.id),
    ).rejects.toThrow("ya se entregó");
    expect(
      await db.auditLog.count({
        where: { organizationId: f.org.id, action: "JUEGO_PREMIO_CANJEADO" },
      }),
    ).toBe(1);

    // Anular la compra saca los 2 tickets que sumó.
    await db.$transaction((tx) =>
      tickets.revertirVenta(tx, {
        org: f.org.id,
        branchId: f.branch.id,
        saleId: venta,
        actorId: f.user.id,
      }),
    );
    expect(await tickets.saldo(db, f.org.id, f.cliente.id)).toBe(1);
    // Un juego con jugadas no se borra.
    await expect(
      juegos.eliminarJuego(f.user.id, f.org.id, ruleta.id),
    ).rejects.toThrow("Desactivalo");
  }, 60000);

  it("sin sesión no juega y sin tickets avisa", async () => {
    const slug = "juegos-" + randomUUID().slice(0, 8);
    const f = await farmacia(slug);
    const juego = await juegos.crearJuego(f.user.id, f.org.id, {
      tipo: "RASPADITA",
      nombre: "Raspadita",
      activo: true,
      costoTickets: 2,
      premios: [
        {
          nombre: "10 % off",
          tipo: "DESCUENTO_PORCENTAJE",
          valor: "1000",
          peso: 1,
        },
        { nombre: "Seguí participando", tipo: "NADA", peso: 1 },
      ],
    });
    await expect(
      juegos.jugar(slug, null, juego.id, {
        requestId: randomUUID(),
        pago: "TICKETS",
      }),
    ).rejects.toThrow("Ingresá");
    await expect(
      juegos.jugar(slug, f.cookie, juego.id, {
        requestId: randomUUID(),
        pago: "TICKETS",
      }),
    ).rejects.toThrow("Necesitás 2 tickets");
    expect(
      await db.juegoJugada.count({ where: { organizationId: f.org.id } }),
    ).toBe(0);

    // Apagar un juego lo saca del catálogo; ocultar el módulo saca todos.
    await juegos.cambiarActivo(f.user.id, f.org.id, juego.id, false);
    expect((await juegos.juegosPublicos(slug, f.cookie)).juegos).toHaveLength(
      0,
    );
    await juegos.cambiarActivo(f.user.id, f.org.id, juego.id, true);
    expect((await juegos.juegosPublicos(slug, f.cookie)).juegos).toHaveLength(
      1,
    );
    await juegos.cambiarVisible(f.user.id, f.org.id, false);
    expect((await juegos.juegosPublicos(slug, f.cookie)).juegos).toHaveLength(
      0,
    );
    expect((await publico.portada(slug, f.cookie)).hayJuegos).toBe(false);
    await expect(
      juegos.jugar(slug, f.cookie, juego.id, {
        requestId: randomUUID(),
        pago: "TICKETS",
      }),
    ).rejects.toThrow("no están disponibles");
    await juegos.cambiarVisible(f.user.id, f.org.id, true);
    expect((await publico.portada(slug, f.cookie)).hayJuegos).toBe(true);
  }, 60000);
  it("sin el módulo de la plataforma no hay juegos, tickets ni canje y no se borra nada (SISTEMA-133)", async () => {
    const slug = "juegos-" + randomUUID().slice(0, 8);
    const f = await farmacia(slug);
    await juegos.guardarConfiguracion(f.user.id, f.org.id, {
      ticketsActivos: true,
      ticketCadaMinor: "10000000",
      ticketsEnFarmacia: true,
      ticketsEnCatalogo: true,
    });
    const juego = await juegos.crearJuego(f.user.id, f.org.id, {
      tipo: "RULETA",
      nombre: "Ruleta",
      activo: true,
      costoTickets: 1,
      premios: [
        { nombre: "Regalo", tipo: "REGALO", peso: 1 },
        { nombre: "Seguí participando", tipo: "NADA", peso: 1 },
      ],
    });
    expect((await publico.portada(slug, f.cookie)).hayJuegos).toBe(true);

    await db.organization.update({
      where: { id: f.org.id },
      data: { juegosEnabled: false },
    });
    // La gestión no lo abre.
    await expect(juegos.panel(f.user.id, f.org.id)).rejects.toThrow(
      "Juegos no está habilitado",
    );
    await expect(
      juegos.crearJuego(f.user.id, f.org.id, {
        tipo: "CAJAS",
        nombre: "Cajas",
        activo: true,
        costoTickets: 1,
        premios: [
          { nombre: "Regalo", tipo: "REGALO", peso: 1 },
          { nombre: "Seguí participando", tipo: "NADA", peso: 1 },
        ],
      }),
    ).rejects.toThrow("Juegos no está habilitado");
    await expect(
      juegos.canjear(f.user.id, f.org.id, "ABCD-EFGH"),
    ).rejects.toThrow("Juegos no está habilitado");
    // El catálogo no lo muestra ni deja jugar.
    expect((await publico.portada(slug, f.cookie)).hayJuegos).toBe(false);
    expect((await juegos.juegosPublicos(slug, f.cookie)).juegos).toHaveLength(
      0,
    );
    expect(await juegos.misPremios(slug, f.cookie)).toEqual([]);
    await expect(
      juegos.jugar(slug, f.cookie, juego.id, {
        requestId: randomUUID(),
        pago: "TICKETS",
      }),
    ).rejects.toThrow("no están disponibles");
    // Las compras no suman tickets y Ventas no acepta premios.
    expect(
      await db.$transaction((tx) =>
        tickets.sumarPorVenta(tx, {
          org: f.org.id,
          branchId: f.branch.id,
          customerId: f.cliente.id,
          saleId: randomUUID(),
          baseMinor: 25_000_000n,
          canal: "POS",
          actorId: f.user.id,
        }),
      ),
    ).toBe(0);
    await expect(
      db.$transaction((tx) =>
        tickets.premioParaVenta(tx, {
          org: f.org.id,
          codigo: "ABCD-EFGH",
          customerId: f.cliente.id,
          totalMinor: 100_000n,
        }),
      ),
    ).rejects.toThrow("Juegos no está habilitado");

    // Al prenderlo vuelve todo como estaba.
    await db.organization.update({
      where: { id: f.org.id },
      data: { juegosEnabled: true },
    });
    const panel = await juegos.panel(f.user.id, f.org.id);
    expect(panel.juegos).toHaveLength(1);
    expect(panel.configuracion.ticketsActivos).toBe(true);
    expect((await publico.portada(slug, f.cookie)).hayJuegos).toBe(true);
  });
});
