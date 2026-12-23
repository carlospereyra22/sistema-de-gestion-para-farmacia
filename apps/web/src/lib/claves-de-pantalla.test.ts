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

/**
 * Lo que contestó el servidor sí se comparte entre pantallas con la misma clave,
 * pero tiene que ser lo mismo: con otra forma, una leería lo de la otra mal.
 */
it("una clave de useRecordado guarda siempre lo mismo", () => {
  const raiz = join(import.meta.dirname, "..");
  const tipos = new Map<string, Set<string>>();
  for (const archivo of readdirSync(raiz, {
    recursive: true,
    encoding: "utf8",
  })) {
    if (!/\.tsx$/.test(archivo) || archivo.includes(".test.")) continue;
    const fuente = readFileSync(join(raiz, archivo), "utf8");
    for (const [, tipo = "", clave = ""] of fuente.matchAll(
      /\buseRecordado<((?:[^<>]|<[^<>]*>)*)>\(\s*(?:\/\/[^\n]*\s*)*"([^"]+)"/g,
    ))
      tipos.set(
        clave,
        (tipos.get(clave) ?? new Set()).add(tipo.replace(/\s+/g, " ").trim()),
      );
  }
  expect(tipos.size).toBeGreaterThan(40);
  expect(
    [...tipos].filter(([, distintos]) => distintos.size > 1).map(([c]) => c),
  ).toEqual([]);
});
