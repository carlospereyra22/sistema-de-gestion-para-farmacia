import { useEffect, useRef, useState } from "react";
import { nombreDelTipo } from "@gestion/fiscal";
import {
  Eye,
  FileCheck2,
  FlaskConical,
  Printer,
  RefreshCw,
} from "lucide-react";
import { Aviso } from "./alta-fiscal-autorizacion";
import { Boton } from "./boton";
import { ConfirmarConResumen } from "./confirmar-con-resumen";
import { StatusLabel, type StatusTone } from "./data-table";
import { Espera } from "./espera";
import { avisoDePausa, type ContextoFiscal } from "./lib/alta-fiscal";
import { fiscalTesting, type FiscalTrial } from "./lib/api";
import { printTicketFrame } from "./lib/browser-ticket-print";
import { formatearCuit } from "./lib/cuit";
import { fechaCorta, pesos } from "./lib/finanzas";
import { trialTicket } from "./lib/fiscal-trial-ticket";
import { formatearPunto, numeroDeComprobante } from "./lib/puntos-de-venta";
import { useRecordado } from "./lib/recordado";
import { usePage } from "./lib/use-page";
import { useReintento } from "./lib/use-reintento";
import { getVinculoArca } from "./lib/vinculo-arca-api";
import { Pagination } from "./pagination";
import { ProductFilterSelect } from "./product-filter-select";
import { SinRespuesta } from "./sin-respuesta";
import { PayableDialog } from "./supplier-payables/dialog";

const POR_PAGINA = 5;

const ESTADO: Record<FiscalTrial["status"], [texto: string, tono: StatusTone]> =
  {
    AUTHORIZED: ["Autorizada", "ok"],
    REJECTED: ["Rechazada", "danger"],
    HELD: ["Espera la caja", "warning"],
    QUEUED: ["Por enviar", "warning"],
    PENDING: ["En proceso", "warning"],
    UNCERTAIN: ["Falta confirmar", "warning"],
    REVIEW: ["En revisión", "warning"],
  };

const sinConfirmar = ({ status }: FiscalTrial) =>
  status === "PENDING" || status === "UNCERTAIN";

/**
 * Factura de $100 en la ARCA de prueba (SISTEMA-98): comprueba todo el camino
 * sin tocar ventas, stock ni caja.
 */
