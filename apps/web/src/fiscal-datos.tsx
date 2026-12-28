import { useEffect, useState } from "react";
import type { DatosDeOtraEmpresa } from "@gestion/contracts";
import { Building2, Copy, FileText, ScanEye } from "lucide-react";
import { Boton } from "./boton";
import { ConfirmarConResumen } from "./confirmar-con-resumen";
import { Espera } from "./espera";
import { DatosDeLaFarmacia } from "./fiscal-datos-farmacia";
import { InvoiceDesignPreview } from "./fiscal-vista-previa";
import type { ContextoFiscal } from "./lib/alta-fiscal";
import { fiscalSettings, getTicketHeader, type FiscalProfile } from "./lib/api";
import { formatearCuit } from "./lib/cuit";
import { perfilDesdeOtraEmpresa } from "./lib/datos-fiscales";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import { useReintento } from "./lib/use-reintento";
import {
  getDatosDeOtrasEmpresas,
  getVinculoArca,
} from "./lib/vinculo-arca-api";
import { SinRespuesta } from "./sin-respuesta";
import { PayableDialog } from "./supplier-payables/dialog";

/**
 * Datos de la empresa para facturar (SISTEMA-207): lo escrito queda al ir a
 * otra pantalla y volver, y nada se da por guardado hasta que contesta la API.
 */
