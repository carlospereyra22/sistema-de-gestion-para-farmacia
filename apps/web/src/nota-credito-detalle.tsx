import { useEffect, useState } from "react";
import {
  Boxes,
  FileMinus2,
  FileText,
  MessageSquareText,
  Printer,
  ReceiptText,
  RotateCcw,
  Undo2,
} from "lucide-react";

import { Boton } from "./boton";
import {
  AvisoDeDetalle,
  Dato,
  Datos,
  Marca,
  ProductosDeDetalle,
  RenglonDeDetalle,
  TotalFinal,
  VentanaDeDetalle,
} from "./detalle-piezas";
import {
  enviarNotaCredito,
  notasCreditoVenta,
  type NotaCredito,
  type NotasCreditoVenta,
} from "./lib/api";
import {
  comprobanteNota,
  estadoFiscal,
  estadoNota,
  mercaderiaNota,
  metodoDevolucion,
} from "./lib/nota-credito";
import { useUnaVez } from "./lib/una-vez";
import { useImpresionNota } from "./nota-credito-impresion";

const pesos = (minor: string | bigint) =>
  (Number(minor) / 100).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
  });
const fechaYHora = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", {
    hourCycle: "h23",
    dateStyle: "short",
    timeStyle: "short",
  });

const TONO_DE_MARCA = {
  bien: "verde",
  atencion: "ambar",
  error: "rojo",
  neutro: "gris",
} as const;

type Alcance = { token: string; organizationId: string; branchId: string };

/** «Nota interna 1A871C01» o el número de ARCA. */
const tituloDeNota = (nota: NotaCredito) => {
  const { texto, codigo } = comprobanteNota(nota);
  return texto === "Nota interna" ? `Nota interna ${codigo}` : texto;
};

/**
 * Detalle de una nota de crédito, con el mismo molde que el de una venta. Lo
 * abren Historial → Notas de crédito y la venta que la tiene (SISTEMA-211).
 */
