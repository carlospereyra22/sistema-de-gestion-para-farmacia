import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { OfertasWorkspace } from "./ofertas-workspace";
import { Contexto } from "./lib/memoria-de-pantallas";
import type { Oferta } from "./lib/ofertas-api";
import { TOKEN_SIN_CONEXION } from "./lib/cache-local";

const props = {
  organizationId: "org",
  branchId: "suc",
  branches: [],
  products: [],
  stock: [],
  canManage: true,
  canSeeCosts: false,
  onError: () => {},
};

describe("apartado Ofertas sin conexión", () => {
  it("avisa y no ofrece crear ofertas", () => {
    const html = renderToStaticMarkup(
      <OfertasWorkspace {...props} token={TOKEN_SIN_CONEXION} />,
    );
    expect(html).toContain("Sin conexión.");
    expect(html).toContain("Ventas las sigue aplicando");
    expect(html).not.toContain("Nueva oferta");
  });

  it("con conexión no muestra el aviso", () => {
    const html = renderToStaticMarkup(
      <OfertasWorkspace {...props} token="token" />,
    );
    expect(html).not.toContain("Sin conexión.");
    expect(html).toContain("Nueva oferta");
  });
});

describe("listado de Ofertas antes de que responda la red", () => {
  function dibujar(datos?: Oferta[], catalogoHabilitado = false) {
    return renderToStaticMarkup(
      <Contexto.Provider
        value={{
          inventario: {},
          compras: {},
          ofertas: { datos },
          productos: { pagina: {}, metricas: {} },
          pagar: { pagina: {}, opciones: {} },
        }}
      >
        <OfertasWorkspace
          {...props}
          token="token"
          catalogoHabilitado={catalogoHabilitado}
        />
      </Contexto.Provider>,
    );
  }

  it("distingue la primera carga de un listado confirmado sin ofertas", () => {
    const inicial = dibujar();
    expect(inicial).toContain('aria-busy="true"');
    expect(inicial).not.toContain("Todavía no hay ofertas");
    expect(inicial).not.toContain("animate-pulse");
    const vacio = dibujar([]);
    expect(vacio).toContain("Todavía no hay ofertas");
    expect(vacio).not.toContain("Cargando ofertas");
  });

  it("en el primer dibujo ya muestra la copia, con el canal y el estado correctos", () => {
    const base = {
      id: "uno",
      name: "Higiene",
      estado: "ACTIVA",
      status: "PUBLISHED",
      type: "PERCENT",
      startsAt: "2026-12-01T00:00:00Z",
      allBranches: true,
      weekdays: null,
      dayStartMinute: null,
      dayEndMinute: null,
      stats: {
        ventas: 0,
        unidades: 0,
        descuentoMinor: "0",
        facturacionMinor: "0",
      },
    } as Oferta;
    const datos: Oferta[] = [
      base,
      { ...base, id: "dos", name: "Oferta web", channel: "CATALOG" },
      { ...base, id: "tres", name: "Oferta vieja", estado: "ARCHIVADA" },
    ];
    const html = dibujar(datos);
    expect(html).toContain("Higiene");
    expect(html).not.toContain("Oferta web");
    expect(html).not.toContain("Oferta vieja");
    expect(html).not.toContain("Cargando ofertas");
    expect(dibujar(datos, true)).toContain("Oferta web");
  });
});
