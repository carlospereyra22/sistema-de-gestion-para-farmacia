import { useRecordado } from "./lib/recordado";
import { lotesDelProducto, productoPorId } from "./lib/indice-productos";
import { SelectorVencimiento } from "./selector-vencimiento";
import {
  useBusquedaDeVenta,
  useProductosPaginados,
} from "./lib/use-productos-paginados";
import {
  buscarProductos,
  costosDeProductos,
  metricasDeProductos,
  productoPorCodigo,
  stockDeProductos,
  type FiltrosDeProductos,
} from "./lib/productos-api";
import { ImprimirDeProductos } from "./imprimir-de-productos";
import {
  etiquetasDeLaPc,
  etiquetasDelServidor,
} from "./lib/etiquetas-internas";
import {
  Contexto,
  type MemoriaDePantallas,
  useNuevaMemoria,
  useMemoriaDePantallas,
} from "./lib/memoria-de-pantallas";
import type { ReactNode } from "react";
import {
  MinimosDeStockContext,
  type MinimoDe,
  useMinimoDe,
} from "./lib/stock-minimos";
import { useMinimosDeStock, useMinimosGuardados } from "./use-minimos-de-stock";
import { StockMinimosDialog } from "./stock-minimos-config";
import {
  cargarDeLaPc,
  cargarDelServidor,
  contarDelServidor,
  type FiltroDeImpresion,
  type FuenteDeImpresion,
  renglonDeProducto,
} from "./lib/productos-para-imprimir";
import { prepararMostrador, stockDeVenta } from "./lib/primera-venta";
import { useCatalogoDeVenta } from "./lib/use-catalogo-de-venta";
import {
  mismosPrecios,
  productosDeVenta,
  productosDeVentaLocal,
  type PreciosDeVenta,
} from "./lib/productos-de-venta";
import { consultarInicio } from "./lib/lectura-de-inicio";
import { pedirPaginaProductos } from "./lib/pagina-productos";
import { ImageCacheContext } from "./lib/image-cache-context";
import { prepararFotosDePagina } from "./lib/fotos-de-productos";
import { AvanceCopia } from "./avance-copia";
import { crearAvance } from "./lib/avance-copia";
import { sesionDeCopias } from "./lib/sesion-de-copias";
import {
  claveDePagina,
  demoraInventario,
  eleccionDeInventario,
  recordarInventario,
  pedirPaginaInventario,
  type InicioInventario,
} from "./lib/pagina-inventario";
import { entradaDeVenta } from "./lib/entrada-de-venta";
import { useCatalogoDeTrabajo } from "./lib/use-catalogo-de-trabajo";
import { useProductosConocidos } from "./lib/use-productos-conocidos";
import { splitBaseName } from "./lib/split-link";
import {
  almacenDeFicha,
  baseDeFicha,
  fuenteDeFicha,
  sincronizarFicha,
} from "./lib/ficha-local";
import { resolveExternalCategory } from "./lib/api";
import { filasRecordadas, recordarFilas } from "./lib/filas-de-espera";
import { PurchasesWorkspace } from "./purchases-workspace";
import { consultarOfertas } from "./lib/listado-ofertas";
import { precargarCompras } from "./lib/precarga-compras";
import { precargarCuentas } from "./lib/precarga-cuentas";
import { precargarModulos } from "./lib/precargar-modulos";
import { precargarCaja } from "./lib/precarga-caja";
import { precargarVentas } from "./lib/precarga-ventas";
import { precargarCuentasPorPagar } from "./supplier-payables/api";
import { enviarExhibidoresPendientes } from "./lib/base-medicamentos-local";
import { SupplierPayablesWorkspace } from "./supplier-payables/workspace";
import { ContabilidadWorkspace } from "./finanzas/contabilidad";
import { AvisoFiscal } from "./finanzas/aviso-fiscal";
import { MenuFinanzas } from "./finanzas/menu-finanzas";
import { MenuAcciones } from "./finanzas/piezas";
import { TesoreriaWorkspace } from "./finanzas/tesoreria";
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
import { SuppliersWorkspace } from "./suppliers-workspace";
import { CustomersWorkspace } from "./customers-workspace";
import { InventoryPendingPurchase } from "./inventory-pending-purchase";
import {
  Fragment,
  useContext,
  useCallback,
  useEffect,
  useId,
  useDeferredValue,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { DirectTicketPrint } from "./direct-ticket-print";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { TransferList } from "./transfer-list";
import { TransferStockSummary } from "./transfer-stock-summary";
import { PendingSaleConfirmDialog } from "./pending-sale-confirm-dialog";
import {
  findTransferProductsByBarcode,
  prepararTransferenciaLocal,
  singleAvailableTransferLotId,
} from "./lib/transfer-product-lookup";
import { NavigationRail } from "./navigation-rail";
import { useMensajesSinLeer } from "./use-mensajes-sin-leer";
import { SidebarToggle } from "./sidebar-toggle";
import { RolesPanel } from "./roles-panel";
import { UsersPanel } from "./users-panel";
import { useWorkspaceSidebar } from "./use-workspace-sidebar";
import { ProductInternalBarcode } from "./product-internal-barcode";
import { canDismissProductBackdrop } from "./lib/product-backdrop";
import { SaleQuantityInput } from "./sale-quantity-input";
import { SaleCatalogTable } from "./sale-catalog-table";
import { motivoSinProductos } from "./lib/motivo-sin-productos";
import { SaleProductDetail } from "./sale-product-detail";
import { SaleStockSwitch } from "./sale-stock-switch";
import { ProductGenericSwitch } from "./product-generic-switch";
import { fichaDeProducto } from "./lib/ficha-producto";
import {
  filterSaleCatalog,
  filtrarVentaPorTandas,
  nextSaleCatalogSelection,
  saleCatalogRowId,
  saleProductDetail,
  saleCategoryOptions,
} from "./lib/sale-catalog";
import { ResumeSaleDialog } from "./resume-sale-dialog";
import { PriceListsWorkspace } from "./price-lists-workspace";
import { OfertasWorkspace, type ProductoParaOferta } from "./ofertas-workspace";
import { Espera } from "./espera";
import { CatalogoOnlineWorkspace } from "./catalogo-online-workspace";
import { PreventaWorkspace } from "./preventa-workspace";
import { PedidosModulo } from "./pedidos-modulo";
import type { PestanaPedidos } from "./lib/pedidos";
import type { PedidoPreventa } from "./lib/preventa-api";
import { FichaMedicamento } from "./ficha-medicamento";
import { ProspectoPastilla } from "./prospecto-venta";
import {
  EquivalentesPastilla,
  EquivalentesSeccion,
} from "./equivalentes-medicamento";
import { consultaEquivalentes } from "./lib/equivalentes";
import { getOfertasVigentes } from "./lib/ofertas-api";
import {
  detalleOfertaVenta,
  partesSugerencia,
  ofertasDelCarrito,
  ofertasDelProducto,
  ofertasParaEnviar,
  productosDeAplicacion,
} from "./lib/ofertas-carrito";
import { SaleCartOffers, type SugerenciaCarrito } from "./sale-cart-offers";
import { SaleOffersControl } from "./sale-offers-control";
import {
  etiquetaOferta,
  textoMedios,
  type OfertaMotor,
} from "./lib/ofertas-motor";
import {
  pagosDelCobro,
  saldoConMedio,
  type PagoCobro,
} from "./lib/ofertas-cobro";
import { sortSaleLines } from "./lib/sort-sale-lines";
import {
  FractionalPriceOptions,
  FractionalPriceToggle,
} from "./fractional-price-fields";
import { SplitLinkOptions, SplitLinkToggle } from "./split-link-fields";
import {
  AbrirCajaPastilla,
  AbrirEnNuevaDialog,
  PresentacionPastilla,
  ProductSplitDialog,
  VenderSueltoMenu,
  type OpcionSuelto,
} from "./split-boxes-dialog";
import {
  seAbreEnUnidades,
  splitTarget,
  splitTargetOptions,
  splittableLots,
} from "./lib/split-boxes";
import { fractionalPricePreview } from "./lib/fractional-price-preview";
import { toggleFractionalPrice } from "./lib/toggle-fractional-price";
import { parsePrice } from "./lib/price-lists-api";
import { dashboardMetrics } from "./lib/dashboard-metrics";
import { getEffectivePrices } from "./lib/price-lists-api";
import { AccountMenu } from "./account-menu";
import { BotonEncabezado } from "./boton-encabezado";
import {
  AsistenteGestion,
  type OfertaDelAsistente,
  type VentaDelAsistente,
} from "./asistente-gestion";
import type { ClientePreventa } from "./lib/preventa-api";
import type { CustomerBilling, SupplierProfileInput } from "./lib/api";
import { Boton } from "./boton";
import { IconoImagen } from "./icono-imagen";
import {
  ICONOS_COLOR_PRUEBA,
  ICONOS_MENU_LATERAL,
} from "./lib/iconos-menu-lateral";
import { CashRegisterIcon } from "./cash-register-icon";
import {
  AccountBranchSelector,
  AccountCompanySelector,
} from "./account-branch-selector";
import {
  textoDelRubro,
  useConBase,
  useEmpresas,
  useModulo,
  useTextosDelRubro,
  vistaHabilitada,
} from "./lib/empresas";
import { OrganizationWorkspace } from "./organization-workspace";
import { OrganizationLogo } from "./organization-logo";
import { SaleDocumentChoice } from "./sale-document-choice";
import { SaleConceptDialog } from "./sale-concept-dialog";
import { SalePrizeDialog, type PremioDeVenta } from "./sale-prize-dialog";
import { descuentoDelPremio } from "./lib/juegos";
import { SaleProductPricing } from "./sale-product-pricing";
import { paymentsAfterDiscount } from "./lib/discount-editor";
import { subscribeSalesDataRefresh } from "./lib/sales-data-refresh";
import { SaleConceptMenu } from "./sale-concept-menu";
import { conceptMaximumQuantity } from "./lib/concept-amount";
import { SaleFiscalSettings } from "./sale-fiscal-settings";
import { defaultSaleFiscalOptions } from "./lib/sale-fiscal-options";
import { getSaleFiscalCapabilities } from "./lib/api";
import type {
  SaleFiscalOptions,
  SaleFiscalCapabilities,
  ThermalTicket,
} from "@gestion/contracts";
import { SaleInvoiceDialog } from "./sale-invoice-dialog";
import { EnviarAArca } from "./enviar-a-arca";
import {
  historialConPendientes,
  type VentaDelHistorial,
} from "./lib/historial-con-pendientes";
import { filtrarHistorialLocal } from "./lib/historial-local";
import { useHistorialVentas, VENTAS_POR_PAGINA } from "./use-historial-ventas";
import { getSubscriptionStatus } from "./lib/subscription-status";
import { fijarSucursalActual, SinConexionError } from "./lib/api-fetch";
import {
  alcanceActual,
  alcanceDe,
  horaUltimaSincronizacion,
  leerSesion,
} from "./lib/cache-local";
import { firmarVenta } from "./lib/firma-ventas";
import { aplicarCajaLocal, ultimoCierreLocal } from "./lib/caja-sin-conexion";
import { conectividad, esperaDelSondeo } from "./lib/conectividad";
import { SinRespuesta } from "./sin-respuesta";
import {
  copiaDeTrabajo,
  marcarCopiaDeTrabajo,
  useCopiaDeTrabajo,
  SIN_COPIA_EN_LA_PC,
  useOrigenDeDatos,
} from "./lib/copia-de-trabajo";
import {
  guardarVentaPendiente,
  unidadesPendientes,
  useBandejaVentas,
} from "./lib/bandeja-ventas";
import {
  ahoraSegunServidor,
  encabezadoGuardado,
  idDeEstaPc,
  motivoParaNoVenderSinConexion,
  ticketProvisorio,
} from "./lib/venta-sin-conexion";
import { VENTAS_SINCRONIZADAS } from "./lib/sincronizacion-ventas";
import { lotesConPendientes, lotesSinEnviar } from "./lib/compras-sin-conexion";
import { lotesParaTransferir } from "./lib/transferencias-sin-conexion";
import { useSincronizarVentas } from "./lib/use-sincronizar-ventas";
import { NotaCreditoBoton } from "./nota-credito-dialogo";
import { NotasCreditoHistorial } from "./notas-credito-historial";
import { SelectorFecha } from "./selector-fecha";
import { opcionesClientes } from "./lib/nota-credito";
import { SaleDetailTotal, SalePaymentSummary } from "./sale-detail-summary";
import {
  AhorroDeVentaDetalle,
  DescuentoDeRenglonDetalle,
  OfertasDeVentaDetalle,
} from "./sale-detail-offers";
import { TooltipFlotante } from "./tooltip-flotante";
import { Pagination } from "./pagination";
import { getSaleTicket } from "./lib/api";
import { ReintentarFactura } from "./reintentar-factura";
import { useSearchParams } from "react-router-dom";
import {
  readWorkspaceLocation,
  comoSeDejo,
  workspaceLocation,
  type WorkspaceView as View,
} from "./lib/workspace-location";
import { CustomerAccounts } from "./customer-accounts";
import { DashboardMedicineSearch } from "./dashboard-medicine-search";
import { DashboardProductSearch } from "./dashboard-product-search";
import {
  DashboardInventoryAlerts,
  DashboardOverview,
} from "./dashboard-overview";
import { DashboardWelcome, DashboardDate } from "./dashboard-welcome";
import { PantallaDeFondo } from "./pantalla-de-fondo";
import {
  enFondo,
  anotarActividad,
  anticiparPantalla,
} from "./lib/pedidos-de-pantalla";
import { ReportsWorkspace } from "./reports-workspace";
import { useEnPantalla } from "./lib/en-pantalla";
import { opcionesDelRubro } from "./lib/opciones-del-rubro";
import { usePosicionDePantalla } from "./lib/posicion-de-pantalla";
import { useBusquedaDe } from "./lib/use-busqueda-de";
import { DashboardRecentSales } from "./dashboard-recent-sales";
import { ProductSyncStatus } from "./product-sync-status";
import { CatalogUpdateStatus } from "./catalog-update-status";
import {
  adjustmentsByLot,
  lotHasManyCosts,
  lotReceiptRows,
  supplierNamesById,
} from "./lib/lot-costs";
import {
  ProductFormImage,
  ProductImageEditor,
  ProductThumbnail,
} from "./product-image";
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
  type CatalogMetricKey,
} from "./lib/product-catalog-metrics";
import { formatAmountTyping } from "./lib/amount-typing";
import { lotCostInput, typedCostMinor } from "./lib/lot-cost";
import {
  accionDeLaCola,
  completarLaCola,
  faltaEnElPaso,
  modoDelRenglon,
  renglonDeLaCola,
  siguienteDeLaCola,
  textoDelPaso,
  type ColaDelAsistente,
  type DatoDeLaColaAplicado,
  type DatoParaLaCola,
  type PasoDeLaCola,
  type RenglonDeLaCola,
} from "./lib/cola-inventario";
import {
  readCashRegisterChoice,
  ownRegisterId,
  resolveCashRegister,
  resolveSaleSession,
  saveCashRegisterChoice,
} from "./lib/active-cash-register";
import { SaleCashStatus } from "./cash-register-picker";
import { CashWorkspace } from "./cash-workspace";
import { DescripcionDelCatalogo } from "./descripcion-del-catalogo";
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
import { precargarMenu, leerAdministracion } from "./lib/precarga-menu";
import { precargarReportes } from "./lib/reports-api";
import {
  getResumenDeInicio,
  resumenReciente,
  type ResumenDeInicio,
} from "./lib/inicio-api";
import { ProductCatalogToolbar } from "./product-catalog-toolbar";
import {
  buscarTextoPorTandas,
  matchesCatalogExtras,
} from "./lib/product-catalog-filters";
import {
  emptyCatalogAdditionalFilters,
  matchesCatalogAdditionalFilters,
} from "./lib/catalog-additional-filters";
import {
  InventoryFormActions,
  InventoryScanField,
} from "./inventory-form-parts";
import { InventorySearchSelect } from "./inventory-search-select";
import { InventoryStockTable } from "./inventory-stock-table";
import { InventoryLotInput } from "./inventory-lot-input";
import { InventoryLotPicker } from "./inventory-lot-picker";
import { LOTE_INTERNO } from "@gestion/contracts";
import { esLoteInterno, nombreDelLote } from "./lib/lote-interno";
import { ProductSinLoteSwitches } from "./product-sin-lote-switch";
import { ProductStockInicial } from "./product-stock-inicial";
import {
  armarStockInicial,
  avisoYaTieneStock,
  FALTARON_LAS_UNIDADES,
  STOCK_INICIAL_VACIO,
  textoDeGuardar,
  unidadesDeLotes,
} from "./lib/stock-inicial";
import { InventoryToolbar } from "./inventory-toolbar";
import {
  inventoryPage,
  filasDeInventario,
  opcionDeProducto,
  prepararInventario,
  prepararInventarioLocal,
  inventoryStockProductOptions,
  type InventoryFilters,
} from "./lib/inventory-products";
import {
  NO_SUPPLIER,
  noSupplierOption,
  inventoryAdjustSuppliers,
  inventoryDefaultAdjustSupplier,
  inventoryDefaultReturnSupplier,
  inventoryReturnSuppliers,
  inventorySupplierOption,
  findScannedProduct,
  scanAutoDelay,
  prepararTextos,
} from "./lib/inventory-search";
import { enRatosLibres } from "./lib/ratos-libres";
import { useBuscarAlEscribir } from "./lib/buscar-al-escribir";
import { useUnaVez } from "./lib/una-vez";
import { ProductFormSection } from "./product-form-section";
import { reservasDelCatalogo } from "./lib/catalogo-online-api";
import { choquesConReservas, textoDelChoque } from "./lib/reservas-catalogo";
import { StatusToast } from "./status-toast";
import type { CompraDelAsistente } from "./lib/asistente-gestion";
import { MascotasWorkspace } from "./mascotas-workspace";
import { OperationHistory } from "./operation-history";
import {
  canOpenAdministrationTab,
  canOpenView,
  soloFinanzas,
} from "./lib/workspace-permissions";
import { SubscriptionNoticeChip } from "./subscription-gate";
import { ConexionChip } from "./conexion-chip";
import {
  facturaEnEspera,
  facturaEsperaCaja,
  facturaRechazada,
  numeroDeVenta,
} from "./lib/numero-venta";
import {
  descuentosDeRenglon,
  descuentosDeVenta,
  ofertasDeProducto,
} from "./lib/descuentos-venta";
import { TOKEN_SIN_CONEXION } from "./lib/cache-local";
import { crearCola, type Cola } from "./lib/cola-de-copias";
import { useConectividad } from "./lib/conectividad";
import { shouldRouteSalesSearchKey } from "./lib/sales-search-key";
import {
  salesShortcut,
  type SalesPaymentMethod,
  type SalesShortcut,
} from "./lib/sales-shortcuts";
import { cashAmountDraft } from "./lib/sale-quick-amounts";
import { SaleCurrentPanel } from "./sale-current-panel";
import { SalePoints } from "./sale-points";
import {
  getEstadoPuntos,
  getPuntosCliente,
  reglasDe,
  type EstadoPuntos,
  type PuntosCliente,
} from "./lib/puntos-api";
import { descuentoDePuntos, maximoCanjeable } from "./lib/puntos-reglas";
import { SaleGeneralDiscount } from "./sale-general-discount";
import { SaleCheckoutDialog } from "./sale-checkout-dialog";
import { MercadoPagoCobro } from "./mercado-pago-cobro";
import {
  AvisoPendientesMp,
  MercadoPagoPendientes,
} from "./mercado-pago-pendientes";
import {
  comprobanteDelCobro,
  textoDevolucion,
  type Comprobante,
} from "./lib/mercado-pago";
import type { DisponibilidadMp, VentaParaCobrar } from "./lib/mercado-pago-api";
import { useMercadoPago } from "./use-mercado-pago";
import { SaleConfirmedDialog } from "./sale-confirmed-dialog";
import {
  getDocumentTemplate,
  type DocumentTemplateSettings,
} from "./lib/document-template-api";
import { shouldFocusSalesBackground } from "./lib/sales-background-focus";
import { CatalogOptionsManager } from "./catalog-options-manager";
import { CatalogOptionSelect } from "./catalog-option-select";
import { createOrSelectCatalogOption } from "./lib/catalog-option";
import { StockAdjustmentCost } from "./stock-adjustment-cost";
import { StockAdjustmentQuantity } from "./stock-adjustment-quantity";
import {
  stockAdjustmentCost,
  stockAdjustmentDelta,
  type AdjustmentCostMode,
} from "./lib/stock-adjustment";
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
import { getMedicinePacks } from "./lib/api";
import {
  intactPacks,
  packSaleProduct,
  type PurchasePack,
} from "./lib/purchase-pack";
import { ProductReferenceSource } from "./product-reference-source";
import { AlfaBetaMedicineCard } from "./alfabeta-medicine-card";
import { distributeSaleDiscount } from "./lib/sale-discount";
import { repartirRecargo } from "./lib/recargo-general";
import type { SignoDeAjuste } from "./lib/product-discount";
import { prepareAccountPayment } from "./lib/account-payment";
import { withStockAvailability } from "./lib/stock-availability";
import type {
  ComponentType,
  CSSProperties,
  FormEvent,
  ReactElement,
} from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  PackageOpen,
  Pencil,
  Gift,
  SkipForward,
  X,
  ReceiptText,
  FileText,
  Wallet,
  UserRound,
  Boxes,
  Check,
  LayoutDashboard,
  Shapes,
  ClipboardList,
  ChartNoAxesCombined,
  ContactRound,
  NotebookTabs,
  CreditCard,
  HeartPulse,
  History,
  FileDown,
  Minus,
  Package,
  PawPrint,
  Plus,
  ScanBarcode,
  Search,
  Save,
  ShoppingCart,
  Tags,
  BadgePercent,
  Store,
  Route,
  RotateCcw,
  Inbox,
  MessagesSquare,
  Smartphone,
  Info,
  Trash2,
  Users,
  Building2,
  Truck,
  Shirt,
} from "lucide-react";

import {
  createCatalogProduct,
  createSale,
  cancelSale,
  createTransfer,
  createSupplierReturn,
  adjustStock,
  dispatchTransfer,
  getBranches,
  getCash,
  getCustomerAccounts,
  type CustomerAccount,
  getCatalogProducts,
  getInventoryCosts,
  type InventoryCosts,
  getCatalogOptions,
  searchMedicineReferences,
  type FuenteDeBusqueda,
  addEquivalentBarcode,
  searchAlfaBeta,
  type AlfaBetaMatch,
  getParties,
  getNombresDeListas,
  precargarListasCompletas,
  getSales,
  getSalesHistory,
  type FiltroHistorialVentas,
  getStock,
  guardarCatalogoEnLaPc,
  guardarStockEnLaPc,
  getTransfers,
  receiveStock,
  receiveTransfer,
  updateCatalogProduct,
  type BranchListItem,
  type AlicuotaIva,
  type CatalogProduct,
  type PropuestaDeCodigo,
  type CatalogOptions,
  type MedicineReference,
  type SaleUnit,
  type CashRegister,
  type CashSession,
  type Party,
  type PriceList,
  type RoleListItem,
  type Sale,
  type StockLot,
  type Transfer,
  type DondeQuedo,
  type UserCreateOptions,
  type UserListItem,
  actualizarBaseMedicamentos,
  enviarExhibidor,
  OfertasCambiaronError,
} from "./lib/api";
import {
  effectiveSalePriceListId,
  salePriceListOptions,
} from "./lib/price-list-selection";

// Mientras no contestó el servidor: siempre la misma lista vacía.
const SIN_LISTAS: PriceList[] = [];
const SIN_PROVEEDORES: Party[] = [];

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

// Menú lateral: las secciones con ícono propio (src/assets/iconos/menu-lateral)
// usan esa imagen; las demás, el de la librería (SISTEMA-110).
const views: {
  name: View;
  icon: ComponentType<{ className?: string }>;
}[] = [
  { name: "Inicio", icon: LayoutDashboard },
  { name: "Ventas", icon: ShoppingCart },
  { name: "Pedidos", icon: Inbox },
  { name: "Catálogo online", icon: Store },
  { name: "Preventa", icon: Route },
  { name: "Productos", icon: Package },
  { name: "Categorías y laboratorios", icon: Shapes },
  { name: "Listas de precios", icon: Tags },
  { name: "Ofertas", icon: BadgePercent },
  { name: "Inventario", icon: Boxes },
  { name: "Caja", icon: CashRegisterIcon },
  { name: "Compras", icon: ClipboardList },
  { name: "Transferencias", icon: ArrowLeftRight },
  { name: "Reportes", icon: ChartNoAxesCombined },
  { name: "Clientes", icon: ContactRound },
  { name: "Mascotas", icon: PawPrint },
  { name: "Cuentas corrientes", icon: NotebookTabs },
  { name: "Cuentas por pagar", icon: ReceiptText },
  { name: "Proveedores", icon: Truck },
];
const iconoPropio = (name: View): string | undefined =>
  (ICONOS_MENU_LATERAL as Partial<Record<View, string>>)[name];
const money = (minor: string | number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );
// De dónde vino el ahorro de una venta, para la columna del historial.
const origenAhorro = (descuento: {
  ofertasMinor: number;
  descuentoMinor: number;
}) =>
  descuento.ofertasMinor && descuento.descuentoMinor
    ? "Oferta y descuento"
    : descuento.ofertasMinor
      ? "Oferta"
      : "Descuento";
// Desglose del total en el detalle de una venta (SISTEMA-104): solo si tuvo
// ofertas o descuento.
const desgloseVenta = (sale: Sale) => {
  const descuento = descuentosDeVenta(sale.items);
  return {
    subtotal: money(descuento.subtotalMinor),
    ofertas: descuento.ofertasMinor ? money(descuento.ofertasMinor) : undefined,
    descuento: descuento.descuentoMinor
      ? money(descuento.descuentoMinor)
      : undefined,
  };
};
// Sin busqueda se muestra todo el catalogo; el tope evita renderizar miles de filas.
const SALE_CATALOG_ROW_LIMIT = 200;
/** Cada cuánto se revisa el historial mientras una factura espera a ARCA. */
const HISTORIAL_FACTURAS_MS = 15_000;

const parseArgentineAmountMinor = (value: string): number | undefined => {
  const cleaned = value.trim().replace(/[^\d.,]/g, "");
  if (!cleaned) return undefined;
  const commaIndex = cleaned.lastIndexOf(",");
  const normalized =
    commaIndex >= 0
      ? `${cleaned.slice(0, commaIndex).replace(/\./g, "")}.${cleaned
          .slice(commaIndex + 1)
          .replace(/[.,]/g, "")}`
      : cleaned
            .split(".")
            .every((part, index, parts) =>
              index === 0
                ? part.length > 0
                : part.length === 3 && index < parts.length,
            ) && cleaned.includes(".")
        ? cleaned.replace(/\./g, "")
        : cleaned;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? Math.round(amount * 100) : undefined;
};

export function WorkspaceShell({
  email,
  displayName,
  organizationName,
  accessToken,
  organizationId,
  permissionCodes,
  catalogoHabilitado = false,
  preventaHabilitada = false,
  pedidosUnificados = false,
  onPedidosUnificadosChange,
  puntosHabilitados = false,
  juegosHabilitados = false,
  onAbrirPreventaMovil,
  volverAPreventaSiempre = false,
  onLogout,
}: {
  email: string;
  displayName?: string;
  organizationName?: string;
  accessToken?: string;
  organizationId?: string;
  permissionCodes: readonly string[];
  /** La farmacia tiene el módulo Catálogo online (SISTEMA-107). */
  catalogoHabilitado?: boolean;
  /** La farmacia tiene el módulo Preventa (SISTEMA-108). */
  preventaHabilitada?: boolean;
  /** Pedidos del catálogo y de preventa en una sola pantalla (SISTEMA-119). */
  pedidosUnificados?: boolean;
  onPedidosUnificadosChange?: (unificados: boolean) => void;
  /** La farmacia tiene el módulo Puntos de clientes (SISTEMA-129). */
  puntosHabilitados?: boolean;
  /** La farmacia tiene el módulo Juegos (SISTEMA-133). */
  juegosHabilitados?: boolean;
  /** Abre la preventa a pantalla completa (versión celular). */
  onAbrirPreventaMovil?: () => void;
  /** Quien trabaja en la preventa ve "Volver a Preventa" en cualquier tamaño. */
  volverAPreventaSiempre?: boolean;
  onLogout: () => void;
}): ReactElement {
  const [searchParams, setSearchParams] = useSearchParams();
  const sidebar = useWorkspaceSidebar(email);
  const location = readWorkspaceLocation(searchParams);
  // Una pantalla sin permiso se reemplaza por Inicio, también si llega por la dirección.
  // Catálogo online y Preventa son módulos aparte: sin ellos la pantalla no existe.
  // Pedidos (SISTEMA-119) existe sólo si la farmacia eligió verlos juntos y
  // tiene los dos módulos; entonces Catálogo online queda para configurarlo.
  const pedidosJuntos =
    pedidosUnificados && catalogoHabilitado && preventaHabilitada;
  const empresas = useEmpresas();
  // Sin medicamentos (una pañalera) no hay padrón, recetas ni laboratorios.
  const conMedicamentos = useModulo("MEDICAMENTOS");
  const conBase = useModulo("BASE_PVP");
  const nombreDeVista = (nombre: View) =>
    textoDelRubro(nombre, conMedicamentos);
  const puedeVer = (nombre: View) =>
    canOpenView(nombre, permissionCodes) &&
    vistaHabilitada(nombre, empresas.modulosApagados, empresas.rubro) &&
    (nombre !== "Catálogo online" || catalogoHabilitado) &&
    (nombre !== "Preventa" || preventaHabilitada) &&
    (nombre !== "Pedidos" || pedidosJuntos);
  // Con los pedidos juntos, Catálogo online y Preventa salen del menú y se
  // abren como pestañas de Pedidos (también si llegan por la dirección).
  const accesoPedidos = {
    verPedidos:
      pedidosJuntos &&
      [
        "SALE_READ",
        "PREVENTA_SELL",
        "PREVENTA_DELIVER",
        "PREVENTA_MANAGE",
      ].some((code) => permissionCodes.includes(code)),
    verPreventa: pedidosJuntos && puedeVer("Preventa"),
    configurarCatalogo:
      pedidosJuntos &&
      catalogoHabilitado &&
      permissionCodes.includes("CATALOGO_ONLINE_MANAGE"),
    previstos: {
      catalogo: permissionCodes.includes("SALE_READ"),
      preventa: ["PREVENTA_SELL", "PREVENTA_DELIVER", "PREVENTA_MANAGE"].some(
        (code) => permissionCodes.includes(code),
      ),
      administraPreventa: permissionCodes.includes("PREVENTA_MANAGE"),
    },
  };
  const dentroDePedidos = (nombre: View) =>
    pedidosJuntos && (nombre === "Catálogo online" || nombre === "Preventa");
  const enElMenu = (nombre: View) =>
    puedeVer(nombre) && !dentroDePedidos(nombre);
  // De la ficha del cliente a la de su mascota (SISTEMA-202).
  const [mascotaParaVer, setMascotaParaVer] = useState<string>();
  const limpiarMascotaParaVer = useCallback(
    () => setMascotaParaVer(undefined),
    [],
  );
  const [pestanaPedidos, setPestanaPedidos] = useState<PestanaPedidos>(() =>
    location.view === "Preventa"
      ? "preventa"
      : location.view === "Catálogo online"
        ? "catalogo"
        : "pedidos",
  );
  // Editar un pedido de preventa desde Pedidos abre Preventa → Nuevo pedido.
  const [preventaParaEditar, setPreventaParaEditar] =
    useState<PedidoPreventa | null>(null);
  const abrirPreventa =
    preventaHabilitada && puedeVer("Preventa")
      ? onAbrirPreventaMovil
      : undefined;
  const view: View =
    dentroDePedidos(location.view) && puedeVer("Pedidos")
      ? "Pedidos"
      : puedeVer(location.view)
        ? location.view
        : soloFinanzas(permissionCodes)
          ? puedeVer("Contabilidad")
            ? "Contabilidad"
            : "Tesorería"
          : "Inicio";
  // Una dirección vieja (?pagina=preventa) abre su pestaña dentro de Pedidos.
  useEffect(() => {
    if (!pedidosJuntos) return;
    if (location.view === "Preventa") setPestanaPedidos("preventa");
    else if (location.view === "Catálogo online") setPestanaPedidos("catalogo");
  }, [pedidosJuntos, location.view]);
  useEffect(() => {
    if (view !== "Pedidos" || pestanaPedidos !== "preventa")
      setPreventaParaEditar(null);
  }, [view, pestanaPedidos]);
  // Pedidos del catálogo sin ver (SISTEMA-132, como DRO-12 de la droguería):
  // numerito en el menú (Catálogo online, o Pedidos si se ven juntos) y aviso
  // chico cuando llega uno.
  const pedidosCatalogo = usePedidosCatalogoSinVer(
    accessToken,
    organizationId,
    Boolean(catalogoHabilitado) && permissionCodes.includes("SALE_READ"),
  );
  const menuDePedidosCatalogo: View = pedidosJuntos
    ? "Pedidos"
    : "Catálogo online";
  const verPedidosCatalogo = () => {
    pedidosCatalogo.cerrarLlegada();
    if (pedidosJuntos) {
      setPestanaPedidos("pedidos");
      setPage("Pedidos");
    } else {
      setPage("Catálogo online");
      window.dispatchEvent(new Event(EVENTO_VER_PEDIDOS));
    }
  };
  // Chats con mensajes sin leer y aviso de mensaje nuevo (SISTEMA-135).
  // Mensajes es la primera pestaña de Catálogo online (con los pedidos
  // juntos, la del catálogo dentro de Pedidos): quien ve los pedidos del
  // catálogo o lo configura.
  const puedeVerMensajes =
    catalogoHabilitado &&
    (permissionCodes.includes("SALE_READ") ||
      permissionCodes.includes("CATALOGO_ONLINE_MANAGE"));
  const mensajesSinLeer = useMensajesSinLeer(
    accessToken,
    organizationId,
    puedeVerMensajes,
  );
  const [irAMensajes, setIrAMensajes] = useState<{ chatId?: string }>();
  const usarIrAMensajes = useCallback(() => setIrAMensajes(undefined), []);
  /** Abre el chat del catálogo (y una conversación, si se dice cuál). */
  const verMensajes = (chatId?: string) => {
    setIrAMensajes(chatId ? { chatId } : {});
    if (pedidosJuntos) {
      setPestanaPedidos("catalogo");
      setPage("Pedidos");
    } else setPage("Catálogo online");
  };
  const { administrationTab, organizationTab, salesScreen } = location;
  useLayoutEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);
  const setSalesScreen = (screen: "pos" | "history") =>
    setSearchParams(workspaceLocation(searchParams, "Ventas", screen));
  const [branches, setBranches] = useState<BranchListItem[]>([]);
  const [logoRevision, setLogoRevision] = useState(0);
  const [savedOrganizationName, setSavedOrganizationName] = useState<{
    organizationId: string;
    name: string;
  }>();
  const applyBranches = (items: BranchListItem[]) => {
    setBranches(items);
    const accessible = items.filter(
      (item) => item.active && item.canAccess !== false,
    );
    setBranchId((current) =>
      accessible.some((item) => item.id === current)
        ? current
        : (accessible[0]?.id ?? ""),
    );
  };
  const [branchId, setBranchId] = useState("");
  // Reportes y Organización llevan la pestaña y los filtros en la dirección: al
  // ir a otra pantalla se pierden de ahí, y Reportes (que queda montada) se
  // volvía sola a Resumen (SISTEMA-194).
  const busquedaDeReportes = useBusquedaDe<View>(
    "Reportes",
    view,
    searchParams,
    organizationId,
  );
  const busquedaDeOrganizacion = useBusquedaDe<View>(
    "Organización",
    view,
    searchParams,
    organizationId,
  );
  const olvidarPosicion = usePosicionDePantalla(
    `${organizationId}:${branchId}`,
    [view, administrationTab, organizationTab, salesScreen].join(":"),
  );
  // La API filtra los pedidos y mensajes del catálogo por la sucursal en la
  // que se trabaja (SISTEMA-173).
  useEffect(() => {
    fijarSucursalActual(branchId);
  }, [branchId]);
  const [purchaseToolbarTarget, setPurchaseToolbarTarget] =
    useState<HTMLDivElement | null>(null);
  const [initialPurchaseId, setInitialPurchaseId] = useState<string>();
  const consumeInitialPurchase = useCallback(
    () => setInitialPurchaseId(undefined),
    [],
  );
  // Compra desde la que se registra una deuda en Cuentas por pagar.
  const [payablePurchaseId, setPayablePurchaseId] = useState<string>();
  const consumePayablePurchase = useCallback(
    () => setPayablePurchaseId(undefined),
    [],
  );
  // Deuda que se abre en Cuentas por pagar: desde Compras para cargar su nota
  // de crédito, o desde la ficha del proveedor para verla (SISTEMA-163).
  const [payableInvoice, setPayableInvoice] = useState<{
    id: string;
    conNota: boolean;
  }>();
  const consumePayableInvoice = useCallback(
    () => setPayableInvoice(undefined),
    [],
  );
  const [accountToolbarTarget, setAccountToolbarTarget] =
    useState<HTMLDivElement | null>(null);
  const [cashToolbarTarget, setCashToolbarTarget] =
    useState<HTMLDivElement | null>(null);
  const [salesVisited, setSalesVisited] = useState(view === "Ventas");
  const [homeVisited, setHomeVisited] = useState(view === "Inicio");
  useEffect(() => {
    if (view === "Inicio") setHomeVisited(true);
  }, [view]);
  const accountsScope = `${organizationId}:${branchId}`;
  const [visitedCashScope, setVisitedCashScope] = useState("");
  useEffect(() => {
    if (view === "Caja" && organizationId && branchId)
      setVisitedCashScope(accountsScope);
  }, [view, organizationId, branchId, accountsScope]);
  const [visitedAccountsScope, setVisitedAccountsScope] = useState("");
  const [visitedSuppliersScope, setVisitedSuppliersScope] = useState("");
  useEffect(() => {
    if (view === "Proveedores" && organizationId)
      setVisitedSuppliersScope(organizationId);
  }, [view, organizationId]);
  const [visitedReportsScope, setVisitedReportsScope] = useState("");
  useEffect(() => {
    if (view === "Reportes" && organizationId)
      setVisitedReportsScope(organizationId);
  }, [view, organizationId]);
  useEffect(() => {
    if (view === "Cuentas corrientes" && organizationId && branchId)
      setVisitedAccountsScope(accountsScope);
  }, [view, organizationId, branchId, accountsScope]);
  const [pendingSale, setPendingSale] = useState(false);
  const [pendingSaleConfirmation, setPendingSaleConfirmation] = useState<
    | { action: "branch"; branchId: string }
    | { action: "empresa"; empresaId: string }
    | { action: "logout" }
    | null
  >(null);
  // "Crear oferta para este producto" desde Productos (SISTEMA-103).
  const [ofertaParaProducto, setOfertaParaProducto] =
    useState<ProductoParaOferta>();
  const limpiarOfertaParaProducto = useCallback(
    () => setOfertaParaProducto(undefined),
    [],
  );
  // Oferta nueva que armó el asistente con IA (DRO-46).
  const [ofertaDelAsistente, setOfertaDelAsistente] =
    useState<OfertaDelAsistente>();
  const limpiarOfertaDelAsistente = useCallback(
    () => setOfertaDelAsistente(undefined),
    [],
  );
  // Cliente del pedido de preventa que armó el asistente: abre Nuevo pedido.
  const [pedidoDelAsistente, setPedidoDelAsistente] = useState<{
    cliente: ClientePreventa;
    avisos: string[];
  }>();
  // Venta que armó el asistente (SISTEMA-135): abre Ventas con el carrito.
  const [ventaDelAsistente, setVentaDelAsistente] =
    useState<VentaDelAsistente>();
  const olvidarVentaDelAsistente = useCallback(
    () => setVentaDelAsistente(undefined),
    [],
  );
  // Archivo para mover stock: abre Inventario con el primero cargado y el
  // chat pregunta lo que falta de cada producto (DRO-47).
  const [colaDelAsistente, setColaDelAsistente] = useState<ColaDelAsistente>();
  const [datoDeLaCola, setDatoDeLaCola] = useState<DatoDeLaColaAplicado>();
  const pasoDeLaCola = useMemo<PasoDeLaCola | null>(() => {
    if (!colaDelAsistente) return null;
    const { id, cola, posicion } = colaDelAsistente;
    const renglon = renglonDeLaCola(cola, posicion);
    return renglon
      ? {
          id,
          posicion,
          total: cola.renglones.length,
          modo: cola.modo,
          direccion: cola.direccion,
          renglon,
        }
      : null;
  }, [colaDelAsistente]);
  const moverColaDelAsistente = useCallback(
    (posicion: number | null) =>
      setColaDelAsistente((actual) =>
        actual && posicion !== null ? { ...actual, posicion } : undefined,
      ),
    [],
  );
  /** Un dato del chat: se pone en la lista y, si es el actual, en el formulario. */
  const completarColaDelAsistente = (
    dato: DatoParaLaCola,
  ): { error?: string; nombre: string } | null => {
    if (!colaDelAsistente) return null;
    const { cola, posicion: actual } = colaDelAsistente;
    const posicion = dato.posicion ?? actual;
    const productId = cola.renglones[posicion]?.productId;
    const lotes = stock
      .filter((lot) => lot.productId === productId)
      .map((lot) => ({ id: lot.id, number: lot.number }));
    const completada = completarLaCola(cola, posicion, dato, lotes);
    const renglon = completada?.cola.renglones[posicion];
    if (!completada || !renglon) return null;
    setColaDelAsistente({ ...colaDelAsistente, cola: completada.cola });
    setDatoDeLaCola({ id: crypto.randomUUID(), posicion, dato, renglon });
    return {
      nombre: renglon.nombre,
      ...(completada.error ? { error: completada.error } : {}),
    };
  };
  // Factura que se subió al asistente: abre Compras con el archivo (DRO-46).
  const [facturaDelAsistente, setFacturaDelAsistente] =
    useState<CompraDelAsistente>();
  const limpiarFacturaDelAsistente = useCallback(
    () => setFacturaDelAsistente(undefined),
    [],
  );
  // Cliente o proveedor que armó el asistente: abre su alta para revisarlo.
  const [clienteDelAsistente, setClienteDelAsistente] = useState<{
    nombre: string;
    facturacion: Partial<CustomerBilling>;
    customerId?: string;
  }>();
  const limpiarClienteDelAsistente = useCallback(
    () => setClienteDelAsistente(undefined),
    [],
  );
  const [proveedorDelAsistente, setProveedorDelAsistente] = useState<{
    perfil: Partial<SupplierProfileInput>;
    documento?: string;
    supplierId?: string;
  }>();
  const limpiarProveedorDelAsistente = useCallback(
    () => setProveedorDelAsistente(undefined),
    [],
  );
  const limpiarPedidoDelAsistente = useCallback(
    () => setPedidoDelAsistente(undefined),
    [],
  );
  const [listEditingProduct, setListEditingProduct] =
    useState<CatalogProduct>();
  // Producto que Compras pide crear desde un renglón importado; `resolve`
  // devuelve el id guardado (o nada si se cerró sin guardar).
  const [purchaseNewProduct, setPurchaseNewProduct] = useState<{
    key: number;
    draft: { barcode: string; name: string };
    resolve: (productId?: string) => void;
  }>();
  const createProductForPurchase = useCallback(
    (draft: BorradorDeRenglon) =>
      new Promise<string | undefined>((resolve) =>
        setPurchaseNewProduct((current) => {
          current?.resolve();
          return { key: Date.now(), draft, resolve };
        }),
      ),
    [],
  );
  useEffect(() => {
    setListEditingProduct(undefined);
  }, [view, organizationId]);
  useEffect(() => {
    if (view === "Ventas") setSalesVisited(true);
  }, [view]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  // Antes se bajaba además el catálogo de toda la organización (otra copia
  // de decenas de MB, SISTEMA-74); desde SISTEMA-177 las pantallas que lo
  // usaban buscan en el servidor y, para lo demás, alcanza el de la sucursal.
  const organizationProducts = products;
  const operationalProducts = useMemo(
    () => products.filter((product) => product.active),
    [products],
  );
  const [stock, setStock] = useState<StockLot[]>([]);
  // Sube cuando el stock se vuelve a cargar con algo distinto (SISTEMA-180):
  // la campana e Inicio piden sus avisos al servidor otra vez. Antes dependían
  // del arreglo, que al entrar cambia tres veces (vacío, primera carga y la
  // segunda), y cada pedido se repetía.
  const [revisionDeStock, setRevisionDeStock] = useState(0);
  const ultimoStock = useRef<StockLot[] | null>(null);
  // Lo mismo con el catálogo (SISTEMA-180): las pantallas vuelven a pedir lo
  // que muestran cuando la copia de la PC trae algo distinto.
  const [revisionDelCatalogo, setRevisionDelCatalogo] = useState(0);
  const revisionDeDatos = `${revisionDelCatalogo}:${revisionDeStock}`;
  // Copias de catálogo y stock en la PC, en segundo plano y una a la vez.
  const colaDeCopias = useRef<Cola | null>(null);
  colaDeCopias.current ??= crearCola();
  const copiasIniciadas = useRef(new Set<string>());
  const sucursalActual = useRef("");
  // Ventas y operaciones de caja hechas sin conexión en esta PC (SISTEMA-64/67).
  const alcance = alcanceDe({ email });
  const bandeja = useBandejaVentas(alcance);
  const [sesionesServidor, setOpenSessions] = useState<CashSession[]>([]);
  // Caja como la vería el servidor con lo pendiente de la PC ya aplicado:
  // aperturas, ventas, movimientos y cierres hechos sin conexión.
  const openSessions = useMemo(
    () =>
      aplicarCajaLocal(
        sesionesServidor,
        bandeja.deLaPc,
        organizationId ?? "",
        branchId,
      ),
    [sesionesServidor, bandeja.deLaPc, organizationId, branchId],
  );
  const [chosenRegisterId, setChosenRegisterId] = useState("");
  const [defaultRegisterId, setDefaultRegisterId] = useState<string | null>(
    null,
  );
  const [allowWithoutSession, setAllowWithoutSession] = useState(true);
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  // De qué sucursal se consultó la caja y si contestó: sin eso no se dice que
  // no hay cajas (SISTEMA-194).
  const [cajaLeida, setCajaLeida] = useState<{ de: string; bien: boolean }>();
  const activeRegisterId = resolveCashRegister({
    registers,
    openSessions,
    chosen: chosenRegisterId,
    defaultRegisterId,
  });
  const cashSession = openSessions.find(
    (item) => item.cashRegisterId === activeRegisterId,
  );
  const saleSession = resolveSaleSession(openSessions, [
    chosenRegisterId,
    ownRegisterId(openSessions),
    defaultRegisterId,
  ]);
  const chooseRegister = (registerId: string) => {
    setChosenRegisterId(registerId);
    if (organizationId)
      saveCashRegisterChoice(organizationId, branchId, registerId);
  };
  useEffect(() => {
    if (organizationId)
      setChosenRegisterId(readCashRegisterChoice(organizationId, branchId));
  }, [organizationId, branchId]);
  const [message, setMessage] = useState<string>();
  const ready = Boolean(accessToken && organizationId && branchId);
  // Mínimo para volver a pedir de cada producto en esta sucursal (SISTEMA-178).
  // Sin conexión responde la copia guardada.
  const minimoDe = useMinimosDeStock(accessToken, organizationId, branchId);
  // El alcance cambia al cambiar la sesión, la empresa o la sucursal.
  const memoria = useNuevaMemoria(
    accessToken,
    email,
    organizationId,
    branchId,
    permissionCodes,
  );
  const { compras: inicioCompras, inventario: inicioInventario } = memoria;
  const copiaPermitida = alcanceActual() === alcance;
  const avance = useMemo(
    () =>
      crearAvance(
        copiaPermitida && permissionCodes.includes("CATALOG_READ"),
        copiaPermitida && permissionCodes.includes("INVENTORY_READ"),
      ),
    // Reiniciar al cambiar de operador, empresa, sucursal o permisos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memoria, copiaPermitida],
  );
  const refreshCashRevision = useRef(0);
  const aplicarCaja = (cash: Awaited<ReturnType<typeof getCash>>) => {
    setRegisters(cash.registers);
    setOpenSessions(cash.sessions.filter((item) => !item.closedAt));
    setDefaultRegisterId(cash.settings?.defaultRegisterId ?? null);
    setAllowWithoutSession(cash.settings?.allowWithoutSession ?? true);
    setCajaLeida({ de: `${organizationId}:${branchId}`, bien: true });
  };
  const cajaSinRespuesta = () => {
    const de = `${organizationId}:${branchId}`;
    setCajaLeida((antes) =>
      antes?.de === de && antes.bien ? antes : { de, bien: false },
    );
  };
  const cajaConfirmada =
    cajaLeida?.de === `${organizationId}:${branchId}`
      ? cajaLeida.bien
      : undefined;
  const refreshRevision = useRef(0);
  const soltarCopia = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(soltarCopia.current), []);
  const refresh = async (trasCambio = true) => {
    if (!accessToken || !organizationId || !branchId) return;
    const revision = ++refreshRevision.current;
    const revisionCaja = ++refreshCashRevision.current;
    if (trasCambio) {
      setRevisionDeStock((n) => n + 1);
    }
    // Se piden juntos: un rechazo por falta de permiso se llevaría también el catálogo.
    // Sin CATALOG_READ la API lo rechaza (el contador sólo ve Finanzas).
    const veCatalogo = permissionCodes.includes("CATALOG_READ");
    const veStock = permissionCodes.includes("INVENTORY_READ");
    // Con conexión (SISTEMA-180) ninguna pantalla usa el catálogo ni el stock
    // enteros: cada una pide al servidor lo que muestra. Bajarlos y armarlos
    // al entrar trababa la gestión con decenas de miles de productos. Sólo se
    // dejan al día en la PC, en segundo plano, para cuando se corte.
    if (accessToken !== TOKEN_SIN_CONEXION && conectividad().enLinea) {
      // Al volver internet la copia armada queda unos segundos: cada pantalla
      // la muestra hasta que llega su página del servidor (SISTEMA-194).
      window.clearTimeout(soltarCopia.current);
      soltarCopia.current = window.setTimeout(
        () => {
          if (!conectividad().enLinea) return;
          marcarCopiaDeTrabajo("armando");
          setProducts((actual) => (actual.length ? [] : actual));
          setStock((actual) => (actual.length ? [] : actual));
          ultimoStock.current = null;
        },
        copiaDeTrabajo() === "lista" ? 6000 : 0,
      );
      copiarEnLaPc(veCatalogo, veStock);
      const cash = permissionCodes.includes("CASH_READ")
        ? await getCash(accessToken, organizationId, branchId).catch(
            (causa: unknown) => {
              cajaSinRespuesta();
              throw causa;
            },
          )
        : { registers: [], sessions: [], settings: undefined };
      if (
        revision !== refreshRevision.current ||
        revisionCaja !== refreshCashRevision.current
      )
        return;
      aplicarCaja(cash);
      return;
    }
    const [catalog, lots, cash] = await Promise.allSettled([
      veCatalogo
        ? getCatalogProducts(accessToken, organizationId, branchId)
        : [],
      veStock ? getStock(accessToken, organizationId, branchId) : [],
      permissionCodes.includes("CASH_READ")
        ? getCash(accessToken, organizationId, branchId)
        : { registers: [], sessions: [], settings: undefined },
    ]);
    if (revision !== refreshRevision.current) return;
    // Recién con el catálogo armado las pantallas dejan lo último que trajo el
    // servidor y pasan a la copia de la PC (SISTEMA-194).
    marcarCopiaDeTrabajo(catalog.status === "fulfilled" ? "lista" : "falta");
    if (catalog.status === "fulfilled") setProducts(catalog.value);
    if (lots.status === "fulfilled") {
      if (ultimoStock.current && ultimoStock.current !== lots.value)
        setRevisionDeStock((n) => n + 1);
      ultimoStock.current = lots.value;
      setStock(lots.value);
    }
    const faltan = [
      catalog.status === "rejected" ? "productos" : "",
      lots.status === "rejected" ? "stock" : "",
      cash.status === "rejected" ? "caja" : "",
    ].filter(Boolean);
    if (faltan.length)
      setMessage(
        "Copia sin conexión incompleta (" +
          faltan.join(", ") +
          "). Volvé a conectarte para terminarla.",
      );
    if (cash.status === "rejected") {
      cajaSinRespuesta();
      return;
    }
    if (revisionCaja !== refreshCashRevision.current) return;
    aplicarCaja(cash.value);
  };
  // Las copias de la PC (SISTEMA-180). La primera de cada sucursal espera unos
  // segundos: entrar y moverse por la gestión va primero. El stock (chico)
  // y el catálogo van en colas separadas: una venta no espera al catálogo.
  const copiarEnLaPc = (veCatalogo: boolean, veStock: boolean) => {
    if (!accessToken || !organizationId || !branchId) return;
    const token = accessToken;
    const org = organizationId;
    const sucursal = branchId;
    const clave = `${org}:${sucursal}`;
    sucursalActual.current = clave;
    const sesion = sesionDeCopias();
    const primera = !copiasIniciadas.current.has(clave);
    copiasIniciadas.current.add(clave);
    const despues = (ms: number) =>
      new Promise((listo) => window.setTimeout(listo, primera ? ms : 0));
    const correr = colaDeCopias.current!;
    if (veStock)
      correr(`stock|${clave}`, async () => {
        await despues(1200);
        if (sesion !== sesionDeCopias() || sucursalActual.current !== clave)
          return;
        if (
          await avance.seguir("stock", (informar) =>
            guardarStockEnLaPc(token, org, sucursal, informar),
          )
        )
          if (sucursalActual.current === clave)
            setRevisionDeStock((actual) => actual + 1);
      });
    if (veCatalogo)
      correr(`catalogo|${clave}`, async () => {
        await despues(2500);
        if (sesion !== sesionDeCopias() || sucursalActual.current !== clave)
          return;
        if (
          await avance.seguir("catálogo", (informar) =>
            guardarCatalogoEnLaPc(token, org, sucursal, informar),
          )
        )
          if (sucursalActual.current === clave)
            setRevisionDelCatalogo((actual) => actual + 1);
      });
  };
  // Sólo la caja (SISTEMA-180): abrir Caja o moverla no cambia el catálogo ni
  // el stock, y volver a pedirlos enteros tardaba un segundo con 60.000
  // productos. Lleva su propia revisión para no descartar una carga completa.
  const refreshCash = async () => {
    if (!accessToken || !organizationId || !branchId) return;
    if (!permissionCodes.includes("CASH_READ")) return;
    const revision = ++refreshCashRevision.current;
    const cash = await getCash(accessToken, organizationId, branchId);
    if (revision !== refreshCashRevision.current) return;
    aplicarCaja(cash);
  };
  // Sin las sucursales no se puede entrar a ninguna pantalla. Si la API está
  // reiniciando justo ahora, se prueba de nuevo sola (SISTEMA-194): antes
  // quedaba en «Cargando permisos…» hasta recargar la página.
  const [fallaDeEntrada, setFallaDeEntrada] = useState(false);
  useEffect(() => {
    if (!accessToken || !organizationId) return;
    let activo = true;
    let reloj: number | undefined;
    let intentos = 0;
    const pedir = () =>
      void getBranches(accessToken, organizationId)
        .then((items) => {
          if (!activo) return;
          setFallaDeEntrada(false);
          applyBranches(items);
        })
        .catch(() => {
          if (!activo) return;
          setFallaDeEntrada(true);
          reloj = window.setTimeout(pedir, esperaDelSondeo(intentos++));
        });
    pedir();
    return () => {
      activo = false;
      window.clearTimeout(reloj);
    };
  }, [accessToken, organizationId]);
  useEffect(() => {
    window.clearTimeout(soltarCopia.current);
    marcarCopiaDeTrabajo("armando");
    setProducts([]);
    setStock([]);
    ultimoStock.current = null;
    ++refreshRevision.current;
    ++refreshCashRevision.current;
  }, [accessToken, organizationId, branchId]);
  // Copia local al día (SISTEMA-62): al volver la conexión, al recuperar la
  // sesión real y cada 10 minutos (así entran los precios de las 9 y las 17).
  const { enLinea } = useConectividad();
  // Cobro con QR en Ventas (SISTEMA-136) y lo que quedó sin resolver.
  const mercadoPago = useMercadoPago({
    token: accessToken,
    organizationId,
    branchId,
    activo: enLinea && permissionCodes.includes("SALE_MANAGE"),
    enVentas: view === "Ventas",
  });
  const sesionReal = Boolean(accessToken && accessToken !== TOKEN_SIN_CONEXION);
  const latestRefresh = useRef(refresh);
  latestRefresh.current = refresh;
  // Sin conexión (SISTEMA-180) las pantallas trabajan con la copia de la PC:
  // al cortarse se arma una vez catálogo y stock con lo guardado.
  useEffect(() => {
    let vigente = true;
    void latestRefresh.current(false).catch((error: unknown) => {
      if (vigente)
        setMessage(
          error instanceof Error
            ? error.message
            : "No se pudieron cargar los datos.",
        );
    });
    const timer =
      enLinea && sesionReal
        ? window.setInterval(
            () => void latestRefresh.current(false).catch(() => {}),
            10 * 60_000,
          )
        : undefined;
    return () => {
      vigente = false;
      window.clearInterval(timer);
    };
  }, [accessToken, organizationId, branchId, enLinea, sesionReal, avance]);
  const fotosDeSesion = useContext(ImageCacheContext);
  const puedeVerProductos = puedeVer("Productos");
  const veCostosDeProductos = permissionCodes.includes("COST_READ");
  useEffect(() => {
    if (
      !accessToken ||
      !organizationId ||
      !branchId ||
      !enLinea ||
      !sesionReal ||
      !puedeVerProductos
    )
      return;
    let vigente = true;
    const { pagina, metricas } = memoria.productos;
    // El pedido compartido nace cuando llega su turno. Si el operador se
    // adelanta, Productos lo inicia de inmediato y la cola no lo repite.
    void enFondo(
      async () => {
        if (!vigente) return;
        const datos =
          pagina.datos ??
          (await consultarInicio(pagina, revisionDeDatos, () =>
            pedirPaginaProductos(
              accessToken,
              organizationId,
              branchId,
              veCostosDeProductos,
            ),
          ));
        if (vigente && fotosDeSesion)
          prepararFotosDePagina(
            fotosDeSesion,
            accessToken,
            organizationId,
            datos.pagina.items,
            () => vigente,
          );
      },
      "inicial",
      "Productos",
    ).catch(() => {});
    void enFondo(
      async () => {
        if (!vigente || metricas.datos) return;
        await consultarInicio(metricas, revisionDeDatos, () =>
          metricasDeProductos(accessToken, organizationId, branchId),
        );
      },
      "alta",
      "Productos",
    ).catch(() => {});
    return () => {
      vigente = false;
    };
  }, [
    accessToken,
    organizationId,
    branchId,
    enLinea,
    sesionReal,
    puedeVerProductos,
    veCostosDeProductos,
    fotosDeSesion,
    memoria,
    revisionDeDatos,
  ]);
  const puedeVerInventario = canOpenView("Inventario", permissionCodes);
  const enInventario = view === "Inventario";
  useEffect(() => {
    if (
      !accessToken ||
      !organizationId ||
      !branchId ||
      !enLinea ||
      !sesionReal ||
      !puedeVerInventario ||
      enInventario ||
      inicioInventario.ultima?.revision === revisionDeDatos
    )
      return;
    const ctrl = new AbortController();
    const { filtros, numero } = eleccionDeInventario(inicioInventario);
    void pedirPaginaInventario(
      accessToken,
      organizationId,
      branchId,
      filtros,
      numero,
      ctrl.signal,
      true,
    )
      .then((pagina) => {
        if (
          !ctrl.signal.aborted &&
          numero <= Math.max(1, Math.ceil(pagina.total / 10))
        )
          recordarInventario(
            inicioInventario,
            filtros,
            numero,
            pagina,
            revisionDeDatos,
          );
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [
    accessToken,
    organizationId,
    branchId,
    enLinea,
    sesionReal,
    puedeVerInventario,
    enInventario,
    revisionDeDatos,
    inicioInventario,
  ]);
  // Ficha de venta en la PC (SISTEMA-177): todo el catálogo de la sucursal,
  // liviano, para buscar y vender sin conexión. Se baja en segundo plano y
  // sólo las partes que cambiaron; no pasa por el estado de la pantalla.
  const veFicha = permissionCodes.includes("CATALOG_READ");
  useEffect(() => {
    if (
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !organizationId ||
      !branchId ||
      !veFicha ||
      !copiaPermitida
    )
      return;
    const sincronizar = () =>
      // Cada tanda espera su turno de fondo (`enFondo` en ficha-local).
      void avance
        .seguir("fichas", (informar) =>
          sincronizarFicha(
            almacenDeFicha(),
            baseDeFicha(alcance, organizationId, branchId),
            fuenteDeFicha(accessToken, organizationId, branchId),
            informar,
          ),
        )
        .catch(() => {});
    const inicio = window.setTimeout(sincronizar, 2000);
    const timer = window.setInterval(sincronizar, 10 * 60_000);
    return () => {
      window.clearTimeout(inicio);
      window.clearInterval(timer);
    };
  }, [
    enLinea,
    sesionReal,
    accessToken,
    organizationId,
    branchId,
    alcance,
    avance,
    copiaPermitida,
    veFicha,
  ]);
  // Pedidos abiertos guardados en la PC para recibirlos sin conexión (SISTEMA-69).
  const veCompras = canOpenView("Compras", permissionCodes);
  useEffect(() => {
    if (
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !veCompras ||
      !organizationId ||
      !branchId
    )
      return;
    const precargar = () =>
      void enFondo(
        () => precargarCompras(accessToken, organizationId, branchId),
        "alta",
        "Compras",
      )
        .then(({ filas, proveedores }) => {
          inicioCompras.filas ??= filas;
          inicioCompras.proveedores ??= proveedores;
        })
        .catch(() => {});
    // Los lotes de la sucursal pesan varios MB con mucho stock (SISTEMA-180):
    // la primera vez, después de entrar.
    const inicio = window.setTimeout(precargar, 15_000);
    const timer = window.setInterval(precargar, 10 * 60_000);
    return () => {
      window.clearTimeout(inicio);
      window.clearInterval(timer);
    };
  }, [
    enLinea,
    sesionReal,
    veCompras,
    accessToken,
    organizationId,
    branchId,
    inicioCompras,
  ]);
  // Productos e inventario (SISTEMA-79): categorías, laboratorios y
  // proveedores guardados en la PC, para dar de alta o editar un producto y
  // cargar stock sin conexión aunque nadie haya entrado antes a esas pantallas.
  // También Categorías y laboratorios y Listas de precios (SISTEMA-80).
  const veProductos =
    canOpenView("Productos", permissionCodes) ||
    canOpenView("Inventario", permissionCodes) ||
    canOpenView("Categorías y laboratorios", permissionCodes) ||
    canOpenView("Listas de precios", permissionCodes);
  const veListas = canOpenView("Listas de precios", permissionCodes);
  const administraCatalogo = permissionCodes.includes("CATALOG_MANAGE");
  useEffect(() => {
    if (
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !veProductos ||
      !organizationId
    )
      return;
    const precargar = () =>
      void enFondo(() =>
        Promise.all([
          ...(veProductos
            ? [
                opcionesDelRubro(
                  accessToken,
                  organizationId,
                  administraCatalogo,
                ).then((opciones) => {
                  memoria.opciones ??= opciones;
                }),
                getParties(accessToken, organizationId, "suppliers"),
              ]
            : []),
          // Listas de precios (SISTEMA-80).
          ...(veListas
            ? [precargarListasCompletas(accessToken, organizationId)]
            : []),
        ]),
      ).catch(() => {});
    // Las listas con todos sus precios pesan varios MB con decenas de miles
    // de productos (SISTEMA-180): la primera vez, después de entrar.
    const inicio = window.setTimeout(precargar, 15_000);
    const timer = window.setInterval(precargar, 10 * 60_000);
    return () => {
      window.clearTimeout(inicio);
      window.clearInterval(timer);
    };
  }, [
    enLinea,
    sesionReal,
    veProductos,
    veListas,
    administraCatalogo,
    accessToken,
    organizationId,
    memoria,
  ]);
  // Reportes (SISTEMA-80, decisión del usuario): sin conexión se ve la copia
  // del servidor de los períodos habituales. Se guarda cada 15 minutos.
  const veReportes = canOpenView("Reportes", permissionCodes);
  useEffect(() => {
    if (
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !veReportes ||
      !organizationId ||
      !branchId
    )
      return;
    const precargar = () =>
      void enFondo(
        () =>
          precargarReportes(
            accessToken,
            organizationId,
            branchId,
            undefined,
            (datos) => {
              memoria.reportes ??= datos;
            },
            (clave, datos) => {
              memoria.resumenReporte = { clave, datos };
            },
          ),
        "alta",
        "Reportes",
      ).catch(() => {});
    // A los 5 s (antes 20 s): quien entra un momento con conexión antes de un
    // cambio de turno también se lleva la copia (prueba de corte, SISTEMA-88).
    const inicio = window.setTimeout(precargar, 5_000);
    const timer = window.setInterval(precargar, 15 * 60_000);
    return () => {
      window.clearTimeout(inicio);
      window.clearInterval(timer);
    };
  }, [
    enLinea,
    sesionReal,
    veReportes,
    memoria,
    accessToken,
    organizationId,
    branchId,
  ]);
  // Lo mismo con la cuenta corriente (SISTEMA-70): clientes, saldos y
  // artículos pendientes para vender a cuenta y cobrar sin conexión.
  const veClientes = puedeVer("Clientes");
  const veSaldos = puedeVer("Cuentas corrientes");
  const veCuentas =
    canOpenView("Cuentas corrientes", permissionCodes) ||
    canOpenView("Ventas", permissionCodes);
  useEffect(() => {
    if (
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !veCuentas ||
      !organizationId ||
      !branchId
    )
      return;
    const precargar = () =>
      void precargarCuentas(
        accessToken,
        organizationId,
        branchId,
        300,
        (tarea) => enFondo(tarea, "alta", "Cuentas corrientes"),
        (tarea) => enFondo(tarea, "baja"),
        (cuentas, clientes, vencimientos) => {
          if (veSaldos && vencimientos) memoria.vencimientos ??= vencimientos;
          if (veSaldos) memoria.cuentas ??= cuentas;
          if (veClientes && clientes) memoria.clientes ??= clientes;
        },
      ).catch(() => {});
    precargar();
    const timer = window.setInterval(precargar, 10 * 60_000);
    return () => window.clearInterval(timer);
  }, [
    enLinea,
    sesionReal,
    veCuentas,
    veClientes,
    veSaldos,
    memoria,
    accessToken,
    organizationId,
    branchId,
  ]);
  const tesoreria = puedeVer("Tesorería");
  const contabilidad = puedeVer("Contabilidad");
  const administracion = puedeVer("Administración");
  const mensajes = enElMenu("Catálogo online") && puedeVerMensajes;
  const pedidos = puedeVer("Pedidos") && accesoPedidos.verPedidos;
  const preventa = enElMenu("Preventa");
  useEffect(() => {
    if (!enLinea || !sesionReal || !accessToken || !organizationId || !branchId)
      return;
    return precargarMenu(accessToken, organizationId, memoria, {
      tesoreria,
      contabilidad,
      administracion,
      clientes: veClientes,
      conCuentas: veCuentas,
      mensajes,
      pedidos,
      preventa,
    });
  }, [
    enLinea,
    sesionReal,
    accessToken,
    organizationId,
    branchId,
    memoria,
    tesoreria,
    contabilidad,
    administracion,
    veClientes,
    veCuentas,
    mensajes,
    pedidos,
    preventa,
  ]);
  // La primera entrada a Ofertas ya puede dibujar las filas. Si la pantalla
  // se adelanta a la cola, usa el mismo pedido sin esperar su turno de fondo.
  const veOfertas = puedeVer("Ofertas");
  useEffect(() => {
    if (
      !veOfertas ||
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !organizationId ||
      !branchId
    )
      return;
    let vigente = true;
    void enFondo(
      async () => {
        if (!vigente || memoria.ofertas.datos) return;
        await consultarOfertas(memoria.ofertas, accessToken, organizationId);
      },
      "alta",
      "Ofertas",
    ).catch(() => {});
    return () => {
      vigente = false;
    };
  }, [
    veOfertas,
    enLinea,
    sesionReal,
    accessToken,
    organizationId,
    branchId,
    memoria,
  ]);
  // Caja (SISTEMA-72): permisos, reglas, cobros pendientes, historial y
  // últimos movimientos, para cerrar y asignar sin conexión aunque nadie haya
  // entrado antes a Caja.
  const veCaja = canOpenView("Caja", permissionCodes);
  useEffect(() => {
    if (
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !veCaja ||
      !organizationId ||
      !branchId
    )
      return;
    const precargar = () =>
      void enFondo(
        () =>
          precargarCaja(
            accessToken,
            organizationId,
            branchId,
            undefined,
            (datos, gestion, reglas) => {
              if (datos) memoria.cobros ??= datos;
              if (reglas) memoria.caja ??= { gestion, reglas };
            },
          ),
        "inicial",
        "Caja",
      ).catch(() => {});
    precargar();
    const timer = window.setInterval(precargar, 10 * 60_000);
    return () => window.clearInterval(timer);
  }, [
    enLinea,
    sesionReal,
    veCaja,
    memoria,
    accessToken,
    organizationId,
    branchId,
  ]);
  // Ventas: opciones fiscales, para poder facturar sin conexión aunque no se
  // haya abierto Ventas antes del corte (prueba de corte del 10/11/2026).
  const veVentas = puedeVer("Ventas");
  useEffect(() => {
    if (
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !veVentas ||
      !organizationId ||
      !branchId
    )
      return;
    let vigente = true;
    void enFondo(
      () =>
        prepararMostrador(
          accessToken,
          organizationId,
          branchId,
          memoria,
          () => vigente,
        ),
      "alta",
      "Ventas",
    ).catch(() => {});
    return () => {
      vigente = false;
    };
  }, [
    enLinea,
    sesionReal,
    accessToken,
    veVentas,
    organizationId,
    branchId,
    memoria,
  ]);
  useEffect(() => {
    if (
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !veVentas ||
      !organizationId ||
      !branchId
    )
      return;
    const precargar = () =>
      void enFondo(
        () =>
          precargarVentas(accessToken, organizationId, branchId, (ofertas) => {
            memoria.productos.ofertas ??= ofertas;
          }),
        "inicial",
        "Ventas",
      ).catch(() => {});
    precargar();
    const timer = window.setInterval(precargar, 10 * 60_000);
    return () => window.clearInterval(timer);
  }, [
    enLinea,
    sesionReal,
    veVentas,
    accessToken,
    organizationId,
    branchId,
    memoria,
  ]);
  // Proveedores y Cuentas por pagar (SISTEMA-73): la ficha de proveedores y la
  // copia de las deudas, para usarlos sin conexión aunque nadie haya entrado
  // antes a esas pantallas.
  const veProveedores = puedeVer("Proveedores");
  const vePagar = puedeVer("Cuentas por pagar");
  useEffect(() => {
    if (
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !(veProveedores || vePagar) ||
      !organizationId ||
      !branchId
    )
      return;
    let vigente = true;
    const precargar = () => {
      if (veProveedores)
        void enFondo(
          async () => {
            if (!vigente) return;
            const datos = await getParties(
              accessToken,
              organizationId,
              "suppliers",
            );
            if (vigente) memoria.proveedores ??= datos;
          },
          "alta",
          "Proveedores",
        ).catch(() => {});
      if (vePagar)
        void enFondo(
          async () => {
            if (vigente)
              await precargarCuentasPorPagar(
                {
                  token: accessToken,
                  organizationId,
                  branchId,
                },
                memoria.pagar,
              );
          },
          "alta",
          "Cuentas por pagar",
        ).catch(() => {});
    };
    precargar();
    const timer = window.setInterval(precargar, 10 * 60_000);
    return () => {
      vigente = false;
      window.clearInterval(timer);
    };
  }, [
    enLinea,
    sesionReal,
    veProveedores,
    vePagar,
    memoria,
    accessToken,
    organizationId,
    branchId,
  ]);
  // Lector de PDF, Excel y Reportes listos para usar sin conexión aunque el
  // service worker todavía no controle la pestaña (SISTEMA-72).
  useEffect(() => {
    if (!enLinea || !sesionReal) return;
    const id = window.setTimeout(() => void precargarModulos(), 3_000);
    return () => window.clearTimeout(id);
  }, [enLinea, sesionReal]);
  // Transferencias de la sucursal (SISTEMA-71): sin conexión se despachan las
  // preparadas y se reciben las que ya estaban en camino, aunque nadie haya
  // entrado antes a Transferencias. Los lotes y las sucursales ya se guardan.
  const veTransferencias = canOpenView("Transferencias", permissionCodes);
  useEffect(() => {
    if (
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !veTransferencias ||
      !organizationId ||
      !branchId
    )
      return;
    const precargar = () =>
      void enFondo(
        () => getTransfers(accessToken, organizationId, branchId),
        "alta",
        "Transferencias",
      )
        .then((filas) => {
          if (filas.length <= 500) memoria.transferencias ??= filas;
        })
        .catch(() => {});
    precargar();
    const timer = window.setInterval(precargar, 10 * 60_000);
    return () => window.clearInterval(timer);
  }, [
    enLinea,
    sesionReal,
    veTransferencias,
    memoria,
    accessToken,
    organizationId,
    branchId,
  ]);
  // Base de medicamentos en la PC para buscar sin conexión; se baja sólo si
  // cambió. Antes, los exhibidores armados sin conexión (SISTEMA-69).
  // El contador (sólo Finanzas) no vende ni busca medicamentos: no la baja.
  const esSoloFinanzas = soloFinanzas(permissionCodes);
  useEffect(() => {
    if (
      !enLinea ||
      !sesionReal ||
      !accessToken ||
      !organizationId ||
      esSoloFinanzas ||
      !conBase
    )
      return;
    const actualizar = () =>
      void enviarExhibidoresPendientes(
        (organizacion, pack) =>
          enviarExhibidor(accessToken, organizacion, pack),
        (error) => error instanceof SinConexionError,
      )
        .catch(() => {})
        .then(() => actualizarBaseMedicamentos(accessToken, organizationId))
        .catch(() => {});
    actualizar();
    const timer = window.setInterval(actualizar, 10 * 60_000);
    return () => window.clearInterval(timer);
  }, [
    enLinea,
    sesionReal,
    accessToken,
    organizationId,
    esSoloFinanzas,
    conBase,
  ]);
  // Ventas cobradas sin conexión: se mandan solas y, al llegar, se actualiza
  // el stock (SISTEMA-64).
  useSincronizarVentas(accessToken, alcance);
  // Al llegar lo hecho sin conexión se actualiza todo: lo vendido cambia el
  // stock y los productos e inventario (SISTEMA-79), el catálogo. Con el
  // catálogo y el stock por partes sólo se baja lo que cambió (SISTEMA-77).
  useEffect(() => {
    const actualizar = () => {
      if (!accessToken || !organizationId || !branchId) return;
      void latestRefresh.current().catch(() => {});
    };
    window.addEventListener(VENTAS_SINCRONIZADAS, actualizar);
    return () => window.removeEventListener(VENTAS_SINCRONIZADAS, actualizar);
  }, [accessToken, organizationId, branchId, permissionCodes]);
  const cancelarAnticipo = useRef<(() => void) | undefined>(undefined);
  const anticipar = (nombre: string) => {
    cancelarAnticipo.current?.();
    cancelarAnticipo.current = anticiparPantalla(nombre);
  };
  useEffect(() => {
    // El clic por accesibilidad y la escritura por IME o lector pueden
    // llegar sin un pointerdown o keydown previo.
    const eventos = ["pointerdown", "keydown", "wheel", "click", "input"];
    for (const evento of eventos)
      window.addEventListener(evento, anotarActividad, {
        passive: true,
        capture: true,
      });
    return () => {
      cancelarAnticipo.current?.();
      for (const evento of eventos)
        window.removeEventListener(evento, anotarActividad, true);
    };
  }, [memoria]);
  const irA = (destino: URLSearchParams) => {
    cancelarAnticipo.current?.();
    setSearchParams(destino);
    setMessage(undefined);
    sidebar.cerrarSiFlota();
  };
  const direccionDe = (next: View) =>
    workspaceLocation(
      searchParams,
      next,
      next === "Ventas" ? salesScreen : undefined,
    );
  /** Abre una pantalla en algo puntual: desde arriba. */
  const setPage = (next: View) => {
    olvidarPosicion(`${next}:`);
    irA(direccionDe(next));
  };
  /** Desde el menú: como se la dejó (SISTEMA-194). */
  const volverA = (next: View) =>
    irA(
      next === "Reportes"
        ? comoSeDejo(direccionDe(next), busquedaDeReportes)
        : next === "Organización"
          ? comoSeDejo(direccionDe(next), busquedaDeOrganizacion)
          : direccionDe(next),
    );
  const openAdministration = (tab: "users" | "roles") => {
    setSearchParams(workspaceLocation(searchParams, "Administración", tab));
    setMessage(undefined);
    sidebar.cerrarSiFlota();
  };
  // Quien entra a más de una empresa pasa de una a otra acá (SISTEMA-178).
  const companySelector =
    empresas.empresas.length > 1 ? (
      <AccountCompanySelector
        empresas={empresas.empresas.map(({ id, nombre }) => ({
          id,
          name: nombre,
        }))}
        value={organizationId ?? ""}
        onChange={(id) => {
          if (pendingSale)
            setPendingSaleConfirmation({ action: "empresa", empresaId: id });
          else empresas.cambiar(id);
        }}
      />
    ) : undefined;
  const branchSelector = (
    <AccountBranchSelector
      branches={branches.filter(
        (item) => item.active && item.canAccess !== false,
      )}
      value={branchId}
      onChange={(id) => {
        if (pendingSale)
          setPendingSaleConfirmation({ action: "branch", branchId: id });
        else setBranchId(id);
      }}
    />
  );
  const administrationActive = (tab: "users" | "roles" | "branches") =>
    tab === "branches"
      ? view === "Organización"
      : view === "Administración" && administrationTab === tab;
  const administrationButtonClass = (tab: "users" | "roles" | "branches") =>
    `flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm leading-5 ${administrationActive(tab) ? "border-marca-908 bg-marca-970 font-semibold text-marca-535 shadow-[0_3px_10px_color-mix(in_oklab,var(--color-marca-535)_7%,transparent)]" : "border-transparent text-slate-600 hover:border-slate-100 hover:bg-niebla-973 hover:text-slate-800"}`;
  // Ícono del título de arriba: el mismo que la sección activa del menú.
  const imagenTitulo =
    view === "Administración"
      ? ICONOS_MENU_LATERAL[
          administrationTab === "roles" ? "Roles y permisos" : "Usuarios"
        ]
      : iconoPropio(view);
  return (
    <ContextoDePantallas value={minimoDe} memoria={memoria}>
      <main
        ref={sidebar.shell}
        className="workspace-shell min-h-screen bg-fondo text-slate-900"
      >
        <header
          ref={sidebar.header}
          data-sidebar={sidebar.expanded ? "expanded" : "collapsed"}
          className={`workspace-header ${view === "Productos" ? "workspace-products-header" : ""} ${view === "Listas de precios" || view === "Ofertas" || view === "Catálogo online" || view === "Preventa" || view === "Pedidos" || view === "Clientes" || view === "Mascotas" || view === "Proveedores" || view === "Compras" || view === "Inventario" || view === "Productos" || view === "Inicio" || view === "Ventas" || view === "Caja" || view === "Cuentas corrientes" || view === "Tesorería" || view === "Contabilidad" || view === "Categorías y laboratorios" || view === "Transferencias" || view === "Administración" || view === "Organización" ? "workspace-sales-header" : ""} flex h-[82px] items-center justify-between border-b border-slate-200 bg-white px-6`}
        >
          <div className="flex h-full items-center gap-3">
            {/* La marca es la parte de arriba del menú lateral: mismo ancho y
              fondo; contraído queda sólo el logo (SISTEMA-110). */}
            <div className="workspace-header-brand">
              <OrganizationLogo
                token={accessToken}
                organizationId={organizationId}
                revision={logoRevision}
              />
              <div className="workspace-brand-text">
                <p className="font-semibold">Sistema de Gestión</p>
                <p className="text-xs text-slate-500">
                  {branches.find((item) => item.id === branchId)?.name ?? (
                    <Espera>Cargando…</Espera>
                  )}
                </p>
              </div>
              <SidebarToggle
                enLaMarca
                expanded={sidebar.expanded}
                onToggle={sidebar.alternar}
              />
            </div>
            {(view === "Compras" ||
              view === "Listas de precios" ||
              view === "Ofertas" ||
              view === "Catálogo online" ||
              view === "Preventa" ||
              view === "Pedidos" ||
              view === "Clientes" ||
              view === "Mascotas" ||
              view === "Proveedores" ||
              view === "Inventario" ||
              view === "Productos" ||
              view === "Inicio" ||
              view === "Ventas" ||
              view === "Caja" ||
              view === "Cuentas corrientes" ||
              view === "Cuentas por pagar" ||
              view === "Tesorería" ||
              view === "Contabilidad" ||
              view === "Categorías y laboratorios" ||
              view === "Transferencias" ||
              view === "Reportes" ||
              view === "Administración" ||
              view === "Organización") && (
              <h1 className="workspace-sales-title">
                {/* El título lleva el mismo ícono propio que la sección en el
                  menú lateral; lucide sólo donde no hay imagen (Preventa). */}
                {imagenTitulo ? (
                  <IconoImagen url={imagenTitulo} className="size-7" />
                ) : view === "Compras" ? (
                  <ShoppingCart size={22} aria-hidden />
                ) : view === "Proveedores" ? (
                  <Truck size={22} aria-hidden />
                ) : view === "Listas de precios" ? (
                  <Tags size={22} aria-hidden />
                ) : view === "Ofertas" ? (
                  <BadgePercent size={22} aria-hidden />
                ) : view === "Catálogo online" ? (
                  <Store size={22} aria-hidden />
                ) : view === "Preventa" ? (
                  <Route size={22} aria-hidden />
                ) : view === "Pedidos" ? (
                  <Inbox size={22} aria-hidden />
                ) : view === "Clientes" ? (
                  <ContactRound size={22} aria-hidden />
                ) : view === "Mascotas" ? (
                  <PawPrint size={22} aria-hidden />
                ) : view === "Inventario" ? (
                  <Boxes size={22} aria-hidden />
                ) : view === "Productos" ? (
                  <Package size={22} aria-hidden />
                ) : view === "Inicio" ? (
                  <LayoutDashboard size={22} aria-hidden />
                ) : view === "Ventas" ? (
                  <ShoppingCart size={22} aria-hidden="true" />
                ) : view === "Categorías y laboratorios" ? (
                  <Shapes size={22} aria-hidden />
                ) : view === "Cuentas corrientes" ? (
                  <NotebookTabs size={22} aria-hidden />
                ) : view === "Cuentas por pagar" ? (
                  <ReceiptText size={22} aria-hidden />
                ) : view === "Reportes" ? (
                  <ChartNoAxesCombined size={22} aria-hidden />
                ) : view === "Transferencias" ? (
                  <ArrowLeftRight size={22} aria-hidden />
                ) : view === "Administración" ? (
                  <Users size={22} aria-hidden />
                ) : view === "Organización" ? (
                  <Building2 size={22} aria-hidden />
                ) : (
                  <CashRegisterIcon size={22} />
                )}
                {view === "Ventas" && salesScreen === "history"
                  ? "Historial de ventas"
                  : nombreDeVista(view)}
              </h1>
            )}
          </div>
          <div className="workspace-header-actions flex items-center gap-3">
            {/* Lo propio de cada pantalla: en el celular va en un segundo
              renglón, sólo si hay algo para mostrar (SISTEMA-194). */}
            <div className="workspace-header-propio">
              {view === "Compras" && (
                <div
                  className="flex items-center gap-2"
                  ref={setPurchaseToolbarTarget}
                />
              )}
              {ready && view === "Inventario" && (
                <OperationHistory
                  key={`${view}-${organizationId}-${branchId}`}
                  kind={view}
                  token={accessToken!}
                  organizationId={organizationId!}
                  branchId={branchId}
                  products={products}
                  recarga={revisionDeDatos}
                  branches={branches}
                />
              )}
              {ready && view === "Transferencias" && (
                <OperationHistory
                  key={`${view}-${organizationId}-${branchId}`}
                  kind={view}
                  token={accessToken!}
                  organizationId={organizationId!}
                  branchId={branchId}
                  products={products}
                  recarga={revisionDeDatos}
                  branches={branches}
                />
              )}
              {ready && view === "Productos" && conBase && (
                <CatalogUpdateStatus
                  token={accessToken!}
                  organizationId={organizationId!}
                />
              )}
              {view === "Cuentas corrientes" && (
                <div
                  ref={setAccountToolbarTarget}
                  className="flex flex-wrap items-center gap-2"
                />
              )}
              {view === "Caja" && (
                <div
                  ref={setCashToolbarTarget}
                  className="flex items-center gap-2"
                />
              )}
              {view === "Ventas" && (
                <div className="workspace-sales-actions">
                  <SaleCashStatus
                    registers={registers}
                    openSessions={openSessions}
                    session={saleSession}
                    allowWithoutSession={allowWithoutSession}
                    leida={Boolean(cajaConfirmada)}
                    onChange={chooseRegister}
                  />
                  {salesScreen === "pos" ? (
                    <BotonEncabezado
                      onClick={() => setSalesScreen("history")}
                      icono={<History size={17} aria-hidden />}
                      sobre="Ventas"
                      titulo="Historial"
                    />
                  ) : null}
                </div>
              )}
            </div>
            <ConexionChip token={accessToken} />
            <SubscriptionNoticeChip />
            {/* Asistente con IA (SISTEMA-135): sólo si la farmacia lo tiene prendido.
              Flota abajo a la derecha (portal); en Ventas es un botón de esta
              barra, para no tapar el pie de cobro (SISTEMA-137). */}
            {/* El contador (sólo Finanzas) no usa la IA (SISTEMA-151). */}
            {accessToken && organizationId && branchId && !esSoloFinanzas && (
              <AsistenteGestion
                key={`asistente:${email}:${organizationId}`}
                token={accessToken}
                organizationId={organizationId}
                branchId={branchId}
                enEncabezado={view === "Ventas" && salesScreen === "pos"}
                onIr={setPage}
                onOfertaNueva={(oferta) => {
                  setOfertaDelAsistente(oferta);
                  setPage("Ofertas");
                }}
                onNuevoPedido={(pedido) => {
                  setPedidoDelAsistente(pedido);
                  if (pedidosJuntos) {
                    setPestanaPedidos("preventa");
                    setPage("Pedidos");
                  } else setPage("Preventa");
                }}
                onNuevaVenta={(venta) => {
                  setVentaDelAsistente(venta);
                  setSalesScreen("pos");
                  setPage("Ventas");
                }}
                onNuevaCompra={(factura) => {
                  setFacturaDelAsistente(factura);
                  setPage("Compras");
                }}
                onRevisarCliente={(alta) => {
                  setClienteDelAsistente(alta);
                  setPage("Clientes");
                }}
                onRevisarProveedor={(alta) => {
                  setProveedorDelAsistente(alta);
                  setPage("Proveedores");
                }}
                onAjustarStock={(cola) => {
                  setColaDelAsistente({
                    id: crypto.randomUUID(),
                    cola,
                    posicion: 0,
                  });
                  setPage("Inventario");
                }}
                pasoDeLaCola={pasoDeLaCola}
                onDatoDeLaCola={completarColaDelAsistente}
              />
            )}
            {abrirPreventa ? (
              // En el celular, volver a la preventa a un toque (SISTEMA-108).
              // Va en la barra: flotando tapaba Cobrar y el asistente.
              <button
                type="button"
                onClick={abrirPreventa}
                aria-label="Volver a Preventa"
                title="Volver a Preventa"
                className={`inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-semibold whitespace-nowrap text-white shadow-sm hover:bg-teal-800 max-xl:w-10 xl:px-3.5 ${volverAPreventaSiempre ? "" : "md:hidden"}`}
              >
                <Smartphone size={18} aria-hidden />
                <span className="hidden xl:inline">Volver a Preventa</span>
              </button>
            ) : null}
            {accessToken && organizationId && branchId && (
              <NotificationBell
                userKey={email}
                key={`${email}:${organizationId}:${branchId}`}
                token={accessToken}
                organizationId={organizationId}
                branchId={branchId}
                branchName={
                  branches.find((item) => item.id === branchId)?.name ??
                  "Sucursal"
                }
                recarga={revisionDeStock}
                mensajesSinLeer={mensajesSinLeer.chats}
                onVerMensajes={() => verMensajes()}
                onNavigate={setPage}
                pendientesMp={mercadoPago.pendientes}
                puedeRevisarPrecios={
                  (conMedicamentos || conBase) &&
                  permissionCodes.includes("CATALOG_PRICE")
                }
              />
            )}
            {pedidosCatalogo.llegada ? (
              <AvisoPedidoNuevo
                titulo={pedidosCatalogo.llegada.titulo}
                mensaje={pedidosCatalogo.llegada.mensaje}
                onClose={pedidosCatalogo.cerrarLlegada}
                onVer={verPedidosCatalogo}
              />
            ) : null}
            <AccountMenu
              accessToken={accessToken}
              branchSelector={branchSelector}
              companySelector={companySelector}
              email={email}
              displayName={displayName}
              organizationName={
                savedOrganizationName &&
                savedOrganizationName.organizationId === organizationId
                  ? savedOrganizationName.name
                  : organizationName
              }
              branchName={
                branches.find((item) => item.id === branchId)?.name ??
                "Cargando…"
              }
              onLogout={() => {
                // Las ventas sin enviar quedan guardadas y firmadas en la PC: las
                // manda quien entre cuando vuelva internet (SISTEMA-66).
                if (pendingSale)
                  setPendingSaleConfirmation({ action: "logout" });
                else onLogout();
              }}
              extraItems={
                abrirPreventa
                  ? (cerrar) => (
                      <button
                        type="button"
                        onClick={() => {
                          cerrar();
                          abrirPreventa();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-teal-700 outline-none hover:bg-teal-50 focus-visible:ring-2 focus-visible:ring-teal-600"
                      >
                        <Smartphone size={17} aria-hidden />
                        Preventa (versión celular)
                      </button>
                    )
                  : undefined
              }
            />
          </div>
        </header>
        {enLinea && sesionReal && ready && <AvanceCopia avance={avance} />}
        <div
          data-sidebar={sidebar.expanded ? "expanded" : "collapsed"}
          className="workspace-layout grid min-h-[calc(100vh-5.125rem)] grid-cols-[252px_minmax(0,1fr)]"
        >
          <button
            className="workspace-navigation-backdrop"
            type="button"
            aria-label="Contraer barra lateral"
            onClick={() => sidebar.setExpanded(false)}
          />
          <NavigationRail
            collapsed={!sidebar.expanded}
            className="workspace-navigation border-r border-slate-200 bg-niebla-996 px-3 py-5"
          >
            <p className="px-3 pb-3 text-xs font-semibold tracking-wide text-slate-600">
              OPERACIÓN
            </p>
            <nav aria-label="Operación" className="space-y-1">
              {views
                .filter(({ name }) => enElMenu(name))
                .map(({ name, icon: Icon }) => {
                  const imagen = iconoPropio(name);
                  // Prueba local de íconos a color (sólo en desarrollo).
                  const color = ICONOS_COLOR_PRUEBA[name];
                  const active = view === name;
                  const contador =
                    name === menuDePedidosCatalogo
                      ? textoDelContador(
                          pedidosCatalogo.cantidad + mensajesSinLeer.chats,
                        )
                      : null;
                  return (
                    <button
                      key={name}
                      aria-label={
                        contador
                          ? `${name}, ${pedidosCatalogo.cantidad === 1 ? "1 pedido nuevo" : `${pedidosCatalogo.cantidad} pedidos nuevos`}${mensajesSinLeer.chats ? `, ${mensajesSinLeer.chats === 1 ? "1 conversación sin leer" : `${mensajesSinLeer.chats} conversaciones sin leer`}` : ""}`
                          : nombreDeVista(name)
                      }
                      onPointerEnter={() => anticipar(name)}
                      onPointerLeave={() => cancelarAnticipo.current?.()}
                      onFocus={() => anticipar(name)}
                      onBlur={() => cancelarAnticipo.current?.()}
                      onClick={() => volverA(name)}
                      aria-current={active ? "page" : undefined}
                      // Con ícono propio (28 px, 4 px más ancho) el espacio al texto baja
                      // de 12 a 8 px: el nombre queda donde estaba.
                      className={`relative flex min-h-11 w-full items-center ${color || imagen ? "gap-2" : "gap-3"} rounded-xl border px-3 py-2.5 text-left text-sm leading-5 ${active ? "border-marca-908 bg-marca-970 font-semibold text-marca-535 shadow-[0_3px_10px_color-mix(in_oklab,var(--color-marca-535)_7%,transparent)]" : "border-transparent text-slate-600 hover:border-slate-100 hover:bg-niebla-973 hover:text-slate-800"}`}
                    >
                      <span
                        // Íconos propios en 25 px con margen negativo arriba y
                        // abajo, así el renglón no crece.
                        className={`grid ${color || imagen ? "-my-0.5 size-[25px]" : "size-6"} shrink-0 place-items-center rounded-md ${active ? "bg-white text-marca-535 shadow-sm" : "text-slate-500"}`}
                      >
                        {/* Los propios tienen más detalle: un poco más grandes. */}
                        {color ? (
                          <img
                            src={color}
                            alt=""
                            aria-hidden="true"
                            className="size-[25px] object-contain"
                          />
                        ) : imagen ? (
                          <IconoImagen url={imagen} className="size-[25px]" />
                        ) : (
                          <Icon className="size-4" />
                        )}
                      </span>
                      <span>{nombreDeVista(name)}</span>
                      {contador ? (
                        <span
                          aria-hidden="true"
                          // Como en la droguería: ámbar suave, a la derecha.
                          className="menu-contador ml-auto rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-amber-800"
                        >
                          {contador}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              {/* Finanzas (SISTEMA-151): un renglón que abre Tesorería y Contabilidad. */}
              <MenuFinanzas
                icono={ICONOS_MENU_LATERAL.Finanzas}
                secciones={(["Tesorería", "Contabilidad"] as const).filter(
                  (nombre) => enElMenu(nombre),
                )}
                activa={
                  view === "Tesorería" || view === "Contabilidad" ? view : null
                }
                claseBoton={(activo) =>
                  `relative flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm leading-5 ${activo ? "border-marca-908 bg-marca-970 font-semibold text-marca-535 shadow-[0_3px_10px_color-mix(in_oklab,var(--color-marca-535)_7%,transparent)]" : "border-transparent text-slate-600 hover:border-slate-100 hover:bg-niebla-973 hover:text-slate-800"}`
                }
                onElegir={volverA}
              />
            </nav>
            {(canOpenView("Administración", permissionCodes) ||
              canOpenView("Organización", permissionCodes)) && (
              <p className="mt-8 px-3 pb-3 text-xs font-semibold tracking-wide text-slate-600">
                ADMINISTRACIÓN
              </p>
            )}
            <nav aria-label="Administración" className="space-y-1">
              {canOpenAdministrationTab("users", permissionCodes) && (
                <button
                  type="button"
                  onClick={() => openAdministration("users")}
                  aria-label="Usuarios"
                  aria-current={
                    administrationActive("users") ? "page" : undefined
                  }
                  className={administrationButtonClass("users")}
                >
                  <span className="-my-0.5 grid size-[25px] shrink-0 place-items-center text-current">
                    <IconoImagen
                      url={ICONOS_MENU_LATERAL["Usuarios"]}
                      className="size-[25px]"
                    />
                  </span>
                  <span>Usuarios</span>
                </button>
              )}
              {canOpenAdministrationTab("roles", permissionCodes) && (
                <button
                  type="button"
                  onClick={() => openAdministration("roles")}
                  aria-label="Roles y permisos"
                  aria-current={
                    administrationActive("roles") ? "page" : undefined
                  }
                  className={administrationButtonClass("roles")}
                >
                  <span className="-my-0.5 grid size-[25px] shrink-0 place-items-center text-current">
                    <IconoImagen
                      url={ICONOS_MENU_LATERAL["Roles y permisos"]}
                      className="size-[25px]"
                    />
                  </span>
                  <span>Roles y permisos</span>
                </button>
              )}
              {canOpenView("Organización", permissionCodes) && (
                <button
                  type="button"
                  onClick={() => volverA("Organización")}
                  aria-label="Organización"
                  aria-current={
                    administrationActive("branches") ? "page" : undefined
                  }
                  className={administrationButtonClass("branches")}
                >
                  <span className="-my-0.5 grid size-[25px] shrink-0 place-items-center text-current">
                    <IconoImagen
                      url={ICONOS_MENU_LATERAL["Organización"]}
                      className="size-[25px]"
                    />
                  </span>
                  <span>Organización</span>
                </button>
              )}
            </nav>
          </NavigationRail>
          <section
            className={`workspace-content min-w-0 bg-fondo p-4 lg:px-7 lg:py-3 ${view === "Transferencias" ? "flex flex-col" : ""}`}
          >
            {accessToken &&
            organizationId &&
            branches.length > 0 &&
            !branchId ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700 shadow-sm">
                No tenés una sucursal asignada. Pedile a un administrador que te
                dé acceso desde Usuarios.
              </div>
            ) : null}
            {view !== "Ventas" &&
              view !== "Listas de precios" &&
              view !== "Ofertas" &&
              view !== "Catálogo online" &&
              view !== "Preventa" &&
              view !== "Caja" &&
              view !== "Cuentas corrientes" &&
              view !== "Cuentas por pagar" &&
              view !== "Tesorería" &&
              view !== "Contabilidad" &&
              view !== "Categorías y laboratorios" &&
              view !== "Inicio" &&
              view !== "Productos" &&
              view !== "Inventario" &&
              view !== "Proveedores" &&
              view !== "Clientes" &&
              view !== "Mascotas" &&
              view !== "Compras" &&
              view !== "Transferencias" &&
              view !== "Reportes" &&
              view !== "Administración" &&
              view !== "Pedidos" &&
              view !== "Organización" && (
                <div className="workspace-page-heading flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h1 className="text-[28px] font-semibold tracking-tight text-slate-900">
                      {nombreDeVista(view)}
                    </h1>
                  </div>
                </div>
              )}
            {message ? (
              <StatusToast
                key={message}
                variant="error"
                title={
                  message === "El efectivo requiere una caja abierta."
                    ? "Abrí una caja para cobrar"
                    : "Revisá esta operación"
                }
                message={
                  message === "El efectivo requiere una caja abierta."
                    ? "Para registrar un pago en efectivo, primero abrí una sesión en Caja."
                    : message
                }
                onClose={() => setMessage(undefined)}
                action={
                  message === "El efectivo requiere una caja abierta."
                    ? { label: "Ir a Caja", onClick: () => volverA("Caja") }
                    : undefined
                }
              />
            ) : null}
            {ready &&
            accessToken &&
            organizationId &&
            (view === "Inicio" ||
              view === "Ventas" ||
              view === "Contabilidad") ? (
              <AvisoFiscal
                token={accessToken}
                organizationId={organizationId}
                permissionCodes={permissionCodes}
                enLinea={enLinea}
                onVer={
                  view === "Contabilidad"
                    ? undefined
                    : () => setPage("Contabilidad")
                }
              />
            ) : null}
            {/* Sin sucursal asignada ya lo dice el aviso de arriba. */}
            {!ready && !branches.length ? (
              <p
                role="status"
                className={`mt-8 rounded-xl bg-white p-5 ${fallaDeEntrada ? "" : "aparece-si-tarda"}`}
              >
                {fallaDeEntrada
                  ? "No pudimos conectar con el servidor. Estamos probando de nuevo; no hace falta que recargues."
                  : "Cargando permisos de operación…"}
              </p>
            ) : null}
            {ready && (view === "Inicio" || homeVisited) ? (
              <div hidden={view !== "Inicio"}>
                <PantallaDeFondo
                  activa={view === "Inicio"}
                  clave={`home:${organizationId}:${branchId}`}
                >
                  <Home
                    canReadReports={permissionCodes.includes("REPORT_READ")}
                    key={`home:${organizationId}:${branchId}`}
                    active={view === "Inicio"}
                    branchName={
                      branches.find((item) => item.id === branchId)?.name ??
                      "Sucursal seleccionada"
                    }
                    onOpenSalesHistory={() => {
                      setSalesScreen("history");
                      setMessage(undefined);
                    }}
                    token={accessToken!}
                    organizationId={organizationId!}
                    branchId={branchId}
                    products={operationalProducts}
                    stock={stock}
                    revisionDeStock={revisionDeStock}
                    session={openSessions[0]}
                    cajaLeida={Boolean(cajaConfirmada)}
                    onNavigate={setPage}
                    canReadCatalog={permissionCodes.includes("CATALOG_READ")}
                    onVender={
                      permissionCodes.includes("SALE_MANAGE") &&
                      puedeVer("Ventas")
                        ? (productId) => {
                            // Se suma a la venta en curso, como el asistente.
                            setVentaDelAsistente({
                              clienteId: null,
                              renglones: [{ productId, quantity: 1 }],
                              avisos: [],
                            });
                            setSalesScreen("pos");
                            setPage("Ventas");
                          }
                        : undefined
                    }
                  />
                </PantallaDeFondo>
              </div>
            ) : null}
            {ready && view === "Productos" ? (
              <Products
                key={`products:${organizationId}:${branchId}`}
                knownProducts={organizationProducts}
                branchId={branchId}
                branchName={
                  branches.find((item) => item.id === branchId)?.name ??
                  "la sucursal seleccionada"
                }
                token={accessToken!}
                organizationId={organizationId!}
                products={products}
                revisionDeDatos={revisionDeDatos}
                stock={stock}
                canManage={administraCatalogo}
                canSeeCosts={permissionCodes.includes("COST_READ")}
                puedeCambiarMinimos={permissionCodes.includes(
                  "INVENTORY_MANAGE",
                )}
                puedeCargarStock={permissionCodes.includes("INVENTORY_MANAGE")}
                puedeCambiarPrecios={permissionCodes.includes("CATALOG_PRICE")}
                onCreateOffer={
                  permissionCodes.includes("OFFER_MANAGE")
                    ? (producto) => {
                        setOfertaParaProducto(producto);
                        setPage("Ofertas");
                      }
                    : undefined
                }
                done={() => void refresh()}
                error={setMessage}
              />
            ) : null}
            {ready && view === "Catálogo online" ? (
              <CatalogoOnlineWorkspace
                key={`catalogo:${organizationId}`}
                token={accessToken!}
                organizationId={organizationId!}
                branches={branches}
                canSeeOrders={permissionCodes.includes("SALE_READ")}
                canManageOrders={permissionCodes.includes("SALE_MANAGE")}
                canConfigure={permissionCodes.includes(
                  "CATALOGO_ONLINE_MANAGE",
                )}
                verTodasLasSucursales={permissionCodes.includes(
                  "CATALOGO_TODAS_SUCURSALES",
                )}
                juegosHabilitados={juegosHabilitados}
                canSeeMessages={puedeVerMensajes}
                mensajesSinLeer={mensajesSinLeer.chats}
                irAMensajes={irAMensajes}
                onIrAMensajesUsado={usarIrAMensajes}
                onError={setMessage}
              />
            ) : null}
            {/* Mensaje nuevo de una farmacia (DRO-39). */}
            {mensajesSinLeer.aviso ? (
              <AvisoPedidoNuevo
                titulo={mensajesSinLeer.aviso.titulo}
                mensaje={mensajesSinLeer.aviso.mensaje}
                icono={
                  <MessagesSquare
                    size={16}
                    aria-hidden="true"
                    className="shrink-0 text-teal-700"
                  />
                }
                onClose={mensajesSinLeer.cerrarAviso}
                onVer={() => {
                  verMensajes(mensajesSinLeer.aviso?.chatId);
                  mensajesSinLeer.cerrarAviso();
                }}
              />
            ) : null}
            {ready && view === "Preventa" ? (
              <PreventaWorkspace
                key={`preventa:${organizationId}`}
                token={accessToken!}
                organizationId={organizationId!}
                branches={branches}
                movil={false}
                onAbrirMovil={onAbrirPreventaMovil}
                nuevoPedidoPara={pedidoDelAsistente}
                onNuevoPedidoParaUsado={limpiarPedidoDelAsistente}
              />
            ) : null}
            {ready && view === "Pedidos" ? (
              <PedidosModulo
                key={`pedidos:${organizationId}`}
                token={accessToken!}
                organizationId={organizationId!}
                branches={branches}
                verTodasLasSucursales={permissionCodes.includes(
                  "CATALOGO_TODAS_SUCURSALES",
                )}
                pestana={pestanaPedidos}
                onPestana={(pestana) => {
                  setPestanaPedidos(pestana);
                  // La dirección queda en Pedidos aunque viniera de un módulo.
                  if (location.view !== "Pedidos") setPage("Pedidos");
                }}
                acceso={accesoPedidos}
                canManageCatalog={permissionCodes.includes("SALE_MANAGE")}
                preventaParaEditar={preventaParaEditar}
                onEditarPreventa={setPreventaParaEditar}
                onAbrirPreventaMovil={onAbrirPreventaMovil}
                juegosHabilitados={juegosHabilitados}
                nuevoPedidoPara={pedidoDelAsistente}
                onNuevoPedidoParaUsado={limpiarPedidoDelAsistente}
                mensajes={{
                  puedeVer: puedeVerMensajes,
                  sinLeer: mensajesSinLeer.chats,
                  ir: irAMensajes,
                  onIrUsado: usarIrAMensajes,
                }}
                onError={setMessage}
              />
            ) : null}
            {ready && view === "Ofertas" ? (
              <OfertasWorkspace
                key={`ofertas:${organizationId}:${branchId}`}
                token={accessToken!}
                organizationId={organizationId!}
                branchId={branchId}
                branches={branches}
                products={organizationProducts}
                revisionDeDatos={revisionDeDatos}
                stock={stock}
                canManage={permissionCodes.includes("OFFER_MANAGE")}
                canSeeCosts={permissionCodes.includes("COST_READ")}
                crearPara={ofertaParaProducto}
                onCrearParaUsado={limpiarOfertaParaProducto}
                ofertaNueva={ofertaDelAsistente}
                onOfertaNuevaUsada={limpiarOfertaDelAsistente}
                catalogoHabilitado={catalogoHabilitado}
                onError={setMessage}
              />
            ) : null}
            {ready && view === "Categorías y laboratorios" ? (
              <CatalogOptionsManager
                key={`catalog-options:${organizationId}`}
                token={accessToken!}
                organizationId={organizationId!}
                branchId={branchId}
                puedeAdministrar={administraCatalogo}
                onError={setMessage}
              />
            ) : null}
            {ready ? (
              <PriceListsWorkspace
                key={`price-lists:${organizationId}`}
                active={view === "Listas de precios"}
                precargar={veListas && sesionReal && enLinea}
                token={accessToken!}
                organizationId={organizationId!}
                products={organizationProducts}
                revisionDeDatos={revisionDeDatos}
                branchId={branchId}
                onError={setMessage}
                onEditProduct={setListEditingProduct}
                puedeRevisarPrecios={
                  (conMedicamentos || conBase) &&
                  permissionCodes.includes("CATALOG_PRICE")
                }
                onPreciosCambiados={() =>
                  void latestRefresh.current().catch(() => {})
                }
              />
            ) : null}
            {ready && view === "Listas de precios" && listEditingProduct ? (
              <Products
                key={`${branchId}:${listEditingProduct.id}`}
                branchId={branchId}
                branchName={
                  branches.find((item) => item.id === branchId)?.name ??
                  "la sucursal seleccionada"
                }
                token={accessToken!}
                organizationId={organizationId!}
                products={products}
                revisionDeDatos={revisionDeDatos}
                stock={stock}
                initialProduct={listEditingProduct}
                onEditorClose={() => setListEditingProduct(undefined)}
                done={() => void refresh()}
                error={setMessage}
              />
            ) : null}
            {ready && view === "Inventario" ? (
              <Inventory
                key={`inventory:${organizationId}:${branchId}`}
                inicio={inicioInventario}
                colaDelAsistente={colaDelAsistente}
                datoDeLaCola={datoDeLaCola}
                onPosicionCola={moverColaDelAsistente}
                puedeAjustar={permissionCodes.includes("INVENTORY_ADJUST")}
                token={accessToken!}
                organizationId={organizationId!}
                branchId={branchId}
                products={products}
                revisionDeDatos={revisionDeDatos}
                stock={stock}
                done={() => void refresh()}
                error={setMessage}
                onPurchase={(id) => {
                  setInitialPurchaseId(id);
                  setPage("Compras");
                }}
              />
            ) : null}
            {ready && (view === "Ventas" || salesVisited) ? (
              <PantallaDeFondo
                activa={view === "Ventas"}
                clave={`sales:${organizationId}:${branchId}`}
              >
                <Sales
                  key={`sales:${organizationId}:${branchId}`}
                  permisosVenta={{
                    descuento: permissionCodes.includes("SALE_DISCOUNT"),
                    aumento: permissionCodes.includes("SALE_PRICE_OVERRIDE"),
                    concepto: permissionCodes.includes("SALE_MANUAL_ITEM"),
                    fiado: permissionCodes.includes("SALE_ACCOUNT"),
                    anular: permissionCodes.includes("SALE_CANCEL"),
                    devolver: permissionCodes.includes("SALE_RETURN"),
                  }}
                  userKey={email}
                  allowWithoutSession={allowWithoutSession}
                  active={view === "Ventas"}
                  onPendingChange={setPendingSale}
                  token={accessToken!}
                  organizationId={organizationId!}
                  branchId={branchId}
                  products={operationalProducts}
                  revisionDeDatos={revisionDeDatos}
                  stock={stock}
                  session={saleSession}
                  cashChoiceRequired={openSessions.length > 1 && !saleSession}
                  salesScreen={salesScreen}
                  onSalesScreenChange={setSalesScreen}
                  canSeeCosts={permissionCodes.includes("COST_READ")}
                  canOpenBoxes={permissionCodes.includes("INVENTORY_MANAGE")}
                  canCreateProducts={administraCatalogo}
                  done={() => void refresh()}
                  error={setMessage}
                  cajero={displayName}
                  storeName={organizationName}
                  branchName={
                    branches.find((item) => item.id === branchId)?.name ?? ""
                  }
                  puntosHabilitados={puntosHabilitados}
                  premiosHabilitados={Boolean(
                    catalogoHabilitado && juegosHabilitados,
                  )}
                  ventaDelAsistente={ventaDelAsistente}
                  onVentaDelAsistenteUsada={olvidarVentaDelAsistente}
                  mercadoPago={mercadoPago}
                />
              </PantallaDeFondo>
            ) : null}
            {ready &&
            (view === "Caja" || visitedCashScope === accountsScope) ? (
              <PantallaDeFondo
                activa={view === "Caja"}
                clave={`cash:${organizationId}:${branchId}`}
              >
                <CashWorkspace
                  key={`cash:${organizationId}:${branchId}`}
                  active={view === "Caja"}
                  branchName={
                    branches.find((branch) => branch.id === branchId)?.name
                  }
                  toolbarTarget={cashToolbarTarget}
                  token={accessToken!}
                  organizationId={organizationId!}
                  branchId={branchId}
                  registers={registers}
                  openSessions={openSessions}
                  registerId={activeRegisterId}
                  onRegisterChange={chooseRegister}
                  session={cashSession}
                  cierreLocal={
                    organizationId
                      ? ultimoCierreLocal(
                          bandeja.deLaPc,
                          organizationId,
                          branchId,
                          activeRegisterId,
                        )
                      : undefined
                  }
                  ventasSinEnviar={
                    // De todos los usuarios de la PC: la plata ya está en el cajón.
                    // Proveedores, cuentas por pagar (SISTEMA-73), productos e
                    // inventario (SISTEMA-79) no mueven Caja.
                    bandeja.deLaPc.filter(
                      (venta) =>
                        venta.estado === "PENDIENTE" &&
                        venta.operacion !== "PROVEEDOR" &&
                        venta.operacion !== "PAGAR" &&
                        venta.operacion !== "CATALOGO" &&
                        venta.operacion !== "INVENTARIO" &&
                        venta.organizationId === organizationId &&
                        venta.branchId === branchId,
                    ).length
                  }
                  leida={cajaConfirmada}
                  done={() => refreshCash().catch(cajaSinRespuesta)}
                  error={setMessage}
                />
              </PantallaDeFondo>
            ) : null}
            {ready && view === "Clientes" ? (
              <CustomersWorkspace
                key={`customers:${organizationId}`}
                token={accessToken!}
                organizationId={organizationId!}
                branchId={branchId}
                puntos={
                  puntosHabilitados
                    ? {
                        puedeAjustar: permissionCodes.includes("POINTS_MANAGE"),
                      }
                    : undefined
                }
                altaDelAsistente={clienteDelAsistente}
                onAltaDelAsistenteUsada={limpiarClienteDelAsistente}
                products={products}
                {...(puedeVer("Mascotas")
                  ? {
                      onVerMascota: (id: string) => {
                        setMascotaParaVer(id);
                        setPage("Mascotas");
                      },
                    }
                  : {})}
              />
            ) : null}
            {ready && view === "Mascotas" ? (
              <MascotasWorkspace
                key={`mascotas:${organizationId}`}
                token={accessToken!}
                organizationId={organizationId!}
                branchId={branchId}
                {...(mascotaParaVer ? { mascotaInicial: mascotaParaVer } : {})}
                onMascotaInicialUsada={limpiarMascotaParaVer}
                empresa={
                  savedOrganizationName?.organizationId === organizationId
                    ? savedOrganizationName!.name
                    : (organizationName ?? "")
                }
                {...(permissionCodes.includes("SALE_MANAGE") &&
                puedeVer("Ventas")
                  ? {
                      onCobrar: (clienteId: string) => {
                        setVentaDelAsistente({
                          clienteId,
                          renglones: [],
                          avisos: [],
                        });
                        setSalesScreen("pos");
                        setPage("Ventas");
                      },
                    }
                  : {})}
              />
            ) : null}
            {ready &&
            (view === "Cuentas corrientes" ||
              visitedAccountsScope === accountsScope) ? (
              <PantallaDeFondo
                activa={view === "Cuentas corrientes"}
                clave={accountsScope}
              >
                <CustomerAccounts
                  key={accountsScope}
                  active={view === "Cuentas corrientes"}
                  toolbarTarget={accountToolbarTarget}
                  token={accessToken!}
                  organizationId={organizationId!}
                  branchId={branchId}
                  organizationName={
                    savedOrganizationName &&
                    savedOrganizationName.organizationId === organizationId
                      ? savedOrganizationName.name
                      : organizationName
                  }
                  branchName={
                    branches.find((item) => item.id === branchId)?.name
                  }
                  error={setMessage}
                  puedeCobrar={permissionCodes.includes("ACCOUNT_COLLECT")}
                  puedeConfigurar={permissionCodes.includes("ACCOUNT_MANAGE")}
                />
              </PantallaDeFondo>
            ) : null}
            {ready &&
            (view === "Proveedores" ||
              visitedSuppliersScope === organizationId) ? (
              <PantallaDeFondo
                activa={view === "Proveedores"}
                clave={`suppliers:${organizationId}`}
              >
                <SuppliersWorkspace
                  visible={view === "Proveedores"}
                  key={`suppliers:${organizationId}`}
                  token={accessToken!}
                  organizationId={organizationId!}
                  branchId={branchId}
                  altaDelAsistente={proveedorDelAsistente}
                  onAltaDelAsistenteUsada={limpiarProveedorDelAsistente}
                  puedeEditar={permissionCodes.includes("SUPPLIER_MANAGE")}
                  onCompra={
                    canOpenView("Compras", permissionCodes)
                      ? (id) => {
                          setInitialPurchaseId(id);
                          setPage("Compras");
                        }
                      : undefined
                  }
                  onDeuda={
                    canOpenView("Cuentas por pagar", permissionCodes)
                      ? (id) => {
                          setPayableInvoice({ id, conNota: false });
                          setPage("Cuentas por pagar");
                        }
                      : undefined
                  }
                />
              </PantallaDeFondo>
            ) : null}
            {accessToken && organizationId && view === "Organización" ? (
              <OrganizationWorkspace
                key={`organization:${organizationId}`}
                token={accessToken}
                organizationId={organizationId}
                tab={organizationTab}
                onTabChange={(tab) =>
                  setSearchParams(
                    workspaceLocation(searchParams, "Organización", tab),
                  )
                }
                onBranchesChange={applyBranches}
                onLogoSaved={() => setLogoRevision((value) => value + 1)}
                onNameChange={(name) =>
                  setSavedOrganizationName({ organizationId, name })
                }
                onUsers={() => openAdministration("users")}
                puedeFacturacion={permissionCodes.includes("FISCAL_MANAGE")}
                puedeMercadoPago={permissionCodes.includes(
                  "MERCADO_PAGO_MANAGE",
                )}
                stockMinimo={
                  permissionCodes.includes("INVENTORY_READ") ||
                  permissionCodes.includes("CATALOG_READ")
                    ? {
                        sucursales: branches,
                        sucursalActual: branchId,
                        puedeEditar:
                          permissionCodes.includes("INVENTORY_MANAGE"),
                      }
                    : undefined
                }
                redondeo={
                  permissionCodes.includes("CATALOG_READ")
                    ? {
                        sucursalActual: branchId,
                        puedeEditar: permissionCodes.includes("CATALOG_PRICE"),
                      }
                    : undefined
                }
                vistaPedidos={
                  catalogoHabilitado && preventaHabilitada
                    ? {
                        unificados: pedidosUnificados,
                        puedeCambiar: permissionCodes.includes(
                          "ORGANIZATION_MANAGE",
                        ),
                        onCambio: (unificados) =>
                          onPedidosUnificadosChange?.(unificados),
                      }
                    : undefined
                }
                puntos={
                  puntosHabilitados
                    ? {
                        puedeCambiar: permissionCodes.includes("POINTS_MANAGE"),
                        conCatalogo: catalogoHabilitado,
                      }
                    : undefined
                }
              />
            ) : null}
            {ready && view === "Administración" ? (
              <Administration
                key={administrationTab}
                token={accessToken!}
                organizationId={organizationId!}
                initialTab={administrationTab}
                onError={setMessage}
              />
            ) : null}
            {ready && view === "Tesorería" ? (
              <TesoreriaWorkspace
                key={`tesoreria:${email}:${organizationId}`}
                token={accessToken!}
                organizationId={organizationId!}
                permissionCodes={permissionCodes}
                onIrACaja={
                  canOpenView("Caja", permissionCodes)
                    ? () => volverA("Caja")
                    : undefined
                }
              />
            ) : null}
            {ready && view === "Contabilidad" ? (
              <ContabilidadWorkspace
                key={`contabilidad:${email}:${organizationId}`}
                token={accessToken!}
                organizationId={organizationId!}
                permissionCodes={permissionCodes}
              />
            ) : null}
            {ready && view === "Cuentas por pagar" ? (
              <SupplierPayablesWorkspace
                key={`payables:${email}:${organizationId}:${branchId}:${JSON.stringify(permissionCodes)}`}
                token={accessToken!}
                organizationId={organizationId!}
                branchId={branchId}
                branchName={
                  branches.find((b) => b.id === branchId)?.name ??
                  "Sucursal actual"
                }
                userKey={email}
                initialPurchaseId={payablePurchaseId}
                onInitialConsumed={consumePayablePurchase}
                initialInvoice={payableInvoice}
                onInitialInvoiceConsumed={consumePayableInvoice}
                onPurchase={(id) => {
                  setInitialPurchaseId(id);
                  setPage("Compras");
                }}
              />
            ) : null}
            {ready && view === "Compras" ? (
              <PurchasesWorkspace
                key={`purchases:${email}:${organizationId}:${branchId}`}
                inicio={inicioCompras}
                facturaDelAsistente={facturaDelAsistente}
                onFacturaDelAsistenteUsada={limpiarFacturaDelAsistente}
                token={accessToken!}
                organizationId={organizationId!}
                branchId={branchId}
                products={products}
                revisionDeDatos={revisionDeDatos}
                toolbarTarget={purchaseToolbarTarget}
                branchName={
                  branches.find((b) => b.id === branchId)?.name ??
                  "Sucursal actual"
                }
                branches={branches}
                userKey={email}
                canBuy={permissionCodes.includes("PURCHASE_MANAGE")}
                canReceiveGoods={permissionCodes.includes("PURCHASE_RECEIVE")}
                canRegisterDebt={permissionCodes.includes("PAYABLE_MANAGE")}
                stockLots={stock}
                onChanged={() => void refresh()}
                initialPurchaseId={initialPurchaseId}
                onInitialConsumed={consumeInitialPurchase}
                onCreateProduct={createProductForPurchase}
                onRegisterDebt={(id) => {
                  setPayablePurchaseId(id);
                  setPage("Cuentas por pagar");
                }}
                onCreditNote={(invoiceId) => {
                  setPayableInvoice({ id: invoiceId, conNota: true });
                  setPage("Cuentas por pagar");
                }}
              />
            ) : null}
            {ready && view === "Compras" && purchaseNewProduct ? (
              <Products
                key={`purchase-product:${purchaseNewProduct.key}`}
                branchId={branchId}
                branchName={
                  branches.find((item) => item.id === branchId)?.name ??
                  "la sucursal seleccionada"
                }
                token={accessToken!}
                organizationId={organizationId!}
                products={products}
                revisionDeDatos={revisionDeDatos}
                stock={stock}
                initialNewProduct={purchaseNewProduct.draft}
                onSaved={(id) => purchaseNewProduct.resolve(id)}
                onEditorClose={() => {
                  purchaseNewProduct.resolve();
                  setPurchaseNewProduct(undefined);
                }}
                done={() => void refresh()}
                error={setMessage}
              />
            ) : null}
            {ready && view === "Transferencias" ? (
              <Transfers
                key={`transferencias:${organizationId}:${branchId}`}
                token={accessToken!}
                organizationId={organizationId!}
                branchId={branchId}
                branches={branches}
                products={operationalProducts}
                revisionDeDatos={revisionDeDatos}
                sharedProducts={organizationProducts}
                stock={stock}
                alcance={alcance}
                done={() => void refresh()}
                onError={setMessage}
              />
            ) : null}
            {ready &&
            (view === "Reportes" || visitedReportsScope === organizationId) ? (
              <div hidden={view !== "Reportes"}>
                <PantallaDeFondo
                  activa={view === "Reportes"}
                  clave={`reports:${organizationId}`}
                >
                  <ReportsWorkspace
                    key={`reports:${organizationId}`}
                    active={view === "Reportes"}
                    token={accessToken!}
                    organizationId={organizationId!}
                    search={busquedaDeReportes ?? searchParams}
                    onSearchChange={setSearchParams}
                  />
                </PantallaDeFondo>
              </div>
            ) : null}
          </section>
        </div>
        {pendingSaleConfirmation ? (
          <PendingSaleConfirmDialog
            action={pendingSaleConfirmation.action}
            currentBranch={
              branches.find((branch) => branch.id === branchId)?.name ??
              "esta sucursal"
            }
            nextBranch={
              pendingSaleConfirmation.action === "branch"
                ? branches.find(
                    (branch) => branch.id === pendingSaleConfirmation.branchId,
                  )?.name
                : pendingSaleConfirmation.action === "empresa"
                  ? empresas.empresas.find(
                      ({ id }) => id === pendingSaleConfirmation.empresaId,
                    )?.nombre
                  : undefined
            }
            onCancel={() => setPendingSaleConfirmation(null)}
            onConfirm={() => {
              const confirmation = pendingSaleConfirmation;
              setPendingSaleConfirmation(null);
              if (confirmation.action === "branch")
                setBranchId(confirmation.branchId);
              else if (confirmation.action === "empresa")
                empresas.cambiar(confirmation.empresaId);
              else onLogout();
            }}
          />
        ) : null}
      </main>
    </ContextoDePantallas>
  );
}

/**
 * Inicio sin titileos (SISTEMA-133, de DRO-36 de la droguería): la entrada
 * animada corre una sola vez por carga de la página (también si Inicio se
 * vuelve a armar), y al volver se ve enseguida el último resumen de esa
 * sucursal mientras se actualiza por detrás.
 */
let inicioYaAnimado = false;

function Home({
  active,
  canReadReports,
  branchName,
  onOpenSalesHistory,
  token,
  organizationId,
  branchId,
  products,
  stock,
  revisionDeStock = 0,
  session,
  cajaLeida,
  onNavigate,
  canReadCatalog,
  onVender,
}: {
  active: boolean;
  canReadReports: boolean;
  canReadCatalog: boolean;
  /** Lleva un producto del buscador a Ventas; sin él no puede vender. */
  onVender?: (productId: string) => void;
  branchName: string;
  onOpenSalesHistory: () => void;
  token: string;
  organizationId: string;
  branchId: string;
  products: CatalogProduct[];
  stock: StockLot[];
  /** Sube al recargar el stock: las alertas se vuelven a pedir. */
  revisionDeStock?: number;
  session?: CashSession;
  /** Si la caja de la sucursal contestó. */
  cajaLeida: boolean;
  onNavigate: (view: View) => void;
}): ReactElement {
  const conMedicamentos = useModulo("MEDICAMENTOS");
  const conBase = useModulo("BASE_PVP");
  const { rubro } = useEmpresas();
  // Sólo quien puede verlo (otro usuario puede entrar en la misma pestaña).
  const memoria = useMemoriaDePantallas();
  const [ultimo, setUltimo] = useState<{
    memoria: typeof memoria;
    datos: ResumenDeInicio;
  }>();
  const summary = canReadReports
    ? ultimo && ultimo.memoria === memoria
      ? ultimo.datos
      : memoria?.inicio
    : undefined;
  const [summaryError, setSummaryError] = useState("");
  const { enLinea } = useConectividad();
  // La entrada animada, sólo la primera vez (SISTEMA-127): Inicio queda
  // montado y oculto, y al volver a mostrarse el navegador repite las
  // animaciones; parecía que la pantalla se recargaba.
  // Si Inicio se vuelve a armar, la entrada no se repite (SISTEMA-133).
  const [entradaHecha, setEntradaHecha] = useState(() => inicioYaAnimado);
  // Quien sale antes de que termine tampoco la ve de nuevo al volver
  // (SISTEMA-194).
  const [estabaALaVista, setEstabaALaVista] = useState(active);
  if (estabaALaVista !== active) {
    setEstabaALaVista(active);
    if (!active) setEntradaHecha(true);
  }
  useEffect(() => {
    if (entradaHecha) inicioYaAnimado = true;
    if (entradaHecha || !active) return;
    if (canReadReports && !summary && !summaryError) return;
    const timer = window.setTimeout(() => {
      inicioYaAnimado = true;
      setEntradaHecha(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [entradaHecha, active, canReadReports, summary, summaryError]);
  useEffect(() => {
    if (!active || !canReadReports) return;
    let current = true;
    let pendiente = true;
    if (enLinea && token !== TOKEN_SIN_CONEXION && memoria && !memoria.inicio) {
      void resumenReciente(organizationId, branchId)
        .then((datos) => {
          if (current && pendiente && datos) setUltimo({ memoria, datos });
        })
        .catch(() => {});
    }
    // Sin conexión: la copia del servidor con lo de esta PC (SISTEMA-86).
    void getResumenDeInicio(token, organizationId, branchId)
      .then((result) => {
        if (current) {
          pendiente = false;
          if (memoria) memoria.inicio = result;
          setUltimo({ memoria, datos: result });
          setSummaryError("");
        }
      })
      .catch((cause: unknown) => {
        pendiente = false;
        if (current) {
          setUltimo(undefined);
          setSummaryError(
            cause instanceof SinConexionError
              ? cause.message
              : "No se pudo actualizar el resumen. Los datos visibles corresponden a la última consulta.",
          );
        }
      });
    return () => {
      current = false;
    };
  }, [
    active,
    branchId,
    canReadReports,
    organizationId,
    token,
    enLinea,
    memoria,
  ]);
  // Alertas de inventario contadas por el servidor (SISTEMA-177), con copia
  // en la PC para verlas sin conexión. Sólo si nunca se pudieron pedir, se
  // cuentan con lo que tiene la pantalla.
  const [metricasDelServidor, setMetricasDelServidor] = useState<Record<
    CatalogMetricKey,
    number
  > | null>(null);
  useEffect(() => {
    if (!active) return;
    let current = true;
    void metricasDeProductos(token, organizationId, branchId)
      .then((valor) => {
        if (!current) return;
        if (memoria) memoria.productos.metricas.datos = valor;
        setMetricasDelServidor(valor);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [active, token, organizationId, branchId, revisionDeStock, memoria]);
  const minimoDe = useMinimoDe();
  // Sin respuesta ni copia armada todavía no se sabe: "—" y no "Sin productos"
  // (SISTEMA-194).
  const copiaArmada = useCopiaDeTrabajo() === "lista";
  const alertasDeInventario = useMemo(
    () =>
      metricasDelServidor ??
      (copiaArmada || products.length
        ? catalogMetricCounts(products, stock, minimoDe)
        : undefined),
    [metricasDelServidor, copiaArmada, products, stock, minimoDe],
  );
  // Memorizado (SISTEMA-180): Inicio queda montado aunque no se vea y esto
  // creaba dos fechas por lote en cada dibujo de cualquier pantalla.
  // Con conexión (SISTEMA-180) la pantalla no tiene el stock entero: los
  // cuenta el servidor en el resumen (también en su copia sin conexión).
  const expiringLocal = useMemo(() => {
    const limite = Date.now() + 90 * 86400000;
    return stock.filter(
      (lot) =>
        lot.quantity > 0 &&
        lot.expiresAt &&
        new Date(lot.expiresAt).getTime() < limite,
    ).length;
  }, [stock]);
  const expiring = summary?.expiringLots ?? expiringLocal;
  const metrics = [
    {
      label: "Ventas de hoy",
      value: summary ? money(summary.salesTodayMinor) : "—",
      help: summary
        ? `${summary.salesTodayCount} comprobantes emitidos`
        : "Actualizando actividad",
      tone: "bg-teal-50 text-teal-700",
    },
    {
      label: "Stock disponible",
      value: summary ? String(summary.stockUnits) : "—",
      help: `${summary?.stockLots ?? stock.length} lotes con trazabilidad`,
      tone: "bg-sky-50 text-sky-700",
    },
    {
      label: "Compras pendientes",
      value: summary ? String(summary.pendingPurchases) : "—",
      help: "Para recibir o revisar",
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "Caja",
      value: session ? "Abierta" : "Cerrada",
      help: session
        ? "Sesión operativa activa"
        : "Abrí una sesión para efectivo",
      tone: session
        ? "bg-emerald-50 text-emerald-700"
        : "bg-slate-100 text-slate-600",
    },
  ];
  const dashboardV2Enabled = Boolean(onNavigate);
  if (dashboardV2Enabled) {
    // Sin conexión el resumen no llega: nada de esqueletos ni animaciones.
    const summaryLoading =
      enLinea && canReadReports && !summary && !summaryError;
    return (
      <div
        data-resumen={
          summary ? (summary.preliminar ? "previo" : "confirmado") : "pendiente"
        }
        className={`dashboard-home relative space-y-3 pb-2 ${enLinea && !entradaHecha ? "dashboard-animado" : ""}`}
      >
        {summaryError && (
          <p role="status" className="text-xs text-amber-700">
            {summaryError}
          </p>
        )}
        {summary?.preliminar && (
          // Flota sobre el margen: al irse no corre las tarjetas.
          <p
            role="status"
            className="aparece-si-tarda pointer-events-none absolute -top-2.5 right-3 z-10 rounded-full border border-marca-908 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-marca-535 shadow-sm"
          >
            Actualizando el resumen guardado a las{" "}
            {new Date(summary.preliminar).toLocaleTimeString("es-AR", {
              hour: "2-digit",
              minute: "2-digit",
            })}
            …
          </p>
        )}
        {summary?.guardadaEl ? (
          <p role="status" className="text-xs text-amber-700">
            Sin conexión: ventas de otras PCs hasta las{" "}
            {new Date(summary.guardadaEl).toLocaleTimeString("es-AR", {
              timeZone: "America/Argentina/Buenos_Aires",
              hour: "2-digit",
              minute: "2-digit",
              hourCycle: "h23",
            })}
            . Las de esta PC ya están sumadas.
          </p>
        ) : null}
        <div className="dashboard-entrada relative max-sm:[&_.dashboard-welcome]:pt-10">
          <div className="absolute right-0 top-0 z-20">
            <DashboardDate />
          </div>
          <DashboardWelcome
            branchName={branchName}
            conMedicamentos={conMedicamentos}
            rubro={rubro}
          />
        </div>
        {/* Por encima de las tarjetas de abajo: el menú de "Fuente" se abre
            sobre ellas (la entrada animada arma capas separadas). */}
        {!conMedicamentos && !conBase && canReadCatalog && (
          <div
            className="dashboard-entrada relative z-30"
            style={{ "--orden": 1 } as CSSProperties}
          >
            <DashboardProductSearch
              key={organizationId}
              active={active}
              token={token}
              organizationId={organizationId}
              branchId={branchId}
              products={products}
              stock={stock}
              revisionDeStock={revisionDeStock}
              onVender={onVender}
            />
          </div>
        )}
        {(conMedicamentos || conBase) && (
          <div
            className="dashboard-entrada relative z-30"
            style={{ "--orden": 1 } as CSSProperties}
          >
            <DashboardMedicineSearch
              key={organizationId}
              token={token}
              organizationId={organizationId}
              branchId={branchId}
            />
          </div>
        )}
        <DashboardOverview
          metrics={dashboardMetrics(summary, session, cajaLeida)}
          salesTrend={summary?.salesTrend}
          loading={summaryLoading}
        />
        <div
          className="dashboard-entrada grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"
          style={{ "--orden": 8 } as CSSProperties}
        >
          <DashboardInventoryAlerts
            counts={alertasDeInventario}
            onNavigate={onNavigate}
          />
          <DashboardRecentSales
            active={active}
            token={token}
            organizationId={organizationId}
            branchId={branchId}
            onOpenHistory={onOpenSalesHistory}
            skeleton={enLinea}
          />
        </div>
      </div>
    );
  }
  return (
    <div className="mt-8 space-y-5">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <article
            key={metric.label}
            className="inventory-side-form border bg-white p-5"
          >
            <span
              className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-semibold ${metric.tone}`}
            >
              {metric.label}
            </span>
            <p className="mt-4 text-2xl font-semibold tracking-tight">
              {metric.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{metric.help}</p>
          </article>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
        <section className="border bg-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Estado operativo</h2>
              <p className="mt-1 text-sm text-slate-500">
                Alertas que conviene atender en la sucursal.
              </p>
            </div>
            <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700">
              Actualizado
            </span>
          </div>
          <div className="mt-5 divide-y">
            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <p className="font-medium">Vencimientos próximos</p>
                <p className="text-sm text-slate-500">
                  Lotes que vencen dentro de los próximos 90 días.
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-sm font-semibold ${expiring ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"}`}
              >
                {expiring} lote{expiring === 1 ? "" : "s"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <p className="font-medium">Sesiones de caja</p>
                <p className="text-sm text-slate-500">
                  Controlá los movimientos de efectivo durante el turno.
                </p>
              </div>
              <span className="text-sm font-medium text-slate-700">
                {summary?.openCashSessions ?? (session ? 1 : 0)} abierta
                {(summary?.openCashSessions ?? (session ? 1 : 0)) === 1
                  ? ""
                  : "s"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <p className="font-medium">Inventario trazable</p>
                <p className="text-sm text-slate-500">
                  Cada salida se descuenta por lote y vencimiento (FEFO).
                </p>
              </div>
              <span className="text-sm font-medium text-teal-700">
                {summary?.stockLots ?? stock.length} lotes
              </span>
            </div>
          </div>
        </section>
        <section className="border bg-white p-6">
          <h2 className="font-semibold">Accesos rápidos</h2>
          <p className="mt-1 text-sm text-slate-500">
            Continuá con la operación diaria.
          </p>
          <div className="mt-5 space-y-3">
            <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-4">
              <p className="font-medium text-teal-950">Nueva venta</p>
              <p className="mt-1 text-sm text-teal-800">
                Buscá, agregá productos y cobrá en una sola pantalla.
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 p-4">
              <p className="font-medium">Recepción de mercadería</p>
              <p className="mt-1 text-sm text-slate-500">
                Registrá lote, vencimiento y costo para actualizar el stock.
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 p-4">
              <p className="font-medium">Transferencias</p>
              <p className="mt-1 text-sm text-slate-500">
                Prepará y seguí los envíos entre sucursales.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function ContextoDePantallas({
  value,
  memoria,
  children,
}: {
  value: MinimoDe;
  memoria: MemoriaDePantallas;
  children: ReactNode;
}) {
  return (
    <Contexto.Provider value={memoria}>
      <MinimosDeStockContext.Provider value={value}>
        {children}
      </MinimosDeStockContext.Provider>
    </Contexto.Provider>
  );
}

function Products({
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
  puedeCambiarPrecios = false,
  onCreateOffer,
}: {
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
  const [tallesNuevos, setTallesNuevos] = useState(MODELO_VACIO);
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
  // Costo a mano mientras no hay compras e IVA del producto (SISTEMA-132).
  const [manualCost, setManualCost] = useState("");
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
  // Precio que sigue al padrón. Se puede editar igual: queda manual y la
  // actualización automática ya no lo cambia (SISTEMA-103).
  const priceSynced =
    isMedication &&
    (saleUnit === "BOX" || fractionEnabled) &&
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
  const referencePriceMinor =
    selectedReference?.priceMinor ??
    editingProduct?.externalReferencePriceMinor ??
    null;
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
      // Costo a mano, sólo mientras el producto no tiene compras (SISTEMA-132).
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
          throw new Error("Elegí los talles o los colores del producto.");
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
            ...(priceManual !== (editingProduct.priceManual ?? false)
              ? { priceManual }
              : {}),
            ...(canSeeCosts &&
            !lastCosts.has(editingProduct.id) &&
            String(manualCostMinor ?? "") !==
              (editingProduct.manualCostMinor ?? "")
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
            priceMinor:
              !fractionEnabled && (selectedReference || !priceLocked)
                ? Math.round(Number(price) * 100)
                : undefined,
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
            isMedication,
            ...(isMedication && isGeneric ? { isGeneric: true } : {}),
            ...(!isMedication && sinLote ? { sinLote: true } : {}),
            ...(!isMedication && sinVencimiento
              ? { sinVencimiento: true }
              : {}),
            ...fractionInput,
            ...splitInput,
            ...(priceManual ? { priceManual: true } : {}),
            ...(canSeeCosts && manualCostMinor !== null
              ? { manualCostMinor }
              : {}),
            vatRate: ivaElegido,
            imageDataUrl: fotoPrincipal,
            name,
            priceMinor: fractionEnabled
              ? Number(fractionResult)
              : Math.round(Number(price) * 100),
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
    setManualCost("");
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
    setManualCost(
      product.manualCostMinor == null
        ? ""
        : String(Number(product.manualCostMinor) / 100),
    );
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
    averiguarStock(product.id);
  };
  // ¿Tiene stock en la sucursal? Lo de la página ya se sabe; el que se abrió
  // con un código se pregunta. Si no se pudo saber, no se ofrece cargarlo.
  const averiguarStock = (id: string) => {
    fichaPedida.current = id;
    const ultimoCosto = lastCosts.get(id);
    setStockInicial({
      ...STOCK_INICIAL_VACIO,
      costo:
        canSeeCosts && ultimoCosto !== undefined
          ? aTextoDeImporte(ultimoCosto)
          : "",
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
  const lastCosts = useMemo(
    () =>
      new Map(
        costs?.products
          .filter((item) => BigInt(item.unitCostMinor) > 0n)
          .map((item) => [item.productId, item.unitCostMinor]),
      ),
    [costs],
  );
  // Con compras, el Costo de arriba es el de la última y no se escribe: el de
  // estas unidades se pone en la sección, ya con ése puesto (SISTEMA-205).
  const pideCostoDelStock =
    !canSeeCosts || Boolean(editingProduct && lastCosts.has(editingProduct.id));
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
            cargarEtiquetas={(soloConStock) =>
              enServidor
                ? etiquetasDelServidor({
                    token,
                    organizationId,
                    branchId,
                    conStock: soloConStock,
                  })
                : Promise.resolve(
                    etiquetasDeLaPc(products, stockForProduct, soloConStock),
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
                          {lastCosts.has(product.id) ? (
                            money(lastCosts.get(product.id)!)
                          ) : product.manualCostMinor ? (
                            // Sin compras, el costo cargado a mano (SISTEMA-132).
                            <>
                              {money(product.manualCostMinor)}
                              <span className="mt-0.5 block text-xs font-normal text-slate-500">
                                A mano
                              </span>
                            </>
                          ) : (
                            "—"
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
            className={`m-auto ${conTalles ? "w-[min(1180px,calc(100vw-2rem))]" : "w-[min(960px,calc(100vw-2rem))]"} max-h-[calc(100dvh-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-velo/35`}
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
                      className="relative h-6 w-11 shrink-0 rounded-full bg-slate-200 transition before:absolute before:left-1 before:top-1 before:size-4 before:rounded-full before:bg-white before:shadow-sm before:transition-transform peer-checked:bg-marca-535 peer-checked:before:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500 peer-focus-visible:ring-offset-2"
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
                  key={retailLinkSearchRevision}
                  title={
                    editingProduct?.externalReferenceName
                      ? "Cambiar vinculación"
                      : "Buscar producto"
                  }
                  defaultOpen={!editingProduct || retailLinkSearchRevision > 0}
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
                            <span aria-hidden="true" className="text-teal-700">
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
                                buscá abajo el medicamento nacional por nombre o
                                por código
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
                            apretar <strong>Guardar y asociar código</strong> el
                            envase importado queda como código equivalente de “
                            {importLinkTarget.name}”; no se crea otro producto.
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
                      onImported={searchedOwner ? undefined : startImportedLink}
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
                        if (optionCreateLock.current || productSaveLock.current)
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
                          fields.categoryId = classification?.categoryId ?? "";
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
                          setCategoryId((value) => value || fields.categoryId);
                          setDescription(
                            (value) => value || fields.description,
                          );
                          if (!fotosDelProducto && candidate.image?.data_url) {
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
                                        .join(" · ") || "Sin detalle adicional"}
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
                                          : medicineSources[reference.source])}
                                    </span>
                                    <span className="hidden text-[10px] text-slate-500">
                                      Catálogo interno
                                    </span>
                                  </span>
                                </button>
                                <MedicineReferenceNote reference={reference} />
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
                                (costoMinor ? aTextoDeImporte(costoMinor) : ""),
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
                        conTalles ? "Ej. Body manga larga" : t("Ej. Actron 600")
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
                    {!isMedication && externalFilled.current && !categoryId && (
                      <p
                        className="order-last text-xs text-amber-700 sm:col-span-full"
                        role="status"
                      >
                        Elegí una categoría: la ficha encontrada no tiene una
                        coincidencia clara con tus categorías actuales.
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
                      <div>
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
                          onChange={(value) => {
                            setPrice(value);
                            // Cambiarlo en un vinculado lo deja fijo a mano.
                            if (priceLocked) setPriceManual(true);
                          }}
                          placeholder="Ej. 9900"
                          labelClassName="mt-0 text-xs font-semibold text-slate-600"
                          className="h-10 rounded-md border-slate-300 !text-sm placeholder:text-slate-400"
                        />
                        {priceSynced && !fractionEnabled && (
                          <p className="mt-1 text-xs text-slate-500">
                            {priceFrozen ? (
                              "No se actualiza solo: no está en el padrón oficial. Cargá el precio cuando cambie."
                            ) : priceManual ? (
                              <>
                                Precio manual: no se actualiza solo.{" "}
                                <button
                                  type="button"
                                  className="font-medium text-teal-700 underline-offset-2 hover:underline"
                                  onClick={() => {
                                    setPriceManual(false);
                                    if (referencePriceMinor != null)
                                      setPrice(
                                        String(
                                          Number(referencePriceMinor) / 100,
                                        ),
                                      );
                                  }}
                                >
                                  Volver al automático
                                </button>
                              </>
                            ) : (
                              "Se actualiza solo con el padrón. Si lo cambiás, queda fijo."
                            )}
                          </p>
                        )}
                      </div>
                      {canSeeCosts && (
                        <ProductoCosto
                          precioMinor={
                            fractionEnabled
                              ? fractionResult === null
                                ? null
                                : BigInt(fractionResult)
                              : importeACentavos(price)
                          }
                          costoUltimaCompra={
                            editingProduct
                              ? (lastCosts.get(editingProduct.id) ?? null)
                              : null
                          }
                          costoManual={manualCost}
                          onCostoManual={setManualCost}
                          onPrecio={(value) => {
                            setPrice(value);
                            // Como escribir el precio: en un vinculado queda fijo.
                            if (priceLocked) setPriceManual(true);
                          }}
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
                              className="relative h-6 w-11 rounded-full bg-slate-200 transition before:absolute before:left-1 before:top-1 before:h-4 before:w-4 before:rounded-full before:bg-white before:shadow-sm before:transition-transform peer-checked:bg-marca-550 peer-checked:before:translate-x-5"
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
                      <Shirt size={17} className="text-teal-700" aria-hidden />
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
                      pideUnidades={puedeCargarStock}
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
                    key={editingProduct?.id ?? newFormRevision}
                    {...(editingProduct
                      ? {
                          titulo: "Cargar stock",
                          ayuda: `Sin stock en ${branchName}`,
                        }
                      : {})}
                    token={token}
                    organizationId={organizationId}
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
                <DescripcionDelCatalogo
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
                        ...(editingProduct?.barcodes.map((item) => item.code) ??
                          []),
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
          disabled={priceLocked}
          type="number"
          value={price}
          onChange={setPrice}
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

function Inventory({
  inicio,
  revisionDeDatos,
  token,
  organizationId,
  branchId,
  products: productosCompletos,
  stock: stockCompleto,
  done,
  error,
  onPurchase,
  colaDelAsistente,
  datoDeLaCola,
  onPosicionCola,
  puedeAjustar = true,
}: {
  /** Cambia cuando la copia de la PC trae otro catálogo o stock (SISTEMA-180). */
  revisionDeDatos?: string;
  inicio: InicioInventario;
  /** Ajustar stock con su propio permiso (SISTEMA-152). */
  puedeAjustar?: boolean;
  token: string;
  organizationId: string;
  branchId: string;
  products: CatalogProduct[];
  stock: StockLot[];
  done: () => void;
  error: (value: string) => void;
  onPurchase: (id: string) => void;
  /**
   * Lo que leyó el asistente de un archivo (DRO-47): se carga de a un
   * producto en «Ajustar» o «Recibir» y, al registrarlo, pasa al siguiente.
   */
  colaDelAsistente?: ColaDelAsistente;
  /** Un dato que el usuario completó por el chat (lote, vencimiento…). */
  datoDeLaCola?: DatoDeLaColaAplicado;
  /** Pasa a otro producto de la lista; null: la lista terminó. */
  onPosicionCola?: (posicion: number | null) => void;
}): ReactElement {
  const [inventoryFilters, setInventoryFilters] = useState(
    () => eleccionDeInventario(inicio).filtros,
  );
  const [stockPageNumber, setStockPageNumber] = useState(
    () => eleccionDeInventario(inicio).numero,
  );
  useEffect(() => {
    inicio.elegido = { filtros: inventoryFilters, numero: stockPageNumber };
  }, [inicio, inventoryFilters, stockPageNumber]);
  // Catálogo de trabajo (SISTEMA-177): con conexión, Inventario no usa el
  // catálogo ni el stock enteros; la tabla viene paginada del servidor y los
  // formularios buscan en él. Sin conexión, lo que tiene la PC, como antes.
  const origen = useOrigenDeDatos(token);
  const [anterior] = useState(() =>
    origen.delServidor ? inicio.ultima : undefined,
  );
  const inicial = anterior?.pagina;
  const trabajo = useCatalogoDeTrabajo({
    token,
    organizationId,
    branchId,
    recarga: revisionDeDatos ?? stockCompleto,
    activo: origen.pedir,
    inicial,
    recordar: "inventario",
  });
  const minimoDe = useMinimoDe();
  const [local, setLocal] = useState<{
    products: CatalogProduct[];
    stock: StockLot[];
    minimoDe: ReturnType<typeof useMinimoDe>;
    datos: ReturnType<typeof prepararInventario>;
  }>();
  const localListo =
    local?.products === productosCompletos &&
    local.stock === stockCompleto &&
    local.minimoDe === minimoDe;
  const [paginaDelServidor, setPaginaDelServidor] = useState<{
    ids: string[];
    total: number;
    clave: string;
    /** Con qué se pidió: la página anterior no se filtra con lo nuevo. */
    filtros: InventoryFilters;
  } | null>(() =>
    // Con los filtros con que se pidió: si se fue antes de la respuesta, los
    // recién escritos son otros y su página se pide al entrar.
    anterior
      ? {
          ids: anterior.pagina.productos.map((p) => p.id),
          total: anterior.pagina.total,
          filtros: anterior.filtros,
          clave: claveDePagina(anterior.filtros, anterior.numero),
        }
      : null,
  );
  const paginaAlDia =
    paginaDelServidor?.clave ===
    claveDePagina(inventoryFilters, stockPageNumber);
  // Al cortarse internet sigue la página del servidor hasta que la copia de la
  // PC está armada y ordenada: la tabla no se vacía en el medio (SISTEMA-194).
  const inventarioEnLinea = localListo
    ? origen.delServidor && paginaAlDia
    : origen.delServidor || paginaDelServidor !== null;
  const products = inventarioEnLinea ? trabajo.productos : productosCompletos;
  const stock = inventarioEnLinea ? trabajo.lotes : stockCompleto;
  const filtrosDelServidor = useDeferredValue(inventoryFilters);
  const { agregarConLotes } = trabajo;
  const filtrosAnteriores = useRef<InventoryFilters | undefined>(undefined);
  const [errorPagina, setErrorPagina] = useState("");
  const [reintentos, setReintentos] = useState(0);
  useEffect(() => {
    if (!origen.pedir) return;
    const controlador = new AbortController();
    const filtros = filtrosDelServidor;
    const demora = demoraInventario(filtrosAnteriores.current, filtros);
    filtrosAnteriores.current = filtros;
    const cargar = () => {
      setErrorPagina("");
      void pedirPaginaInventario(
        token,
        organizationId,
        branchId,
        filtros,
        stockPageNumber,
        controlador.signal,
      )
        .then((pagina) => {
          if (controlador.signal.aborted) return;
          const ultima = Math.max(1, Math.ceil(pagina.total / 10));
          if (stockPageNumber > ultima) {
            setStockPageNumber(ultima);
            return;
          }
          recordarInventario(
            inicio,
            filtros,
            stockPageNumber,
            pagina,
            revisionDeDatos ?? "",
          );
          agregarConLotes(pagina.productos, pagina.lotes);
          setPaginaDelServidor({
            ids: pagina.productos.map((p) => p.id),
            total: pagina.total,
            clave: claveDePagina(filtros, stockPageNumber),
            filtros,
          });
        })
        .catch((causa: unknown) => {
          // Un corte ya lo avisa el cartel de conexión: se sigue con lo último.
          if (
            !controlador.signal.aborted &&
            !(causa instanceof SinConexionError)
          )
            setErrorPagina("No se pudo actualizar el inventario. Reintentá.");
        });
    };
    const temporizador = demora ? window.setTimeout(cargar, demora) : undefined;
    if (!demora) cargar();
    return () => {
      window.clearTimeout(temporizador);
      controlador.abort();
    };
  }, [
    origen.pedir,
    filtrosDelServidor,
    stockPageNumber,
    token,
    organizationId,
    branchId,
    revisionDeDatos,
    agregarConLotes,
    inicio,
    reintentos,
  ]);
  // Mientras se escribe en un selector de producto, se busca en el servidor
  // y lo encontrado entra al catálogo de trabajo (y a las opciones).
  const buscarProducto = useBuscarAlEscribir(
    origen.pedir ? (texto) => trabajo.buscar(texto) : undefined,
  );
  const buscarConStock = useBuscarAlEscribir(
    origen.pedir
      ? (texto) => trabajo.buscar(texto, { stock: "available" })
      : undefined,
  );
  // Las mismas opciones que la tabla (SISTEMA-180): armarlas tres veces era
  // la mitad de lo que tardaba abrir Inventario sin internet.
  const vacio = useMemo(() => prepararInventario([], []), []);
  useEffect(() => {
    if (origen.delServidor) {
      if (!origen.conCopia) setLocal(undefined);
      return;
    }
    setErrorPagina("");
    const controlador = new AbortController();
    void prepararInventarioLocal(
      productosCompletos,
      stockCompleto,
      minimoDe,
      controlador.signal,
    )
      .then((datos) => {
        if (!controlador.signal.aborted)
          setLocal({
            products: productosCompletos,
            stock: stockCompleto,
            minimoDe,
            datos,
          });
      })
      .catch(() => {
        if (!controlador.signal.aborted)
          setErrorPagina("No se pudo preparar el inventario de la PC.");
      });
    return () => controlador.abort();
  }, [
    origen.delServidor,
    origen.conCopia,
    productosCompletos,
    stockCompleto,
    minimoDe,
  ]);
  const inventarioPreparado =
    !inventarioEnLinea && local && localListo ? local.datos : vacio;
  const preparando = !inventarioEnLinea && inventarioPreparado === vacio;
  const productOptions = useMemo(
    () => (preparando ? [] : products.map(opcionDeProducto)),
    [preparando, products],
  );
  const stockProductOptions = useMemo(
    () =>
      inventarioEnLinea
        ? inventoryStockProductOptions(products, stock)
        : inventarioPreparado.entries
            .filter((e) => inventarioPreparado.groups.has(e.id))
            .map((e) => e.option),
    [inventarioEnLinea, inventarioPreparado, products, stock],
  );
  const filtrosDiferidos = useDeferredValue(inventoryFilters);
  // Los textos de búsqueda, normalizados en un momento libre y no en la
  // primera letra; de a 2.000, sólo con el tiempo libre del navegador.
  useEffect(() => {
    const listas = [
      inventarioPreparado.options,
      productOptions,
      stockProductOptions,
    ];
    let lista = 0;
    let desde = 0;
    return enRatosLibres((libre) => {
      do {
        const actual = listas[lista];
        if (!actual) return false;
        prepararTextos(actual, desde, desde + 2000);
        desde += 2000;
        if (desde >= actual.length) {
          lista += 1;
          desde = 0;
        }
      } while (libre && libre.timeRemaining() > 5);
      return true;
    });
  }, [inventarioPreparado, productOptions, stockProductOptions]);
  const stockRows = useMemo(
    () => filasDeInventario(inventarioPreparado, filtrosDiferidos),
    [inventarioPreparado, filtrosDiferidos],
  );
  // Con conexión, las filas de la página del servidor, armadas con las mismas
  // reglas (lotes visibles, estado) cuando llegaron sus lotes.
  const filasAnteriores = useRef<ReturnType<typeof filasDeInventario>>([]);
  const filasDelServidor = useMemo(() => {
    if (!paginaDelServidor) return filasAnteriores.current;
    if (!paginaDelServidor.ids.every((id) => trabajo.listo(id)))
      return filasAnteriores.current;
    const ids = new Set(paginaDelServidor.ids);
    const orden = new Map(paginaDelServidor.ids.map((id, i) => [id, i]));
    const filas = filasDeInventario(
      prepararInventario(
        products.filter((p) => ids.has(p.id)),
        stock.filter((lote) => ids.has(lote.productId)),
        undefined,
        minimoDe,
      ),
      paginaDelServidor.filtros,
    ).sort(
      (a, b) => (orden.get(a.productId) ?? 0) - (orden.get(b.productId) ?? 0),
    );
    filasAnteriores.current = filas;
    return filas;
  }, [paginaDelServidor, trabajo, products, stock, minimoDe]);
  const stockPage = inventarioEnLinea
    ? {
        total: paginaDelServidor?.total ?? 0,
        lots: filasDelServidor.reduce(
          (suma, fila) => suma + fila.lots.length,
          0,
        ),
        totalPages: Math.max(
          1,
          Math.ceil((paginaDelServidor?.total ?? 0) / 10),
        ),
        currentPage: stockPageNumber,
        rows: filasDelServidor,
      }
    : inventoryPage(stockRows, stockPageNumber);
  // Todavía no llegó nada: se guarda el lugar, sin decir que está vacío.
  const inventarioSinDatos = inventarioEnLinea
    ? !paginaDelServidor
    : preparando || origen.sinDatos;
  const claveDeFilas = `inventario:${organizationId}:${branchId}`;
  // Los filtros de lo que se ve: mientras llega lo nuevo, los de antes. Con los
  // recién escritos las filas se recortaban y el cartel de vacío cambiaba hasta
  // que contestaba el servidor (SISTEMA-194).
  const filtrosALaVista = inventarioEnLinea
    ? (paginaDelServidor?.filtros ?? inventoryFilters)
    : filtrosDiferidos;
  const conFiltros = Object.values(filtrosALaVista).some(Boolean);
  useEffect(() => {
    if (!inventarioSinDatos && !conFiltros)
      recordarFilas(claveDeFilas, stockPage.total);
  }, [claveDeFilas, inventarioSinDatos, conFiltros, stockPage.total]);
  const filterInventory = (filters: InventoryFilters) => {
    setInventoryFilters(filters);
    setStockPageNumber(1);
  };
  // El movimiento a medio cargar queda al ir a otra pantalla (SISTEMA-194).
  const [productId, setProductId] = useEnPantalla(
    "inventario.recibir.producto",
    "",
  );
  const [inventoryMode, setInventoryMode] = useEnPantalla<
    "receive" | "adjust" | "return"
  >("inventario.modo", "receive");
  // Abrir cajas (SISTEMA-103).
  const [splitLot, setSplitLot] = useState<StockLot | null>(null);
  const splitProduct = splitLot
    ? productoPorId(products, splitLot.productId)
    : undefined;
  const [scannedCode, setScannedCode] = useEnPantalla("inventario.codigo", "");
  const [scanStatus, setScanStatus] = useState("");
  const [scanError, setScanError] = useState(false);
  const [receiveSupplierId, setReceiveSupplierId] = useEnPantalla(
    "inventario.recibir.proveedor",
    "",
  );
  const [lotNumber, setLotNumber] = useEnPantalla(
    "inventario.recibir.lote",
    "",
  );
  const [quantity, setQuantity] = useEnPantalla(
    "inventario.recibir.cantidad",
    "",
  );
  const [cost, setCost] = useEnPantalla("inventario.recibir.costo", "");
  // Costo cargado a mano en Productos (SISTEMA-132): se propone al recibir un
  // producto que nunca tuvo ingresos en la sucursal.
  const [costFromProduct, setCostFromProduct] = useState<string | null>(null);
  useEffect(() => {
    setCostFromProduct(null);
    const candidato = costoManualParaRecibir(
      productoPorId(products, productId),
      stock,
    );
    if (!candidato) return;
    let current = true;
    // Un lote vacío no está en el stock: los costos dicen si hubo ingresos.
    // Sólo los de este producto (SISTEMA-177); sin conexión, la copia de la PC.
    void costosDeProductos(token, organizationId, branchId, [productId])
      .catch((causa: unknown) =>
        causa instanceof SinConexionError
          ? getInventoryCosts(token, organizationId, branchId)
          : Promise.reject(causa),
      )
      .then((costos) =>
        costos.products.some((item) => item.productId === productId),
      )
      .catch(() => false)
      .then((tuvoIngresos) => {
        if (!current || tuvoIngresos) return;
        setCost((actual) =>
          actual ? actual : formatAmountTyping(lotCostInput(candidato)),
        );
        setCostFromProduct(candidato);
      });
    return () => {
      current = false;
    };
  }, [productId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [expiresAt, setExpiresAt] = useEnPantalla(
    "inventario.recibir.vence",
    "",
  );
  // Lo que el producto no lleva no se pide (SISTEMA-183).
  const { sinLote: recibeSinLote, sinVencimiento: recibeSinVencimiento } =
    productoPorId(products, productId) ?? {};
  const [adjustmentProductId, setAdjustmentProductId] = useEnPantalla(
    "inventario.ajustar.producto",
    "",
  );
  const [adjustmentLotId, setAdjustmentLotId] = useEnPantalla(
    "inventario.ajustar.lote",
    "",
  );
  const [adjustmentQuantity, setAdjustmentQuantity] = useEnPantalla(
    "inventario.ajustar.cantidad",
    "",
  );
  const [adjustmentDirection, setAdjustmentDirection] = useEnPantalla<
    "subtract" | "add"
  >("inventario.ajustar.direccion", "add");
  const [adjustmentReason, setAdjustmentReason] = useEnPantalla(
    "inventario.ajustar.motivo",
    "",
  );
  const [adjustmentSupplierId, setAdjustmentSupplierId] = useEnPantalla(
    "inventario.ajustar.proveedor",
    "",
  );
  const [adjustmentCostMode, setAdjustmentCostMode] =
    useEnPantalla<AdjustmentCostMode>("inventario.ajustar.con-costo", "none");
  const [adjustmentCost, setAdjustmentCost] = useEnPantalla(
    "inventario.ajustar.costo",
    "",
  );
  const [leidasSuppliers, setSuppliers] = useRecordado<Party[]>(
    "proveedores-de-inventario",
  );
  const suppliers = leidasSuppliers ?? SIN_PROVEEDORES;
  const [returnSupplierId, setReturnSupplierId] = useEnPantalla(
    "inventario.devolver.proveedor",
    "",
  );
  const [returnProductId, setReturnProductId] = useEnPantalla(
    "inventario.devolver.producto",
    "",
  );
  const [returnLotId, setReturnLotId] = useEnPantalla(
    "inventario.devolver.lote",
    "",
  );
  const [returnQuantity, setReturnQuantity] = useEnPantalla(
    "inventario.devolver.cantidad",
    "",
  );
  const [returnReason, setReturnReason] = useEnPantalla(
    "inventario.devolver.motivo",
    "",
  );
  const scannerInputRef = useRef<HTMLInputElement>(null);
  const lotInputRef = useRef<HTMLInputElement>(null);
  const receiveQuantityInputRef = useRef<HTMLInputElement>(null);
  // Sin lote (SISTEMA-183) el campo no está: sigue la cantidad.
  const enfocarLoteOCantidad = () =>
    (lotInputRef.current ?? receiveQuantityInputRef.current)?.focus();
  const adjustmentLotSelectRef = useRef<HTMLInputElement>(null);
  const adjustmentQuantityInputRef = useRef<HTMLInputElement>(null);
  const [adjustmentError, setAdjustmentError] = useState("");
  const returnQuantityInputRef = useRef<HTMLInputElement>(null);
  const returnLotSelectRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void getParties(token, organizationId, "suppliers")
      .then(setSuppliers)
      .catch((cause: unknown) =>
        error(
          cause instanceof Error
            ? cause.message
            : "No se pudieron cargar los proveedores.",
        ),
      );
  }, [organizationId, token]); // eslint-disable-line react-hooks/exhaustive-deps
  const focusScanner = () => {
    window.requestAnimationFrame(() => scannerInputRef.current?.focus());
  };
  const supplierOptions = suppliers
    .filter((supplier) => supplier.active)
    .map(inventorySupplierOption);
  const returnSupplierOptions = inventoryReturnSuppliers(
    productoPorId(stock, returnLotId),
    supplierOptions,
  );
  const adjustmentLot = productoPorId(stock, adjustmentLotId);
  const adjustmentSupplierOptions = inventoryAdjustSuppliers(
    adjustmentLot,
    supplierOptions,
    adjustmentDirection,
  );
  const clearAdjustmentCost = () => {
    setAdjustmentCostMode("none");
    setAdjustmentCost("");
  };
  const chooseAdjustmentLot = (id: string, supplierId?: string) => {
    setAdjustmentLotId(id);
    clearAdjustmentCost();
    setAdjustmentSupplierId(
      supplierId ?? inventoryDefaultAdjustSupplier(productoPorId(stock, id)),
    );
  };
  // Lo elegido para sumar puede no tener unidades para restar.
  const chooseAdjustmentDirection = (direction: "subtract" | "add") => {
    setAdjustmentDirection(direction);
    if (direction === "subtract") clearAdjustmentCost();
    const available = inventoryAdjustSuppliers(
      adjustmentLot,
      supplierOptions,
      direction,
    );
    if (!available.some((option) => option.value === adjustmentSupplierId))
      setAdjustmentSupplierId(inventoryDefaultAdjustSupplier(adjustmentLot));
  };
  const chooseReturnLot = (id: string, supplierId?: string) => {
    setReturnLotId(id);
    setReturnSupplierId(
      supplierId ?? inventoryDefaultReturnSupplier(productoPorId(stock, id)),
    );
  };
  const codigoBuscado = useRef("");
  const [escaneoPendiente, setEscaneoPendiente] = useState("");
  const selectScannedProduct = () => {
    if (!scannedCode.trim()) return;
    const product = findScannedProduct(products, scannedCode);
    if (
      !product &&
      inventarioEnLinea &&
      codigoBuscado.current !== scannedCode
    ) {
      // Con conexión se busca en el servidor y se vuelve a intentar cuando
      // llegan el producto y sus lotes.
      codigoBuscado.current = scannedCode;
      setScanStatus("Buscando el código…");
      setScanError(false);
      void trabajo
        .porCodigo(scannedCode)
        .then((encontrado) => {
          if (encontrado) setEscaneoPendiente(encontrado.id);
          else {
            setScanStatus("No encontramos un producto con ese código.");
            setScanError(true);
          }
        })
        .catch(() => {
          codigoBuscado.current = "";
          setScanStatus("No se pudo buscar el código. Reintentá.");
          setScanError(true);
        });
      return;
    }
    codigoBuscado.current = "";
    if (!product) {
      setScanStatus("No encontramos un producto con ese código.");
      setScanError(true);
      return;
    }
    setScannedCode("");
    setScanError(false);
    if (inventoryMode === "receive") {
      setProductId(product.id);
      setScanStatus(`${product.name} seleccionado.`);
      if (!quantity) setQuantity("1");
      window.requestAnimationFrame(enfocarLoteOCantidad);
      return;
    }
    const productLots = lotesDelProducto(stock, product.id);
    if (!productLots.length) {
      setScanStatus(
        `${product.name} no tiene stock disponible en esta sucursal.`,
      );
      setScanError(true);
      return;
    }
    const selectedLot = productLots.length === 1 ? productLots[0] : undefined;
    const detail = selectedLot
      ? `${nombreDelLote(selectedLot.number)} seleccionado.`
      : "Elegí el lote para continuar.";
    setScanStatus(`${product.name}. ${detail}`);
    if (inventoryMode === "adjust") {
      setAdjustmentProductId(product.id);
      chooseAdjustmentLot(selectedLot?.id ?? "");
      window.requestAnimationFrame(() =>
        (selectedLot
          ? adjustmentQuantityInputRef.current
          : adjustmentLotSelectRef.current
        )?.focus(),
      );
      return;
    }
    setReturnProductId(product.id);
    chooseReturnLot(selectedLot?.id ?? "");
    window.requestAnimationFrame(() =>
      (selectedLot
        ? returnQuantityInputRef.current
        : returnLotSelectRef.current
      )?.focus(),
    );
  };
  // El código escaneado que se buscó en el servidor: se elige cuando llegan
  // el producto y sus lotes.
  const reintentarEscaneo = useRef(selectScannedProduct);
  reintentarEscaneo.current = selectScannedProduct;
  useEffect(() => {
    if (!escaneoPendiente || !trabajo.listo(escaneoPendiente)) return;
    setEscaneoPendiente("");
    reintentarEscaneo.current();
  }, [escaneoPendiente, trabajo]);
  // El lector no necesita Enter: al terminar de escribir se procesa solo.
  useEffect(() => {
    const delay = scanAutoDelay(
      Boolean(findScannedProduct(products, scannedCode)),
      scannedCode,
    );
    if (delay === null) return;
    const timer = window.setTimeout(selectScannedProduct, delay);
    return () => window.clearTimeout(timer);
  }, [scannedCode]); // eslint-disable-line react-hooks/exhaustive-deps
  const receiveLots = useMemo(
    () => visibleProductLots(stock, productId, ""),
    [stock, productId],
  );
  // La API reemplaza costo y vencimiento del lote con lo que se envía: se
  // precargan los actuales para no cambiarlos sin querer.
  const pickReceiveLot = (lot: StockLot) => {
    // El de un producto sin lote lo pone la API: no queda para otro producto.
    setLotNumber(esLoteInterno(lot.number) ? "" : lot.number);
    setCost(formatAmountTyping(lotCostInput(lot.unitCostMinor)));
    setExpiresAt(lot.expiresAt?.slice(0, 10) ?? "");
  };
  // Atajos desde un lote de la tabla: abren el formulario con el lote elegido.
  const receiveLot = (lot: StockLot, supplierId?: string) => {
    setInventoryMode("receive");
    setProductId(lot.productId);
    setReceiveSupplierId(supplierId ?? inventoryDefaultAdjustSupplier(lot));
    pickReceiveLot(lot);
    setScanStatus("");
    setScanError(false);
    window.requestAnimationFrame(() =>
      receiveQuantityInputRef.current?.focus(),
    );
  };
  // Clic en un producto sin lotes (por ejemplo, recién cargado): queda elegido
  // en Recibir mercadería con sus datos, listo para cargar el lote.
  const receiveProduct = (id: string) => {
    setInventoryMode("receive");
    if (id !== productId) {
      setLotNumber("");
      setCost("");
      setExpiresAt("");
    }
    setProductId(id);
    setScanStatus("");
    setScanError(false);
    window.requestAnimationFrame(enfocarLoteOCantidad);
  };
  const adjustLot = (lot: StockLot, supplierId?: string) => {
    setInventoryMode("adjust");
    setAdjustmentProductId(lot.productId);
    chooseAdjustmentLot(lot.id, supplierId);
    setScanStatus("");
    setScanError(false);
    window.requestAnimationFrame(() =>
      adjustmentQuantityInputRef.current?.focus(),
    );
  };
  // Lo que mandó el asistente (DRO-47): el renglón que toca, ya cargado en
  // el formulario de siempre. Nada se registra hasta que se confirma.
  // La lista vive en el shell: el chat completa datos aunque Inventario no
  // esté abierto.
  const cola = colaDelAsistente?.cola ?? null;
  const posicionCola = colaDelAsistente?.posicion ?? 0;
  // Lo que eligió el asistente (también lo leído de una foto o un archivo)
  // tiene que estar en el catálogo de trabajo para cargarlo (SISTEMA-177).
  const asegurarEnTrabajo = trabajo.asegurar;
  useEffect(() => {
    if (!inventarioEnLinea) return;
    void asegurarEnTrabajo([
      productId,
      adjustmentProductId,
      returnProductId,
    ]).catch(() => {});
  }, [
    inventarioEnLinea,
    productId,
    adjustmentProductId,
    returnProductId,
    asegurarEnTrabajo,
  ]);
  useEffect(() => {
    if (!inventarioEnLinea || !cola) return;
    void asegurarEnTrabajo(
      cola.renglones.flatMap((r) => (r.productId ? [r.productId] : [])),
    ).catch(() => {});
  }, [inventarioEnLinea, cola, asegurarEnTrabajo]);
  /** Carga el renglón entero en «Ajustar» o «Recibir», según cómo va. */
  const cargarRenglonDeLaCola = (renglon: RenglonDeLaCola) => {
    if (!cola) return;
    setScanStatus("");
    setScanError(false);
    if (modoDelRenglon(cola, renglon) === "ajuste") {
      setInventoryMode("adjust");
      setAdjustmentProductId(renglon.productId ?? "");
      chooseAdjustmentLot(renglon.lotId ?? "");
      setAdjustmentDirection(cola.direccion === "sacar" ? "subtract" : "add");
      clearAdjustmentCost();
      setAdjustmentQuantity(String(renglon.cantidad));
      setAdjustmentReason(cola.motivo);
    } else {
      setInventoryMode("receive");
      setProductId(renglon.productId ?? "");
      setLotNumber(renglon.lote ?? "");
      setQuantity(String(renglon.cantidad));
      setCost(
        renglon.costoMinor
          ? formatAmountTyping(lotCostInput(renglon.costoMinor))
          : "",
      );
      setExpiresAt(renglon.vence ?? "");
    }
  };
  // Al volver de otra pantalla sigue como se lo dejó: no se carga de nuevo.
  const [renglonCargado, setRenglonCargado] = useEnPantalla(
    "inventario.renglon-de-la-cola",
    "",
  );
  useEffect(() => {
    const renglon = cola ? renglonDeLaCola(cola, posicionCola) : null;
    const cual = `${colaDelAsistente?.id}:${posicionCola}`;
    if (!renglon || cual === renglonCargado) return;
    cargarRenglonDeLaCola(renglon);
    setRenglonCargado(cual);
  }, [colaDelAsistente?.id, posicionCola]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lo que se completó por el chat: sólo esos campos, sin pisar lo demás
  // que ya se haya escrito en el formulario.
  const [datoAplicado, setDatoAplicado] = useEnPantalla(
    "inventario.dato-de-la-cola",
    "",
  );
  useEffect(() => {
    if (!cola || !datoDeLaCola || datoDeLaCola.posicion !== posicionCola)
      return;
    if (datoDeLaCola.id === datoAplicado) return;
    setDatoAplicado(datoDeLaCola.id);
    const { dato, renglon } = datoDeLaCola;
    // Eligió en el chat un lote que ya existe o «Lote nuevo»: el renglón
    // cambia de «Ajustar» a «Recibir» (o al revés) y se carga entero.
    if (dato.nuevo || dato.lotId) {
      cargarRenglonDeLaCola(renglon);
      return;
    }
    if (modoDelRenglon(cola, renglon) === "recepcion") {
      if (dato.lote) setLotNumber(renglon.lote ?? "");
      if (dato.vence) setExpiresAt(renglon.vence ?? "");
      if (dato.costoMinor && renglon.costoMinor)
        setCost(formatAmountTyping(lotCostInput(renglon.costoMinor)));
      if (dato.cantidad) setQuantity(String(renglon.cantidad));
    } else {
      if (dato.lote && renglon.lotId) chooseAdjustmentLot(renglon.lotId);
      if (dato.cantidad) setAdjustmentQuantity(String(renglon.cantidad));
    }
  }, [datoDeLaCola?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const terminarCola = (mensaje: string) => {
    onPosicionCola?.(null);
    setScanStatus(mensaje);
    setScanError(false);
  };
  /** Pasa al siguiente de la cola (después de registrar o al saltearlo). */
  const avanzarCola = (registrado: boolean) => {
    if (!cola) return;
    const siguiente = siguienteDeLaCola(cola, posicionCola);
    if (siguiente === null)
      terminarCola(
        registrado
          ? "Listo: cargaste todo lo que leyó el asistente."
          : "Terminaste la lista del asistente.",
      );
    else onPosicionCola?.(siguiente);
  };
  const renglonCola = cola ? renglonDeLaCola(cola, posicionCola) : null;
  const faltaCola = cola && renglonCola ? faltaEnElPaso(cola, renglonCola) : "";
  const returnLot = (lot: StockLot, supplierId?: string) => {
    setInventoryMode("return");
    setReturnProductId(lot.productId);
    chooseReturnLot(lot.id, supplierId);
    setScanStatus("");
    setScanError(false);
    window.requestAnimationFrame(() => returnQuantityInputRef.current?.focus());
  };
  // El proveedor queda elegido: una misma entrega trae varios productos.
  const clearReceiveItem = () => {
    setProductId("");
    setScannedCode("");
    setLotNumber("");
    setQuantity("");
    setCost("");
    setExpiresAt("");
    setScanStatus("");
    setScanError(false);
  };
  const clearAdjustForm = () => {
    setAdjustmentProductId("");
    chooseAdjustmentLot("");
    setAdjustmentQuantity("");
    setAdjustmentReason("");
    setScannedCode("");
    setScanStatus("");
    setScanError(false);
  };
  const clearReturnForm = () => {
    setReturnProductId("");
    setReturnLotId("");
    setReturnQuantity("");
    setReturnSupplierId("");
    setReturnReason("");
    setScannedCode("");
    setScanStatus("");
    setScanError(false);
  };
  const { enviando, unaVez } = useUnaVez();
  const save = async () => {
    try {
      await receiveStock(token, organizationId, branchId, {
        productId,
        supplierId:
          receiveSupplierId === NO_SUPPLIER ? null : receiveSupplierId,
        lotNumber: recibeSinLote ? LOTE_INTERNO : lotNumber,
        quantity: Number(quantity),
        unitCostMinor: Number(typedCostMinor(cost)),
        expiresAt: recibeSinVencimiento ? undefined : expiresAt || undefined,
      });
      clearReceiveItem();
      setScanStatus("Recepción registrada. Escaneá el siguiente producto.");
      done();
      avanzarCola(true);
      focusScanner();
    } catch (cause) {
      error(
        cause instanceof Error
          ? cause.message
          : "No se pudo recibir la mercadería.",
      );
    }
  };
  const adjust = async () => {
    if (!adjustmentSupplierId) {
      setAdjustmentError("Elegí de qué proveedor son las unidades.");
      return;
    }
    try {
      await adjustStock(token, organizationId, branchId, {
        lotId: adjustmentLotId,
        quantity: stockAdjustmentDelta(adjustmentQuantity, adjustmentDirection),
        reason: adjustmentReason,
        supplierId:
          adjustmentSupplierId === NO_SUPPLIER ? null : adjustmentSupplierId,
        unitCostMinor: stockAdjustmentCost(
          adjustmentCostMode,
          adjustmentDirection,
          adjustmentLot?.unitCostMinor,
          adjustmentCost,
        ),
      });
      clearAdjustmentCost();
      setAdjustmentQuantity("");
      setAdjustmentReason("");
      setAdjustmentSupplierId(inventoryDefaultAdjustSupplier(adjustmentLot));
      setScannedCode("");
      setScanStatus("Ajuste registrado. Escaneá el siguiente producto.");
      setScanError(false);
      done();
      avanzarCola(true);
      focusScanner();
    } catch (cause) {
      setAdjustmentError(
        cause instanceof Error
          ? cause.message
          : "No se pudo ajustar el stock. Intentá nuevamente.",
      );
    }
  };
  const returnToSupplier = async () => {
    try {
      await createSupplierReturn(token, organizationId, branchId, {
        supplierId: returnSupplierId === NO_SUPPLIER ? null : returnSupplierId,
        lotId: returnLotId,
        quantity: Number(returnQuantity),
        reason: returnReason,
      });
      setReturnQuantity("");
      setReturnSupplierId("");
      setReturnReason("");
      setScannedCode("");
      setScanStatus("Devolución registrada. Escaneá el siguiente producto.");
      setScanError(false);
      done();
      focusScanner();
    } catch (cause) {
      error(
        cause instanceof Error
          ? cause.message
          : "No se pudo registrar la devolución al proveedor.",
      );
    }
  };
  return (
    <div className="workspace-split grid gap-6">
      <div className="min-w-0 self-start space-y-3">
        {splitLot && splitProduct && (
          <ProductSplitDialog
            token={token}
            organizationId={organizationId}
            branchId={branchId}
            product={splitProduct}
            products={products}
            stock={stock}
            initialLotId={splitLot.id}
            onClose={() => setSplitLot(null)}
            onDone={(message) => {
              setSplitLot(null);
              setScanStatus(message);
              setScanError(false);
              done();
            }}
          />
        )}
        {adjustmentError && (
          <ProductSaveErrorDialog
            title="No pudimos registrar el ajuste"
            message={adjustmentError}
            onClose={() => setAdjustmentError("")}
          />
        )}
        <InventoryToolbar
          filters={inventoryFilters}
          products={inventarioSinDatos ? undefined : stockPage.total}
          lots={inventarioEnLinea ? undefined : stockPage.lots}
          onChange={filterInventory}
        />
        {errorPagina && (
          <p role="alert" className="text-sm text-rose-700">
            {errorPagina}
          </p>
        )}
        {stockPage.total > 0 || inventarioSinDatos ? (
          <InventoryStockTable
            rows={stockPage.rows}
            esperando={
              inventarioSinDatos && !origen.sinDatos && !errorPagina
                ? filasRecordadas(claveDeFilas) || 3
                : 0
            }
            lotQuery={filtrosALaVista.lot}
            token={token}
            organizationId={organizationId}
            branchId={branchId}
            done={done}
            onAdjust={adjustLot}
            onReceive={receiveLot}
            onReturn={returnLot}
            onSplit={setSplitLot}
            onReceiveProduct={receiveProduct}
            canSplit={(lot) =>
              Boolean(
                productoPorId(products, lot.productId)?.splitTargetProductId,
              )
            }
            vacio={
              origen.sinDatos ? (
                SIN_COPIA_EN_LA_PC
              ) : inventarioSinDatos ? (
                <SinRespuesta
                  onReintentar={() => setReintentos((n) => n + 1)}
                />
              ) : (
                "No hay productos que coincidan con los filtros."
              )
            }
            footer={
              <div
                className={inventarioSinDatos ? "invisible" : undefined}
                aria-hidden={inventarioSinDatos}
              >
                <Pagination
                  integrated
                  total={stockPage.total}
                  currentPage={stockPage.currentPage}
                  totalPages={stockPage.totalPages}
                  noun="productos"
                  label="Páginas de inventario"
                  onChange={setStockPageNumber}
                />
              </div>
            }
          />
        ) : (
          <p
            role="status"
            className="rounded-xl border bg-white px-5 py-10 text-center text-sm text-slate-500"
          >
            {conFiltros
              ? "No hay productos que coincidan con los filtros."
              : "No hay productos en esta sucursal."}
          </p>
        )}
      </div>
      <div>
        {cola && renglonCola ? (
          <section
            aria-label="Lo que leyó el asistente"
            className="mb-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm"
          >
            <p className="font-semibold text-teal-900">
              Del asistente · {accionDeLaCola(cola, renglonCola)}
            </p>
            <p className="mt-0.5 text-teal-800">
              {textoDelPaso(cola, posicionCola)}
            </p>
            {faltaCola ? (
              <p className="mt-1 text-xs text-amber-800">{faltaCola}</p>
            ) : (
              <p className="mt-1 text-xs text-teal-700">
                Revisalo y registralo: pasa solo al siguiente.
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Boton
                icono={<SkipForward size={15} />}
                onClick={() => avanzarCola(false)}
              >
                Saltear
              </Boton>
              <Boton
                variante="suave"
                icono={<X size={15} />}
                onClick={() => terminarCola("Dejaste la lista del asistente.")}
              >
                Dejar de cargar
              </Boton>
            </div>
          </section>
        ) : null}
        <div
          className={`mb-3 grid ${puedeAjustar ? "grid-cols-3" : "grid-cols-2"} rounded-lg border border-slate-200 bg-white p-1`}
        >
          {[
            ["receive", "Recibir"],
            ["adjust", "Ajustar"],
            ["return", "Devolver"],
          ]
            .filter(([mode]) => mode !== "adjust" || puedeAjustar)
            .map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() =>
                  setInventoryMode(mode as "receive" | "adjust" | "return")
                }
                className={`rounded-md px-2 py-2 text-xs font-semibold transition ${
                  inventoryMode === mode
                    ? "bg-teal-700 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {label}
              </button>
            ))}
        </div>
        {inventoryMode === "receive" ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void unaVez(save);
            }}
            className="inventory-side-form border bg-white p-5"
          >
            <h2 className="font-semibold">Recibir mercadería</h2>
            <InventoryScanField
              value={scannedCode}
              status={scanStatus}
              error={scanError}
              inputRef={scannerInputRef}
              onChange={(value) => {
                setScannedCode(value);
                setScanStatus("");
                setScanError(false);
              }}
              onSubmit={selectScannedProduct}
            />
            <InventorySearchSelect
              label="Proveedor"
              value={receiveSupplierId}
              options={[noSupplierOption, ...supplierOptions]}
              placeholder="Elegí el proveedor"
              onChange={setReceiveSupplierId}
            />
            <InventorySearchSelect
              label="Producto"
              value={productId}
              options={productOptions}
              onQueryChange={buscarProducto}
              onChange={(id) => {
                setProductId(id);
                setScanStatus("");
                setScanError(false);
                if (id) window.requestAnimationFrame(enfocarLoteOCantidad);
              }}
            />
            {recibeSinLote ? (
              <p className="mt-4 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-600">
                {recibeSinVencimiento
                  ? "Este producto no lleva lote ni vencimiento."
                  : "Este producto no lleva lote."}
              </p>
            ) : (
              <InventoryLotInput
                value={lotNumber}
                lots={receiveLots}
                productSelected={Boolean(productId)}
                onChange={setLotNumber}
                onPick={pickReceiveLot}
                inputRef={lotInputRef}
              />
            )}
            <Input
              label="Cantidad"
              type="number"
              value={quantity}
              onChange={setQuantity}
              inputRef={receiveQuantityInputRef}
            />
            <MoneyInput
              label="Costo unitario"
              value={cost}
              onChange={setCost}
            />
            {costFromProduct !== null && cost && (
              <p className="mt-1 text-xs text-slate-500">
                {(() => {
                  try {
                    return typedCostMinor(cost) === costFromProduct;
                  } catch {
                    return false;
                  }
                })()
                  ? "Costo cargado en Productos."
                  : `Distinto del cargado en Productos (${money(costFromProduct)}): al confirmar, éste pasa a ser el costo actual.`}
              </p>
            )}
            {/* Por mes y año, como en Compras: los lotes vencen a fin de mes. */}
            {recibeSinVencimiento ? null : (
              <div className="mt-4 block text-sm">
                <span aria-hidden="true">Vencimiento</span>
                <div className="mt-1">
                  <SelectorVencimiento
                    label="Vencimiento"
                    value={expiresAt}
                    onChange={setExpiresAt}
                    className="h-10 w-full border px-3"
                  />
                </div>
              </div>
            )}
            <InventoryFormActions
              submitLabel="Confirmar recepción"
              enviando={enviando}
              canClear={Boolean(
                receiveSupplierId ||
                productId ||
                scannedCode ||
                lotNumber ||
                quantity ||
                cost ||
                expiresAt,
              )}
              onClear={() => {
                clearReceiveItem();
                setReceiveSupplierId("");
                focusScanner();
              }}
            />
            {/* Va al final: su alto varía y no debe correr los campos. */}
            <InventoryPendingPurchase
              token={token}
              organizationId={organizationId}
              branchId={branchId}
              productId={productId}
              onOpen={onPurchase}
            />
          </form>
        ) : null}
        {inventoryMode === "adjust" ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void unaVez(adjust);
            }}
            className="inventory-side-form border bg-white p-5"
          >
            <h2 className="font-semibold">Ajuste de stock</h2>
            <InventoryScanField
              value={scannedCode}
              status={scanStatus}
              error={scanError}
              inputRef={scannerInputRef}
              onChange={(value) => {
                setScannedCode(value);
                setScanStatus("");
                setScanError(false);
              }}
              onSubmit={selectScannedProduct}
            />
            <InventoryLotPicker
              stock={stock}
              productOptions={stockProductOptions}
              onProductQueryChange={buscarConStock}
              productId={adjustmentProductId}
              lotId={adjustmentLotId}
              lotInputRef={adjustmentLotSelectRef}
              onProductChange={(id) => {
                setAdjustmentProductId(id);
                chooseAdjustmentLot("");
              }}
              onLotChange={(id) => {
                chooseAdjustmentLot(id);
                if (id)
                  window.requestAnimationFrame(() =>
                    adjustmentQuantityInputRef.current?.focus(),
                  );
              }}
            />
            <StockAdjustmentQuantity
              direction={adjustmentDirection}
              onDirectionChange={chooseAdjustmentDirection}
              value={adjustmentQuantity}
              onChange={setAdjustmentQuantity}
              inputRef={adjustmentQuantityInputRef}
            />
            <InventorySearchSelect
              label="Proveedor"
              value={adjustmentSupplierId}
              options={adjustmentSupplierOptions}
              disabled={!adjustmentLotId}
              placeholder={
                adjustmentLotId ? "Elegí el proveedor" : "Elegí primero el lote"
              }
              onChange={setAdjustmentSupplierId}
            />
            {adjustmentDirection === "add" ? (
              <StockAdjustmentCost
                lastCostMinor={adjustmentLot?.unitCostMinor}
                mode={adjustmentCostMode}
                onModeChange={setAdjustmentCostMode}
                value={adjustmentCost}
                onChange={setAdjustmentCost}
              />
            ) : null}
            <Input
              label="Motivo"
              value={adjustmentReason}
              onChange={setAdjustmentReason}
            />
            <InventoryFormActions
              submitLabel="Registrar ajuste"
              enviando={enviando}
              canClear={Boolean(
                adjustmentProductId ||
                scannedCode ||
                adjustmentQuantity ||
                adjustmentReason,
              )}
              onClear={() => {
                clearAdjustForm();
                focusScanner();
              }}
            />
          </form>
        ) : null}
        {inventoryMode === "return" ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void unaVez(returnToSupplier);
            }}
            className="inventory-side-form border bg-white p-5"
          >
            <div>
              <h2 className="font-semibold">Devolución a proveedor</h2>
              <p className="mt-1 text-xs text-slate-500">
                Da salida al lote; usalo para vencidos, daños o reclamos al
                proveedor.
              </p>
            </div>
            <InventoryScanField
              value={scannedCode}
              status={scanStatus}
              error={scanError}
              inputRef={scannerInputRef}
              onChange={(value) => {
                setScannedCode(value);
                setScanStatus("");
                setScanError(false);
              }}
              onSubmit={selectScannedProduct}
            />
            <InventoryLotPicker
              stock={stock}
              productOptions={stockProductOptions}
              onProductQueryChange={buscarConStock}
              productId={returnProductId}
              lotId={returnLotId}
              lotInputRef={returnLotSelectRef}
              onProductChange={(id) => {
                setReturnProductId(id);
                chooseReturnLot("");
              }}
              onLotChange={(id) => {
                chooseReturnLot(id);
                if (id)
                  window.requestAnimationFrame(() =>
                    returnQuantityInputRef.current?.focus(),
                  );
              }}
            />
            <Input
              label="Cantidad"
              type="number"
              value={returnQuantity}
              onChange={setReturnQuantity}
              inputRef={returnQuantityInputRef}
            />
            <InventorySearchSelect
              label="Proveedor"
              value={returnSupplierId}
              options={returnSupplierOptions}
              disabled={!returnLotId}
              placeholder={
                returnLotId ? "Elegí el proveedor" : "Elegí primero el lote"
              }
              onChange={setReturnSupplierId}
            />
            <Input
              label="Motivo"
              value={returnReason}
              onChange={setReturnReason}
            />
            <InventoryFormActions
              submitLabel="Confirmar devolución"
              enviando={enviando}
              canClear={Boolean(
                returnProductId ||
                scannedCode ||
                returnQuantity ||
                returnSupplierId ||
                returnReason,
              )}
              onClear={() => {
                clearReturnForm();
                focusScanner();
              }}
            />
          </form>
        ) : null}
      </div>
    </div>
  );
}

const cashChoiceNotice =
  "Hay varias cajas abiertas: cerrá el cobro y elegí arriba en cuál cobrar.";

/** Permisos detallados de la venta que cambian la pantalla (SISTEMA-152). */
type PermisosDeVenta = {
  descuento: boolean;
  /** Vender por encima del precio de lista (SISTEMA-184). */
  aumento: boolean;
  concepto: boolean;
  fiado: boolean;
  anular: boolean;
  devolver: boolean;
};
const TODOS_LOS_PERMISOS_DE_VENTA: PermisosDeVenta = {
  descuento: true,
  aumento: true,
  concepto: true,
  fiado: true,
  anular: true,
  devolver: true,
};

function Sales({
  revisionDeDatos,
  allowWithoutSession,
  userKey,
  active,
  onPendingChange,
  token,
  organizationId,
  branchId,
  products: catalogoCompleto,
  stock: stockCompleto,
  session,
  cashChoiceRequired,
  salesScreen,
  onSalesScreenChange,
  done,
  error,
  canSeeCosts = true,
  canOpenBoxes = false,
  canCreateProducts = false,
  cajero,
  storeName,
  branchName = "",
  puntosHabilitados = false,
  premiosHabilitados = false,
  ventaDelAsistente,
  onVentaDelAsistenteUsada,
  mercadoPago,
  permisosVenta = TODOS_LOS_PERMISOS_DE_VENTA,
}: {
  /** Cambia cuando la copia de la PC trae otro catálogo o stock (SISTEMA-180). */
  revisionDeDatos?: string;
  /**
   * Lo que el usuario puede hacer en la venta (SISTEMA-152): sin el permiso,
   * el control no aparece. La API lo vuelve a controlar.
   */
  permisosVenta?: PermisosDeVenta;
  /** Cobro con QR (SISTEMA-136): si se ofrece y qué quedó sin resolver. */
  mercadoPago?: DisponibilidadMp & { recargar: () => Promise<void> };
  /**
   * Venta armada por el asistente (SISTEMA-135): se suma al carrito con las
   * mismas reglas de stock que al buscar un producto.
   */
  ventaDelAsistente?: VentaDelAsistente | null;
  onVentaDelAsistenteUsada?: () => void;
  /** Puntos de clientes (SISTEMA-129): sólo con clientes cargados. */
  puntosHabilitados?: boolean;
  /** Canjear premios de los juegos del catálogo (SISTEMA-132). */
  premiosHabilitados?: boolean;
  /** Para el ticket provisorio sin conexión (SISTEMA-64). */
  cajero?: string;
  storeName?: string;
  branchName?: string;
  active: boolean;
  onPendingChange: (pending: boolean) => void;
  allowWithoutSession: boolean;
  userKey: string;
  token: string;
  organizationId: string;
  branchId: string;
  products: CatalogProduct[];
  stock: StockLot[];
  session?: CashSession;
  cashChoiceRequired: boolean;
  salesScreen: "pos" | "history";
  onSalesScreenChange: (screen: "pos" | "history") => void;
  done: () => void;
  error: (value: string) => void;
  canSeeCosts?: boolean;
  /**
   * «Abrir caja» en la tarjeta del producto (SISTEMA-137): vender por blíster
   * o por unidad abriendo la caja ahí. Mismo permiso que en Inventario.
   */
  canOpenBoxes?: boolean;
  /**
   * Una caja sin vínculo se abre creando el blíster o la unidad en el momento
   * (SISTEMA-137): además de abrir, hay que poder dar de alta productos.
   */
  canCreateProducts?: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  type ReceiptLine = {
    name: string;
    quantity: number;
    unitPriceMinor: number;
    discountMinor: number;
  };
  type Receipt = {
    sale: Sale;
    /** Venta sin conexión: el comprobante provisorio ya armado en la PC. */
    ticketLocal?: ThermalTicket;
    customerName: string;
    lines: ReceiptLine[];
    subtotalMinor: number;
    discountMinor: number;
    payments: {
      method: SalesPaymentMethod;
      amountMinor: number;
    }[];
  };
  const [productId, setProductId] = useState("");
  const [productQuery, setProductQuery] = useState("");
  const [catalogCategoryId, setCatalogCategoryId] = useState("");
  // Ventas arranca mostrando sólo lo que se puede vender (SISTEMA-127).
  const [catalogInStockOnly, setCatalogInStockOnly] = useState(true);
  const [catalogGenericOnly, setCatalogGenericOnly] = useState(false);
  const conMedicamentos = useModulo("MEDICAMENTOS");
  const [detailQuantity, setDetailQuantity] = useState(1);
  const [salePacks, setSalePacks] = useState<PurchasePack[]>([]);
  const conBase = useConBase();
  useEffect(() => {
    // Sin la base de PVP la API lo rechaza: no hay nada que pedir.
    if (!conBase) return setSalePacks([]);
    getMedicinePacks(token, organizationId).then(setSalePacks, () =>
      setSalePacks([]),
    );
  }, [token, organizationId, conBase]);
  const catalogId = useId();
  const productSearchRef = useRef<HTMLInputElement>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  // Venta armada que espera el pago con QR (SISTEMA-136).
  const [cobroMp, setCobroMp] = useState<{
    venta: VentaParaCobrar;
    pagos: { method: SalesPaymentMethod; amountMinor: number }[];
    importeMinor: number;
  }>();
  const [verPendientesMp, setVerPendientesMp] = useState(false);
  const [lastAddedId, setLastAddedId] = useState("");
  // Caja que se está abriendo desde la tarjeta y lo que quedó (SISTEMA-137).
  const [abriendoCaja, setAbriendoCaja] = useState<CatalogProduct>();
  const [cajaAbierta, setCajaAbierta] = useState("");
  const [abriendoEnNueva, setAbriendoEnNueva] = useState<CatalogProduct>();
  // La presentación recién creada llega con el próximo catálogo: se elige ahí.
  const [aElegir, setAElegir] = useState("");
  // Último producto agregado: queda a la vista en el cuadro de abajo hasta
  // que se elija otro o se limpie.
  const [ultimoEnCuadroId, setUltimoEnCuadroId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lines, setLines] = useState<
    {
      productId: string;
      description?: string;
      unitPriceMinor?: number;
      requestedUnitPriceMinor?: number;
      quantity: number;
      discountMinor: number;
      // Unidades de la línea vendidas como exhibidor cerrado.
      packQuantity?: number;
      // La cajera eligió no aplicar ofertas a este producto.
      skipOffers?: boolean;
    }[]
  >([]);
  const [resumeNeeded, setResumeNeeded] = useState(false);
  const posVisible = active && salesScreen === "pos";
  const wasVisible = useRef(posVisible);
  useEffect(() => {
    if (wasVisible.current && !posVisible && lines.length > 0)
      setResumeNeeded(true);
    wasVisible.current = posVisible;
  }, [posVisible, lines.length]);
  useEffect(() => {
    onPendingChange(lines.length > 0);
    const warnBeforeClose = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    if (lines.length > 0)
      window.addEventListener("beforeunload", warnBeforeClose);
    return () => window.removeEventListener("beforeunload", warnBeforeClose);
  }, [lines.length, onPendingChange]);
  const [method, setMethod] = useState<SalesPaymentMethod>("CASH");
  const [payments, setPayments] = useState<
    { method: SalesPaymentMethod; amountMinor: number }[]
  >([]);
  const [history, setHistory] = useState<Sale[]>([]);
  const [operationReason, setOperationReason] = useState("");
  const [customers, setCustomers] = useState<Party[]>([]);
  // Una vez por cambio de clientes, no en cada dibujo (SISTEMA-180): comparar
  // cada cliente contra todos trababa Ventas 30 s con 3.000 clientes.
  const opcionesDeClientes = useMemo(() => {
    const repetidos = nombresRepetidos(customers);
    return [
      { value: "", label: "Público general" },
      ...customers
        .filter((customer) => customer.active)
        .map((customer) => ({
          value: customer.id,
          label: [
            customer.name,
            customerIdentityDetail(customer) ||
              (repetidos.has(normalizedCustomerName(customer.name))
                ? `Ficha ${customer.id.slice(0, 8)}`
                : ""),
          ]
            .filter(Boolean)
            .join(" · "),
        })),
    ];
  }, [customers]);
  const [customerId, setCustomerId] = useState("");
  const [salePriceListId, setSalePriceListId] = useState("");
  const resetSaleParties = useCallback(() => {
    setCustomerId("");
    setSalePriceListId("");
  }, []);
  // Cada venta nueva arranca en Público general y Precio general. Con productos
  // cargados no se toca: es una venta en curso y se decide al volver.
  useEffect(() => {
    if (!posVisible && lines.length === 0) resetSaleParties();
  }, [posVisible, lines.length, resetSaleParties]);
  const [invoiceSaleId, setInvoiceSaleId] = useState<string>();
  const [fiscalSettingsOpen, setFiscalSettingsOpen] = useState(false);
  const [fiscalOptions, setFiscalOptions] = useState<SaleFiscalOptions>(
    defaultSaleFiscalOptions,
  );
  const [fiscalCapabilities, setFiscalCapabilities] =
    useState<SaleFiscalCapabilities | null>(null);
  useEffect(() => {
    if (!active) return;
    let current = true;
    void getSaleFiscalCapabilities(token, organizationId, branchId)
      .then((result) => {
        if (current) setFiscalCapabilities(result);
      })
      .catch(() => {
        if (current) setFiscalCapabilities(null);
      });
    return () => {
      current = false;
    };
  }, [active, token, organizationId, branchId]);
  const [comprobante, setComprobante] = useState<Comprobante>("INTERNAL");
  // Cambiado a mano en una venta con Mercado Pago (SISTEMA-136): vale sólo para ella.
  const [comprobanteMp, setComprobanteMp] = useState<Comprobante>();
  const [salePriceLists, setSalePriceLists] = useState<PriceList[]>([]);
  useEffect(() => {
    if (!active) return;
    let current = true;
    void getNombresDeListas(token, organizationId)
      .then((lists) => {
        if (current) setSalePriceLists(lists);
      })
      // Si falla, siguen las que ya estaban.
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [active, token, organizationId]);
  const listaDelCliente = customers.find(
    (customer) => customer.id === customerId,
  )?.priceListId;
  const activeSaleListId = effectiveSalePriceListId(
    salePriceLists,
    salePriceListId,
    listaDelCliente,
  );
  const [pricing, setPricing] = useState<PreciosDeVenta>();
  const [pricingLoading, setPricingLoading] = useState(true);
  const [pricingError, setPricingError] = useState("");
  const [pricingVersion, setPricingVersion] = useState(0);
  const lastPricing = useRef<PreciosDeVenta | undefined>(undefined);
  // Recibir el nombre de la lista general no cambia la condición de venta.
  const pricingKey = `${organizationId}:${customerId}:${salePriceListId}:${salePriceListId || listaDelCliente || ""}`;
  // Catálogo de trabajo (SISTEMA-177): con conexión, Ventas no usa el catálogo,
  // el stock ni los precios de todos los productos; sólo los de lo que aparece
  // en pantalla (búsqueda, carrito, códigos), pedidos al servidor. Sin conexión,
  // lo que tiene la PC, como antes.
  // Durante un corte sigue lo último del servidor hasta que la copia de la PC
  // está armada: ni la lista ni la venta en curso se vacían (SISTEMA-194).
  const origenDeVenta = useOrigenDeDatos(token);
  // Los precios de la PC llegan un instante después que los productos: hasta
  // tenerlos no se cambia, así no se ven filas sin precio.
  const ventaDeLaPc = !origenDeVenta.delServidor;
  const conCatalogoDeTrabajo =
    !ventaDeLaPc || (token !== TOKEN_SIN_CONEXION && !pricing && !pricingError);
  const idsDelCarrito = useMemo(
    () =>
      lines.flatMap((line) =>
        line.productId && !line.description ? [line.productId] : [],
      ),
    [lines],
  );
  const catalogoDeVenta = useCatalogoDeVenta({
    token,
    organizationId,
    branchId,
    customerId,
    priceListId: salePriceListId,
    pricingKey,
    idsNecesarios: idsDelCarrito,
    recarga: revisionDeDatos ?? stockCompleto,
    activo: active && conCatalogoDeTrabajo,
    enPausa: !origenDeVenta.pedir,
  });
  const catalogProducts = conCatalogoDeTrabajo
    ? catalogoDeVenta.productos
    : catalogoCompleto;
  const stock = conCatalogoDeTrabajo ? catalogoDeVenta.lotes : stockCompleto;
  // Lo del carrito (también una venta retomada) tiene que estar en el catálogo
  // de trabajo, con su stock y su precio.
  const asegurarProductos = catalogoDeVenta.asegurar;
  useEffect(() => {
    if (origenDeVenta.pedir && idsDelCarrito.length)
      void asegurarProductos(idsDelCarrito).catch(() => {});
  }, [origenDeVenta.pedir, idsDelCarrito, asegurarProductos]);
  // Al cambiar de cliente o de lista, los precios son otros: el cobro se arma
  // de nuevo (como cuando llegan precios distintos sin conexión).
  const claveDePrecios = useRef(pricingKey);
  useEffect(() => {
    if (
      !conCatalogoDeTrabajo ||
      claveDePrecios.current === pricingKey ||
      submitting ||
      cobroMp
    )
      return;
    claveDePrecios.current = pricingKey;
    setPayments([]);
    setLines((current) =>
      current.map((line) => ({ ...line, requestedUnitPriceMinor: undefined })),
    );
  }, [conCatalogoDeTrabajo, pricingKey, submitting, cobroMp]);
  // Sólo cuenta el catálogo de la PC: el de trabajo pide sus precios aparte.
  const catalogoDeLaPc = ventaDeLaPc ? catalogoCompleto : undefined;
  useEffect(() => {
    // Con el catálogo de trabajo los precios los pide `useCatalogoDeVenta`.
    if (!active) return;
    if (!ventaDeLaPc) {
      setPricing(undefined);
      setPricingError("");
      return;
    }
    let current = true;
    setPricingLoading(true);
    setPricingError("");
    void getEffectivePrices(
      token,
      organizationId,
      customerId,
      salePriceListId,
      activeSaleListId,
    )
      .then((data) => {
        if (!current) return;
        const siguiente = { key: pricingKey, data };
        if (
          lastPricing.current &&
          !mismosPrecios(lastPricing.current, siguiente)
        ) {
          setPayments([]);
          setLines((current) =>
            current.map((line) => ({
              ...line,
              requestedUnitPriceMinor: undefined,
            })),
          );
        }
        lastPricing.current = siguiente;
        setPricing(siguiente);
        setPricingLoading(false);
      })
      .catch((cause) => {
        if (current) {
          setPricingError(
            cause instanceof Error
              ? cause.message
              : "No se pudieron cargar precios.",
          );
          setPricingLoading(false);
        }
      });
    return () => {
      current = false;
    };
  }, [
    active,
    token,
    organizationId,
    customerId,
    pricingKey,
    salePriceListId,
    activeSaleListId,
    pricingVersion,
    catalogoDeLaPc,
    ventaDeLaPc,
  ]);
  const pricingEnUso = conCatalogoDeTrabajo ? catalogoDeVenta.pricing : pricing;
  const errorDePrecios = conCatalogoDeTrabajo
    ? catalogoDeVenta.error
    : pricingError;
  // Reglas de redondeo (SISTEMA-184): el precio del producto queda exacto y se
  // redondea sólo acá. La API hace la misma cuenta al cobrar.
  const [reglasDeRedondeo, setReglasDeRedondeo] = useState(() =>
    reglasRecordadas(organizationId),
  );
  const [versionDeReglas, setVersionDeReglas] = useState(0);
  useEffect(() => {
    if (!active) return;
    let current = true;
    getReglasParaVentas(token, organizationId)
      .then((reglas) => current && setReglasDeRedondeo(reglas))
      // Sin reglas a mano se muestra el precio exacto; la API revisa al cobrar.
      .catch(() => current && setReglasDeRedondeo((antes) => antes ?? []));
    return () => {
      current = false;
    };
  }, [active, token, organizationId, versionDeReglas]);
  useEffect(
    () =>
      active
        ? subscribeSalesDataRefresh(() =>
            setVersionDeReglas((version) => version + 1),
          )
        : undefined,
    [active],
  );
  const redondeo = useMemo(
    () => redondeadorDe(reglasDeRedondeo ?? []),
    [reglasDeRedondeo],
  );
  const preparacion = useMemo(
    () => ({
      redondeo,
      catalogo: catalogProducts,
      precios:
        reglasDeRedondeo && pricingEnUso?.key === pricingKey
          ? pricingEnUso.data
          : undefined,
      enTandas: !conCatalogoDeTrabajo && catalogProducts.length > 4000,
    }),
    [
      catalogProducts,
      pricingEnUso,
      pricingKey,
      conCatalogoDeTrabajo,
      reglasDeRedondeo,
      redondeo,
    ],
  );
  const [preparados, setPreparados] = useState<{
    origen: typeof preparacion;
    resultado: ReturnType<typeof productosDeVenta>;
  }>();
  useEffect(() => {
    if (!preparacion.enTandas) {
      setPreparados(undefined);
      return;
    }
    const ctrl = new AbortController();
    void productosDeVentaLocal(
      preparacion.catalogo,
      preparacion.precios,
      ctrl.signal,
      preparacion.redondeo,
    )
      .then((resultado) => {
        if (!ctrl.signal.aborted)
          setPreparados({ origen: preparacion, resultado });
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          setPricingError("No se pudieron preparar los precios de esta PC.");
      });
    return () => ctrl.abort();
  }, [preparacion]);
  const esperandoProductos =
    preparacion.enTandas && preparados?.origen !== preparacion;
  const pricingReady =
    reglasDeRedondeo !== undefined &&
    (conCatalogoDeTrabajo
      ? catalogoDeVenta.preciosListos && !catalogoDeVenta.error
      : !esperandoProductos &&
        !pricingLoading &&
        !pricingError &&
        pricing?.key === pricingKey);
  const {
    productos: products,
    importes: preciosPorProducto,
    codigos: productosPorCodigo,
  } = useMemo(() => {
    if (!preparacion.enTandas)
      return productosDeVenta(
        preparacion.catalogo,
        preparacion.precios,
        preparacion.redondeo,
      );
    if (
      preparados?.origen === preparacion ||
      (preparados &&
        preparados.origen.catalogo === preparacion.catalogo &&
        !preparados.origen.precios)
    )
      return preparados.resultado;
    return productosDeVenta([]);
  }, [preparacion, preparados]);
  // Si cambió el precio efectivo de un renglón, revisar el cobro. No se
  // altera una operación ya enviada o pendiente de resolución por QR.
  const preciosDelCarrito = useRef(new Map<string, string | null>());
  useEffect(() => {
    if (
      !active ||
      !conCatalogoDeTrabajo ||
      !pricingReady ||
      !preciosPorProducto ||
      submitting ||
      cobroMp
    )
      return;
    const anteriores = preciosDelCarrito.current;
    const nuevos = new Map(
      idsDelCarrito.map((id) => [id, preciosPorProducto.get(id) ?? null]),
    );
    preciosDelCarrito.current = nuevos;
    const modificados = new Set(
      idsDelCarrito.filter(
        (id) => anteriores.has(id) && anteriores.get(id) !== nuevos.get(id),
      ),
    );
    if (!modificados.size) return;
    setPayments([]);
    setCheckoutOpen(false);
    setLines((actual) =>
      actual.map((line) =>
        modificados.has(line.productId)
          ? { ...line, requestedUnitPriceMinor: undefined }
          : line,
      ),
    );
    error("Cambió el precio de la venta. Revisá los importes antes de cobrar.");
  }, [
    active,
    conCatalogoDeTrabajo,
    pricingReady,
    preciosPorProducto,
    idsDelCarrito,
    submitting,
    cobroMp,
    error,
  ]);
  // Ofertas (SISTEMA-103): se aplican solas en el carrito. La API las
  // recalcula al confirmar; si no coinciden responde 409 y se actualizan.
  const [ofertasVigentes, setOfertasVigentes] = useState<OfertaMotor[]>([]);
  const [ofertasVersion, setOfertasVersion] = useState(0);
  const [ahoraOfertas, setAhoraOfertas] = useState(() => new Date());
  const [avisoOfertas, setAvisoOfertas] = useState("");
  // Sugerencias que la cajera descartó en esta venta.
  const [ofertasDescartadas, setOfertasDescartadas] = useState<string[]>([]);
  // Ofertas que la cajera quitó de toda la venta (la API también las saltea).
  const [ofertasQuitadas, setOfertasQuitadas] = useState<string[]>([]);
  useEffect(() => {
    if (!active) return;
    let current = true;
    void getOfertasVigentes(token, organizationId)
      .then((items) => {
        if (!current) return;
        setOfertasVigentes(items);
        // La hora de la vigencia se renueva junto con las ofertas: si no,
        // una oferta recién creada parecía programada hasta el próximo
        // refresco (la hora quedaba la de cuando se salió de Ventas).
        setAhoraOfertas(new Date());
      })
      // Sin ofertas guardadas se vende sin ofertas; la API decide al cobrar.
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [active, token, organizationId, ofertasVersion]);
  useEffect(() => {
    if (!active) return;
    // La vigencia depende de la hora (días y franjas): se revisa seguido,
    // y enseguida al volver a Ventas.
    setAhoraOfertas(new Date());
    const timer = window.setInterval(() => setAhoraOfertas(new Date()), 30_000);
    const unsubscribe = subscribeSalesDataRefresh(() =>
      setOfertasVersion((version) => version + 1),
    );
    return () => {
      window.clearInterval(timer);
      unsubscribe();
    };
  }, [active]);
  const listPriceOf = (productId: string) =>
    Number(productoPorId(products, productId)?.prices[0]?.amountMinor ?? 0);
  // Aumento general pedido (SISTEMA-184), excluyente con el descuento general.
  const [recargoGeneral, setRecargoGeneral] = useState(0);
  useEffect(() => {
    if (!lines.length) setRecargoGeneral(0);
  }, [lines.length]);
  const subtotalSinRecargo = lines.reduce(
    (sum, line) =>
      sum +
      Number(
        line.requestedUnitPriceMinor ??
          line.unitPriceMinor ??
          productoPorId(products, line.productId)?.prices[0]?.amountMinor ??
          0,
      ) *
        line.quantity,
    0,
  );
  const discountMinor = lines.reduce(
    (sum, line) => sum + line.discountMinor,
    0,
  );
  const renglonesOferta = lines.map((line) => ({
    productId: line.productId,
    description: line.description,
    quantity: line.quantity,
    listPriceMinor: listPriceOf(line.productId),
    requestedUnitPriceMinor: line.requestedUnitPriceMinor,
    skipOffers: line.skipOffers,
  }));
  const contextoOfertas = {
    ahora: ahoraOfertas,
    branchId,
    priceListId: activeSaleListId || null,
  };
  const ofertasVenta = ofertasVigentes.filter(
    (oferta) => !ofertasQuitadas.includes(oferta.id),
  );
  // Ofertas sin mirar el cobro: las del carrito.
  const ofertasBase = ofertasDelCarrito(
    renglonesOferta,
    catalogProducts,
    ofertasVenta,
    contextoOfertas,
  );
  // El aumento va adentro del precio de cada producto, después de las ofertas:
  // el ticket muestra sólo el precio final.
  const recargosPorUnidad = new Map(
    repartirRecargo(
      lines.map((line) => ({
        cantidad: line.quantity,
        netoMinor:
          Number(
            line.requestedUnitPriceMinor ??
              line.unitPriceMinor ??
              listPriceOf(line.productId),
          ) *
            line.quantity -
          (line.description
            ? 0
            : (ofertasBase.porProducto.get(line.productId)?.ahorroMinor ?? 0)),
      })),
      recargoGeneral,
    ).map((recargo, indice) => [lines[indice]!.productId, recargo]),
  );
  const recargoUnitario = (id: string) => recargosPorUnidad.get(id) ?? 0;
  const recargoMinor = lines.reduce(
    (suma, line) => suma + recargoUnitario(line.productId) * line.quantity,
    0,
  );
  const subtotal = subtotalSinRecargo + recargoMinor;
  // Lo que la cajera bajó o subió en Precio unit. o en la columna Descuento.
  const cambioDePrecio = (line: (typeof lines)[number]) =>
    line.description || line.requestedUnitPriceMinor == null
      ? 0
      : (line.requestedUnitPriceMinor +
          recargoUnitario(line.productId) -
          listPriceOf(line.productId)) *
        line.quantity;
  const rebajasMinor = lines.reduce(
    (suma, line) => suma + Math.max(-cambioDePrecio(line), 0),
    0,
  );
  // Puntos de clientes (SISTEMA-129): sólo con un cliente cargado (nunca
  // Público general) y con conexión. Se usan como descuento después de las
  // ofertas y del descuento general; la API revalida todo al cobrar.
  const [puntosEstado, setPuntosEstado] = useState<EstadoPuntos | null>(null);
  const [puntosCliente, setPuntosCliente] = useState<PuntosCliente | null>(
    null,
  );
  const [puntosAUsar, setPuntosAUsar] = useState(0);
  const { enLinea: puntosEnLinea } = useConectividad();
  const reglasPuntos = puntosEstado?.reglas
    ? reglasDe(puntosEstado.reglas)
    : null;
  // Ventas no elige pedidos del catálogo (SISTEMA-131): siempre canal Farmacia.
  const canalPuntosActivo = Boolean(puntosEstado?.pos);
  const puntosDisponiblesVenta = puntosCliente
    ? Math.max(0, Math.min(puntosCliente.saldo, puntosCliente.disponible))
    : 0;
  // Premio de los juegos (SISTEMA-132): descuento sobre el total con
  // ofertas y descuento general, antes de los puntos. La API lo revalida.
  const [premioVenta, setPremioVenta] = useState<PremioDeVenta | null>(null);
  const [premioOpen, setPremioOpen] = useState(false);
  const premioSobre = (ofertasMinor: number) =>
    premioVenta
      ? descuentoDelPremio(
          premioVenta.tipo,
          premioVenta.valor,
          subtotal - ofertasMinor - discountMinor,
        )
      : 0;
  // El premio es del cliente que lo ganó: si cambian el cliente, se quita.
  useEffect(() => {
    if (premioVenta && customerId !== premioVenta.customerId)
      setPremioVenta(null);
  }, [customerId, premioVenta]);
  const maximoPuntos =
    customerId && reglasPuntos && canalPuntosActivo && puntosEnLinea
      ? maximoCanjeable(
          reglasPuntos,
          puntosDisponiblesVenta,
          BigInt(
            Math.max(
              0,
              subtotal -
                ofertasBase.totalMinor -
                discountMinor -
                premioSobre(ofertasBase.totalMinor),
            ),
          ),
        )
      : 0;
  const puntosVenta = Math.min(puntosAUsar, maximoPuntos);
  const pointsDiscountMinor =
    reglasPuntos && puntosVenta > 0
      ? Number(descuentoDePuntos(reglasPuntos, puntosVenta))
      : 0;
  // Ofertas por medio de pago (SISTEMA-103): dependen de cómo se cobra. El
  // total de la venta incluye lo que no pasa por el motor (conceptos, precios
  // especiales, descuento general), igual que en la API.
  const hayOfertaPorPago = ofertasVigentes.some(
    (oferta) => oferta.type === "PAYMENT_METHOD",
  );
  const ofertasConPagos = (pagos: readonly PagoCobro[]) => {
    if (!hayOfertaPorPago) return ofertasBase;
    const brutoMotorMinor = renglonesOferta
      .filter(
        (renglon) =>
          !renglon.description &&
          productoPorId(catalogProducts, renglon.productId),
      )
      .reduce(
        (suma, renglon) => suma + renglon.listPriceMinor * renglon.quantity,
        0,
      );
    return ofertasDelCarrito(renglonesOferta, catalogProducts, ofertasVenta, {
      ...contextoOfertas,
      cobro: {
        pagos: pagos.map((pago) => ({
          method: pago.method,
          amountMinor: BigInt(pago.amountMinor),
        })),
        otrosMinor: BigInt(
          subtotal - discountMinor - pointsDiscountMinor - brutoMotorMinor,
        ),
      },
    });
  };
  const totalConPagos = (pagos: readonly PagoCobro[]) => {
    const ofertasMinor = ofertasConPagos(pagos).totalMinor;
    return (
      subtotal -
      ofertasMinor -
      discountMinor -
      premioSobre(ofertasMinor) -
      pointsDiscountMinor
    );
  };
  // Con la ventana de cobro abierta, el total se calcula con los pagos
  // cargados y el que se está cargando (sin importe escrito, el que salda).
  const montoAutomatico = useRef("");
  const ofertasCarrito =
    checkoutOpen && hayOfertaPorPago
      ? ofertasConPagos(
          pagosDelCobro({
            pagos: payments,
            metodo: method,
            montoEscrito:
              paymentAmount.trim() && paymentAmount !== montoAutomatico.current
                ? parseArgentineAmountMinor(paymentAmount)
                : undefined,
            totalCon: totalConPagos,
          }),
        )
      : ofertasBase;
  // Nombre y precio efectivo de un producto, para explicar sus ofertas.
  const productoVenta = (id: string) => {
    const producto = productoPorId(products, id);
    return producto
      ? {
          nombre: [producto.name, producto.presentation]
            .filter(Boolean)
            .join(" · "),
          precioMinor: Number(producto.prices[0]?.amountMinor ?? 0),
        }
      : undefined;
  };
  const ofertasActivasDe = (producto: CatalogProduct) =>
    ofertasDelProducto(producto, ofertasVigentes, ahoraOfertas, branchId)
      .filter(({ estado }) => estado === "ACTIVA")
      .map(({ oferta }) => detalleOfertaVenta(oferta, productoVenta));
  const cantidadEnCarrito = (productId: string) =>
    lines.find((line) => !line.description && line.productId === productId)
      ?.quantity ?? 0;
  const sugerenciasCarrito: SugerenciaCarrito[] =
    ofertasBase.sugerencias.flatMap((sugerencia): SugerenciaCarrito[] => {
      const oferta = ofertasVigentes.find(
        (item) => item.id === sugerencia.offerId,
      );
      if (!oferta) return [];
      // Por medio de pago: se aplica en el cobro, acá sólo se avisa.
      if (sugerencia.medioDePago)
        return [
          {
            id: oferta.id,
            label: sugerencia.label,
            nombre: oferta.name,
            agregar: `Pagando con ${textoMedios(sugerencia.medioDePago.medios)}`,
            gana: `ahorrás ${money(Number(sugerencia.medioDePago.ahorroMinor))} (se aplica al cobrar)`,
          },
        ];
      // Por monto de compra: cuánto falta para llegar.
      if (sugerencia.porMonto)
        return [
          {
            id: oferta.id,
            label: sugerencia.label,
            nombre: oferta.name,
            agregar: `Sumá ${money(Number(sugerencia.porMonto.faltaMinor))} más`,
            gana: `y tenés ${oferta.percentBps ? `${String(oferta.percentBps / 100).replace(".", ",")}%` : money(Number(oferta.amountMinor ?? 0n))} menos con «${oferta.name}»`,
          },
        ];
      if (oferta.type === "BUNDLE") {
        const detalle = detalleOfertaVenta(oferta, productoVenta).combo;
        const componentes = detalle?.componentes ?? [];
        const armados = Math.min(
          ...componentes.map((item) =>
            Math.floor(cantidadEnCarrito(item.productId) / item.cantidad),
          ),
        );
        return [
          {
            id: oferta.id,
            label: sugerencia.label,
            nombre: oferta.name,
            ...partesSugerencia(oferta, sugerencia.faltan, {
              combo: {
                faltantes: componentes.flatMap((item) => {
                  const falta =
                    item.cantidad * (armados + 1) -
                    cantidadEnCarrito(item.productId);
                  return falta > 0
                    ? [`${falta > 1 ? `${falta} × ` : ""}${item.nombre}`]
                    : [];
                }),
                ahorroMinor: detalle
                  ? detalle.listaMinor - detalle.comboMinor
                  : 0,
                listaMinor: detalle?.listaMinor ?? 0,
              },
            }),
            combo: true,
            componentes: componentes.map((item) => ({
              nombre: item.nombre,
              cantidad: item.cantidad,
              enCarrito:
                cantidadEnCarrito(item.productId) - armados * item.cantidad,
            })),
            accion: {
              texto: "Completar",
              onClick: () => {
                for (const item of componentes) {
                  const falta =
                    item.cantidad * (armados + 1) -
                    cantidadEnCarrito(item.productId);
                  if (falta > 0 && !addProductToSale(item.productId, falta))
                    return;
                }
              },
            },
          },
        ];
      }
      const productoId = sugerencia.productIds[0];
      return [
        {
          id: oferta.id,
          label: sugerencia.label,
          nombre: oferta.name,
          ...partesSugerencia(oferta, sugerencia.faltan, {
            enCarrito: sugerencia.productIds.reduce(
              (suma, id) => suma + cantidadEnCarrito(id),
              0,
            ),
          }),
          ...(productoId
            ? {
                accion: {
                  texto: `Agregar ${sugerencia.faltan}`,
                  onClick: () => {
                    addProductToSale(productoId, sugerencia.faltan);
                  },
                },
              }
            : {}),
        },
      ];
    });
  const ahorroOferta = (productId: string) =>
    ofertasCarrito.porProducto.get(productId)?.ahorroMinor ?? 0;
  const offerSavings = ofertasCarrito.totalMinor;
  // El aviso de "cambió una oferta" mira el carrito sin el cobro: cambiar el
  // medio de pago no es que cambió una oferta.
  const ahorroBase = ofertasBase.totalMinor;
  // Si cambia el ahorro sin que cambie el carrito (venció, empezó o se
  // modificó una oferta, o se reanudó la venta), se avisa a la cajera.
  // Cliente y lista entran en la firma: cambiarlos no es "cambió una oferta".
  const firmaCarrito = JSON.stringify([
    activeSaleListId,
    // Quitar una oferta a mano no es "cambió una oferta".
    ofertasQuitadas,
    lines.map((line) => [
      line.productId,
      line.quantity,
      line.requestedUnitPriceMinor ?? null,
      // Elegir "No aplicar" no es "cambió una oferta".
      line.skipOffers ?? false,
    ]),
  ]);
  const ultimoAhorro = useRef<{ firma: string; ahorro: number }>(undefined);
  useEffect(() => {
    const previo = ultimoAhorro.current;
    ultimoAhorro.current = { firma: firmaCarrito, ahorro: ahorroBase };
    if (!lines.length) {
      setAvisoOfertas("");
      setOfertasDescartadas([]);
      setOfertasQuitadas([]);
    } else if (
      previo &&
      previo.firma === firmaCarrito &&
      previo.ahorro !== ahorroBase
    )
      setAvisoOfertas(
        ahorroBase < previo.ahorro
          ? "Una oferta del carrito venció o cambió. Revisá el total antes de cobrar."
          : "Se aplicó una oferta al carrito. Revisá el total antes de cobrar.",
      );
  }, [firmaCarrito, ahorroBase, lines.length]);
  const [receipt, setReceipt] = useState<Receipt>();
  const [conceptOpen, setConceptOpen] = useState(false);
  const [creditAccounts, setCreditAccounts] = useState<CustomerAccount[]>([]);
  const creditAccount = creditAccounts.find(
    (account) => account.id === customerId,
  );
  useEffect(() => {
    if (!active) return;
    let current = true;
    let revision = 0;
    const unsubscribe = subscribeSalesDataRefresh(() => {
      const requested = ++revision;
      const isCurrent = () => current && requested === revision;
      void getParties(token, organizationId, "customers")
        .then((items) => {
          if (isCurrent()) setCustomers(items);
        })
        .catch(() => {
          if (isCurrent())
            error(
              "No se pudo actualizar el listado de clientes. Volvé a entrar a Ventas para reintentar.",
            );
        });
      void getCustomerAccounts(token, organizationId, branchId)
        .then((items) => {
          if (isCurrent()) setCreditAccounts(items);
        })
        // Si falla siguen las de antes: el crédito lo decide la API al vender.
        .catch(() => {});
    });
    return () => {
      current = false;
      unsubscribe();
    };
  }, [active, token, organizationId, branchId, receipt, error]);
  useEffect(() => {
    setPayments((current) =>
      current.filter((payment) => payment.method !== "ACCOUNT"),
    );
    setMethod((current) => (current === "ACCOUNT" ? "CASH" : current));
  }, [customerId]);
  // Puntos (SISTEMA-129): estado del programa y saldo del cliente elegido.
  // Ventas sigue montada al ir a otra pantalla: a la vuelta se actualizan sin
  // borrar los puntos que ya se habían puesto en la venta (SISTEMA-194).
  useEffect(() => {
    if (!puntosHabilitados) {
      setPuntosEstado(null);
      return;
    }
    if (!active) return;
    let vigente = true;
    getEstadoPuntos(token, organizationId)
      .then((estado) => {
        if (vigente) setPuntosEstado(estado);
      })
      .catch(() => {
        if (vigente) setPuntosEstado(null);
      });
    return () => {
      vigente = false;
    };
  }, [active, puntosHabilitados, token, organizationId]);
  useEffect(() => {
    setPuntosAUsar(0);
    setPuntosCliente(null);
  }, [customerId, organizationId, receipt]);
  const conPuntos = Boolean(
    puntosEstado?.habilitado && puntosEstado.configurado,
  );
  useEffect(() => {
    if (!active || !customerId || !conPuntos) return;
    let vigente = true;
    getPuntosCliente(token, organizationId, customerId)
      .then((datos) => {
        if (vigente) setPuntosCliente(datos);
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [active, customerId, conPuntos, token, organizationId, receipt]);
  const mostrarPuntos = Boolean(
    customerId && puntosCliente && puntosEstado?.pos,
  );
  const [clientOperationId, setClientOperationId] = useState(() =>
    crypto.randomUUID(),
  );
  // Ventas cobradas sin conexión que todavía no llegaron al servidor: su stock
  // se descuenta de lo que se ve, para no vender de más (SISTEMA-64).
  const alcance = alcanceDe({ email: userKey });
  const bandeja = useBandejaVentas(alcance);
  const pendientesLocales = useMemo(
    // Lo vendido en la PC por cualquiera y todavía no enviado.
    () => unidadesPendientes(bandeja.deLaPc, organizationId, branchId),
    [bandeja.deLaPc, organizationId, branchId],
  );
  const [ticketSinConexion, setTicketSinConexion] = useState<ThermalTicket>();
  const [ventaGuardada, setVentaGuardada] = useState("");
  const stockByProduct = useMemo(
    () => stockDeVenta(stock, pendientesLocales),
    [stock, pendientesLocales],
  );
  const memoriaVenta = useMemoriaDePantallas();
  const mostrador = memoriaVenta?.mostrador;
  const primeraPagina = useMemo(() => {
    if (!mostrador) return [];
    const totales = stockDeVenta(mostrador.lotes, pendientesLocales);
    return mostrador.productos.flatMap((product) => {
      const cantidades = totales.get(product.id);
      // Los talles y colores aparecen ya agrupados, con la búsqueda.
      if (!cantidades?.available || product.modeloId) return [];
      const oferta = ofertasDelProducto(
        product,
        memoriaVenta?.productos.ofertas ?? [],
        new Date(),
        branchId,
      ).find((item) => item.estado === "ACTIVA")?.oferta;
      return [
        {
          product,
          ...cantidades,
          offer: oferta
            ? detalleOfertaVenta(oferta, () => undefined).label
            : undefined,
        },
      ];
    });
  }, [mostrador, pendientesLocales, memoriaVenta, branchId]);
  const productStock = (id: string) =>
    stockByProduct.get(id) ?? { available: 0, expired: 0 };
  const available = (id: string) => productStock(id).available;
  const premioDescuentoMinor = premioSobre(offerSavings);
  const total =
    subtotal -
    offerSavings -
    discountMinor -
    premioDescuentoMinor -
    pointsDiscountMinor;
  const searchTerm = productQuery.trim().toLocaleLowerCase();
  // Productos por código de barras (SISTEMA-175): antes se recorrían todos
  // en cada dibujo para ver si lo escrito era un código.
  // El índice se prepara con los precios para cada versión del catálogo.
  const exactBarcodeProduct = searchTerm
    ? productoPorId(
        products,
        productosPorCodigo.get(searchTerm)?.find((id) => available(id) > 0),
      )
    : undefined;
  // Un exhibidor se vende como N unidades del producto base.
  const packSale =
    searchTerm && !exactBarcodeProduct
      ? packSaleProduct(searchTerm, products, salePacks)
      : null;
  // La búsqueda se filtra diferida (SISTEMA-175): la letra aparece al
  // instante y el filtro de decenas de miles de productos corre después.
  const busquedaDiferida = useDeferredValue(productQuery);
  // Con conexión busca el servidor (SISTEMA-177): no se filtra el catálogo
  // entero en cada letra. Sin conexión, lo que tiene la PC, como antes.
  const [reintentosDeBusqueda, setReintentosDeBusqueda] = useState(0);
  const busquedaVenta = useBusquedaDeVenta({
    token,
    organizationId,
    branchId,
    texto: productQuery,
    categoryId: catalogCategoryId,
    soloConStock: catalogInStockOnly,
    soloGenericos: catalogGenericOnly,
    porModelo: !conMedicamentos,
    recarga: reintentosDeBusqueda,
    activo: active && origenDeVenta.pedir,
  });
  const ventaEnServidor = conCatalogoDeTrabajo;
  // El catálogo de trabajo se renueva con cada render. Sin conexión
  // separar el filtro local evita repetirlo al dibujar la letra.
  const consultaLocal = useMemo(
    () => ({
      productos: products,
      stock: (id: string) =>
        stockByProduct.get(id) ?? { available: 0, expired: 0 },
      filtros: {
        query: busquedaDiferida,
        categoryId: catalogCategoryId,
        inStockOnly: catalogInStockOnly,
        genericOnly: catalogGenericOnly,
      },
    }),
    [
      products,
      stockByProduct,
      busquedaDiferida,
      catalogCategoryId,
      catalogInStockOnly,
      catalogGenericOnly,
    ],
  );
  const porTandas =
    !conCatalogoDeTrabajo &&
    products.length > 4000 &&
    !!busquedaDiferida.trim();
  const [resultadoLocal, setResultadoLocal] = useState<{
    consulta: typeof consultaLocal;
    filas: typeof products;
  }>();
  useEffect(() => {
    if (!porTandas || !posVisible) {
      setResultadoLocal(undefined);
      return;
    }
    const controlador = new AbortController();
    void filtrarVentaPorTandas(
      consultaLocal.productos,
      consultaLocal.stock,
      consultaLocal.filtros,
      controlador.signal,
    )
      .then((filas) => {
        if (!controlador.signal.aborted)
          setResultadoLocal({ consulta: consultaLocal, filas });
      })
      .catch(() => {
        if (!controlador.signal.aborted)
          error("No se pudo buscar en la copia de la PC.");
      });
    return () => controlador.abort();
  }, [porTandas, posVisible, consultaLocal, error]);
  const filasLocales = useMemo(() => {
    if (ventaEnServidor || !posVisible) return [];
    if (porTandas)
      return resultadoLocal?.consulta === consultaLocal
        ? resultadoLocal.filas
        : [];
    return filterSaleCatalog(
      consultaLocal.productos,
      consultaLocal.stock,
      consultaLocal.filtros,
    );
  }, [ventaEnServidor, posVisible, porTandas, consultaLocal, resultadoLocal]);
  const resultadoVigente = conCatalogoDeTrabajo
    ? busquedaVenta.vigente
    : !origenDeVenta.armando &&
      busquedaDiferida === productQuery &&
      (!porTandas || resultadoLocal?.consulta === consultaLocal);
  const catalogMatches = useMemo(
    () =>
      ventaEnServidor
        ? (busquedaVenta.ids ?? []).flatMap((id) => {
            // Se muestra cuando ya llegaron su stock y su precio.
            if (!catalogoDeVenta.listo(id)) return [];
            const producto = productoPorId(products, id);
            // "Con stock" mira lo vendible menos lo cobrado sin conexión.
            return producto &&
              (!catalogInStockOnly || available(producto.id) > 0)
              ? [producto]
              : [];
          })
        : filasLocales,
    // available sale de stockByProduct.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      products,
      stockByProduct,
      filasLocales,
      catalogInStockOnly,
      ventaEnServidor,
      busquedaVenta.ids,
      catalogoDeVenta,
    ],
  );
  // Los resultados de la búsqueda entran al catálogo de trabajo.
  const agregarAlCatalogo = catalogoDeVenta.agregar;
  useEffect(() => {
    if (conCatalogoDeTrabajo) agregarAlCatalogo(busquedaVenta.productos);
  }, [conCatalogoDeTrabajo, busquedaVenta.productos, agregarAlCatalogo]);
  // Talles y colores (SISTEMA-184): un renglón por modelo. Con conexión los
  // junta el servidor; sin ella, acá, con lo que tiene la PC.
  const { filas: encontradosPorModelo, grupos: gruposDeVenta } = useMemo(
    () =>
      ventaEnServidor
        ? { filas: catalogMatches, grupos: busquedaVenta.grupos }
        : agruparPorModelo(
            catalogMatches,
            products,
            (id) => stockByProduct.get(id)?.available ?? 0,
          ),
    [
      ventaEnServidor,
      catalogMatches,
      busquedaVenta.grupos,
      products,
      stockByProduct,
    ],
  );
  const grupoDe = (id: string | undefined) =>
    gruposDeVenta.find((grupo) => grupo.productId === id);
  // Una combinación elegida a propósito (tocada en la venta) no es el modelo.
  const [combinacionElegida, setCombinacionElegida] = useState("");
  const [eligiendoTalle, setEligiendoTalle] = useState<{
    modeloId: string;
    nombre: string;
    ids?: string[];
    error?: string;
  }>();
  // El código del exhibidor no es de ningún producto: se muestra su envase base.
  const catalogRows = !resultadoVigente
    ? []
    : (packSale && !catalogMatches.length
        ? [packSale.product]
        : encontradosPorModelo
      ).slice(0, SALE_CATALOG_ROW_LIMIT);
  // Mientras se escribe, el primer resultado vendible queda elegido para Enter.
  const selectedCatalogProduct =
    productoPorId(products, productId) ??
    (searchTerm
      ? (exactBarcodeProduct ??
        packSale?.product ??
        catalogRows.find(
          (item) => (grupoDe(item.id)?.disponible ?? available(item.id)) > 0,
        ))
      : undefined);
  const grupoElegido =
    selectedCatalogProduct &&
    selectedCatalogProduct.id !== exactBarcodeProduct?.id &&
    selectedCatalogProduct.id !== combinacionElegida
      ? grupoDe(selectedCatalogProduct.id)
      : undefined;
  // Con el código de un exhibidor la cantidad es su factor: no depende de la
  // selección de la fila, que vuelve la cantidad a 1.
  const saleDetailQuantity =
    packSale && selectedCatalogProduct?.id === packSale.product.id
      ? packSale.factor
      : detailQuantity;
  // Lo que muestra el cuadro: lo elegido, o si no hay nada elegido ni se
  // está buscando, el último producto agregado que sigue en la venta.
  const productoEnCuadro =
    selectedCatalogProduct ??
    (!searchTerm &&
    lines.some(
      (line) => line.productId === ultimoEnCuadroId && !line.description,
    )
      ? productoPorId(products, ultimoEnCuadroId)
      : undefined);
  // Categorías del filtro (SISTEMA-180): con conexión el catálogo de trabajo
  // tiene sólo lo que se ve; las categorías salen de la lista de la farmacia.
  const [categoriasDeVenta, setCategoriasDeVenta] =
    useState<{ id: string; name: string; _count?: { products: number } }[]>();
  useEffect(() => {
    if (!active || !origenDeVenta.pedir) return;
    let vigente = true;
    void getCatalogOptions(token, organizationId)
      .then((opciones) => {
        if (vigente) setCategoriasDeVenta(opciones.categories);
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [active, origenDeVenta.pedir, token, organizationId]);
  const opcionesDeCategoria = useMemo(
    () =>
      conCatalogoDeTrabajo && categoriasDeVenta
        ? saleCategoryOptions(
            categoriasDeVenta
              .filter((c) => c._count?.products !== 0)
              .map((category) => ({ category })),
          )
        : saleCategoryOptions(products),
    [conCatalogoDeTrabajo, categoriasDeVenta, products],
  );
  // La presentación en que se abre la caja (SISTEMA-180): con conexión puede
  // no estar en el catálogo de trabajo y sin ella no se ofrecía «Blíster».
  const vinculoEnCuadro = productoEnCuadro?.splitTargetProductId;
  useEffect(() => {
    if (conCatalogoDeTrabajo && vinculoEnCuadro)
      void asegurarProductos([vinculoEnCuadro]).catch(() => {});
  }, [conCatalogoDeTrabajo, vinculoEnCuadro, asegurarProductos]);
  const focusProductSearch = () =>
    window.requestAnimationFrame(() => productSearchRef.current?.focus());
  const selectCatalogProduct = (id: string | undefined) => {
    if (!id) return;
    setCombinacionElegida("");
    setProductId(id);
    setDetailQuantity(1);
  };
  // Abre la grilla de talles y colores y trae todas las combinaciones con su
  // stock y su precio; sin conexión ya están en la PC.
  const elegirTalle = (modelo: { modeloId: string; nombre: string }) => {
    const { modeloId, nombre } = modelo;
    setEligiendoTalle({ modeloId, nombre });
    if (!conCatalogoDeTrabajo) {
      setEligiendoTalle({
        modeloId,
        nombre,
        ids: products
          .filter((p) => p.modeloId === modeloId && p.active)
          .map((p) => p.id),
      });
      return;
    }
    const mismo = (actual: typeof eligiendoTalle) =>
      actual?.modeloId === modeloId;
    getModelo(token, organizationId, modeloId, branchId)
      .then(async ({ combinaciones }) => {
        const ids = combinaciones
          .filter((c) => c.activo)
          .map((c) => c.productId);
        await asegurarProductos(ids);
        setEligiendoTalle((actual) =>
          mismo(actual) ? { modeloId, nombre, ids } : actual,
        );
      })
      .catch((causa: unknown) =>
        setEligiendoTalle((actual) =>
          mismo(actual)
            ? {
                modeloId,
                nombre,
                error:
                  causa instanceof Error
                    ? causa.message
                    : "No se pudieron cargar los talles.",
              }
            : actual,
        ),
      );
  };
  // Elegir un equivalente o tocar un producto de la venta: el buscador pasa a
  // ese producto (con sus otras presentaciones) y queda marcado en la lista.
  const mostrarEnBuscador = (id: string) => {
    const producto = productoPorId(products, id);
    if (!producto) return;
    setProductQuery(producto.name);
    setCatalogCategoryId("");
    selectCatalogProduct(id);
    setCombinacionElegida(id);
    focusProductSearch();
  };
  useEffect(() => {
    if (!aElegir || !productoPorId(products, aElegir)) return;
    setAElegir("");
    mostrarEnBuscador(aElegir);
  }, [products, aElegir]); // eslint-disable-line react-hooks/exhaustive-deps
  const clearCatalogSelection = () => {
    setProductId("");
    setProductQuery("");
    setDetailQuantity(1);
    focusProductSearch();
  };
  const addCatalogProduct = (id: string, quantity: number) => {
    const packQuantity = packSale?.product.id === id ? quantity : 0;
    if (!addProductToSale(id, quantity, packQuantity)) return;
    clearCatalogSelection();
  };
  const addProductToSale = (
    selectedProductId: string,
    requestedQuantity: number,
    packQuantity = 0,
  ) => {
    if (
      !Number.isInteger(requestedQuantity) ||
      requestedQuantity < 1 ||
      requestedQuantity > available(selectedProductId)
    ) {
      const disponible = available(selectedProductId);
      const nombre =
        productoPorId(products, selectedProductId)?.name ?? "El producto";
      error(
        disponible > 0
          ? `Hay ${disponible} disponibles de ${nombre}. Revisá la cantidad.`
          : `${nombre} no tiene stock disponible en esta sucursal. Si llegó mercadería, ingresala desde Inventario o Compras.`,
      );
      return false;
    }
    setLines((current) => {
      const currentLine = current.find(
        (line) => line.productId === selectedProductId,
      );
      if (
        currentLine &&
        currentLine.quantity + requestedQuantity > available(selectedProductId)
      ) {
        error("La cantidad acumulada supera el stock disponible.");
        return current;
      }
      if (!currentLine) {
        return [
          ...current,
          {
            productId: selectedProductId,
            quantity: requestedQuantity,
            discountMinor: 0,
            packQuantity,
          },
        ];
      }
      return current.map((line) =>
        line.productId === selectedProductId
          ? {
              ...line,
              quantity: line.quantity + requestedQuantity,
              packQuantity: (line.packQuantity ?? 0) + packQuantity,
            }
          : line,
      );
    });
    setLastAddedId(selectedProductId);
    setUltimoEnCuadroId(selectedProductId);
    return true;
  };
  // Lo que armó el asistente (SISTEMA-135) o se eligió en el buscador de
  // Inicio (SISTEMA-184): al carrito, una sola vez.
  const ventaYaCargada = useRef<VentaDelAsistente>(undefined);
  const agregarDelAsistente = useRef(addProductToSale);
  agregarDelAsistente.current = addProductToSale;
  const conCatalogoRef = useRef(conCatalogoDeTrabajo);
  conCatalogoRef.current = conCatalogoDeTrabajo;
  const asegurarRef = useRef(asegurarProductos);
  asegurarRef.current = asegurarProductos;
  const agregarCuandoEsteListoRef = useRef((id: string, quantity: number) => {
    void id;
    void quantity;
  });
  useEffect(() => {
    if (!ventaDelAsistente || ventaYaCargada.current === ventaDelAsistente)
      return;
    // En desarrollo React repite el efecto al abrir Ventas: sin esto, doble.
    ventaYaCargada.current = ventaDelAsistente;
    for (const renglon of ventaDelAsistente.renglones)
      if (conCatalogoRef.current) {
        // Lo que armó el asistente se pide y se agrega cuando llega.
        void asegurarRef.current([renglon.productId]).catch(() => {});
        agregarCuandoEsteListoRef.current(renglon.productId, renglon.quantity);
      } else agregarDelAsistente.current(renglon.productId, renglon.quantity);
    if (ventaDelAsistente.clienteId) setCustomerId(ventaDelAsistente.clienteId);
    // Lo que no encontró o no tiene stock ya lo dijo el chat.
    onVentaDelAsistenteUsada?.();
  }, [ventaDelAsistente, onVentaDelAsistenteUsada]);
  // Un escaneo en vuelo pertenece a una sola venta y contexto de precios.
  const [reinicioLector, setReinicioLector] = useState(0);
  const contextoLectura = useMemo(
    () => ({
      active,
      pricingKey,
      conCatalogoDeTrabajo,
      clientOperationId,
      reinicioLector,
      checkoutOpen,
    }),
    [
      active,
      pricingKey,
      conCatalogoDeTrabajo,
      clientOperationId,
      reinicioLector,
      checkoutOpen,
    ],
  );
  const lecturaActual = useRef(contextoLectura);
  lecturaActual.current = contextoLectura;
  const [porAgregar, setPorAgregar] = useState<
    {
      id: string;
      quantity: number;
      pack: number;
      lectura?: typeof contextoLectura;
    }[]
  >([]);
  const agregarCuandoEsteListo = (
    id: string,
    quantity: number,
    pack = 0,
    lectura?: typeof contextoLectura,
  ) => setPorAgregar((actual) => [...actual, { id, quantity, pack, lectura }]);
  agregarCuandoEsteListoRef.current = agregarCuandoEsteListo;
  useEffect(() => {
    if (!porAgregar.length) return;
    const descartados = porAgregar.filter(
      (item) =>
        item.lectura &&
        (item.lectura !== contextoLectura || catalogoDeVenta.error),
    );
    const listos = porAgregar.filter(
      (item) => !descartados.includes(item) && catalogoDeVenta.listo(item.id),
    );
    if (!listos.length && !descartados.length) return;
    setPorAgregar((actual) =>
      actual.filter(
        (item) => !listos.includes(item) && !descartados.includes(item),
      ),
    );
    for (const { id, quantity, pack } of listos)
      agregarDelAsistente.current(id, quantity, pack);
  }, [porAgregar, catalogoDeVenta, contextoLectura]);
  const scanIntoSale = (code: string, cantidad = 1) => {
    const codigo = code.trim();
    const encontrado = productoPorCodigoEn(products, codigo);
    const clave = externalGtin(codigo) ?? codigo;
    const pack = encontrado
      ? undefined
      : salePacks.find((p) => (externalGtin(p.barcode) ?? p.barcode) === clave);
    const base = pack?.baseBarcode ?? codigo;
    const producto = encontrado ?? productoPorCodigoEn(products, base);
    const factor = pack?.factor ?? 0;
    const unidades = factor || cantidad;
    if (
      producto &&
      (!conCatalogoDeTrabajo || catalogoDeVenta.listo(producto.id))
    ) {
      addProductToSale(producto.id, unidades, factor);
      return;
    }
    if (!conCatalogoDeTrabajo)
      return error("No se encontró un producto con ese código.");
    void productoPorCodigo(token, organizationId, branchId, base)
      .then((p) => {
        if (lecturaActual.current !== contextoLectura) return;
        if (!p?.active)
          return error("No se encontró un producto activo con ese código.");
        catalogoDeVenta.agregar([p]);
        agregarCuandoEsteListo(p.id, unidades, factor, contextoLectura);
      })
      .catch(() => {
        if (lecturaActual.current === contextoLectura)
          error("No se pudo buscar el código. Reintentá.");
      });
  };
  const add = (event: Pick<FormEvent, "preventDefault">) => {
    event.preventDefault();
    const accion = entradaDeVenta(
      productQuery,
      productId,
      resultadoVigente,
      !!exactBarcodeProduct || !!packSale,
    );
    if (accion === "codigo") {
      scanIntoSale(productQuery, detailQuantity);
      clearCatalogSelection();
      return;
    }
    if (accion === "esperar")
      return error("Esperá el resultado de la búsqueda para agregarlo.");
    if (!selectedCatalogProduct) return;
    if (grupoElegido) return elegirTalle(grupoElegido);
    addCatalogProduct(selectedCatalogProduct.id, saleDetailQuantity);
  };
  const updateLineQuantity = (
    productIdToUpdate: string,
    nextQuantity: number,
  ) => {
    if (!Number.isSafeInteger(nextQuantity)) return;
    if (nextQuantity < 1) {
      setLines((current) =>
        current.filter((line) => line.productId !== productIdToUpdate),
      );
      return;
    }
    const editingLine = lines.find(
      (line) => line.productId === productIdToUpdate,
    );
    const maximum = editingLine?.description
      ? conceptMaximumQuantity(editingLine.unitPriceMinor ?? 0)
      : available(productIdToUpdate);
    if (nextQuantity > maximum) {
      error(
        editingLine?.description
          ? "La cantidad supera el límite admitido para este importe."
          : "La cantidad supera el stock disponible.",
      );
      return;
    }
    setLines((current) =>
      current.map((line) =>
        line.productId === productIdToUpdate
          ? { ...line, quantity: nextQuantity }
          : line,
      ),
    );
  };
  /** Descuento (−) o aumento (+) general: uno reemplaza al otro. */
  const applyDiscount = (minor: number, signo: SignoDeAjuste) => {
    const nextDiscountMinor = signo === "-" ? minor : 0;
    const nextRecargoMinor = signo === "+" ? minor : 0;
    if (
      !Number.isSafeInteger(minor) ||
      minor < 0 ||
      nextDiscountMinor > subtotalSinRecargo - offerSavings
    ) {
      error("Indicá un descuento válido que no supere el subtotal.");
      return false;
    }
    const nextTotal =
      subtotalSinRecargo - offerSavings - nextDiscountMinor + nextRecargoMinor;
    let nextPayments: typeof payments;
    try {
      nextPayments = paymentsAfterDiscount(nextTotal, payments);
    } catch (cause) {
      error(
        cause instanceof Error
          ? cause.message
          : "Revisá los pagos antes de aplicar el descuento.",
      );
      return false;
    }
    setRecargoGeneral(nextRecargoMinor);
    setLines((current) =>
      distributeSaleDiscount(
        current,
        nextDiscountMinor,
        (line) =>
          Number(
            line.requestedUnitPriceMinor ??
              line.unitPriceMinor ??
              productoPorId(products, line.productId)?.prices[0]?.amountMinor ??
              0,
          ) *
            line.quantity -
          // El descuento general va después de las ofertas.
          (line.description ? 0 : ahorroOferta(line.productId)),
      ),
    );
    setPayments(nextPayments);
    return true;
  };
  const paid = payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
  // Aplicar o no las ofertas de un producto. Cambia el total: los pagos ya
  // cargados se descartan, como al cambiar la lista o el descuento.
  // Quitar o volver a aplicar una oferta en toda la venta.
  const cambiarOfertaQuitada = (offerId: string, quitada: boolean) => {
    setOfertasQuitadas((actuales) =>
      quitada
        ? [...new Set([...actuales, offerId])]
        : actuales.filter((id) => id !== offerId),
    );
    setPayments([]);
  };
  const cambiarSinOfertas = (productId: string, sinOfertas: boolean) => {
    setLines((current) =>
      current.map((item) =>
        !item.description && item.productId === productId
          ? { ...item, skipOffers: sinOfertas || undefined }
          : item,
      ),
    );
    setPayments([]);
  };
  const pagaConMp =
    checkoutOpen &&
    (method === "MERCADO_PAGO" ||
      payments.some((payment) => payment.method === "MERCADO_PAGO"));
  const documentType = comprobanteDelCobro({
    elegido: comprobante,
    conMercadoPago: pagaConMp,
    puedeFacturar: Boolean(fiscalCapabilities?.voucherTypes.length),
    elegidoConMercadoPago: comprobanteMp,
  });
  // Importe precargado por el sistema (lo que falta). Con ofertas por medio
  // de pago el total cambia según el medio: si la cajera no lo tocó, se
  // actualiza solo.
  const precargarMonto = (minor: number) => {
    const texto = cashAmountDraft(minor);
    montoAutomatico.current = texto;
    setPaymentAmount(texto);
  };
  useEffect(() => {
    if (!checkoutOpen || !hayOfertaPorPago || method === "ACCOUNT") return;
    if (!paymentAmount.trim() || paymentAmount !== montoAutomatico.current)
      return;
    const deseado = cashAmountDraft(Math.max(total - paid, 0));
    if (deseado === paymentAmount) return;
    montoAutomatico.current = deseado;
    setPaymentAmount(deseado);
  }, [checkoutOpen, hayOfertaPorPago, method, paymentAmount, total, paid]);
  const paymentAmountMinor = parseArgentineAmountMinor(paymentAmount);
  // Con la ventana de cobro abierta, los errores se muestran dentro de ella.
  const reportPayment = (message: string): undefined => {
    if (checkoutOpen) setCheckoutError(message);
    else error(message);
  };
  const groupedPayments = payments.reduce<
    { method: SalesPaymentMethod; amountMinor: number }[]
  >((groups, payment) => {
    const current = groups.find((group) => group.method === payment.method);
    if (current) {
      current.amountMinor += payment.amountMinor;
    } else {
      groups.push({ ...payment });
    }
    return groups;
  }, []);
  // Devuelve los pagos con el importe del campo agregado, o undefined si no es válido.
  const paymentsWithAmount = () => {
    const remaining = total - paid;
    if (remaining <= 0)
      return reportPayment("La venta ya está completamente cobrada.");
    if (method === "ACCOUNT" && !customerId)
      return reportPayment("Seleccioná un cliente para usar cuenta corriente.");
    const amountMinor = paymentAmount.trim() ? paymentAmountMinor : remaining;
    if (
      method === "MERCADO_PAGO" &&
      payments.some((payment) => payment.method === "MERCADO_PAGO")
    )
      return reportPayment(
        "Ya cargaste una parte con Mercado Pago. Completá con otro medio o quitala para cambiar el importe.",
      );
    if (amountMinor === undefined || amountMinor <= 0)
      return reportPayment("Indicá un importe válido para el pago.");
    if (
      method === "ACCOUNT" &&
      (!creditAccount?.creditEnabled ||
        (creditAccount.creditLimitMinor !== null &&
          amountMinor +
            payments
              .filter((payment) => payment.method === "ACCOUNT")
              .reduce((sum, payment) => sum + payment.amountMinor, 0) >
            Number(creditAccount.creditLimitMinor) -
              Number(creditAccount.balanceMinor)))
    )
      return reportPayment(
        "La cuenta no está habilitada o el importe supera el crédito disponible.",
      );
    if (method !== "CASH" && amountMinor > remaining)
      return reportPayment(
        "Solo el efectivo puede superar el saldo pendiente para entregar vuelto.",
      );
    const existingAmount = payments
      .filter((payment) => payment.method === method)
      .reduce((sum, payment) => sum + payment.amountMinor, 0);
    return [
      ...payments.filter((payment) => payment.method !== method),
      { method, amountMinor: existingAmount + amountMinor },
    ];
  };
  // Unidades reservadas por pedidos del catálogo pagados online
  // (SISTEMA-179): se avisa al cobrar; el cajero puede venderlas igual.
  const [avisoReservas, setAvisoReservas] = useState<{
    textos: string[];
    confirmado: boolean;
  }>({ textos: [], confirmado: false });
  const revisarReservas = () => {
    setAvisoReservas({ textos: [], confirmado: false });
    const ids = [
      ...new Set(
        lines.flatMap((line) => (line.description ? [] : [line.productId])),
      ),
    ];
    if (!ids.length || !navigator.onLine) return;
    void reservasDelCatalogo(token, organizationId, branchId, ids).then(
      (reservas) =>
        setAvisoReservas({
          textos: choquesConReservas(
            lines,
            (id) => stockByProduct.get(id)?.available ?? 0,
            reservas,
          ).map(textoDelChoque),
          confirmado: false,
        }),
      () => undefined,
    );
  };
  const openCheckout = () => {
    if (!lines.length || !pricingReady || submitting) return;
    // Si sacaron productos después de aplicarlo, puede cubrir todo.
    if (
      premioVenta &&
      premioDescuentoMinor >= subtotal - offerSavings - discountMinor
    )
      return error(
        "El premio cubre toda la compra: agregá productos o quitá el premio.",
      );
    setCheckoutError("");
    if (!payments.length) precargarMonto(total);
    revisarReservas();
    setCheckoutOpen(true);
  };
  const closeCheckout = () => {
    setCheckoutOpen(false);
    setCheckoutError("");
    focusProductSearch();
  };
  // Registra el importe actual y sigue con otro medio, precargando lo que resta.
  const splitPayment = (nextMethod: typeof method) => {
    const next = paymentsWithAmount();
    if (!next) return;
    const nextPaid = next.reduce(
      (sum, payment) => sum + payment.amountMinor,
      0,
    );
    setCheckoutError("");
    if (nextMethod === "ACCOUNT") {
      try {
        setPayments(prepareAccountPayment(total, next, creditAccount));
        setPaymentAmount("");
      } catch (cause) {
        setPayments(next);
        precargarMonto(Math.max(total - nextPaid, 0));
        return reportPayment(
          cause instanceof Error
            ? cause.message
            : "No se pudo aplicar la cuenta corriente.",
        );
      }
    } else {
      setPayments(next);
      precargarMonto(Math.max(total - nextPaid, 0));
    }
    setMethod(nextMethod);
  };
  const confirmCheckout = () => {
    if (submitting) return;
    setCheckoutError("");
    if (paid >= total) return void complete(payments);
    const next = paymentsWithAmount();
    if (!next) return;
    const nextPaid = next.reduce(
      (sum, payment) => sum + payment.amountMinor,
      0,
    );
    setPayments(next);
    // Pago parcial: queda registrado y se precarga lo que falta.
    if (nextPaid < total) {
      precargarMonto(total - nextPaid);
      return;
    }
    setPaymentAmount("");
    void complete(next);
  };
  const removePayment = (paymentMethod: SalesPaymentMethod) => {
    setPayments((current) =>
      current.filter((payment) => payment.method !== paymentMethod),
    );
  };
  const selectPaymentMethod = (value: typeof method) => {
    setCheckoutError("");
    if (value === "ACCOUNT") {
      try {
        setPayments(prepareAccountPayment(total, payments, creditAccount));
        setPaymentAmount("");
      } catch (cause) {
        reportPayment(
          cause instanceof Error
            ? cause.message
            : "No se pudo aplicar la cuenta corriente.",
        );
        return;
      }
    } else if (
      !paymentAmount.trim() ||
      // Un importe que cubría todo (exacto o con vuelto) no es un pago
      // parcial: al cambiar de medio pasa a ser lo que falta con el nuevo
      // medio, y el efecto de abajo lo ajusta si hay ofertas por medio de
      // pago. Solo un importe menor se conserva para el pago mixto (SISTEMA-104).
      (paymentAmountMinor ?? 0) >= Math.max(total - paid, 0)
    )
      // Lo que falta ya con el medio nuevo: precargar el saldo del medio
      // anterior hacía aparecer un instante «Faltan» y «Completar» (con ofertas
      // por medio de pago el total cambia) y el cobro temblaba (SISTEMA-104).
      precargarMonto(
        hayOfertaPorPago
          ? saldoConMedio(payments, value, totalConPagos)
          : Math.max(total - paid, 0),
      );
    setMethod(value);
  };
  const loadHistory = async () => {
    try {
      setHistory(await getSales(token, organizationId, branchId));
    } catch (cause) {
      // Sin conexión el historial ya muestra lo vendido en la PC: no hace
      // falta avisar que falta la copia del servidor (SISTEMA-66).
      if (cause instanceof SinConexionError) return;
      error(
        cause instanceof Error
          ? cause.message
          : "No se pudieron cargar las ventas.",
      );
    }
  };
  useEffect(() => {
    void loadHistory();
  }, [branchId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!active || resumeNeeded || salesScreen !== "pos") return;
    const frame = window.requestAnimationFrame(() =>
      productSearchRef.current?.focus(),
    );
    return () => window.cancelAnimationFrame(frame);
  }, [active, resumeNeeded, salesScreen]);
  // El listener global se registra una vez; el ref le da las acciones del render actual.
  const runSalesShortcut = useRef<(shortcut: SalesShortcut) => void>(() => {});
  useEffect(() => {
    runSalesShortcut.current = (shortcut) => {
      if (shortcut.action === "checkout") return openCheckout();
      const line =
        lines.find((item) => item.productId === lastAddedId) ?? lines.at(-1);
      if (!line) return;
      if (shortcut.action === "increment-last-line")
        updateLineQuantity(line.productId, line.quantity + 1);
      if (shortcut.action === "decrement-last-line")
        updateLineQuantity(line.productId, line.quantity - 1);
    };
  });
  useEffect(() => {
    const focusProductSearch = (event: KeyboardEvent) => {
      const input = productSearchRef.current;
      const blocked =
        !active ||
        resumeNeeded ||
        salesScreen !== "pos" ||
        submitting ||
        !input ||
        Boolean(
          document.querySelector(
            'dialog[open], [aria-modal="true"], [data-account-menu-open="true"]',
          ),
        );
      if (blocked) return;
      if (event.key === "F2") {
        event.preventDefault();
        input.focus();
        return;
      }
      const target = event.target instanceof Element ? event.target : null;
      const editing = Boolean(
        target?.closest(
          'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="spinbutton"]',
        ),
      );
      const shortcut = salesShortcut(event, {
        editing,
        blocked,
        checkoutOpen: false,
      });
      if (shortcut) {
        event.preventDefault();
        event.stopPropagation();
        runSalesShortcut.current(shortcut);
        return;
      }
      if (!shouldRouteSalesSearchKey(event, { editing, blocked })) return;
      event.preventDefault();
      setProductQuery(event.key);
      setProductId("");
      setDetailQuantity(1);
      input.focus();
    };
    window.addEventListener("keydown", focusProductSearch, true);
    return () =>
      window.removeEventListener("keydown", focusProductSearch, true);
  }, [active, resumeNeeded, salesScreen, submitting]);
  const cancel = async (sale: Sale, devolverMercadoPago?: boolean) => {
    if (operationReason.trim().length < 3)
      return "Indicá un motivo de al menos 3 caracteres.";
    try {
      const { devolucionMercadoPago } = await cancelSale(
        token,
        organizationId,
        branchId,
        sale.id,
        operationReason,
        devolverMercadoPago,
      );
      setOperationReason("");
      await Promise.all([loadHistory(), Promise.resolve(done())]);
      if (!devolucionMercadoPago) return "Venta anulada correctamente.";
      void mercadoPago?.recargar();
      return `Venta anulada. ${textoDevolucion(devolucionMercadoPago)}`;
    } catch (cause) {
      return cause instanceof Error
        ? cause.message
        : "No se pudo anular la venta.";
    }
  };
  const limpiarVenta = () => {
    setComprobanteMp(undefined);
    setPremioVenta(null);
    setLines([]);
    resetSaleParties();
    setLastAddedId("");
    setFiscalOptions(defaultSaleFiscalOptions);
    setPayments([]);
    setMethod("CASH");
    setPaymentAmount("");
    setCheckoutOpen(false);
    setCheckoutError("");
    setAvisoOfertas("");
    setClientOperationId(crypto.randomUUID());
  };
  /**
   * Cobro sin conexión (SISTEMA-64): guarda la venta en la bandeja de la PC,
   * imprime el ticket provisorio y la deja lista para enviarse sola.
   */
  const cobrarSinConexion = async (
    cuerpo: Parameters<typeof createSale>[3],
    finalPayments: typeof payments,
  ) => {
    const estado = await getSubscriptionStatus(token, organizationId).catch(
      () => undefined,
    );
    const motivo = motivoParaNoVenderSinConexion({
      ultimaSincronizacion: horaUltimaSincronizacion(),
      ahora: Date.now(),
      acceso: estado?.access,
      metodos: finalPayments.map((payment) => payment.method),
    });
    if (motivo) return reportPayment(motivo);
    const ofertasEnvio = ofertasConPagos(finalPayments);
    const nombre = (productId: string) =>
      productoPorId(products, productId)?.name ?? "Producto";
    const occurredAt = ahoraSegunServidor().toISOString();
    const encabezado = (await encabezadoGuardado(
      organizationId,
      branchId,
    ).catch(() => undefined)) ?? {
      store: { name: storeName || "Empresa" },
      branch: branchName,
    };
    const ticket = ticketProvisorio({
      id: clientOperationId,
      occurredAt,
      encabezado,
      cajero,
      cliente:
        customers.find((customer) => customer.id === customerId)?.name ??
        "Público general",
      lineas: lines.map((line, indice) => ({
        nombre: line.description ?? nombre(line.productId),
        cantidad: line.quantity,
        unitarioMinor:
          Number(
            line.requestedUnitPriceMinor ??
              line.unitPriceMinor ??
              productoPorId(products, line.productId)?.prices[0]?.amountMinor ??
              0,
          ) + recargoUnitario(line.productId),
        listaMinor: line.description ? undefined : listPriceOf(line.productId),
        // Descuento general repartido más el ahorro por ofertas.
        descuentoMinor:
          (cuerpo.items[indice]?.discountMinor ?? 0) +
          (line.description
            ? 0
            : (ofertasEnvio.porProducto.get(line.productId)?.ahorroMinor ?? 0)),
      })),
      pagos: finalPayments,
      factura: documentType === "INVOICE",
      ofertas: ofertasEnvio.aplicaciones.map((aplicacion) => ({
        label: aplicacion.label,
        name: aplicacion.name,
        amountMinor: Number(aplicacion.discountMinor),
      })),
    });
    const cuerpoGuardado = {
      ...cuerpo,
      items: cuerpo.items.map((item) =>
        item.productId
          ? { ...item, productName: nombre(item.productId) }
          : item,
      ),
      occurredAt,
      deviceId: idDeEstaPc(),
    };
    // Firmada por quien vende: si cambia el turno antes de que vuelva
    // internet, la manda el siguiente y queda a su nombre (SISTEMA-66). Sin
    // firma sólo la puede mandar esta persona.
    const payload = JSON.stringify(cuerpoGuardado);
    const sesion = await leerSesion().catch(() => undefined);
    const vendedorId =
      sesion?.alcance === alcance ? sesion.perfil.id : undefined;
    const firma = vendedorId
      ? await firmarVenta(alcance, payload).catch(() => undefined)
      : undefined;
    await guardarVentaPendiente({
      version: 1,
      id: clientOperationId,
      alcance,
      organizationId,
      branchId,
      occurredAt,
      totalMinor: String(total),
      documentType,
      cuerpo: cuerpoGuardado,
      // Quién vendió, para la lista de la caja sin conexión.
      actorName: cajero || alcance,
      ...(vendedorId && firma ? { vendedorId, payload, firma } : {}),
      unidades: lines
        .filter((line) => !line.description)
        .map((line) => ({
          productId: line.productId,
          cantidad: line.quantity,
        })),
      ticket,
      estado: "PENDIENTE",
      intentos: 0,
    });
    // Termina como cualquier venta: confirmación con el comprobante para ver
    // e imprimir, armado en la PC (SISTEMA-66).
    setReceipt({
      ...armarRecibo(
        {
          id: clientOperationId,
          documentType,
          status: "COMPLETED",
          totalMinor: String(total),
          completedAt: occurredAt,
          items: [],
          payments: [],
        },
        finalPayments,
      ),
      ticketLocal: ticket,
    });
    limpiarVenta();
    setVentaGuardada(
      documentType === "INVOICE"
        ? "Venta guardada sin conexión. Se envía sola cuando vuelva internet y ahí se emite la factura."
        : "Venta guardada sin conexión. Se envía sola cuando vuelva internet.",
    );
  };
  /** La venta ya está registrada: muestra el comprobante y deja todo listo. */
  const terminarVenta = async (
    completedSale: Sale,
    finalPayments: typeof payments,
  ) => {
    // Con la caja cerrada la factura espera: la venta termina como cualquier
    // otra y se imprime el comprobante (SISTEMA-65).
    if (
      completedSale.documentType === "INVOICE" &&
      !facturaEsperaCaja(completedSale)
    )
      setInvoiceSaleId(completedSale.id);
    else setReceipt(armarRecibo(completedSale, finalPayments));
    limpiarVenta();
    await loadHistory();
    done();
  };
  /** El QR se acreditó: registra la venta con ese cobro. */
  const registrarConQr = async (cobroId: string) => {
    if (!cobroMp) return;
    const registrada = await createSale(token, organizationId, branchId, {
      ...cobroMp.venta,
      payments: cobroMp.venta.payments.map((pago) =>
        pago.method === "MERCADO_PAGO"
          ? { ...pago, mercadoPagoCobroId: cobroId }
          : pago,
      ),
    });
    setCobroMp(undefined);
    await terminarVenta(registrada, cobroMp.pagos);
  };
  /** No se cobró: vuelve al cobro con los demás medios como estaban. */
  const volverDelQr = () => {
    if (!cobroMp) return;
    setPayments(cobroMp.pagos.filter((pago) => pago.method !== "MERCADO_PAGO"));
    precargarMonto(cobroMp.importeMinor);
    setMethod("MERCADO_PAGO");
    setCobroMp(undefined);
  };
  // Recibe la lista final de pagos para no depender del setState asíncrono.
  const complete = async (finalPayments = payments) => {
    if (submitting) return;
    if (
      cashChoiceRequired &&
      finalPayments.some((payment) => payment.method !== "ACCOUNT")
    )
      return reportPayment(cashChoiceNotice);
    if (!allowWithoutSession && !session)
      return reportPayment(
        "Esta sucursal requiere una caja abierta para vender. Abrí una caja y reintentá.",
      );
    if (documentType === "INVOICE" && !fiscalCapabilities?.voucherTypes.length)
      return reportPayment(
        fiscalCapabilities?.reason ||
          "No se pudo verificar la configuración fiscal. Revisala antes de facturar.",
      );
    if (
      !pricingReady ||
      lines.some(
        (line) =>
          !line.description &&
          !productoPorId(products, line.productId)?.prices[0],
      )
    )
      return reportPayment(
        "Esperá a que se carguen los precios o actualizalos antes de cobrar.",
      );
    // Ofertas con los pagos que se mandan (las por medio de pago dependen
    // de ellos): es lo que la API recalcula.
    const ofertasEnvio = ofertasConPagos(finalPayments);
    const ahorroEnvio = (productId: string) =>
      ofertasEnvio.porProducto.get(productId)?.ahorroMinor ?? 0;
    const premioEnvio = premioSobre(ofertasEnvio.totalMinor);
    const totalEnvio =
      subtotal -
      ofertasEnvio.totalMinor -
      discountMinor -
      premioEnvio -
      pointsDiscountMinor;
    try {
      if (
        finalPayments.reduce((sum, payment) => sum + payment.amountMinor, 0) <
        totalEnvio
      )
        return reportPayment(
          "Agregá cobros hasta cubrir el total de la venta.",
        );
      if (discountMinor > subtotal - offerSavings)
        return reportPayment(
          "Revisá el descuento general: con las ofertas supera el subtotal.",
        );
      // El descuento general se reparte sobre lo que queda después de las
      // ofertas (el carrito pudo cambiar desde que se aplicó).
      const lineasEnvio = discountMinor
        ? distributeSaleDiscount(
            lines,
            discountMinor,
            (line) =>
              Number(
                line.requestedUnitPriceMinor ??
                  line.unitPriceMinor ??
                  listPriceOf(line.productId),
              ) *
                line.quantity -
              (line.description ? 0 : ahorroOferta(line.productId)),
          )
        : lines;
      setSubmitting(true);
      const cuerpo = {
        priceListId: salePriceListId || undefined,
        documentType,
        confirmHomologation:
          documentType === "INVOICE" &&
          fiscalCapabilities?.environment === "HOMOLOGATION",
        confirmProduction:
          documentType === "INVOICE" &&
          fiscalCapabilities?.environment === "PRODUCTION",
        fiscalEnvironment:
          documentType === "INVOICE"
            ? fiscalCapabilities?.environment
            : undefined,
        fiscalOptions: documentType === "INVOICE" ? fiscalOptions : undefined,
        clientOperationId,
        customerId: customerId || undefined,
        items: lineasEnvio.map((line) =>
          line.description
            ? {
                description: line.description,
                unitPriceMinor:
                  (line.unitPriceMinor ?? 0) + recargoUnitario(line.productId),
                quantity: line.quantity,
                discountMinor: line.discountMinor,
              }
            : {
                ...line,
                ...(recargoUnitario(line.productId)
                  ? { surchargeUnitMinor: recargoUnitario(line.productId) }
                  : {}),
                // Si después bajaron la cantidad, no puede quedar de más.
                packQuantity: Math.min(line.packQuantity ?? 0, line.quantity),
                expectedUnitPriceMinor: productoPorId(products, line.productId)!
                  .prices[0]!.amountMinor,
                // Ahorro por ofertas que ve la cajera: la API lo revalida.
                expectedOfferDiscountMinor: String(ahorroEnvio(line.productId)),
              },
        ),
        ...(ofertasEnvio.aplicaciones.length
          ? { appliedOffers: ofertasParaEnviar(ofertasEnvio.aplicaciones) }
          : {}),
        ...(ofertasQuitadas.length ? { skippedOfferIds: ofertasQuitadas } : {}),
        payments: finalPayments.map((payment) => ({
          ...payment,
          cashSessionId: payment.method !== "ACCOUNT" ? session?.id : undefined,
        })),
      };
      // Puntos (SISTEMA-129): van sólo con conexión; la API los revalida.
      const cuerpoConPuntos = {
        ...cuerpo,
        ...(puntosVenta > 0
          ? {
              pointsToRedeem: puntosVenta,
              expectedPointsDiscountMinor: String(pointsDiscountMinor),
            }
          : {}),
        // Premio de los juegos (SISTEMA-132): sólo con conexión.
        ...(premioVenta
          ? {
              prizeCode: premioVenta.codigo,
              expectedPrizeDiscountMinor: String(premioEnvio),
            }
          : {}),
      };
      const sinConexion =
        token === TOKEN_SIN_CONEXION || !conectividad().enLinea;
      if (sinConexion && puntosVenta > 0) {
        setSubmitting(false);
        return reportPayment(
          "Sin conexión no se pueden usar puntos. Quitalos para cobrar.",
        );
      }
      if (sinConexion && premioVenta) {
        setSubmitting(false);
        return reportPayment(
          "Sin conexión no se pueden canjear premios. Quitalo para cobrar.",
        );
      }
      // Con Mercado Pago (SISTEMA-136) primero se cobra el QR y, acreditado, se
      // registra esta misma venta. Nunca va a la bandeja sin conexión.
      const conQr = finalPayments.find(
        (payment) => payment.method === "MERCADO_PAGO",
      );
      if (conQr) {
        if (sinConexion)
          return reportPayment(
            "Sin conexión no se puede cobrar con Mercado Pago. Elegí otro medio.",
          );
        setCobroMp({
          venta: cuerpoConPuntos,
          pagos: finalPayments,
          importeMinor: conQr.amountMinor,
        });
        return;
      }
      // Sin conexión (o si el envío se corta) la venta queda en la bandeja de
      // la PC con el mismo id: el servidor no la duplica si sí había llegado.
      if (sinConexion) {
        await cobrarSinConexion(cuerpo, finalPayments);
        return;
      }
      let completedSale: Sale;
      try {
        completedSale = await createSale(
          token,
          organizationId,
          branchId,
          cuerpoConPuntos,
        );
      } catch (cause) {
        if (
          !(cause instanceof SinConexionError) ||
          puntosVenta > 0 ||
          premioVenta
        )
          throw cause;
        await cobrarSinConexion(cuerpo, finalPayments);
        return;
      }
      await terminarVenta(completedSale, finalPayments);
    } catch (cause) {
      // Un precio distinto puede ser por una regla de redondeo nueva.
      setVersionDeReglas((version) => version + 1);
      // Las ofertas cambiaron (empezó, venció o se modificó una): se
      // actualizan y el carrito muestra el total nuevo para reconfirmar.
      if (cause instanceof OfertasCambiaronError) {
        setOfertasVersion((version) => version + 1);
        setAhoraOfertas(new Date());
      }
      // Puntos (SISTEMA-129): si cambió el valor o el saldo, se releen.
      if (puntosVenta > 0 && puntosHabilitados)
        void getEstadoPuntos(token, organizationId)
          .then(setPuntosEstado)
          .catch(() => undefined);
      // El mismo clientOperationId se conserva: reintentar no duplica la venta.
      reportPayment(
        cause instanceof Error
          ? cause.message
          : "No se pudo completar la venta.",
      );
    } finally {
      setSubmitting(false);
    }
  };
  /** Datos de la confirmación de venta, con o sin conexión. */
  function armarRecibo(
    sale: Sale,
    finalPayments: Receipt["payments"],
  ): Receipt {
    const ofertasEnvio = ofertasConPagos(finalPayments);
    return {
      sale,
      customerName:
        customers.find((customer) => customer.id === customerId)?.name ??
        "Público general",
      lines: lines.map((line) => ({
        name:
          line.description ??
          productoPorId(products, line.productId)?.name ??
          "Producto",
        quantity: line.quantity,
        unitPriceMinor:
          Number(
            line.requestedUnitPriceMinor ??
              line.unitPriceMinor ??
              productoPorId(products, line.productId)?.prices[0]?.amountMinor ??
              0,
          ) + recargoUnitario(line.productId),
        discountMinor:
          line.discountMinor +
          (line.description
            ? 0
            : (ofertasEnvio.porProducto.get(line.productId)?.ahorroMinor ?? 0)),
      })),
      subtotalMinor: subtotal,
      discountMinor:
        discountMinor +
        rebajasMinor +
        ofertasEnvio.totalMinor +
        premioSobre(ofertasEnvio.totalMinor) +
        pointsDiscountMinor,
      payments: finalPayments,
    };
  }
  const [ticketSaleId, setTicketSaleId] = useState<string>();
  const loadTicket = useCallback(
    () => getSaleTicket(token, organizationId, branchId, ticketSaleId!),
    [token, organizationId, branchId, ticketSaleId],
  );
  const invoiceDialog = invoiceSaleId ? (
    <SaleInvoiceDialog
      token={token}
      organizationId={organizationId}
      branchId={branchId}
      saleId={invoiceSaleId}
      onClose={() => setInvoiceSaleId(undefined)}
    />
  ) : null;
  const ticketDialog = ticketSaleId ? (
    <DirectTicketPrint
      key={ticketSaleId}
      load={loadTicket}
      onClose={() => setTicketSaleId(undefined)}
    />
  ) : null;
  const printReceipt = () => {
    if (receipt?.ticketLocal) setTicketSinConexion(receipt.ticketLocal);
    else if (receipt) setTicketSaleId(receipt.sale.id);
  };
  // Plantilla A4 y formato de impresión de esta sucursal; se recarga al volver a
  // Ventas por si cambió en Organización. Sin respuesta se imprime ticket.
  const [documentTemplate, setDocumentTemplate] =
    useState<DocumentTemplateSettings>();
  useEffect(() => {
    if (!active) return;
    let current = true;
    void getDocumentTemplate(token, organizationId, branchId)
      .then((template) => {
        if (current) setDocumentTemplate(template);
      })
      .catch(() => {
        if (current) setDocumentTemplate(undefined);
      });
    return () => {
      current = false;
    };
  }, [active, token, organizationId, branchId]);
  const receiptSaleId = receipt?.sale.id;
  const ticketLocalDelRecibo = receipt?.ticketLocal;
  const loadReceiptTicket = useCallback(
    () =>
      ticketLocalDelRecibo
        ? Promise.resolve(ticketLocalDelRecibo)
        : getSaleTicket(token, organizationId, branchId, receiptSaleId!),
    [token, organizationId, branchId, receiptSaleId, ticketLocalDelRecibo],
  );
  // Ticket provisorio de una venta sin conexión: ya está armado en la PC.
  const cargarTicketSinConexion = useCallback(
    () =>
      ticketSinConexion
        ? Promise.resolve(ticketSinConexion)
        : Promise.reject(new Error("No hay ticket para imprimir.")),
    [ticketSinConexion],
  );
  const ticketSinConexionDialog = ticketSinConexion ? (
    <DirectTicketPrint
      key={ticketSinConexion.id}
      load={cargarTicketSinConexion}
      onClose={() => setTicketSinConexion(undefined)}
    />
  ) : null;
  // Cuando se envían ventas guardadas sin conexión, el historial se actualiza.
  const loadHistoryRef = useRef(loadHistory);
  loadHistoryRef.current = loadHistory;
  useEffect(() => {
    const actualizar = () => void loadHistoryRef.current();
    window.addEventListener(VENTAS_SINCRONIZADAS, actualizar);
    return () => window.removeEventListener(VENTAS_SINCRONIZADAS, actualizar);
  }, []);
  // La cola fiscal emite las facturas por su cuenta: mientras alguna espera a
  // ARCA, el historial (y el detalle abierto) se actualiza solo.
  const { enLinea: historialEnLinea } = useConectividad();
  const hayFacturaEnEspera = history.some(facturaEnEspera);
  useEffect(() => {
    if (!active || !historialEnLinea || !hayFacturaEnEspera) return;
    const timer = window.setInterval(() => {
      void getSales(token, organizationId, branchId)
        .then(setHistory)
        .catch(() => {});
    }, HISTORIAL_FACTURAS_MS);
    return () => window.clearInterval(timer);
  }, [
    active,
    historialEnLinea,
    hayFacturaEnEspera,
    token,
    organizationId,
    branchId,
  ]);
  // Al volver a Ventas: una factura en espera pudo liberarse desde Caja al
  // incorporar su cobro (SISTEMA-65).
  const volvioAVentas = useRef(false);
  useEffect(() => {
    if (!active) {
      volvioAVentas.current = true;
      return;
    }
    if (!volvioAVentas.current || !historialEnLinea) return;
    volvioAVentas.current = false;
    void getSales(token, organizationId, branchId)
      .then(setHistory)
      .catch(() => {});
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!active) return <></>;
  if (resumeNeeded && submitting) {
    return (
      <p role="status" className="rounded-xl border bg-white p-6">
        La venta se está confirmando. Esperá el resultado antes de continuar.
      </p>
    );
  }
  const resumeDialog =
    resumeNeeded && salesScreen === "pos" && lines.length > 0 ? (
      <ResumeSaleDialog
        count={lines.length}
        onContinue={() => {
          setCheckoutOpen(false);
          setResumeNeeded(false);
          // Al reanudar se revalidan las ofertas (pudieron vencer o cambiar).
          setOfertasVersion((version) => version + 1);
          setAhoraOfertas(new Date());
        }}
        onDiscard={() => {
          setLines([]);
          setFiscalOptions(defaultSaleFiscalOptions);
          setFiscalSettingsOpen(false);
          setPayments([]);
          resetSaleParties();
          setMethod("CASH");
          setPaymentAmount("");
          setCheckoutOpen(false);
          setCheckoutError("");
          setLastAddedId("");
          setProductId("");
          setProductQuery("");
          setClientOperationId(crypto.randomUUID());
          setResumeNeeded(false);
        }}
      />
    ) : null;
  if (salesScreen === "history") {
    return (
      <>
        {ticketDialog}
        {invoiceDialog}
        <SalesHistory
          puedeAnular={permisosVenta.anular}
          puedeDevolver={permisosVenta.devolver}
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          sales={historialConPendientes(
            history,
            bandeja.deLaPc,
            organizationId,
            branchId,
          )}
          actualizacion={history}
          products={products}
          customers={customers}
          operationReason={operationReason}
          onReasonChange={setOperationReason}
          onBack={() => onSalesScreenChange("pos")}
          onCancel={cancel}
          onCreditNote={() => void loadHistory()}
          onRetryInvoice={() => {
            // El historial se actualiza solo mientras ARCA responde.
            void loadHistory();
          }}
          onPrint={(sale) =>
            sale.ticketLocal
              ? setTicketSinConexion(sale.ticketLocal)
              : sale.documentType === "INVOICE"
                ? setInvoiceSaleId(sale.id)
                : setTicketSaleId(sale.id)
          }
          fiscalCapabilities={fiscalCapabilities}
          onInvoiced={(sale) => {
            setInvoiceSaleId(sale.id);
            void loadHistory();
          }}
        />
      </>
    );
  }
  return (
    <div
      className="sales-layout grid gap-4"
      onClick={(event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target || !event.currentTarget.contains(target)) return;
        const blocked =
          !active ||
          resumeNeeded ||
          salesScreen !== "pos" ||
          submitting ||
          Boolean(
            document.querySelector(
              'dialog[open], [aria-modal="true"], [data-account-menu-open="true"]',
            ),
          );
        if (
          shouldFocusSalesBackground(target, {
            blocked,
            defaultPrevented: event.defaultPrevented,
            button: event.button,
            detail: event.detail,
            selection: Boolean(window.getSelection()?.toString()),
          })
        ) {
          productSearchRef.current?.focus({ preventScroll: true });
        }
      }}
    >
      {resumeDialog}
      {ticketDialog}
      {invoiceDialog}
      {ticketSinConexionDialog}
      {ventaGuardada && (
        <StatusToast
          title="Sin conexión"
          message={ventaGuardada}
          onClose={() => setVentaGuardada("")}
        />
      )}
      {cajaAbierta && (
        <StatusToast
          title="Caja abierta"
          message={cajaAbierta}
          onClose={() => setCajaAbierta("")}
        />
      )}
      {abriendoCaja && (
        <ProductSplitDialog
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          product={abriendoCaja}
          products={products}
          stock={stock}
          onCrearOtra={
            canCreateProducts
              ? () => {
                  setAbriendoCaja(undefined);
                  setAbriendoEnNueva(abriendoCaja);
                }
              : undefined
          }
          onClose={() => {
            setAbriendoCaja(undefined);
            focusProductSearch();
          }}
          onDone={(message, targetProductId) => {
            setAbriendoCaja(undefined);
            setCajaAbierta(message);
            done();
            // Queda elegido lo abierto (el blíster), listo para agregar.
            mostrarEnBuscador(targetProductId);
          }}
        />
      )}
      {abriendoEnNueva && (
        <AbrirEnNuevaDialog
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          product={abriendoEnNueva}
          stock={stock}
          tipoInicial={
            abriendoEnNueva.saleUnit === "BLISTER" ||
            splitTarget(abriendoEnNueva, products)?.target.saleUnit ===
              "BLISTER"
              ? "UNIT"
              : "BLISTER"
          }
          onUsarExistente={
            splitTargetOptions(abriendoEnNueva, products).length
              ? () => {
                  setAbriendoEnNueva(undefined);
                  setAbriendoCaja(abriendoEnNueva);
                }
              : undefined
          }
          onClose={() => {
            setAbriendoEnNueva(undefined);
            focusProductSearch();
          }}
          onDone={(message, targetProductId) => {
            setAbriendoEnNueva(undefined);
            setCajaAbierta(message);
            done();
            setAElegir(targetProductId);
          }}
        />
      )}
      <section
        aria-label="Catálogo de venta"
        className="sale-catalog-column flex min-h-[585px] flex-col lg:h-full lg:min-h-0"
      >
        <form onSubmit={add} className="flex min-h-0 flex-1 flex-col gap-2.5">
          <AvisoPendientesMp
            cantidad={mercadoPago?.pendientes ?? 0}
            onVer={() => setVerPendientesMp(true)}
          />
          {/* Una sola fila también en monitores de 19" (SISTEMA-137): la fila
              mide su ancho (container `filtros`), no baja de renglón y el
              buscador cede el lugar. Angosta: categoría más chica, sin la
              tecla F2 a la vista (sigue andando) y «Stock» en vez de «Con
              stock». Lo más angosto (1024 px): el buscador a todo el ancho y
              debajo categoría y filtros, para que se pueda escribir. */}
          {/* Con poco lugar (notebook) el buscador va en su fila, a todo el
              ancho, y los filtros abajo: en una sola fila se cortaban el
              buscador, la categoría y «Gen.» (SISTEMA-182). */}
          <div className="sale-catalog-filters @container/filtros flex flex-wrap items-center gap-2 @min-[44rem]/filtros:flex-nowrap @max-[38rem]/filtros:gap-1.5">
            <span className="relative min-w-[180px] flex-1 @max-[44rem]/filtros:basis-full">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-teal-700"
              />
              <input
                ref={productSearchRef}
                aria-label="Buscar producto"
                role="combobox"
                aria-expanded
                aria-controls={catalogId}
                aria-activedescendant={
                  selectedCatalogProduct &&
                  catalogRows.some(
                    (item) => item.id === selectedCatalogProduct.id,
                  )
                    ? saleCatalogRowId(catalogId, selectedCatalogProduct.id)
                    : undefined
                }
                className="h-11 w-full rounded-lg border border-teal-400 bg-white pl-10 pr-20 text-sm @max-[28rem]/filtros:pr-10"
                value={productQuery}
                placeholder={t(
                  "Escaneá o buscá por nombre, droga, laboratorio o código",
                )}
                autoComplete="off"
                onChange={(event) => {
                  setProductQuery(event.target.value);
                  setProductId("");
                  setDetailQuantity(1);
                }}
                onKeyDown={(event) => {
                  // El form tiene varios campos: el navegador ya no lo envía solo con Enter.
                  if (event.key === "Enter" && !event.ctrlKey) {
                    add(event);
                    return;
                  }
                  if (event.key === "Escape") {
                    event.preventDefault();
                    // Sin nada elegido, Esc también saca el último agregado.
                    if (!selectedCatalogProduct) setUltimoEnCuadroId("");
                    clearCatalogSelection();
                    return;
                  }
                  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    selectCatalogProduct(
                      nextSaleCatalogSelection(
                        catalogRows,
                        selectedCatalogProduct?.id,
                        event.key === "ArrowDown" ? 1 : -1,
                      ),
                    );
                  }
                }}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2 text-teal-600">
                {/* Decorativo: con el buscador a todo el ancho entra siempre. */}
                <ScanBarcode size={20} />
                <kbd className="rounded-md border border-slate-300 px-1.5 py-0.5 text-xs font-semibold text-slate-600 @max-[28rem]/filtros:hidden">
                  F2
                </kbd>
              </span>
            </span>
            <div className="w-48 shrink-0 @max-[44rem]/filtros:w-auto @max-[44rem]/filtros:flex-1 [&>div]:mt-0">
              <SearchableSaleSelect
                label="Categoría"
                floatingOptions
                options={opcionesDeCategoria}
                value={catalogCategoryId}
                onChange={(value) => {
                  setCatalogCategoryId(value);
                  setProductId("");
                }}
              />
            </div>
            <SaleStockSwitch
              compactLabel="Stock"
              checked={catalogInStockOnly}
              onChange={(checked) => {
                setCatalogInStockOnly(checked);
                setProductId("");
                focusProductSearch();
              }}
            />
            {conMedicamentos ? (
              <SaleStockSwitch
                label="Genéricos"
                shortLabel="Gen."
                checked={catalogGenericOnly}
                onChange={(checked) => {
                  setCatalogGenericOnly(checked);
                  setProductId("");
                  focusProductSearch();
                }}
              />
            ) : null}
          </div>
          <SaleCatalogTable
            iniciales={
              ventaEnServidor &&
              pricingKey === `${organizationId}:::` &&
              !productQuery &&
              !catalogCategoryId &&
              catalogInStockOnly &&
              !catalogGenericOnly
                ? primeraPagina
                : undefined
            }
            clave={
              ventaEnServidor
                ? JSON.stringify([
                    pricingKey,
                    productQuery,
                    catalogCategoryId,
                    catalogInStockOnly,
                    catalogGenericOnly,
                  ])
                : undefined
            }
            esperando={
              esperandoProductos ||
              !resultadoVigente ||
              (ventaEnServidor &&
                !catalogoDeVenta.error &&
                (!busquedaVenta.ids ||
                  busquedaVenta.ids.some((id) => !catalogoDeVenta.listo(id))))
            }
            sinResultados={
              origenDeVenta.sinDatos && !catalogRows.length ? (
                SIN_COPIA_EN_LA_PC
              ) : ventaEnServidor && busquedaVenta.error ? (
                <SinRespuesta
                  motivo={busquedaVenta.error}
                  onReintentar={() => setReintentosDeBusqueda((n) => n + 1)}
                />
              ) : undefined
            }
            vacio={motivoSinProductos({
              busqueda: productQuery,
              conFiltro: Boolean(catalogCategoryId) || catalogGenericOnly,
              soloConStock: catalogInStockOnly,
            })}
            token={token}
            organizationId={organizationId}
            idPrefix={catalogId}
            rows={catalogRows.map((item) => ({
              product: item,
              ...productStock(item.id),
              ...(() => {
                const grupo = grupoDe(item.id);
                return grupo && item.id !== exactBarcodeProduct?.id
                  ? { grupo, available: grupo.disponible }
                  : {};
              })(),
              ...(() => {
                const oferta = ofertasActivasDe(item)[0];
                return oferta
                  ? {
                      offer: oferta.label,
                      offerInfo: {
                        nombre: oferta.nombre,
                        lineas: oferta.combo
                          ? oferta.combo.componentes.map(
                              (item) => `${item.cantidad} × ${item.nombre}`,
                            )
                          : [oferta.texto],
                      },
                    }
                  : {};
              })(),
            }))}
            selectedId={selectedCatalogProduct?.id}
            hiddenCount={
              ventaEnServidor
                ? Math.max(
                    0,
                    (resultadoVigente ? busquedaVenta.total : 0) -
                      catalogRows.length,
                  )
                : catalogMatches.length - catalogRows.length
            }
            onSelect={(id) => {
              selectCatalogProduct(id);
              focusProductSearch();
            }}
            onAdd={(id) => {
              const grupo = grupoDe(id);
              if (grupo && id !== exactBarcodeProduct?.id) elegirTalle(grupo);
              else addCatalogProduct(id, 1);
            }}
          />
          {eligiendoTalle && (
            <ElegirCombinacionDialog
              nombre={eligiendoTalle.nombre}
              productos={(eligiendoTalle.ids ?? []).flatMap(
                (id) => productoPorId(products, id) ?? [],
              )}
              cargando={
                !eligiendoTalle.ids ||
                (conCatalogoDeTrabajo &&
                  !eligiendoTalle.ids.every((id) => catalogoDeVenta.listo(id)))
              }
              error={
                eligiendoTalle.error ?? (catalogoDeVenta.error || undefined)
              }
              disponible={available}
              enVenta={(id) =>
                lines.find((line) => line.productId === id)?.quantity ?? 0
              }
              onElegir={(id) => {
                setEligiendoTalle(undefined);
                addCatalogProduct(id, 1);
              }}
              onClose={() => {
                setEligiendoTalle(undefined);
                focusProductSearch();
              }}
            />
          )}
          {grupoElegido && selectedCatalogProduct ? (
            <SaleModeloDetail
              grupo={grupoElegido}
              precio={selectedCatalogProduct.prices[0]?.amountMinor}
              foto={
                <ProductThumbnail
                  token={token}
                  organizationId={organizationId}
                  productId={selectedCatalogProduct.id}
                  name={grupoElegido.nombre}
                  version={selectedCatalogProduct.image?.updatedAt}
                  large
                />
              }
              onElegir={() => elegirTalle(grupoElegido)}
              onLimpiar={clearCatalogSelection}
            />
          ) : (
            <SaleProductDetail
              token={token}
              organizationId={organizationId}
              product={productoEnCuadro}
              available={productoEnCuadro ? available(productoEnCuadro.id) : 0}
              quantity={saleDetailQuantity}
              onQuantityChange={(quantity) => {
                setDetailQuantity(quantity);
                focusProductSearch();
              }}
              onAdd={() => {
                if (productoEnCuadro)
                  addCatalogProduct(productoEnCuadro.id, saleDetailQuantity);
              }}
              onClear={() => {
                setUltimoEnCuadroId("");
                clearCatalogSelection();
              }}
              enVenta={
                lines.find((line) => line.productId === productoEnCuadro?.id)
                  ?.quantity ?? 0
              }
              onFinished={focusProductSearch}
              onInvalid={error}
              ofertas={
                productoEnCuadro ? ofertasActivasDe(productoEnCuadro) : []
              }
              junto={
                <>
                  {productoEnCuadro?.modeloId && (
                    <OtroTallePastilla
                      onClick={() =>
                        elegirTalle({
                          modeloId: productoEnCuadro.modeloId!,
                          nombre:
                            productoEnCuadro.modelo?.nombre ??
                            productoEnCuadro.name,
                        })
                      }
                    />
                  )}
                  {productoEnCuadro?.isMedication ? (
                    <>
                      <ProspectoPastilla
                        token={token}
                        organizationId={organizationId}
                        producto={productoEnCuadro}
                      />
                      <EquivalentesPastilla
                        token={token}
                        organizationId={organizationId}
                        branchId={branchId}
                        nombre={productoEnCuadro.name}
                        actual={{
                          presentacion: productoEnCuadro.presentation,
                          laboratorio: productoEnCuadro.laboratory?.name,
                          precioMinor: productoEnCuadro.prices[0]?.amountMinor,
                          disponibles: available(productoEnCuadro.id),
                        }}
                        consulta={consultaEquivalentes(productoEnCuadro)}
                        onElegir={mostrarEnBuscador}
                      />
                    </>
                  ) : null}
                  {/* Vender por blíster o unidad (SISTEMA-137). La pastilla de
                    la presentación pasa a venderla (si no hay, abre una caja);
                    «Abrir caja» abre cualquier caja con lotes: en su vínculo, o
                    creando el blíster o la unidad en el momento. */}
                  {(() => {
                    if (!productoEnCuadro) return null;
                    const caja = productoEnCuadro;
                    const vinculo = splitTarget(caja, products);
                    const hayCajas =
                      canOpenBoxes && splittableLots(stock, caja.id).length > 0;
                    const destino = vinculo?.target;
                    const conStock = destino
                      ? available(destino.id) > 0
                      : false;
                    const etiqueta = destino
                      ? destino.saleUnit === "BLISTER"
                        ? "Blíster"
                        : destino.saleUnit === "UNIT"
                          ? "Unidad"
                          : (destino.presentation ?? destino.name)
                      : "";
                    const precio = destino
                      ? money(destino.prices[0]?.amountMinor ?? 0)
                      : "";
                    const vender = () =>
                      destino && conStock
                        ? mostrarEnBuscador(destino.id)
                        : setAbriendoCaja(caja);
                    const verVender = !!destino && (conStock || hayCajas);
                    // Cajas y blísteres (el blíster se abre en unidades).
                    const verAbrir =
                      hayCajas &&
                      (!!destino ||
                        (canCreateProducts &&
                          (caja.saleUnit === "BOX" ||
                            caja.saleUnit === "BLISTER") &&
                          // Medicamentos que dicen cuántas traen: ni un
                          // acondicionador de 500 ml ni un suplemento x 90.
                          caja.isMedication === true &&
                          seAbreEnUnidades(caja)));
                    const textoAbrir =
                      caja.saleUnit === "BLISTER"
                        ? "Cortar blíster"
                        : "Abrir caja";
                    const abrir = () =>
                      destino
                        ? setAbriendoCaja(caja)
                        : setAbriendoEnNueva(caja);
                    const opciones: OpcionSuelto[] = [
                      ...(verVender
                        ? [
                            {
                              clave: "vender",
                              etiqueta: `${etiqueta} ${precio}`,
                              detalle: conStock
                                ? `Vender por ${etiqueta.toLowerCase()}`
                                : "Sin stock: abre una caja primero",
                              onClick: vender,
                            },
                          ]
                        : []),
                      ...(verAbrir
                        ? [
                            {
                              clave: "abrir",
                              etiqueta: textoAbrir,
                              detalle: destino
                                ? `En ${destino.name} · ${destino.presentation ?? ""}`
                                : caja.saleUnit === "BLISTER"
                                  ? "Crear la unidad y cortar"
                                  : "Crear el blíster o la unidad y abrir",
                              onClick: abrir,
                            },
                          ]
                        : []),
                    ];
                    if (!opciones.length) return null;
                    return (
                      <>
                        {/* Ancha: pastillas sueltas. Angosta: un solo «Suelto». */}
                        {/* Separa lo que se consulta de lo que se hace. */}
                        <span
                          aria-hidden
                          // Sin nada antes (ni prospecto ni relacionados) no va.
                          className="mx-0.5 h-4 w-px bg-slate-200 first:hidden"
                        />
                        <span className="contents @max-[52rem]/detalle:hidden">
                          {verVender && (
                            <PresentacionPastilla
                              etiqueta={etiqueta}
                              precio={precio}
                              onClick={vender}
                            />
                          )}
                          {verAbrir && (
                            <AbrirCajaPastilla
                              destino={destino?.name ?? "blíster o unidad"}
                              texto={textoAbrir}
                              cortar={caja.saleUnit === "BLISTER"}
                              onClick={abrir}
                            />
                          )}
                        </span>
                        <VenderSueltoMenu
                          className="hidden @max-[52rem]/detalle:inline-flex"
                          opciones={opciones}
                        />
                      </>
                    );
                  })()}
                </>
              }
              onAddCombo={(componentes) => {
                // Cada producto del combo con su cantidad; el stock lo revisa
                // el mismo circuito de agregar.
                for (const { productId, cantidad } of componentes)
                  if (!addProductToSale(productId, cantidad)) return;
                clearCatalogSelection();
              }}
            />
          )}
        </form>
      </section>

      <SaleCurrentPanel
        lineCount={lines.length}
        unitCount={lines.reduce((sum, line) => sum + line.quantity, 0)}
        totalMinor={total}
        offerSavingsMinor={offerSavings}
        offerControl={
          ofertasCarrito.aplicaciones.length || ofertasQuitadas.length ? (
            <SaleOffersControl
              aplicadas={ofertasCarrito.aplicaciones.map((aplicacion) => ({
                id: aplicacion.offerId,
                label: aplicacion.label,
                nombre: aplicacion.name,
                ahorroMinor: Number(aplicacion.discountMinor),
              }))}
              quitadas={ofertasVigentes
                .filter((oferta) => ofertasQuitadas.includes(oferta.id))
                .map((oferta) => ({
                  id: oferta.id,
                  label: etiquetaOferta(oferta),
                  nombre: oferta.name,
                }))}
              onQuitar={(id) => cambiarOfertaQuitada(id, true)}
              onAplicar={(id) => cambiarOfertaQuitada(id, false)}
            />
          ) : undefined
        }
        offerNotice={
          <SaleCartOffers
            aviso={avisoOfertas || undefined}
            onCerrarAviso={() => setAvisoOfertas("")}
            sugerencias={sugerenciasCarrito.filter(
              (sugerencia) => !ofertasDescartadas.includes(sugerencia.id),
            )}
            onDescartar={(id) =>
              setOfertasDescartadas((actuales) => [...actuales, id])
            }
            aplicadas={ofertasCarrito.aplicaciones.map((aplicacion) => ({
              id: aplicacion.offerId,
              label: aplicacion.label,
              nombre: aplicacion.name,
              ahorroMinor: Number(aplicacion.discountMinor),
            }))}
          />
        }
        submitting={submitting}
        checkoutDisabled={!lines.length || submitting || !pricingReady}
        onCheckout={openCheckout}
        onClear={() => {
          setReinicioLector((n) => n + 1);
          setPremioVenta(null);
          setLines([]);
          resetSaleParties();
          setLastAddedId("");
          setFiscalOptions(defaultSaleFiscalOptions);
          setFiscalSettingsOpen(false);
          setPayments([]);
          setMethod("CASH");
          setPaymentAmount("");
          focusProductSearch();
        }}
        headerActions={
          permisosVenta.concepto ||
          (premiosHabilitados &&
            customers.some(
              (c) => c.id === customerId && c.tieneCuentaCatalogo,
            )) ? (
            <SaleConceptMenu
              disabled={submitting}
              onAdd={
                permisosVenta.concepto ? () => setConceptOpen(true) : undefined
              }
              onPrize={
                premiosHabilitados &&
                customers.some(
                  (c) => c.id === customerId && c.tieneCuentaCatalogo,
                )
                  ? () => setPremioOpen(true)
                  : undefined
              }
            />
          ) : undefined
        }
        discount={
          !permisosVenta.descuento && !permisosVenta.aumento ? null : (
            <SaleGeneralDiscount
              subtotalMinor={subtotalSinRecargo - offerSavings}
              discountMinor={discountMinor}
              surchargeMinor={recargoGeneral}
              puedeDescontar={permisosVenta.descuento}
              puedeAumentar={permisosVenta.aumento}
              // Descuento por producto: precio de lista menos el precio rebajado.
              // Sin restarle el aumento general, que se muestra aparte.
              totalDiscountMinor={
                discountMinor +
                lines.reduce(
                  (suma, line) =>
                    suma +
                    (line.description || line.requestedUnitPriceMinor == null
                      ? 0
                      : Math.max(
                          listPriceOf(line.productId) -
                            line.requestedUnitPriceMinor,
                          0,
                        ) * line.quantity),
                  0,
                )
              }
              totalSurchargeMinor={
                recargoMinor +
                lines.reduce(
                  (suma, line) =>
                    suma +
                    (line.description || line.requestedUnitPriceMinor == null
                      ? 0
                      : Math.max(
                          line.requestedUnitPriceMinor -
                            listPriceOf(line.productId),
                          0,
                        ) * line.quantity),
                  0,
                )
              }
              disabled={!lines.length || submitting}
              onApply={applyDiscount}
              onInvalid={error}
            />
          )
        }
        prize={
          premioVenta ? (
            <div className="flex shrink-0 items-center gap-2 border-t border-marca-908 bg-marca-970 px-5 py-2 text-sm text-marca-535">
              <Gift size={16} className="shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-semibold">{premioVenta.premio}</span> ·
                Premio {premioVenta.codigo}
              </span>
              <span className="whitespace-nowrap font-semibold tabular-nums">
                −{money(premioDescuentoMinor)}
              </span>
              <button
                type="button"
                aria-label="Quitar el premio de la venta"
                disabled={submitting}
                onClick={() => setPremioVenta(null)}
                className="grid size-7 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-white hover:text-rose-700"
              >
                <X size={15} aria-hidden />
              </button>
            </div>
          ) : undefined
        }
        points={
          mostrarPuntos && puntosCliente ? (
            <SalePoints
              disponibles={puntosDisponiblesVenta}
              maximo={maximoPuntos}
              minimo={reglasPuntos?.minRedeemPoints ?? 0}
              usados={puntosVenta}
              descuentoMinor={pointsDiscountMinor}
              disabled={!lines.length || submitting}
              sinConexion={!puntosEnLinea}
              canalActivo={canalPuntosActivo}
              onUsar={setPuntosAUsar}
            />
          ) : undefined
        }
        context={
          <>
            <div className="block text-xs font-medium text-slate-700">
              Cliente
              <SearchableSaleSelect
                label="Cliente"
                floatingOptions
                options={opcionesDeClientes}
                value={customerId}
                onChange={(value) => {
                  setCustomerId(value);
                  setSalePriceListId("");
                  setPayments([]);
                }}
              />
            </div>
            <div className="text-xs font-medium text-slate-700">
              Lista de precios
              <SearchableSaleSelect
                label="Lista de precios"
                tinted
                floatingOptions
                options={salePriceListOptions(salePriceLists, activeSaleListId)}
                value={activeSaleListId}
                onChange={(value) => {
                  setSalePriceListId(value);
                  setPayments([]);
                }}
              />
              {errorDePrecios && (
                <span role="alert" className="mt-2 block text-xs text-red-700">
                  {errorDePrecios}{" "}
                  <button
                    type="button"
                    disabled={pricingLoading || submitting}
                    className="underline disabled:opacity-40"
                    onClick={() =>
                      conCatalogoDeTrabajo
                        ? catalogoDeVenta.reintentar()
                        : setPricingVersion((version) => version + 1)
                    }
                  >
                    Reintentar
                  </button>
                </span>
              )}
            </div>
          </>
        }
        lines={
          <div className="sale-cart flex min-h-0 flex-1 flex-col">
            <div className="sales-cart-row sales-cart-titulos grid gap-2.5 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
              <span>Producto</span>
              <span className="text-center">Cantidad</span>
              <span className="text-center">Precio unit.</span>
              <span className="text-center" title="Descuento por unidad">
                Descuento
              </span>
              <span className="text-right">Subtotal</span>
              <span aria-hidden="true" />
            </div>
            <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
              {lines.length ? (
                sortSaleLines(lines, products).map((line) => {
                  const product = productoPorId(products, line.productId);
                  const unitPrice = Number(
                    line.requestedUnitPriceMinor ??
                      line.unitPriceMinor ??
                      product?.prices[0]?.amountMinor ??
                      0,
                  );
                  return (
                    <article
                      key={line.productId}
                      className={`sales-cart-row group grid items-center gap-2.5 px-5 py-2.5 ${line.productId === (productoEnCuadro?.id ?? lastAddedId) ? "bg-teal-50" : ""}`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="shrink-0">
                          {line.description ? (
                            <ReceiptText
                              size={22}
                              className="m-2 text-teal-600"
                            />
                          ) : (
                            <ProductThumbnail
                              token={token}
                              organizationId={organizationId}
                              productId={line.productId}
                              name={product?.name ?? "Producto"}
                              version={product?.image?.updatedAt}
                              ficha={
                                product
                                  ? fichaDeProducto(product, {
                                      stock: available(product.id),
                                    })
                                  : undefined
                              }
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          {line.description || !product ? (
                            <p
                              className="sales-cart-product-name text-[15px] font-semibold"
                              title={line.description ?? product?.name}
                            >
                              {line.description ?? product?.name}
                            </p>
                          ) : (
                            // Tocar el nombre lo vuelve a mostrar en el cuadro
                            // de abajo (prospecto, equivalentes, ofertas).
                            <button
                              type="button"
                              title={`Ver ${product.name}`}
                              onClick={() => mostrarEnBuscador(product.id)}
                              className="sales-cart-product-name max-w-full text-left text-[15px] font-semibold hover:text-teal-700"
                            >
                              {product.name}
                            </button>
                          )}
                          {/* Columna angosta (19", zoom, SISTEMA-137): un renglón
                              con la presentación y los disponibles, y otro con
                              las etiquetas (oferta, sin oferta, recién
                              agregado), en vez de cinco renglones apilados. La
                              presentación distingue productos de nombre
                              parecido. */}
                          {(() => {
                            const datos = line.description
                              ? "Concepto · Sin movimiento de stock"
                              : [
                                  product ? saleProductDetail(product) : "",
                                  `${available(line.productId)} disponibles`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ");
                            return (
                              <p
                                className="truncate text-xs text-slate-500"
                                title={datos}
                              >
                                {datos}
                              </p>
                            );
                          })()}
                          {(line.productId === lastAddedId ||
                            (!line.description &&
                              (line.skipOffers ||
                                (ofertasCarrito.porProducto.get(line.productId)
                                  ?.labels.length ?? 0) > 0))) && (
                            <p className="mt-0.5 flex flex-wrap items-center gap-1">
                              {!line.description &&
                                (ofertasCarrito.porProducto.get(line.productId)
                                  ?.labels.length ?? 0) > 0 &&
                                ofertasCarrito.porProducto
                                  .get(line.productId)!
                                  .labels.map((label, posicion) => (
                                    <span
                                      key={label}
                                      className="sale-offer-chip rounded-md bg-rose-50 text-[11px] font-bold text-rose-700"
                                    >
                                      {label}
                                      {/* Discreto: la ✕ ocupa su lugar y se ve al pasar por la fila. */}
                                      {posicion === 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            cambiarSinOfertas(
                                              line.productId,
                                              true,
                                            )
                                          }
                                          aria-label="No aplicar la oferta en este producto"
                                          title="No aplicar la oferta en este producto"
                                          className="sale-offer-chip-skip"
                                        >
                                          <X size={11} aria-hidden />
                                        </button>
                                      )}
                                    </span>
                                  ))}
                              {!line.description && line.skipOffers && (
                                <span className="sale-offer-chip rounded-md bg-slate-100 text-[11px] font-bold text-slate-500">
                                  Sin oferta
                                  <button
                                    type="button"
                                    onClick={() =>
                                      cambiarSinOfertas(line.productId, false)
                                    }
                                    title="Volver a aplicar la oferta"
                                    className="sale-offer-chip-restore"
                                  >
                                    <span className="text-[11px] font-semibold">
                                      Aplicar
                                    </span>
                                  </button>
                                </span>
                              )}
                              {line.productId === lastAddedId && (
                                <span className="max-w-full truncate rounded-full bg-teal-100/70 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                                  Recién agregado
                                </span>
                              )}
                            </p>
                          )}
                          {/* El precio manual reemplaza la oferta: se avisa. */}
                          {!line.description &&
                            line.requestedUnitPriceMinor !== undefined &&
                            line.requestedUnitPriceMinor !==
                              listPriceOf(line.productId) &&
                            product &&
                            ofertasActivasDe(product).length > 0 && (
                              <p className="text-[11px] font-medium text-amber-700">
                                Precio manual: no se aplica la oferta{" "}
                                {ofertasActivasDe(product)
                                  .map(({ label }) => label)
                                  .join(", ")}
                              </p>
                            )}
                        </div>
                      </div>
                      <div className="sale-quantity-stepper">
                        <button
                          type="button"
                          aria-label="Restar unidad"
                          onClick={() => {
                            updateLineQuantity(
                              line.productId,
                              line.quantity - 1,
                            );
                            window.requestAnimationFrame(() =>
                              productSearchRef.current?.focus(),
                            );
                          }}
                          className="p-1.5 text-slate-600 hover:text-teal-700"
                        >
                          <Minus size={15} />
                        </button>
                        <SaleQuantityInput
                          onInvalid={error}
                          quantity={line.quantity}
                          maximum={
                            line.description
                              ? conceptMaximumQuantity(unitPrice)
                              : available(line.productId)
                          }
                          name={line.description ?? product?.name ?? "Producto"}
                          onFinished={() =>
                            window.requestAnimationFrame(() =>
                              productSearchRef.current?.focus(),
                            )
                          }
                          onScan={scanIntoSale}
                          onCommit={(quantity) =>
                            updateLineQuantity(line.productId, quantity)
                          }
                        />
                        <button
                          type="button"
                          aria-label="Sumar unidad"
                          onClick={() => {
                            updateLineQuantity(
                              line.productId,
                              line.quantity + 1,
                            );
                            window.requestAnimationFrame(() =>
                              productSearchRef.current?.focus(),
                            );
                          }}
                          className="p-1.5 text-slate-600 hover:text-teal-700"
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                      {line.description ||
                      (!permisosVenta.descuento && !permisosVenta.aumento) ? (
                        <>
                          <p className="text-right text-xs font-medium text-slate-600">
                            {money(unitPrice)}
                          </p>
                          <span className="text-center text-xs text-slate-400">
                            —
                          </span>
                        </>
                      ) : (
                        <SaleProductPricing
                          costs={lotesDelProducto(stock, line.productId).filter(
                            (lot) => lot.sellableQuantity > 0,
                          )}
                          showCosts={canSeeCosts}
                          puedeDescontar={permisosVenta.descuento}
                          puedeAumentar={permisosVenta.aumento}
                          price={unitPrice}
                          maximum={Number(product?.prices[0]?.amountMinor ?? 0)}
                          name={product?.name ?? "Producto"}
                          disabled={submitting || !pricingReady}
                          onInvalid={error}
                          onFinished={() =>
                            window.requestAnimationFrame(() =>
                              productSearchRef.current?.focus(),
                            )
                          }
                          onScan={scanIntoSale}
                          onCommit={(next) => {
                            if (
                              !Number.isSafeInteger(next * line.quantity) ||
                              next * line.quantity < line.discountMinor
                            ) {
                              error(
                                "Revisá el descuento general: supera el subtotal con ese precio.",
                              );
                              return false;
                            }
                            try {
                              // El precio manual reemplaza la oferta.
                              const nextTotal =
                                total +
                                (next - unitPrice) * line.quantity +
                                ahorroOferta(line.productId);
                              const nextPayments = paymentsAfterDiscount(
                                nextTotal,
                                payments,
                              );
                              setLines((current) =>
                                current.map((item) =>
                                  item.productId === line.productId
                                    ? { ...item, requestedUnitPriceMinor: next }
                                    : item,
                                ),
                              );
                              setPayments(nextPayments);
                              return true;
                            } catch (cause) {
                              error(
                                cause instanceof Error
                                  ? cause.message
                                  : "Revisá los pagos antes de cambiar el precio.",
                              );
                              return false;
                            }
                          }}
                        />
                      )}
                      <div className="text-right text-[15px] font-semibold tabular-nums">
                        {!line.description && ahorroOferta(line.productId) ? (
                          <p className="text-[11px] font-medium text-slate-400 line-through">
                            {money(unitPrice * line.quantity)}
                          </p>
                        ) : null}
                        <p>
                          {money(
                            (unitPrice + recargoUnitario(line.productId)) *
                              line.quantity -
                              line.discountMinor -
                              (line.description
                                ? 0
                                : ahorroOferta(line.productId)),
                          )}
                        </p>
                        {!line.description && ahorroOferta(line.productId) ? (
                          <p className="text-[10px] font-medium text-rose-700">
                            Ahorrás {money(ahorroOferta(line.productId))}
                          </p>
                        ) : null}
                        {line.discountMinor ? (
                          <p className="text-[10px] font-medium text-teal-700">
                            Dto. {money(line.discountMinor)}
                          </p>
                        ) : null}
                        {recargoUnitario(line.productId) ? (
                          <p
                            className="text-[10px] font-medium text-amber-700"
                            title="Parte del aumento general. No sale en el ticket."
                          >
                            Aum.{" "}
                            {money(
                              recargoUnitario(line.productId) * line.quantity,
                            )}
                          </p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        aria-label="Quitar producto"
                        onClick={() => updateLineQuantity(line.productId, 0)}
                        className="ml-auto rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 size={17} />
                      </button>
                    </article>
                  );
                })
              ) : (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center text-slate-400">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                    <ShoppingCart size={36} strokeWidth={1.3} />
                  </div>
                  <p className="mt-4 font-semibold text-slate-600">
                    El carrito está vacío
                  </p>
                  <p className="mt-1 text-sm">
                    Buscá o escaneá un producto para agregarlo.
                  </p>
                </div>
              )}
            </div>
          </div>
        }
      />
      {cobroMp ? (
        <MercadoPagoCobro
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          venta={cobroMp.venta}
          importeMinor={cobroMp.importeMinor}
          onPagado={registrarConQr}
          onCerrar={volverDelQr}
          onDejarPendiente={() => {
            // La plata ya entró: el carrito se suelta para no cobrarla otra vez.
            setCobroMp(undefined);
            limpiarVenta();
            void mercadoPago?.recargar();
          }}
        />
      ) : null}
      {verPendientesMp ? (
        <MercadoPagoPendientes
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          cashSessionId={session?.id}
          onCerrar={() => setVerPendientesMp(false)}
          onCambio={() => {
            void mercadoPago?.recargar();
            void loadHistory();
            done();
          }}
        />
      ) : null}
      {checkoutOpen && !resumeNeeded ? (
        <SaleCheckoutDialog
          sinCuentaCorriente={!permisosVenta.fiado}
          mercadoPago={
            mercadoPago?.visible
              ? {
                  motivo: !puntosEnLinea
                    ? "Sin conexión no se puede cobrar con Mercado Pago."
                    : (mercadoPago.motivo ?? undefined),
                }
              : undefined
          }
          summary={[
            `${lines.length} producto${lines.length === 1 ? "" : "s"}`,
            (() => {
              const units = lines.reduce((sum, line) => sum + line.quantity, 0);
              return `${units} unidad${units === 1 ? "" : "es"}`;
            })(),
            customers.find((customer) => customer.id === customerId)?.name ??
              "Público general",
            salePriceListOptions(salePriceLists, activeSaleListId).find(
              (option) => option.value === activeSaleListId,
            )?.label ?? "Precio general",
          ].join(" · ")}
          subtotalMinor={subtotal}
          // Descuento general, premio de los juegos y puntos.
          discountMinor={
            discountMinor + premioDescuentoMinor + pointsDiscountMinor
          }
          offerSavingsMinor={offerSavings}
          // Con ofertas por medio de pago el ahorro va y viene según el medio:
          // la columna queda fija para que el total no se corra.
          showOfferSavings={hayOfertaPorPago || ofertasBase.totalMinor > 0}
          offers={ofertasCarrito.aplicaciones.map((aplicacion) => ({
            id: aplicacion.offerId,
            label: aplicacion.label,
            nombre: aplicacion.name,
            ahorroMinor: Number(aplicacion.discountMinor),
            productos: productosDeAplicacion(
              aplicacion.items,
              (productId) =>
                productoPorId(products, productId)?.name ?? "Producto",
            ),
          }))}
          totalMinor={total}
          paidMinor={paid}
          payments={groupedPayments}
          method={method}
          accountEnabled={Boolean(
            creditAccount?.active && creditAccount.creditEnabled,
          )}
          amount={paymentAmount}
          receivedMinor={paymentAmountMinor}
          sessionNotice={
            method !== "ACCOUNT" && !session
              ? cashChoiceRequired
                ? cashChoiceNotice
                : allowWithoutSession
                  ? "El cobro quedará pendiente de asignación a una caja."
                  : "Esta sucursal requiere una caja abierta para cobrar."
              : undefined
          }
          errorMessage={checkoutError || undefined}
          submitting={submitting}
          confirmDisabled={
            submitting ||
            !pricingReady ||
            (avisoReservas.textos.length > 0 && !avisoReservas.confirmado)
          }
          avisoReservas={{
            ...avisoReservas,
            onConfirmar: (confirmado) =>
              setAvisoReservas((antes) => ({ ...antes, confirmado })),
          }}
          onMethod={selectPaymentMethod}
          onAmount={(value) => {
            setPaymentAmount(value);
            setCheckoutError("");
          }}
          onRemovePayment={removePayment}
          onSplit={splitPayment}
          onConfirm={confirmCheckout}
          onClose={closeCheckout}
          documentChoice={
            <SaleDocumentChoice
              value={documentType}
              onChange={pagaConMp ? setComprobanteMp : setComprobante}
              disabled={submitting}
              onConfigure={() => setFiscalSettingsOpen(true)}
              environment={fiscalCapabilities?.environment}
              invoiceDisabled={!fiscalCapabilities?.voucherTypes.length}
              unavailableReason={
                fiscalCapabilities?.reason ??
                "No se pudo verificar la configuración fiscal."
              }
              summary={`${fiscalOptions.recipient === "CUSTOMER" ? customers.find((customer) => customer.id === customerId)?.name || "Cliente no seleccionado" : fiscalOptions.consumerName || "Consumidor final"} · Factura C`}
              sinCaja={!session && allowWithoutSession}
            />
          }
        />
      ) : null}
      {premioOpen && (
        <SalePrizeDialog
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          totalMinor={subtotal - offerSavings - discountMinor}
          customerId={customerId}
          onClose={() => setPremioOpen(false)}
          onApply={(premio) => {
            setPremioVenta(premio);
            setPremioOpen(false);
            focusProductSearch();
          }}
        />
      )}
      {conceptOpen && (
        <SaleConceptDialog
          key={`${organizationId}:${userKey}`}
          organizationId={organizationId}
          userKey={userKey}
          onClose={() => setConceptOpen(false)}
          onAdd={(concept) => {
            const conceptId = crypto.randomUUID();
            setLines((current) => [
              ...current,
              {
                productId: conceptId,
                ...concept,
                quantity: 1,
                discountMinor: 0,
              },
            ]);
            setLastAddedId(conceptId);
            setConceptOpen(false);
            focusProductSearch();
          }}
        />
      )}
      {fiscalSettingsOpen && (
        <SaleFiscalSettings
          value={fiscalOptions}
          capabilities={fiscalCapabilities}
          customerName={
            customers.find((customer) => customer.id === customerId)?.name
          }
          customerFiscalSummary={(() => {
            const customer = customers.find((item) => item.id === customerId);
            return customer
              ? [
                  customer.billingName || customer.name,
                  customer.billingVatCondition || "Consumidor final",
                  customer.billingTaxId || customer.document,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : undefined;
          })()}
          onClose={() => setFiscalSettingsOpen(false)}
          onSave={(options) => {
            setFiscalOptions(options);
            setFiscalSettingsOpen(false);
          }}
        />
      )}
      {receipt ? (
        <SaleConfirmedDialog
          saleId={receipt.sale.id}
          totalMinor={Number(receipt.sale.totalMinor)}
          savingsMinor={receipt.discountMinor}
          customerName={receipt.customerName}
          payments={receipt.payments}
          points={receipt.sale.points}
          storeName={storeName}
          documentType={receipt.sale.documentType}
          aviso={
            receipt.ticketLocal && receipt.sale.documentType === "INVOICE"
              ? "Sin conexión: la factura C se emite sola en ARCA cuando vuelva internet. Ahora se imprime el comprobante provisorio."
              : undefined
          }
          template={
            documentTemplate && {
              ...documentTemplate,
              defaultFormat: documentTemplate.effectiveFormat,
            }
          }
          loadTicket={loadReceiptTicket}
          onPrint={printReceipt}
          onViewSale={() => {
            setReceipt(undefined);
            onSalesScreenChange("history");
          }}
          onNewSale={() => {
            setReceipt(undefined);
            focusProductSearch();
          }}
        />
      ) : null}
    </div>
  );
}

/** Origen en texto, para el CSV del historial (SISTEMA-129). */
const NOMBRE_ORIGEN = {
  MOSTRADOR: "Mostrador",
  CATALOGO: "Catálogo online",
  PREVENTA: "Preventa",
  // Cobrada en el mostrador sin internet; se envió al volver la conexión.
  SIN_CONEXION: "Mostrador (sin internet)",
} as const;
const origenTexto = (origen?: Sale["origen"]) =>
  NOMBRE_ORIGEN[origen?.tipo ?? "MOSTRADOR"] +
  (origen?.numero ? ` · Pedido #${origen.numero}` : "");

/** De dónde vino una venta del historial (SISTEMA-129). */
function OrigenDeVenta({ origen }: { origen?: Sale["origen"] }) {
  const tipo = origen?.tipo ?? "MOSTRADOR";
  const { texto, Icono } = {
    MOSTRADOR: { texto: "Mostrador", Icono: ShoppingCart },
    CATALOGO: { texto: "Catálogo online", Icono: Store },
    PREVENTA: { texto: "Preventa", Icono: Route },
    SIN_CONEXION: { texto: "Mostrador", Icono: ShoppingCart },
  }[tipo];
  // Segundo renglón: el pedido, o si se cobró sin internet.
  const detalle = origen?.numero
    ? `Pedido #${origen.numero}`
    : tipo === "SIN_CONEXION"
      ? "Sin internet, se envió después"
      : null;
  return (
    <span className="flex items-start gap-1.5">
      <Icono size={14} aria-hidden className="mt-0.5 shrink-0 text-teal-600" />
      <span>
        <span className="block text-slate-700">{texto}</span>
        {detalle ? (
          <span className="block text-[10px] text-slate-400">{detalle}</span>
        ) : null}
      </span>
    </span>
  );
}

function SalesHistory({
  token,
  organizationId,
  branchId,
  sales,
  products,
  customers,
  operationReason,
  onReasonChange,
  onBack,
  onCancel,
  onCreditNote,
  onRetryInvoice,
  onPrint,
  fiscalCapabilities,
  onInvoiced,
  actualizacion,
  puedeAnular = true,
  puedeDevolver = true,
}: {
  /** Anular y devolver, cada uno con su permiso (SISTEMA-152). */
  puedeAnular?: boolean;
  puedeDevolver?: boolean;
  token: string;
  organizationId: string;
  branchId: string;
  /**
   * Copia local más las vendidas sin conexión que todavía no llegaron
   * (SISTEMA-66). Con conexión la lista sale del servidor paginada
   * (SISTEMA-104); esto aporta las pendientes y el respaldo sin internet.
   */
  sales: VentaDelHistorial[];
  /** Cambia cuando hay que volver a pedir el historial al servidor. */
  actualizacion: unknown;
  products: CatalogProduct[];
  customers: Party[];
  operationReason: string;
  onReasonChange: (value: string) => void;
  onBack: () => void;
  onCancel: (sale: Sale, devolverMercadoPago?: boolean) => Promise<string>;
  /** Se hizo una nota de crédito: hay que refrescar el historial. */
  onCreditNote: () => void;
  /** Se volvió a emitir una factura rechazada (SISTEMA-129). */
  onRetryInvoice: (sale: VentaDelHistorial) => void;
  onPrint: (sale: VentaDelHistorial) => void;
  /** Para "Enviar a ARCA" un comprobante interno (SISTEMA-65). */
  fiscalCapabilities?: SaleFiscalCapabilities | null;
  onInvoiced: (sale: Sale) => void;
}): ReactElement {
  const [filtro, setFiltro] = useEnPantalla<FiltroHistorialVentas>(
    "historial.filtro",
    {},
  );
  // Secciones del historial, como en Administración (SISTEMA-110).
  const [seccion, setSeccion] = useEnPantalla<"ventas" | "notas">(
    "historial.seccion",
    "ventas",
  );
  const cambiarFiltro = (cambio: Partial<FiltroHistorialVentas>) => {
    setFiltro((actual) => ({ ...actual, ...cambio }));
    setPage(1);
  };
  const hayFiltros = Object.values(filtro).some(Boolean);
  const [selectedSaleId, setSelectedSaleId] = useState<string>();
  // Al anular, la plata de Mercado Pago vuelve salvo que se destilde.
  const [devolverMp, setDevolverMp] = useState(true);
  useEffect(() => setDevolverMp(true), [selectedSaleId]);
  const [page, setPage] = useEnPantalla("historial.pagina", 1);
  const historial = useHistorialVentas({
    token,
    organizationId,
    branchId,
    filtro,
    page,
    respaldo: sales,
    actualizacion,
    onPagina: setPage,
  });
  const [exportando, setExportando] = useState(false);
  const detailDialog = useRef<HTMLDialogElement>(null);
  const actionPending = useRef(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  // Reintentar una factura rechazada eligiendo a quién (SISTEMA-129).
  const [reintentarFactura, setReintentarFactura] = useState(false);
  const runAction = async (action: () => Promise<string>) => {
    if (actionPending.current) return;
    actionPending.current = true;
    setActionBusy(true);
    setActionMessage("");
    try {
      setActionMessage(await action());
    } catch {
      setActionMessage("No se pudo completar la operación.");
    } finally {
      actionPending.current = false;
      setActionBusy(false);
    }
  };
  const pageSales: VentaDelHistorial[] = historial.ventas;
  // La venta abierta se conserva mientras se vuelve a pedir la página (por
  // ejemplo, después de anularla).
  const ultimaAbierta = useRef<VentaDelHistorial | undefined>(undefined);
  const encontrada = selectedSaleId
    ? pageSales.find((sale) => sale.id === selectedSaleId)
    : undefined;
  if (encontrada) ultimaAbierta.current = encontrada;
  const selectedSale: VentaDelHistorial | undefined = selectedSaleId
    ? (encontrada ??
      (ultimaAbierta.current?.id === selectedSaleId
        ? ultimaAbierta.current
        : undefined))
    : undefined;
  const totalPages = Math.max(
    1,
    Math.ceil(historial.total / VENTAS_POR_PAGINA),
  );
  const currentPage = Math.min(page, totalPages);
  useEffect(() => {
    const dialog = detailDialog.current;
    if (selectedSaleId) dialog?.showModal();
    return () => dialog?.close();
  }, [selectedSaleId]);
  const customerName = (sale: Sale) =>
    customers.find((customer) => customer.id === sale.customerId)?.name ??
    "Público general";
  const paymentName = (sale: Sale) => {
    const labels = sale.payments.map((payment) =>
      payment.method === "ACCOUNT"
        ? "Cuenta corriente"
        : payment.method === "TRANSFER"
          ? "Transferencia"
          : payment.method === "CARD"
            ? "Tarjeta"
            : payment.method === "CASH"
              ? "Efectivo"
              : payment.method === "MERCADO_PAGO"
                ? "Mercado Pago"
                : "Otro",
    );
    return labels.length ? [...new Set(labels)].join(" + ") : "Sin cobro";
  };
  // Exporta todas las ventas del filtro, no solo la página (SISTEMA-104).
  const ventasParaExportar = async (): Promise<VentaDelHistorial[]> => {
    if (historial.sinConexion) return filtrarHistorialLocal(sales, filtro);
    const todas: VentaDelHistorial[] = filtrarHistorialLocal(
      sales.filter((sale) => sale.porEnviar),
      filtro,
    );
    for (let pagina = 1; pagina <= 200; pagina += 1) {
      const resultado = await getSalesHistory(
        token,
        organizationId,
        branchId,
        filtro,
        pagina,
        100,
      );
      todas.push(...resultado.items);
      if (pagina * 100 >= resultado.total) break;
    }
    return todas;
  };
  const exportCsv = async () => {
    if (exportando) return;
    setExportando(true);
    let ventasCsv: VentaDelHistorial[];
    try {
      ventasCsv = await ventasParaExportar();
    } catch {
      setExportando(false);
      setActionMessage("No se pudo exportar el historial. Probá de nuevo.");
      return;
    }
    setExportando(false);
    const rows = ventasCsv.map((sale) => {
      const numero = numeroDeVenta(sale);
      return [
        [
          numero.texto,
          numero.prueba ? "(prueba)" : "",
          numero.despues ? "(facturada después)" : "",
        ]
          .filter(Boolean)
          .join(" "),
        numero.interno,
        sale.completedAt
          ? new Date(sale.completedAt).toLocaleString("es-AR", {
              hourCycle: "h23",
            })
          : "",
        customerName(sale),
        origenTexto(sale.origen),
        money(sale.totalMinor),
        (() => {
          const descuento = descuentosDeVenta(sale.items);
          const ahorro = descuento.ofertasMinor + descuento.descuentoMinor;
          return ahorro ? `−${money(ahorro)} (${origenAhorro(descuento)})` : "";
        })(),
        sale.detallePago
          ? `${paymentName(sale)} (${sale.detallePago.forma} · ${sale.detallePago.cuenta})`
          : paymentName(sale),
        sale.porEnviar
          ? "Por enviar"
          : sale.status === "COMPLETED"
            ? "Confirmada"
            : "Anulada",
      ];
    });
    const csv = [
      [
        "Comprobante",
        "Código interno",
        "Fecha",
        "Cliente",
        "Origen",
        "Total",
        "Ahorro",
        "Pago",
        "Estado",
      ],
      ...rows,
    ]
      .map((row) =>
        row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "historial-de-ventas.csv";
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="mt-4 space-y-4">
      {/* El título "Historial de ventas" está en la barra de arriba: acá
          las secciones y las acciones. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Secciones del historial"
          className="flex gap-1 rounded-xl border border-slate-200 bg-white px-2 shadow-sm"
        >
          {(
            [
              ["ventas", "Ventas"],
              ["notas", "Notas de crédito"],
            ] as const
          ).map(([clave, texto]) => (
            <button
              key={clave}
              type="button"
              role="tab"
              aria-selected={seccion === clave}
              onClick={() => setSeccion(clave)}
              className={`border-b-2 px-4 py-3 text-sm transition-colors ${seccion === clave ? "border-teal-700 font-semibold text-teal-800" : "border-transparent text-slate-600 hover:text-teal-800"}`}
            >
              {texto}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          {seccion === "ventas" && (
            <Boton
              icono={<FileDown size={15} aria-hidden />}
              onClick={() => void exportCsv()}
              disabled={exportando}
            >
              {exportando ? "Exportando…" : "Exportar CSV"}
            </Boton>
          )}
          <Boton
            variante="primario"
            icono={<Plus size={15} aria-hidden />}
            onClick={onBack}
          >
            Nueva venta
          </Boton>
        </div>
      </div>
      {seccion === "notas" ? (
        <NotasCreditoHistorial
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          clientes={opcionesClientes(customers)}
        />
      ) : (
        <>
          <section className="border bg-white p-4">
            {/* Filtros del historial (SISTEMA-104): los aplica el servidor sobre
            todas las ventas de la sucursal. */}
            <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              <SelectorFecha
                label="Desde"
                value={filtro.from ?? ""}
                max={filtro.to || undefined}
                vacio="Cualquier fecha"
                onChange={(valor) =>
                  cambiarFiltro({ from: valor || undefined })
                }
              />
              <SelectorFecha
                label="Hasta"
                value={filtro.to ?? ""}
                min={filtro.from || undefined}
                vacio="Cualquier fecha"
                onChange={(valor) => cambiarFiltro({ to: valor || undefined })}
              />
              <ProductFilterSelect
                label="Cliente"
                icon={<UserRound size={18} />}
                value={filtro.customerId ?? ""}
                options={opcionesClientes(customers)}
                onChange={(valor) =>
                  cambiarFiltro({ customerId: valor || undefined })
                }
              />
              <ProductFilterSelect
                label="Estado"
                icon={<ReceiptText size={18} />}
                value={filtro.status ?? ""}
                options={[
                  { value: "", label: "Todos" },
                  { value: "COMPLETED", label: "Confirmada" },
                  { value: "CANCELLED", label: "Anulada" },
                ]}
                onChange={(value) =>
                  cambiarFiltro({
                    status: (value || undefined) as Sale["status"] | undefined,
                  })
                }
              />
              <ProductFilterSelect
                label="Comprobante"
                icon={<FileText size={18} />}
                value={filtro.documentType ?? ""}
                options={[
                  { value: "", label: "Todos" },
                  { value: "INTERNAL", label: "Compr. interno" },
                  { value: "INVOICE", label: "Factura" },
                ]}
                onChange={(value) =>
                  cambiarFiltro({
                    documentType: (value || undefined) as
                      FiltroHistorialVentas["documentType"] | undefined,
                  })
                }
              />
              <ProductFilterSelect
                label="Pago"
                icon={<Wallet size={18} />}
                value={filtro.method ?? ""}
                options={[
                  { value: "", label: "Todos" },
                  { value: "CASH", label: "Efectivo" },
                  { value: "CARD", label: "Tarjeta" },
                  { value: "TRANSFER", label: "Transferencia" },
                  { value: "MERCADO_PAGO", label: "Mercado Pago" },
                  { value: "ACCOUNT", label: "Cuenta corriente" },
                ]}
                onChange={(value) =>
                  cambiarFiltro({
                    method: (value || undefined) as
                      FiltroHistorialVentas["method"] | undefined,
                  })
                }
              />
              <label className="text-xs font-medium text-slate-600">
                <span className="sr-only">Código interno</span>
                <span className="flex h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-100">
                  <Search size={16} aria-hidden className="text-teal-700" />
                  <input
                    type="search"
                    aria-label="Buscar por código interno"
                    placeholder="Código interno"
                    value={filtro.q ?? ""}
                    maxLength={36}
                    onChange={(event) =>
                      cambiarFiltro({
                        q: event.target.value.trim() || undefined,
                      })
                    }
                    className="min-w-0 flex-1 bg-transparent font-mono text-sm uppercase text-slate-800 outline-none placeholder:font-sans placeholder:normal-case placeholder:text-slate-400"
                  />
                </span>
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <p role="status">
                {/* El total queda fijo al cambiar de página: solo se reemplaza
                cuando llega la respuesta. */}
                {historial.listo
                  ? `${historial.total} venta${historial.total === 1 ? "" : "s"}${historial.conFiltros ? " con estos filtros" : ""}`
                  : " "}
                {historial.sinConexion
                  ? " · Sin conexión con el servidor: se muestran las ventas guardadas en esta PC."
                  : ""}
              </p>
              {hayFiltros && (
                <button
                  type="button"
                  onClick={() => {
                    setFiltro({});
                    setPage(1);
                  }}
                  className="rounded-lg px-2 py-1 font-semibold text-teal-700 hover:bg-teal-50"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          </section>
          <section className="overflow-hidden border bg-white">
            <div aria-busy={historial.cargando} className="overflow-x-auto">
              <table className="w-full min-w-210 text-left text-sm">
                <thead className="bg-niebla-958 text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Origen</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Ahorro</th>
                    <th className="px-4 py-3">Pago</th>
                    <th className="px-4 py-3">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pageSales.map((sale) => {
                    const numero = numeroDeVenta(sale);
                    return (
                      <tr
                        key={sale.id}
                        onClick={() => {
                          onReasonChange("");
                          setActionMessage("");
                          setSelectedSaleId(sale.id);
                        }}
                        className={`cursor-pointer hover:bg-slate-50 ${selectedSaleId === sale.id ? "bg-marca-970" : ""}`}
                      >
                        <td className="px-4 py-3 text-xs">
                          <button
                            type="button"
                            aria-label={`Ver venta ${numero.texto}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              onReasonChange("");
                              setActionMessage("");
                              setSelectedSaleId(sale.id);
                            }}
                            className="text-left"
                          >
                            {/* Comprobante interno: tipo y número en una línea.
                            Factura: número de ARCA y abajo el interno
                            (SISTEMA-104). */}
                            {/* Siempre tres renglones (el tercero, "Facturada
                            después", vacío si no corresponde): todas las filas
                            miden lo mismo que la más alta (SISTEMA-129). */}
                            {numero.texto === numero.interno ? (
                              <>
                                <span className="font-semibold text-slate-700">
                                  Compr. interno
                                </span>
                                <span className="mt-0.5 block font-mono text-[10px] text-slate-400">
                                  {numero.interno}
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="font-semibold text-slate-700">
                                  {numero.texto}
                                </span>
                                <span className="mt-0.5 block font-mono text-[10px] text-slate-400">
                                  {numero.interno}
                                  {numero.prueba ? " · prueba" : ""}
                                </span>
                              </>
                            )}
                            {numero.despues ? (
                              <span className="mt-0.5 block text-[10px] font-medium text-amber-700">
                                Facturada después
                              </span>
                            ) : (
                              <span
                                aria-hidden
                                className="invisible mt-0.5 block text-[10px]"
                              >
                                &nbsp;
                              </span>
                            )}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          {sale.completedAt
                            ? new Date(sale.completedAt).toLocaleString(
                                "es-AR",
                                {
                                  hourCycle: "h23",
                                },
                              )
                            : "—"}
                        </td>
                        <td className="px-4 py-3">
                          {/* Cliente cargado o venta a Público general. */}
                          {sale.customerId ? (
                            <span className="flex items-center gap-1.5 text-slate-800">
                              <UserRound
                                size={14}
                                aria-hidden
                                className="shrink-0 text-teal-600"
                              />
                              {customerName(sale)}
                            </span>
                          ) : (
                            <span className="text-slate-400">
                              {customerName(sale)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <OrigenDeVenta origen={sale.origen} />
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {money(sale.totalMinor)}
                        </td>
                        {/* Ahorro en su propia columna (SISTEMA-104): cuánto y
                        si fue por oferta, descuento o ambos. */}
                        <td className="px-4 py-3">
                          {(() => {
                            const descuento = descuentosDeVenta(sale.items);
                            const ahorro =
                              descuento.ofertasMinor + descuento.descuentoMinor;
                            if (!ahorro)
                              return <span className="text-slate-300">—</span>;
                            // Al pasar el mouse dice qué oferta o descuento fue.
                            return (
                              <TooltipFlotante
                                label={`Ver el ahorro de la venta ${numero.interno}`}
                                detenerClick={false}
                                className="rounded-md px-1 font-semibold tabular-nums text-rose-700 hover:bg-rose-50"
                                trigger={<>−{money(ahorro)}</>}
                              >
                                <AhorroDeVentaDetalle
                                  offers={sale.offers ?? []}
                                  ofertasMinor={descuento.ofertasMinor}
                                  descuentoMinor={descuento.descuentoMinor}
                                />
                              </TooltipFlotante>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3">
                          {paymentName(sale)}
                          {/* Con qué y en qué cuenta (SISTEMA-179). */}
                          {sale.detallePago ? (
                            <>
                              <span className="block text-xs text-slate-600">
                                {sale.detallePago.forma}
                              </span>
                              <span className="block text-[11px] text-slate-400">
                                {sale.detallePago.cuenta}
                              </span>
                            </>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${sale.porEnviar ? "bg-amber-100 text-amber-800" : sale.status === "COMPLETED" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}
                          >
                            {sale.porEnviar
                              ? "Por enviar"
                              : sale.status === "COMPLETED"
                                ? "Confirmada"
                                : "Anulada"}
                          </span>
                          {sale.notasCredito ? (
                            <span className="mt-1 block text-[10px] font-medium text-amber-700">
                              Con nota de crédito
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                  {!historial.listo ? (
                    <DataTableEsperando
                      filas={10}
                      columnas={8}
                      alto="h-[75px]"
                    />
                  ) : null}
                  {historial.listo && !pageSales.length ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        No hay ventas para los filtros seleccionados.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
          {/* Guarda su lugar: «0 ventas» sin haber leído sería un dato falso. */}
          <div className={historial.listo ? "" : "invisible"}>
            <Pagination
              total={historial.total}
              currentPage={currentPage}
              totalPages={totalPages}
              noun="ventas"
              label="Páginas del historial de ventas"
              onChange={setPage}
            />
          </div>
        </>
      )}
      <dialog
        ref={detailDialog}
        aria-labelledby="sale-detail-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!actionPending.current) setSelectedSaleId(undefined);
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-5xl rounded-2xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-velo/35 backdrop:backdrop-blur-sm"
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 bg-teal-50/60 p-5">
          <div>
            <h3 id="sale-detail-title" className="text-lg font-semibold">
              Detalle de venta ·{" "}
              {selectedSale ? numeroDeVenta(selectedSale).texto : ""}
            </h3>
            {selectedSale && (
              <p className="mt-1 text-sm text-slate-500">
                {customerName(selectedSale)} ·{" "}
                {/* De dónde vino (SISTEMA-129). */}
                {origenTexto(selectedSale.origen)} ·{" "}
                {selectedSale.completedAt
                  ? new Date(selectedSale.completedAt).toLocaleString("es-AR", {
                      hourCycle: "h23",
                    })
                  : ""}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Cerrar detalle"
            disabled={actionBusy}
            onClick={() => setSelectedSaleId(undefined)}
            className="rounded-lg p-2"
          >
            ✕
          </button>
        </header>
        <div className="max-h-[70dvh] overflow-y-auto p-5">
          {selectedSale ? (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
              <div>
                {/* Renglones compactos y la lista con scroll propio: con
                    muchos productos el pago y el total siguen a la vista. El
                    detalle de la oferta se ve al pasar el mouse (SISTEMA-104). */}
                <div className="overflow-hidden rounded-lg border">
                  <div className="grid grid-cols-[minmax(0,1fr)_56px_150px] gap-3 border-b border-slate-100 bg-slate-50 px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    <span>Producto</span>
                    <span className="text-center">Cant.</span>
                    <span className="text-right">Total</span>
                  </div>
                  <div className="max-h-[min(52dvh,440px)] divide-y divide-slate-100 overflow-y-auto">
                    {selectedSale.items.map((item) => {
                      const product = productoPorId(products, item.productId);
                      const lineTotal =
                        Number(item.unitPriceMinor ?? 0) * item.quantity -
                        Number(item.discountMinor ?? 0);
                      const descuento = descuentosDeRenglon(item);
                      const ahorro =
                        descuento.ofertasMinor + descuento.descuentoMinor;
                      const barcode =
                        item.productCode ??
                        product?.barcodes.find((code) => code.primary)?.code ??
                        product?.barcodes[0]?.code;
                      // El nombre viene del servidor: el catálogo de la PC
                      // se carga por partes y puede no tener el producto.
                      const nombre =
                        item.description ??
                        item.productName ??
                        product?.name ??
                        "Producto histórico";
                      return (
                        <div
                          key={item.id}
                          className="grid grid-cols-[minmax(0,1fr)_56px_150px] items-center gap-3 px-4 py-2 text-sm"
                        >
                          <span className="min-w-0">
                            <span className="block truncate" title={nombre}>
                              {nombre}
                            </span>
                            {barcode ||
                            (item.productId && item.lotId === null) ? (
                              <span className="flex items-center gap-2">
                                {barcode ? (
                                  <span className="font-mono text-[11px] text-slate-400">
                                    {barcode}
                                  </span>
                                ) : null}
                                {item.productId && item.lotId === null && (
                                  <span
                                    className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800"
                                    title="Se vendió sin conexión y, al sincronizar, no había stock para descontar. Revisalo en las notificaciones."
                                  >
                                    Sin stock al sincronizar
                                  </span>
                                )}
                              </span>
                            ) : null}
                          </span>
                          <span className="text-center tabular-nums">
                            {item.quantity}
                          </span>
                          <span className="flex items-center justify-end gap-2 text-right">
                            {ahorro > 0 ? (
                              <>
                                <span className="text-[11px] text-slate-400 line-through tabular-nums">
                                  {money(descuento.subtotalMinor)}
                                </span>
                                <span className="font-semibold tabular-nums">
                                  {money(lineTotal)}
                                </span>
                                <TooltipFlotante
                                  label={`Ver el descuento de ${nombre}`}
                                  className="size-5 shrink-0 text-rose-700 hover:bg-rose-50"
                                  trigger={
                                    <BadgePercent
                                      size={15}
                                      aria-hidden="true"
                                    />
                                  }
                                >
                                  <DescuentoDeRenglonDetalle
                                    ofertas={ofertasDeProducto(
                                      selectedSale.offers ?? [],
                                      item.productId,
                                    )}
                                    subtotalMinor={descuento.subtotalMinor}
                                    ofertasMinor={descuento.ofertasMinor}
                                    descuentoMinor={descuento.descuentoMinor}
                                    totalMinor={lineTotal}
                                  />
                                </TooltipFlotante>
                              </>
                            ) : (
                              <>
                                <span className="font-semibold tabular-nums">
                                  {money(lineTotal)}
                                </span>
                                <span aria-hidden className="size-5 shrink-0" />
                              </>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <SalePaymentSummary payments={selectedSale.payments} />
              </div>
              <aside className="space-y-4">
                {selectedSale.porEnviar ? (
                  // Vendida sin conexión: todavía no está en el servidor, así
                  // que no se puede anular, devolver ni facturar (SISTEMA-66).
                  <>
                    <SaleDetailTotal
                      total={money(selectedSale.totalMinor)}
                      status={selectedSale.status}
                      documentType={selectedSale.documentType}
                      desglose={desgloseVenta(selectedSale)}
                      infoOfertas={
                        selectedSale.offers?.length ? (
                          <TooltipFlotante
                            label="Ver qué ofertas se aplicaron"
                            className="size-4 text-rose-700 hover:bg-rose-100"
                            trigger={<Info size={13} aria-hidden="true" />}
                          >
                            <OfertasDeVentaDetalle
                              offers={selectedSale.offers}
                            />
                          </TooltipFlotante>
                        ) : undefined
                      }
                    />
                    <p className="rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-900">
                      Venta hecha sin conexión: está guardada en esta PC y se
                      envía sola cuando vuelve internet. Después se puede anular
                      o facturar como cualquier otra.
                    </p>
                    <button
                      type="button"
                      onClick={() => onPrint(selectedSale)}
                      className="flex min-h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
                    >
                      <ReceiptText size={17} aria-hidden="true" />
                      Imprimir comprobante
                    </button>
                  </>
                ) : (
                  <>
                    {actionMessage && (
                      <p role="status" className="mb-3 text-sm text-teal-800">
                        {actionMessage}
                      </p>
                    )}
                    <SaleDetailTotal
                      total={money(selectedSale.totalMinor)}
                      status={selectedSale.status}
                      documentType={selectedSale.documentType}
                      desglose={desgloseVenta(selectedSale)}
                      infoOfertas={
                        selectedSale.offers?.length ? (
                          <TooltipFlotante
                            label="Ver qué ofertas se aplicaron"
                            className="size-4 text-rose-700 hover:bg-rose-100"
                            trigger={<Info size={13} aria-hidden="true" />}
                          >
                            <OfertasDeVentaDetalle
                              offers={selectedSale.offers}
                            />
                          </TooltipFlotante>
                        ) : undefined
                      }
                    />
                    {facturaRechazada(selectedSale) ? (
                      // Factura rechazada (SISTEMA-129): se avisa y se puede
                      // volver a emitir para la misma venta.
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                        {/* El motivo técnico de ARCA queda guardado en la
                        auditoría; acá sólo el aviso. */}
                        <p className="font-semibold">
                          Ocurrió un error al emitir la factura
                        </p>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => setReintentarFactura(true)}
                          className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                          <RotateCcw size={16} aria-hidden="true" />
                          Reintentar facturar
                        </button>
                      </div>
                    ) : null}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPrint(selectedSale)}
                        className="flex min-h-10 min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
                      >
                        <ReceiptText size={17} aria-hidden="true" />
                        {facturaRechazada(selectedSale)
                          ? "Ver la factura rechazada"
                          : selectedSale.documentType === "INVOICE"
                            ? "Ver / imprimir factura"
                            : "Imprimir comprobante"}
                      </button>
                    </div>
                    <EnviarAArca
                      key={`arca:${selectedSale.id}`}
                      token={token}
                      organizationId={organizationId}
                      branchId={branchId}
                      sale={selectedSale}
                      capabilities={fiscalCapabilities}
                      customerName={
                        customers.find(
                          (customer) => customer.id === selectedSale.customerId,
                        )?.name
                      }
                      onSent={() => onInvoiced(selectedSale)}
                    />
                    {reintentarFactura && (
                      <ReintentarFactura
                        token={token}
                        organizationId={organizationId}
                        branchId={branchId}
                        sale={selectedSale}
                        customerName={
                          customers.find(
                            (customer) =>
                              customer.id === selectedSale.customerId,
                          )?.name
                        }
                        onClose={() => setReintentarFactura(false)}
                        onDone={() => {
                          setReintentarFactura(false);
                          setActionMessage(
                            "Se volvió a enviar la factura a ARCA. El estado se actualiza solo.",
                          );
                          onRetryInvoice(selectedSale);
                        }}
                      />
                    )}
                    {/* Devolución de toda la venta o de productos, con la
                        plata y el stock (SISTEMA-110). */}
                    {puedeDevolver && (
                      <NotaCreditoBoton
                        key={`nc:${selectedSale.id}`}
                        token={token}
                        organizationId={organizationId}
                        branchId={branchId}
                        sale={selectedSale}
                        onDone={onCreditNote}
                      />
                    )}
                    {selectedSale.status === "COMPLETED" &&
                    !puedeAnular ? null : selectedSale.status ===
                      "COMPLETED" ? (
                      <details className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                        <summary className="cursor-pointer text-sm font-medium text-slate-600 focus-visible:outline-2 focus-visible:outline-teal-700">
                          Anular la venta
                        </summary>
                        <Input
                          label="Motivo de la anulación"
                          value={operationReason}
                          onChange={onReasonChange}
                          required={false}
                        />
                        {selectedSale.payments
                          .filter(({ method }) => method === "MERCADO_PAGO")
                          .map((pago) => (
                            <label
                              key="mercado-pago"
                              className="mt-3 flex cursor-pointer items-start gap-2 text-xs text-slate-600"
                            >
                              <input
                                type="checkbox"
                                checked={devolverMp}
                                disabled={actionBusy}
                                onChange={(event) =>
                                  setDevolverMp(event.target.checked)
                                }
                                className="mt-0.5 size-4 shrink-0 accent-teal-700"
                              />
                              <span>
                                <strong className="block font-semibold text-slate-800">
                                  Devolver{" "}
                                  {(
                                    Number(pago.amountMinor) / 100
                                  ).toLocaleString("es-AR", {
                                    style: "currency",
                                    currency: "ARS",
                                  })}{" "}
                                  por Mercado Pago
                                </strong>
                                {devolverMp
                                  ? "Vuelve sola a la cuenta o tarjeta del cliente."
                                  : "Destildado: se la devolvés vos de otra forma."}
                              </span>
                            </label>
                          ))}
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            void runAction(() =>
                              onCancel(
                                selectedSale,
                                selectedSale.payments.some(
                                  ({ method }) => method === "MERCADO_PAGO",
                                )
                                  ? devolverMp
                                  : undefined,
                              ),
                            )
                          }
                          className="mt-3 w-full rounded-lg border border-rose-200 bg-white py-2 text-xs font-semibold text-rose-700"
                        >
                          Anular
                        </button>
                      </details>
                    ) : (
                      <p className="mt-4 text-xs text-slate-500">
                        Venta anulada: se conserva para trazabilidad.
                      </p>
                    )}
                  </>
                )}
              </aside>
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">
              Seleccioná una venta de la tabla para ver sus productos, pagos y
              acciones disponibles.
            </p>
          )}
        </div>
      </dialog>
    </div>
  );
}

function Transfers({
  revisionDeDatos,
  token,
  organizationId,
  branchId,
  branches,
  products: productosCompletos,
  sharedProducts,
  stock: stockCompleto,
  alcance,
  done,
  onError,
}: {
  /** Cambia cuando la copia de la PC trae otro catálogo o stock (SISTEMA-180). */
  revisionDeDatos?: string;
  token: string;
  organizationId: string;
  branchId: string;
  branches: BranchListItem[];
  /** Sin conexión: el catálogo de la PC. Con conexión no se usa. */
  products: CatalogProduct[];
  sharedProducts: CatalogProduct[];
  stock: StockLot[];
  alcance: string | undefined;
  done: () => void;
  onError: (value: string) => void;
}): ReactElement {
  const t = useTextosDelRubro();
  // Catálogo de trabajo (SISTEMA-180): con conexión, Transferencias no usa el
  // catálogo ni el stock enteros; el selector y el código buscan en el
  // servidor sólo productos con stock. Sin conexión, lo de la PC, como antes.
  const { pedir: enLinea, delServidor } = useOrigenDeDatos(token);
  const trabajo = useCatalogoDeTrabajo({
    token,
    organizationId,
    branchId,
    recarga: revisionDeDatos ?? stockCompleto,
    activo: enLinea,
    recordar: "transferencias",
  });
  const products = delServidor ? trabajo.productos : productosCompletos;
  const stock = delServidor ? trabajo.lotes : stockCompleto;
  const buscarEnTrabajo = trabajo.buscar;
  // Para que el selector no arranque vacío: la primera tanda con stock.
  useEffect(() => {
    if (enLinea)
      void buscarEnTrabajo("", { stock: "available" }).catch(() => {});
  }, [enLinea, buscarEnTrabajo]);
  const buscarParaSelector = useBuscarAlEscribir(
    enLinea
      ? (texto) => buscarEnTrabajo(texto, { stock: "available" })
      : undefined,
  );
  const memoria = useMemoriaDePantallas();
  const [transfers, setTransfers] = useState<Transfer[]>(
    () => memoria?.transferencias ?? [],
  );
  // Sin una respuesta no se dice que no hay transferencias (SISTEMA-194).
  const [estadoDeLaLista, setEstadoDeLaLista] = useState<
    "esperando" | "falla" | "leidas"
  >(memoria?.transferencias ? "leidas" : "esperando");
  const pedidoTransferencias = useRef(0);
  const [advancingId, setAdvancingId] = useState<string | null>(null);
  const [guardadaEnPc, setGuardadaEnPc] = useState("");
  // Sin conexión (SISTEMA-71): el stock que se ve resta lo despachado y lo
  // vendido sin enviar, y suma los lotes recibidos en compras sin enviar.
  const bandeja = useBandejaVentas(alcance);
  // La transferencia a medio cargar queda al ir a otra pantalla (SISTEMA-194).
  const [destinationBranchId, setDestinationBranchId] = useEnPantalla(
    "transferencia.destino",
    "",
  );
  const [barcode, setBarcode] = useEnPantalla("transferencia.codigo", "");
  const [productId, setProductId] = useEnPantalla("transferencia.producto", "");
  const [lotId, setLotId] = useEnPantalla("transferencia.lote", "");
  const [quantity, setQuantity] = useEnPantalla("transferencia.cantidad", "1");
  const asegurarEnTrabajo = trabajo.asegurar;
  useEffect(() => {
    if (enLinea && productId)
      void asegurarEnTrabajo([productId]).catch(() => {});
  }, [enLinea, productId, asegurarEnTrabajo]);
  const availableLots = useMemo(
    () =>
      lotesParaTransferir(
        lotesConPendientes(
          stock,
          lotesSinEnviar(bandeja.deLaPc, organizationId, branchId).map(
            (lot) => ({ ...lot, unitCostMinor: "0" }) as StockLot,
          ),
        ),
        stock,
        bandeja.deLaPc,
        organizationId,
        branchId,
      ),
    [stock, bandeja.deLaPc, organizationId, branchId],
  );
  const porTandas = !delServidor && products.length > 4000;
  const [preparada, setPreparada] = useState<{
    products: CatalogProduct[];
    availableLots: StockLot[];
    datos: Awaited<ReturnType<typeof prepararTransferenciaLocal>>;
  }>();
  useEffect(() => {
    setPreparada(undefined);
    if (!porTandas) return;
    const ctrl = new AbortController();
    void prepararTransferenciaLocal(products, availableLots, ctrl.signal)
      .then((datos) => {
        if (!ctrl.signal.aborted)
          setPreparada({ products, availableLots, datos });
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          onError("No se pudieron preparar los productos de la transferencia.");
      });
    return () => ctrl.abort();
  }, [porTandas, products, availableLots, onError]);
  const local =
    preparada?.products === products &&
    preparada.availableLots === availableLots
      ? preparada.datos
      : undefined;
  const preparando = porTandas && !local;
  const availableProducts = useMemo(() => {
    if (porTandas) return [];
    const conLotes = new Set(availableLots.map((lot) => lot.productId));
    return products.filter((product) => conLotes.has(product.id));
  }, [products, availableLots, porTandas]);
  const buscarCodigo = useCallback(
    (codigo: string) =>
      porTandas
        ? (local?.porCodigo.get(codigo.trim().toUpperCase()) ?? [])
        : findTransferProductsByBarcode(
            availableProducts,
            availableLots,
            codigo,
          ),
    [porTandas, local, availableProducts, availableLots],
  );
  const barcodeMatches = useMemo(
    () => buscarCodigo(barcode),
    [barcode, buscarCodigo],
  );
  const opcionesProducto = useMemo(
    () =>
      barcodeMatches.length > 1
        ? barcodeMatches.map(opcionDeProducto)
        : (local?.opciones ?? availableProducts.map(opcionDeProducto)),
    [barcodeMatches, local, availableProducts],
  );
  const selectedLot = availableLots.find(
    (lot) => lot.id === lotId && lot.productId === productId,
  );
  // Un código escaneado que no está en el catálogo de trabajo se busca en el
  // servidor; se elige solo cuando llegan el producto y sus lotes.
  const buscarPorCodigo = trabajo.porCodigo;
  // Último código que el servidor ya contestó (para avisar que no está).
  const [codigoConsultado, setCodigoConsultado] = useState("");
  const sinCoincidencias = barcodeMatches.length === 0;
  useEffect(() => {
    const codigo = barcode.trim();
    if (!enLinea || codigo.length < 8 || !sinCoincidencias) return;
    const timer = window.setTimeout(() => {
      void buscarPorCodigo(codigo)
        .catch(() => null)
        .then((encontrado) =>
          encontrado
            ? setCodigoEncontrado({ codigo, id: encontrado.id })
            : setCodigoConsultado(codigo),
        );
    }, 200);
    return () => window.clearTimeout(timer);
  }, [enLinea, barcode, sinCoincidencias, buscarPorCodigo]);
  // Encontrado: se da por consultado cuando también llegaron sus lotes.
  const [codigoEncontrado, setCodigoEncontrado] = useState<{
    codigo: string;
    id: string;
  }>();
  const encontradoListo = codigoEncontrado
    ? trabajo.listo(codigoEncontrado.id)
    : false;
  useEffect(() => {
    if (!codigoEncontrado || !encontradoListo) return;
    setCodigoConsultado(codigoEncontrado.codigo);
    setCodigoEncontrado(undefined);
  }, [codigoEncontrado, encontradoListo]);
  const unicaCoincidencia =
    barcodeMatches.length === 1 ? barcodeMatches[0]!.id : "";
  useEffect(() => {
    if (!unicaCoincidencia || productId) return;
    setProductId(unicaCoincidencia);
    setLotId(singleAvailableTransferLotId(availableLots, unicaCoincidencia));
  }, [unicaCoincidencia]); // eslint-disable-line react-hooks/exhaustive-deps
  const load = async () => {
    const turno = ++pedidoTransferencias.current;
    try {
      const filas = await getTransfers(token, organizationId, branchId);
      if (turno !== pedidoTransferencias.current) return;
      setTransfers(filas);
      setEstadoDeLaLista("leidas");
      if (memoria)
        memoria.transferencias = filas.length <= 500 ? filas : undefined;
    } catch (cause) {
      if (turno !== pedidoTransferencias.current) return;
      setEstadoDeLaLista((antes) => (antes === "leidas" ? antes : "falla"));
      onError(
        cause instanceof Error
          ? cause.message
          : "No se pudieron cargar las transferencias.",
      );
    }
  };
  useEffect(() => {
    void load();
    return () => {
      pedidoTransferencias.current += 1;
    };
  }, [branchId, bandeja.deLaPc]); // eslint-disable-line react-hooks/exhaustive-deps
  // Otro lote (o lo que quedó después de despachar): la cantidad no supera el máximo.
  const maximoDelLote = selectedLot?.quantity;
  useEffect(() => {
    if (maximoDelLote !== undefined && Number(quantity) > maximoDelLote)
      setQuantity(String(maximoDelLote));
  }, [maximoDelLote]); // eslint-disable-line react-hooks/exhaustive-deps
  const avisarSiQuedoEnPc = (donde: DondeQuedo, texto: string) => {
    if (donde === "PC") setGuardadaEnPc(texto);
  };
  const { enviando, unaVez } = useUnaVez();
  const create = async () => {
    const destination = branches.find(
      (branch) => branch.id === destinationBranchId && branch.active,
    );
    if (
      !destination ||
      destination.id === branchId ||
      !selectedLot ||
      !Number.isInteger(Number(quantity)) ||
      Number(quantity) < 1 ||
      Number(quantity) > selectedLot.quantity
    )
      return onError(
        "Elegí una sucursal destino, un lote y una cantidad disponible para transferir.",
      );
    try {
      avisarSiQuedoEnPc(
        await createTransfer(token, organizationId, branchId, {
          destinationBranchId,
          items: [{ lotId, quantity: Number(quantity) }],
        }),
        "La transferencia quedó preparada en esta PC. Se envía sola cuando vuelva internet.",
      );
      setBarcode("");
      setProductId("");
      setLotId("");
      setQuantity("1");
      await load();
    } catch (cause) {
      onError(
        cause instanceof Error
          ? cause.message
          : "No se pudo preparar la transferencia.",
      );
    }
  };
  const advance = async (transfer: Transfer) => {
    if (advancingId !== null) return;
    setAdvancingId(transfer.id);
    try {
      if (
        transfer.status === "PREPARED" &&
        transfer.sourceBranchId === branchId
      )
        avisarSiQuedoEnPc(
          await dispatchTransfer(token, organizationId, branchId, transfer),
          "La transferencia quedó despachada en esta PC y el stock ya se descontó. Se envía sola cuando vuelva internet.",
        );
      if (
        transfer.status === "IN_TRANSIT" &&
        transfer.destinationBranchId === branchId
      )
        avisarSiQuedoEnPc(
          await receiveTransfer(token, organizationId, branchId, transfer),
          "La transferencia quedó recibida en esta PC y el stock ya se sumó. Se envía sola cuando vuelva internet.",
        );
      await Promise.all([load(), Promise.resolve(done())]);
    } catch (cause) {
      onError(
        cause instanceof Error
          ? cause.message
          : "No se pudo actualizar la transferencia.",
      );
    } finally {
      setAdvancingId(null);
    }
  };
  return (
    <div className="workspace-split mt-1 grid flex-1 items-stretch gap-5">
      {guardadaEnPc && (
        <StatusToast
          title="Sin conexión"
          message={guardadaEnPc}
          onClose={() => setGuardadaEnPc("")}
        />
      )}
      <TransferList
        transfers={transfers}
        estado={estadoDeLaLista}
        onReintentar={() => void load()}
        branchId={branchId}
        branches={branches}
        products={sharedProducts}
        busyId={advancingId}
        onAdvance={(transfer) => void advance(transfer)}
      />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void unaVez(create);
        }}
        className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-700">
            <ArrowLeftRight size={19} aria-hidden />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              Nueva transferencia
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Elegí el destino y el lote que vas a enviar.
            </p>
          </div>
        </div>
        <div className="mt-4">
          <label className="text-xs font-semibold text-slate-600">
            Sucursal destino
          </label>
          <SearchableSaleSelect
            label="Sucursal destino"
            value={destinationBranchId}
            onChange={setDestinationBranchId}
            placeholder="Buscar sucursal…"
            floatingOptions
            options={branches
              .filter((branch) => branch.active && branch.id !== branchId)
              .map((branch) => ({ value: branch.id, label: branch.name }))}
          />
          {branches.find((branch) => branch.id === destinationBranchId)
            ?.canAccess === false ? (
            <p className="mt-1.5 text-xs leading-5 text-slate-500">
              Podés enviar a esta sucursal. Para recibir, un administrador debe
              asignarte acceso desde Usuarios.
            </p>
          ) : null}
        </div>
        <label className="mt-4 block">
          <span className="text-xs font-semibold text-slate-600">
            Código de barras
          </span>
          <span className="mt-1 flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:border-teal-500">
            <ScanBarcode
              size={18}
              aria-hidden
              className="shrink-0 text-teal-700"
            />
            <input
              type="text"
              value={barcode}
              onChange={(event) => {
                const code = event.target.value;
                const matches = buscarCodigo(code);
                const matchedProductId =
                  matches.length === 1 ? matches[0].id : "";
                setBarcode(code);
                setProductId(matchedProductId);
                setLotId(
                  singleAvailableTransferLotId(availableLots, matchedProductId),
                );
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
              placeholder="Escaneá el código"
              autoComplete="off"
              className="h-full min-w-0 flex-1 bg-transparent text-sm font-normal text-slate-700 outline-none placeholder:text-slate-400"
            />
          </span>
        </label>
        {!preparando &&
        barcode.trim() &&
        barcodeMatches.length === 0 &&
        barcode.trim().length >= 8 &&
        (!enLinea || codigoConsultado === barcode.trim()) ? (
          <p className="mt-1.5 text-xs text-amber-700">
            No hay un producto con stock para ese código.
          </p>
        ) : null}
        {barcodeMatches.length > 1 ? (
          <p className="mt-1.5 text-xs text-slate-500">
            El código coincide con varios productos. Elegí el correcto.
          </p>
        ) : null}
        {/* Igual que Recibir de Inventario: nombre completo y, abajo,
            laboratorio · presentación · unidad (SISTEMA-125). */}
        <InventorySearchSelect
          label="Nombre del producto"
          labelClassName="block text-xs font-semibold text-slate-600"
          value={productId}
          onChange={(value) => {
            setProductId(value);
            if (!barcodeMatches.some((product) => product.id === value))
              setBarcode("");
            setLotId(singleAvailableTransferLotId(availableLots, value));
          }}
          placeholder={
            preparando
              ? "Preparando productos…"
              : t("Nombre, laboratorio o código…")
          }
          onQueryChange={buscarParaSelector}
          disabled={preparando}
          options={opcionesProducto}
        />
        <div className="mt-4">
          <label className="text-xs font-semibold text-slate-600">
            Lote de origen
          </label>
          <SearchableSaleSelect
            label="Lote de origen"
            value={lotId}
            onChange={setLotId}
            placeholder={
              productId ? "Elegir lote…" : "Primero elegí un producto"
            }
            floatingOptions
            disabled={!productId}
            // Sólo el lote y su vencimiento: las unidades se ven en Cantidad.
            options={availableLots
              .filter((lot) => lot.productId === productId)
              .map((lot) => ({
                value: lot.id,
                label: `${nombreDelLote(lot.number)}${lot.expiresAt ? ` · vence ${new Date(`${lot.expiresAt.slice(0, 10)}T12:00:00`).toLocaleDateString("es-AR", { month: "2-digit", year: "numeric" })}` : ""}`,
              }))}
          />
        </div>
        <div className="mt-4">
          <label
            htmlFor="transfer-quantity"
            className="text-xs font-semibold text-slate-600"
          >
            Cantidad a enviar
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="transfer-quantity"
              type="number"
              min={1}
              max={selectedLot?.quantity}
              step={1}
              required
              disabled={!selectedLot}
              value={quantity}
              onChange={(event) => {
                const value = event.target.value;
                // No se puede pedir más de lo que tiene el lote.
                setQuantity(
                  selectedLot && Number(value) > selectedLot.quantity
                    ? String(selectedLot.quantity)
                    : value,
                );
              }}
              placeholder={selectedLot ? `Máx. ${selectedLot.quantity}` : ""}
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal tabular-nums text-slate-800 outline-none focus:border-teal-500 disabled:bg-slate-50 disabled:text-slate-400"
            />
            <button
              type="button"
              disabled={!selectedLot}
              onClick={() =>
                selectedLot && setQuantity(String(selectedLot.quantity))
              }
              aria-label="Enviar todo el lote"
              className="h-10 shrink-0 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-teal-700 shadow-sm hover:border-teal-300 hover:bg-teal-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-white"
            >
              Todo
            </button>
          </div>
          {selectedLot && (
            <TransferStockSummary
              available={selectedLot.quantity}
              sending={Number(quantity) || 0}
            />
          )}
        </div>
        <div className="mt-auto pt-5">
          <button
            disabled={enviando}
            className="h-10 w-full rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            Preparar transferencia
          </button>
        </div>
      </form>
    </div>
  );
}

function Administration({
  token,
  organizationId,
  initialTab,
  onError,
}: {
  token: string;
  organizationId: string;
  initialTab: "users" | "roles";
  onError: (value: string) => void;
}): ReactElement {
  const [tab, setTab] = useState<"users" | "roles">(initialTab);
  const memoria = useMemoriaDePantallas();
  const [users, setUsers] = useState<UserListItem[]>(
    () => memoria?.administracion?.usuarios ?? [],
  );
  const [roles, setRoles] = useState<RoleListItem[]>(
    () => memoria?.administracion?.roles ?? [],
  );
  const [options, setOptions] = useState<UserCreateOptions | undefined>(
    () => memoria?.administracion?.opciones,
  );
  const [actualizando, setActualizando] = useState(true);
  const pedido = useRef(0);
  const load = async (): Promise<void> => {
    const turno = ++pedido.current;
    setActualizando(true);
    try {
      const datos = await leerAdministracion(token, organizationId);
      if (turno !== pedido.current) return;
      if (memoria) memoria.administracion = datos;
      setUsers(datos.usuarios);
      setRoles(datos.roles);
      setOptions(datos.opciones);
    } catch (cause) {
      if (turno !== pedido.current) return;
      onError(
        cause instanceof Error
          ? cause.message
          : "No se pudo cargar la administración.",
      );
    } finally {
      if (turno === pedido.current) setActualizando(false);
    }
  };
  useEffect(() => {
    void load();
    return () => {
      pedido.current += 1;
    };
  }, [token, organizationId, memoria]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <div className="flex gap-1 rounded-xl border border-slate-200 bg-white px-2 shadow-sm">
        {[
          ["users", "Usuarios"],
          ["roles", "Roles y permisos"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key as typeof tab)}
            className={`border-b-2 px-4 py-3 text-sm transition-colors ${tab === key ? "border-teal-700 font-semibold text-teal-800" : "border-transparent text-slate-600 hover:text-teal-800"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {!options ? (
        <p className="px-4 py-12 text-center text-sm text-slate-500">
          {actualizando ? (
            <Espera>Cargando administración…</Espera>
          ) : (
            <SinRespuesta onReintentar={() => void load()} />
          )}
        </p>
      ) : null}
      {tab === "users" && options ? (
        <UsersPanel
          token={token}
          organizationId={organizationId}
          users={users}
          options={options}
          rolesConPermisos={roles}
          onDone={() => void load()}
          onError={onError}
        />
      ) : null}
      {tab === "roles" && options ? (
        <RolesPanel
          token={token}
          organizationId={organizationId}
          roles={roles}
          onDone={() => void load()}
          onError={onError}
        />
      ) : null}
    </div>
  );
}

function Input({
  disabled = false,
  label,
  value,
  onChange,
  type = "text",
  required = true,
  allowNegative = false,
  placeholder,
  className,
  labelClassName,
  inputRef,
  prefix,
}: {
  label: string;
  /** Signo delante del valor, ej. "$" en importes (SISTEMA-103). */
  prefix?: string;
  disabled?: boolean;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  allowNegative?: boolean;
  placeholder?: string;
  className?: string;
  labelClassName?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}): ReactElement {
  return (
    <label
      className={
        labelClassName
          ? `block text-sm ${labelClassName}`
          : "mt-4 block text-sm"
      }
    >
      {label}
      <span className="relative block">
        {prefix && (
          <span
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 mt-0.5 -translate-y-1/2 text-sm font-medium text-slate-500"
          >
            {prefix}
          </span>
        )}
        <input
          ref={inputRef}
          disabled={disabled}
          required={required}
          type={type}
          min={type === "number" && !allowNegative ? 0 : undefined}
          step={type === "number" ? "any" : undefined}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`mt-1 h-10 w-full border px-3 ${prefix ? "!pl-7" : ""} ${className ?? ""}`}
        />
      </span>
    </label>
  );
}
import { NotificationBell } from "./notification-bell";
import { AvisoPedidoNuevo } from "./aviso-pedido-nuevo";
import {
  EVENTO_VER_PEDIDOS,
  textoDelContador,
} from "./lib/pedidos-catalogo-sin-ver";
import { usePedidosCatalogoSinVer } from "./use-pedidos-catalogo-sin-ver";
import { redondeadorDe } from "./lib/redondeo";
import {
  agruparPorModelo,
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
  getModelo,
} from "./lib/modelos-api";
import { ModeloDialog } from "./modelo-dialog";
import {
  ElegirCombinacionDialog,
  OtroTallePastilla,
  SaleModeloDetail,
} from "./sale-modelo";
import {
  AvisoDeModelo,
  InterruptorDeModelo,
  TallesYColores,
} from "./talles-y-colores";
import {
  getReglasParaVentas,
  reglasRecordadas,
} from "./lib/reglas-redondeo-api";
import { ProductoCosto, ProductoIva } from "./producto-costo-iva";
import {
  costoManualParaRecibir,
  importeACentavos,
  ivaPredeterminado,
} from "./lib/costo-producto";
import { aTextoDeImporte } from "./lib/finanzas";
import {
  guardarFotos,
  PRINCIPAL,
  type FotosElegidas,
} from "./lib/fotos-del-producto";
import {
  customerIdentityDetail,
  nombresRepetidos,
  normalizedCustomerName,
} from "./lib/customer-identity";
