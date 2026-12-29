import { useEffect, useRef, useState } from "react";
import { FileDown, FileKey2, RefreshCw, Upload } from "lucide-react";
import { Boton } from "./boton";
import { CampoDeArchivo } from "./campo-de-archivo";
import {
  fiscalCredentials,
  getFiscalRequest,
  type FiscalCredentialStatus,
} from "./lib/api";
import { readFiscalFile } from "./lib/fiscal-file";
import { avisoCuit, digitosCuit, formatearCuit } from "./lib/cuit";
import {
  ENLACE_ARCA,
  EnlaceExterno,
  GuiaPrimeraVez,
  type PasoDeLaGuia,
} from "./guia-certificado";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import { EnArca, PasosEnArca } from "./pasos-numerados";

const control =
  "mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50 disabled:bg-slate-50";
/** Nombre que se propone para encontrarlo en ARCA. */
const ALIAS = { PRODUCTION: "facturacion", HOMOLOGATION: "gestion-pruebas" };

/** Pedir el certificado de la empresa, o cargar el que ya tiene. */
export function FiscalCertificateSetup({
  token,
  organizationId,
  environment = "HOMOLOGATION",
  onCambio,
}: {
  token: string;
  organizationId: string;
  environment?: "HOMOLOGATION" | "PRODUCTION";
  /** Se generó un pedido nuevo o se cargó un certificado. */
  onCambio?: (cambio: "pedido" | "certificado") => void;
}) {
  const [status, setStatus] = useRecordado<FiscalCredentialStatus>(
    "certificado",
    environment,
  );
  const [holderCuit, setHolderCuit] = useEnPantalla(
    `certificado.cuit.${environment}`,
    "",
  );
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [certificate, setCertificate] = useState<File>();
  const [key, setKey] = useState<File>();
  const [passphrase, setPassphrase] = useState("");
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string }>();
  const [revision, setRevision] = useState(0);
  const [csr, setCsr] = useState("");
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    void fiscalCredentials(
      token,
      organizationId,
      undefined,
      undefined,
      environment,
    )
      .then((value) => {
        if (active) {
          setStatus(value);
          setHolderCuit(
            (current) => current || value.holderCuit || value.representedCuit,
          );
        }
      })
      .catch((error: unknown) => {
        if (active)
          setMensaje({
            ok: false,
            texto:
              error instanceof Error ? error.message : "No se pudo cargar.",
          });
      });
    return () => {
      active = false;
    };
  }, [token, organizationId, revision, environment, setStatus, setHolderCuit]);
  async function perform(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMensaje(undefined);
    try {
      await action();
    } catch (error) {
      setMensaje({
        ok: false,
        texto:
          error instanceof Error
            ? error.message
            : "No se pudo completar. Tus archivos anteriores se conservan.",
      });
    } finally {
      pending.current = false;
      setBusy(false);
      setPassphrase("");
    }
  }
  async function download() {
    const request = await getFiscalRequest(token, organizationId, environment);
    setCsr(request.csr);
    const url = URL.createObjectURL(
      new Blob([request.csr], { type: "application/pkcs10" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = request.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const allowed = status && status.storage !== "UNAVAILABLE";
  const needKey = mode === "existing" || !status?.hasRequest;
  const dePrueba = environment === "HOMOLOGATION";
  const empresa = status?.representedCuit
    ? formatearCuit(status.representedCuit)
    : "el de Datos de la empresa";
  const hayAlgo = (status?.version ?? 0) > 0;
  /** El pedido guardado es para estos mismos CUIT: se baja de nuevo. */
  const pedidoGuardado = Boolean(
    status?.hasRequest &&
    status.profileMatches &&
    status.holderCuit === holderCuit,
  );
  const cargarReemplaza =
    hayAlgo && (needKey || Boolean(status?.hasCertificate));
  const pedirReemplaza = hayAlgo && !pedidoGuardado;
  const campoTitular = (
    <>
      <label className="block max-w-md text-sm font-medium text-slate-700">
        CUIT de quien entra a ARCA con su clave fiscal
        <input
          disabled={busy}
          value={formatearCuit(holderCuit)}
          onChange={(event) => setHolderCuit(digitosCuit(event.target.value))}
          inputMode="numeric"
          maxLength={13}
          placeholder="20-12345678-9"
          className={control}
        />
        {avisoCuit(holderCuit) && (
          <span className="mt-1 block text-sm font-normal text-amber-800">
            {avisoCuit(holderCuit)}
          </span>
        )}
      </label>
      <p className="mt-1 text-sm leading-6 text-slate-500">
        Puede ser el tuyo o el de la empresa ({empresa}). Si es otro, en ARCA lo
        autorizás a facturar por la empresa.
      </p>
    </>
  );
  const casillaReemplazo = (
    <>
      {(cargarReemplaza || pedirReemplaza) && (
        <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm text-slate-700">
          <input
            type="checkbox"
            disabled={busy}
            checked={replace}
            onChange={(event) => setReplace(event.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-teal-700"
          />
          <span>
            <span className="font-semibold text-slate-900">
              {status?.hasCertificate
                ? "Reemplazar el certificado que está cargado."
                : "Reemplazar el pedido anterior."}
            </span>
            <span className="mt-0.5 block text-slate-500">
              El anterior deja de usarse acá. En ARCA no cambia nada.
            </span>
          </span>
        </label>
      )}
    </>
  );
  const botonPedido = (
    <Boton
      icono={<FileDown size={15} />}
      disabled={
        !allowed ||
        busy ||
        holderCuit.length !== 11 ||
        (pedirReemplaza && !replace)
      }
      onClick={() =>
        void perform(async () => {
          const next = await fiscalCredentials(
            token,
            organizationId,
            "request",
            {
              holderCuit,
              expectedVersion: status?.version ?? 0,
              replace,
            },
            environment,
          );
          setStatus(next);
          setReplace(false);
          onCambio?.("pedido");
          await download();
          setMensaje({
            ok: true,
            texto: "Pedido descargado. Seguí con el paso 2.",
          });
        })
      }
      className="mt-3"
    >
      {busy
        ? "Un momento…"
        : pedidoGuardado && !replace
          ? "Volver a descargar el pedido"
          : "Descargar el pedido"}
    </Boton>
  );
  const formularioCarga = (
    <form
      className="rounded-xl border border-slate-200 bg-slate-50 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void perform(async () => {
          if (!window.isSecureContext)
            throw new Error(
              "Para cargar archivos necesitás HTTPS o la app local en localhost.",
            );
          const certificateText = await readFiscalFile(
            certificate,
            "certificate",
          );
          const privateKey = needKey
            ? await readFiscalFile(key, "privateKey")
            : undefined;
          const next = await fiscalCredentials(
            token,
            organizationId,
            "certificate",
            {
              holderCuit,
              expectedVersion: status?.version ?? 0,
              replace,
              certificate: certificateText,
              ...(privateKey
                ? { privateKey, passphrase: passphrase || undefined }
                : {}),
            },
            environment,
          );
          setStatus(next);
          setCertificate(undefined);
          setKey(undefined);
          setReplace(false);
          onCambio?.("certificado");
        });
      }}
    >
      <div>
        <CampoDeArchivo
          etiqueta="Certificado (.crt, .cer o .pem)"
          acepta=".crt,.cer,.pem"
          elegido={certificate?.name}
          disabled={!allowed || busy}
          onElegir={setCertificate}
        />
      </div>
      {needKey ? (
        <>
          <div className="mt-4">
            <CampoDeArchivo
              etiqueta="Clave privada (.key o .pem)"
              acepta=".key,.pem"
              elegido={key?.name}
              disabled={!allowed || busy}
              onElegir={setKey}
            />
          </div>
          <label className="mt-4 block max-w-md text-sm font-medium text-slate-700">
            Contraseña del archivo, sólo si tiene una
            <input
              type="password"
              autoComplete="off"
              value={passphrase}
              disabled={busy}
              onChange={(event) => setPassphrase(event.target.value)}
              className={control}
            />
          </label>
          <p className="mt-1 text-sm text-slate-500">
            No es tu clave fiscal, y no se guarda.
          </p>
        </>
      ) : null}
      <p className="mt-3 text-sm leading-6 text-slate-500">
        No sirven fotos, PDF ni PFX.{" "}
        {!needKey && "La clave del pedido ya la tenemos: no hay que subirla. "}
        Lo revisamos antes de guardarlo.
      </p>
      <Boton
        type="submit"
        variante="primario"
        icono={<Upload size={15} />}
        disabled={
          !allowed ||
          busy ||
          holderCuit.length !== 11 ||
          !certificate ||
          (needKey && !key) ||
          (cargarReemplaza && !replace)
        }
        className="mt-3"
      >
        Guardar el certificado
      </Boton>
      {cargarReemplaza && !replace && (
        <p className="mt-2 text-sm text-slate-500">
          Primero confirmá, más arriba, que reemplazás el anterior.
        </p>
      )}
    </form>
  );
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <FileKey2 size={20} aria-hidden="true" className="text-teal-700" />
        {dePrueba
          ? "Conseguir el certificado de prueba"
          : "Conseguir el certificado"}
      </h3>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Nosotros armamos el pedido y vos lo llevás a la página de ARCA.
      </p>
      {!status && !mensaje && (
        <p className="aparece-si-tarda mt-3 text-sm text-slate-500">
          Cargando la configuración…
        </p>
      )}
      {!status && mensaje && (
        <Boton
          icono={<RefreshCw size={15} />}
          onClick={() => {
            setMensaje(undefined);
            setRevision((value) => value + 1);
          }}
          className="mt-3"
        >
          Reintentar
        </Boton>
      )}
      {status && (
        <>
          {status.storage === "UNAVAILABLE" && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950"
            >
              {environment === "PRODUCTION"
                ? "Este servidor todavía no puede guardar la clave de tu certificado cifrada. Lo tenemos que habilitar nosotros: escribinos."
                : "El servidor todavía no tiene habilitado el almacenamiento cifrado. Por seguridad no permite generar ni recibir claves. Necesita configuración del administrador, no tu clave fiscal."}
            </p>
          )}
          {status.storage === "WINDOWS_DPAPI" && (
            <p className="mt-3 text-sm leading-5 text-slate-500">
              Pruebas locales: la clave queda cifrada para este usuario de
              Windows. No se puede trasladar copiando sólo la base de datos;
              configurá el servidor definitivo antes de usar credenciales de
              producción.
            </p>
          )}
          {!status.profileMatches && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950"
            >
              Cambió el CUIT de la empresa. Revisá los datos antes de reemplazar
              la configuración.
            </p>
          )}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(
              [
                [
                  "new",
                  "Es la primera vez",
                  "No tengo certificado: te guiamos para pedirlo en ARCA.",
                ],
                [
                  "existing",
                  "Ya tengo el certificado y la clave",
                  "Subí los dos archivos y probá la conexión.",
                ],
              ] as const
            ).map(([value, label, detalle]) => (
              <button
                type="button"
                key={value}
                disabled={busy}
                aria-pressed={mode === value}
                onClick={() => {
                  setMode(value);
                  setPassphrase("");
                  setReplace(false);
                }}
                className={`rounded-xl border-2 p-5 text-left ${mode === value ? "border-teal-600 bg-teal-50 text-teal-900" : "border-slate-200 hover:border-teal-300"}`}
              >
                <span className="block font-semibold">{label}</span>
                <span className="mt-1 block text-sm text-slate-600">
                  {detalle}
                </span>
              </button>
            ))}
          </div>
          {mode === "new" ? (
            <GuiaPrimeraVez
              pasos={[
                {
                  titulo: "Descargá el pedido de certificado",
                  resumen:
                    "Es un archivo que le dice a ARCA quién va a facturar. No contiene tu clave ni ningún secreto.",
                  accion: (
                    <>
                      {campoTitular}
                      {casillaReemplazo}
                      {botonPedido}
                    </>
                  ),
                  verMas: (
                    <p>
                      El pedido (CSR) sale de una clave del sistema que se
                      genera y queda protegida en el servidor: nunca vuelve al
                      navegador. Usa la razón social guardada en Datos de la
                      empresa.
                    </p>
                  ),
                },
                ...(dePrueba
                  ? pasosDePrueba({ csr, empresa })
                  : pasosEnLaReal(empresa)),
                {
                  titulo: "Volvé acá y subí el certificado",
                  resumen:
                    "Después lo probamos con ARCA para comprobar que quedó todo bien.",
                  accion: status.hasRequest ? (
                    formularioCarga
                  ) : (
                    <p className="text-sm text-slate-500">
                      Primero descargá el pedido (paso 1).
                    </p>
                  ),
                },
              ]}
            />
          ) : (
            <div className="mt-5 space-y-4">
              <div>
                {campoTitular}
                {casillaReemplazo}
              </div>
              {formularioCarga}
            </div>
          )}
        </>
      )}
      {mensaje && (
        <p
          role={mensaje.ok ? "status" : "alert"}
          data-signo="bien"
          className={`mt-4 rounded-xl border p-3 text-sm leading-6 ${mensaje.ok ? "border-teal-200 bg-teal-50 text-teal-900" : "border-rose-200 bg-rose-50 text-rose-800"}`}
        >
          {mensaje.texto}
        </p>
      )}
    </section>
  );
}

