import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Test, type TestingModule } from "@nestjs/testing";

import { AppModule } from "../src/app.module";
import { AsistenteGestionService } from "../src/asistente-gestion/asistente-gestion.service";
import { CatalogoPublicoService } from "../src/catalogo-online/catalogo-publico.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { olvidarTopes } from "../src/ia/ia-cadena";
import { crearRolesPreventa } from "../src/organizations/organization-provisioning";
import { PlatformOrganizationsService } from "../src/platform/platform-organizations.service";
import { PrismaService } from "../src/prisma/prisma.service";

/**
 * Asistente con IA de la gestión de farmacia (SISTEMA-135, de DRO-46),
 * contra una base de verdad y con la IA simulada: habilitación en dos
 * niveles, herramientas según los módulos y los permisos, repreguntas y
 * borradores (que no registran nada).
 */
describe("asistente de la gestión (esquema aislado)", () => {
  let app: TestingModule;
  let db: PrismaService;
  let asistente: AsistenteGestionService;
  let publico: CatalogoPublicoService;
  let plataforma: PlatformOrganizationsService;
  const schema = `asistente_gestion_${randomUUID().replaceAll("-", "")}`;
  const org = randomUUID();
  const sucursal = randomUUID();
  let dueno = "";
  let vendedor = "";
  let central = "";
  let sanMartin = "";
  let sanMartin2 = "";
  let ibuprofeno = "";

  /** Lo que "entiende" la IA en el próximo mensaje. */
  let entendido: unknown = null;

  const usuario = async (codigos: string[], branch = true) => {
    const id = randomUUID();
    await db.user.create({
      data: { id, email: `${id}@example.invalid`, passwordHash: "x" },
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
    const rol = await db.role.create({
      data: {
        organizationId: org,
        code: `R${id.slice(0, 8)}`,
        name: `Rol ${id.slice(0, 4)}`,
        permissions: { create: permisos.map((p) => ({ permissionId: p.id })) },
      },
    });
    await db.userOrganization.create({
      data: {
        organizationId: org,
        userId: id,
        displayName: "Ana",
        roles: { create: { roleId: rol.id } },
      },
    });
    if (branch)
      await db.userBranch.create({ data: { userId: id, branchId: sucursal } });
    return id;
  };

  const preguntar = (
    actorId: string,
    mensaje: string,
    extra: { elegidos?: { cliente?: string } } = {},
  ) =>
    asistente.conversar(actorId, org, {
      mensaje,
      branchId: sucursal,
      ...extra,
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
    asistente = app.get(AsistenteGestionService);
    publico = app.get(CatalogoPublicoService);
    plataforma = app.get(PlatformOrganizationsService);
    // La IA simulada: entiende lo que diga `entendido` y no redacta.
    asistente.configuracionIa = () => ({
      url: "https://ia.ejemplo",
      modelo: "modelo",
      modeloEntender: "modelo",
      clave: null,
      razonamiento: null,
      redactar: false,
    });
    asistente.llamarIa = (async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(entendido) } }],
        }),
        { status: 200 },
      )) as typeof fetch;

    await db.organization.create({
      data: {
        id: org,
        name: "Farmacia Norte",
        catalogEnabled: true,
        preventaEnabled: true,
      },
    });
    await db.branch.create({
      data: {
        id: sucursal,
        organizationId: org,
        name: "Centro",
        code: "CEN",
      },
    });
    await crearRolesPreventa(db, org);
    dueno = await usuario([
      "ORGANIZATION_MANAGE",
      "CATALOGO_ONLINE_MANAGE",
      "POINTS_MANAGE",
      "MERCADO_PAGO_MANAGE",
      "FISCAL_MANAGE",
      "ACCOUNT_READ",
      "ACCOUNT_MANAGE",
      "ACCOUNT_COLLECT",
      "PARTY_READ",
      "PARTY_MANAGE",
      "SUPPLIER_MANAGE",
      "PURCHASE_MANAGE",
      "COST_READ",
      "PREVENTA_MANAGE",
      "CATALOG_READ",
      "SALE_MANAGE",
      "SALE_DISCOUNT",
      "SALE_PRICE_OVERRIDE",
      "SALE_MANUAL_ITEM",
      "SALE_ACCOUNT",
      "SALE_CANCEL",
      "SALE_RETURN",
    ]);
    vendedor = await usuario(["PREVENTA_SELL"]);
    const cliente = (name: string) =>
      db.customer
        .create({ data: { organizationId: org, name, creditEnabled: true } })
        .then((c) => c.id);
    central = await cliente("Clínica Central");
    sanMartin = await cliente("Ana San Martín");
    sanMartin2 = await cliente("Ana San Martín Sur");
    // Una deuda de Central: una venta a cuenta corriente.
    const venta = await db.sale.create({
      data: {
        organizationId: org,
        branchId: sucursal,
        customerId: central,
        status: "COMPLETED",
        totalMinor: 1_250_000n,
        completedAt: new Date("2026-12-01T15:00:00.000Z"),
        accountDueDate: new Date("2026-12-15T00:00:00.000Z"),
        items: {
          create: {
            description: "Renglón",
            quantity: 1,
            unitPriceMinor: 1_250_000n,
            discountMinor: 0n,
          },
        },
        payments: { create: { method: "ACCOUNT", amountMinor: 1_250_000n } },
      },
    });
    await db.customerAccountMovement.create({
      data: {
        organizationId: org,
        branchId: sucursal,
        customerId: central,
        saleId: venta.id,
        type: "DEBIT",
        amountMinor: 1_250_000n,
        createdAt: venta.completedAt!,
      },
    });
    const general = await db.priceList.create({
      data: { organizationId: org, name: "Precio general" },
    });
    ibuprofeno = (
      await db.product.create({
        data: {
          organizationId: org,
          name: "Ibuprofeno 400",
          presentation: "x 10",
          prices: {
            create: { priceListId: general.id, amountMinor: 150_000n },
          },
        },
      })
    ).id;
    const seiscientos = await db.product.create({
      data: {
        organizationId: org,
        name: "Ibuprofeno 600",
        prices: { create: { priceListId: general.id, amountMinor: 200_000n } },
      },
    });
    // Sin stock: no se elige ni se carga (DRO-46, pedido del usuario).
    await db.product.create({
      data: {
        organizationId: org,
        name: "Ibuprofeno 800",
        prices: { create: { priceListId: general.id, amountMinor: 250_000n } },
      },
    });
    for (const productId of [ibuprofeno, seiscientos.id])
      await db.productLot.create({
        data: {
          organizationId: org,
          branchId: sucursal,
          productId,
          number: "L1",
          quantity: 50,
          unitCostMinor: 1n,
        },
      });
  }, 300000);

  beforeEach(() => {
    olvidarTopes();
    // SISTEMA-186: cada caso arranca con el tope de mensajes por minuto en
    // cero. El dueño pregunta en casi todos y, en una corrida rápida, pasaba
    // de MENSAJES_POR_MINUTO entre casos. El tope sigue igual en la API.
    (
      asistente as unknown as { recientes: Map<string, number[]> }
    ).recientes.clear();
  });

  afterAll(async () => {
    if (/^asistente_gestion_[a-f0-9]{32}$/.test(schema))
      await db?.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await db?.$disconnect();
    await app?.close();
  }, 120000);

  it("sin habilitar no contesta, y la farmacia lo prende sólo si el superadmin lo habilitó", async () => {
    entendido = { intencion: "ayuda" };
    await expect(preguntar(dueno, "hola")).rejects.toThrow(
      /no está habilitado/,
    );
    await expect(asistente.cambiarActivo(dueno, org, true)).rejects.toThrow(
      /no está habilitado/,
    );

    await plataforma.updateModules(dueno, org, { iaGestionEnabled: true });
    expect(await asistente.estado(dueno, org)).toEqual({
      habilitado: true,
      activo: false,
      iaConfigurada: true,
      puedeCambiar: true,
    });
    // Sin ORGANIZATION_MANAGE no se prende.
    await expect(asistente.cambiarActivo(vendedor, org, true)).rejects.toThrow(
      /permiso/,
    );
    await asistente.cambiarActivo(dueno, org, true);
    expect((await asistente.estado(vendedor, org)).activo).toBe(true);
    // Un saludo, corto; la lista entera, sólo con «ayuda» (SISTEMA-137).
    expect((await preguntar(dueno, "hola")).texto).toContain(
      "¿En qué te ayudo?",
    );
    expect((await preguntar(dueno, "ayuda")).texto).toContain(
      "Te puedo ayudar",
    );

    const auditoria = await db.auditLog.findMany({
      where: { organizationId: org, entityType: "Organization" },
      select: { action: true },
    });
    expect(auditoria.map((a) => a.action)).toEqual([
      "ASISTENTE_GESTION_ACTIVADO",
    ]);
    const plataformaLog = await db.platformAuditLog.findMany({
      where: { organizationId: org },
      select: { action: true },
    });
    expect(plataformaLog.map((a) => a.action)).toEqual([
      "PLATFORM_IA_GESTION_ENABLED",
    ]);
  });

  it("el saldo de un cliente sale de la cuenta corriente", async () => {
    entendido = { intencion: "saldo_cliente", cliente: "central" };
    const respuesta = await preguntar(dueno, "¿cuánto debe Central?");
    expect(respuesta.texto).toContain("Clínica Central: saldo $ 12.500,00");
    expect(respuesta.texto).toContain("vence 15/12");
    expect(respuesta.borrador).toBeUndefined();
    // Plata de una cuenta: va el texto del sistema, sin redactar
    // (SISTEMA-137), y dice si hay algo vencido.
    expect(respuesta.texto).toMatch(/vencido/);
    // La IA a veces toma «la deuda de Central» como deuda con un proveedor:
    // si el nombre es de un cliente, va su saldo (SISTEMA-137).
    entendido = { intencion: "deuda_proveedor", proveedor: "Clínica Central" };
    const otra = await preguntar(
      dueno,
      "¿de cuánto es la deuda de Clínica Central?",
    );
    expect(otra.texto).toBe(respuesta.texto);
  });

  it("preguntas del negocio: salen de Reportes y con los permisos de cada uno (SISTEMA-137)", async () => {
    const gerente = await usuario(["REPORT_READ", "ACCOUNT_READ"]);
    entendido = { intencion: "reporte", temas: ["clientes"], periodo: "anio" };
    const clientes = await preguntar(gerente, "¿qué cliente me debe más?");
    expect(clientes.irA).toBe("Reportes");
    expect(clientes.texto).toMatch(
      /Clientes que más deben \(saldo de hoy, no del período\):\n• Clínica Central: \$\u00a012\.500,00/,
    );

    // Si la IA no la entiende, el sistema la lleva igual a Reportes.
    entendido = { intencion: "desconocida" };
    const sinIa = await preguntar(
      gerente,
      "¿Cuál es el cliente que más me debe?",
    );
    expect(sinIa.texto).toContain("CLIENTES Y CUENTAS CORRIENTES");

    // «¿Y en los últimos 90 días?» sigue con los clientes aunque la IA elija
    // el resumen.
    entendido = { intencion: "reporte", temas: ["resumen"], periodo: "mes" };
    const seguimiento = await asistente.conversar(gerente, org, {
      mensaje: "¿y en los últimos 90 días?",
      branchId: sucursal,
      charla: [
        { quien: "usuario", texto: "¿quién me debe más plata?" },
        { quien: "asistente", texto: sinIa.texto },
      ],
    });
    expect(seguimiento.texto).toContain("CLIENTES Y CUENTAS CORRIENTES");
    expect(seguimiento.texto).toContain("los últimos 90 días");

    // Rentabilidad pide su propio permiso: se avisa, no se calcula.
    entendido = { intencion: "reporte", temas: ["rentabilidad"] };
    const rentabilidad = await preguntar(gerente, "¿qué producto deja más?");
    expect(rentabilidad.texto).toContain(
      "RENTABILIDAD: tu usuario no tiene permiso para ver esta parte de Reportes.",
    );

    // Sin permiso de Reportes no se contesta.
    entendido = { intencion: "reporte", temas: ["clientes"] };
    // Texto de herramientas.ts («No puedo <qué hace>: <motivo>.»).
    expect((await preguntar(vendedor, "¿quién me debe más?")).texto).toBe(
      "No puedo ver los reportes: tu usuario no tiene permiso para eso.",
    );
  });

  it("con dos clientes parecidos repregunta, y con el elegido arma el borrador del cobro", async () => {
    entendido = {
      intencion: "cobrar_cliente",
      cliente: "san",
      importe: "20 mil",
      medio: "transferencia",
    };
    const repregunta = await preguntar(dueno, "cobrale 20 mil a San");
    expect(repregunta.borrador).toBeUndefined();
    expect(repregunta.elegir?.map((e) => e.id).sort()).toEqual(
      [sanMartin, sanMartin2].sort(),
    );

    const borrador = await preguntar(dueno, "cobrale 20 mil a San", {
      elegidos: { cliente: sanMartin2 },
    });
    expect(borrador.borrador).toEqual({
      tipo: "cobrar_cliente",
      customerId: sanMartin2,
      customerName: "Ana San Martín Sur",
      saldoMinor: "0",
      amountMinor: "2000000",
      method: "TRANSFER",
      // Sin cajas abiertas y la sucursal permite cobrar sin caja (lo de siempre).
      cajas: [],
      requiereCaja: false,
    });
    // El borrador no registra nada.
    expect(
      await db.customerAccountMovement.count({
        where: { organizationId: org, customerId: sanMartin2 },
      }),
    ).toBe(0);
  });

  it("cada usuario sólo puede lo que le permite su rol", async () => {
    entendido = {
      intencion: "cobrar_cliente",
      cliente: "central",
      importe: 1000,
    };
    // La herramienta no está para su rol: se dice por qué.
    expect((await preguntar(vendedor, "cobrale 1000 a Central")).texto).toBe(
      "No puedo cobrarle a un cliente: tu usuario no tiene permiso para eso.",
    );
    entendido = {
      intencion: "pagar_proveedor",
      proveedor: "Sur",
      importe: 1000,
    };
    expect((await preguntar(dueno, "pagale 1000 a Sur")).texto).toMatch(
      /No puedo pagarle a un proveedor/,
    );
  });

  it("una venta abre Ventas con el carrito; no es un pedido de preventa", async () => {
    entendido = {
      intencion: "crear_venta",
      renglones: [
        { busqueda: "ibuprofeno 400", cantidad: 2 },
        { busqueda: "ibuprofeno 800", cantidad: 1 },
      ],
    };
    const respuesta = await preguntar(
      dueno,
      "armame una venta con 2 ibuprofeno 400 y 1 ibuprofeno 800",
    );
    const borrador = respuesta.borrador;
    if (borrador?.tipo !== "crear_venta") throw new Error("sin borrador");
    expect(borrador.customerId).toBeNull();
    expect(borrador.renglones).toEqual([
      expect.objectContaining({ productId: ibuprofeno, cantidad: 2 }),
    ]);
    expect(borrador.sinStock).toEqual(["Ibuprofeno 800"]);
    expect(respuesta.texto).toContain("«Ir a Ventas»");
    expect(await db.sale.count({ where: { organizationId: org } })).toBe(1);
    // El vendedor de preventa no vende en el mostrador.
    expect((await preguntar(vendedor, "armame una venta")).texto).toBe(
      "No puedo armar una venta: tu usuario no tiene permiso para eso.",
    );
  });

  it("«¿cuál fue la última venta?» muestra la venta, como el Historial", async () => {
    // Usuario aparte: cada uno tiene su tope de mensajes por minuto.
    const cajero = await usuario(["SALE_READ"]);
    entendido = { intencion: "ultimas_ventas", cantidad: 1 };
    const respuesta = await preguntar(cajero, "¿cuál fue la última venta?");
    expect(respuesta.texto).toMatch(/^La última venta de esta sucursal:/);
    expect(respuesta.texto).toContain("Compr. interno");
    expect(respuesta.texto).toContain("Clínica Central");
    expect(respuesta.texto).toContain("Mostrador");
    expect(respuesta.texto).toMatch(/cuenta corriente/);
    expect(respuesta.irA).toBe("Ventas");
    // «La última venta de hoy»: la única venta es del 1/12, hoy no hubo.
    entendido = { intencion: "ultimas_ventas", cantidad: 1, periodo: "hoy" };
    expect(
      (await preguntar(cajero, "¿cuál fue la última venta de hoy?")).texto,
    ).toBe("No hubo ventas de hoy en esta sucursal.");
    // Sin período es la última de todas, aunque no sea de hoy.
    entendido = { intencion: "ultimas_ventas", cantidad: 1, orden: "mayor" };
    expect(
      (await preguntar(cajero, "¿cuál fue la venta más grande?")).texto,
    ).toMatch(/^La venta más grande de esta sucursal:[\s\S]*\$\s12\.500,00/);
    // Con un medio que no usó: lo dice.
    entendido = { intencion: "ultimas_ventas", cantidad: 3, medio: "tarjeta" };
    expect(
      (await preguntar(cajero, "las últimas 3 ventas con tarjeta")).texto,
    ).toBe("No hubo ventas con tarjeta en esta sucursal.");
  });

  it("caja y precio: con los datos de farmacia", async () => {
    await db.cashRegister.create({
      data: { branchId: sucursal, name: "Caja 1" },
    });
    const cajero = await usuario([
      "CASH_READ",
      "CATALOG_MANAGE",
      "CATALOG_PRICE",
    ]);
    entendido = { intencion: "caja" };
    expect((await preguntar(cajero, "¿la caja está abierta?")).texto).toBe(
      "No hay ninguna caja abierta en esta sucursal.",
    );
    // Un medicamento del padrón vende al PVP: no se cambia desde el chat.
    await db.product.update({
      where: { id: ibuprofeno },
      data: {
        externalReferenceSource: "official",
        externalReferenceName: "IBUPROFENO 400",
      },
    });
    entendido = {
      intencion: "cambiar_precio",
      producto: "ibuprofeno 400",
      importe: 2000,
    };
    const precio = await preguntar(cajero, "poné el ibuprofeno 400 a 2000");
    expect(precio.borrador).toBeUndefined();
    expect(precio.texto).toMatch(/PVP del padrón.*9 y a las 17/);
    expect(precio.irA).toBe("Productos");
    await db.product.update({
      where: { id: ibuprofeno },
      data: { externalReferenceSource: null, externalReferenceName: null },
    });
    // Con precio manual va el borrador del Precio general.
    const manual = await preguntar(cajero, "poné el ibuprofeno 400 a 2000");
    expect(manual.borrador).toEqual(
      expect.objectContaining({
        tipo: "cambiar_precio",
        productId: ibuprofeno,
        amountMinor: "200000",
      }),
    );
  });

  it("el borrador del pedido de preventa trae los productos con el precio del cliente", async () => {
    entendido = {
      intencion: "crear_pedido",
      cliente: "central",
      renglones: [
        { busqueda: "ibuprofeno 400", cantidad: 10 },
        { busqueda: "ibuprofeno", cantidad: 2 },
        { busqueda: "aspirineta", cantidad: 1 },
        { busqueda: "ibuprofeno 800", cantidad: 3 },
      ],
    };
    const respuesta = await preguntar(
      vendedor,
      "pedido para Central: 10 ibuprofeno 400, 2 ibuprofeno, 1 aspirineta y 3 ibuprofeno 800",
    );
    const borrador = respuesta.borrador;
    if (borrador?.tipo !== "crear_pedido") throw new Error("sin borrador");
    expect(borrador.customerId).toBe(central);
    expect(borrador.noEncontrados).toEqual(["aspirineta"]);
    // Sin stock: no se carga y se avisa.
    expect(borrador.sinStock).toEqual(["Ibuprofeno 800"]);
    expect(borrador.renglones).toHaveLength(2);
    expect(respuesta.texto).toContain("«Ibuprofeno 800»: sin stock");
    // Uno solo: ya va elegido, con su precio.
    expect(borrador.renglones[0]).toEqual({
      busqueda: "ibuprofeno 400",
      cantidad: 10,
      productId: ibuprofeno,
      opciones: [
        expect.objectContaining({
          id: ibuprofeno,
          nombre: "Ibuprofeno 400 x 10",
          detalle: expect.stringContaining("$ 1.500,00"),
        }),
      ],
    });
    // Varios con stock (el de 800 no se ofrece): se elige en Nuevo pedido.
    expect(borrador.renglones[1]!.productId).toBeNull();
    expect(borrador.renglones[1]!.opciones.map((o) => o.nombre).sort()).toEqual(
      ["Ibuprofeno 400 x 10", "Ibuprofeno 600"],
    );
    expect(
      await db.preventaOrder.count({ where: { organizationId: org } }),
    ).toBe(0);
  });

  it("sin el módulo Preventa, el pedido de preventa no está y lo dice", async () => {
    await plataforma.updateModules(dueno, org, { preventaEnabled: false });
    entendido = {
      intencion: "crear_pedido",
      cliente: "central",
      renglones: [{ busqueda: "ibuprofeno 400", cantidad: 1 }],
    };
    expect(
      (await preguntar(dueno, "pedido de preventa para Central: 1 ibuprofeno"))
        .texto,
    ).toBe(
      "No puedo cargar un pedido de preventa: el módulo Preventa no está habilitado en esta empresa.",
    );
    await plataforma.updateModules(dueno, org, { preventaEnabled: true });
  });

  it("alta de cliente: pide los datos, avisa si ya existe y no crea nada hasta el botón", async () => {
    entendido = { intencion: "crear_cliente" };
    const pide = await preguntar(dueno, "quiero crear un cliente");
    expect(pide.borrador).toBeUndefined();
    expect(pide.texto).toContain("necesito el nombre");

    await db.customer.update({
      where: { id: central },
      data: { billingTaxId: "30-71234567-1" },
    });
    entendido = {
      intencion: "crear_cliente",
      datos: {
        nombre: "Clínica Nueva",
        documento: "30712345671",
        condicionIva: "Monotributo",
        ciudad: "Corrientes",
      },
    };
    const antes = await db.customer.count({ where: { organizationId: org } });
    // Seguimiento: primero pregunta por lo que falta, sin botón de crear.
    const pregunta = await preguntar(
      dueno,
      "Clínica Nueva, CUIT 30712345671, monotributo, Corrientes",
    );
    expect(pregunta.borrador).toBeUndefined();
    expect(pregunta.texto).toContain("¿Los agregás?");
    // «Así está bien»: ahora sí, el resumen con el botón.
    entendido = { intencion: "desconocida" };
    const respuesta = await asistente.conversar(dueno, org, {
      mensaje: "así está bien",
      branchId: sucursal,
      charla: [
        { quien: "usuario", texto: "Clínica Nueva, CUIT 30712345671" },
        { quien: "asistente", texto: pregunta.texto },
      ],
    });
    expect(respuesta.borrador).toEqual(
      expect.objectContaining({
        tipo: "crear_cliente",
        nombre: "Clínica Nueva",
        documento: "30-71234567-1",
        condicionIva: "Monotributo",
        ciudad: "Corrientes",
        parecidos: ["Clínica Central"],
      }),
    );
    // El mismo CUIT con otro formato: avisa.
    expect(respuesta.texto).toContain("ya hay uno con ese CUIT/DNI");
    expect(await db.customer.count({ where: { organizationId: org } })).toBe(
      antes,
    );
    // Sin permiso de alta, no.
    entendido = { intencion: "crear_cliente", datos: {} };
    expect((await preguntar(vendedor, "quiero crear un cliente")).texto).toBe(
      "No puedo crear clientes: tu usuario no tiene permiso para eso.",
    );
  });

  it("archivos: la lista de un cliente pregunta venta o pedido de preventa", async () => {
    const csv = Buffer.from(
      ["Producto;Cantidad", "Ibuprofeno 400;3"].join(String.fromCharCode(10)),
    );
    const leer = (uso?: "venta" | "pedido") =>
      asistente.leerArchivo(
        dueno,
        org,
        {
          nombre: "pedido.csv",
          mensaje: "esto lo pidió Central",
          branchId: sucursal,
          ...(uso ? { uso } : {}),
        },
        csv,
      );
    entendido = { tipo: "pedido_cliente", cliente: "central" };
    const pregunta = await leer();
    expect(pregunta.preguntarUso).toBe(true);
    expect(pregunta.texto).toContain("1 productos");
    const pedido = await leer("pedido");
    expect(pedido.borrador).toEqual(
      expect.objectContaining({ tipo: "crear_pedido", customerId: central }),
    );
    expect(pedido.texto).toMatch(/^Pedido de preventa para Clínica Central/);
    expect((await leer("venta")).borrador?.tipo).toBe("crear_venta");
  });

  it("archivos: una lista de precios se compara con el costo y no cambia nada", async () => {
    entendido = { tipo: "lista_precios", proveedor: "Droguería del Sur" };
    const respuesta = await asistente.leerArchivo(
      dueno,
      org,
      { nombre: "lista.csv", branchId: sucursal },
      Buffer.from(
        ["Producto;Precio", "Ibuprofeno 400;12,50", "Aspirineta;5"].join(
          String.fromCharCode(10),
        ),
      ),
    );
    expect(respuesta.texto).toContain("leí 2 precios y reconocí 1 productos");
    // El costo del lote es $ 0,01: subió.
    expect(respuesta.texto).toContain("subieron 1");
    expect(respuesta.texto).toContain("No reconocí 1: Aspirineta");
    expect(respuesta.irA).toBe("Listas de precios");
  });

  it("archivos: una compra en CSV abre Nueva compra con los renglones", async () => {
    entendido = { tipo: "factura_proveedor" };
    const respuesta = await asistente.leerArchivo(
      dueno,
      org,
      {
        nombre: "factura.csv",
        mensaje: "cargá esta factura",
        branchId: sucursal,
      },
      Buffer.from(
        ["Producto;Cantidad;Costo", "Ibuprofeno 400;3;10"].join(
          String.fromCharCode(10),
        ),
      ),
    );
    // El importador lee Excel y PDF: un CSV se lee acá (DRO-46).
    expect(respuesta.abrirCompra?.renglones).toEqual([
      expect.objectContaining({
        nombre: "Ibuprofeno 400",
        cantidad: 3,
        costoMinor: "1000",
        lote: null,
      }),
    ]);
    expect(respuesta.texto).toContain("Ir a Compras");
  });

  it("compra y stock escritos en el chat siguen el camino de un archivo (SISTEMA-137)", async () => {
    const movimientosAntes = await db.inventoryMovement.count({
      where: { organizationId: org },
    });
    entendido = {
      intencion: "crear_compra",
      renglones: [{ busqueda: "ibuprofeno 400", cantidad: 3, costo: "10" }],
    };
    const compra = await preguntar(
      dueno,
      "cargá una compra: 3 ibuprofeno 400 a 10",
    );
    expect(compra.abrirCompra?.renglones).toEqual([
      expect.objectContaining({
        nombre: "Ibuprofeno 400",
        cantidad: 3,
        costoMinor: "1000",
      }),
    ]);
    // Los renglones quedan como archivo para los botones de la respuesta.
    expect(compra.archivoDeTexto?.contenido).toContain("ibuprofeno 400\t3");

    entendido = {
      intencion: "mover_stock",
      renglones: [{ busqueda: "ibuprofeno 400", cantidad: 2 }],
    };
    // Sin permiso de inventario, lo dice; con permiso, sigue.
    const sinPermiso = await preguntar(
      dueno,
      "ajustá el stock: 2 ibuprofeno 400",
    );
    expect(sinPermiso.texto).toContain("mover el stock");
    const deposito = await usuario([
      "INVENTORY_MANAGE",
      "INVENTORY_ADJUST",
      "CATALOG_READ",
    ]);
    const stock = await preguntar(
      deposito,
      "ajustá el stock: 2 ibuprofeno 400",
    );
    // Dijo ajustar pero no si suma o saca: pregunta con los botones.
    expect(stock.preguntarDireccion).toBe(true);
    expect(stock.archivoDeTexto?.nombre).toBe("lo que escribiste.txt");
    // Nada se registra desde el chat: se hace en Inventario.
    expect(
      await db.inventoryMovement.count({ where: { organizationId: org } }),
    ).toBe(movimientosAntes);
  });

  it("lo que enseñó la farmacia se contesta tal cual; lo fuera de tema, no", async () => {
    const { id } = await asistente.ensenar(dueno, org, {
      question: "¿Hasta qué hora está el farmacéutico?",
      answer: "El farmacéutico está de 8 a 20.",
    });
    entendido = { intencion: "aprendida", respuestaId: id };
    expect(
      (await preguntar(dueno, "¿a qué hora se va el farmacéutico?")).texto,
    ).toBe("El farmacéutico está de 8 a 20.");
    entendido = { intencion: "fuera_de_tema" };
    expect((await preguntar(dueno, "¿va a llover mañana?")).texto).toMatch(
      /Sólo te puedo ayudar con el sistema de gestión/,
    );
    // Lo que no supo contestar queda para enseñárselo.
    entendido = { intencion: "desconocida" };
    await preguntar(dueno, "¿cuál es la clave del wifi?");
    const aprendizaje = await asistente.aprendizaje(dueno, org);
    expect(aprendizaje.respuestas[0]).toEqual(
      expect.objectContaining({ uses: 1 }),
    );
    expect(aprendizaje.sinResponder.map((p) => p.question)).toContain(
      "¿cuál es la clave del wifi?",
    );
    // Sólo quien administra le enseña.
    await expect(asistente.aprendizaje(vendedor, org)).rejects.toThrow(
      /quien administra/,
    );
  });

  it("el bot del catálogo contesta sólo si el superadmin habilitó la IA del catálogo", async () => {
    await db.catalogSettings.create({
      data: {
        organizationId: org,
        branchId: sucursal,
        slug: `farmacia-${org.slice(0, 8)}`,
        displayName: "Farmacia Norte",
        published: true,
        chatEnabled: true,
        chatBotEnabled: true,
      },
    });
    const slug = `farmacia-${org.slice(0, 8)}`;
    expect((await publico.catalogo(slug)).chatBotEnabled).toBe(false);
    await plataforma.updateModules(dueno, org, { iaCatalogoEnabled: true });
    expect((await publico.catalogo(slug)).chatBotEnabled).toBe(true);
    // Las dos IA son independientes.
    await plataforma.updateModules(dueno, org, { iaGestionEnabled: false });
    expect((await publico.catalogo(slug)).chatBotEnabled).toBe(true);
    expect((await asistente.estado(dueno, org)).activo).toBe(false);
  });
});
