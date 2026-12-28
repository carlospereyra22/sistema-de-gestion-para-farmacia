import { Boton } from "./boton";
import {
  BotonDeAccion,
  CampoDePesos,
  PresentacionDeLaCaja,
  SugerenciaDeLaBase,
} from "./sugerencia-de-la-base";
import type { BorradorDeRenglon } from "./lib/renglon-a-producto";
import { productoPorId } from "./lib/indice-productos";
import { PurchasePackPicker } from "./purchase-pack-picker";
import { ProductFilterSelect } from "./product-filter-select";
import type { MedicineReference } from "./lib/api";
import {
  applyPacks,
  invoicePackFactor,
  packSearchText,
  type PurchasePack,
} from "./lib/purchase-pack";
import {
  armadoEscrito,
  esCodigoDeBarras,
  etiquetaDelCodigo,
  mencionaBlisteres,
  pendingProductRows,
  pesosDeCentavos,
  precioDelBlister,
  productRowGroups,
  recargoDelBlister,
  type BulkProductResult,
  type BulkProductRow,
} from "./lib/purchase-bulk-products";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Boxes,
  Check,
  CircleCheck,
  Clock3,
  FileSpreadsheet,
  FileUp,
  Layers,
  Link2,
  ListPlus,
  LoaderCircle,
  PackagePlus,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  claveDelRenglon,
  hayRenglonesNuevos,
  renglonesParaReconocer,
  repartirEnLaBase,
  textoReconocido,
  type EnLaBase,
  type Reconocido,
  type Reconocimiento,
  esFotoDeFactura,
} from "./lib/reconocer-factura";
import { importeACentavos } from "./lib/costo-producto";
import { useTextosDelRubro } from "./lib/empresas";
import {
  useBuscarAlEscribir,
  useEstadoDeBusqueda,
} from "./lib/buscar-al-escribir";
import { porTildar } from "./lib/renglones-reconocidos";
import { SinCoincidencias } from "./sin-coincidencias";
import type { CatalogProduct } from "./lib/api";
import type { PurchaseDraftLine } from "./lib/purchases";
import { invoiceMapping, invoiceSheet } from "./lib/purchase-invoice-pdf";
import {
  detectExcelHeader,
  excelCellText,
  normalizePurchaseText,
  previewPurchaseExcel,
  purchaseExcelLines,
  sameCodeRowNumbers,
  type ExcelColumn,
  type ExcelMapping,
  type ExcelSheet,
  type ImportRow,
} from "./lib/purchase-excel";

const maxExcelBytes = 5 * 1024 * 1024;
const maxPdfBytes = 15 * 1024 * 1024;
const columnLabels: Record<ExcelColumn, string> = {
  code: "Código de barras",
  name: "Producto",
  quantity: "Cantidad",
  cost: "Costo unitario",
};
const fieldClass =
  "h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm";

/** "foto": la foto de una factura, leída con IA en el servidor (SISTEMA-137). */
export type ImportSource = "excel" | "pdf" | "foto";
type Loaded = {
  source: ImportSource;
  fileName: string;
  sheets: ExcelSheet[];
  sheetIndex: number;
  headerRow: number;
  mapping: ExcelMapping;
};

/** El costo del renglón en pesos ("10830.00" → "$ 10.830,00"), o "—". */
const costoEnPesos = (costo: string | undefined) => {
  const centavos = costo ? importeACentavos(costo) : null;
  return centavos !== null && centavos >= 0n
    ? pesosDeCentavos(Number(centavos))
    : "—";
};

const columnLetter = (index: number) => {
  let label = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    label = String.fromCharCode(65 + ((n - 1) % 26)) + label;
  return label;
};

const usableSheet = (sheets: ExcelSheet[]) => {
  const index = sheets.findIndex(({ data }) => {
    const { mapping } = detectExcelHeader(data);
    return (
      mapping.quantity !== null &&
      (mapping.code !== null || mapping.name !== null)
    );
  });
  return Math.max(0, index);
};

type PackActions = {
  load: (codes: string[]) => Promise<PurchasePack[]>;
  save: (pack: PurchasePack) => Promise<void>;
  search: (query: string) => Promise<MedicineReference[]>;
};

type CreateProducts = (
  rows: BulkProductRow[],
  onProgress: (done: number) => void,
) => Promise<BulkProductResult>;

/**
 * Mientras la IA lee la foto de la factura (SISTEMA-159): del mismo tamaño que
 * la revisión, así la revisión aparece en el mismo lugar al terminar. Animación
 * suave, sin contador de segundos (pedido del usuario); la foto siempre se lee con conexión.
 */
