import {
  codigoDeCanje,
  estadoDelPremio,
  JuegoInvalido,
  normalizarCodigo,
  probabilidades,
  sortear,
  textoDelPremio,
  ticketsPorMonto,
  validarJuego,
  type JuegoEntrada,
} from "./juegos-reglas";

const premio = (
  peso: number,
  extra: Partial<{
    cupo: number | null;
    entregados: number;
    activo: boolean;
  }> = {},
) => ({
  peso,
  cupo: null,
  entregados: 0,
  activo: true,
  ...extra,
});

describe("juegos del catálogo (SISTEMA-132)", () => {
  it("sortea por pesos recorriendo cada número posible", () => {
    const premios = [premio(1), premio(3), premio(0), premio(6)];
    const conteo = [0, 0, 0, 0];
    for (let n = 0; n < 10; n++) conteo[sortear(premios, () => n)!]!++;
    // El de peso 0 nunca sale; los demás, en proporción a su peso.
    expect(conteo).toEqual([1, 3, 0, 6]);
  });

  it("deja afuera los premios sin cupo o apagados", () => {
    const premios = [
      premio(5, { cupo: 2, entregados: 2 }),
      premio(5, { activo: false }),
      premio(1),
    ];
    for (let n = 0; n < 1; n++) expect(sortear(premios, () => n)).toBe(2);
    expect(sortear([premio(5, { cupo: 0 })], () => 0)).toBeNull();
    expect(probabilidades(premios)).toEqual([0, 0, 10000]);
    expect(probabilidades([premio(1), premio(3)])).toEqual([2500, 7500]);
  });

  it("suma un ticket cada X cobrados, sin arrastrar lo que sobra", () => {
    expect(ticketsPorMonto(25_000_000n, 10_000_000n)).toBe(2);
    expect(ticketsPorMonto(9_999_999n, 10_000_000n)).toBe(0);
    expect(ticketsPorMonto(10_000_000n, null)).toBe(0);
    expect(ticketsPorMonto(-5n, 1n)).toBe(0);
  });

  it("arma códigos legibles y entiende lo que tipea el cajero", () => {
    let i = 0;
    const codigo = codigoDeCanje(() => i++ % 32);
    expect(codigo).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(normalizarCodigo(" ab cd-ef 23 ")).toBe("ABCD-EF23");
    expect(normalizarCodigo("abc")).toBeNull();
  });

  it("acredita puntos y tickets solos; el resto se canjea", () => {
    expect(estadoDelPremio("PUNTOS")).toBe("ACREDITADO");
    expect(estadoDelPremio("TICKETS")).toBe("ACREDITADO");
    expect(estadoDelPremio("DESCUENTO_PORCENTAJE")).toBe("PENDIENTE");
    expect(estadoDelPremio("NADA")).toBe("SIN_PREMIO");
    expect(textoDelPremio("DESCUENTO_PORCENTAJE", 1050n)).toBe(
      "10,5 % de descuento",
    );
    expect(textoDelPremio("PUNTOS", 1500n)).toBe("1.500 puntos");
    expect(textoDelPremio("TICKETS", 1n)).toBe("1 ticket");
  });

  const juego = (cambios: Partial<JuegoEntrada> = {}): JuegoEntrada => ({
    tipo: "RULETA",
    nombre: "  Ruleta   de verano ",
    activo: true,
    costoTickets: 1,
    premios: [
      {
        nombre: "10 % off",
        tipo: "DESCUENTO_PORCENTAJE",
        valor: "1000",
        peso: 10,
      },
      { nombre: "Seguí participando", tipo: "NADA", peso: 90 },
    ],
    ...cambios,
  });

  it("valida el juego que carga la farmacia", () => {
    const valido = validarJuego(juego());
    expect(valido.nombre).toBe("Ruleta de verano");
    expect(valido.premios[0]!.valor).toBe(1000n);
    expect(valido.premios[1]!.valor).toBeNull();
    expect(valido.venceDias).toBe(30);
    const error = (cambios: Partial<JuegoEntrada>) =>
      expect(() => validarJuego(juego(cambios))).toThrow(JuegoInvalido);
    error({ costoTickets: null, costoPuntos: null });
    error({ premios: [juego().premios[0]!] });
    error({
      premios: [
        {
          nombre: "Mucho",
          tipo: "DESCUENTO_PORCENTAJE",
          valor: "20000",
          peso: 1,
        },
        { nombre: "Nada", tipo: "NADA", peso: 1 },
      ],
    });
    error({
      premios: [
        { nombre: "Puntos", tipo: "PUNTOS", peso: 1 },
        { nombre: "Nada", tipo: "NADA", peso: 1 },
      ],
    });
    error({
      premios: [
        { nombre: "A", tipo: "NADA", peso: 0 },
        { nombre: "Nada", tipo: "NADA", peso: 0 },
      ],
    });
  });

  it("guarda lo que se lleva el premio propio sin espacios de más", () => {
    const valido = validarJuego(
      juego({
        premios: [
          {
            nombre: "Crema de regalo",
            tipo: "REGALO",
            descripcion: "  Crema   de manos\n50 ml  ",
            peso: 1,
          },
          { nombre: "Nada", tipo: "NADA", peso: 1 },
        ],
      }),
    );
    expect(valido.premios[0]!.descripcion).toBe("Crema de manos 50 ml");
    expect(valido.premios[1]!.descripcion).toBe("");
  });
});
