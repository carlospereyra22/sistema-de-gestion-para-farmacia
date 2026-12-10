import type { ColaDeInventarioAsistente } from "@gestion/contracts";
import { describe, expect, it } from "vitest";

import {
  accionDeLaCola,
  campoQueFalta,
  completarLaCola,
  datoParaLaCola,
  faltaEnElPaso,
  modoDelRenglon,
  opcionesDeLote,
  preguntaDelCampo,
  respuestaDelCampo,
  textoDelDato,
  renglonDeLaCola,
  siguienteDeLaCola,
  textoDelPaso,
} from "./cola-inventario";

const renglon = {
  productId: "p1",
  nombre: "APITENA 5 mg x 60",
  cantidad: 37,
  lotId: "l1",
  lotes: [{ id: "l1", numero: "A1", vence: "2027-05-31", stock: 4 }],
  nuevo: false,
  lote: null,
  vence: null,
  costoMinor: null,
};
const cola: ColaDeInventarioAsistente = {
  modo: "ajuste",
  direccion: "sumar",
  motivo: "Ajuste de stock: suma",
  renglones: [
    renglon,
    { ...renglon, productId: "p2", nombre: "ALLOPURINOL", cantidad: 14 },
  ],
};

describe("lo que el asistente carga en Inventario (DRO-47)", () => {
  it("va de a un producto y termina en el último", () => {
    expect(renglonDeLaCola(cola, 0)?.nombre).toBe("APITENA 5 mg x 60");
    expect(siguienteDeLaCola(cola, 0)).toBe(1);
    expect(siguienteDeLaCola(cola, 1)).toBeNull();
    expect(renglonDeLaCola(cola, 2)).toBeNull();
  });

  it("dice en qué paso va", () => {
    expect(textoDelPaso(cola, 1)).toBe("2 de 2 · 14 u. de ALLOPURINOL");
    expect(textoDelPaso(cola, 5)).toBe("");
  });

  it("nombra la acción como en la pantalla", () => {
    expect(accionDeLaCola(cola)).toBe("Ajustar (sumar)");
    expect(accionDeLaCola({ ...cola, direccion: "sacar" })).toBe(
      "Ajustar (restar)",
    );
    expect(accionDeLaCola({ ...cola, modo: "recepcion" })).toBe("Recibir");
  });

  it("avisa lo que falta elegir", () => {
    expect(faltaEnElPaso(cola, renglon)).toBe("");
    expect(faltaEnElPaso(cola, { ...renglon, productId: null })).toContain(
      "Elegí el producto",
    );
    expect(faltaEnElPaso(cola, { ...renglon, lotId: null })).toContain(
      "Elegí el lote",
    );
    expect(
      faltaEnElPaso({ ...cola, modo: "recepcion" }, { ...renglon, lote: null }),
    ).toContain("número de lote");
  });
});

describe("el chat completa la lista (DRO-47)", () => {
  const recepcion: ColaDeInventarioAsistente = {
    ...cola,
    modo: "recepcion",
    renglones: [{ ...renglon, lotId: null }],
  };
  const paso = (r = recepcion.renglones[0]!) => ({
    id: "c1",
    posicion: 0,
    total: 3,
    modo: "recepcion" as const,
    direccion: "sumar" as const,
    renglon: r,
  });

  it("en la recepción pregunta el lote y después el vencimiento", () => {
    expect(campoQueFalta(paso(), new Set())).toBe("lote");
    expect(campoQueFalta(paso({ ...renglon, lote: "L1" }), new Set())).toBe(
      "vence",
    );
    expect(
      campoQueFalta(paso({ ...renglon, lote: "L1" }), new Set(["0:vence"])),
    ).toBeNull();
    expect(
      campoQueFalta(
        paso({ ...renglon, lote: "L1", vence: "2027-05-31" }),
        new Set(),
      ),
    ).toBeNull();
    expect(preguntaDelCampo(paso(), "lote")).toBe(
      "Producto 1 de 3: APITENA 5 mg x 60 (37 u.). ¿Cuál es el número de lote?",
    );
  });

  it("en el ajuste con el lote ya elegido no pregunta nada", () => {
    expect(campoQueFalta({ ...paso(), modo: "ajuste" }, new Set())).toBe(
      "lote_existente",
    );
    expect(
      campoQueFalta(
        { ...paso({ ...renglon, lotId: "l1" }), modo: "ajuste" },
        new Set(),
      ),
    ).toBeNull();
  });

  it("lo que se contesta al lote es el lote, tal cual", () => {
    expect(respuestaDelCampo("lote", "Lote test 1")).toEqual({
      dato: { posicion: null, lote: "Lote test 1" },
    });
    expect(respuestaDelCampo("lote", "¿cómo cargo el lote?")).toBeNull();
  });

  it("el vencimiento: fecha, mes y año, o que no tiene", () => {
    expect(respuestaDelCampo("vence", "31/05/2027")).toEqual({
      dato: { posicion: null, vence: "2027-05-31" },
    });
    expect(respuestaDelCampo("vence", "vence 05/2027")).toEqual({
      dato: { posicion: null, vence: "2027-05-31" },
    });
    expect(respuestaDelCampo("vence", "no tiene")).toEqual({ salteado: true });
    expect(respuestaDelCampo("vence", "31/02/2027")).toHaveProperty("error");
    expect(respuestaDelCampo("vence", "lote 123")).toBeNull();
  });

  it("un dato suelto, con el número de producto", () => {
    expect(
      datoParaLaCola(
        "Para el producto 1 quiero agregar el lote: Lote test 1 y vence 05/2027",
      ),
    ).toEqual({ posicion: 0, lote: "Lote test 1", vence: "2027-05-31" });
    expect(datoParaLaCola("al segundo ponele lote L-2")).toEqual({
      posicion: 1,
      lote: "L-2",
    });
    expect(datoParaLaCola("cobrale 50 mil a Central")).toBeNull();
    expect(datoParaLaCola("¿cómo cargo un lote?")).toBeNull();
  });

  it("pone el dato en su renglón; en el ajuste busca el lote por número", () => {
    const hecha = completarLaCola(recepcion, 0, {
      posicion: 0,
      lote: "L1",
      vence: "2027-05-31",
    });
    expect(hecha?.cola.renglones[0]).toMatchObject({
      lote: "L1",
      vence: "2027-05-31",
    });
    const ajuste = completarLaCola(
      { ...cola, renglones: [{ ...renglon, lotId: null }] },
      0,
      { posicion: 0, lote: "lote a" },
      [{ id: "l9", number: "LOTE A" }],
    );
    expect(ajuste?.cola.renglones[0]?.lotId).toBe("l9");
    expect(
      completarLaCola(cola, 0, { posicion: 0, lote: "X" }, []),
    ).toHaveProperty("error");
    expect(completarLaCola(cola, 7, { posicion: 7, lote: "X" })).toBeNull();
    expect(textoDelDato({ posicion: 0, lote: "L1", vence: "2027-05-31" })).toBe(
      "el lote «L1» y el vencimiento 31/05/2027",
    );
  });
});

