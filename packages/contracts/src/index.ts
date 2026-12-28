import type {
  ReportComparison,
  ReportExpiryWindowDays,
  ReportTab,
} from "./reports";

export type { NotaDebito, NotasDebitoVenta } from "./notas-debito";
export type { ThermalTicket } from "./thermal-ticket";
export type {
  MoneyMinor,
  ReportBreakdownItem,
  ReportComparison,
  ReportDataQuality,
  ReportEmpresaRow,
  ReportEmpresas,
  ReportExpiryWindowDays,
  ReportFilterOptions,
  ReportFilters,
  ReportGranularity,
  ReportKpi,
  ReportKpiUnit,
  ReportMeta,
  ReportOption,
  ReportAlert,
  ReportBranchRow,
  ReportCashClosureGroup,
  ReportCashClosures,
  ReportOverview,
  ReportSales,
  ReportSalesBranchRow,
  ReportSalesChannel,
  ReportSalesChannelId,
  ReportPrescriptionId,
  ReportPrescriptionSplit,
  ReportFamilySales,
  ReportVariantGroup,
  ReportVariantGroupId,
  ReportVariantSales,
  ReportPromotions,
  ReportDiscountImpact,
  ReportBasketPair,
  ReportStockLosses,
  ReportExpiryRisk,
  ReportCostByLaboratory,
  ReportPointsProgram,
  ReportCreditStatus,
  ReportCreditUse,
  ReportSalesKpi,
  ReportSalesTrendUnit,
  ReportTrendUnit,
  ReportProfitability,
  ReportProfitabilityKpi,
  ReportProfitRow,
  ReportProducts,
  ReportProductsKpi,
  ReportProductRow,
  ReportInventory,
  ReportInventoryKpi,
  ReportPurchases,
  ReportPurchasesKpi,
  ReportCustomers,
  ReportCustomersKpi,
  ReportLoyalty,
  ReportLoyaltySegment,
  ReportOverviewKpi,
  ReportPage,
  ReportPaymentMethod,
  ReportResponse,
  ReportSeriesPoint,
  ReportTab,
  ReportUnavailableReason,
  ReportLaboratorySalesRow,
  ReportDocumentSplit,
  ReportOrderStatus,
  ReportOrders,
  ReportBelowCost,
  ReportLaboratoryProducts,
  ReportProductRankingRow,
  ReportStockLaboratoryRow,
  ReportOverstock,
  ReportSupplierDetailRow,
  ReportSupplierPrices,
  ReportPaymentBehaviour,
  ReportCustomerChange,
  ReportCustomerProfile,
} from "./reports";
// Los valores van aca: los demas archivos solo exportan tipos (la API los carga sin compilar).
/** Lo mínimo que Mercado Pago cobra con un QR en Argentina: $15. */
export const MINIMO_QR_MINOR = 1_500;

export const REPORT_TABS = [
  "summary",
  "sales",
  "profitability",
  "products",
  "inventory",
  "purchases",
  "customers",
  "accounts",
] as const satisfies readonly ReportTab[];
export const REPORT_DEFAULTS = {
  timezone: "America/Argentina/Buenos_Aires",
  rangeDays: 30,
  maxRangeDays: 366,
  comparison: "previous",
  lowStockThreshold: 5,
  staleDays: 30,
  expiryWindowDays: 90,
} as const satisfies {
  timezone: string;
  rangeDays: number;
  maxRangeDays: number;
  comparison: ReportComparison;
  lowStockThreshold: number;
  staleDays: number;
  expiryWindowDays: ReportExpiryWindowDays;
};
/** Valor de `branchId` para pedir todas las sucursales autorizadas del usuario. */
export const ALL_BRANCHES = "all";
export type {
  FacturaDelPedido,
  FacturacionDelPedido,
  SaleFiscalOptions,
  SaleFiscalCapabilities,
} from "./sale-fiscal-options";
export type HealthResponse =
  | {
      status: "ok";
      database: "ok";
    }
  | {
      status: "error";
      database: "unavailable";
      message: string;
    };
