import { useState } from "react";
import { FileKey2, PlugZap, RefreshCw, Undo2 } from "lucide-react";
import { Aviso } from "./alta-fiscal-autorizacion";
import { Boton } from "./boton";
import { EsperandoArca } from "./esperando-arca";
import { FiscalCertificateSetup } from "./fiscal-certificate-setup";
import type { ContextoFiscal } from "./lib/alta-fiscal";
import { checkProductionConnection, fiscalTesting } from "./lib/api";
import {
  CONECTADO,
  traducirErrorDeArca,
  type ResultadoDeConexion,
} from "./lib/errores-arca";
import { fechaDelInstante } from "./lib/finanzas";
import { getVinculoArca } from "./lib/vinculo-arca-api";
import { ResultadoConexionArca } from "./resultado-conexion-arca";

/**
 * El certificado de la empresa (SISTEMA-97). Con uno vigente se ve en qué está
 * y se prueba; los pasos para conseguirlo aparecen si falta o si se renueva.
 */
export function CertificadoPropio({
  token,
  organizationId,
  vinculo,
  poner,
  tarea,
}: ContextoFiscal) {
  const { ambiente, certificadoPropio, modalidad, sucursales } = vinculo;
  const [resultado, setResultado] = useState<ResultadoDeConexion>();
  const [renovando, setRenovando] = useState(false);
  const cargado = certificadoPropio?.vigente ? certificadoPropio : undefined;
  const refrescar = async () =>
    poner(await getVinculoArca(token, organizationId));
  const probar = () =>
    void tarea.hacer(async () => {
      setResultado(undefined);
      try {
        if (ambiente === "PRODUCTION") {
          // En dos pedidos: juntos pasan el tiempo máximo del servidor web.
          await checkProductionConnection(
            token,
            organizationId,
            "authenticate",
          );
          await checkProductionConnection(token, organizationId, "points");
        } else await fiscalTesting(token, organizationId, "connect", {});
        setResultado(CONECTADO);
      } catch (causa) {
        setResultado(traducirErrorDeArca(causa, { ambiente }));
        return;
      }
      await refrescar();
    }, "probar");
  return (
    <div className="space-y-5">
      {cargado && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h4 className="flex items-center gap-3 text-base font-semibold text-slate-900">
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535"
            >
              <FileKey2 size={20} />
            </span>
            Certificado cargado
          </h4>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Vence el{" "}
            <strong className="font-semibold text-slate-900">
              {fechaDelInstante(cargado.vence)}
            </strong>
            .{" "}
            {cargado.comprobado
              ? "ARCA ya lo reconoció para facturar por la empresa."
              : "Falta probar si ARCA lo reconoce. No se emite ninguna factura."}
          </p>
          {resultado && <ResultadoConexionArca resultado={resultado} />}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Boton
              variante={cargado.comprobado ? "secundario" : "primario"}
              icono={<PlugZap size={15} />}
              disabled={tarea.enviando}
              onClick={probar}
            >
              Probar la conexión
            </Boton>
            {!renovando && (
              <Boton
                icono={<RefreshCw size={15} />}
                disabled={tarea.enviando}
                onClick={() => setRenovando(true)}
              >
                Renovar el certificado
              </Boton>
            )}
            {tarea.haciendo === "probar" && <EsperandoArca />}
          </div>
        </section>
      )}
      {(!cargado || renovando) && (
        <>
          {cargado &&
            modalidad === "OWN" &&
            sucursales.some(({ activa }) => activa) && (
              <Aviso titulo="Cambialo en un momento tranquilo">
                Desde que generás un pedido nuevo hasta que cargás y probás el
                certificado no se puede vender con factura. El comprobante
                interno sigue andando.
              </Aviso>
            )}
          <FiscalCertificateSetup
            key={`${organizationId}:${ambiente}`}
            token={token}
            organizationId={organizationId}
            environment={ambiente}
            onCambio={(cambio) => {
              setResultado(undefined);
              if (cambio === "certificado") {
                setRenovando(false);
                tarea.setAviso({
                  ok: true,
                  texto: "Certificado guardado. Ahora probá la conexión.",
                });
              }
              // Los archivos ya están guardados: si esto falla, se ve al volver.
              void refrescar().catch(() => undefined);
            }}
          />
          {cargado && (
            <Boton
              icono={<Undo2 size={15} />}
              onClick={() => setRenovando(false)}
            >
              Dejar el que está
            </Boton>
          )}
        </>
      )}
    </div>
  );
}
