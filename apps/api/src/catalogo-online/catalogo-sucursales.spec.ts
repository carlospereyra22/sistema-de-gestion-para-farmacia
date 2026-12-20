import {
  distanciaKm,
  direccionesCercanas,
  distanciaLegible,
  llegaEnvio,
  masCercanaConEnvio,
  masCercanaConRetiro,
  ordenarPorCercania,
  problemaDeEntrega,
  puntoValido,
  sucursalesEfectivas,
  sucursalesQueVe,
  type SucursalDelCatalogo,
} from "./catalogo-sucursales";

// Posadas, Misiones: plaza 9 de Julio, costanera y Villa Cabello (aprox.).
const plaza = { latitud: -27.3671, longitud: -55.8961 };
const costanera = { latitud: -27.3585, longitud: -55.8853 };
const villaCabello = { latitud: -27.3992, longitud: -55.9306 };

const sucursal = (
  id: string,
  punto: { latitud: number; longitud: number } | null,
  datos: Partial<SucursalDelCatalogo> = {},
): SucursalDelCatalogo => ({
  id,
  latitud: punto?.latitud ?? null,
  longitud: punto?.longitud ?? null,
  retiro: true,
  envio: true,
  radioKm: null,
  ...datos,
});

describe("distancias del catálogo con varias sucursales", () => {
  it("mide en línea recta en km", () => {
    expect(distanciaKm(plaza, plaza)).toBe(0);
    const km = distanciaKm(plaza, villaCabello);
    expect(km).toBeGreaterThan(4);
    expect(km).toBeLessThan(6);
  });

  it("escribe la distancia como la lee el cliente", () => {
    expect(distanciaLegible(1.84)).toBe("1,8 km");
    expect(distanciaLegible(0.62)).toBe("600 m");
    expect(distanciaLegible(0.01)).toBe("50 m");
  });

  it("valida que el punto tenga las dos coordenadas", () => {
    expect(puntoValido(-27.3, -55.9)).toBe(true);
    expect(puntoValido(-27.3, null)).toBe(false);
    expect(puntoValido(Number.NaN, -55.9)).toBe(false);
    expect(puntoValido(-127, -55.9)).toBe(false);
  });
});

describe("de qué sucursal sale el stock", () => {
  it("con una sucursal es siempre la principal", () => {
    expect(sucursalesEfectivas("UNICA", "p", ["a", "b"], "a")).toEqual({
      sucursales: ["p"],
      elegida: "p",
    });
  });

  it("con varias y una elegida, sólo ésa", () => {
    expect(sucursalesEfectivas("VARIAS", "p", ["a", "b"], "b")).toEqual({
      sucursales: ["b"],
      elegida: "b",
    });
  });

  it("con varias y sin elegir (o una que no está), todas sumadas", () => {
    expect(sucursalesEfectivas("VARIAS", "p", ["a", "b"], null)).toEqual({
      sucursales: ["a", "b"],
      elegida: null,
    });
    expect(sucursalesEfectivas("VARIAS", "p", ["a", "b"], "otra")).toEqual({
      sucursales: ["a", "b"],
      elegida: null,
    });
  });

  it("con varias pero ninguna prendida, la principal", () => {
    expect(sucursalesEfectivas("VARIAS", "p", [], "a").elegida).toBe("p");
  });
});

describe("la sucursal más cercana", () => {
  const centro = sucursal("centro", plaza);
  const costa = sucursal("costa", costanera);
  const cabello = sucursal("cabello", villaCabello);
  const sinUbicar = sucursal("sin", null);

  it("ordena de la más cercana a la más lejana, sin ubicación al final", () => {
    const orden = ordenarPorCercania(
      [sinUbicar, cabello, costa, centro],
      villaCabello,
    );
    expect(orden.map((s) => s.id)).toEqual([
      "cabello",
      "centro",
      "costa",
      "sin",
    ]);
    expect(orden[0]!.distanciaKm).toBe(0);
    expect(orden[3]!.distanciaKm).toBeNull();
  });

  it("sin punto deja el orden de siempre", () => {
    const orden = ordenarPorCercania([costa, centro], null);
    expect(orden.map((s) => s.id)).toEqual(["costa", "centro"]);
    expect(orden[0]!.llegaEnvio).toBeNull();
  });

  it("retiro: la más cercana que hace retiro", () => {
    const sinRetiro = { ...cabello, retiro: false };
    expect(masCercanaConRetiro([sinRetiro, centro], villaCabello)?.id).toBe(
      "centro",
    );
  });

  it("envío: respeta el radio de cada sucursal", () => {
    const corta = { ...cabello, radioKm: 1 };
    const larga = { ...centro, radioKm: 10 };
    // A 5 km de Villa Cabello la del centro llega y la de Cabello también.
    expect(masCercanaConEnvio([corta, larga], villaCabello)?.id).toBe(
      "cabello",
    );
    // En la plaza, Cabello (radio 1 km) no llega: la manda el centro.
    expect(masCercanaConEnvio([corta, larga], plaza)?.id).toBe("centro");
    expect(llegaEnvio(corta, plaza)).toBe(false);
  });

  it("envío: sin envío no llega; sin radio llega siempre", () => {
    expect(llegaEnvio({ ...centro, envio: false }, plaza)).toBe(false);
    expect(llegaEnvio({ ...cabello, radioKm: null }, plaza)).toBe(true);
    expect(masCercanaConEnvio([{ ...centro, envio: false }], plaza)).toBeNull();
  });
});

