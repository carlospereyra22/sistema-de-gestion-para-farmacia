import {
  ESTADOS_POR_GRUPO,
  GRUPOS,
  grupoUsaFechas,
  paginaDePedidos,
  vistaUnificadaDisponible,
} from "./pedidos-reglas";

const fila = (id: string, createdAt: string) => ({
  id,
  createdAt: new Date(createdAt),
});

describe("pantalla Pedidos (SISTEMA-119)", () => {
  it("agrupa los estados de los dos módulos sin dejar ninguno afuera", () => {
    const catalogo = GRUPOS.flatMap((g) => ESTADOS_POR_GRUPO[g].catalogo);
    const preventa = GRUPOS.flatMap((g) => ESTADOS_POR_GRUPO[g].preventa);
    expect([...catalogo].sort()).toEqual(
      ["CANCELLED", "CONFIRMED", "DELIVERED", "RECEIVED", "REJECTED"].sort(),
    );
    expect([...preventa].sort()).toEqual(
      ["CANCELLED", "DELIVERED", "IN_DELIVERY", "PENDING"].sort(),
    );
    expect(ESTADOS_POR_GRUPO["por-atender"]).toEqual({
      catalogo: ["RECEIVED"],
      preventa: ["PENDING"],
    });
  });

  it("lo abierto se ve sin importar las fechas", () => {
    expect(grupoUsaFechas("por-atender")).toBe(false);
    expect(grupoUsaFechas("en-curso")).toBe(false);
    expect(grupoUsaFechas("entregados")).toBe(true);
    expect(grupoUsaFechas("cerrados")).toBe(true);
    expect(grupoUsaFechas(undefined)).toBe(true);
  });

  it("sólo se pueden unir con los dos módulos habilitados", () => {
    expect(
      vistaUnificadaDisponible({ catalogEnabled: true, preventaEnabled: true }),
    ).toBe(true);
    expect(
      vistaUnificadaDisponible({
        catalogEnabled: true,
        preventaEnabled: false,
      }),
    ).toBe(false);
    expect(
      vistaUnificadaDisponible({
        catalogEnabled: false,
        preventaEnabled: true,
      }),
    ).toBe(false);
  });

  it("la página une los dos orígenes, del más nuevo al más viejo", () => {
    const catalogo = [
      fila("c1", "2026-11-22T15:00:00.000Z"),
      fila("c2", "2026-11-20T10:00:00.000Z"),
    ];
    const preventa = [
      fila("p1", "2026-11-21T09:00:00.000Z"),
      fila("p2", "2026-11-19T09:00:00.000Z"),
    ];
    const pagina = (cual: number) =>
      paginaDePedidos(catalogo, preventa, cual, 3).map((f) => [f.origen, f.id]);
    expect(pagina(1)).toEqual([
      ["catalogo", "c1"],
      ["preventa", "p1"],
      ["catalogo", "c2"],
    ]);
    expect(pagina(2)).toEqual([["preventa", "p2"]]);
    expect(pagina(3)).toEqual([]);
  });

  it("con la misma fecha, ninguno se repite ni falta entre páginas", () => {
    const misma = "2026-11-22T15:00:00.000Z";
    const catalogo = ["c1", "c2", "c3"].map((id) => fila(id, misma));
    const preventa = ["p1", "p2"].map((id) => fila(id, misma));
    const ids = [1, 2, 3].flatMap((pagina) =>
      // A cada índice se le piden sólo los primeros `pagina × 2`.
      paginaDePedidos(
        catalogo.slice(0, pagina * 2),
        preventa.slice(0, pagina * 2),
        pagina,
        2,
      ).map(({ id }) => id),
    );
    expect(ids).toEqual(["c1", "c2", "c3", "p1", "p2"]);
  });
});