function LeyendoFotoConIa({ nombre }: { nombre: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = ref.current;
    dialogo?.showModal();
    return () => dialogo?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Leyendo la foto de la factura"
      aria-busy="true"
      data-revision-compra=""
      // No se cierra con Esc: la lectura sigue en el servidor.
      onCancel={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      className="visible m-auto outline-none flex h-[min(780px,92dvh)] max-h-[92dvh] w-[min(1680px,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] flex-col rounded-2xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-velo/35"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-5 py-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535">
          <Sparkles size={22} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-slate-900">
            Leyendo la factura con IA
          </h2>
          <p className="truncate text-sm text-slate-500">
            <span className="font-medium text-slate-600">{nombre}</span>
            {" · "}Cuando termine vas a ver los renglones para revisarlos.
          </p>
        </div>
      </header>
      <div className="grid min-h-0 flex-1 place-items-center px-5 py-8">
        <div className="grid w-full max-w-xl justify-items-center gap-5 text-center">
          <span className="relative grid size-20 place-items-center">
            <span className="absolute inset-0 rounded-full bg-marca-970 motion-safe:animate-ping motion-safe:[animation-duration:2s]" />
            <span className="relative grid size-20 place-items-center rounded-full bg-marca-970 text-marca-535">
              <LoaderCircle
                size={36}
                aria-hidden="true"
                className="motion-safe:animate-spin motion-safe:[animation-duration:1.6s]"
              />
            </span>
          </span>
          <div role="status" aria-live="polite">
            <p className="text-lg font-semibold text-slate-900">
              La IA está leyendo los renglones de la foto…
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Puede tardar hasta un minuto. No cierres esta ventana.
            </p>
          </div>
          <div aria-hidden="true" className="grid w-full gap-2.5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-11 rounded-xl bg-slate-100 motion-safe:animate-pulse"
                style={{ animationDelay: `${i * 200}ms` }}
              />
            ))}
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function PurchaseExcelImport({
  products,
  existingLines,
  disabled,
  onImport,
  onError,
  onCreateProduct,
  onCreateProducts,
  packActions,
  archivoInicial,
  onArchivoInicialUsado,
  reconocimiento,
  prepararCandidatos,
  asegurarProductos,
  buscarProductos,
}: {
  /**
   * Reconocer en el servidor lo que no se vinculó solo y aprender lo que se
   * vincula a mano (SISTEMA-137).
   */
  reconocimiento?: Reconocimiento;
  /**
   * Un archivo que llega de afuera (la factura que se subió al asistente,
   * DRO-46): se lee como si se hubiera elegido con el botón.
   */
  archivoInicial?: File;
  onArchivoInicialUsado?: () => void;
  products: CatalogProduct[];
  existingLines: PurchaseDraftLine[];
  disabled?: boolean;
  /**
   * `yaEnCompra`: productos del archivo que ya estaban en la compra; no se
   * agregan de nuevo (se revisa su cantidad a mano).
   */
  onImport: (
    lines: PurchaseDraftLine[],
    detalle: { source: ImportSource; yaEnCompra: number },
  ) => void;
  onError: (message: string) => void;
  onCreateProduct?: (draft: BorradorDeRenglon) => Promise<string | undefined>;
  onCreateProducts?: CreateProducts;
  packActions?: PackActions;
  /**
   * Con conexión (SISTEMA-177): pide al servidor los productos que pueden
   * coincidir con los códigos y nombres de la factura, así el reconocimiento
   * de siempre corre sin el catálogo entero en la PC.
   */
  prepararCandidatos?: (codigos: string[], nombres: string[]) => Promise<void>;
  /** Pide los productos que reconocieron el servidor o la IA, para mostrarlos. */
  asegurarProductos?: (ids: string[]) => Promise<void>;
  /**
   * Con conexión: busca en todo el catálogo lo que se escribe para vincular un
   * renglón a mano. `products` sólo tiene lo que la pantalla ya usó: sin esto
   * decía «Sin resultados» de productos que existen (SISTEMA-194).
   */
  buscarProductos?: (texto: string) => Promise<unknown>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState("");
  // La foto que está leyendo la IA (SISTEMA-159): tarda, se muestra en grande.
  const [leyendoFoto, setLeyendoFoto] = useState<string>();
  const [loaded, setLoaded] = useState<Loaded>();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [assigned, setAssigned] = useState<Record<number, string>>({});
  const [packs, setPacks] = useState<PurchasePack[]>([]);
  const [reconocidos, setReconocidos] = useState<Record<number, Reconocido>>(
    {},
  );
  // Lo que reconoció el servidor (también con IA) o se eligió a mano tiene que
  // estar a mano para mostrarlo (SISTEMA-177).
  useEffect(() => {
    if (!asegurarProductos) return;
    const ids = [
      ...Object.values(reconocidos).map((r) => r.productId),
      ...Object.values(assigned),
    ].filter((id): id is string => Boolean(id));
    if (ids.length) void asegurarProductos(ids).catch(() => undefined);
  }, [asegurarProductos, reconocidos, assigned]);
  const [buscandoConIa, setBuscandoConIa] = useState(false);
  // Lo que no está en el catálogo, buscado en la base de medicamentos (SISTEMA-157).
  const [enLaBase, setEnLaBase] = useState<Record<number, EnLaBase>>({});
  const [buscandoEnLaBase, setBuscandoEnLaBase] = useState(false);
  const sheet = loaded?.sheets[loaded.sheetIndex];
  // Con conexión, antes de reconocer se piden los candidatos de esta hoja.
  const candidatos = useMemo(() => {
    if (!prepararCandidatos || !loaded || !sheet) return undefined;
    const crudos = previewPurchaseExcel(
      sheet.data,
      loaded.headerRow,
      loaded.mapping,
      [],
    );
    const codigos = [...new Set(crudos.map((r) => r.code).filter(Boolean))];
    const nombres = [
      ...new Set(
        crudos
          .map((r) => r.name.split(" - ")[0]!.trim())
          .filter((nombre) => nombre.length >= 3),
      ),
    ];
    return { codigos, nombres, clave: JSON.stringify([codigos, nombres]) };
  }, [prepararCandidatos, loaded, sheet]);
  const candidatosPedidos = useRef("");
  const [preparados, setPreparados] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!prepararCandidatos || !candidatos) return;
    const { codigos, nombres, clave } = candidatos;
    if (clave === candidatosPedidos.current) return;
    candidatosPedidos.current = clave;
    void prepararCandidatos(codigos, nombres)
      .catch(() => undefined)
      .finally(() => setPreparados((antes) => new Set([...antes, clave])));
  }, [prepararCandidatos, candidatos]);
  const conCandidatos = !candidatos || preparados.has(candidatos.clave);
  const rows = useMemo(
    () =>
      loaded && sheet
        ? applyPacks(
            previewPurchaseExcel(
              sheet.data,
              loaded.headerRow,
              loaded.mapping,
              products,
            ),
            packs,
            products,
          )
        : [],
    [loaded, sheet, products, packs],
  );
  // Los reconocidos se tildan solos, también los que se reconocen después de
  // abrir el archivo, cuando llegan los productos (SISTEMA-194).
  const yaTildados = useRef(new Set<number>());
  useLayoutEffect(() => {
    const nuevos = porTildar(rows, yaTildados.current);
    if (!nuevos.length) return;
    for (const numero of nuevos) yaTildados.current.add(numero);
    setSelected((actual) => new Set([...actual, ...nuevos]));
  }, [rows]);
  // Lo que el navegador no vinculó, al servidor (SISTEMA-137), una vez por
  // lectura y con los candidatos ya acá. La respuesta vale mientras no se lea
  // otra cosa: los productos que llegan mientras tanto cambian `rows`, y antes
  // eso la descartaba sin volver a pedirla. Se perdían las sugerencias de la
  // base y de la IA, y «Buscando…» no se iba más (SISTEMA-194).
  const preguntados = useRef<ReadonlySet<string>>(new Set());
  const turno = useRef(0);
  const [contestado, setContestado] = useState<Loaded>();
  useEffect(() => {
    if (!reconocimiento || !loaded || !conCandidatos) return;
    const renglones = renglonesParaReconocer(rows);
    if (!renglones.length) return setContestado(loaded);
    if (!hayRenglonesNuevos(renglones, preguntados.current)) return;
    preguntados.current = new Set(renglones.map(claveDelRenglon));
    const mio = ++turno.current;
    const vigente = () => turno.current === mio;
    // Con su nombre ya a mano: si no, se veía «Producto» un instante.
    const conProductos = (lista: readonly Reconocido[]) => {
      const ids = lista.map((r) => r.productId).filter((id) => id !== null);
      return ids.length && asegurarProductos
        ? asegurarProductos(ids).catch(() => undefined)
        : Promise.resolve();
    };
    const buscarLoQueFalta = (faltan: typeof renglones) => {
      // Lo que no está en el catálogo, en la base de medicamentos, con su PVP
      // (SISTEMA-157).
      if (reconocimiento.enLaBase) {
        setBuscandoEnLaBase(true);
        void reconocimiento
          .enLaBase(faltan)
          .then(async (sugeridos) => {
            // Lo que ya está en el catálogo se vincula, no se crea (SISTEMA-158).
            const { yaCargados, paraCrear } = repartirEnLaBase(sugeridos);
            await conProductos(yaCargados);
            if (!vigente()) return;
            setReconocidos((actual) => ({
              ...Object.fromEntries(yaCargados.map((r) => [r.rowNumber, r])),
              ...actual,
            }));
            setEnLaBase(
              Object.fromEntries(paraCrear.map((r) => [r.rowNumber, r])),
            );
          })
          .catch(() => undefined)
          .finally(() => {
            if (vigente()) setBuscandoEnLaBase(false);
          });
      }
      // A la vez, con IA (SISTEMA-137): llega después y sólo propone.
      if (reconocimiento.reconocerConIa) {
        setBuscandoConIa(true);
        void reconocimiento
          .reconocerConIa(faltan)
          .then(async (conIa) => {
            const sugeridos = conIa.filter(
              (r) => r.estado === "sugerido" && r.productId,
            );
            await conProductos(sugeridos);
            if (!vigente()) return;
            setReconocidos((actual) => ({
              ...Object.fromEntries(sugeridos.map((r) => [r.rowNumber, r])),
              ...actual,
            }));
          })
          .catch(() => undefined)
          .finally(() => {
            if (vigente()) setBuscandoConIa(false);
          });
      }
    };
    void reconocimiento
      .reconocer(renglones)
      .then(async (resultado) => {
        await conProductos(resultado);
        if (!vigente()) return;
        const reconocidosYa = new Set(resultado.map((r) => r.rowNumber));
        const faltan = renglones.filter(
          (r) => !reconocidosYa.has(r.rowNumber) && r.name,
        );
        if (faltan.length) buscarLoQueFalta(faltan);
        setReconocidos(
          Object.fromEntries(resultado.map((r) => [r.rowNumber, r])),
        );
        const conCantidad = new Set(
          rows.filter((r) => r.quantity).map((r) => r.rowNumber),
        );
        const vinculados = resultado
          .filter(
            (r) => r.estado === "vinculado" && conCantidad.has(r.rowNumber),
          )
          .map((r) => r.rowNumber);
        for (const numero of vinculados) yaTildados.current.add(numero);
        setSelected((actual) => new Set([...actual, ...vinculados]));
      })
      // Sin conexión queda lo que reconoció el navegador.
      .catch(() => undefined)
      .finally(() => {
        if (vigente()) setContestado(loaded);
      });
  }, [rows, loaded, reconocimiento, conCandidatos, asegurarProductos]);
  // Hasta que contesten no se sabe si un renglón ya está en el catálogo: no se
  // dice que falta ni se ofrece crearlo, que lo duplicaría.
  const reconociendo =
    !conCandidatos || (Boolean(reconocimiento) && contestado !== loaded);

  // Vincular un renglón alcanza a los que traen el mismo código.
  const assign = (rowNumber: number, productId: string) => {
    const numbers = sameCodeRowNumbers(rows, rowNumber);
    setAssigned((current) => ({
      ...current,
      ...Object.fromEntries(numbers.map((number) => [number, productId])),
    }));
    setSelected((current) => new Set([...current, ...numbers]));
    // Se aprende al vincular (SISTEMA-160), no al agregar al pedido: si se
    // cancela la revisión, la próxima factura igual lo reconoce.
    const row = rows.find((r) => r.rowNumber === rowNumber);
    if (row)
      void reconocimiento
        ?.aprender([
          {
            code: row.code.trim().slice(0, 60),
            name: row.name.trim().slice(0, 300),
            productId,
          },
        ])
        .catch(() => undefined);
  };

  const show = (next: Loaded) => {
    setLoaded(next);
    setAssigned({});
    setPacks([]);
    preguntados.current = new Set();
    turno.current++;
    setReconocidos({});
    setEnLaBase({});
    setBuscandoConIa(false);
    setBuscandoEnLaBase(false);
    const codes = previewPurchaseExcel(
      next.sheets[next.sheetIndex].data,
      next.headerRow,
      next.mapping,
      products,
    )
      .map((row) => row.code)
      .filter((code) => /^\d{8,14}$/.test(code))
      .slice(0, 100);
    // Los exhibidores ya conocidos pasan a su producto base apenas se leen.
    if (packActions && codes.length)
      void packActions
        .load(codes)
        .then(setPacks)
        .catch(() => undefined);
    // Se tildan solos al dibujarse, a medida que se reconocen.
    yaTildados.current = new Set();
    setSelected(new Set());
  };

  const readPdf = async (file: File) => {
    if (file.size > maxPdfBytes)
      return onError(
        "La factura supera 15 MB. Revisá que sea el PDF correcto.",
      );
    setReading("Leyendo factura…");
    try {
      const { readPurchaseInvoicePdf } =
        await import("./lib/read-purchase-invoice-pdf");
      const lines = await readPurchaseInvoicePdf(file, setReading);
      show({
        source: "pdf",
        fileName: file.name,
        sheets: [{ sheet: "Factura", data: invoiceSheet(lines) }],
        sheetIndex: 0,
        headerRow: -1,
        mapping: invoiceMapping,
      });
    } catch (e) {
      // La causa real queda en la consola y en el aviso, para poder revisarla.
      console.error("No se pudo leer la factura PDF", e);
      onError(
        e instanceof Error && e.message.startsWith("Importá")
          ? e.message
          : `No se pudo leer la factura. Revisá que sea un PDF.${e instanceof Error && e.message ? ` (${e.message})` : ""}`,
      );
    } finally {
      setReading("");
    }
  };

  const readFoto = async (file: File) => {
    const leerFoto = reconocimiento?.leerFoto;
    if (!leerFoto)
      return onError("Para leer la foto de una factura hace falta conexión.");
    setReading("Leyendo foto…");
    setLeyendoFoto(file.name || "foto");
    try {
      const lines = await leerFoto(file);
      if (!lines.length)
        return onError(
          "No encontramos renglones en la foto. Sacala de frente, con buena luz y la factura entera.",
        );
      show({
        source: "foto",
        fileName: file.name || "foto",
        sheets: [{ sheet: "Factura", data: invoiceSheet(lines) }],
        sheetIndex: 0,
        headerRow: -1,
        mapping: invoiceMapping,
      });
    } catch (e) {
      onError(
        e instanceof Error && e.message
          ? e.message
          : "No se pudo leer la foto de la factura.",
      );
    } finally {
      setReading("");
      setLeyendoFoto(undefined);
    }
  };

  // Desde el asistente (DRO-46): se lee una vez, al llegar.
  const leidoDeAfuera = useRef<File | null>(null);
  useEffect(() => {
    if (!archivoInicial || leidoDeAfuera.current === archivoInicial) return;
    leidoDeAfuera.current = archivoInicial;
    onArchivoInicialUsado?.();
    void read(archivoInicial);
    // read cambia en cada render; el archivo se lee una sola vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [archivoInicial, onArchivoInicialUsado]);
  const read = async (file: File) => {
    if (/\.pdf$/i.test(file.name)) return readPdf(file);
    if (esFotoDeFactura(file)) return readFoto(file);
    if (!/\.xlsx$/i.test(file.name))
      return onError(
        "Elegí un Excel .xlsx, una factura PDF o una foto de la factura.",
      );
    if (file.size > maxExcelBytes)
      return onError("El Excel supera 5 MB. Revisá que sea el pedido.");
    setReading("Leyendo…");
    try {
      const { default: readXlsxFile } = await import("read-excel-file/browser");
      const sheets: ExcelSheet[] = await readXlsxFile(file);
      if (!sheets.some((s) => s.data.length))
        return onError("El Excel no tiene filas para importar.");
      const sheetIndex = usableSheet(sheets);
      show({
        source: "excel",
        fileName: file.name,
        sheets,
        sheetIndex,
        ...detectExcelHeader(sheets[sheetIndex].data),
      });
    } catch {
      onError("No se pudo leer el archivo. Revisá que sea un Excel .xlsx.");
    } finally {
      setReading("");
    }
  };

  const reconfigure = (value: Partial<Loaded>) => {
    if (!loaded) return;
    const next = { ...loaded, ...value };
    if (value.sheetIndex !== undefined)
      Object.assign(next, detectExcelHeader(next.sheets[next.sheetIndex].data));
    show(next);
  };

  return (
    <>
      <Boton
        variante="suave"
        disabled={disabled || Boolean(reading)}
        onClick={() => input.current?.click()}
        title="Excel del pedido, factura PDF o foto de la factura"
        icono={<FileUp size={15} />}
      >
        {reading || "Importar archivo"}
      </Boton>
      <input
        ref={input}
        type="file"
        hidden
        aria-label="Excel, factura PDF o foto de la factura"
        accept=".xlsx,.pdf,.jpg,.jpeg,.png,.webp,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf,image/jpeg,image/png,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void read(file);
        }}
      />
      {leyendoFoto !== undefined && <LeyendoFotoConIa nombre={leyendoFoto} />}
      {loaded && sheet && (
        <PurchaseExcelReview
          source={loaded.source}
          fileName={loaded.fileName}
          sheetNames={loaded.sheets.map((s) => s.sheet)}
          sheetIndex={loaded.sheetIndex}
          sheetData={sheet.data}
          headerRow={loaded.headerRow}
          mapping={loaded.mapping}
          rows={rows}
          products={products}
          buscarProductos={buscarProductos}
          existingLines={existingLines}
          selected={selected}
          assigned={assigned}
          reconocidos={reconocidos}
          reconociendo={reconociendo}
          buscandoConIa={buscandoConIa || buscandoEnLaBase}
          enLaBase={enLaBase}
          onSheet={(sheetIndex) => reconfigure({ sheetIndex })}
          onMapping={(column, index) =>
            reconfigure({ mapping: { ...loaded.mapping, [column]: index } })
          }
          onToggle={(rowNumber, checked) =>
            setSelected((current) => {
              const next = new Set(current);
              if (checked) next.add(rowNumber);
              else next.delete(rowNumber);
              return next;
            })
          }
          onAssign={assign}
          onCreateProduct={
            onCreateProduct &&
            (async (row) => {
              const productId = await onCreateProduct({
                barcode: row.code,
                name: row.name,
                cost: row.cost,
              });
              if (productId) assign(row.rowNumber, productId);
            })
          }
          onCreateProducts={
            onCreateProducts &&
            (async (rows, onProgress) => {
              const result = await onCreateProducts(rows, onProgress);
              for (const { rowNumber, productId } of result.created)
                assign(rowNumber, productId);
              return result;
            })
          }
          searchPackBase={packActions?.search}
          onSavePack={
            packActions &&
            (async (row, baseBarcode, factor) => {
              const pack = { barcode: row.code, baseBarcode, factor };
              await packActions.save(pack);
              setAssigned((current) => {
                const next = { ...current };
                delete next[row.rowNumber];
                return next;
              });
              setPacks((actuales) => [
                ...actuales.filter((item) => item.barcode !== pack.barcode),
                pack,
              ]);
            })
          }
          onCancel={() => setLoaded(undefined)}
          onConfirm={(lines, yaEnCompra) => {
            const source = loaded.source;
            // Lo vinculado ya se aprendió al vincularlo (assign).
            setLoaded(undefined);
            onImport(lines, { source, yaEnCompra });
          }}
        />
      )}
    </>
  );
}