export const CATEGORY_ICONS = [
  "auto",
  "tag",
  "pill",
  "sparkles",
  "shield",
  "bag",
  "spray",
  "heart",
  "box",
  "baby",
  "thermometer",
  "bandage",
  "syringe",
  "stethoscope",
  "first-aid",
  "oral-care",
  "eye",
  "glasses",
  "ear",
  "drops",
  "scissors",
  "sun",
  "leaf",
  "bottle",
  "flask",
] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];
export const CATEGORY_COLORS = [
  "auto",
  "teal",
  "blue",
  "violet",
  "rose",
  "amber",
  "emerald",
  "slate",
  "red",
  "orange",
  "yellow",
  "lime",
  "cyan",
  "indigo",
  "fuchsia",
  "brown",
] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export type {
  AccionOfertaAsistente,
  ArchivoAlAsistenteGestion,
  CampoDeCliente,
  CampoDeProveedor,
  BorradorAsistenteGestion,
  ColaDeInventarioAsistente,
  DireccionDeAjuste,
  EleccionAsistenteGestion,
  ElegidosAsistenteGestion,
  EstadoAsistenteGestion,
  MedioCobroAsistente,
  MedioPagoAsistente,
  ModoIngresoStock,
  OpcionAsistenteGestion,
  PantallaDelAsistente,
  PedidoAlAsistenteGestion,
  RenglonBorradorPedido,
  RenglonIngresoStock,
  RespuestaAsistenteGestion,
  TurnoAsistenteGestion,
} from "./asistente-gestion";

// Los valores van acá y en los otros archivos sólo tipos: la API compilada carga
// este archivo con Node, que no encuentra un "./mascotas" sin extensión.
export type * from "./mascotas";
export type * from "./optica";
export type * from "./transferencias";
export type * from "./vinculo-arca";
export const ESPECIES = [
  { codigo: "PERRO", nombre: "Perro" },
  { codigo: "GATO", nombre: "Gato" },
  { codigo: "AVE", nombre: "Ave" },
  { codigo: "CONEJO", nombre: "Conejo" },
  { codigo: "ROEDOR", nombre: "Roedor" },
  { codigo: "REPTIL", nombre: "Reptil" },
  { codigo: "EQUINO", nombre: "Equino" },
  { codigo: "OTRA", nombre: "Otra" },
] as const;

export const SEXOS_DE_MASCOTA = ["MACHO", "HEMBRA"] as const;

export const TIPOS_DE_ATENCION = [
  { codigo: "CONSULTA", nombre: "Consulta" },
  { codigo: "VACUNA", nombre: "Vacuna" },
  { codigo: "DESPARASITACION", nombre: "Desparasitación" },
  { codigo: "CIRUGIA", nombre: "Cirugía" },
  { codigo: "ESTUDIO", nombre: "Estudio" },
  { codigo: "PELUQUERIA", nombre: "Baño y peluquería" },
] as const;

/** Qué próximas fechas se ven: las pasadas y las que vienen hasta ese plazo. */
/** Cómo va un turno. ATENDIDO, AUSENTE y CANCELADO ya no ocupan la agenda. */
export const ESTADOS_DE_TURNO = [
  { codigo: "PENDIENTE", nombre: "Sin confirmar" },
  { codigo: "CONFIRMADO", nombre: "Confirmado" },
  { codigo: "ESPERA", nombre: "En la sala" },
  { codigo: "ATENDIDO", nombre: "Atendido" },
  { codigo: "AUSENTE", nombre: "No vino" },
  { codigo: "CANCELADO", nombre: "Cancelado" },
] as const;

export const FILTROS_DE_PROXIMOS = ["ATRASADOS", "SEMANA", "MES"] as const;

// --- Óptica (SISTEMA-206): recetas, trabajos y avisos ------------------------
export const USOS_DE_RECETA = [
  { codigo: "LEJOS", nombre: "Lejos" },
  { codigo: "CERCA", nombre: "Cerca" },
  { codigo: "LEJOS_Y_CERCA", nombre: "Lejos y cerca" },
  { codigo: "BIFOCAL", nombre: "Bifocal" },
  { codigo: "MULTIFOCAL", nombre: "Multifocal" },
  { codigo: "OCUPACIONAL", nombre: "Ocupacional" },
  { codigo: "CONTACTO", nombre: "Lentes de contacto" },
] as const;

