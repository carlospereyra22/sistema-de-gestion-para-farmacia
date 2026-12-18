import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { rutaDelAtajo, type Atajo } from "./chat";

const carpeta = new URL("../", import.meta.url);
const leer = (archivo: string) =>
  readFileSync(new URL(archivo, carpeta), "utf8");

/** Uno de cada tipo: un tipo nuevo sin su caso no compila. */
const ATAJOS: { [T in Atajo["tipo"]]: Extract<Atajo, { tipo: T }> } = {
  documento: {
    tipo: "documento",
    saleId: "s1",
    documento: "factura",
    etiqueta: "x",
  },
  busqueda: { tipo: "busqueda", q: "ibuprofeno", etiqueta: "x" },
  producto: { tipo: "producto", productId: "p1", etiqueta: "x" },
  ofertas: { tipo: "ofertas", q: "ibuprofeno", etiqueta: "x" },
  pedido: { tipo: "pedido", orderId: "o1", etiqueta: "x" },
  pedidos: { tipo: "pedidos", etiqueta: "x" },
  cuenta: { tipo: "cuenta", seccion: "todos", etiqueta: "x" },
  carrito: { tipo: "carrito", etiqueta: "x" },
  agregar: { tipo: "agregar", renglones: [], etiqueta: "x" },
};

describe("ningún botón queda sin destino", () => {
  // Las páginas que existen de verdad, leídas de las rutas del catálogo.
  const paginas = [...leer("catalogo.tsx").matchAll(/\bpath="([^"]+)"/g)]
    .map((m) => m[1]!)
    .filter((p) => !p.startsWith("/") && p !== "*")
    .map(
      (p) =>
        new RegExp(
          `^/f/${p.replace("/*", "(/.+)?").replace(/:[a-zA-Z]+/g, "[^/]+")}$`,
        ),
    );

  for (const conCatalogo of [true, false])
    it(`los botones del chat abren una página que existe (${conCatalogo ? "inicio con catálogo" : "inicio con diseño propio"})`, () => {
      expect(paginas.length).toBeGreaterThan(8);
      for (const atajo of Object.values(ATAJOS)) {
        const ruta = new URL(
          rutaDelAtajo("f", atajo, conCatalogo),
          "http://catalogo.test",
        );
        const existe =
          ruta.pathname === "/f" ||
          paginas.some((pagina) => pagina.test(ruta.pathname));
        expect(existe, `${atajo.tipo}: ${ruta.pathname}`).toBe(true);
        // El inicio sin catálogo no lee búsquedas: se perderían.
        if (!conCatalogo && ruta.pathname === "/f")
          expect([...ruta.searchParams.keys()], atajo.tipo).toEqual(["ver"]);
      }
    });

  it("las páginas enlazan al catálogo con rutaCatalogo, no al inicio", () => {
    const conInicioFijo = readdirSync(carpeta)
      .filter((a) => a.endsWith(".tsx") && !a.endsWith(".test.tsx"))
      .filter((a) => /to=\{`\/\$\{(contexto\.)?slug\}`\}/.test(leer(a)));
    expect(conInicioFijo).toEqual([]);
  });
});
