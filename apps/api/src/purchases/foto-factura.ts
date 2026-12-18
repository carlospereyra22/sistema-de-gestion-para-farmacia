import { z } from "zod";

/**
 * Leer la foto de una factura de compra con una IA que ve imágenes (SISTEMA-137).
 * La IA sólo transcribe renglones; el sistema los valida acá y el usuario los
 * revisa en la misma pantalla que un PDF antes de agregarlos a la compra.
 */

export const TIPOS_DE_FOTO = ["image/jpeg", "image/png", "image/webp"] as const;
export type TipoDeFoto = (typeof TIPOS_DE_FOTO)[number];
/** La web achica la foto antes de mandarla; esto es el tope de seguridad. */
export const PESO_MAXIMO_FOTO = 8 * 1024 * 1024;
/** Renglones que se aceptan de una foto. */
export const MAXIMO_RENGLONES = 300;

export const INSTRUCCIONES_FOTO = [
  "Sos un lector de facturas de compra de droguerías argentinas.",
  "Transcribí cada renglón de producto de la imagen, tal como está escrito. Puede ser una factura, un remito o un presupuesto, impreso o en una foto torcida.",
  "Ignorá lo escrito a mano (tildes, marcas, firmas, anotaciones): no es parte de la descripción ni de los números.",
  'Devolvé sólo JSON: {"renglones":[{"codigo":"...","descripcion":"...","laboratorio":"...","cantidad":0,"precioUnitario":0,"importe":0}]}.',
  "codigo: el código de barras (EAN, 8 a 14 dígitos) o el troquel o código del renglón; vacío si no hay.",
  "descripcion: el nombre del producto con su presentación, exactamente como figura (no lo corrijas ni lo completes).",
  "laboratorio: el laboratorio del renglón si el comprobante lo trae en su propia columna (Laboratorio, Lab.); vacío si no.",
  "cantidad: las unidades facturadas del renglón (número entero).",
  "precioUnitario: el precio unitario neto del renglón (con los descuentos del renglón, sin IVA), con punto decimal; null si no se lee o si el comprobante no lo trae.",
  "importe: el importe total del renglón (cantidad × precio), con punto decimal; null si no se lee. Los remitos suelen traer sólo este importe, con títulos como Valor Ref., Importe o Total: ponelo acá y dejá precioUnitario en null.",
  "No inventes renglones ni datos: si un número no se lee bien, poné null.",
  "No incluyas subtotales, totales, impuestos, percepciones ni renglones que no sean productos.",
].join("\n");

const numeroOTexto = z.union([z.number(), z.string()]).nullish();
export const RespuestaFoto = z.object({
  renglones: z
    .array(
      z.object({
        codigo: z.union([z.string(), z.number()]).nullish(),
        descripcion: z.string().nullish(),
        laboratorio: z.union([z.string(), z.number()]).nullish(),
        cantidad: numeroOTexto,
        precioUnitario: numeroOTexto,
        importe: numeroOTexto,
      }),
    )
    .max(MAXIMO_RENGLONES * 2),
});

export type RenglonDeFoto = {
  code: string;
  name: string;
  quantity: number | null;
  /** Pesos con dos decimales (como el lector de PDF), o null. */
  cost: number | null;
};

/** Cantidad entera entre 1 y 1.000.000; si no, null. */
export function cantidadDeFoto(valor: unknown): number | null {
  const texto =
    typeof valor === "number" ? String(valor) : String(valor ?? "").trim();
  const limpio = /^\d{1,3}(?:\.\d{3})+$/.test(texto)
    ? texto.replace(/\./g, "")
    : texto.replace(/,0+$/, "").replace(/\.0+$/, "");
  if (!/^\d+$/.test(limpio)) return null;
  const n = Number(limpio);
  return Number.isSafeInteger(n) && n > 0 && n <= 1_000_000 ? n : null;
}

/**
 * Precio en pesos: acepta 1234.56, "1234,56" o "1.234,56". Devuelve el número
 * redondeado a centavos, o null si no se puede leer con seguridad.
 */
export function precioDeFoto(valor: unknown): number | null {
  if (typeof valor === "number")
    return Number.isFinite(valor) && valor >= 0 && valor < 1e10
      ? Math.round(valor * 100) / 100
      : null;
  const texto = String(valor ?? "")
    .replace(/(?:AR\$|\$|\s)/gi, "")
    .trim();
  if (!texto || !/^[\d.,]+$/.test(texto)) return null;
  const coma = texto.lastIndexOf(",");
  const punto = texto.lastIndexOf(".");
  const decimal = Math.max(coma, punto);
  const decimales = texto.length - decimal - 1;
  const conDecimales = decimal >= 0 && decimales >= 1 && decimales <= 2;
  const entero = (conDecimales ? texto.slice(0, decimal) : texto).replace(
    /[.,]/g,
    "",
  );
  const fraccion = conDecimales ? texto.slice(decimal + 1) : "";
  if (!/^\d+$/.test(entero)) return null;
  const n = Number(`${entero}.${fraccion || "0"}`);
  return Number.isFinite(n) && n < 1e10 ? Math.round(n * 100) / 100 : null;
}

/**
 * El costo unitario del renglón: el precio unitario si lo trae; si no, el
 * importe del renglón ÷ la cantidad (remitos con "Valor Ref.", SISTEMA-158).
 */
export function costoDeFoto(
  precioUnitario: unknown,
  importe: unknown,
  cantidad: unknown,
): number | null {
  const precio = precioDeFoto(precioUnitario);
  if (precio !== null) return precio;
  const total = precioDeFoto(importe);
  const unidades = cantidadDeFoto(cantidad);
  return total !== null && unidades
    ? Math.round((total / unidades) * 100) / 100
    : null;
}

const sinMarcas = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/**
 * La descripción con el laboratorio de su columna, si no lo dice ya
 * (SISTEMA-163): "AMOXICILINA 500 MG X 80 COMP - savant". Sin él, un genérico
 * no encuentra la marca de ese laboratorio (FABAMOX de Savant), igual que en
 * la importación de Excel (SISTEMA-160).
 */
export function descripcionConLaboratorio(
  descripcion: string,
  laboratorio: string,
): string {
  const lab = laboratorio.replace(/\s+/g, " ").trim().slice(0, 80);
  return lab && descripcion && !sinMarcas(descripcion).includes(sinMarcas(lab))
    ? `${descripcion} - ${lab}`
    : descripcion;
}

/** Los renglones válidos de la respuesta de la IA. */
export function renglonesDeFoto(respuesta: unknown): RenglonDeFoto[] | null {
  const leida = RespuestaFoto.safeParse(respuesta);
  if (!leida.success) return null;
  return leida.data.renglones
    .map((r) => ({
      code: String(r.codigo ?? "")
        .replace(/\s/g, "")
        .slice(0, 60),
      name: descripcionConLaboratorio(
        String(r.descripcion ?? "")
          .replace(/\s+/g, " ")
          .trim(),
        String(r.laboratorio ?? ""),
      ).slice(0, 300),
      quantity: cantidadDeFoto(r.cantidad),
      cost: costoDeFoto(r.precioUnitario, r.importe, r.cantidad),
    }))
    .filter((r) => r.name || r.code)
    .slice(0, MAXIMO_RENGLONES);
}
