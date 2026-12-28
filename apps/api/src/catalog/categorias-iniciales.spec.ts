import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  type Rubro,
} from "@gestion/contracts";

import type { PrismaService } from "../prisma/prisma.service";
import { CatalogService } from "./catalog.service";
import {
  CATEGORIAS_DE_COMERCIO,
  CATEGORIAS_DE_FARMACIA,
  CATEGORIAS_DE_PANALERA,
  CATEGORIAS_DE_OPTICA,
  CATEGORIAS_DE_VETERINARIA,
  categoriasIniciales,
} from "./categorias-iniciales";

const sinUso = {
  products: 0,
  children: 0,
  offerTargets: 0,
  stockMinimos: 0,
  reglasRedondeo: 0,
};
const deFarmacia = () =>
  CATEGORIAS_DE_FARMACIA.map((name, i) => ({
    id: `f${i}`,
    name,
    active: true,
    icon: "auto",
    color: "auto",
    parentId: null as string | null,
    matchingTerms: [] as string[],
    matchingEnabled: false,
    _count: { ...sinUso },
  }));

function servicio(rubro: Rubro, existentes: { name: string }[]) {
  let n = 0;
  const creadas: { name: string; parentId: string | null }[] = [];
  const tx = {
    $executeRaw: jest.fn(),
    category: {
      findMany: jest.fn().mockResolvedValue(existentes),
      updateMany: jest.fn(),
      update: jest.fn(),
      create: jest.fn(
        ({ data }: { data: { name: string; parentId: string | null } }) => {
          creadas.push(data);
          return Promise.resolve({ id: `n${n++}`, name: data.name });
        },
      ),
    },
    auditLog: { create: jest.fn() },
  };
  const prisma = {
    category: { findMany: jest.fn().mockResolvedValue(existentes) },
    organization: { findUniqueOrThrow: jest.fn().mockResolvedValue({ rubro }) },
    $transaction: jest.fn((hacer: (t: typeof tx) => unknown) => hacer(tx)),
  };
  const catalogo = new CatalogService(prisma as unknown as PrismaService);
  jest.spyOn(catalogo, "assertPermission").mockResolvedValue(undefined);
  return { catalogo, tx, prisma, creadas };
}

const todas = CATEGORIAS_DE_PANALERA.flatMap((c) => [
  c,
  ...(c.subcategorias ?? []),
]);
const SUELTAS = [
  "Pañales",
  "Toallitas húmedas",
  "Higiene del bebé",
  "Cremas y óleos",
  "Leches y alimentación",
  "Mamaderas y chupetes",
  "Ropa de bebé",
  "Juguetes y accesorios",
  "Mamá y maternidad",
  "Pañales para adultos",
  "Higiene personal",
  "Perfumería",
];
/** Como salían las pañaleras antes de SISTEMA-194: doce, todas principales. */
const sueltas = () =>
  SUELTAS.map((name, i) => ({ ...deFarmacia()[0]!, id: `p${i}`, name })) as {
    id: string;
    name: string;
    active: boolean;
    parentId: string | null;
    _count: typeof sinUso;
  }[];

