import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";
import { of } from "rxjs";

import { AppModule } from "../src/app.module";
import type { EnvironmentService } from "../src/config/environment.service";
import { PreciosParaRevisarController } from "../src/catalog/precios-para-revisar.controller";
import { moduloApagado, ModuloInterceptor } from "../src/organizations/modulos";
import { PlatformBillingService } from "../src/platform/platform-billing.service";
import { PlatformOrganizationsService } from "../src/platform/platform-organizations.service";
import { PrismaService } from "../src/prisma/prisma.service";

/** Módulo Catálogo online desde el panel de plataforma (SISTEMA-107). */
describe("módulos de una farmacia en la plataforma", () => {
  let app: TestingModule, db: PrismaService;
  let plataforma: PlatformOrganizationsService;
  const schema = `platform_modulos_${randomUUID().replaceAll("-", "")}`;

  beforeAll(async () => {
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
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
        timeout: 90000,
        stdio: "pipe",
      },
    );
    if (result.status !== 0)
      throw new Error(
        "Could not prepare isolated schema: " +
          String(result.stderr).replaceAll(url.toString(), "[database]"),
      );
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
    plataforma = new PlatformOrganizationsService(
      db,
      new PlatformBillingService(db),
    );
  }, 100000);

  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^platform_modulos_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  it("el detalle muestra el módulo y el switch lo cambia con auditoría", async () => {
    const org = await db.organization.create({ data: { name: "Farmacia" } });
    const admin = await db.user.create({
      data: { email: randomUUID() + "@example.invalid", passwordHash: "x" },
    });
    // Viene apagado.
    expect((await plataforma.detail(org.id)).catalogEnabled).toBe(false);

    await plataforma.updateModules(admin.id, org.id, { catalogEnabled: true });
    expect((await plataforma.detail(org.id)).catalogEnabled).toBe(true);

    await plataforma.updateModules(admin.id, org.id, { catalogEnabled: false });
    expect((await plataforma.detail(org.id)).catalogEnabled).toBe(false);

    const auditoria = await db.platformAuditLog.findMany({
      where: { organizationId: org.id },
      orderBy: { createdAt: "asc" },
      select: { action: true },
    });
    expect(auditoria.map((a) => a.action)).toEqual([
      "PLATFORM_CATALOG_ENABLED",
      "PLATFORM_CATALOG_DISABLED",
    ]);
  });

  /** Empresas de cualquier rubro (SISTEMA-178). */
  describe("rubro y módulos de la gestión", () => {
    const admin = () =>
      db.user.create({
        data: { email: randomUUID() + "@example.invalid", passwordHash: "x" },
      });
    const alta = (
      actorId: string,
      ownerEmail: string,
      extra: Partial<Parameters<typeof plataforma.create>[1]> = {},
    ) =>
      plataforma.create(actorId, {
        organizationName: "Empresa " + randomUUID().slice(0, 6),
        branchName: "Casa Central",
        ownerEmail,
        trialDays: 30,
        ...extra,
      });

    it("sin indicar rubro es una farmacia con todo; una pañalera no vende medicamentos", async () => {
      const actor = await admin();
      const farmacia = await alta(actor.id, randomUUID() + "@example.invalid");
      const panalera = await alta(actor.id, randomUUID() + "@example.invalid", {
        rubro: "PANALERA",
      });
      const leer = (id: string) =>
        db.organization.findUniqueOrThrow({
          where: { id },
          select: { rubro: true, modulosApagados: true },
        });
      expect(await leer(farmacia.id)).toEqual({
        rubro: "FARMACIA",
        modulosApagados: [],
      });
      const otra = await leer(panalera.id);
      expect(otra.rubro).toBe("PANALERA");
      expect(otra.modulosApagados).toContain("MEDICAMENTOS");
    });

    it("suma la empresa nueva a la cuenta que ya existe, sin cambiarle la clave", async () => {
      const actor = await admin();
      const correo = randomUUID() + "@example.invalid";
      const primera = await alta(actor.id, correo);
      const antes = await db.user.findUniqueOrThrow({
        where: { email: correo },
      });
      // Sin confirmarlo, el correo repetido se rechaza como siempre.
      await expect(alta(actor.id, correo)).rejects.toThrow(
        "Ese correo ya tiene una cuenta",
      );
      expect(await plataforma.cuenta(correo)).toMatchObject({
        existe: true,
        sePuedeUsar: true,
        empresas: [{ id: primera.id }],
      });
      const segunda = await alta(actor.id, correo, {
        rubro: "PANALERA",
        usarCuentaExistente: true,
      });
      expect(segunda.temporaryPassword).toBeNull();
      const despues = await db.user.findUniqueOrThrow({
        where: { email: correo },
        include: { organizations: true, branches: true },
      });
      expect(despues.passwordHash).toBe(antes.passwordHash);
      expect(despues.mustChangePassword).toBe(antes.mustChangePassword);
      expect(despues.organizations.map((o) => o.organizationId).sort()).toEqual(
        [primera.id, segunda.id].sort(),
      );
      expect(despues.branches).toHaveLength(2);
    });

    it("una cuenta de la plataforma no puede ser dueña de una empresa", async () => {
      const actor = await admin();
      await db.platformAdmin.create({ data: { userId: actor.id } });
      await expect(
        alta(actor.id, actor.email, { usarCuentaExistente: true }),
      ).rejects.toThrow("no se puede usar");
    });

    it("Medicamentos no se prende en una pañalera y su perfil nunca lo tiene (SISTEMA-192)", async () => {
      const actor = await admin();
      const correo = randomUUID() + "@example.invalid";
      const { id } = await alta(actor.id, correo, { rubro: "PANALERA" });
      await expect(
        plataforma.updateGestion(actor.id, id, {
          modulo: "MEDICAMENTOS",
          prendido: true,
        }),
      ).rejects.toThrow("es sólo para farmacias");
      // Como quedó la primera pañalera de producción: todo prendido.
      await db.organization.update({
        where: { id },
        data: { modulosApagados: [] },
      });
      expect(await moduloApagado(db, id, "MEDICAMENTOS")).toBe(true);
      expect(await moduloApagado(db, id, "BASE_PVP")).toBe(false);
    });

    it("la pañalera con la base revisa precios; sin la base, no (SISTEMA-193)", async () => {
      const actor = await admin();
      const correo = randomUUID() + "@example.invalid";
      const { id } = await alta(actor.id, correo, { rubro: "PANALERA" });
      const duenio = await db.user.findUniqueOrThrow({
        where: { email: correo },
      });
      const entrar = () =>
        new ModuloInterceptor(db, new Reflector()).intercept(
          {
            getType: () => "http",
            getHandler: () => () => undefined,
            getClass: () => PreciosParaRevisarController,
            switchToHttp: () => ({
              getRequest: () => ({
                params: { organizationId: id },
                auth: { sub: duenio.id },
              }),
            }),
          } as unknown as ExecutionContext,
          { handle: () => of("pasa") },
        );
      await expect(entrar()).resolves.toBeDefined();
      await plataforma.updateGestion(actor.id, id, {
        modulo: "BASE_PVP",
        prendido: false,
      });
      await expect(entrar()).rejects.toMatchObject({ status: 403 });
    });

    it("prende y apaga un módulo con auditoría; repetirlo no deja rastro", async () => {
      const actor = await admin();
      const { id } = await alta(actor.id, randomUUID() + "@example.invalid");
      const cambiar = (prendido: boolean) =>
        plataforma.updateGestion(actor.id, id, { modulo: "OFERTAS", prendido });
      expect((await cambiar(false)).modulosApagados).toEqual(["OFERTAS"]);
      await cambiar(false);
      expect((await cambiar(true)).modulosApagados).toEqual([]);
      expect(
        await db.platformAuditLog.count({
          where: { organizationId: id, action: "PLATFORM_GESTION_UPDATED" },
        }),
      ).toBe(2);
      await expect(plataforma.updateGestion(actor.id, id, {})).rejects.toThrow(
        "Indicá qué cambiar",
      );
    });
  });
});
