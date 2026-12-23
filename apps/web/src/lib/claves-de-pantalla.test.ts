import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/**
 * Lo que se deja puesto en una pantalla se recuerda por su clave: si dos
 * archivos usan la misma, lo buscado en uno aparece en el otro (SISTEMA-194).
 */
it("cada clave de useEnPantalla es de una sola pantalla", () => {
  const raiz = join(import.meta.dirname, "..");
  const usos = new Map<string, Set<string>>();
  for (const archivo of readdirSync(raiz, {
    recursive: true,
    encoding: "utf8",
  })) {
    if (!/\.tsx?$/.test(archivo) || archivo.includes(".test.")) continue;
    const fuente = readFileSync(join(raiz, archivo), "utf8");
    for (const [, funcion, clave] of fuente.matchAll(
      /\b(useEnPantalla|useMarcaEnPantalla|useBorrador)(?:<[^;]*?>)?\(\s*["`]([^"`]+)["`]/g,
    )) {
      const uso = `${funcion}:${clave}`;
      usos.set(uso, (usos.get(uso) ?? new Set()).add(archivo));
    }
  }
  // Que la búsqueda no deje de encontrarlas sin que nadie se entere.
  expect(usos.size).toBeGreaterThan(150);
  expect(
    [...usos].filter(([, archivos]) => archivos.size > 1).map(([uso]) => uso),
  ).toEqual([]);
});
