import { nombreDelLote } from "./lib/lote-interno";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  useLotesDelProducto,
  useProductosConocidos,
} from "./lib/use-productos-conocidos";
import { splitBaseName } from "./lib/split-link";
import type { AlEscribir } from "./lib/buscar-al-escribir";
import { chipAccion, chipTexto } from "./lib/chip-venta";
import {
  ArrowRight,
  ChevronDown,
  Minus,
  Package,
  PackageOpen,
  Plus,
  Scissors,
} from "lucide-react";
import {
  PayableDialog,
  field,
  primary,
  secondary,
} from "./supplier-payables/dialog";
import { ProductFilterSelect } from "./product-filter-select";
import { SearchableSaleSelect } from "./searchable-sale-select";
import {
  abrirEnPresentacionNueva,
  splitBoxes,
  type CatalogProduct,
  type StockLot,
} from "./lib/api";
import { parsePrice } from "./lib/price-lists-api";
import {
  origenDelPrecio,
  precioFraccionado,
  recargoCombinado,
  presentacionNueva,
  recargoEnBps,
  productLabel,
  splitSummary,
  splitTargetOptions,
  splittableLots,
} from "./lib/split-boxes";

export type SplitTargetOption = {
  id: string;
  label: string;
  /** Unidades por caja conocidas (vínculo o sugerencia); null: se escribe. */
  factor: number | null;
};

export type SplitRequest = {
  requestId: string;
  lotId: string;
  boxes: number;
  targetProductId: string;
  factor: number;
};

