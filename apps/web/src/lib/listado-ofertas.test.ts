import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  consultarOfertas,
  registrarCambioOferta,
  type InicioOfertas,
} from "./listado-ofertas";
import { getOfertas, type DetalleOferta, type Oferta } from "./ofertas-api";

vi.mock("./ofertas-api", () => ({ getOfertas: vi.fn() }));

const pedir = vi.mocked(getOfertas);
const oferta = { id: "1", name: "Higiene", estado: "ACTIVA" } as Oferta;
const guardada: DetalleOferta = {
  ...oferta,
  estado: "PAUSADA",
  historial: [],
  ventas: [],
};

describe("primer dibujo de Ofertas", () => {
  beforeEach(() => {
    pedir.mockReset();
  });

  it("comparte la lectura de fondo con la pantalla y revalida sin vaciar la tabla", async () => {
    const inicio: InicioOfertas = {};
    pedir.mockResolvedValueOnce([oferta]).mockResolvedValueOnce([]);
    const fondo = consultarOfertas(inicio, "t", "empresa");
    expect(consultarOfertas(inicio, "t", "empresa")).toBe(fondo);
    await fondo;
    const recarga = consultarOfertas(inicio, "t", "empresa");
    expect(inicio.datos).toEqual([oferta]);
    await recarga;
    expect(inicio.datos).toEqual([]);
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it("separa las lecturas y las filas de cada contexto", async () => {
    const a: InicioOfertas = {},
      b: InicioOfertas = {};
    pedir.mockResolvedValueOnce([oferta]).mockResolvedValueOnce([]);
    await Promise.all([
      consultarOfertas(a, "t", "empresa"),
      consultarOfertas(b, "t", "empresa"),
    ]);
    expect(a.datos).toEqual([oferta]);
    expect(b.datos).toEqual([]);
  });

  it("una respuesta anterior a la pausa no repone la oferta ni cancela el pedido nuevo", async () => {
    const inicio: InicioOfertas = { datos: [oferta] };
    let terminar!: (datos: Oferta[]) => void;
    pedir.mockResolvedValueOnce([oferta]).mockReturnValueOnce(
      new Promise((resolve) => {
        terminar = resolve;
      }),
    );
    const viejo = consultarOfertas(inicio, "t", "empresa");
    registrarCambioOferta(inicio, guardada);
    const nuevo = consultarOfertas(inicio, "t", "empresa");
    await viejo;
    expect(inicio.datos).toEqual([{ ...oferta, estado: "PAUSADA" }]);
    expect(inicio.pendiente).toBe(nuevo);
    terminar([]);
    await nuevo;
    expect(inicio.datos).toEqual([]);
  });

  it("un alta con filtros se refleja al limpiarlos, sin conservar el historial del detalle", () => {
    const inicio: InicioOfertas = { datos: [] };
    registrarCambioOferta(inicio, guardada);
    expect(inicio.datos).toEqual([{ ...oferta, estado: "PAUSADA" }]);
  });

  it("si falla la actualización conserva la copia y permite reintentar", async () => {
    const inicio: InicioOfertas = { datos: [oferta] };
    pedir.mockRejectedValueOnce(new Error("red")).mockResolvedValueOnce([]);
    await expect(consultarOfertas(inicio, "t", "empresa")).rejects.toThrow(
      "red",
    );
    expect(inicio.datos).toEqual([oferta]);
    await consultarOfertas(inicio, "t", "empresa");
    expect(inicio.datos).toEqual([]);
  });
});
