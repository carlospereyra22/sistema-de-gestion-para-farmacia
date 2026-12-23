import { apiFetch as fetch } from "./api-fetch";
import { apiBaseUrl, type MedicineReference } from "./api";
import type { ImportRow } from "./purchase-excel";
import type { InvoiceLine } from "./purchase-invoice-pdf";
import { prepararArchivo } from "./archivos-chat";

/**
 * Reconocer los productos de una factura en el servidor (SISTEMA-137): lo
 * aprendido de cada proveedor, el padrón de medicamentos y el nombre por
 * partes. "vinculado" es seguro; "sugerido" lo confirma el usuario.
 */
export type Reconocido = {
  rowNumber: number;
  estado: "vinculado" | "sugerido" | "varios";
  productId: string | null;
  /** "ia": lo propuso la IA (SISTEMA-137), siempre "sugerido". */
  como: "proveedor" | "codigo" | "padron" | "nombre" | "ia";
};

/**
 * El medicamento de la base sugerido para un renglón sin código de barras que
 * no está en el catálogo (SISTEMA-157): con su código y su PVP se crea el
 * producto. "reglas": el único candidato; "ia": lo eligieron dos modelos.
 */
export type EnLaBase = {
  rowNumber: number;
  como: "reglas" | "ia";
  referencia: MedicineReference & { priceMinor: number };
  /**
   * El producto del catálogo que ya es ese medicamento (SISTEMA-158): se
   * propone vincularlo en vez de crear otro.
   */
  productoId?: string;
  /**
   * Cómo viene armada la caja según la factura (SISTEMA-158): reglas o IA,
   * controlado con la cuenta en el servidor. Sin él no se sabe.
   */
  armado?: {
    blisteres: number;
    porBlister: number;
    total: number;
    como: "reglas" | "ia";
  };
  /** El total de unidades de la caja (factura o base), si se sabe. */
  unidades?: number;
};

/**
 * Reparte las sugerencias de la base (SISTEMA-158): lo que ya está en el
 * catálogo pasa a ser una sugerencia del catálogo ("¿Es …?"); el resto queda
 * para crear.
 */
export function repartirEnLaBase(sugeridos: readonly EnLaBase[]) {
  const yaCargados: Reconocido[] = [];
  const paraCrear: EnLaBase[] = [];
  for (const s of sugeridos)
    if (s.productoId)
      yaCargados.push({
        rowNumber: s.rowNumber,
        estado: "sugerido",
        productId: s.productoId,
        como: "padron",
      });
    else paraCrear.push(s);
  return { yaCargados, paraCrear };
}

export type Reconocimiento = {
  reconocer: (
    rows: { rowNumber: number; code: string; name: string }[],
  ) => Promise<Reconocido[]>;
  /**
   * Lo que no se reconoció, con IA (SISTEMA-137): el mismo medicamento escrito de
   * otra manera. Sólo propone; el usuario acepta.
   */
  reconocerConIa?: (
    rows: { rowNumber: number; code: string; name: string }[],
  ) => Promise<Reconocido[]>;
  /** Sugerencias de la base de medicamentos (SISTEMA-157). */
  enLaBase?: (
    rows: { rowNumber: number; code: string; name: string }[],
  ) => Promise<EnLaBase[]>;
  aprender: (
    links: { code: string; name: string; productId: string }[],
  ) => Promise<void>;
  /** Lee los renglones de la foto de una factura con IA (SISTEMA-137). */
  leerFoto?: (foto: File) => Promise<InvoiceLine[]>;
};

/** Las fotos que lee el servidor. */
export const TIPOS_DE_FOTO = ["image/jpeg", "image/png", "image/webp"];
export const esFotoDeFactura = (archivo: File) =>
  TIPOS_DE_FOTO.includes(archivo.type) ||
  /\.(jpe?g|png|webp)$/i.test(archivo.name);

const tipoDeFoto = (contenido: Blob, nombre: string) =>
  TIPOS_DE_FOTO.includes(contenido.type)
    ? contenido.type
    : /\.png$/i.test(nombre)
      ? "image/png"
      : /\.webp$/i.test(nombre)
        ? "image/webp"
        : "image/jpeg";

