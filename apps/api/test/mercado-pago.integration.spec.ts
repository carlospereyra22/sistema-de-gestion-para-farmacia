import { createHmac, randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";

import { BuscadorDeDirecciones } from "../src/catalogo-online/direcciones";
import { MercadoPagoCobrosService } from "../src/mercado-pago/cobros.service";
import { MercadoPagoConexionService } from "../src/mercado-pago/conexion.service";
import { MercadoPagoDevolucionesService } from "../src/mercado-pago/devoluciones.service";
import { MercadoPagoCliente } from "../src/mercado-pago/mercado-pago-cliente";
import { startHttpApp, type HttpApp } from "./support/http-app";
import { MercadoPagoSimulado } from "./support/mercado-pago-simulado";

type Cobro = {
  id: string;
  estado: string;
  amountMinor: string;
  qrData: string | null;
  saleId: string | null;
  message?: string;
};
type Venta = {
  id: string;
  totalMinor: string;
  message?: string;
  devolucionMercadoPago?: { estado: string };
};

const UBICACION = {
  calle: "San Martín",
  numero: "100",
  ciudad: "San Miguel de Tucumán",
  provincia: "Tucumán",
  latitud: -26.83,
  longitud: -65.2,
};

/** Cobro con QR (SISTEMA-136) por HTTP, con un Mercado Pago simulado. */
describe("Mercado Pago en Ventas (esquema aislado)", () => {
  const password = "clave-de-prueba-1234";
  const mp = new MercadoPagoSimulado();
  let http: HttpApp;
  let clave: string;

  beforeAll(async () => {
    process.env.FISCAL_VAULT_KEY = "ab".repeat(32);
    process.env.MP_WEBHOOK_SECRET = "secreto-de-avisos";
    process.env.MP_APP_ID = "1";
    process.env.MP_CLIENT_SECRET = "secreto-de-la-app";
    process.env.MP_REDIRECT_URI = "https://web.example/mercado-pago/vuelta";
    http = await startHttpApp("mercado_pago", [
      { provide: MercadoPagoCliente, useValue: mp },
    ]);
    clave = await hash(password);
  }, 100000);

  afterAll(async () => {
    await http?.close();
    for (const nombre of [
      "FISCAL_VAULT_KEY",
      "MP_WEBHOOK_SECRET",
      "MP_APP_ID",
      "MP_CLIENT_SECRET",
      "MP_REDIRECT_URI",
    ])
      delete process.env[nombre];
  });

  beforeEach(() => {
    mp.falla = undefined;
    mp.cuentaActual = "100";
  });

  async function farmacia(opciones: { conectar?: boolean } = {}) {
    const { db } = http;
    const org = await db.organization.create({
      data: { name: "Farmacia MP", mercadoPagoEnabled: true },
    });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Centro", code: "C" },
    });
    const email = `${randomUUID()}@example.invalid`;
    const user = await db.user.create({
      data: { email, passwordHash: clave },
    });
    const permisos = await Promise.all(
      [
        "SALE_MANAGE",
        "SALE_DISCOUNT",
        "SALE_PRICE_OVERRIDE",
        "SALE_MANUAL_ITEM",
        "SALE_ACCOUNT",
        "SALE_CANCEL",
        "SALE_RETURN",
        "SALE_READ",
        "ORGANIZATION_MANAGE",
        "CATALOGO_ONLINE_MANAGE",
        "POINTS_MANAGE",
        "MERCADO_PAGO_MANAGE",
        "FISCAL_MANAGE",
        "CASH_READ",
        "CASH_MANAGE",
        "CASH_MOVEMENT",
        "CASH_CONFIGURE",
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
        name: "Dueño",
        code: "TEST",
        permissions: { create: permisos.map((p) => ({ permissionId: p.id })) },
      },
    });
    await db.userOrganization.create({
      data: {
        organizationId: org.id,
        userId: user.id,
        roles: { create: { roleId: role.id } },
      },
    });
    await db.userBranch.create({
      data: { userId: user.id, branchId: branch.id },
    });
    const product = await db.product.create({
      data: { organizationId: org.id, name: "Protector solar" },
    });
    const list = await db.priceList.create({
      data: { organizationId: org.id, name: "Precio general" },
    });
    await db.productPrice.create({
      data: {
        productId: product.id,
        priceListId: list.id,
        amountMinor: 10000n,
      },
    });
    const lot = await db.productLot.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        productId: product.id,
        number: "L-1",
        quantity: 10,
        unitCostMinor: 5000n,
      },
    });
    const register = await db.cashRegister.create({
      data: { branchId: branch.id, name: "Caja" },
    });
    const session = await db.cashSession.create({
      data: {
        cashRegisterId: register.id,
        openedById: user.id,
        openingAmountMinor: 0n,
      },
    });
    const token = await http.login(email, password);
    const deOrg = `/organizations/${org.id}/mercado-pago`;
    const base = `/organizations/${org.id}/branches/${branch.id}`;
    if (opciones.conectar !== false) {
      await http.app
        .get(MercadoPagoConexionService)
        .guardarCuenta(user.id, org.id, {
          access_token: "acceso",
          refresh_token: "renovacion",
          expires_in: 180 * 86_400,
          user_id: mp.cuentaActual,
        });
      const activada = await http.request(
        `${deOrg}/sucursales/${branch.id}`,
        token,
        UBICACION,
        "PUT",
      );
      expect(activada.status).toBe(200);
    }
    const pedir = async <T>(
      ruta: string,
      cuerpo?: object,
      metodo?: string,
    ): Promise<{ status: number; datos: T }> => {
      const r = await http.request(ruta, token, cuerpo, metodo);
      return { status: r.status, datos: (await r.json()) as T };
    };
    /** Una unidad de $100, con lo que no sea Mercado Pago en efectivo. */
    const venta = (mpMinor = 10000, cantidad = 1) => ({
      clientOperationId: randomUUID(),
      items: [{ productId: product.id, quantity: cantidad }],
      payments: [
        ...(mpMinor < 10000 * cantidad
          ? [
              {
                method: "CASH",
                amountMinor: 10000 * cantidad - mpMinor,
                cashSessionId: session.id,
              },
            ]
          : []),
        {
          method: "MERCADO_PAGO",
          amountMinor: mpMinor,
          cashSessionId: session.id,
        },
      ],
    });
    type Pedido = ReturnType<typeof venta>;
    const cobrar = (pedido: Pedido, requestId = randomUUID()) =>
      pedir<Cobro>(`${base}/mercado-pago/cobros`, { requestId, venta: pedido });
    const consultar = (id: string) =>
      pedir<Cobro>(`${base}/mercado-pago/cobros/${id}`);
    const registrar = (pedido: Pedido, cobroId?: string) =>
      pedir<Venta>(`${base}/sales`, {
        ...pedido,
        payments: pedido.payments.map((pago) =>
          pago.method === "MERCADO_PAGO" && cobroId
            ? { ...pago, mercadoPagoCobroId: cobroId }
            : pago,
        ),
      });
    const pagar = async (id: string) =>
      mp.pagar(
        (await db.mercadoPagoCobro.findUniqueOrThrow({ where: { id } }))
          .orderId!,
      );
    /** Venta ya cobrada y registrada. */
    const vendida = async (mpMinor = 10000, cantidad = 1) => {
      const pedido = venta(mpMinor, cantidad);
      const { datos: cobro } = await cobrar(pedido);
      await pagar(cobro.id);
      await consultar(cobro.id);
      const { status, datos } = await registrar(pedido, cobro.id);
      expect(status).toBe(201);
      return { cobro, venta: datos, pedido };
    };
    const stock = async () =>
      (await db.productLot.findUniqueOrThrow({ where: { id: lot.id } }))
        .quantity;
    return {
      org,
      branch,
      user,
      session,
      token,
      base,
      deOrg,
      pedir,
      venta,
      cobrar,
      consultar,
      registrar,
      pagar,
      vendida,
      stock,
    };
  }

  it("completa la dirección del local con un punto del mapa", async () => {
    const f = await farmacia();
    const pedidos: string[] = [];
    http.app.get(BuscadorDeDirecciones).usarPedido(async (url) => {
      pedidos.push(url);
      return Response.json({
        address: {
          house_number: "2025",
          road: "Bolívar",
          city: "Municipio de Posadas",
          "ISO3166-2-lvl4": "AR-N",
        },
      });
    });
    const ruta = `/organizations/${f.org.id}/mercado-pago/direccion`;
    const r = await f.pedir<{ direccion: object }>(
      `${ruta}?latitud=-27.3671&longitud=-55.8961`,
    );
    expect(r.status).toBe(200);
    expect(r.datos.direccion).toMatchObject({
      provincia: "Misiones",
      calle: "Bolívar",
      numero: "2025",
    });
    expect(pedidos).toHaveLength(1);
    expect((await f.pedir(`${ruta}?latitud=200&longitud=0`)).status).toBe(400);
    expect(pedidos).toHaveLength(1);
  });

  it("menos del mínimo de Mercado Pago avisa claro y no pide nada (SISTEMA-218)", async () => {
    const f = await farmacia();
    const antes = mp.creadas;
    const { status, datos } = await f.pedir<{ message: string }>(
      `${f.base}/mercado-pago/cobros`,
      { requestId: randomUUID(), venta: f.venta(1499) },
    );
    expect(status).toBe(400);
    expect(datos.message).toBe(
      "Mercado Pago cobra con QR desde $15. Elegí otro medio de pago.",
    );
    expect(mp.creadas).toBe(antes);
    expect(
      await http.db.mercadoPagoCobro.count({
        where: { organizationId: f.org.id },
      }),
    ).toBe(0);
    expect((await f.cobrar(f.venta(1500))).datos.estado).toBe("PENDIENTE");
  });

  it("cobra con QR y la venta sólo se registra cuando está acreditado", async () => {
    const f = await farmacia();
    const pedido = f.venta();
    const { status, datos: cobro } = await f.cobrar(pedido);
    expect(status).toBe(201);
    expect(cobro).toMatchObject({ estado: "PENDIENTE", amountMinor: "10000" });
    expect(cobro.qrData).toContain("QR-");
    // El ensayo no deja rastros.
    expect(
      await http.db.sale.count({ where: { organizationId: f.org.id } }),
    ).toBe(0);
    expect(await f.stock()).toBe(10);

    const antes = await f.registrar(pedido, cobro.id);
    expect(antes.status).toBe(409);
    expect(antes.datos.message).toContain("todavía no confirmó");

    await f.pagar(cobro.id);
    expect((await f.consultar(cobro.id)).datos.estado).toBe("PAGADO");
    const venta = await f.registrar(pedido, cobro.id);
    expect(venta.status).toBe(201);
    expect(await f.stock()).toBe(9);
    // Repetir el envío devuelve la misma venta.
    const repetida = await f.registrar(pedido, cobro.id);
    expect(repetida.datos.id).toBe(venta.datos.id);
    expect((await f.consultar(cobro.id)).datos.saleId).toBe(venta.datos.id);

    const cajas = await f.pedir<
      { id: string; sessions?: unknown }[] | Record<string, unknown>
    >(`${f.base}/cash`);
    expect(JSON.stringify(cajas.datos)).toContain('"mercadoPagoMinor":"10000"');
  }, 60000);

  it("no acepta el medio sin cobro, ni un cobro ajeno, usado o de otro importe", async () => {
    const f = await farmacia();
    const otra = await farmacia();
    const sinCobro = await f.registrar(f.venta());
    expect(sinCobro.status).toBe(400);
    expect(sinCobro.datos.message).toContain("Falta el cobro");

    const { cobro } = await f.vendida();
    expect((await f.registrar(f.venta(), cobro.id)).status).toBe(400);
    expect((await otra.registrar(otra.venta(), cobro.id)).status).toBe(400);
    expect((await otra.consultar(cobro.id)).status).toBe(404);

    const pedido = f.venta(10000, 2);
    const mixto = (await f.cobrar(pedido)).datos;
    await f.pagar(mixto.id);
    await f.consultar(mixto.id);
    pedido.payments = [
      { ...pedido.payments[0]!, amountMinor: 5000 },
      { ...pedido.payments[1]!, amountMinor: 15000 },
    ];
    const distinto = await f.registrar(pedido, mixto.id);
    expect(distinto.status).toBe(400);
    expect(distinto.datos.message).toContain("no coincide");
  }, 60000);

  it("dos envíos a la vez del mismo cobro dejan una sola venta", async () => {
    const f = await farmacia();
    const pedido = f.venta();
    const { datos: cobro } = await f.cobrar(pedido);
    await f.pagar(cobro.id);
    await Promise.all([f.consultar(cobro.id), f.consultar(cobro.id)]);
    const resultados = await Promise.all(
      Array.from({ length: 4 }, () => f.registrar(pedido, cobro.id)),
    );
    expect(resultados.some(({ status }) => status === 201)).toBe(true);
    expect(
      await http.db.sale.count({ where: { organizationId: f.org.id } }),
    ).toBe(1);
    expect(await f.stock()).toBe(9);
  }, 60000);

  it("sin caja abierta queda en Cobros pendientes con su propio importe", async () => {
    const f = await farmacia();
    const pedido = f.venta();
    pedido.payments = pedido.payments.map(({ method, amountMinor }) => ({
      method,
      amountMinor,
    })) as typeof pedido.payments;
    await http.db.cashSession.update({
      where: { id: f.session.id },
      data: { closedAt: new Date(), closingAmountMinor: 0n },
    });
    const { datos: cobro } = await f.cobrar(pedido);
    await f.pagar(cobro.id);
    await f.consultar(cobro.id);
    const { status, datos } = await f.registrar(pedido, cobro.id);
    expect(status).toBe(201);
    expect(
      await http.db.cashPendingCollection.findFirstOrThrow({
        where: { organizationId: f.org.id, sourceId: datos.id },
      }),
    ).toMatchObject({
      cashMinor: 0n,
      transferMinor: 0n,
      mercadoPagoMinor: 10000n,
    });
  }, 60000);

  it("avisa antes de cobrar si la venta no se puede registrar", async () => {
    const f = await farmacia();
    const creadas = mp.creadas;
    const { status } = await f.cobrar(f.venta(110000, 11));
    expect(status).toBeGreaterThanOrEqual(400);
    expect(mp.creadas).toBe(creadas);
    expect(
      await http.db.mercadoPagoCobro.count({
        where: { organizationId: f.org.id },
      }),
    ).toBe(0);
  }, 60000);

  it("si se corta la respuesta repite el mismo pedido y no crea otro cobro", async () => {
    const f = await farmacia();
    const creadas = mp.creadas;
    mp.falla = "SIN_RESPUESTA_DESPUES";
    const requestId = randomUUID();
    const pedido = f.venta();
    const { datos } = await f.cobrar(pedido, requestId);
    expect(datos).toMatchObject({ estado: "CREANDO", qrData: null });
    const segundo = await f.consultar(datos.id);
    expect(segundo.datos.estado).toBe("PENDIENTE");
    expect((await f.cobrar(pedido, requestId)).datos.id).toBe(datos.id);
    expect(mp.creadas).toBe(creadas + 1);
  }, 60000);

  it("cancelar libera la venta, salvo que el cliente haya pagado justo", async () => {
    const f = await farmacia();
    const pedido = f.venta();
    const primero = (await f.cobrar(pedido)).datos;
    const cancelado = await f.pedir<Cobro>(
      `${f.base}/mercado-pago/cobros/${primero.id}/cancelar`,
      {},
    );
    expect(cancelado.datos.estado).toBe("CANCELADO");
    const segundo = (await f.cobrar(pedido)).datos;
    expect(segundo.id).not.toBe(primero.id);
    const { orderId } = await http.db.mercadoPagoCobro.findUniqueOrThrow({
      where: { id: segundo.id },
    });
    mp.antesDeCancelar = () => mp.pagar(orderId!);
    const tarde = await f.pedir<Cobro>(
      `${f.base}/mercado-pago/cobros/${segundo.id}/cancelar`,
      {},
    );
    expect(tarde.datos.estado).toBe("PAGADO");
    // Pedir otro QR de la misma venta devuelve el que ya está pago.
    expect((await f.cobrar(pedido)).datos).toMatchObject({
      id: segundo.id,
      estado: "PAGADO",
    });
  }, 60000);

  it("un pago sin venta se puede registrar o devolver, pero no las dos", async () => {
    const f = await farmacia();
    const uno = (await f.cobrar(f.venta())).datos;
    const dos = (await f.cobrar(f.venta())).datos;
    await f.pagar(uno.id);
    await f.pagar(dos.id);
    // La PC se cerró: los encuentra el worker.
    const cobros = http.app.get(MercadoPagoCobrosService);
    await cobros.conciliar(new Date(Date.now() + 120_000));
    const lista = await f.pedir<{
      cobros: (Cobro & { productos: { nombre: string }[] })[];
    }>(`${f.base}/mercado-pago/pendientes`);
    expect(lista.datos.cobros.map(({ id }) => id).sort()).toEqual(
      [uno.id, dos.id].sort(),
    );
    expect(lista.datos.cobros[0]!.productos[0]!.nombre).toBe("Protector solar");

    const registrada = await f.pedir<Venta>(
      `${f.base}/mercado-pago/cobros/${uno.id}/registrar`,
      { cashSessionId: f.session.id },
    );
    expect(registrada.status).toBe(201);
    expect(
      (
        await f.pedir(`${f.base}/mercado-pago/cobros/${uno.id}/devolver`, {
          motivo: "Se arrepintió",
        })
      ).status,
    ).toBe(409);

    const devuelto = await f.pedir<{ estado: string }>(
      `${f.base}/mercado-pago/cobros/${dos.id}/devolver`,
      { motivo: "Se arrepintió" },
    );
    expect(devuelto.datos.estado).toBe("HECHA");
    expect(
      (await f.pedir(`${f.base}/mercado-pago/cobros/${dos.id}/registrar`, {}))
        .status,
    ).toBe(409);
  }, 60000);

  it("si la venta ya se cobró de otra forma, el pago con QR queda para devolver", async () => {
    const f = await farmacia();
    const pedido = f.venta();
    const { datos: cobro } = await f.cobrar(pedido);
    await f.pagar(cobro.id);
    await f.consultar(cobro.id);
    const enEfectivo = await f.registrar({
      ...pedido,
      payments: [
        { method: "CASH", amountMinor: 10000, cashSessionId: f.session.id },
      ],
    });
    expect(enEfectivo.status).toBe(201);
    const registrar = await f.pedir<Venta>(
      `${f.base}/mercado-pago/cobros/${cobro.id}/registrar`,
      {},
    );
    expect(registrar.status).toBe(409);
    expect(registrar.datos.message).toContain("otro medio de pago");
    expect(
      (await f.pedir<{ pendientes: number }>(`${f.base}/mercado-pago`)).datos
        .pendientes,
    ).toBe(1);
    const devuelto = await f.pedir<{ estado: string }>(
      `${f.base}/mercado-pago/cobros/${cobro.id}/devolver`,
      { motivo: "Pagó dos veces" },
    );
    expect(devuelto.datos.estado).toBe("HECHA");
  }, 60000);

  it("al anular hay que decidir, y la devolución pendiente se reintenta sin repetirse", async () => {
    const f = await farmacia();
    const { venta } = await f.vendida();
    const anular = (extra: object) =>
      f.pedir<Venta>(`${f.base}/sales/${venta.id}/cancel`, {
        reason: "Se equivocó",
        ...extra,
      });
    const sinDecidir = await anular({});
    expect(sinDecidir.status).toBe(400);
    expect(sinDecidir.datos.message).toContain("Indicá si devolvés");

    const devueltas = mp.devueltas;
    mp.falla = "SIN_RESPUESTA_DESPUES";
    const anulada = await anular({ devolverMercadoPago: true });
    expect(anulada.status).toBe(201);
    expect(anulada.datos.devolucionMercadoPago?.estado).toBe("PENDIENTE");
    expect(await f.stock()).toBe(10);

    const devoluciones = http.app.get(MercadoPagoDevolucionesService);
    const pendiente = await http.db.mercadoPagoDevolucion.findFirstOrThrow({
      where: { organizationId: f.org.id },
    });
    await http.db.mercadoPagoDevolucion.update({
      where: { id: pendiente.id },
      data: { proximoIntentoAt: new Date(0) },
    });
    await Promise.all([
      devoluciones.procesar(pendiente.id),
      devoluciones.procesar(pendiente.id),
    ]);
    expect(
      (
        await http.db.mercadoPagoDevolucion.findUniqueOrThrow({
          where: { id: pendiente.id },
        })
      ).estado,
    ).toBe("HECHA");
    expect(mp.devueltas).toBe(devueltas + 1);
  }, 60000);

  it("la nota de crédito devuelve una parte y no más de lo cobrado", async () => {
    const f = await farmacia();
    // $200: $80 en efectivo y $120 con Mercado Pago.
    const { venta } = await f.vendida(12000, 2);
    const detalle = await f.pedir<{
      mercadoPagoMinor: string;
      metodoSugerido: string;
      items: { id: string }[];
    }>(`${f.base}/sales/${venta.id}/notas-credito`);
    expect(detalle.datos).toMatchObject({
      mercadoPagoMinor: "12000",
      metodoSugerido: "MERCADO_PAGO",
    });
    const nota = (refundMethod: string) =>
      f.pedir<{
        message?: string;
        mercadoPagoMinor?: string;
        devolucionMercadoPago?: { estado: string };
      }>(`${f.base}/sales/${venta.id}/notas-credito`, {
        requestId: randomUUID(),
        reason: "Vino roto",
        items: [
          {
            saleItemId: detalle.datos.items[0]!.id,
            quantity: 1,
            reponer: true,
          },
        ],
        refundMethod,
      });
    const primera = await nota("MERCADO_PAGO");
    expect(primera.status).toBe(201);
    expect(primera.datos).toMatchObject({
      devolucionMercadoPago: { estado: "HECHA" },
      mercadoPagoMinor: "2000",
    });
    // Quedan $20: la segunda unidad ($100) tiene que ir por otro medio.
    const segunda = await nota("MERCADO_PAGO");
    expect(segunda.status).toBe(400);
    expect(segunda.datos.message).toContain("supera");
    expect((await nota("TRANSFER")).status).toBe(201);
  }, 60000);

  it("un aviso firmado actualiza el cobro y uno sin firma no", async () => {
    const f = await farmacia();
    const { datos: cobro } = await f.cobrar(f.venta());
    await f.pagar(cobro.id);
    const { orderId } = await http.db.mercadoPagoCobro.findUniqueOrThrow({
      where: { id: cobro.id },
    });
    const avisar = (secreto: string) => {
      const firma = createHmac("sha256", secreto)
        .update(`id:${orderId!.toLowerCase()};request-id:req-1;ts:1;`)
        .digest("hex");
      return http.request(
        `/mercado-pago/avisos?data.id=${orderId}&type=order`,
        undefined,
        { type: "order", action: "order.processed", data: { id: orderId } },
        "POST",
        { "x-signature": `ts=1,v1=${firma}`, "x-request-id": "req-1" },
      );
    };
    const estado = async () =>
      (
        await http.db.mercadoPagoCobro.findUniqueOrThrow({
          where: { id: cobro.id },
        })
      ).estado;
    expect((await avisar("otro")).status).toBe(401);
    expect(await estado()).toBe("PENDIENTE");
    expect((await avisar("secreto-de-avisos")).status).toBe(200);
    for (let i = 0; i < 50 && (await estado()) !== "PAGADO"; i += 1)
      await new Promise((listo) => setTimeout(listo, 100));
    expect(await estado()).toBe("PAGADO");
  }, 60000);

  it("vincula con un permiso de un solo uso y nunca muestra los tokens", async () => {
    const f = await farmacia({ conectar: false });
    expect((await f.cobrar(f.venta())).status).toBe(409);
    const { datos } = await f.pedir<{ url: string }>(`${f.deOrg}/conectar`, {});
    const url = new URL(datos.url);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    const state = url.searchParams.get("state")!;
    const vincular = (valor: string) =>
      f.pedir<{ conexion?: { estado: string } }>(`${f.deOrg}/vincular`, {
        code: "TG-codigo",
        state: valor,
      });
    expect((await vincular("x".repeat(43))).status).toBe(400);
    const otra = await farmacia({ conectar: false });
    expect(
      (await otra.pedir(`${otra.deOrg}/vincular`, { code: "TG-codigo", state }))
        .status,
    ).toBe(400);
    const vinculada = await vincular(state);
    expect(vinculada.datos.conexion?.estado).toBe("ACTIVA");
    expect(JSON.stringify(vinculada.datos)).not.toMatch(/acceso-|renovacion-/);
    expect((await vincular(state)).status).toBe(400);
    const guardada = await http.db.mercadoPagoConexion.findUniqueOrThrow({
      where: { organizationId: f.org.id },
    });
    expect(guardada.encryptedAccessToken).not.toContain("acceso-");
  }, 60000);

  it("renueva una sola vez aunque corran dos procesos, y avisa si hay que volver a conectar", async () => {
    const f = await farmacia();
    const conexion = http.app.get(MercadoPagoConexionService);
    await http.db.mercadoPagoConexion.updateMany({
      where: { organizationId: { not: f.org.id } },
      data: { encryptedRefreshToken: null },
    });
    await http.db.mercadoPagoConexion.update({
      where: { organizationId: f.org.id },
      data: { tokenExpiresAt: new Date(Date.now() + 86_400_000) },
    });
    const renovaciones = mp.renovaciones;
    await Promise.all([
      conexion.renovarVencimientos(),
      conexion.renovarVencimientos(),
    ]);
    expect(mp.renovaciones).toBe(renovaciones + 1);

    mp.falla = 401;
    const { status, datos } = await f.cobrar(f.venta());
    expect(status).toBe(409);
    expect(datos.message).toContain("volver a conectar");
    const disponible = await f.pedir<{ visible: boolean; motivo: string }>(
      `${f.base}/mercado-pago`,
    );
    expect(disponible.datos.visible).toBe(true);
    expect(disponible.datos.motivo).toContain("volver a conectar");
  }, 60000);

  it("no deja soltar la cuenta con plata sin resolver", async () => {
    const f = await farmacia();
    const { datos: cobro } = await f.cobrar(f.venta());
    const desconectar = () =>
      f.pedir<{ conexion: null; message?: string }>(
        `${f.deOrg}/desconectar`,
        {},
      );
    expect((await desconectar()).status).toBe(409);
    await f.pedir(`${f.base}/mercado-pago/cobros/${cobro.id}/cancelar`, {});
    const suelta = await desconectar();
    expect(suelta.datos.conexion).toBeNull();
    expect(
      (await f.pedir<{ visible: boolean }>(`${f.base}/mercado-pago`)).datos
        .visible,
    ).toBe(false);
  }, 60000);
});
