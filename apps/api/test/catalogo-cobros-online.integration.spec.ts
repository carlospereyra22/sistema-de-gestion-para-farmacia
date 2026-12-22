import { randomUUID } from "node:crypto";

import { CatalogoConveniosService } from "../src/catalogo-online/catalogo-convenios.service";
import { CatalogoFormasPagoService } from "../src/catalogo-online/catalogo-formas-pago.service";
import { CatalogoOnlineService } from "../src/catalogo-online/catalogo-online.service";
import { CatalogoPublicoService } from "../src/catalogo-online/catalogo-publico.service";
import { CobrosOnlineService } from "../src/cobros-online/cobros-online.service";
import { documentosDelPeriodo } from "../src/finanzas/contabilidad-documentos";
import { rangoDePeriodo } from "../src/finanzas/asientos-reglas";
import { fechaCivilArgentina } from "../src/finanzas/tesoreria-reglas";
import { TesoreriaService } from "../src/finanzas/tesoreria.service";
import { MercadoPagoLiquidacionesService } from "../src/mercado-pago/liquidaciones.service";
import { MercadoPagoCliente } from "../src/mercado-pago/mercado-pago-cliente";
import { MercadoPagoConexionService } from "../src/mercado-pago/conexion.service";
import { startHttpApp, type HttpApp } from "./support/http-app";
import { MercadoPagoSimulado } from "./support/mercado-pago-simulado";

/**
 * Cobros online del catálogo (SISTEMA-179): tarjeta y billetera de Mercado
 * Pago, con un Mercado Pago simulado que responde como el real (comprobado
 * con la cuenta de prueba el 20/12/2026). Importes ficticios.
 */
