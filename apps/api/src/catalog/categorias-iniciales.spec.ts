import { CATEGORY_COLORS, CATEGORY_ICONS } from "@gestion/contracts";

import type { PrismaService } from "../prisma/prisma.service";
import { CatalogService } from "./catalog.service";
import {
  CATEGORIAS_DE_FARMACIA,
  CATEGORIAS_DE_PANALERA,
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

function servicio(
  rubro: "FARMACIA" | "PANALERA" | "COMERCIO",
  existentes: { name: string }[],
) {
  let n = 0;
  const tx = {
    $executeRaw: jest.fn(),
    category: {
      findMany: jest.fn().mockResolvedValue(existentes),
      updateMany: jest.fn(),
      create: jest.fn(({ data }: { data: { name: string } }) =>
        Promise.resolve({ id: `n${n++}`, name: data.name }),
      ),
    },
  };
  const prisma = {
    category: { findMany: jest.fn().mockResolvedValue(existentes) },
    organization: { findUniqueOrThrow: jest.fn().mockResolvedValue({ rubro }) },
    $transaction: jest.fn((hacer: (t: typeof tx) => unknown) => hacer(tx)),
  };
  const catalogo = new CatalogService(prisma as unknown as PrismaService);
  jest.spyOn(catalogo, "assertPermission").mockResolvedValue(undefined);
  return { catalogo, tx, prisma };
}

describe("categorías iniciales por rubro (SISTEMA-189)", () => {
  it("la pañalera arranca con las suyas, con íconos y colores que existen", () => {
    const nombres = categoriasIniciales("PANALERA").map((c) => c.name);
    expect(nombres).toContain("Pañales");
    expect(nombres).not.toContain("Medicamentos");
    expect(new Set(nombres).size).toBe(nombres.length);
    for (const { icon, color } of CATEGORIAS_DE_PANALERA) {
      expect(CATEGORY_ICONS).toContain(icon);
      expect(CATEGORY_COLORS).toContain(color);
    }
    expect(categoriasIniciales("FARMACIA").map((c) => c.name)).toEqual([
      ...CATEGORIAS_DE_FARMACIA,
    ]);
  });

  it("crea las del rubro en una empresa nueva", async () => {
    const { catalogo, tx } = servicio("PANALERA", []);
    const { categories } = await catalogo.ensureDefaultCategories("u", "o");
    expect(categories.map((c) => c.name)).toEqual(
      CATEGORIAS_DE_PANALERA.map((c) => c.name),
    );
    expect(tx.category.updateMany).not.toHaveBeenCalled();
  });

  it("cambia las de farmacia que una pañalera nunca usó: archiva, no borra", async () => {
    const { catalogo, tx } = servicio("PANALERA", deFarmacia());
    const { categories } = await catalogo.ensureDefaultCategories("u", "o");
    expect(categories).toHaveLength(CATEGORIAS_DE_PANALERA.length);
    // Perfumería sirve en los dos rubros: queda la que estaba.
    expect(categories).toContainEqual({ id: "f2", name: "Perfumería" });
    expect(tx.category.updateMany).toHaveBeenCalledWith({
      where: {
        organizationId: "o",
        id: { in: ["f0", "f1", "f3", "f4", "f5"] },
      },
      data: { active: false },
    });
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
