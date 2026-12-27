import { useId, useState, type ReactNode } from "react";
import type { AmbienteFiscal, EmpresaVinculada } from "@gestion/contracts";
import {
  BadgeCheck,
  Building2,
  ChevronDown,
  CircleCheck,
  Filter,
  Info,
  MessageSquareWarning,
  Pause,
  Play,
  PlugZap,
  Search,
  UsersRound,
} from "lucide-react";
import { Boton } from "./boton";
import { ConfirmarConResumen } from "./confirmar-con-resumen";
import { ListaDeConstancias } from "./constancias-arca";
import { StatusLabel } from "./data-table";
import { DatoParaCopiar } from "./dato-para-copiar";
import { EsperandoArca } from "./esperando-arca";
import { ENLACE_ARCA, EnlaceExterno } from "./guia-certificado";
import { formatearCuit } from "./lib/cuit";
import { NOMBRE_DE_CONDICION } from "./lib/datos-fiscales";
import { useEnPantalla } from "./lib/en-pantalla";
import { fechaYHora } from "./lib/finanzas";
import {
  aprobarEmpresa,
  getConstanciaDeEmpresa,
  marcarPasosDeEmpresa,
  pausarEmpresa,
  pedirCorreccion,
  reanudarEmpresa,
  verificarEmpresa,
} from "./lib/platform-arca-api";
import {
  MOTIVO_MINIMO,
  filtrarEmpresas,
  motivoObligatorio,
  porDueno,
  situacionDe,
  type FiltroDeEmpresas,
} from "./lib/platform-facturacion";
import { usePage } from "./lib/use-page";
import type { TareaDelPanel } from "./lib/use-tarea-del-panel";
import { Pagination } from "./pagination";
import { EnArca, PasosEnArca } from "./pasos-numerados";
import { PlatformEmpty } from "./platform-ui";
import { ProductFilterSelect } from "./product-filter-select";
import { reportCardClass } from "./report-states";

const POR_PAGINA = 10;

const FILTROS: { value: FiltroDeEmpresas; label: string }[] = [
  { value: "TODAS", label: "Todas" },
  { value: "REVISAR", label: "Para revisar" },
  { value: "PROBLEMA", label: "Con un problema" },
  { value: "ESPERA", label: "Sin terminar" },
  { value: "PAUSADA", label: "Pausadas" },
  { value: "CONECTADA", label: "Conectadas" },
];

type Contexto = {
  token: string;
  ambiente: AmbienteFiscal;
  /** Computador Fiscal con el que se firma; null si todavía no hay. */
  computador: string | null;
  poner: (empresas: EmpresaVinculada[]) => void;
  tarea: TareaDelPanel;
};