/** El mensaje del servidor, si lo hay; si no, el de respaldo. */
async function mensajeDelServidor(response: Response, respaldo: string) {
  try {
    const cuerpo = (await response.json()) as { message?: unknown };
    if (typeof cuerpo.message === "string" && cuerpo.message)
      return cuerpo.message;
  } catch {
    // Sin cuerpo JSON: queda el de respaldo.
  }
  return respaldo;
}

/** Texto del estado de un renglón reconocido en el servidor. */
export function textoReconocido(r: Reconocido) {
  if (r.estado === "varios") return "Hay varios parecidos: elegí cuál";
  if (r.estado === "sugerido")
    return r.como === "ia"
      ? "Sugerido por IA: revisalo"
      : r.como === "padron"
        ? "Ya lo tenés cargado: revisalo"
        : "Sugerido: revisalo";
  return {
    proveedor: "Aprendido del proveedor",
    codigo: "Por código",
    padron: "Por código del padrón",
    nombre: "Por nombre",
    ia: "Sugerido por IA",
  }[r.como];
}

/** Los renglones que el navegador no pudo vincular solo. */
export const renglonesParaReconocer = (rows: readonly ImportRow[]) =>
  rows
    .filter((r) => !r.productId && (r.code.trim() || r.name.trim()))
    .slice(0, 500)
    .map((r) => ({
      rowNumber: r.rowNumber,
      code: r.code.trim().slice(0, 60),
      name: r.name.trim().slice(0, 300),
    }));

type RenglonPreguntado = ReturnType<typeof renglonesParaReconocer>[number];
export const claveDelRenglon = (renglon: RenglonPreguntado) =>
  JSON.stringify([renglon.rowNumber, renglon.code, renglon.name]);

/**
 * Si hay que volver a preguntar. Que algunos ya se hayan reconocido (llegaron
 * sus productos) no es motivo: se perdía lo que estaba en camino para el resto.
 */
export const hayRenglonesNuevos = (
  renglones: readonly RenglonPreguntado[],
  preguntados: ReadonlySet<string>,
) => renglones.some((r) => !preguntados.has(claveDelRenglon(r)));

async function enviar<T>(token: string, url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("No se pudo reconocer la factura.");
  return response.json() as Promise<T>;
}

export function reconocimientoDeCompras(
  token: string,
  organizationId: string,
  branchId: string,
  supplierId: string,
): Reconocimiento {
  const base = `${apiBaseUrl}/organizations/${organizationId}/branches/${branchId}/purchases/reconocer`;
  // Un proveedor todavía sin enviar (sin conexión) no tiene id del servidor.
  const proveedor = /^[0-9a-f-]{36}$/i.test(supplierId) ? { supplierId } : {};
  return {
    reconocer: (rows) =>
      rows.length
        ? enviar<Reconocido[]>(token, base, { ...proveedor, rows })
        : Promise.resolve([]),
    reconocerConIa: (rows) =>
      rows.length
        ? enviar<Reconocido[]>(token, `${base}/ia`, { ...proveedor, rows })
        : Promise.resolve([]),
    enLaBase: async (rows) =>
      rows.length
        ? (await enviar<EnLaBase[]>(token, `${base}/base`, { rows })).filter(
            (r) => r.referencia.priceMinor !== null,
          )
        : [],
    aprender: async (links) => {
      if (links.length)
        await enviar(token, `${base}/aprender`, { ...proveedor, links });
    },
    leerFoto: async (foto) => {
      // Las fotos grandes se achican antes de mandarlas.
      const { contenido, nombre } = await prepararArchivo(foto);
      const tipo = tipoDeFoto(contenido, nombre);
      const response = await fetch(
        `${apiBaseUrl}/organizations/${organizationId}/branches/${branchId}/purchases/leer-foto?tipo=${encodeURIComponent(tipo)}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/octet-stream",
          },
          body: contenido,
        },
      );
      if (!response.ok)
        throw new Error(
          await mensajeDelServidor(response, "No se pudo leer la foto."),
        );
      const { renglones } = (await response.json()) as {
        renglones: Omit<InvoiceLine, "text">[];
      };
      return renglones.map((r) => ({ ...r, text: "" }));
    },
  };
}