/** Hacia dónde va la base de un prisma. */
export const BASES_DE_PRISMA = [
  { codigo: "SUPERIOR", nombre: "Superior" },
  { codigo: "INFERIOR", nombre: "Inferior" },
  { codigo: "NASAL", nombre: "Nasal" },
  { codigo: "TEMPORAL", nombre: "Temporal" },
] as const;

export const TIPOS_DE_TRABAJO = [
  { codigo: "ANTEOJOS", nombre: "Anteojos" },
  { codigo: "CONTACTO", nombre: "Lentes de contacto" },
  { codigo: "REPARACION", nombre: "Reparación" },
  { codigo: "OTRO", nombre: "Otro" },
] as const;

/** Cómo va un trabajo. ENTREGADO y ANULADO ya no están abiertos. */
export const ESTADOS_DE_TRABAJO = [
  { codigo: "A_PEDIR", nombre: "Para mandar" },
  { codigo: "EN_LABORATORIO", nombre: "En el laboratorio" },
  { codigo: "LISTO", nombre: "Listo para retirar" },
  { codigo: "ENTREGADO", nombre: "Entregado" },
  { codigo: "ANULADO", nombre: "Anulado" },
] as const;

export const TIPOS_DE_RENGLON_DE_TRABAJO = [
  { codigo: "ARMAZON", nombre: "Armazón" },
  { codigo: "CRISTALES", nombre: "Cristales" },
  { codigo: "CONTACTO", nombre: "Lentes de contacto" },
  { codigo: "OTRO", nombre: "Otro" },
] as const;

/** Quién paga cada parte de un trabajo con obra social. */
export const PARTES_DE_COBRO = ["CLIENTE", "OBRA_SOCIAL"] as const;

export const AVISOS_DE_OPTICA = [
  "RETIRAR",
  "ATRASADOS",
  "RENOVAR",
  "REPONER",
] as const;

// --- Diseño propio del catálogo online (SISTEMA-139) --------------------------
import type {
  BaseDisenoCatalogo,
  ColorDiseno,
  EncuadreDiseno,
  EnlaceFijoDiseno,
  FondoSeccionDiseno,
  IconoDiseno,
  PaginaDiseno,
  TipoSeccionDiseno,
  TipografiaDiseno,
} from "./diseno-catalogo";

export type {
  AccesoDiseno,
  BannerDiseno,
  BarraSuperiorDiseno,
  SeparacionCinta,
  BaseDisenoCatalogo,
  EnlaceDiseno,
  EnlacePublicoDiseno,
  LogoPieDiseno,
  PieDiseno,
  PiePublicoDiseno,
  RedesDiseno,
  TarjetaProductoDiseno,
  VentanaEntradaDiseno,
  ColoresDiseno,
  ColorPropioDiseno,
  ColorDiseno,
  DestinoDiseno,
  DestinoPublicoDiseno,
  DisenoCatalogo,
  DisenoPublicoCatalogo,
  ElementoMenuDiseno,
  EncabezadoDiseno,
  FondoMenuDiseno,
  PaginaCatalogoDiseno,
  AvisosDiseno,
  AvanceDiseno,
  PasaSolaDiseno,
  DisenoGuardado,
  EjemplosDiseno,
  EstiloDiseno,
  FondoSeccionDiseno,
  IconoDiseno,
  MarcaDiseno,
  OrigenProductosDiseno,
  PaginaDiseno,
  SeccionDiseno,
  SeccionPublicaDiseno,
  TarjetaMosaicoDiseno,
  EncuadreDiseno,
  EnlaceFijoDiseno,
  TipoSeccionDiseno,
  TipografiaDiseno,
} from "./diseno-catalogo";

export const TIPOS_SECCION_DISENO = [
  "CARRUSEL",
  "ACCESOS",
  "MOSAICO",
  "MARCAS",
  "BANNERS",
  "PRODUCTOS",
  "IMAGEN_TEXTO",
  "TEXTO",
  "CATALOGO",
  "ESPACIO",
] as const satisfies readonly TipoSeccionDiseno[];

