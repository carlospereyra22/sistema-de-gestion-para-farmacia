/**
 * Óptica (SISTEMA-206): recetas, trabajos al laboratorio, obras sociales, avisos
 * y libro recetario. Los importes van en centavos como texto y las medidas como
 * enteros: nunca decimales.
 */
import type {
  AVISOS_DE_OPTICA,
  BASES_DE_PRISMA,
  ESTADOS_DE_TRABAJO,
  PARTES_DE_COBRO,
  TIPOS_DE_RENGLON_DE_TRABAJO,
  TIPOS_DE_TRABAJO,
  USOS_DE_RECETA,
} from "./index";

export type UsoDeReceta = (typeof USOS_DE_RECETA)[number]["codigo"];
export type BaseDePrisma = (typeof BASES_DE_PRISMA)[number]["codigo"];
export type TipoDeTrabajo = (typeof TIPOS_DE_TRABAJO)[number]["codigo"];
export type EstadoDeTrabajo = (typeof ESTADOS_DE_TRABAJO)[number]["codigo"];
export type TipoDeRenglonDeTrabajo =
  (typeof TIPOS_DE_RENGLON_DE_TRABAJO)[number]["codigo"];
export type ParteDeCobro = (typeof PARTES_DE_COBRO)[number];
export type AvisoDeOptica = (typeof AVISOS_DE_OPTICA)[number];

/** Lo recetado para un ojo. Sin dato, null. */
export type GraduacionDeOjo = {
  /** En centésimas de dioptría: -2,25 es -225. */
  esfera: number | null;
  cilindro: number | null;
  /** En grados, de 0 a 180. */
  eje: number | null;
  adicion: number | null;
  prisma: number | null;
  base: BaseDePrisma | null;
  /** Distancia de la pupila a la nariz, en décimas de milímetro. */
  distancia: number | null;
  altura: number | null;
  /** Lentes de contacto: curva base en centésimas de mm y diámetro en décimas. */
  curvaBase: number | null;
  diametro: number | null;
};

export type GraduacionDeReceta = {
  od: GraduacionDeOjo;
  oi: GraduacionDeOjo;
  /** Distancia entre pupilas, si vino una sola para los dos ojos (décimas). */
  distanciaTotal: number | null;
  /** Lentes de contacto. */
  colorDeContacto: string | null;
};

export type ClienteDeOptica = {
  id: string;
  name: string;
  phone: string | null;
};

export type DatosDeReceta = {
  fecha: string;
  uso: UsoDeReceta;
  medico: string | null;
  matricula: string | null;
  graduacion: GraduacionDeReceta;
  notas: string | null;
  renovarEl: string | null;
};

export type RecetaDeOptica = DatosDeReceta & {
  id: string;
  cliente: ClienteDeOptica;
  anulada: { fecha: string; motivo: string } | null;
  cargadaPor: string;
  updatedAt: string;
};

export type PaginaDeRecetas = {
  items: RecetaDeOptica[];
  total: number;
  pagina: number;
  porPagina: number;
  puedeCambiar: boolean;
};

export type RenglonDeTrabajo = {
  tipo: TipoDeRenglonDeTrabajo;
  /** Del catálogo: se descuenta del stock al cobrarlo. */
  productId: string | null;
  descripcion: string;
  cantidad: number;
  /** Por unidad. */
  precioMinor: string;
};

export type DatosDeTrabajo = {
  tipo: TipoDeTrabajo;
  customerId: string;
  recetaId: string | null;
  prometidoPara: string | null;
  tipoDeCristal: string | null;
  material: string | null;
  tratamientos: string[];
  medidas: string | null;
  indicaciones: string | null;
  notas: string | null;
  laboratorioId: string | null;
  /** Lo que cobra el laboratorio; sólo lo manda quien ve costos. */
  costoMinor?: string | null;
  obraSocialId: string | null;
  afiliado: string | null;
  autorizacion: string | null;
  coberturaMinor: string;
  renglones: RenglonDeTrabajo[];
  reponerEl: string | null;
};

/** La venta con la que se cobró una parte del trabajo. */
export type CobroDeTrabajo = {
  saleId: string;
  fecha: string | null;
  totalMinor: string;
  /** Lo que quedó a cuenta corriente en esa venta. */
  aCuentaMinor: string;
};

