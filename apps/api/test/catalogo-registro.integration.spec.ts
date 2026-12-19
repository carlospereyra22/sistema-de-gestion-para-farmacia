import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";

import { AccountsService } from "../src/accounts/accounts.service";
import { AppModule } from "../src/app.module";
import { AuditService } from "../src/audit/audit.service";
import { CatalogoOnlineService } from "../src/catalogo-online/catalogo-online.service";
import { CatalogoPublicoService } from "../src/catalogo-online/catalogo-publico.service";
import type {
  PerfilGoogle,
  VerificadorGoogle,
} from "../src/catalogo-online/google-portal";
import { LimiteDeCorreos } from "../src/catalogo-online/limite-correos";
import { RegistroPortalService } from "../src/catalogo-online/registro-portal.service";
import type { EnvironmentService } from "../src/config/environment.service";
import type {
  CorreoService,
  MensajeDeCorreo,
} from "../src/correo/correo.service";
import { PrismaService } from "../src/prisma/prisma.service";

/** Registro de clientes desde el catálogo (SISTEMA-172) contra gestion_dev. */
describe("registro del catálogo", () => {
  let app: TestingModule, db: PrismaService;
  let publico: CatalogoPublicoService, registro: RegistroPortalService;
  let gestion: CatalogoOnlineService;
  const schema = `catalogo_registro_${randomUUID().replaceAll("-", "")}`;
  const enviados: MensajeDeCorreo[] = [];
  /** Lo que devuelve el Google simulado según el token que llega. */
  const perfiles = new Map<string, PerfilGoogle>();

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
    const correo = {
      disponible: () => true,
      configurado: () => true,
      enviarSinEsperar: (mensaje: MensajeDeCorreo) => enviados.push(mensaje),
    } as unknown as CorreoService;
    publico = new CatalogoPublicoService(
      db,
      new AccountsService(db, new AuditService(db)),
      undefined,
      correo,
    );
    const google = {
      verificar: (credential: string) => {
        const perfil = perfiles.get(credential);
        if (!perfil) throw new UnauthorizedException("token inválido");
        return Promise.resolve(perfil);
      },
    } as unknown as VerificadorGoogle;
    registro = new RegistroPortalService(
      db,
      publico,
      correo,
      new LimiteDeCorreos(),
      google,
      { catalogoOrigin: "https://catalogo.test" } as EnvironmentService,
    );
    registro.clienteGoogle = () => "123-abc.apps.googleusercontent.com";
    gestion = new CatalogoOnlineService(db);
  }, 100000);

  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^catalogo_registro_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  beforeEach(() => {
    enviados.length = 0;
    perfiles.clear();
  });

  async function farmacia(slug: string, abierto = true) {
    const org = await db.organization.create({
      data: { name: "Farmacia " + slug, catalogEnabled: true },
    });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Central", code: "C" },
    });
    await db.catalogSettings.create({
      data: {
        organizationId: org.id,
        slug,
        branchId: branch.id,
        published: true,
        displayName: "Farmacia " + slug,
        selfSignupEnabled: abierto,
      },
    });
    return org;
  }

  const tokenDel = (mensaje: MensajeDeCorreo | undefined) => {
    const token = /token=([A-Za-z0-9_-]{43})/.exec(mensaje?.texto ?? "")?.[1];
    if (!token) throw new Error("El correo no trae link");
    return token;
  };

  /** Quién quedó ingresado con esa cookie, o null. */
  const ingresado = async (slug: string, cookie: string) =>
    (await publico.portada(slug, cookie)).user?.email ?? null;

  it("se registra, confirma el correo y queda como cliente de la farmacia", async () => {
    const org = await farmacia("reg-alta");
    const respuesta = await registro.registrarse("reg-alta", {
      name: " Ana  Pérez ",
      email: "Ana@Correo.com",
      password: "secreta123",
    });
    expect(respuesta).toEqual({ email: "ana@correo.com" });
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.para).toBe("ana@correo.com");
    expect(enviados[0]!.nombreRemitente).toBe("Farmacia reg-alta");
    expect(enviados[0]!.texto).toContain(
      "https://catalogo.test/reg-alta/confirmar?token=",
    );
    // Hasta confirmar no hay cliente.
    expect(await db.customer.count({ where: { organizationId: org.id } })).toBe(
      0,
    );

    const cookie = await registro.confirmarRegistro(
      "reg-alta",
      tokenDel(enviados[0]),
    );
    expect(await ingresado("reg-alta", cookie)).toBe("ana@correo.com");
    const usuario = await db.catalogPortalUser.findFirstOrThrow({
      where: { organizationId: org.id },
      include: { customer: true },
    });
    expect(usuario).toMatchObject({
      name: "Ana Pérez",
      email: "ana@correo.com",
      signupSource: "EMAIL",
      googleSub: null,
    });
    expect(usuario.customer).toMatchObject({
      name: "Ana Pérez",
      billingEmail: "ana@correo.com",
      priceListId: null,
      creditEnabled: false,
    });
    expect(usuario.customer.notes).toMatch(/^Se registró en el catálogo el /);
    expect(await db.catalogPortalSignup.count()).toBe(0);
    const auditorias = await db.auditLog.findMany({
      where: { organizationId: org.id },
      select: { action: true, actorId: true },
    });
    expect(auditorias.map((a) => a.action).sort()).toEqual([
      "CATALOG_PORTAL_USER_SIGNED_UP",
      "CUSTOMER_CREATED",
    ]);
    expect(auditorias.every((a) => a.actorId === null)).toBe(true);

    // Entra con su contraseña, y el link no sirve dos veces.
    await expect(
      publico.ingresar("reg-alta", "ana@correo.com", "secreta123"),
    ).resolves.toEqual(expect.any(String));
    await expect(
      registro.confirmarRegistro("reg-alta", tokenDel(enviados[0])),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("con un correo que ya tiene usuario responde igual y avisa por correo", async () => {
    await farmacia("reg-existe");
    const datos = {
      name: "Beto",
      email: "beto@correo.com",
      password: "secreta123",
    };
    await registro.registrarse("reg-existe", datos);
    await registro.confirmarRegistro("reg-existe", tokenDel(enviados[0]));
    enviados.length = 0;

    await expect(
      registro.registrarse("reg-existe", { ...datos, name: "Otro" }),
    ).resolves.toEqual({ email: "beto@correo.com" });
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.asunto).toBe("Ya tenés usuario en Farmacia reg-existe");
    expect(enviados[0]!.texto).toContain(
      "https://catalogo.test/reg-existe/olvide",
    );
    expect(await db.catalogPortalSignup.count()).toBe(0);
  });

  it("registrarse dos veces deja sólo el último link; uno vencido no sirve", async () => {
    await farmacia("reg-dos");
    const datos = {
      name: "Caro",
      email: "caro@correo.com",
      password: "secreta123",
    };
    await registro.registrarse("reg-dos", datos);
    await registro.registrarse("reg-dos", datos);
    const [primero, segundo] = enviados.map(tokenDel);
    await expect(
      registro.confirmarRegistro("reg-dos", primero!),
    ).rejects.toBeInstanceOf(BadRequestException);
    await db.catalogPortalSignup.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(
      registro.confirmarRegistro("reg-dos", segundo!),
    ).rejects.toThrow("El link venció o ya se usó");
  });

  it("los pendientes vencidos hace más de un día se borran solos", async () => {
    const org = await farmacia("reg-limpia");
    await db.catalogPortalSignup.create({
      data: {
        organizationId: org.id,
        email: "viejo@correo.com",
        name: "Viejo",
        passwordHash: "x",
        tokenHash: "x".repeat(64),
        expiresAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      },
    });
    await registro.registrarse("reg-limpia", {
      name: "Nuevo",
      email: "nuevo@correo.com",
      password: "secreta123",
    });
    expect(
      await db.catalogPortalSignup.findMany({
        where: { organizationId: org.id },
        select: { email: true },
      }),
    ).toEqual([{ email: "nuevo@correo.com" }]);
  });

  it("con el registro cerrado no se puede registrar ni confirmar", async () => {
    await farmacia("reg-cerrado");
    await registro.registrarse("reg-cerrado", {
      name: "Dani",
      email: "dani@correo.com",
      password: "secreta123",
    });
    await db.catalogSettings.update({
      where: { slug: "reg-cerrado" },
      data: { selfSignupEnabled: false },
    });
    await expect(
      registro.registrarse("reg-cerrado", {
        name: "Dani",
        email: "dani@correo.com",
        password: "secreta123",
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      registro.confirmarRegistro("reg-cerrado", tokenDel(enviados[0])),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect((await publico.portada("reg-cerrado", null)).registro).toMatchObject(
      { abierto: false, conCorreo: false, recuperar: true },
    );
  });

  it("olvidé mi contraseña: link de una vez que cierra las otras sesiones", async () => {
    await farmacia("reg-olvide");
    await registro.registrarse("reg-olvide", {
      name: "Eva",
      email: "eva@correo.com",
      password: "vieja1234",
    });
    const sesionVieja = await registro.confirmarRegistro(
      "reg-olvide",
      tokenDel(enviados[0]),
    );
    enviados.length = 0;

    // Un correo sin usuario responde lo mismo y no manda nada.
    await expect(
      registro.pedirRecuperacion("reg-olvide", "nadie@correo.com"),
    ).resolves.toEqual({ email: "nadie@correo.com" });
    expect(enviados).toHaveLength(0);

    await registro.pedirRecuperacion("reg-olvide", " EVA@correo.com");
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.texto).toContain(
      "https://catalogo.test/reg-olvide/restablecer?token=",
    );
    const token = tokenDel(enviados[0]);
    await expect(
      registro.restablecer("reg-olvide", token, "corta"),
    ).rejects.toBeInstanceOf(BadRequestException);
    const sesionNueva = await registro.restablecer(
      "reg-olvide",
      token,
      "nueva1234",
    );
    expect(await ingresado("reg-olvide", sesionNueva)).toBe("eva@correo.com");
    expect(await ingresado("reg-olvide", sesionVieja)).toBeNull();
    await expect(
      publico.ingresar("reg-olvide", "eva@correo.com", "vieja1234"),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      publico.ingresar("reg-olvide", "eva@correo.com", "nueva1234"),
    ).resolves.toEqual(expect.any(String));
    await expect(
      registro.restablecer("reg-olvide", token, "otra12345"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  describe("Google", () => {
    it("crea el usuario sin contraseña con el registro abierto", async () => {
      const org = await farmacia("reg-google");
      perfiles.set("token-fede", {
        sub: "g-fede",
        email: "Fede@Gmail.com",
        emailVerificado: true,
        nombre: "Fede Gómez",
      });
      const cookie = await registro.ingresarConGoogle(
        "reg-google",
        "token-fede",
      );
      expect(await ingresado("reg-google", cookie)).toBe("fede@gmail.com");
      const usuario = await db.catalogPortalUser.findFirstOrThrow({
        where: { organizationId: org.id },
        include: { customer: true },
      });
      expect(usuario).toMatchObject({
        name: "Fede Gómez",
        signupSource: "GOOGLE",
        googleSub: "g-fede",
        passwordHash: null,
      });
      expect(usuario.customer.notes).toMatch(/con Google/);
      // Sin contraseña, el ingreso con contraseña dice lo de siempre.
      await expect(
        publico.ingresar("reg-google", "fede@gmail.com", "cualquiera"),
      ).rejects.toThrow("El correo o la contraseña no son correctos.");
      // La segunda vez entra sin crear otro.
      await registro.ingresarConGoogle("reg-google", "token-fede");
      expect(
        await db.catalogPortalUser.count({ where: { organizationId: org.id } }),
      ).toBe(1);
      // Con "Olvidé mi contraseña" se arma una.
      await registro.pedirRecuperacion("reg-google", "fede@gmail.com");
      await registro.restablecer(
        "reg-google",
        tokenDel(enviados.at(-1)),
        "propia1234",
      );
      await expect(
        publico.ingresar("reg-google", "fede@gmail.com", "propia1234"),
      ).resolves.toEqual(expect.any(String));
    });

    it("vincula al usuario que creó la farmacia aunque el registro esté cerrado", async () => {
      const org = await farmacia("reg-vincula", false);
      const actor = await db.user.create({
        data: { email: randomUUID() + "@example.invalid", passwordHash: "x" },
      });
      const permiso = await db.permission.upsert({
        where: { code: "CATALOGO_ONLINE_MANAGE" },
        create: {
          code: "CATALOGO_ONLINE_MANAGE",
          description: "CATALOGO_ONLINE_MANAGE",
        },
        update: {},
      });
      const rol = await db.role.create({
        data: {
          organizationId: org.id,
          code: "ADMIN",
          name: "Admin",
          permissions: { create: { permissionId: permiso.id } },
        },
      });
      await db.userOrganization.create({
        data: {
          userId: actor.id,
          organizationId: org.id,
          roles: { create: { roleId: rol.id } },
        },
      });
      const cliente = await db.customer.create({
        data: { organizationId: org.id, name: "Geriátrico Sol" },
      });
      const creado = await gestion.crearUsuario(actor.id, org.id, {
        customerId: cliente.id,
        name: "Gise",
        email: "gise@gmail.com",
        password: "farmacia123",
      });
      expect(creado).toMatchObject({
        signupSource: "PHARMACY",
        google: false,
        tienePassword: true,
      });

      perfiles.set("token-gise", {
        sub: "g-gise",
        email: "gise@gmail.com",
        emailVerificado: true,
        nombre: "Gisela",
      });
      const cookie = await registro.ingresarConGoogle(
        "reg-vincula",
        "token-gise",
      );
      expect(await ingresado("reg-vincula", cookie)).toBe("gise@gmail.com");
      const [usuario] = await gestion.usuarios(actor.id, org.id);
      expect(usuario).toMatchObject({
        name: "Gise",
        signupSource: "PHARMACY",
        google: true,
      });
      expect(
        await db.auditLog.count({
          where: {
            organizationId: org.id,
            action: "CATALOG_PORTAL_GOOGLE_LINKED",
          },
        }),
      ).toBe(1);

      // Otra cuenta de Google con el mismo correo no la pisa.
      perfiles.set("token-otra", {
        sub: "g-otra",
        email: "gise@gmail.com",
        emailVerificado: true,
        nombre: null,
      });
      await expect(
        registro.ingresarConGoogle("reg-vincula", "token-otra"),
      ).rejects.toBeInstanceOf(ConflictException);

      // Alguien nuevo con el registro cerrado no entra.
      perfiles.set("token-nuevo", {
        sub: "g-nuevo",
        email: "nuevo@gmail.com",
        emailVerificado: true,
        nombre: null,
      });
      await expect(
        registro.ingresarConGoogle("reg-vincula", "token-nuevo"),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(
        await db.customer.count({ where: { organizationId: org.id } }),
      ).toBe(1);
    });

    it("rechaza un correo sin confirmar y un usuario desactivado", async () => {
      const org = await farmacia("reg-google-no");
      perfiles.set("sin-confirmar", {
        sub: "g-1",
        email: "x@gmail.com",
        emailVerificado: false,
        nombre: null,
      });
      await expect(
        registro.ingresarConGoogle("reg-google-no", "sin-confirmar"),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      perfiles.set("token-hugo", {
        sub: "g-hugo",
        email: "hugo@gmail.com",
        emailVerificado: true,
        nombre: "Hugo",
      });
      await registro.ingresarConGoogle("reg-google-no", "token-hugo");
      await db.catalogPortalUser.updateMany({
        where: { organizationId: org.id },
        data: { active: false },
      });
      await expect(
        registro.ingresarConGoogle("reg-google-no", "token-hugo"),
      ).rejects.toThrow("Tu usuario está desactivado");
    });
  });
});
