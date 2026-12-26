import { describe, expect, it } from "vitest";
import {
  MAXIMO_DE_RENGLONES,
  cambiarCantidad,
  cambiarLote,
  loteLibre,
  lotesPorProducto,
  paraMandar,
  problemaDe,
  sumarOtroLote,
  sumarProducto,
  textoDelLote,
  totalesDe,
  type LoteParaMandar,
  type Renglon,
} from "./renglones-de-transferencia";

const lote = (cambios: Partial<LoteParaMandar>): LoteParaMandar => ({
  id: "a",
  productId: "ibu",
  number: "A1",
  quantity: 2,
  expiresAt: "2027-05-31T00:00:00.000Z",
  expiryStatus: "AVAILABLE",
  ...cambios,
});
const ibu = { id: "ibu", nombre: "Ibuprofeno 600", detalle: "Bagó · Caja" };
const pañal = { id: "pañal", nombre: "Pañales XG", detalle: "Huggies" };
const sumar = (
  renglones: Renglon[],
  producto = ibu,
  lotes: LoteParaMandar[] = [lote({})],
) => {
  const resultado = sumarProducto(renglones, producto, lotes);
  if ("motivo" in resultado) throw new Error(resultado.motivo);
  return resultado;
};

describe("renglones de una transferencia (SISTEMA-203)", () => {
  it("suma varios productos, con el último arriba", () => {
    const uno = sumar([]).renglones;
    const { renglones, lotId } = sumar(uno, pañal, [
      lote({ id: "p", productId: "pañal", quantity: 40 }),
    ]);
    expect(lotId).toBe("p");
    expect(renglones.map(({ nombre }) => nombre)).toEqual([
      "Pañales XG",
      "Ibuprofeno 600",
    ]);
    expect(totalesDe(renglones)).toEqual({ productos: 2, unidades: 2 });
    expect(paraMandar(renglones)).toEqual([
      { lotId: "p", quantity: 1 },
      { lotId: "a", quantity: 1 },
    ]);
  });

  it("al escanear otra vez suma una, y con el lote completo sigue con el que vence después", () => {
    const lotes = [lote({}), lote({ id: "b", number: "B2", quantity: 1 })];
    let renglones: Renglon[] = [];
    for (let i = 0; i < 3; i++)
      renglones = sumar(renglones, ibu, lotes).renglones;
    expect(paraMandar(renglones)).toEqual([
      { lotId: "b", quantity: 1 },
      { lotId: "a", quantity: 2 },
    ]);
    // Es un solo producto, aunque salga de dos lotes.
    expect(totalesDe(renglones)).toEqual({ productos: 1, unidades: 3 });
    expect(sumarProducto(renglones, ibu, lotes)).toEqual({
      motivo: "TODO_CARGADO",
    });
  });

  it("avisa sin stock y no pasa del máximo", () => {
    expect(sumarProducto([], ibu, [])).toEqual({ motivo: "SIN_STOCK" });
    const llena = Array.from({ length: MAXIMO_DE_RENGLONES }, (_, i) => ({
      ...sumar([]).renglones[0]!,
      lotId: `otro-${i}`,
    }));
    expect(sumarProducto(llena, ibu, [lote({})])).toEqual({ motivo: "MUCHOS" });
  });

  it("ofrece primero lo que vence antes y lo vencido al final", () => {
    const grupos = lotesPorProducto([
      lote({ id: "sin-fecha", expiresAt: null }),
      lote({ id: "vencido", expiresAt: "2024-01-31", expiryStatus: "EXPIRED" }),
      lote({ id: "2028", expiresAt: "2028-01-31" }),
      lote({ id: "2027", expiresAt: "2027-01-31" }),
      lote({ id: "agotado", quantity: 0 }),
      lote({ id: "p", productId: "pañal" }),
    ]);
    expect(grupos.get("ibu")!.map(({ id }) => id)).toEqual([
      "2027",
      "2028",
      "sin-fecha",
      "vencido",
    ]);
    expect(grupos.get("pañal")).toHaveLength(1);
  });

  it("parte un producto en dos lotes y cambia de lote sin repetirlo", () => {
    const lotes = [
      lote({}),
      lote({ id: "b", number: "B2" }),
      lote({ id: "c", number: "C3" }),
    ];
    const uno = sumar([], ibu, lotes).renglones;
    const libre = loteLibre(uno, lotes)!;
    const dos = sumarOtroLote(uno, uno[0]!, libre);
    expect(dos.map(({ lotId }) => lotId)).toEqual(["a", "b"]);
    const cambiado = cambiarLote(dos, "a", loteLibre(dos, lotes)!);
    expect(cambiado.map(({ lote: texto }) => texto)).toEqual([
      "Lote C3 · vence 05/2027",
      "Lote B2 · vence 05/2027",
    ]);
    expect(loteLibre(cambiado, lotes)?.id).toBe("a");
  });

  it("deja escribir la cantidad y dice qué corregir", () => {
    const [renglon] = sumar([]).renglones;
    const con = (escrito: string) =>
      cambiarCantidad([renglon!], "a", escrito)[0]!;
    expect(con("012").cantidad).toBe("12");
    expect(con("1,5").cantidad).toBe("15");
    expect(con("").cantidad).toBe("");
    expect(problemaDe(con("2"), lote({}), true)).toBeUndefined();
    expect(problemaDe(con("3"), lote({}), true)).toBe("Hay 2 en este lote.");
    expect(problemaDe(con("3"), lote({ quantity: 1 }), true)).toBe(
      "Hay una sola en este lote.",
    );
    expect(problemaDe(con(""), lote({}), true)).toBe("Poné cuántas mandás.");
    expect(problemaDe(con("0"), lote({}), true)).toBe("Poné cuántas mandás.");
    expect(problemaDe(con("2"), undefined, true)).toBe(
      "Este lote ya no tiene stock.",
    );
    // Los lotes todavía no llegaron: no se afirma que no hay.
    expect(problemaDe(con("2"), undefined, false)).toBeUndefined();
  });

  it("nombra el lote con su vencimiento", () => {
    expect(textoDelLote(lote({}))).toBe("Lote A1 · vence 05/2027");
    expect(textoDelLote(lote({ number: "Sin lote", expiresAt: null }))).toBe(
      "Sin lote",
    );
    expect(textoDelLote(lote({ expiryStatus: "EXPIRED" }))).toBe(
      "Lote A1 · vencido 05/2027",
    );
  });
});
