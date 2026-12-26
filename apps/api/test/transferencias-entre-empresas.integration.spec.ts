import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import {
  MODULO_SOLO_DE,
  RUBROS,
  type EleccionAlRecibir,
  type EmpresaDestino,
  type EntreEmpresas,
  type ProductoDeDestino,
  type RecepcionEntreEmpresas,
  type ResumenEntreEmpresas,
  type Rubro,
} from "@gestion/contracts";

import { AuditService } from "../src/audit/audit.service";
import type { AlfaBetaService } from "../src/catalog/alfabeta.service";
import { CatalogPriceRefreshService } from "../src/catalog/catalog-price-refresh.service";
import { CatalogService } from "../src/catalog/catalog.service";
import { fechaCivilArgentina } from "../src/finanzas/tesoreria-reglas";
import type { ListasPreciosService } from "../src/catalog/listas-precios.service";
import type { MedicineCatalogService } from "../src/catalog/medicine-catalog.service";
import type {
  MedicineReference,
  MedicineReferenceService,
} from "../src/catalog/medicine-reference.service";
import { InventoryService } from "../src/inventory/inventory.service";
import { PlatformOrganizationsService } from "../src/platform/platform-organizations.service";
import { startHttpApp, type HttpApp } from "./support/http-app";

const CLAVE = "clave-de-prueba-203";
const correo = () => `${randomUUID()}@example.invalid`;
const VENCE = new Date("2028-01-31T00:00:00.000Z");
const COSTO = 80_000;

type Empresa = { id: string; branchId: string; name: string; rubro: Rubro };
type Dueno = { id: string; token: string; empresas: Empresa[] };
type Alta = Parameters<CatalogService["create"]>[2];
type Ingreso = Parameters<InventoryService["receive"]>[1];
type Fallo = {
  code: string;
  message: string;
  details?: { empresa: string; productos: string[] };
};
type Asiento = {
  descripcion: string;
  fecha: string;
  totalMinor: string;
  lineas: { cuenta: string; debeMinor: string; haberMinor: string }[];
};
type EnLista = {
  id: string;
  status: string;
  entreEmpresas: EntreEmpresas | null;
  items: {
    productName: string | null;
    lotNumber: string;
    receivedQuantity: number;
  }[];
};

