/**
 * Transferencias entre empresas del mismo dueño (SISTEMA-203). Los importes van
 * en centavos, como texto.
 */

/** Una empresa a la que se le puede mandar mercadería. */
export type EmpresaDestino = {
  id: string;
  name: string;
  /** Si no los lleva, al mandarle algo bajo receta se avisa antes. */
  llevaMedicamentos: boolean;
  /** Las dos facturan con el mismo CUIT; null si a alguna le falta cargarlo. */
  mismoCuit: boolean | null;
  /** Por qué ahora no puede recibir; null si puede. */
  motivo: string | null;
  sucursales: { id: string; name: string }[];
};

/** De dónde sale y a dónde va una transferencia entre empresas. */
export type PuntaDeTransferencia = {
  empresaId: string;
  empresa: string;
  sucursal: string;
};

export type EntreEmpresas = {
  origen: PuntaDeTransferencia;
  destino: PuntaDeTransferencia;
  mismoCuit: boolean | null;
};

/**
 * Qué pasa con el precio si la mercadería entra a un producto que ya existe:
 * - SIN_PVP: lo que llega no trae PVP; el precio de acá no cambia.
 * - YA_LO_SIGUE: ya se actualiza solo con el PVP.
 * - A_MANO: le pusieron el precio a mano; se respeta.
 * - NO_PUEDE: no puede seguir ese PVP, por lo que dice `motivo`; no cambia.
 * - SE_PUEDE: puede empezar a seguir el PVP y pasaría a `precioMinor`.
 */
export type PvpAlEntrar = {
  estado: "SIN_PVP" | "YA_LO_SIGUE" | "A_MANO" | "NO_PUEDE" | "SE_PUEDE";
  precioMinor: string | null;
  motivo: string | null;
};

/** Un producto de la empresa que recibe, como destino posible. */
export type ProductoDeDestino = {
  id: string;
  name: string;
  marca: string | null;
  codigo: string | null;
  precioMinor: string | null;
  pvp: PvpAlEntrar;
  llevaLote: boolean;
  llevaVencimiento: boolean;
  /** Por qué ahora no puede recibir stock; null si puede. */
  motivo: string | null;
};

/** ANTES: ya entró ahí otra vez. CODIGO: mismo código de barras. PVP: mismo medicamento y forma de venta. */
export type ComoSeReconocio = "ANTES" | "CODIGO" | "PVP";

export type LotePorRecibir = {
  itemId: string;
  /** null: quien envía no le lleva lote. */
  numero: string | null;
  /** "AAAA-MM-DD". */
  vence: string | null;
  unidades: number;
  /** Costo por unidad. Sólo con permiso de ver costos. */
  costoMinor: string | null;
};

export type ProductoPorRecibir = {
  /** El producto de la empresa que envía. */
  id: string;
  name: string;
  marca: string | null;
  codigo: string | null;
  bajoReceta: boolean;
  lotes: LotePorRecibir[];
  reconocido: { como: ComoSeReconocio; producto: ProductoDeDestino } | null;
  /** Se llaman parecido: la persona decide si es el mismo. */
  parecidos: ProductoDeDestino[];
  /** Con qué se crearía si acá no existe. */
  nuevo: {
    precioMinor: string;
    /** Queda vinculado y su precio se actualiza solo con el PVP. */
    siguePvp: boolean;
    categoryId: string | null;
    llevaLote: boolean;
    llevaVencimiento: boolean;
    /** Por qué no se puede crear (ya hay uno con ese código); null si se puede. */
    motivo: string | null;
  };
};

export type RecepcionEntreEmpresas = EntreEmpresas & {
  id: string;
  comprobante: string | null;
  despachadaEl: string | null;
  /** Permisos de quien recibe, en la empresa que recibe. */
  puedeCrear: boolean;
  puedeCambiarPrecios: boolean;
  productos: ProductoPorRecibir[];
};

/** Lo que se eligió para cada producto al recibir. */
export type EleccionAlRecibir = {
  /** El producto de la empresa que envía. */
  productId: string;
  /** Uno que ya existe acá… */
  entraEn?: string;
  /** …o uno nuevo. */
  nuevo?: { name: string; categoryId?: string; priceMinor?: number };
  /** Que uno que ya existe empiece a seguir el PVP. */
  seguirPvp?: boolean;
  /** Sólo si acá lleva lote y lo que llega no lo trae. */
  lotes?: { itemId: string; numero: string; vence?: string }[];
};

/** Lo que se pasaron dos empresas en un período, al costo. */
export type ResumenConEmpresa = {
  id: string;
  name: string;
  /** Lo que se le mandó y ya recibió. */
  enviadoMinor: string;
  /** Lo que mandó y ya se recibió acá. */
  recibidoMinor: string;
  /** Lo que se le mandó y todavía no recibió. */
  enCaminoMinor: string;
};

export type ResumenEntreEmpresas = {
  empresas: ResumenConEmpresa[];
  /** La persona no entra a todas las sucursales: falta lo de las otras. */
  parcial: boolean;
};
