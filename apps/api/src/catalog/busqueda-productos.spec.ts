import { Prisma } from "@prisma/client";

import {
  claveDeLote,
  condicionDeOfertas,
  consultasDeBusqueda,
  escaparLike,
  normalizarBusqueda,
  paginaPedida,
  palabrasDeBusqueda,
} from "./busqueda-productos";

const texto = (sql: Prisma.Sql) => sql.sql.replace(/\s+/g, " ");

describe("búsqueda de productos en el servidor (SISTEMA-177)", () => {
  it("normaliza como la web: sin acentos y en minúsculas", () => {
    expect(normalizarBusqueda("Ibuprofeno ÁCIDO Pañal")).toBe(
      "ibuprofeno acido panal",
    );
  });

  it("separa palabras sin repetir y como mucho 8", () => {
    expect(
      palabrasDeBusqueda("  Amoxicilina   SAVANT 500 amoxicilina "),
    ).toEqual(["amoxicilina", "savant", "500"]);
    expect(palabrasDeBusqueda("a b c d e f g h i j")).toHaveLength(8);
    expect(palabrasDeBusqueda(undefined)).toEqual([]);
  });

  it("escapa los comodines de LIKE", () => {
    expect(escaparLike("50%_a\\b")).toBe("50\\%\\_a\\\\b");
  });

  it("lee el lote como la web: sin espacios, guiones ni barras", () => {
    expect(claveDeLote("L-23 04/B")).toBe("l2304b");
  });

  it("acota la página y su tamaño", () => {
    expect(paginaPedida()).toEqual({ numero: 1, tamano: 10, desde: 0 });
    expect(paginaPedida(3, 50)).toEqual({ numero: 3, tamano: 50, desde: 100 });
    expect(paginaPedida(0, 1000)).toEqual({ numero: 1, tamano: 100, desde: 0 });
  });

  it("con texto, usa una condición por palabra y ordena después de filtrar", () => {
    const { pagina, total } = consultasDeBusqueda({
      organizationId: "00000000-0000-4000-8000-000000000001",
      filtros: { texto: "amoxi 500" },
      ahora: new Date(0),
      pagina: paginaPedida(),
    });
    expect(texto(pagina)).toContain("WITH c AS MATERIALIZED");
    expect(texto(pagina).match(/"textoBusqueda" LIKE/g)).toHaveLength(2);
    expect(pagina.values).toEqual(expect.arrayContaining(["%amoxi%", "%500%"]));
    expect(texto(total)).toContain("count(*)");
  });

  it("sin texto recorre por nombre y sin sucursal no mira stock", () => {
    const { pagina } = consultasDeBusqueda({
      organizationId: "00000000-0000-4000-8000-000000000001",
      filtros: { stock: "out" },
      ahora: new Date(0),
      pagina: paginaPedida(),
    });
    expect(texto(pagina)).not.toContain("MATERIALIZED");
    expect(texto(pagina)).not.toContain("ProductLot");
    expect(texto(pagina)).toContain("ORDER BY p.name, p.id");
  });

  it("con sucursal suma el stock y filtra lotes con stock", () => {
    const { pagina } = consultasDeBusqueda({
      organizationId: "00000000-0000-4000-8000-000000000001",
      branchId: "00000000-0000-4000-8000-000000000002",
      filtros: { stock: "low", vencimiento: "expired", lote: "L-1" },
      ahora: new Date(0),
      pagina: paginaPedida(),
    });
    const sql = texto(pagina);
    expect(sql).toContain("s.fisico > 0 AND s.vendible <=");
    expect(sql).toContain("l.quantity > 0");
    expect(sql).toContain('l."expiresAt" <');
    expect(pagina.values).toContain("%l1%");
  });

  it("arma la oferta con inclusiones, exclusiones y tipo de producto", () => {
    const sql = condicionDeOfertas([
      {
        productKind: "MEDICATION",
        allProducts: false,
        targets: [
          {
            kind: "CATEGORY",
            id: "c",
            exclude: false,
            categoryIds: ["c", "c2"],
          },
          { kind: "PRODUCT", id: "x", exclude: true },
        ],
      },
    ]);
    expect(texto(sql)).toContain('p."isMedication"');
    expect(texto(sql)).toContain('p."categoryId" = ANY');
    expect(texto(sql)).toContain("AND NOT");
    expect(sql.values).toEqual([["c", "c2"], ["x"]]);
    expect(texto(condicionDeOfertas([]))).toBe("FALSE");
  });
});
