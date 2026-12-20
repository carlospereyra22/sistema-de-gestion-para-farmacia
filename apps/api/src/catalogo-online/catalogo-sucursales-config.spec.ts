import {
  datosQueCambian,
  problemaDeSucursales,
} from "./catalogo-sucursales.service";

const nombres = new Map([
  ["a", "Centro"],
  ["b", "Villa Cabello"],
]);
const fila = (branchId: string, datos: Record<string, unknown> = {}) => ({
  branchId,
  enabled: true,
  pickupEnabled: true,
  deliveryEnabled: false,
  deliveryRadiusKm: null,
  latitud: -27.36,
  longitud: -55.89,
  ...datos,
});

describe("Configuración → Sucursales del catálogo", () => {
  it("con una sucursal sólo revisa que los datos sean válidos", () => {
    expect(
      problemaDeSucursales(
        {
          modo: "UNICA",
          sucursales: [fila("a", { latitud: null, longitud: null })],
        },
        nombres,
      ),
    ).toBeNull();
  });

  it("rechaza sucursales ajenas o repetidas", () => {
    expect(
      problemaDeSucursales({ modo: "UNICA", sucursales: [fila("x")] }, nombres),
    ).toMatch(/ya no existe/);
    expect(
      problemaDeSucursales(
        { modo: "UNICA", sucursales: [fila("a"), fila("a")] },
        nombres,
      ),
    ).toMatch(/repetida/);
  });

  it("pide las dos coordenadas y un radio positivo", () => {
    expect(
      problemaDeSucursales(
        { modo: "UNICA", sucursales: [fila("a", { longitud: null })] },
        nombres,
      ),
    ).toMatch(/ubicación de Centro/);
    expect(
      problemaDeSucursales(
        { modo: "UNICA", sucursales: [fila("a", { deliveryRadiusKm: 0 })] },
        nombres,
      ),
    ).toMatch(/radio de envío de Centro/);
  });

  it("con varias: al menos una, todas ubicadas y con retiro o envío", () => {
    expect(
      problemaDeSucursales(
        { modo: "VARIAS", sucursales: [fila("a", { enabled: false })] },
        nombres,
      ),
    ).toMatch(/al menos una/);
    expect(
      problemaDeSucursales(
        {
          modo: "VARIAS",
          sucursales: [fila("a"), fila("b", { latitud: null, longitud: null })],
        },
        nombres,
      ),
    ).toMatch(/Marcá en el mapa dónde está Villa Cabello/);
    expect(
      problemaDeSucursales(
        { modo: "VARIAS", sucursales: [fila("a", { pickupEnabled: false })] },
        nombres,
      ),
    ).toMatch(/Centro tiene que hacer retiro/);
    expect(
      problemaDeSucursales(
        {
          modo: "VARIAS",
          sucursales: [
            fila("a"),
            fila("b", { enabled: false, latitud: null, longitud: null }),
          ],
        },
        nombres,
      ),
    ).toBeNull();
  });
});

describe("datos de la sucursal editados desde el catálogo", () => {
  const actual = {
    name: "Centro",
    address: "",
    city: "Posadas",
    province: "Misiones",
    phone: "",
  };

  it("sólo cambia lo que se tocó", () => {
    expect(
      datosQueCambian(actual, {
        nombre: " Centro ",
        direccion: "San Martín 2180",
        ciudad: "Posadas",
        provincia: "Misiones",
        telefono: "3764 123456",
      }),
    ).toEqual({ address: "San Martín 2180", phone: "3764 123456" });
  });

  it("pide nombre", () => {
    expect(
      problemaDeSucursales(
        {
          modo: "UNICA",
          sucursales: [
            fila("a", {
              datos: {
                nombre: " ",
                direccion: "",
                ciudad: "",
                provincia: "",
                telefono: "",
              },
            }),
          ],
        },
        nombres,
      ),
    ).toMatch(/tiene que tener nombre/);
  });
});
