import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { GraduacionDeOjo, ParteDeCobro } from "@gestion/contracts";

import { AccountsService } from "../src/accounts/accounts.service";
import { AuditService } from "../src/audit/audit.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { sumarDias } from "../src/mascotas/reglas";
import { AvisosDeOpticaService } from "../src/optica/avisos.service";
import type { NuevoTrabajoDto } from "../src/optica/optica.dto";
import { RecetasService } from "../src/optica/recetas.service";
import { TrabajosService } from "../src/optica/trabajos.service";
import { fechaArgentina } from "../src/parties/ficha-cliente";
import { PartiesService } from "../src/parties/parties.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { ReportFarmaciaData } from "../src/reports/report-farmacia-data";
import { NotasCreditoService } from "../src/sales/notas-credito.service";
import { SalesService } from "../src/sales/sales.service";

const HOY = fechaArgentina(new Date());
const dentroDe = (dias: number) => sumarDias(HOY, dias);

const VACIO: GraduacionDeOjo = {
  esfera: null,
  cilindro: null,
  eje: null,
  adicion: null,
  prisma: null,
  base: null,
  distancia: null,
  altura: null,
  curvaBase: null,
  diametro: null,
};
const MOSTRADOR = ["PARTY_READ", "PARTY_MANAGE", "SALE_MANAGE", "SALE_READ"];

