import type { BaseDisenoCatalogo, DisenoCatalogo } from "@gestion/contracts";
import { describe, expect, it } from "vitest";

import { disenoDeBase, NOMBRE_DE_BASE } from "./catalogo-diseno";
import { DISENO_BASICO } from "./catalogo-diseno-basico";

const BASES = Object.keys(NOMBRE_DE_BASE) as BaseDisenoCatalogo[];
let n = 0;
const nuevoId = () => `id-${++n}`;
const actual = {
  ...DISENO_BASICO,
  encabezado: { ...DISENO_BASICO.encabezado, menu: [] },
  secciones: [],
} as DisenoCatalogo;
const DE_FARMACIA =
  /farmacia|medicament|receta|dermocosm|vitamin|ibuprof|médic|vichy|roche|bag[oó]|eucerin|rutina/i;

describe("diseños de partida por rubro (SISTEMA-194)", () => {
  it.each(BASES)("%s: la farmacia lo recibe como siempre", (base) => {
    n = 0;
    const antes = disenoDeBase(base, actual, nuevoId);
    n = 0;
    expect(disenoDeBase(base, actual, nuevoId, "FARMACIA")).toEqual(antes);
  });

  it.each(
    BASES.flatMap((base) =>
      (["PANALERA", "VETERINARIA", "OPTICA"] as const).map((rubro) => ({
        base,
        rubro,
      })),
    ),
  )("$base: $rubro no arranca con nada de farmacia", ({ base, rubro }) => {
    const diseno = disenoDeBase(base, actual, nuevoId, rubro);
    expect(JSON.stringify(diseno)).not.toMatch(DE_FARMACIA);
    // Ni con lo del otro rubro.
    expect(JSON.stringify(diseno)).not.toMatch(
      rubro === "PANALERA"
        ? /mascota|perro|gato|armaz/i
        : rubro === "OPTICA"
          ? /mascota|perro|gato|beb[eé]|pañal/i
          : /beb[eé]|pañal|armaz/i,
    );
    // Tiene las mismas secciones, con lo suyo, y los ejemplos prendidos.
    expect(diseno.secciones.map((s) => s.tipo)).toEqual(
      disenoDeBase(base, actual, nuevoId).secciones.map((s) => s.tipo),
    );
    expect(diseno.ejemplos).toEqual({ banners: true, avisos: true });
    // Ninguna tarjeta repetida dentro de una misma sección.
    for (const s of diseno.secciones)
      if (s.tipo === "MOSAICO") {
        const titulos = s.items.map((i) => i.titulo);
        expect(new Set(titulos).size).toBe(titulos.length);
      }
  });

  it.each(BASES)("%s: a un comercio no se le inventa qué vende", (base) => {
    const diseno = disenoDeBase(base, actual, nuevoId, "COMERCIO");
    const texto = JSON.stringify(diseno);
    expect(texto).not.toMatch(DE_FARMACIA);
    expect(texto).not.toMatch(/bebé|"SEARCH"/);
    // Sin esas secciones, los productos se ven igual desde el inicio.
    expect(diseno.secciones.some((s) => s.tipo === "CATALOGO")).toBe(true);
  });

  it("Tienda: desde el menú de la cuenta se llega al Catálogo (SISTEMA-216)", () => {
    for (const rubro of ["FARMACIA", "PANALERA", "COMERCIO"] as const)
      expect(
        disenoDeBase("TIENDA", actual, nuevoId, rubro).encabezado.enMenuCuenta,
      ).toEqual(["CATALOGO", "PRODUCTOS", "JUEGOS"]);
  });

  it("los títulos en mayúsculas siguen en mayúsculas", () => {
    const tienda = disenoDeBase("TIENDA", actual, nuevoId, "PANALERA");
    const mosaico = tienda.secciones.find((s) => s.tipo === "MOSAICO");
    expect(mosaico?.tipo === "MOSAICO" && mosaico.items[0]!.titulo).toBe(
      "PAÑALES",
    );
  });
});
