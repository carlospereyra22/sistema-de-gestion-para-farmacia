import { ChevronRight } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import {
  CellText,
  DataTable,
  DataTableCell,
  DataTableDetailRow,
  DataTableEmpty,
  DataTableEsperando,
  DataTableRow,
  StatusLabel,
  type DataTableColumn,
} from "./data-table";
import type { StockLot } from "./lib/api";
import { NO_SUPPLIER, lotHasSupplierRows } from "./lib/inventory-search";
import type { InventoryRow } from "./lib/inventory-products";
import { useTextosDelRubro } from "./lib/empresas";
import { inventoryProductDetail } from "./lib/inventory-search";
import { ProductLotsDetail } from "./product-lots-detail";
import { LotMetadataEditor } from "./record-maintenance";
import { useEnPantalla } from "./lib/en-pantalla";

// Según el lugar que le queda a la tabla al lado del formulario (SISTEMA-191):
// nunca se desplaza de costado. Primero lo vendible pasa abajo del stock;
// después se va la cantidad de lotes y, en el celular, el vencimiento y el estado
// quedan abajo del nombre.
const SIN_VENDIBLES = "@max-[48rem]:hidden";
const SIN_LOTES = "@max-[42rem]:hidden";
const SIN_ESTADO = "@max-[34rem]:hidden";

const columns: DataTableColumn[] = [
  { label: "Producto", className: "w-full" },
  { label: "Lotes", align: "center", className: `pl-2 ${SIN_LOTES}` },
  { label: "Stock", align: "right", className: "pl-2" },
  {
    label: "Vendibles",
    align: "right",
    className: `pl-2 ${SIN_VENDIBLES}`,
    hint: {
      title: "Vendibles",
      text: "Unidades disponibles para vender, sumando todos los lotes del producto. No incluye las vencidas.",
    },
  },
  { label: "Próx. venc.", className: SIN_ESTADO },
  { label: "Estado", className: SIN_ESTADO },
];

const lotButton =
  "lot-action rounded-lg border border-slate-200 bg-white font-medium text-slate-600 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 focus-visible:outline-2 focus-visible:outline-teal-600";

const lotActions =
  "flex flex-wrap items-center gap-1.5 @min-[42rem]:justify-end @min-[48rem]:flex-nowrap";

