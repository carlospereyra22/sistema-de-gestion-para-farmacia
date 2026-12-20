import { describe, expect, it } from "vitest";

import {
  convienePedirUbicacion,
  distanciaLegible,
  faltaEnLaEntrega,
  fijarSucursalParaLaApi,
  guardarEleccion,
  leerEleccion,
  marcarUbicacionPedida,
  normalizarEleccion,
  sucursalParaLaApi,
  textoDelBoton,
  yaSePidioUbicacion,
  type EleccionDeEntrega,
} from "./sucursal";

const ID = "11111111-2222-3333-4444-555555555555";

function memoria() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

const centro = {
  nombre: "Centro",
  direccion: "San Martín 2180",
  ciudad: "Posadas",
};

describe("lo que eligió el cliente con varias sucursales", () => {
  it("se guarda y se lee por catálogo", () => {
    const almacen = memoria();
    const eleccion: EleccionDeEntrega = {
      entrega: "PICKUP",
      sucursalId: ID,
      direccion: null,
      latitud: null,
      longitud: null,
    };
    guardarEleccion("farmacia", eleccion, almacen);
    expect(leerEleccion("farmacia", almacen)).toEqual(eleccion);
    expect(leerEleccion("otra", almacen)).toBeNull();
    guardarEleccion("farmacia", null, almacen);
    expect(leerEleccion("farmacia", almacen)).toBeNull();
  });

  it("descarta lo guardado que no tiene sentido", () => {
    expect(normalizarEleccion({ sucursalId: "x" })).toBeNull();
    expect(normalizarEleccion("cualquier cosa")).toBeNull();
    expect(
      normalizarEleccion({ sucursalId: ID, latitud: -27.3, longitud: "no" }),
    ).toMatchObject({ latitud: null, longitud: null, entrega: null });
  });

  it("recuerda que ya se pidió la ubicación", () => {
    const almacen = memoria();
    expect(yaSePidioUbicacion("f", almacen)).toBe(false);
    marcarUbicacionPedida("f", almacen);
    expect(yaSePidioUbicacion("f", almacen)).toBe(true);
  });

  it("el botón del encabezado dice qué eligió", () => {
    expect(textoDelBoton(null, null)).toEqual({
      arriba: "¿Cómo lo recibís?",
      abajo: "Elegí retiro o envío",
    });
    expect(
      textoDelBoton(
        {
          entrega: "PICKUP",
          sucursalId: ID,
          direccion: null,
          latitud: null,
          longitud: null,
        },
        centro,
      ),
    ).toEqual({ arriba: "Retiro en Centro", abajo: "San Martín 2180" });
    expect(
      textoDelBoton(
        {
          entrega: "DELIVERY",
          sucursalId: ID,
          direccion: "Junín 2000",
          latitud: -27.3,
          longitud: -55.9,
        },
        centro,
      ),
    ).toEqual({ arriba: "Envío desde Centro", abajo: "Junín 2000" });
    expect(
      textoDelBoton(
        {
          entrega: null,
          sucursalId: ID,
          direccion: null,
          latitud: -27,
          longitud: -55,
        },
        centro,
      ).arriba,
    ).toBe("La más cercana");
  });

  it("pide la ubicación una sola vez y nunca con el permiso bloqueado", () => {
    const base = { modo: "VARIAS" as const, eleccion: null, yaPedida: false };
    expect(convienePedirUbicacion({ ...base, permiso: "prompt" })).toBe(true);
    expect(convienePedirUbicacion({ ...base, permiso: "denied" })).toBe(false);
    expect(
      convienePedirUbicacion({ ...base, yaPedida: true, permiso: "granted" }),
    ).toBe(false);
    expect(
      convienePedirUbicacion({ ...base, modo: "UNICA", permiso: "granted" }),
    ).toBe(false);
  });

  it("para pedir con varias sucursales hay que elegir sucursal y, con envío, la dirección", () => {
    expect(faltaEnLaEntrega("UNICA", null, "DELIVERY")).toBeNull();
    expect(faltaEnLaEntrega("VARIAS", null, "PICKUP")).toMatch(/sucursal/);
    const cercana = {
      entrega: null,
      sucursalId: ID,
      direccion: null,
      latitud: -27,
      longitud: -55,
    };
    expect(faltaEnLaEntrega("VARIAS", cercana, "PICKUP")).toMatch(/retirás/);
    expect(
      faltaEnLaEntrega("VARIAS", { ...cercana, entrega: "PICKUP" }, "PICKUP"),
    ).toBeNull();
    expect(
      faltaEnLaEntrega(
        "VARIAS",
        { ...cercana, entrega: "DELIVERY", direccion: "Junín 2000" },
        "DELIVERY",
      ),
    ).toBeNull();
  });

  it("la sucursal para la API se fija y se lee", () => {
    fijarSucursalParaLaApi(ID);
    expect(sucursalParaLaApi()).toBe(ID);
    fijarSucursalParaLaApi(null);
    expect(sucursalParaLaApi()).toBeNull();
  });

  it("escribe la distancia legible", () => {
    expect(distanciaLegible(2.34)).toBe("2,3 km");
    expect(distanciaLegible(0.4)).toBe("400 m");
  });
});
