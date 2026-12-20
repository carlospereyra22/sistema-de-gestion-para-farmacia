import { describe, expect, it } from "vitest";

import type { SucursalDelCatalogo } from "./catalogo-online-api";
import {
  kmLegibles,
  leerKm,
  linkDelMapa,
  problemaDeSucursales,
  resumenDeLaSucursal,
  sinLaCiudad,
} from "./catalogo-sucursales";

const sucursal = (
  datos: Partial<SucursalDelCatalogo> = {},
): SucursalDelCatalogo => ({
  branchId: "a",
  nombre: "Centro",
  direccion: "San Martín 2180",
  ciudad: "Posadas",
  provincia: "Misiones",
  telefono: "",
  latitud: -27.36,
  longitud: -55.89,
  enabled: true,
  pickupEnabled: true,
  deliveryEnabled: false,
  deliveryRadiusKm: null,
  ...datos,
});

describe("sucursales del catálogo en la gestión", () => {
  it("con una sucursal no pide nada más", () => {
    expect(
      problemaDeSucursales("UNICA", [
        sucursal({ latitud: null, longitud: null }),
      ]),
    ).toBeNull();
  });

  it("con varias pide ubicación y retiro o envío", () => {
    expect(
      problemaDeSucursales("VARIAS", [
        sucursal({ latitud: null, longitud: null }),
      ]),
    ).toMatch(/Marcá en el mapa dónde está Centro/);
    expect(
      problemaDeSucursales("VARIAS", [sucursal({ pickupEnabled: false })]),
    ).toMatch(/tiene que hacer retiro/);
    expect(
      problemaDeSucursales("VARIAS", [sucursal({ enabled: false })]),
    ).toMatch(/al menos una/);
    expect(problemaDeSucursales("VARIAS", [sucursal()])).toBeNull();
  });

  it("resume qué hace cada sucursal", () => {
    expect(resumenDeLaSucursal(sucursal())).toBe("Sólo retiro");
    expect(
      resumenDeLaSucursal(
        sucursal({ deliveryEnabled: true, deliveryRadiusKm: 2.5 }),
      ),
    ).toBe("Retiro y envío hasta 2,5 km");
    expect(
      resumenDeLaSucursal(
        sucursal({ pickupEnabled: false, deliveryEnabled: true }),
      ),
    ).toBe("Envío sin límite de distancia");
    expect(resumenDeLaSucursal(sucursal({ enabled: false }))).toBe(
      "No está en el catálogo",
    );
  });

  it("lee los km escritos con coma o punto", () => {
    expect(leerKm("5")).toEqual({ texto: "5", km: 5 });
    expect(leerKm("2.5")).toEqual({ texto: "2,5", km: 2.5 });
    expect(leerKm("2,55")).toEqual({ texto: "2,5", km: 2.5 });
    expect(leerKm("")).toEqual({ texto: "", km: null });
    expect(leerKm("abc")).toEqual({ texto: "", km: null });
    expect(kmLegibles(10)).toBe("10 km");
  });

  it("arma el link a Google Maps", () => {
    expect(linkDelMapa(-27.36, -55.89)).toBe(
      "https://www.google.com/maps/search/?api=1&query=-27.36,-55.89",
    );
  });

  it("guarda la dirección sin repetir la ciudad", () => {
    expect(sinLaCiudad("San Martín 2180, Posadas", "Posadas")).toBe(
      "San Martín 2180",
    );
    expect(sinLaCiudad("  Junín  2000 ", "")).toBe("Junín 2000");
    expect(sinLaCiudad("Posadas", "Posadas")).toBe("Posadas");
  });
});
