import {
  aumentoEnBps,
  precioConAumento,
  puedeLlevarAumento,
  resolverAumento,
  SIN_AUMENTO,
} from "./aumento-sobre-pvp";

const ficha = {
  externalReferenceSource: "official",
  externalReferenceName: "SANCOR BEBE 1 ADVANCED",
  externalReferencePresentation: "lata x 800 g",
  externalReferencePriceMinor: 235_200n as bigint | null,
  priceManual: false,
  priceDivisor: null as number | null,
  saleUnit: "BOX",
};
const con2500 = { aumentoPrecioMinor: 250_000n, aumentoPvpMinor: 235_200n };

describe("aumento propio sobre el PVP (SISTEMA-205)", () => {
  it("con el mismo PVP da el precio elegido, exacto, y después lo mueve en proporción", () => {
    expect(precioConAumento(235_200n, con2500)).toBe(250_000n);
    // El PVP sube 10 %: el precio también.
    expect(precioConAumento(258_720n, con2500)).toBe(275_000n);
    expect(precioConAumento(117_600n, con2500)).toBe(125_000n);
    expect(precioConAumento(235_200n, SIN_AUMENTO)).toBeNull();
    expect(aumentoEnBps(con2500)).toBe(629);
    expect(aumentoEnBps(SIN_AUMENTO)).toBe(0);
  });

  it("no se corre aunque el PVP cambie muchas veces", () => {
    for (let pvp = 235_201n; pvp < 236_000n; pvp += 7n)
      precioConAumento(pvp, con2500);
    expect(precioConAumento(235_200n, con2500)).toBe(250_000n);
  });

  const resolver = (
    cambios: Partial<Parameters<typeof resolverAumento>[0]> = {},
  ) =>
    resolverAumento({
      antes: null,
      despues: ficha,
      pedido: undefined,
      precio: undefined,
      precioActual: 235_200n,
      unidadEsElEnvase: false,
      ...cambios,
    });

  it("por caja: guarda el precio y el PVP que se vieron; igual al PVP no lleva aumento", () => {
    expect(resolver({ pedido: 235_200, precio: 250_000 })).toEqual(con2500);
    expect(resolver({ pedido: 235_200, precio: 235_200 })).toEqual(SIN_AUMENTO);
    expect(resolver({ antes: { ...ficha, ...con2500 }, pedido: null })).toEqual(
      SIN_AUMENTO,
    );
    // Editar otra cosa lo conserva.
    expect(resolver({ antes: { ...ficha, ...con2500 } })).toEqual(con2500);
  });

  it("se pierde con precio fijo, fraccionado, sin vínculo o con otro remedio", () => {
    const antes = { ...ficha, ...con2500 };
    for (const cambio of [
      { priceManual: true },
      { priceDivisor: 2 },
      { externalReferenceSource: null },
      { externalReferenceSource: "preciosderemedios" },
      { externalReferencePriceMinor: null },
      { externalReferenceName: "OTRO" },
      { saleUnit: "BLISTER" },
    ])
      expect(resolver({ antes, despues: { ...ficha, ...cambio } })).toEqual(
        SIN_AUMENTO,
      );
  });

  it("por unidad sigue al PVP fuera de la farmacia, y en la farmacia no", () => {
    const despues = { ...ficha, saleUnit: "UNIT" };
    const alPvp = { aumentoPrecioMinor: 235_200n, aumentoPvpMinor: 235_200n };
    expect(resolver({ despues })).toEqual(SIN_AUMENTO);
    expect(resolver({ despues, unidadEsElEnvase: true })).toEqual(alPvp);
    // Una versión anterior de la web cambia sólo el precio.
    expect(
      resolver({
        antes: { ...despues, ...alPvp },
        despues,
        unidadEsElEnvase: true,
        precio: 250_000,
      }),
    ).toEqual(con2500);
  });

  it("desde Listas de precios, sólo lo que sigue al PVP", () => {
    const p = { ...ficha, ...SIN_AUMENTO };
    expect(puedeLlevarAumento(p, 1n)).toBe(true);
    expect(puedeLlevarAumento(p, 0n)).toBe(false);
    expect(puedeLlevarAumento({ ...p, priceManual: true }, 1n)).toBe(false);
    expect(puedeLlevarAumento({ ...p, saleUnit: "UNIT" }, 1n)).toBe(false);
    expect(puedeLlevarAumento({ ...p, ...con2500, saleUnit: "UNIT" }, 1n)).toBe(
      true,
    );
  });
});
