import type { GraduacionDeOjo, GraduacionDeReceta } from "@gestion/contracts";

import {
  juntarRenglones,
  marcasAlPasar,
  mensajeDeRenovar,
  mensajeDeRetiro,
  problemaDeGraduacion,
  renglonesDeCobro,
  renglonesDelTrabajo,
  repartirCobertura,
} from "./reglas";

const ojo = (datos: Partial<GraduacionDeOjo> = {}): GraduacionDeOjo => ({
  esfera: null,
  cilindro: null,
  eje: null,
  adicion: null,
  prisma: null,
  base: null,
  distancia: null,
  altura: null,
  curvaBase: null,
  diametro: null,
  ...datos,
});
const receta = (
  od: Partial<GraduacionDeOjo>,
  oi: Partial<GraduacionDeOjo> = {},
  distanciaTotal: number | null = null,
): GraduacionDeReceta => ({
  od: ojo(od),
  oi: ojo(oi),
  distanciaTotal,
  colorDeContacto: null,
});

describe("graduación de una receta (SISTEMA-206)", () => {
  it("acepta una receta común, también de un solo ojo o neutra", () => {
    expect(
      problemaDeGraduacion(
        receta(
          { esfera: -225, cilindro: -75, eje: 90, adicion: 200 },
          { esfera: 0 },
          620,
        ),
      ),
    ).toBeNull();
    expect(
      problemaDeGraduacion(receta({ esfera: -300, curvaBase: 860 })),
    ).toBeNull();
  });

  it("avisa lo que está mal copiado y de qué ojo", () => {
    expect(problemaDeGraduacion(receta({}))).toContain("al menos un ojo");
    expect(problemaDeGraduacion(receta({ esfera: -230 }))).toBe(
      "La esfera del ojo derecho va de a 0,25: revisá si está bien copiada.",
    );
    expect(problemaDeGraduacion(receta({}, { esfera: -22500 }))).toBe(
      "La esfera del ojo izquierdo va de -30 a 30.",
    );
    expect(problemaDeGraduacion(receta({ cilindro: -75 }))).toContain(
      "Falta el eje del ojo derecho",
    );
    expect(problemaDeGraduacion(receta({ esfera: 100, eje: 90 }))).toContain(
      "Falta el cilindro",
    );
    // El eje 0 es un dato: no es lo mismo que no tenerlo.
    expect(problemaDeGraduacion(receta({ cilindro: 50, eje: 0 }))).toBeNull();
    expect(problemaDeGraduacion(receta({ prisma: 200 }))).toContain("base");
    expect(problemaDeGraduacion(receta({ esfera: 25 }, {}, 62))).toContain(
      "30 a 90 mm",
    );
  });
});

const ARMAZON = {
  productId: "armazon",
  descripcion: "Armazón Vulk",
  cantidad: 1,
  precioMinor: 5_000_000n,
};
const CRISTALES = {
  productId: null,
  descripcion: "Cristales orgánicos",
  cantidad: 1,
  precioMinor: 3_000_000n,
};
const trabajo = (coberturaMinor: bigint, renglones = [ARMAZON, CRISTALES]) => ({
  id: "t",
  numero: 12,
  cliente: "Pérez, Ana",
  afiliado: "123",
  coberturaMinor,
  renglones,
});
const cobra = (t: ReturnType<typeof trabajo>) =>
  (["CLIENTE", "OBRA_SOCIAL"] as const).map((parte) =>
    renglonesDeCobro(t, parte).map((r) => [
      r.productId ?? r.descripcion,
      r.cantidad,
      r.precioMinor,
    ]),
  );

