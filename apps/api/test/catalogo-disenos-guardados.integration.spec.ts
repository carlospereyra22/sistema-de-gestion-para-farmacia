import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";

import { AppModule } from "../src/app.module";
import { disenoInicial } from "../src/catalogo-online/catalogo-diseno";
import { CatalogoDisenoService } from "../src/catalogo-online/catalogo-diseno.service";
import { CatalogoContactosService } from "../src/catalogo-online/catalogo-contactos.service";
import type { CatalogoPublicoService } from "../src/catalogo-online/catalogo-publico.service";
import { LimiteDeCorreos } from "../src/catalogo-online/limite-correos";
import { CatalogoOnlineService } from "../src/catalogo-online/catalogo-online.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { concederDerivados } from "./support/permisos-derivados";

/**
 * "Mis diseños" del catálogo online (SISTEMA-139): hasta 5 copias con nombre
 * del borrador, que se vuelven a poner en el borrador sin publicarlas.
 */
describe("diseños guardados del catálogo", () => {
  let app: TestingModule, db: PrismaService;
  let disenos: CatalogoDisenoService;
  const schema = `disenos_guardados_${randomUUID().replaceAll("-", "")}`;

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
    disenos = new CatalogoDisenoService(db, new CatalogoOnlineService(db));
  }, 100000);

  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^disenos_guardados_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function farmacia() {
    const org = await db.organization.create({
      data: { name: "Farmacia " + randomUUID(), catalogEnabled: true },
    });
    const user = await db.user.create({
      data: { email: randomUUID() + "@example.invalid", passwordHash: "x" },
    });
    const permiso = await db.permission.upsert({
      where: { code: "ORGANIZATION_MANAGE" },
      create: { code: "ORGANIZATION_MANAGE", description: "x" },
      update: {},
    });
    const role = await db.role.create({
      data: {
        organizationId: org.id,
        code: "ADMIN",
        name: "Admin",
        permissions: { create: { permissionId: permiso.id } },
      },
    });
    await concederDerivados(db, role.id);
    await db.userOrganization.create({
      data: {
        userId: user.id,
        organizationId: org.id,
        roles: { create: { roleId: role.id } },
      },
    });
    return { org: org.id, user: user.id };
  }

  /** Un borrador con ese título en el carrusel, para reconocerlo. */
  const conTitulo = (titulo: string) => {
    const diseno = disenoInicial(randomUUID);
    diseno.secciones[0]!.titulo = titulo;
    return diseno;
  };

  it("el diseño Tienda puede ser el predeterminado (SISTEMA-189)", async () => {
    const { org, user } = await farmacia();
    await disenos.elegirBasePredeterminada(user, org, "TIENDA");
    expect((await disenos.obtener(user, org)).basePredeterminada).toBe(
      "TIENDA",
    );
  });

  it("guarda lo que el cliente deja en el pie, sin cruzar empresas (SISTEMA-189)", async () => {
    const { org, user } = await farmacia();
    const otra = await farmacia();
    const contactos = (organizationId: string) =>
      new CatalogoContactosService(
        db,
        {
          catalogo: () => Promise.resolve({ organizationId }),
        } as unknown as CatalogoPublicoService,
        new CatalogoOnlineService(db),
        new LimiteDeCorreos(),
      );
    const propios = contactos(org);
    // El mismo mail, una sola vez, y contesta igual.
    for (const mail of ["Ana@Example.invalid", "ana@example.invalid"])
      expect(await propios.sumarANovedades("x", mail)).toEqual({ ok: true });
    await contactos(otra.org).sumarANovedades("x", "ana@example.invalid");
    expect((await propios.mails(user, org)).map((m) => m.mail)).toEqual([
      "ana@example.invalid",
    ]);

    const pedir = () =>
      propios.pedirArrepentimiento("x", {
        nombre: " Ana  Pérez ",
        mail: "ana@example.invalid",
        pedido: "123",
      });
    const { codigo } = await pedir();
    expect(codigo).toMatch(/^A-[A-Z2-9]{8}$/);
    await pedir();
    await pedir();
    await expect(pedir()).rejects.toMatchObject({ status: 429 });

    const { items, total } = await propios.listar(
      user,
      org,
      "ARREPENTIMIENTO",
      1,
    );
    expect(total).toBe(3);
    const pedido = items.find((i) => i.codigo === codigo)!;
    expect(pedido).toMatchObject({ nombre: "Ana Pérez", atendidoEn: null });
    // Otra empresa no lo ve ni lo toca.
    await expect(
      propios.marcarAtendido(otra.user, otra.org, pedido.id, true),
    ).rejects.toThrow(NotFoundException);
    await expect(
      propios.listar(otra.user, org, "NOVEDADES", 1),
    ).rejects.toThrow();
    const atendido = await propios.marcarAtendido(user, org, pedido.id, true);
    expect(atendido.atendidoEn).not.toBeNull();
    expect(await propios.resumen(user, org)).toEqual({
      enUso: true,
      novedades: 1,
      arrepentimientos: 3,
      pendientes: 2,
    });
    // Lo atendido va al final.
    const despues = await propios.listar(user, org, "ARREPENTIMIENTO", 1);
    expect(despues.items.at(-1)?.id).toBe(pedido.id);
  });

  it("guarda, vuelve a usar, reemplaza y borra; hasta 5 y sin nombres repetidos", async () => {
    const { org, user } = await farmacia();
    let { version } = await disenos.guardar(user, org, {
      diseno: conTitulo("Navidad"),
      version: null,
    });

    const navidad = await disenos.guardarComo(user, org, "  Navidad  2026 ");
    expect(navidad).toMatchObject({ nombre: "Navidad 2026", secciones: 2 });
    await expect(
      disenos.guardarComo(user, org, "navidad 2026"),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(disenos.guardarComo(user, org, "   ")).rejects.toThrow(
      "Poné un nombre",
    );

    // Se cambia el borrador y se vuelve al guardado.
    ({ version } = await disenos.guardar(user, org, {
      diseno: conTitulo("Verano"),
      version,
    }));
    const usado = await disenos.usarGuardado(user, org, navidad.id, version);
    expect(usado.borrador.secciones[0]!.titulo).toBe("Navidad");
    expect(
      (await disenos.obtener(user, org)).borrador.secciones[0]!.titulo,
    ).toBe("Navidad");
    // Con una versión vieja (otra persona lo cambió), no lo pisa.
    await expect(
      disenos.usarGuardado(user, org, navidad.id, version),
    ).rejects.toBeInstanceOf(ConflictException);
    version = usado.version;

    // Reemplazar: el guardado toma lo que hay ahora; renombrar.
    ({ version } = await disenos.guardar(user, org, {
      diseno: { ...conTitulo("Verano"), secciones: [] },
      version,
    }));
    const cambiado = await disenos.cambiarGuardado(user, org, navidad.id, {
      nombre: "Fiestas",
      reemplazar: true,
    });
    expect(cambiado).toMatchObject({ nombre: "Fiestas", secciones: 0 });

    // Hasta 5.
    for (const nombre of ["Dos", "Tres", "Cuatro", "Cinco"])
      await disenos.guardarComo(user, org, nombre);
    await expect(disenos.guardarComo(user, org, "Seis")).rejects.toThrow(
      "hasta 5",
    );
    expect((await disenos.guardados(user, org)).map((g) => g.nombre)).toEqual([
      "Cinco",
      "Cuatro",
      "Tres",
      "Dos",
      "Fiestas",
    ]);

    await disenos.borrarGuardado(user, org, navidad.id);
    expect(await disenos.guardados(user, org)).toHaveLength(4);
    await expect(
      disenos.usarGuardado(user, org, navidad.id, version),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("el diseño predeterminado se guarda sin cambiar la versión del borrador", async () => {
    const { org, user } = await farmacia();
    // Sin diseño todavía: el de siempre, y elegir otro crea la fila.
    expect((await disenos.obtener(user, org)).basePredeterminada).toBe(
      "SIEMPRE",
    );
    await disenos.elegirBasePredeterminada(user, org, "BIENESTAR");
    const leido = await disenos.obtener(user, org);
    expect(leido.basePredeterminada).toBe("BIENESTAR");
    expect(leido.activo).toBe(false);

    // Con el editor abierto: cambiarlo no hace fallar el próximo guardado.
    const { version } = await disenos.guardar(user, org, {
      diseno: conTitulo("Abierto"),
      version: leido.version,
    });
    const cambiado = await disenos.elegirBasePredeterminada(
      user,
      org,
      "EJEMPLO",
    );
    expect(cambiado.version).toBe(version);
    await expect(
      disenos.guardar(user, org, { diseno: conTitulo("Sigue"), version }),
    ).resolves.toBeDefined();
    expect((await disenos.obtener(user, org)).basePredeterminada).toBe(
      "EJEMPLO",
    );
    const auditoria = await db.auditLog.findMany({
      where: {
        organizationId: org,
        action: "CATALOG_DESIGN_DEFAULT_BASE_CHANGED",
      },
    });
    expect(auditoria).toHaveLength(2);

    // La base rechaza un valor desconocido.
    await expect(
      db.catalogDesign.update({
        where: { organizationId: org },
        data: { defaultBase: "OTRO" },
      }),
    ).rejects.toThrow();
  });

  it("otra farmacia no ve ni usa los diseños guardados", async () => {
    const una = await farmacia();
    const otra = await farmacia();
    const guardado = await disenos.guardarComo(una.user, una.org, "Mío");
    expect(await disenos.guardados(otra.user, otra.org)).toEqual([]);
    await expect(
      disenos.usarGuardado(otra.user, otra.org, guardado.id, null),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      disenos.borrarGuardado(otra.user, otra.org, guardado.id),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("las imágenes de un diseño guardado no se borran por falta de uso", async () => {
    const { org, user } = await farmacia();
    const imagen = await db.catalogDesignImage.create({
      data: {
        organizationId: org,
        content: new Uint8Array([1]),
        mimeType: "image/png",
        // Vieja: sin uso, se borraría.
        createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      },
    });
    const diseno = disenoInicial(randomUUID);
    diseno.secciones.push({
      id: randomUUID(),
      tipo: "BANNERS",
      visible: true,
      grupos: [],
      titulo: "",
      subtitulo: "",
      fondo: "NINGUNO",
      espacio: "NORMAL",
      ancho: "CONTENIDO",
      columnas: 2,
      proporcion: "APAISADA",
      items: [{ imagen: imagen.id, titulo: "", destino: null }],
    });
    const { version } = await disenos.guardar(user, org, {
      diseno,
      version: null,
    });
    await disenos.guardarComo(user, org, "Con banner");
    // El borrador deja de usarla y se publica (que limpia las sin uso).
    const { version: otra } = await disenos.guardar(user, org, {
      diseno: disenoInicial(randomUUID),
      version,
    });
    await disenos.publicar(user, org, otra);
    expect(
      await db.catalogDesignImage.count({ where: { id: imagen.id } }),
    ).toBe(1);
  });
});
