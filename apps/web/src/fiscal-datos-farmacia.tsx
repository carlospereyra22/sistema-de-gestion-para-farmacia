import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  Building2,
  Check,
  Landmark,
  MapPin,
  Pencil,
  Save,
  Search,
} from "lucide-react";
import { Boton } from "./boton";
import {
  buscarCuitEnArca,
  type DatosDePadron,
  type FiscalProfile,
} from "./lib/api";
import { SinConexionError } from "./lib/api-fetch";
import { cuitValido, digitosCuit, formatearCuit } from "./lib/cuit";
import {
  avisosDeDatosFiscales,
  camposSinCompletar,
  esResponsableInscripto,
  perfilDesdePadron,
  type CampoFiscal,
} from "./lib/datos-fiscales";
import { hoyArgentina } from "./lib/finanzas";
import { ProductFilterSelect } from "./product-filter-select";
import { SelectorFecha } from "./selector-fecha";

const etiqueta = "text-sm font-medium text-slate-700";
const control =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50 disabled:bg-slate-50";

const condiciones = [
  { value: "", label: "Sin definir" },
  { value: "MONOTAX", label: "Monotributista" },
  { value: "EXEMPT", label: "Exento" },
  { value: "REGISTERED", label: "Responsable inscripto" },
];

const FACTURAS_A = [
  { value: "COMUN", label: "Factura A común" },
  { value: "RETENCION", label: "A «Operación sujeta a retención»" },
];

type Busqueda =
  | { estado: "nada" }
  | { estado: "buscando" }
  | { estado: "encontrado"; datos: DatosDePadron }
  | { estado: "error"; mensaje: string };

const NADA: string[] = [];

