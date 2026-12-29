import { ivaPredeterminado, type AlicuotaIva } from "@gestion/fiscal";
import { useRecordado } from "./lib/recordado";
import { lotesDelProducto, productoPorId } from "./lib/indice-productos";
import { useProductosPaginados } from "./lib/use-productos-paginados";
import {
  buscarProductos,
  costosDeProductos,
  stockDeProductos,
  type FiltrosDeProductos,
} from "./lib/productos-api";
import { ImprimirDeProductos } from "./imprimir-de-productos";
import { codigoImprimible } from "./lib/barcode-labels";
import {
  codigoDelEnvase,
  etiquetasDeLaPc,
  etiquetasDelServidor,
} from "./lib/etiquetas-internas";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { useMinimoDe } from "./lib/stock-minimos";
import { useMinimosGuardados } from "./use-minimos-de-stock";
import { StockMinimosDialog } from "./stock-minimos-config";
import {
  cargarDeLaPc,
  cargarDelServidor,
  contarDelServidor,
  type FiltroDeImpresion,
  type FuenteDeImpresion,
  renglonDeProducto,
} from "./lib/productos-para-imprimir";
import { useProductosConocidos } from "./lib/use-productos-conocidos";
import { splitBaseName } from "./lib/split-link";
import { resolveExternalCategory } from "./lib/api";
import { filasRecordadas, recordarFilas } from "./lib/filas-de-espera";
import { MenuAcciones } from "./finanzas/piezas";
import {
  ExternalProductLookup,
  type RetailMedicine,
} from "./external-product-lookup";
import {
  externalProductFields,
  externalSaleUnit,
  externalGtin,
} from "./lib/external-product";
import { ProductFilterSelect } from "./product-filter-select";
import {
  medicineReferenceBarcodeConflict,
  medicineReferenceBarcodeToCopy,
} from "./lib/medicine-reference-barcode";
import { findMedicationCategory } from "./lib/medication-category";
import {
  convieneLeerElNombre,
  leerMedicamentoDelNombre,
  nadieDijoSiEsMedicamento,
} from "./lib/medicamento-por-nombre";
import {
  barcodeKindOf,
  equivalentBarcodes,
  productoPorCodigoEn,
  medicinesByName,
  primaryBarcodeOf,
} from "./lib/equivalent-barcodes";
import { ProductEquivalentBarcodes } from "./product-equivalent-barcodes";
import {
  compatibleRetailMedicineReferences,
  retailMedicineNameQuery,
} from "./lib/retail-medicine-link";
import { categoryBranch, categoryPath } from "./lib/category-tree";
import {
  Fragment,
  useEffect,
  useDeferredValue,
  useMemo,
  useRef,
  useState,
} from "react";
import { ProductInternalBarcode } from "./product-internal-barcode";
import { canDismissProductBackdrop } from "./lib/product-backdrop";
import { ProductGenericSwitch } from "./product-generic-switch";
import { fichaDeProducto } from "./lib/ficha-producto";
import { type ProductoParaOferta } from "./ofertas-workspace";
import { FichaMedicamento } from "./ficha-medicamento";
import { EquivalentesSeccion } from "./equivalentes-medicamento";
import { consultaEquivalentes } from "./lib/equivalentes";
import { getOfertasVigentes } from "./lib/ofertas-api";
import { ofertasDelProducto } from "./lib/ofertas-carrito";
import { type OfertaMotor } from "./lib/ofertas-motor";
import {
  FractionalPriceOptions,
  FractionalPriceToggle,
} from "./fractional-price-fields";
import { SplitLinkOptions, SplitLinkToggle } from "./split-link-fields";
import { ProductSplitDialog } from "./split-boxes-dialog";
import { fractionalPricePreview } from "./lib/fractional-price-preview";
import { toggleFractionalPrice } from "./lib/toggle-fractional-price";
import { parsePrice } from "./lib/price-lists-api";
import { getEffectivePrices } from "./lib/price-lists-api";
import { useModulo, useTextosDelRubro } from "./lib/empresas";
import { SinConexionError } from "./lib/api-fetch";
import { SinRespuesta } from "./sin-respuesta";
import { SIN_COPIA_EN_LA_PC, useOrigenDeDatos } from "./lib/copia-de-trabajo";
import { Pagination } from "./pagination";
import { useEnPantalla } from "./lib/en-pantalla";
import { opcionesDelRubro } from "./lib/opciones-del-rubro";
import { ProductSyncStatus } from "./product-sync-status";
import {
  adjustmentsByLot,
  lotHasManyCosts,
  lotReceiptRows,
  supplierNamesById,
} from "./lib/lot-costs";
import { ProductFormImage, ProductImageEditor } from "./product-image";
import { updateCatalogProductImage } from "./lib/api";
import { BranchProductDialog } from "./branch-product-dialog";
import { complementoDeLaBase } from "./lib/complemento-de-la-base";
import { ProductCatalogMetrics } from "./product-catalog-header";
import {
  CellText,
  DataTable,
  DataTableCell,
  DataTableDetailRow,
  DataTableEmpty,
  DataTableEsperando,
  DataTableRow,
  RowIconAction,
  StatusLabel,
} from "./data-table";
import {
  activeCatalogMetric,
  catalogMetricCounts,
  catalogStockTone,
  catalogStockTotals,
  toggleCatalogMetric,
} from "./lib/product-catalog-metrics";
import { typedCostMinor } from "./lib/lot-cost";
import { DescripcionDelProducto } from "./descripcion-del-producto";
import { MoneyInput } from "./money-input";
import { stockLevel } from "./lib/stock-level";
import {
  leadingLot,
  lotNumberMatches,
  productLots,
  productStockStatus,
  visibleProductLots,
} from "./lib/product-lots";
import { ProductLotsDetail } from "./product-lots-detail";
import { ProductLotCell } from "./product-lot-cell";
import { PorEnviar } from "./por-enviar";
import { ProductCatalogToolbar } from "./product-catalog-toolbar";
import {
  buscarTextoPorTandas,
  matchesCatalogExtras,
} from "./lib/product-catalog-filters";
import {
  emptyCatalogAdditionalFilters,
  matchesCatalogAdditionalFilters,
} from "./lib/catalog-additional-filters";
import { ProductSinLoteSwitches } from "./product-sin-lote-switch";
import { ProductStockInicial } from "./product-stock-inicial";
import { TAPADA, TaparDetalle, useTapas } from "./lib/tapar-detalle";
import {
  armarStockInicial,
  avisoYaTieneStock,
  FALTARON_LAS_UNIDADES,
  STOCK_INICIAL_VACIO,
  textoDeGuardar,
  unidadesDeLotes,
} from "./lib/stock-inicial";
import { ProductFormSection } from "./product-form-section";
import { CatalogOptionSelect } from "./catalog-option-select";
import { createOrSelectCatalogOption } from "./lib/catalog-option";
import { ProductSaveErrorDialog } from "./product-save-error-dialog";
import { MedicineReferenceNote } from "./medicine-reference-note";
import { detalleDeFeb, medicineSources } from "./lib/medicine-search";
import { medicineNameIsFree } from "./lib/medicine-lookup";
import {
  datosDeRenglon,
  laboratorioAlFinal,
  drogaDeLaBase,
  laboratorioDelCatalogo,
  type BorradorDeRenglon,
} from "./lib/renglon-a-producto";
import { intactPacks } from "./lib/purchase-pack";
import { ProductReferenceSource } from "./product-reference-source";
import { AlfaBetaMedicineCard } from "./alfabeta-medicine-card";
import { withStockAvailability } from "./lib/stock-availability";
import type { FormEvent, ReactElement } from "react";
import {
  Archive,
  ArchiveRestore,
  PackageOpen,
  Pencil,
  X,
  Check,
  CreditCard,
  HeartPulse,
  Package,
  Plus,
  Save,
  BadgePercent,
  Trash2,
  Shirt,
} from "lucide-react";
import {
  createCatalogProduct,
  getInventoryCosts,
  type InventoryCosts,
  getCatalogOptions,
  searchMedicineReferences,
  type FuenteDeBusqueda,
  addEquivalentBarcode,
  searchAlfaBeta,
  type AlfaBetaMatch,
  getNombresDeListas,
  receiveStock,
  updateCatalogProduct,
  type CatalogProduct,
  type PropuestaDeCodigo,
  type CatalogOptions,
  type MedicineReference,
  type SaleUnit,
  type PriceList,
  type StockLot,
} from "./lib/api";
import {
  armarCombinaciones,
  combinacionesNuevas,
  conPropuestas,
  precioEscrito,
  MODELO_VACIO,
  unidadesDe,
} from "./lib/modelos";
import {
  avisoDeFotos,
  crearModelo,
  subirFotos,
  pedirCodigosInternos,
} from "./lib/modelos-api";
import { ModeloDialog } from "./modelo-dialog";
import {
  AvisoDeModelo,
  InterruptorDeModelo,
  TallesYColores,
} from "./talles-y-colores";
import { ProductoCosto, ProductoIva } from "./producto-costo-iva";
import { PrecioConPvp } from "./producto-precio-pvp";
import { precioQueSigueAlPvp } from "./lib/aumento-pvp";
import {
  centavosATexto,
  costoVigente,
  importeACentavos,
} from "./lib/costo-producto";
import { aTextoDeImporte } from "./lib/finanzas";
import {
  guardarFotos,
  PRINCIPAL,
  type FotosElegidas,
} from "./lib/fotos-del-producto";
import { Input } from "./campo-de-texto";
import { money } from "./lib/importe-en-pesos";

// Mientras no contestó el servidor: siempre la misma lista vacía.
const SIN_LISTAS: PriceList[] = [];

// Anchos mínimos de la tabla de Productos desde 1600 px (ver su uso).
const ANCHO_GRANDE = {
  laboratorio: "min-[1600px]:w-40",
  importe: "min-[1600px]:w-32",
  lote: "min-[1600px]:w-[8.5rem]",
  estado: "min-[1600px]:w-[6.75rem]",
};

// Columnas de Productos que se ocultan cuando a la tabla no le alcanza el
// lugar; el dato pasa abajo del nombre (DatosChicosDelProducto) con el corte
// opuesto. Los cortes miden la tabla (@container de DataTable), no la
// ventana: así responden también al menú abierto o cerrado (SISTEMA-182).
const COLUMNA_DESDE = {
  codigo: "hidden @min-[1440px]:table-cell",
  laboratorio: "hidden @min-[1240px]:table-cell",
};

/**
 * Acciones de una fila de Productos. Con lugar (tabla de 1440 px o más), un
 * botón por acción; con menos, queda Editar a la vista y el resto en «⋯»,
 * para que la columna no se corte (SISTEMA-182).
 */
function AccionesDelProducto({
  nombre,
  activo,
  onAbrirCajas,
  onCrearOferta,
  onTalles,
  onEditar,
  onArchivar,
  onEliminar,
}: {
  nombre: string;
  activo: boolean;
  onAbrirCajas?: () => void;
  onCrearOferta?: () => void;
  /** Talles y colores de su modelo (SISTEMA-184). */
  onTalles?: () => void;
  onEditar: () => void;
  onArchivar: () => void;
  onEliminar: () => void;
}) {
  const archivar = activo ? "Archivar" : "Restaurar";
  const eliminar = activo
    ? "Eliminar definitivamente"
    : "Eliminar de esta sucursal";
  const editar = (
    <RowIconAction
      tone="edit"
      label={`Editar ${nombre}`}
      title="Editar producto"
      onClick={onEditar}
    >
      <Pencil size={16} />
    </RowIconAction>
  );
  return (
    <>
      <span className="hidden gap-1.5 @min-[1440px]:inline-flex">
        {onAbrirCajas ? (
          <RowIconAction
            tone="neutral"
            label={`Abrir cajas de ${nombre}`}
            title="Abrir cajas"
            onClick={onAbrirCajas}
          >
            <PackageOpen size={16} />
          </RowIconAction>
        ) : null}
        {onCrearOferta ? (
          <RowIconAction
            tone="neutral"
            label={`Crear oferta para ${nombre}`}
            title="Crear oferta"
            onClick={onCrearOferta}
          >
            <BadgePercent size={16} />
          </RowIconAction>
        ) : null}
        {onTalles ? (
          <RowIconAction
            tone="neutral"
            label={`Talles y colores de ${nombre}`}
            title="Talles y colores"
            onClick={onTalles}
          >
            <Shirt size={16} />
          </RowIconAction>
        ) : null}
        {editar}
        <RowIconAction
          tone="neutral"
          label={`${archivar} ${nombre}`}
          title={archivar}
          onClick={onArchivar}
        >
          {activo ? <Archive size={16} /> : <ArchiveRestore size={16} />}
        </RowIconAction>
        <RowIconAction
          tone="danger"
          label={`${eliminar} ${nombre}`}
          title={eliminar}
          onClick={onEliminar}
        >
          <Trash2 size={16} />
        </RowIconAction>
      </span>
      <span className="inline-flex items-center gap-1 @min-[1440px]:hidden">
        {editar}
        <MenuAcciones
          etiqueta={`Más acciones de ${nombre}`}
          acciones={[
            {
              label: "Abrir cajas",
              icono: <PackageOpen size={16} />,
              onClick: () => onAbrirCajas?.(),
              oculta: !onAbrirCajas,
            },
            {
              label: "Crear oferta",
              icono: <BadgePercent size={16} />,
              onClick: () => onCrearOferta?.(),
              oculta: !onCrearOferta,
            },
            {
              label: "Talles y colores",
              icono: <Shirt size={16} />,
              onClick: () => onTalles?.(),
              oculta: !onTalles,
            },
            {
              label: archivar,
              icono: activo ? (
                <Archive size={16} />
              ) : (
                <ArchiveRestore size={16} />
              ),
              onClick: onArchivar,
            },
            {
              label: eliminar,
              icono: <Trash2 size={16} />,
              onClick: onEliminar,
              peligro: true,
            },
          ]}
        />
      </span>
    </>
  );
}

/** Código y laboratorio abajo del nombre, sólo mientras su columna está oculta. */
function DatosChicosDelProducto({
  codigo,
  laboratorio,
}: {
  codigo?: string;
  laboratorio?: string;
}) {
  if (!codigo && !laboratorio) return null;
  return (
    <span className="mt-0.5 block text-xs text-slate-500 @min-[1440px]:hidden">
      {laboratorio ? (
        <span className="block @min-[1240px]:hidden">{laboratorio}</span>
      ) : null}
      {codigo ? <span className="block tabular-nums">{codigo}</span> : null}
    </span>
  );
}

