import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { provisionOrganizationGraph } from "../src/organizations/organization-provisioning";
import { startHttpApp, type HttpApp } from "./support/http-app";

/** Datos del empleado y entrar con el usuario (SISTEMA-152). */
describe("usuario para entrar (esquema aislado)", () => {
  const clave = "clave-del-dueno-1234";
  let http: HttpApp;
  let dueno: string;
  let organizationId: string;
  let branchId: string;
  let cajeroRoleId: string;

  beforeAll(async () => {
    http = await startHttpApp("usuario_para_entrar");
    const email = `${randomUUID()}@example.invalid`;
    const { organization, branch } = await http.db.$transaction((tx) =>
      hash(clave).then((ownerPasswordHash) =>
        provisionOrganizationGraph(tx, {
          organizationName: "Farmacia",
          branchName: "Central",
          ownerEmail: email,
          ownerPasswordHash,
        }),
      ),
    );
    organizationId = organization.id;
    branchId = branch.id;
    cajeroRoleId = (
      await http.db.role.findFirstOrThrow({
        where: { organizationId, code: "CAJERO" },
      })
    ).id;
    dueno = await http.login(email, clave);
  }, 100000);

  afterAll(async () => {
    await http?.close();
  });

  const alta = (cambios: Record<string, unknown> = {}) =>
    http.request(`/organizations/${organizationId}/users`, dueno, {
      email: `${randomUUID()}@example.invalid`,
      password: "clave-del-cajero-1234",
      branchIds: [branchId],
      roleIds: [cajeroRoleId],
      firstName: "Juan",
      lastName: "Pérez",
      documentNumber: "30.123.456",
      username: `JPerez${Date.now()}`,
      ...cambios,
    });

  it("guarda documento, nombre, apellido y usuario, y entra con el usuario", async () => {
    const usuario = `cajero${Date.now()}`;
    const response = await alta({ username: usuario.toUpperCase() });
    expect(response.status).toBe(201);
    const creado = await http.db.user.findUniqueOrThrow({
      where: { username: usuario },
    });
    expect(creado).toMatchObject({
      firstName: "Juan",
      lastName: "Pérez",
      documentNumber: "30123456",
    });
    const membresia = await http.db.userOrganization.findFirstOrThrow({
      where: { userId: creado.id },
    });
    expect(membresia.displayName).toBe("Juan Pérez");
    await expect(http.login(usuario, "clave-del-cajero-1234")).resolves.toEqual(
      expect.any(String),
    );
  });

  it("no deja repetir un usuario", async () => {
    const usuario = `repetido${Date.now()}`;
    expect((await alta({ username: usuario })).status).toBe(201);
    expect((await alta({ username: usuario })).status).toBe(409);
  });

  it("rechaza un usuario con espacios o arroba", async () => {
    expect((await alta({ username: "juan perez" })).status).toBe(400);
  });

  describe("permisos ajustados por persona", () => {
    const codigos = async (userId: string) => {
      const membresia = await http.db.userOrganization.findFirstOrThrow({
        where: { userId, organizationId },
        include: {
          roles: {
            include: {
              role: {
                include: { permissions: { include: { permission: true } } },
              },
            },
          },
        },
      });
      return {
        roles: membresia.roles.map(({ role }) => role),
        codigos: membresia.roles
          .flatMap(({ role }) =>
            role.permissions.map(({ permission }) => permission.code),
          )
          .sort(),
      };
    };

    it("un cajero suma descuentos y pierde la caja, y sigue siendo Cajero", async () => {
      const usuario = `ajustado${Date.now()}`;
      expect((await alta({ username: usuario })).status).toBe(201);
      const { id } = await http.db.user.findUniqueOrThrow({
        where: { username: usuario },
      });
      const base = (await codigos(id)).codigos;
      const elegidos = [
        ...base.filter((c) => c !== "CASH_MANAGE"),
        "SALE_DISCOUNT",
      ];
      const ajuste = await http.request(
        `/organizations/${organizationId}/users/${id}/permisos`,
        dueno,
        { permissionCodes: elegidos },
        "PUT",
      );
      expect(ajuste.status).toBe(200);
      const despues = await codigos(id);
      expect(despues.codigos).toContain("SALE_DISCOUNT");
      expect(despues.codigos).not.toContain("CASH_MANAGE");
      expect(despues.roles).toHaveLength(1);
      expect(despues.roles[0]).toMatchObject({
        name: "Cajero",
        personal: true,
        basadoEnId: cajeroRoleId,
        agregados: ["SALE_DISCOUNT"],
        quitados: ["CASH_MANAGE"],
      });

      // En la lista sigue siendo Cajero, con sus ajustes.
      const lista = (await (
        await http.request(`/organizations/${organizationId}/users`, dueno)
      ).json()) as {
        user: { id: string };
        roles: { role: { id: string } }[];
        ajustes: unknown;
      }[];
      const fila = lista.find(({ user }) => user.id === id)!;
      expect(fila.roles[0]?.role.id).toBe(cajeroRoleId);
      expect(fila.ajustes).toEqual({
        agregados: ["SALE_DISCOUNT"],
        quitados: ["CASH_MANAGE"],
      });

      // Roles y permisos no muestra el rol personal.
      const roles = (await (
        await http.request(`/organizations/${organizationId}/roles`, dueno)
      ).json()) as { code: string }[];
      expect(roles.some(({ code }) => code.includes("_P"))).toBe(false);

      // Si el rol Cajero suma un permiso, le llega; lo quitado sigue afuera.
      const cajeroBase = await http.db.rolePermission.findMany({
        where: { roleId: cajeroRoleId },
        select: { permission: { select: { code: true } } },
      });
      const nuevoBase = [
        ...cajeroBase.map(({ permission }) => permission.code),
        "OFFER_MANAGE",
      ];
      expect(
        (
          await http.request(
            `/organizations/${organizationId}/roles/${cajeroRoleId}`,
            dueno,
            { permissionCodes: nuevoBase },
            "PATCH",
          )
        ).status,
      ).toBe(200);
      const recalculado = await codigos(id);
      expect(recalculado.codigos).toContain("OFFER_MANAGE");
      expect(recalculado.codigos).not.toContain("CASH_MANAGE");

      // Volver a los permisos del rol: queda con el Cajero común.
      expect(
        (
          await http.request(
            `/organizations/${organizationId}/users/${id}/permisos`,
            dueno,
            { permissionCodes: null },
            "PUT",
          )
        ).status,
      ).toBe(200);
      const comun = await codigos(id);
      expect(comun.roles.map(({ id: rolId }) => rolId)).toEqual([cajeroRoleId]);
    });
  });
});