describe("se puede mandar el pedido a esa sucursal", () => {
  const centro = {
    ...sucursal("centro", plaza, { radioKm: 2 }),
    nombre: "Centro",
  };

  it("con una sola sucursal no revisa nada más", () => {
    expect(problemaDeEntrega("UNICA", null, "DELIVERY", null)).toBeNull();
  });

  it("con varias hay que elegir sucursal", () => {
    expect(problemaDeEntrega("VARIAS", null, "PICKUP", null)).toMatch(
      /Elegí la sucursal/,
    );
  });

  it("retiro: la sucursal tiene que hacer retiros", () => {
    expect(problemaDeEntrega("VARIAS", centro, "PICKUP", null)).toBeNull();
    expect(
      problemaDeEntrega("VARIAS", { ...centro, retiro: false }, "PICKUP", null),
    ).toMatch(/no hace retiros/);
  });

  it("envío: pide el punto y respeta el radio", () => {
    expect(problemaDeEntrega("VARIAS", centro, "DELIVERY", null)).toMatch(
      /Marcá tu dirección/,
    );
    expect(
      problemaDeEntrega("VARIAS", centro, "DELIVERY", costanera),
    ).toBeNull();
    expect(
      problemaDeEntrega("VARIAS", centro, "DELIVERY", villaCabello),
    ).toMatch(/Centro no llega a tu dirección \(a \d+,\d km\)/);
    expect(
      problemaDeEntrega(
        "VARIAS",
        { ...centro, envio: false },
        "DELIVERY",
        plaza,
      ),
    ).toMatch(/no hace envíos/);
  });
});

describe("direcciones encontradas cerca de las sucursales", () => {
  const rosario = { latitud: -32.9269, longitud: -60.6913, texto: "Rosario" };
  const posadas = { latitud: -27.3685, longitud: -55.8981, texto: "Posadas" };

  it("deja primero la de la ciudad de las sucursales y saca las lejanas", () => {
    expect(
      direccionesCercanas([rosario, posadas], [{ ...plaza }]).map(
        (d) => d.texto,
      ),
    ).toEqual(["Posadas"]);
  });

  it("sin sucursales ubicadas deja el orden del buscador", () => {
    expect(
      direccionesCercanas(
        [rosario, posadas],
        [{ latitud: null, longitud: null }],
      ),
    ).toEqual([rosario, posadas]);
  });

  it("si ninguna queda cerca, las ordena igual", () => {
    expect(
      direccionesCercanas([rosario], [{ ...plaza }]).map((d) => d.texto),
    ).toEqual(["Rosario"]);
  });
});

describe("qué sucursales ve un empleado en la gestión", () => {
  const base = {
    todas: false,
    deLaFarmacia: ["a", "b", "c"],
    asignadas: ["a", "b"],
    actual: "a" as string | null,
  };

  it("sin el permiso, sólo la sucursal en la que trabaja", () => {
    expect(sucursalesQueVe(base)).toEqual(["a"]);
    expect(sucursalesQueVe({ ...base, actual: "c" })).toEqual([]);
  });

  it("sin decir en cuál trabaja, las suyas", () => {
    expect(sucursalesQueVe({ ...base, actual: null })).toEqual(["a", "b"]);
  });

  it("con el permiso, todas las de la farmacia y el filtro", () => {
    expect(sucursalesQueVe({ ...base, todas: true })).toEqual(["a", "b", "c"]);
    expect(sucursalesQueVe({ ...base, todas: true, filtro: "c" })).toEqual([
      "c",
    ]);
    expect(sucursalesQueVe({ ...base, filtro: "b" })).toEqual([]);
  });
});