describe("a qué lote va cuando se suma sin lote en el archivo (DRO-47)", () => {
  const ajuste: ColaDeInventarioAsistente = {
    ...cola,
    renglones: [{ ...renglon, lotId: null }],
  };
  const paso = (
    r = ajuste.renglones[0]!,
    direccion: "sumar" | "sacar" = "sumar",
  ) => ({
    id: "c1",
    posicion: 0,
    total: 1,
    modo: "ajuste" as const,
    direccion,
    renglon: r,
  });

  it("pregunta a qué lote, con sus lotes y «Lote nuevo»", () => {
    expect(campoQueFalta(paso(), new Set())).toBe("lote_existente");
    expect(preguntaDelCampo(paso(), "lote_existente")).toContain(
      "¿A qué lote lo sumo?",
    );
    expect(opcionesDeLote(paso()).map((o) => o.texto)).toEqual([
      "Lote A1 · vence 31/05/2027 · 4 u.",
      "Lote nuevo",
    ]);
    expect(
      opcionesDeLote(paso(undefined, "sacar")).map((o) => o.texto),
    ).toEqual(["Lote A1 · vence 31/05/2027 · 4 u."]);
  });

  it("«Lote nuevo» lo pasa a «Recibir» y pregunta el número y el vencimiento", () => {
    const hecha = completarLaCola(ajuste, 0, { posicion: 0, nuevo: true });
    const nuevo = hecha!.cola.renglones[0]!;
    expect(nuevo).toMatchObject({ nuevo: true, lotId: null });
    expect(modoDelRenglon(ajuste, nuevo)).toBe("recepcion");
    expect(accionDeLaCola(ajuste, nuevo)).toBe("Recibir");
    expect(campoQueFalta(paso(nuevo), new Set())).toBe("lote");
    expect(preguntaDelCampo(paso(nuevo), "lote")).toContain(
      "Va en un lote nuevo",
    );
  });

  it("un lote que ya existe, con el botón o escribiendo su número", () => {
    expect(
      completarLaCola(ajuste, 0, { posicion: 0, lotId: "l1", lote: "A1" })!.cola
        .renglones[0],
    ).toMatchObject({ lotId: "l1", nuevo: false, lote: null });
    expect(respuestaDelCampo("lote_existente", "lote a1")).toEqual({
      dato: { posicion: null, lote: "a1" },
    });
    expect(
      completarLaCola(ajuste, 0, { posicion: 0, lote: "a1" })!.cola
        .renglones[0]!.lotId,
    ).toBe("l1");
    expect(respuestaDelCampo("lote_existente", "es uno nuevo")).toEqual({
      dato: { posicion: null, nuevo: true },
    });
  });

  it("para restar no hay lote nuevo", () => {
    expect(
      completarLaCola({ ...ajuste, direccion: "sacar" }, 0, {
        posicion: 0,
        nuevo: true,
      }),
    ).toHaveProperty("error");
  });
});
