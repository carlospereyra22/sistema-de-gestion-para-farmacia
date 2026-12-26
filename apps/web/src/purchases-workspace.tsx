import { nombreDelLote, type ReglasDeLote } from "./lib/lote-interno";
import { useConBase, useModulo } from "./lib/empresas";
import { useCatalogoDeTrabajo } from "./lib/use-catalogo-de-trabajo";
import {
  productoPorCodigo,
  productoPorId,
  textoDeBusqueda,
} from "./lib/indice-productos";

/**
 * Texto de búsqueda de una compra (referencia, proveedor y productos con sus
 * códigos). Se arma una vez por compra y catálogo (SISTEMA-74): antes se
 * rearmaba en cada redibujo, recorriendo el catálogo por cada renglón.
 */
const textosDeCompras = new WeakMap<
  object,
  { catalogo: readonly CatalogProduct[]; texto: string }
>();
function textoDeCompra(
  compra: {
    id: string;
    reference?: string | null;
    supplierName?: string | null;
    items: readonly { productId: string; productName?: string | null }[];
  },
  catalogo: readonly CatalogProduct[],
) {
  const guardado = textosDeCompras.get(compra);
  if (guardado?.catalogo === catalogo) return guardado.texto;
  const texto =
    `${compra.id} ${compra.reference ?? ""} ${compra.supplierName ?? ""} ${compra.items
      .map((i) => {
        const producto = productoPorId(catalogo, i.productId);
        // El nombre viene con la compra (SISTEMA-177); los códigos, si el
        // producto está a mano.
        return producto
          ? `${producto.name} ${producto.barcodes.map((b) => b.code).join(" ")}`
          : (i.productName ?? "Producto histórico");
      })
      .join(" ")}`.toLocaleLowerCase("es-AR");
  textosDeCompras.set(compra, { catalogo, texto });
  return texto;
}
import type { BorradorDeRenglon } from "./lib/renglon-a-producto";
import {
  getMedicinePacks,
  saveMedicinePack,
  searchMedicineReferences,
} from "./lib/api";
import type { PurchasePack } from "./lib/purchase-pack";
import { createProductsFromBase } from "./lib/purchase-bulk-products";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { PurchaseHelp, PurchaseExitDialog } from "./purchase-dialog-extras";
import { purchaseCostLabel, purchaseTotalLabel } from "./lib/purchase-cost";
import { ReceiptDebtFields } from "./supplier-payables/receipt-debt";
import { hoyEnArgentina } from "./lib/pagar-sin-conexion";
import { PreguntaNotaCredito } from "./supplier-payables/pregunta-nota-credito";
import {
  suggestedDebt,
  receiptDebtBody,
  repartirPorPlazo,
  type ReceiptDebtDraft,
} from "./supplier-payables/receipt-debt-rules";
import { DataTableEsperando } from "./data-table";
import { PurchaseReceptionProgress } from "./purchase-reception-progress";
import { PurchaseReceiptTable } from "./purchase-receipt-table";
import { PurchaseRowActions } from "./purchase-row-actions";
import { PurchaseExcelImport } from "./purchase-excel-import";
import { importNotice } from "./lib/purchase-excel";
import { ProductThumbnail } from "./product-image";
import {
  Plus,
  Search,
  X,
  PackageCheck,
  Package,
  Clock3,
  ShoppingBag,
  FileText,
  ArrowLeft,
  ArrowRight,
  Save,
  RotateCcw,
  CircleDot,
  CircleSlash,
  Truck,
} from "lucide-react";
import { comprasParaRecordar } from "./lib/precarga-compras";
import { ProductFilterSelect } from "./product-filter-select";
import { SelectorFecha } from "./selector-fecha";
import { botonTexto } from "./lib/botones";
import { borradorVacio } from "./lib/compra-borrador-vacio";
import { Boton } from "./boton";
import {
  getParties,
  getPurchases,
  type CatalogProduct,
  type Party,
  type Purchase,
  type ReceiptLot,
} from "./lib/api";
import {
  preparePurchaseLines,
  purchaseLineMinor,
  PurchaseRequestError,
  prepareReceiptLines,
  purchasePending,
  purchaseRequest,
  purchaseStatus,
  type PurchaseDetail,
  type PurchaseDraftLine,
  type ReceiptDraft,
} from "./lib/purchases";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { Pagination } from "./pagination";
import { ComprasPorEnviar } from "./compras-por-enviar";
import { StatusToast } from "./status-toast";
import {
  avisarParteGuardada,
  lineasDeLaCompra,
  lotesDeLaCompra,
  type CompraDelAsistente,
} from "./lib/asistente-gestion";
import {
  suscribirBandeja,
  ventasDeLaPc,
  type VentaPendiente,
} from "./lib/bandeja-ventas";
import { SinConexionError } from "./lib/api-fetch";
import { TOKEN_SIN_CONEXION } from "./lib/cache-local";
import { conectividad } from "./lib/conectividad";
import { useOrigenDeDatos } from "./lib/copia-de-trabajo";
import {
  comprasConPendientes,
  detalleConPendientes,
  guardarOperacionCompra,
  ingresosDeCompra,
} from "./lib/compras-sin-conexion";
import { proveedorSinEnviar } from "./lib/proveedores-sin-conexion";
import { productoConPendientes } from "./lib/catalogo-sin-conexion";
import { OperationHistory } from "./operation-history";
import { OperationConfirmDialog } from "./operation-confirm-dialog";
import { BorradoresCompra } from "./borradores-compra";
import { reconocimientoDeCompras } from "./lib/reconocer-factura";
import {
  contenidoDelBorrador,
  descartarBorradorCompra,
  getBorradoresCompra,
  guardarBorradorCompra,
  type BorradorCompra,
} from "./lib/borradores-compra";
import { SinRespuesta } from "./sin-respuesta";
import { useEnPantalla } from "./lib/en-pantalla";
import {
  useBuscarAlEscribir,
  useEstadoDeBusqueda,
} from "./lib/buscar-al-escribir";
import { SinCoincidencias } from "./sin-coincidencias";

/**
 * Anchos de la lista de compras (SISTEMA-158): con el menú abierto en una
 * pantalla de 1200 px no entraba y Acciones quedaba cortada. Bajo 1536 px
 * Productos va debajo del proveedor y Acciones se angosta; Proveedor y Estado
 * se reparten lo que sobra. Desde 1536 px cada columna tiene su parte, así
 * ninguna queda gigante.
 */
const ANCHO_DE_COLUMNA: Record<string, string> = {
  "Nº / Fecha": "w-28 2xl:w-[10%]",
  Proveedor: "2xl:w-[17%]",
  Productos: "w-28 max-2xl:hidden 2xl:w-[10%]",
  Recepción: "w-40 2xl:w-[15%]",
  "Total estimado": "w-32 2xl:w-[12%]",
  Estado: "2xl:w-[16%]",
  Acciones: "w-[232px] text-center 2xl:w-[20%]",
};

const field =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm";
const money = (n: number) =>
  (n / 100).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
type Draft = {
  debt?: ReceiptDebtDraft;
  mode: "order" | "direct" | "receive";
  step: "edit" | "receive";
  supplierId: string;
  reference: string;
  notes: string;
  orderedAt: string;
  lines: PurchaseDraftLine[];
  lots: ReceiptDraft[];
  purchase?: Purchase;
  operationId: string;
  locked?: { path: string; body: Record<string, unknown> };
  /** Borrador guardado en el servidor del que salió esta compra (SISTEMA-137). */
  borradorId?: string;
};
/** Compra nueva: «Ya llegó» si puede ingresar mercadería (SISTEMA-163). */
const fresh = (mode: "order" | "direct" = "order"): Draft => ({
  mode,
  step: "edit",
  supplierId: "",
  reference: "",
  notes: "",
  orderedAt: "",
  lines: [],
  lots: [],
  operationId: crypto.randomUUID(),
});
const lotRow = (itemId: string): ReceiptDraft => ({
  key: crypto.randomUUID(),
  itemId,
  quantity: "",
  lotNumber: "",
  expiresAt: "",
});

