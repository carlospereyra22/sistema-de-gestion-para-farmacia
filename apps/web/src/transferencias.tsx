import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Scale } from "lucide-react";
import type { RecepcionEntreEmpresas } from "@gestion/contracts";

import { BotonEncabezado } from "./boton-encabezado";
import { Aviso } from "./finanzas/piezas";
import {
  dispatchTransfer,
  getCatalogOptions,
  getTransfers,
  receiveTransfer,
  type BranchListItem,
  type CatalogNamedOption,
  type CatalogProduct,
  type DondeQuedo,
  type StockLot,
  type Transfer,
} from "./lib/api";
import { useBandejaVentas } from "./lib/bandeja-ventas";
import { useEnPantalla } from "./lib/en-pantalla";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import type { Renglon } from "./lib/renglones-de-transferencia";
import { puntas } from "./lib/transferencias-entre-empresas";
import {
  cancelarTransferencia,
  despacharAOtraEmpresa,
  EVENTO_MERCADERIA_RECIBIDA,
  getRecepcion,
} from "./lib/transferencias-entre-empresas-api";
import { useEmpresasDestino } from "./lib/use-empresas-destino";
import { useResumenListo } from "./lib/use-resumen-entre-empresas";
import { NuevaTransferencia } from "./nueva-transferencia";
import { RecibirDeOtraEmpresa } from "./recibir-de-otra-empresa";
import { ResumenEntreEmpresas } from "./resumen-entre-empresas";
import { StatusToast } from "./status-toast";
import { TransferList } from "./transfer-list";
import {
  CancelarTransferencia,
  DespacharAOtraEmpresa,
} from "./transferencia-dialogos";

/** La ventana abierta: una por vez. */
type Ventana =
  | {
      tipo: "despachar";
      transfer: Transfer;
      entreEmpresas: NonNullable<Transfer["entreEmpresas"]>;
    }
  | {
      tipo: "recibir";
      recepcion: RecepcionEntreEmpresas;
      categorias: CatalogNamedOption[];
    }
  | { tipo: "cancelar"; transfer: Transfer }
  | { tipo: "resumen" };

const mensajeDe = (causa: unknown, siNo: string) =>
  causa instanceof Error ? causa.message : siNo;

/**
 * Transferencias: a la izquierda lo que se mandó y se recibió y a la derecha la
 * que se arma, en un panel angosto y del mismo alto (SISTEMA-203).
 */
