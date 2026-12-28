import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import type { ReportInventory, Rubro } from "@gestion/contracts";
import { REPORT_TABS } from "@gestion/contracts";
import readXlsxFile from "read-excel-file/node";

import { CatalogService } from "../src/catalog/catalog.service";
import { fechaCivilArgentina } from "../src/finanzas/tesoreria-reglas";
import { InventoryService } from "../src/inventory/inventory.service";
import { PlatformOrganizationsService } from "../src/platform/platform-organizations.service";
import { startHttpApp, type HttpApp } from "./support/http-app";

const CLAVE = "clave-de-prueba-217";
const correo = () => `${randomUUID()}@example.invalid`;
const COSTO = 80_000;
const hoy = fechaCivilArgentina(new Date());

type Asiento = {
  descripcion: string;
  totalMinor: string;
  lineas: { cuenta: string; debeMinor: string; haberMinor: string }[];
};

// SISTEMA-217: bajas de stock en Contabilidad y en Reportes, el Excel de cada
// pestaña y los mensajes del catálogo para quien atiende los pedidos.
describe("ajustes de stock, exportar reportes y mensajes (esquema aislado)", () => {
  let http: HttpApp;
  let clave: string;
  let admin: string;

  beforeAll(async () => {
    http = await startHttpApp("ajustes_exportar");
    clave = await hash(CLAVE);
    admin = (
      await http.db.user.create({
        data: { email: correo(), passwordHash: "x" },
      })
    ).id;
  }, 180_000);
  afterAll(() => http?.close(), 60_000);

  async function empresa(rubro: Rubro) {
    const email = correo();
    const { id } = await http.app
      .get(PlatformOrganizationsService)
      .create(admin, {
        organizationName: `${rubro} ${randomUUID().slice(0, 4)}`,
        branchName: "Central",
        ownerEmail: email,
        trialDays: 30,
        rubro,
        usarCuentaExistente: false,
      });
    const branch = await http.db.branch.findFirstOrThrow({
      where: { organizationId: id },
    });
    const dueno = await http.db.user.update({
      where: { email },
      data: { passwordHash: clave, mustChangePassword: false },
    });
    return {
      id,
      branchId: branch.id,
      dueno: dueno.id,
      token: await http.login(email, CLAVE),
    };
  }
  type Empresa = Awaited<ReturnType<typeof empresa>>;

  async function empleado(e: Empresa, permisos: string[]) {
    const existentes = await http.db.permission.findMany({
      where: { code: { in: permisos } },
    });
    expect(existentes).toHaveLength(permisos.length);
    const user = await http.db.user.create({
      data: { email: correo(), passwordHash: clave },
    });
    const role = await http.db.role.create({
      data: {
        organizationId: e.id,
        code: randomUUID(),
        name: "Prueba",
        permissions: {
          create: existentes.map((p) => ({ permissionId: p.id })),
        },
      },
    });
    await http.db.userOrganization.create({
      data: {
        userId: user.id,
        organizationId: e.id,
        roles: { create: { roleId: role.id } },
      },
    });
    await http.db.userBranch.create({
      data: { userId: user.id, branchId: e.branchId },
    });
    return http.login(user.email, CLAVE);
  }

  async function bien<T>(token: string, path: string, body?: object) {
    const r = await http.request(path, token, body);
    const cuerpo = (await r.json()) as T;
    if (r.status >= 300)
      throw new Error(`${r.status}: ${JSON.stringify(cuerpo)}`);
    return cuerpo;
  }

  async function conStock(e: Empresa, name: string, unitCostMinor = COSTO) {
    const { id: productId } = await http.app
      .get(CatalogService)
      .create(e.dueno, e.id, { name, priceMinor: 150_000 });
    await http.app.get(InventoryService).receive(e.dueno, {
      organizationId: e.id,
      branchId: e.branchId,
      productId,
      supplierId: null,
      lotNumber: "L-1",
      quantity: 10,
      unitCostMinor,
      expiresAt: new Date("2028-01-31T00:00:00.000Z"),
    });
    const lote = await http.db.productLot.findFirstOrThrow({
      where: { productId },
    });
    /** Como la pantalla: siempre dice de qué proveedor es, o ninguno. */
    return (quantity: number, extra: object = {}) =>
      http
        .request(
          `/organizations/${e.id}/branches/${e.branchId}/inventory/adjustments`,
          e.token,
          {
            requestId: randomUUID(),
            lotId: lote.id,
            quantity,
            reason: "Rotura",
            supplierId: null,
            ...extra,
          },
        )
        .then((r) => expect(r.status).toBeLessThan(300));
  }

  it("una baja va a Contabilidad y a Reportes por lo mismo, una sola vez", async () => {
    const e = await empresa("FARMACIA");
    const ajustar = await conStock(e, "Jarabe");
    await ajustar(-3);
    // Se había contado mal: una vuelve.
    await ajustar(1);
    // Con costo es mercadería que entra: no es una corrección.
    await ajustar(5, { unitCostMinor: COSTO });
    // Sin costo cargado no se inventa.
    await (
      await conStock(e, "Muestra gratis", 0)
    )(-2);

    const finanzas = (resto: string) =>
      `/organizations/${e.id}/finanzas/${resto}`;
    const generar = () =>
      bien<{ generados: number; desbalanceados: number }>(
        e.token,
        finanzas("contabilidad/generar"),
        { periodo: hoy.slice(0, 7) },
      );
    expect(await generar()).toMatchObject({ generados: 2, desbalanceados: 0 });
    expect(await generar()).toMatchObject({ generados: 0 });
    const { asientos } = await bien<{ asientos: Asiento[] }>(
      e.token,
      finanzas("contabilidad/asientos?origenes=AJUSTE_STOCK"),
    );
    const mermas = "Mermas y diferencias de stock";
    const linea = (cuenta: string, debe: number, haber: number) => ({
      cuenta,
      debeMinor: String(debe),
      haberMinor: String(haber),
    });
    const de = (texto: string) =>
      asientos.find((a) => a.descripcion.startsWith(texto));
    expect(asientos).toHaveLength(2);
    expect(de("Baja")).toMatchObject({
      descripcion: "Baja de stock: 3 un. de Jarabe",
      lineas: [linea(mermas, 3 * COSTO, 0), linea("Mercaderías", 0, 3 * COSTO)],
    });
    expect(de("Suma")).toMatchObject({
      descripcion: "Suma de stock: 1 un. de Jarabe",
      lineas: [linea("Mercaderías", COSTO, 0), linea(mermas, 0, COSTO)],
    });

    // Lo cargado desde la pantalla también se ve en Reportes.
    const { tables } = await bien<ReportInventory>(
      e.token,
      `/organizations/${e.id}/reports/inventory?from=${hoy}&to=${hoy}`,
    );
    expect(tables.losses?.adjustments).toMatchObject({
      outUnits: 5,
      outValueMinor: String(3 * COSTO),
      inUnits: 6,
    });
  });

  it("el Excel de cada pestaña pide el permiso y no muestra costos de más", async () => {
    const e = await empresa("PANALERA");
    await (
      await conStock(e, "=Pañal")
    )(-2);
    const ruta = (pestana: string) =>
      `/organizations/${e.id}/reports/exportar/${pestana}?from=${hoy}&to=${hoy}`;
    const hojas = async (token: string, pestana: string) => {
      const r = await http.request(ruta(pestana), token);
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toContain("spreadsheetml.sheet");
      return readXlsxFile(Buffer.from(await r.arrayBuffer()));
    };
    for (const pestana of REPORT_TABS) {
      const [datos] = await hojas(e.token, pestana);
      expect(datos!.sheet).toBe("Datos");
      expect(datos!.data[3]).toEqual(
        expect.arrayContaining(["Sucursales", "Central"]),
      );
    }
    const mermas = (libro: Awaited<ReturnType<typeof hojas>>) =>
      libro.find(({ sheet }) => sheet === "Mermas y ajustes")!.data;
    expect(mermas(await hojas(e.token, "inventory"))).toEqual([
      ["Producto", "Salieron", "Entraron", "Valor que salió"],
      ["=Pañal", 2, 0, (2 * COSTO) / 100],
    ]);

    const sinCostos = await empleado(e, ["REPORT_READ", "REPORT_EXPORT"]);
    expect(mermas(await hojas(sinCostos, "inventory"))[0]).toEqual([
      "Producto",
      "Salieron",
      "Entraron",
    ]);
    const estado = async (token: string, pestana: string) =>
      (await http.request(ruta(pestana), token)).status;
    expect(await estado(sinCostos, "profitability")).toBe(403);
    expect(await estado(await empleado(e, ["REPORT_READ"]), "sales")).toBe(403);
    expect(await estado((await empresa("COMERCIO")).token, "sales")).toBe(403);
    expect(await estado(e.token, "otra-cosa")).toBe(400);
  });

  it("quien atiende los pedidos lee los mensajes, pero no le enseña al asistente", async () => {
    const e = await empresa("FARMACIA");
    await http.db.organization.update({
      where: { id: e.id },
      data: { catalogEnabled: true },
    });
    const estado = async (token: string, resto = "", body?: object) =>
      (
        await http.request(
          `/organizations/${e.id}/mensajes${resto}`,
          token,
          body,
        )
      ).status;
    const vende = await empleado(e, ["SALE_READ", "SALE_MANAGE"]);
    expect(await estado(vende)).toBe(200);
    expect(await estado(vende, "/sin-leer")).toBe(200);
    expect(await estado(vende, "/asistente")).toBe(403);
    expect(await estado(e.token, "/asistente")).toBe(200);
    // Mirar ventas no alcanza.
    expect(await estado(await empleado(e, ["SALE_READ"]))).toBe(403);
  });
});