/** Se guarda sólo el último listado sin fechas de la sesión y sucursal. */
export type InicioCompras = { filas?: Purchase[]; proveedores?: Party[] };
export function PurchasesWorkspace({
  inicio,
  revisionDeDatos,
  token,
  organizationId,
  branchId,
  branchName,
  userKey,
  products: productosCompletos,
  branches,
  toolbarTarget,
  onChanged,
  initialPurchaseId,
  onInitialConsumed,
  onCreateProduct,
  onRegisterDebt,
  onCreditNote,
  canBuy = true,
  canReceiveGoods = true,
  canRegisterDebt = true,
  stockLots = [],
  facturaDelAsistente,
  onFacturaDelAsistenteUsada,
}: {
  /** Cambia cuando la copia de la PC trae otro catálogo o stock (SISTEMA-180). */
  inicio?: InicioCompras;
  revisionDeDatos?: string;
  /**
   * Factura que se subió al asistente (DRO-46): abre una compra nueva con el
   * proveedor (si se reconoció) y el archivo en el importador.
   */
  facturaDelAsistente?: CompraDelAsistente;
  onFacturaDelAsistenteUsada?: () => void;
  token: string;
  organizationId: string;
  branchId: string;
  branchName: string;
  userKey: string;
  products: CatalogProduct[];
  branches: { id: string; name: string }[];
  toolbarTarget: HTMLElement | null;
  onChanged: () => void;
  initialPurchaseId?: string;
  onInitialConsumed?: () => void;
  /** Abre Nuevo producto precargado y devuelve el id guardado. */
  onCreateProduct?: (draft: BorradorDeRenglon) => Promise<string | undefined>;
  /** Abre Cuentas por pagar con la deuda de esa compra. */
  onRegisterDebt: (purchaseId: string) => void;
  /** Abre la deuda en Cuentas por pagar para cargar su nota de crédito (SISTEMA-163). */
  onCreditNote?: (invoiceId: string) => void;
  /** Comprar y recibir son tareas separadas: cada rol ve solo la suya. */
  canBuy?: boolean;
  canReceiveGoods?: boolean;
  /**
   * Registrar la deuda con el proveedor (PAYABLE_MANAGE, SISTEMA-163): sin él,
   * una compra que ya llegó se recibe sin deuda en vez de fallar.
   */
  canRegisterDebt?: boolean;
  /** Lotes del stock de la sucursal (la copia del inicio): sirven sin conexión. */
  stockLots?: ReceiptLot[];
}) {
  const modoInicial = canReceiveGoods ? "direct" : "order";
  // Sin la base no hay dónde buscar presentaciones (SISTEMA-178). La pañalera la
  // tiene aunque no tenga Medicamentos (SISTEMA-193).
  const conBase = useConBase();
  const fueraDeFarmacia = !useModulo("MEDICAMENTOS");
  const packActions = useMemo(
    () => ({
      load: async (codes: string[]) =>
        conBase ? getMedicinePacks(token, organizationId, codes) : [],
      save: (pack: PurchasePack) =>
        saveMedicinePack(token, organizationId, pack),
      search: async (query: string) =>
        conBase
          ? searchMedicineReferences(token, organizationId, query, "official")
          : [],
    }),
    [token, organizationId, conBase],
  );
  const storageKey = `purchase-draft-v2:${userKey}:${organizationId}:${branchId}`;
  const [cancelPurchase, setCancelPurchase] = useState<Purchase>();
  // Después de cancelar lo pendiente: ¿el proveedor hizo nota de crédito? (SISTEMA-163)
  const [preguntaNota, setPreguntaNota] = useState<string>();
  const [pendingDraftAction, setPendingDraftAction] = useState<
    | { kind: "new" }
    | { kind: "receive"; purchase: Purchase }
    | { kind: "borrador"; borrador: BorradorCompra }
  >();
  // Borradores guardados en el servidor (SISTEMA-137): varios, de 7 días.
  const [borradores, setBorradores] = useState<BorradorCompra[]>([]);
  const cargarBorradores = useRef(() => {});
  cargarBorradores.current = () => {
    if (!canBuy) return;
    void getBorradoresCompra(token, organizationId, branchId)
      .then(setBorradores)
      .catch(() => {
        /* Sin conexión se deja la lista que ya se ve. */
      });
  };
  useEffect(() => {
    setBorradores([]);
    cargarBorradores.current();
  }, [token, organizationId, branchId, canBuy]);
  const [draft, setDraft] = useState<Draft | undefined>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (!raw) return;
      const d = JSON.parse(raw) as Draft;
      return d.operationId && Array.isArray(d.lines) && Array.isArray(d.lots)
        ? d
        : undefined;
    } catch {
      return;
    }
  });
  const [rows, setRows] = useState<Purchase[]>(() => inicio?.filas ?? []),
    [suppliers, setSuppliers] = useState<Party[]>(
      () => inicio?.proveedores ?? [],
    );
  const [detail, setDetail] = useState<PurchaseDetail>();
  const [open, setOpen] = useState(false),
    [loading, setLoading] = useState(!inicio?.filas),
    // Sin una respuesta del servidor no se sabe si hay compras (SISTEMA-194).
    [leida, setLeida] = useState(Boolean(inicio?.filas)),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  // El error de la ventana de compra no sigue en la página al cerrarla.
  // Antes de dibujar: si no, el error de la ventana empujaba la lista un
  // instante al cerrarla (SISTEMA-194).
  useLayoutEffect(() => {
    if (!open) setError("");
  }, [open]);
  const [query, setQuery] = useEnPantalla("compras.buscar", ""),
    [status, setStatus] = useEnPantalla("compras.estado", ""),
    [supplierFilter, setSupplierFilter] = useEnPantalla(
      "compras.proveedor",
      "",
    ),
    [from, setFrom] = useEnPantalla("compras.desde", ""),
    [to, setTo] = useEnPantalla("compras.hasta", ""),
    [page, setPage] = useEnPantalla("compras.pagina", 1);
  const [search, setSearch] = useState(""),
    [receiptSearch, setReceiptSearch] = useState(""),
    [reviewed, setReviewed] = useState(false),
    [discard, setDiscard] = useState(false),
    [closeReason, setCloseReason] = useState("");
  const pending = useRef(false),
    searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!initialPurchaseId) return;
    let active = true;
    void purchaseRequest<PurchaseDetail>(
      token,
      organizationId,
      branchId,
      `/${initialPurchaseId}`,
    )
      .then((p) => {
        if (active) {
          setDetail(p);
          setOpen(true);
        }
      })
      .catch((e: unknown) => {
        if (active)
          setError(
            e instanceof Error ? e.message : "No se pudo abrir la compra.",
          );
      })
      .finally(() => {
        if (active) onInitialConsumed?.();
      });
    return () => {
      active = false;
    };
  }, [initialPurchaseId, onInitialConsumed, token, organizationId, branchId]);
  useEffect(() => {
    try {
      if (draft) sessionStorage.setItem(storageKey, JSON.stringify(draft));
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* El borrador en memoria sigue disponible. */
    }
  }, [draft, storageKey]);
  useEffect(() => {
    if (!draft) return;
    const prevent = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [draft]);
  // Sin fechas, el servidor trae los pedidos abiertos y los últimos 90 días;
  // con fechas, ese rango (SISTEMA-74).
  const rango = useRef({ desde: from, hasta: to });
  rango.current = { desde: from, hasta: to };
  const pedido = useRef(0);
  const load = async () => {
    const turno = ++pedido.current;
    const { desde, hasta } = rango.current;
    const purchases = await getPurchases(
      token,
      organizationId,
      branchId,
      rango.current,
    );
    if (turno !== pedido.current) return;
    if (inicio && !desde && !hasta)
      inicio.filas = comprasParaRecordar(purchases);
    setRows(purchases);
    setLeida(true);
  };
  // Lo hecho sin conexión en esta PC se ve en la lista hasta que llega
  // (SISTEMA-69). Cuando se envía, la lista se vuelve a pedir.
  const [bandeja, setBandeja] = useState<VentaPendiente[]>([]);
  const latestLoad = useRef(load);
  latestLoad.current = load;
  useEffect(() => {
    let activo = true;
    let primera = true;
    const cargar = () =>
      void ventasDeLaPc()
        .then((todas) => {
          if (!activo) return;
          setBandeja(todas);
          if (!primera) void latestLoad.current().catch(() => {});
          primera = false;
        })
        .catch(() => {});
    cargar();
    const dejar = suscribirBandeja(cargar);
    return () => {
      activo = false;
      dejar();
    };
  }, []);
  const visibles = useMemo(
    () =>
      comprasConPendientes(rows, bandeja, organizationId, branchId, suppliers),
    [rows, bandeja, organizationId, branchId, suppliers],
  );
  // Catálogo de trabajo (SISTEMA-177): con conexión, Compras no usa el
  // catálogo entero; sólo lo que se busca, lo de la compra abierta, lo del
  // borrador y lo que reconoce la factura (también con IA). Sin conexión, lo
  // que tiene la PC, como antes.
  const { pedir: comprasEnLinea, delServidor } = useOrigenDeDatos(token);
  const trabajo = useCatalogoDeTrabajo({
    token,
    organizationId,
    branchId,
    recarga: revisionDeDatos ?? productosCompletos,
    activo: comprasEnLinea,
  });
  // Mientras se escribe en el buscador de renglones, se busca en el servidor.
  const buscarEnServidor = useBuscarAlEscribir(
    comprasEnLinea ? (texto) => trabajo.buscar(texto) : undefined,
  );
  const renglones = useEstadoDeBusqueda();
  const products = delServidor ? trabajo.productos : productosCompletos;
  const nombresDeCompras = useMemo(
    () =>
      new Map(
        rows.flatMap((compra) =>
          compra.items.flatMap((item) =>
            item.productName
              ? [[item.productId, item.productName] as const]
              : [],
          ),
        ),
      ),
    [rows],
  );
  const asegurarEnTrabajo = trabajo.asegurar;
  useEffect(() => {
    if (!comprasEnLinea) return;
    const ids = [
      ...(draft?.lines.map((line) => line.productId) ?? []),
      ...(draft?.purchase?.items.map((item) => item.productId) ?? []),
      ...(detail?.items.map((item) => item.productId) ?? []),
    ].filter(Boolean);
    if (ids.length) void asegurarEnTrabajo(ids).catch(() => {});
  }, [comprasEnLinea, draft, detail, asegurarEnTrabajo]);
  /** Detalle con lo recibido sin conexión; si el pedido se hizo sin conexión, el de la PC. */
  const obtenerDetalle = async (id: string) => {
    const actual = await ventasDeLaPc().catch(() => bandeja);
    const local = detalleConPendientes(
      id,
      undefined,
      actual,
      organizationId,
      branchId,
      suppliers,
    );
    if (local) return local;
    const servidor = await purchaseRequest<PurchaseDetail>(
      token,
      organizationId,
      branchId,
      `/${id}`,
    );
    return (
      detalleConPendientes(
        id,
        servidor,
        actual,
        organizationId,
        branchId,
        suppliers,
      ) ?? servidor
    );
  };
  useEffect(() => {
    let alive = true;
    void getParties(token, organizationId, "suppliers")
      .then((s) => {
        if (!alive) return;
        setSuppliers(s);
        if (inicio) inicio.proveedores = s.length <= 1000 ? s : undefined;
      })
      .catch(() => {
        if (alive) setError("No se pudieron actualizar los proveedores.");
      });
    return () => {
      alive = false;
    };
  }, [token, organizationId, inicio]);
  useEffect(() => {
    let alive = true;
    void latestLoad
      .current()
      .catch((e: unknown) => {
        if (alive)
          setError(
            e instanceof Error ? e.message : "No se pudo cargar Compras.",
          );
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      pedido.current += 1;
    };
    // Cambiar las fechas vuelve a pedir la lista con ese rango (SISTEMA-74).
  }, [token, organizationId, branchId, from, to]);
  const proveedorElegido = draft?.supplierId ?? "";
  const reconocimiento = useMemo(() => {
    const todo = reconocimientoDeCompras(
      token,
      organizationId,
      branchId,
      proveedorElegido,
    );
    // Sin la base (SISTEMA-178) no se busca en ella lo que falta.
    if (conBase) return todo;
    return { ...todo, enLaBase: undefined };
  }, [token, organizationId, branchId, proveedorElegido, conBase]);
  const patch = (value: Partial<Draft>) => {
    setDraft((d) => (d && !d.locked ? { ...d, ...value } : d));
    setReviewed(false);
  };
  const productName = (id: string) =>
    productoPorId(products, id)?.name ??
    nombresDeCompras.get(id) ??
    "Producto histórico";
  const availableProduct = (p: CatalogProduct) =>
    p.active && (!p.branchStatus || p.branchStatus === "ACTIVE");
  // El texto de cada producto se arma una vez, no en cada tecla (SISTEMA-74).
  const matches = (p: CatalogProduct, q: string) =>
    textoDeBusqueda(p).includes(q.trim().toLocaleLowerCase("es-AR"));
  const openDetail = async (id: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setDetail(await obtenerDetalle(id));
      setOpen(true);
      setCloseReason("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo cargar el detalle.",
      );
    } finally {
      setBusy(false);
    }
  };
  /**
   * Lotes y vencimientos del archivo que leyó el asistente (DRO-46): se
   * precargan al recibir la compra, sea en el mismo paso o después.
   */
  /** La compra en curso la abrió el asistente (hasta recibirla). */
  const desdeElAsistente = useRef(false);
  const lotesDelAsistente = useRef<
    ReturnType<typeof lotesDeLaCompra> | undefined
  >(undefined);
  const reglasDe = (productId: string): ReglasDeLote =>
    productoPorId(products, productId) ?? {};
  const filasConLotes = (
    itemId: string,
    productId: string,
    pendiente: number,
  ): ReceiptDraft[] => {
    const lotes = lotesDelAsistente.current?.get(productId);
    if (!lotes?.length) return [lotRow(itemId)];
    const { sinLote, sinVencimiento } = reglasDe(productId);
    if (sinLote && sinVencimiento)
      return [{ ...lotRow(itemId), quantity: String(pendiente) }];
    let queda = pendiente;
    return lotes.map((l) => {
      const cantidad = Math.max(0, Math.min(l.quantity, queda));
      queda -= cantidad;
      return {
        ...lotRow(itemId),
        lotNumber: l.lotNumber,
        expiresAt: l.expiresAt,
        quantity: cantidad ? String(cantidad) : "",
      };
    });
  };
  const startReceive = async (purchase: Purchase) => {
    setBusy(true);
    try {
      const p = await obtenerDetalle(purchase.id);
      setDraft({
        ...fresh(),
        mode: "receive",
        step: "receive",
        purchase: p,
        supplierId: p.supplierId,
        // Sin permiso no se precarga: se enviaría una deuda que no ve y la API la rechaza.
        debt:
          p.hasRegisteredDebt || p.canRegisterDebt === false
            ? { enabled: false, dueOn: "" }
            : suggestedDebt(suppliers.find((s) => s.id === p.supplierId)),
        lots: p.items
          .filter((i) => purchasePending(i) > 0)
          .flatMap((i) => filasConLotes(i.id, i.productId, purchasePending(i))),
      });
      // Se usan una vez: la próxima compra no los arrastra.
      lotesDelAsistente.current = undefined;
      setDetail(undefined);
      setReviewed(false);
      setError("");
      setNotice("");
      setReceiptSearch("");
      setOpen(true);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo actualizar la compra.",
      );
    } finally {
      setBusy(false);
    }
  };
  const receive = async (purchase: Purchase) => {
    if (draft) {
      if (draft.purchase?.id === purchase.id && draft.step === "receive") {
        setNotice("");
        setDetail(undefined);
        setOpen(true);
        return;
      }
      if (draft.locked) {
        setOpen(true);
        return;
      }
      setNotice("");
      setPendingDraftAction({ kind: "receive", purchase });
      return;
    }
    await startReceive(purchase);
  };
  // El archivo que pasa al importador (una vez).
  const [archivoParaImportar, setArchivoParaImportar] = useState<File>();
  useEffect(() => {
    if (!facturaDelAsistente) return;
    // No pisa una recepción ni una compra con renglones a medio armar.
    if (draft?.step === "receive" || (draft?.lines.length ?? 0) > 0) {
      setError(
        "Hay una compra a medio armar: guardala o descartala y volvé a subir la factura al asistente.",
      );
      onFacturaDelAsistenteUsada?.();
      return;
    }
    setDetail(undefined);
    setDraft({
      ...(draft ?? fresh(modoInicial)),
      supplierId: facturaDelAsistente.supplierId ?? draft?.supplierId ?? "",
      // Una compra en TXT o CSV: los renglones que leyó el asistente.
      ...(facturaDelAsistente.renglones
        ? { lines: lineasDeLaCompra(facturaDelAsistente.renglones) }
        : {}),
    });
    desdeElAsistente.current = true;
    lotesDelAsistente.current = facturaDelAsistente.renglones
      ? lotesDeLaCompra(facturaDelAsistente.renglones)
      : undefined;
    setDiscard(false);
    setOpen(true);
    setError("");
    setNotice("");
    if (facturaDelAsistente.file)
      setArchivoParaImportar(facturaDelAsistente.file);
    onFacturaDelAsistenteUsada?.();
    // Sólo cuando llega una factura nueva.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facturaDelAsistente]);
  const abrirCompra = (siguiente: Draft) => {
    setDraft(siguiente);
    setDetail(undefined);
    setDiscard(false);
    setError("");
    setNotice("");
    setOpen(true);
  };
  const desdeBorrador = (b: BorradorCompra): Draft => ({
    ...fresh(),
    mode: b.content.mode,
    supplierId: b.content.supplierId,
    reference: b.content.reference,
    notes: b.content.notes,
    orderedAt: b.content.orderedAt,
    lines: b.content.lines,
    operationId: b.operationId,
    borradorId: b.id,
  });
  /** Sigue un borrador guardado (SISTEMA-137) sin pisar lo que esté en curso. */
  const continuarBorrador = (b: BorradorCompra) => {
    if (draft?.borradorId === b.id) {
      setDetail(undefined);
      setOpen(true);
      return;
    }
    if (draft?.locked) {
      setOpen(true);
      return;
    }
    if (draft && !borradorVacio(draft)) {
      setPendingDraftAction({ kind: "borrador", borrador: b });
      return;
    }
    abrirCompra(desdeBorrador(b));
  };
  const newPurchase = () => {
    if (draft?.step === "receive" && !draft.locked) {
      setPendingDraftAction({ kind: "new" });
      return;
    }
    setDetail(undefined);
    // Una compra en curso sin guardar (por ejemplo, después de recargar la
    // página) se retoma; si salió de un borrador guardado, se empieza otra.
    setDraft((d) =>
      d && (d.locked || !d.borradorId || d.step === "receive")
        ? d
        : fresh(modoInicial),
    );
    setDiscard(false);
    setOpen(true);
    setError("");
    setNotice("");
  };
  const add = (p: CatalogProduct) => {
    if (!draft || draft.locked) return;
    const existing = draft.lines.find((l) => l.productId === p.id);
    if (existing) {
      setNotice("El producto ya está agregado. Revisá su cantidad.");
      document.getElementById(`purchase-quantity-${p.id}`)?.focus();
    } else if (draft.lines.length >= 100)
      setError("Máximo 100 productos por compra.");
    else {
      patch({
        lines: [...draft.lines, { productId: p.id, quantity: "1", cost: "" }],
      });
      searchInput.current?.focus();
    }
    setSearch("");
  };
  const currentItems: Purchase["items"] =
    draft?.purchase?.items ??
    draft?.lines.map((l) => ({
      id: l.productId,
      productId: l.productId,
      orderedQuantity: Number(l.quantity),
      receivedQuantity: 0,
      unitCostMinor: String(Math.round(Number(l.cost) * 100)),
    })) ??
    [];
  const selectedQuantity =
    draft?.lots.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0) ?? 0;
  const receiptEstimateMinor =
    draft?.lots.reduce((sum, l) => {
      const quantity = Number(l.quantity),
        cost =
          currentItems.find((i) => i.id === l.itemId)?.unitCostMinor ?? "0";
      return (
        sum +
        (Number.isSafeInteger(quantity) && quantity > 0 && /^\d+$/.test(cost)
          ? BigInt(quantity) * BigInt(cost)
          : 0n)
      );
    }, 0n) ?? 0n;
  const receiptEstimate = `${receiptEstimateMinor / 100n},${String(receiptEstimateMinor % 100n).padStart(2, "0")}`;
  const pendingEstimateMinor = currentItems.reduce((sum, i) => {
    const quantity = purchasePending(i);
    const cost = i.unitCostMinor ?? "0";
    return (
      sum +
      (Number.isSafeInteger(quantity) && quantity > 0 && /^\d+$/.test(cost)
        ? BigInt(quantity) * BigInt(cost)
        : 0n)
    );
  }, 0n);
  const pendingEstimate = `${pendingEstimateMinor / 100n},${String(pendingEstimateMinor % 100n).padStart(2, "0")}`;
  // La deuda, separada por el plazo de cada producto (SISTEMA-204).
  const porPlazo = (recibido: boolean) => {
    const costo = (i: Purchase["items"][number]) =>
      /^\d+$/.test(i.unitCostMinor ?? "") ? BigInt(i.unitCostMinor!) : 0n;
    const entero = (n: number) =>
      Number.isSafeInteger(n) && n > 0 ? BigInt(n) : 0n;
    return repartirPorPlazo(
      draft?.debt,
      recibido ? receiptEstimate : pendingEstimate,
      currentItems.map((i) => ({
        productId: i.productId,
        minor:
          costo(i) *
          (recibido
            ? (draft?.lots ?? [])
                .filter((l) => l.itemId === i.id)
                .reduce((suma, l) => suma + entero(Number(l.quantity)), 0n)
            : entero(purchasePending(i))),
      })),
      suppliers.find(
        (s) => s.id === (draft?.purchase?.supplierId ?? draft?.supplierId),
      ),
      (id) => productoPorId(products, id),
    );
  };
  const totalPending = currentItems.reduce(
    (sum, i) => sum + purchasePending(i),
    0,
  );
  const totalCost =
    draft?.lines.reduce((sum, l) => sum + purchaseLineMinor(l), 0) ?? 0;
  const submit = async () => {
    if (!draft || pending.current) return;
    let request = draft.locked;
    try {
      if (!request) {
        if (draft.step === "receive" && !reviewed)
          throw new Error(
            "Revisá y confirmá las cantidades y lotes antes de registrar.",
          );
        if (draft.mode === "receive")
          request = {
            path: `/${draft.purchase!.id}/receipts/batch`,
            body: {
              operationId: draft.operationId,
              notes: draft.notes,
              debt: receiptDebtBody(
                draft.debt,
                receiptEstimate,
                porPlazo(true),
              ),
              items: prepareReceiptLines(draft.lots, currentItems, reglasDe),
            },
          };
        else {
          if (!draft.supplierId) throw new Error("Seleccioná un proveedor.");
          const body = {
            clientOperationId: draft.operationId,
            supplierId: draft.supplierId,
            reference: draft.reference,
            notes: draft.notes,
            orderedAt: draft.orderedAt || undefined,
            items: preparePurchaseLines(draft.lines),
          };
          if (draft.mode === "direct" && draft.step === "edit") {
            patch({
              step: "receive",
              debt: !canRegisterDebt
                ? { enabled: false, dueOn: "" }
                : (draft.debt ??
                  suggestedDebt(
                    suppliers.find((s) => s.id === draft.supplierId),
                    // El plazo cuenta desde la fecha de la factura (SISTEMA-163).
                    draft.orderedAt
                      ? new Date(`${draft.orderedAt}T12:00:00-03:00`)
                      : undefined,
                  )),
              lots: draft.lines.flatMap((l) => {
                const previous = draft.lots.filter(
                  (r) => r.itemId === l.productId,
                );
                return previous.length
                  ? previous
                  : filasConLotes(
                      l.productId,
                      l.productId,
                      Number(l.quantity) || 0,
                    );
              }),
            });
            return;
          }
          request =
            draft.mode === "direct"
              ? {
                  path: "/direct",
                  body: {
                    ...body,
                    debt: receiptDebtBody(
                      draft.debt,
                      receiptEstimate,
                      porPlazo(true),
                    ),
                    receipts: prepareReceiptLines(
                      draft.lots,
                      currentItems,
                      reglasDe,
                    ).map(({ itemId, ...line }) => ({
                      ...line,
                      productId: itemId,
                    })),
                  },
                }
              : { path: "", body };
        }
      }
      pending.current = true;
      setBusy(true);
      setError("");
      const locked = { ...draft, locked: request };
      // Persistir la misma solicitud antes de enviarla permite reintentar tras perder la respuesta.
      sessionStorage.setItem(storageKey, JSON.stringify(locked));
      setDraft(locked);
      // Sin conexión, la misma solicitud queda en la PC (firmada) y se manda
      // sola al volver; el stock sube enseguida en la PC (SISTEMA-69).
      const solicitud = request;
      // Un pedido con algo todavía en la PC se sigue en la PC: así llega en orden.
      // Un proveedor dado de alta sin conexión todavía no está en el servidor:
      // la compra espera detrás de él (SISTEMA-73).
      const proveedorId = draft.purchase?.supplierId ?? draft.supplierId;
      const bandejaActual = await ventasDeLaPc().catch(() => bandeja);
      let guardadaSinConexion =
        Boolean(draft.purchase?.porEnviar) ||
        Boolean(
          proveedorId &&
          proveedorSinEnviar(bandejaActual, organizationId, proveedorId),
        ) ||
        // Un producto creado (o cambiado) sin conexión todavía no llegó: la
        // compra espera detrás de él (SISTEMA-81).
        draft.lines.some(
          (line) =>
            line.productId &&
            productoConPendientes(
              bandejaActual,
              organizationId,
              line.productId,
            ),
        ) ||
        !conectividad().enLinea ||
        token === TOKEN_SIN_CONEXION;
      if (!guardadaSinConexion)
        try {
          await purchaseRequest(
            token,
            organizationId,
            branchId,
            solicitud.path,
            solicitud.body,
          );
        } catch (cause) {
          if (!(cause instanceof SinConexionError)) throw cause;
          guardadaSinConexion = true;
        }
      if (guardadaSinConexion)
        await guardarOperacionCompra(
          organizationId,
          branchId,
          solicitud.path,
          solicitud.body as Record<string, unknown>,
          ingresosDeCompra(solicitud, currentItems, (id) => {
            // Abrir cajas al recibir (SISTEMA-103): el vínculo del producto.
            const p = products.find((item) => item.id === id);
            return p?.splitTargetProductId && p.splitFactor
              ? {
                  targetProductId: p.splitTargetProductId,
                  factor: p.splitFactor,
                }
              : null;
          }),
        );
      setDraft(undefined);
      sessionStorage.removeItem(storageKey);
      setOpen(false);
      // El borrador ya es una compra: se quita de la lista. Si falla, el
      // servidor lo quita igual al listar (misma clave de operación).
      if (draft.borradorId) {
        const id = draft.borradorId;
        setBorradores((lista) => lista.filter((b) => b.id !== id));
        void descartarBorradorCompra(token, organizationId, branchId, id)
          .catch(() => {})
          .finally(() => cargarBorradores.current());
      }
      setNotice(
        guardadaSinConexion
          ? "Guardado sin conexión: se envía solo cuando vuelva internet, con la hora en que lo hiciste."
          : draft.step === "receive"
            ? draft.debt?.enabled
              ? "Recepción y deuda registradas. Podés consultar el importe en Cuentas por pagar."
              : "Recepción registrada sin generar deuda. Sólo se ingresaron las cantidades confirmadas."
            : "Pedido guardado sin modificar stock.",
      );
      // La compra que abrió el asistente: la charla sigue sus dos pasos.
      if (desdeElAsistente.current) {
        const recibida = draft.step === "receive";
        if (recibida) desdeElAsistente.current = false;
        avisarParteGuardada({
          que: "compras",
          desde: "pantalla",
          paso: recibida ? "recibida" : "guardada",
        });
      }
      // Sin conexión la lista sale de la copia guardada: si no hay, sigue la de pantalla.
      await load().catch(() => {});
      onChanged();
    } catch (e) {
      if (
        e instanceof PurchaseRequestError &&
        [400, 402, 403, 404].includes(e.status)
      )
        setDraft((current) =>
          current ? { ...current, locked: undefined } : current,
        );
      if (
        e instanceof PurchaseRequestError &&
        e.status === 409 &&
        draft.purchase
      ) {
        try {
          const latest = await purchaseRequest<PurchaseDetail>(
            token,
            organizationId,
            branchId,
            `/${draft.purchase.id}`,
          );
          if (
            !latest.receipts.some((r) => r.operationId === draft.operationId)
          ) {
            setDraft((current) =>
              current
                ? {
                    ...current,
                    purchase: latest,
                    locked: undefined,
                    ...(latest.hasRegisteredDebt ||
                    latest.canRegisterDebt === false
                      ? { debt: { enabled: false, dueOn: "" } }
                      : {}),
                  }
                : current,
            );
            setReviewed(false);
          }
        } catch {
          /* Ante resultado incierto se conserva la misma solicitud. */
        }
      }
      if (
        e instanceof PurchaseRequestError &&
        e.status === 409 &&
        !draft.purchase
      ) {
        try {
          const latest = await getPurchases(token, organizationId, branchId);
          if (!latest.some((p) => p.clientOperationId === draft.operationId)) {
            setDraft((current) =>
              current ? { ...current, locked: undefined } : current,
            );
            setReviewed(false);
          }
        } catch {
          /* No cambiar una solicitud cuyo resultado no se pudo verificar. */
        }
      }
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo guardar. Reintentá la misma solicitud.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  /**
   * "Guardar borrador y salir" (SISTEMA-137): la compra en armado va al servidor y
   * queda en Borradores. Una recepción, o una solicitud enviada sin respuesta,
   * se conserva como siempre en esta pestaña.
   */
  const guardarYSalir = async () => {
    if (!draft || busy) return;
    if (draft.locked || draft.step === "receive") {
      setDiscard(false);
      setOpen(false);
      return;
    }
    const id = draft.borradorId ?? crypto.randomUUID();
    setBusy(true);
    try {
      await guardarBorradorCompra(
        token,
        organizationId,
        branchId,
        id,
        draft.operationId,
        contenidoDelBorrador(draft),
      );
      setDraft(undefined);
      setDiscard(false);
      setOpen(false);
      setNotice(
        "Borrador guardado. Lo seguís desde Borradores, arriba de la lista; se borra solo a los 7 días sin tocarlo.",
      );
      cargarBorradores.current();
    } catch (e) {
      setDiscard(false);
      setError(
        e instanceof Error
          ? `No se pudo guardar el borrador: ${e.message}`
          : "No se pudo guardar el borrador. Revisá la conexión y probá de nuevo.",
      );
    } finally {
      setBusy(false);
    }
  };
  const [descartando, setDescartando] = useState<BorradorCompra>();
  const descartar = async (id: string) => {
    setBorradores((lista) => lista.filter((b) => b.id !== id));
    try {
      await descartarBorradorCompra(token, organizationId, branchId, id);
    } catch {
      setError("No se pudo descartar el borrador. Probá de nuevo.");
    }
    cargarBorradores.current();
  };
  const close = () => {
    if (busy) return;
    if (detail) {
      setOpen(false);
      setDetail(undefined);
      return;
    }
    // Sin nada cargado no hay borrador que guardar: se cierra sin preguntar.
    if (draft && borradorVacio(draft)) {
      setDraft(undefined);
      setOpen(false);
      return;
    }
    if (draft) {
      setDiscard(true);
      return;
    }
    setOpen(false);
    setDetail(undefined);
  };
  const receivingPage = open && draft?.step === "receive" && !detail;
  const leaveReception = () => {
    if (busy) return;
    setOpen(false);
    setError("");
    setNotice("");
  };
  const filtered = visibles.filter(
    (p) =>
      (!status || p.status === status) &&
      (!supplierFilter || p.supplierId === supplierFilter) &&
      (!from || (p.orderedAt ?? p.createdAt).slice(0, 10) >= from) &&
      (!to || (p.orderedAt ?? p.createdAt).slice(0, 10) <= to) &&
      textoDeCompra(p, products).includes(query.toLocaleLowerCase("es-AR")),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 10)),
    current = Math.min(page, pages);
  const receiveMetrics = [
    {
      label: "Productos del pedido",
      value: currentItems.length,
      icon: Package,
      tone: "purchase-metric-products",
    },
    {
      label: "Unidades pendientes",
      value: totalPending,
      icon: Clock3,
      tone: "purchase-metric-pending",
    },
    {
      label: "Esta entrega",
      value: selectedQuantity,
      icon: PackageCheck,
      tone: "purchase-metric-received",
    },
  ];
  const receiveSummary = receivingPage ? (
    <div
      aria-label="Resumen de la recepción"
      className="purchase-receive-metrics"
    >
      {receiveMetrics.map(({ label, value, icon: Icon, tone }) => (
        <div key={label} className={`purchase-receive-metric ${tone}`}>
          <span aria-hidden="true" className="catalog-summary-icon">
            <Icon size={25} strokeWidth={1.65} />
          </span>
          <span className="min-w-0">
            <strong className="block text-[26px] font-semibold leading-8 tracking-tight tabular-nums text-slate-800">
              {value.toLocaleString("es-AR")}
            </strong>
            <span className="block text-[13px] text-slate-500">{label}</span>
          </span>
        </div>
      ))}
    </div>
  ) : null;
  const editorFooter = draft ? (
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 shadow-[0_-8px_24px_rgb(15_23_42_/_0.04)] sm:px-6">
      <p className="text-sm font-medium text-slate-700">
        {draft.step === "receive"
          ? `Recibo ahora: ${selectedQuantity} un. · Queda pendiente: ${Math.max(0, totalPending - selectedQuantity)} un.`
          : `${draft.lines.length} productos · Importe estimado ${money(totalCost)}`}
      </p>
      <div className="flex flex-col items-end gap-2">
        {draft.step === "receive" && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(e) => setReviewed(e.target.checked)}
            />
            Revisé las cantidades reales, lotes y vencimientos de esta entrega.
          </label>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {receivingPage && !draft.locked && (
            <button type="button" className={botonTexto} onClick={close}>
              <X size={13} aria-hidden /> Descartar borrador
            </button>
          )}
          <Boton
            disabled={busy}
            onClick={receivingPage ? leaveReception : close}
            icono={receivingPage ? <ArrowLeft size={15} /> : <X size={15} />}
            // En el diálogo, Esc cierra (PurchaseDialog).
            tecla={receivingPage ? undefined : "Esc"}
          >
            {receivingPage ? "Volver a Compras" : "Cancelar"}
          </Boton>
          {draft.mode === "direct" &&
            draft.step === "receive" &&
            !draft.locked && (
              <Boton
                onClick={() => patch({ step: "edit" })}
                icono={<ArrowLeft size={15} />}
              >
                Volver a productos
              </Boton>
            )}
          <Boton
            variante="primario"
            disabled={
              busy || (!draft.locked && draft.step === "receive" && !reviewed)
            }
            onClick={() => void submit()}
            icono={
              draft.locked ? (
                <RotateCcw size={15} />
              ) : draft.step === "receive" ? (
                <PackageCheck size={15} />
              ) : draft.mode === "direct" ? (
                <ArrowRight size={15} />
              ) : (
                <Save size={15} />
              )
            }
          >
            {busy
              ? "Guardando…"
              : draft.locked
                ? "Reintentar misma solicitud"
                : draft.step === "receive"
                  ? "Confirmar recepción"
                  : draft.mode === "direct"
                    ? "Continuar a recepción"
                    : "Guardar pedido"}
          </Boton>
        </div>
      </div>
    </footer>
  ) : null;
  const actions = (
    <OperationHistory
      compact
      kind="Compras"
      token={token}
      organizationId={organizationId}
      branchId={branchId}
      products={products}
      branches={branches}
      onPurchase={(id) => void openDetail(id)}
    />
  );
  return (
    <>
      {pendingDraftAction && (
        <OperationConfirmDialog
          title="Descartar borrador"
          description={
            pendingDraftAction.kind === "new"
              ? "Hay una recepción sin confirmar. Si empezás una compra nueva, se perderán los datos de esa entrega que todavía no guardaste."
              : pendingDraftAction.kind === "borrador"
                ? "Hay una compra en curso sin guardar. Si seguís el borrador elegido, se perderán los datos que todavía no guardaste."
                : "Hay un borrador en curso. Si recibís otra compra, se perderán los datos que todavía no guardaste."
          }
          onClose={() => setPendingDraftAction(undefined)}
          onConfirm={async () => {
            setDraft(undefined);
            if (pendingDraftAction.kind === "receive") {
              await startReceive(pendingDraftAction.purchase);
            } else if (pendingDraftAction.kind === "borrador") {
              abrirCompra(desdeBorrador(pendingDraftAction.borrador));
            } else {
              setDraft(fresh(modoInicial));
              setDetail(undefined);
              setDiscard(false);
              setError("");
              setNotice("");
              setOpen(true);
            }
          }}
        />
      )}
      {!receivingPage &&
        (toolbarTarget ? (
          createPortal(actions, toolbarTarget)
        ) : (
          <div className="mb-3 flex justify-end gap-2">{actions}</div>
        ))}
      {cancelPurchase && (
        <OperationConfirmDialog
          title={
            cancelPurchase.status === "PARTIALLY_RECEIVED"
              ? "Cancelar pendiente"
              : "Cancelar compra"
          }
          description={`Compra ${cancelPurchase.reference || cancelPurchase.id.slice(0, 8).toUpperCase()}. Se cancelarán únicamente las unidades pendientes. Se conservarán el historial, lo recibido y las deudas registradas. No se podrá seguir recibiendo esta compra.`}
          requireReason
          onClose={() => setCancelPurchase(undefined)}
          onConfirm={async (reason) => {
            await purchaseRequest(
              token,
              organizationId,
              branchId,
              `/${cancelPurchase.id}/close-balance`,
              {
                reason,
                expected: cancelPurchase.items.map((i) => ({
                  itemId: i.id,
                  pending: purchasePending(i),
                })),
              },
            );
            setNotice(
              "Pendiente cancelado. Se conservó el historial de la compra.",
            );
            setPreguntaNota(cancelPurchase.id);
            await load();
            onChanged();
          }}
        />
      )}
      {preguntaNota ? (
        <PreguntaNotaCredito
          scope={{ token, organizationId, branchId }}
          purchaseId={preguntaNota}
          onClose={() => setPreguntaNota(undefined)}
          onEsperada={setNotice}
          onCargar={(invoiceId) => {
            setPreguntaNota(undefined);
            setDetail(undefined);
            onCreditNote?.(invoiceId);
          }}
        />
      ) : null}
      {descartando && (
        <OperationConfirmDialog
          title="Descartar borrador"
          description="Se borra el borrador con los productos cargados. No se puede deshacer."
          onClose={() => setDescartando(undefined)}
          onConfirm={async () => {
            const id = descartando.id;
            if (draft?.borradorId === id) setDraft(undefined);
            await descartar(id);
            setDescartando(undefined);
          }}
        />
      )}
      {!receivingPage && canBuy && (
        <BorradoresCompra
          borradores={borradores}
          ocupado={busy}
          onContinuar={continuarBorrador}
          onDescartar={setDescartando}
        />
      )}
      <ComprasPorEnviar
        organizationId={organizationId}
        branchId={branchId}
        proveedores={suppliers}
      />
      {!open && error && (
        <p
          role="alert"
          className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      )}
      {!open && notice && (
        <StatusToast message={notice} onClose={() => setNotice("")} />
      )}
      {!receivingPage && (
        <section className="purchases-table-panel flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div
            className="grid shrink-0 grid-cols-2 items-end gap-2 border-b border-slate-200 p-3 max-lg:*:first:col-span-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]"
            onChange={() => setPage(1)}
          >
            <label className="text-xs text-slate-500">
              Buscar
              <input
                className={field}
                placeholder="Producto, código, proveedor o referencia"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {/* Selectores y fechas del sistema (SISTEMA-110): no disparan
                el "change" nativo, así que cada uno vuelve a la página 1. */}
            <div className="text-xs text-slate-500">
              <p className="mb-1">Estado</p>
              <ProductFilterSelect
                compact
                label="Estado"
                icon={<CircleDot size={15} aria-hidden />}
                value={status}
                options={[
                  { value: "", label: "Todos" },
                  ...(
                    [
                      "ORDERED",
                      "PARTIALLY_RECEIVED",
                      "RECEIVED",
                      "CANCELLED",
                    ] as const
                  ).map((s) => ({
                    value: s,
                    label: purchaseStatus({ status: s }),
                  })),
                ]}
                onChange={(value) => {
                  setStatus(value);
                  setPage(1);
                }}
              />
            </div>
            <div className="text-xs text-slate-500">
              <p className="mb-1">Proveedor</p>
              <ProductFilterSelect
                compact
                label="Proveedor"
                icon={<Truck size={15} aria-hidden />}
                value={supplierFilter}
                options={[
                  { value: "", label: "Todos" },
                  ...suppliers.map((s) => ({ value: s.id, label: s.name })),
                ]}
                onChange={(value) => {
                  setSupplierFilter(value);
                  setPage(1);
                }}
              />
            </div>
            <div className="text-xs text-slate-500">
              <p className="mb-1">Desde</p>
              <SelectorFecha
                compact
                label="Desde"
                vacio="Cualquier fecha"
                value={from}
                max={to || undefined}
                onChange={(value) => {
                  setFrom(value);
                  setPage(1);
                }}
              />
            </div>
            <div className="text-xs text-slate-500">
              <p className="mb-1">Hasta</p>
              <SelectorFecha
                compact
                label="Hasta"
                vacio="Cualquier fecha"
                value={to}
                min={from || undefined}
                onChange={(value) => {
                  setTo(value);
                  setPage(1);
                }}
              />
            </div>
            {canBuy && (
              <Boton
                variante="primario"
                className="max-lg:col-span-2"
                onClick={newPurchase}
                icono={<Plus size={15} />}
              >
                Nueva compra
              </Boton>
            )}
          </div>
          {!from && !to && (
            <p className="shrink-0 px-4 pb-2 text-xs text-slate-500">
              Se muestran los pedidos abiertos y las compras de los últimos 90
              días. Para ver anteriores, elegí las fechas.
            </p>
          )}
          <div data-posicion="compras" className="min-h-0 flex-1 overflow-auto">
            <table className="w-full min-w-[920px] table-fixed text-left text-[15px]">
              <thead className="sticky top-0 z-10 bg-slate-50 text-[13px] text-slate-500">
                <tr>
                  {[
                    "Nº / Fecha",
                    "Proveedor",
                    "Productos",
                    "Recepción",
                    "Total estimado",
                    "Estado",
                    "Acciones",
                  ].map((h) => (
                    <th
                      className={`px-4 py-3.5 ${ANCHO_DE_COLUMNA[h] ?? ""}`}
                      key={h}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.slice((current - 1) * 10, current * 10).map((p) => (
                  <tr
                    className="border-t border-slate-100 transition-colors hover:bg-slate-50/60"
                    key={p.id}
                  >
                    <td className="px-4 py-4">
                      <span className="font-medium">
                        {p.reference || p.id.slice(0, 8).toUpperCase()}
                      </span>
                      <p className="text-[13px] text-slate-500">
                        {new Date(
                          p.orderedAt ?? p.createdAt,
                        ).toLocaleDateString("es-AR")}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      {p.supplierName ??
                        suppliers.find((s) => s.id === p.supplierId)?.name}
                      {/* Bajo 1536 px la columna Productos no entra: va acá. */}
                      <p className="text-[13px] text-slate-500 2xl:hidden">
                        {p.items.length}{" "}
                        {p.items.length === 1 ? "artículo" : "artículos"}
                      </p>
                    </td>
                    <td className="px-4 py-4 max-2xl:hidden">
                      {p.items.length}{" "}
                      {p.items.length === 1 ? "artículo" : "artículos"}
                    </td>
                    <td className="px-4 py-4">
                      <PurchaseReceptionProgress purchase={p} />
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      {purchaseTotalLabel(p.items, money)}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-start gap-2 text-[13px] leading-snug font-medium ${
                          p.closedAt || p.status === "CANCELLED"
                            ? "text-slate-500"
                            : p.status === "PARTIALLY_RECEIVED"
                              ? "text-amber-700"
                              : p.status === "RECEIVED"
                                ? "text-emerald-700"
                                : "text-slate-500"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current"
                        />
                        {purchaseStatus(p)}
                      </span>
                      {p.porEnviar && (
                        <span className="mt-1 block w-fit whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          Por enviar
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-4 text-center 2xl:px-4">
                      <PurchaseRowActions
                        purchase={p}
                        continuing={draft?.purchase?.id === p.id}
                        busy={busy}
                        onReceive={() => void receive(p)}
                        onDetail={() => void openDetail(p.id)}
                        onCancel={() => setCancelPurchase(p)}
                        mayReceive={canReceiveGoods}
                        mayCancel={canBuy && !p.porEnviar}
                      />
                    </td>
                  </tr>
                ))}
                {loading && !filtered.length ? (
                  <DataTableEsperando filas={6} columnas={7} />
                ) : !filtered.length ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      {leida ? (
                        "No hay compras para estos filtros."
                      ) : (
                        <SinRespuesta
                          onReintentar={() => {
                            setError("");
                            void latestLoad
                              .current()
                              .catch((e: unknown) =>
                                setError(
                                  e instanceof Error
                                    ? e.message
                                    : "No se pudo cargar Compras.",
                                ),
                              );
                          }}
                        />
                      )}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <Pagination
            integrated
            sinDatos={!leida}
            total={filtered.length}
            currentPage={current}
            totalPages={pages}
            noun="compras"
            label="Páginas de compras"
            onChange={setPage}
          />
        </section>
      )}
      {open && (
        <PurchaseSurface
          page={receivingPage}
          summary={receiveSummary}
          footer={detail ? null : editorFooter}
          altoFijo={Boolean(draft && !detail && draft.step === "edit")}
          onBack={leaveReception}
          subtitle={
            draft?.purchase
              ? `Compra ${draft.purchase.reference || draft.purchase.id.slice(0, 8).toUpperCase()} · ${draft.purchase.supplierName} · ${branchName}`
              : `Compra directa · ${branchName}`
          }
          title={
            detail
              ? `Compra ${detail.reference || detail.id.slice(0, 8).toUpperCase()}`
              : draft?.step === "receive"
                ? "Recibir mercadería"
                : "Nueva compra"
          }
          close={discard ? () => setDiscard(false) : close}
          headerActions={
            !detail &&
            draft?.step === "edit" &&
            !draft.locked && (
              <PurchaseExcelImport
                archivoInicial={archivoParaImportar}
                onArchivoInicialUsado={() => setArchivoParaImportar(undefined)}
                products={products}
                prepararCandidatos={
                  comprasEnLinea ? trabajo.reconocer : undefined
                }
                asegurarProductos={
                  comprasEnLinea ? trabajo.asegurar : undefined
                }
                buscarProductos={comprasEnLinea ? trabajo.buscar : undefined}
                existingLines={draft.lines}
                onCreateProduct={onCreateProduct}
                onCreateProducts={(rows, onProgress) =>
                  createProductsFromBase(
                    token,
                    organizationId,
                    rows,
                    onProgress,
                    branchId,
                    fueraDeFarmacia,
                  ).finally(onChanged)
                }
                packActions={packActions}
                reconocimiento={reconocimiento}
                disabled={busy || draft.lines.length >= 100}
                onError={(message) => {
                  setNotice("");
                  setError(message);
                }}
                onImport={(lines, { source, yaEnCompra }) => {
                  patch({ lines: [...draft.lines, ...lines] });
                  setError("");
                  setNotice(importNotice(lines.length, source, yaEnCompra));
                }}
              />
            )
          }
          confirmation={
            discard && (
              <PurchaseExitDialog
                locked={Boolean(draft?.locked)}
                onContinue={() => setDiscard(false)}
                onSave={() => void guardarYSalir()}
                onDiscard={() => {
                  const id = draft?.borradorId;
                  setDraft(undefined);
                  setOpen(false);
                  setDiscard(false);
                  if (id) void descartar(id);
                }}
              />
            )
          }
        >
          {error && (
            <p
              role="alert"
              className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
            >
              {error}
            </p>
          )}
          {notice && (
            <p
              role="status"
              className="mb-3 border-l-2 border-slate-300 pl-3 text-sm text-slate-600"
            >
              {notice}
            </p>
          )}
          {detail && (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <strong>{detail.supplierName}</strong>
                  <p className="text-sm text-slate-500">
                    {purchaseStatus(detail)} · {detail.notes}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {detail.canRegisterDebt !== false && (
                    <Boton
                      // Se va a otra pantalla con el detalle puesto: cerrarlo
                      // antes dejaba ver la lista un instante (SISTEMA-194).
                      onClick={() => onRegisterDebt(detail.id)}
                      icono={<FileText size={15} />}
                    >
                      Registrar deuda
                    </Boton>
                  )}
                  {canReceiveGoods &&
                    ["ORDERED", "PARTIALLY_RECEIVED"].includes(
                      detail.status,
                    ) && (
                      <Boton
                        variante="suave"
                        onClick={() => receive(detail)}
                        icono={<PackageCheck size={15} />}
                      >
                        Recibir mercadería
                      </Boton>
                    )}
                </div>
              </div>
              <div className="overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      {[
                        "Producto",
                        "Pedido",
                        "Recibido",
                        "Pendiente",
                        "No entregado",
                        "Costo unitario",
                      ].map((h) => (
                        <th className="p-2" key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.items.map((i) => (
                      <tr className="border-t border-slate-100" key={i.id}>
                        <td className="p-2">{productName(i.productId)}</td>
                        <td>{i.orderedQuantity}</td>
                        <td>{i.receivedQuantity}</td>
                        <td>{purchasePending(i)}</td>
                        <td>{i.cancelledQuantity ?? 0}</td>
                        <td>{purchaseCostLabel(i.unitCostMinor, money)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h3 className="mb-2 mt-5 font-semibold">Entregas recibidas</h3>
              {!detail.receipts.length && !detail.legacyMovements.length && (
                <p className="text-sm text-slate-500">
                  Todavía no hay recepciones.
                </p>
              )}
              {detail.receipts.map((r) => (
                <section
                  key={r.id}
                  className="mb-3 rounded-lg border p-3 text-sm"
                >
                  <p className="font-medium">
                    {new Date(r.createdAt).toLocaleString("es-AR", {
                      hourCycle: "h23",
                    })}{" "}
                    · {r.actorName}
                  </p>
                  {r.notes && <p>{r.notes}</p>}
                  {r.items.map((i) => (
                    <p
                      key={i.id}
                      className="mt-1 text-slate-600"
                      title={`Movimiento: ${i.movementId}`}
                    >
                      {i.productName} · {i.quantity} un. ·{" "}
                      {nombreDelLote(i.lotNumber)} ·{" "}
                      {i.expiresAt
                        ? i.expiresAt.slice(0, 10)
                        : "Sin vencimiento"}
                      {i.unitCostMinor !== undefined &&
                        ` · Costo ${money(Number(i.unitCostMinor))}`}
                    </p>
                  ))}
                </section>
              ))}
              {detail.legacyMovements.length > 0 && (
                <section className="rounded-lg bg-slate-50 p-3 text-sm">
                  <p className="font-medium">
                    Entradas históricas — sin nueva acreditación
                  </p>
                  {detail.legacyMovements.map((m) => (
                    <p key={m.id}>
                      {new Date(m.occurredAt).toLocaleString("es-AR", {
                        hourCycle: "h23",
                      })}{" "}
                      · {m.quantity} un. · {nombreDelLote(m.lotNumber)}
                    </p>
                  ))}
                </section>
              )}
              {detail.closedReason && (
                <p className="mt-4 text-sm">
                  Motivo de cierre de saldo: {detail.closedReason}
                </p>
              )}
              {!detail.porEnviar &&
                ["ORDERED", "PARTIALLY_RECEIVED"].includes(detail.status) && (
                  <details className="mt-5 border-t border-slate-200 pt-3">
                    <summary className="cursor-pointer text-sm text-amber-800">
                      Cerrar saldo pendiente sin modificar lo recibido
                    </summary>
                    <label className="mt-3 block text-sm">
                      Motivo
                      <input
                        maxLength={300}
                        className={field}
                        value={closeReason}
                        onChange={(e) => setCloseReason(e.target.value)}
                      />
                    </label>
                    <Boton
                      variante="peligro"
                      className="mt-3"
                      icono={<CircleSlash size={15} />}
                      disabled={busy || closeReason.trim().length < 3}
                      onClick={async () => {
                        if (pending.current) return;
                        pending.current = true;
                        setBusy(true);
                        try {
                          await purchaseRequest(
                            token,
                            organizationId,
                            branchId,
                            `/${detail.id}/close-balance`,
                            {
                              reason: closeReason,
                              expected: detail.items.map((i) => ({
                                itemId: i.id,
                                pending: purchasePending(i),
                              })),
                            },
                          );
                          setDetail(
                            await purchaseRequest<PurchaseDetail>(
                              token,
                              organizationId,
                              branchId,
                              `/${detail.id}`,
                            ),
                          );
                          setPreguntaNota(detail.id);
                          await load();
                          onChanged();
                        } catch (e) {
                          setError(
                            e instanceof Error
                              ? e.message
                              : "No se pudo cerrar el saldo.",
                          );
                        } finally {
                          pending.current = false;
                          setBusy(false);
                        }
                      }}
                    >
                      Confirmar cierre del saldo
                    </Boton>
                  </details>
                )}
            </>
          )}
          {draft && !detail && (
            <>
              {draft.locked && (
                <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm">
                  Solicitud enviada. Si hubo una interrupción, reintentá sin
                  modificar los datos: no se duplicará la operación.
                </p>
              )}
              <fieldset
                disabled={busy || Boolean(draft.locked)}
                className={
                  draft.step === "edit"
                    ? "flex min-h-0 flex-1 flex-col"
                    : undefined
                }
              >
                {draft.step === "edit" ? (
                  <>
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                      {/* Todas las etiquetas con la misma altura (h-5) y el campo
                          a mt-1, con o sin ayuda: la fila queda derecha. */}
                      <label className="text-sm">
                        <span className="flex h-5 items-center">Proveedor</span>
                        <SearchableSaleSelect
                          label="Proveedor"
                          floatingOptions
                          value={draft.supplierId}
                          options={suppliers
                            .filter((s) => s.active)
                            .map((s) => ({ value: s.id, label: s.name }))}
                          onChange={(supplierId) =>
                            patch({ supplierId, debt: undefined })
                          }
                        />
                      </label>
                      <div className="text-sm">
                        <div className="flex h-5 items-center gap-1.5">
                          <span>Mercadería</span>
                        </div>
                        <div className="mt-1">
                          <ProductFilterSelect
                            compact
                            label="Mercadería"
                            icon={null}
                            disabled={busy || Boolean(draft.locked)}
                            value={draft.mode}
                            options={[
                              ...(canReceiveGoods
                                ? [{ value: "direct", label: "Ya llegó" }]
                                : []),
                              { value: "order", label: "Todavía no llegó" },
                            ]}
                            onChange={(value) =>
                              patch({ mode: value as "order" | "direct" })
                            }
                          />
                        </div>
                      </div>
                      <div className="text-sm">
                        <div className="flex h-5 items-center gap-1.5">
                          <label htmlFor="purchase-reference">
                            Factura / remito / referencia
                          </label>
                          <PurchaseHelp label="Ayuda sobre factura, remito o referencia">
                            Dato opcional para identificar el comprobante del
                            proveedor, por ejemplo: Factura 0003-001245 o Remito
                            582.
                            <br />
                            <br />
                            Sirve para buscar la compra y relacionarla con el
                            comprobante. No genera una factura ni registra un
                            pago.
                          </PurchaseHelp>
                        </div>
                        <input
                          id="purchase-reference"
                          maxLength={120}
                          className={`${field} mt-1`}
                          value={draft.reference}
                          onChange={(e) => patch({ reference: e.target.value })}
                        />
                      </div>
                      <div className="text-sm">
                        <div className="flex h-5 items-center gap-1.5">
                          <span>
                            {draft.mode === "order"
                              ? "Fecha del pedido"
                              : "Fecha de la factura o remito"}
                          </span>
                          <PurchaseHelp label="Ayuda sobre la fecha">
                            {draft.mode === "order"
                              ? "El día en que lo encargaste. Vacía, hoy."
                              : "La que dice el comprobante del proveedor: desde ese día cuenta el plazo de la cuenta corriente. Vacía, hoy. El día en que llegó lo anota el sistema solo."}
                          </PurchaseHelp>
                        </div>
                        <div className="mt-1">
                          <SelectorFecha
                            compact
                            label={
                              draft.mode === "order"
                                ? "Fecha del pedido"
                                : "Fecha de la factura o remito"
                            }
                            vacio="Hoy"
                            max={hoyEnArgentina()}
                            disabled={busy || Boolean(draft.locked)}
                            value={draft.orderedAt}
                            onChange={(orderedAt) => patch({ orderedAt })}
                          />
                        </div>
                      </div>
                    </div>
                    <div
                      className="relative my-4"
                      onBlur={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget))
                          setSearch("");
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Escape" && search) {
                          event.preventDefault();
                          event.stopPropagation();
                          setSearch("");
                          searchInput.current?.focus();
                        }
                      }}
                    >
                      <label className="relative block text-sm">
                        <Search
                          size={16}
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-teal-600"
                        />
                        <input
                          ref={searchInput}
                          aria-label="Buscar o escanear un producto"
                          placeholder="Buscar o escanear un producto"
                          className={`${field} pl-10`}
                          value={search}
                          onChange={(e) => {
                            setSearch(e.target.value);
                            renglones.seguir(buscarEnServidor(e.target.value));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const porCodigo = productoPorCodigo(
                                products,
                                search,
                              );
                              // Un código que no está a mano se busca en el
                              // servidor (SISTEMA-177).
                              if (
                                !porCodigo &&
                                comprasEnLinea &&
                                /^\d{6,14}$/.test(search.trim())
                              ) {
                                void trabajo
                                  .porCodigo(search.trim())
                                  .then((encontrado) =>
                                    encontrado && availableProduct(encontrado)
                                      ? add(encontrado)
                                      : setError(
                                          "No se encontró un producto con ese código.",
                                        ),
                                  )
                                  .catch(() =>
                                    setError(
                                      "No se pudo buscar el código. Reintentá.",
                                    ),
                                  );
                                return;
                              }
                              const exact =
                                porCodigo && availableProduct(porCodigo)
                                  ? porCodigo
                                  : undefined;
                              const found = products.filter(
                                (p) =>
                                  availableProduct(p) && matches(p, search),
                              );
                              if (exact) add(exact);
                              else if (search && found.length === 1)
                                add(found[0]!);
                              else
                                setError(
                                  "Elegí el producto de la lista de resultados.",
                                );
                            }
                          }}
                        />
                      </label>
                      {search && (
                        <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-teal-100 bg-white shadow-lg shadow-slate-200/60">
                          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3 py-2 text-[11px] text-slate-500">
                            <span className="font-medium">
                              Productos encontrados
                            </span>
                            <span>Seleccioná para agregar</span>
                          </div>
                          <div className="max-h-52 space-y-1 overflow-y-auto p-1.5">
                            {products
                              .filter(
                                (p) =>
                                  availableProduct(p) && matches(p, search),
                              )
                              .slice(0, 30)
                              .map((p) => {
                                const included = draft.lines.some(
                                  (line) => line.productId === p.id,
                                );
                                const code =
                                  p.barcodes.find((barcode) => barcode.primary)
                                    ?.code ?? p.barcodes[0]?.code;
                                return (
                                  <button
                                    type="button"
                                    key={p.id}
                                    className="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-teal-50 focus-visible:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-500"
                                    onClick={() => add(p)}
                                  >
                                    <ProductThumbnail
                                      token={token}
                                      organizationId={organizationId}
                                      productId={p.id}
                                      name={p.name}
                                      version={p.image?.updatedAt}
                                      preview={false}
                                    />
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate text-sm font-medium text-slate-800">
                                        {p.name}
                                      </span>
                                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                                        {[
                                          p.laboratory?.name,
                                          p.presentation,
                                          code,
                                        ]
                                          .filter(Boolean)
                                          .join(" · ") ||
                                          "Sin datos adicionales"}
                                      </span>
                                    </span>
                                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-teal-100 bg-white px-2.5 py-1.5 text-xs font-medium text-teal-700 group-hover:border-teal-300">
                                      {!included && <Plus size={14} />}
                                      {included ? "En la compra" : "Agregar"}
                                    </span>
                                  </button>
                                );
                              })}
                            {!products.some(
                              (p) => availableProduct(p) && matches(p, search),
                            ) && (
                              <p className="px-3 py-5 text-center text-sm text-slate-500">
                                <SinCoincidencias
                                  estado={renglones.estado}
                                  texto="No encontramos productos con ese nombre o código."
                                />
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    {/* Ocupa el alto que deja el diálogo (SISTEMA-159). */}
                    <div className="flex min-h-48 flex-1 flex-col overflow-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-sm">
                        <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_rgb(226_232_240)]">
                          <tr>
                            {[
                              "Producto",
                              "Cantidad",
                              "Costo unitario",
                              "Subtotal",
                              "",
                            ].map((h, i) => (
                              <th key={i} className="p-2">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {draft.lines.map((l, index) => (
                            <tr
                              className="border-t border-slate-100"
                              key={l.productId}
                            >
                              <td className="p-2">
                                {productName(l.productId)}
                              </td>
                              <td className="w-28 p-2">
                                <input
                                  id={`purchase-quantity-${l.productId}`}
                                  aria-label={`Cantidad de ${productName(l.productId)}`}
                                  className={field}
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={l.quantity}
                                  onChange={(e) =>
                                    patch({
                                      lines: draft.lines.map((r, i) =>
                                        i === index
                                          ? { ...r, quantity: e.target.value }
                                          : r,
                                      ),
                                    })
                                  }
                                />
                              </td>
                              <td className="w-40 p-2">
                                <div className="relative">
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500"
                                  >
                                    $
                                  </span>
                                  <input
                                    aria-label={`Costo de ${productName(l.productId)}`}
                                    className={`${field} pl-7 text-right tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={l.cost}
                                    onChange={(e) =>
                                      patch({
                                        lines: draft.lines.map((r, i) =>
                                          i === index
                                            ? { ...r, cost: e.target.value }
                                            : r,
                                        ),
                                      })
                                    }
                                  />
                                </div>
                              </td>
                              <td className="p-2 whitespace-nowrap">
                                {money(purchaseLineMinor(l))}
                              </td>
                              <td>
                                <button
                                  aria-label={`Quitar ${productName(l.productId)}`}
                                  className="p-2 text-rose-600"
                                  onClick={() =>
                                    patch({
                                      lines: draft.lines.filter(
                                        (_, i) => i !== index,
                                      ),
                                    })
                                  }
                                >
                                  <X size={16} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {!draft.lines.length && (
                        <p className="my-auto p-8 text-center text-sm text-slate-500">
                          Agregá los productos de esta compra.
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <label className="relative mb-4 block">
                      <Search
                        size={17}
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-teal-700"
                      />
                      <input
                        className={`${field} pl-10`}
                        aria-label="Buscar artículo de la recepción"
                        placeholder="Buscar o escanear dentro de esta compra"
                        value={receiptSearch}
                        onChange={(e) => setReceiptSearch(e.target.value)}
                      />
                    </label>
                    <PurchaseReceiptTable
                      token={token}
                      organizationId={organizationId}
                      branchId={branchId}
                      items={currentItems}
                      products={products}
                      lots={draft.lots}
                      search={receiptSearch}
                      onLotsChange={(lots) => patch({ lots })}
                      initialExistingLots={stockLots}
                      onAddLot={(itemId) =>
                        patch({ lots: [...draft.lots, lotRow(itemId)] })
                      }
                    />
                  </>
                )}
                {draft.step === "receive" &&
                  canRegisterDebt &&
                  draft.purchase?.canRegisterDebt !== false && (
                    <ReceiptDebtFields
                      registered={draft.purchase?.hasRegisteredDebt}
                      value={draft.debt ?? { enabled: false, dueOn: "" }}
                      estimated={receiptEstimate}
                      pendingEstimate={
                        selectedQuantity === 0 ? pendingEstimate : undefined
                      }
                      reparto={porPlazo(selectedQuantity > 0)}
                      onChange={(debt) => patch({ debt })}
                    />
                  )}
                <label className="mt-4 block text-sm">
                  Observaciones
                  <input
                    maxLength={1000}
                    className={field}
                    value={draft.notes}
                    onChange={(e) => patch({ notes: e.target.value })}
                  />
                </label>
              </fieldset>
            </>
          )}
        </PurchaseSurface>
      )}
    </>
  );
}

export function PurchaseSurface({
  page,
  summary,
  footer,
  onBack,
  subtitle,
  title,
  close,
  children,
  confirmation,
  headerActions,
  altoFijo = false,
}: {
  /** Diálogo del tamaño de la revisión de la factura (SISTEMA-159). */
  altoFijo?: boolean;
  page: boolean;
  summary?: ReactNode;
  footer?: ReactNode;
  onBack: () => void;
  subtitle: string;
  title: string;
  close: () => void;
  children: ReactNode;
  confirmation?: ReactNode;
  headerActions?: ReactNode;
}) {
  if (!page)
    return (
      <PurchaseDialog
        title={title}
        close={close}
        confirmation={confirmation}
        headerActions={headerActions}
        altoFijo={altoFijo}
        footer={footer}
      >
        {children}
      </PurchaseDialog>
    );
  return (
    <>
      <div className="purchases-receive-layout flex min-h-[calc(100dvh-140px)] flex-col gap-3 lg:min-h-0">
        {summary}
        <section
          aria-label={title}
          className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
                <PackageCheck size={20} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900">
                  {title}
                </h2>
                <p className="truncate text-xs text-slate-500">{subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Volver a Compras
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            {children}
          </div>
          {footer}
        </section>
      </div>
      {confirmation && (
        <PurchaseDialog title={title} close={close} confirmation={confirmation}>
          {null}
        </PurchaseDialog>
      )}
    </>
  );
}

function PurchaseDialog({
  title,
  close,
  children,
  confirmation,
  headerActions,
  altoFijo = false,
  footer,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  confirmation?: ReactNode;
  headerActions?: ReactNode;
  altoFijo?: boolean;
  footer?: ReactNode;
}) {
  // Con alto fijo (SISTEMA-159) mide lo mismo que la revisión de la factura
  // (purchase-excel-import.tsx): al importar, la revisión lo tapa entero y este
  // se esconde, así parece la misma ventana. El pie queda siempre a la vista.
  const fijo = altoFijo && !confirmation;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    const d = ref.current;
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={confirmation ? "Confirmar salida de la compra" : title}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
      onCancel={(e) => {
        // El selector de archivos cancelado también llega acá: no cierra la compra.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        close();
      }}
      className={`m-auto ${confirmation ? "w-[min(440px,calc(100vw-2rem))]" : "w-[min(1680px,calc(100vw-2rem))]"} max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white shadow-xl backdrop:bg-velo/35 ${fijo ? "h-[min(780px,92dvh)] max-h-[92dvh] flex-col overflow-hidden p-0 open:flex has-[dialog[data-revision-compra][open]]:invisible" : "max-h-[90dvh] overflow-auto p-5"}`}
    >
      {confirmation}
      <div
        hidden={Boolean(confirmation)}
        className={fijo ? "flex min-h-0 flex-1 flex-col" : undefined}
      >
        <header
          className={`flex items-center justify-between ${fijo ? "shrink-0 px-5 pt-5 pb-4" : "mb-4"}`}
        >
          <h2 className="flex items-center gap-2 font-semibold">
            <ShoppingBag size={20} className="text-teal-700" />
            {title}
          </h2>
          <div className="flex items-center gap-2">
            {headerActions}
            <button
              aria-label="Cerrar compra"
              className="p-2 text-slate-500"
              onClick={close}
            >
              <X size={18} />
            </button>
          </div>
        </header>
        {fijo ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-5">
            {children}
          </div>
        ) : (
          children
        )}
        {footer}
      </div>
    </dialog>
  );
}
