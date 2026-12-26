import type {
  DatosDeTrabajo,
  FichaDeTrabajo,
  RenglonDeTrabajo,
  TipoDeRenglonDeTrabajo,
  TipoDeTrabajo,
} from "@gestion/contracts";

import { aCentavos, aTextoDeImporte } from "./finanzas";

/** El formulario de un trabajo de óptica (SISTEMA-206), sin React. */
export type RenglonEscrito = {
  id: string;
  tipo: TipoDeRenglonDeTrabajo;
  productId: string | null;
  descripcion: string;
  cantidad: string;
  precio: string;
  /** Se escribe qué es en vez de buscarlo en el stock. */
  aMano: boolean;
  /**
   * El precio que se puso solo. Mientras no se toque, sigue al de la lista: si
   * cambia el cliente, cambia con él.
   */
  deLista?: string;
};

export type TrabajoEscrito = {
  tipo: TipoDeTrabajo;
  clienteId: string;
  recetaId: string;
  prometidoPara: string;
  tipoDeCristal: string;
  material: string;
  tratamientos: string[];
  medidas: string;
  indicaciones: string;
  notas: string;
  laboratorioId: string;
  costo: string;
  obraSocialId: string;
  afiliado: string;
  autorizacion: string;
  cobertura: string;
  renglones: RenglonEscrito[];
  reponerEl: string;
};

export const CRISTALES = ["Monofocal", "Bifocal", "Multifocal", "Ocupacional"];
export const MATERIALES = [
  "Orgánico",
  "Policarbonato",
  "Alto índice 1.60",
  "Alto índice 1.67",
  "Mineral",
];
export const TRATAMIENTOS = [
  "Antirreflejo",
  "Filtro azul",
  "Fotocromático",
  "Polarizado",
  "Teñido",
  "Endurecido",
];

const nuevoId = () => crypto.randomUUID();

export const renglonNuevo = (
  tipo: TipoDeRenglonDeTrabajo,
  datos: Partial<RenglonEscrito> = {},
): RenglonEscrito => ({
  id: nuevoId(),
  tipo,
  productId: null,
  descripcion: "",
  cantidad: "1",
  precio: "",
  // Los cristales se mandan a hacer: casi nunca salen del stock.
  aMano: tipo !== "ARMAZON" && tipo !== "CONTACTO",
  ...datos,
});

/** Con qué renglones arranca cada tipo de trabajo. */
const DE_ENTRADA: Record<TipoDeTrabajo, readonly TipoDeRenglonDeTrabajo[]> = {
  ANTEOJOS: ["ARMAZON", "CRISTALES"],
  CONTACTO: ["CONTACTO"],
  REPARACION: ["OTRO"],
  OTRO: ["OTRO"],
};
export const renglonesDeEntrada = (tipo: TipoDeTrabajo) =>
  DE_ENTRADA[tipo].map((suyo) => renglonNuevo(suyo));

export const trabajoVacio = (clienteId = ""): TrabajoEscrito => ({
  tipo: "ANTEOJOS",
  clienteId,
  recetaId: "",
  prometidoPara: "",
  tipoDeCristal: "",
  material: "",
  tratamientos: [],
  medidas: "",
  indicaciones: "",
  notas: "",
  laboratorioId: "",
  costo: "",
  obraSocialId: "",
  afiliado: "",
  autorizacion: "",
  cobertura: "",
  renglones: renglonesDeEntrada("ANTEOJOS"),
  reponerEl: "",
});

export const trabajoParaEditar = (f: FichaDeTrabajo): TrabajoEscrito => ({
  tipo: f.tipo,
  clienteId: f.cliente.id,
  recetaId: f.recetaId ?? "",
  prometidoPara: f.prometidoPara ?? "",
  tipoDeCristal: f.tipoDeCristal ?? "",
  material: f.material ?? "",
  tratamientos: f.tratamientos,
  medidas: f.medidas ?? "",
  indicaciones: f.indicaciones ?? "",
  notas: f.notas ?? "",
  laboratorioId: f.laboratorioId ?? "",
  costo: f.costoMinor ? aTextoDeImporte(f.costoMinor) : "",
  obraSocialId: f.obraSocialId ?? "",
  afiliado: f.afiliado ?? "",
  autorizacion: f.autorizacion ?? "",
  cobertura: f.coberturaMinor === "0" ? "" : aTextoDeImporte(f.coberturaMinor),
  renglones: f.renglones.map((r) =>
    renglonNuevo(r.tipo, {
      productId: r.productId,
      descripcion: r.descripcion,
      cantidad: String(r.cantidad),
      precio: aTextoDeImporte(r.precioMinor),
      aMano: !r.productId,
    }),
  ),
  reponerEl: f.reponerEl ?? "",
});

/** Otro igual: lo mismo, sin las fechas, el costo ni la orden de aquella vez. */
export const trabajoParaRepetir = (f: FichaDeTrabajo): TrabajoEscrito => ({
  ...trabajoParaEditar(f),
  // Lo del stock va al precio de hoy.
  renglones: trabajoParaEditar(f).renglones.map((r) =>
    r.productId ? { ...r, deLista: r.precio } : r,
  ),
  recetaId: f.receta?.anulada ? "" : (f.recetaId ?? ""),
  prometidoPara: "",
  costo: "",
  autorizacion: "",
  cobertura: "",
  reponerEl: "",
});