describe("categorías iniciales por rubro (SISTEMA-189)", () => {
  it("la pañalera arranca con las suyas, con íconos y colores que existen", () => {
    const nombres = todas.map((c) => c.name);
    expect(nombres).toContain("Pañales");
    expect(nombres).not.toContain("Medicamentos");
    expect(new Set(nombres).size).toBe(nombres.length);
    for (const { icon, color } of todas) {
      expect(CATEGORY_ICONS).toContain(icon);
      expect(CATEGORY_COLORS).toContain(color);
    }
    expect(categoriasIniciales("FARMACIA").map((c) => c.name)).toEqual([
      ...CATEGORIAS_DE_FARMACIA,
    ]);
  });

  it("la veterinaria arranca con las suyas (SISTEMA-202)", async () => {
    const suyas = CATEGORIAS_DE_VETERINARIA.flatMap((c) => [
      c,
      ...(c.subcategorias ?? []),
    ]);
    const nombres = suyas.map((c) => c.name);
    expect(new Set(nombres).size).toBe(nombres.length);
    for (const { icon, color } of suyas) {
      expect(CATEGORY_ICONS).toContain(icon);
      expect(CATEGORY_COLORS).toContain(color);
    }
    const { catalogo } = servicio("VETERINARIA", []);
    const { categories } = await catalogo.ensureDefaultCategories("u", "o");
    expect(categories.map((c) => c.name)).toEqual(nombres);
    // Una que pasó de farmacia sin haber usado sus categorías también.
    const cambiada = servicio("VETERINARIA", deFarmacia());
    await cambiada.catalogo.ensureDefaultCategories("u", "o");
    expect(cambiada.creadas.map((c) => c.name)).toContain("Alimentos");
  });

  it("la óptica arranca con las suyas (SISTEMA-206)", async () => {
    const suyas = CATEGORIAS_DE_OPTICA.flatMap((c) => [
      c,
      ...(c.subcategorias ?? []),
    ]);
    const nombres = suyas.map((c) => c.name);
    expect(new Set(nombres).size).toBe(nombres.length);
    for (const { icon, color } of suyas) {
      expect(CATEGORY_ICONS).toContain(icon);
      expect(CATEGORY_COLORS).toContain(color);
    }
    const { catalogo } = servicio("OPTICA", []);
    const { categories } = await catalogo.ensureDefaultCategories("u", "o");
    expect(categories.map((c) => c.name)).toEqual(nombres);
  });

  it("un comercio general arranca con las suyas, sin nada de farmacia (SISTEMA-215)", async () => {
    const suyas = CATEGORIAS_DE_COMERCIO.flatMap((c) => [
      c,
      ...(c.subcategorias ?? []),
    ]);
    const nombres = suyas.map((c) => c.name);
    expect(new Set(nombres).size).toBe(nombres.length);
    expect(nombres.join()).not.toMatch(/medicament|dermo|suplement/i);
    for (const { icon, color } of suyas) {
      expect(CATEGORY_ICONS).toContain(icon);
      expect(CATEGORY_COLORS).toContain(color);
    }
    const nuevo = servicio("COMERCIO", []);
    const { categories } = await nuevo.catalogo.ensureDefaultCategories(
      "u",
      "o",
    );
    expect(categories.map((c) => c.name)).toEqual(nombres);
    // El que ya existía con las de farmacia sin usar cambia solo: se archivan.
    const viejo = servicio("COMERCIO", deFarmacia());
    await viejo.catalogo.ensureDefaultCategories("u", "o");
    expect(viejo.creadas.map((c) => c.name)).toEqual(nombres);
    expect(viejo.tx.category.updateMany).toHaveBeenCalledTimes(1);
  });

  it("pocas principales: lo parecido va como subcategoría (SISTEMA-194)", () => {
    for (const rubro of [
      "FARMACIA",
      "PANALERA",
      "VETERINARIA",
      "OPTICA",
      "COMERCIO",
    ] as const)
      expect(categoriasIniciales(rubro).length).toBeLessThanOrEqual(10);
    const adentro = (nombre: string) =>
      CATEGORIAS_DE_PANALERA.find((c) => c.name === nombre)?.subcategorias?.map(
        (c) => c.name,
      );
    expect(adentro("Higiene")).toEqual([
      "Higiene del bebé",
      "Higiene personal",
    ]);
    expect(adentro("Pañales")).toEqual([
      "Pañales para bebé",
      "Pañales para adultos",
    ]);
    expect(adentro("Cremas y óleos")).toEqual(["Protección solar"]);
  });

  it("crea las del rubro en una empresa nueva, cada una en su lugar", async () => {
    const { catalogo, tx, creadas } = servicio("PANALERA", []);
    const { categories } = await catalogo.ensureDefaultCategories("u", "o");
    expect(categories.map((c) => c.name)).toEqual(todas.map((c) => c.name));
    const id = (nombre: string) =>
      categories.find((c) => c.name === nombre)!.id;
    const madre = (nombre: string) =>
      creadas.find((c) => c.name === nombre)!.parentId;
    expect(creadas.filter((c) => !c.parentId)).toHaveLength(
      CATEGORIAS_DE_PANALERA.length,
    );
    expect(madre("Higiene personal")).toBe(id("Higiene"));
    expect(madre("Pañales para bebé")).toBe(id("Pañales"));
    expect(madre("Protección solar")).toBe(id("Cremas y óleos"));
    expect(tx.category.updateMany).not.toHaveBeenCalled();
  });

  it("cambia las de farmacia que una pañalera nunca usó: archiva, no borra", async () => {
    const { catalogo, tx } = servicio("PANALERA", deFarmacia());
    const { categories } = await catalogo.ensureDefaultCategories("u", "o");
    expect(categories).toHaveLength(todas.length);
    // Perfumería e Higiene sirven en los dos rubros: quedan las que estaban.
    expect(categories).toContainEqual({ id: "f2", name: "Perfumería" });
    expect(categories).toContainEqual({ id: "f5", name: "Higiene" });
    expect(tx.category.updateMany).toHaveBeenCalledWith({
      where: {
        organizationId: "o",
        id: { in: ["f0", "f1", "f3", "f4"] },
      },
      data: { active: false },
    });
  });

  it("acomoda las doce sueltas de una pañalera que ya existía, con sus productos", async () => {
    const existentes = sueltas();
    existentes[10]!._count.products = 8;
    // La Higiene de farmacia que había quedado archivada vuelve a servir.
    existentes.push({
      ...existentes[0]!,
      id: "vieja",
      name: "Higiene",
      active: false,
    });
    const { catalogo, tx, creadas } = servicio("PANALERA", existentes);
    const { categories } = await catalogo.ensureDefaultCategories("u", "o");
    expect(categories.map((c) => c.name).sort()).toEqual(
      todas.map((c) => c.name).sort(),
    );
    const cambios = Object.fromEntries(
      tx.category.update.mock.calls.map(
        ([{ where, data }]: [{ where: { id: string }; data: object }]) => [
          where.id,
          data,
        ],
      ),
    );
    expect(cambios).toEqual({
      vieja: expect.objectContaining({ active: true, parentId: null }),
      p2: { parentId: "vieja", active: true },
      p10: { parentId: "vieja", active: true },
      p9: { parentId: "p0", active: true },
    });
    expect(creadas.map((c) => c.name)).toEqual([
      "Pañales para bebé",
      "Protección solar",
    ]);
    expect(tx.category.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledTimes(4);
  });

  it("no las acomoda si cambió alguna o si una tiene oferta, mínimo o redondeo", async () => {
    const conOferta = sueltas();
    conOferta[0]!._count.offerTargets = 1;
    const anidada = sueltas();
    anidada[4]!.parentId = "p5";
    for (const existentes of [conOferta, anidada]) {
      const { catalogo, tx } = servicio("PANALERA", existentes);
      const { categories } = await catalogo.ensureDefaultCategories("u", "o");
      expect(categories).toHaveLength(12);
      expect(tx.category.update).not.toHaveBeenCalled();
      expect(tx.category.create).not.toHaveBeenCalled();
    }
    const renombrada = sueltas();
    renombrada[3]!.name = "Cremas";
    const otra = servicio("PANALERA", renombrada);
    await otra.catalogo.ensureDefaultCategories("u", "o");
    const comercio = servicio("COMERCIO", sueltas());
    await comercio.catalogo.ensureDefaultCategories("u", "o");
    for (const { prisma } of [otra, comercio])
      expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("no toca nada si alguna está en uso", async () => {
    const enUso = deFarmacia();
    enUso[3]!._count.products = 1;
    const { catalogo, tx } = servicio("PANALERA", enUso);
    const { categories } = await catalogo.ensureDefaultCategories("u", "o");
    expect(categories.map((c) => c.name)).toEqual([...CATEGORIAS_DE_FARMACIA]);
    expect(tx.category.updateMany).not.toHaveBeenCalled();
    expect(tx.category.create).not.toHaveBeenCalled();
  });

  it("no toca nada si cambió alguna, ni las de una farmacia", async () => {
    const cambiada: (Omit<ReturnType<typeof deFarmacia>[number], "name"> & {
      name: string;
    })[] = deFarmacia();
    cambiada[0]!.name = "Remedios";
    const panalera = servicio("PANALERA", cambiada);
    await panalera.catalogo.ensureDefaultCategories("u", "o");
    expect(panalera.prisma.$transaction).not.toHaveBeenCalled();
    const farmacia = servicio("FARMACIA", deFarmacia());
    await farmacia.catalogo.ensureDefaultCategories("u", "o");
    expect(farmacia.prisma.$transaction).not.toHaveBeenCalled();
  });
});
