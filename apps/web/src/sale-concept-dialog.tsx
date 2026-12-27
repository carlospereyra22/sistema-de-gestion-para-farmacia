import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ALICUOTAS_IVA,
  NOMBRE_DE_ALICUOTA,
  type AlicuotaIva,
} from "@gestion/fiscal";
import { Plus, ReceiptText, Save, X } from "lucide-react";
import { Boton } from "./boton";
import { parseConceptAmount } from "./lib/concept-amount";
import {
  CONCEPTO_COMUN,
  conceptDescription,
  conceptStorageKey,
  readConcepts,
  saveConcept,
  type ConceptoGuardado,
} from "./lib/saved-sale-concepts";
import { ProductFilterSelect } from "./product-filter-select";
import { SavedConceptSearch } from "./saved-concept-search";
import { field, PayableDialog } from "./supplier-payables/dialog";

const etiqueta = "block text-sm font-medium text-slate-700";

export function SaleConceptDialog({
  onClose,
  onAdd,
  organizationId,
  userKey,
  conIva,
}: {
  organizationId: string;
  userKey: string;
  /** La empresa es inscripta: sus facturas dicen el IVA de cada renglón. */
  conIva: boolean;
  onClose: () => void;
  onAdd: (concept: ConceptoGuardado & { unitPriceMinor: number }) => void;
}) {
  const [concepto, setConcepto] = useState<ConceptoGuardado>({
    description: "",
    ...CONCEPTO_COMUN,
  });
  const [amount, setAmount] = useState("");
  const descripcion = useRef<HTMLInputElement>(null);
  const priceInput = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState<ConceptoGuardado[]>([]);
  const [saveMessage, setSaveMessage] = useState("");
  const storageKey = conceptStorageKey(organizationId, userKey);
  useEffect(() => {
    try {
      setSaved(readConcepts(window.localStorage, storageKey));
    } catch {
      setSaved([]);
      setSaveMessage(
        "No se pudieron leer los guardados. Podés cargar el concepto manualmente.",
      );
    }
  }, [storageKey]);
  // La ventana, al abrirse, deja el foco en su botón de cerrar.
  useEffect(() => descripcion.current?.focus(), []);
  const cambiar = (cambio: Partial<ConceptoGuardado>) => {
    setConcepto((antes) => ({ ...antes, ...cambio }));
    setSaveMessage("");
  };
  const unitPriceMinor = parseConceptAmount(amount);
  const description = conceptDescription(concepto.description);
  const guardar = () => {
    try {
      setSaved(saveConcept(window.localStorage, storageKey, concepto));
      setSaveMessage("Guardado en este navegador.");
      priceInput.current?.focus();
    } catch {
      setSaveMessage(
        "No se pudo guardar. Podés continuar la venta sin guardarlo.",
      );
    }
  };
  return createPortal(
    <PayableDialog
      title="Agregar concepto"
      icono={<ReceiptText size={20} />}
      onClose={onClose}
    >
      <p className="text-sm text-slate-500">
        Para cobrar algo que no está en el catálogo. Sale en el comprobante y no
        descuenta stock.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (description && unitPriceMinor !== undefined)
            onAdd({ ...concepto, description, unitPriceMinor });
        }}
        className="mt-5 space-y-4"
      >
        {saved.length > 0 && (
          <SavedConceptSearch
            items={saved}
            onSelect={(elegido) => {
              cambiar(elegido);
              priceInput.current?.focus();
              priceInput.current?.select();
            }}
          />
        )}
        <div>
          <label htmlFor="concept-description" className={etiqueta}>
            Descripción
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              ref={descripcion}
              id="concept-description"
              required
              minLength={3}
              maxLength={160}
              value={concepto.description}
              onChange={(event) => cambiar({ description: event.target.value })}
              placeholder="Ej. Consulta, baño o artículo fuera de catálogo"
              className={`${field} flex-1`}
            />
            <Boton
              variante="suave"
              icono={<Save size={15} />}
              ayuda="Lo recuerda en este navegador para las próximas ventas."
              disabled={!description}
              onClick={guardar}
            >
              Guardar
            </Boton>
          </div>
          {saveMessage && (
            <p role="status" className="mt-1.5 text-sm text-slate-500">
              {saveMessage}
            </p>
          )}
        </div>
        <div
          className={`grid gap-4 ${conIva ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
        >
          <label className={etiqueta}>
            Precio por unidad ($)
            <input
              ref={priceInput}
              required
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="Ej. 1500,00"
              className={`${field} mt-1.5 font-normal`}
            />
          </label>
          <div className={etiqueta}>
            Qué es
            <div className="mt-1.5 font-normal">
              <ProductFilterSelect
                compact
                flotante
                label="Qué es"
                icon={null}
                value={concepto.isService ? "SERVICIO" : "PRODUCTO"}
                options={[
                  { value: "PRODUCTO", label: "Producto" },
                  { value: "SERVICIO", label: "Servicio" },
                ]}
                onChange={(valor) =>
                  cambiar({ isService: valor === "SERVICIO" })
                }
              />
            </div>
          </div>
          {conIva && (
            <div className={etiqueta}>
              IVA
              <div className="mt-1.5 font-normal">
                <ProductFilterSelect
                  compact
                  flotante
                  label="IVA"
                  icon={null}
                  value={concepto.vatRate}
                  options={ALICUOTAS_IVA.map((value) => ({
                    value,
                    label: NOMBRE_DE_ALICUOTA[value],
                  }))}
                  onChange={(valor) =>
                    cambiar({ vatRate: valor as AlicuotaIva })
                  }
                />
              </div>
            </div>
          )}
        </div>
        <p className="text-sm text-slate-500">
          {conIva && "El precio ya incluye el IVA. "}La cantidad se cambia en la
          venta.
        </p>
        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
          <Boton icono={<X size={15} />} onClick={onClose}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            variante="primario"
            icono={<Plus size={15} />}
            disabled={!description || unitPriceMinor === undefined}
          >
            Agregar a la venta
          </Boton>
        </footer>
      </form>
    </PayableDialog>,
    document.body,
  );
}