/** «Cristales: multifocal, orgánico, antirreflejo». */
export const descripcionDeCristales = (
  t: Pick<TrabajoEscrito, "tipoDeCristal" | "material" | "tratamientos">,
) => {
  const detalle = [t.tipoDeCristal, t.material, ...t.tratamientos]
    .map((texto) => texto.trim().toLocaleLowerCase("es"))
    .filter(Boolean)
    .join(", ");
  return (detalle ? `Cristales: ${detalle}` : "Cristales").slice(0, 120);
};

/** Lo que dice el renglón si no se escribe nada; "" si hay que escribirlo. */
export const descripcionDe = (
  r: Pick<RenglonEscrito, "tipo" | "descripcion">,
  t: Pick<TrabajoEscrito, "tipoDeCristal" | "material" | "tratamientos">,
) =>
  r.descripcion.trim() ||
  (r.tipo === "CRISTALES"
    ? descripcionDeCristales(t)
    : r.tipo === "ARMAZON"
      ? "Armazón"
      : r.tipo === "CONTACTO"
        ? "Lentes de contacto"
        : "");

export const estaVacio = (r: RenglonEscrito) =>
  !r.productId && !r.descripcion.trim() && !r.precio.trim();

/** Los productos cuyo precio puso el sistema y nadie cambió. */
export const conPrecioDeLista = (renglones: readonly RenglonEscrito[]) =>
  renglones.flatMap((r) =>
    r.productId && r.deLista !== undefined && r.precio === r.deLista
      ? [r.productId]
      : [],
  );

/** Pone el precio de hoy en ésos; el que se escribió a mano no se pisa. */
export const conPreciosDeHoy = (
  renglones: RenglonEscrito[],
  precios: ReadonlyMap<string, string | null>,
) =>
  renglones.map((r) => {
    if (!conPrecioDeLista([r]).length || !precios.has(r.productId!)) return r;
    const minor = precios.get(r.productId!);
    const precio = minor ? aTextoDeImporte(minor) : "";
    return { ...r, precio, deLista: precio };
  });

const cantidadDe = (r: RenglonEscrito) =>
  /^[1-9]\d{0,2}$/.test(r.cantidad.trim()) ? BigInt(r.cantidad.trim()) : null;

/** Cuánto suma lo escrito hasta ahora; lo que no se entiende no suma. */
export function cuentaDe(t: Pick<TrabajoEscrito, "renglones" | "cobertura">) {
  const total = t.renglones.reduce(
    (suma, r) =>
      suma + BigInt(aCentavos(r.precio) || 0) * (cantidadDe(r) ?? 0n),
    0n,
  );
  const cobertura = BigInt(aCentavos(t.cobertura) || 0);
  return { total, cobertura, cliente: total - cobertura };
}

const opcional = (texto: string) => texto.trim() || null;

/** Lo escrito, listo para mandar, o lo que falta. */
export function datosDelTrabajo(
  t: TrabajoEscrito,
  veCostos: boolean,
): { datos: DatosDeTrabajo } | { error: string } {
  if (!t.clienteId) return { error: "Elegí para quién es el trabajo." };
  const conCristales = Boolean(
    t.tipoDeCristal.trim() || t.material.trim() || t.tratamientos.length,
  );
  const escritos = t.renglones.filter(
    (r) => !estaVacio(r) || (r.tipo === "CRISTALES" && conCristales),
  );
  if (!escritos.length)
    return { error: "Cargá qué lleva el trabajo y cuánto se cobra." };
  const renglones: RenglonDeTrabajo[] = [];
  for (const r of escritos) {
    const descripcion = descripcionDe(r, t);
    if (!descripcion) return { error: "Escribí qué es cada renglón." };
    const cantidad = cantidadDe(r);
    if (!cantidad) return { error: `Revisá la cantidad de ${descripcion}.` };
    const precioMinor = aCentavos(r.precio);
    if (!precioMinor)
      return {
        error: `Falta el precio de ${descripcion}. Si no se cobra, poné 0.`,
      };
    renglones.push({
      tipo: r.tipo,
      productId: r.productId,
      descripcion,
      cantidad: Number(cantidad),
      precioMinor,
    });
  }
  const coberturaMinor = t.cobertura.trim() ? aCentavos(t.cobertura) : "0";
  if (!coberturaMinor) return { error: "Revisá cuánto cubre la obra social." };
  if (coberturaMinor !== "0" && !t.obraSocialId)
    return { error: "Elegí la obra social que cubre esa parte." };
  const costoMinor = t.costo.trim() ? aCentavos(t.costo) : null;
  if (costoMinor === "")
    return { error: "Revisá lo que cobra el laboratorio." };
  const deAnteojos = t.tipo === "ANTEOJOS";
  return {
    datos: {
      tipo: t.tipo,
      customerId: t.clienteId,
      recetaId: opcional(t.recetaId),
      prometidoPara: opcional(t.prometidoPara),
      tipoDeCristal: deAnteojos ? opcional(t.tipoDeCristal) : null,
      material: deAnteojos ? opcional(t.material) : null,
      tratamientos: deAnteojos ? t.tratamientos : [],
      medidas: deAnteojos ? opcional(t.medidas) : null,
      indicaciones: opcional(t.indicaciones),
      notas: opcional(t.notas),
      laboratorioId: opcional(t.laboratorioId),
      ...(veCostos ? { costoMinor } : {}),
      obraSocialId: opcional(t.obraSocialId),
      afiliado: t.obraSocialId ? opcional(t.afiliado) : null,
      autorizacion: t.obraSocialId ? opcional(t.autorizacion) : null,
      coberturaMinor,
      renglones,
      reponerEl: t.tipo === "CONTACTO" ? opcional(t.reponerEl) : null,
    },
  };
}