// SISTEMA-206: recetas, trabajos y su cobro en Ventas contra la base real.
describe("óptica (esquema aislado)", () => {
  let db: PrismaService,
    recetas: RecetasService,
    trabajos: TrabajosService,
    avisos: AvisosDeOpticaService,
    ventas: SalesService,
    cuentas: AccountsService,
    notas: NotasCreditoService,
    clientes: PartiesService;
  const schema = `optica_${randomUUID().replaceAll("-", "")}`;

  beforeAll(async () => {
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
    recetas = new RecetasService(db);
    trabajos = new TrabajosService(db);
    avisos = new AvisosDeOpticaService(db);
    const audit = new AuditService(db);
    cuentas = new AccountsService(db, audit);
    ventas = new SalesService(
      db,
      audit,
      undefined,
      undefined,
      undefined,
      cuentas,
    );
    // Ventas sin factura: lo de ARCA no se usa.
    const sinArca = {} as never;
    notas = new NotasCreditoService(
      db,
      audit,
      ventas,
      cuentas,
      sinArca,
      sinArca,
      sinArca,
    );
    clientes = new PartiesService(db);
  }, 100_000);

  afterAll(async () => {
    if (db && /^optica_[a-f0-9]{32}$/.test(schema))
      await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await db?.$disconnect();
  });

  async function usuario(
    org: string,
    sucursales: string[],
    permisos: string[],
  ) {
    const user = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "x" },
    });
    // Los permisos base los crea el seed, no las migraciones.
    for (const code of permisos)
      await db.permission.upsert({
        where: { code },
        update: {},
        create: { code, description: code },
      });
    const role = await db.role.create({
      data: {
        organizationId: org,
        name: randomUUID(),
        code: randomUUID(),
        permissions: {
          create: (
            await db.permission.findMany({ where: { code: { in: permisos } } })
          ).map((p) => ({ permissionId: p.id })),
        },
      },
    });
    await db.userOrganization.create({
      data: {
        userId: user.id,
        organizationId: org,
        displayName: "Mostrador",
        roles: { create: { roleId: role.id } },
      },
    });
    for (const branchId of sucursales)
      await db.userBranch.create({ data: { userId: user.id, branchId } });
    return user.id;
  }

  async function optica() {
    const { id: org } = await db.organization.create({
      data: { name: "Óptica Sur", rubro: "OPTICA" },
    });
    const sucursal = async (code: string) =>
      (
        await db.branch.create({
          data: { organizationId: org, name: code, code },
        })
      ).id;
    const branch = await sucursal("CENTRO");
    const otra = await sucursal("NORTE");
    const cliente = async (name: string) =>
      (
        await db.customer.create({
          data: { organizationId: org, name, billingPhone: "3764123456" },
        })
      ).id;
    const lista = await db.priceList.create({
      data: { organizationId: org, name: "Precio general" },
    });
    const armazon = await db.product.create({
      data: {
        organizationId: org,
        name: "Armazón Vulk",
        saleUnit: "UNIT",
        prices: { create: { priceListId: lista.id, amountMinor: 5_000_000n } },
      },
    });
    const lote = await db.productLot.create({
      data: {
        organizationId: org,
        branchId: branch,
        productId: armazon.id,
        number: "Sin lote",
        quantity: 5,
        unitCostMinor: 1_000_000n,
      },
    });
    return {
      org,
      branch,
      otra,
      yo: await usuario(org, [branch, otra], MOSTRADOR),
      ana: await cliente("Pérez, Ana"),
      osde: await cliente("OSDE"),
      armazon: armazon.id,
      stock: async () =>
        (await db.productLot.findUniqueOrThrow({ where: { id: lote.id } }))
          .quantity,
    };
  }
  type Optica = Awaited<ReturnType<typeof optica>>;

  const recetar = async (
    o: Optica,
    datos: Partial<Parameters<RecetasService["crear"]>[2]> = {},
  ) =>
    (
      await recetas.crear(o.yo, o.org, {
        id: randomUUID(),
        customerId: o.ana,
        fecha: dentroDe(-3),
        uso: "LEJOS",
        medico: "Dra. Ruiz",
        graduacion: {
          od: { ...VACIO, esfera: -225, cilindro: -75, eje: 90 },
          oi: { ...VACIO, esfera: -200 },
          distanciaTotal: 620,
          colorDeContacto: null,
        },
        ...datos,
      })
    ).id;

  const datosDe = (
    o: Optica,
    datos: Partial<NuevoTrabajoDto> = {},
  ): NuevoTrabajoDto => ({
    id: randomUUID(),
    branchId: o.branch,
    tipo: "ANTEOJOS",
    customerId: o.ana,
    tratamientos: [],
    coberturaMinor: "0",
    renglones: [
      {
        tipo: "ARMAZON",
        productId: o.armazon,
        descripcion: "Armazón Vulk",
        cantidad: 1,
        precioMinor: "5000000",
      },
      {
        tipo: "CRISTALES",
        descripcion: "Cristales orgánicos",
        cantidad: 1,
        precioMinor: "3000000",
      },
    ],
    ...datos,
  });
  const encargar = (
    o: Optica,
    datos: Partial<NuevoTrabajoDto> = {},
    quien = o.yo,
  ) => trabajos.crear(quien, o.org, datosDe(o, datos));

  /** Como lo arma la pantalla de Ventas con lo que devuelve la API. */
  async function cobrar(
    o: Optica,
    trabajoIds: string[],
    {
      parte = "CLIENTE" as ParteDeCobro,
      senia = 0,
      quien = o.yo,
      operacion = randomUUID() as string,
    } = {},
  ) {
    const cobro = await trabajos.cobro(quien, o.org, {
      branchId: o.branch,
      parte,
      trabajos: trabajoIds,
    });
    const total = Number(cobro.totalMinor);
    return ventas.complete(quien, o.org, o.branch, {
      clientOperationId: operacion,
      customerId: cobro.clienteId,
      optica: { parte, trabajoIds },
      items: cobro.renglones.map((r) =>
        r.productId
          ? {
              productId: r.productId,
              quantity: r.cantidad,
              expectedUnitPriceMinor: "5000000",
              requestedUnitPriceMinor: Number(r.precioMinor),
            }
          : {
              description: r.descripcion,
              unitPriceMinor: Number(r.precioMinor),
              quantity: r.cantidad,
            },
      ),
      payments: [
        ...(senia ? [{ method: "CASH" as const, amountMinor: senia }] : []),
        ...(total > senia
          ? [{ method: "ACCOUNT" as const, amountMinor: total - senia }]
          : []),
      ],
    });
  }

  it("guarda la receta una sola vez, la corrige y la anula con motivo", async () => {
    const o = await optica();
    const id = randomUUID();
    await recetar(o, { id });
    expect(await recetar(o, { id })).toBe(id);
    const [leida] = (await recetas.lista(o.yo, o.org, { buscar: "perez ruiz" }))
      .items;
    expect(leida).toMatchObject({
      id,
      medico: "Dra. Ruiz",
      graduacion: { od: { esfera: -225, eje: 90 }, distanciaTotal: 620 },
    });
    const { graduacion, fecha, uso } = leida!;
    const cambio = {
      fecha,
      uso,
      graduacion,
      medico: "Dr. Sosa",
      expectedUpdatedAt: leida!.updatedAt,
    };
    await recetas.cambiar(o.yo, o.org, id, cambio);
    await expect(recetas.cambiar(o.yo, o.org, id, cambio)).rejects.toThrow(
      "Otra persona lo cambió",
    );
    await recetas.anular(o.yo, o.org, id, "Mal copiada");
    expect(
      (await recetas.lista(o.yo, o.org, {})).items[0]?.anulada?.motivo,
    ).toBe("Mal copiada");
    await expect(recetar(o, { fecha: dentroDe(1) })).rejects.toThrow(
      "posterior a hoy",
    );
  }, 60_000);

  it("numera por sucursal, sin repetir aunque se carguen a la vez", async () => {
    const o = await optica();
    const nuevos = await Promise.all(
      Array.from({ length: 6 }, () => encargar(o)),
    );
    expect(nuevos.map((t) => t.numero).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect((await encargar(o, { branchId: o.otra })).numero).toBe(1);
    const mismo = randomUUID();
    const primero = await encargar(o, { id: mismo });
    expect(await encargar(o, { id: mismo })).toEqual(primero);
  }, 60_000);

  it("con seña, el resto queda a cuenta sin habilitarle crédito y el stock baja una vez", async () => {
    const o = await optica();
    const { id } = await encargar(o, { recetaId: await recetar(o) });
    expect(await o.stock()).toBe(5);
    const operacion = randomUUID();
    const venta = await cobrar(o, [id], { senia: 2_000_000, operacion });
    expect(await o.stock()).toBe(4);
    expect(await trabajos.ficha(o.yo, o.org, id)).toMatchObject({
      cobrado: true,
      quedoACuenta: true,
      cobro: {
        saleId: venta.id,
        totalMinor: "8000000",
        aCuentaMinor: "6000000",
      },
      saldoDelClienteMinor: "6000000",
    });
    // Repetir el mismo envío devuelve la misma venta; otro intento, no.
    await expect(cobrar(o, [id])).rejects.toThrow("ya se cobró");
    expect(await o.stock()).toBe(4);
    // Lo que debe también está en el informe, aunque no tenga cuenta habilitada.
    expect(await new ReportFarmaciaData(db).credito(o.org)).toMatchObject([
      { id: o.ana, balance: 6_000_000n },
    ]);
    // Fuera de un trabajo, ese cliente sigue sin poder comprar a cuenta.
    const conFiado = await usuario(
      o.org,
      [o.branch],
      [...MOSTRADOR, "SALE_ACCOUNT"],
    );
    await expect(
      ventas.complete(conFiado, o.org, o.branch, {
        customerId: o.ana,
        items: [{ productId: o.armazon, quantity: 1 }],
        payments: [{ method: "ACCOUNT", amountMinor: 5_000_000 }],
      }),
    ).rejects.toThrow("cuenta corriente habilitada");
  }, 60_000);

  it("un reintento de la misma venta devuelve la que ya quedó", async () => {
    const o = await optica();
    const { id } = await encargar(o);
    const envio = {
      clientOperationId: randomUUID(),
      customerId: o.ana,
      optica: { parte: "CLIENTE" as const, trabajoIds: [id] },
      items: [
        {
          productId: o.armazon,
          quantity: 1,
          expectedUnitPriceMinor: "5000000",
        },
        {
          description: "Cristales orgánicos (trabajo N° 1)",
          unitPriceMinor: 3_000_000,
          quantity: 1,
        },
      ],
      payments: [{ method: "CASH" as const, amountMinor: 8_000_000 }],
    };
    const primera = await ventas.complete(o.yo, o.org, o.branch, envio);
    const segunda = await ventas.complete(o.yo, o.org, o.branch, envio);
    expect(segunda.id).toBe(primera.id);
    expect(await o.stock()).toBe(4);
  }, 60_000);

  it("dos cajas a la vez cobran el trabajo una sola vez", async () => {
    const o = await optica();
    const { id } = await encargar(o);
    const intentos = await Promise.allSettled([
      cobrar(o, [id], { senia: 8_000_000 }),
      cobrar(o, [id], { senia: 8_000_000 }),
    ]);
    expect(intentos.filter((i) => i.status === "fulfilled")).toHaveLength(1);
    expect(await o.stock()).toBe(4);
  }, 60_000);

  it("no deja cobrar otra cosa en lugar de lo que se cargó", async () => {
    const o = await optica();
    const { id } = await encargar(o);
    const vender = (customerId: string, precio: number) =>
      ventas.complete(o.yo, o.org, o.branch, {
        customerId,
        optica: { parte: "CLIENTE", trabajoIds: [id] },
        items: [
          {
            productId: o.armazon,
            quantity: 1,
            expectedUnitPriceMinor: "5000000",
          },
          {
            description: "Cristales orgánicos (trabajo N° 1)",
            unitPriceMinor: precio,
            quantity: 1,
          },
        ],
        payments: [{ method: "CASH", amountMinor: 5_000_000 + precio }],
      });
    await expect(vender(o.ana, 100)).rejects.toThrow("no coincide");
    await expect(vender(o.osde, 3_000_000)).rejects.toThrow("se le cobra a");
    expect(await o.stock()).toBe(5);
  }, 60_000);

  it("al anular la venta el trabajo vuelve a quedar sin cobrar", async () => {
    const o = await optica();
    const { id } = await encargar(o);
    const venta = await cobrar(o, [id], { senia: 1_000_000 });
    const duenio = await usuario(
      o.org,
      [o.branch],
      [...MOSTRADOR, "SALE_CANCEL"],
    );
    await ventas.cancel(duenio, o.org, o.branch, venta.id, "Se arrepintió");
    expect(await trabajos.ficha(o.yo, o.org, id)).toMatchObject({
      cobrado: false,
      cobro: null,
      saldoDelClienteMinor: "0",
    });
    expect(await o.stock()).toBe(5);
    await cobrar(o, [id], { senia: 8_000_000 });
    expect(await o.stock()).toBe(4);
  }, 60_000);

  it("el resto de una seña se cobra al retirar, sin repartirlo antes a mano", async () => {
    const o = await optica();
    const { id } = await encargar(o);
    await cobrar(o, [id], { senia: 2_000_000 });
    const mostrador = await usuario(
      o.org,
      [o.branch],
      [...MOSTRADOR, "ACCOUNT_READ", "ACCOUNT_COLLECT"],
    );
    const detalle = await cuentas.items(mostrador, o.org, o.ana);
    expect(detalle.mixedSales).toEqual([]);
    const debe = detalle.items.filter((i) => i.pendingMinor !== "0");
    expect(
      debe.reduce((suma, { pendingMinor }) => suma + Number(pendingMinor), 0),
    ).toBe(6_000_000);
    await cuentas.pay(
      mostrador,
      o.org,
      o.branch,
      o.ana,
      6_000_000,
      "TRANSFER",
      undefined,
      undefined,
      randomUUID(),
      debe.map(({ saleItemId, pendingMinor }) => ({
        saleItemId,
        amountMinor: Number(pendingMinor),
      })),
    );
    expect((await trabajos.ficha(o.yo, o.org, id)).saldoDelClienteMinor).toBe(
      "0",
    );
  }, 60_000);

  it("con la nota de crédito por todo vuelve a quedar sin cobrar; por una parte, no", async () => {
    const o = await optica();
    const { id } = await encargar(o);
    const venta = await cobrar(o, [id], { senia: 2_000_000 });
    const duenio = await usuario(
      o.org,
      [o.branch],
      [...MOSTRADOR, "SALE_RETURN", "ACCOUNT_READ"],
    );
    const vendido = await db.saleItem.findMany({ where: { saleId: venta.id } });
    const devolver = async (deStock: boolean) =>
      notas.crear(duenio, o.org, o.branch, venta.id, {
        requestId: randomUUID(),
        reason: "Se arrepintió",
        refundMethod: "TRANSFER",
        items: vendido
          .filter((i) => Boolean(i.productId) === deStock)
          .map((i) => ({
            saleItemId: i.id,
            quantity: i.quantity,
            reponer: deStock,
          })),
      });
    await devolver(true);
    expect((await trabajos.ficha(o.yo, o.org, id)).cobrado).toBe(true);
    await devolver(false);
    expect(await trabajos.ficha(o.yo, o.org, id)).toMatchObject({
      cobrado: false,
      saldoDelClienteMinor: "0",
    });
    expect(await o.stock()).toBe(5);
    await cobrar(o, [id], { senia: 8_000_000 });
  }, 60_000);

  it("no se elimina a quien tiene un trabajo sin entregar o sin cobrar", async () => {
    const o = await optica();
    const eliminar = (cliente: string) =>
      clientes.setCustomerActive(o.yo, o.org, cliente, false);
    const { id } = await encargar(o, {
      obraSocialId: o.osde,
      coberturaMinor: "1000000",
    });
    await expect(eliminar(o.ana)).rejects.toThrow("N° 1");
    await expect(eliminar(o.osde)).rejects.toThrow("N° 1");
    await trabajos.anular(o.yo, o.org, id, "Se arrepintió");
    await eliminar(o.ana);
    await eliminar(o.osde);
    // Si igual quedó eliminado, se dice antes de llegar a Ventas.
    const otra = await optica();
    const suyo = await encargar(otra);
    await db.customer.update({
      where: { id: otra.ana },
      data: { active: false },
    });
    await expect(cobrar(otra, [suyo.id])).rejects.toThrow("Restauralo");
  }, 60_000);

  it("acepta el precio que muestra Ventas: con la lista de respaldo y redondeado", async () => {
    const o = await optica();
    const lista = (name: string, fallbackPriceListId?: string) =>
      db.priceList.create({
        data: { organizationId: o.org, name, fallbackPriceListId },
      });
    const respaldo = await lista("Convenio");
    await db.productPrice.create({
      data: {
        productId: o.armazon,
        priceListId: respaldo.id,
        amountMinor: 4_512_300n,
      },
    });
    const suya = await lista("Empleados", respaldo.id);
    await db.customer.update({
      where: { id: o.ana },
      data: { priceListId: suya.id },
    });
    const aPrecio = (precioMinor: string) =>
      encargar(o, {
        renglones: [
          {
            tipo: "ARMAZON",
            productId: o.armazon,
            descripcion: "Armazón Vulk",
            cantidad: 1,
            precioMinor,
          },
        ],
      });
    await aPrecio("4512300");
    await db.reglaRedondeo.create({
      data: {
        organizationId: o.org,
        alcance: "TODO",
        nombre: "A mil",
        todasLasListas: true,
        redondea: true,
        conPvp: "TODOS",
        tramos: [
          { hasta: null, paso: 100_000, terminacion: 0, modo: "CERCANO" },
        ],
      } as never,
    });
    await aPrecio("4500000");
    await expect(aPrecio("4400000")).rejects.toThrow("descuentos");
  }, 60_000);

  it("la obra social paga su parte en otra venta, de varios trabajos juntos", async () => {
    const o = await optica();
    const cubierto = { obraSocialId: o.osde, afiliado: "123" };
    const parcial = await encargar(o, {
      ...cubierto,
      coberturaMinor: "1000000",
    });
    // La cubre entera: el cliente no paga nada y el armazón sale con la de OSDE.
    const entero = await encargar(o, {
      ...cubierto,
      coberturaMinor: "8000000",
    });
    await cobrar(o, [parcial.id], { senia: 7_000_000 });
    expect(await o.stock()).toBe(4);
    await expect(cobrar(o, [entero.id])).rejects.toThrow("cubre todo");
    const antes = await avisos.coberturas(o.yo, o.org, o.branch);
    expect(antes.obrasSociales).toMatchObject([
      { name: "OSDE", totalMinor: "9000000", trabajos: [{}, {}] },
    ]);
    await cobrar(o, [parcial.id, entero.id], { parte: "OBRA_SOCIAL" });
    expect(await o.stock()).toBe(3);
    expect(
      (await avisos.coberturas(o.yo, o.org, o.branch)).obrasSociales,
    ).toEqual([]);
    expect(
      await db.customerAccountMovement.findMany({
        where: { organizationId: o.org },
        select: { customerId: true, amountMinor: true },
      }),
    ).toEqual([{ customerId: o.osde, amountMinor: 9_000_000n }]);
  }, 60_000);

  it("ya cobrado no cambia de precio; lo demás sí, y el costo lo ve quien puede", async () => {
    const o = await optica();
    const conCostos = await usuario(
      o.org,
      [o.branch],
      [...MOSTRADOR, "COST_READ"],
    );
    const datos = datosDe(o, { costoMinor: "900000" });
    const { id } = await trabajos.crear(conCostos, o.org, datos);
    await cobrar(o, [id], { senia: 8_000_000 });
    const { updatedAt, costoMinor, veCostos } = await trabajos.ficha(
      o.yo,
      o.org,
      id,
    );
    expect([costoMinor, veCostos]).toEqual([null, false]);
    const { id: _, branchId: __, costoMinor: ___, ...resto } = datos;
    const cambio = { ...resto, expectedUpdatedAt: updatedAt };
    await expect(
      trabajos.cambiar(o.yo, o.org, id, {
        ...cambio,
        renglones: [{ ...datos.renglones[1]!, precioMinor: "1" }],
      }),
    ).rejects.toThrow("Ya se cobró");
    await trabajos.cambiar(o.yo, o.org, id, { ...cambio, notas: "Apurado" });
    // Lo cambió quien no ve costos: el costo sigue.
    expect(await trabajos.ficha(conCostos, o.org, id)).toMatchObject({
      notas: "Apurado",
      costoMinor: "900000",
    });
  }, 60_000);

  it("bajarle el precio a un armazón pide el permiso de descuentos", async () => {
    const o = await optica();
    const barato = {
      renglones: [
        {
          tipo: "ARMAZON" as const,
          productId: o.armazon,
          descripcion: "Armazón Vulk",
          cantidad: 1,
          precioMinor: "4000000",
        },
      ],
    };
    await expect(encargar(o, barato)).rejects.toThrow("hacer descuentos");
    const duenio = await usuario(
      o.org,
      [o.branch],
      [...MOSTRADOR, "SALE_DISCOUNT"],
    );
    const { id } = await encargar(o, barato, duenio);
    // Autorizado al cargarlo, lo cobra cualquiera al precio que quedó.
    const venta = await cobrar(o, [id], { senia: 4_000_000 });
    expect(venta.totalMinor).toBe("4000000");
  }, 60_000);

  it("avisa lo listo, lo atrasado, las recetas viejas y los lentes por reponer", async () => {
    const o = await optica();
    const cuenta = async () =>
      (await avisos.lista(o.yo, o.org, { branchId: o.branch })).cuenta;
    const vieja = await recetar(o, {
      fecha: dentroDe(-400),
      renovarEl: dentroDe(-35),
    });
    const { id } = await encargar(o, {
      prometidoPara: dentroDe(-1),
      reponerEl: dentroDe(5),
      tipo: "CONTACTO",
    });
    expect(await cuenta()).toEqual({
      RETIRAR: 0,
      ATRASADOS: 1,
      RENOVAR: 1,
      REPONER: 1,
    });
    const pasar = async (estado: "EN_LABORATORIO" | "LISTO" | "ENTREGADO") =>
      trabajos.pasarA(o.yo, o.org, id, {
        estado,
        expectedUpdatedAt: (await trabajos.ficha(o.yo, o.org, id)).updatedAt,
      });
    await pasar("LISTO");
    expect(await cuenta()).toMatchObject({ RETIRAR: 1, ATRASADOS: 0 });
    await avisos.marcar(o.yo, o.org, "RETIRAR", id, "AVISADO");
    const [renglon] = (await avisos.lista(o.yo, o.org, { branchId: o.branch }))
      .items;
    expect(renglon?.avisadoEn).not.toBeNull();
    expect(renglon?.mensaje).toContain("lentes de contacto ya están listos");
    // Una receta nueva de lentes de contacto no reemplaza a la de anteojos.
    await recetar(o, { uso: "CONTACTO" });
    expect(await cuenta()).toMatchObject({ RENOVAR: 1 });
    await recetar(o);
    expect(await cuenta()).toMatchObject({ RENOVAR: 0 });
    await avisos.marcar(o.yo, o.org, "RENOVAR", vieja, "DESCARTADO");
    // Llevó otros lentes: los anteriores ya no se reponen.
    await encargar(o, { tipo: "CONTACTO" });
    expect(await cuenta()).toMatchObject({ REPONER: 0 });
  }, 60_000);

  it("el libro lleva cada trabajo con receta, también los anulados, y firma el técnico", async () => {
    const o = await optica();
    const recetaId = await recetar(o);
    await encargar(o, { recetaId });
    await encargar(o);
    const { id } = await encargar(o, { recetaId });
    await trabajos.anular(o.yo, o.org, id, "Se arrepintió");
    const consulta = { branchId: o.branch, desde: HOY, hasta: HOY };
    const ajustes = {
      branchId: o.branch,
      tecnicoNombre: "Laura Díaz",
      tecnicoMatricula: "OT 55",
    };
    await expect(avisos.guardarAjustes(o.yo, o.org, ajustes)).rejects.toThrow(
      "No tenés permiso",
    );
    const duenio = await usuario(o.org, [o.branch], ["ORGANIZATION_MANAGE"]);
    await avisos.guardarAjustes(duenio, o.org, ajustes);
    expect(await avisos.libro(o.yo, o.org, consulta)).toMatchObject({
      tecnico: { tecnicoNombre: "Laura Díaz" },
      asientos: [
        { numero: 1, paciente: "Pérez, Ana", medico: "Dra. Ruiz" },
        { numero: 3, anulado: true },
      ],
    });
    // Con el trabajo entregado, la receta queda como figura en el libro.
    const { id: otro } = await encargar(o, { recetaId });
    const { updatedAt } = await trabajos.ficha(o.yo, o.org, otro);
    await trabajos.pasarA(o.yo, o.org, otro, {
      estado: "ENTREGADO",
      expectedUpdatedAt: updatedAt,
    });
    const leida = (await recetas.lista(o.yo, o.org, {})).items[0]!;
    await expect(
      recetas.cambiar(o.yo, o.org, recetaId, {
        fecha: leida.fecha,
        uso: leida.uso,
        graduacion: leida.graduacion,
        expectedUpdatedAt: leida.updatedAt,
      }),
    ).rejects.toThrow("ya se entregó");
    await expect(
      recetas.anular(o.yo, o.org, recetaId, "Error"),
    ).rejects.toThrow("La usa el trabajo");
  }, 60_000);

  it("nadie ve ni usa lo de otra empresa, otra sucursal u otro cliente", async () => {
    const o = await optica();
    const ajena = await optica();
    const recetaId = await recetar(o);
    const { id } = await encargar(o);
    await expect(trabajos.ficha(ajena.yo, o.org, id)).rejects.toThrow();
    await expect(trabajos.ficha(ajena.yo, ajena.org, id)).rejects.toThrow(
      "no está",
    );
    await expect(encargar(ajena, { recetaId })).rejects.toThrow(
      "no es de este cliente",
    );
    await expect(encargar(o, { customerId: o.osde, recetaId })).rejects.toThrow(
      "no es de este cliente",
    );
    await expect(encargar(o, { customerId: ajena.ana })).rejects.toThrow(
      "Cliente no disponible",
    );
    const deNorte = await usuario(o.org, [o.otra], MOSTRADOR);
    await expect(trabajos.ficha(deNorte, o.org, id)).rejects.toThrow(
      "esa sucursal",
    );
    const sinPermiso = await usuario(o.org, [o.branch], ["SALE_READ"]);
    await expect(recetas.lista(sinPermiso, o.org, {})).rejects.toThrow(
      "No tenés permiso para ver",
    );
    const soloVe = await usuario(o.org, [o.branch], ["PARTY_READ"]);
    await expect(encargar(o, {}, soloVe)).rejects.toThrow(
      "No tenés permiso para cambiar",
    );
  }, 60_000);
});
