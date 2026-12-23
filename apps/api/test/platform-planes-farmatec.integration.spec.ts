import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { createPlatformAdmin } from "../src/platform/platform-admin.commands";
import { commercialToday } from "../src/platform/subscription-access";
import { totpCode, totpStep } from "../src/platform/totp";
import { startHttpApp, type HttpApp } from "./support/http-app";

/** Planes Farmatec (SISTEMA-152): alta paso a paso, módulos por plan y cupos. */
describe("planes Farmatec por HTTP (esquema aislado)", () => {
  const password = "clave-de-plataforma-1234";
  let http: HttpApp;
  let admin: string;
  let planes: Record<string, string>;

  beforeAll(async () => {
    process.env.FISCAL_VAULT_KEY = "ab".repeat(32);
    http = await startHttpApp("platform_planes_farmatec");
    const email = `${randomUUID()}@example.invalid`;
    await createPlatformAdmin(http.db, email, await hash(password));
    admin = await http.login(email, password);
    const enrollment = await http.request("/platform/totp/enroll", admin, {});
    const { secret } = (await enrollment.json()) as { secret: string };
    await http.request("/platform/totp/confirm", admin, {
      code: totpCode(secret, totpStep(new Date())),
    });
    // Importes del folleto de diciembre 2026, cargados como desde Planes.
    const precios: Record<string, string> = {
      GESTION: "10000000",
      ECOMMERCE: "20000000",
      INTELLIGENCE: "23000000",
    };
    for (const [code, baseMinor] of Object.entries(precios))
      await http.db.subscriptionPlan.update({
        where: { code },
        data: {
          baseMinor: BigInt(baseMinor),
          secondBranchMinor: 8_000_000n,
          extraBranchMinor: 6_000_000n,
          extraUserMinor: 1_000_000n,
        },
      });
    const lista = await http.db.subscriptionPlan.findMany();
    planes = Object.fromEntries(lista.map(({ code, id }) => [code, id]));
  }, 100000);

  afterAll(async () => {
    await http?.close();
    delete process.env.FISCAL_VAULT_KEY;
  });

  const correo = () => `${randomUUID()}@example.invalid`;

  async function alta(body: Record<string, unknown>) {
    return http.request("/platform/organizations", admin, {
      organizationName: "Farmacia Farmatec",
      branchName: "Casa Central",
      ownerEmail: correo(),
      trialDays: 30,
      ...body,
    });
  }

  it("la migración deja los tres planes ofrecidos y Estándar fuera de las altas", async () => {
    const response = await http.request("/platform/plans", admin);
    const lista = (await response.json()) as {
      code: string;
      offered: boolean;
      includedUsers: number;
      usersPerExtraBranch: number;
    }[];
    expect(lista.map(({ code }) => code)).toEqual([
      "GESTION",
      "ECOMMERCE",
      "INTELLIGENCE",
      "ESTANDAR",
    ]);
    expect(lista.find(({ code }) => code === "ESTANDAR")?.offered).toBe(false);
    expect(lista[0]).toMatchObject({
      includedUsers: 3,
      usersPerExtraBranch: 3,
    });
    const promocion = await http.request("/platform/promocion", admin);
    expect(await promocion.json()).toEqual({
      trialDays: 30,
      discountPercent: 50,
      discountedCharges: 1,
    });
  });

  it("crea farmacia, sucursales, usuarios, plan y promoción en una sola operación", async () => {
    const usuarios = Array.from({ length: 8 }, () => ({
      email: correo(),
      roleCode: "EMPLEADO",
    }));
    const response = await alta({
      planId: planes.INTELLIGENCE,
      extraBranchNames: ["Norte", "Sur"],
      ownerName: "Dueña",
      users: usuarios,
      discountPercent: 50,
      discountedCharges: 1,
    });
    expect(response.status).toBe(201);
    const creada = (await response.json()) as {
      id: string;
      users: { email: string; role: string; temporaryPassword: string }[];
    };
    expect(creada.users).toHaveLength(9);
    expect(creada.users[0]?.role).toBe("Dueño");

    const [organizacion, sucursales, miembros, suscripcion] = await Promise.all(
      [
        http.db.organization.findUniqueOrThrow({ where: { id: creada.id } }),
        http.db.branch.count({ where: { organizationId: creada.id } }),
        http.db.userOrganization.count({
          where: { organizationId: creada.id },
        }),
        http.db.organizationSubscription.findUniqueOrThrow({
          where: { organizationId: creada.id },
        }),
      ],
    );
    expect(organizacion).toMatchObject({
      catalogEnabled: true,
      iaCatalogoEnabled: true,
      iaGestionEnabled: true,
    });
    expect(sucursales).toBe(3);
    expect(miembros).toBe(9);
    // 3 sucursales traen 9 usuarios: no hay usuarios extra.
    expect(suscripcion).toMatchObject({
      extraBranches: 2,
      extraUsers: 0,
      discountPercent: 50,
      discountedCharges: 1,
    });

    const detalle = await http.request(
      `/platform/organizations/${creada.id}`,
      admin,
    );
    const { subscription } = (await detalle.json()) as {
      subscription: { feeMinor: string; quota: { users: number } };
    };
    // 230.000 + 80.000 + 60.000.
    expect(subscription.feeMinor).toBe("37000000");
    expect(subscription.quota.users).toBe(9);
  });

  it("sólo el dueño, con usuarios extra contratados para que él los cree", async () => {
    const response = await alta({ planId: planes.GESTION, extraUsers: 2 });
    expect(response.status).toBe(201);
    const { id, users } = (await response.json()) as {
      id: string;
      users: unknown[];
    };
    expect(users).toHaveLength(1);
    const detalle = await http.request(`/platform/organizations/${id}`, admin);
    const { subscription } = (await detalle.json()) as {
      subscription: { feeMinor: string; quota: { users: number } };
    };
    // 100.000 + 2 × 10.000; puede tener 5 usuarios.
    expect(subscription.feeMinor).toBe("12000000");
    expect(subscription.quota.users).toBe(5);
  });

  it("si falla un correo no se crea nada", async () => {
    const repetido = correo();
    await alta({ ownerEmail: repetido, planId: planes.GESTION });
    const nombre = `Farmacia ${randomUUID()}`;
    const response = await alta({
      organizationName: nombre,
      planId: planes.GESTION,
      users: [{ email: repetido, roleCode: "EMPLEADO" }],
    });
    expect(response.status).toBe(409);
    expect(await http.db.organization.count({ where: { name: nombre } })).toBe(
      0,
    );
  });

  it("con Gestión no se puede prender el catálogo; al pasar a E-commerce se prende solo", async () => {
    const response = await alta({ planId: planes.GESTION });
    const { id } = (await response.json()) as { id: string };
    const prender = await http.request(
      `/platform/organizations/${id}/modules`,
      admin,
      { catalogEnabled: true },
      "PATCH",
    );
    expect(prender.status).toBe(409);

    const cambio = await http.request(
      `/platform/organizations/${id}/subscription`,
      admin,
      {
        planId: planes.ECOMMERCE,
        extraUsers: 0,
        extraBranches: 0,
        agreedPriceMinor: null,
      },
      "PATCH",
    );
    expect(cambio.status).toBe(200);
    const organizacion = await http.db.organization.findUniqueOrThrow({
      where: { id },
    });
    expect(organizacion.catalogEnabled).toBe(true);
    expect(organizacion.iaGestionEnabled).toBe(false);
  });

  it("con el cupo lleno, el panel suma el usuario como adicional", async () => {
    const response = await alta({
      planId: planes.GESTION,
      users: [
        { email: correo(), roleCode: "EMPLEADO" },
        { email: correo(), roleCode: "ADMIN" },
      ],
    });
    const { id } = (await response.json()) as { id: string };
    const sinAmpliar = await http.request(
      `/platform/organizations/${id}/users`,
      admin,
      { email: correo(), roleCode: "EMPLEADO" },
    );
    expect(sinAmpliar.status).toBe(409);
    const ampliando = await http.request(
      `/platform/organizations/${id}/users`,
      admin,
      { email: correo(), roleCode: "EMPLEADO", expandQuota: true },
    );
    expect(ampliando.status).toBe(201);
    const suscripcion =
      await http.db.organizationSubscription.findUniqueOrThrow({
        where: { organizationId: id },
      });
    expect(suscripcion.extraUsers).toBe(1);
  });

  it("el primer cobro sale con el descuento de la promoción y el segundo completo", async () => {
    const response = await alta({
      planId: planes.GESTION,
      trialDays: 0,
      discountPercent: 50,
      discountedCharges: 1,
    });
    const { id } = (await response.json()) as { id: string };
    // Fin de la prueba hace 40 días: ya corresponden dos cobros.
    await http.db.organizationSubscription.update({
      where: { organizationId: id },
      data: { trialEndsAt: new Date(Date.now() - 40 * 86_400_000) },
    });
    await http.request(`/platform/organizations/${id}/payments`, admin, {
      operationId: randomUUID(),
      amountMinor: "5000000",
      // Fecha comercial argentina, como valida el servidor: en UTC, de 21 a
      // 24 h ya es mañana y el pago se rechazaba por futuro (SISTEMA-186).
      paidOn: commercialToday(new Date()),
      method: "TRANSFER",
    });
    const cargos = await http.db.subscriptionCharge.findMany({
      where: { organizationId: id },
      orderBy: { periodStart: "asc" },
    });
    expect(cargos.map(({ amountMinor }) => amountMinor)).toEqual([
      5_000_000n,
      10_000_000n,
    ]);
  });
});
