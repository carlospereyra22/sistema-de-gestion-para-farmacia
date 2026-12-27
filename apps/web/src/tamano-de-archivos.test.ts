import { readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { expect, it } from "vitest";

// Desde 500 KB, Babel avisa en la consola y deja de acomodar el código; antes de
// llegar ahí el archivo ya es difícil de mantener (SISTEMA-210).
const MAXIMO_KB = 480;

it("ningún archivo de la web es tan grande que haya que partirlo", () => {
  const carpeta = fileURLToPath(new URL(".", import.meta.url));
  const grandes = readdirSync(carpeta, { recursive: true, encoding: "utf8" })
    .filter((archivo) => /\.tsx?$/.test(archivo))
    .map((archivo) => ({
      archivo,
      kb: Math.round(statSync(join(carpeta, archivo)).size / 1024),
    }))
    .filter(({ kb }) => kb > MAXIMO_KB);
  expect(grandes).toEqual([]);
});