/** Dónde se pide y se autoriza en la ARCA real, con los nombres de la página. */
const pasosEnLaReal = (empresa: string): PasoDeLaGuia[] => [
  {
    titulo: "Subilo en ARCA y bajá el certificado",
    resumen: "Tu clave fiscal se usa sólo en la página de ARCA.",
    accion: (
      <PasosEnArca
        pasos={[
          <>
            Entrá a <EnlaceExterno href={ENLACE_ARCA}>ARCA</EnlaceExterno> y
            abrí <EnArca>Administración de Certificados Digitales</EnArca>. Si
            no aparece, sumalo desde{" "}
            <EnArca>Administrador de Relaciones de Clave Fiscal</EnArca>.
          </>,
          <>
            Tocá <EnArca>Agregar Alias</EnArca>, poné{" "}
            <strong>{ALIAS.PRODUCTION}</strong> y subí el pedido.
          </>,
          <>
            Al lado del alias tocá <EnArca>Ver</EnArca> y después{" "}
            <EnArca>Descargar</EnArca>.
          </>,
        ]}
      />
    ),
    verMas: (
      <p>
        Si lo estás renovando, no crees otro alias: en el que ya usabas tocá{" "}
        <EnArca>Ver</EnArca> y <EnArca>Agregar Certificado</EnArca>, y salteá el
        paso 3.{" "}
        <EnlaceExterno href="https://www.arca.gob.ar/ws/WSAA/wsaa_obtener_certificado_produccion.pdf">
          Guía oficial
        </EnlaceExterno>
      </p>
    ),
  },
  {
    titulo: "Autorizalo para la factura electrónica",
    resumen:
      "Sin este paso ARCA reconoce el certificado pero no lo deja facturar.",
    accion: (
      <PasosEnArca
        pasos={[
          <>
            Abrí <EnArca>Administrador de Relaciones de Clave Fiscal</EnArca>,
            elegí la empresa ({empresa}) y tocá <EnArca>Nueva Relación</EnArca>.
          </>,
          <>
            <EnArca>Buscar</EnArca>, ARCA, <EnArca>WebServices</EnArca>,{" "}
            <EnArca>Facturación Electrónica</EnArca>.
          </>,
          <>
            En <EnArca>Representante</EnArca> elegí el Computador Fiscal{" "}
            <strong>{ALIAS.PRODUCTION}</strong> y confirmá.
          </>,
        ]}
      />
    ),
    verMas: (
      <p>
        Si el certificado es de otro CUIT, la empresa autoriza primero a ese
        CUIT con el mismo servicio.{" "}
        <EnlaceExterno href="https://www.arca.gob.ar/ws/WSAA/wsaa_asociar_certificado_a_wsn_produccion.pdf">
          Guía oficial
        </EnlaceExterno>
      </p>
    ),
  },
];

