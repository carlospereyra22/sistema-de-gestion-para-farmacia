import {
  ENVIO_EN_CURSO_MS,
  GRACIA_VENTA_NUEVA_MS,
  esperaTrasIntento,
  planificarCola,
  seguirConLaSerie,
  type Pendiente,
} from "./cola-fiscal-plan";

const ahora = Date.parse("2026-11-07T15:00:00Z");
const hace = (ms: number) => new Date(ahora - ms);
const minuto = 60_000;

function pendiente(
  id: string,
  datos: Partial<Pendiente> & { creadoHace?: number } = {},
): Pendiente {
  const { creadoHace = 10 * minuto, ...resto } = datos;
  return {
    id,
    serie: "PRODUCTION:20111111112:3:11",
    estado: "QUEUED",
    creado: hace(creadoHace),
    actualizado: hace(creadoHace),
    proximoIntento: null,
    ...resto,
  };
}
const planDe = (...pendientes: Pendiente[]) =>
  planificarCola(pendientes, ahora).map((serie) => serie.map((p) => p.id));

describe("plan de la cola fiscal", () => {
  it("envía del más viejo al más nuevo, por serie", () => {
    expect(
      planDe(
        pendiente("c", { creadoHace: 5 * minuto }),
        pendiente("a", { creadoHace: 30 * minuto }),
        pendiente("b", { creadoHace: 20 * minuto }),
        pendiente("x", { serie: "PRODUCTION:20111111112:4:11" }),
      ),
    ).toEqual([["a", "b", "c"], ["x"]]);
  });

  it("primero concilia lo que traba la serie", () => {
    expect(
      planDe(
        pendiente("cola", { creadoHace: 30 * minuto }),
        pendiente("incierto", { estado: "UNCERTAIN", creadoHace: 5 * minuto }),
      ),
    ).toEqual([["incierto", "cola"]]);
  });

  it("no toca una serie con un envío en curso; las demás siguen", () => {
    expect(
      planDe(
        pendiente("cola"),
        pendiente("enviando", {
          estado: "PENDING",
          actualizado: hace(ENVIO_EN_CURSO_MS - 1000),
        }),
        pendiente("nota", { serie: "PRODUCTION:20111111112:3:13" }),
      ),
    ).toEqual([["nota"]]);
  });

  it("un envío colgado hace rato se concilia", () => {
    expect(
      planDe(
        pendiente("colgado", {
          estado: "PENDING",
          actualizado: hace(ENVIO_EN_CURSO_MS + 1000),
        }),
      ),
    ).toEqual([["colgado"]]);
  });

  it("lo que está en revisión espera a una persona y frena su serie", () => {
    expect(
      planDe(pendiente("revisar", { estado: "REVIEW" }), pendiente("cola")),
    ).toEqual([]);
  });

  it("deja que la venta recién hecha envíe su propia factura", () => {
    expect(
      planDe(
        pendiente("nueva", { creadoHace: GRACIA_VENTA_NUEVA_MS - 1000 }),
        pendiente("vieja"),
      ),
    ).toEqual([["vieja"]]);
  });

  it("espera antes de reintentar un comprobante que falló", () => {
    const fallo = (proximoIntento: Date) =>
      pendiente("fallo", { creadoHace: 30 * minuto, proximoIntento });
    expect(planDe(fallo(hace(-1)), pendiente("siguiente"))).toEqual([
      ["siguiente"],
    ]);
    expect(planDe(fallo(hace(0)))).toEqual([["fallo"]]);
  });

  it("si lo que traba la serie se consultó hace poco, espera toda la serie", () => {
    expect(
      planDe(
        pendiente("incierto", {
          estado: "UNCERTAIN",
          proximoIntento: hace(-minuto),
        }),
        pendiente("cola"),
      ),
    ).toEqual([]);
  });

  it("espera cada vez más, hasta 15 minutos", () => {
    expect([0, 1, 2, 3, 4, 5, 50].map((n) => esperaTrasIntento(n) / minuto))
      // Los tres primeros llegan a los 10 minutos que pide ARCA.
      .toEqual([5, 5, 5, 10, 15, 15, 15]);
  });

  it("frena la serie si queda sin confirmar o falla varias veces seguidas", () => {
    expect(seguirConLaSerie("AUTHORIZED", 0)).toBe(true);
    expect(seguirConLaSerie("REJECTED", 0)).toBe(true);
    expect(seguirConLaSerie("QUEUED", 2)).toBe(true);
    expect(seguirConLaSerie("QUEUED", 3)).toBe(false);
    for (const estado of ["UNCERTAIN", "PENDING", "REVIEW"])
      expect(seguirConLaSerie(estado, 0)).toBe(false);
  });
});