export function PurchaseExcelReview({
  source = "excel",
  fileName,
  sheetNames,
  sheetIndex,
  sheetData,
  headerRow,
  mapping,
  rows: todas,
  products,
  existingLines,
  selected,
  assigned: aMano,
  reconocidos = {},
  reconociendo = false,
  buscandoConIa = false,
  enLaBase = {},
  onSheet,
  onMapping,
  onToggle,
  onAssign,
  onCreateProduct,
  onCreateProducts,
  buscarProductos,
  searchPackBase,
  onSavePack,
  onCancel,
  onConfirm,
}: {
  source?: ImportSource;
  fileName: string;
  sheetNames: string[];
  sheetIndex: number;
  sheetData: unknown[][];
  headerRow: number;
  mapping: ExcelMapping;
  rows: ImportRow[];
  products: CatalogProduct[];
  existingLines: PurchaseDraftLine[];
  selected: Set<number>;
  assigned: Record<number, string>;
  /** Lo que reconoció el servidor (SISTEMA-137): lo "vinculado" cuenta como elegido. */
  reconocidos?: Record<number, Reconocido>;
  /** Todavía no se sabe qué renglones están en el catálogo (SISTEMA-194). */
  reconociendo?: boolean;
  /** La IA está buscando los productos que no se reconocieron (SISTEMA-137). */
  buscandoConIa?: boolean;
  /** El medicamento de la base para lo que no está en el catálogo (SISTEMA-157). */
  enLaBase?: Record<number, EnLaBase>;
  onSheet: (index: number) => void;
  onMapping: (column: ExcelColumn, index: number | null) => void;
  onToggle: (rowNumber: number, checked: boolean) => void;
  onAssign: (rowNumber: number, productId: string) => void;
  /** Abre Nuevo producto con el código y el nombre del renglón; al guardar queda vinculado. */
  onCreateProduct?: (row: ImportRow) => Promise<void>;
  /** Crea los renglones sin producto con los datos de la base de medicamentos. */
  onCreateProducts?: CreateProducts;
  /** Busca en todo el catálogo lo que se escribe para vincular a mano. */
  buscarProductos?: ((texto: string) => Promise<unknown>) | undefined;
  searchPackBase?: PackActions["search"];
  /** Guarda que el código del renglón equivale a N unidades del envase base. */
  onSavePack?: (
    row: ImportRow,
    baseBarcode: string,
    factor: number,
  ) => Promise<void>;
  onCancel: () => void;
  onConfirm: (lines: PurchaseDraftLine[], yaEnCompra: number) => void;
}) {
  // Renglones que la farmacia no quiere cargar (una bonificación, un flete):
  // dejan de contar para las unidades, los productos a crear y el pedido.
  const [quitados, setQuitados] = useState<Set<number>>(() => new Set());
  const rows = todas.filter((r) => !quitados.has(r.rowNumber));
  const ref = useRef<HTMLDialogElement>(null);
  // Lo vinculado a mano manda; si no, lo que el servidor vinculó seguro.
  const assigned: Record<number, string> = {
    ...Object.fromEntries(
      Object.values(reconocidos).flatMap((r) =>
        r.estado === "vinculado" && r.productId
          ? [[r.rowNumber, r.productId]]
          : [],
      ),
    ),
    ...aMano,
  };
  const sugeridos = rows.filter((r) => {
    const rec = reconocidos[r.rowNumber];
    return (
      !aMano[r.rowNumber] &&
      !r.productId &&
      rec?.estado === "sugerido" &&
      rec.productId
    );
  });
  const [linking, setLinking] = useState<number>();
  const [creating, setCreating] = useState<number>();
  const [packing, setPacking] = useState<number>();
  const [bulkDone, setBulkDone] = useState<number>();
  const [failures, setFailures] = useState<BulkProductResult["failed"]>([]);
  // Precio de venta de cada sugerencia de la base: arranca en su PVP y se
  // puede cambiar antes de crear el producto (SISTEMA-157).
  const [precios, setPrecios] = useState<Record<number, string>>({});
  const [aviso, setAviso] = useState("");
  // Renglones con blísteres en la factura que también se venden por blíster:
  // se elige en cada uno; si no, queda sólo la caja (pedido del usuario).
  const [conBlister, setConBlister] = useState<Set<number>>(() => new Set());
  // Precio del blíster escrito por el usuario (SISTEMA-158); si no, caja ÷ blísteres.
  const [preciosBlister, setPreciosBlister] = useState<Record<number, string>>(
    {},
  );
  // El armado de la caja corregido a mano (SISTEMA-158).
  // Los renglones con el armado abierto para corregir.
  const [editandoArmados, setEditandoArmados] = useState<Set<number>>(
    () => new Set(),
  );
  const [armadosEscritos, setArmadosEscritos] = useState<
    Record<number, { blisteres: string; porBlister: string }>
  >({});
  const bulkBusy = bulkDone !== undefined;
  // Con la creación en curso no se cierra: quedarían productos sin agregar.
  const cancel = () => {
    if (!bulkBusy) onCancel();
  };
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const columnCount = Math.max(
    0,
    ...sheetData.slice(0, 30).map((row) => row.length),
  );
  const t = useTextosDelRubro();
  const header = sheetData[headerRow] ?? [];
  const [corregirColumnas, setCorregirColumnas] = useState(false);
  const columnasCompletas =
    mapping.quantity !== null &&
    (mapping.code !== null || mapping.name !== null);
  const columnasUsadas = (
    [
      ["code", "Código"],
      ["name", "Producto"],
      ["laboratory", t("Laboratorio")],
      ["quantity", "Cantidad"],
      ["cost", "Costo"],
    ] as const
  ).flatMap(([clave, nombre]) => {
    const indice = mapping[clave];
    return indice === null || indice === undefined
      ? []
      : [{ clave, nombre, indice }];
  });
  const productName = (id: string) =>
    productoPorId(products, id)?.name ?? "Producto";
  /**
   * El producto sugerido con su presentación y laboratorio (SISTEMA-158):
   * "FABAMOX 500 mg comp.x 80 · Savant Generic", para saber por qué se propone.
   */
  const productoCompleto = (id: string) => {
    const p = productoPorId(products, id);
    if (!p) return { nombre: "Producto", laboratorio: "" };
    const presentacion = p.presentation?.trim() ?? "";
    return {
      nombre:
        presentacion && !p.name.includes(presentacion)
          ? `${p.name} ${presentacion}`
          : p.name,
      laboratorio: p.laboratory?.name ?? "",
    };
  };
  /**
   * El precio al que hoy se vende un producto ya cargado (SISTEMA-159), para
   * compararlo con el costo de la factura. null si no tiene precio.
   */
  const precioActual = (id: string) => {
    const centavos = productoPorId(products, id)?.prices?.[0]?.amountMinor;
    return centavos ? pesosDeCentavos(Number(centavos)) : null;
  };
  const lines = purchaseExcelLines(rows, selected, assigned, existingLines);
  const chosen = rows.filter(
    (r) =>
      selected.has(r.rowNumber) &&
      r.quantity &&
      (assigned[r.rowNumber] || r.productId),
  );
  const chosenIds = new Set(
    chosen.map((r) => assigned[r.rowNumber] || r.productId),
  );
  const chosenProducts = chosenIds.size;
  const yaEnCompra = existingLines.filter((line) =>
    chosenIds.has(line.productId),
  ).length;
  const pendingReview = rows.filter(
    (r) => !(assigned[r.rowNumber] || r.productId) || !r.quantity,
  ).length;
  // Una foto se revisa igual que una factura PDF.
  const pdf = source === "pdf" || source === "foto";
  // Con una sugerencia o varios parecidos no se crea otro producto: primero
  // se revisa (SISTEMA-137).
  const pending = pendingProductRows(rows, assigned).filter(
    (r) => !reconocidos[r.rowNumber],
  );
  // La sugerencia de la base, sólo para lo que no tiene producto ni
  // reconocimiento del catálogo.
  const deLaBase = (row: ImportRow) =>
    !assigned[row.rowNumber] && !row.productId && !reconocidos[row.rowNumber]
      ? enLaBase[row.rowNumber]
      : undefined;
  // Sin código de barras ni medicamento de la base: se crea a mano con el
  // precio que se escriba (SISTEMA-157).
  const crearAMano = (row: ImportRow) =>
    !reconociendo &&
    Boolean(onCreateProducts) &&
    !assigned[row.rowNumber] &&
    !row.productId &&
    !reconocidos[row.rowNumber] &&
    !enLaBase[row.rowNumber] &&
    !esCodigoDeBarras(row.code);
  const textoDePrecio = (rowNumber: number, minor: number | null) =>
    precios[rowNumber] ??
    (minor === null ? "" : (minor / 100).toFixed(2).replace(".", ","));
  /**
   * Centavos del precio elegido: undefined si no corresponde o está vacío,
   * null si está mal escrito.
   */
  const precioElegido = (row: ImportRow) => {
    const sugerencia = deLaBase(row);
    if (!sugerencia && !crearAMano(row)) return undefined;
    const texto = textoDePrecio(
      row.rowNumber,
      sugerencia ? sugerencia.referencia.priceMinor : null,
    );
    if (!sugerencia && !texto.trim()) return undefined;
    const centavos = importeACentavos(texto);
    return centavos && centavos > 0n ? Number(centavos) : null;
  };
  /**
   * Cómo viene armada la caja (SISTEMA-158): lo que interpretó el servidor
   * (reglas o IA, controlado con la cuenta) o lo que corrigió el usuario.
   * Se ofrece vender por blíster si el servidor lo sabe o si la factura habla
   * de blísteres (entonces se completa a mano).
   */
  const armadoDe = (row: ImportRow) => {
    const sugerencia = deLaBase(row);
    if (!sugerencia) return undefined;
    const escrito = armadosEscritos[row.rowNumber];
    if (!sugerencia.armado && !escrito && !mencionaBlisteres(row.name))
      return undefined;
    return {
      unidades: sugerencia.unidades ?? null,
      como: escrito ? ("escrito" as const) : sugerencia.armado?.como,
      blisteresTexto:
        escrito?.blisteres ?? String(sugerencia.armado?.blisteres ?? ""),
      porBlisterTexto:
        escrito?.porBlister ?? String(sugerencia.armado?.porBlister ?? ""),
      armado: escrito
        ? armadoEscrito(
            escrito.blisteres,
            escrito.porBlister,
            sugerencia.unidades,
          )
        : (sugerencia.armado ?? null),
    };
  };
  // El armado, si se eligió vender también por blíster.
  const armadoElegido = (row: ImportRow) =>
    conBlister.has(row.rowNumber) ? armadoDe(row) : undefined;
  /**
   * El blíster de un renglón que se vende también por blíster (SISTEMA-158):
   * lo que sale (caja ÷ blísteres, o lo escrito) y su recargo. recargo null:
   * lo escrito no sirve (mal escrito o menos que caja ÷ blísteres).
   */
  const blisterDe = (row: ImportRow) => {
    const armado = armadoElegido(row)?.armado;
    const caja = precioElegido(row);
    if (!armado || !caja) return undefined;
    const { blisteres } = armado;
    const sinRecargo = precioDelBlister(caja, blisteres);
    const texto =
      preciosBlister[row.rowNumber] ??
      (sinRecargo / 100).toFixed(2).replace(".", ",");
    const centavos = importeACentavos(texto);
    const recargo =
      centavos && centavos > 0n
        ? recargoDelBlister(caja, blisteres, Number(centavos))
        : null;
    return {
      armado,
      blisteres,
      sinRecargo,
      texto,
      recargo,
      // El precio que va a quedar, con el redondeo de la API.
      queda:
        recargo === null ? null : precioDelBlister(caja, blisteres, recargo),
    };
  };
  const conReferencia = (row: ImportRow): BulkProductRow => {
    const sugerencia = deLaBase(row);
    const precio = precioElegido(row);
    const blister = blisterDe(row);
    if (sugerencia && precio)
      return {
        ...row,
        referencia: sugerencia.referencia,
        precioMinor: precio,
        ...(blister ? { armado: blister.armado } : {}),
        ...(blister?.recargo ? { blisterRecargoBps: blister.recargo } : {}),
      };
    return crearAMano(row) && precio ? { ...row, precioMinor: precio } : row;
  };
  // Tildado el blíster, el armado tiene que servir y el precio también.
  const blisterMal = (row: ImportRow) => {
    const elegido = armadoElegido(row);
    return Boolean(
      (elegido && !elegido.armado) || blisterDe(row)?.recargo === null,
    );
  };
  const precioMal = pending.some(
    (r) => precioElegido(r) === null || blisterMal(r),
  );
  // Lo que se puede crear de una: con código de barras, con el medicamento de
  // la base o con el precio escrito. El resto se vincula o se completa.
  const creables = pending.filter(
    (r) =>
      !reconociendo &&
      (esCodigoDeBarras(r.code) ||
        deLaBase(r) ||
        (crearAMano(r) && precioElegido(r))),
  );
  // Con renglones marcados se crean sólo esos (pedido del usuario, SISTEMA-158).
  const marcadosParaCrear = creables.filter((r) => selected.has(r.rowNumber));
  const aCrear = marcadosParaCrear.length ? marcadosParaCrear : creables;
  const soloMarcados = marcadosParaCrear.length > 0;
  const pendingProducts = productRowGroups(aCrear).length;
  const crearDeLaBase = async (row: ImportRow) => {
    if (!onCreateProducts || creating !== undefined || bulkBusy) return;
    setFailures([]);
    setCreating(row.rowNumber);
    try {
      const result = await onCreateProducts([conReferencia(row)], () => {});
      if (result.failed.length) setFailures(result.failed);
    } catch (cause) {
      setFailures([
        {
          rowNumber: row.rowNumber,
          name: row.name || row.code,
          reason:
            cause instanceof Error
              ? cause.message
              : "No se pudo crear el producto.",
        },
      ]);
    } finally {
      setCreating(undefined);
    }
  };
  const createAll = async () => {
    if (!onCreateProducts || bulkBusy) return;
    setFailures([]);
    setBulkDone(0);
    setAviso("");
    const quedan = pending.length - aCrear.length;
    const result = await onCreateProducts(
      aCrear.map(conReferencia),
      setBulkDone,
    ).catch((cause: unknown): BulkProductResult => ({
      created: [],
      failed: aCrear.map((row) => ({
        rowNumber: row.rowNumber,
        name: row.name || row.code,
        reason:
          cause instanceof Error
            ? cause.message
            : "No se pudo crear el producto.",
      })),
    }));
    setBulkDone(undefined);
    if (result.failed.length) {
      setFailures(result.failed);
      return;
    }
    const created = result.created;
    // Sólo los marcados: quedan vinculados y la revisión sigue abierta.
    if (soloMarcados) {
      setAviso(
        `Se crearon ${productRowGroups(aCrear).length} y quedaron vinculados. Agregalos al pedido cuando termines.`,
      );
      return;
    }
    // Si quedan renglones sin producto, no se cierra: se completan y se agrega.
    if (quedan > 0) {
      setAviso(
        `Se crearon ${productRowGroups(aCrear).length}. Faltan ${quedan}: vinculalos o poné su precio de venta.`,
      );
      return;
    }
    onConfirm(
      purchaseExcelLines(
        rows,
        new Set([...selected, ...created.map((item) => item.rowNumber)]),
        {
          ...assigned,
          ...Object.fromEntries(
            created.map((item) => [item.rowNumber, item.productId]),
          ),
        },
        existingLines,
      ),
      yaEnCompra,
    );
  };
  // Las facturas informan el total de unidades: sirve para controlar la lectura.
  const units = rows.reduce(
    (sum, r) => sum + (Number(r.quantity) || 0) / (r.pack?.factor ?? 1),
    0,
  );

  return (
    <dialog
      ref={ref}
      aria-label={
        pdf ? t("Revisar factura de la droguería") : "Revisar Excel del pedido"
      }
      onKeyDown={(event) => {
        // El diálogo de la compra también escucha Escape: sólo cerramos éste.
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          cancel();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
      // Mismo tamaño que «Nueva compra» (SISTEMA-159): la tapa entera y aquella
      // se esconde (data-revision-compra), así parece la misma ventana. `visible`
      // porque el diálogo de la compra, que lo contiene, queda invisible junto
      // con su fondo: éste repite el mismo oscuro (velo/35) para que no cambie.
      data-revision-compra=""
      className="visible m-auto flex h-[min(780px,92dvh)] max-h-[92dvh] w-[min(1680px,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] flex-col rounded-2xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-velo/35"
    >
      <header className="flex shrink-0 items-start gap-3 border-b border-slate-200 px-5 py-4 max-lg:py-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535">
              <FileSpreadsheet size={22} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="text-lg font-semibold text-slate-900">
                  {pdf
                    ? "Revisión de productos de la factura"
                    : "Revisión del Excel"}
                </h2>
                {/* Junto al título y no como cartel suelto (SISTEMA-159): dice de dónde salieron los renglones. */}
                {source === "foto" && (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[13px] font-medium text-amber-800"
                  >
                    <Sparkles size={14} aria-hidden="true" />
                    Leído con IA de una foto · revisalo con la factura en la
                    mano
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500">
                <span className="font-medium text-slate-600">{fileName}</span>
                {pdf && (
                  // En pantallas chicas no entra: queda el lugar para los renglones.
                  <span className="max-lg:hidden">
                    {
                      " · Compará las unidades con el total de la factura. El costo es el precio unitario neto de cada renglón; el lote y el vencimiento se cargan al recibir."
                    }
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <dl className="flex flex-wrap divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white text-sm shadow-sm">
              <div className="flex items-center gap-2 px-3 py-2 max-lg:gap-1.5 max-lg:px-2.5 max-lg:py-1.5 max-lg:text-xs">
                <Layers
                  size={17}
                  aria-hidden="true"
                  className="text-teal-600"
                />
                <dd className="font-semibold text-slate-900 tabular-nums">
                  {rows.length}
                </dd>
                <dt className="text-slate-600">
                  {pdf ? "renglones" : "filas"}
                </dt>
              </div>
              {pdf && (
                <div className="flex items-center gap-2 px-3 py-2 max-lg:gap-1.5 max-lg:px-2.5 max-lg:py-1.5 max-lg:text-xs">
                  <Boxes
                    size={17}
                    aria-hidden="true"
                    className="text-teal-600"
                  />
                  <dd className="font-semibold text-slate-900 tabular-nums">
                    {units}
                  </dd>
                  <dt className="text-slate-600">unidades</dt>
                </div>
              )}
              <div className="flex items-center gap-2 px-3 py-2 max-lg:gap-1.5 max-lg:px-2.5 max-lg:py-1.5 max-lg:text-xs">
                <Clock3
                  size={17}
                  aria-hidden="true"
                  className={
                    reconociendo
                      ? "text-slate-400"
                      : pendingReview
                        ? "text-amber-600"
                        : "text-emerald-600"
                  }
                />
                <dd className="font-semibold text-slate-900 tabular-nums">
                  {reconociendo ? "…" : pendingReview}
                </dd>
                <dt className="text-slate-600">para revisar</dt>
              </div>
            </dl>
          </div>
        </div>
        <button
          type="button"
          aria-label="Cerrar revisión del archivo"
          className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          onClick={cancel}
        >
          <X size={18} />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-5 py-4">
        {/* Las columnas se reconocen solas (SISTEMA-163): se muestra qué tomó
            de cada una. Elegirlas a mano queda sólo si falta alguna o para
            corregir. */}
        {!pdf && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <span
              className={`inline-flex items-center gap-1.5 text-sm font-medium ${columnasCompletas ? "text-emerald-700" : "text-amber-700"}`}
            >
              {columnasCompletas ? (
                <CircleCheck size={16} aria-hidden />
              ) : (
                <Clock3 size={16} aria-hidden />
              )}
              {columnasCompletas
                ? "Columnas reconocidas"
                : "Faltan columnas por reconocer"}
            </span>
            {columnasUsadas.map(({ clave, nombre, indice }) => (
              <span
                key={clave}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600"
              >
                <span className="grid size-5 place-items-center rounded bg-teal-50 text-[11px] font-semibold text-teal-700">
                  {columnLetter(indice)}
                </span>
                <span className="font-medium text-slate-800">{nombre}</span>
                {excelCellText(header[indice]) &&
                excelCellText(header[indice]).toLowerCase() !==
                  nombre.toLowerCase() ? (
                  <span className="text-slate-400">
                    · {excelCellText(header[indice])}
                  </span>
                ) : null}
              </span>
            ))}
            {columnasCompletas ? (
              <button
                type="button"
                aria-expanded={corregirColumnas}
                onClick={() => setCorregirColumnas(!corregirColumnas)}
                className="ml-auto rounded-lg px-2 py-1 text-slate-500 hover:bg-white hover:text-teal-700"
              >
                <span className="text-xs font-medium">
                  {corregirColumnas ? "Listo" : "Corregir"}
                </span>
              </button>
            ) : null}
          </div>
        )}
        {pdf || (columnasCompletas && !corregirColumnas) ? null : (
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {sheetNames.length > 1 && (
              <div className="text-sm">
                <p className="mb-1">Hoja</p>
                <ProductFilterSelect
                  compact
                  flotante
                  label="Hoja"
                  icon={<FileSpreadsheet size={16} />}
                  value={String(sheetIndex)}
                  options={sheetNames.map((name, index) => ({
                    value: String(index),
                    label: name,
                  }))}
                  onChange={(valor) => onSheet(Number(valor))}
                />
              </div>
            )}
            {(Object.keys(columnLabels) as ExcelColumn[]).map((column) => (
              <div key={column} className="text-sm">
                <p className="mb-1">{columnLabels[column]}</p>
                <ProductFilterSelect
                  compact
                  flotante
                  label={columnLabels[column]}
                  icon={null}
                  value={
                    mapping[column] === null ? "" : String(mapping[column])
                  }
                  options={[
                    { value: "", label: "Sin usar" },
                    ...Array.from({ length: columnCount }, (_, index) => ({
                      value: String(index),
                      label: `${columnLetter(index)}${excelCellText(header[index]) ? ` · ${excelCellText(header[index])}` : ""}`,
                    })),
                  ]}
                  onChange={(valor) =>
                    onMapping(column, valor === "" ? null : Number(valor))
                  }
                />
              </div>
            ))}
          </div>
        )}
        {!pdf && mapping.quantity === null && (
          <p
            role="alert"
            className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800"
          >
            No encontramos la columna de cantidad. Elegila abajo de «Faltan
            columnas» para seguir.
          </p>
        )}
        {failures.length > 0 && (
          <div
            role="alert"
            className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800"
          >
            <p className="font-semibold">
              {failures.length === 1
                ? "No se pudo crear 1 producto:"
                : `No se pudieron crear ${failures.length} productos:`}
            </p>
            <ul className="mt-1 space-y-0.5">
              {failures.map((failure) => (
                <li key={failure.rowNumber}>
                  {pdf ? "Renglón" : "Fila"} {failure.rowNumber} ·{" "}
                  {failure.name}: {t(failure.reason)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* Los avisos quedan arriba; con pocos renglones la tabla va al medio del lugar que sobra (SISTEMA-159). */}
        <div>
          {/* Tabla desde 1024 px (SISTEMA-158): bajo 1536 la presentación va en la columna del producto y bajo 1440 el estado va debajo del precio. Más angosto, tarjetas. */}
          <div className="rounded-xl border border-slate-200">
            <table className="w-full text-sm max-lg:block lg:table-fixed">
              <thead className="bg-marca-985 text-left text-slate-700 max-lg:hidden">
                <tr>
                  <th className="w-10 p-3">
                    <input
                      type="checkbox"
                      className="size-4 accent-teal-700"
                      aria-label="Marcar todos los renglones"
                      title="Marcar o desmarcar todos"
                      checked={
                        rows.length > 0 &&
                        rows.every((r) => selected.has(r.rowNumber))
                      }
                      onChange={(e) => {
                        for (const r of rows)
                          onToggle(r.rowNumber, e.target.checked);
                      }}
                    />
                  </th>
                  <th className="w-12 p-3">#</th>
                  <th className="w-[15%] p-3">
                    {pdf ? "Producto en la factura" : "Producto en el Excel"}
                  </th>
                  <th className="p-3">Producto del catálogo / Vinculación</th>
                  <th className="w-56 p-3 text-center max-2xl:hidden">
                    Presentación
                  </th>
                  <th className="w-20 p-3 text-center">Cant.</th>
                  <th className="w-28 p-3 text-center">Costo</th>
                  <th className="w-40 p-3 text-center">Precio de venta</th>
                  <th className="w-44 p-3 text-center max-[1439px]:hidden">
                    Estado
                  </th>
                  <th className="w-24 p-3 text-center min-[1440px]:w-52">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="max-lg:block">
                {rows.map((row) => {
                  const productId = assigned[row.rowNumber] || row.productId;
                  const reconocido = row.productId
                    ? undefined
                    : reconocidos[row.rowNumber];
                  const sugerido =
                    !aMano[row.rowNumber] &&
                    reconocido?.estado === "sugerido" &&
                    reconocido.productId
                      ? reconocido.productId
                      : null;
                  const status = aMano[row.rowNumber]
                    ? row.quantity
                      ? "Vinculado a mano"
                      : row.issue
                    : reconocido && row.quantity
                      ? textoReconocido(reconocido)
                      : assigned[row.rowNumber]
                        ? row.quantity
                          ? "Vinculado a mano"
                          : row.issue
                        : (row.issue ??
                          (row.pack
                            ? `Exhibidor ×${row.pack.factor}`
                            : row.matchedBy === "code"
                              ? "Por código"
                              : "Por nombre"));
                  const sugerenciaBase = !productId ? deLaBase(row) : undefined;
                  const manual = !productId && crearAMano(row);
                  const precioManual = manual ? precioElegido(row) : undefined;
                  const porSaber =
                    reconociendo &&
                    !productId &&
                    !reconocido &&
                    !sugerenciaBase;
                  const estado = porSaber
                    ? "Buscando en tu catálogo…"
                    : sugerenciaBase
                      ? sugerenciaBase.como === "ia"
                        ? "En la base, con IA: revisalo"
                        : "En la base: revisalo"
                      : manual
                        ? precioManual
                          ? "Se crea con este precio"
                          : "Vinculalo o poné el precio"
                        : status;
                  const precioBase =
                    sugerenciaBase &&
                    textoDePrecio(
                      row.rowNumber,
                      sugerenciaBase.referencia.priceMinor,
                    );
                  const precioBaseMal =
                    sugerenciaBase !== undefined && precioElegido(row) === null;
                  const armado = sugerenciaBase ? armadoDe(row) : undefined;
                  const blister = sugerenciaBase ? blisterDe(row) : undefined;
                  const ocupado = bulkBusy || creating !== undefined;
                  const conElBlister = conBlister.has(row.rowNumber);
                  const crearDistinto = onCreateProduct
                    ? () => {
                        setCreating(row.rowNumber);
                        void onCreateProduct(row).finally(() =>
                          setCreating(undefined),
                        );
                      }
                    : undefined;
                  const packFactor =
                    !row.pack && onSavePack && searchPackBase
                      ? invoicePackFactor(row.name)
                      : null;
                  const warn =
                    !productId ||
                    !row.quantity ||
                    Boolean(row.issue && !assigned[row.rowNumber]);
                  const presentacion = armado && (
                    <PresentacionDeLaCaja
                      rowNumber={row.rowNumber}
                      armado={armado}
                      conBlister={conElBlister}
                      editando={editandoArmados.has(row.rowNumber)}
                      onCorregir={() => {
                        setEditandoArmados((antes) =>
                          new Set(antes).add(row.rowNumber),
                        );
                        setArmadosEscritos((antes) => ({
                          ...antes,
                          [row.rowNumber]: {
                            blisteres: armado.blisteresTexto,
                            porBlister: armado.porBlisterTexto,
                          },
                        }));
                      }}
                      onListo={() =>
                        setEditandoArmados((antes) => {
                          const despues = new Set(antes);
                          despues.delete(row.rowNumber);
                          return despues;
                        })
                      }
                      onArmado={(blisteres, porBlister) =>
                        setArmadosEscritos((antes) => ({
                          ...antes,
                          [row.rowNumber]: { blisteres, porBlister },
                        }))
                      }
                      blister={blister}
                      onPrecioBlister={(texto) =>
                        setPreciosBlister((antes) => ({
                          ...antes,
                          [row.rowNumber]: texto,
                        }))
                      }
                      ocupado={ocupado}
                    />
                  );
                  const precioMalDelRenglon = sugerenciaBase
                    ? precioBaseMal
                    : precioManual === null;
                  return (
                    <tr
                      key={row.rowNumber}
                      className="border-t border-slate-100 align-middle first:border-t-0 max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-5 max-lg:gap-y-2.5 max-lg:p-3"
                    >
                      <td className="p-3 max-lg:-mr-2 max-lg:self-start max-lg:p-0 max-lg:pt-0.5">
                        <input
                          type="checkbox"
                          className="size-4 accent-teal-700"
                          aria-label={`Importar fila ${row.rowNumber}`}
                          title="Marcalo para crearlo o agregarlo al pedido"
                          checked={selected.has(row.rowNumber)}
                          onChange={(e) =>
                            onToggle(row.rowNumber, e.target.checked)
                          }
                        />
                      </td>
                      <td className="p-3 font-semibold text-slate-700 tabular-nums max-lg:-mr-2 max-lg:self-start max-lg:p-0">
                        {row.rowNumber}
                      </td>
                      <td className="p-3 max-lg:min-w-0 max-lg:flex-1 max-lg:p-0">
                        <div className="border-l-2 border-teal-600 pl-3">
                          <div className="font-semibold text-slate-900">
                            {row.name || "—"}
                          </div>
                          {row.code && (
                            <div className="text-[13px] text-slate-500">
                              {row.pack
                                ? `Exhibidor ${row.pack.code} · ${row.pack.factor} unidades de ${row.code}`
                                : t(etiquetaDelCodigo(row.code, pdf))}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="p-3 max-lg:basis-full max-lg:p-0">
                        {packing === row.rowNumber &&
                        packFactor &&
                        searchPackBase &&
                        onSavePack ? (
                          <PurchasePackPicker
                            initialQuery={packSearchText(row.name)}
                            initialFactor={packFactor}
                            search={searchPackBase}
                            onPick={async (reference, factor) => {
                              await onSavePack(row, reference.barcode, factor);
                              setPacking(undefined);
                            }}
                            onCancel={() => setPacking(undefined)}
                          />
                        ) : linking === row.rowNumber ? (
                          <ExcelProductPicker
                            products={products}
                            buscar={buscarProductos}
                            initialQuery={row.name}
                            onPick={(id) => {
                              onAssign(row.rowNumber, id);
                              setLinking(undefined);
                            }}
                            onCancel={() => setLinking(undefined)}
                          />
                        ) : sugerenciaBase ? (
                          <div className="grid gap-2">
                            <SugerenciaDeLaBase
                              rowNumber={row.rowNumber}
                              referencia={sugerenciaBase.referencia}
                              como={sugerenciaBase.como}
                              tieneArmado={Boolean(armado)}
                              conBlister={conElBlister}
                              onConBlister={(si) =>
                                setConBlister((antes) => {
                                  const despues = new Set(antes);
                                  if (si) despues.add(row.rowNumber);
                                  else despues.delete(row.rowNumber);
                                  return despues;
                                })
                              }
                              ocupado={ocupado}
                            />
                            {presentacion && (
                              <div className="hidden max-w-sm lg:max-2xl:block">
                                {presentacion}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="grid gap-1.5">
                            {sugerido ? (
                              // Lo ya cargado que parece ser (SISTEMA-160): como
                              // la sugerencia de la base; las acciones van en Acciones.
                              <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-sm">
                                <div className="grid min-w-0 flex-1 gap-1.5">
                                  <span className="inline-flex w-fit items-center gap-1.5 rounded-md bg-amber-100/80 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-amber-800">
                                    <Sparkles size={13} aria-hidden="true" />
                                    {reconocido?.como === "ia"
                                      ? "Ya cargado, sugerido con IA"
                                      : "Ya cargado: ¿es este?"}
                                  </span>
                                  <span className="leading-snug">
                                    <strong className="font-semibold text-slate-900">
                                      {productoCompleto(sugerido).nombre}
                                    </strong>
                                    {productoCompleto(sugerido).laboratorio && (
                                      <span className="text-slate-500">
                                        {" · "}
                                        {productoCompleto(sugerido).laboratorio}
                                      </span>
                                    )}
                                  </span>
                                </div>
                                {/* Aceptar va junto a la sugerencia (pedido del usuario, SISTEMA-160). */}
                                <button
                                  type="button"
                                  aria-label={`Aceptar ${productName(sugerido)} para el renglón ${row.rowNumber}`}
                                  title="Es este: vincularlo"
                                  disabled={ocupado}
                                  className="grid size-9 shrink-0 place-items-center rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
                                  onClick={() =>
                                    onAssign(row.rowNumber, sugerido)
                                  }
                                >
                                  <Check size={18} aria-hidden="true" />
                                </button>
                              </div>
                            ) : // Sólo lo vinculado; los botones van en Acciones
                            // (pedido del usuario, SISTEMA-160).
                            productId ? (
                              <span className="font-medium text-slate-800">
                                {productName(productId)}
                              </span>
                            ) : (
                              <span className="text-slate-400">
                                Sin vincular
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td
                        className={`p-3 max-lg:basis-full max-lg:p-0 max-lg:[&>div]:max-w-sm lg:max-2xl:hidden ${armado ? "" : "max-lg:hidden"}`}
                      >
                        {presentacion || (
                          <span className="block text-center text-slate-300">
                            —
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center max-lg:p-0 max-lg:text-left">
                        <span className="mr-2 text-slate-500 lg:hidden">
                          Cant.
                        </span>
                        <span className="inline-flex min-w-11 justify-center rounded-lg bg-marca-970 px-2.5 py-1 font-semibold text-marca-535 tabular-nums">
                          {row.quantity || "—"}
                        </span>
                      </td>
                      <td className="p-3 text-center font-medium whitespace-nowrap text-slate-800 tabular-nums max-lg:p-0 max-lg:text-left">
                        <span className="mr-2 font-normal text-slate-500 lg:hidden">
                          Costo
                        </span>
                        {costoEnPesos(row.cost)}
                      </td>
                      <td className="p-3 max-lg:p-0">
                        {sugerenciaBase || manual ? (
                          <label className="flex flex-wrap items-center gap-x-2 gap-y-1 lg:justify-center">
                            <span className="text-slate-500 lg:hidden">
                              Precio de venta
                            </span>
                            <CampoDePesos
                              ariaLabel={
                                sugerenciaBase
                                  ? `Precio de venta del renglón ${row.rowNumber}`
                                  : `Precio de venta para crear el renglón ${row.rowNumber}`
                              }
                              value={
                                sugerenciaBase
                                  ? precioBase || ""
                                  : (precios[row.rowNumber] ?? "")
                              }
                              placeholder="0,00"
                              mal={precioMalDelRenglon}
                              disabled={ocupado}
                              lapiz
                              ancho="w-32"
                              onChange={(texto) =>
                                setPrecios((antes) => ({
                                  ...antes,
                                  [row.rowNumber]: texto,
                                }))
                              }
                            />
                            {precioMalDelRenglon && (
                              <span
                                role="alert"
                                className="basis-full text-xs text-red-700"
                              >
                                Escribilo como 101419,50.
                              </span>
                            )}
                          </label>
                        ) : productId || sugerido ? (
                          // Ya cargado (o sugerido): el precio al que se vende hoy.
                          <div className="flex flex-wrap items-center gap-x-2 lg:block lg:text-center">
                            <span className="text-slate-500 lg:hidden">
                              Precio de venta
                            </span>
                            <span
                              className={`font-semibold whitespace-nowrap tabular-nums ${productId ? "text-slate-900" : "text-slate-600"}`}
                            >
                              {precioActual(productId || sugerido || "") ??
                                "Sin precio"}
                            </span>
                            <span className="block text-[13px] text-slate-500">
                              {productId
                                ? "Precio actual"
                                : "Si es el sugerido"}
                            </span>
                          </div>
                        ) : (
                          <span className="block text-center text-slate-300 max-lg:hidden">
                            —
                          </span>
                        )}
                        <p
                          className={`mt-1.5 hidden text-center text-xs leading-snug lg:max-[1439px]:block ${porSaber ? "text-slate-500" : warn ? "text-amber-700" : "text-emerald-700"}`}
                        >
                          {estado}
                        </p>
                      </td>
                      <td className="p-3 text-center max-lg:p-0 max-lg:text-left lg:max-[1439px]:hidden">
                        <span
                          className={`inline-flex items-start text-left gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] leading-snug ${porSaber ? "bg-slate-100 text-slate-600" : warn ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"}`}
                        >
                          {warn ? (
                            <Clock3
                              size={15}
                              aria-hidden="true"
                              className="mt-px shrink-0"
                            />
                          ) : (
                            <CircleCheck
                              size={15}
                              aria-hidden="true"
                              className="mt-px shrink-0"
                            />
                          )}
                          {estado}
                        </span>
                      </td>
                      <td className="p-3 max-lg:basis-full max-lg:p-0">
                        <div className="flex justify-center gap-2 max-lg:justify-start lg:max-[1439px]:grid lg:max-[1439px]:grid-cols-2 lg:max-[1439px]:justify-items-center lg:max-[1439px]:gap-1.5">
                          {/* Vincular, Crear producto y Exhibidor, siempre acá (SISTEMA-160). */}
                          {!sugerenciaBase && !sugerido && (
                            <BotonDeAccion
                              etiqueta={`${productId ? "Cambiar" : "Vincular"} el renglón ${row.rowNumber}`}
                              ayuda={
                                productId
                                  ? "Cambiar por otro del catálogo"
                                  : "Vincular a un producto del catálogo"
                              }
                              tono={productId ? "normal" : "principal"}
                              disabled={ocupado}
                              onClick={() => setLinking(row.rowNumber)}
                            >
                              <Link2 size={16} aria-hidden="true" />
                            </BotonDeAccion>
                          )}
                          {!sugerenciaBase &&
                            !sugerido &&
                            !productId &&
                            onCreateProduct && (
                              <BotonDeAccion
                                etiqueta={`Crear producto ${row.name || row.code}`}
                                ayuda="Crear producto"
                                disabled={porSaber || creating !== undefined}
                                onClick={() => crearDistinto?.()}
                              >
                                {creating === row.rowNumber ? (
                                  <Clock3 size={16} aria-hidden="true" />
                                ) : (
                                  <Plus size={16} aria-hidden="true" />
                                )}
                              </BotonDeAccion>
                            )}
                          {!sugerenciaBase &&
                            !sugerido &&
                            Boolean(packFactor) && (
                              <BotonDeAccion
                                etiqueta={`Exhibidor ×${packFactor} en el renglón ${row.rowNumber}`}
                                ayuda={`Es un exhibidor de ${packFactor} unidades`}
                                disabled={ocupado}
                                onClick={() => setPacking(row.rowNumber)}
                              >
                                <Boxes size={16} aria-hidden="true" />
                              </BotonDeAccion>
                            )}
                          {sugerido && crearDistinto && (
                            <BotonDeAccion
                              etiqueta={`Crear un producto distinto para el renglón ${row.rowNumber}`}
                              ayuda="Crear distinto"
                              tono="normal"
                              disabled={ocupado}
                              onClick={crearDistinto}
                            >
                              <PackagePlus size={16} aria-hidden="true" />
                            </BotonDeAccion>
                          )}
                          {sugerido && (
                            <BotonDeAccion
                              etiqueta={`Elegir otro producto del catálogo para el renglón ${row.rowNumber}`}
                              ayuda="Elegir otro del catálogo"
                              disabled={ocupado}
                              onClick={() => setLinking(row.rowNumber)}
                            >
                              <Link2 size={16} aria-hidden="true" />
                            </BotonDeAccion>
                          )}
                          {sugerenciaBase && onCreateProducts && (
                            <BotonDeAccion
                              etiqueta={`Crear ${sugerenciaBase.referencia.name} y vincularlo al renglón ${row.rowNumber}`}
                              ayuda="Crear y vincular el de la base"
                              tono="principal"
                              disabled={
                                precioBaseMal || blisterMal(row) || ocupado
                              }
                              onClick={() => void crearDeLaBase(row)}
                            >
                              {creating === row.rowNumber ? (
                                <Clock3 size={16} aria-hidden="true" />
                              ) : (
                                <Plus size={16} aria-hidden="true" />
                              )}
                            </BotonDeAccion>
                          )}
                          {sugerenciaBase && crearDistinto && (
                            <BotonDeAccion
                              etiqueta={`Crear un producto distinto para el renglón ${row.rowNumber}`}
                              ayuda="Crear distinto"
                              tono="normal"
                              disabled={ocupado}
                              onClick={crearDistinto}
                            >
                              <PackagePlus size={16} aria-hidden="true" />
                            </BotonDeAccion>
                          )}
                          {sugerenciaBase && (
                            <BotonDeAccion
                              etiqueta={`Elegir otro producto del catálogo para el renglón ${row.rowNumber}`}
                              ayuda="Elegir otro del catálogo"
                              disabled={ocupado}
                              onClick={() => setLinking(row.rowNumber)}
                            >
                              <Link2 size={16} aria-hidden="true" />
                            </BotonDeAccion>
                          )}
                          <BotonDeAccion
                            etiqueta={`Quitar ${pdf ? "renglón" : "fila"} ${row.rowNumber}${row.name ? ` (${row.name})` : ""}`}
                            ayuda="No cargar este renglón"
                            tono="peligro"
                            disabled={bulkBusy}
                            onClick={() =>
                              setQuitados((antes) =>
                                new Set(antes).add(row.rowNumber),
                              )
                            }
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </BotonDeAccion>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr>
                    <td colSpan={10} className="p-6 text-center text-slate-500">
                      {quitados.size
                        ? `Quitaste ${pdf ? "todos los renglones" : "todas las filas"}.`
                        : "No hay filas con productos en esta hoja."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {quitados.size > 0 && (
            <p className="mt-2 text-sm text-slate-500">
              {quitados.size === 1
                ? `Quitaste 1 ${pdf ? "renglón" : "fila"}.`
                : `Quitaste ${quitados.size} ${pdf ? "renglones" : "filas"}.`}{" "}
              <button
                type="button"
                disabled={bulkBusy}
                className="font-medium text-teal-700 disabled:opacity-50"
                onClick={() => setQuitados(new Set())}
              >
                Volver a mostrar
              </button>
            </p>
          )}
        </div>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-4">
        <p className="text-sm text-slate-600" aria-live="polite">
          {buscandoConIa && (
            <span className="aparece-si-tarda mr-2 font-medium text-teal-700">
              Buscando con IA los productos que no se reconocieron…
            </span>
          )}
          {aviso && (
            <span className="mr-2 font-medium text-amber-700">{aviso}</span>
          )}
          {chosenProducts > lines.length ? (
            `${chosenProducts - lines.length} productos no se agregan: ya están en el pedido o se superan los 100 productos.`
          ) : chosen.length > chosenProducts ? (
            "Los renglones del mismo producto se suman en una sola línea del pedido."
          ) : (
            <span className="max-lg:hidden">
              Las filas se suman al pedido; la compra no se guarda hasta que la
              confirmes.
            </span>
          )}
        </p>
        {/* En celular los botones van apilados a lo ancho, el principal arriba. */}
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:flex-col-reverse max-sm:[&>*]:w-full max-sm:[&>*]:justify-center">
          {sugeridos.length > 0 && (
            <Boton
              variante="suave"
              icono={<Check size={15} />}
              disabled={bulkBusy}
              onClick={() => {
                for (const r of sugeridos)
                  onAssign(r.rowNumber, reconocidos[r.rowNumber]!.productId!);
              }}
            >
              Aceptar {sugeridos.length}{" "}
              {sugeridos.length === 1 ? "sugerencia" : "sugerencias"}
            </Boton>
          )}
          <Boton icono={<X size={15} />} onClick={cancel} disabled={bulkBusy}>
            Cancelar
          </Boton>
          {onCreateProducts && creables.length > 0 && (
            <Boton
              variante="suave"
              icono={<Plus size={15} />}
              disabled={bulkBusy || precioMal}
              onClick={() => void createAll()}
            >
              {bulkBusy
                ? `Creando ${Math.min(bulkDone + 1, pendingProducts)} de ${pendingProducts}…`
                : soloMarcados
                  ? `Crear ${pendingProducts} ${pendingProducts === 1 ? "seleccionado" : "seleccionados"}`
                  : `Crear ${pendingProducts} y agregar todo`}
            </Boton>
          )}
          <Boton
            variante="primario"
            icono={<ListPlus size={15} />}
            disabled={!lines.length || bulkBusy}
            onClick={() => onConfirm(lines, yaEnCompra)}
          >
            Agregar {lines.length}{" "}
            {lines.length === 1 ? "producto" : "productos"} al pedido
          </Boton>
        </div>
      </footer>
    </dialog>
  );
}

/** Buscador para vincular a mano un renglón con un producto del catálogo. */
export function ExcelProductPicker({
  products,
  buscar,
  initialQuery,
  onPick,
  onCancel,
}: {
  products: CatalogProduct[];
  buscar?: ((texto: string) => Promise<unknown>) | undefined;
  initialQuery: string;
  onPick: (productId: string) => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const alEscribir = useBuscarAlEscribir(buscar);
  const { estado, seguir } = useEstadoDeBusqueda(
    buscar && initialQuery.trim() ? "buscando" : "lista",
  );
  // Abre buscando el nombre que trae la factura.
  useEffect(() => {
    seguir(alEscribir(query));
  }, [query, alEscribir, seguir]);
  const words = normalizePurchaseText(query).split(" ").filter(Boolean);
  const results = words.length
    ? products
        .filter(
          (p) =>
            p.active &&
            (!p.branchStatus || p.branchStatus === "ACTIVE") &&
            words.every(
              (word) =>
                normalizePurchaseText(
                  `${p.name} ${p.presentation ?? ""} ${p.laboratory?.name ?? ""}`,
                ).includes(word) ||
                p.barcodes.some((b) => b.code.includes(word)),
            ),
        )
        .slice(0, 8)
    : [];
  return (
    <div className="grid gap-1">
      <div className="flex gap-1">
        <input
          autoFocus
          aria-label="Buscar producto del catálogo"
          placeholder="Nombre o código"
          className={fieldClass}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="button"
          aria-label="Cancelar vinculación"
          className="px-2 text-slate-500"
          onClick={onCancel}
        >
          <X size={16} />
        </button>
      </div>
      <ul className="max-h-64 overflow-y-auto rounded-lg border border-slate-200">
        {results.map((p) => {
          // Con la presentación y el laboratorio se distinguen dos productos
          // del mismo nombre (ACTRON 400 y ACTRON 600, por ejemplo).
          const presentacion = p.presentation?.trim() ?? "";
          const detalle = [p.laboratory?.name, p.barcodes[0]?.code]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={p.id} className="border-b border-slate-100 last:border-0">
              <button
                type="button"
                className="w-full px-2 py-1.5 text-left hover:bg-teal-50"
                onClick={() => onPick(p.id)}
              >
                <span className="block text-sm text-slate-800">
                  <span className="font-medium">{p.name}</span>
                  {presentacion && !p.name.includes(presentacion) ? (
                    <span className="text-slate-600"> {presentacion}</span>
                  ) : null}
                </span>
                {detalle ? (
                  <span className="block text-xs text-slate-500">
                    {detalle}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
        {!results.length && (
          <li className="px-2 py-1.5 text-xs text-slate-500">
            <SinCoincidencias
              estado={estado}
              texto="Sin resultados. Probá con menos palabras."
            />
          </li>
        )}
      </ul>
    </div>
  );
}