export type TrabajoDeOptica = {
  id: string;
  numero: number;
  tipo: TipoDeTrabajo;
  estado: EstadoDeTrabajo;
  cliente: ClienteDeOptica;
  /** Resumen de lo que lleva: «Armazón Vulk + Cristales orgánicos». */
  resumen: string;
  prometidoPara: string | null;
  /** Días que faltan para la fecha prometida; negativo si ya pasó. */
  dias: number | null;
  laboratorio: { id: string; name: string } | null;
  totalMinor: string;
  coberturaMinor: string;
  cobrado: boolean;
  /** Al cobrarlo dejó una parte (o todo) a cuenta corriente. */
  quedoACuenta: boolean;
  coberturaCobrada: boolean;
  avisadoEn: string | null;
  creadoEn: string;
  updatedAt: string;
};

export type PaginaDeTrabajos = {
  items: TrabajoDeOptica[];
  total: number;
  pagina: number;
  porPagina: number;
  cuenta: Record<EstadoDeTrabajo, number>;
  puedeCambiar: boolean;
};

export type FichaDeTrabajo = TrabajoDeOptica &
  Omit<DatosDeTrabajo, "customerId" | "costoMinor"> & {
    domicilio: string | null;
    receta: RecetaDeOptica | null;
    obraSocial: { id: string; name: string } | null;
    /** null también si la persona no ve costos. */
    costoMinor: string | null;
    veCostos: boolean;
    cobro: CobroDeTrabajo | null;
    cobroDeObraSocial: CobroDeTrabajo | null;
    /** Lo que debe hoy el cliente, por todo concepto. */
    saldoDelClienteMinor: string;
    mensajeDeRetiro: string;
    enLaboratorioEn: string | null;
    listoEn: string | null;
    entregadoEn: string | null;
    anulado: { fecha: string; motivo: string } | null;
    cargadoPor: string;
    tecnico: AjustesDeOptica;
    puedeCambiar: boolean;
  };

/** Un renglón listo para el carrito de Ventas. */
export type RenglonParaCobrar = {
  productId: string | null;
  descripcion: string;
  cantidad: number;
  /** Por unidad, ya sin la parte de la obra social. */
  precioMinor: string;
};

export type CobroParaVentas = {
  parte: ParteDeCobro;
  clienteId: string;
  clienteNombre: string;
  trabajos: { id: string; numero: number }[];
  renglones: RenglonParaCobrar[];
  totalMinor: string;
};

/** Lo que acompaña a la venta que cobra trabajos. */
export type OpticaEnLaVenta = { parte: ParteDeCobro; trabajoIds: string[] };

export type RenglonDeAvisoDeOptica = {
  /** Del trabajo; en RENOVAR, de la receta. */
  id: string;
  /** Falta en RENOVAR. */
  trabajoId: string | null;
  numero: number | null;
  cliente: ClienteDeOptica;
  detalle: string;
  fecha: string;
  /** Días que faltan; negativo si ya pasó. */
  dias: number;
  avisadoEn: string | null;
  mensaje: string;
};

export type PaginaDeAvisosDeOptica = {
  items: RenglonDeAvisoDeOptica[];
  total: number;
  pagina: number;
  porPagina: number;
  cuenta: Record<AvisoDeOptica, number>;
  puedeCambiar: boolean;
};

/** Lo que falta cargarle a cada obra social. */
export type CoberturasPendientes = {
  obrasSociales: {
    id: string;
    name: string;
    totalMinor: string;
    trabajos: {
      id: string;
      numero: number;
      cliente: string;
      afiliado: string | null;
      autorizacion: string | null;
      coberturaMinor: string;
      estado: EstadoDeTrabajo;
      fecha: string;
    }[];
  }[];
  /** Hay más de lo que se muestra. */
  incompleto: boolean;
};

export type AsientoDelLibro = {
  numero: number;
  tipo: TipoDeTrabajo;
  fecha: string;
  paciente: string;
  domicilio: string | null;
  fechaDeReceta: string;
  medico: string | null;
  matricula: string | null;
  uso: UsoDeReceta;
  graduacion: GraduacionDeReceta;
  entregado: string | null;
  anulado: boolean;
};

export type LibroRecetario = {
  desde: string;
  hasta: string;
  asientos: AsientoDelLibro[];
  tecnico: AjustesDeOptica;
};

export type AjustesDeOptica = {
  tecnicoNombre: string | null;
  tecnicoMatricula: string | null;
};