export function DatosFiscales({
  token,
  organizationId,
  vinculo,
  poner,
  tarea,
  tocada,
  onSeguir,
}: ContextoFiscal & {
  /** Hay datos escritos sin guardar. */
  tocada: { current: boolean };
  /** El alta: con los datos guardados pasa a lo que sigue. */
  onSeguir?: () => void;
}) {
  const [perfil, setPerfil] = useEnPantalla<FiscalProfile | undefined>(
    "facturacion.datos",
    undefined,
  );
  const [logo, setLogo] = useRecordado<string>("logo-de-la-factura");
  const [otras, setOtras] = useRecordado<DatosDeOtraEmpresa[]>(
    "datos-de-otras-empresas",
  );
  const { fallo, setFallo, intento, reintentar } = useReintento();
  const [viendo, setViendo] = useState(false);
  const [cambiandoCuit, setCambiandoCuit] = useState(false);
  /** Lo que faltaba la última vez que se quiso seguir. */
  const [porCompletar, setPorCompletar] = useState<string[]>();
  const cuitActual = vinculo.perfil.cuit;
  useEffect(() => {
    let activo = true;
    fiscalSettings(token, organizationId)
      .then(({ profile }) => {
        if (activo && !tocada.current) setPerfil(profile);
      })
      .catch(() => {
        if (activo) setFallo(true);
      });
    getTicketHeader(token, organizationId)
      .then(({ logoRaster }) => {
        if (activo) setLogo(logoRaster);
      })
      // Sin el logo la vista previa muestra el del sistema.
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [token, organizationId, intento, tocada, setPerfil, setLogo, setFallo]);
  useEffect(() => {
    if (cuitActual) return;
    let activo = true;
    getDatosDeOtrasEmpresas(token, organizationId)
      .then((datos) => {
        if (activo) setOtras(datos);
      })
      // Es una ayuda para no escribir dos veces lo mismo.
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [token, organizationId, cuitActual, setOtras]);

  const cambiar = (nuevo: FiscalProfile) => {
    tocada.current = true;
    setPerfil(nuevo);
  };
  const guardar = async (nuevo: FiscalProfile, continuar: boolean) => {
    const { profile } = await fiscalSettings(token, organizationId, nuevo);
    tocada.current = false;
    setPerfil(profile);
    const estado = await getVinculoArca(token, organizationId);
    poner(estado);
    const { faltan } = estado.perfil;
    setPorCompletar(continuar ? faltan : undefined);
    if (!faltan.length && continuar) onSeguir?.();
    tarea.setAviso({
      ok: true,
      texto: faltan.length
        ? `Guardaste los datos. Para poder facturar ${faltan.length === 1 ? `falta: ${faltan[0]}` : `faltan ${faltan.length}`}.`
        : "Guardaste los datos de la empresa.",
    });
  };

  if (!perfil)
    return fallo ? (
      <SinRespuesta
        motivo="No se pudieron leer los datos de la empresa."
        onReintentar={reintentar}
      />
    ) : (
      <p className="min-h-96 text-sm text-slate-500">
        <Espera>Cargando los datos de la empresa…</Espera>
      </p>
    );
  // Con otro CUIT hay que hacer todo de nuevo: se avisa antes de guardar.
  const pierdeLaConexion =
    Boolean(cuitActual) &&
    perfil.cuit !== cuitActual &&
    Boolean(
      vinculo.autorizacion?.aprobada ||
      vinculo.sucursales.some(({ activa }) => activa),
    );
  return (
    <div className="space-y-5">
      {!perfil.cuit && otras && otras.length > 0 && (
        <OtrasEmpresas
          empresas={otras}
          onUsar={(empresa) => cambiar(perfilDesdeOtraEmpresa(empresa))}
        />
      )}
      <DatosDeLaFarmacia
        token={token}
        organizationId={organizationId}
        profile={perfil}
        busy={tarea.enviando}
        buscarEnArca={vinculo.buscaEnArca}
        conSiguiente={Boolean(onSeguir)}
        faltan={porCompletar}
        alPie={
          <Boton icono={<ScanEye size={15} />} onClick={() => setViendo(true)}>
            Ver cómo sale impresa
          </Boton>
        }
        onChange={cambiar}
        onGuardar={(continuar) => {
          if (!tocada.current && continuar && !vinculo.perfil.faltan.length)
            onSeguir?.();
          else if (pierdeLaConexion) setCambiandoCuit(true);
          else void tarea.hacer(() => guardar(perfil, continuar));
        }}
      />
      {viendo && (
        <PayableDialog
          title="Así sale la factura"
          icono={<FileText size={20} />}
          onClose={() => setViendo(false)}
        >
          <InvoiceDesignPreview profile={perfil} logo={logo} />
        </PayableDialog>
      )}
      {cambiandoCuit && (
        <ConfirmarConResumen
          peligro
          titulo="Cambiar el CUIT de la empresa"
          icono={<Building2 size={20} />}
          boton="Cambiar el CUIT"
          renglones={[
            ["CUIT actual", formatearCuit(cuitActual)],
            ["CUIT nuevo", formatearCuit(perfil.cuit) || "Sin CUIT"],
          ]}
          onClose={() => setCambiandoCuit(false)}
          onConfirm={() => guardar(perfil, true)}
        >
          <p>
            Hasta terminar de nuevo la conexión con ARCA, el punto de venta y la
            activación no van a salir facturas. Podés seguir vendiendo con
            comprobante interno.
          </p>
          <p>Las facturas ya hechas quedan con el CUIT anterior.</p>
        </ConfirmarConResumen>
      )}
    </div>
  );
}

/** Mismo dueño, mismo CUIT: razón social y demás no se escriben dos veces. */
function OtrasEmpresas({
  empresas,
  onUsar,
}: {
  empresas: DatosDeOtraEmpresa[];
  onUsar: (empresa: DatosDeOtraEmpresa) => void;
}) {
  return (
    <section className="rounded-xl border border-teal-200 bg-teal-50/60 p-4">
      <h4 className="text-sm font-semibold text-teal-900">
        ¿Factura con el mismo CUIT que otra de tus empresas?
      </h4>
      <ul className="mt-1 divide-y divide-teal-100">
        {empresas.map((empresa) => (
          <li
            key={empresa.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3 last:pb-0"
          >
            <p className="min-w-0 flex-1 basis-48 break-words text-sm text-slate-700">
              <span className="font-semibold text-slate-900">
                {empresa.nombre}
              </span>
              <br />
              {empresa.razonSocial} · CUIT {formatearCuit(empresa.cuit)}
            </p>
            <Boton icono={<Copy size={15} />} onClick={() => onUsar(empresa)}>
              Copiar sus datos
            </Boton>
          </li>
        ))}
      </ul>
    </section>
  );
}
