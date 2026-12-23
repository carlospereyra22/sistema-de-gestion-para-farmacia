import { useEffect, useRef, useState } from "react";
import { ExternalLink, Save } from "lucide-react";
import { Boton } from "./boton";
import { ListPriceInput } from "./list-price-input";
import { Pagination } from "./pagination";
import { StatusToast } from "./status-toast";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import { useTextosDelRubro } from "./lib/empresas";
import {
  getSinActualizar,
  type MedicamentoSinActualizar,
  type SinActualizar,
} from "./lib/precios-revisar-api";
import { saveListChanges } from "./lib/price-lists-api";

const POR_PAGINA = 10;
const money = (value: string | null) =>
  value === null
    ? "Sin precio"
    : new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: "ARS",
      }).format(Number(value) / 100);

/**
 * Medicamentos sin actualización automática (SISTEMA-165): estaban vinculados
 * a Precios de Remedios, que ya no se puede consultar. Conservan su precio; al
 * cargar otro quedan con precio a mano y salen de la lista.
 */
export function SinActualizarPanel({
  token,
  organizationId,
  onCambio,
}: {
  token: string;
  organizationId: string;
  onCambio: () => void;
}) {
  const [datos, setDatos] = useRecordado<SinActualizar>("sin-actualizar");
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{
    mensaje: string;
    variante: "success" | "error";
  }>();
  const [montos, setMontos] = useEnPantalla<Record<string, string | null>>(
    "sin-actualizar.montos",
    {},
  );
  const [page, setPage] = useEnPantalla("sin-actualizar.pagina", 1);
  const [busy, setBusy] = useState(false);
  const enCurso = useRef(false);
  const cargar = async () => {
    try {
      setDatos(await getSinActualizar(token, organizationId));
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudieron consultar los medicamentos sin actualizar.",
      );
    }
  };
  useEffect(() => {
    void cargar();
  }, [token, organizationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const guardar = async (medicamento: MedicamentoSinActualizar) => {
    const amountMinor = montos[medicamento.productId];
    if (enCurso.current || !amountMinor || !datos?.priceListId) return;
    enCurso.current = true;
    setBusy(true);
    try {
      await saveListChanges(
        token,
        organizationId,
        datos.priceListId,
        crypto.randomUUID(),
        [
          {
            productId: medicamento.productId,
            expectedMinor: medicamento.precioGeneralMinor,
            amountMinor,
          },
        ],
      );
      setToast({
        variante: "success",
        mensaje: `${medicamento.nombre}: precio guardado.`,
      });
      setMontos((actual) => {
        const siguiente = { ...actual };
        delete siguiente[medicamento.productId];
        return siguiente;
      });
      onCambio();
    } catch (cause) {
      setToast({
        variante: "error",
        mensaje:
          cause instanceof Error
            ? cause.message
            : "No se pudo guardar el precio.",
      });
    } finally {
      await cargar();
      enCurso.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800"
        >
          {error}
        </p>
      )}
      {datos && datos.productos.length > 0 && (
        <ListaSinActualizar
          productos={datos.productos}
          montos={montos}
          page={page}
          busy={busy}
          onPage={setPage}
          onMonto={(id, monto) =>
            setMontos((actual) => ({ ...actual, [id]: monto }))
          }
          onGuardar={(medicamento) => void guardar(medicamento)}
        />
      )}
      {toast && (
        <StatusToast
          message={toast.mensaje}
          variant={toast.variante}
          onClose={() => setToast(undefined)}
        />
      )}
    </>
  );
}

export function ListaSinActualizar({
  productos,
  montos,
  page,
  busy,
  onPage,
  onMonto,
  onGuardar,
}: {
  productos: MedicamentoSinActualizar[];
  montos: Record<string, string | null>;
  page: number;
  busy: boolean;
  onPage: (page: number) => void;
  onMonto: (productId: string, monto: string | null) => void;
  onGuardar: (medicamento: MedicamentoSinActualizar) => void;
}) {
  const t = useTextosDelRubro();
  const pages = Math.max(1, Math.ceil(productos.length / POR_PAGINA));
  const currentPage = Math.min(page, pages);
  return (
    <section
      aria-label={t("Medicamentos sin actualización automática")}
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <header className="border-b border-slate-100 px-4 py-3">
        <h3 className="text-base font-semibold text-slate-800">
          Sin actualización automática ({productos.length})
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          No están en el padrón oficial y el sistema no pudo tomar su precio.
          Conservan el último precio. Abrí «Ver precio», fijate que sea la misma
          presentación y cargá el nuevo: queda a mano y sale de esta lista.
        </p>
      </header>
      <ul className="divide-y divide-slate-100">
        {productos
          .slice((currentPage - 1) * POR_PAGINA, currentPage * POR_PAGINA)
          .map((medicamento) => {
            const monto = montos[medicamento.productId] ?? null;
            return (
              <li
                key={medicamento.productId}
                className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3"
              >
                <div className="min-w-0 flex-[1_1_280px]">
                  <p className="text-sm font-semibold text-slate-800">
                    {medicamento.nombre}
                  </p>
                  {medicamento.presentacion && (
                    <p className="text-sm text-slate-500">
                      {medicamento.presentacion}
                    </p>
                  )}
                  {medicamento.cambioPendiente && (
                    <p className="mt-1 text-sm text-amber-800">
                      Cambió de precio y todavía no se pudo leer. Se actualiza
                      solo en la próxima corrida; si lo vendés antes, mirá el
                      precio.
                    </p>
                  )}
                  {medicamento.link && (
                    <a
                      href={medicamento.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Ver precio de ${medicamento.nombre} en su ficha`}
                      className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:underline"
                    >
                      Ver precio <ExternalLink size={14} aria-hidden="true" />
                    </a>
                  )}
                </div>
                <div className="w-40 text-right">
                  <p className="text-sm font-semibold tabular-nums text-slate-800">
                    {money(medicamento.precioGeneralMinor)}
                  </p>
                  {medicamento.precioDesde && (
                    <p className="text-xs text-slate-500">
                      desde el{" "}
                      {new Date(medicamento.precioDesde).toLocaleDateString(
                        "es-AR",
                        {
                          timeZone: "America/Argentina/Buenos_Aires",
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                        },
                      )}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <ListPriceInput
                    name={medicamento.nombre}
                    amount={monto}
                    disabled={busy}
                    onChange={(valor) => onMonto(medicamento.productId, valor)}
                  />
                  <Boton
                    variante="suave"
                    icono={<Save size={15} />}
                    disabled={
                      busy ||
                      !monto ||
                      monto === "0" ||
                      monto === medicamento.precioGeneralMinor
                    }
                    onClick={() => onGuardar(medicamento)}
                  >
                    Guardar
                  </Boton>
                </div>
              </li>
            );
          })}
      </ul>
      {productos.length > POR_PAGINA && (
        <div className="border-t border-slate-100 p-3">
          <Pagination
            total={productos.length}
            currentPage={currentPage}
            totalPages={pages}
            noun={t("medicamentos")}
            label={t("Páginas de medicamentos sin actualización automática")}
            onChange={onPage}
          />
        </div>
      )}
    </section>
  );
}