// SISTEMA-203: mover mercadería entre empresas del mismo dueño, por HTTP y contra
// la base real. Las empresas se crean desde el panel, como en la vida real, y no
// se les configura nada.
describe("transferencias entre empresas del mismo dueño (esquema aislado)", () => {
  let http: HttpApp;
  let admin: string;
  let clave: string;
  let dueno: Dueno;
  let farmacia: Empresa;
  let panalera: Empresa;

  beforeAll(async () => {
    http = await startHttpApp("entre_empresas");
    clave = await hash(CLAVE);
    admin = (
      await http.db.user.create({
        data: { email: correo(), passwordHash: "x" },
      })
    ).id;
    dueno = await crearDueno(["FARMACIA", "PANALERA"]);
    [farmacia, panalera] = dueno.empresas as [Empresa, Empresa];
  }, 180_000);

  afterAll(() => http?.close(), 60_000);

  /** Una persona con una empresa de cada rubro, creadas una por una en el panel. */
  async function crearDueno(rubros: Rubro[]): Promise<Dueno> {
    const email = correo();
    const empresas: Empresa[] = [];
    for (const [i, rubro] of rubros.entries()) {
      const name = `${rubro} ${i + 1} ${randomUUID().slice(0, 4)}`;
      const { id } = await http.app
        .get(PlatformOrganizationsService)
        .create(admin, {
          organizationName: name,
          branchName: "Central",
          ownerEmail: email,
          trialDays: 30,
          rubro,
          // La primera crea la cuenta y las otras se suman a la misma.
          usarCuentaExistente: i > 0,
        });
      const branch = await http.db.branch.findFirstOrThrow({
        where: { organizationId: id },
      });
      empresas.push({ id, branchId: branch.id, name, rubro });
    }
    const { id } = await http.db.user.update({
      where: { email },
      data: { passwordHash: clave, mustChangePassword: false },
    });
    return { id, token: await http.login(email, CLAVE), empresas };
  }

  /** Alguien que entra sólo a esa empresa y sólo con esos permisos. */
  async function empleado(empresa: Empresa, permisos: string[]) {
    const user = await http.db.user.create({
      data: { email: correo(), passwordHash: clave },
    });
    const role = await http.db.role.create({
      data: {
        organizationId: empresa.id,
        code: randomUUID(),
        name: "Prueba",
        permissions: {
          create: (
            await http.db.permission.findMany({
              where: { code: { in: permisos } },
            })
          ).map((p) => ({ permissionId: p.id })),
        },
      },
    });
    await http.db.userOrganization.create({
      data: {
        userId: user.id,
        organizationId: empresa.id,
        roles: { create: { roleId: role.id } },
      },
    });
    await http.db.userBranch.create({
      data: { userId: user.id, branchId: empresa.branchId },
    });
    return http.login(user.email, CLAVE);
  }

  const ruta = (e: Empresa, resto = "") =>
    `/organizations/${e.id}/branches/${e.branchId}/transfers${resto}`;
  async function pedir<T>(token: string, path: string, body?: object) {
    const r = await http.request(path, token, body);
    return { status: r.status, cuerpo: (await r.json()) as T };
  }
  /** Lo que tiene que salir bien; si no, el test muestra el mensaje. */
  async function bien<T>(token: string, path: string, body?: object) {
    const { status, cuerpo } = await pedir<T>(token, path, body);
    if (status >= 300) throw new Error(`${status}: ${JSON.stringify(cuerpo)}`);
    return cuerpo;
  }

  async function cargar(
    empresa: Empresa,
    alta: Partial<Alta> = {},
    ingreso: Partial<Ingreso> | null = {},
    quien = dueno,
  ) {
    const { id: productId } = await http.app
      .get(CatalogService)
      .create(quien.id, empresa.id, {
        name: `Producto ${randomUUID().slice(0, 8)}`,
        priceMinor: 150_000,
        ...alta,
      });
    if (!ingreso) return { productId, lotId: "" };
    await http.app.get(InventoryService).receive(quien.id, {
      organizationId: empresa.id,
      branchId: empresa.branchId,
      productId,
      supplierId: null,
      lotNumber: "L-1",
      quantity: 10,
      unitCostMinor: COSTO,
      expiresAt: VENCE,
      ...ingreso,
    });
    const lote = await http.db.productLot.findFirstOrThrow({
      where: { productId },
    });
    return { productId, lotId: lote.id };
  }

  /** Un medicamento que sigue el PVP; el nombre es único en cada test. */
  const remedio = (nombre: string, pvp = 1_000_000): Partial<Alta> => ({
    name: nombre,
    isMedication: true,
    externalReferenceSource: "official",
    externalReferenceName: nombre.toUpperCase(),
    externalReferencePresentation: "comp. x 30",
    externalReferencePriceMinor: pvp,
    saleUnit: "BOX",
    priceMinor: pvp,
  });

  const preparar = (
    de: Empresa,
    a: Empresa,
    lotId: string,
    quantity = 4,
    token = dueno.token,
  ) =>
    bien<{ id: string }>(token, ruta(de), {
      destinationBranchId: a.branchId,
      items: [{ lotId, quantity }],
      confirmaReceta: true,
    });
  async function enviar(
    de: Empresa,
    a: Empresa,
    lotId: string,
    quantity = 4,
    token = dueno.token,
  ) {
    const { id } = await preparar(de, a, lotId, quantity, token);
    // Sin cuerpo, como la web de siempre.
    await http.request(ruta(de, `/${id}/dispatch`), token, undefined, "POST");
    return id;
  }
  const recepcion = (a: Empresa, id: string, token = dueno.token) =>
    bien<RecepcionEntreEmpresas>(token, ruta(a, `/${id}/recepcion`));
  /** Lo que manda la pantalla sin tocar nada: el reconocido o uno nuevo. */
  const sinTocar = (r: RecepcionEntreEmpresas): EleccionAlRecibir[] =>
    r.productos.map((p) =>
      p.reconocido
        ? {
            productId: p.id,
            entraEn: p.reconocido.producto.id,
            seguirPvp: p.reconocido.producto.pvp.estado === "SE_PUEDE",
          }
        : {
            productId: p.id,
            nuevo: {
              name: p.name,
              categoryId: p.nuevo.categoryId ?? undefined,
            },
          },
    );
  const recibir = (
    a: Empresa,
    id: string,
    productos: EleccionAlRecibir[],
    token = dueno.token,
  ) => pedir<Fallo>(token, ruta(a, `/${id}/receive`), { productos });
  /** Manda y recibe eligiendo un producto que ya existe allá. */
  async function pasarA(
    lotId: string,
    entraEn: string,
    extra: Partial<EleccionAlRecibir> = {},
  ) {
    const id = await enviar(farmacia, panalera, lotId);
    const [producto] = (await recepcion(panalera, id)).productos;
    return recibir(panalera, id, [
      { productId: producto!.id, entraEn, ...extra },
    ]);
  }

  const lotes = (productId: string) =>
    http.db.productLot.findMany({
      where: { productId },
      orderBy: { createdAt: "asc" },
      select: {
        number: true,
        quantity: true,
        unitCostMinor: true,
        expiresAt: true,
      },
    });
  const ficha = async (id: string) => {
    const p = await http.db.product.findUniqueOrThrow({
      where: { id },
      include: {
        prices: { where: { priceList: { name: "Precio general" } } },
      },
    });
    return { ...p, precio: p.prices[0]?.amountMinor ?? null };
  };
  const entroEn = async (transferId: string) =>
    (await http.db.transferItem.findFirstOrThrow({ where: { transferId } }))
      .destinationProductId!;

  /** La corrida de las 9 y las 17, con estos PVP y sin salir a internet. */
  async function actualizarPrecios(pvps: Map<string, number>) {
    const servicio = new CatalogPriceRefreshService(
      http.db,
      {} as MedicineReferenceService,
      new AuditService(http.db),
      {} as AlfaBetaService,
      {
        references: async (): Promise<MedicineReference[]> =>
          [...pvps].map(([name, priceMinor]) => ({
            source: "official",
            name,
            presentation: "comp. x 30",
            laboratory: "Lab",
            activeIngredient: "droga",
            barcode: "",
            troquel: "",
            priceMinor,
            pamiPriceMinor: null,
            updatedAt: null,
            saleType: "",
          })),
      } as unknown as MedicineCatalogService,
      {} as ListasPreciosService,
    );
    Object.assign(servicio, {
      downloadOfficial: async () => ({ status: "SUCCEEDED", rows: 0 }),
      refreshPadron: async () => ({ complete: true }),
      refreshSecundarias: async () => ({
        message: "",
        complete: true,
        cambio: false,
      }),
    });
    await servicio.refreshAll();
  }

  describe("de cualquier rubro a cualquier rubro", () => {
    // Los rubros salen del sistema: si mañana se suma uno, se prueba solo.
    const rubros = RUBROS.map(({ codigo }) => codigo);

    it("el producto con PVP llega vinculado y lo sigue, tenga o no la base prendida", async () => {
      const varios = await crearDueno([...rubros, ...rubros]);
      const envian = varios.empresas.slice(0, rubros.length);
      const reciben = varios.empresas.slice(rubros.length);
      const llegados: { productId: string; remedio: string }[] = [];

      for (const [i, de] of envian.entries()) {
        const nombre = `Remedio ${i}`;
        const { lotId } = await cargar(
          de,
          { ...remedio(nombre), prescriptionRequired: true },
          { quantity: 100 },
          varios,
        );
        // Todas las demás aparecen solas como destino y ninguna está frenada.
        const { empresas } = await bien<{ empresas: EmpresaDestino[] }>(
          varios.token,
          ruta(de, "/destinos"),
        );
        expect(empresas.map((e) => e.id).sort()).toEqual(
          varios.empresas
            .map((e) => e.id)
            .filter((id) => id !== de.id)
            .sort(),
        );
        expect(empresas.filter((e) => e.motivo)).toEqual([]);

        for (const a of reciben) {
          const esFarmacia = MODULO_SOLO_DE.MEDICAMENTOS === a.rubro;
          const pedido = {
            destinationBranchId: a.branchId,
            items: [{ lotId, quantity: 2 }],
          };
          let creada = await pedir<Fallo & { id: string }>(
            varios.token,
            ruta(de),
            pedido,
          );
          // Bajo receta: se avisa sólo si la otra no es una farmacia.
          expect(creada.status).toBe(esFarmacia ? 201 : 409);
          if (!esFarmacia) {
            expect(creada.cuerpo).toMatchObject({
              code: "CONFIRMAR_RECETA",
              details: { empresa: a.name, productos: [nombre] },
            });
            creada = await pedir(varios.token, ruta(de), {
              ...pedido,
              confirmaReceta: true,
            });
            expect(creada.status).toBe(201);
          }
          const { id } = creada.cuerpo;
          await bien(varios.token, ruta(de, `/${id}/dispatch`), {
            comprobante: "R 0001-00000123",
          });
          const llega = await recepcion(a, id, varios.token);
          expect(llega.comprobante).toBe("R 0001-00000123");
          expect(llega.productos[0]).toMatchObject({
            reconocido: null,
            bajoReceta: true,
            nuevo: { siguePvp: true, precioMinor: "1000000", motivo: null },
          });
          const { status } = await recibir(
            a,
            id,
            sinTocar(llega),
            varios.token,
          );
          expect(status).toBe(201);
          llegados.push({
            productId: await entroEn(id),
            remedio: nombre.toUpperCase(),
          });
        }
      }

      expect(llegados).toHaveLength(rubros.length ** 2);
      for (const { productId } of llegados) {
        expect(await ficha(productId)).toMatchObject({
          precio: 1_000_000n,
          isMedication: true,
          prescriptionRequired: true,
          externalReferenceSource: "official",
        });
        expect(await lotes(productId)).toEqual([
          {
            number: "L-1",
            quantity: 2,
            unitCostMinor: BigInt(COSTO),
            expiresAt: VENCE,
          },
        ]);
      }
      // Recibir no le prende nada a la empresa.
      for (const a of reciben)
        expect(
          (
            await http.db.organization.findUniqueOrThrow({
              where: { id: a.id },
            })
          ).modulosApagados,
        ).toEqual([
          ...RUBROS.find(({ codigo }) => codigo === a.rubro)!.apagados,
        ]);

      // A la próxima corrida se mueven todos, cada uno en su empresa.
      const nuevos = new Map(
        envian.map((_, i) => [`REMEDIO ${i}`, 1_100_000 + i * 1000]),
      );
      await actualizarPrecios(nuevos);
      for (const { productId, remedio: cual } of llegados)
        expect((await ficha(productId)).precio).toBe(BigInt(nuevos.get(cual)!));
    }, 180_000);
  });

  describe("a quién se le puede mandar", () => {
    it("sólo a las del mismo dueño: compartir un empleado no alcanza", async () => {
      const { lotId } = await cargar(farmacia);
      const otro = await crearDueno(["PANALERA"]);
      const ajena = otro.empresas[0]!;
      // El dueño de la farmacia trabaja en la otra, pero no es suya.
      const rol = await http.db.role.findFirstOrThrow({
        where: { organizationId: ajena.id, code: "ADMIN" },
      });
      await http.db.userOrganization.create({
        data: {
          userId: dueno.id,
          organizationId: ajena.id,
          roles: { create: { roleId: rol.id } },
        },
      });
      const { empresas } = await bien<{ empresas: EmpresaDestino[] }>(
        dueno.token,
        ruta(farmacia, "/destinos"),
      );
      expect(empresas.map((e) => e.id)).toEqual([panalera.id]);
      const { status, cuerpo } = await pedir<Fallo>(
        dueno.token,
        ruta(farmacia),
        {
          destinationBranchId: ajena.branchId,
          items: [{ lotId, quantity: 1 }],
        },
      );
      expect(status).toBe(400);
      expect(cuerpo.message).toMatch(/mismo dueño/);
    });

    it("con Transferencias apagado o sin el abono no se le manda; lo que estaba en camino se recibe igual", async () => {
      const d = await crearDueno(["FARMACIA", "PANALERA"]);
      const [de, a] = d.empresas as [Empresa, Empresa];
      const { lotId } = await cargar(de, {}, {}, d);
      const enCamino = await enviar(de, a, lotId, 1, d.token);
      const preparada = await preparar(de, a, lotId, 1, d.token);
      const motivo = async () =>
        (
          await bien<{ empresas: EmpresaDestino[] }>(
            d.token,
            ruta(de, "/destinos"),
          )
        ).empresas[0]!.motivo;
      const nueva = () =>
        pedir<Fallo>(d.token, ruta(de), {
          destinationBranchId: a.branchId,
          items: [{ lotId, quantity: 1 }],
        });

      await http.db.organizationSubscription.update({
        where: { organizationId: a.id },
        data: {
          exempt: false,
          paidThrough: null,
          trialEndsAt: new Date("2026-01-31"),
        },
      });
      expect(await motivo()).toBe("No tiene el abono al día.");
      expect((await nueva()).status).toBe(400);
      await http.db.organizationSubscription.update({
        where: { organizationId: a.id },
        data: { exempt: true },
      });

      await http.db.organization.update({
        where: { id: a.id },
        data: { modulosApagados: { push: "TRANSFERENCIAS" } },
      });
      expect(await motivo()).toBe("Tiene apagado el módulo Transferencias.");
      expect((await nueva()).status).toBe(400);
      // La que ya estaba preparada tampoco sale.
      const salida = await pedir<Fallo>(
        d.token,
        ruta(de, `/${preparada.id}/dispatch`),
        {},
      );
      expect(salida.status).toBe(400);
      expect(salida.cuerpo.message).toMatch(/no puede recibir ahora/);
      const llega = await recepcion(a, enCamino, d.token);
      expect(
        (await recibir(a, enCamino, sinTocar(llega), d.token)).status,
      ).toBe(201);
    }, 60_000);

    it("quien envía no necesita entrar a la otra empresa, pero sí para recibir", async () => {
      const { lotId } = await cargar(farmacia);
      const token = await empleado(farmacia, ["INVENTORY_MANAGE"]);
      const { empresas } = await bien<{ empresas: EmpresaDestino[] }>(
        token,
        ruta(farmacia, "/destinos"),
      );
      expect(empresas).toEqual([
        {
          id: panalera.id,
          name: panalera.name,
          llevaMedicamentos: false,
          mismoCuit: null,
          motivo: null,
          sucursales: [{ id: panalera.branchId, name: "Central" }],
        },
      ]);
      const id = await enviar(farmacia, panalera, lotId, 1, token);
      expect(
        (await pedir(token, ruta(panalera, `/${id}/recepcion`))).status,
      ).toBe(403);
      expect((await recibir(panalera, id, [], token)).status).toBe(403);
      const sinInventario = await empleado(farmacia, ["CATALOG_READ"]);
      expect(
        (await pedir(sinInventario, ruta(farmacia, "/destinos"))).status,
      ).toBe(403);
    });
  });

  describe("qué pasa con el precio y el PVP", () => {
    it("uno que ya existe empieza a seguir el PVP sólo si se elige", async () => {
      const { lotId } = await cargar(farmacia, remedio("Actron", 900_000));
      const conPvp = await cargar(panalera, { name: "Actron de acá" }, null);
      const sinPvp = await cargar(panalera, { name: "Actron otro" }, null);

      const id = await enviar(farmacia, panalera, lotId);
      const { productos } = await bien<{ productos: ProductoDeDestino[] }>(
        dueno.token,
        ruta(
          panalera,
          `/${id}/recepcion/buscar?productId=${(await recepcion(panalera, id)).productos[0]!.id}&texto=actron%20aca`,
        ),
      );
      expect(productos).toMatchObject([
        {
          id: conPvp.productId,
          precioMinor: "150000",
          pvp: { estado: "SE_PUEDE", precioMinor: "900000", motivo: null },
        },
      ]);
      const [producto] = (await recepcion(panalera, id)).productos;
      expect(
        (
          await recibir(panalera, id, [
            {
              productId: producto!.id,
              entraEn: conPvp.productId,
              seguirPvp: true,
            },
          ])
        ).status,
      ).toBe(201);
      expect(await ficha(conPvp.productId)).toMatchObject({
        name: "Actron de acá",
        precio: 900_000n,
        isMedication: true,
        externalReferenceName: "ACTRON",
      });

      expect((await pasarA(lotId, sinPvp.productId)).status).toBe(201);
      expect(await ficha(sinPvp.productId)).toMatchObject({
        precio: 150_000n,
        externalReferenceName: null,
      });
    });

    it("si ya lo sigue o el precio es a mano, sólo entra el stock", async () => {
      const { lotId } = await cargar(farmacia, remedio("Sertal", 700_000));
      const loSigue = await cargar(panalera, remedio("Sertal", 650_000), null);
      const id = await enviar(farmacia, panalera, lotId);
      const llega = await recepcion(panalera, id);
      // Lo reconoce por el PVP: es el mismo medicamento y se vende igual.
      expect(llega.productos[0]!.reconocido).toMatchObject({
        como: "PVP",
        producto: { id: loSigue.productId, pvp: { estado: "YA_LO_SIGUE" } },
      });
      expect((await recibir(panalera, id, sinTocar(llega))).status).toBe(201);
      expect((await ficha(loSigue.productId)).precio).toBe(650_000n);

      const aMano = await cargar(
        panalera,
        { name: "Sertal a mano", priceManual: true },
        null,
      );
      expect(
        (await pasarA(lotId, aMano.productId, { seguirPvp: true })).status,
      ).toBe(201);
      expect(await ficha(aMano.productId)).toMatchObject({
        precio: 150_000n,
        priceManual: true,
        externalReferenceName: null,
      });
      expect((await lotes(aMano.productId))[0]!.quantity).toBe(4);
    });

    it("un fraccionado llega con su división y su recargo", async () => {
      const { lotId } = await cargar(farmacia, {
        ...remedio("Tafirol", 1_000_000),
        saleUnit: "BLISTER",
        priceDivisor: 2,
        priceMarkupBps: 1000,
      });
      const id = await enviar(farmacia, panalera, lotId);
      const llega = await recepcion(panalera, id);
      expect(llega.productos[0]!.nuevo).toMatchObject({
        siguePvp: true,
        precioMinor: "550000",
      });
      await recibir(panalera, id, sinTocar(llega));
      const nuevo = await entroEn(id);
      expect(await ficha(nuevo)).toMatchObject({
        precio: 550_000n,
        saleUnit: "BLISTER",
        priceDivisor: 2,
        priceMarkupBps: 1000,
      });
      await actualizarPrecios(new Map([["TAFIROL", 1_200_000]]));
      expect((await ficha(nuevo)).precio).toBe(660_000n);
    });

    it("sin PVP: uno nuevo entra con el precio que se elija y uno que ya existe no cambia", async () => {
      const { lotId } = await cargar(farmacia, {
        name: "Óleo calcáreo",
        priceMinor: 420_000,
      });
      const id = await enviar(farmacia, panalera, lotId);
      const llega = await recepcion(panalera, id);
      expect(llega.productos[0]!.nuevo).toMatchObject({
        siguePvp: false,
        precioMinor: "420000",
      });
      const [elegido] = sinTocar(llega);
      await recibir(panalera, id, [
        { ...elegido!, nuevo: { name: "Óleo calcáreo", priceMinor: 460_000 } },
      ]);
      const nuevo = await entroEn(id);
      expect(await ficha(nuevo)).toMatchObject({
        precio: 460_000n,
        externalReferenceName: null,
      });
      // La segunda vez ya sabe a cuál entra y no le toca el precio.
      const otra = await enviar(farmacia, panalera, lotId, 2);
      const segunda = await recepcion(panalera, otra);
      expect(segunda.productos[0]!.reconocido).toMatchObject({
        como: "ANTES",
        producto: { id: nuevo, pvp: { estado: "SIN_PVP" } },
      });
      await recibir(panalera, otra, sinTocar(segunda));
      expect((await ficha(nuevo)).precio).toBe(460_000n);
      expect(await lotes(nuevo)).toMatchObject([{ quantity: 6 }]);
    });
  });

  describe("a qué producto entra", () => {
    it("va y vuelve al mismo producto y al mismo lote", async () => {
      const { productId, lotId } = await cargar(farmacia);
      const ida = await enviar(farmacia, panalera, lotId, 6);
      await recibir(panalera, ida, sinTocar(await recepcion(panalera, ida)));
      const alla = await entroEn(ida);
      const [lote] = await http.db.productLot.findMany({
        where: { productId: alla },
      });
      const vuelta = await enviar(panalera, farmacia, lote!.id, 5);
      const llega = await recepcion(farmacia, vuelta);
      expect(llega.productos[0]!.reconocido).toMatchObject({
        como: "ANTES",
        producto: { id: productId },
      });
      await recibir(farmacia, vuelta, sinTocar(llega));
      expect(await lotes(productId)).toMatchObject([
        { number: "L-1", quantity: 9 },
      ]);
      expect(await lotes(alla)).toMatchObject([{ quantity: 1 }]);
    });

    it("lo reconoce por el código de barras, aunque esté escrito con ceros", async () => {
      const { lotId } = await cargar(farmacia, { barcode: "7790001000019" });
      const alla = await cargar(
        panalera,
        { name: "Se llama distinto", barcode: "07790001000019" },
        null,
      );
      const id = await enviar(farmacia, panalera, lotId);
      const [producto] = (await recepcion(panalera, id)).productos;
      expect(producto).toMatchObject({
        reconocido: { como: "CODIGO", producto: { id: alla.productId } },
        nuevo: { motivo: "«Se llama distinto» ya tiene ese código de barras." },
      });
      // Crear otro con el mismo código se frena y no entra nada.
      const { status, cuerpo } = await recibir(panalera, id, [
        { productId: producto!.id, nuevo: { name: "Repetido" } },
      ]);
      expect(status).toBe(409);
      expect(cuerpo.message).toMatch(/ya tiene ese código/);
    });

    it("por el nombre sólo sugiere: decide la persona", async () => {
      const { lotId } = await cargar(farmacia, {
        name: "Pampers Confort Sec XG x 48",
      });
      const parecido = await cargar(
        panalera,
        { name: "Pañal Pampers Confort Sec XG 48 u" },
        null,
      );
      await cargar(panalera, { name: "Huggies Triple Protección XG" }, null);
      // Tiene los mismos pedazos, pero ninguna palabra entera.
      await cargar(panalera, { name: "Pampersito confortable seco" }, null);
      const id = await enviar(farmacia, panalera, lotId);
      const [producto] = (await recepcion(panalera, id)).productos;
      expect(producto!.reconocido).toBeNull();
      expect(producto!.parecidos.map((p) => p.id)).toEqual([
        parecido.productId,
      ]);
    });

    it("no deja elegir un producto de otra empresa ni uno archivado", async () => {
      const { lotId, productId } = await cargar(farmacia);
      expect((await pasarA(lotId, productId)).status).toBe(404);
      const archivado = await cargar(panalera, {}, null);
      await http.db.productBranchState.create({
        data: {
          organizationId: panalera.id,
          branchId: panalera.branchId,
          productId: archivado.productId,
          status: "ARCHIVED",
        },
      });
      const { status, cuerpo } = await pasarA(lotId, archivado.productId);
      expect(status).toBe(400);
      expect(cuerpo.message).toMatch(/archivado/);
    });
  });

  describe("varios productos en una misma transferencia", () => {
    const mandarVarios = (items: { lotId: string; quantity: number }[]) =>
      bien<{ id: string }>(dueno.token, ruta(farmacia), {
        destinationBranchId: panalera.branchId,
        items,
      });
    const despachar = (id: string) =>
      pedir<Fallo>(dueno.token, ruta(farmacia, `/${id}/dispatch`), {});

    it("salen y entran todos juntos, también un producto repartido en dos lotes", async () => {
      const partido = await cargar(farmacia);
      await http.app.get(InventoryService).receive(dueno.id, {
        organizationId: farmacia.id,
        branchId: farmacia.branchId,
        productId: partido.productId,
        supplierId: null,
        lotNumber: "L-2",
        quantity: 5,
        unitCostMinor: COSTO,
        expiresAt: VENCE,
      });
      const segundo = await http.db.productLot.findFirstOrThrow({
        where: { productId: partido.productId, number: "L-2" },
      });
      const otro = await cargar(farmacia);
      const { id } = await mandarVarios([
        { lotId: otro.lotId, quantity: 3 },
        { lotId: partido.lotId, quantity: 10 },
        { lotId: segundo.id, quantity: 2 },
      ]);
      expect((await despachar(id)).status).toBe(201);
      const r = await recepcion(panalera, id);
      // El que va en dos lotes se elige una sola vez.
      expect(r.productos.map((p) => p.id).sort()).toEqual(
        [partido.productId, otro.productId].sort(),
      );
      expect((await recibir(panalera, id, sinTocar(r))).status).toBe(201);
      const entraron = await http.db.transferItem.findMany({
        where: { transferId: id },
      });
      const stockAlla = async (productId: string) =>
        (
          await lotes(
            entraron.find((i) => i.productId === productId)!
              .destinationProductId!,
          )
        )
          .map(({ number, quantity }) => `${number}: ${quantity}`)
          .sort();
      expect(await stockAlla(partido.productId)).toEqual(["L-1: 10", "L-2: 2"]);
      expect(await stockAlla(otro.productId)).toEqual(["L-1: 3"]);
    });

    it("si de uno no alcanza dice de cuál, y no sale ninguno", async () => {
      const alcanza = await cargar(farmacia);
      const falta = await cargar(farmacia, { name: "Jarabe que falta" });
      const items = [
        { lotId: alcanza.lotId, quantity: 4 },
        { lotId: falta.lotId, quantity: 8 },
      ];
      const { id } = await mandarVarios(items);
      // Entre que se preparó y se despacha, se vendió.
      await http.db.productLot.update({
        where: { id: falta.lotId },
        data: { quantity: 6 },
      });
      const mensaje =
        "No hay stock suficiente de Jarabe que falta, lote L-1: hay 6 y la transferencia lleva 8.";
      const despacho = await despachar(id);
      expect(despacho.status).toBe(400);
      expect(despacho.cuerpo.message).toBe(mensaje);
      const [quedo] = await lotes(alcanza.productId);
      expect(quedo!.quantity).toBe(10);
      const alPreparar = await pedir<Fallo>(dueno.token, ruta(farmacia), {
        destinationBranchId: panalera.branchId,
        items,
      });
      expect(alPreparar.cuerpo.message).toBe(mensaje);
    });
  });

  describe("lotes, costos y stock", () => {
    it("el mismo lote con otro vencimiento frena todo", async () => {
      const { lotId } = await cargar(farmacia);
      const alla = await cargar(
        panalera,
        {},
        { quantity: 3, expiresAt: new Date("2027-06-30T00:00:00.000Z") },
      );
      const { status, cuerpo } = await pasarA(lotId, alla.productId);
      expect(status).toBe(409);
      expect(cuerpo.message).toMatch(/otro vencimiento/);
      expect(await lotes(alla.productId)).toMatchObject([{ quantity: 3 }]);
    });

    it("si allá lleva lote y no lo trae, lo pide", async () => {
      const { lotId } = await cargar(farmacia, {
        isMedication: false,
        sinLote: true,
        sinVencimiento: true,
      });
      const alla = await cargar(panalera, {}, null);
      const id = await enviar(farmacia, panalera, lotId);
      const [producto] = (await recepcion(panalera, id)).productos;
      expect(producto!.lotes).toMatchObject([
        { numero: null, vence: null, unidades: 4, costoMinor: String(COSTO) },
      ]);
      const eleccion = { productId: producto!.id, entraEn: alla.productId };
      const falta = await recibir(panalera, id, [eleccion]);
      expect(falta.status).toBe(400);
      expect(falta.cuerpo.message).toMatch(/Cargá el lote/);
      const { status } = await recibir(panalera, id, [
        {
          ...eleccion,
          lotes: [
            {
              itemId: producto!.lotes[0]!.itemId,
              numero: "P-77",
              vence: "2027-05-31",
            },
          ],
        },
      ]);
      expect(status).toBe(201);
      expect(await lotes(alla.productId)).toEqual([
        {
          number: "P-77",
          quantity: 4,
          unitCostMinor: BigInt(COSTO),
          expiresAt: new Date("2027-05-31T00:00:00.000Z"),
        },
      ]);
    });

    it("el costo con que entra es el último costo de allá y avisa si subió", async () => {
      const { lotId } = await cargar(farmacia);
      const alla = await cargar(
        panalera,
        {},
        { lotNumber: "VIEJO", unitCostMinor: 50_000 },
      );
      expect((await pasarA(lotId, alla.productId)).status).toBe(201);
      const costos = await bien<{
        products: { productId: string; unitCostMinor: string }[];
      }>(
        dueno.token,
        `/organizations/${panalera.id}/branches/${panalera.branchId}/inventory/costs`,
      );
      expect(
        costos.products.find((p) => p.productId === alla.productId),
      ).toMatchObject({ unitCostMinor: String(COSTO) });
      expect(
        await http.db.precioParaRevisar.findMany({
          where: { productId: alla.productId },
          select: { anteriorMinor: true, nuevoMinor: true },
        }),
      ).toEqual([{ anteriorMinor: 50_000n, nuevoMinor: BigInt(COSTO) }]);
    });

    it("dos personas reciben a la vez y entra una sola vez", async () => {
      const { lotId } = await cargar(farmacia);
      const id = await enviar(farmacia, panalera, lotId);
      const productos = sinTocar(await recepcion(panalera, id));
      const respuestas = await Promise.all([
        recibir(panalera, id, productos),
        recibir(panalera, id, productos),
      ]);
      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 404]);
      expect(await lotes(await entroEn(id))).toMatchObject([{ quantity: 4 }]);
      expect(
        await http.db.product.count({
          where: {
            organizationId: panalera.id,
            name: productos[0]!.nuevo!.name,
          },
        }),
      ).toBe(1);
    });

    it("la web de antes no la recibe a ciegas", async () => {
      const { lotId } = await cargar(farmacia);
      const id = await enviar(farmacia, panalera, lotId);
      const r = await http.request(
        ruta(panalera, `/${id}/receive`),
        dueno.token,
        undefined,
        "POST",
      );
      expect(r.status).toBe(400);
      expect(((await r.json()) as Fallo).message).toMatch(
        /actualizá la página/,
      );
    });

    it("sin conexión no se prepara ni se avanza entre empresas", async () => {
      const { lotId } = await cargar(farmacia);
      const sinConexion = (
        e: Empresa,
        tipo: "PREPARAR" | "RECIBIR",
        cuerpo: object,
      ) =>
        pedir<Fallo>(dueno.token, ruta(e, "/offline"), {
          tipo,
          clientOperationId: randomUUID(),
          occurredAt: new Date().toISOString(),
          deviceId: randomUUID(),
          cuerpo,
        });
      const preparar = await sinConexion(farmacia, "PREPARAR", {
        destinationBranchId: panalera.branchId,
        items: [{ lotId, quantity: 1 }],
      });
      expect(preparar.status).toBe(400);
      expect(preparar.cuerpo.message).toMatch(/hace falta internet/);
      const id = await enviar(farmacia, panalera, lotId);
      const llega = await sinConexion(panalera, "RECIBIR", { transferId: id });
      expect(llega.status).toBe(400);
      expect(llega.cuerpo.message).toMatch(/hace falta internet/);
    });
  });

  describe("cancelar", () => {
    const cancelar = (e: Empresa, id: string, motivo?: string) =>
      pedir<Fallo>(dueno.token, ruta(e, `/${id}/cancel`), { motivo });

    it("una en camino devuelve el stock al mismo lote, con su proveedor y una sola vez", async () => {
      const proveedor = await http.db.supplier.create({
        data: { organizationId: farmacia.id, name: "Droguería del Sud" },
      });
      const { lotId, productId } = await cargar(
        farmacia,
        {},
        { supplierId: proveedor.id },
      );
      const id = await enviar(farmacia, panalera, lotId);
      expect(await lotes(productId)).toMatchObject([{ quantity: 6 }]);
      const sinMotivo = await cancelar(farmacia, id);
      expect(sinMotivo.status).toBe(400);
      expect((await cancelar(farmacia, id, "Se mandó mal")).status).toBe(201);
      expect((await cancelar(farmacia, id, "Se mandó mal")).status).toBe(201);
      expect(await lotes(productId)).toMatchObject([{ quantity: 10 }]);
      expect(
        await http.db.inventoryMovement.findMany({
          where: { lotId, type: "TRANSFER_IN" },
          select: { quantity: true, supplierId: true, unitCostMinor: true },
        }),
      ).toEqual([
        { quantity: 4, supplierId: proveedor.id, unitCostMinor: null },
      ]);
      // Queda en la auditoría de las dos.
      const auditoria = await http.db.auditLog.findMany({
        where: { entityId: id, action: "CANCELLED" },
        select: { organizationId: true },
      });
      expect(auditoria.map((a) => a.organizationId).sort()).toEqual(
        [farmacia.id, panalera.id].sort(),
      );
      const recibida = await recibir(panalera, id, []);
      expect(recibida.status).toBe(404);
    });

    it("una preparada no mueve stock y una recibida ya no se cancela", async () => {
      const { lotId, productId } = await cargar(farmacia);
      const { id } = await preparar(farmacia, panalera, lotId);
      expect((await cancelar(farmacia, id)).status).toBe(201);
      expect(await lotes(productId)).toMatchObject([{ quantity: 10 }]);
      expect(
        (
          await http.request(
            ruta(farmacia, `/${id}/dispatch`),
            dueno.token,
            undefined,
            "POST",
          )
        ).status,
      ).toBe(404);

      const otra = await enviar(farmacia, panalera, lotId);
      // La que recibe no la puede cancelar.
      expect((await cancelar(panalera, otra, "No la quiero")).status).toBe(404);
      await recibir(panalera, otra, sinTocar(await recepcion(panalera, otra)));
      const tarde = await cancelar(farmacia, otra, "Se mandó mal");
      expect(tarde.status).toBe(409);
      expect(tarde.cuerpo.message).toMatch(/Ya la recibieron/);
      expect(await lotes(productId)).toMatchObject([{ quantity: 6 }]);
    });
  });

  describe("lo que ve cada una", () => {
    it("la lista dice de dónde viene y a dónde va, y la otra la ve recién al salir", async () => {
      const { lotId } = await cargar(farmacia, {
        name: "Chupete de la farmacia",
      });
      const lista = async (e: Empresa, id: string) =>
        (await bien<EnLista[]>(dueno.token, ruta(e))).find((t) => t.id === id);
      const porRecibir = async () =>
        (
          await bien<{ cantidad: number }>(
            dueno.token,
            ruta(panalera, "/por-recibir"),
          )
        ).cantidad;
      const antes = await porRecibir();
      const { id } = await preparar(farmacia, panalera, lotId);
      expect(await lista(panalera, id)).toBeUndefined();
      expect(await porRecibir()).toBe(antes);
      await bien(dueno.token, ruta(farmacia, `/${id}/dispatch`), {});
      expect(await porRecibir()).toBe(antes + 1);
      const puntas = {
        origen: { empresaId: farmacia.id, empresa: farmacia.name },
        destino: { empresaId: panalera.id, empresa: panalera.name },
        mismoCuit: null,
      };
      for (const e of [farmacia, panalera])
        expect(await lista(e, id)).toMatchObject({
          status: "IN_TRANSIT",
          entreEmpresas: puntas,
          // El lote le dice a quien despacha de dónde sacarla.
          items: [{ productName: "Chupete de la farmacia", lotNumber: "L-1" }],
        });
      const [elegido] = sinTocar(await recepcion(panalera, id));
      await recibir(panalera, id, [
        { ...elegido!, nuevo: { name: "Chupete de la pañalera" } },
      ]);
      expect(await porRecibir()).toBe(antes);
      // Cada una con el nombre que tiene en su catálogo.
      expect((await lista(farmacia, id))!.items).toMatchObject([
        { productName: "Chupete de la farmacia", receivedQuantity: 4 },
      ]);
      expect((await lista(panalera, id))!.items).toMatchObject([
        { productName: "Chupete de la pañalera", receivedQuantity: 4 },
      ]);
    });

    it("dice si comparten el CUIT", async () => {
      const cuit = (e: Empresa, numero: string) =>
        http.db.organization.update({
          where: { id: e.id },
          data: { fiscalProfile: { cuit: numero } },
        });
      const compara = async () =>
        (
          await bien<{ empresas: EmpresaDestino[] }>(
            dueno.token,
            ruta(farmacia, "/destinos"),
          )
        ).empresas[0]!.mismoCuit;
      await cuit(farmacia, "20111111112");
      expect(await compara()).toBeNull();
      await cuit(panalera, "27222222223");
      expect(await compara()).toBe(false);
      await cuit(panalera, "20111111112");
      expect(await compara()).toBe(true);
      await cuit(farmacia, "");
      await cuit(panalera, "");
    });

    it("el resumen suma al costo lo mandado, lo recibido y lo que sigue en camino", async () => {
      const d = await crearDueno(["FARMACIA", "PANALERA"]);
      const [de, a] = d.empresas as [Empresa, Empresa];
      const { lotId } = await cargar(de, {}, {}, d);
      const recibida = await enviar(de, a, lotId, 3, d.token);
      await recibir(
        a,
        recibida,
        sinTocar(await recepcion(a, recibida, d.token)),
        d.token,
      );
      await enviar(de, a, lotId, 2, d.token);
      // Que el costo del lote cambie después no cambia lo que ya salió.
      await http.db.productLot.update({
        where: { id: lotId },
        data: { unitCostMinor: 999_999n },
      });
      const resumen = (e: Empresa) =>
        bien<ResumenEntreEmpresas>(d.token, ruta(e, "/entre-empresas"));
      expect(await resumen(de)).toEqual({
        parcial: false,
        empresas: [
          {
            id: a.id,
            name: a.name,
            enviadoMinor: String(3 * COSTO),
            recibidoMinor: "0",
            enCaminoMinor: String(2 * COSTO),
          },
        ],
      });
      expect(await resumen(a)).toEqual({
        parcial: false,
        empresas: [
          {
            id: de.id,
            name: de.name,
            enviadoMinor: "0",
            recibidoMinor: String(3 * COSTO),
            enCaminoMinor: "0",
          },
        ],
      });
    }, 60_000);

    it("cada permiso habilita lo suyo al recibir", async () => {
      const { lotId } = await cargar(farmacia, remedio("Novalgina", 300_000));
      const alla = await cargar(panalera, { name: "Novalgina suelta" }, null);
      const token = await empleado(panalera, ["INVENTORY_MANAGE"]);
      const id = await enviar(farmacia, panalera, lotId);
      const llega = await recepcion(panalera, id, token);
      expect(llega).toMatchObject({
        puedeCrear: false,
        puedeCambiarPrecios: false,
        productos: [{ lotes: [{ costoMinor: null }] }],
      });
      const productId = llega.productos[0]!.id;
      const intento = (eleccion: Partial<EleccionAlRecibir>) =>
        recibir(panalera, id, [{ productId, ...eleccion }], token);
      expect((await intento({ nuevo: { name: "Nueva" } })).status).toBe(403);
      expect(
        (await intento({ entraEn: alla.productId, seguirPvp: true })).status,
      ).toBe(403);
      expect(
        (await pedir(token, ruta(panalera, "/entre-empresas"))).status,
      ).toBe(403);
      // Sin permiso de precios se recibe igual, sin cambiar el precio.
      expect((await intento({ entraEn: alla.productId })).status).toBe(201);
      expect((await ficha(alla.productId)).precio).toBe(150_000n);
    });
  });

  it("la contabilidad de las dos lo anota al costo, y el pago la deja en cero", async () => {
    const d = await crearDueno(["FARMACIA", "PANALERA"]);
    const [de, a] = d.empresas as [Empresa, Empresa];
    const { lotId } = await cargar(de, {}, {}, d);
    const { id } = await preparar(de, a, lotId, 3, d.token);
    await bien(d.token, ruta(de, `/${id}/dispatch`), {
      comprobante: "R 0001-00000123",
    });
    await recibir(a, id, sinTocar(await recepcion(a, id, d.token)), d.token);
    // Lo que no se recibió no se anota: una sigue en camino y otra volvió.
    await enviar(de, a, lotId, 2, d.token);
    const cancelada = await enviar(de, a, lotId, 1, d.token);
    await bien(d.token, ruta(de, `/${cancelada}/cancel`), { motivo: "Volvió" });

    const hoy = fechaCivilArgentina(new Date());
    const finanzas = (e: Empresa, resto: string) =>
      `/organizations/${e.id}/finanzas/${resto}`;
    const generar = async (e: Empresa) =>
      (
        await bien<{ generados: number }>(
          d.token,
          finanzas(e, "contabilidad/generar"),
          { periodo: hoy.slice(0, 7) },
        )
      ).generados;
    const asientos = async (e: Empresa) =>
      (
        await bien<{ asientos: Asiento[] }>(
          d.token,
          finanzas(e, "contabilidad/asientos?origenes=TRANSFERENCIA_EMPRESAS"),
        )
      ).asientos;
    const total = String(3 * COSTO);
    const mercaderias = "Mercaderías";
    const creditos = "Créditos con otras empresas del dueño";
    const deudas = "Deudas con otras empresas del dueño";
    const casos = [
      {
        e: de,
        dice: `enviada a ${a.name}`,
        debe: creditos,
        haber: mercaderias,
        // Si la otra le paga, entra plata; la que recibió la saca.
        cuenta: creditos,
        pago: "INGRESO",
      },
      {
        e: a,
        dice: `recibida de ${de.name}`,
        debe: mercaderias,
        haber: deudas,
        cuenta: deudas,
        pago: "EGRESO",
      },
    ];
    for (const { e, dice, debe, haber, cuenta, pago } of casos) {
      expect(await generar(e)).toBe(1);
      expect(await generar(e)).toBe(0);
      expect(await asientos(e)).toMatchObject([
        {
          descripcion: `Mercadería ${dice} · R 0001-00000123`,
          fecha: hoy,
          totalMinor: total,
          lineas: [
            { cuenta: debe, debeMinor: total, haberMinor: "0" },
            { cuenta: haber, debeMinor: "0", haberMinor: total },
          ],
        },
      ]);

      const plan = await bien<{ id: string; nombre: string }[]>(
        d.token,
        finanzas(e, "contabilidad/plan"),
      );
      const cuentaContableId = plan.find((c) => c.nombre === cuenta)!.id;
      const mayor = async () =>
        (
          await bien<{ lineas: { saldoMinor: string }[] }>(
            d.token,
            finanzas(
              e,
              `contabilidad/plan/${cuentaContableId}/mayor?desde=${hoy}&hasta=${hoy}`,
            ),
          )
        ).lineas.map((linea) => linea.saldoMinor);
      expect(await mayor()).toEqual([total]);
      const banco = await bien<{ id: string }>(
        d.token,
        finanzas(e, "tesoreria/cuentas"),
        { tipo: "BANCO", nombre: "Banco de la prueba" },
      );
      await bien(d.token, finanzas(e, "tesoreria/operaciones"), {
        requestId: randomUUID(),
        tipo: pago,
        cuentaId: banco.id,
        importeMinor: total,
        descripcion: "Pago de mercadería entre empresas",
        cuentaContableId,
      });
      expect(await generar(e)).toBe(1);
      expect(await mayor()).toEqual([total, "0"]);
    }
  }, 60_000);

  it("dentro de la misma empresa todo sigue igual, y ahora también se cancela", async () => {
    const norte = await http.db.branch.create({
      data: { organizationId: farmacia.id, name: "Norte", code: "NOR" },
    });
    await http.db.userBranch.create({
      data: { userId: dueno.id, branchId: norte.id },
    });
    const aNorte: Empresa = { ...farmacia, branchId: norte.id };
    const { lotId, productId } = await cargar(farmacia);
    const id = await enviar(farmacia, aNorte, lotId);
    const { status } = await pedir(
      dueno.token,
      ruta(aNorte, `/${id}/receive`),
      {},
    );
    expect(status).toBe(201);
    const [fila] = (await bien<EnLista[]>(dueno.token, ruta(aNorte))).filter(
      (t) => t.id === id,
    );
    expect(fila).toMatchObject({
      status: "RECEIVED",
      entreEmpresas: null,
      items: [{ receivedQuantity: 4 }],
    });
    const stock = async () =>
      (
        await http.db.productLot.findMany({
          where: { productId },
          orderBy: { quantity: "asc" },
          select: { branchId: true, quantity: true },
        })
      ).map((l) => [l.branchId, l.quantity]);
    expect(await stock()).toEqual([
      [norte.id, 4],
      [farmacia.branchId, 6],
    ]);
    const otra = await enviar(farmacia, aNorte, lotId, 5);
    await bien(dueno.token, ruta(farmacia, `/${otra}/cancel`), {
      motivo: "Era para otra sucursal",
    });
    expect(await stock()).toEqual([
      [norte.id, 4],
      [farmacia.branchId, 6],
    ]);
  });
});