export const PAGINAS_DISENO = [
  "INICIO",
  "CATALOGO",
  "OFERTAS",
  "PRODUCTOS",
  "JUEGOS",
  "PEDIDOS",
  "CUENTA",
  "CARRITO",
] as const satisfies readonly PaginaDiseno[];

export const FONDOS_SECCION_DISENO = [
  "NINGUNO",
  "BLANCO",
  "SUAVE",
  "MARCA",
  "DEGRADE",
  "ACENTO",
  "OSCURO",
] as const satisfies readonly FondoSeccionDiseno[];

export const COLORES_DISENO = [
  "MARCA",
  "MARCA_CLARO",
  "DEGRADE",
  "ACENTO",
  "ACENTO_CLARO",
  "OSCURO",
  "BLANCO",
] as const satisfies readonly ColorDiseno[];

export const ENCUADRES_DISENO = [
  "ARRIBA",
  "CENTRO",
  "ABAJO",
  "ENTERA",
] as const satisfies readonly EncuadreDiseno[];

/** Los enlaces fijos del catálogo, en el orden en que van en la barra. */
export const ENLACES_FIJOS_DISENO = [
  "INICIO",
  "CATALOGO",
  "PRODUCTOS",
  "OFERTAS",
  "JUEGOS",
  "PEDIDOS",
  "CUENTA",
] as const satisfies readonly EnlaceFijoDiseno[];

/** Los que apagaba la llave "Enlaces de siempre" de antes (SISTEMA-139). */
export const ENLACES_DE_SIEMPRE_DISENO = [
  "INICIO",
  "CATALOGO",
  "PRODUCTOS",
  "OFERTAS",
  "JUEGOS",
] as const satisfies readonly EnlaceFijoDiseno[];

export const ICONOS_DISENO = [
  "envio",
  "tienda",
  "tarjeta",
  "billetera",
  "pregunta",
  "ubicacion",
  "telefono",
  "whatsapp",
  "reloj",
  "oferta",
  "regalo",
  "pastilla",
  "bebe",
  "corazon",
  "escudo",
  "brillo",
  "estetoscopio",
  "paquete",
  "etiqueta",
  "estrella",
  "jeringa",
  "anteojos",
  "termometro",
  "hoja",
  "sol",
  "receta",
  "camion",
  "porcentaje",
  "sonrisa",
] as const satisfies readonly IconoDiseno[];

export const TIPOGRAFIAS_DISENO = [
  "INTER",
  "MONTSERRAT",
  "NUNITO",
  "POPPINS",
  "PLAYFAIR",
  "ROBOTO_CONDENSADA",
] as const satisfies readonly TipografiaDiseno[];

/** Diseños a los que puede llevar "Volver al de siempre" (SISTEMA-140). */
export const BASES_DISENO = [
  "SIEMPRE",
  "EJEMPLO",
  "BIENESTAR",
  "TIENDA",
] as const satisfies readonly BaseDisenoCatalogo[];

/** Topes del diseño: la API rechaza lo que se pasa. */
export const LIMITES_DISENO = {
  secciones: 30,
  accesos: 8,
  mosaico: 18,
  marcas: 30,
  banners: 12,
  menu: 10,
  productosMin: 4,
  productosMax: 24,
  columnasMin: 1,
  columnasMax: 6,
  titulo: 80,
  subtitulo: 160,
  textoCorto: 60,
  texto: 1500,
  url: 300,
  destinos: 50,
  /** Imágenes subidas por farmacia. */
  imagenes: 200,
  /**
   * Peso de cada imagen, en bytes (SISTEMA-143: antes 400 KB; una de 2400
   * px de lado a lado necesita más). En base64 entra en el 1 MB del pedido.
   */
  pesoImagen: 600_000,
  /** Diseños guardados ("Mis diseños") por farmacia. */
  guardados: 5,
  /** Largo del nombre de un diseño guardado. */
  nombreGuardado: 60,
  /** SISTEMA-189: submenús, pie y cuotas de la tarjeta. */
  hijosMenu: 12,
  columnasPie: 4,
  enlacesPie: 10,
  gruposLogos: 3,
  logosPie: 12,
  legal: 300,
  cuotas: 24,
} as const;