describe("qué paga cada uno", () => {
  it("sin obra social, todo el cliente", () => {
    expect(cobra(trabajo(0n))).toEqual([
      [
        ["armazon", 1, "5000000"],
        ["Cristales orgánicos (trabajo N° 12)", 1, "3000000"],
      ],
      [],
    ]);
  });

  it("la cobertura sale primero de los cristales y el armazón queda a su precio", () => {
    expect(cobra(trabajo(1_000_000n))).toEqual([
      [
        ["armazon", 1, "5000000"],
        ["Cristales orgánicos (trabajo N° 12)", 1, "2000000"],
      ],
      [
        [
          "Cobertura del trabajo N° 12 · Pérez, Ana · Afiliado 123",
          1,
          "1000000",
        ],
      ],
    ]);
  });

  it("lo que cubre entero sale del stock con la venta a la obra social", () => {
    expect(cobra(trabajo(8_000_000n))).toEqual([
      [],
      [
        ["armazon", 1, "5000000"],
        [
          "Cobertura del trabajo N° 12 · Pérez, Ana · Afiliado 123",
          1,
          "3000000",
        ],
      ],
    ]);
  });

  it("entre los dos siempre suman el total del trabajo", () => {
    const cajas = {
      ...ARMAZON,
      productId: "cajas",
      cantidad: 3,
      precioMinor: 100n,
    };
    const lineas = { ...CRISTALES, cantidad: 2, precioMinor: 101n };
    for (const cobertura of [0n, 1n, 101n, 202n, 205n, 502n]) {
      const t = trabajo(cobertura, [cajas, lineas]);
      const suma = (["CLIENTE", "OBRA_SOCIAL"] as const).map((parte) =>
        renglonesDeCobro(t, parte).reduce(
          (total, r) => total + BigInt(r.precioMinor) * BigInt(r.cantidad),
          0n,
        ),
      );
      expect(suma).toEqual([502n - cobertura, cobertura]);
    }
    // 1 centavo entre 3 cajas no se puede repartir.
    expect(repartirCobertura([cajas], 1n)).toBeNull();
    expect(repartirCobertura([cajas], 500n)).toBeNull();
  });

  it("junta el mismo producto de varios trabajos, salvo que tenga otro precio", () => {
    const uno = {
      productId: "a",
      descripcion: "A",
      cantidad: 1,
      precioMinor: "100",
    };
    expect(juntarRenglones([uno, { ...uno, cantidad: 2 }])).toEqual([
      { ...uno, cantidad: 3 },
    ]);
    expect(juntarRenglones([uno, { ...uno, precioMinor: "90" }])).toBeNull();
  });
});

describe("la venta que cobra un trabajo", () => {
  const pactados = renglonesDeCobro(trabajo(0n), "CLIENTE");
  const armazon = {
    productId: "armazon",
    quantity: 1,
    expectedUnitPriceMinor: "5000000",
  };
  const cristales = {
    description: "Cristales orgánicos (trabajo N° 12)",
    unitPriceMinor: 3_000_000,
    quantity: 1,
  };

  it("reconoce lo pactado aunque se sume otra cosa", () => {
    const liquido = { ...armazon, productId: "liquido" };
    expect(
      renglonesDelTrabajo([liquido, cristales, armazon], pactados),
    ).toEqual(
      new Map([
        [2, { alPrecio: true }],
        [1, { alPrecio: true }],
      ]),
    );
  });

  it("no acepta que falte algo ni que se cobre a otro precio", () => {
    expect(renglonesDelTrabajo([cristales], pactados)).toBeNull();
    expect(
      renglonesDelTrabajo(
        [{ ...armazon, requestedUnitPriceMinor: 1 }, cristales],
        pactados,
      ),
    ).toBeNull();
    expect(
      renglonesDelTrabajo(
        [armazon, { ...cristales, unitPriceMinor: 1 }],
        pactados,
      ),
    ).toBeNull();
  });

  it("con el aumento general de la venta va más caro y pide su permiso", () => {
    expect(
      renglonesDelTrabajo(
        [armazon, { ...cristales, unitPriceMinor: 3_300_000 }],
        pactados,
      )?.get(1),
    ).toEqual({ alPrecio: false });
  });
});

describe("el camino de un trabajo", () => {
  const ahora = new Date("2026-12-26T12:00:00Z");
  const antes = new Date("2026-12-20T12:00:00Z");
  const marcas = {
    enLaboratorioEn: antes,
    listoEn: antes,
    entregadoEn: null,
    avisadoEn: antes,
  };

  it("anota cada paso y conserva los anteriores", () => {
    expect(marcasAlPasar("ENTREGADO", marcas, ahora)).toEqual({
      ...marcas,
      entregadoEn: ahora,
    });
  });

  it("si vuelve al laboratorio, se le avisa de nuevo cuando esté", () => {
    expect(marcasAlPasar("EN_LABORATORIO", marcas, ahora)).toEqual({
      enLaboratorioEn: ahora,
      listoEn: null,
      entregadoEn: null,
      avisadoEn: null,
    });
  });
});

describe("los mensajes para el cliente", () => {
  it("dicen qué hay para retirar y no indican nada de salud", () => {
    expect(
      mensajeDeRetiro({
        cliente: "PEREZ, ANA",
        empresa: "Óptica Sur",
        tipo: "ANTEOJOS",
        numero: 12,
      }),
    ).toBe(
      "Hola Ana! Te escribimos de Óptica Sur. Tus anteojos ya están listos (trabajo N° 12). ¡Te esperamos!",
    );
    expect(
      mensajeDeRenovar({
        cliente: "Ana",
        empresa: "Óptica Sur",
        fecha: "2025-12-20",
      }),
    ).toContain("con tu oftalmólogo");
  });
});
