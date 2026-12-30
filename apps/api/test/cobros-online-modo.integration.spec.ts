import { randomUUID } from "node:crypto";

import { CatalogoFormasPagoService } from "../src/catalogo-online/catalogo-formas-pago.service";
import { CatalogoOnlineService } from "../src/catalogo-online/catalogo-online.service";
import { CatalogoPublicoService } from "../src/catalogo-online/catalogo-publico.service";
import { CobrosOnlineService } from "../src/cobros-online/cobros-online.service";
import { CobrosConexionesService } from "../src/cobros-online/conexiones.service";
import { ModoCliente } from "../src/cobros-online/modo-cliente";
import { PaywayCliente } from "../src/cobros-online/payway-cliente";
import { NotasCreditoService } from "../src/sales/notas-credito.service";
import { SalesService } from "../src/sales/sales.service";
import { startHttpApp, type HttpApp } from "./support/http-app";
import { ModoSimulado, PaywaySimulado } from "./support/modo-simulado";

const MINUTO = 60_000;

/**
 * Cuentas de Payway y de MODO de cada empresa y cobro con MODO en la tienda
 * (SISTEMA-225), con proveedores simulados según su documentación. Importes
 * ficticios.
 */
describe("cobros con MODO en la tienda (esquema aislado)", () => {
  const modo = new ModoSimulado();
  const payway = new PaywaySimulado();
  let http: HttpApp;
  let gestion: CatalogoOnlineService;
  let publico: CatalogoPublicoService;
  let formas: CatalogoFormasPagoService;
  let cobros: CobrosOnlineService;
  let conexiones: CobrosConexionesService;
  let ventas: SalesService;
  let notas: NotasCreditoService;

  beforeAll(async () => {
    process.env.FISCAL_VAULT_KEY = "ab".repeat(32);
    delete process.env.COBROS_ONLINE_REALES;
    http = await startHttpApp("cobros_modo", [
      { provide: ModoCliente, useValue: modo },
      { provide: PaywayCliente, useValue: payway },
    ]);
    gestion = http.app.get(CatalogoOnlineService);
    publico = http.app.get(CatalogoPublicoService);
    formas = http.app.get(CatalogoFormasPagoService);
    cobros = http.app.get(CobrosOnlineService);
    conexiones = http.app.get(CobrosConexionesService);
    ventas = http.app.get(SalesService);
    notas = http.app.get(NotasCreditoService);
  }, 120000);

  afterAll(async () => {
    await http?.close();
    delete process.env.FISCAL_VAULT_KEY;
  });

  beforeEach(() => {
    modo.falla = undefined;
  });

  const cuentaDeModo = {
    cuenta: "comercio-1",
    clave: "secreta-1",
    procesador: "P-1",
  };

  /** Empresa con tienda; con `modo`, ya conectada y cobrando con MODO. */
  async function empresa(opciones: { modo?: boolean } = {}) {
    const { db } = http;
    const conModo = opciones.modo ?? true;
    const slug = `modo-${randomUUID().slice(0, 8)}`;
    const org = await db.organization.create({
      data: {
        name: "Pañalera " + slug,
        catalogEnabled: true,
        modoEnabled: conModo,
        paywayEnabled: conModo,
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
    const producto = await db.product.create({
      data: {
        organizationId: org.id,
        name: "Pañales talle M",
        prices: { create: { priceListId: lista.id, amountMinor: 1_000_000n } },
      },
    });
    await db.productLot.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        productId: producto.id,
        number: "L1",
        quantity: 50,
        unitCostMinor: 1n,
      },
    });
    const cliente = await db.customer.create({
      data: { organizationId: org.id, name: "Ana Reservada" },
    });
    const configuracion = {
      slug,
      branchId: branch.id,
      published: false,
      displayName: "Pañalera " + slug,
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
    if (conModo) {
      await conexiones.conectar(user.id, org.id, "MODO", cuentaDeModo);
      await conexiones.cambiarCatalogo(user.id, org.id, "MODO", true);
    }
    const guardarFormas = (modoEnabled: boolean) =>
      formas.guardar(user.id, org.id, {
        cashEnabled: true,
        transferEnabled: false,
        cardEnabled: false,
        mercadoPagoEnabled: false,
        modoEnabled,
        cuentas: [],
      });
    await guardarFormas(conModo);
    await gestion.guardarConfiguracion(user.id, org.id, {
      ...configuracion,
      published: true,
    });
    await gestion.crearUsuario(user.id, org.id, {
      customerId: cliente.id,
      name: "Ana Reservada",
      email: `ana-${slug}@example.test`,
      password: "clave-segura-1",
    });
    const cookie = await publico.ingresar(
      slug,
      `ana-${slug}@example.test`,
      "clave-segura-1",
    );
    const pedir = (quantity = 1) =>
      publico.crearPedido(slug, cookie, {
        requestId: randomUUID(),
        items: [{ productId: producto.id, quantity }],
        delivery: "PICKUP",
        paymentMethod: "MODO",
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
    const intento = (orderId: string) =>
      db.catalogPayment.findFirstOrThrow({
        where: { orderId },
        orderBy: { createdAt: "desc" },
      });
    const pagar = (id: string) => publico.pagarEnPagina(slug, cookie, id);
    const estado = (id: string) => publico.estadoDelPago(slug, cookie, id);
    /** El recorrido entero: pedido, pago en MODO y vuelta a la tienda. */
    const pagado = async (quantity = 1) => {
      const pedido = await pedir(quantity);
      await pagar(pedido.id);
      modo.terminar((await intento(pedido.id)).externalOrderId!);
      expect((await estado(pedido.id)).paymentStatus).toBe("PAGADO");
      return pedido;
    };
    /** Pagado, confirmado y entregado: ya es una venta. */
    const vendido = async (quantity = 1) => {
      const pedido = await pagado(quantity);
      await decidir(pedido.id, "confirmar");
      await decidir(pedido.id, "entregar");
      return db.sale.findUniqueOrThrow({
        where: { id: (await intento(pedido.id)).saleId! },
        include: { payments: true, items: true },
      });
    };
    return {
      org,
      branch,
      user,
      slug,
      cookie,
      producto,
      guardarFormas,
      pedir,
      pagar,
      estado,
      pagado,
      vendido,
      decidir,
      intento,
    };
  }

  const fila = (org: string, provider: "MODO" | "PAYWAY") =>
    http.db.cobroConexion.findUnique({
      where: { organizationId_provider: { organizationId: org, provider } },
    });

  describe("la empresa conecta su cuenta", () => {
    it("prueba las claves antes de guardarlas y nunca las devuelve", async () => {
      const e = await empresa();
      const otra = await empresa({ modo: false });
      await expect(
        conexiones.conectar(e.user.id, e.org.id, "MODO", {
          ...cuentaDeModo,
          cuenta: "comercio-2",
        }),
      ).rejects.toThrow(/no reconoce ese usuario/);
      await expect(
        conexiones.conectar(e.user.id, e.org.id, "MODO", {
          ...cuentaDeModo,
          procesador: "P-9",
        }),
      ).rejects.toThrow(/código de procesador/);
      // Lo que falló no pisó la cuenta que andaba.
      expect(await fila(e.org.id, "MODO")).toMatchObject({
        estado: "ACTIVA",
        cuenta: "comercio-1",
        procesador: "P-1",
      });
      const detalle = await conexiones.detalle(e.user.id, e.org.id, "MODO");
      expect(detalle).toMatchObject({
        habilitado: true,
        entorno: "PRUEBA",
        conexion: { estado: "ACTIVA", cuenta: "comercio-1", catalogo: true },
      });
      const guardada = JSON.stringify(await fila(e.org.id, "MODO"));
      const auditoria = JSON.stringify(
        await http.db.auditLog.findMany({
          where: { organizationId: e.org.id },
        }),
      );
      for (const texto of [JSON.stringify(detalle), guardada, auditoria]) {
        expect(texto).not.toContain("secreta-1");
        expect(texto).not.toContain("permiso-");
      }
      // Cambiar sólo el procesador no pide otra vez la contraseña.
      await expect(
        conexiones.conectar(e.user.id, e.org.id, "MODO", {
          cuenta: "comercio-1",
          procesador: "P-1",
        }),
      ).resolves.toMatchObject({ conexion: { estado: "ACTIVA" } });
      // Sin el módulo, ni con el permiso; y nadie toca la empresa de otro.
      await expect(
        conexiones.conectar(otra.user.id, otra.org.id, "MODO", cuentaDeModo),
      ).rejects.toThrow(/no está habilitado/);
      await expect(
        conexiones.detalle(otra.user.id, e.org.id, "MODO"),
      ).rejects.toThrow(/permiso/);
    });

    it("Payway se conecta y se prueba, pero todavía no se puede prender en la tienda", async () => {
      const e = await empresa();
      const claves = {
        cuenta: "00012345",
        clave: payway.buenas.privada,
        clavePublica: payway.buenas.publica,
      };
      await expect(
        conexiones.conectar(e.user.id, e.org.id, "PAYWAY", {
          ...claves,
          clave: "otra",
        }),
      ).rejects.toThrow(/no reconoce la clave privada/);
      await expect(
        conexiones.conectar(e.user.id, e.org.id, "PAYWAY", {
          ...claves,
          clavePublica: "otra",
        }),
      ).rejects.toThrow(/no reconoce la clave publica|clave pública/);
      expect(await fila(e.org.id, "PAYWAY")).toBeNull();
      const detalle = await conexiones.conectar(
        e.user.id,
        e.org.id,
        "PAYWAY",
        claves,
      );
      expect(detalle).toMatchObject({
        cobraEnLaTienda: false,
        conexion: { cuenta: "00012345", clavePublica: payway.buenas.publica },
      });
      expect(JSON.stringify(detalle)).not.toContain(payway.buenas.privada);
      await expect(
        conexiones.cambiarCatalogo(e.user.id, e.org.id, "PAYWAY", true),
      ).rejects.toThrow(/todavía no cobra con Payway/);
    });

    it("MODO se ofrece sólo habilitada, conectada y prendida", async () => {
      const sin = await empresa({ modo: false });
      const lectura = await formas.leer(sin.user.id, sin.org.id);
      expect(lectura.formas.map((f) => f.forma)).not.toContain("MODO");
      const e = await empresa();
      const disponibles = async () =>
        (await publico.portada(e.slug, e.cookie)).formasDePago?.disponibles;
      expect(await disponibles()).toEqual(["CASH", "MODO"]);
      await e.guardarFormas(false);
      expect(await disponibles()).toEqual(["CASH"]);
      await expect(e.pedir()).rejects.toThrow(/no acepta MODO/);
      await e.guardarFormas(true);
      await conexiones.cambiarCatalogo(e.user.id, e.org.id, "MODO", false);
      expect(await disponibles()).toEqual(["CASH"]);
      const motivo = (await formas.leer(e.user.id, e.org.id)).formas.find(
        (f) => f.forma === "MODO",
      )?.motivo;
      expect(motivo).toMatch(/Habilitá la cuenta para la tienda/);
    });

    it("si MODO rechaza las claves, deja de ofrecerse y pide volver a conectar", async () => {
      const e = await empresa();
      const pedido = await e.pedir();
      await http.db.cobroConexion.updateMany({
        where: { organizationId: e.org.id },
        data: { encryptedToken: null, tokenExpiresAt: null },
      });
      const buena = modo.cuentas.get("comercio-1")!;
      modo.cuentas.set("comercio-1", { ...buena, clave: "cambiada" });
      try {
        await e.pagar(pedido.id).catch(() => undefined);
      } finally {
        modo.cuentas.set("comercio-1", buena);
      }
      expect((await fila(e.org.id, "MODO"))?.estado).toBe("REVINCULAR");
      expect(
        (await publico.portada(e.slug, e.cookie)).formasDePago?.disponibles,
      ).toEqual(["CASH"]);
      await conexiones.conectar(e.user.id, e.org.id, "MODO", cuentaDeModo);
      expect((await fila(e.org.id, "MODO"))?.estado).toBe("ACTIVA");
    });

    it("no se cambia ni se desconecta la cuenta con un pago sin entregar", async () => {
      const e = await empresa();
      const pedido = await e.pagado();
      await expect(
        conexiones.desconectar(e.user.id, e.org.id, "MODO"),
      ).rejects.toThrow(/Todavía no se puede/);
      await expect(
        conexiones.conectar(e.user.id, e.org.id, "MODO", {
          cuenta: "comercio-2",
          clave: "secreta-2",
          procesador: "P-2",
        }),
      ).rejects.toThrow(/Todavía no se puede/);
      expect(
        (await conexiones.pendientes(e.user.id, e.org.id, "MODO")).pedidos,
      ).toHaveLength(1);
      await e.decidir(pedido.id, "confirmar");
      await e.decidir(pedido.id, "entregar");
      await conexiones.desconectar(e.user.id, e.org.id, "MODO");
      expect(await fila(e.org.id, "MODO")).toMatchObject({
        estado: "DESCONECTADA",
        catalogEnabled: false,
        encryptedCredentials: null,
        encryptedToken: null,
      });
    });
  });

  describe("el cliente paga en MODO", () => {
    it("va a la página de MODO, vuelve y sólo vale lo que contesta MODO", async () => {
      const e = await empresa();
      const pedido = await e.pedir(2);
      const permisos = modo.permisosPedidos;
      const inicio = await e.pagar(pedido.id);
      const abierto = await e.intento(pedido.id);
      expect(inicio.intento?.pagarEn).toBe(
        `https://site.preprod.modo.com.ar/checkout?id=${abierto.externalOrderId}&callbackSuccess=${encodeURIComponent(`http://localhost:5175/${e.slug}/pedidos/${pedido.id}`)}&callback=${encodeURIComponent(`http://localhost:5175/${e.slug}/pedidos/${pedido.id}`)}`,
      );
      // MODO no recibe quién compra ni qué.
      const enviado = JSON.stringify(modo.abiertos.at(-1), (_, v: unknown) =>
        typeof v === "bigint" ? v.toString() : v,
      );
      expect(enviado).toContain('"amountMinor":"2000000"');
      expect(enviado).not.toMatch(/Ana|Pañales/);
      // Doble clic: la misma página, sin abrir otro pago.
      const abiertos = modo.abiertos.length;
      const [a, b] = await Promise.all([
        e.pagar(pedido.id),
        e.pagar(pedido.id),
      ]);
      expect(a.intento?.pagarEn).toBe(inicio.intento?.pagarEn);
      expect(b.intento?.pagarEn).toBe(inicio.intento?.pagarEn);
      expect(modo.abiertos.length).toBe(abiertos);
      // Volvió sin pagar: sigue esperando y el local no lo puede confirmar.
      expect((await e.estado(pedido.id)).paymentStatus).toBe("ESPERANDO_PAGO");
      await expect(e.decidir(pedido.id, "confirmar")).rejects.toThrow(
        /todavía no pagó/,
      );
      modo.terminar(abierto.externalOrderId!);
      expect(await e.estado(pedido.id)).toMatchObject({
        paymentStatus: "PAGADO",
        intento: { estado: "PAGADO", pagadoMinor: "2000000" },
      });
      // El permiso de MODO se reusa: no se pidió otro en todo el recorrido.
      expect(modo.permisosPedidos).toBe(permisos);
    });

    it("rechazado: se explica y se abre otro pago", async () => {
      const e = await empresa();
      const pedido = await e.pedir();
      await e.pagar(pedido.id);
      const primero = await e.intento(pedido.id);
      modo.terminar(primero.externalOrderId!, "REJECTED", {
        operation_error: { original_error: "INSUFFICIENT_FUNDS" },
      });
      const rechazado = await e.estado(pedido.id);
      expect(rechazado).toMatchObject({
        paymentStatus: "ESPERANDO_PAGO",
        intento: { estado: "RECHAZADO" },
      });
      expect(rechazado.intento?.detalle).toMatch(/saldo o límite/);
      await e.pagar(pedido.id);
      const segundo = await e.intento(pedido.id);
      expect(segundo.id).not.toBe(primero.id);
      modo.terminar(segundo.externalOrderId!);
      expect((await e.estado(pedido.id)).paymentStatus).toBe("PAGADO");
    });

    it("vence a los 10 minutos: se puede reintentar, y un pago tardío no se pierde", async () => {
      const e = await empresa();
      const pedido = await e.pedir();
      await e.pagar(pedido.id);
      const viejo = await e.intento(pedido.id);
      const vence = viejo.expiresAt.getTime() - Date.now();
      expect(vence).toBeGreaterThan(9 * MINUTO);
      expect(vence).toBeLessThan(13 * MINUTO);
      await cobros.conciliar(new Date(Date.now() + 13 * MINUTO));
      expect((await e.intento(pedido.id)).status).toBe("VENCIDO");
      // Otro pago del mismo pedido, ya pagado…
      await e.pagar(pedido.id);
      modo.terminar((await e.intento(pedido.id)).externalOrderId!);
      expect((await e.estado(pedido.id)).paymentStatus).toBe("PAGADO");
      // …y el primero entró tarde: se devuelve solo, sin tocar el bueno.
      modo.terminar(viejo.externalOrderId!);
      await cobros.repasarVencidos(new Date(Date.now() + 30 * MINUTO));
      await cobros.procesarDevolucionesPendientes(
        new Date(Date.now() + 40 * MINUTO),
      );
      expect(
        await http.db.catalogPaymentRefund.findMany({
          where: { payment: { orderId: pedido.id } },
          select: { paymentId: true, status: true, amountMinor: true },
        }),
      ).toEqual([
        { paymentId: viejo.id, status: "HECHA", amountMinor: 1_000_000n },
      ]);
      expect((await e.estado(pedido.id)).paymentStatus).toBe("PAGADO");
    });

    it("MODO no contesta al abrir: no queda trabado y el próximo intento anda", async () => {
      const e = await empresa();
      const pedido = await e.pedir();
      modo.falla = "ANTES";
      await expect(e.pagar(pedido.id)).rejects.toThrow(/no está respondiendo/);
      const inicio = await e.pagar(pedido.id);
      expect(inicio.intento?.pagarEn).toContain("site.preprod.modo.com.ar");
    });

    it("permiso vencido: pide otro una sola vez y sigue", async () => {
      const e = await empresa();
      const pedido = await e.pedir();
      modo.vencerPermisos();
      const permisos = modo.permisosPedidos;
      const inicio = await e.pagar(pedido.id);
      expect(inicio.intento?.pagarEn).toBeTruthy();
      expect(modo.permisosPedidos).toBe(permisos + 1);
    });

    it("cobró de menos: no se da por pagado, queda para revisar", async () => {
      const e = await empresa();
      const pedido = await e.pedir();
      await e.pagar(pedido.id);
      modo.terminar((await e.intento(pedido.id)).externalOrderId!, "ACCEPTED", {
        amount: "9999.990",
      });
      expect((await e.estado(pedido.id)).paymentStatus).toBe("REVISAR");
    });

    it("aviso de MODO: sin firma no vale y firmado hace consultar", async () => {
      const e = await empresa();
      const pedido = await e.pedir();
      await e.pagar(pedido.id);
      const { externalOrderId } = await e.intento(pedido.id);
      modo.terminar(externalOrderId!);
      const bueno = modo.aviso(externalOrderId!, "ACCEPTED");
      const falso = {
        ...bueno,
        signature: { ...bueno.signature, signature: "AAAA" },
      };
      expect(
        (await http.request("/catalogo/avisos/modo", undefined, falso)).status,
      ).toBe(401);
      expect((await e.intento(pedido.id)).status).toBe("PENDIENTE");
      expect(
        (await http.request("/catalogo/avisos/modo", undefined, bueno)).status,
      ).toBe(200);
      // Contesta enseguida y consulta después.
      for (let i = 0; i < 40; i += 1) {
        if ((await e.intento(pedido.id)).status === "PAGADO") break;
        await new Promise((listo) => setTimeout(listo, 50));
      }
      expect((await e.intento(pedido.id)).status).toBe("PAGADO");
    });
  });

  describe("venta y devoluciones", () => {
    it("la venta queda como tarjeta y el detalle dice MODO", async () => {
      const e = await empresa();
      const venta = await e.vendido();
      expect(venta.payments.map((p) => [p.method, p.amountMinor])).toEqual([
        ["CARD", 1_000_000n],
      ]);
      const { items } = await ventas.history(
        e.user.id,
        e.org.id,
        e.branch.id,
        {},
        1,
        20,
      );
      expect(items[0]?.detallePago).toEqual({
        forma: "MODO, Visa crédito",
        cuenta: "MODO · cuenta comercio-1",
        cobradoPor: "MODO",
      });
    });

    it("anular pide decidir y devuelve todo por MODO", async () => {
      const e = await empresa();
      const venta = await e.vendido();
      const anular = (devolver?: boolean) =>
        ventas.cancel(
          e.user.id,
          e.org.id,
          e.branch.id,
          venta.id,
          "Se arrepintió",
          devolver,
        );
      await expect(anular()).rejects.toThrow(/se cobró con MODO/);
      const hechas = modo.devoluciones.length;
      const anulada = await anular(true);
      expect(anulada).toMatchObject({
        status: "CANCELLED",
        devolucionMercadoPago: { por: "MODO", estado: "PENDIENTE" },
      });
      await cobros.procesarDevolucionesPendientes(
        new Date(Date.now() + MINUTO),
      );
      // Entera va sin importe: así vuelve también lo que cobró de interés.
      expect(modo.devoluciones.slice(hechas)).toEqual([undefined]);
      expect(
        await http.db.catalogPaymentRefund.findFirst({
          where: { saleId: venta.id },
          select: { status: true, amountMinor: true },
        }),
      ).toEqual({ status: "HECHA", amountMinor: 1_000_000n });
    });

    it("nota de crédito: devuelve una parte por MODO, sin repetirla si no contestó", async () => {
      const e = await empresa();
      const venta = await e.vendido(3);
      const antes = await notas.detalle(
        e.user.id,
        e.org.id,
        e.branch.id,
        venta.id,
      );
      expect(antes).toMatchObject({
        metodoSugerido: "MODO",
        mercadoPagoMinor: "0",
        vuelvePor: {
          proveedor: "MODO",
          nombre: "MODO",
          disponibleMinor: "3000000",
        },
      });
      const acreditar = (refundMethod: "MODO" | "PAYWAY") =>
        notas.crear(e.user.id, e.org.id, e.branch.id, venta.id, {
          requestId: randomUUID(),
          reason: "Vino uno roto",
          items: [
            { saleItemId: venta.items[0]!.id, quantity: 1, reponer: false },
          ],
          refundMethod,
        });
      await expect(acreditar("PAYWAY")).rejects.toThrow(
        /no se cobró con Payway/,
      );
      const nota = await acreditar("MODO");
      expect(nota).toMatchObject({
        devolucionMercadoPago: { por: "MODO", estado: "PENDIENTE" },
        vuelvePor: { disponibleMinor: "2000000" },
      });
      expect(nota.notas[0]).toMatchObject({
        refundMethod: "CARD",
        devueltoPor: "MODO",
        refundMinor: "1000000",
      });
      // MODO la hizo pero la respuesta se perdió: al reintentar no la repite.
      const hechas = modo.devoluciones.length;
      modo.falla = "DESPUES";
      await cobros.procesarDevolucionesPendientes(
        new Date(Date.now() + MINUTO),
      );
      const pendiente = await http.db.catalogPaymentRefund.findFirstOrThrow({
        where: { saleId: venta.id },
      });
      expect(pendiente.status).toBe("PENDIENTE");
      // Le llega la hora del reintento.
      await http.db.catalogPaymentRefund.update({
        where: { id: pendiente.id },
        data: { nextAttemptAt: new Date() },
      });
      await cobros.procesarDevolucionesPendientes(
        new Date(Date.now() + MINUTO),
      );
      expect(modo.devoluciones.slice(hechas)).toEqual([1_000_000n]);
      expect(
        (
          await http.db.catalogPaymentRefund.findUniqueOrThrow({
            where: { id: pendiente.id },
          })
        ).status,
      ).toBe("HECHA");
      // La segunda, por el mismo importe, sí es otra devolución.
      await acreditar("MODO");
      await cobros.procesarDevolucionesPendientes(
        new Date(Date.now() + MINUTO),
      );
      expect(modo.devoluciones.slice(hechas)).toEqual([1_000_000n, 1_000_000n]);
    });

    it("rechazado por el local ya pagado: la plata vuelve sola", async () => {
      const e = await empresa();
      const pedido = await e.pagado();
      await e.decidir(pedido.id, "rechazar");
      await cobros.procesarDevolucionesPendientes(
        new Date(Date.now() + MINUTO),
      );
      expect((await e.estado(pedido.id)).paymentStatus).toBe("DEVUELTO");
    });
  });
});