// Abrir cajas (SISTEMA-103): N cajas de un lote pasan a otra presentación
// (la del vínculo u otra elegida al abrir), con el mismo lote y vencimiento.
// Sin conexión queda en la PC y se manda al volver.
export function SplitBoxesDialog({
  boxName,
  targets,
  catalog = [],
  lots,
  esperando = false,
  vinculado = false,
  initialLotId,
  online,
  onSubmit,
  onClose,
  onCrearOtra,
  onQueryChange,
}: {
  boxName: string;
  /** Sugeridos: el primero es el del vínculo del producto, si lo tiene. */
  targets: SplitTargetOption[];
  /** El resto del catálogo, para buscar cualquier producto al escribir. */
  catalog?: SplitTargetOption[];
  /** Lotes de la caja con stock vendible. */
  lots: StockLot[];
  /** Los lotes están viniendo: el formulario guarda su lugar. */
  esperando?: boolean;
  /** La caja tiene vínculo: mientras viene no se pide elegir. */
  vinculado?: boolean;
  initialLotId?: string;
  online: boolean;
  onSubmit: (input: SplitRequest) => Promise<void>;
  onClose: () => void;
  /** Ventas (SISTEMA-137): abrir en una presentación que todavía no existe. */
  onCrearOtra?: () => void;
  /** Lo que se escribe en "Abrir en", para buscar en el servidor. */
  onQueryChange?: AlEscribir;
}) {
  const [lotId, setLotId] = useState(initialLotId ?? lots[0]?.id ?? "");
  const [boxes, setBoxes] = useState(1);
  const [targetId, setTargetId] = useState(targets[0]?.id ?? "");
  const [factorText, setFactorText] = useState(
    targets[0]?.factor ? String(targets[0].factor) : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Con conexión los lotes llegan del servidor después de abrir.
  const primerLote = lots[0]?.id;
  useEffect(() => {
    if (!lotId && primerLote) setLotId(primerLote);
  }, [primerLote]); // eslint-disable-line react-hooks/exhaustive-deps
  // Con conexión el sugerido llega del servidor después de abrir: se elige
  // solo mientras no se haya elegido otro.
  const sugerido = targets[0];
  useEffect(() => {
    if (targetId || !sugerido) return;
    setTargetId(sugerido.id);
    setFactorText(sugerido.factor ? String(sugerido.factor) : "");
  }, [sugerido]); // eslint-disable-line react-hooks/exhaustive-deps
  const pending = useRef(false);
  // Un mismo intento (lote, cantidad y destino) reusa su clave: reintentar tras
  // perder la respuesta no abre las cajas dos veces.
  const requests = useRef(new Map<string, string>());
  const lot = lots.find((item) => item.id === lotId);
  const target = [...targets, ...catalog].find((item) => item.id === targetId);
  const factor = Number(factorText);
  const factorValid = Number.isInteger(factor) && factor >= 2 && factor <= 1000;
  const maximum = lot?.sellableQuantity ?? 0;
  const boxesValid = !!lot && boxes >= 1 && boxes <= maximum;
  const valid = boxesValid && !!target && factorValid;
  const close = () => {
    if (!pending.current) onClose();
  };
  return (
    <PayableDialog title="Abrir cajas" onClose={close}>
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <PackageOpen size={18} className="text-teal-700" aria-hidden />
        <span>
          Caja: <strong className="text-slate-800">{boxName}</strong>
        </span>
      </p>
      {onCrearOtra && (
        <p className="mt-1 text-sm text-slate-500">
          ¿La querés vender de otra forma (ej. por unidad)?{" "}
          <button
            type="button"
            className="text-teal-700 underline-offset-2 hover:underline"
            onClick={onCrearOtra}
          >
            <span className="text-sm font-medium">Crear otra presentación</span>
          </button>
        </p>
      )}
      {lots.length || esperando ? (
        <div className={lots.length ? undefined : "invisible"}>
          <div className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_10rem]">
            <div className="text-sm text-slate-600">
              <span aria-hidden>Abrir en</span>
              <SearchableSaleSelect
                label="Abrir en"
                value={targetId}
                options={catalog.map((item) => ({
                  value: item.id,
                  label: item.label,
                }))}
                initialOptions={targets.map((item) => ({
                  value: item.id,
                  label: item.label,
                }))}
                maxResults={50}
                {...(onQueryChange ? { onQueryChange } : {})}
                onChange={(value) => {
                  setTargetId(value);
                  const known = [...targets, ...catalog].find(
                    (item) => item.id === value,
                  );
                  setFactorText(known?.factor ? String(known.factor) : "");
                }}
                placeholder="Buscá en tu catálogo (ej. blíster x10, shampoo)"
                floatingOptions
              />
            </div>
            <label className="block text-sm text-slate-600">
              Unidades por caja
              <input
                className={`${field} mt-1 text-center tabular-nums`}
                inputMode="numeric"
                aria-label="Unidades por caja"
                placeholder="Ej. 10"
                value={factorText}
                onChange={(event) => setFactorText(event.target.value)}
              />
            </label>
          </div>
          <div className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_10rem]">
            <ProductFilterSelect
              label="Lote"
              icon={<Package size={18} />}
              value={lotId}
              options={lots.map((item) => ({
                value: item.id,
                label: `${item.number} · ${item.sellableQuantity} ${
                  item.sellableQuantity === 1 ? "caja" : "cajas"
                }${item.expiresAt ? ` · vence ${item.expiresAt.slice(5, 7)}/${item.expiresAt.slice(0, 4)}` : ""}`,
              }))}
              onChange={(value) => {
                setLotId(value);
                setBoxes(1);
              }}
            />
            <label className="block text-sm text-slate-600">
              Cajas a abrir
              <div className="mt-1 flex items-center gap-1">
                <button
                  type="button"
                  className={`${secondary} w-10 shrink-0 px-0`}
                  aria-label="Una caja menos"
                  disabled={boxes <= 1}
                  onClick={() => setBoxes(boxes - 1)}
                >
                  <Minus size={15} />
                </button>
                <input
                  className={`${field} text-center tabular-nums`}
                  inputMode="numeric"
                  aria-label="Cajas a abrir"
                  value={boxes}
                  onChange={(event) =>
                    setBoxes(
                      Math.max(0, Math.trunc(Number(event.target.value) || 0)),
                    )
                  }
                />
                <button
                  type="button"
                  className={`${secondary} w-10 shrink-0 px-0`}
                  aria-label="Una caja más"
                  disabled={boxes >= maximum}
                  onClick={() => setBoxes(boxes + 1)}
                >
                  <Plus size={15} />
                </button>
              </div>
            </label>
          </div>
        </div>
      ) : (
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          No hay cajas para abrir en esta sucursal (sin stock o vencidas).
        </p>
      )}
      {/* El aviso y el resultado miden lo mismo: la ventana no crece. */}
      {!lot && esperando ? <div className="mt-4 h-[3.625rem]" /> : null}
      {lot &&
        (valid && target ? (
          <SplitPreview
            boxName={boxName}
            targetName={target.label}
            lot={lot}
            boxes={boxes}
            factor={factor}
          />
        ) : (
          <p
            aria-live="polite"
            className={`${vinculado && !targets.length ? "aparece-si-tarda" : ""} mt-4 flex min-h-[3.625rem] items-center rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800`}
          >
            {!target
              ? "Elegí en qué presentación abrir la caja."
              : !factorValid
                ? "Indicá cuántas unidades trae cada caja (de 2 a 1000)."
                : `Elegí entre 1 y ${maximum} ${maximum === 1 ? "caja" : "cajas"}.`}
          </p>
        ))}
      {!online && (
        <p className="mt-3 text-sm text-slate-600">
          Sin conexión: se guarda en la PC, el stock cambia ya y se manda solo
          al volver internet.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      <footer className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          className={secondary}
          disabled={busy}
          onClick={close}
        >
          Cancelar
        </button>
        <button
          type="button"
          className={primary}
          disabled={!valid || busy}
          onClick={async () => {
            if (pending.current || !lot || !target) return;
            const key = `${lot.id}:${boxes}:${target.id}:${factor}`;
            const requestId = requests.current.get(key) ?? crypto.randomUUID();
            requests.current.set(key, requestId);
            pending.current = true;
            setBusy(true);
            setError("");
            try {
              await onSubmit({
                requestId,
                lotId: lot.id,
                boxes,
                targetProductId: target.id,
                factor,
              });
            } catch (cause) {
              setError(
                cause instanceof Error
                  ? cause.message
                  : "No se pudieron abrir las cajas.",
              );
            } finally {
              pending.current = false;
              setBusy(false);
            }
          }}
        >
          <PackageOpen size={16} />
          {busy
            ? "Abriendo…"
            : `Abrir ${boxes === 1 ? "1 caja" : `${boxes} cajas`}`}
        </button>
      </footer>
    </PayableDialog>
  );
}

/** Qué sale y qué entra al abrir, con el lote que se conserva. */
function SplitPreview({
  boxName,
  targetName,
  lot,
  boxes,
  factor,
}: {
  boxName: string;
  targetName: string;
  lot: StockLot;
  boxes: number;
  factor: number;
}) {
  const vence = lot.expiresAt
    ? `vence ${lot.expiresAt.slice(5, 7)}/${lot.expiresAt.slice(0, 4)}`
    : "sin vencimiento";
  const badge =
    "shrink-0 rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums";
  return (
    <div
      aria-live="polite"
      className="mt-4 rounded-lg border border-teal-100 bg-teal-50/50 px-3 py-2"
    >
      <p className="sr-only">
        {splitSummary(boxName, targetName, lot, boxes, factor)}
      </p>
      <div aria-hidden className="flex min-w-0 items-center gap-2 text-sm">
        <span
          className={`${badge} bg-white text-slate-700 ring-1 ring-slate-200`}
        >
          −{boxes}
        </span>
        <span className="min-w-0 truncate text-slate-700" title={boxName}>
          {boxName}
        </span>
        <ArrowRight size={15} className="shrink-0 text-teal-600" />
        <span className={`${badge} bg-teal-700 text-white`}>
          +{boxes * factor}
        </span>
        <span className="min-w-0 truncate text-slate-800" title={targetName}>
          {targetName}
        </span>
      </div>
      <p aria-hidden className="mt-1 text-xs text-slate-500">
        {nombreDelLote(lot.number)} · {vence} · se conserva
      </p>
    </div>
  );
}

/**
 * «Abrir caja» en la tarjeta del producto elegido en Ventas (SISTEMA-137,
 * pedido del usuario: vender por blíster o por unidad). Chica, como
 * «Prospecto», para no cambiar el armado de la tarjeta. Abre el mismo diálogo
 * de Inventario: abrir sigue siendo algo que decide el operador.
 */
export function AbrirCajaPastilla({
  destino,
  texto = "Abrir caja",
  cortar = false,
  onClick,
}: {
  /** En qué se abre según el vínculo («Actron blíster x10»). */
  destino: string;
  /** «Cortar blíster» cuando lo que se abre es un blíster. */
  texto?: string;
  /** Un blíster se corta: tijera en vez de caja abierta. */
  cortar?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={`${texto} en ${destino} para venderlo así`}
      onClick={onClick}
      className={chipAccion}
    >
      {cortar ? (
        <Scissors size={13} aria-hidden />
      ) : (
        <PackageOpen size={13} aria-hidden />
      )}
      {/* La letra va en el span: `button { font: inherit }` le gana a la
          clase puesta en el botón (diseno-sistema). */}
      <span className={chipTexto}>{texto}</span>
    </button>
  );
}

/**
 * El diálogo armado para un producto: en qué se puede abrir (el vínculo
 * primero), sus lotes vendibles y la llamada a la API. Se usa desde
 * Inventario, Productos y Ventas.
 */
export function ProductSplitDialog({
  token,
  organizationId,
  branchId,
  product,
  products,
  stock,
  initialLotId,
  onDone,
  onClose,
  onCrearOtra,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  product: CatalogProduct;
  products: readonly CatalogProduct[];
  stock: readonly StockLot[];
  initialLotId?: string;
  onCrearOtra?: () => void;
  /** El producto en que se abrió va aparte: Ventas lo deja elegido. */
  onDone: (message: string, targetProductId: string) => void;
  onClose: () => void;
}) {
  // Con conexión (SISTEMA-180) la pantalla no tiene el catálogo entero: el
  // producto vinculado, los de nombre parecido y lo que se busca vienen del
  // servidor. Sin conexión, lo de la PC.
  const conocidos = useProductosConocidos({
    token,
    organizationId,
    branchId,
    locales: products,
  });
  const { asegurar, buscar } = conocidos;
  const base = splitBaseName(product.name);
  useEffect(() => {
    asegurar([product.splitTargetProductId]);
    if (base) buscar(base);
  }, [asegurar, buscar, product.splitTargetProductId, base]);
  const universo = conocidos.productos;
  const { lotes, esperando } = useLotesDelProducto({
    token,
    organizationId,
    branchId,
    productId: product.id,
    locales: stock,
  });
  const targets = useMemo(
    () => splitTargetOptions(product, universo),
    [product, universo],
  );
  const catalog = useMemo(
    () =>
      universo
        .filter((p) => p.id !== product.id && p.active)
        .map((p) => ({ id: p.id, label: productLabel(p), factor: null })),
    [universo, product.id],
  );
  return (
    <SplitBoxesDialog
      {...(conocidos.enLinea ? { onQueryChange: buscar } : {})}
      boxName={productLabel(product)}
      targets={targets}
      catalog={catalog}
      lots={splittableLots(lotes, product.id)}
      esperando={esperando}
      vinculado={Boolean(product.splitTargetProductId)}
      initialLotId={initialLotId}
      online={typeof navigator === "undefined" || navigator.onLine}
      onClose={onClose}
      onCrearOtra={onCrearOtra}
      onSubmit={async (input) => {
        const result = await splitBoxes(token, organizationId, branchId, input);
        const label =
          [...targets, ...catalog].find(
            (item) => item.id === input.targetProductId,
          )?.label ?? "";
        const cajas = result.boxes === 1 ? "1 caja" : `${result.boxes} cajas`;
        onDone(
          result.enLaPc
            ? `Guardado en la PC: ${cajas} abiertas (+${result.units} ${label}). Se manda al volver la conexión.`
            : `Se abrieron ${cajas}: +${result.units} ${label}.`,
          input.targetProductId,
        );
      }}
    />
  );
}

const pesos = (minor: bigint) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );

/**
 * Abrir una caja que todavía no tiene en qué abrirse (SISTEMA-137, desde
 * Ventas; pedido del usuario: "si quiero abrir ahora y vender, tiene que crear
 * y después vender"). Propone el blíster o la unidad con el mismo nombre y el
 * precio de la caja repartido; al confirmar, la API crea el producto, lo
 * vincula a la caja y abre las cajas en un solo paso. Necesita conexión.
 */
export function AbrirEnNuevaDialog({
  token,
  organizationId,
  branchId,
  product,
  stock,
  online = typeof navigator === "undefined" || navigator.onLine,
  tipoInicial = "BLISTER",
  onUsarExistente,
  onDone,
  onClose,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  product: CatalogProduct;
  stock: readonly StockLot[];
  online?: boolean;
  /** Si la caja ya se abre en blíster, se propone la unidad. */
  tipoInicial?: "BLISTER" | "UNIT";
  /** Hay otra presentación cargada: abrir ahí con el diálogo de siempre. */
  onUsarExistente?: () => void;
  onDone: (message: string, targetProductId: string) => void;
  onClose: () => void;
}) {
  const { lotes, esperando } = useLotesDelProducto({
    token,
    organizationId,
    branchId,
    productId: product.id,
    locales: stock,
  });
  const lots = splittableLots(lotes, product.id);
  const inicial = presentacionNueva(product, tipoInicial);
  const [tipo, setTipo] = useState<"BLISTER" | "UNIT">(tipoInicial);
  const [name, setName] = useState(product.name);
  const [presentation, setPresentation] = useState(inicial.presentation);
  const [factorText, setFactorText] = useState(
    inicial.factor ? String(inicial.factor) : "",
  );
  // Recargo sobre el precio repartido: vender suelto suele salir más caro.
  const [modoRecargo, setModoRecargo] = useState<"%" | "$">("%");
  const [recargoText, setRecargoText] = useState("");
  const [lotId, setLotId] = useState(lots[0]?.id ?? "");
  // Con conexión los lotes llegan del servidor después de abrir.
  const primerLote = lots[0]?.id;
  useEffect(() => {
    if (!lotId && primerLote) setLotId(primerLote);
  }, [primerLote]); // eslint-disable-line react-hooks/exhaustive-deps
  const [boxes, setBoxes] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const requests = useRef(new Map<string, string>());
  const lot = lots.find((item) => item.id === lotId);
  const factor = Number(factorText);
  const factorValid = Number.isInteger(factor) && factor >= 2 && factor <= 1000;
  // Un blíster también se abre (en unidades), sobre la misma base de la caja.
  const esBlister = product.saleUnit === "BLISTER";
  const envase = esBlister ? "blíster" : "caja";
  const origen = origenDelPrecio(product);
  const base = origen.base;
  const repartido = factorValid
    ? precioFraccionado(base, origen.divisor * factor, origen.markupBps)
    : null;
  const recargoLeido = recargoText.trim() ? parsePrice(recargoText) : "0";
  const markupBps =
    recargoLeido === null || repartido === null
      ? null
      : recargoEnBps(modoRecargo, Number(recargoLeido), repartido);
  const markupValid =
    markupBps !== null && markupBps >= 0 && markupBps <= 1_000_000;
  const precioFinal =
    factorValid && markupValid
      ? precioFraccionado(
          base,
          origen.divisor * factor,
          recargoCombinado(origen.markupBps, markupBps),
        )
      : null;
  const maximum = lot?.sellableQuantity ?? 0;
  const valid =
    online &&
    !!lot &&
    boxes >= 1 &&
    boxes <= maximum &&
    factorValid &&
    base > 0n &&
    markupValid &&
    name.trim().length >= 2;
  const destino = [name.trim(), presentation.trim()]
    .filter(Boolean)
    .join(" · ");
  // Cambiar el tipo o lo que trae la caja vuelve a proponer presentación y
  // precio; lo escrito a mano en el nombre se respeta.
  const proponer = (nuevoTipo: "BLISTER" | "UNIT", nuevoFactor?: number) => {
    const propuesta = presentacionNueva(product, nuevoTipo, nuevoFactor);
    setPresentation(propuesta.presentation);
    if (nuevoFactor === undefined)
      setFactorText(propuesta.factor ? String(propuesta.factor) : "");
  };
  const close = () => {
    if (!pending.current) onClose();
  };
  const tipoBoton = (activo: boolean) =>
    `inline-flex h-9 flex-1 items-center justify-center rounded-md px-3 ${
      activo
        ? "bg-white text-teal-800 shadow-sm ring-1 ring-slate-200"
        : "text-slate-600 hover:text-teal-800"
    }`;
  return (
    <PayableDialog
      title={
        esBlister
          ? "Cortar blíster para vender suelto"
          : "Abrir caja para vender suelto"
      }
      onClose={close}
    >
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <PackageOpen size={18} className="text-teal-700" aria-hidden />
        <span>
          {esBlister ? "Blíster" : "Caja"}:{" "}
          <strong className="text-slate-800">{productLabel(product)}</strong>
        </span>
      </p>
      <p className="mt-1 text-sm text-slate-500">
        {product.splitTargetProductId
          ? "Se crea la presentación y se abre; la caja se sigue abriendo como siempre en la de su vínculo."
          : `Todavía no tiene en qué abrirse: se crea la presentación, queda vinculada ${esBlister ? "al blíster y se corta" : "a la caja y se abre"}.`}
        {onUsarExistente && (
          <>
            {" "}
            <button
              type="button"
              className="text-teal-700 underline-offset-2 hover:underline"
              onClick={onUsarExistente}
            >
              <span className="text-sm font-medium">Ya la tengo cargada</span>
            </button>
          </>
        )}
      </p>
      {lots.length || esperando ? (
        <div className={lots.length ? undefined : "invisible"}>
          <div
            role="group"
            aria-label="Vender por"
            hidden={esBlister}
            className="mt-4 flex gap-1 rounded-lg bg-slate-100 p-1"
          >
            {(
              [
                ["BLISTER", "Por blíster"],
                ["UNIT", "Por unidad"],
              ] as const
            ).map(([valor, etiqueta]) => (
              <button
                key={valor}
                type="button"
                aria-pressed={tipo === valor}
                className={tipoBoton(tipo === valor)}
                onClick={() => {
                  setTipo(valor);
                  proponer(valor);
                }}
              >
                <span className="text-sm font-medium">{etiqueta}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_12rem]">
            <label className="block text-sm text-slate-600">
              Nombre
              <input
                className={`${field} mt-1`}
                value={name}
                maxLength={200}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="block text-sm text-slate-600">
              Presentación
              <input
                className={`${field} mt-1`}
                value={presentation}
                maxLength={200}
                onChange={(event) => setPresentation(event.target.value)}
              />
            </label>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-slate-600">
              {tipo === "BLISTER"
                ? "Blísteres por caja"
                : `Unidades por ${envase}`}
              <input
                className={`${field} mt-1 text-center tabular-nums`}
                inputMode="numeric"
                placeholder="Ej. 2"
                value={factorText}
                onChange={(event) => {
                  setFactorText(event.target.value);
                  const valor = Number(event.target.value);
                  if (Number.isInteger(valor) && valor >= 2)
                    proponer(tipo, valor);
                }}
              />
            </label>
            <div className="text-sm text-slate-600">
              <span id="recargo-suelto">Recargo por vender suelto</span>
              <div className="mt-1 flex gap-1">
                <div
                  role="group"
                  aria-label="Recargo en"
                  className="flex shrink-0 rounded-lg bg-slate-100 p-0.5"
                >
                  {(["%", "$"] as const).map((modo) => (
                    <button
                      key={modo}
                      type="button"
                      aria-pressed={modoRecargo === modo}
                      className={`w-9 rounded-md ${
                        modoRecargo === modo
                          ? "bg-white text-teal-800 shadow-sm ring-1 ring-slate-200"
                          : "text-slate-500 hover:text-teal-800"
                      }`}
                      onClick={() => setModoRecargo(modo)}
                    >
                      <span className="text-sm font-semibold">{modo}</span>
                    </button>
                  ))}
                </div>
                <input
                  className={`${field} text-right tabular-nums`}
                  inputMode="decimal"
                  aria-labelledby="recargo-suelto"
                  placeholder={modoRecargo === "%" ? "Ej. 10" : "Ej. 500"}
                  value={recargoText}
                  onChange={(event) => setRecargoText(event.target.value)}
                />
              </div>
            </div>
          </div>
          {base > 0n ? (
            repartido !== null && (
              <p
                aria-live="polite"
                className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-slate-600"
              >
                <span>
                  {esBlister ? "Blíster" : "Caja"} {pesos(origen.actual)} ÷{" "}
                  {factor} = {pesos(repartido)}
                  {modoRecargo === "$" && markupValid && markupBps > 0
                    ? ` · se guarda como ${(markupBps / 100).toLocaleString("es-AR")} %`
                    : ""}
                </span>
                {precioFinal !== null && (
                  <span>
                    {tipo === "BLISTER" ? "Blíster" : "Unidad"}:{" "}
                    <strong className="text-base text-teal-800 tabular-nums">
                      {pesos(precioFinal)}
                    </strong>
                  </span>
                )}
              </p>
            )
          ) : (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {esBlister ? "El blíster" : "La caja"} no tiene precio: cargalo en
              Productos antes de abrirlo.
            </p>
          )}
          {base > 0n && (
            <p className="mt-1 text-xs text-slate-500">
              {origen.conReferencia
                ? "Sigue a la caja: cuando se actualicen los precios, este también."
                : `${esBlister ? "El blíster" : "La caja"} tiene precio a mano: si lo cambiás, revisá también este en Productos.`}
            </p>
          )}
          <div className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_10rem]">
            <ProductFilterSelect
              label="Lote"
              icon={<Package size={18} />}
              value={lotId}
              options={lots.map((item) => ({
                value: item.id,
                label: `${item.number} · ${item.sellableQuantity} ${
                  item.sellableQuantity === 1
                    ? envase
                    : esBlister
                      ? "blísteres"
                      : "cajas"
                }${item.expiresAt ? ` · vence ${item.expiresAt.slice(5, 7)}/${item.expiresAt.slice(0, 4)}` : ""}`,
              }))}
              onChange={(value) => {
                setLotId(value);
                setBoxes(1);
              }}
            />
            <label className="block text-sm text-slate-600">
              {esBlister ? "Blísteres a cortar" : "Cajas a abrir"}
              <div className="mt-1 flex items-center gap-1">
                <button
                  type="button"
                  className={`${secondary} w-10 shrink-0 px-0`}
                  aria-label={`Un${esBlister ? "" : "a"} ${envase} menos`}
                  disabled={boxes <= 1}
                  onClick={() => setBoxes(boxes - 1)}
                >
                  <Minus size={15} />
                </button>
                <input
                  className={`${field} text-center tabular-nums`}
                  inputMode="numeric"
                  aria-label={
                    esBlister ? "Blísteres a cortar" : "Cajas a abrir"
                  }
                  value={boxes}
                  onChange={(event) =>
                    setBoxes(
                      Math.max(0, Math.trunc(Number(event.target.value) || 0)),
                    )
                  }
                />
                <button
                  type="button"
                  className={`${secondary} w-10 shrink-0 px-0`}
                  aria-label={`Un${esBlister ? "" : "a"} ${envase} más`}
                  disabled={boxes >= maximum}
                  onClick={() => setBoxes(boxes + 1)}
                >
                  <Plus size={15} />
                </button>
              </div>
            </label>
          </div>
          {lot && factorValid && boxes >= 1 && boxes <= maximum && (
            <SplitPreview
              boxName={productLabel(product)}
              targetName={destino}
              lot={lot}
              boxes={boxes}
              factor={factor}
            />
          )}
        </div>
      ) : (
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          No hay cajas para abrir en esta sucursal (sin stock o vencidas).
        </p>
      )}
      {!online && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Sin conexión no se puede crear la presentación. Probá cuando vuelva
          internet.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      <footer className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          className={secondary}
          disabled={busy}
          onClick={close}
        >
          Cancelar
        </button>
        <button
          type="button"
          className={primary}
          disabled={!valid || busy}
          onClick={async () => {
            if (pending.current || !lot) return;
            const cuerpo = {
              lotId: lot.id,
              boxes,
              factor,
              name: name.trim(),
              presentation: presentation.trim(),
              saleUnit: tipo,
              markupBps: markupBps ?? 0,
            };
            // Reintentar lo mismo reusa la clave: no se crea dos veces.
            const key = JSON.stringify(cuerpo);
            const requestId = requests.current.get(key) ?? crypto.randomUUID();
            requests.current.set(key, requestId);
            pending.current = true;
            setBusy(true);
            setError("");
            try {
              const hecho = await abrirEnPresentacionNueva(
                token,
                organizationId,
                branchId,
                { requestId, ...cuerpo },
              );
              const cajas =
                hecho.boxes === 1
                  ? `1 ${envase}`
                  : `${hecho.boxes} ${esBlister ? "blísteres" : "cajas"}`;
              onDone(
                `Se creó ${destino} y se ${esBlister ? (hecho.boxes === 1 ? "cortó" : "cortaron") : hecho.boxes === 1 ? "abrió" : "abrieron"} ${cajas}: +${hecho.units} para vender.`,
                hecho.targetProductId,
              );
            } catch (cause) {
              setError(
                cause instanceof Error
                  ? cause.message
                  : "No se pudo abrir la caja.",
              );
            } finally {
              pending.current = false;
              setBusy(false);
            }
          }}
        >
          <PackageOpen size={16} />
          {busy
            ? esBlister
              ? "Cortando…"
              : "Abriendo…"
            : esBlister
              ? "Crear y cortar"
              : "Crear y abrir"}
        </button>
      </footer>
    </PayableDialog>
  );
}

/**
 * La presentación en que se abre la caja, en la tarjeta de Ventas
 * (SISTEMA-137): «Blíster $ 4.305,00». Un clic pasa a venderla.
 */
export function PresentacionPastilla({
  etiqueta,
  precio,
  onClick,
}: {
  etiqueta: string;
  precio: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={`Vender ${etiqueta.toLowerCase()} (${precio})`}
      onClick={onClick}
      className={chipAccion}
    >
      <Package size={13} aria-hidden />
      <span className={chipTexto}>
        {etiqueta} {precio}
      </span>
    </button>
  );
}

export type OpcionSuelto = {
  clave: string;
  etiqueta: string;
  detalle: string;
  onClick: () => void;
};

/**
 * En tarjetas angostas (SISTEMA-137, pedido del usuario): la presentación
 * vinculada y «Abrir caja» van juntas en un botón «Suelto» que despliega las
 * opciones hacia arriba, para no sumar renglones a la tarjeta.
 */
export function VenderSueltoMenu({
  opciones,
  className = "",
}: {
  opciones: OpcionSuelto[];
  className?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const cerrarAfuera = (event: MouseEvent) => {
      if (!raiz.current?.contains(event.target as Node)) setAbierto(false);
    };
    const cerrarConEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAbierto(false);
    };
    document.addEventListener("mousedown", cerrarAfuera);
    document.addEventListener("keydown", cerrarConEscape);
    return () => {
      document.removeEventListener("mousedown", cerrarAfuera);
      document.removeEventListener("keydown", cerrarConEscape);
    };
  }, [abierto]);
  if (!opciones.length) return null;
  return (
    <span ref={raiz} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={abierto}
        title="Vender por blíster o por unidad"
        onClick={() => setAbierto(!abierto)}
        className={chipAccion}
      >
        <PackageOpen size={13} aria-hidden />
        <span className={chipTexto}>Suelto</span>
        <ChevronDown
          size={12}
          aria-hidden
          className={abierto ? "rotate-180" : ""}
        />
      </button>
      {abierto && (
        <span
          role="menu"
          className="absolute bottom-full left-0 z-30 mb-1 flex w-60 flex-col rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
        >
          {opciones.map((opcion) => (
            <button
              key={opcion.clave}
              type="button"
              role="menuitem"
              onClick={() => {
                setAbierto(false);
                opcion.onClick();
              }}
              className="flex flex-col items-start rounded-md px-2 py-1.5 text-left hover:bg-teal-50"
            >
              <span className="text-sm font-medium text-slate-800">
                {opcion.etiqueta}
              </span>
              <span className="text-xs text-slate-500">{opcion.detalle}</span>
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