export function Transferencias({
  revisionDeDatos,
  token,
  organizationId,
  branchId,
  branches,
  products,
  sharedProducts,
  stock,
  alcance,
  sePuedePreparar,
  veCostos,
  toolbarTarget,
  done,
  onError,
}: {
  /** Con el módulo apagado sólo se termina lo que quedó pendiente. */
  sePuedePreparar: boolean;
  /** Ve cuánto se pasó con cada empresa, que es al costo. */
  veCostos: boolean;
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
  /** La barra de arriba, al lado de Historial. */
  toolbarTarget: HTMLElement | null;
  done: () => void;
  onError: (value: string) => void;
}) {
  const sucursal = useMemo(
    () => ({ token, organizationId, branchId }),
    [token, organizationId, branchId],
  );
  const memoria = useMemoriaDePantallas();
  const [transfers, setTransfers] = useState<Transfer[]>(
    () => memoria?.transferencias ?? [],
  );
  // Sin una respuesta no se dice que no hay transferencias (SISTEMA-194).
  const [estadoDeLaLista, setEstadoDeLaLista] = useState<
    "esperando" | "falla" | "leidas"
  >(memoria?.transferencias ? "leidas" : "esperando");
  const pedido = useRef(0);
  const [advancingId, setAdvancingId] = useState<string | null>(null);
  const [guardadaEnPc, setGuardadaEnPc] = useState("");
  const [aviso, setAviso] = useState("");
  const [ventana, setVentana] = useState<Ventana>();
  const bandeja = useBandejaVentas(alcance);
  const deOtrasEmpresas = useEmpresasDestino(sucursal);
  const veResumen = veCostos && Boolean(deOtrasEmpresas.empresas?.length);
  useResumenListo(sucursal, transfers, veResumen);
  // La que se está armando queda al ir a otra pantalla (SISTEMA-194).
  const [renglones, setRenglones] = useEnPantalla<Renglon[]>(
    "transferencia.renglones",
    [],
  );
  const formulario = useRef<HTMLElement>(null);

  const load = async () => {
    const turno = ++pedido.current;
    try {
      const filas = await getTransfers(token, organizationId, branchId);
      if (turno !== pedido.current) return;
      setTransfers(filas);
      setEstadoDeLaLista("leidas");
      if (memoria)
        memoria.transferencias = filas.length <= 500 ? filas : undefined;
    } catch (causa) {
      if (turno !== pedido.current) return;
      setEstadoDeLaLista((antes) => (antes === "leidas" ? antes : "falla"));
      onError(mensajeDe(causa, "No se pudieron cargar las transferencias."));
    }
  };
  useEffect(() => {
    void load();
    return () => {
      pedido.current += 1;
    };
  }, [branchId, bandeja.deLaPc]); // eslint-disable-line react-hooks/exhaustive-deps

  const avisarDonde = (donde: DondeQuedo, enPc: string, enviada: string) => {
    if (donde === "PC") setGuardadaEnPc(enPc);
    else setAviso(enviada);
  };
  const actualizar = () => Promise.all([load(), Promise.resolve(done())]);
  /** Lo que se hizo en la ventana: se cierra con los datos nuevos puestos. */
  const terminar = async (mensaje: string) => {
    await actualizar();
    setVentana(undefined);
    setAviso(mensaje);
  };
  /** Sin terminar: la lista se vuelve a leer, por si cambió en otra PC. */
  const cerrarVentana = () => {
    setVentana(undefined);
    void load();
  };
  const advance = async (transfer: Transfer) => {
    if (advancingId !== null) return;
    const { entreEmpresas } = transfer;
    if (entreEmpresas && transfer.status === "PREPARED")
      return setVentana({ tipo: "despachar", transfer, entreEmpresas });
    setAdvancingId(transfer.id);
    try {
      if (entreEmpresas) {
        const [recepcion, { categories }] = await Promise.all([
          getRecepcion(sucursal, transfer.id),
          getCatalogOptions(token, organizationId),
        ]);
        return setVentana({
          tipo: "recibir",
          recepcion,
          categorias: categories,
        });
      }
      const sale = transfer.status === "PREPARED";
      const donde = await (sale ? dispatchTransfer : receiveTransfer)(
        token,
        organizationId,
        branchId,
        transfer,
      );
      await actualizar();
      if (sale)
        avisarDonde(
          donde,
          "La transferencia quedó despachada en esta PC y el stock ya se descontó. Se envía sola cuando vuelva internet.",
          "Despachada: ya salió del stock. Falta que la reciban.",
        );
      else
        avisarDonde(
          donde,
          "La transferencia quedó recibida en esta PC y el stock ya se sumó. Se envía sola cuando vuelva internet.",
          "Recibida: ya está en el stock.",
        );
    } catch (causa) {
      onError(mensajeDe(causa, "No se pudo actualizar la transferencia."));
      void load();
    } finally {
      setAdvancingId(null);
    }
  };

  const botonDelResumen = veResumen ? (
    <BotonEncabezado
      icono={<Scale size={17} aria-hidden />}
      sobre="Entre empresas"
      titulo="Cuánto se pasaron"
      onClick={() => setVentana({ tipo: "resumen" })}
    />
  ) : null;

  return (
    <div className="mt-1 flex flex-1 flex-col gap-5">
      {toolbarTarget ? createPortal(botonDelResumen, toolbarTarget) : null}
      {guardadaEnPc && (
        <StatusToast
          sobreElBoton
          title="Sin conexión"
          message={guardadaEnPc}
          onClose={() => setGuardadaEnPc("")}
        />
      )}
      {aviso && (
        <StatusToast
          sobreElBoton
          message={aviso}
          onClose={() => setAviso("")}
        />
      )}
      {ventana?.tipo === "despachar" ? (
        <DespacharAOtraEmpresa
          transfer={ventana.transfer}
          entreEmpresas={ventana.entreEmpresas}
          onCerrar={cerrarVentana}
          onDespachar={async (comprobante) => {
            await despacharAOtraEmpresa(
              sucursal,
              ventana.transfer.id,
              comprobante,
            );
            await terminar(
              `Salió hacia ${ventana.entreEmpresas.destino.empresa}. Entra a su stock cuando la reciban.`,
            );
          }}
        />
      ) : ventana?.tipo === "recibir" ? (
        <RecibirDeOtraEmpresa
          sucursal={sucursal}
          recepcion={ventana.recepcion}
          categorias={ventana.categorias}
          onCerrar={cerrarVentana}
          onRecibida={async () => {
            window.dispatchEvent(new Event(EVENTO_MERCADERIA_RECIBIDA));
            await terminar(
              `Se recibió la mercadería de ${ventana.recepcion.origen.empresa} y ya está en el stock.`,
            );
          }}
        />
      ) : ventana?.tipo === "cancelar" ? (
        <CancelarTransferencia
          transfer={ventana.transfer}
          {...puntas(
            ventana.transfer,
            (id) => branches.find((branch) => branch.id === id)?.name,
          )}
          onCerrar={cerrarVentana}
          onCancelar={async (motivo) => {
            await cancelarTransferencia(sucursal, ventana.transfer.id, motivo);
            await terminar(
              ventana.transfer.status === "IN_TRANSIT"
                ? "Transferencia cancelada. La mercadería volvió al stock."
                : "Transferencia cancelada.",
            );
          }}
        />
      ) : ventana?.tipo === "resumen" ? (
        <ResumenEntreEmpresas
          sucursal={sucursal}
          onCerrar={() => setVentana(undefined)}
        />
      ) : null}
      {sePuedePreparar ? null : (
        <Aviso tono="info" titulo="Transferencias está apagado">
          Podés terminar lo que quedó en camino: recibirlo o cancelarlo. No se
          preparan nuevas.
        </Aviso>
      )}
      <div
        className={`grid flex-1 items-stretch gap-5 ${sePuedePreparar ? "workspace-split" : ""}`}
      >
        <TransferList
          transfers={transfers}
          estado={estadoDeLaLista}
          onReintentar={() => void load()}
          branchId={branchId}
          branches={branches}
          // Con la copia de la PC a medio bajar, lo que haya de esta sucursal.
          products={sharedProducts.length ? sharedProducts : products}
          busyId={advancingId}
          onAdvance={(transfer) => void advance(transfer)}
          onCancel={(transfer) => setVentana({ tipo: "cancelar", transfer })}
          onNueva={
            sePuedePreparar
              ? () => formulario.current?.scrollIntoView({ behavior: "smooth" })
              : undefined
          }
        />
        {sePuedePreparar ? (
          <NuevaTransferencia
            formulario={formulario}
            sucursal={sucursal}
            branches={branches}
            deOtrasEmpresas={deOtrasEmpresas}
            products={products}
            stock={stock}
            revisionDeDatos={revisionDeDatos}
            alcance={alcance}
            renglones={renglones}
            onRenglones={setRenglones}
            onPreparada={async (donde) => {
              await load();
              setRenglones([]);
              avisarDonde(
                donde,
                "La transferencia quedó preparada en esta PC. Se envía sola cuando vuelva internet.",
                "Transferencia preparada. Falta despacharla: ahí sale del stock.",
              );
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
