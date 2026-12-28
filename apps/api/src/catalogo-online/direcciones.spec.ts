import {
  BuscadorDeDirecciones,
  consultaConZona,
  leerGeoref,
  leerInversa,
  leerLugar,
  leerNominatim,
  textoCorto,
} from "./direcciones";

const zona = { ciudad: "Posadas", provincia: "Misiones" };

const respuesta = (cuerpo: unknown, ok = true) =>
  ({ ok, status: ok ? 200 : 503, json: async () => cuerpo }) as Response;

const deNominatim = [
  {
    lat: "-27.3656235",
    lon: "-55.8973701",
    display_name:
      "2180, San Martín, Centro, Centro de Integración Territorial Centro, Posadas, Municipio de Posadas, Capital, Misiones, N3300, Argentina",
  },
];

describe("buscar direcciones", () => {
  it("suma la ciudad y la provincia si no las escribió", () => {
    expect(consultaConZona("San Martín  2180", zona)).toBe(
      "San Martín 2180, Posadas, Misiones",
    );
    expect(consultaConZona("Junín 2000, posadas", zona)).toBe(
      "Junín 2000, posadas, Misiones",
    );
  });

  it("deja el texto de Nominatim corto y legible", () => {
    expect(textoCorto(deNominatim[0]!.display_name)).toBe(
      "San Martín 2180, Centro, Posadas, Capital",
    );
  });

  it("lee Nominatim y descarta lo que no tiene punto", () => {
    expect(
      leerNominatim([
        ...deNominatim,
        { lat: "x", lon: "1", display_name: "y" },
      ]),
    ).toEqual([
      {
        texto: "San Martín 2180, Centro, Posadas, Capital",
        latitud: -27.3656235,
        longitud: -55.8973701,
      },
    ]);
    expect(leerNominatim({ error: "no" })).toEqual([]);
  });

  it("lee Georef sólo con ubicación", () => {
    expect(
      leerGeoref({
        direcciones: [
          {
            nomenclatura: "COLON 1500, Capital, Misiones",
            ubicacion: { lat: -27.3641, lon: -55.8942 },
          },
          { nomenclatura: "SIN PUNTO", ubicacion: { lat: null, lon: null } },
        ],
      }),
    ).toEqual([
      {
        texto: "COLON 1500, Capital, Misiones",
        latitud: -27.3641,
        longitud: -55.8942,
      },
    ]);
  });

  it("usa Georef si Nominatim no encuentra y guarda lo encontrado", async () => {
    const buscador = new BuscadorDeDirecciones();
    const pedidos: string[] = [];
    buscador.usarPedido(async (url) => {
      pedidos.push(url);
      return url.includes("georef")
        ? respuesta({
            direcciones: [
              {
                nomenclatura: "COLON 1500, Capital, Misiones",
                ubicacion: { lat: -27.36, lon: -55.89 },
              },
            ],
          })
        : respuesta([]);
    });
    const primero = await buscador.buscar("Colón 1500", zona);
    expect(primero).toHaveLength(1);
    expect(pedidos).toHaveLength(2);
    expect(pedidos[0]).toContain("nominatim");
    await buscador.buscar("colon 1500", zona);
    expect(pedidos).toHaveLength(2);
  });

  it("si los dos fallan no rompe: devuelve vacío", async () => {
    const buscador = new BuscadorDeDirecciones();
    buscador.usarPedido(async () => respuesta(null, false));
    await expect(buscador.buscar("San Martín 2180", zona)).resolves.toEqual([]);
  });

  it("no busca textos de menos de 3 letras", async () => {
    const buscador = new BuscadorDeDirecciones();
    const pedir = jest.fn();
    buscador.usarPedido(pedir);
    await expect(buscador.buscar("ab", zona)).resolves.toEqual([]);
    expect(pedir).not.toHaveBeenCalled();
  });

  it("arma la dirección de un punto con calle y altura", () => {
    expect(
      leerInversa({
        address: { road: "Junín", house_number: "2000" },
        display_name: "2000, Junín, Centro, Posadas",
      }),
    ).toBe("Junín 2000");
    expect(leerInversa({ address: { road: "Ruta 12" } })).toBe("Ruta 12");
    expect(
      leerInversa({ display_name: "Plaza 9 de Julio, Posadas, Argentina" }),
    ).toBe("Plaza 9 de Julio, Posadas");
    expect(leerInversa({ error: "Unable to geocode" })).toBeNull();
  });

  it("separa la dirección de un punto en partes (SISTEMA-218)", () => {
    // Respuestas reales de OpenStreetMap, del 28/12/2026.
    expect(
      leerLugar({
        address: {
          house_number: "2025",
          road: "Bolívar",
          neighbourhood: "Centro",
          city_district: "Posadas",
          city: "Municipio de Posadas",
          state_district: "Departamento Capital",
          "ISO3166-2-lvl4": "AR-N",
        },
      }),
    ).toEqual({
      provinciaId: "AR-N",
      localidades: ["Posadas", "Centro", "Capital"],
      calle: "Bolívar",
      altura: "2025",
    });
    // En Capital, el barrio; "Buenos Aires" es otra provincia.
    expect(
      leerLugar({
        address: {
          road: "Avenida Corrientes",
          quarter: "Microcentro",
          suburb: "San Nicolás",
          city: "Buenos Aires",
          "ISO3166-2-lvl4": "AR-C",
        },
      }).localidades,
    ).toEqual(["San Nicolás", "Microcentro"]);
    expect(leerLugar({ error: "Unable to geocode" })).toEqual({
      provinciaId: "",
      localidades: [],
      calle: "",
      altura: "",
    });
  });

  it("un corte no queda guardado: al volver a tocar pregunta de nuevo", async () => {
    const buscador = new BuscadorDeDirecciones();
    let anda = false;
    buscador.usarPedido(async () =>
      respuesta({ address: { road: "Junín", house_number: "2000" } }, anda),
    );
    const punto = { latitud: -27.36851, longitud: -55.89811 };
    await expect(buscador.lugar(punto)).resolves.toBeNull();
    anda = true;
    await expect(buscador.lugar(punto)).resolves.toMatchObject({
      calle: "Junín",
      altura: "2000",
    });
  });

  it("pide la dirección de un punto una sola vez", async () => {
    const buscador = new BuscadorDeDirecciones();
    const pedir = jest.fn(async () =>
      respuesta({ address: { road: "Junín", house_number: "2000" } }),
    );
    buscador.usarPedido(pedir);
    const punto = { latitud: -27.36851, longitud: -55.89811 };
    await expect(buscador.inversa(punto)).resolves.toBe("Junín 2000");
    await expect(
      buscador.inversa({ latitud: -27.36852, longitud: -55.89812 }),
    ).resolves.toBe("Junín 2000");
    expect(pedir).toHaveBeenCalledTimes(1);
  });
});