/** Lo que deja un cliente en el pie del catálogo (SISTEMA-189). */
export type TipoDeContacto = "NOVEDADES" | "ARREPENTIMIENTO";
export type ContactoDelCatalogo = {
  id: string;
  /** Código de trámite del arrepentimiento. */
  codigo: string | null;
  nombre: string | null;
  mail: string;
  telefono: string | null;
  pedido: string | null;
  detalle: string | null;
  atendidoEn: string | null;
  fecha: string;
};

/**
 * Rubro de cada empresa (SISTEMA-178). Define los módulos con los que arranca;
 * después la plataforma prende o apaga los que quiera en cada una.
 */
export const RUBROS = [
  {
    codigo: "FARMACIA",
    nombre: "Farmacia",
    detalle: "Con todo lo de medicamentos: base, recetas, droga y laboratorio.",
    apagados: [],
  },
  {
    codigo: "PANALERA",
    nombre: "Pañalera",
    detalle:
      "Con la base de productos y su PVP y el seguimiento de clientes, sin recetas ni drogas.",
    // La base y el seguimiento arrancan prendidos (SISTEMA-189).
    apagados: ["MEDICAMENTOS"],
  },
  {
    codigo: "VETERINARIA",
    nombre: "Veterinaria",
    detalle:
      "Con turnos, historia clínica de cada mascota y avisos a los dueños, además de la venta.",
    // La base y su PVP son de medicamentos para personas (SISTEMA-202).
    apagados: ["MEDICAMENTOS", "BASE_PVP"],
  },
  {
    codigo: "OPTICA",
    nombre: "Óptica",
    detalle:
      "Con recetas, trabajos al laboratorio, obras sociales y libro recetario, además de la venta.",
    // La base y su PVP son de medicamentos (SISTEMA-206).
    apagados: ["MEDICAMENTOS", "BASE_PVP"],
  },
  {
    codigo: "COMERCIO",
    nombre: "Comercio general",
    detalle: "Para cualquier otro negocio, sin lo propio de medicamentos.",
    apagados: ["MEDICAMENTOS", "BASE_PVP"],
  },
] as const satisfies readonly {
  codigo: string;
  nombre: string;
  detalle: string;
  apagados: readonly ModuloDeGestion[];
}[];
export type Rubro = (typeof RUBROS)[number]["codigo"];

/**
 * Lote de los productos sin lote (SISTEMA-183). Con otro costo o vencimiento,
 * la API crea "Sin lote 2", "Sin lote 3"...
 */
export const LOTE_INTERNO = "Sin lote";

/**
 * Módulos de la gestión que se prenden o apagan por empresa (SISTEMA-178).
 * En la base se guardan sólo los apagados: sin ninguno, la empresa tiene todo.
 */
export const MODULOS_DE_GESTION = [
  "MEDICAMENTOS",
  // Mascotas, historia clínica y próximas fechas (SISTEMA-202).
  "MASCOTAS",
  // Recetas, trabajos y libro recetario de una óptica (SISTEMA-206).
  "OPTICA",
  // Buscar en la base de medicamentos y vincular productos para que tomen el
  // PVP (SISTEMA-184): una pañalera la usa sin el resto de Medicamentos.
  "BASE_PVP",
  "SEGUIMIENTOS",
  "OFERTAS",
  "COMPRAS",
  "TRANSFERENCIAS",
  "FINANZAS",
] as const;
export type ModuloDeGestion = (typeof MODULOS_DE_GESTION)[number];

/**
 * Los que existen en un solo rubro (SISTEMA-192): en los demás cuentan siempre
 * como apagados, aunque estén prendidos, y no se ofrecen. Una pañalera nunca habla
 * de laboratorio, droga ni receta, sólo una veterinaria tiene Mascotas
 * (SISTEMA-202) y sólo una óptica, recetas de anteojos (SISTEMA-206). Como se guardan sólo los apagados, un módulo propio de un rubro
 * va siempre acá: si no, aparece prendido en todas las empresas.
 */