/** Un bloque corto de campos con título e ícono. */
function Bloque({
  titulo,
  icono,
  children,
}: {
  titulo: string;
  icono: ReactElement;
  children: ReactNode;
}) {
  return (
    <fieldset className="rounded-xl border border-slate-200 p-4">
      <legend className="flex items-center gap-2 px-1 text-sm font-semibold text-slate-900">
        {icono}
        {titulo}
      </legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

const Ayuda = ({ children }: { children: ReactNode }) => (
  <span className="mt-1 block text-sm font-normal text-slate-500">
    {children}
  </span>
);
const Aviso = ({ children }: { children: ReactNode }) => (
  <span role="alert" className="mt-1 block text-sm font-normal text-amber-800">
    {children}
  </span>
);

/**
 * Datos de la empresa para facturar (SISTEMA-96): escribir el CUIT, buscarlo en
 * ARCA y confirmar. Si el padrón no responde, se cargan a mano.
 */
export function DatosDeLaFarmacia(props: {
  token: string;
  organizationId: string;
  profile: FiscalProfile;
  busy: boolean;
  /** ARCA deja buscar los datos por CUIT. */
  buscarEnArca: boolean;
  /** Hay un paso siguiente: se puede guardar y seguir, o dejarlo a medias. */
  conSiguiente?: boolean;
  /** Lo que faltaba al querer seguir: se marca y se va al primero. */
  faltan?: string[];
  onChange: (profile: FiscalProfile) => void;
  onGuardar: (continuar: boolean) => void;
  /** Sólo para tests: la fecha de hoy. */
  hoy?: Date;
  /** Sólo para tests: estado inicial de la búsqueda. */
  busquedaInicial?: Busqueda;
}): ReactElement {
  const {
    token,
    organizationId,
    profile,
    busy,
    buscarEnArca,
    conSiguiente = false,
    faltan = NADA,
    onChange,
    onGuardar,
    hoy,
  } = props;
  const [busqueda, setBusqueda] = useState<Busqueda>(
    props.busquedaInicial ?? { estado: "nada" },
  );
  const formulario = useRef<HTMLFormElement>(null);
  const equivocados = avisosDeDatosFiscales(profile, hoy);
  const avisos = { ...camposSinCompletar(faltan, profile), ...equivocados };
  /** Lleva el cursor al primer dato con aviso, aunque esté más arriba. */
  const irAlPrimero = () =>
    formulario.current
      ?.querySelector<HTMLElement>("[data-revisar] :is(input, button)")
      ?.focus();
  useEffect(() => {
    if (faltan.length) irAlPrimero();
  }, [faltan]);
  const cambiar = (campo: CampoFiscal, valor: string) =>
    onChange({ ...profile, [campo]: valor });
  const buscar = async () => {
    if (!cuitValido(profile.cuit) || busqueda.estado === "buscando") return;
    setBusqueda({ estado: "buscando" });
    try {
      const datos = await buscarCuitEnArca(token, organizationId, profile.cuit);
      setBusqueda({ estado: "encontrado", datos });
    } catch (cause) {
      setBusqueda({
        estado: "error",
        mensaje:
          cause instanceof SinConexionError
            ? "Sin conexión no se puede buscar en ARCA. Cargá los datos a mano."
            : `${cause instanceof Error ? cause.message : "No se pudo buscar en ARCA."} Podés cargar los datos a mano.`,
      });
    }
  };
  const campo = (
    clave: CampoFiscal,
    nombre: string,
    extra: { max: number; ayuda?: string; placeholder?: string },
  ) => (
    <label data-revisar={avisos[clave] ? "" : undefined} className={etiqueta}>
      {nombre}
      <input
        disabled={busy}
        className={`${control} mt-1.5`}
        maxLength={extra.max}
        placeholder={extra.placeholder}
        value={profile[clave]}
        onChange={(event) => cambiar(clave, event.target.value)}
      />
      {extra.ayuda && <Ayuda>{extra.ayuda}</Ayuda>}
      {avisos[clave] && <Aviso>{avisos[clave]}</Aviso>}
    </label>
  );
  return (
    <form
      ref={formulario}
      onSubmit={(event) => {
        event.preventDefault();
        if (Object.keys(equivocados).length) irAlPrimero();
        else onGuardar(true);
      }}
      className="space-y-5"
    >
      <Bloque
        titulo="Identificación"
        icono={<Building2 size={16} className="text-teal-700" />}
      >
        <div
          data-revisar={avisos.cuit ? "" : undefined}
          className={`${etiqueta} sm:col-span-2`}
        >
          <label htmlFor="cuit-emisor">CUIT de la empresa</label>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <div className="w-56 max-w-full">
              <input
                id="cuit-emisor"
                disabled={busy}
                inputMode="numeric"
                maxLength={13}
                placeholder="20-12345678-9"
                className={`${control} tabular-nums`}
                value={formatearCuit(profile.cuit)}
                onChange={(event) => {
                  cambiar("cuit", digitosCuit(event.target.value));
                  setBusqueda({ estado: "nada" });
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && buscarEnArca) {
                    event.preventDefault();
                    void buscar();
                  }
                }}
              />
            </div>
            {buscarEnArca && (
              <Boton
                variante="suave"
                icono={<Search size={15} />}
                disabled={
                  busy ||
                  !cuitValido(profile.cuit) ||
                  busqueda.estado === "buscando"
                }
                onClick={() => void buscar()}
              >
                {busqueda.estado === "buscando"
                  ? "Buscando…"
                  : "Buscar en ARCA"}
              </Boton>
            )}
          </div>
          <Ayuda>
            Los 11 números, con o sin guiones.
            {buscarEnArca &&
              " Con «Buscar en ARCA» completamos el resto por vos."}
          </Ayuda>
          {avisos.cuit && <Aviso>{avisos.cuit}</Aviso>}
        </div>
        {busqueda.estado === "encontrado" && (
          <div
            role="group"
            aria-label="¿Estos son tus datos?"
            className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 sm:col-span-2"
          >
            <p className="text-sm font-semibold text-teal-900">
              ¿Estos son tus datos?
            </p>
            <dl className="mt-2 grid gap-x-4 gap-y-2 text-sm text-slate-700 sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Razón social</dt>
                <dd className="font-medium">{busqueda.datos.nombre}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Condición frente al IVA</dt>
                <dd className="font-medium">{busqueda.datos.condicionIva}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Domicilio fiscal</dt>
                <dd className="font-medium">
                  {[
                    busqueda.datos.domicilio,
                    busqueda.datos.localidad,
                    busqueda.datos.provincia,
                    busqueda.datos.codigoPostal,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </dd>
              </div>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              <Boton
                icono={<Pencil size={15} />}
                onClick={() => setBusqueda({ estado: "nada" })}
              >
                Corregir a mano
              </Boton>
              <Boton
                variante="primario"
                icono={<Check size={15} />}
                onClick={() => {
                  onChange(perfilDesdePadron(profile, busqueda.datos));
                  setBusqueda({ estado: "nada" });
                }}
              >
                Confirmar
              </Boton>
            </div>
          </div>
        )}
        {busqueda.estado === "error" && (
          <p
            role="status"
            className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-2"
          >
            {busqueda.mensaje}
          </p>
        )}
        {campo("legalName", "Razón social", {
          max: 160,
          ayuda: "Como figura en tu constancia de inscripción de ARCA.",
        })}
        <div
          data-revisar={avisos.vatCondition ? "" : undefined}
          className={etiqueta}
        >
          <p>Condición frente al IVA</p>
          <div className="mt-1.5 font-normal">
            <ProductFilterSelect
              compact
              label="Condición frente al IVA"
              icon={null}
              disabled={busy}
              value={profile.vatCondition}
              options={condiciones}
              onChange={(value) => cambiar("vatCondition", value)}
            />
          </div>
          <Ayuda>También está en la constancia.</Ayuda>
          {avisos.vatCondition && <Aviso>{avisos.vatCondition}</Aviso>}
        </div>
        {esResponsableInscripto(profile.vatCondition) && (
          <div className={`${etiqueta} sm:col-span-2`}>
            <p>Qué factura A te autorizó ARCA</p>
            <div className="mt-1.5 max-w-md font-normal">
              <ProductFilterSelect
                compact
                label="Qué factura A te autorizó ARCA"
                icon={null}
                disabled={busy}
                value={profile.aConRetencion ? "RETENCION" : "COMUN"}
                options={FACTURAS_A}
                onChange={(value) =>
                  onChange({
                    ...profile,
                    aConRetencion: value === "RETENCION",
                  })
                }
              />
            </div>
            <Ayuda>
              Casi todas usan la común. Si no estás seguro, preguntale a tu
              contador. La B para consumidor final sale igual con las dos.
            </Ayuda>
          </div>
        )}
      </Bloque>
      <Bloque
        titulo="Domicilio fiscal"
        icono={<MapPin size={16} className="text-teal-700" />}
      >
        <div className="sm:col-span-2">
          {campo("address", "Dirección", {
            max: 200,
            ayuda:
              "La de la constancia de ARCA, aunque el local esté en otro lado.",
          })}
        </div>
        {campo("city", "Localidad", { max: 100 })}
        {campo("province", "Provincia", { max: 100 })}
        {campo("postalCode", "Código postal", {
          max: 20,
          placeholder: "3300 o N3300ABC",
        })}
      </Bloque>
      <Bloque
        titulo="Datos impositivos"
        icono={<Landmark size={16} className="text-teal-700" />}
      >
        {campo("grossIncomeId", "Ingresos Brutos", {
          max: 60,
          ayuda:
            "El número de inscripción. Si no te corresponde, escribí «No contribuyente».",
        })}
        <div
          data-revisar={avisos.activityStart ? "" : undefined}
          className={etiqueta}
        >
          <p>Inicio de actividades</p>
          <div className="mt-1.5 font-normal">
            <SelectorFecha
              compact
              label="Inicio de actividades"
              disabled={busy}
              max={hoyArgentina(hoy)}
              value={profile.activityStart}
              onChange={(value) => cambiar("activityStart", value)}
            />
          </div>
          <Ayuda>La fecha que dice la constancia.</Ayuda>
          {avisos.activityStart && <Aviso>{avisos.activityStart}</Aviso>}
        </div>
      </Bloque>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {conSiguiente && (
          <>
            <p className="min-w-0 flex-1 basis-56 text-sm text-slate-500">
              Podés guardar aunque falten datos y completarlos después.
            </p>
            <Boton
              icono={<Save size={15} />}
              disabled={busy}
              onClick={() => onGuardar(false)}
            >
              Guardar borrador
            </Boton>
          </>
        )}
        <Boton
          type="submit"
          variante="primario"
          icono={conSiguiente ? <ArrowRight size={15} /> : <Save size={15} />}
          disabled={busy}
        >
          {busy
            ? "Guardando…"
            : conSiguiente
              ? "Guardar y continuar"
              : "Guardar cambios"}
        </Boton>
      </div>
    </form>
  );
}
