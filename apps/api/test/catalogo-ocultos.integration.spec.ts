import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";

import { AccountsService } from "../src/accounts/accounts.service";
import { AuditService } from "../src/audit/audit.service";
import { paginaDelListado } from "../src/catalogo-online/catalogo-listado";
import { conSubcategorias } from "../src/catalogo-online/catalogo-ocultos";
import {
  CatalogoPublicoService,
  productosVisibles,
} from "../src/catalogo-online/catalogo-publico.service";
import {
  consultaDeConteos,
  consultaDePagina,
  consultaDeTotal,
  condicionParaOcultar,
  type ConsultaParaOcultar,
  type FilaParaOcultar,
} from "../src/catalogo-online/productos-para-ocultar";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";

// Productos que la farmacia saca del catálogo online (SISTEMA-163), en un
// esquema aislado de gestion_dev que se borra al final.
describe("productos ocultos del catálogo online", () => {
  let db: PrismaService;
  let publico: CatalogoPublicoService;
  const schema = `catalogo_ocultos_${randomUUID().replaceAll("-", "")}`;
  const org = randomUUID();
  const otraOrg = randomUUID();
  const sucursal = randomUUID();
  const [raiz, hija, nieta, otra] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];
  const [bago, roemmers] = [randomUUID(), randomUUID()];
  const p: Record<string, string> = {};

  const producto = async (
    nombre: string,
    datos: { categoryId?: string; laboratoryId?: string } = {},
  ) => {
    const id = randomUUID();
    await db.product.create({
      data: { id, organizationId: org, name: nombre, ...datos },
    });
    p[nombre] = id;
    return id;
  };

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Sólo base local de desarrollo");
    url.searchParams.set("schema", schema);
    const result = spawnSync(
      process.execPath,
      [require.resolve("prisma/build/index.js"), "migrate", "deploy"],
      {
        env: { ...process.env, DATABASE_URL: url.toString() },
        timeout: 180000,
        stdio: "pipe",
      },
    );
    if (result.status !== 0)
      throw new Error("No se pudo preparar el esquema aislado");
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
    publico = new CatalogoPublicoService(
      db,
      new AccountsService(db, new AuditService(db)),
    );
    for (const [id, nombre] of [
      [org, "Farmacia"],
      [otraOrg, "Otra"],
    ] as const)
      await db.organization.create({
        data: { id, name: nombre, catalogEnabled: true },
      });
    await db.branch.create({
      data: { id: sucursal, organizationId: org, name: "Central", code: "C" },
    });
    await db.category.create({
      data: { id: raiz, organizationId: org, name: "Medicamentos" },
    });
    await db.category.create({
      data: {
        id: hija,
        organizationId: org,
        name: "Analgésicos",
        parentId: raiz,
      },
    });
    await db.category.create({
      data: {
        id: nieta,
        organizationId: org,
        name: "Ibuprofeno",
        parentId: hija,
      },
    });
    await db.category.create({
      data: { id: otra, organizationId: org, name: "Perfumería" },
    });
    // Una categoría de otra farmacia que cuelga del mismo id no cuenta.
    await db.category.create({
      data: { id: randomUUID(), organizationId: otraOrg, name: "Ajena" },
    });
    await db.laboratory.create({
      data: { id: bago, organizationId: org, name: "Bagó" },
    });
    await db.laboratory.create({
      data: { id: roemmers, organizationId: org, name: "Roemmers" },
    });
    await producto("Aspirina", { categoryId: raiz, laboratoryId: bago });
    await producto("Actron", { categoryId: hija, laboratoryId: roemmers });
    await producto("Ibupirac", { categoryId: nieta });
    await producto("Perfume", { categoryId: otra, laboratoryId: bago });
    await producto("Suelto");
    const blister = await producto("Actron blíster x10", { categoryId: otra });
    await db.product.create({
      data: {
        organizationId: org,
        name: "Actron caja x100",
        categoryId: otra,
        splitTargetProductId: blister,
        splitFactor: 10,
      },
    });
    p["Actron caja x100"] = (
      await db.product.findFirstOrThrow({
        where: { name: "Actron caja x100" },
      })
    ).id;
    await db.catalogSettings.create({
      data: {
        organizationId: org,
        slug: "ocultos",
        branchId: sucursal,
        published: true,
        displayName: "Ocultos",
      },
    });
  }, 240000);

  afterAll(async () => {
    if (/^catalogo_ocultos_[a-f0-9]{32}$/.test(schema))
      await db?.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await db?.$disconnect();
  }, 120000);

  const id = (nombre: string): string => {
    const encontrado = p[nombre];
    if (!encontrado) throw new Error(`Falta ${nombre}`);
    return encontrado;
  };
  const nombres = (ids: string[]) =>
    ids.map((id) => Object.keys(p).find((n) => p[n] === id)).sort();

  it("una categoría oculta se lleva todas sus subcategorías, sólo de la farmacia", async () => {
    expect((await conSubcategorias(db, org, [raiz])).sort()).toEqual(
      [raiz, hija, nieta].sort(),
    );
    expect(await conSubcategorias(db, otraOrg, [raiz])).toEqual([]);
    expect(await conSubcategorias(db, org, [])).toEqual([]);
  });

  it("los blísteres de cajas abiertas se ocultan de entrada", async () => {
    const catalogo = await publico.catalogo("ocultos");
    expect(catalogo.hideOpenedBoxUnits).toBe(true);
    const { ids } = await paginaDelListado(
      db,
      catalogo,
      { conStock: false },
      { desde: 0, cantidad: 100 },
    );
    expect(nombres(ids)).not.toContain("Actron blíster x10");
    expect(nombres(ids)).toContain("Actron caja x100");
  });

  it("el catálogo público aplica categorías, laboratorios y productos ocultos", async () => {
    await db.catalogSettings.update({
      where: { organizationId: org },
      data: {
        hiddenCategoryIds: [hija],
        hiddenLaboratoryIds: [bago],
        hiddenProductIds: [id("Suelto")],
        hideOpenedBoxUnits: false,
      },
    });
    const catalogo = await publico.catalogo("ocultos");
    // Llega con el árbol: la nieta también.
    expect([...catalogo.hiddenCategoryIds].sort()).toEqual(
      [hija, nieta].sort(),
    );
    const { ids } = await paginaDelListado(
      db,
      catalogo,
      { conStock: false },
      { desde: 0, cantidad: 100 },
    );
    expect(nombres(ids)).toEqual(["Actron blíster x10", "Actron caja x100"]);
  });

  it("el diálogo busca en el servidor y su 'sólo ocultos' coincide con el catálogo (SISTEMA-180)", async () => {
    const pagina = async (consulta: Omit<ConsultaParaOcultar, "limite">) => {
      const condicion = condicionParaOcultar(org, { ...consulta, limite: 60 });
      const [filas, [cuenta]] = await Promise.all([
        db.$queryRaw<FilaParaOcultar[]>(consultaDePagina(org, condicion, 60)),
        db.$queryRaw<{ total: number }[]>(consultaDeTotal(condicion)),
      ]);
      expect(cuenta?.total).toBe(filas.length);
      return filas;
    };
    const sinOcultar = {
      productIds: [],
      categoryIds: [],
      laboratoryIds: [],
      hideOpenedBoxUnits: false,
    };
    // Sin nada oculto: todos los activos, en orden, con su blíster marcado.
    const todos = await pagina({ ocultos: sinOcultar });
    expect(todos.map(({ name }) => name)).toEqual(
      Object.keys(p).sort((a, b) => (a < b ? -1 : 1)),
    );
    expect(
      todos.filter(({ esBlister }) => esBlister).map(({ name }) => name),
    ).toEqual(["Actron blíster x10"]);
    expect(await pagina({ ocultos: sinOcultar, soloOcultos: true })).toEqual(
      [],
    );
    // Filtros: la categoría llega con sus subcategorías, el laboratorio solo.
    expect(
      nombres(
        (await pagina({ ocultos: sinOcultar, categoryIds: [hija, nieta] })).map(
          ({ id }) => id,
        ),
      ),
    ).toEqual(["Actron", "Ibupirac"]);
    expect(
      nombres(
        (await pagina({ ocultos: sinOcultar, laboratoryId: bago })).map(
          ({ id }) => id,
        ),
      ),
    ).toEqual(["Aspirina", "Perfume"]);
    expect(
      (await pagina({ ocultos: sinOcultar, texto: "ÁSPIR" })).map(
        ({ name }) => name,
      ),
    ).toEqual(["Aspirina"]);

    const casos = [
      { hideOpenedBoxUnits: true },
      { hiddenProductIds: [id("Aspirina"), id("Suelto")] },
      { hiddenCategoryIds: [raiz, hija, nieta] },
      {
        hiddenCategoryIds: [otra],
        hiddenLaboratoryIds: [roemmers],
        hiddenProductIds: [id("Ibupirac")],
        hideOpenedBoxUnits: true,
      },
    ];
    for (const caso of casos) {
      const visibles = await db.product.findMany({
        where: {
          ...productosVisibles({
            organizationId: org,
            branchId: sucursal,
            showPrescription: false,
            ...caso,
          }),
          id: { in: Object.values(p) },
        },
        select: { id: true },
      });
      const vistos = new Set(visibles.map(({ id }) => id));
      const ocultos = await pagina({
        soloOcultos: true,
        ocultos: {
          productIds: caso.hiddenProductIds ?? [],
          categoryIds: caso.hiddenCategoryIds ?? [],
          laboratoryIds: caso.hiddenLaboratoryIds ?? [],
          hideOpenedBoxUnits: caso.hideOpenedBoxUnits ?? false,
        },
      });
      expect(nombres(ocultos.map(({ id }) => id))).toEqual(
        nombres(Object.values(p).filter((id) => !vistos.has(id))),
      );
    }

    // Un inactivo se ve sólo si quedó oculto a mano; los conteos también.
    await db.product.update({
      where: { id: id("Perfume") },
      data: { active: false },
    });
    expect(
      (await pagina({ ocultos: sinOcultar })).map(({ name }) => name),
    ).not.toContain("Perfume");
    const conPerfume = { ...sinOcultar, productIds: [id("Perfume")] };
    expect(
      (await pagina({ ocultos: conPerfume })).map(({ name }) => name),
    ).toContain("Perfume");
    const conteos = async (productIds: string[]) =>
      Object.fromEntries(
        (
          await db.$queryRaw<{ tipo: string; id: string; cantidad: number }[]>(
            consultaDeConteos(org, productIds),
          )
        ).map(({ tipo, id, cantidad }) => [`${tipo}:${id}`, cantidad]),
      );
    expect(await conteos([])).toEqual({
      [`categoria:${raiz}`]: 1,
      [`categoria:${hija}`]: 1,
      [`categoria:${nieta}`]: 1,
      [`categoria:${otra}`]: 2,
      [`laboratorio:${bago}`]: 1,
      [`laboratorio:${roemmers}`]: 1,
    });
    expect((await conteos([id("Perfume")]))[`laboratorio:${bago}`]).toBe(2);
    await db.product.update({
      where: { id: id("Perfume") },
      data: { active: true },
    });
  });

  it("el listado en SQL oculta lo mismo que productosVisibles", async () => {
    const todos = Object.values(p);
    const casos = [
      {},
      { hideOpenedBoxUnits: true },
      { hiddenProductIds: [id("Aspirina"), id("Suelto")] },
      { hiddenCategoryIds: [raiz, hija, nieta] },
      { hiddenLaboratoryIds: [bago, roemmers] },
      {
        hiddenCategoryIds: [otra],
        hiddenLaboratoryIds: [roemmers],
        hiddenProductIds: [id("Ibupirac")],
        hideOpenedBoxUnits: true,
      },
    ];
    for (const ocultos of casos) {
      const catalogo = {
        organizationId: org,
        branchId: sucursal,
        showPrescription: false,
        ...ocultos,
      };
      const esperados = await db.product.findMany({
        // El `id` de quien lo combina no pisa lo oculto.
        where: { ...productosVisibles(catalogo), id: { in: todos } },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: { id: true },
      });
      expect(
        (
          await paginaDelListado(
            db,
            catalogo,
            { conStock: false, grupos: [todos] },
            { desde: 0, cantidad: 100 },
          )
        ).ids,
      ).toEqual(esperados.map(({ id }) => id));
    }
  });
});
