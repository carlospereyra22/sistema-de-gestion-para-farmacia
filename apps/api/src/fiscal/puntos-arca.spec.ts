import {
  esDeLaCondicion,
  esPuntoValido,
  leerPuntos,
  motivoDelPunto,
  paraCae,
  puntosPorCrear,
} from "./puntos-arca";

const punto = (
  Nro: string,
  EmisionTipo: string,
  Bloqueado = "N",
  FchBaja = "NULL",
) => ({ Nro, EmisionTipo, Bloqueado, FchBaja });
const respuesta = (...PtoVenta: object[]) => ({ ResultGet: { PtoVenta } });

describe("puntos de venta que informa ARCA", () => {
  it("toma los de todos los días de cualquier condición de IVA", () => {
    const puntos = leerPuntos(
      respuesta(
        punto("1", "CAE"),
        punto("2", "CAE - Monotributo"),
        punto("3", "CAE - Exento en IVA"),
        punto("4", "CAE - Fact. Elect. (RECE) - RI IVA"),
      ),
    );
    expect(puntos.filter(paraCae).map(({ number }) => number)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(puntos.map(({ condicion }) => condicion)).toEqual([
      null,
      "MONOTAX",
      "EXEMPT",
      "REGISTERED",
    ]);
  });

  it("separa los de contingencia: no sirven para el día a día", () => {
    const [contingencia] = leerPuntos(
      respuesta(punto("5", "CAEA - Monotributo - Contingencias")),
    );
    expect(contingencia).toMatchObject({
      contingencia: true,
      condicion: "MONOTAX",
      problema: null,
    });
    expect(paraCae(contingencia!)).toBe(false);
  });

  it("muestra por qué un punto no se puede usar", () => {
    const puntos = leerPuntos(
      respuesta(punto("1", "CAE", "S"), punto("2", "CAE", "N", "20260927"), {
        Nro: "3",
        EmisionTipo: "CAE",
      }),
    );
    expect(puntos.map(({ problema }) => problema)).toEqual([
      "BLOQUEADO",
      "DADO_DE_BAJA",
      // Sin el dato no se supone que esté habilitado.
      "BLOQUEADO",
    ]);
    expect(puntos.some(paraCae)).toBe(false);
  });

  it("descarta lo que no es un punto de factura electrónica", () => {
    expect(
      leerPuntos(
        respuesta(
          punto("99999", "CAE"),
          punto("0", "CAE"),
          punto("x", "CAE"),
          punto("7", "Controlador fiscal"),
        ),
      ),
    ).toEqual([]);
    expect(leerPuntos({})).toEqual([]);
    expect([1, 99_998, 99_999, 0, 1.5].map(esPuntoValido)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });

  it("un punto de monotributo no sirve si la empresa pasó a inscripta", () => {
    const [monotributo, sinDecir] = leerPuntos(
      respuesta(punto("1", "CAE - Monotributo"), punto("2", "CAE")),
    );
    expect(esDeLaCondicion(monotributo!, "MONOTAX")).toBe(true);
    expect(esDeLaCondicion(monotributo!, "REGISTERED")).toBe(false);
    expect(esDeLaCondicion(sinDecir!, "REGISTERED")).toBe(true);
  });

  it("dice con palabras por qué no se puede elegir", () => {
    const motivos = leerPuntos(
      respuesta(
        punto("1", "CAE - Monotributo"),
        punto("2", "CAE - Monotributo", "S"),
        punto("3", "CAE - Monotributo", "N", "20260927"),
        punto("4", "CAEA - Monotributo - Contingencias"),
        punto("5", "CAE - Exento en IVA"),
      ),
    ).map((uno) => motivoDelPunto(uno, "MONOTAX"));
    expect(motivos).toEqual([
      null,
      expect.stringContaining("bloqueado"),
      expect.stringContaining("dado de baja"),
      expect.stringContaining("contingencia"),
      expect.stringContaining("otra condición"),
    ]);
  });
});

describe("puntos de venta que falta crear en ARCA", () => {
  const sucursal = (id: string, punto: number | null) => ({
    id,
    nombre: `Sucursal ${id}`,
    domicilio: `Calle ${id}`,
    punto,
  });
  const faltan = (cambios: Partial<Parameters<typeof puntosPorCrear>[0]>) =>
    puntosPorCrear({
      sucursales: [sucursal("a", null), sucursal("b", 4), sucursal("c", null)],
      numerosDeArca: [2, 4],
      libres: 0,
      condicionIva: "MONOTAX",
      ...cambios,
    });

  it("uno por cada sucursal sin punto, con un número que no esté usado", () => {
    expect(faltan({})).toEqual([
      {
        sucursalId: "a",
        sucursal: "Sucursal a",
        numero: 5,
        sistema: "Factura electrónica - Monotributo - Web Services",
        domicilio: "Calle a",
      },
      expect.objectContaining({ sucursalId: "c", numero: 6 }),
    ]);
  });

  it("no pide crear los que ya se cubren con uno libre", () => {
    expect(faltan({ libres: 1 })).toEqual([
      expect.objectContaining({ sucursalId: "c", numero: 5 }),
    ]);
    expect(faltan({ libres: 2 })).toEqual([]);
  });

  it("la opción a elegir depende de la condición frente al IVA", () => {
    const sistema = (condicionIva: string) =>
      faltan({ condicionIva })[0]?.sistema;
    expect(sistema("EXEMPT")).toContain("Exento en IVA");
    expect(sistema("REGISTERED")).toContain("RECE");
    expect(sistema("")).toBeUndefined();
  });
});