export const MODULO_SOLO_DE: Partial<Record<ModuloDeGestion, Rubro>> = {
  MEDICAMENTOS: "FARMACIA",
  MASCOTAS: "VETERINARIA",
  OPTICA: "OPTICA",
};

// Las vistas previas de Finanzas no crean cuentas ni inicializan el plan.
// null indica que no hay una vista previa utilizable.
export type VistaTesoreria<TResumen> = { resumen: TResumen | null };
export type VistaContabilidad<TDiario> = {
  diario: TDiario | null;
  periodos: { periodo: string; cerrado: boolean; cantidad: number }[];
};
export type PaginaDeInventario<TProducto, TLote> = {
  productos: TProducto[];
  lotes: TLote[];
  total: number;
};

// --- Plazos de pago por producto de un proveedor (SISTEMA-204) ---------------
export type TipoDePlazo = "PRODUCTO" | "LABORATORIO" | "CATEGORIA";
export type PlazoDeProveedor = {
  tipo: TipoDePlazo;
  /** El producto, el laboratorio o la categoría. */
  id: string;
  nombre: string;
  /** Días corridos desde la factura o la recepción. */
  dias: number;
  /** De una categoría: las subcategorías que toman este plazo. */
  subcategorias?: string[];
};

/**
 * Diseño de la etiqueta de códigos internos (SISTEMA-208). Cada dato se prende,
 * se ordena y se ajusta por separado; ver docs/PRODUCTS.md.
 */
export const BLOQUES_DE_ETIQUETA = [
  "logo",
  "empresa",
  "nombre",
  "presentacion",
  "marca",
  "barras",
  "codigo",
  "precio",
  "texto",
] as const;
export const ALINEACIONES_DE_ETIQUETA = [
  "izquierda",
  "centro",
  "derecha",
] as const;
export const BORDES_DE_ETIQUETA = ["corte", "linea", "ninguno"] as const;
export const FORMAS_DE_ETIQUETA = [
  "rectangulo",
  "redondeada",
  "hoja",
  "capsula",
  "cupon",
  "colgante",
  "redonda",
  "sello",
] as const;
/** Dónde va la franja de oferta. */
export const LUGARES_DE_OFERTA = [
  "arriba",
  "abajo",
  "izquierda",
  "derecha",
] as const;
/** El logo solo en su renglón, o pegado al nombre de la empresa. */
export const LOGO_CON_NOMBRE = ["no", "lado", "arriba"] as const;
/** Cómo resalta un dato: letra de color, franja de lado a lado o pastilla. */
export const DESTAQUES_DE_ETIQUETA = [
  "no",
  "color",
  "franja",
  "pastilla",
] as const;
export const TIPOGRAFIAS_DE_ETIQUETA = [
  "normal",
  "condensada",
  "clasica",
  "maquina",
] as const;
export const TAMANOS_DE_ETIQUETA_INTERNA = [
  "chica",
  "mediana",
  "grande",
  "medida",
] as const;
/** Porcentajes para la letra; milímetros para la medida propia. */
export const LIMITES_DE_ETIQUETA = {
  /** Letras de la franja de oferta. */
  oferta: 20,
  letra: { min: 50, max: 300 },
  renglones: { min: 1, max: 4 },
  ancho: { min: 20, max: 210 },
  alto: { min: 10, max: 290 },
  margen: { min: 0, max: 30 },
  separacion: { min: 0, max: 20 },
  texto: 60,
  hoja: { ancho: 210, alto: 296.5 },
} as const;
export type {
  AlineacionDeEtiqueta,
  BloqueDeEtiqueta,
  BordeDeEtiqueta,
  DestaqueDeEtiqueta,
  FormaDeEtiqueta,
  LogoConNombre,
  LugarDeOferta,
  OfertaDeEtiqueta,
  EstiloDeBloque,
  MedidaDeEtiqueta,
  PlantillaDeEtiqueta,
  TamanoDeEtiquetaInterna,
  TipografiaDeEtiqueta,
} from "./etiquetas";