/** Lo mismo en la ARCA de prueba, que se maneja desde WSASS. */
const pasosDePrueba = ({
  csr,
  empresa,
}: {
  /** El pedido, para pegarlo: WSASS no acepta el archivo. */
  csr: string;
  empresa: string;
}): PasoDeLaGuia[] => [
  {
    titulo: "Entrá a ARCA con tu clave fiscal y sumá «Certificados de prueba»",
    resumen:
      "Se hace una sola vez por persona. Tu clave fiscal se usa sólo en la web de ARCA.",
    accion: <EnlaceExterno href={ENLACE_ARCA}>Entrar a ARCA</EnlaceExterno>,
    verMas: (
      <p>
        En ARCA: Administrador de Relaciones de Clave Fiscal → Adherir servicio
        → ARCA → Servicios interactivos → «WSASS - Autogestión Certificados
        Homologación». Confirmá, salí y volvé a entrar para que aparezca.
      </p>
    ),
  },
  {
    titulo: "Subí el pedido y bajá el certificado",
    resumen:
      "En «Certificados de prueba» creás el certificado con el pedido del paso 1.",
    accion: csr ? (
      <details className="text-sm">
        <summary className="cursor-pointer text-teal-800">
          Ver el pedido para copiar en ARCA
        </summary>
        <textarea
          readOnly
          aria-label="Pedido de certificado"
          value={csr}
          className="mt-2 h-40 w-full rounded-lg border border-slate-200 p-3 font-mono text-sm"
        />
        <p className="text-sm text-slate-500">
          Copiá todo, incluidas las líneas BEGIN y END. Esto no es la clave
          privada.
        </p>
      </details>
    ) : undefined,
    verMas: (
      <p>
        En WSASS elegí «Nuevo Certificado», poné un nombre que no hayas usado
        (por ejemplo <strong>{ALIAS.HOMOLOGATION}</strong>) y pegá el contenido
        del pedido. Guardá el texto que devuelve ARCA como{" "}
        <strong>certificado.pem</strong>.{" "}
        <EnlaceExterno href="https://www.arca.gob.ar/ws/WSASS/html/crearcertificado.html">
          Guía oficial
        </EnlaceExterno>
      </p>
    ),
  },
  {
    titulo: "Autorizá la factura electrónica para ese certificado",
    resumen:
      "Sin este paso ARCA reconoce el certificado pero no lo deja facturar.",
    verMas: (
      <p>
        En WSASS entrá a «Crear autorización a servicio», elegí el nombre del
        certificado, el CUIT de la empresa (<strong>{empresa}</strong>) y el
        servicio de factura electrónica (<strong>wsfe</strong>).
      </p>
    ),
  },
];