export function FacturaDePrueba({
  token,
  organizationId,
  vinculo,
  poner,
  tarea,
}: ContextoFiscal) {
  const [pruebas, setPruebas] =
    useRecordado<FiscalTrial[]>("facturas-de-prueba");
  const { fallo, setFallo, intento, reintentar } = useReintento();
  const puntos = vinculo.sucursales.filter(({ punto }) => punto !== null);
  const [elegido, setElegido] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [viendo, setViendo] = useState<FiscalTrial>();
  /** El mismo pedido si se reintenta: nunca hace dos facturas. */
  const pedido = useRef<string | undefined>(undefined);
  const sucursal =
    puntos.find(({ id }) => id === elegido) ??
    (puntos.length === 1 ? puntos[0] : undefined);
  useEffect(() => {
    let activo = true;
    fiscalTesting<FiscalTrial[]>(token, organizationId, "trials")
      .then((lista) => {
        if (activo) setPruebas(lista);
      })
      .catch(() => {
        if (activo) setFallo(true);
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, intento, setPruebas, setFallo]);
  const { current, totalPages, setPage, visible } = usePage(
    pruebas ?? [],
    POR_PAGINA,
    "facturacion.pruebas",
  );
  const enDuda = (pruebas ?? []).some(sinConfirmar);
  const emitir = async (punto: number) => {
    pedido.current ??= crypto.randomUUID();
    const prueba = await fiscalTesting<FiscalTrial>(
      token,
      organizationId,
      "trials",
      { requestId: pedido.current, point: punto, confirmHomologation: true },
    );
    setPruebas((lista = []) => [
      prueba,
      ...lista.filter(({ id }) => id !== prueba.id),
    ]);
    if (!sinConfirmar(prueba)) pedido.current = undefined;
    setPage(1);
    tarea.setAviso(
      prueba.status === "AUTHORIZED"
        ? {
            ok: true,
            texto: `ARCA autorizó la factura de prueba ${numeroDeComprobante(prueba.point, prueba.number!)}.`,
          }
        : {
            ok: false,
            texto: sinConfirmar(prueba)
              ? "ARCA todavía no confirmó la factura. Consultala en unos minutos: no se vuelve a enviar."
              : `ARCA rechazó la factura de prueba. ${prueba.detail ?? ""}`.trim(),
          },
    );
    // Autorizada, el alta queda terminada. Si falla la lectura, se ve al volver.
    const estado = await getVinculoArca(token, organizationId).catch(
      () => undefined,
    );
    if (estado) poner(estado);
  };
  return (
    <div className="space-y-5">
      <p className="text-sm leading-6 text-slate-600">
        Una factura de $100 a consumidor final, para comprobar que todo
        funciona. No tiene validez fiscal ni toca ventas, stock o caja.
      </p>
      {enDuda && (
        <Aviso titulo="Hay una prueba sin confirmar">
          Consultala en ARCA antes de hacer otra.
        </Aviso>
      )}
      <div className="flex flex-wrap items-end gap-3">
        {puntos.length > 1 && (
          <div className="w-full max-w-xs text-sm font-medium text-slate-700">
            <p>Sucursal</p>
            <div className="mt-1.5 font-normal">
              <ProductFilterSelect
                compact
                label="Sucursal"
                icon={null}
                value={elegido}
                options={[
                  { value: "", label: "Elegí una sucursal" },
                  ...puntos.map(({ id, nombre, punto }) => ({
                    value: id,
                    label: `${nombre} · punto ${formatearPunto(punto!)}`,
                  })),
                ]}
                onChange={(valor) => {
                  setElegido(valor);
                  pedido.current = undefined;
                }}
              />
            </div>
          </div>
        )}
        <Boton
          variante="primario"
          icono={<FlaskConical size={15} />}
          disabled={
            !sucursal || !pruebas || enDuda || Boolean(avisoDePausa(vinculo))
          }
          onClick={() => setConfirmando(true)}
        >
          Hacer una factura de prueba
        </Boton>
      </div>
      {fallo && !pruebas && (
        <SinRespuesta
          motivo="No se pudieron leer las pruebas anteriores."
          onReintentar={reintentar}
        />
      )}
      {!pruebas && !fallo && (
        <p className="text-sm text-slate-500">
          <Espera>Buscando las pruebas anteriores…</Espera>
        </p>
      )}
      {visible.length > 0 && (
        <section>
          <h4 className="text-sm font-semibold text-slate-900">
            Pruebas hechas
          </h4>
          <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {visible.map((prueba) => (
              <Prueba
                key={prueba.id}
                prueba={prueba}
                enviando={tarea.enviando}
                onVer={() => setViendo(prueba)}
                onConsultar={() =>
                  void tarea.hacer(async () => {
                    await fiscalTesting(
                      token,
                      organizationId,
                      `trials/${prueba.id}/reconcile`,
                      {},
                    );
                    setPruebas(
                      await fiscalTesting<FiscalTrial[]>(
                        token,
                        organizationId,
                        "trials",
                      ),
                    );
                    poner(await getVinculoArca(token, organizationId));
                  })
                }
              />
            ))}
          </ul>
          {totalPages > 1 && (
            <div className="mt-3">
              <Pagination
                compact
                total={pruebas!.length}
                currentPage={current}
                totalPages={totalPages}
                pageSize={POR_PAGINA}
                noun="pruebas"
                label="Páginas de pruebas"
                onChange={setPage}
              />
            </div>
          )}
        </section>
      )}
      {confirmando && sucursal && (
        <ConfirmarConResumen
          titulo="Hacer una factura de prueba"
          icono={<FlaskConical size={20} />}
          iconoDelBoton={<FlaskConical size={15} />}
          boton="Hacer la prueba"
          renglones={[
            ["Factura a nombre de", vinculo.perfil.razonSocial],
            ["CUIT", formatearCuit(vinculo.perfil.cuit)],
            ["Sucursal", sucursal.nombre],
            ["Punto de venta", formatearPunto(sucursal.punto!)],
            ["Importe", "$ 100,00 a consumidor final"],
          ]}
          onClose={() => setConfirmando(false)}
          onConfirm={() => emitir(sucursal.punto!)}
        >
          <p>
            Va a la ARCA de prueba: no tiene validez fiscal y no toca ventas,
            stock ni caja.
          </p>
        </ConfirmarConResumen>
      )}
      {viendo && (
        <VerPrueba prueba={viendo} onClose={() => setViendo(undefined)} />
      )}
    </div>
  );
}

function Prueba({
  prueba,
  enviando,
  onVer,
  onConsultar,
}: {
  prueba: FiscalTrial;
  enviando: boolean;
  onVer: () => void;
  onConsultar: () => void;
}) {
  const [texto, tono] = ESTADO[prueba.status];
  const { date } = prueba;
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
      <div className="min-w-0 flex-1 basis-56 text-sm">
        <p className="font-semibold tabular-nums text-slate-900">
          {nombreDelTipo(prueba.voucherType)}{" "}
          {prueba.number
            ? numeroDeComprobante(prueba.point, prueba.number)
            : `del punto ${formatearPunto(prueba.point)}`}
        </p>
        <p className="mt-0.5 text-slate-500">
          {fechaCorta(
            `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`,
          )}{" "}
          · {pesos(BigInt(prueba.totalMinor))}
        </p>
        {prueba.detail && prueba.status !== "AUTHORIZED" && (
          <p className="mt-1 break-words text-slate-600">{prueba.detail}</p>
        )}
      </div>
      <div className="min-w-32">
        <StatusLabel large tone={tono}>
          {texto}
        </StatusLabel>
      </div>
      {prueba.status === "AUTHORIZED" ? (
        <Boton icono={<Eye size={15} />} onClick={onVer}>
          Ver
        </Boton>
      ) : (
        sinConfirmar(prueba) && (
          <Boton
            icono={<RefreshCw size={15} />}
            disabled={enviando}
            onClick={onConsultar}
          >
            Consultar en ARCA
          </Boton>
        )
      )}
    </li>
  );
}

/** El ticket de la prueba, para mirarlo o imprimirlo. */
function VerPrueba({
  prueba,
  onClose,
}: {
  prueba: FiscalTrial;
  onClose: () => void;
}) {
  const marco = useRef<HTMLIFrameElement>(null);
  const [error, setError] = useState("");
  return (
    <PayableDialog
      title={`Factura de prueba ${numeroDeComprobante(prueba.point, prueba.number ?? 0)}`}
      icono={<FileCheck2 size={20} />}
      onClose={onClose}
    >
      <iframe
        ref={marco}
        title="Factura de homologación sin validez fiscal"
        srcDoc={trialTicket(prueba)}
        className="tema-claro h-[58dvh] w-full rounded-xl border border-slate-200 bg-white"
      />
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-800">
          {error}
        </p>
      )}
      <footer className="mt-4 flex justify-end">
        <Boton
          variante="primario"
          icono={<Printer size={15} />}
          onClick={() => {
            setError("");
            if (marco.current)
              printTicketFrame(marco.current).catch((causa: unknown) =>
                setError(
                  causa instanceof Error
                    ? causa.message
                    : "No se pudo imprimir.",
                ),
              );
          }}
        >
          Imprimir en 80 mm
        </Boton>
      </footer>
    </PayableDialog>
  );
}
