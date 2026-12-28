import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { startHttpApp, type HttpApp } from "./support/http-app";

/**
 * Dos cajas cobrando en el mismo instante (SISTEMA-216). La base rechaza una de
 * las dos por seguridad; antes la cajera recibía «Otra operación modificó estos
 * datos» y ahora el servidor la repite solo.
 */
describe("ventas simultáneas por HTTP (esquema aislado)", () => {
  const password = "clave-de-ventas-simultaneas-1234";
  let http: HttpApp;

  beforeAll(async () => {
    http = await startHttpApp("ventas_simultaneas");
  }, 100000);

  afterAll(async () => {
    await http?.close();
  });

  async function local(unidades: number) {
    const { db } = http;
    const org = await db.organization.create({ data: { name: "Dos cajas" } });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Centro", code: "C" },
    });
    const email = `${randomUUID()}@example.invalid`;
    const user = await db.user.create({
      data: { email, passwordHash: await hash(password) },
    });
    const permisos = await Promise.all(
      ["SALE_MANAGE", "SALE_READ", "CATALOG_READ", "CASH_READ"].map((code) =>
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
        name: "Caja",
        code: "CAJA",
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
        quantity: unidades,
        unitCostMinor: 5000n,
      },
    });
    const sesiones = await Promise.all(
      ["Caja 1", "Caja 2"].map(async (name) => {
        const register = await db.cashRegister.create({
          data: { branchId: branch.id, name },
        });
        return db.cashSession.create({
          data: {
            cashRegisterId: register.id,
            openedById: user.id,
            openingAmountMinor: 0n,
          },
        });
      }),
    );
    const token = await http.login(email, password);
    const vender = async (caja: number, clientOperationId = randomUUID()) => {
      const respuesta = await http.request(
        `/organizations/${org.id}/branches/${branch.id}/sales`,
        token,
        {
          clientOperationId,
          items: [{ productId: product.id, quantity: 1 }],
          payments: [
            {
              method: "CASH",
              amountMinor: 10000,
              cashSessionId: sesiones[caja % 2]!.id,
            },
          ],
        },
      );
      return {
        status: respuesta.status,
        datos: (await respuesta.json()) as { id?: string; message?: string },
      };
    };
    const quedan = async () =>
      (await db.productLot.findUniqueOrThrow({ where: { id: lot.id } }))
        .quantity;
    const ventas = () => db.sale.count({ where: { organizationId: org.id } });
    return { vender, quedan, ventas };
  }

  it("entran todas y el stock baja justo", async () => {
    const f = await local(10);
    for (let vuelta = 0; vuelta < 5; vuelta++) {
      const respuestas = await Promise.all([f.vender(1), f.vender(2)]);
      expect(respuestas.map((r) => r.status)).toEqual([201, 201]);
    }
    expect(await f.quedan()).toBe(0);
    expect(await f.ventas()).toBe(10);
  });

  it("con la última unidad entra una sola y la otra se entera de que no hay stock", async () => {
    const f = await local(1);
    const respuestas = await Promise.all([f.vender(1), f.vender(2)]);
    expect(respuestas.filter((r) => r.status === 201)).toHaveLength(1);
    const rechazada = respuestas.find((r) => r.status !== 201)!;
    expect(rechazada.datos.message).toMatch(/stock/i);
    expect(await f.quedan()).toBe(0);
    expect(await f.ventas()).toBe(1);
  });

  it("la misma venta mandada dos veces queda una sola vez", async () => {
    const f = await local(5);
    const clave = randomUUID();
    const respuestas = await Promise.all([
      f.vender(1, clave),
      f.vender(1, clave),
    ]);
    expect(respuestas.map((r) => r.status)).toEqual([201, 201]);
    expect(respuestas[0]!.datos.id).toBe(respuestas[1]!.datos.id);
    expect(await f.quedan()).toBe(4);
    expect(await f.ventas()).toBe(1);
  });
});