export function Products({
  revisionDeDatos,
  token,
  organizationId,
  branchId,
  branchName,
  products,
  knownProducts = products,
  stock,
  done,
  error,
  initialProduct,
  initialNewProduct,
  onSaved,
  onEditorClose,
  canManage = true,
  canSeeCosts = true,
  puedeCambiarMinimos = false,
  puedeCargarStock = false,
  puedeCrearProveedor = false,
  puedeCambiarPrecios = false,
  onCreateOffer,
}: {
  /** «Crear proveedor» en Stock inicial (SISTEMA-211). */
  puedeCrearProveedor?: boolean;
  /** Cambia cuando la copia de la PC trae otro catálogo o stock (SISTEMA-180). */
  revisionDeDatos?: string;
  /** Desde Imprimir se pueden cambiar los mínimos de stock (SISTEMA-178). */
  puedeCambiarMinimos?: boolean;
  /** Ofrece Stock inicial en un producto nuevo (SISTEMA-183). */
  puedeCargarStock?: boolean;
  /** Precios de los talles de un modelo ya cargado (SISTEMA-184). */
  puedeCambiarPrecios?: boolean;
  /** "Crear oferta para este producto": abre el alta con el producto elegido. */
  onCreateOffer?: (producto: ProductoParaOferta) => void;
  token: string;
  organizationId: string;
  products: CatalogProduct[];
  knownProducts?: CatalogProduct[];
  /** Sin permiso de catálogo no se ofrecen alta, edición ni bajas. */
  canManage?: boolean;
  /** Sin permiso para ver costos no se pide ni se muestra el costo. */
  canSeeCosts?: boolean;
  stock: StockLot[];
  done: () => void;
  error: (value: string) => void;
  initialProduct?: CatalogProduct;
  /** Abre sólo el editor de un producto nuevo con código y nombre precargados. */
  initialNewProduct?: BorradorDeRenglon;
  onSaved?: (productId: string) => void;
  onEditorClose?: () => void;
  branchId: string;
  branchName: string;
}): ReactElement {
  const t = useTextosDelRubro();
  const [lifecycle, setLifecycle] = useState<{
    product: CatalogProduct;
    status: "ACTIVE" | "ARCHIVED" | "DELETED" | "PURGE";
  }>();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [barcode, setBarcode] = useState("");
  const externalFilled = useRef<ReturnType<
    typeof externalProductFields
  > | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [laboratoryId, setLaboratoryId] = useState("");
  const [suggestedLaboratoryName, setSuggestedLaboratoryName] = useState("");
  const [activeIngredient, setActiveIngredient] = useState("");
  const [pharmaceuticalForm, setPharmaceuticalForm] = useState("");
  const [concentration, setConcentration] = useState("");
  const [presentation, setPresentation] = useState("");
  const [saleUnit, setSaleUnit] = useState<SaleUnit>("UNIT");
  const saleUnitEdited = useRef(false);
  const suggestedSaleUnit = useRef<"UNIT" | null>(null);
  const [prescriptionRequired, setPrescriptionRequired] = useState(false);
  const [brand, setBrand] = useState("");
  const externalBrand = useRef<string | null>(null);
  const conMedicamentos = useModulo("MEDICAMENTOS");
  const conBase = useModulo("BASE_PVP");
  const [marcadoMedicamento, setIsMedication] = useState(false);
  const [isGeneric, setIsGeneric] = useState(false);
  const [sinLote, setSinLote] = useState(false);
  const [sinVencimiento, setSinVencimiento] = useState(false);
  const [stockInicial, setStockInicial] = useState(STOCK_INICIAL_VACIO);
  const [medicationMode, setMedicationMode] = useState<
    "auto" | "medicine" | "other"
  >("auto");
  const [description, setDescription] = useState("");
  const [descripcionCatalogo, setDescripcionCatalogo] = useState("");
  const [editingProduct, setEditingProduct] = useState<CatalogProduct>();
  // Con la base (SISTEMA-184), lo vinculado se guarda como medicamento: así toma
  // el PVP. Sin ninguna de las dos nada nuevo lo es; lo que ya lo era sigue igual, así
  // guardar un producto no le borra su vinculación (SISTEMA-178).
  const isMedication =
    marcadoMedicamento &&
    (conMedicamentos || conBase || Boolean(editingProduct?.isMedication));
  // Al crear, y al editar mientras no tenga stock en la sucursal
  // (SISTEMA-205); con stock se suma en Inventario. Desde Compras las unidades
  // entran con la compra.
  const [stockDeLaFicha, setStockDeLaFicha] = useState<{
    id: string;
    unidades: number;
  }>();
  const fichaPedida = useRef("");
  // EAN de un envase importado que se asocia al medicamento nacional elegido.
  const [importedBarcode, setImportedBarcode] = useState("");
  const conStockInicial =
    puedeCargarStock &&
    !initialProduct &&
    !initialNewProduct &&
    (!editingProduct ||
      (editingProduct.active &&
        // Asociando un envase importado se guarda sólo ese código.
        !importedBarcode &&
        stockDeLaFicha?.id === editingProduct.id &&
        stockDeLaFicha.unidades <= 0));
  // Talles y colores (SISTEMA-184): se cargan todos juntos. Desde Compras no,
  // porque el renglón espera un solo producto.
  const [tieneTalles, setTieneTalles] = useState(false);
  const [tallesEscritos, setTallesNuevos] = useState(MODELO_VACIO);
  // Con permiso para cargar stock se crean sólo las que tienen (SISTEMA-209).
  const tallesNuevos = { ...tallesEscritos, soloConStock: puedeCargarStock };
  const [costoDeTalles, setCostoDeTalles] = useState("");
  // Uno por formulario: reintentar el mismo guardado no carga dos veces.
  const idDeModelo = useRef("");
  const [modeloAbierto, setModeloAbierto] = useState("");
  const puedeTenerTalles =
    !conMedicamentos &&
    !isMedication &&
    !editingProduct &&
    !initialProduct &&
    !initialNewProduct;
  const conTalles = puedeTenerTalles && tieneTalles;
  const reglasDelNuevo = {
    sinLote: !isMedication && sinLote,
    sinVencimiento: !isMedication && sinVencimiento,
  };
  // Ofertas activas y programadas (SISTEMA-103): etiqueta, filtro y detalle.
  const memoria = useMemoriaDePantallas();
  const [ofertasCatalogo, setOfertasCatalogo] = useState<OfertaMotor[]>(
    () => memoria?.productos.ofertas ?? [],
  );
  const [soloConOferta, setSoloConOferta] = useEnPantalla(
    "productos.oferta",
    false,
  );
  // Imprimir un pedido de cotización para las droguerías (SISTEMA-178).
  const [imprimiendo, setImprimiendo] = useState(false);
  const [cambiandoMinimos, setCambiandoMinimos] = useState(false);
  // Al guardar mínimos se vuelven a pedir los indicadores y la página.
  const minimosGuardados = useMinimosGuardados();
  const [reintentos, setReintentos] = useState(0);
  // Estable entre dibujos: un arreglo nuevo en cada uno volvía a pedir la
  // página y los indicadores sin parar (miles de pedidos por minuto).
  const recargaDeProductos = useMemo(
    () => [products, minimosGuardados, revisionDeDatos, reintentos],
    [products, minimosGuardados, revisionDeDatos, reintentos],
  );
  useEffect(() => {
    let current = true;
    void getOfertasVigentes(token, organizationId)
      .then((items) => {
        if (!current) return;
        if (memoria) memoria.productos.ofertas = items;
        setOfertasCatalogo(items);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [token, organizationId, memoria]);
  const ahoraCatalogo = new Date();
  const ofertasDe = (product: CatalogProduct) =>
    ofertasDelProducto(product, ofertasCatalogo, ahoraCatalogo, branchId);
  // Abrir cajas (SISTEMA-103) desde la fila del producto.
  const [splittingProduct, setSplittingProduct] = useState<CatalogProduct>();
  const [generateInternalBarcode, setGenerateInternalBarcode] = useState(false);
  // El código interno que se ve e imprime antes de guardar (SISTEMA-164).
  const [codigoPropuesto, setCodigoPropuesto] = useState<PropuestaDeCodigo>();
  const [fractionEnabled, setFractionEnabled] = useState(false);
  const [fractionDivisor, setFractionDivisor] = useState("2");
  // Abrir cajas (SISTEMA-103): en qué producto se abre esta caja.
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitTargetId, setSplitTargetId] = useState("");
  const [splitFactor, setSplitFactor] = useState("");
  // Precio editado a mano en un medicamento vinculado (SISTEMA-103).
  const [priceManual, setPriceManual] = useState(false);
  // Costo e IVA del producto (SISTEMA-132). Null: nadie lo tocó, se ve el que
  // vale hoy (`manualCost`, más abajo).
  const [costoEscrito, setManualCost] = useState<string | null>(null);
  const [vatRate, setVatRate] = useState<AlicuotaIva | "">("");
  const ivaElegido: AlicuotaIva = vatRate || ivaPredeterminado(isMedication);
  const [fractionMarkup, setFractionMarkup] = useState("0");
  const [fractionBase, setFractionBase] = useState("");
  // Undefined: las que ya tiene, sin cambios. La primera es la principal.
  const [fotosDelProducto, setFotosDelProducto] = useState<FotosElegidas>();
  const fotoPrincipal = fotosDelProducto?.lista[0]?.dataUrl;
  const externalImage = useRef<string | null>(null);
  // Descarta el complemento de un producto que ya no es el del formulario.
  const pedidoDeComplemento = useRef(0);
  // «Es medicamento» tocado a mano en esta ficha: no se lo contradice.
  const [medicamentoAMano, setMedicamentoAMano] = useState(false);
  /** Nombre ya consultado: si borran la droga no se vuelve a poner. */
  const nombreLeido = useRef("");
  const [imageBusy, setImageBusy] = useState(false);
  const [options, setOptions] = useState<CatalogOptions | undefined>(
    () => memoria?.opciones,
  );
  useEffect(() => {
    if (memoria && options) memoria.opciones = options;
  }, [memoria, options]);
  const [optionCreating, setOptionCreating] = useState(false);
  const optionCreateLock = useRef(false);
  const [query, setQuery] = useEnPantalla("productos.buscar", "");
  const [productPage, setProductPage] = useEnPantalla("productos.pagina", {
    key: "",
    page: 1,
  });
  const [categoryFilter, setCategoryFilter] = useEnPantalla(
    "productos.categoria",
    "",
  );
  const [laboratoryFilter, setLaboratoryFilter] = useEnPantalla(
    "productos.laboratorio",
    "",
  );
  const [statusFilter, setStatusFilter] = useEnPantalla<
    "" | "active" | "inactive"
  >("productos.estado", "");
  const [stockFilter, setStockFilter] = useEnPantalla<
    "" | "available" | "out" | "low"
  >("productos.stock", "");
  const [expiryFilter, setExpiryFilter] = useEnPantalla("productos.vence", "");
  const [lotQuery, setLotQuery] = useEnPantalla("productos.lote", "");
  const [priceListFilter, setPriceListFilter] = useEnPantalla(
    "productos.lista",
    "",
  );
  const [leidasPriceLists, setPriceLists] = useRecordado<PriceList[]>(
    "listas-para-filtrar",
  );
  const priceLists = leidasPriceLists ?? SIN_LISTAS;
  const [listPrices, setListPrices] = useState<{
    id: string;
    prices: Map<string, string | null>;
  }>();
  const [costosLocales, setCosts] = useState<InventoryCosts>();
  // "Precio general" es lo que la tabla ya muestra como Público.
  const selectablePriceLists = priceLists.filter(
    (list) => list.name !== "Precio general",
  );
  const selectedPriceList = priceLists.find(
    (list) => list.id === priceListFilter,
  );
  useEffect(() => {
    let current = true;
    void getNombresDeListas(token, organizationId)
      .then((next) => {
        if (current) setPriceLists(next);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [token, organizationId, setPriceLists]);
  // Columnas de la tabla: las de costo y acciones dependen del permiso.
  const productColumns = 9 + (canSeeCosts ? 1 : 0) + (canManage ? 1 : 0);
  const [additionalFilters, setAdditionalFilters] = useEnPantalla(
    "productos.mas",
    emptyCatalogAdditionalFilters,
  );
  const [formOpen, setFormOpen] = useState(false);
  const productEditorDialog = useRef<HTMLDialogElement>(null);
  // Al crear un proveedor desde acá, esa ventana ocupa el lugar de ésta.
  const { tapada: productoTapado, tapar: taparProducto } = useTapas();
  useEffect(() => {
    if (!formOpen) return;
    const dialog = productEditorDialog.current;
    dialog?.showModal();
    const input = dialog?.querySelector<HTMLInputElement>(
      "#external-product-code",
    );
    input?.focus({ preventScroll: true });
    input?.select();
    return () => dialog?.close();
  }, [formOpen]);
  const [expandedLots, setExpandedLots] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [referenceQuery, setReferenceQuery] = useState("");
  const [referenceSearchDone, setReferenceSearchDone] = useState(false);
  // Desplegable de resultados (catálogo propio y fuente externa): se abre al
  // escribir o buscar y se cierra al elegir, con Escape o con un clic afuera.
  const referenceSearchBox = useRef<HTMLDivElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    if (!searchOpen) return;
    const close = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !referenceSearchBox.current?.contains(event.target)
      )
        setSearchOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [searchOpen]);
  const [referenceResults, setReferenceResults] = useState<MedicineReference[]>(
    [],
  );
  const [referenceSource, setReferenceSource] =
    useState<FuenteDeBusqueda>("official");
  const [alfaReferenceResults, setAlfaReferenceResults] = useState<
    AlfaBetaMatch[]
  >([]);
  const [selectedReference, setSelectedReference] =
    useState<MedicineReference>();
  const [referenceBarcodeWarning, setReferenceBarcodeWarning] = useState("");
  const [retailLinkSearchRevision, setRetailLinkSearchRevision] = useState(0);
  const [retailLinkHint, setRetailLinkHint] = useState("");
  const scannedMedicine = useRef<MedicineReference | null>(null);
  // Precio que sigue al PVP: por caja, fraccionado o, fuera de la farmacia, por
  // unidad, que ahí es el envase entero (SISTEMA-205). Cambiarlo no lo deja
  // fijo: queda con su aumento y se mueve en la misma proporción.
  const priceSynced =
    isMedication &&
    (saleUnit === "BOX" ||
      fractionEnabled ||
      (saleUnit === "UNIT" &&
        (!conMedicamentos || editingProduct?.aumentoPvpMinor != null))) &&
    Boolean(
      (selectedReference && selectedReference.priceMinor !== null) ||
      (editingProduct?.externalReferenceSource &&
        editingProduct.externalReferenceName &&
        editingProduct.externalReferencePriceMinor != null),
    );
  const priceLocked = priceSynced && !priceManual;
  // Su fuente ya no se puede consultar: el precio no cambia solo (SISTEMA-165).
  const priceFrozen =
    (selectedReference?.source ?? editingProduct?.externalReferenceSource) ===
    "preciosderemedios";
  // De una fuente que no se actualiza, cambiar el precio lo deja a mano.
  const cambiarPrecio = (value: string) => {
    setPrice(value);
    if (priceLocked && priceFrozen) setPriceManual(true);
  };
  const referencePriceMinor =
    selectedReference?.priceMinor ??
    editingProduct?.externalReferencePriceMinor ??
    null;
  const conPvpALaVista =
    priceSynced && !fractionEnabled && Number(referencePriceMinor ?? 0) > 0;
  // Volver a poner el precio del PVP es volver a seguirlo (SISTEMA-205).
  const quedaFijo =
    priceManual &&
    !(
      conPvpALaVista &&
      importeACentavos(price) === BigInt(referencePriceMinor!) &&
      editingProduct?.prices[0]?.amountMinor !== String(referencePriceMinor)
    );
  const precioAcompaña = conPvpALaVista && !quedaFijo && !priceFrozen;
  const fractionLinked =
    isMedication &&
    Boolean(
      selectedReference ||
      (editingProduct?.externalReferenceSource &&
        editingProduct.externalReferenceName),
    );
  const fractionReferenceMinor = selectedReference
    ? selectedReference.priceMinor == null
      ? null
      : String(selectedReference.priceMinor)
    : (editingProduct?.externalReferencePriceMinor ?? null);
  const fractionBaseMinor = fractionLinked
    ? fractionReferenceMinor
    : parsePrice(fractionBase);
  const fractionResult = fractionalPricePreview(
    fractionBaseMinor,
    fractionDivisor,
    fractionMarkup,
  );
  const [referenceLoading, setReferenceLoading] = useState(false);
  const [referenceError, setReferenceError] = useState("");
  const [productSaveError, setProductSaveError] = useState("");
  const productSaveLock = useRef(false);
  const [productSaving, setProductSaving] = useState(false);
  const backdropPress = useRef(false);
  const referenceRequest = useRef<AbortController | null>(null);
  // Búsqueda mientras se escribe: espera una pausa para no consultar las
  // fuentes externas en cada tecla.
  const referenceTypingTimer = useRef<number | undefined>(undefined);
  // Código de barras que se copió desde la referencia elegida (no del envase).
  const referenceBarcodeCopied = useRef("");
  // El producto al que se asocia ese envase importado.
  const [importTarget, setImportTarget] = useState<CatalogProduct>();
  // Códigos equivalentes cargados en un producto nuevo: se envían con el alta.
  const [pendingEquivalents, setPendingEquivalents] = useState<string[]>([]);
  const [newFormRevision, setNewFormRevision] = useState(0);
  // Código que se busca desde el buscador de arriba (escrito o escaneado). Es
  // distinto del código guardado del producto (`barcode`).
  const [searchCode, setSearchCode] = useState("");
  const productSearchInput = useRef<HTMLInputElement>(null);
  const scheduleReferenceSearch = (source: FuenteDeBusqueda, query: string) => {
    window.clearTimeout(referenceTypingTimer.current);
    referenceTypingTimer.current = undefined;
    if (!conBase || query.trim().length < 3) return;
    referenceTypingTimer.current = window.setTimeout(() => {
      referenceTypingTimer.current = undefined;
      void searchReferences(source, undefined, query);
    }, 350);
  };
  const cancelReferenceSearch = () => {
    window.clearTimeout(referenceTypingTimer.current);
    referenceTypingTimer.current = undefined;
  };
  useEffect(
    () => () => referenceRequest.current?.abort(),
    [token, organizationId],
  );
  useEffect(() => {
    // Preparar las categorías por defecto es administrar el catálogo: quien solo
    // consulta carga las opciones existentes.
    void opcionesDelRubro(token, organizationId, canManage)
      .then(setOptions)
      .catch((cause: unknown) =>
        error(
          cause instanceof Error
            ? cause.message
            : "No se pudieron cargar las opciones.",
        ),
      );
  }, [organizationId, token, canManage]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (imageBusy || productSaveLock.current || optionCreateLock.current)
      return;
    // Envase importado de un medicamento que ya está en el catálogo (abierto
    // para editar): primero se asocia el código; si choca con otro producto
    // no se guarda nada.
    const linkImported =
      editingProduct &&
      importedBarcode &&
      importTarget?.id === editingProduct.id
        ? importedBarcode
        : "";
    productSaveLock.current = true;
    setProductSaving(true);
    let savedId: string | undefined;
    let fotosSinSubir = 0;
    try {
      if (!initialProduct && fractionEnabled && fractionResult === null)
        throw new Error(
          "Revisá el precio base, el divisor (entero mayor a cero) y el recargo del fraccionamiento.",
        );
      const splitUnits = Number(splitFactor);
      if (
        !initialProduct &&
        splitEnabled &&
        (!splitTargetId ||
          !Number.isInteger(splitUnits) ||
          splitUnits < 2 ||
          splitUnits > 1000)
      )
        throw new Error(
          "Para abrir cajas elegí el producto y cuántas unidades trae cada caja (de 2 a 1000).",
        );
      const splitInput = initialProduct
        ? {}
        : splitEnabled
          ? { splitTargetProductId: splitTargetId, splitFactor: splitUnits }
          : editingProduct?.splitTargetProductId
            ? { splitTargetProductId: null, splitFactor: null }
            : {};
      const fractionInput = initialProduct
        ? {}
        : {
            priceDivisor: fractionEnabled ? Number(fractionDivisor) : null,
            priceMarkupBps: fractionEnabled
              ? Number(parsePrice(fractionMarkup))
              : 0,
            priceBaseMinor:
              fractionEnabled && !fractionLinked
                ? Number(fractionBaseMinor)
                : null,
          };
      const costoTipeado = manualCost.trim()
        ? importeACentavos(manualCost)
        : null;
      if (manualCost.trim() && costoTipeado === null)
        throw new Error("Revisá el costo: un importe con hasta dos decimales.");
      const manualCostMinor =
        costoTipeado === null ? null : Number(costoTipeado);
      if (conTalles) {
        const combinaciones = armarCombinaciones(tallesNuevos);
        if (!combinaciones.length)
          throw new Error(
            puedeCargarStock &&
              (tallesNuevos.talles.length || tallesNuevos.colores.length)
              ? "Cargá el stock de al menos un talle o color: se crean sólo los que tienen."
              : "Elegí los talles o los colores del producto.",
          );
        // El de «Todas»; si cada una tiene el suyo, no hace falta.
        const precioMinor =
          precioEscrito(tallesNuevos.comun.precio, "«Todas»") ??
          (combinaciones.every((c) => c.priceMinor !== undefined)
            ? combinaciones[0]!.priceMinor
            : undefined);
        if (precioMinor === undefined)
          throw new Error("Falta el precio de venta, en la fila «Todas».");
        const unitCostMinor = canSeeCosts
          ? (precioEscrito(tallesNuevos.comun.costo, "«Todas»", "costo") ??
            null)
          : costoDeTalles.trim()
            ? Number(typedCostMinor(costoDeTalles))
            : null;
        if (
          unitCostMinor === null &&
          combinaciones.some(
            ({ quantity, costMinor }) => quantity && costMinor === undefined,
          )
        )
          throw new Error("Para cargar unidades falta el costo.");
        idDeModelo.current ||= crypto.randomUUID();
        const { productos } = await crearModelo(token, organizationId, {
          id: idDeModelo.current,
          nombre: name,
          categoryId: categoryId || undefined,
          laboratoryId: laboratoryId || undefined,
          priceMinor: precioMinor,
          ...(canSeeCosts && unitCostMinor !== null
            ? { manualCostMinor: unitCostMinor }
            : {}),
          vatRate: ivaElegido,
          // Una prenda se vende siempre por unidad.
          saleUnit: "UNIT",
          descripcionCatalogo: descripcionCatalogo.trim() || undefined,
          imageDataUrl: fotoPrincipal,
          branchId,
          ...(unitCostMinor === null ? {} : { unitCostMinor }),
          generarCodigos: tallesNuevos.generarCodigos,
          combinaciones,
        });
        fotosSinSubir = await subirFotos(
          token,
          organizationId,
          productos,
          tallesNuevos,
          fotosDelProducto?.lista,
        );
        savedId = productos[0]?.id;
      } else if (editingProduct) {
        if (linkImported)
          await addEquivalentBarcode(
            token,
            organizationId,
            editingProduct.id,
            linkImported,
            branchId,
          );
        savedId = editingProduct.id;
        const ingreso = conStockInicial
          ? armarStockInicial(
              stockInicial,
              {
                branchId,
                costoMinor: pideCostoDelStock
                  ? stockInicial.costo.trim()
                    ? Number(typedCostMinor(stockInicial.costo))
                    : null
                  : manualCostMinor,
                reglas: reglasDelNuevo,
              },
              "Cargar stock",
            )
          : undefined;
        if (ingreso && origen.delServidor) {
          const hay = await stockDeProductos(token, organizationId, branchId, [
            editingProduct.id,
          ])
            .then(unidadesDeLotes)
            .catch((causa: unknown) => {
              // Sin conexión las unidades quedan en la PC, como en Inventario.
              if (causa instanceof SinConexionError) return 0;
              throw causa;
            });
          if (hay > 0) {
            setStockDeLaFicha({ id: editingProduct.id, unidades: hay });
            setStockInicial(STOCK_INICIAL_VACIO);
            throw new Error(avisoYaTieneStock(hay, branchName));
          }
        }
        await updateCatalogProduct(
          token,
          organizationId,
          editingProduct.id,
          {
            generateInternalBarcode,
            brand,
            isMedication,
            isGeneric: isMedication && isGeneric,
            sinLote: !isMedication && sinLote,
            sinVencimiento: !isMedication && sinVencimiento,
            ...fractionInput,
            ...splitInput,
            ...(quedaFijo !== (editingProduct.priceManual ?? false)
              ? { priceManual: quedaFijo }
              : {}),
            // Sólo si se cambió el que se veía. Vacío vuelve a la última compra
            // (SISTEMA-222).
            ...(canSeeCosts &&
            costoEscrito !== null &&
            String(manualCostMinor ?? "") !== (costoDeHoy?.minor ?? "")
              ? { manualCostMinor }
              : {}),
            ...(ivaElegido !== editingProduct.vatRate
              ? { vatRate: ivaElegido }
              : {}),
            // Con todas a la vista se guardan aparte, en su orden.
            imageDataUrl:
              fotosDelProducto && !fotosDelProducto.todas
                ? (fotoPrincipal ?? null)
                : undefined,
            name,
            // Desde Listas de precios también se cambia el Precio general
            // (SISTEMA-161), como en Productos.
            ...(fractionEnabled
              ? {}
              : precioAcompaña
                ? precioQueSigueAlPvp({
                    precioMinor: importeACentavos(price),
                    pvpMinor: BigInt(referencePriceMinor!),
                    antes: editingProduct,
                    cambioLaReferencia:
                      selectedReference !== undefined ||
                      saleUnit !== editingProduct.saleUnit ||
                      editingProduct.priceDivisor != null,
                  })
                : selectedReference || !priceLocked
                  ? { priceMinor: Math.round(Number(price) * 100) }
                  : {}),
            barcode,
            categoryId: categoryId || null,
            laboratoryId: laboratoryId || null,
            activeIngredient,
            pharmaceuticalForm,
            concentration,
            presentation,
            saleUnit,
            prescriptionRequired,
            description,
            descripcionCatalogo,
            ...(isMedication && selectedReference
              ? {
                  externalReferenceSource: selectedReference.source,
                  externalReferenceName: selectedReference.name,
                  externalReferencePresentation: selectedReference.presentation,
                  externalReferenceBarcode: selectedReference.barcode,
                  externalReferencePriceMinor:
                    selectedReference.priceMinor ?? undefined,
                }
              : {}),
          },
          branchId,
        );
        if (fotosDelProducto?.todas)
          await guardarFotos(
            token,
            organizationId,
            editingProduct.id,
            fotosDelProducto.lista,
          );
        if (ingreso) {
          const { branchId: sucursal, ...unidades } = ingreso;
          await receiveStock(token, organizationId, sucursal, {
            ...unidades,
            productId: editingProduct.id,
          }).catch((causa: unknown) => {
            throw new Error(
              `${FALTARON_LAS_UNIDADES} ${causa instanceof Error ? causa.message : "Probá otra vez."}`,
            );
          });
        }
      } else {
        const inicial = conStockInicial
          ? armarStockInicial(stockInicial, {
              branchId,
              costoMinor: canSeeCosts
                ? manualCostMinor
                : stockInicial.costo.trim()
                  ? Number(typedCostMinor(stockInicial.costo))
                  : null,
              reglas: reglasDelNuevo,
            })
          : undefined;
        // Nadie dijo si es un medicamento: lo decide el servidor por el nombre,
        // también si se guarda rápido o sin conexión (SISTEMA-221).
        const loDiceElNombre = nadieDijoSiEsMedicamento({
          conMedicamentos,
          esMedicamento: isMedication,
          elegidoAMano: medicamentoAMano || medicationMode !== "auto",
          sinLote,
          sinVencimiento,
        });
        ({ id: savedId } = await createCatalogProduct(
          token,
          organizationId,
          {
            ...(inicial ? { stockInicial: inicial } : {}),
            generateInternalBarcode,
            ...(generateInternalBarcode && codigoPropuesto
              ? { productId: codigoPropuesto.productId }
              : {}),
            brand: brand || undefined,
            isMedication: loDiceElNombre ? undefined : isMedication,
            ...(isMedication && isGeneric ? { isGeneric: true } : {}),
            ...(!isMedication && sinLote ? { sinLote: true } : {}),
            ...(!isMedication && sinVencimiento
              ? { sinVencimiento: true }
              : {}),
            ...fractionInput,
            ...splitInput,
            ...(quedaFijo ? { priceManual: true } : {}),
            ...(canSeeCosts && manualCostMinor !== null
              ? { manualCostMinor }
              : {}),
            vatRate: vatRate || (loDiceElNombre ? undefined : ivaElegido),
            imageDataUrl: fotoPrincipal,
            name,
            priceMinor: fractionEnabled
              ? Number(fractionResult)
              : Math.round(Number(price) * 100),
            ...(precioAcompaña
              ? precioQueSigueAlPvp({
                  precioMinor: importeACentavos(price),
                  pvpMinor: BigInt(referencePriceMinor!),
                  antes: null,
                  cambioLaReferencia: true,
                })
              : {}),
            barcode: barcode || undefined,
            categoryId: categoryId || undefined,
            laboratoryId: laboratoryId || undefined,
            laboratoryName:
              laboratoryId || !suggestedLaboratoryName
                ? undefined
                : suggestedLaboratoryName,
            activeIngredient: activeIngredient || undefined,
            pharmaceuticalForm: pharmaceuticalForm || undefined,
            concentration: concentration || undefined,
            presentation: presentation || undefined,
            saleUnit,
            prescriptionRequired,
            description: description || undefined,
            descripcionCatalogo: descripcionCatalogo.trim() || undefined,
            equivalentBarcodes: [
              ...(importedBarcode ? [importedBarcode] : []),
              ...pendingEquivalents,
            ].filter(
              (code, index, all) =>
                all.findIndex(
                  (other) => externalGtin(other) === externalGtin(code),
                ) === index,
            ),
            ...(isMedication && selectedReference
              ? {
                  externalReferenceSource: selectedReference.source,
                  externalReferenceName: selectedReference.name,
                  externalReferencePresentation: selectedReference.presentation,
                  externalReferenceBarcode: selectedReference.barcode,
                  externalReferencePriceMinor:
                    selectedReference.priceMinor ?? undefined,
                }
              : {}),
          },
          branchId,
        ));
        // La principal fue con el alta; las demás van aparte.
        const [, ...otras] = fotosDelProducto?.lista ?? [];
        if (savedId && otras.length)
          await guardarFotos(token, organizationId, savedId, [
            { id: PRINCIPAL, dataUrl: "" },
            ...otras,
          ]).catch(() => fotosSinSubir++);
      }
      if (savedId) onSaved?.(savedId);
      clearForm();
      done();
      if (fotosSinSubir) error(avisoDeFotos(fotosSinSubir));
    } catch (cause) {
      setProductSaveError(
        cause instanceof Error
          ? cause.message
          : "No se pudo guardar. Intentá nuevamente.",
      );
    } finally {
      productSaveLock.current = false;
      setProductSaving(false);
    }
  };
  // Los dos catálogos juntos, armados una vez (SISTEMA-177): antes se copiaban
  // en cada dibujo, también en cada letra del buscador de la lista.
  const catalogoDeLaPc = useMemo(
    () =>
      products === knownProducts ? products : [...products, ...knownProducts],
    [products, knownProducts],
  );
  // Con conexión (SISTEMA-180) la pantalla no tiene el catálogo entero: el
  // dueño de un código, lo que se busca y el producto en que se abre la caja
  // se traen del servidor y se suman a lo conocido.
  const conocidos = useProductosConocidos({
    token,
    organizationId,
    branchId,
    locales: catalogoDeLaPc,
  });
  const catalogoConocido = conocidos.productos;
  const { porCodigo: codigoEnElServidor, buscar: buscarConocidos } = conocidos;
  useEffect(() => {
    for (const codigo of [
      searchCode,
      importedBarcode ? barcode : "",
      importedBarcode && /^\d{8,14}$/.test(referenceQuery.trim())
        ? referenceQuery.trim()
        : "",
    ])
      if (codigo.trim()) void codigoEnElServidor(codigo);
  }, [
    searchCode,
    barcode,
    importedBarcode,
    referenceQuery,
    codigoEnElServidor,
  ]);
  useEffect(() => {
    const texto = referenceQuery.trim();
    if (texto && !/^\d+$/.test(texto)) buscarConocidos(texto);
  }, [referenceQuery, buscarConocidos]);
  // Abrir cajas: el producto vinculado y las otras presentaciones.
  const { asegurar: asegurarConocidos } = conocidos;
  const baseDeLaCaja = splitEnabled ? splitBaseName(name) : "";
  useEffect(() => {
    if (!splitEnabled) return;
    asegurarConocidos([splitTargetId]);
    if (baseDeLaCaja) buscarConocidos(baseDeLaCaja);
  }, [
    splitEnabled,
    splitTargetId,
    baseDeLaCaja,
    asegurarConocidos,
    buscarConocidos,
  ]);
  // El medicamento nacional elegido para un envase importado ya está en el
  // catálogo: se le agrega el código en vez de crear un duplicado.
  const existingNationalProduct =
    !editingProduct && importedBarcode && barcode.trim()
      ? productoPorCodigoEn(catalogoConocido, barcode)
      : undefined;
  // El código escrito o escaneado ya pertenece a un producto del catálogo
  // (como principal o como equivalente): en vez de crear otro, se abre ese
  // producto para modificarlo con los datos del padrón ya buscados.
  const searchedOwner =
    searchCode && !importedBarcode
      ? productoPorCodigoEn(catalogoConocido, searchCode)
      : undefined;
  const barcodeOwner =
    searchedOwner && searchedOwner.id !== editingProduct?.id
      ? searchedOwner
      : undefined;
  const [openedFromScan, setOpenedFromScan] = useState("");
  // Código nacional cuya referencia se aplica sola al volver la búsqueda.
  const autoApplyBarcode = useRef("");
  useEffect(() => {
    if (!barcodeOwner) return;
    const owner = barcodeOwner;
    const scanned = searchCode;
    const national = primaryBarcodeOf(owner) ?? scanned;
    edit(owner);
    // El buscador conserva el código escaneado; el producto abierto es otro
    // formulario con su propio código guardado.
    setSearchCode(scanned);
    setReferenceQuery(scanned);
    setOpenedFromScan(
      barcodeKindOf(owner, scanned) === "EQUIVALENT"
        ? `Encontrado: envase importado de “${owner.name}”. Revisá y guardá los cambios.`
        : `Encontrado en tu catálogo: “${owner.name}”. Revisá y guardá los cambios.`,
    );
    if (!owner.isMedication && !owner.externalReferenceSource) return;
    autoApplyBarcode.current = national;
    void searchReferences("official", undefined, national);
  }, [barcodeOwner?.id, searchCode]); // eslint-disable-line react-hooks/exhaustive-deps
  // Si la búsqueda trae una sola presentación con ese código, se precarga.
  useEffect(() => {
    const code = autoApplyBarcode.current;
    if (!code || referenceLoading || !referenceSearchDone) return;
    autoApplyBarcode.current = "";
    const exact = referenceResults.filter(
      (reference) => externalGtin(reference.barcode) === externalGtin(code),
    );
    // Sin coincidencia única se abre Cambiar vinculación para elegir a mano.
    if (exact.length === 1) applyReference(exact[0]!);
    else if (referenceResults.length) {
      setRetailLinkSearchRevision((value) => value + 1);
      setSearchOpen(true);
    }
  }, [referenceResults, referenceLoading, referenceSearchDone]); // eslint-disable-line react-hooks/exhaustive-deps
  // Medicamentos del catálogo que coinciden con lo escrito mientras se asocia
  // un envase importado: elegir uno le agrega el código al instante.
  // Por nombre o por código del nacional.
  const importQuery = referenceQuery.trim();
  // Productos propios que coinciden con lo escrito en el buscador: aparecen
  // primero en el desplegable. Asociando un importado sólo medicamentos (y
  // también por código del nacional); si no, cualquier producto por nombre.
  const importCatalogMatches = (
    importedBarcode && /^\d{8,14}$/.test(importQuery)
      ? [productoPorCodigoEn(catalogoConocido, importQuery)]
      : /^\d+$/.test(importQuery)
        ? []
        : medicinesByName(
            catalogoConocido,
            importQuery,
            5,
            Boolean(importedBarcode),
          )
  )
    .filter((product): product is CatalogProduct => Boolean(product))
    .filter(
      (product) =>
        product.id !== importTarget?.id && product.id !== editingProduct?.id,
    );
  // Abrir un producto propio elegido en el buscador para modificarlo.
  const openCatalogProduct = (product: CatalogProduct) => {
    edit(product);
    setReferenceQuery("");
    setReferenceSearchDone(false);
    setOpenedFromScan(
      `Encontrado en tu catálogo: “${product.name}”. Revisá y guardá los cambios.`,
    );
  };
  // Producto del catálogo al que se asocia el envase importado al guardar:
  // el elegido en la búsqueda o el que ya tiene el código nacional copiado.
  const importLinkTarget = importedBarcode
    ? (importTarget ?? existingNationalProduct)
    : undefined;
  // El nacional ya está en el catálogo: se abre ese producto con sus datos y
  // el envase importado queda pendiente hasta Guardar y asociar código.
  const openImportTarget = (product: CatalogProduct) => {
    const code = importedBarcode;
    edit(product);
    setImportedBarcode(code);
    setImportTarget(product);
    setReferenceQuery("");
    setReferenceSearchDone(false);
  };
  useEffect(() => {
    if (existingNationalProduct) openImportTarget(existingNationalProduct);
  }, [existingNationalProduct?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const startImportedLink = (code: string) => {
    cancelReferenceSearch();
    referenceRequest.current?.abort();
    referenceBarcodeCopied.current = "";
    setImportedBarcode(code.trim());
    setImportTarget(undefined);
    setBarcode("");
    setMedicationMode("medicine");
    setIsMedication(true);
    if (!saleUnitEdited.current) setSaleUnit(unidadDeLaBase);
    // El buscador queda libre para buscar el nacional por nombre.
    setSearchCode("");
    setReferenceQuery("");
    setReferenceResults([]);
    setReferenceSearchDone(false);
    setRetailLinkHint("");
    window.setTimeout(() => productSearchInput.current?.focus(), 0);
  };
  // Cada código nuevo del buscador empieza un formulario limpio con ese código;
  // si es de un producto del catálogo, el efecto de `barcodeOwner` lo abre.
  // Un código de uso interno (no GTIN) sólo sirve si ya está en el catálogo.
  const startCodeSearch = (value: string) => {
    const code = value.trim();
    if (code === searchCode) return;
    if (!externalGtin(code) && !productoPorCodigoEn(catalogoConocido, code)) {
      // Con conexión puede ser de un producto que la pantalla no tiene.
      if (conocidos.enLinea)
        void codigoEnElServidor(code).then((dueño) => {
          if (dueño) startCodeSearch(code);
        });
      return;
    }
    clearForm(true);
    setReferenceQuery(code);
    setSearchCode(code);
    setBarcode(code);
  };
  // `keepOpen` vacía el formulario sin cerrarlo: lo usa cada búsqueda por
  // código para empezar de cero, sin restos (foto incluida) del anterior.
  const clearForm = (keepOpen = false) => {
    if (optionCreateLock.current) return;
    pedidoDeComplemento.current++;
    setFractionEnabled(false);
    setFractionDivisor("2");
    setSplitEnabled(false);
    setSplitTargetId("");
    setSplitFactor("");
    setPriceManual(false);
    setManualCost(null);
    setVatRate("");
    setFractionMarkup("0");
    setFractionBase("");
    if (!keepOpen) onEditorClose?.();
    setFotosDelProducto(undefined);
    externalImage.current = null;
    setImageBusy(false);
    setProductSaveError("");
    referenceRequest.current?.abort();
    setFormOpen(keepOpen);
    setSearchCode("");
    setPendingEquivalents([]);
    setNewFormRevision((value) => value + 1);
    setEditingProduct(undefined);
    setGenerateInternalBarcode(false);
    setCodigoPropuesto(undefined);
    setName("");
    setPrice("");
    setBarcode("");
    externalFilled.current = null;
    scannedMedicine.current = null;
    saleUnitEdited.current = false;
    suggestedSaleUnit.current = null;
    setCategoryId("");
    setLaboratoryId("");
    setSuggestedLaboratoryName("");
    setActiveIngredient("");
    setPharmaceuticalForm("");
    setConcentration("");
    setPresentation("");
    setSaleUnit("UNIT");
    setPrescriptionRequired(false);
    setBrand("");
    externalBrand.current = null;
    setIsMedication(false);
    setMedicamentoAMano(false);
    nombreLeido.current = "";
    setIsGeneric(false);
    setSinLote(false);
    setSinVencimiento(false);
    setStockInicial(STOCK_INICIAL_VACIO);
    setTieneTalles(false);
    setTallesNuevos(MODELO_VACIO);
    setCostoDeTalles("");
    idDeModelo.current = "";
    setMedicationMode("auto");
    setDescription("");
    setDescripcionCatalogo("");
    cancelReferenceSearch();
    referenceBarcodeCopied.current = "";
    autoApplyBarcode.current = "";
    setOpenedFromScan("");
    setImportedBarcode("");
    setImportTarget(undefined);
    setReferenceQuery("");
    setSelectedReference(undefined);
    setReferenceSearchDone(false);
    setReferenceResults([]);
    setReferenceSource("official");
    setAlfaReferenceResults([]);
    setReferenceLoading(false);
    setReferenceError("");
    setReferenceBarcodeWarning("");
    setRetailLinkSearchRevision(0);
    setRetailLinkHint("");
  };
  const searchReferences = async (
    source: FuenteDeBusqueda,
    retailName?: string,
    query?: string,
  ) => {
    cancelReferenceSearch();
    referenceRequest.current?.abort();
    // Sin el módulo no hay base de medicamentos: se busca en el catálogo
    // propio y por código de barras (SISTEMA-178).
    if (!conBase) return;
    const controller = new AbortController();
    referenceRequest.current = controller;
    setAlfaReferenceResults([]);
    const queryText = (retailName ?? query ?? referenceQuery).trim();
    setReferenceSearchDone(true);
    setReferenceSource(source);
    setReferenceResults([]);
    setReferenceError("");
    setReferenceBarcodeWarning("");
    if (!retailName) setRetailLinkHint("");
    if (queryText.length < 2) return;
    setReferenceLoading(true);
    try {
      if (source === "alfabeta") {
        const found = await searchAlfaBeta(
          token,
          organizationId,
          queryText,
          controller.signal,
        );
        if (!controller.signal.aborted) setAlfaReferenceResults(found);
        return;
      }
      let found: MedicineReference[];
      try {
        found = await searchMedicineReferences(
          token,
          organizationId,
          queryText,
          source,
          controller.signal,
        );
      } catch (cause) {
        if (source !== "official" || !retailName || controller.signal.aborted)
          throw cause;
        setRetailLinkHint(
          "El padrón oficial no respondió. Buscamos una referencia por nombre; revisá la presentación antes de vincular.",
        );
        found = await searchMedicineReferences(
          token,
          organizationId,
          retailMedicineNameQuery(queryText),
          "official",
          controller.signal,
        );
        if (!controller.signal.aborted) setReferenceResults(found);
        return;
      }
      if (controller.signal.aborted) return;
      if (source === "official" && retailName) {
        const compatible = compatibleRetailMedicineReferences(barcode, found);
        if (compatible.length) {
          setReferenceResults(compatible);
          setRetailLinkHint(
            "Encontramos posibles referencias oficiales. Revisá la presentación antes de vincular.",
          );
          return;
        }
        setRetailLinkHint(
          "El padrón no tiene una coincidencia segura con este código. Buscamos otra referencia por nombre; revisá la presentación antes de vincular.",
        );
        const alternatives = await searchMedicineReferences(
          token,
          organizationId,
          retailMedicineNameQuery(queryText),
          "official",
          controller.signal,
        );
        if (!controller.signal.aborted) setReferenceResults(alternatives);
        return;
      }
      // Sin ficha en la base su precio no se actualizaría: no se vincula.
      found = found.filter((reference) => !reference.sinFicha);
      setReferenceResults(found);
      return found;
    } catch (cause) {
      if (!controller.signal.aborted)
        setReferenceError(
          cause instanceof Error
            ? cause.message
            : "No se pudo consultar la fuente de medicamentos.",
        );
    } finally {
      if (!controller.signal.aborted) setReferenceLoading(false);
    }
  };
  // Elegir un resultado de la búsqueda. Si el formulario es una búsqueda (un
  // producto nuevo, o uno que se abrió desde el buscador), cada resultado
  // empieza un formulario limpio, sin avisos ni restos del anterior. Sólo al
  // editar un producto abierto desde la lista (o asociando un importado) se
  // reemplazan sus datos y se avisa si cambia el código.
  const pickReference = (reference: MedicineReference) => {
    // Una sola elección: al elegir cualquier resultado (catálogo o fuente
    // externa) se cierra todo el desplegable.
    setSearchOpen(false);
    if ((editingProduct && !openedFromScan) || importedBarcode) {
      applyReference(reference);
      return;
    }
    const query = referenceQuery;
    clearForm(true);
    setReferenceQuery(query);
    applyReference(reference, false, true);
    void completarDesdeLaBase(reference);
  };
  // Fuera de la farmacia lo de la base también se vende por unidad: una lata,
  // un pote (SISTEMA-184).
  const unidadDeLaBase: SaleUnit = conMedicamentos ? "BOX" : "UNIT";
  const applyReference = (
    reference: MedicineReference,
    fromScan = false,
    fresh = false,
  ) => {
    // Elegir un medicamento de la búsqueda confirma que es medicamento, aunque
    // el interruptor estuviera apagado.
    setMedicationMode("medicine");
    cancelReferenceSearch();
    setReferenceBarcodeWarning("");
    // Elegir una referencia de la lista reemplaza todo el medicamento, también
    // el código de barras. Si había otro código se avisa para cotejar el envase.
    if (!fromScan) {
      const nextBarcode = medicineReferenceBarcodeToCopy("", reference.barcode);
      const copied = referenceBarcodeCopied.current;
      if (nextBarcode) {
        if (!fresh && medicineReferenceBarcodeConflict(barcode, nextBarcode))
          setReferenceBarcodeWarning(
            `Se reemplazó el código ${barcode.trim()} por ${nextBarcode}, el que informa la presentación elegida. Revisá que coincida con el envase.`,
          );
        referenceBarcodeCopied.current = nextBarcode;
        setBarcode(nextBarcode);
      } else if (
        !fresh &&
        copied &&
        !medicineReferenceBarcodeConflict(barcode, copied)
      ) {
        referenceBarcodeCopied.current = "";
        setBarcode("");
      }
      scannedMedicine.current = null;
    }
    // Al cambiar de referencia, los datos que traía la anterior y la nueva no
    // informa se limpian para no mezclar dos medicamentos.
    const previous = fresh ? undefined : selectedReference;
    const fromPrevious = (current: string, value: string | undefined) =>
      Boolean(previous && value && current === value);
    // Empezando limpio ya no se edita el producto que estaba abierto (el
    // cierre todavía lo ve hasta el próximo render).
    const editing = fresh ? undefined : editingProduct;
    setIsMedication(true);
    if (!editing && (fresh || !saleUnitEdited.current))
      setSaleUnit(unidadDeLaBase);
    setSelectedReference(reference);
    if (!editing) setName(reference.name);
    if (reference.priceMinor !== null)
      setPrice(String(reference.priceMinor / 100));
    else
      setPrice((current) =>
        fromPrevious(
          current,
          previous?.priceMinor != null
            ? String(previous.priceMinor / 100)
            : undefined,
        )
          ? ""
          : current,
      );
    if (reference.activeIngredient)
      setActiveIngredient(reference.activeIngredient);
    else
      setActiveIngredient((current) =>
        fromPrevious(current, previous?.activeIngredient) ? "" : current,
      );
    setPresentation(reference.presentation);
    if (reference.pharmaceuticalForm)
      setPharmaceuticalForm(reference.pharmaceuticalForm);
    else
      setPharmaceuticalForm((current) =>
        fromPrevious(current, previous?.pharmaceuticalForm) ? "" : current,
      );
    if (reference.concentration) setConcentration(reference.concentration);
    else
      setConcentration((current) =>
        fromPrevious(current, previous?.concentration) ? "" : current,
      );
    if (reference.prescriptionRequired !== undefined)
      setPrescriptionRequired(reference.prescriptionRequired);
    else if (previous?.prescriptionRequired) setPrescriptionRequired(false);
    const medicationCategory = conMedicamentos
      ? findMedicationCategory(options?.categories)
      : undefined;
    if (medicationCategory) setCategoryId(medicationCategory.id);
    const matchedLaboratory = options?.laboratories.find(
      (laboratory) =>
        laboratory.name.trim().toLocaleLowerCase("es-AR") ===
        reference.laboratory.trim().toLocaleLowerCase("es-AR"),
    );
    if (matchedLaboratory) {
      setLaboratoryId(matchedLaboratory.id);
      setSuggestedLaboratoryName("");
    } else {
      setLaboratoryId("");
      setSuggestedLaboratoryName(reference.laboratory);
    }
    setReferenceResults([]);
    setReferenceSearchDone(false);
    setAlfaReferenceResults([]);
    setRetailLinkHint("");
  };
  /**
   * Foto, categoría y marca de la base de perfumería para un producto que ya
   * quedó vinculado a la base con precios (SISTEMA-197). Sólo completa lo que
   * sigue vacío, y nada si mientras tanto se eligió otro producto.
   */
  const completarDesdeLaBase = async (reference: MedicineReference) => {
    const pedido = ++pedidoDeComplemento.current;
    const vigente = () => pedido === pedidoDeComplemento.current;
    const { foto, ficha } = await complementoDeLaBase(
      token,
      organizationId,
      reference,
    );
    if (!vigente()) return;
    // Nunca pisa una foto elegida, quitada o ya guardada (SISTEMA-122).
    if (foto && !editingProduct?.image)
      setFotosDelProducto((actual) => {
        if (actual) return actual;
        externalImage.current = foto;
        return { lista: [{ dataUrl: foto }], todas: true };
      });
    if (!ficha) return;
    setBrand((actual) => actual || ficha.brand || "");
    // En la farmacia la categoría de un medicamento es Medicamentos.
    if (conMedicamentos) return;
    try {
      const { categoryId: categoria } = await resolveExternalCategory(
        token,
        organizationId,
        ficha,
      );
      if (!categoria || !vigente()) return;
      const nuevas = await getCatalogOptions(token, organizationId);
      if (!vigente()) return;
      setOptions(nuevas);
      setCategoryId((actual) => actual || categoria);
    } catch {
      // Sin categoría se carga igual: la elige el usuario.
    }
  };
  const applyRetailMedicine = (reference: RetailMedicine) => {
    setMedicationMode("medicine");
    setIsMedication(true);
    setSelectedReference(undefined);
    setName(reference.name);
    setPresentation(reference.presentation);
    setBrand(reference.brand);
    setReferenceQuery(reference.name);
    setRetailLinkSearchRevision((value) => value + 1);
    setRetailLinkHint(
      "Buscando una referencia para vincular este medicamento…",
    );
    void searchReferences("official", reference.name);
    externalBrand.current = reference.brand || null;
    if (!saleUnitEdited.current) setSaleUnit(unidadDeLaBase);
    const medicationCategory = conMedicamentos
      ? findMedicationCategory(options?.categories)
      : undefined;
    if (medicationCategory) setCategoryId(medicationCategory.id);
  };
  const clearMismatchedReference = (value: string) => {
    setReferenceBarcodeWarning("");
    if (
      !selectedReference ||
      !medicineReferenceBarcodeConflict(value, selectedReference.barcode)
    )
      return;
    const referencePrice = selectedReference.priceMinor;
    if (referencePrice !== null)
      setPrice((current) =>
        current === String(referencePrice / 100) ? "" : current,
      );
    setSelectedReference(undefined);
    setReferenceBarcodeWarning(
      "El nuevo código no coincide con la ficha vinculada. Revisá el envase y elegí de nuevo la referencia.",
    );
  };
  const edit = (product: CatalogProduct) => {
    pedidoDeComplemento.current++;
    setOpenedFromScan("");
    setSearchCode("");
    autoApplyBarcode.current = "";
    setImportedBarcode("");
    setImportTarget(undefined);
    setMedicationMode(
      (product.isMedication ?? Boolean(product.externalReferenceSource))
        ? "medicine"
        : "other",
    );
    setMedicamentoAMano(false);
    nombreLeido.current = "";
    externalBrand.current = null;
    setBrand(product.brand ?? "");
    setIsMedication(
      product.isMedication ??
        Boolean(
          product.externalReferenceSource || product.prescriptionRequired,
        ),
    );
    setIsGeneric(product.isGeneric ?? false);
    setSinLote(product.sinLote ?? false);
    setSinVencimiento(product.sinVencimiento ?? false);
    setFractionEnabled(product.priceDivisor != null);
    setFractionDivisor(String(product.priceDivisor ?? 2));
    setSplitEnabled(product.splitTargetProductId != null);
    setSplitTargetId(product.splitTargetProductId ?? "");
    setSplitFactor(product.splitFactor ? String(product.splitFactor) : "");
    setPriceManual(product.priceManual ?? false);
    setManualCost(null);
    setVatRate(product.vatRate ?? "");
    setFractionMarkup(String((product.priceMarkupBps ?? 0) / 100));
    setFractionBase(
      String(
        Number(product.priceBaseMinor ?? product.prices[0]?.amountMinor ?? 0) /
          100,
      ),
    );
    setFotosDelProducto(undefined);
    setImageBusy(false);
    referenceRequest.current?.abort();
    // Precios de Remedios ya no se consulta: sus fichas están en la base
    // propia, que es la opción Medicamentos (SISTEMA-165).
    setReferenceSource(
      product.externalReferenceSource === "alfabeta" ? "alfabeta" : "official",
    );
    setReferenceQuery("");
    setReferenceResults([]);
    setAlfaReferenceResults([]);
    setReferenceSearchDone(false);
    setReferenceError("");
    setReferenceLoading(false);
    setRetailLinkSearchRevision(0);
    setRetailLinkHint("");
    setFormOpen(true);
    setReferenceBarcodeWarning("");
    setEditingProduct(product);
    setGenerateInternalBarcode(false);
    setCodigoPropuesto(undefined);
    setSuggestedLaboratoryName("");
    setSelectedReference(undefined);
    setName(product.name);
    setPrice(String(Number(product.prices[0]?.amountMinor ?? 0) / 100));
    setBarcode(
      product.barcodes.find(
        (item) => item.primary === true || item.primary === undefined,
      )?.code ?? "",
    );
    setCategoryId(product.category?.id ?? "");
    setLaboratoryId(product.laboratory?.id ?? "");
    setActiveIngredient(product.activeIngredient ?? "");
    setPharmaceuticalForm(product.pharmaceuticalForm ?? "");
    setConcentration(product.concentration ?? "");
    setPresentation(product.presentation ?? "");
    setSaleUnit(product.saleUnit);
    setPrescriptionRequired(product.prescriptionRequired);
    setDescription(product.description ?? "");
    setDescripcionCatalogo(product.descripcionCatalogo ?? "");
    averiguarStock(product);
  };
  // ¿Tiene stock en la sucursal? Lo de la página ya se sabe; el que se abrió
  // con un código se pregunta. Si no se pudo saber, no se ofrece cargarlo.
  const averiguarStock = (product: CatalogProduct) => {
    const { id } = product;
    fichaPedida.current = id;
    const vale = costoVigente(product, compras.get(id));
    setStockInicial({
      ...STOCK_INICIAL_VACIO,
      costo: canSeeCosts && vale ? aTextoDeImporte(vale.minor) : "",
    });
    setStockDeLaFicha(undefined);
    if (!puedeCargarStock || initialProduct || initialNewProduct) return;
    if (!enServidor || servidor.pagina?.items.some((p) => p.id === id)) {
      setStockDeLaFicha({
        id,
        unidades: totalesDeLasFilas.physical.get(id) ?? 0,
      });
      return;
    }
    void stockDeProductos(token, organizationId, branchId, [id])
      .then((lotes) => {
        if (fichaPedida.current === id)
          setStockDeLaFicha({ id, unidades: unidadesDeLotes(lotes) });
      })
      .catch(() => undefined);
  };
  useEffect(() => {
    if (initialProduct) edit(initialProduct);
  }, [initialProduct]); // eslint-disable-line react-hooks/exhaustive-deps
  // Desde Compras: igual que escanear el código en Nuevo producto (busca la
  // referencia y, si el código ya es de otro producto, abre ése), con el
  // nombre de la factura mientras no llegue el del padrón.
  // Sin EAN (SISTEMA-156): el código de la droguería no es código de barras;
  // el nombre trae el laboratorio al final y dice si es medicamento.
  const datosDeFactura = useRef<{
    nombre: string;
    laboratorio: string;
    medicamento: boolean;
  }>(undefined);
  useEffect(() => {
    if (!initialNewProduct) return;
    const code = initialNewProduct.barcode.trim();
    const datos = datosDeRenglon(initialNewProduct);
    if (externalGtin(code)) {
      startCodeSearch(code);
      setName(initialNewProduct.name);
    } else {
      clearForm(true);
      setName(datos.name);
      if (conMedicamentos && datos.esMedicamento) {
        setMedicationMode("medicine");
        setIsMedication(true);
        setSaleUnit("BOX");
      }
      setSuggestedLaboratoryName(datos.laboratorio);
      setConcentration(datos.concentracion);
      setPharmaceuticalForm(datos.forma);
      setPresentation(datos.presentacion);
      datosDeFactura.current = {
        nombre: datos.name,
        laboratorio: datos.laboratorio,
        medicamento: datos.esMedicamento,
      };
      // Para vincularlo con la base y traer precio y datos del padrón.
      if (datos.busqueda) {
        setReferenceQuery(datos.busqueda);
        // El principio activo, si los medicamentos de la base que coinciden
        // con el renglón son de la misma droga (SISTEMA-160).
        void searchReferences("official", undefined, datos.busqueda).then(
          (found) => {
            const droga = found ? drogaDeLaBase(datos, found) : "";
            if (droga) setActiveIngredient((actual) => actual || droga);
          },
        );
      }
    }
    setManualCost(datos.costo);
  }, [initialNewProduct]); // eslint-disable-line react-hooks/exhaustive-deps
  // El laboratorio y la categoría se eligen cuando llegan las opciones.
  useEffect(() => {
    const datos = datosDeFactura.current;
    if (!datos || !options) return;
    datosDeFactura.current = undefined;
    // Sin guion, el laboratorio (o la droguería) se reconoce por el catálogo
    // y también sale del nombre, salvo que ya lo hayan cambiado.
    const alFinal = datos.laboratorio
      ? undefined
      : laboratorioAlFinal(datos.nombre, options.laboratories);
    if (alFinal)
      setName((actual) => (actual === datos.nombre ? alFinal.nombre : actual));
    const laboratorio =
      alFinal?.laboratorio ??
      laboratorioDelCatalogo(datos.laboratorio, options.laboratories);
    if (laboratorio) {
      setLaboratoryId(laboratorio.id);
      setSuggestedLaboratoryName("");
    }
    const categoria = datos.medicamento
      ? findMedicationCategory(options.categories)
      : undefined;
    if (categoria) setCategoryId(categoria.id);
  }, [initialNewProduct, options]);
  // Un medicamento cargado sólo con el nombre, desde una factura o a mano: se
  // completan la droga, la dosis y la forma que dice (SISTEMA-221). Lo ya
  // escrito no se pisa y nada se guarda hasta tocar Guardar.
  const productoEditado = editingProduct?.id;
  const leerElNombre =
    formOpen &&
    conMedicamentos &&
    conBase &&
    !productSaving &&
    convieneLeerElNombre({
      nombre: name,
      esMedicamento: isMedication,
      droga: activeIngredient,
      elegidoAMano:
        medicamentoAMano || (!productoEditado && medicationMode !== "auto"),
      vinculado: Boolean(
        selectedReference || editingProduct?.externalReferenceSource,
      ),
    });
  useEffect(() => {
    if (!leerElNombre) return;
    const consulta = `${productoEditado ?? ""}|${isMedication}|${name.trim()}`;
    if (nombreLeido.current === consulta) return;
    const control = new AbortController();
    const espera = window.setTimeout(
      () => {
        void leerMedicamentoDelNombre(
          token,
          organizationId,
          name,
          // Ya marcado, sólo falta la droga: no importa quién lo marcó.
          isMedication ? undefined : productoEditado,
          control.signal,
        ).then((leido) => {
          if (control.signal.aborted) return;
          nombreLeido.current = consulta;
          if (!leido) return;
          setActiveIngredient((actual) => actual || leido.activeIngredient);
          setConcentration((actual) => actual || leido.concentration);
          setPharmaceuticalForm((actual) => actual || leido.pharmaceuticalForm);
          if (isMedication) return;
          setMedicationMode("medicine");
          setIsMedication(true);
          if (!productoEditado && !saleUnitEdited.current)
            setSaleUnit(unidadDeLaBase);
          const categoria = findMedicationCategory(options?.categories);
          if (categoria) setCategoryId((actual) => actual || categoria.id);
        });
      },
      // Al abrir una ficha guardada, enseguida; al escribir, en la pausa.
      productoEditado && name === editingProduct?.name ? 0 : 500,
    );
    return () => {
      window.clearTimeout(espera);
      control.abort();
    };
  }, [leerElNombre, name, productoEditado, isMedication]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleProductActive = (product: CatalogProduct) => {
    setLifecycle({ product, status: product.active ? "ARCHIVED" : "ACTIVE" });
  };
  const remove = (product: CatalogProduct) => {
    setLifecycle({ product, status: product.active ? "PURGE" : "DELETED" });
  };
  const createProductOption = async (
    type: keyof CatalogOptions,
    name: string,
    parentId?: string | null,
  ) => {
    if (optionCreateLock.current || productSaveLock.current || !options)
      throw new Error("Esperá a que termine la operación actual.");
    optionCreateLock.current = true;
    setOptionCreating(true);
    try {
      const item = await createOrSelectCatalogOption(
        token,
        organizationId,
        type,
        name,
        options[type],
        parentId,
        branchId,
      );
      if (type === "categories") {
        const fresh = await getCatalogOptions(token, organizationId);
        setOptions(fresh);
        return fresh.categories.find((option) => option.id === item.id) ?? item;
      }
      setOptions((current) =>
        current
          ? {
              ...current,
              [type]: [
                ...current[type].filter((option) => option.id !== item.id),
                item,
              ].sort((a, b) => a.name.localeCompare(b.name, "es")),
            }
          : current,
      );
      return item;
    } finally {
      optionCreateLock.current = false;
      setOptionCreating(false);
    }
  };
  // Con decenas de miles de productos (SISTEMA-175): los totales se calculan
  // una vez por cambio de stock y la búsqueda se filtra "diferida", así la
  // letra aparece al instante y el filtrado no traba el teclado.
  const stockTotals = useMemo(() => catalogStockTotals(stock), [stock]);
  // Mínimo para volver a pedir de cada producto en la sucursal (SISTEMA-178).
  const minimoDe = useMinimoDe();
  const stockForProduct = (productId: string) =>
    stockTotals.physical.get(productId) ?? 0;
  const stockToneForProduct = (productId: string) =>
    catalogStockTone(
      stockForProduct(productId),
      stockTotals.sellable.get(productId) ?? 0,
      minimoDe(productoPorId(products, productId)),
    );
  const busqueda = useDeferredValue(query);
  const busquedaLote = useDeferredValue(lotQuery);
  const productFilterKey = JSON.stringify([
    organizationId,
    query,
    lotQuery,
    categoryFilter,
    laboratoryFilter,
    statusFilter,
    stockFilter,
    expiryFilter,
    additionalFilters,
    soloConOferta,
  ]);
  const requestedProductPage =
    productPage.key === productFilterKey ? productPage.page : 1;
  // Con 500.000 productos (SISTEMA-177) la página sale del servidor: busca,
  // filtra, cuenta y ordena la base. Sin conexión se filtra lo que tiene la PC.
  const listado = !initialProduct && !initialNewProduct;
  const origen = useOrigenDeDatos(token);
  // Los filtros de la pantalla: la tabla y "Lo que estoy viendo" al imprimir.
  const filtrosDeLaVista: FiltrosDeProductos = {
    texto: query,
    categoryId: categoryFilter,
    laboratoryId: laboratoryFilter,
    estado: statusFilter === "inactive" ? "inactive" : undefined,
    stock: stockFilter || undefined,
    vencimiento: expiryFilter,
    lote: lotQuery,
    conOferta: soloConOferta,
    marca: additionalFilters.brand,
    tipo:
      additionalFilters.kind === "medicine"
        ? "medicine"
        : additionalFilters.kind
          ? "other"
          : undefined,
    referencia:
      additionalFilters.reference === "linked" ||
      additionalFilters.reference === "unlinked"
        ? additionalFilters.reference
        : undefined,
    imagen:
      additionalFilters.image === "with" ||
      additionalFilters.image === "without"
        ? additionalFilters.image
        : undefined,
    codigo:
      additionalFilters.barcode === "with" ||
      additionalFilters.barcode === "without"
        ? additionalFilters.barcode
        : undefined,
  };
  const servidor = useProductosPaginados({
    token,
    organizationId,
    branchId,
    filtros: filtrosDeLaVista,
    pagina: requestedProductPage,
    porPagina: 10,
    verCostos: canSeeCosts,
    priceListId: priceListFilter,
    // Después de guardar, el shell actualiza el catálogo: se vuelve a pedir.
    recarga: recargaDeProductos,
    revision: minimosGuardados
      ? `${revisionDeDatos}:minimos:${minimosGuardados}`
      : revisionDeDatos,
    activo: listado && origen.pedir,
    onPagina: (page) => setProductPage({ key: productFilterKey, page }),
    recordar:
      listado &&
      requestedProductPage === 1 &&
      !query &&
      !lotQuery &&
      !categoryFilter &&
      !laboratoryFilter &&
      !statusFilter &&
      !stockFilter &&
      !expiryFilter &&
      !priceListFilter &&
      !soloConOferta &&
      additionalFilters === emptyCatalogAdditionalFilters,
  });
  // Durante un corte sigue la última página del servidor hasta que la copia de
  // la PC está armada (SISTEMA-194).
  const enServidor =
    listado && origen.delServidor && (servidor.alDia || !origen.conCopia);
  // El costo y sus lotes se dibujan en la misma pasada que la fila.
  const costs = enServidor ? servidor.costos : costosLocales;
  // Una compra en $0 (stock de muestra o inicial) no es un costo
  // (SISTEMA-161): el costo se sigue cargando a mano.
  const compras = useMemo(
    () =>
      new Map(
        costs?.products
          .filter((item) => BigInt(item.unitCostMinor) > 0n)
          .map((item) => [item.productId, item]),
      ),
    [costs],
  );
  // La última compra del producto abierto. El que se abrió con un código puede
  // no estar en la página: se pregunta.
  const idDeLaFicha = editingProduct?.id;
  const [compraPedida, setCompraPedida] =
    useState<InventoryCosts["products"][number]>();
  const faltaSuCompra = Boolean(
    canSeeCosts &&
    idDeLaFicha &&
    enServidor &&
    !servidor.pagina?.items.some((p) => p.id === idDeLaFicha),
  );
  useEffect(() => {
    if (!faltaSuCompra || !idDeLaFicha) return;
    const pedido = new AbortController();
    void costosDeProductos(
      token,
      organizationId,
      branchId,
      [idDeLaFicha],
      pedido.signal,
    )
      .then((costos) => {
        if (!pedido.signal.aborted)
          setCompraPedida(
            costos.products.find((item) => BigInt(item.unitCostMinor) > 0n),
          );
      })
      .catch(() => undefined);
    return () => pedido.abort();
  }, [faltaSuCompra, idDeLaFicha, token, organizationId, branchId]);
  const suCompra = idDeLaFicha
    ? (compras.get(idDeLaFicha) ??
      (compraPedida?.productId === idDeLaFicha ? compraPedida : undefined))
    : undefined;
  const costoDeHoy = costoVigente(editingProduct, suCompra);
  const manualCost =
    costoEscrito ??
    (costoDeHoy ? centavosATexto(BigInt(costoDeHoy.minor)) : "");
  // Con compras, el de estas unidades se pone en la sección, ya con el de
  // arriba puesto (SISTEMA-205).
  const pideCostoDelStock = !canSeeCosts || Boolean(suCompra);
  const cambiarCosto = (valor: string) => {
    const deAntes = importeACentavos(manualCost);
    const nuevo = importeACentavos(valor);
    setManualCost(valor);
    // El de las unidades lo sigue, salvo que le hayan puesto otro.
    setStockInicial((actual) =>
      actual.costo === (deAntes === null ? "" : aTextoDeImporte(deAntes))
        ? { ...actual, costo: nuevo === null ? "" : aTextoDeImporte(nuevo) }
        : actual,
    );
  };
  const lotCosts = useMemo(
    () => new Map(costs?.lots.map((item) => [item.lotId, item.receipts])),
    [costs],
  );
  const lotAdjustments = useMemo(
    () => adjustmentsByLot(costs?.adjustments),
    [costs],
  );
  const lotSupplierNames = useMemo(
    () => supplierNamesById(costs?.suppliers),
    [costs],
  );

  useEffect(() => {
    if (enServidor && servidor.precios)
      setListPrices({
        id: servidor.precios.listaId,
        prices: servidor.precios.porProducto,
      });
  }, [enServidor, servidor.precios]);
  // Sin conexión, los de todo lo que tiene la PC (como antes de SISTEMA-177).
  useEffect(() => {
    if (enServidor || !priceListFilter) return;
    let current = true;
    void getEffectivePrices(token, organizationId, "", priceListFilter)
      .then((next) => {
        if (current)
          setListPrices({
            id: priceListFilter,
            prices: new Map(
              next.prices.map((item) => [item.productId, item.amountMinor]),
            ),
          });
      })
      .catch((cause: unknown) => {
        if (current)
          error(
            cause instanceof Error
              ? cause.message
              : "No se pudieron cargar los precios de la lista.",
          );
      });
    return () => {
      current = false;
    };
  }, [token, organizationId, priceListFilter, products, enServidor]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (enServidor || !canSeeCosts) return;
    let current = true;
    void getInventoryCosts(token, organizationId, branchId)
      .then((next) => {
        if (current) setCosts(next);
      })
      // Sin permiso de inventario la columna queda sin dato.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [token, organizationId, branchId, stock, canSeeCosts, enServidor]);
  // Lotes y totales de las filas: con conexión, los de la página.
  const lotesDeLasFilas = enServidor ? servidor.lotes : stock;
  const totalesDeLasFilas = useMemo(
    () => (enServidor ? catalogStockTotals(servidor.lotes) : stockTotals),
    [enServidor, servidor.lotes, stockTotals],
  );
  // Memorizado (SISTEMA-175): sin esto el filtro de decenas de miles de
  // productos corría también en el dibujo urgente de cada letra. Con conexión
  // no corre (SISTEMA-177).
  const consultaEnTandas = useMemo(
    () =>
      !enServidor && products.length > 4000 && busqueda.trim()
        ? { products, busqueda }
        : undefined,
    [products, busqueda, enServidor],
  );
  const [busquedaLocal, setBusquedaLocal] = useState<{
    consulta: typeof consultaEnTandas;
    filas: CatalogProduct[];
  }>();
  useEffect(() => {
    if (!consultaEnTandas) {
      setBusquedaLocal(undefined);
      return;
    }
    const ctrl = new AbortController();
    void buscarTextoPorTandas(
      consultaEnTandas.products,
      consultaEnTandas.busqueda,
      ctrl.signal,
    )
      .then((filas) => {
        if (!ctrl.signal.aborted)
          setBusquedaLocal({ consulta: consultaEnTandas, filas });
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          error("No se pudo buscar en la copia de la PC.");
      });
    return () => ctrl.abort();
  }, [consultaEnTandas, error]);
  const candidatos = consultaEnTandas
    ? busquedaLocal?.consulta === consultaEnTandas
      ? busquedaLocal.filas
      : undefined
    : products;
  const filtrandoLocal =
    !enServidor &&
    (!candidatos || query !== busqueda || lotQuery !== busquedaLote);
  const fechaOferta = soloConOferta ? ahoraCatalogo : null;
  const filteredProducts = useMemo(() => {
    if (enServidor) return [];
    const categoryIds = categoryFilter
      ? categoryBranch(options?.categories ?? [], categoryFilter)
      : null;
    if (!candidatos) return [];
    return candidatos.filter((product) => {
      const matchesQuery = matchesCatalogExtras(
        product,
        stock,
        consultaEnTandas ? "" : busqueda,
        expiryFilter,
        "",
      );
      return (
        matchesQuery &&
        matchesCatalogAdditionalFilters(product, additionalFilters) &&
        (!categoryIds || categoryIds.has(product.category?.id ?? "")) &&
        (!laboratoryFilter || product.laboratory?.id === laboratoryFilter) &&
        (statusFilter === "inactive" ? !product.active : product.active) &&
        (!stockFilter ||
          (stockFilter === "available"
            ? stockForProduct(product.id) > 0
            : stockToneForProduct(product.id) === stockFilter)) &&
        (!busquedaLote.trim() ||
          lotesDelProducto(stock, product.id).some(
            (lot) =>
              lot.quantity > 0 && lotNumberMatches(lot.number, busquedaLote),
          )) &&
        (!soloConOferta ||
          ofertasDe(product).some(({ estado }) => estado === "ACTIVA"))
      );
    });
    // ofertasDe y los totales salen de estos mismos datos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    products,
    stock,
    stockTotals,
    busqueda,
    busquedaLote,
    expiryFilter,
    additionalFilters,
    categoryFilter,
    options?.categories,
    laboratoryFilter,
    statusFilter,
    stockFilter,
    soloConOferta,
    ofertasCatalogo,
    fechaOferta,
    candidatos,
    consultaEnTandas,
    minimoDe,
    branchId,
    enServidor,
  ]);
  const totalProducts = enServidor
    ? (servidor.pagina?.total ?? 0)
    : filteredProducts.length;
  const productTotalPages = Math.max(1, Math.ceil(totalProducts / 10));
  // Mientras llega la página del servidor no se corrige el número de página.
  const paginaConfirmada = enServidor
    ? !servidor.cargando && servidor.pagina !== null
    : !filtrandoLocal && !origen.armando;
  // Lo último que se vio queda hasta que llega lo nuevo, también si era una
  // lista vacía: «No hay productos» no aparece y desaparece (SISTEMA-194).
  const sinNadaQueMostrar = enServidor
    ? servidor.pagina === null
    : !paginaConfirmada;
  // Mientras carga se dibujan tantas filas como tuvo la última vez: una empresa
  // sin productos veía una tabla enorme que después se achicaba (SISTEMA-189).
  const claveDeFilas = `${organizationId}:${branchId}`;
  const filasDeEspera = filasRecordadas(claveDeFilas);
  const conErrorDeCarga = enServidor && Boolean(servidor.error);
  // Una búsqueda o un filtro no dicen cuántas filas habrá al volver a entrar.
  const listaCompleta =
    statusFilter !== "inactive" &&
    !soloConOferta &&
    !(
      busqueda.trim() ||
      busquedaLote.trim() ||
      expiryFilter ||
      categoryFilter ||
      laboratoryFilter ||
      stockFilter
    );
  // Lo que se ve se lee con los filtros con que contestó el servidor, no con lo
  // recién escrito: si no, las filas de antes se abrían y se recortaban, y el
  // cartel de vacío cambiaba, hasta que llegaba lo nuevo (SISTEMA-194).
  const respondidos = enServidor ? servidor.filtros : null;
  const loteVisto = respondidos ? (respondidos.lote ?? "") : lotQuery;
  const vencimientoVisto = respondidos
    ? (respondidos.vencimiento ?? "")
    : expiryFilter;
  const stockVisto = respondidos ? (respondidos.stock ?? "") : stockFilter;
  const hayFiltros = respondidos
    ? Object.values(respondidos).some(Boolean)
    : !listaCompleta ||
      additionalFilters !== emptyCatalogAdditionalFilters ||
      Boolean(query.trim() || lotQuery.trim());
  useEffect(() => {
    if (paginaConfirmada && listaCompleta && !conErrorDeCarga)
      recordarFilas(claveDeFilas, totalProducts);
  }, [
    paginaConfirmada,
    listaCompleta,
    conErrorDeCarga,
    claveDeFilas,
    totalProducts,
  ]);
  const currentProductPage = paginaConfirmada
    ? Math.min(requestedProductPage, productTotalPages)
    : requestedProductPage;
  if (
    productPage.key !== productFilterKey ||
    productPage.page !== currentProductPage
  ) {
    setProductPage({ key: productFilterKey, page: currentProductPage });
  }
  // Lo hecho sin conexión y todavía no enviado se ve con su versión de la PC.
  const pageProducts = enServidor
    ? (servidor.pagina?.items ?? []).map((product) => {
        const local = productoPorId(products, product.id);
        return local?.porEnviar ? local : product;
      })
    : filteredProducts.slice(
        (currentProductPage - 1) * 10,
        currentProductPage * 10,
      );
  const catalogV2Enabled = Boolean(window.location.origin);
  if (catalogV2Enabled) {
    return (
      <div
        className={
          initialProduct || initialNewProduct
            ? ""
            : "product-catalog-body space-y-4"
        }
      >
        {lifecycle && (
          <BranchProductDialog
            token={token}
            organizationId={organizationId}
            branchId={branchId}
            branchName={branchName}
            product={lifecycle.product}
            status={lifecycle.status}
            stock={
              totalesDeLasFilas.physical.get(lifecycle.product.id) ??
              stockForProduct(lifecycle.product.id)
            }
            onClose={() => setLifecycle(undefined)}
            onSaved={() => {
              if (editingProduct?.id === lifecycle.product.id) clearForm();
              done();
            }}
          />
        )}
        {imprimiendo && (
          <ImprimirDeProductos
            puedeConfigurarEtiqueta={canManage}
            ramaDeCategoria={(id) =>
              categoryBranch(options?.categories ?? [], id)
            }
            cargarEtiquetas={({ tipo, texto, conStock, categoryId }) =>
              enServidor
                ? etiquetasDelServidor({
                    token,
                    organizationId,
                    branchId,
                    tipo,
                    texto,
                    conStock,
                    categoryId,
                  })
                : Promise.resolve(
                    etiquetasDeLaPc(products, stockForProduct, {
                      tipo,
                      texto,
                      conStock,
                      categorias: categoryId
                        ? categoryBranch(options?.categories ?? [], categoryId)
                        : undefined,
                    }),
                  )
            }
            token={token}
            organizationId={organizationId}
            branchId={branchId}
            branchName={branchName}
            conteos={(() => {
              const metricas = enServidor
                ? servidor.metricas
                : catalogMetricCounts(products, stock, minimoDe);
              return {
                out: metricas?.out,
                low: metricas?.low,
                vista:
                  enServidor && servidor.cargando ? undefined : totalProducts,
              };
            })()}
            categorias={[
              { value: "", label: "Todas las categorías" },
              ...(options?.categories ?? [])
                .map((c) => ({
                  value: c.id,
                  label: categoryPath(c, options?.categories ?? []),
                }))
                .sort((a, b) => a.label.localeCompare(b.label, "es-AR")),
            ]}
            filtroInicial={{
              categoryId: categoryFilter,
              tipo: filtrosDeLaVista.tipo ?? "",
            }}
            {...(() => {
              const deLaPc = (
                fuente: FuenteDeImpresion,
                filtro: FiltroDeImpresion,
              ) =>
                cargarDeLaPc({
                  fuente,
                  filtro,
                  categorias: filtro.categoryId
                    ? categoryBranch(
                        options?.categories ?? [],
                        filtro.categoryId,
                      )
                    : undefined,
                  productos: products,
                  vista: filteredProducts,
                  stockDe: stockForProduct,
                  tonoDe: stockToneForProduct,
                });
              const delServidor = {
                token,
                organizationId,
                branchId,
                vista: filtrosDeLaVista,
              };
              return {
                cargar: async (
                  fuente: FuenteDeImpresion,
                  filtro: FiltroDeImpresion,
                ) =>
                  enServidor
                    ? cargarDelServidor({ ...delServidor, fuente, filtro })
                    : deLaPc(fuente, filtro),
                contar: async (
                  fuente: FuenteDeImpresion,
                  filtro: FiltroDeImpresion,
                ) =>
                  enServidor
                    ? contarDelServidor({ ...delServidor, fuente, filtro })
                    : deLaPc(fuente, filtro).total,
              };
            })()}
            buscar={async (texto) => {
              if (enServidor) {
                const pagina = await buscarProductos(
                  token,
                  organizationId,
                  branchId,
                  { texto },
                  1,
                  8,
                );
                const fisico = new Map(
                  pagina.stock.map((s) => [s.productId, s.fisico]),
                );
                return pagina.items.map((p) =>
                  renglonDeProducto(p, fisico.get(p.id) ?? 0),
                );
              }
              const buscado = texto.toLocaleLowerCase("es");
              return products
                .filter(
                  (p) =>
                    p.active &&
                    (p.name.toLocaleLowerCase("es").includes(buscado) ||
                      p.barcodes.some((b) => b.code.includes(texto))),
                )
                .slice(0, 8)
                .map((p) => renglonDeProducto(p, stockForProduct(p.id)));
            }}
            onCambiarMinimos={
              puedeCambiarMinimos ? () => setCambiandoMinimos(true) : undefined
            }
            onClose={() => setImprimiendo(false)}
          />
        )}
        {cambiandoMinimos && (
          <StockMinimosDialog
            token={token}
            organizationId={organizationId}
            sucursales={[{ id: branchId, name: branchName }]}
            sucursalInicial={branchId}
            puedeEditar
            onClose={() => setCambiandoMinimos(false)}
          />
        )}
        {!initialProduct && !initialNewProduct && (
          <>
            <div className="catalog-summary-row">
              <ProductCatalogMetrics
                products={products}
                stock={stock}
                counts={enServidor ? servidor.metricas : undefined}
                archivados={statusFilter === "inactive"}
                onShowAll={() => {
                  setStockFilter("");
                  setExpiryFilter("");
                }}
                selected={activeCatalogMetric({
                  stock: stockFilter,
                  expiry: expiryFilter,
                })}
                onSelect={(key) => {
                  const next = toggleCatalogMetric(key, {
                    stock: stockFilter,
                    expiry: expiryFilter,
                  });
                  setStatusFilter("");
                  setStockFilter(next.stock);
                  setExpiryFilter(next.expiry);
                }}
              />
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    clearForm();
                    setFormOpen(true);
                  }}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-gradient-to-b from-teal-600 to-teal-700 px-4 text-xs font-semibold text-white shadow-sm hover:from-teal-700 hover:to-teal-800"
                >
                  <Plus size={17} />
                  Nuevo producto
                </button>
              )}
            </div>
            <ProductCatalogToolbar
              onPrint={() =>
                filtrandoLocal
                  ? error("Esperá a que termine la búsqueda.")
                  : setImprimiendo(true)
              }
              priceLists={selectablePriceLists}
              additional={additionalFilters}
              onAdditionalChange={setAdditionalFilters}
              filters={{
                query,
                category: categoryFilter,
                laboratory: laboratoryFilter,
                status: statusFilter === "inactive" ? "inactive" : "",
                stock: stockFilter,
                expiry: expiryFilter,
                reference: "",
                lot: lotQuery,
                priceList: priceListFilter,
                offer: soloConOferta ? "active" : "",
              }}
              options={options}
              onChange={(filters) => {
                setQuery(filters.query);
                setCategoryFilter(filters.category);
                setLaboratoryFilter(filters.laboratory);
                setStatusFilter(
                  filters.status === "inactive" ? "inactive" : "",
                );
                setStockFilter(
                  filters.stock === "available" ||
                    filters.stock === "out" ||
                    filters.stock === "low"
                    ? filters.stock
                    : "",
                );
                setExpiryFilter(filters.expiry);
                setPriceListFilter(filters.priceList);
                setSoloConOferta(filters.offer === "active");
                if (filters.lot !== lotQuery) {
                  setLotQuery(filters.lot);
                  setExpandedLots(new Set());
                }
              }}
            />
            <DataTable
              label="Productos"
              minWidthClass="min-w-240"
              // Si ni así entra (tabla de menos de 1100 px), desplaza de
              // costado dentro de la pantalla: la barra queda a la vista y no
              // al final de la página (SISTEMA-182).
              maxHeightClass="@max-[1099px]:max-h-[calc(100dvh-7rem)]"
              busy={!paginaConfirmada}
              atenuar={false}
              columns={[
                { label: "Foto", className: "w-20" },
                // En pantallas grandes las columnas que cambian según los
                // datos (costo, precio, lote, estado, laboratorio) tienen un
                // ancho mínimo que cubre los valores habituales: Producto
                // ocupa el resto y no se corre al cambiar de página ni cuando
                // terminan de llegar los costos.
                { label: "Producto" },
                // En pantallas chicas Código de barras y Laboratorio pasan
                // abajo del nombre para que la tabla entre sin desplazar
                // (SISTEMA-182).
                {
                  label: "Código de barras",
                  className: COLUMNA_DESDE.codigo,
                },
                {
                  label: t("Laboratorio"),
                  className: `${ANCHO_GRANDE.laboratorio} ${COLUMNA_DESDE.laboratorio}`,
                },
                ...(canSeeCosts
                  ? [
                      {
                        label: "Costo",
                        align: "right" as const,
                        className: ANCHO_GRANDE.importe,
                        hint: {
                          title: "Costo",
                          text: "Lo que se pagó en la última recepción del producto, sea del lote que sea.",
                        },
                      },
                    ]
                  : []),
                {
                  label: `VNT (${selectedPriceList?.name ?? "Público"})`,
                  align: "right",
                  className: ANCHO_GRANDE.importe,
                },
                { label: "Lote", className: `w-px ${ANCHO_GRANDE.lote}` },
                {
                  label: "Vendibles",
                  className: "w-px",
                  hint: {
                    title: "Qué incluye",
                    text: "Unidades disponibles para vender, sumando todos los lotes del producto. No incluye las vencidas, que se muestran aparte.",
                  },
                },
                { label: "Próx. venc." },
                { label: "Estado", className: ANCHO_GRANDE.estado },
                ...(canManage
                  ? [{ label: "Acciones", align: "center" as const }]
                  : []),
              ]}
              footer={
                pageProducts.length > 0 ||
                (sinNadaQueMostrar && filasDeEspera > 0 && !conErrorDeCarga) ? (
                  // Mientras carga guarda su lugar sin verse: si aparece al
                  // final, la tabla se estira de golpe (SISTEMA-192). Sin
                  // productos no hay páginas para elegir.
                  <div
                    className={pageProducts.length ? undefined : "invisible"}
                    aria-hidden={!pageProducts.length}
                  >
                    <Pagination
                      integrated
                      total={totalProducts}
                      currentPage={currentProductPage}
                      totalPages={productTotalPages}
                      noun="productos"
                      label="Páginas de productos"
                      onChange={(page) =>
                        setProductPage({ key: productFilterKey, page })
                      }
                    />
                  </div>
                ) : null
              }
            >
              {pageProducts.map((product) => {
                const imported = equivalentBarcodes(product);
                const lots = productLots(
                  lotesDelProducto(lotesDeLasFilas, product.id),
                  product.id,
                ).map((lot) => withStockAvailability(lot));
                // Stock total cuenta sólo lo vendible; lo vencido se muestra
                // aparte, sin sumarse.
                const sellableStock =
                  totalesDeLasFilas.sellable.get(product.id) ?? 0;
                const expiredUnits = lots
                  .filter((lot) => lot.expiryStatus === "EXPIRED")
                  .reduce((total, lot) => total + lot.quantity, 0);
                const stockTone = stockLevel(sellableStock, minimoDe(product));
                const wholePacks = intactPacks(lots);
                const shownLots = visibleProductLots(
                  lots,
                  product.id,
                  vencimientoVisto,
                  loteVisto,
                );
                const filteringLots = Boolean(
                  vencimientoVisto || loteVisto.trim(),
                );
                // Próx. venc. y Estado siguen el orden de lotes del detalle y,
                // con Vencimiento o búsqueda por lote, sólo los lotes filtrados.
                const statusLots = filteringLots ? shownLots : lots;
                const leading = leadingLot(statusLots);
                const vale = canSeeCosts
                  ? costoVigente(product, compras.get(product.id))
                  : null;
                const nextLot = leading?.expiresAt ? leading : undefined;
                const status = productStockStatus(
                  product.active,
                  statusLots,
                  totalesDeLasFilas.sellable.get(product.id) ?? 0,
                  stockVisto,
                  minimoDe(product),
                );
                // Lotes con unidades que Vencimiento o la búsqueda por lote dejan afuera.
                const hiddenLots = lots.length - shownLots.length;
                // Un único lote ya se ve en la columna Lote: sólo se despliega
                // cuando hay más de uno (entre los que dejan los filtros).
                const canExpand =
                  shownLots.length > 1 ||
                  shownLots.some((lot) =>
                    lotHasManyCosts(lotCosts.get(lot.id)),
                  );
                const listPrice =
                  listPrices?.id === priceListFilter
                    ? listPrices.prices.get(product.id)
                    : undefined;
                // Al buscar por lote el detalle arranca abierto: estar en
                // expandedLots significa que el usuario lo cerró.
                const lotsOpen =
                  canExpand &&
                  (loteVisto.trim()
                    ? !expandedLots.has(product.id)
                    : expandedLots.has(product.id));
                const lotsId = `lotes-${product.id}`;
                const toggleLots = () =>
                  setExpandedLots((current) => {
                    const next = new Set(current);
                    if (!next.delete(product.id)) next.add(product.id);
                    return next;
                  });
                return (
                  <Fragment key={product.id}>
                    <DataTableRow onToggle={canExpand ? toggleLots : undefined}>
                      <DataTableCell ignoreRowClick>
                        <ProductImageEditor
                          token={token}
                          organizationId={organizationId}
                          productId={product.id}
                          name={product.name}
                          version={product.image?.updatedAt}
                          ficha={fichaDeProducto(product)}
                          onSave={(image) =>
                            updateCatalogProductImage(
                              token,
                              organizationId,
                              product.id,
                              image,
                              branchId,
                            )
                          }
                          onGuardadas={done}
                        />
                      </DataTableCell>
                      <DataTableCell>
                        <CellText
                          primary={
                            <>
                              {product.name}
                              {ofertasDe(product).map(
                                ({ oferta, estado, label }) => (
                                  <span
                                    key={oferta.id}
                                    title={`${estado === "ACTIVA" ? "En oferta" : "Oferta programada"}: ${oferta.name}`}
                                    className={`ml-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-bold ${estado === "ACTIVA" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-500"}`}
                                  >
                                    {estado === "ACTIVA"
                                      ? label
                                      : `Prog. ${label}`}
                                  </span>
                                ),
                              )}
                              {/* Hecho sin conexión y todavía no enviado (SISTEMA-79). */}
                              {(product.porEnviar ||
                                lotesDelProducto(
                                  lotesDeLasFilas,
                                  product.id,
                                ).some((lot) => lot.porEnviar)) && (
                                <PorEnviar />
                              )}
                            </>
                          }
                          secondary={
                            product.presentation ||
                            product.externalReferencePresentation
                          }
                        />
                        <DatosChicosDelProducto
                          codigo={
                            primaryBarcodeOf(product) ??
                            product.barcodes[0]?.code
                          }
                          laboratorio={product.laboratory?.name}
                        />
                      </DataTableCell>
                      <DataTableCell numeric className={COLUMNA_DESDE.codigo}>
                        {primaryBarcodeOf(product) ??
                          product.barcodes[0]?.code ??
                          "—"}
                        {imported.length ? (
                          <span
                            className="mt-0.5 block w-fit cursor-help text-xs font-medium text-teal-700"
                            title={`Envase importado del mismo medicamento: ${imported.join(", ")}`}
                          >
                            ↳ {imported.length}{" "}
                            {imported.length === 1 ? "importado" : "importados"}
                          </span>
                        ) : null}
                      </DataTableCell>
                      <DataTableCell className={COLUMNA_DESDE.laboratorio}>
                        {product.laboratory?.name ?? "—"}
                      </DataTableCell>
                      {canSeeCosts && (
                        <DataTableCell align="right" numeric>
                          {vale ? money(vale.minor) : "—"}
                          {vale?.origen === "A_MANO" && (
                            <span className="mt-0.5 block text-xs font-normal text-slate-500">
                              A mano
                            </span>
                          )}
                        </DataTableCell>
                      )}
                      <DataTableCell align="right" numeric>
                        {!priceListFilter
                          ? money(product.prices[0]?.amountMinor ?? 0)
                          : listPrice
                            ? money(listPrice)
                            : "—"}
                      </DataTableCell>
                      <DataTableCell numeric>
                        <ProductLotCell
                          productName={product.name}
                          lotNumber={leading?.number}
                          total={statusLots.length}
                          open={lotsOpen}
                          controlsId={lotsId}
                          onToggle={toggleLots}
                          expandable={canExpand}
                        />
                      </DataTableCell>
                      {/* A la izquierda, pegado al lote: el título largo dejaba
                          el número lejos. */}
                      <DataTableCell
                        numeric
                        className={
                          stockTone === "out"
                            ? "font-semibold text-rose-600"
                            : stockTone === "low"
                              ? "font-semibold text-amber-600"
                              : ""
                        }
                      >
                        {sellableStock}
                        {wholePacks > 0 && (
                          <span className="mt-0.5 block text-xs font-normal text-slate-500">
                            {wholePacks}{" "}
                            {wholePacks === 1 ? "exhibidor" : "exhibidores"}
                          </span>
                        )}
                        {expiredUnits ? (
                          <span className="mt-0.5 block text-xs font-normal text-rose-600">
                            {expiredUnits}{" "}
                            {expiredUnits === 1 ? "vencida" : "vencidas"}
                          </span>
                        ) : null}
                      </DataTableCell>
                      <DataTableCell
                        numeric
                        className={
                          nextLot?.expiryStatus === "EXPIRED"
                            ? "font-semibold text-rose-600"
                            : nextLot?.expiryStatus === "EXPIRING_SOON"
                              ? "font-semibold text-amber-600"
                              : ""
                        }
                      >
                        {nextLot?.expiresAt
                          ? new Date(nextLot.expiresAt).toLocaleDateString(
                              "es-AR",
                              {
                                month: "2-digit",
                                year: "numeric",
                                timeZone: "UTC",
                              },
                            )
                          : "—"}
                      </DataTableCell>
                      <DataTableCell>
                        <StatusLabel tone={status.tone}>
                          {status.label}
                        </StatusLabel>
                        {status.expiredLots ? (
                          <span className="mt-0.5 block whitespace-nowrap text-xs text-rose-600">
                            {status.expiredLots === 1
                              ? "1 lote vencido"
                              : `${status.expiredLots} lotes vencidos`}
                          </span>
                        ) : null}
                      </DataTableCell>
                      {canManage && (
                        <DataTableCell align="center">
                          <AccionesDelProducto
                            nombre={product.name}
                            activo={product.active}
                            onAbrirCajas={
                              product.splitTargetProductId &&
                              lotesDeLasFilas.some(
                                (lot) =>
                                  lot.productId === product.id &&
                                  lot.sellableQuantity > 0,
                              )
                                ? () => setSplittingProduct(product)
                                : undefined
                            }
                            onCrearOferta={
                              onCreateOffer
                                ? () => onCreateOffer(product)
                                : undefined
                            }
                            onTalles={
                              product.modeloId
                                ? () => setModeloAbierto(product.modeloId!)
                                : undefined
                            }
                            onEditar={() => edit(product)}
                            onArchivar={() => toggleProductActive(product)}
                            onEliminar={() => remove(product)}
                          />
                        </DataTableCell>
                      )}
                    </DataTableRow>
                    {lotsOpen ? (
                      <DataTableDetailRow id={lotsId} colSpan={productColumns}>
                        <ProductLotsDetail
                          productName={product.name}
                          lots={shownLots}
                          hidden={hiddenLots}
                          receipts={
                            canSeeCosts
                              ? (lot) =>
                                  lotReceiptRows(
                                    lotCosts.get(lot.id),
                                    lot.unitCostMinor,
                                    lotAdjustments.get(lot.id),
                                    lotSupplierNames,
                                  )
                              : undefined
                          }
                        />
                      </DataTableDetailRow>
                    ) : null}
                  </Fragment>
                );
              })}
              {pageProducts.length ? null : enServidor && servidor.error ? (
                <DataTableEmpty colSpan={productColumns}>
                  <SinRespuesta
                    motivo={servidor.error}
                    onReintentar={() => setReintentos((n) => n + 1)}
                  />
                </DataTableEmpty>
              ) : origen.sinDatos && sinNadaQueMostrar ? (
                <DataTableEmpty colSpan={productColumns}>
                  {SIN_COPIA_EN_LA_PC}
                </DataTableEmpty>
              ) : sinNadaQueMostrar ? (
                <DataTableEsperando
                  filas={filasDeEspera || 1}
                  columnas={productColumns}
                  conFoto
                />
              ) : (
                <DataTableEmpty colSpan={productColumns}>
                  {hayFiltros
                    ? "No hay productos para los filtros seleccionados."
                    : "Todavía no cargaste ningún producto. Empezá con «Nuevo producto»."}
                </DataTableEmpty>
              )}
            </DataTable>
          </>
        )}
        {productSaveError && (
          <ProductSaveErrorDialog
            message={productSaveError}
            title={
              productSaveError.startsWith(FALTARON_LAS_UNIDADES)
                ? "Faltó cargar el stock"
                : undefined
            }
            onClose={() => setProductSaveError("")}
          />
        )}
        {splittingProduct && (
          <ProductSplitDialog
            token={token}
            organizationId={organizationId}
            branchId={branchId}
            product={splittingProduct}
            products={knownProducts}
            stock={stock}
            onClose={() => setSplittingProduct(undefined)}
            onDone={() => {
              setSplittingProduct(undefined);
              done();
            }}
          />
        )}
        {modeloAbierto && (
          <ModeloDialog
            token={token}
            organizationId={organizationId}
            branchId={branchId}
            sucursal={branchName}
            modeloId={modeloAbierto}
            puedeCargarStock={puedeCargarStock}
            puedeCambiarPrecios={puedeCambiarPrecios}
            onClose={() => setModeloAbierto("")}
            onGuardado={(aviso) => {
              setModeloAbierto("");
              // La ficha abierta quedó con el nombre y el precio de antes.
              if (formOpen) clearForm();
              done();
              if (aviso) error(aviso);
            }}
          />
        )}
        {formOpen ? (
          <TaparDetalle.Provider value={taparProducto}>
            <dialog
              ref={productEditorDialog}
              data-product-editor
              aria-labelledby="product-editor-title"
              onCancel={(event) => {
                if (event.target !== event.currentTarget) return;
                event.preventDefault();
                if (
                  !productSaveLock.current &&
                  !optionCreateLock.current &&
                  !imageBusy
                )
                  clearForm();
              }}
              className={`m-auto ${conTalles ? "w-[min(1180px,calc(100vw-2rem))]" : "w-[min(960px,calc(100vw-2rem))]"} max-h-[calc(100dvh-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl outline-none ${productoTapado ? TAPADA : "backdrop:bg-velo/35"}`}
              onPointerDown={(event) => {
                backdropPress.current =
                  event.target === event.currentTarget && event.button === 0;
              }}
              onPointerCancel={() => {
                backdropPress.current = false;
              }}
              onClick={(event) => {
                const startedOutside = backdropPress.current;
                backdropPress.current = false;
                if (
                  canDismissProductBackdrop(
                    startedOutside,
                    event.target === event.currentTarget,
                    productSaveLock.current ||
                      optionCreateLock.current ||
                      imageBusy ||
                      Boolean(
                        document.querySelector(
                          'dialog[open]:not([data-product-editor]), [aria-modal="true"]:not([data-product-editor])',
                        ),
                      ),
                  )
                )
                  clearForm();
              }}
            >
              <form
                onSubmit={(event) => void save(event)}
                className="flex max-h-[calc(100dvh-2rem-2px)] w-full flex-col bg-white"
              >
                <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-7 sm:py-5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    <Package size={22} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2
                        id="product-editor-title"
                        className="text-lg font-semibold tracking-tight text-slate-800"
                      >
                        {editingProduct ? "Editar producto" : "Nuevo producto"}
                      </h2>
                      {!conTalles && (
                        <ProductInternalBarcode
                          key={editingProduct?.id ?? "new"}
                          token={token}
                          organizationId={organizationId}
                          productId={editingProduct?.id}
                          draftName={name}
                          draftSaleUnit={saleUnit}
                          datosGuardados={
                            editingProduct && {
                              presentacion: editingProduct.presentation ?? "",
                              marca:
                                editingProduct.laboratory?.name ??
                                editingProduct.brand ??
                                "",
                              precioMinor:
                                editingProduct.prices[0]?.amountMinor ?? null,
                            }
                          }
                          codigoDelEnvase={
                            editingProduct
                              ? codigoDelEnvase(editingProduct.barcodes)
                              : codigoImprimible(barcode.trim())
                                ? barcode.trim()
                                : undefined
                          }
                          tieneCodigo={editingProduct?.barcodes.some(
                            ({ code }) => /^SG\d{12}$/.test(code),
                          )}
                          datosDelFormulario={{
                            presentacion: presentation,
                            marca:
                              options?.laboratories.find(
                                ({ id }) => id === laboratoryId,
                              )?.name ?? "",
                            precioMinor:
                              importeACentavos(price)?.toString() ?? null,
                          }}
                          pending={generateInternalBarcode}
                          propuesta={codigoPropuesto}
                          onPendingChange={(pendiente, propuesta) => {
                            setGenerateInternalBarcode(pendiente);
                            setCodigoPropuesto(propuesta);
                          }}
                        />
                      )}
                    </div>
                    <p className="mt-1 hidden text-sm text-slate-500 sm:block">
                      {initialProduct
                        ? "Los datos del producto se comparten entre todas las listas. El precio de venta de acá es el Precio general; el de otras listas se cambia en la columna Nuevo precio."
                        : conMedicamentos
                          ? "Completá los datos comerciales y farmacéuticos del catálogo."
                          : "Completá los datos del producto."}
                    </p>
                  </div>
                  {(conMedicamentos || isMedication) && (
                    <label className="flex shrink-0 cursor-pointer flex-col items-end gap-1 pt-0.5 sm:flex-row sm:items-center sm:gap-2 sm:pt-1.5">
                      <span className="text-[11px] font-medium text-slate-600 sm:text-xs">
                        {conMedicamentos
                          ? "Es medicamento"
                          : "Con PVP de la base"}
                      </span>
                      <input
                        type="checkbox"
                        role="switch"
                        aria-label={
                          conMedicamentos
                            ? "Es medicamento"
                            : "Con PVP de la base"
                        }
                        checked={isMedication}
                        disabled={productSaving || optionCreating}
                        className="peer sr-only"
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setMedicamentoAMano(true);
                          setMedicationMode(checked ? "medicine" : "other");
                          setIsMedication(checked);
                          if (!editingProduct && !saleUnitEdited.current)
                            setSaleUnit(checked ? unidadDeLaBase : "UNIT");
                          referenceRequest.current?.abort();
                          setReferenceLoading(false);
                          if (!checked) {
                            if (
                              fractionEnabled &&
                              fractionLinked &&
                              fractionReferenceMinor != null
                            )
                              setFractionBase(
                                String(Number(fractionReferenceMinor) / 100),
                              );
                            setSelectedReference(undefined);
                            scannedMedicine.current = null;
                            setPrescriptionRequired(false);
                            setReferenceResults([]);
                            setAlfaReferenceResults([]);
                            setReferenceSearchDone(false);
                            setSuggestedLaboratoryName("");
                          }
                        }}
                      />
                      <span
                        aria-hidden
                        style={{
                          backgroundColor: isMedication
                            ? "var(--color-marca-535)"
                            : "var(--color-slate-300)",
                        }}
                        className="relative h-6 w-11 shrink-0 rounded-full bg-slate-200 transition before:absolute before:left-1 before:top-1 before:size-4 before:rounded-full before:bg-blanco before:shadow-sm before:transition-transform peer-checked:bg-marca-535 peer-checked:before:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500 peer-focus-visible:ring-offset-2"
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => clearForm()}
                    aria-label="Cerrar"
                    disabled={productSaving || imageBusy || optionCreating}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-xl leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>
                <div
                  data-product-editor-body
                  className="relative min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-slate-50/30 px-4 py-5 sm:px-7 sm:py-6"
                >
                  {!isMedication && editingProduct?.externalReferenceSource && (
                    <p className="px-1 text-xs text-slate-500">
                      Al guardar se quitará la vinculación medicinal y se
                      conservará el precio actual.
                    </p>
                  )}
                  {/* Siempre arriba y visible: aparecer sólo con Es medicamento
                    movía el resto del formulario. */}
                  <ProductFormSection
                    key={`busqueda:${retailLinkSearchRevision}`}
                    title={
                      editingProduct?.externalReferenceName
                        ? "Cambiar vinculación"
                        : "Buscar producto"
                    }
                    defaultOpen={
                      !editingProduct || retailLinkSearchRevision > 0
                    }
                    status={
                      <ProductSyncStatus
                        showSource
                        product={editingProduct}
                        pendingName={selectedReference?.name}
                        pendingSource={selectedReference?.source}
                      />
                    }
                  >
                    {/* Los resultados se muestran como desplegable sobre el
                      formulario, sin empujar el resto de los campos. */}
                    <div
                      ref={referenceSearchBox}
                      className="relative"
                      onKeyDown={(event) => {
                        if (event.key === "Escape" && searchOpen) {
                          event.preventDefault();
                          event.stopPropagation();
                          setSearchOpen(false);
                        }
                      }}
                    >
                      {importedBarcode && (
                        <div
                          className="mt-3 rounded-lg border border-teal-200 bg-teal-50/60 px-3 py-2.5 text-xs leading-5 text-slate-700"
                          role="status"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="font-semibold text-teal-800">
                                Asociar envase importado
                              </span>
                              <span className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-800 ring-1 ring-teal-200">
                                {importedBarcode}
                              </span>
                              <span
                                aria-hidden="true"
                                className="text-teal-700"
                              >
                                →
                              </span>
                              {importLinkTarget ? (
                                <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-teal-200">
                                  <strong>{importLinkTarget.name}</strong>
                                  {importLinkTarget.presentation &&
                                    ` ${importLinkTarget.presentation}`}
                                  {primaryBarcodeOf(importLinkTarget) && (
                                    <span className="font-mono text-slate-500">
                                      {" "}
                                      · {primaryBarcodeOf(importLinkTarget)}
                                    </span>
                                  )}
                                </span>
                              ) : selectedReference ? (
                                <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-teal-200">
                                  <strong>{selectedReference.name}</strong>
                                  {selectedReference.presentation &&
                                    ` ${selectedReference.presentation}`}
                                  {barcode.trim() && (
                                    <span className="font-mono text-slate-500">
                                      {" "}
                                      · {barcode.trim()}
                                    </span>
                                  )}
                                </span>
                              ) : (
                                <span className="text-slate-500">
                                  buscá abajo el medicamento nacional por nombre
                                  o por código
                                </span>
                              )}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setImportedBarcode("");
                                setImportTarget(undefined);
                              }}
                              disabled={productSaving}
                              aria-label="Cancelar la asociación del envase importado"
                              className="grid size-6 shrink-0 place-items-center rounded text-teal-700 hover:bg-teal-100"
                            >
                              <X size={14} aria-hidden="true" />
                            </button>
                          </div>
                          {importLinkTarget ? (
                            <p className="mt-1 text-[11px] text-slate-500">
                              Ya está en tu catálogo: abajo ves sus datos. Al
                              apretar <strong>Guardar y asociar código</strong>{" "}
                              el envase importado queda como código equivalente
                              de “{importLinkTarget.name}”; no se crea otro
                              producto.
                            </p>
                          ) : (
                            selectedReference && (
                              <p className="mt-1 text-[11px] text-slate-500">
                                Al guardar se crea el producto con el código
                                nacional y este envase importado como código
                                equivalente.
                              </p>
                            )
                          )}
                        </div>
                      )}
                      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex">
                        <input
                          ref={productSearchInput}
                          value={referenceQuery}
                          onFocus={() => setSearchOpen(true)}
                          onChange={(event) => {
                            referenceRequest.current?.abort();
                            setReferenceLoading(false);
                            setAlfaReferenceResults([]);
                            setReferenceQuery(event.target.value);
                            setReferenceSearchDone(false);
                            setReferenceResults([]);
                            setReferenceError("");
                            setRetailLinkHint("");
                            const value = event.target.value;
                            setSearchOpen(true);
                            // Sólo números: es un código (se busca solo al
                            // completar un EAN-13/14; 8 o 12 dígitos, con Enter).
                            // Asociando un importado, un código busca el
                            // nacional (catálogo y padrón) sin reiniciar.
                            if (importedBarcode) {
                              scheduleReferenceSearch(referenceSource, value);
                              return;
                            }
                            if (/^\d+$/.test(value.trim())) {
                              cancelReferenceSearch();
                              if (value.trim().length >= 13)
                                startCodeSearch(value);
                              return;
                            }
                            setSearchCode("");
                            scheduleReferenceSearch(referenceSource, value);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              setSearchOpen(true);
                              if (
                                !importedBarcode &&
                                /^\d+$/.test(referenceQuery.trim())
                              )
                                startCodeSearch(referenceQuery);
                              else void searchReferences(referenceSource);
                            }
                          }}
                          inputMode="search"
                          autoComplete="off"
                          aria-label="Buscar producto por nombre o código de barras"
                          placeholder={
                            importedBarcode
                              ? t("Buscá el medicamento nacional por nombre…")
                              : referenceSource === "alfabeta"
                                ? t("Ej. Actron 400…")
                                : conMedicamentos
                                  ? "Nombre, laboratorio, droga o código de barras…"
                                  : conBase
                                    ? "Nombre, marca o código de barras…"
                                    : "Nombre o código de barras…"
                          }
                          className="col-span-2 h-10 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 !text-sm placeholder:text-slate-400"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setSearchOpen(true);
                            if (
                              !importedBarcode &&
                              /^\d+$/.test(referenceQuery.trim())
                            )
                              startCodeSearch(referenceQuery);
                            else void searchReferences(referenceSource);
                          }}
                          disabled={referenceLoading}
                          aria-busy={referenceLoading}
                          className="h-10 rounded-md border border-teal-600 bg-white px-4 text-sm font-semibold text-teal-800 hover:bg-teal-50"
                        >
                          {/* Fijo: busca solo al escribir, y con «Buscando…» el
                            campo cambiaba de ancho (SISTEMA-194). Lo avisa la
                            lista de abajo. */}
                          Buscar
                        </button>
                        {conBase && (
                          <ProductReferenceSource
                            value={referenceSource}
                            onChange={(source) => {
                              referenceRequest.current?.abort();
                              setReferenceSource(source);
                              setReferenceResults([]);
                              setAlfaReferenceResults([]);
                              setReferenceSearchDone(false);
                              setReferenceLoading(false);
                              setReferenceError("");
                              setRetailLinkHint("");
                              scheduleReferenceSearch(source, referenceQuery);
                            }}
                          />
                        )}
                      </div>
                      {openedFromScan && (
                        <p
                          className="mt-1 flex items-start gap-1 text-[11px] leading-4 text-teal-700"
                          role="status"
                        >
                          <Check
                            size={12}
                            className="mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                          {openedFromScan}
                        </p>
                      )}
                      <ExternalProductLookup
                        searchInput={productSearchInput}
                        medicationMode={conBase ? medicationMode : "other"}
                        onKindConfirmed={(value) => {
                          setMedicamentoAMano(true);
                          setMedicationMode(value ? "medicine" : "other");
                          setIsMedication(value);
                          if (!editingProduct && !saleUnitEdited.current)
                            setSaleUnit(value ? unidadDeLaBase : "UNIT");
                        }}
                        knownMedication={
                          externalGtin(searchCode)
                            ? productoPorCodigoEn(catalogoConocido, searchCode)
                                ?.isMedication
                            : undefined
                        }
                        onKindDetected={(value) => {
                          setIsMedication(value);
                          if (!saleUnitEdited.current)
                            setSaleUnit(value ? unidadDeLaBase : "UNIT");
                        }}
                        token={token}
                        organizationId={organizationId}
                        code={searchCode}
                        onImported={
                          searchedOwner ? undefined : startImportedLink
                        }
                        catalogOwner={searchedOwner?.name}
                        allowAutomatic={
                          medicineNameIsFree(name, initialNewProduct?.name) &&
                          !presentation &&
                          !selectedReference &&
                          !activeIngredient &&
                          !laboratoryId &&
                          !suggestedLaboratoryName &&
                          !fractionEnabled &&
                          !saleUnitEdited.current &&
                          Boolean(options)
                        }
                        onMedication={(reference) => {
                          scannedMedicine.current = reference;
                          externalFilled.current = null;
                          applyReference(reference, true);
                          void completarDesdeLaBase(reference);
                        }}
                        onRetailMedicine={applyRetailMedicine}
                        onCode={startCodeSearch}
                        disabled={productSaving || imageBusy || optionCreating}
                        onApply={async (candidate) => {
                          if (
                            optionCreateLock.current ||
                            productSaveLock.current
                          )
                            return false;
                          optionCreateLock.current = true;
                          setOptionCreating(true);
                          try {
                            const classification = !categoryId
                              ? await resolveExternalCategory(
                                  token,
                                  organizationId,
                                  candidate,
                                )
                              : null;
                            if (classification?.categoryId)
                              setOptions(
                                await getCatalogOptions(token, organizationId),
                              );
                            if (!brand && candidate.brand)
                              externalBrand.current = candidate.brand;
                            // Sin medicamentos, la marca ocupa el lugar del laboratorio.
                            if (
                              !conMedicamentos &&
                              !editingProduct &&
                              !laboratoryId &&
                              candidate.brand
                            )
                              setSuggestedLaboratoryName(candidate.brand);
                            setBrand(
                              (current) => current || candidate.brand || "",
                            );
                            const fields = externalProductFields(
                              candidate,
                              options?.categories ?? [],
                              { includeImage: !fotosDelProducto },
                            );
                            fields.categoryId =
                              classification?.categoryId ?? "";
                            const unit = externalSaleUnit(candidate);
                            if (
                              unit &&
                              !saleUnitEdited.current &&
                              !fractionEnabled &&
                              !selectedReference
                            ) {
                              suggestedSaleUnit.current = unit;
                              setSaleUnit(unit);
                            }
                            externalFilled.current = {
                              name: name
                                ? (externalFilled.current?.name ?? "")
                                : fields.name,
                              presentation: presentation
                                ? (externalFilled.current?.presentation ?? "")
                                : fields.presentation,
                              categoryId: categoryId
                                ? (externalFilled.current?.categoryId ?? "")
                                : fields.categoryId,
                              description: description
                                ? (externalFilled.current?.description ?? "")
                                : fields.description,
                            };
                            setName((value) => value || fields.name);
                            setPresentation(
                              (value) => value || fields.presentation,
                            );
                            setCategoryId(
                              (value) => value || fields.categoryId,
                            );
                            setDescription(
                              (value) => value || fields.description,
                            );
                            if (
                              !fotosDelProducto &&
                              candidate.image?.data_url
                            ) {
                              externalImage.current = candidate.image.data_url;
                              setFotosDelProducto({
                                lista: [{ dataUrl: candidate.image.data_url }],
                                todas: true,
                              });
                            }
                            return true;
                          } finally {
                            optionCreateLock.current = false;
                            setOptionCreating(false);
                          }
                        }}
                      />
                      {searchOpen &&
                      (referenceSearchDone || importCatalogMatches.length) ? (
                        <div className="absolute inset-x-0 top-full z-30 mt-0.5 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                          {importCatalogMatches.length > 0 && (
                            <div className="mb-2">
                              <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                {importedBarcode
                                  ? "En tu catálogo · se asocia al guardar"
                                  : "En tu catálogo · abrir para modificar"}
                              </p>
                              <div className="space-y-1">
                                {importCatalogMatches.map((product) => (
                                  <button
                                    key={product.id}
                                    type="button"
                                    disabled={productSaving}
                                    onClick={() => {
                                      setSearchOpen(false);
                                      if (importedBarcode)
                                        openImportTarget(product);
                                      else openCatalogProduct(product);
                                    }}
                                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50/40 px-3 py-2 text-left hover:border-teal-400 hover:bg-teal-50"
                                  >
                                    <span className="min-w-0">
                                      <span className="block truncate text-sm font-semibold text-slate-800">
                                        {product.name}
                                      </span>
                                      <span className="block truncate text-xs text-slate-500">
                                        {[
                                          product.presentation,
                                          primaryBarcodeOf(product),
                                        ]
                                          .filter(Boolean)
                                          .join(" · ")}
                                      </span>
                                    </span>
                                    <span className="shrink-0 text-xs font-semibold text-teal-800">
                                      {importedBarcode ? "Elegir" : "Abrir"}
                                    </span>
                                  </button>
                                ))}
                              </div>
                              {referenceSearchDone && (
                                <p className="mt-2 px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                  Fuente externa · completa un producto nuevo
                                </p>
                              )}
                            </div>
                          )}
                          {!referenceSearchDone ? null : referenceQuery.trim()
                              .length < 2 ? (
                            <p className="rounded-lg bg-white px-3 py-2 text-xs text-slate-600">
                              Ingresá al menos dos caracteres para buscar.
                            </p>
                          ) : referenceError ? (
                            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">
                              {referenceError}
                            </p>
                          ) : referenceLoading ? (
                            <p className="aparece-si-tarda rounded-lg bg-white px-3 py-2 text-xs text-slate-600">
                              Consultando referencias de medicamentos...
                            </p>
                          ) : alfaReferenceResults.length ? (
                            <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                              {alfaReferenceResults.map((item) => (
                                <div
                                  key={item.id}
                                  className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                                >
                                  <AlfaBetaMedicineCard
                                    compact
                                    item={item}
                                    token={token}
                                    organizationId={organizationId}
                                    onSelect={pickReference}
                                  />
                                </div>
                              ))}
                            </div>
                          ) : referenceResults.length ? (
                            <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                              {referenceResults.map((reference) => (
                                <div
                                  key={`${reference.source}-${reference.name}-${reference.presentation}-${reference.laboratory}-${reference.barcode}`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => pickReference(reference)}
                                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left hover:border-teal-300 hover:bg-teal-50/40"
                                  >
                                    <span className="min-w-0">
                                      <span className="block truncate text-sm font-semibold text-slate-800">
                                        {reference.name}
                                      </span>
                                      <span className="block truncate text-xs text-slate-500">
                                        {[
                                          reference.presentation,
                                          reference.laboratory,
                                          reference.activeIngredient,
                                        ]
                                          .filter(Boolean)
                                          .join(" · ") ||
                                          "Sin detalle adicional"}
                                      </span>
                                    </span>
                                    <span className="shrink-0 text-right text-xs text-teal-800">
                                      <span className="block font-semibold">
                                        {reference.priceMinor !== null
                                          ? money(reference.priceMinor)
                                          : "Sin precio"}
                                      </span>
                                      <span className="block text-[10px] text-slate-500">
                                        {detalleDeFeb(reference) ??
                                          (reference.source === "official"
                                            ? "Padrón oficial"
                                            : medicineSources[
                                                reference.source
                                              ])}
                                      </span>
                                      <span className="hidden text-[10px] text-slate-500">
                                        Catálogo interno
                                      </span>
                                    </span>
                                  </button>
                                  <MedicineReferenceNote
                                    reference={reference}
                                  />
                                </div>
                              ))}
                            </div>
                          ) : (
                            <>
                              <p className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs leading-5 text-slate-600">
                                No encontramos coincidencias en la fuente
                                consultada.
                              </p>
                            </>
                          )}
                        </div>
                      ) : null}
                    </div>
                    {retailLinkHint && !importedBarcode && (
                      <p
                        className="mt-2 text-xs leading-5 text-slate-600"
                        role="status"
                      >
                        {retailLinkHint}
                      </p>
                    )}
                  </ProductFormSection>
                  <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                        <Package
                          size={17}
                          className="text-teal-700"
                          aria-hidden
                        />
                        Datos del producto
                      </h3>
                      {puedeTenerTalles && (
                        <InterruptorDeModelo
                          etiqueta="Tiene talles o colores"
                          checked={tieneTalles}
                          disabled={productSaving || optionCreating}
                          onChange={(prendido) => {
                            setTieneTalles(prendido);
                            // No van con talles y se revisan al guardar. Lo
                            // demás queda escrito, por si lo vuelve a apagar.
                            if (!prendido) return;
                            const costoMinor = importeACentavos(manualCost);
                            const precioMinor = importeACentavos(price);
                            setTallesNuevos((antes) => ({
                              ...antes,
                              comun: {
                                costo:
                                  antes.comun.costo ||
                                  (costoMinor
                                    ? aTextoDeImporte(costoMinor)
                                    : ""),
                                precio:
                                  antes.comun.precio ||
                                  (precioMinor
                                    ? aTextoDeImporte(precioMinor)
                                    : ""),
                              },
                            }));
                            setFractionEnabled(false);
                            setSplitEnabled(false);
                          }}
                        />
                      )}
                    </div>
                    {editingProduct?.modeloId && (
                      <AvisoDeModelo
                        modelo={editingProduct.modelo?.nombre ?? "un modelo"}
                        onVer={() => setModeloAbierto(editingProduct.modeloId!)}
                      />
                    )}
                    <ProductFormImage
                      token={token}
                      organizationId={organizationId}
                      productId={editingProduct?.id}
                      version={editingProduct?.image?.updatedAt}
                      name={name || "Nuevo producto"}
                      value={fotosDelProducto}
                      onChange={(value) => {
                        externalImage.current = null;
                        setFotosDelProducto(value);
                      }}
                      onBusy={setImageBusy}
                      disabled={productSaving || imageBusy || optionCreating}
                    />
                    <div className="mt-1 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                      <Input
                        label="Nombre del producto *"
                        disabled={Boolean(editingProduct?.modeloId)}
                        value={name}
                        onChange={setName}
                        placeholder={
                          conTalles
                            ? "Ej. Body manga larga"
                            : t("Ej. Actron 600")
                        }
                        labelClassName={`mt-3 text-xs font-semibold text-slate-600 ${conTalles ? "sm:col-span-2" : ""}`}
                        className="h-10 rounded-md border-slate-300 !text-sm placeholder:text-slate-400"
                      />
                      {/* Código guardado del producto: se corrige a mano y nunca
                        busca ni cambia de producto (eso lo hace el buscador). */}
                      {!conTalles && (
                        <Input
                          label="Código de barras"
                          value={barcode}
                          onChange={(value) => {
                            clearMismatchedReference(value);
                            setBarcode(value);
                          }}
                          placeholder="Ej. 7791234567890"
                          required={false}
                          labelClassName="mt-3 text-xs font-semibold text-slate-600"
                          className="h-10 rounded-md border-slate-300 !text-sm placeholder:text-slate-400"
                        />
                      )}
                      {referenceBarcodeWarning && (
                        <p
                          className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900"
                          role="alert"
                        >
                          {referenceBarcodeWarning}
                        </p>
                      )}
                      {editingProduct ? (
                        <ProductEquivalentBarcodes
                          key={editingProduct.id}
                          token={token}
                          organizationId={organizationId}
                          branchId={branchId}
                          productId={editingProduct.id}
                          initialCodes={equivalentBarcodes(editingProduct)}
                          primaryCode={barcode}
                          disabled={productSaving}
                          onChanged={done}
                          pendingCodes={
                            importedBarcode &&
                            importTarget?.id === editingProduct.id
                              ? [importedBarcode]
                              : []
                          }
                          onRemovePending={() => {
                            setImportedBarcode("");
                            setImportTarget(undefined);
                          }}
                        />
                      ) : (
                        !importedBarcode &&
                        !conTalles && (
                          <ProductEquivalentBarcodes
                            key={`nuevo-${newFormRevision}`}
                            token={token}
                            organizationId={organizationId}
                            initialCodes={pendingEquivalents}
                            primaryCode={barcode}
                            disabled={productSaving}
                            onPendingChange={setPendingEquivalents}
                          />
                        )
                      )}
                    </div>
                    <div
                      className={`mt-1 grid gap-x-6 gap-y-2 ${isMedication ? "sm:grid-cols-[minmax(0,1fr)_6rem_minmax(0,1fr)]" : conMedicamentos ? "sm:grid-cols-[minmax(0,1fr)_10rem]" : "sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_10rem]"}`}
                    >
                      <CatalogOptionSelect
                        label="Categoría"
                        emptyLabel="Sin categoría"
                        value={categoryId}
                        options={options?.categories ?? []}
                        disabled={!options || productSaving || optionCreating}
                        onChange={setCategoryId}
                        allowParent
                        onCreate={(name, parentId) =>
                          createProductOption("categories", name, parentId)
                        }
                      />
                      {!isMedication &&
                        externalFilled.current &&
                        !categoryId && (
                          <p
                            className="order-last text-xs text-amber-700 sm:col-span-full"
                            role="status"
                          >
                            Elegí una categoría: la ficha encontrada no tiene
                            una coincidencia clara con tus categorías actuales.
                          </p>
                        )}
                      {isMedication && (
                        <ProductGenericSwitch
                          checked={isGeneric}
                          disabled={productSaving || optionCreating}
                          onChange={setIsGeneric}
                        />
                      )}
                      {(isMedication || !conMedicamentos) && (
                        <CatalogOptionSelect
                          label={t("Laboratorio")}
                          emptyLabel={
                            suggestedLaboratoryName || t("Sin laboratorio")
                          }
                          value={laboratoryId}
                          options={options?.laboratories ?? []}
                          disabled={!options || productSaving || optionCreating}
                          onChange={(id) => {
                            setLaboratoryId(id);
                            setSuggestedLaboratoryName("");
                          }}
                          onCreate={(name) =>
                            createProductOption("laboratories", name)
                          }
                        />
                      )}
                      {!isMedication && !conTalles && (
                        <ProductSinLoteSwitches
                          sinLote={sinLote}
                          sinVencimiento={sinVencimiento}
                          disabled={productSaving || optionCreating}
                          onSinLote={setSinLote}
                          onSinVencimiento={setSinVencimiento}
                        />
                      )}
                    </div>
                  </section>
                  {!conTalles && (
                    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                      <h3 className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                        <CreditCard
                          size={17}
                          className="text-teal-700"
                          aria-hidden
                        />
                        Precio y venta
                      </h3>
                      {(() => {
                        const fractionProps = {
                          enabled: fractionEnabled,
                          linked: fractionLinked,
                          base: fractionLinked
                            ? fractionReferenceMinor === null
                              ? ""
                              : String(Number(fractionReferenceMinor) / 100)
                            : fractionBase,
                          divisor: fractionDivisor,
                          markup: fractionMarkup,
                          result: fractionResult,
                          disabled: !!initialProduct,
                          onEnabled: (enabled: boolean) => {
                            const draft = toggleFractionalPrice({
                              enabled,
                              linked: fractionLinked,
                              box: saleUnit === "BOX",
                              referenceMinor: fractionReferenceMinor,
                              price,
                              base: fractionBase,
                            });
                            setFractionBase(draft.base);
                            setPrice(draft.price);
                            setFractionEnabled(enabled);
                          },
                          onBase: setFractionBase,
                          onDivisor: setFractionDivisor,
                          onMarkup: setFractionMarkup,
                        };
                        const splitProps = {
                          enabled: splitEnabled,
                          product: {
                            id: editingProduct?.id ?? "",
                            name,
                            presentation,
                            laboratory: laboratoryId
                              ? { id: laboratoryId, name: "" }
                              : null,
                            active: true,
                          },
                          products: catalogoConocido,
                          ...(conocidos.enLinea
                            ? { onBuscar: buscarConocidos }
                            : {}),
                          targetId: splitTargetId,
                          factor: splitFactor,
                          disabled: !!initialProduct,
                          onEnabled: setSplitEnabled,
                          onTarget: setSplitTargetId,
                          onFactor: setSplitFactor,
                        };
                        // Las dos opciones lado a lado; sus campos, debajo.
                        return (
                          <div className="mt-3 space-y-3">
                            <div className="grid gap-3 sm:grid-cols-2">
                              <FractionalPriceToggle {...fractionProps} />
                              <SplitLinkToggle {...splitProps} />
                            </div>
                            <FractionalPriceOptions {...fractionProps} />
                            <SplitLinkOptions {...splitProps} />
                          </div>
                        );
                      })()}
                      <div className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                        {conPvpALaVista ? (
                          <PrecioConPvp
                            pvpMinor={BigInt(referencePriceMinor!)}
                            precio={price}
                            onPrecio={cambiarPrecio}
                            fijo={priceManual}
                            onFijo={setPriceManual}
                            sinActualizacion={priceFrozen}
                          />
                        ) : (
                          <Input
                            label="Precio de venta"
                            prefix="$"
                            disabled={fractionEnabled}
                            type="number"
                            value={
                              fractionEnabled
                                ? fractionResult === null
                                  ? ""
                                  : (Number(fractionResult) / 100).toFixed(2)
                                : price
                            }
                            onChange={cambiarPrecio}
                            placeholder="Ej. 9900"
                            labelClassName="mt-0 text-xs font-semibold text-slate-600"
                            className="h-10 rounded-md border-slate-300 !text-sm placeholder:text-slate-400"
                          />
                        )}
                        {canSeeCosts && (
                          <ProductoCosto
                            precioMinor={
                              fractionEnabled
                                ? fractionResult === null
                                  ? null
                                  : BigInt(fractionResult)
                                : importeACentavos(price)
                            }
                            costo={manualCost}
                            onCosto={cambiarCosto}
                            vigente={costoDeHoy}
                            costoUltimaCompra={suCompra?.unitCostMinor ?? null}
                            onPrecio={cambiarPrecio}
                            margenEditable={!fractionEnabled}
                          />
                        )}
                        <div className="mt-0 block text-xs font-semibold text-slate-600">
                          <span className="mb-1 block">Se vende por</span>
                          <ProductFilterSelect
                            label="Se vende por"
                            value={saleUnit}
                            compact
                            icon={<Package size={16} />}
                            options={
                              isMedication
                                ? [
                                    { value: "BOX", label: "Caja" },
                                    { value: "BLISTER", label: "Blíster" },
                                    { value: "UNIT", label: "Unidad" },
                                  ]
                                : [
                                    {
                                      value: "UNIT",
                                      label: "Unidad / envase completo",
                                    },
                                    {
                                      value: "BOX",
                                      label: "Caja / pack completo",
                                    },
                                    ...(saleUnit === "BLISTER"
                                      ? [
                                          {
                                            value: "BLISTER",
                                            label: "Blíster (unidad guardada)",
                                          },
                                        ]
                                      : []),
                                  ]
                            }
                            onChange={(value) => {
                              saleUnitEdited.current = true;
                              setSaleUnit(value as SaleUnit);
                            }}
                          />
                          <span className="mt-1 block text-[11px] font-normal text-slate-500">
                            {saleUnit === "UNIT"
                              ? "Un artículo o envase completo: frasco, pote, pomo…"
                              : "Cómo se descuenta del stock al vender."}
                          </span>
                        </div>
                        <ProductoIva iva={ivaElegido} onIva={setVatRate} />
                        {isMedication && (
                          <label className="mt-0 block text-xs font-semibold text-slate-600">
                            Requiere receta
                            <span className="mt-1 flex h-10 items-center justify-between rounded-md border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-700 transition hover:border-marca-686">
                              {prescriptionRequired
                                ? "Sí, requiere receta"
                                : "No requiere receta"}
                              <input
                                type="checkbox"
                                checked={prescriptionRequired}
                                onChange={(event) =>
                                  setPrescriptionRequired(event.target.checked)
                                }
                                className="peer sr-only"
                              />
                              <span
                                aria-hidden="true"
                                className="relative h-6 w-11 rounded-full bg-slate-200 transition before:absolute before:left-1 before:top-1 before:h-4 before:w-4 before:rounded-full before:bg-blanco before:shadow-sm before:transition-transform peer-checked:bg-marca-550 peer-checked:before:translate-x-5"
                              />
                            </span>
                          </label>
                        )}
                        <div className="hidden rounded-md border border-marca-908 bg-marca-971 p-3 text-xs leading-5 text-slate-600">
                          Se crea activo. Podés desactivarlo después sin perder
                          historial.
                        </div>
                      </div>
                    </section>
                  )}
                  {conTalles && (
                    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                      <h3 className="mb-4 flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                        <Shirt
                          size={17}
                          className="text-teal-700"
                          aria-hidden
                        />
                        Talles y colores
                      </h3>
                      <TallesYColores
                        valor={tallesNuevos}
                        onChange={setTallesNuevos}
                        pedirCodigos={(cantidad, signal) =>
                          pedirCodigosInternos(
                            token,
                            organizationId,
                            cantidad,
                            signal,
                          )
                        }
                        onCodigos={(codigos) =>
                          setTallesNuevos((antes) =>
                            conPropuestas(antes, codigos),
                          )
                        }
                        iva={ivaElegido}
                        onIva={setVatRate}
                        conCosto={canSeeCosts}
                        fotosComunes={fotosDelProducto?.lista}
                        sucursal={branchName}
                        costo={
                          !canSeeCosts && (
                            <MoneyInput
                              label="Costo de cada unidad"
                              labelClassName="mt-3 block w-56 text-sm text-slate-600"
                              value={costoDeTalles}
                              onChange={setCostoDeTalles}
                            />
                          )
                        }
                      />
                    </section>
                  )}
                  {conStockInicial && !conTalles && (
                    <ProductStockInicial
                      key={`stock:${editingProduct?.id ?? newFormRevision}`}
                      {...(editingProduct
                        ? {
                            titulo: "Cargar stock",
                            ayuda: `Sin stock en ${branchName}`,
                          }
                        : {})}
                      token={token}
                      organizationId={organizationId}
                      branchId={branchId}
                      puedeCrearProveedor={puedeCrearProveedor}
                      sucursal={branchName}
                      valor={stockInicial}
                      onChange={setStockInicial}
                      reglas={reglasDelNuevo}
                      pideCosto={pideCostoDelStock}
                      costo={
                        importeACentavos(manualCost) === null
                          ? null
                          : money(String(importeACentavos(manualCost)))
                      }
                    />
                  )}
                  <DescripcionDelProducto
                    valor={descripcionCatalogo}
                    onCambiar={setDescripcionCatalogo}
                  />
                  <div className={conTalles ? "hidden" : "space-y-4"}>
                    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                      <h3 className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                        <HeartPulse
                          size={17}
                          className="text-teal-700"
                          aria-hidden
                        />
                        {isMedication
                          ? "Detalles farmacéuticos"
                          : "Presentación del producto"}
                      </h3>
                      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                        {isMedication && (
                          <>
                            <Input
                              label="Principio activo"
                              value={activeIngredient}
                              onChange={setActiveIngredient}
                              placeholder="Ej. Ibuprofeno"
                              required={false}
                              labelClassName="mt-3 text-xs font-semibold text-slate-600"
                              className="h-10 rounded-md border-slate-300 !text-sm placeholder:text-slate-400"
                            />
                            <Input
                              label="Forma farmacéutica"
                              value={pharmaceuticalForm}
                              onChange={setPharmaceuticalForm}
                              placeholder="Ej. Comprimidos"
                              required={false}
                              labelClassName="mt-3 text-xs font-semibold text-slate-600"
                              className="h-10 rounded-md border-slate-300 !text-sm placeholder:text-slate-400"
                            />
                            <Input
                              label="Concentración"
                              value={concentration}
                              onChange={setConcentration}
                              placeholder="Ej. 600 mg"
                              required={false}
                              labelClassName="mt-3 text-xs font-semibold text-slate-600"
                              className="h-10 rounded-md border-slate-300 !text-sm placeholder:text-slate-400"
                            />
                          </>
                        )}
                        <Input
                          label="Presentación"
                          value={presentation}
                          onChange={setPresentation}
                          placeholder={
                            conMedicamentos
                              ? "Ej. Caja x 20 comprimidos · Frasco 250 ml"
                              : "Ej. Paquete x 30 · Frasco 250 ml"
                          }
                          required={false}
                          labelClassName="mt-3 text-xs font-semibold text-slate-600"
                          className="h-10 rounded-md border-slate-300 !text-sm placeholder:text-slate-400"
                        />
                      </div>
                    </section>
                    {isMedication && (
                      <FichaMedicamento
                        token={token}
                        organizationId={organizationId}
                        productoId={editingProduct?.id}
                        nombre={name}
                        principioActivo={activeIngredient}
                        presentacion={presentation}
                        concentracion={concentration}
                        forma={pharmaceuticalForm}
                        laboratorio={
                          options?.laboratories.find(
                            (item) => item.id === laboratoryId,
                          )?.name ?? suggestedLaboratoryName
                        }
                        codigos={[
                          barcode,
                          ...(editingProduct?.barcodes.map(
                            (item) => item.code,
                          ) ?? []),
                        ]}
                        nota={description}
                        onNota={setDescription}
                      />
                    )}
                    {isMedication && editingProduct && (
                      <EquivalentesSeccion
                        token={token}
                        organizationId={organizationId}
                        branchId={branchId}
                        consulta={consultaEquivalentes(editingProduct)}
                      />
                    )}
                    {/* Observaciones (SISTEMA-103): se guardan en la base (marca,
                      categoría y fuente de la referencia) pero no se muestran
                      en el editor; el formulario las conserva sin cambios. */}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-100 bg-white px-5 py-4 sm:px-7">
                  <button
                    type="button"
                    onClick={() => clearForm()}
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-medium text-teal-700 hover:bg-teal-50 disabled:opacity-50"
                    disabled={productSaving || imageBusy || optionCreating}
                  >
                    Cancelar
                  </button>
                  <button
                    disabled={imageBusy || productSaving || optionCreating}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    <Save size={16} aria-hidden />
                    {editingProduct && importLinkTarget
                      ? "Guardar y asociar código"
                      : editingProduct
                        ? textoDeGuardar(
                            conStockInicial ? stockInicial.cantidad : "",
                            "Guardar cambios",
                          )
                        : textoDeGuardar(
                            conTalles
                              ? String(
                                  unidadesDe(
                                    combinacionesNuevas(tallesNuevos),
                                    tallesNuevos,
                                  ) || "",
                                )
                              : conStockInicial
                                ? stockInicial.cantidad
                                : "",
                          )}
                  </button>
                </div>
              </form>
            </dialog>
          </TaparDetalle.Provider>
        ) : null}
      </div>
    );
  }
  return (
    <div className="workspace-split mt-8 grid gap-6">
      {lifecycle && (
        <BranchProductDialog
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          branchName={branchName}
          product={lifecycle.product}
          status={lifecycle.status}
          stock={
            totalesDeLasFilas.physical.get(lifecycle.product.id) ??
            stockForProduct(lifecycle.product.id)
          }
          onClose={() => setLifecycle(undefined)}
          onSaved={done}
        />
      )}
      <div className="border bg-white">
        {products.map((item) => (
          <div
            key={item.id}
            className="flex justify-between border-b px-5 py-4"
          >
            <span>{item.name}</span>
            <button
              type="button"
              onClick={() => edit(item)}
              className="ml-auto text-sm text-teal-700"
            >
              Editar
            </button>
            <button
              type="button"
              onClick={() => void remove(item)}
              className="ml-4 text-sm text-red-700"
            >
              Eliminar
            </button>
            <button
              type="button"
              onClick={() => void toggleProductActive(item)}
              className="ml-4 mr-4 text-sm text-slate-600"
            >
              {item.active ? "Archivar" : "Restaurar"}
            </button>
            <span>
              {item.category?.name ?? "Sin categoría"} ·{" "}
              {money(item.prices[0]?.amountMinor ?? 0)}
            </span>
          </div>
        ))}
      </div>
      <form
        onSubmit={(event) => void save(event)}
        className="inventory-side-form border bg-white p-5"
      >
        <h2 className="font-semibold">
          {editingProduct ? "Editar producto" : "Nuevo producto"}
        </h2>
        <Input label="Nombre" value={name} onChange={setName} />
        <Input
          label="Código de barras"
          value={barcode}
          onChange={setBarcode}
          required={false}
        />
        <CatalogOptionSelect
          label="Categoría"
          emptyLabel="Sin categoría"
          value={categoryId}
          options={options?.categories ?? []}
          disabled={!options || productSaving || optionCreating}
          onChange={setCategoryId}
          allowParent
          onCreate={(name, parentId) =>
            createProductOption("categories", name, parentId)
          }
        />
        <CatalogOptionSelect
          label={t("Laboratorio")}
          emptyLabel={suggestedLaboratoryName || t("Sin laboratorio")}
          value={laboratoryId}
          options={options?.laboratories ?? []}
          disabled={!options || productSaving || optionCreating}
          onChange={(id) => {
            setLaboratoryId(id);
            setSuggestedLaboratoryName("");
          }}
          onCreate={(name) => createProductOption("laboratories", name)}
        />
        <Input
          label="Principio activo"
          value={activeIngredient}
          onChange={setActiveIngredient}
          required={false}
        />
        <Input
          label="Forma farmacéutica"
          value={pharmaceuticalForm}
          onChange={setPharmaceuticalForm}
          required={false}
        />
        <Input
          label="Concentración"
          value={concentration}
          onChange={setConcentration}
          required={false}
        />
        <Input
          label="Presentación"
          value={presentation}
          onChange={setPresentation}
          required={false}
        />
        <Input
          label="Precio de venta"
          prefix="$"
          type="number"
          value={price}
          onChange={cambiarPrecio}
        />
        <button className="mt-5 w-full bg-teal-700 py-2 text-sm text-white">
          {editingProduct ? "Guardar cambios" : "Guardar"}
        </button>
        {editingProduct ? (
          <button
            type="button"
            onClick={() => clearForm()}
            className="mt-2 w-full border py-2 text-sm"
          >
            Cancelar edición
          </button>
        ) : null}
      </form>
    </div>
  );
}
