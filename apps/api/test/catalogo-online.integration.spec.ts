import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { hash } from "@node-rs/argon2";
import {
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";

import { AccountsService } from "../src/accounts/accounts.service";
import { AppModule } from "../src/app.module";
import { AuditService } from "../src/audit/audit.service";
import { CatalogoBannersService } from "../src/catalogo-online/catalogo-banners.service";
import { CatalogoGruposService } from "../src/catalogo-online/catalogo-grupos.service";
import { CatalogoOnlineService } from "../src/catalogo-online/catalogo-online.service";
import { CatalogoFormasPagoService } from "../src/catalogo-online/catalogo-formas-pago.service";
import { CatalogoPublicoService } from "../src/catalogo-online/catalogo-publico.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { cargarOfertasMotor } from "../src/offers/ofertas-carga";
import { PrismaService } from "../src/prisma/prisma.service";

/** Catálogo online (SISTEMA-107) contra un esquema aislado de gestion_dev. */
describe("catálogo online", () => {
  let app: TestingModule, db: PrismaService;
  let gestion: CatalogoOnlineService, publico: CatalogoPublicoService;
  let formasDePago: CatalogoFormasPagoService;
  let banners: CatalogoBannersService;
  let grupos: CatalogoGruposService;
  const schema = `catalogo_online_${randomUUID().replaceAll("-", "")}`;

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
    // Forma de pago por defecto (SISTEMA-129): estos casos no la prueban.
    const crear = publico.crearPedido.bind(publico);
    publico.crearPedido = (slug, cookie, pedido) =>
      crear(slug, cookie, { paymentMethod: "CASH", ...pedido });
    banners = new CatalogoBannersService(db, gestion);
    grupos = new CatalogoGruposService(db, gestion);
  }, 100000);

  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^catalogo_online_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function farmacia(slug: string) {
    const org = await db.organization.create({
      data: { name: "Farmacia " + slug, catalogEnabled: true },
    });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Central", code: "C" },
    });
    const user = await db.user.create({
      data: { email: randomUUID() + "@example.invalid", passwordHash: "x" },
    });
    // Los permisos base los carga el seed, no las migraciones.
    const permissions = await Promise.all(
      [
        "ORGANIZATION_MANAGE",
        "CATALOGO_ONLINE_MANAGE",
        "POINTS_MANAGE",
        "MERCADO_PAGO_MANAGE",
        "FISCAL_MANAGE",
        "SALE_READ",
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
    // Ve los pedidos de sus sucursales (SISTEMA-173).
    await db.userBranch.create({
      data: { userId: user.id, branchId: branch.id },
    });
    const general = await db.priceList.create({
      data: { organizationId: org.id, name: "Precio general" },
    });
    const mayorista = await db.priceList.create({
      data: {
        organizationId: org.id,
        name: "Mayorista",
        fallbackPriceListId: general.id,
      },
    });
    const producto = async (
      name: string,
      precio: bigint,
      opciones: { receta?: boolean; stock?: number; mayorista?: bigint } = {},
    ) => {
      const p = await db.product.create({
        data: {
          organizationId: org.id,
          name,
          prescriptionRequired: opciones.receta ?? false,
          prices: {
            create: [
              { priceListId: general.id, amountMinor: precio },
              ...(opciones.mayorista
                ? [
                    {
                      priceListId: mayorista.id,
                      amountMinor: opciones.mayorista,
                    },
                  ]
                : []),
            ],
          },
        },
      });
      if (opciones.stock)
        await db.productLot.create({
          data: {
            organizationId: org.id,
            branchId: branch.id,
            productId: p.id,
            number: "L1",
            quantity: opciones.stock,
            unitCostMinor: 1n,
          },
        });
      return p;
    };
    const conStock = await producto("Agua", 1000n, {
      stock: 5,
      mayorista: 800n,
    });
    const sinStock = await producto("Jabón", 500n);
    const receta = await producto("Antibiótico", 3000n, {
      receta: true,
      stock: 9,
    });
    const cliente = await db.customer.create({
      data: {
        organizationId: org.id,
        name: "Geriátrico Sol",
        priceListId: mayorista.id,
      },
    });
    const configuracion = {
      slug,
      branchId: branch.id,
      published: false,
      displayName: "Farmacia " + slug,
      requireLogin: false,
      showPricesPublic: false,
      showOutOfStock: false,
      priceListId: null,
      pickupEnabled: true,
      deliveryEnabled: false,
      deductStockOnDelivery: false,
      // Los bajo receta se publican (SISTEMA-127); el test de los
      // interruptores los apaga.
      showPrescription: true,
    };
    // Sin una forma de pago no se publica (SISTEMA-179): se guarda, se prende
    // el efectivo y recién ahí se publica.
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
      name: "Compras Sol",
      email: "Compras@Sol.test",
      password: "clave-segura-1",
    });
    const cookie = await publico.ingresar(
      slug,
      "compras@sol.test",
      "clave-segura-1",
    );
    return { org, branch, user, cliente, conStock, sinStock, receta, cookie };
  }

  it("la configuración se crea sola al abrirla, sin publicar (SISTEMA-195)", async () => {
    const f = await farmacia("inicial-" + randomUUID().slice(0, 8));
    // Una empresa nueva, que nunca abrió la configuración.
    await db.catalogSettings.deleteMany({
      where: { organizationId: f.org.id },
    });
    const primera = await gestion.configuracion(f.user.id, f.org.id);
    expect(primera).toMatchObject({ exists: true, published: false });
    expect(await gestion.configuracion(f.user.id, f.org.id)).toEqual(primera);
    expect(
      await db.auditLog.count({
        where: {
          organizationId: f.org.id,
          action: "CATALOG_SETTINGS_CREATED",
          after: { path: ["automatica"], equals: true },
        },
      }),
    ).toBe(1);
    // Otra empresa con el mismo nombre recibe otra dirección.
    const g = await farmacia("igual-" + randomUUID().slice(0, 8));
    await db.catalogSettings.deleteMany({
      where: { organizationId: g.org.id },
    });
    await db.organization.update({
      where: { id: g.org.id },
      data: { name: f.org.name },
    });
    // Dos pestañas a la vez no fallan ni crean dos.
    const [una, dos] = await Promise.all([
      gestion.configuracion(g.user.id, g.org.id),
      gestion.configuracion(g.user.id, g.org.id),
    ]);
    expect(una.slug).toBe(`${primera.slug}-2`);
    expect(dos.slug).toBe(una.slug);
  });
  it("muestra lo vendible, también lo de receta (SISTEMA-127), y respeta el switch de stock", async () => {
    const f = await farmacia(`stock-${randomUUID().slice(0, 8)}`);
    const slug = (await gestion.configuracion(f.user.id, f.org.id)).slug;
    const anonimo = await publico.productos(slug, undefined, {});
    expect(anonimo.items.map((p) => [p.name, p.receta])).toEqual([
      ["Agua", false],
      ["Antibiótico", true],
    ]);
    // Sin sesión y con precios ocultos, no hay precio.
    expect(anonimo.items[0]?.priceMinor).toBeNull();
    // Con sesión, la lista del cliente (mayorista).
    const conSesion = await publico.productos(slug, f.cookie, {});
    expect(conSesion.items[0]?.priceMinor).toBe("800");

    await db.catalogSettings.update({
      where: { organizationId: f.org.id },
      data: { showOutOfStock: true },
    });
    const todos = await publico.productos(slug, f.cookie, {});
    expect(todos.items.map((p) => [p.name, p.inStock, p.priceMinor])).toEqual([
      ["Agua", true, "800"],
      ["Antibiótico", true, "3000"],
      // Sin precio en mayorista: cae a la lista de respaldo (general).
      ["Jabón", false, "500"],
    ]);
  });

  it("publica la descripción del catálogo y nunca la nota interna (SISTEMA-204)", async () => {
    const f = await farmacia(`descripcion-${randomUUID().slice(0, 8)}`);
    const slug = (await gestion.configuracion(f.user.id, f.org.id)).slug;
    await db.product.updateMany({
      where: { organizationId: f.org.id, name: "Agua" },
      data: {
        descripcionCatalogo: "Agua mineral de 500 ml",
        description: "NOTA INTERNA",
      },
    });
    await db.product.updateMany({
      where: { organizationId: f.org.id, name: "Antibiótico" },
      data: { description: "NOTA INTERNA" },
    });
    const { items } = await publico.productos(slug, undefined, {});
    expect(items.map((p) => [p.name, p.descripcion])).toEqual([
      ["Agua", "Agua mineral de 500 ml"],
      ["Antibiótico", undefined],
    ]);
    expect(JSON.stringify(items)).not.toContain("NOTA INTERNA");
  });

  it("receta: se publica sólo con el interruptor y sin envío se retira (SISTEMA-127)", async () => {
    const f = await farmacia(`receta-${randomUUID().slice(0, 8)}`);
    const config = await gestion.configuracion(f.user.id, f.org.id);
    const guardar = (cambios: Record<string, boolean>) =>
      gestion.guardarConfiguracion(f.user.id, f.org.id, {
        ...config,
        ...cambios,
      });
    // Apagado: no aparece ni se pide.
    await guardar({ showPrescription: false });
    const sin = await publico.productos(config.slug, f.cookie, {});
    expect(sin.items.map((p) => p.name)).not.toContain("Antibiótico");
    await expect(
      publico.crearPedido(config.slug, f.cookie, {
        requestId: randomUUID(),
        items: [{ productId: f.receta.id, quantity: 1 }],
        delivery: "PICKUP",
      }),
    ).rejects.toThrow("ya no está disponible");
    // Prendido, con envío pero no para los de receta: sólo retiro.
    await guardar({
      showPrescription: true,
      deliveryEnabled: true,
      prescriptionDelivery: false,
    });
    expect((await publico.portada(config.slug, f.cookie)).recetaConEnvio).toBe(
      false,
    );
    await expect(
      publico.crearPedido(config.slug, f.cookie, {
        requestId: randomUUID(),
        items: [{ productId: f.receta.id, quantity: 1 }],
        delivery: "DELIVERY",
        deliveryAddress: "San Martín 123",
      }),
    ).rejects.toThrow("se retiran en el local");
    const retiro = await publico.crearPedido(config.slug, f.cookie, {
      requestId: randomUUID(),
      items: [{ productId: f.receta.id, quantity: 1 }],
      delivery: "PICKUP",
    });
    expect(retiro.items).toHaveLength(1);
    // Con envío para los de receta, se envían.
    await guardar({
      showPrescription: true,
      deliveryEnabled: true,
      prescriptionDelivery: true,
    });
    const envio = await publico.crearPedido(config.slug, f.cookie, {
      requestId: randomUUID(),
      items: [{ productId: f.receta.id, quantity: 1 }],
      delivery: "DELIVERY",
      deliveryAddress: "San Martín 123",
    });
    expect(envio.items).toHaveLength(1);
  });

  it("arma el pedido con los precios de la API y no lo duplica", async () => {
    const f = await farmacia(`pedido-${randomUUID().slice(0, 8)}`);
    const slug = (await gestion.configuracion(f.user.id, f.org.id)).slug;
    const requestId = randomUUID();
    const pedido = {
      requestId,
      items: [
        { productId: f.conStock.id, quantity: 2 },
        { productId: f.conStock.id, quantity: 1 },
      ],
      delivery: "PICKUP" as const,
    };
    const creado = await publico.crearPedido(slug, f.cookie, pedido);
    expect(creado.number).toBe(1);
    expect(creado.totalMinor).toBe("2400");
    expect(creado.items).toEqual([
      expect.objectContaining({ quantity: 3, unitPriceMinor: "800" }),
    ]);
    // Reintento con el mismo id y contenido: el mismo pedido.
    expect((await publico.crearPedido(slug, f.cookie, pedido)).id).toBe(
      creado.id,
    );
    // Mismo id con otro contenido: rechazo.
    await expect(
      publico.crearPedido(slug, f.cookie, {
        ...pedido,
        items: [{ productId: f.conStock.id, quantity: 9 }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    // Un total esperado distinto (precios cambiados) se rechaza.
    await expect(
      publico.crearPedido(slug, f.cookie, {
        ...pedido,
        requestId: randomUUID(),
        expectedTotalMinor: "1",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    // Un medicamento bajo receta se pide como cualquiera (SISTEMA-127):
    // la receta se presenta al retirar o recibir.
    const conReceta = await publico.crearPedido(slug, f.cookie, {
      ...pedido,
      requestId: randomUUID(),
      items: [{ productId: f.receta.id, quantity: 1 }],
    });
    expect(conReceta.items).toEqual([
      expect.objectContaining({ productId: f.receta.id, quantity: 1 }),
    ]);
    // Sin sesión no se pide.
    await expect(
      publico.crearPedido(slug, undefined, {
        ...pedido,
        requestId: randomUUID(),
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("numera sin repetir aunque lleguen pedidos a la vez", async () => {
    const f = await farmacia(`numeros-${randomUUID().slice(0, 8)}`);
    const slug = (await gestion.configuracion(f.user.id, f.org.id)).slug;
    const pedidos = await Promise.all(
      Array.from({ length: 5 }, () =>
        publico.crearPedido(slug, f.cookie, {
          requestId: randomUUID(),
          items: [{ productId: f.conStock.id, quantity: 1 }],
          delivery: "PICKUP",
        }),
      ),
    );
    expect(pedidos.map((p) => p.number).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("la farmacia confirma y entrega; el cliente no cancela lo confirmado", async () => {
    const f = await farmacia(`estados-${randomUUID().slice(0, 8)}`);
    const slug = (await gestion.configuracion(f.user.id, f.org.id)).slug;
    const creado = await publico.crearPedido(slug, f.cookie, {
      requestId: randomUUID(),
      items: [{ productId: f.conStock.id, quantity: 1 }],
      delivery: "PICKUP",
    });
    await expect(
      gestion.decidir(f.user.id, f.org.id, creado.id, "entregar", {
        expectedStatus: "RECEIVED",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    const confirmado = await gestion.decidir(
      f.user.id,
      f.org.id,
      creado.id,
      "confirmar",
      { expectedStatus: "RECEIVED" },
    );
    expect(confirmado.status).toBe("CONFIRMED");
    await expect(
      publico.cancelar(slug, f.cookie, creado.id),
    ).rejects.toBeInstanceOf(ConflictException);
    // Otro empleado lo había visto como recibido: el cambio se rechaza.
    await expect(
      gestion.decidir(f.user.id, f.org.id, creado.id, "rechazar", {
        expectedStatus: "RECEIVED",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    const entregado = await gestion.decidir(
      f.user.id,
      f.org.id,
      creado.id,
      "entregar",
      { expectedStatus: "CONFIRMED" },
    );
    expect(entregado.status).toBe("DELIVERED");
    // El pedido no tocó el stock: se vende después en Ventas.
    const lote = await db.productLot.findFirstOrThrow({
      where: { productId: f.conStock.id },
    });
    expect(lote.quantity).toBe(5);
  });

  it("con el switch, entregar descuenta el stock y sin stock no entrega", async () => {
    const f = await farmacia(`stock-entrega-${randomUUID().slice(0, 8)}`);
    const slug = (await gestion.configuracion(f.user.id, f.org.id)).slug;
    await db.catalogSettings.update({
      where: { organizationId: f.org.id },
      data: { deductStockOnDelivery: true, showOutOfStock: true },
    });
    const confirmar = async (quantity: number) => {
      const creado = await publico.crearPedido(slug, f.cookie, {
        requestId: randomUUID(),
        items: [{ productId: f.conStock.id, quantity }],
        delivery: "PICKUP",
      });
      await gestion.decidir(f.user.id, f.org.id, creado.id, "confirmar", {
        expectedStatus: "RECEIVED",
      });
      return creado;
    };

    const chico = await confirmar(3);
    const entregado = await gestion.decidir(
      f.user.id,
      f.org.id,
      chico.id,
      "entregar",
      { expectedStatus: "CONFIRMED" },
    );
    expect(entregado.stockDeducted).toBe(true);
    const lote = await db.productLot.findFirstOrThrow({
      where: { productId: f.conStock.id },
    });
    expect(lote.quantity).toBe(2);
    const movimiento = await db.inventoryMovement.findFirstOrThrow({
      where: { referenceType: "CATALOG_ORDER", referenceId: chico.id },
    });
    expect(movimiento).toMatchObject({ type: "ADJUSTMENT_OUT", quantity: -3 });

    // Quedan 2: un pedido de 5 no se entrega y no toca nada.
    const grande = await confirmar(5);
    await expect(
      gestion.decidir(f.user.id, f.org.id, grande.id, "entregar", {
        expectedStatus: "CONFIRMED",
      }),
    ).rejects.toThrow("faltan 3");
    const sinCambios = await db.catalogOrder.findUniqueOrThrow({
      where: { id: grande.id },
    });
    expect(sinCambios.status).toBe("CONFIRMED");
    expect(
      (await db.productLot.findFirstOrThrow({ where: { id: lote.id } }))
        .quantity,
    ).toBe(2);
  });

  it("aplica sólo las ofertas del catálogo, con foto y tope compartido", async () => {
    const f = await farmacia(`ofertas-${randomUUID().slice(0, 8)}`);
    const slug = (await gestion.configuracion(f.user.id, f.org.id)).slug;
    const oferta = async (
      channel: "POS" | "CATALOG" | "BOTH",
      datos: {
        type: "PERCENT" | "TIERED";
        percentBps?: number;
        maxUnitsTotal?: number;
        tiers?: { minQuantity: number; percentBps: number }[];
      },
    ) => {
      const creada = await db.offer.create({
        data: {
          organizationId: f.org.id,
          name: `Oferta ${channel}`,
          status: "PUBLISHED",
          startsAt: new Date("2026-01-01T00:00:00Z"),
          createdById: f.user.id,
          channel,
          type: datos.type,
          percentBps: datos.percentBps ?? null,
          maxUnitsTotal: datos.maxUnitsTotal ?? null,
        },
      });
      await db.offerTarget.create({
        data: {
          organizationId: f.org.id,
          offerId: creada.id,
          kind: "PRODUCT",
          productId: f.conStock.id,
        },
      });
      for (const tier of datos.tiers ?? [])
        await db.offerTier.create({
          data: { organizationId: f.org.id, offerId: creada.id, ...tier },
        });
      return creada;
    };
    // De mostrador: no aplica en el catálogo.
    await oferta("POS", { type: "PERCENT", percentBps: 5000 });
    // Del catálogo: escalones 2+ -10 %, 4+ -20 %, tope total 5 unidades.
    const escalones = await oferta("CATALOG", {
      type: "TIERED",
      maxUnitsTotal: 5,
      tiers: [
        { minQuantity: 2, percentBps: 1000 },
        { minQuantity: 4, percentBps: 2000 },
      ],
    });

    const lista = await publico.productos(slug, f.cookie, {});
    expect(lista.items[0]?.ofertas.map((o) => o.label)).toEqual([
      "x2 → 10% | x4 → 20%",
    ]);
    // Ventas (sin canal) no ve la del catálogo.
    const enVentas = await cargarOfertasMotor(db, f.org.id, {
      desde: new Date(),
    });
    expect(enVentas.map((o) => o.name)).toEqual(["Oferta POS"]);

    // Precio mayorista 800: 4 unidades = 3200 - 20 % = 2560.
    const cotizado = await publico.cotizar(slug, f.cookie, [
      { productId: f.conStock.id, quantity: 4 },
    ]);
    expect(cotizado).toMatchObject({ totalMinor: "2560", ahorroMinor: "640" });

    const creado = await publico.crearPedido(slug, f.cookie, {
      requestId: randomUUID(),
      items: [{ productId: f.conStock.id, quantity: 4 }],
      delivery: "PICKUP",
      expectedTotalMinor: "2560",
    });
    expect(creado.totalMinor).toBe("2560");
    expect(creado.items[0]).toMatchObject({
      unitPriceMinor: "800",
      discountMinor: "640",
      totalMinor: "2560",
    });
    const foto = await db.catalogOrderOffer.findFirstOrThrow({
      where: { orderId: creado.id },
    });
    expect(foto).toMatchObject({ offerId: escalones.id, units: 4 });

    // Del tope de 5 queda 1: en un segundo pedido de 2, sólo una unidad
    // lleva el escalón (10 % de 800), como en Ventas.
    const segundo = await publico.cotizar(slug, f.cookie, [
      { productId: f.conStock.id, quantity: 2 },
    ]);
    expect(segundo.ahorroMinor).toBe("80");
  });

  it("sin el módulo habilitado no hay catálogo ni ofertas de catálogo", async () => {
    const f = await farmacia(`modulo-${randomUUID().slice(0, 8)}`);
    const slug = (await gestion.configuracion(f.user.id, f.org.id)).slug;
    await db.organization.update({
      where: { id: f.org.id },
      data: { catalogEnabled: false },
    });
    // La gestión no lo deja usar y la página pública no se ofrece.
    await expect(gestion.configuracion(f.user.id, f.org.id)).rejects.toThrow(
      "no está habilitada",
    );
    await expect(publico.portada(slug, f.cookie)).rejects.toThrow(
      "no está disponible",
    );
    // Nada de lo cargado se borra: al volver a habilitarlo sigue igual.
    await db.organization.update({
      where: { id: f.org.id },
      data: { catalogEnabled: true },
    });
    expect((await publico.portada(slug, f.cookie)).user?.email).toBe(
      "compras@sol.test",
    );
  });

  it("desactivar al usuario corta su sesión y la dirección no se repite", async () => {
    const f = await farmacia(`sesion-${randomUUID().slice(0, 8)}`);
    const config = await gestion.configuracion(f.user.id, f.org.id);
    const [usuario] = await gestion.usuarios(f.user.id, f.org.id);
    expect(usuario?.email).toBe("compras@sol.test");
    await gestion.cambiarUsuario(f.user.id, f.org.id, usuario!.id, {
      active: false,
    });
    expect((await publico.portada(config.slug, f.cookie)).user).toBeNull();

    const otra = await farmacia(`otra-${randomUUID().slice(0, 8)}`);
    await expect(
      gestion.guardarConfiguracion(otra.user.id, otra.org.id, {
        ...(await gestion.configuracion(otra.user.id, otra.org.id)),
        priceListId: null,
        slug: config.slug,
      }),
    ).rejects.toThrow("ya la usa otra empresa");
    // Una contraseña mal escrita no entra.
    await db.catalogPortalUser.update({
      where: { id: usuario!.id },
      data: { active: true, passwordHash: await hash("otra-clave-12") },
    });
    await expect(
      publico.ingresar(config.slug, "compras@sol.test", "clave-segura-1"),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it("eliminar a un usuario le quita el acceso, deja sus pedidos y libera su correo", async () => {
    const f = await farmacia(`eliminar-${randomUUID().slice(0, 8)}`);
    const config = await gestion.configuracion(f.user.id, f.org.id);
    const [usuario] = await gestion.usuarios(f.user.id, f.org.id);
    const pedido = await publico.crearPedido(config.slug, f.cookie, {
      requestId: randomUUID(),
      items: [{ productId: f.conStock.id, quantity: 1 }],
      delivery: "PICKUP",
    });
    // Otra empresa no lo puede eliminar.
    const otra = await farmacia(`ajena-${randomUUID().slice(0, 8)}`);
    await expect(
      gestion.eliminarUsuario(otra.user.id, otra.org.id, usuario!.id),
    ).rejects.toThrow("No encontramos ese usuario");

    await gestion.eliminarUsuario(f.user.id, f.org.id, usuario!.id);

    expect(await gestion.usuarios(f.user.id, f.org.id)).toEqual([]);
    expect((await publico.portada(config.slug, f.cookie)).user).toBeNull();
    await expect(
      publico.ingresar(config.slug, "compras@sol.test", "clave-segura-1"),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    // Ya no existe para la gestión: ni cambiarlo ni eliminarlo otra vez.
    await expect(
      gestion.cambiarUsuario(f.user.id, f.org.id, usuario!.id, {
        active: true,
      }),
    ).rejects.toThrow("No encontramos ese usuario");
    await expect(
      gestion.eliminarUsuario(f.user.id, f.org.id, usuario!.id),
    ).rejects.toThrow("No encontramos ese usuario");
    // El pedido que ya había hecho sigue y se puede atender.
    const confirmado = await gestion.decidir(
      f.user.id,
      f.org.id,
      pedido.id,
      "confirmar",
      { expectedStatus: "RECEIVED" },
    );
    expect(confirmado.status).toBe("CONFIRMED");
    const cliente = await db.customer.findUniqueOrThrow({
      where: { id: usuario!.customerId },
    });
    expect(cliente.active).toBe(true);
    expect(
      await db.auditLog.count({
        where: {
          entityId: usuario!.id,
          action: "CATALOG_PORTAL_USER_DELETED",
        },
      }),
    ).toBe(1);

    // El mismo correo puede volver a usarse, como usuario nuevo.
    const nuevo = await gestion.crearUsuario(f.user.id, f.org.id, {
      customerId: usuario!.customerId,
      name: "Compras Sol",
      email: "compras@sol.test",
      password: "clave-segura-2",
    });
    expect(nuevo.id).not.toBe(usuario!.id);
    expect(await gestion.usuarios(f.user.id, f.org.id)).toHaveLength(1);
  });

  /** JPEG mínimo válido de las medidas pedidas (sin imagen real). */
  function jpeg(ancho = 1600, alto = 533) {
    const bytes = Buffer.from([
      0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 0, 0, 0, 1, 1, 0x11, 0, 0xff, 0xda,
      0, 8, 1, 1, 0, 0, 63, 0, 0xff, 0xd9,
    ]);
    bytes.writeUInt16BE(alto, 7);
    bytes.writeUInt16BE(ancho, 9);
    return `data:image/jpeg;base64,${bytes.toString("base64")}`;
  }

  it("vitrina: banners con destino, avisos y filtros (SISTEMA-124)", async () => {
    const f = await farmacia(`vitrina-${randomUUID().slice(0, 8)}`);
    const config = await gestion.configuracion(f.user.id, f.org.id);
    const slug = config.slug;
    const lab = await db.laboratory.create({
      data: { organizationId: f.org.id, name: "Laboratorio Sur" },
    });
    await db.product.update({
      where: { id: f.conStock.id },
      data: { laboratoryId: lab.id },
    });

    // Avisos: se limpian; sin el campo, no cambian.
    await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...config,
      priceListId: null,
      announcements: ["  Envío   gratis ", "", "Abierto 24 h"],
      announcementSpacing: "WIDE",
    });
    const sinAvisos = await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...config,
      priceListId: null,
      announcements: undefined,
      announcementSpacing: undefined,
    });
    expect(sinAvisos).toMatchObject({
      announcements: ["Envío gratis", "Abierto 24 h"],
      announcementSpacing: "WIDE",
    });

    // Alta con destino laboratorio, búsqueda, producto y todas las ofertas.
    const deLab = await banners.crear(f.user.id, f.org.id, {
      image: jpeg(),
      title: "Laboratorio Sur",
      linkType: "LABORATORY",
      linkValue: lab.id,
    });
    const deBusqueda = await banners.crear(f.user.id, f.org.id, {
      image: jpeg(),
      title: "Agua",
      linkType: "SEARCH",
      linkValue: "  agua ",
    });
    const deProducto = await banners.crear(f.user.id, f.org.id, {
      image: jpeg(),
      title: "El agua",
      linkType: "PRODUCT",
      linkValue: f.conStock.id,
    });
    const deOfertas = await banners.crear(f.user.id, f.org.id, {
      image: jpeg(),
      title: "Ofertas",
      linkType: "ALL_OFFERS",
    });
    expect(deBusqueda.linkValue).toBe("agua");
    expect(deOfertas).toMatchObject({
      linkType: "ALL_OFFERS",
      linkValue: null,
    });
    expect(
      [deLab, deBusqueda, deProducto, deOfertas].map((b) => b.position),
    ).toEqual([0, 1, 2, 3]);

    // Un producto con receta puede ser destino (SISTEMA-127).
    const deReceta = await banners.crear(f.user.id, f.org.id, {
      image: jpeg(),
      title: "Receta",
      linkType: "PRODUCT",
      linkValue: f.receta.id,
    });
    expect(deReceta).toMatchObject({ linkType: "PRODUCT", position: 4 });
    // Destinos rechazados: oferta de mostrador, ajenos.
    const deMostrador = await db.offer.create({
      data: {
        organizationId: f.org.id,
        name: "Sólo mostrador",
        status: "PUBLISHED",
        startsAt: new Date("2026-01-01T00:00:00Z"),
        createdById: f.user.id,
        channel: "POS",
        type: "PERCENT",
        percentBps: 1000,
      },
    });
    await expect(
      banners.crear(f.user.id, f.org.id, {
        image: jpeg(),
        title: "Mostrador",
        linkType: "OFFER",
        linkValue: deMostrador.id,
      }),
    ).rejects.toThrow("no es de la tienda online");
    const otra = await farmacia(`ajena-${randomUUID().slice(0, 8)}`);
    const labAjeno = await db.laboratory.create({
      data: { organizationId: otra.org.id, name: "Ajeno" },
    });
    await expect(
      banners.crear(f.user.id, f.org.id, {
        image: jpeg(),
        title: "Ajeno",
        linkType: "LABORATORY",
        linkValue: labAjeno.id,
      }),
    ).rejects.toThrow("no existe");
    await expect(
      banners.crear(f.user.id, f.org.id, {
        // Tope vigente desde SISTEMA-143: 2400 × 1200 (antes 2000).
        image: jpeg(2600, 600),
        title: "Muy ancho",
      }),
    ).rejects.toThrow("2400 × 1200");

    // Portada sin sesión (el catálogo no pide ingresar): avisos y banners.
    // Sin precios a la vista no hay ofertas: "todas las ofertas" no lleva a
    // ningún lado.
    const portada = await publico.portada(slug, undefined);
    expect(portada.announcements).toEqual(["Envío gratis", "Abierto 24 h"]);
    expect(portada.banners.map((b) => b.destino)).toEqual([
      {
        tipo: "LABORATORY",
        valor: lab.id,
        valores: [lab.id],
        etiqueta: "Laboratorio Sur",
      },
      { tipo: "SEARCH", valor: "agua", valores: [], etiqueta: "agua" },
      {
        tipo: "PRODUCT",
        valor: f.conStock.id,
        valores: [f.conStock.id],
        etiqueta: "Agua",
      },
      null,
      // El de receta también se publica (SISTEMA-127).
      {
        tipo: "PRODUCT",
        valor: f.receta.id,
        valores: [f.receta.id],
        etiqueta: "Antibiótico",
      },
    ]);
    const imagen = await publico.imagenBanner(slug, undefined, deLab.id);
    expect(imagen.length).toBeGreaterThan(0);

    // Con "pedir ingresar" y sin sesión: ni avisos ni banners, y la imagen
    // pide ingresar. Con sesión, se ven.
    await db.catalogSettings.update({
      where: { organizationId: f.org.id },
      data: { requireLogin: true },
    });
    const bloqueada = await publico.portada(slug, undefined);
    expect(bloqueada.announcements).toEqual([]);
    expect(bloqueada.banners).toEqual([]);
    await expect(
      publico.imagenBanner(slug, undefined, deLab.id),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect((await publico.portada(slug, f.cookie)).banners).toHaveLength(5);
    expect(
      (await publico.imagenBanner(slug, f.cookie, deLab.id)).length,
    ).toBeGreaterThan(0);

    // Filtro por laboratorio y la lista de laboratorios.
    const delLab = await publico.productos(slug, f.cookie, {
      laboratorio: [lab.id],
    });
    expect(delLab.items.map((p) => p.name)).toEqual(["Agua"]);
    expect(await publico.laboratorios(slug, f.cookie)).toEqual([
      { id: lab.id, name: "Laboratorio Sur", productos: 1 },
    ]);

    // "Con stock": con el catálogo mostrando todo, deja sólo lo que hay.
    await db.catalogSettings.update({
      where: { organizationId: f.org.id },
      data: { showOutOfStock: true },
    });
    const todos = await publico.productos(slug, f.cookie, {});
    expect(todos.items.map((p) => p.name)).toEqual([
      "Agua",
      "Antibiótico",
      "Jabón",
    ]);
    const conStock = await publico.productos(slug, f.cookie, {
      soloConStock: true,
    });
    expect(conStock.items.map((p) => p.name)).toEqual(["Agua", "Antibiótico"]);

    // Filtro por oferta: sólo los productos que toca, y la lista de ofertas.
    const delCatalogo = await db.offer.create({
      data: {
        organizationId: f.org.id,
        name: "Jabón -10%",
        status: "PUBLISHED",
        startsAt: new Date("2026-01-01T00:00:00Z"),
        createdById: f.user.id,
        channel: "CATALOG",
        type: "PERCENT",
        percentBps: 1000,
      },
    });
    await db.offerTarget.create({
      data: {
        organizationId: f.org.id,
        offerId: delCatalogo.id,
        kind: "PRODUCT",
        productId: f.sinStock.id,
      },
    });
    const deLaOferta = await publico.productos(slug, f.cookie, {
      oferta: [delCatalogo.id],
    });
    expect(deLaOferta.items.map((p) => p.name)).toEqual(["Jabón"]);
    expect(await publico.listaDeOfertas(slug, f.cookie)).toEqual([
      { id: delCatalogo.id, name: "Jabón -10%" },
    ]);
    // Con ofertas vigentes, "todas las ofertas" ya lleva a algún lado.
    expect(
      (await publico.portada(slug, f.cookie)).banners[3]?.destino,
    ).toMatchObject({ tipo: "ALL_OFFERS", valor: null });

    // Orden: completo funciona; incompleto se rechaza.
    const ordenados = await banners.ordenar(f.user.id, f.org.id, [
      deOfertas.id,
      deProducto.id,
      deBusqueda.id,
      deLab.id,
      deReceta.id,
    ]);
    expect(ordenados.map((b) => b.id)).toEqual([
      deOfertas.id,
      deProducto.id,
      deBusqueda.id,
      deLab.id,
      deReceta.id,
    ]);
    await expect(
      banners.ordenar(f.user.id, f.org.id, [deLab.id]),
    ).rejects.toThrow("cambiaron");

    // Ordenar cambió la versión: editar con la vieja da 409.
    await expect(
      banners.cambiar(f.user.id, f.org.id, deLab.id, {
        title: "Otro nombre",
        expectedUpdatedAt: deLab.updatedAt,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    const actual = ordenados.find((b) => b.id === deLab.id)!;
    const sinDestino = await banners.cambiar(f.user.id, f.org.id, deLab.id, {
      title: "Otro nombre",
      linkType: null,
      linkValue: null,
      expectedUpdatedAt: actual.updatedAt,
    });
    expect(sinDestino).toMatchObject({
      title: "Otro nombre",
      linkType: null,
      linkValue: null,
      position: 3,
    });

    // Borrar: los siguientes suben un lugar.
    await banners.borrar(f.user.id, f.org.id, deOfertas.id);
    const quedan = await banners.listar(f.user.id, f.org.id);
    expect(quedan.map((b) => [b.id, b.position])).toEqual([
      [deProducto.id, 0],
      [deBusqueda.id, 1],
      [deLab.id, 2],
      [deReceta.id, 3],
    ]);
    expect(quedan[0]?.image).toMatch(/^data:image\/jpeg;base64,/);

    const auditorias = await db.auditLog.groupBy({
      by: ["action"],
      where: { organizationId: f.org.id, entityType: "CatalogBanner" },
      _count: { _all: true },
    });
    expect(
      Object.fromEntries(auditorias.map((a) => [a.action, a._count._all])),
    ).toEqual({
      CATALOG_BANNER_CREATED: 5,
      CATALOG_BANNERS_REORDERED: 1,
      CATALOG_BANNER_UPDATED: 1,
      CATALOG_BANNER_DELETED: 1,
    });
  });
  it("Mi cuenta: el cliente ve su saldo, lo que debe y sus pagos (SISTEMA-124)", async () => {
    const f = await farmacia(`cuenta-${randomUUID().slice(0, 8)}`);
    const slug = (await gestion.configuracion(f.user.id, f.org.id)).slug;
    // Una venta a cuenta de 2 aguas ($ 20) que vence el 10/11 y un pago de $ 5.
    const venta = await db.sale.create({
      data: {
        organizationId: f.org.id,
        branchId: f.branch.id,
        customerId: f.cliente.id,
        status: "COMPLETED",
        totalMinor: 2000n,
        completedAt: new Date("2026-11-01T13:00:00Z"),
        accountDueDate: new Date("2026-11-10"),
        items: {
          create: {
            productId: f.conStock.id,
            quantity: 2,
            unitPriceMinor: 1000n,
          },
        },
        payments: { create: { method: "ACCOUNT", amountMinor: 2000n } },
      },
      include: { items: true },
    });
    await db.customerAccountMovement.create({
      data: {
        organizationId: f.org.id,
        branchId: f.branch.id,
        customerId: f.cliente.id,
        saleId: venta.id,
        type: "DEBIT",
        amountMinor: 2000n,
        createdAt: new Date("2026-11-01T13:00:00Z"),
      },
    });
    const pago = await db.customerAccountMovement.create({
      data: {
        organizationId: f.org.id,
        branchId: f.branch.id,
        customerId: f.cliente.id,
        type: "CREDIT",
        amountMinor: 500n,
        paymentMethod: "CASH",
        note: "Nota interna de la farmacia",
        createdAt: new Date("2026-11-05T13:00:00Z"),
        allocations: [{ saleItemId: venta.items[0]!.id, amountMinor: 500 }],
      },
    });

    // Sin sesión no hay cuenta.
    await expect(publico.miCuenta(slug, undefined)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    // Con movimientos tiene cuenta corriente: la portada lo dice.
    expect((await publico.portada(slug, f.cookie)).user?.cuentaCorriente).toBe(
      true,
    );
    const cuenta = await publico.miCuenta(slug, f.cookie);
    expect(cuenta).toMatchObject({
      saldoMinor: "1500",
      porPagarMinor: "1500",
      vencidoMinor: "1500",
      comprobantesVencidos: 1,
    });
    expect(cuenta.pendientes).toEqual([
      expect.objectContaining({
        saleId: venta.id,
        vence: "2026-11-10",
        estado: "VENCIDO",
        totalMinor: "2000",
        pagadoMinor: "500",
        saldoMinor: "1500",
      }),
    ]);
    expect(cuenta.pagos).toEqual([
      expect.objectContaining({
        id: pago.id,
        recibo: null,
        importeMinor: "500",
        medios: [{ medio: "Efectivo", importeMinor: "500" }],
      }),
    ]);
    expect(cuenta.movimientos.map((m) => m.concepto)).toEqual([
      "Pago",
      "Compra",
    ]);
    // Nunca las notas internas de la farmacia.
    expect(JSON.stringify(cuenta)).not.toContain("Nota interna");

    // El recibo del pago, con los datos del cliente.
    const recibo = await publico.miRecibo(slug, f.cookie, pago.id);
    expect(recibo.recibo).toMatchObject({
      numero: "Recibo s/n",
      importeMinor: "500",
      saldoDespuesMinor: "1500",
    });
    expect(recibo.cliente.nombre).toBe("Geriátrico Sol");

    // La venta no se facturó en ARCA: se ve su comprobante interno
    // (SISTEMA-129), sin factura.
    const comprobante = await publico.miComprobante(slug, f.cookie, venta.id);
    expect(comprobante.factura).toBeNull();
    expect(comprobante.interno).toMatchObject({
      clase: "INTERNO",
      numero: venta.id.slice(0, 8).toUpperCase(),
    });

    // Un cliente sin cuenta corriente no tiene "Mi cuenta", y lo de otro
    // cliente no se ve.
    const otra = await farmacia(`cuenta-otra-${randomUUID().slice(0, 8)}`);
    const otroSlug = (await gestion.configuracion(otra.user.id, otra.org.id))
      .slug;
    expect(
      (await publico.portada(otroSlug, otra.cookie)).user?.cuentaCorriente,
    ).toBe(false);
    await expect(
      publico.miCuenta(otroSlug, otra.cookie),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      publico.miRecibo(otroSlug, otra.cookie, pago.id),
    ).rejects.toBeInstanceOf(NotFoundException);
    // Con la cuenta habilitada, aunque no deba nada, la ve en cero.
    await db.customer.update({
      where: { id: otra.cliente.id },
      data: { creditEnabled: true },
    });
    expect((await publico.miCuenta(otroSlug, otra.cookie)).saldoMinor).toBe(
      "0",
    );
  });
  it("no acepta un pedido por debajo del mínimo (SISTEMA-124)", async () => {
    const f = await farmacia(`minimo-${randomUUID().slice(0, 8)}`);
    const config = await gestion.configuracion(f.user.id, f.org.id);
    const guardada = await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...config,
      priceListId: null,
      minimumOrderMinor: "2000",
    });
    expect(guardada.minimumOrderMinor).toBe("2000");
    expect(
      (await publico.portada(config.slug, f.cookie)).minimumOrderMinor,
    ).toBe("2000");
    const pedido = (quantity: number) => ({
      requestId: randomUUID(),
      items: [{ productId: f.conStock.id, quantity }],
      delivery: "PICKUP" as const,
    });
    // El cliente compra a la lista mayorista ($ 8): 2 × $ 8 = $ 16, faltan $ 4.
    await expect(
      publico.crearPedido(config.slug, f.cookie, pedido(2)),
    ).rejects.toThrow("El pedido mínimo es de $20: te faltan $4.");
    expect(
      (await publico.crearPedido(config.slug, f.cookie, pedido(3))).totalMinor,
    ).toBe("2400");
    // Sin el campo no cambia; vacío, sin mínimo.
    expect(
      (
        await gestion.guardarConfiguracion(f.user.id, f.org.id, {
          ...config,
          priceListId: null,
          minimumOrderMinor: undefined,
        })
      ).minimumOrderMinor,
    ).toBe("2000");
    const sinMinimo = await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...config,
      priceListId: null,
      minimumOrderMinor: "",
    });
    expect(sinMinimo.minimumOrderMinor).toBeNull();
    expect(
      (await publico.crearPedido(config.slug, f.cookie, pedido(1))).totalMinor,
    ).toBe("800");
  });
  it("grupos de clientes: el banner de un grupo lo ve sólo ese grupo (SISTEMA-127)", async () => {
    const f = await farmacia(`grupos-${randomUUID().slice(0, 8)}`);
    const slug = (await gestion.configuracion(f.user.id, f.org.id)).slug;
    const barrio = await grupos.crear(
      f.user.id,
      f.org.id,
      "  Clientes del  barrio ",
    );
    expect(barrio).toMatchObject({ name: "Clientes del barrio", clientes: 0 });
    await expect(
      grupos.crear(f.user.id, f.org.id, "clientes del barrio"),
    ).rejects.toBeInstanceOf(ConflictException);
    const otro = await grupos.crear(f.user.id, f.org.id, "Obras sociales");

    // El grupo es del cliente: lo ven sus usuarios en la lista del portal.
    await grupos.asignar(f.user.id, f.org.id, f.cliente.id, barrio.id);
    const usuarios = await gestion.usuarios(f.user.id, f.org.id);
    expect(usuarios[0]).toMatchObject({
      groupId: barrio.id,
      groupName: "Clientes del barrio",
    });
    expect(
      (await grupos.listar(f.user.id, f.org.id)).find((g) => g.id === barrio.id)
        ?.clientes,
    ).toBe(1);

    // Un banner para el grupo y otro para todos.
    const delBarrio = await banners.crear(f.user.id, f.org.id, {
      image: jpeg(),
      title: "Sólo el barrio",
      customerGroupIds: [barrio.id],
    });
    expect(delBarrio.customerGroupIds).toEqual([barrio.id]);
    await banners.crear(f.user.id, f.org.id, {
      image: jpeg(),
      title: "Para todos",
    });
    const titulos = async (cookie: string | undefined) =>
      (await publico.portada(slug, cookie)).banners.map((b) => b.title);
    expect(await titulos(f.cookie)).toEqual(["Sólo el barrio", "Para todos"]);
    expect(await titulos(undefined)).toEqual(["Para todos"]);
    // De otro grupo, no lo ve.
    await grupos.asignar(f.user.id, f.org.id, f.cliente.id, otro.id);
    expect(await titulos(f.cookie)).toEqual(["Para todos"]);

    // Un grupo que usa un banner no se da de baja; sin uso, sí, y el cliente
    // queda sin grupo.
    await expect(grupos.borrar(f.user.id, f.org.id, barrio.id)).rejects.toThrow(
      "Sólo el barrio",
    );
    await grupos.borrar(f.user.id, f.org.id, otro.id);
    expect(
      (await gestion.usuarios(f.user.id, f.org.id))[0]?.groupId,
    ).toBeNull();
    // Un grupo dado de baja no se puede elegir en un banner.
    await expect(
      banners.crear(f.user.id, f.org.id, {
        image: jpeg(),
        title: "Viejo",
        customerGroupIds: [otro.id],
      }),
    ).rejects.toThrow("dado de baja");
  });

  it("un banner lleva a varios laboratorios o productos (SISTEMA-125)", async () => {
    const f = await farmacia(`varios-${randomUUID().slice(0, 8)}`);
    const config = await gestion.configuracion(f.user.id, f.org.id);
    await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...config,
      priceListId: null,
      showOutOfStock: true,
    });
    const [sur, norte] = await Promise.all(
      ["Sur", "Norte"].map((name) =>
        db.laboratory.create({ data: { organizationId: f.org.id, name } }),
      ),
    );
    await db.product.update({
      where: { id: f.conStock.id },
      data: { laboratoryId: sur!.id },
    });
    await db.product.update({
      where: { id: f.sinStock.id },
      data: { laboratoryId: norte!.id },
    });
    const deLabs = await banners.crear(f.user.id, f.org.id, {
      image: jpeg(),
      title: "Los dos",
      linkType: "LABORATORY",
      linkValues: [sur!.id, norte!.id, sur!.id],
    });
    // Se guardan sin repetir.
    expect(deLabs.linkValues).toEqual([sur!.id, norte!.id]);
    const deProductos = await banners.crear(f.user.id, f.org.id, {
      image: jpeg(),
      title: "Dos productos",
      linkType: "PRODUCT",
      linkValues: [f.conStock.id, f.sinStock.id],
    });
    // Uno que no se publica (de baja) frena todo el banner.
    const deBaja = await db.product.create({
      data: { organizationId: f.org.id, name: "De baja", active: false },
    });
    await expect(
      banners.crear(f.user.id, f.org.id, {
        image: jpeg(),
        title: "Con uno de baja",
        linkType: "PRODUCT",
        linkValues: [f.conStock.id, deBaja.id],
      }),
    ).rejects.toThrow("Alguno de los productos");
    const portada = await publico.portada(config.slug, f.cookie);
    const destinos = portada.banners.map((b) => b.destino);
    expect(destinos).toEqual([
      {
        tipo: "LABORATORY",
        valor: sur!.id,
        valores: [sur!.id, norte!.id],
        etiqueta: "Sur y Norte",
      },
      {
        tipo: "PRODUCT",
        valor: f.conStock.id,
        valores: [f.conStock.id, f.sinStock.id],
        etiqueta: "Agua y Jabón",
      },
    ]);
    // El listado filtra por varios laboratorios o productos a la vez.
    const nombres = async (filtro: {
      laboratorio?: string[];
      productos?: string[];
    }) =>
      (await publico.productos(config.slug, f.cookie, filtro)).items
        .map((p) => p.name)
        .sort();
    expect(await nombres({ laboratorio: [sur!.id, norte!.id] })).toEqual([
      "Agua",
      "Jabón",
    ]);
    expect(await nombres({ laboratorio: [norte!.id] })).toEqual(["Jabón"]);
    expect(await nombres({ productos: deProductos.linkValues })).toEqual([
      "Agua",
      "Jabón",
    ]);
  });

  it("el catálogo usa su logo propio o el de la farmacia (SISTEMA-125)", async () => {
    const f = await farmacia(`logo-${randomUUID().slice(0, 8)}`);
    const config = await gestion.configuracion(f.user.id, f.org.id);
    // Sin ningún logo, el catálogo no muestra.
    expect((await publico.portada(config.slug, f.cookie)).hasLogo).toBe(false);
    expect(await gestion.logo(f.user.id, f.org.id)).toEqual({
      propio: null,
      deLaFarmacia: null,
    });
    // El de la farmacia, por defecto.
    const deLaFarmacia = jpeg(200, 100);
    await db.organization.update({
      where: { id: f.org.id },
      data: {
        documentLogo: new Uint8Array(
          Buffer.from(deLaFarmacia.split(",")[1]!, "base64"),
        ),
        documentLogoUpdatedAt: new Date(),
      },
    });
    expect((await publico.portada(config.slug, f.cookie)).hasLogo).toBe(true);
    expect((await publico.logo(config.slug)).contenido.toString("base64")).toBe(
      deLaFarmacia.split(",")[1],
    );
    // Uno propio tiene prioridad; con null se vuelve al de la farmacia.
    const propio = jpeg(300, 120);
    const guardado = await gestion.guardarLogo(f.user.id, f.org.id, propio);
    expect(guardado.propio).toBe(propio);
    expect((await publico.logo(config.slug)).contenido.toString("base64")).toBe(
      propio.split(",")[1],
    );
    const version = (await publico.portada(config.slug, f.cookie)).logoVersion;
    expect(version).toBeTruthy();
    await gestion.guardarLogo(f.user.id, f.org.id, null);
    expect((await publico.logo(config.slug)).contenido.toString("base64")).toBe(
      deLaFarmacia.split(",")[1],
    );
    // Sin propio manda el de la gestión, con su transparencia (SISTEMA-189).
    const antes = (await publico.portada(config.slug, f.cookie)).logoVersion;
    const webp = Buffer.from("RIFF0000WEBPVP8 ");
    await db.organization.update({
      where: { id: f.org.id },
      data: {
        ticketHeader: {
          logoImage: `data:image/webp;base64,${webp.toString("base64")}`,
        },
      },
    });
    expect(await publico.logo(config.slug)).toEqual({
      contenido: webp,
      tipo: "image/webp",
    });
    const portada = await publico.portada(config.slug, f.cookie);
    expect(portada.hasLogo).toBe(true);
    expect(portada.logoVersion).not.toBe(antes);
    // Una imagen dañada no se guarda.
    await expect(
      gestion.guardarLogo(f.user.id, f.org.id, "data:image/png;base64,AAAA"),
    ).rejects.toThrow();
  });

  it("cada usuario del catálogo puede tener su propio mínimo (SISTEMA-125)", async () => {
    const f = await farmacia(`minuser-${randomUUID().slice(0, 8)}`);
    const config = await gestion.configuracion(f.user.id, f.org.id);
    await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...config,
      priceListId: null,
      minimumOrderMinor: "2000",
    });
    const [usuario] = await gestion.usuarios(f.user.id, f.org.id);
    expect(usuario!.minimumOrderMinor).toBeNull();
    const pedido = () => ({
      requestId: randomUUID(),
      items: [{ productId: f.conStock.id, quantity: 1 }],
      delivery: "PICKUP" as const,
    });
    // Con el de la farmacia ($ 20), $ 8 no alcanza.
    await expect(
      publico.crearPedido(config.slug, f.cookie, pedido()),
    ).rejects.toThrow("El pedido mínimo es de $20");
    // Uno propio más bajo para este usuario: entra, y la portada lo muestra.
    const cambiado = await gestion.cambiarUsuario(
      f.user.id,
      f.org.id,
      usuario!.id,
      { minimumOrderMinor: "500" },
    );
    expect(cambiado.minimumOrderMinor).toBe("500");
    expect(
      (await publico.portada(config.slug, f.cookie)).minimumOrderMinor,
    ).toBe("500");
    // Sin ingresar se ve el de la farmacia.
    expect(
      (await publico.portada(config.slug, undefined)).minimumOrderMinor,
    ).toBe("2000");
    expect(
      (await publico.crearPedido(config.slug, f.cookie, pedido())).totalMinor,
    ).toBe("800");
    // Más alto que el de la farmacia también vale.
    await gestion.cambiarUsuario(f.user.id, f.org.id, usuario!.id, {
      minimumOrderMinor: "900000",
    });
    await expect(
      publico.crearPedido(config.slug, f.cookie, pedido()),
    ).rejects.toThrow("El pedido mínimo es de $9.000");
    // Vacío: vuelve al de la farmacia. Sin el campo, no cambia.
    await gestion.cambiarUsuario(f.user.id, f.org.id, usuario!.id, {
      name: "Otro nombre",
    });
    expect(
      (await gestion.usuarios(f.user.id, f.org.id))[0]!.minimumOrderMinor,
    ).toBe("900000");
    await gestion.cambiarUsuario(f.user.id, f.org.id, usuario!.id, {
      minimumOrderMinor: "",
    });
    expect(
      (await gestion.usuarios(f.user.id, f.org.id))[0]!.minimumOrderMinor,
    ).toBeNull();
  });

  it("el mínimo sólo para envío a domicilio no frena el retiro (SISTEMA-125)", async () => {
    const f = await farmacia(`minenvio-${randomUUID().slice(0, 8)}`);
    const config = await gestion.configuracion(f.user.id, f.org.id);
    const guardada = await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...config,
      priceListId: null,
      deliveryEnabled: true,
      minimumOrderMinor: "2000",
      minimumOrderScope: "DELIVERY",
    });
    expect(guardada.minimumOrderScope).toBe("DELIVERY");
    expect(
      (await publico.portada(config.slug, f.cookie)).minimumOrderScope,
    ).toBe("DELIVERY");
    const pedido = (delivery: "PICKUP" | "DELIVERY") => ({
      requestId: randomUUID(),
      items: [{ productId: f.conStock.id, quantity: 1 }],
      delivery,
      deliveryAddress: delivery === "DELIVERY" ? "San Martín 123" : undefined,
    });
    // $ 8 con envío: no llega al mínimo de $ 20.
    await expect(
      publico.crearPedido(config.slug, f.cookie, pedido("DELIVERY")),
    ).rejects.toThrow("El mínimo para envío a domicilio es de $20");
    // El mismo pedido para retirar en la farmacia sí entra.
    expect(
      (await publico.crearPedido(config.slug, f.cookie, pedido("PICKUP")))
        .totalMinor,
    ).toBe("800");
    // Un alcance que no existe no se guarda.
    await expect(
      gestion.guardarConfiguracion(f.user.id, f.org.id, {
        ...config,
        priceListId: null,
        minimumOrderScope: "CUALQUIERA",
      }),
    ).rejects.toThrow("mínimo");
  });
  it("módulo Productos: apagado no sirve semáforo ni favoritos; prendido, el nivel y los favoritos de cada uno (SISTEMA-133)", async () => {
    const f = await farmacia(`lista-${randomUUID().slice(0, 8)}`);
    const config = await gestion.configuracion(f.user.id, f.org.id);
    // Arranca apagado: ni semáforo ni favoritos, y la API no los sirve.
    expect(config.productListEnabled).toBe(false);
    expect(config.stockLevelsEnabled).toBe(false);
    expect(
      (await publico.portada(config.slug, f.cookie)).productosHabilitado,
    ).toBe(false);
    const apagado = await publico.productos(config.slug, f.cookie, {});
    expect(
      apagado.items.every((p) => !("stock" in p) && !("favorito" in p)),
    ).toBe(true);
    await expect(
      publico.productos(config.slug, f.cookie, { soloFavoritos: true }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      publico.favorito(config.slug, f.cookie, f.conStock.id, true),
    ).rejects.toBeInstanceOf(NotFoundException);

    // Los cortes se validan: el bajo desde 1 y el medio mayor que el bajo.
    await expect(
      gestion.guardarConfiguracion(f.user.id, f.org.id, {
        ...config,
        productListEnabled: true,
        stockLowMax: 10,
        stockMediumMax: 10,
      }),
    ).rejects.toThrow("mayor que el de stock bajo");
    const prendido = await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...config,
      productListEnabled: true,
      stockLowMax: 3,
      stockMediumMax: 8,
    });
    expect(prendido).toMatchObject({
      productListEnabled: true,
      stockLowMax: 3,
      stockMediumMax: 8,
    });
    expect(
      (await publico.portada(config.slug, f.cookie)).productosHabilitado,
    ).toBe(true);

    // La lista sola no trae el semáforo: tiene su propio interruptor.
    const sinSemaforo = await publico.productos(config.slug, f.cookie, {});
    expect(
      sinSemaforo.items.map((p) => [p.name, "stock" in p, p.favorito]),
    ).toEqual([
      ["Agua", false, false],
      ["Antibiótico", false, false],
    ]);
    await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...config,
      productListEnabled: true,
      stockLevelsEnabled: true,
      stockLowMax: 3,
      stockMediumMax: 8,
    });
    expect(
      (await publico.portada(config.slug, f.cookie)).semaforoHabilitado,
    ).toBe(true);
    // El nivel, nunca las unidades: Agua tiene 5 (Medio) y el antibiótico 9 (Alto).
    const lista = await publico.productos(config.slug, f.cookie, {});
    expect(lista.items.map((p) => [p.name, p.stock, p.favorito])).toEqual([
      ["Agua", "MEDIO", false],
      ["Antibiótico", "ALTO", false],
    ]);

    // Favoritos: sólo con sesión, sólo lo que el catálogo muestra, y repetir
    // la marca no duplica.
    await expect(
      publico.favorito(config.slug, undefined, f.conStock.id, true),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      publico.favorito(config.slug, f.cookie, f.sinStock.id, true),
    ).resolves.toEqual({ productId: f.sinStock.id, favorito: true });
    await publico.favorito(config.slug, f.cookie, f.conStock.id, true);
    await publico.favorito(config.slug, f.cookie, f.conStock.id, true);
    expect(
      await db.catalogFavorite.count({
        where: { organizationId: f.org.id, productId: f.conStock.id },
      }),
    ).toBe(1);
    const otra = await farmacia(`otra-${randomUUID().slice(0, 8)}`);
    const otroProducto = await db.product.findFirstOrThrow({
      where: { organizationId: otra.org.id, name: "Agua" },
    });
    await expect(
      publico.favorito(config.slug, f.cookie, otroProducto.id, true),
    ).rejects.toThrow("ya no está en la tienda");
    await expect(
      publico.productos(config.slug, undefined, { soloFavoritos: true }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    // Jabón no tiene stock y el catálogo no muestra lo que no tiene.
    const favoritos = await publico.productos(config.slug, f.cookie, {
      soloFavoritos: true,
    });
    expect(favoritos.items.map((p) => [p.name, p.favorito])).toEqual([
      ["Agua", true],
    ]);
    // Desmarcar borra la fila.
    await publico.favorito(config.slug, f.cookie, f.conStock.id, false);
    expect(
      (await publico.productos(config.slug, f.cookie, { soloFavoritos: true }))
        .items,
    ).toEqual([]);

    // Apagarlo de nuevo corta la lista y los favoritos, pero no borra nada.
    await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...config,
      productListEnabled: false,
    });
    await expect(
      publico.favorito(config.slug, f.cookie, f.conStock.id, true),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(
      await db.catalogFavorite.count({ where: { organizationId: f.org.id } }),
    ).toBe(1);

    // El semáforo sin la lista: las tarjetas traen el nivel, sin favoritos.
    await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...config,
      productListEnabled: false,
      stockLevelsEnabled: true,
      stockLowMax: 3,
      stockMediumMax: 8,
    });
    const soloSemaforo = await publico.productos(config.slug, f.cookie, {});
    expect(
      soloSemaforo.items.map((p) => [p.name, p.stock, "favorito" in p]),
    ).toEqual([
      ["Agua", "MEDIO", false],
      ["Antibiótico", "ALTO", false],
    ]);
  });

  it("busca por droga, laboratorio y código, sin tildes ni orden (SISTEMA-133)", async () => {
    const f = await farmacia(`busca-${randomUUID().slice(0, 8)}`);
    const slug = (await gestion.configuracion(f.user.id, f.org.id)).slug;
    const laboratorio = await db.laboratory.create({
      data: { organizationId: f.org.id, name: "Bagó" },
    });
    await db.product.update({
      where: { id: f.receta.id },
      data: {
        activeIngredient: "Amoxicilina",
        presentation: "500 mg x 16",
        laboratoryId: laboratorio.id,
      },
    });
    await db.productBarcode.create({
      data: {
        organizationId: f.org.id,
        productId: f.conStock.id,
        code: "7791234567890",
        primary: true,
      },
    });
    const nombres = async (q: string) =>
      (await publico.productos(slug, f.cookie, { q })).items.map((p) => p.name);
    expect(await nombres("antibiotico")).toEqual(["Antibiótico"]);
    expect(await nombres("AMOXICILINA bago")).toEqual(["Antibiótico"]);
    expect(await nombres("x16 500mg")).toEqual(["Antibiótico"]);
    expect(await nombres("779 1234567890")).toEqual(["Agua"]);
    expect(await nombres("ibuprofeno")).toEqual([]);
  });

  it("formas de pago: sólo las que acepta la farmacia, transferencia con sus datos y comprobante (SISTEMA-179)", async () => {
    const f = await farmacia(`pagos-${randomUUID().slice(0, 8)}`);
    const { slug } = await gestion.configuracion(f.user.id, f.org.id);
    const pedir = (paymentMethod: "CASH" | "TRANSFER") =>
      publico.crearPedido(slug, f.cookie, {
        requestId: randomUUID(),
        items: [{ productId: f.conStock.id, quantity: 1 }],
        delivery: "PICKUP",
        paymentMethod,
      });
    const guardarPagos = (
      cambios: Partial<Parameters<typeof formasDePago.guardar>[2]>,
    ) =>
      formasDePago.guardar(f.user.id, f.org.id, {
        cashEnabled: false,
        transferEnabled: false,
        cardEnabled: false,
        mercadoPagoEnabled: false,
        cuentas: [],
        ...cambios,
      });
    const macro = {
      cbu: "2850-5909-4009-0418-1352-01",
      titular: "Farmacia Sol SRL",
      cuit: "30-50001091-2",
      banco: "Banco Macro",
    };
    const billetera = {
      cbu: "0000003110000000001239",
      alias: "farmacia.sol",
      titular: "Farmacia Sol SRL",
      cuit: "30500010912",
      banco: "Mercado Pago",
    };

    // La farmacia del armado sólo prendió el efectivo.
    let portada = await publico.portada(slug, f.cookie);
    expect(portada.formasDePago).toEqual({
      disponibles: ["CASH"],
      // En qué entregas vale el efectivo (SISTEMA-182): las dos de entrada.
      efectivo: { envio: true, retiro: true },
      cuentas: [],
      tarjeta: null,
    });
    await expect(pedir("TRANSFER")).rejects.toThrow(
      "El local no acepta transferencia en la tienda. Elegí efectivo.",
    );

    // Transferencia prendida: pide al menos una cuenta y revisa CBU y CUIT.
    await expect(guardarPagos({ transferEnabled: true })).rejects.toThrow(
      "cargá al menos una cuenta",
    );
    await expect(
      guardarPagos({
        transferEnabled: true,
        cuentas: [macro, { ...billetera, cbu: "0000003110000000001230" }],
      }),
    ).rejects.toThrow("Cuenta 2: revisá el CBU o CVU");
    // Dos cuentas: su banco y su Mercado Pago, en orden.
    const guardadas = await guardarPagos({
      cashEnabled: true,
      transferEnabled: true,
      cuentas: [macro, billetera],
    });
    expect(guardadas.disponibles).toEqual(["CASH", "TRANSFER"]);
    expect(guardadas.cuentas.map((c) => [c.banco, c.cbu])).toEqual([
      ["Banco Macro", "2850590940090418135201"],
      ["Mercado Pago", "0000003110000000001239"],
    ]);
    // Tarjeta y Mercado Pago se guardan, pero sin una cuenta de Mercado Pago
    // habilitada para el catálogo no se ofrecen (SISTEMA-179, etapa 2).
    const conTarjeta = await guardarPagos({
      cashEnabled: true,
      cardEnabled: true,
      cuentas: guardadas.cuentas,
    });
    expect(conTarjeta.disponibles).toEqual(["CASH"]);
    expect(conTarjeta.formas.find((x) => x.forma === "CARD")).toMatchObject({
      prendida: true,
      disponible: false,
    });
    // Con la transferencia apagada las cuentas quedan guardadas.
    expect(conTarjeta.cuentas).toHaveLength(2);
    await guardarPagos({
      cashEnabled: true,
      transferEnabled: true,
      cuentas: guardadas.cuentas,
    });

    // Las cuentas sólo las ve quien inició sesión.
    portada = await publico.portada(slug, f.cookie);
    expect(portada.formasDePago.disponibles).toEqual(["CASH", "TRANSFER"]);
    expect(portada.formasDePago.cuentas.map((c) => c.alias)).toEqual([
      null,
      "farmacia.sol",
    ]);
    expect(
      (await publico.portada(slug, undefined)).formasDePago.cuentas,
    ).toEqual([]);

    // Pedido por transferencia: Mis pedidos dice a dónde transferir.
    const pedido = await pedir("TRANSFER");
    const detalle = await publico.miPedido(slug, f.cookie, pedido.id);
    expect(detalle.cuentasDeTransferencia.map((c) => c.banco)).toEqual([
      "Banco Macro",
      "Mercado Pago",
    ]);
    expect(detalle.comprobantes).toEqual([]);

    // El cliente adjunta el comprobante; un tipo que no va, se rechaza.
    const pdf = Buffer.from("%PDF-1.4 comprobante de prueba");
    await expect(
      publico.adjuntarComprobante(
        slug,
        f.cookie,
        pedido.id,
        "planilla.xlsx",
        pdf,
      ),
    ).rejects.toThrow("foto (JPG, PNG o WebP) o un PDF");
    const conComprobante = await publico.adjuntarComprobante(
      slug,
      f.cookie,
      pedido.id,
      "transferencia.pdf",
      pdf,
    );
    expect(conComprobante.comprobantes).toEqual([
      expect.objectContaining({
        nombre: "transferencia.pdf",
        tipo: "application/pdf",
        tamano: pdf.length,
      }),
    ]);
    const [comprobante] = conComprobante.comprobantes;
    const bajado = await gestion.comprobante(
      f.user.id,
      f.org.id,
      pedido.id,
      comprobante!.id,
    );
    expect(bajado.contenido.equals(pdf)).toBe(true);
    // Un pedido en efectivo no lleva comprobante.
    const enEfectivo = await pedir("CASH");
    await expect(
      publico.adjuntarComprobante(
        slug,
        f.cookie,
        enEfectivo.id,
        "transferencia.pdf",
        pdf,
      ),
    ).rejects.toThrow("no se paga por transferencia");

    // La farmacia marca «Pago recibido»; otra vez no cambia nada.
    await expect(
      gestion.marcarPagoRecibido(
        f.user.id,
        f.org.id,
        enEfectivo.id,
        "RECEIVED",
      ),
    ).rejects.toThrow("Sólo los pedidos por transferencia");
    // Con dos cuentas y sin indicar a cuál, la farmacia tiene que elegirla.
    await expect(
      gestion.marcarPagoRecibido(f.user.id, f.org.id, pedido.id, "RECEIVED"),
    ).rejects.toThrow("Elegí en qué cuenta te llegó la transferencia");
    // El cliente indica que transfirió a la segunda (su Mercado Pago).
    const indicada = await publico.indicarCuentaTransferida(
      slug,
      f.cookie,
      pedido.id,
      1,
    );
    expect(indicada.cuentaTransferida).toMatchObject({
      banco: "Mercado Pago",
      cbu: "0000003110000000001239",
    });
    await expect(
      publico.indicarCuentaTransferida(slug, f.cookie, pedido.id, 4),
    ).rejects.toThrow("Esa cuenta ya no está");
    const pagado = await gestion.marcarPagoRecibido(
      f.user.id,
      f.org.id,
      pedido.id,
      "RECEIVED",
    );
    expect(pagado.paymentConfirmedAt).not.toBeNull();
    const otraVez = await gestion.marcarPagoRecibido(
      f.user.id,
      f.org.id,
      pedido.id,
      "RECEIVED",
    );
    expect(otraVez.paymentConfirmedAt).toBe(pagado.paymentConfirmedAt);
    expect(
      await db.auditLog.count({
        where: {
          entityId: pedido.id,
          action: "CATALOG_ORDER_PAYMENT_RECEIVED",
        },
      }),
    ).toBe(1);
    expect(pagado.cuentaTransferida?.banco).toBe("Mercado Pago");
    // Ya controlado, el cliente no cambia la cuenta.
    await expect(
      publico.indicarCuentaTransferida(slug, f.cookie, pedido.id, 0),
    ).rejects.toThrow("La farmacia ya controló tu pago");
    // Otro pedido sin indicar: la farmacia elige la cuenta al marcarlo.
    const otro = await pedir("TRANSFER");
    const enMacro = await gestion.marcarPagoRecibido(
      f.user.id,
      f.org.id,
      otro.id,
      "RECEIVED",
      0,
    );
    expect(enMacro.cuentaTransferida?.banco).toBe("Banco Macro");
    // La foto no cambia si la farmacia después edita sus cuentas.
    await guardarPagos({
      cashEnabled: true,
      transferEnabled: true,
      cuentas: [billetera],
    });
    expect(
      (await publico.miPedido(slug, f.cookie, otro.id)).cuentaTransferida
        ?.banco,
    ).toBe("Banco Macro");
    expect(await gestion.cuentasParaPedidos(f.user.id, f.org.id)).toHaveLength(
      1,
    );
    // Ya cobrado, Mis pedidos deja de mostrar los datos para transferir.
    expect(
      (await publico.miPedido(slug, f.cookie, pedido.id))
        .cuentasDeTransferencia,
    ).toEqual([]);

    // Sin ninguna forma, un catálogo publicado sigue publicado al guardar,
    // pero uno sin publicar no se publica.
    await guardarPagos({});
    await expect(pedir("CASH")).rejects.toThrow("Consultale cómo pagar");
    const configuracion = await gestion.configuracion(f.user.id, f.org.id);
    const datos = { ...configuracion, priceListId: null };
    await gestion.guardarConfiguracion(f.user.id, f.org.id, datos);
    await gestion.guardarConfiguracion(f.user.id, f.org.id, {
      ...datos,
      published: false,
    });
    await expect(
      gestion.guardarConfiguracion(f.user.id, f.org.id, {
        ...datos,
        published: true,
      }),
    ).rejects.toThrow("hace falta una forma de pago");
  });
});
