import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ListaEquivalentes } from "./equivalentes-medicamento";

describe("lista de equivalentes", () => {
  it("muestra los grupos, el stock propio y el mejor precio por unidad", () => {
    const html = renderToStaticMarkup(
      <ListaEquivalentes
        onElegir={() => undefined}
        datos={{
          principioActivo: "dipirona",
          composicionAbierta: false,
          equivalentes: [
            {
              itemId: "a",
              nombre: "NOVEMINA",
              presentacion: "comp.x 40",
              laboratorio: "Lazar",
              forma: "Comprimidos",
              concentracion: "",
              unidades: 40,
              dosisConfirmada: true,
              aviso: null,
              precioMinor: "2878600",
              precioPorUnidadMinor: "71965",
              producto: {
                id: "p",
                nombre: "NOVEMINA",
                precioMinor: null,
                stock: 3,
              },
            },
          ],
          mismaDroga: [],
        }}
      />,
    );
    expect(html).toContain("Equivalentes");
    expect(html).toContain("NOVEMINA");
    expect(html).toContain("3 en stock");
    expect(html).toContain("Mejor $/u");
    expect(html).toContain("Elegir");
    expect(html).not.toContain("Otros con dipirona");
  });

  it("separa lo que falta confirmar y no compara precios con otras dosis", () => {
    const fila = {
      itemId: "a",
      nombre: "",
      presentacion: "comp.x 10",
      laboratorio: "Lab",
      forma: "Comprimidos",
      concentracion: "",
      dosisConfirmada: true,
      aviso: null,
      unidades: 10,
      precioMinor: "100000",
      precioPorUnidadMinor: "10000",
      producto: null,
    };
    const html = renderToStaticMarkup(
      <ListaEquivalentes
        filtroInicial="todos"
        referenciaPorUnidad="20000"
        datos={{
          principioActivo: "dipirona",
          composicionAbierta: false,
          equivalentes: [
            {
              ...fila,
              itemId: "b",
              nombre: "SIN DOSIS",
              dosisConfirmada: false,
              aviso: "Dosis no informada: confirmá la concentración.",
            },
          ],
          mismaDroga: [{ ...fila, itemId: "c", nombre: "JARABE" }],
        }}
      />,
    );
    // Todos los grupos arrancan abiertos, también "Para confirmar".
    expect(html).toContain("Para confirmar");
    expect(html).toContain("SIN DOSIS");
    expect(html).toContain("Otros con dipirona");
    expect(html).toContain("JARABE");
    expect(html).not.toContain("Mejor $/u");
    expect(html).not.toContain("−50%");
  });

  it("en fórmulas abiertas titula productos relacionados", () => {
    const html = renderToStaticMarkup(
      <ListaEquivalentes
        filtroInicial="todos"
        datos={{
          principioActivo: "vit.+minerales",
          composicionAbierta: true,
          equivalentes: [],
          mismaDroga: [
            {
              itemId: "c",
              nombre: "CENTRUM",
              presentacion: "comp.x 30",
              laboratorio: "Haleon",
              forma: "Comprimidos",
              concentracion: "",
              dosisConfirmada: true,
              aviso: null,
              unidades: 30,
              precioMinor: "100000",
              precioPorUnidadMinor: "3333",
              producto: null,
            },
          ],
        }}
      />,
    );
    expect(html).toContain("Productos relacionados");
    expect(html).not.toContain("Otros con vit.");
  });

  it("arranca en Con stock y esconde lo que no se puede vender", () => {
    const html = renderToStaticMarkup(
      <ListaEquivalentes
        datos={{
          principioActivo: "dipirona",
          composicionAbierta: false,
          equivalentes: [],
          mismaDroga: [
            {
              itemId: "c",
              nombre: "NO CARGADO",
              presentacion: "comp.x 10",
              laboratorio: "Lab",
              forma: "Comprimidos",
              concentracion: "",
              dosisConfirmada: true,
              aviso: null,
              unidades: 10,
              precioMinor: "100000",
              precioPorUnidadMinor: "10000",
              producto: null,
            },
          ],
        }}
      />,
    );
    expect(html).toMatch(/aria-checked="true"[^>]*>Con stock/);
    expect(html).not.toContain("NO CARGADO");
    expect(html).toContain("Ninguna alternativa tiene stock en esta sucursal.");
  });
});

describe("equivalentes por tamaño", () => {
  const alternativa = (
    itemId: string,
    unidades: number,
    precioPorU: string,
  ) => ({
    itemId,
    nombre: `ACTRON x ${unidades}`,
    presentacion: `caps.x ${unidades}`,
    laboratorio: "Bayer",
    forma: "Cápsulas",
    concentracion: "400 mg",
    dosisConfirmada: true,
    aviso: null,
    unidades,
    precioMinor: String(Number(precioPorU) * unidades),
    precioPorUnidadMinor: precioPorU,
    producto: {
      id: `p-${itemId}`,
      nombre: "ACTRON",
      precioMinor: null,
      stock: 5,
    },
  });
  const datos = {
    principioActivo: "ibuprofeno",
    composicionAbierta: false,
    equivalentes: [
      alternativa("x10", 10, "44300"),
      alternativa("x60", 60, "35488"),
    ],
    mismaDroga: [],
  };

  it("muestra primero el mismo tamaño y después los demás", () => {
    const html = renderToStaticMarkup(
      <ListaEquivalentes
        datos={datos}
        unidadesBase={10}
        onElegir={() => undefined}
      />,
    );
    const mismo = html.indexOf("Mismo tamaño (x 10)");
    const otros = html.indexOf("Otros tamaños");
    expect(mismo).toBeGreaterThan(-1);
    expect(otros).toBeGreaterThan(mismo);
    expect(html.indexOf("ACTRON x 10")).toBeLessThan(otros);
    expect(html.indexOf("ACTRON x 60")).toBeGreaterThan(otros);
  });

  it("sin unidades del elegido queda un solo grupo", () => {
    const html = renderToStaticMarkup(<ListaEquivalentes datos={datos} />);
    expect(html).not.toContain("Mismo tamaño");
    expect(html).toContain("Equivalentes");
  });
});

describe("ir a un grupo", () => {
  const fila = (itemId: string, unidades: number) => ({
    itemId,
    nombre: itemId,
    presentacion: `comp.x ${unidades}`,
    laboratorio: "Lab",
    forma: "Comprimidos",
    concentracion: "400 mg",
    dosisConfirmada: true,
    aviso: null,
    unidades,
    precioMinor: "100000",
    precioPorUnidadMinor: "10000",
    producto: {
      id: `p-${itemId}`,
      nombre: itemId,
      precioMinor: null,
      stock: 3,
    },
  });

  it("ofrece Ir a con varios grupos, cada uno con su id para llegar", () => {
    const html = renderToStaticMarkup(
      <ListaEquivalentes
        unidadesBase={10}
        datos={{
          principioActivo: "ibuprofeno",
          composicionAbierta: false,
          equivalentes: [fila("A", 10), fila("B", 60)],
          mismaDroga: [],
        }}
      />,
    );
    expect(html).toContain("Ir a");
    expect(html.match(/<section id="/g)).toHaveLength(2);
  });

  it("con un solo grupo no muestra Ir a", () => {
    const html = renderToStaticMarkup(
      <ListaEquivalentes
        datos={{
          principioActivo: "ibuprofeno",
          composicionAbierta: false,
          equivalentes: [fila("A", 10)],
          mismaDroga: [],
        }}
      />,
    );
    expect(html).not.toContain("Ir a");
  });
});
