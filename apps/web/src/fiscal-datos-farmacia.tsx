import {
  useEffect,
  useId,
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

/** Una parte del formulario: de qué se trata a un lado y los campos al otro. */
function Bloque({
  titulo,
  ayuda,
  icono,
  children,
}: {
  titulo: string;
  ayuda: string;
  icono: ReactElement;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="grid gap-x-10 gap-y-4 border-t border-slate-100 pt-6 first:border-t-0 first:pt-0 @3xl:grid-cols-[250px_minmax(0,1fr)]"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535"
        >
          {icono}
        </span>
        <div className="min-w-0">
          <h4 id={id} className="text-sm font-semibold text-slate-900">
            {titulo}
          </h4>
          <p className="mt-0.5 text-sm leading-5 text-slate-500">{ayuda}</p>
        </div>
      </div>
      <div className="grid items-start gap-4 @xl:grid-cols-6">{children}</div>
    </div>
  );
}

/** El nombre del campo y, si falta, se dice al lado y no en otro renglón. */
const Nombre = ({
  falta,
  children,
}: {
  falta?: string;
  children: ReactNode;
}) => (
  <span className="flex items-baseline justify-between gap-3">
    <span>{children}</span>
    {falta && <span className="shrink-0 text-amber-800">{falta}</span>}
  </span>
);
/** El lugar del campo, marcado si hay algo para revisar. */
const Marco = ({
  revisar,
  children,
}: {
  revisar: boolean;
  children: ReactNode;
}) => (
  <span
    className={`mt-1.5 block rounded-lg font-normal ${revisar ? "ring-2 ring-amber-400" : ""}`}
  >
    {children}
  </span>
);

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
  /** Un botón de apoyo, en el pie. */
  alPie?: ReactNode;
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
    alPie,
    onChange,
    onGuardar,
    hoy,
  } = props;
  const [busqueda, setBusqueda] = useState<Busqueda>(
    props.busquedaInicial ?? { estado: "nada" },
  );
  const formulario = useRef<HTMLFormElement>(null);
  const equivocados = avisosDeDatosFiscales(profile, hoy);
  const vacios = camposSinCompletar(faltan, profile);
  /** Para llevar el cursor: los equivocados y los que faltan. */
  const revisar = (clave: CampoFiscal) =>
    equivocados[clave] || vacios[clave] ? "" : undefined;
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
    extra: {
      max: number;
      ancho: string;
      ayuda?: string;
      placeholder?: string;
    },
  ) => (
    <label
      data-revisar={revisar(clave)}
      className={`${etiqueta} ${extra.ancho}`}
    >
      <Nombre falta={vacios[clave]}>{nombre}</Nombre>
      <Marco revisar={revisar(clave) === ""}>
        <input
          disabled={busy}
          className={control}
          maxLength={extra.max}
          placeholder={extra.placeholder}
          value={profile[clave]}
          onChange={(event) => cambiar(clave, event.target.value)}
        />
      </Marco>
      {extra.ayuda && <Ayuda>{extra.ayuda}</Ayuda>}
      {equivocados[clave] && <Aviso>{equivocados[clave]}</Aviso>}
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
      className="@container space-y-6"
    >
      <Bloque
        titulo="Identificación"
        ayuda="Como figura en la constancia de inscripción de ARCA."
        icono={<Building2 size={18} />}
      >
        <div
          data-revisar={revisar("cuit")}
          className={`${etiqueta} ${buscarEnArca ? "@xl:col-span-6" : "@xl:col-span-2"}`}
        >
          <div className="flex flex-wrap items-end gap-2">
            <div className={buscarEnArca ? "w-60 max-w-full" : "w-full"}>
              <label htmlFor="cuit-emisor">
                <Nombre falta={vacios.cuit}>CUIT de la empresa</Nombre>
              </label>
              <Marco revisar={revisar("cuit") === ""}>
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
              </Marco>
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
          {buscarEnArca && (
            <Ayuda>Con «Buscar en ARCA» completamos el resto por vos.</Ayuda>
          )}
          {equivocados.cuit && <Aviso>{equivocados.cuit}</Aviso>}
        </div>
        {busqueda.estado === "encontrado" && (
          <div
            role="group"
            aria-label="¿Estos son tus datos?"
            className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 @xl:col-span-6"
          >
            <p className="text-sm font-semibold text-teal-900">
              ¿Estos son tus datos?
            </p>
            <dl className="mt-2 grid gap-x-4 gap-y-2 text-sm text-slate-700 @xl:grid-cols-2">
              <div>
                <dt className="text-slate-500">Razón social</dt>
                <dd className="font-medium">{busqueda.datos.nombre}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Condición frente al IVA</dt>
                <dd className="font-medium">{busqueda.datos.condicionIva}</dd>
              </div>
              <div className="@xl:col-span-2">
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
            className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 @xl:col-span-6"
          >
            {busqueda.mensaje}
          </p>
        )}
        {campo("legalName", "Razón social", {
          max: 160,
          ancho: buscarEnArca ? "@xl:col-span-3" : "@xl:col-span-4",
        })}
        <div
          data-revisar={revisar("vatCondition")}
          className={`${etiqueta} @xl:col-span-3`}
        >
          <Nombre falta={vacios.vatCondition}>Condición frente al IVA</Nombre>
          <Marco revisar={revisar("vatCondition") === ""}>
            <ProductFilterSelect
              compact
              label="Condición frente al IVA"
              icon={null}
              disabled={busy}
              value={profile.vatCondition}
              options={condiciones}
              onChange={(value) => cambiar("vatCondition", value)}
            />
          </Marco>
        </div>
        {esResponsableInscripto(profile.vatCondition) && (
          <div className={`${etiqueta} @xl:col-span-3`}>
            <Nombre>Qué factura A te autorizó ARCA</Nombre>
            <Marco revisar={false}>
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
            </Marco>
            <Ayuda>
              Casi todas usan la común. Si no estás seguro, preguntale a tu
              contador. La B para consumidor final sale igual con las dos.
            </Ayuda>
          </div>
        )}
      </Bloque>
      <Bloque
        titulo="Domicilio fiscal"
        ayuda="El de la constancia, aunque el local esté en otro lado."
        icono={<MapPin size={18} />}
      >
        {campo("address", "Dirección", { max: 200, ancho: "@xl:col-span-4" })}
        {campo("postalCode", "Código postal", {
          max: 20,
          ancho: "@xl:col-span-2",
          placeholder: "3300 o N3300ABC",
        })}
        {campo("city", "Localidad", { max: 100, ancho: "@xl:col-span-3" })}
        {campo("province", "Provincia", { max: 100, ancho: "@xl:col-span-3" })}
      </Bloque>
      <Bloque
        titulo="Datos impositivos"
        ayuda="La fecha de inicio también está en la constancia."
        icono={<Landmark size={18} />}
      >
        {campo("grossIncomeId", "Ingresos Brutos", {
          max: 60,
          ancho: "@xl:col-span-3",
          ayuda: "Si no te corresponde, escribí «No contribuyente».",
        })}
        <div
          data-revisar={revisar("activityStart")}
          className={`${etiqueta} @xl:col-span-3`}
        >
          <Nombre falta={vacios.activityStart}>Inicio de actividades</Nombre>
          <Marco revisar={revisar("activityStart") === ""}>
            <SelectorFecha
              compact
              label="Inicio de actividades"
              disabled={busy}
              max={hoyArgentina(hoy)}
              value={profile.activityStart}
              onChange={(value) => cambiar("activityStart", value)}
            />
          </Marco>
          {equivocados.activityStart && (
            <Aviso>{equivocados.activityStart}</Aviso>
          )}
        </div>
      </Bloque>
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-5">
        {alPie}
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          {conSiguiente && (
            <Boton
              icono={<Save size={15} />}
              disabled={busy}
              onClick={() => onGuardar(false)}
            >
              Guardar borrador
            </Boton>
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
      </div>
    </form>
  );
}