export function InventoryStockTable({
  rows,
  lotQuery,
  token,
  organizationId,
  branchId,
  done,
  onAdjust,
  onReceive,
  onReturn,
  onSplit,
  canSplit,
  onReceiveProduct,
  footer,
  esperando = 0,
  vacio = "",
}: {
  rows: InventoryRow[];
  /** Filas grises mientras llega la primera página (SISTEMA-194). */
  esperando?: number;
  /** Qué decir si no hay filas y no se está esperando nada. */
  vacio?: ReactNode;
  lotQuery: string;
  token: string;
  organizationId: string;
  branchId: string;
  done: () => void;
  // Sin el permiso, la acción no aparece (SISTEMA-216).
  onAdjust?: (lot: StockLot, supplierId?: string) => void;
  onReceive?: (lot: StockLot, supplierId?: string) => void;
  onReturn?: (lot: StockLot, supplierId?: string) => void;
  /** Abrir cajas (SISTEMA-103): sólo productos vinculados con stock vendible. */
  onSplit?: (lot: StockLot) => void;
  canSplit?: (lot: StockLot) => boolean;
  /**
   * Clic en un producto sin lotes (por ejemplo, uno recién cargado): lo deja
   * elegido en Recibir mercadería.
   */
  onReceiveProduct?: (productId: string) => void;
  footer?: ReactNode;
}) {
  const t = useTextosDelRubro();
  const conMovimientos = Boolean(onReceive ?? onAdjust ?? onReturn);
  const conAcciones = conMovimientos || Boolean(onSplit);
  // Al buscar por lote el detalle arranca abierto: estar en toggled significa
  // que el usuario lo cerró, igual que en Productos.
  const [toggled, setToggled] = useEnPantalla<ReadonlySet<string>>(
    "inventario.abiertos",
    () => new Set(),
  );
  const searchingLot = Boolean(lotQuery.trim());
  const toggle = (id: string) =>
    setToggled((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <DataTable
      label="Existencias por producto"
      columns={columns}
      large
      llena
      footer={footer}
    >
      {esperando && !rows.length ? (
        <DataTableEsperando filas={esperando} columnas={columns.length} />
      ) : null}
      {vacio && !esperando && !rows.length ? (
        <DataTableEmpty colSpan={columns.length}>{vacio}</DataTableEmpty>
      ) : null}
      {rows.map((row) => {
        const canExpand = row.lots.length > 0;
        const open =
          canExpand &&
          (searchingLot
            ? !toggled.has(row.productId)
            : toggled.has(row.productId));
        const lotsId = `inventario-lotes-${row.productId}`;
        const nextExpiry = row.leading?.expiresAt;
        const proximo = nextExpiry
          ? new Date(nextExpiry).toLocaleDateString("es-AR", {
              timeZone: "UTC",
            })
          : row.leading
            ? "Sin fecha"
            : "—";
        const estado = (
          <>
            <StatusLabel large tone={row.status.tone}>
              {row.status.label}
            </StatusLabel>
            {row.status.expiredLots ? (
              <span className="mt-0.5 block whitespace-nowrap text-sm text-rose-600">
                {row.status.expiredLots === 1
                  ? "1 lote vencido"
                  : `${row.status.expiredLots} lotes vencidos`}
              </span>
            ) : null}
          </>
        );
        return (
          <Fragment key={row.productId}>
            <DataTableRow
              onToggle={
                canExpand
                  ? () => toggle(row.productId)
                  : onReceiveProduct
                    ? () => onReceiveProduct(row.productId)
                    : undefined
              }
            >
              <DataTableCell>
                <span className="flex min-w-0 items-start gap-2">
                  {canExpand ? (
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={open ? lotsId : undefined}
                      aria-label={`${open ? "Ocultar" : "Ver"} lotes de ${row.name}`}
                      onClick={() => toggle(row.productId)}
                      className="mt-1 grid size-5 shrink-0 place-items-center rounded text-slate-400 hover:bg-teal-50 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-teal-600"
                    >
                      <ChevronRight
                        size={18}
                        className={`transition-transform ${open ? "rotate-90" : ""}`}
                      />
                    </button>
                  ) : (
                    <span aria-hidden="true" className="size-5 shrink-0" />
                  )}
                  <span className="min-w-0 break-words">
                    <CellText
                      large
                      primary={row.name}
                      secondary={inventoryProductDetail(
                        row.product,
                        t("Sin laboratorio"),
                      )}
                    />
                    <span className="mt-1 hidden text-sm @max-[34rem]:block">
                      {estado}
                      {row.leading ? (
                        <span className="mt-0.5 block text-slate-600">
                          Vence: {proximo}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </span>
              </DataTableCell>
              <DataTableCell
                align="center"
                numeric
                className={`pl-2 ${SIN_LOTES}`}
              >
                {row.lots.length + row.hiddenLots}
              </DataTableCell>
              <DataTableCell align="right" numeric className="pl-2">
                <span className="font-semibold text-slate-800">
                  {row.physical}
                </span>{" "}
                <span className="text-sm text-slate-500">un.</span>
                <span className="mt-0.5 hidden text-sm text-slate-500 @max-[48rem]:block">
                  {row.sellable} vendibles
                </span>
              </DataTableCell>
              <DataTableCell
                align="right"
                numeric
                className={`pl-2 ${SIN_VENDIBLES}`}
              >
                <span className="text-slate-700">{row.sellable}</span>
              </DataTableCell>
              <DataTableCell numeric className={SIN_ESTADO}>
                {proximo}
              </DataTableCell>
              <DataTableCell className={SIN_ESTADO}>{estado}</DataTableCell>
            </DataTableRow>
            {open ? (
              <DataTableDetailRow
                id={lotsId}
                colSpan={columns.length}
                sangria="pl-4 @min-[48rem]:pl-11"
              >
                <ProductLotsDetail
                  productName={row.name}
                  lots={row.lots}
                  hidden={row.hiddenLots}
                  actions={
                    !conAcciones
                      ? undefined
                      : (lot) => (
                          <span className={lotActions}>
                            {onAdjust ? (
                              <LotMetadataEditor
                                compact
                                token={token}
                                organizationId={organizationId}
                                branchId={branchId}
                                lot={lot}
                                reglas={row.product}
                                done={done}
                              />
                            ) : null}
                            {onSplit &&
                              lot.sellableQuantity > 0 &&
                              (canSplit?.(lot) ?? true) && (
                                <button
                                  type="button"
                                  aria-label={`Abrir cajas del lote ${lot.number} de ${row.name}`}
                                  onClick={() => onSplit(lot)}
                                  className={lotButton}
                                >
                                  Abrir cajas
                                </button>
                              )}
                            {lotHasSupplierRows(lot) ? null : (
                              <>
                                {onReceive ? (
                                  <button
                                    type="button"
                                    aria-label={`Recibir lote ${lot.number} de ${row.name}`}
                                    onClick={() => onReceive(lot)}
                                    className={lotButton}
                                  >
                                    Recibir
                                  </button>
                                ) : null}
                                {onAdjust ? (
                                  <button
                                    type="button"
                                    aria-label={`Ajustar lote ${lot.number} de ${row.name}`}
                                    onClick={() => onAdjust(lot)}
                                    className={lotButton}
                                  >
                                    Ajustar
                                  </button>
                                ) : null}
                                {onReturn ? (
                                  <button
                                    type="button"
                                    aria-label={`Devolver lote ${lot.number} de ${row.name}`}
                                    onClick={() => onReturn(lot)}
                                    className={lotButton}
                                  >
                                    Devolver
                                  </button>
                                ) : null}
                              </>
                            )}
                          </span>
                        )
                  }
                  supplierActions={
                    !conMovimientos
                      ? undefined
                      : (lot, supplier) => {
                          const origin = supplier
                            ? `${supplier.name}`
                            : "sin proveedor";
                          const supplierId = supplier?.id ?? NO_SUPPLIER;
                          return (
                            <span className={lotActions}>
                              {onReceive ? (
                                <button
                                  type="button"
                                  aria-label={`Recibir ${origin} lote ${lot.number} de ${row.name}`}
                                  onClick={() => onReceive(lot, supplierId)}
                                  className={lotButton}
                                >
                                  Recibir
                                </button>
                              ) : null}
                              {onAdjust ? (
                                <button
                                  type="button"
                                  aria-label={`Ajustar ${origin} lote ${lot.number} de ${row.name}`}
                                  onClick={() => onAdjust(lot, supplierId)}
                                  className={lotButton}
                                >
                                  Ajustar
                                </button>
                              ) : null}
                              {onReturn ? (
                                <button
                                  type="button"
                                  aria-label={`Devolver ${supplier ? `a ${supplier.name}` : "sin proveedor"} lote ${lot.number} de ${row.name}`}
                                  onClick={() => onReturn(lot, supplierId)}
                                  className={lotButton}
                                >
                                  Devolver
                                </button>
                              ) : null}
                            </span>
                          );
                        }
                  }
                />
              </DataTableDetailRow>
            ) : null}
          </Fragment>
        );
      })}
    </DataTable>
  );
}