/** Las empresas que autorizaron, o están por hacerlo, juntas por dueño. */
export function EmpresasVinculadas({
  empresas,
  ...contexto
}: Contexto & { empresas: EmpresaVinculada[] }) {
  const [busqueda, setBusqueda] = useEnPantalla("facturacion.buscar", "");
  const [filtro, setFiltro] = useEnPantalla<FiltroDeEmpresas>(
    "facturacion.filtro",
    "TODAS",
  );
  const grupos = porDueno(filtrarEmpresas(empresas, filtro, busqueda));
  const { current, totalPages, setPage, visible } = usePage(
    grupos,
    POR_PAGINA,
    "facturacion.pagina",
  );
  if (!empresas.length)
    return (
      <div className={reportCardClass}>
        <PlatformEmpty
          icon={<Building2 size={22} />}
          title="Todavía ninguna empresa eligió la autorización"
        >
          Cada una la elige en Organización → Facturación. Cuando avise que ya
          la hizo en ARCA, aparece acá para que la revises.
        </PlatformEmpty>
      </div>
    );
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_260px]">
        <label className="flex h-12 items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:border-teal-400 focus-within:ring-2 focus-within:ring-teal-500/10">
          <Search size={17} aria-hidden="true" className="text-teal-600" />
          <input
            type="search"
            aria-label="Buscar por empresa, dueño o CUIT"
            placeholder="Buscar por empresa, dueño o CUIT"
            value={busqueda}
            onChange={(evento) => {
              setBusqueda(evento.target.value);
              setPage(1);
            }}
            className="h-full w-full min-w-0 bg-transparent text-sm outline-none"
          />
        </label>
        <ProductFilterSelect
          label="Estado"
          icon={<Filter size={17} />}
          value={filtro}
          options={FILTROS}
          onChange={(valor) => {
            setFiltro(valor as FiltroDeEmpresas);
            setPage(1);
          }}
        />
      </div>
      {visible.length === 0 ? (
        <div className={reportCardClass}>
          <PlatformEmpty
            icon={<Search size={22} />}
            title="Ninguna empresa coincide"
          >
            Probá con otro nombre, otro CUIT o cambiá el estado.
          </PlatformEmpty>
        </div>
      ) : (
        <ul className="space-y-4">
          {visible.map((grupo) => (
            <li key={grupo.clave} className={reportCardClass}>
              <h2 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-niebla-935 px-4 py-3 text-sm text-slate-600">
                <UsersRound
                  size={16}
                  aria-hidden="true"
                  className="text-teal-600"
                />
                <span className="font-semibold text-slate-800">
                  {grupo.duenos}
                </span>
                {grupo.empresas.length > 1 && (
                  <span>{grupo.empresas.length} empresas</span>
                )}
              </h2>
              <ul className="divide-y divide-slate-100">
                {grupo.empresas.map((empresa) => (
                  <Empresa key={empresa.id} empresa={empresa} {...contexto} />
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {grupos.length > POR_PAGINA && (
        <Pagination
          total={grupos.length}
          currentPage={current}
          totalPages={totalPages}
          pageSize={POR_PAGINA}
          noun="dueños"
          label="Páginas de empresas"
          onChange={setPage}
        />
      )}
    </div>
  );
}

function Empresa({
  empresa,
  ...contexto
}: Contexto & { empresa: EmpresaVinculada }) {
  const { situacion, texto, tono, detalle } = situacionDe(
    empresa,
    contexto.ambiente,
  );
  const [abierta, setAbierta] = useState(false);
  const id = useId();
  return (
    <li>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4">
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="break-words text-base font-semibold text-slate-900">
            {empresa.empresa}
          </h3>
          <p className="mt-0.5 text-sm text-slate-500">
            {empresa.cuit
              ? `CUIT ${formatearCuit(empresa.cuit)}`
              : "Todavía no cargó su CUIT"}
            {NOMBRE_DE_CONDICION[empresa.condicionIva] &&
              ` · ${NOMBRE_DE_CONDICION[empresa.condicionIva]}`}
          </p>
        </div>
        <div className="min-w-0 flex-1 basis-64">
          <StatusLabel large tone={tono}>
            <span className="font-semibold text-slate-800">{texto}</span>
          </StatusLabel>
          <p className="mt-0.5 break-words text-sm text-slate-500">{detalle}</p>
        </div>
        <Boton
          variante={
            situacion === "REVISAR" && !abierta ? "primario" : "secundario"
          }
          icono={
            <ChevronDown
              size={15}
              className={`transition-transform motion-reduce:transition-none ${abierta ? "rotate-180" : ""}`}
            />
          }
          aria-expanded={abierta}
          aria-controls={id}
          onClick={() => setAbierta((valor) => !valor)}
          className="min-w-[112px]"
        >
          {abierta ? "Cerrar" : situacion === "REVISAR" ? "Revisar" : "Ver"}
        </Boton>
      </div>
      <div id={id} hidden={!abierta}>
        {abierta && <DetalleDeEmpresa empresa={empresa} {...contexto} />}
      </div>
    </li>
  );
}

/** Lo que se abre con «Revisar»: datos, pasos en ARCA y la decisión. */
export function DetalleDeEmpresa({
  empresa,
  token,
  ambiente,
  computador,
  poner,
  tarea,
}: Contexto & { empresa: EmpresaVinculada }) {
  const [ventana, setVentana] = useState<"aprobar" | "corregir" | "pausar">();
  const { id, cuit, constancias, control } = empresa;
  const aprobada = empresa.aprobada?.cuit === cuit && Boolean(cuit);
  const cerrar = () => setVentana(undefined);
  /** Deja la lista como quedó; la ventana se cierra sola. */
  const cambiar = async (pedido: Promise<EmpresaVinculada[]>) =>
    poner(await tarea.conIngreso(pedido));
  const verificar = () =>
    tarea.hacer(async () => {
      const lista = await verificarEmpresa(token, id);
      poner(lista);
      return lista.find((una) => una.id === id)?.control?.resultado ===
        "CONECTADA"
        ? `ARCA reconoce la autorización de ${empresa.empresa}.`
        : undefined;
    }, "verificar");
  return (
    <div className="space-y-5 border-t border-slate-100 bg-slate-50/70 px-4 py-5">
      <Avisos empresa={empresa} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Bloque titulo="Datos que cargó la empresa">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Dato etiqueta="Razón social">{empresa.razonSocial || "—"}</Dato>
              <Dato etiqueta="CUIT">{formatearCuit(cuit) || "—"}</Dato>
              <Dato etiqueta="Frente al IVA">
                {NOMBRE_DE_CONDICION[empresa.condicionIva] ?? "—"}
              </Dato>
              <Dato etiqueta="Sucursales facturando">
                {empresa.sucursalesFacturando}
              </Dato>
            </dl>
          </Bloque>
          {ambiente === "PRODUCTION" && (
            <Bloque titulo="Constancia de ARCA (F3283/E)">
              {constancias.length === 0 ? (
                <p className="text-sm leading-6 text-slate-600">
                  No subió ninguna. Es el comprobante que da ARCA al autorizar:
                  la encuentra en el Administrador de Relaciones.
                </p>
              ) : (
                <ListaDeConstancias
                  constancias={constancias}
                  cuit={cuit}
                  cargar={(constanciaId) =>
                    tarea.conIngreso(
                      getConstanciaDeEmpresa(token, id, constanciaId),
                    )
                  }
                />
              )}
            </Bloque>
          )}
        </div>
        <Bloque titulo="Tu parte en ARCA">
          <TuParte
            empresa={empresa}
            ambiente={ambiente}
            computador={computador}
            enviando={tarea.enviando}
            onMarcar={(pasos) =>
              void tarea.hacer(async () =>
                poner(await marcarPasosDeEmpresa(token, id, pasos)),
              )
            }
          />
          {control && (
            <p className="mt-4 border-t border-slate-100 pt-4 text-sm leading-6 text-slate-600">
              Último control, el {fechaYHora(control.fecha)}:{" "}
              <span className="font-semibold text-slate-800">
                {control.resultado === "CONECTADA"
                  ? "ARCA la reconoce."
                  : (control.detalle ?? "no se pudo comprobar.")}
              </span>
            </p>
          )}
        </Bloque>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {tarea.haciendo === "verificar" && <EsperandoArca />}
        {empresa.pausada ? (
          <Boton
            icono={<Play size={15} />}
            disabled={tarea.enviando}
            onClick={() =>
              void tarea.hacer(async () => {
                poner(await reanudarEmpresa(token, id));
                return `${empresa.empresa} puede volver a facturar.`;
              })
            }
          >
            Reanudar
          </Boton>
        ) : aprobada ? (
          <Boton
            variante="peligro"
            icono={<Pause size={15} />}
            onClick={() => setVentana("pausar")}
          >
            Pausar
          </Boton>
        ) : (
          <Boton
            icono={<MessageSquareWarning size={15} />}
            onClick={() => setVentana("corregir")}
          >
            Pedir que corrija
          </Boton>
        )}
        {aprobada ? (
          <Boton
            variante={empresa.conexion === "CONNECTED" ? "suave" : "primario"}
            icono={<PlugZap size={15} />}
            disabled={tarea.enviando || Boolean(empresa.pausada)}
            onClick={() => void verificar()}
          >
            Verificar con ARCA
          </Boton>
        ) : (
          <Boton
            variante="primario"
            icono={<BadgeCheck size={15} />}
            disabled={!cuit}
            onClick={() => setVentana("aprobar")}
          >
            Aprobar
          </Boton>
        )}
      </div>
      {ventana === "aprobar" && (
        <Aprobar
          empresa={empresa}
          ambiente={ambiente}
          faltaTuParte={
            !(
              empresa.computadorAsociado &&
              (ambiente === "HOMOLOGATION" || empresa.designacionAceptada)
            ) && !empresa.yaHechaEnArca
          }
          onClose={cerrar}
          onConfirm={(motivo) =>
            cambiar(
              aprobarEmpresa(token, id, {
                cuit,
                ...(motivo ? { motivo } : {}),
                ...(empresa.otroDueno ? { confirmarOtroDueno: true } : {}),
              }),
            )
          }
        />
      )}
      {ventana === "corregir" && (
        <ConfirmarConResumen
          titulo="Pedir que corrija"
          icono={<MessageSquareWarning size={20} />}
          iconoDelBoton={<MessageSquareWarning size={15} />}
          boton="Mandarle el pedido"
          motivo={{
            etiqueta: "Qué tiene que corregir (lo ve la empresa)",
            ejemplo:
              "Por ejemplo: la constancia es de otro CUIT, subí la de la empresa",
            minimo: 5,
          }}
          onClose={cerrar}
          onConfirm={(nota) => cambiar(pedirCorreccion(token, id, nota))}
        >
          <p>
            {empresa.empresa} lo va a ver en su pantalla de Facturación y tiene
            que volver a avisarte cuando lo haya resuelto.
          </p>
        </ConfirmarConResumen>
      )}
      {ventana === "pausar" && (
        <ConfirmarConResumen
          peligro
          titulo={`Pausar a ${empresa.empresa}`}
          icono={<Pause size={20} />}
          iconoDelBoton={<Pause size={15} />}
          boton="Pausar"
          motivo={{
            etiqueta: "Motivo (lo ve la empresa)",
            ejemplo: "Por ejemplo: pidió la baja",
            minimo: 5,
          }}
          onClose={cerrar}
          onConfirm={(motivo) => cambiar(pausarEmpresa(token, id, motivo))}
        >
          <p>
            No va a poder vender con factura hasta que la reanudes. Puede seguir
            vendiendo con comprobante interno, y lo que ya facturó no cambia.
          </p>
        </ConfirmarConResumen>
      )}
    </div>
  );
}

function Aprobar({
  empresa,
  ambiente,
  faltaTuParte,
  onClose,
  onConfirm,
}: {
  empresa: EmpresaVinculada;
  ambiente: AmbienteFiscal;
  faltaTuParte: boolean;
  onClose: () => void;
  onConfirm: (motivo: string) => Promise<void>;
}) {
  const falta = motivoObligatorio(empresa, ambiente);
  return (
    <ConfirmarConResumen
      titulo={`Aprobar a ${empresa.empresa}`}
      icono={<BadgeCheck size={20} />}
      iconoDelBoton={<BadgeCheck size={15} />}
      boton="Aprobar"
      renglones={[
        ["CUIT", formatearCuit(empresa.cuit)],
        ["Razón social", empresa.razonSocial || "—"],
        [
          empresa.duenos.length === 1 ? "Dueño" : "Dueños",
          empresa.duenos.map(({ nombre }) => nombre).join(", ") || "—",
        ],
      ]}
      motivo={
        falta
          ? {
              etiqueta:
                falta === "OTRO_DUENO"
                  ? "Por qué dos dueños usan el mismo CUIT"
                  : "Cómo comprobaste que el CUIT es de esta empresa",
              ejemplo:
                falta === "OTRO_DUENO"
                  ? "Por ejemplo: son socios de la misma sociedad"
                  : "Por ejemplo: me mandó la constancia por WhatsApp",
              minimo: MOTIVO_MINIMO,
            }
          : undefined
      }
      onClose={onClose}
      onConfirm={onConfirm}
    >
      <p>
        El sistema va a poder facturar con este CUIT. Revisá que sea de esta
        empresa: ARCA no sabe quién usa el sistema. Al aprobar se le pregunta si
        reconoce la autorización; no se emite ninguna factura.
      </p>
      {faltaTuParte && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
          Todavía no marcaste tu parte en ARCA. Queda aprobada igual, y
          conectada recién cuando la hagas.
        </p>
      )}
      {falta === "OTRO_DUENO" && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-800">
          Ese CUIT ya lo usa {empresa.otroDueno}, que es de otro dueño.
        </p>
      )}
    </ConfirmarConResumen>
  );
}

/** Lo que conviene saber antes de decidir. */
function Avisos({ empresa }: { empresa: EmpresaVinculada }) {
  const avisos: [tono: "ambar" | "rojo" | "bien", texto: string][] = [];
  if (empresa.otroDueno)
    avisos.push([
      "rojo",
      `Ese CUIT ya lo usa ${empresa.otroDueno}, que es de otro dueño. Comprobá que sea correcto antes de aprobar.`,
    ]);
  if (empresa.mismoDuenoYaAprobado && empresa.aprobada?.cuit !== empresa.cuit)
    avisos.push([
      "bien",
      empresa.yaHechaEnArca
        ? "El mismo dueño ya tiene este CUIT conectado en otra empresa. En ARCA no hay que hacer nada más: alcanza con aprobarla."
        : "El mismo dueño ya usa este CUIT en otra empresa.",
    ]);
  if (empresa.proveedorAnterior)
    avisos.push([
      "ambar",
      "Autorizó a tu CUIT anterior. Si vuelve a hacer el trámite, queda con el actual.",
    ]);
  if (!avisos.length) return null;
  const tono = {
    ambar: "border-amber-200 bg-amber-50 text-amber-900",
    rojo: "border-rose-200 bg-rose-50 text-rose-800",
    bien: "border-emerald-200 bg-emerald-50 text-emerald-900",
  };
  return (
    <div className="space-y-2">
      {avisos.map(([cual, texto]) => (
        <p
          key={texto}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${tono[cual]}`}
        >
          <Info size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
          {texto}
        </p>
      ))}
    </div>
  );
}

/** Los pasos que hace la plataforma a mano en ARCA, con su casilla. */
function TuParte({
  empresa,
  ambiente,
  computador,
  enviando,
  onMarcar,
}: {
  empresa: EmpresaVinculada;
  ambiente: AmbienteFiscal;
  computador: string | null;
  enviando: boolean;
  onMarcar: (pasos: {
    designacionAceptada?: boolean;
    computadorAsociado?: boolean;
  }) => void;
}) {
  if (!computador)
    return (
      <p className="text-sm leading-6 text-slate-600">
        Primero terminá los pasos de «Mi certificado»: hace falta para asociarlo
        a esta empresa.
      </p>
    );
  // En ARCA se hace una vez por CUIT, aunque lo usen varias empresas.
  if (empresa.yaHechaEnArca && empresa.conexion !== "DENIED")
    return (
      <p className="flex items-start gap-2.5 text-sm leading-6 text-slate-600">
        <CircleCheck
          size={18}
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-teal-700"
        />
        Ya está hecha. En ARCA es una sola vez por CUIT, aunque el dueño lo use
        en varias empresas.
      </p>
    );
  const cuit = (
    <DatoParaCopiar
      etiqueta="CUIT de la empresa"
      valor={formatearCuit(empresa.cuit) || "—"}
      copia={empresa.cuit}
    />
  );
  if (ambiente === "HOMOLOGATION")
    return (
      <div className="space-y-4">
        {cuit}
        <Casilla
          marcada={Boolean(empresa.computadorAsociado)}
          disabled={enviando}
          onCambiar={(computadorAsociado) => onMarcar({ computadorAsociado })}
          titulo="Autoricé mi certificado para este CUIT"
        >
          <PasosEnArca
            pasos={[
              <>
                En <EnlaceExterno href={ENLACE_ARCA}>ARCA</EnlaceExterno>, abrí
                WSASS y tocá <EnArca>Crear autorización a servicio</EnArca>.
              </>,
              <>
                Elegí <strong>{computador}</strong>, en{" "}
                <EnArca>CUIT representado</EnArca> pegá el de la empresa y elegí
                el servicio <strong>wsfe</strong>.
              </>,
              <>
                Tocá <EnArca>Crear Autorización de Acceso</EnArca>.
              </>,
            ]}
          />
        </Casilla>
      </div>
    );
  return (
    <div className="space-y-4">
      {cuit}
      <Casilla
        marcada={Boolean(empresa.designacionAceptada)}
        disabled={enviando}
        onCambiar={(designacionAceptada) => onMarcar({ designacionAceptada })}
        titulo="1. Acepté la autorización"
      >
        <PasosEnArca
          pasos={[
            <>
              Entrá a{" "}
              <EnlaceExterno href={ENLACE_ARCA}>
                ARCA con tu clave
              </EnlaceExterno>{" "}
              y abrí <EnArca>Aceptación de Designación</EnArca>.
            </>,
            <>
              Buscá la de esta empresa y tocá <EnArca>Aceptar</EnArca>. Salí y
              volvé a entrar.
            </>,
          ]}
        />
      </Casilla>
      <Casilla
        marcada={Boolean(empresa.computadorAsociado)}
        disabled={enviando}
        onCambiar={(computadorAsociado) => onMarcar({ computadorAsociado })}
        titulo="2. Asocié mi Computador Fiscal"
      >
        <PasosEnArca
          pasos={[
            <>
              En <EnArca>Administrador de Relaciones de Clave Fiscal</EnArca>{" "}
              tocá <EnArca>Nueva Relación</EnArca>. En{" "}
              <EnArca>Representado</EnArca> elegí a la empresa.
            </>,
            <>
              <EnArca>Buscar</EnArca>, ARCA, <EnArca>WebServices</EnArca>,{" "}
              <EnArca>Facturación Electrónica</EnArca>.
            </>,
            <>
              En <EnArca>Representante</EnArca> elegí el Computador Fiscal{" "}
              <strong>{computador}</strong> y confirmá.
            </>,
          ]}
        />
      </Casilla>
    </div>
  );
}

function Casilla({
  marcada,
  disabled,
  titulo,
  onCambiar,
  children,
}: {
  marcada: boolean;
  disabled: boolean;
  titulo: string;
  onCambiar: (marcada: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-semibold text-slate-800">
        <input
          type="checkbox"
          checked={marcada}
          disabled={disabled}
          onChange={(evento) => onCambiar(evento.target.checked)}
          className="size-5 shrink-0 accent-teal-700"
        />
        {titulo}
      </label>
      {!marcada && <div className="mt-1 pl-8">{children}</div>}
    </div>
  );
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h4 className="mb-3 text-sm font-semibold text-slate-900">{titulo}</h4>
      {children}
    </section>
  );
}

function Dato({
  etiqueta,
  children,
}: {
  etiqueta: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-slate-500">{etiqueta}</dt>
      <dd className="mt-0.5 break-words font-semibold text-slate-800">
        {children}
      </dd>
    </div>
  );
}