export function DetalleDeNota({
  token,
  organizationId,
  branchId,
  nota,
  otras,
  onDevolverMas,
  onClose,
  onCambio,
}: Alcance & {
  nota: NotaCredito & { actorName?: string | null };
  /** La venta tiene más de una: se pasa de una a otra sin salir. */
  otras?: { notas: NotaCredito[]; onElegir: (id: string) => void };
  /** Queda algo sin devolver de la venta. */
  onDevolverMas?: () => void;
  onClose: () => void;
  /** Se envió o consultó en ARCA: hay que volver a pedirla. */
  onCambio: () => void;
}) {
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  const { imprimir, marco } = useImpresionNota({
    token,
    organizationId,
    branchId,
    onError: setError,
  });
  const correr = (accion: () => Promise<void>) =>
    void unaVez(async () => {
      setError("");
      try {
        await accion();
      } catch (causa) {
        setError(
          causa instanceof Error ? causa.message : "No se pudo completar.",
        );
      }
    });
  const comprobante = comprobanteNota(nota);
  const estado = estadoNota(nota);
  const mercaderia = mercaderiaNota(nota);
  const fiscal = nota.fiscal ? estadoFiscal(nota.fiscal) : null;
  const sinAutorizar = nota.fiscal && nota.fiscal.status !== "AUTHORIZED";
  // En revisión la resuelve el encargado: ni se reenvía ni se imprime.
  const enRevision = nota.fiscal?.status === "REVIEW";
  const enPlata = BigInt(nota.refundMinor) > 0n;
  const aCuenta = BigInt(nota.accountMinor) > 0n;
  return (
    <VentanaDeDetalle
      icono={<FileMinus2 size={20} />}
      titulo={tituloDeNota(nota)}
      marcas={
        nota.fiscal ? (
          <Marca tono={TONO_DE_MARCA[estado.tono]}>{estado.texto}</Marca>
        ) : null
      }
      subtitulo={
        <>
          {fechaYHora(nota.createdAt)}
          {nota.actorName ? ` · ${nota.actorName}` : ""} · Venta{" "}
          {nota.saleId.slice(0, 8).toUpperCase()}
        </>
      }
      onClose={() => {
        if (!enviando) onClose();
      }}
      pie={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {onDevolverMas ? (
            <Boton
              icono={<Undo2 size={15} />}
              disabled={enviando}
              onClick={onDevolverMas}
              className="sm:mr-auto"
            >
              Devolver otro producto
            </Boton>
          ) : null}
          {enRevision ? null : sinAutorizar ? (
            <Boton
              variante="suave"
              icono={<RotateCcw size={15} />}
              disabled={enviando}
              onClick={() =>
                correr(async () => {
                  await enviarNotaCredito(
                    token,
                    organizationId,
                    branchId,
                    nota.saleId,
                    nota.id,
                    nota.fiscal?.status === "REJECTED",
                  );
                  onCambio();
                })
              }
            >
              {nota.fiscal?.status === "REJECTED"
                ? "Volver a emitir"
                : "Consultar ARCA"}
            </Boton>
          ) : (
            <Boton
              variante="primario"
              icono={<Printer size={15} />}
              disabled={enviando}
              onClick={() => correr(() => imprimir(nota))}
            >
              Imprimir nota
            </Boton>
          )}
        </div>
      }
    >
      {error ? (
        <AvisoDeDetalle tono="mal" role="alert">
          {error}
        </AvisoDeDetalle>
      ) : null}
      {otras && otras.notas.length > 1 ? (
        <div
          role="group"
          aria-label="Notas de crédito de la venta"
          className="flex flex-wrap gap-2"
        >
          {otras.notas.map((otra) => (
            <button
              key={otra.id}
              type="button"
              aria-pressed={otra.id === nota.id}
              onClick={() => otras.onElegir(otra.id)}
              className={`rounded-lg border px-3 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-teal-600 ${
                otra.id === nota.id
                  ? "border-marca-908 bg-marca-970 text-marca-535"
                  : "border-slate-200 bg-white text-slate-600 hover:border-marca-908"
              }`}
            >
              <span className="block text-sm font-medium">
                {tituloDeNota(otra)}
              </span>
              <span className="block text-xs tabular-nums">
                {pesos(otra.totalMinor)}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <Datos>
        <Dato
          icono={<Undo2 size={16} />}
          titulo={enPlata ? "Se le devolvió" : "A cuenta corriente"}
          detalle={
            enPlata && aCuenta
              ? `Y ${pesos(nota.accountMinor)} a cuenta corriente`
              : null
          }
        >
          {enPlata
            ? `${pesos(nota.refundMinor)} · ${metodoDevolucion(nota.refundMethod)}`
            : pesos(nota.accountMinor)}
        </Dato>
        <Dato
          icono={<Boxes size={16} />}
          titulo="Mercadería"
          detalle={`${mercaderia.unidades} ${mercaderia.unidades === 1 ? "unidad" : "unidades"}`}
        >
          {mercaderia.texto}
        </Dato>
        <Dato icono={<MessageSquareText size={16} />} titulo="Motivo">
          {nota.reason}
        </Dato>
      </Datos>

      <ProductosDeDetalle
        label="Productos devueltos"
        renglones={nota.items.length}
        unidades={mercaderia.unidades}
        totales={
          <TotalFinal vigente titulo="Total acreditado">
            {pesos(nota.totalMinor)}
          </TotalFinal>
        }
      >
        {nota.items.map((item) => (
          <RenglonDeDetalle
            key={item.saleItemId}
            nombre={item.name}
            cantidad={item.quantity}
            unitario={pesos(
              BigInt(item.amountMinor) / BigInt(Math.max(1, item.quantity)),
            )}
            importe={pesos(item.amountMinor)}
            debajo={item.restocked ? "Volvió al stock" : "Quedó apartada"}
          />
        ))}
      </ProductosDeDetalle>

      {nota.fiscal && fiscal ? (
        <AvisoDeDetalle
          tono={fiscal.tono === "error" ? "mal" : fiscal.tono}
          icono={<FileText size={16} aria-hidden />}
        >
          <p className="font-semibold">
            {fiscal.texto}
            {comprobante.prueba ? " · prueba, sin validez fiscal" : ""}
          </p>
          {nota.fiscal.cae ? (
            <p className="text-xs">CAE {nota.fiscal.cae}</p>
          ) : null}
          {sinAutorizar && nota.fiscal.detail ? (
            <p className="text-xs">{nota.fiscal.detail}</p>
          ) : null}
        </AvisoDeDetalle>
      ) : null}
      {marco}
    </VentanaDeDetalle>
  );
}

/**
 * Las notas de una venta, abiertas desde su detalle (SISTEMA-211, pedido del
 * usuario: «que me diga para ver la nota de crédito que ya existe»).
 */
export function NotasDeLaVenta({
  token,
  organizationId,
  branchId,
  saleId,
  onDevolverMas,
  onClose,
}: Alcance & {
  saleId: string;
  /** Con permiso para devolver: hace otra nota si queda algo. */
  onDevolverMas?: () => void;
  onClose: () => void;
}) {
  const [datos, setDatos] = useState<NotasCreditoVenta>();
  const [error, setError] = useState("");
  const [elegida, setElegida] = useState<string>();
  const [vez, setVez] = useState(0);
  const [tardo, setTardo] = useState(false);
  useEffect(() => {
    let vigente = true;
    notasCreditoVenta(token, organizationId, branchId, saleId)
      .then((valor) => {
        if (!vigente) return;
        setDatos(valor);
        setError("");
      })
      .catch((causa: unknown) => {
        if (vigente)
          setError(
            causa instanceof Error
              ? causa.message
              : "No se pudo cargar la nota de crédito.",
          );
      });
    return () => {
      vigente = false;
    };
  }, [token, organizationId, branchId, saleId, vez]);
  useEffect(() => {
    const espera = setTimeout(() => setTardo(true), 400);
    return () => clearTimeout(espera);
  }, []);

  const notas = datos?.notas ?? [];
  // La última es la que se acaba de hacer o la que se viene a buscar.
  const nota =
    notas.find(({ id }) => id === elegida) ??
    [...notas].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const queda = Boolean(
    datos?.tipo && datos.items.some(({ available }) => available > 0),
  );
  if (nota)
    return (
      <DetalleDeNota
        key={nota.id}
        token={token}
        organizationId={organizationId}
        branchId={branchId}
        nota={nota}
        otras={{ notas, onElegir: setElegida }}
        onDevolverMas={queda ? onDevolverMas : undefined}
        onClose={onClose}
        onCambio={() => setVez((n) => n + 1)}
      />
    );
  // Hasta que llega sigue a la vista la venta; si tarda o falla, se dice.
  if (!tardo && !error && !datos) return null;
  return (
    <VentanaDeDetalle
      icono={<ReceiptText size={20} />}
      titulo="Nota de crédito"
      subtitulo={`Venta ${saleId.slice(0, 8).toUpperCase()}`}
      onClose={onClose}
    >
      {error || datos ? (
        <AvisoDeDetalle
          tono={error ? "mal" : "neutro"}
          role={error ? "alert" : undefined}
        >
          {error || "Esta venta no tiene notas de crédito."}
        </AvisoDeDetalle>
      ) : (
        <p role="status" className="py-8 text-center text-sm text-slate-500">
          Cargando la nota de crédito…
        </p>
      )}
    </VentanaDeDetalle>
  );
}