describe("cobros online del catálogo (esquema aislado)", () => {
  const mp = new MercadoPagoSimulado();
  let http: HttpApp;
  let gestion: CatalogoOnlineService;
  let publico: CatalogoPublicoService;
  let formas: CatalogoFormasPagoService;
  let convenios: CatalogoConveniosService;
  let cobros: CobrosOnlineService;
  let conexion: MercadoPagoConexionService;

  beforeAll(async () => {
    process.env.FISCAL_VAULT_KEY = "ab".repeat(32);
    http = await startHttpApp("cobros_online", [
      { provide: MercadoPagoCliente, useValue: mp },
    ]);
    gestion = http.app.get(CatalogoOnlineService);
    publico = http.app.get(CatalogoPublicoService);
    formas = http.app.get(CatalogoFormasPagoService);
    convenios = http.app.get(CatalogoConveniosService);
    cobros = http.app.get(CobrosOnlineService);
    conexion = http.app.get(MercadoPagoConexionService);
  }, 120000);

  afterAll(async () => {
    await http?.close();
    delete process.env.FISCAL_VAULT_KEY;
  });

  beforeEach(() => {
    mp.falla = undefined;
    mp.resultadoOnline = "APROBADA";
    mp.interesPorCuotas = {};
    mp.cuentaActual = "100";
  });

  async function empresa(opciones: { precio?: bigint } = {}) {
    const { db } = http;
    const slug = `cobros-${randomUUID().slice(0, 8)}`;
    const org = await db.organization.create({
      data: {
        name: "Farmacia " + slug,
        catalogEnabled: true,
        mercadoPagoEnabled: true,
      },
    });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Central", code: "C" },
    });
    const user = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "x" },
    });
    const permisos = await Promise.all(
      [
        "ORGANIZATION_MANAGE",
        "CATALOGO_ONLINE_MANAGE",
        "MERCADO_PAGO_MANAGE",
        "SALE_READ",
        "SALE_MANAGE",
        "SALE_CANCEL",
        "SALE_RETURN",
        "CASH_READ",
        "CASH_MANAGE",
        "TREASURY_READ",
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
        permissions: { create: permisos.map((p) => ({ permissionId: p.id })) },
      },
    });
    await db.userOrganization.create({
      data: {
        userId: user.id,
        organizationId: org.id,
        roles: { create: { roleId: role.id } },
      },
    });
    await db.userBranch.create({
      data: { userId: user.id, branchId: branch.id },
    });
    const lista = await db.priceList.create({
      data: { organizationId: org.id, name: "Precio general" },
    });
    const producto = async (nombre: string, precio: bigint, receta = false) => {
      const p = await db.product.create({
        data: {
          organizationId: org.id,
          name: nombre,
          prescriptionRequired: receta,
          prices: { create: { priceListId: lista.id, amountMinor: precio } },
        },
      });
      await db.productLot.create({
        data: {
          organizationId: org.id,
          branchId: branch.id,
          productId: p.id,
          number: "L1",
          quantity: 50,
          unitCostMinor: 1n,
        },
      });
      return p;
    };
    const crema = await producto("Crema", opciones.precio ?? 12_000_000n);
    const antibiotico = await producto("Antibiótico", 500_000n, true);
    const cliente = await db.customer.create({
      data: { organizationId: org.id, name: "Ana" },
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
      showPrescription: true,
    };
    await gestion.guardarConfiguracion(user.id, org.id, configuracion);
    // Cuenta de Mercado Pago conectada, con clave pública, y habilitada para
    // el catálogo (aparte del QR: no hay ninguna caja).
    await conexion.guardarCuenta(user.id, org.id, {
      access_token: "acceso",
      refresh_token: "renovacion",
      expires_in: 180 * 86_400,
      user_id: mp.cuentaActual,
      public_key: "APP_USR-clave-publica-de-prueba",
    });
    await conexion.cambiarCatalogo(user.id, org.id, true);
    await formas.guardar(user.id, org.id, {
      cashEnabled: false,
      transferEnabled: false,
      cardEnabled: true,
      mercadoPagoEnabled: true,
      cuentas: [],
    });
    await gestion.guardarConfiguracion(user.id, org.id, {
      ...configuracion,
      published: true,
    });
    await gestion.crearUsuario(user.id, org.id, {
      customerId: cliente.id,
      name: "Ana",
      email: `ana-${slug}@example.test`,
      password: "clave-segura-1",
    });
    const cookie = await publico.ingresar(
      slug,
      `ana-${slug}@example.test`,
      "clave-segura-1",
    );
    const pedido = (forma: "CARD" | "MERCADO_PAGO", productos = [crema.id]) =>
      publico.crearPedido(slug, cookie, {
        requestId: randomUUID(),
        items: productos.map((productId) => ({ productId, quantity: 1 })),
        delivery: "PICKUP",
        paymentMethod: forma,
      });
    const tarjeta = (cuotas = 1, tipo = "credit_card", metodo = "visa") => ({
      token: `tok_${randomUUID().replaceAll("-", "")}`,
      metodo,
      tipo,
      cuotas,
    });
    const decidir = async (
      id: string,
      accion: "confirmar" | "rechazar" | "entregar",
    ) => {
      const actual = await db.catalogOrder.findUniqueOrThrow({ where: { id } });
      return gestion.decidir(user.id, org.id, id, accion, {
        expectedStatus: actual.status,
        note: accion === "rechazar" ? "Sin stock real" : undefined,
      });
    };
    return {
      org,
      branch,
      user,
      slug,
      cookie,
      crema,
      antibiotico,
      pedido,
      tarjeta,
      decidir,
    };
  }

  it("ofrece tarjeta y billetera sólo con la cuenta habilitada para el catálogo", async () => {
    const e = await empresa();
    const portada = await publico.portada(e.slug, e.cookie);
    expect(portada.formasDePago?.disponibles).toEqual(["CARD", "MERCADO_PAGO"]);
    expect(portada.formasDePago?.tarjeta).toMatchObject({
      proveedor: "MERCADO_PAGO",
      clavePublica: "APP_USR-clave-publica-de-prueba",
    });
    // Apagar «Habilitar en el catálogo» las saca; el QR no tiene nada que ver.
    await conexion.cambiarCatalogo(e.user.id, e.org.id, false);
    const sin = await publico.portada(e.slug, e.cookie);
    expect(sin.formasDePago?.disponibles).toEqual([]);
    await expect(e.pedido("CARD")).rejects.toThrow(/no acepta tarjeta/);
  });

  it("seis cuotas con interés del emisor: la API recibe el contado y el plan, una sola vez", async () => {
    const e = await empresa();
    mp.interesPorCuotas = { 6: 0.15 };
    const pedido = await e.pedido("CARD");
    expect(
      (
        await http.db.catalogOrder.findUniqueOrThrow({
          where: { id: pedido.id },
        })
      ).paymentStatus,
    ).toBe("ESPERANDO_PAGO");
    // Sin pagar no se confirma.
    await expect(e.decidir(pedido.id, "confirmar")).rejects.toThrow(
      /todavía no pagó/,
    );
    const pago = await publico.pagarConTarjeta(
      e.slug,
      e.cookie,
      pedido.id,
      e.tarjeta(6),
    );
    expect(pago.paymentStatus).toBe("PAGADO");
    expect(pago.intento).toMatchObject({
      estado: "PAGADO",
      amountMinor: "12000000",
      pagadoMinor: "13800000",
      cuotas: 6,
      sinInteres: false,
    });
    expect(mp.pedidosOnline.at(-1)).toMatchObject({
      amount: "120000.00",
      cuotas: 6,
    });
    // Entregar: una venta con Mercado Pago enlazada al cobro, por el contado.
    await e.decidir(pedido.id, "confirmar");
    await e.decidir(pedido.id, "entregar");
    const cobro = await http.db.catalogPayment.findFirstOrThrow({
      where: { orderId: pedido.id },
    });
    const venta = await http.db.sale.findUniqueOrThrow({
      where: { id: cobro.saleId! },
      include: { payments: true },
    });
    expect(venta.totalMinor).toBe(12_000_000n);
    expect(venta.payments.map((p) => [p.method, p.amountMinor])).toEqual([
      ["MERCADO_PAGO", 12_000_000n],
    ]);
  });

  it("rechazo: el cliente reintenta con otra tarjeta sin duplicar el pedido", async () => {
    const e = await empresa();
    const pedido = await e.pedido("CARD");
    mp.resultadoOnline = "RECHAZADA";
    const rechazado = await publico.pagarConTarjeta(
      e.slug,
      e.cookie,
      pedido.id,
      e.tarjeta(),
    );
    expect(rechazado.paymentStatus).toBe("ESPERANDO_PAGO");
    expect(rechazado.intento?.estado).toBe("RECHAZADO");
    expect(rechazado.intento?.detalle).toMatch(/saldo/);
    mp.resultadoOnline = "APROBADA";
    const aprobado = await publico.pagarConTarjeta(
      e.slug,
      e.cookie,
      pedido.id,
      e.tarjeta(3),
    );
    expect(aprobado.paymentStatus).toBe("PAGADO");
    expect(aprobado.intento?.sinInteres).toBe(true);
    expect(
      await http.db.catalogPayment.count({ where: { orderId: pedido.id } }),
    ).toBe(2);
    // Pagar otra vez un pedido pagado no cobra de nuevo.
    const creadas = mp.creadas;
    await expect(
      publico.pagarConTarjeta(e.slug, e.cookie, pedido.id, e.tarjeta()),
    ).resolves.toMatchObject({ paymentStatus: "PAGADO" });
    expect(mp.creadas).toBe(creadas);
  });

  it("sin respuesta del proveedor: se consulta por la referencia y no se abre otro cobro", async () => {
    const e = await empresa();
    const pedido = await e.pedido("CARD");
    mp.falla = "SIN_RESPUESTA_DESPUES";
    const incierto = await publico.pagarConTarjeta(
      e.slug,
      e.cookie,
      pedido.id,
      e.tarjeta(),
    );
    expect(incierto.intento?.estado).toBe("CREANDO");
    const creadas = mp.creadas;
    const estado = await publico.estadoDelPago(e.slug, e.cookie, pedido.id);
    expect(estado.paymentStatus).toBe("PAGADO");
    expect(mp.creadas).toBe(creadas);
    expect(
      await http.db.catalogPayment.count({ where: { orderId: pedido.id } }),
    ).toBe(1);
  });

  it("validación del banco (3DS): queda validando y la vuelta del navegador no lo da por pagado", async () => {
    const e = await empresa();
    const pedido = await e.pedido("CARD");
    mp.resultadoOnline = "VALIDAR";
    const validando = await publico.pagarConTarjeta(
      e.slug,
      e.cookie,
      pedido.id,
      e.tarjeta(),
    );
    expect(validando.intento?.estado).toBe("VALIDANDO");
    expect(validando.intento?.validarEn).toMatch(
      /^https:\/\/www\.mercadopago\.com\.ar\//,
    );
    // Mientras tanto, otro pago no se abre.
    expect(
      (await publico.estadoDelPago(e.slug, e.cookie, pedido.id)).paymentStatus,
    ).toBe("ESPERANDO_PAGO");
    const cobro = await http.db.catalogPayment.findFirstOrThrow({
      where: { orderId: pedido.id },
    });
    mp.validar(cobro.externalOrderId!);
    expect(
      (await publico.estadoDelPago(e.slug, e.cookie, pedido.id)).paymentStatus,
    ).toBe("PAGADO");
  });

  it("rechazado por el local ya pagado: la plata vuelve sola por la misma cuenta", async () => {
    const e = await empresa();
    const pedido = await e.pedido("CARD");
    await publico.pagarConTarjeta(e.slug, e.cookie, pedido.id, e.tarjeta());
    const devueltas = mp.devueltas;
    await e.decidir(pedido.id, "rechazar");
    const actual = await http.db.catalogOrder.findUniqueOrThrow({
      where: { id: pedido.id },
    });
    expect(actual.paymentStatus).toBe("DEVUELTO");
    const devolucion = await http.db.catalogPaymentRefund.findFirstOrThrow({
      where: { payment: { orderId: pedido.id } },
    });
    expect(devolucion).toMatchObject({
      status: "HECHA",
      amountMinor: 12_000_000n,
    });
    expect(mp.devueltas).toBe(devueltas + 1);
  });

  it("pago acreditado después de que el cliente canceló: se devuelve solo", async () => {
    const e = await empresa();
    const pedido = await e.pedido("CARD");
    mp.resultadoOnline = "VALIDAR";
    await publico.pagarConTarjeta(e.slug, e.cookie, pedido.id, e.tarjeta());
    await publico.cancelar(e.slug, e.cookie, pedido.id);
    const cobro = await http.db.catalogPayment.findFirstOrThrow({
      where: { orderId: pedido.id },
    });
    mp.validar(cobro.externalOrderId!);
    await cobros.conciliar(new Date(Date.now() + 5 * 60_000));
    const actual = await http.db.catalogOrder.findUniqueOrThrow({
      where: { id: pedido.id },
    });
    expect(actual.paymentStatus).toBe("DEVUELTO");
    expect(
      await http.db.catalogPaymentRefund.count({
        where: { paymentId: cobro.id, status: "HECHA" },
      }),
    ).toBe(1);
  });

  it("con receta se cobra después de que el local confirma", async () => {
    const e = await empresa();
    const pedido = await e.pedido("CARD", [e.antibiotico.id]);
    expect(
      (
        await http.db.catalogOrder.findUniqueOrThrow({
          where: { id: pedido.id },
        })
      ).paymentStatus,
    ).toBe("ESPERANDO_CONFIRMACION");
    await expect(
      publico.pagarConTarjeta(e.slug, e.cookie, pedido.id, e.tarjeta()),
    ).rejects.toThrow(/tiene que confirmar/);
    await e.decidir(pedido.id, "confirmar");
    const pago = await publico.pagarConTarjeta(
      e.slug,
      e.cookie,
      pedido.id,
      e.tarjeta(),
    );
    expect(pago.paymentStatus).toBe("PAGADO");
  });

  it("vence sin pagar: se cancela el pedido", async () => {
    const e = await empresa();
    const pedido = await e.pedido("CARD");
    await cobros.vencerPedidos(new Date(Date.now() + 31 * 60_000));
    const actual = await http.db.catalogOrder.findUniqueOrThrow({
      where: { id: pedido.id },
    });
    expect(actual).toMatchObject({
      status: "CANCELLED",
      paymentStatus: "VENCIDO",
    });
    await expect(
      publico.pagarConTarjeta(e.slug, e.cookie, pedido.id, e.tarjeta()),
    ).rejects.toThrow(/cancelado|Venció/);
  });

  it("datos manipulados: débito en cuotas, más cuotas que el tope y el pedido de otro cliente", async () => {
    const e = await empresa();
    const pedido = await e.pedido("CARD");
    await expect(
      publico.pagarConTarjeta(
        e.slug,
        e.cookie,
        pedido.id,
        e.tarjeta(6, "debit_card", "debvisa"),
      ),
    ).rejects.toThrow(/solo pago/);
    await http.db.catalogSettings.update({
      where: { organizationId: e.org.id },
      data: { cardMaxInstallments: 3 },
    });
    await expect(
      publico.pagarConTarjeta(e.slug, e.cookie, pedido.id, e.tarjeta(6)),
    ).rejects.toThrow(/hasta 3 cuotas/);
    const otra = await empresa();
    await expect(
      publico.pagarConTarjeta(
        otra.slug,
        otra.cookie,
        pedido.id,
        otra.tarjeta(),
      ),
    ).rejects.toThrow(/No encontramos ese pedido/);
  });

  it("descuento inmediato del 10 % confirmado: un único cobro de $108.000 sobre $120.000", async () => {
    const e = await empresa();
    const creado = await convenios.crear(e.user.id, e.org.id, {
      entity: "Banco de prueba",
      type: "DESCUENTO_INMEDIATO",
      channel: "TARJETA",
      cardBrand: "visa",
      percentBps: 1000,
      validFrom: "2026-01-01",
    });
    // En borrador no se aplica.
    const pedido = await e.pedido("CARD");
    await convenios.cambiarEstado(
      e.user.id,
      e.org.id,
      creado.id,
      "ACTIVO",
      true,
    );
    const pago = await publico.pagarConTarjeta(
      e.slug,
      e.cookie,
      pedido.id,
      e.tarjeta(),
    );
    expect(pago.intento?.amountMinor).toBe("10800000");
    expect(mp.pedidosOnline.at(-1)?.amount).toBe("108000.00");
    // Al entregar, la venta suma exactamente lo cobrado.
    await e.decidir(pedido.id, "confirmar");
    await e.decidir(pedido.id, "entregar");
    const cobro = await http.db.catalogPayment.findFirstOrThrow({
      where: { orderId: pedido.id },
    });
    const venta = await http.db.sale.findUniqueOrThrow({
      where: { id: cobro.saleId! },
    });
    expect(venta.totalMinor).toBe(10_800_000n);
    // Con Master no aplica: se cobra el total.
    const otro = await e.pedido("CARD");
    const master = await publico.pagarConTarjeta(
      e.slug,
      e.cookie,
      otro.id,
      e.tarjeta(1, "credit_card", "master"),
    );
    expect(master.intento?.amountMinor).toBe("12000000");
  });

  it("reintegro: se informa y no baja lo que se cobra", async () => {
    const e = await empresa();
    const creado = await convenios.crear(e.user.id, e.org.id, {
      entity: "Banco de prueba",
      type: "REINTEGRO",
      channel: "TARJETA",
      percentBps: 2000,
      capMinor: "1000000",
      validFrom: "2026-01-01",
    });
    await expect(
      convenios.cambiarEstado(e.user.id, e.org.id, creado.id, "ACTIVO", false),
    ).rejects.toThrow(/Confirmá/);
    await convenios.cambiarEstado(
      e.user.id,
      e.org.id,
      creado.id,
      "ACTIVO",
      true,
    );
    const beneficios = await publico.beneficios(e.slug, e.cookie, {
      canal: "TARJETA",
      marca: "visa",
      items: [{ productId: e.crema.id, quantity: 1 }],
    });
    expect(beneficios.aplican[0]).toMatchObject({
      estado: "CONFIRMADO",
      importeMinor: "1000000",
    });
    const pedido = await e.pedido("CARD");
    const pago = await publico.pagarConTarjeta(
      e.slug,
      e.cookie,
      pedido.id,
      e.tarjeta(),
    );
    expect(pago.intento?.amountMinor).toBe("12000000");
  });

  it("billetera: devuelve la página de pago y se acredita sólo por consulta", async () => {
    const e = await empresa();
    const pedido = await e.pedido("MERCADO_PAGO");
    const inicio = await publico.pagarConBilletera(e.slug, e.cookie, pedido.id);
    expect(inicio.intento?.pagarEn).toMatch(
      /^https:\/\/www\.mercadopago\.com\.ar\/checkout/,
    );
    // Otro clic no crea otra preferencia ni otro intento.
    const preferencias = mp.preferencias;
    await publico.pagarConBilletera(e.slug, e.cookie, pedido.id);
    expect(mp.preferencias).toBe(preferencias);
    const intento = await http.db.catalogPayment.findFirstOrThrow({
      where: { orderId: pedido.id },
    });
    mp.pagos.set(intento.id, [
      {
        id: 555,
        status: "approved",
        external_reference: intento.id,
        currency_id: "ARS",
        transaction_amount: 120000,
        collector_id: mp.cuentaActual,
        transaction_details: { total_paid_amount: 120000 },
      },
    ]);
    expect(
      (await publico.estadoDelPago(e.slug, e.cookie, pedido.id)).paymentStatus,
    ).toBe("PAGADO");
  });

  it("un pago de otra cuenta no acredita: queda para revisar", async () => {
    const e = await empresa();
    const pedido = await e.pedido("MERCADO_PAGO");
    await publico.pagarConBilletera(e.slug, e.cookie, pedido.id);
    const intento = await http.db.catalogPayment.findFirstOrThrow({
      where: { orderId: pedido.id },
    });
    mp.pagos.set(intento.id, [
      {
        id: 556,
        status: "approved",
        external_reference: intento.id,
        currency_id: "ARS",
        transaction_amount: 120000,
        collector_id: "999",
      },
    ]);
    expect(
      (await publico.estadoDelPago(e.slug, e.cookie, pedido.id)).paymentStatus,
    ).toBe("REVISAR");
    await expect(e.decidir(pedido.id, "confirmar")).rejects.toThrow(/revisar/);
  });

  it("con un pago sin entregar no se puede cambiar de cuenta", async () => {
    const e = await empresa();
    const pedido = await e.pedido("CARD");
    await publico.pagarConTarjeta(e.slug, e.cookie, pedido.id, e.tarjeta());
    mp.cuentaActual = "200";
    await expect(
      conexion.guardarCuenta(e.user.id, e.org.id, {
        access_token: "otro",
        user_id: "200",
      }),
      // El aviso nombra el pedido y qué hacer (SISTEMA-182).
    ).rejects.toThrow(/000001: está pagado y sin entregar/);
  });

  it("el local ve el pedido recién cuando está pagado", async () => {
    const e = await empresa();
    const pedido = await e.pedido("CARD");
    const ids = async () =>
      (await gestion.pedidos(e.user.id, e.org.id, {})).items.map((p) => p.id);
    expect(await ids()).not.toContain(pedido.id);
    expect((await gestion.pedidosSinVer(e.user.id, e.org.id)).cantidad).toBe(0);
    await publico.pagarConTarjeta(e.slug, e.cookie, pedido.id, e.tarjeta());
    expect(await ids()).toContain(pedido.id);
    expect((await gestion.pedidosSinVer(e.user.id, e.org.id)).cantidad).toBe(1);
  });

  it("sin pedir sin stock: lo pagado aparta sus unidades y se controla antes de cobrar", async () => {
    const e = await empresa();
    await http.db.preventaSettings.create({
      data: {
        organizationId: e.org.id,
        branchId: e.branch.id,
        allowOutOfStock: false,
      },
    });
    // Quedan 2 unidades de la crema.
    await http.db.productLot.updateMany({
      where: { productId: e.crema.id },
      data: { quantity: 2 },
    });
    const pedirCrema = (cantidad: number) =>
      publico.crearPedido(e.slug, e.cookie, {
        requestId: randomUUID(),
        items: [{ productId: e.crema.id, quantity: cantidad }],
        delivery: "PICKUP",
        paymentMethod: "CARD",
      });
    // Dos pedidos armados cuando había stock para cada uno.
    const primero = await pedirCrema(2);
    const segundo = await pedirCrema(1);
    await publico.pagarConTarjeta(e.slug, e.cookie, primero.id, e.tarjeta());
    // Ventas ve la reserva para avisar en el mostrador.
    expect(
      await gestion.reservasParaVentas(e.user.id, e.org.id, e.branch.id, [
        e.crema.id,
      ]),
    ).toEqual({
      reservas: [
        {
          productId: e.crema.id,
          nombre: "Crema",
          unidades: 2,
          pedidos: [primero.number],
        },
      ],
    });
    // El primero apartó las 2: el segundo ya no se puede cobrar.
    const creadas = mp.creadas;
    await expect(
      publico.pagarConTarjeta(e.slug, e.cookie, segundo.id, e.tarjeta()),
    ).rejects.toThrow(/ya no tiene stock/);
    expect(mp.creadas).toBe(creadas);
    // Ni armar uno nuevo: no quedan unidades libres.
    await expect(pedirCrema(1)).rejects.toThrow(/stock/);
    // Al cancelar el pagado, las unidades vuelven a estar libres.
    await publico.cancelar(e.slug, e.cookie, primero.id);
    await expect(
      publico.pagarConTarjeta(e.slug, e.cookie, segundo.id, e.tarjeta()),
    ).resolves.toMatchObject({ paymentStatus: "PAGADO" });
    // El stock real no se tocó: se descuenta al entregar.
    expect(
      (
        await http.db.productLot.findFirstOrThrow({
          where: { productId: e.crema.id },
        })
      ).quantity,
    ).toBe(2);
  });

  it("liquidación: comisión, cuotas sin interés y retenciones llegan a Tesorería y Contabilidad", async () => {
    const e = await empresa();
    const liquidaciones = http.app.get(MercadoPagoLiquidacionesService);
    const tesoreria = http.app.get(TesoreriaService);
    // La farmacia ya usa Tesorería: copia desde que empezó.
    await tesoreria.liquidacionesMp(e.user.id, e.org.id, {});
    const pedido = await e.pedido("CARD");
    await publico.pagarConTarjeta(e.slug, e.cookie, pedido.id, e.tarjeta(6));
    await e.decidir(pedido.id, "confirmar");
    await e.decidir(pedido.id, "entregar");
    const cobro = await http.db.catalogPayment.findFirstOrThrow({
      where: { orderId: pedido.id },
    });
    // Mercado Pago informa: 120.000 en 6 cuotas sin interés del local;
    // comisión 4.920, cuotas 12.000 y neto 101.880 (faltan 1.200: retenciones).
    const pago = (comisionDevuelta: number) => ({
      id: 777000111,
      status: "approved",
      external_reference: cobro.id,
      currency_id: "ARS",
      transaction_amount: 120000,
      installments: 6,
      payment_method_id: "visa",
      payment_type_id: "credit_card",
      date_approved: new Date().toISOString(),
      transaction_details: {
        total_paid_amount: 120000,
        net_received_amount: 101880,
      },
      money_release_date: new Date(Date.now() + 14 * 86_400_000).toISOString(),
      money_release_status: "pending",
      charges_details: [
        {
          type: "fee",
          name: "mercadopago_fee",
          amounts: { original: 4920, refunded: comisionDevuelta },
          accounts: { from: "collector", to: "mp" },
        },
        {
          type: "fee",
          name: "financing_fee",
          amounts: { original: 12000, refunded: 0 },
          accounts: { from: "collector", to: "mp" },
        },
      ],
    });
    mp.pagos.set(cobro.id, [pago(0)]);
    expect(await liquidaciones.actualizar(e.org.id)).toBe(1);
    const l = await http.db.mercadoPagoLiquidacion.findFirstOrThrow({
      where: { origen: "CATALOGO", cobroId: cobro.id },
    });
    expect(l).toMatchObject({
      saleId: cobro.saleId,
      cobradoMinor: 12_000_000n,
      comisionMinor: 492_000n,
      costoCuotasMinor: 1_200_000n,
      retencionesMinor: 120_000n,
      netoMinor: 10_188_000n,
      liberada: false,
    });

    // Tesorería: la pestaña y el movimiento en la cuenta de Mercado Pago.
    const vista = await tesoreria.liquidacionesMp(e.user.id, e.org.id, {});
    expect(vista.totales).toMatchObject({
      cobros: 1,
      cobradoMinor: "12000000",
      netoMinor: "10188000",
      aLiberarMinor: "10188000",
      sinDatos: 0,
    });
    expect(vista.cobros[0]).toMatchObject({
      estado: "A_LIBERAR",
      pedido: pedido.number,
      cuotas: 6,
    });
    expect(vista.tarifario.planes).toEqual([
      { cuotas: 6, cobros: 1, comisionBps: 410, costoCuotasBps: 1000 },
    ]);
    const movimientos = () =>
      http.db.movimientoTesoreria.findMany({
        where: { organizationId: e.org.id, origenTipo: "MP_LIQUIDACION" },
        orderBy: { createdAt: "asc" },
      });
    expect((await movimientos()).map((m) => [m.clave, m.importeMinor])).toEqual(
      [["", -1_812_000n]],
    );

    // Contabilidad: comisión, costo de cuotas y retenciones contra Mercado Pago.
    const rango = rangoDePeriodo(fechaCivilArgentina(new Date()).slice(0, 7));
    const asientos = await http.db.$transaction((tx) =>
      documentosDelPeriodo(tx, e.org.id, rango),
    );
    const asiento = asientos.find((d) => d.origenTipo === "LIQUIDACION_MP");
    expect(
      asiento?.lineas.map((linea) => [
        "sistema" in linea.cuenta ? linea.cuenta.sistema : "cuenta",
        linea.debeMinor,
        linea.haberMinor,
      ]),
    ).toEqual([
      ["COMISIONES_TARJETA", 492_000n, 0n],
      ["COSTO_CUOTAS", 1_200_000n, 0n],
      ["RETENCIONES", 120_000n, 0n],
      ["MERCADO_PAGO", 0n, 1_812_000n],
    ]);

    // Una devolución le devuelve la comisión: se ajusta con otro movimiento.
    mp.pagos.set(cobro.id, [pago(4920)]);
    await liquidaciones.mirarDeNuevo("CATALOGO", cobro.id);
    await liquidaciones.procesarPendientes(new Date(), e.org.id);
    await tesoreria.liquidacionesMp(e.user.id, e.org.id, {});
    expect((await movimientos()).map((m) => [m.clave, m.importeMinor])).toEqual(
      [
        ["", -1_812_000n],
        ["AJUSTE-1", 492_000n],
      ],
    );
  });

  it("verificar cuotas guarda lo que el proveedor tiene activo", async () => {
    const e = await empresa();
    const detalle = await formas.verificarCuotas(e.user.id, e.org.id);
    const verificacion = detalle.cuotas.verificacion as {
      marcas: {
        marca: string;
        planes: { cuotas: number; sinInteres: boolean }[];
      }[];
    };
    const visa = verificacion.marcas.find((m) => m.marca === "visa");
    expect(visa?.planes.map((p) => [p.cuotas, p.sinInteres])).toEqual([
      [1, true],
      [3, true],
      [6, false],
    ]);
    // Una marca que la cuenta no acepta no corta la verificación.
    expect(verificacion.marcas.some((m) => m.marca === "cabal")).toBe(false);
  });
});
