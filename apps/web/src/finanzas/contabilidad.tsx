import {
  recordarRespuesta,
  ultimaRespuesta,
  useEnPantalla,
} from "../lib/en-pantalla";
import { useMemoriaDePantallas } from "../lib/memoria-de-pantallas";
import { useRecordado } from "../lib/recordado";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  BookOpenText,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Download,
  FilePlus2,
  FolderTree,
  Landmark,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Scale,
  Sparkles,
  Tag,
  Undo2,
} from "lucide-react";
import { Boton } from "../boton";
import { cargaDiferida } from "../carga-diferida";
import {
  CellText,
  DataTable,
  DataTableCell,
  DataTableDetailRow,
  DataTableEmpty,
  DataTableEsperando,
  DataTableRow,
  StatusLabel,
} from "../data-table";
import { ProductFilterSelect } from "../product-filter-select";
import { SelectorFecha } from "../selector-fecha";
import { StatusToast } from "../status-toast";
import {
  aCsv,
  compararCodigos,
  descargar,
  estadoDeResultados,
  fechaCorta,
  hoyArgentina,
  importeParaPlanilla,
  inicioDeEjercicio,
  NOMBRE_TIPO_CONTABLE,
  ORIGENES_ASIENTO,
  periodoLargo,
  pesos,
  saldoConLado,
  situacionPatrimonial,
  type RenglonDeEstado,
} from "../lib/finanzas";
import {
  editarCuentaContable,
  obtenerDiario,
  obtenerPendientes,
  obtenerPlan,
  obtenerSumasYSaldos,
  type AlcanceFinanzas,
  type Asiento,
  type CuentaContable,
  type FiltrosDiario,
  type Pagina,
  type PeriodoPendiente,
  type SumasYSaldos,
} from "./api";
import { BotonContador } from "./contador";
import { AbriendoGuia, GuiaNoDisponible } from "./guia-piezas";
import {
  Aviso,
  Buscador,
  MenuAcciones,
  Paginador,
  BarraDeSeccion,
  Pestanas,
  TarjetaDato,
} from "./piezas";
import { Ayuda } from "../ayuda";
import {
  DialogoAnular,
  DialogoAsiento,
  DialogoCuentaContable,
  DialogoGenerar,
  DialogoMayor,
  DialogoPeriodos,
} from "./contabilidad-dialogos";
import { PestanaImpuestos } from "./impuestos";
import { SinRespuesta } from "../sin-respuesta";
import {
  filasRecordadas,
  filasSabidas,
  recordarFilas,
} from "../lib/filas-de-espera";
import {
  useCerrarConDatos,
  type AvisarConsulta,
} from "../lib/use-cerrar-con-datos";

/** Contabilidad (SISTEMA-151): libro diario, sumas y saldos, plan de cuentas e impuestos. */

// Barra de arriba (SISTEMA-191): con menos lugar, primero quedan en ícono los
// botones secundarios y después «Generar asientos»; con menos todavía, bajan a
// otro renglón y vuelve el texto.
const ICONO_SI_NO_ENTRA = {
  boton: "@min-[62rem]:@max-[84rem]:pr-1.5",
  texto: "@min-[62rem]:@max-[84rem]:sr-only",
};
const ICONO_SI_ES_ANGOSTO = {
  boton: "@min-[62rem]:@max-[70rem]:pr-1.5",
  texto: "@min-[62rem]:@max-[70rem]:sr-only",
};

type Pestana = "diario" | "sumas" | "plan" | "impuestos" | "guia";

// Se descarga aparte, apenas se entra; si falla (se publicó otra versión), avisa.
const GuiaContabilidad = cargaDiferida(
  () =>
    import("./guia-contabilidad").catch(() => ({ default: GuiaNoDisponible })),
  <AbriendoGuia />,
);

type Ventana =
  | { tipo: "asiento" }
  | { tipo: "anular"; asiento: Asiento }
  | { tipo: "generar"; periodo?: string }
  | { tipo: "periodos" }
  | { tipo: "cuenta"; cuenta?: CuentaContable; padre?: string }
  | { tipo: "mayor"; cuenta: CuentaContable };

const FILTROS_DIARIO: FiltrosDiario = {
  origenes: [],
  desde: "",
  hasta: "",
  buscar: "",
  pagina: 1,
};

const mensaje = (error: unknown) =>
  error instanceof Error ? error.message : "No se pudo consultar Contabilidad.";

export function ContabilidadWorkspace({
  token,
  organizationId,
  permissionCodes,
}: {
  token: string;
  organizationId: string;
  permissionCodes: readonly string[];
}) {
  const alcance: AlcanceFinanzas = { token, organizationId };
  const puedeOperar = permissionCodes.includes("ACCOUNTING_MANAGE");
  const [pestana, setPestana] = useEnPantalla<Pestana>(
    "contabilidad.pestana",
    "diario",
  );
  const [plan, setPlan] = useRecordado<CuentaContable[]>("plan-de-cuentas");
  const memoria = useMemoriaDePantallas();
  // Con lo de la última vez a la vista el botón ya se puede usar: generar no
  // duplica, y apagado un instante titilaba (SISTEMA-194).
  const [pendientesConfirmados, setPendientesConfirmados] = useState(
    Boolean(memoria?.pendientes),
  );
  // Si la última vez había documentos sin asiento, el aviso guarda su lugar
  // hasta la respuesta: si no, el libro bajaba de golpe (SISTEMA-194).
  const claveDePendientes = `sin-asiento:${organizationId}`;
  const [esperandoPendientes, setEsperandoPendientes] = useState(true);
  // La primera vez en esta PC no se sabe si va el aviso: aparece junto con el
  // libro, que si no se mostraba arriba y bajaba.
  const [sinSaber] = useState(() => !filasSabidas(claveDePendientes));
  const [pendientes, setPendientes] = useState<PeriodoPendiente[]>(
    memoria?.pendientes ?? [],
  );
  const [ventana, setVentana] = useState<Ventana>();
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  // La ventana se cierra con los importes nuevos ya a la vista (SISTEMA-194).
  const { consulta, alDia } = useCerrarConDatos();
  const listo = useCallback(
    async (texto: string) => {
      await alDia(() => setRevision((valor) => valor + 1));
      setVentana(undefined);
      setAviso(texto);
    },
    [alDia],
  );

  useEffect(() => GuiaContabilidad.precargar(), []);
  useEffect(() => {
    let vigente = true;
    const terminaPlan = consulta();
    const terminaPendientes = consulta();
    obtenerPlan({ token, organizationId })
      .then((datos) => {
        if (!vigente) return;
        setPlan([...datos].sort((a, b) => compararCodigos(a.codigo, b.codigo)));
        setError("");
      })
      .catch((causa: unknown) => vigente && setError(mensaje(causa)))
      .finally(terminaPlan);
    obtenerPendientes({ token, organizationId })
      .then((datos) => {
        if (vigente) {
          if (memoria) memoria.pendientes = datos.periodos;
          setPendientes(datos.periodos);
          setPendientesConfirmados(true);
          recordarFilas(
            claveDePendientes,
            datos.periodos.filter((item) => !item.cerrado && item.cantidad > 0)
              .length,
          );
        }
      })
      // Si falla, siguen los que se sabían.
      .catch(() => {})
      .finally(() => {
        if (vigente) setEsperandoPendientes(false);
        terminaPendientes();
      });
    return () => {
      vigente = false;
      terminaPlan();
      terminaPendientes();
    };
  }, [
    token,
    organizationId,
    revision,
    memoria,
    setPlan,
    claveDePendientes,
    consulta,
  ]);

  const conPendientes = pendientes.filter(
    (item) => !item.cerrado && item.cantidad > 0,
  );
  const lugarDelAviso =
    !conPendientes.length &&
    esperandoPendientes &&
    filasRecordadas(claveDePendientes) > 0;

  return (
    <div className="space-y-4">
      {aviso && <StatusToast message={aviso} onClose={() => setAviso("")} />}
      <BarraDeSeccion
        pestanas={
          <Pestanas
            etiqueta="Secciones de Contabilidad"
            valor={pestana}
            onChange={setPestana}
            opciones={[
              {
                id: "diario",
                ayuda:
                  "Todos los asientos en orden: cada operación anotada con su debe y su haber, como el libro que lleva el contador.",
                label: "Libro diario",
                icono: <BookOpen size={16} />,
              },
              {
                id: "sumas",
                ayuda:
                  "Cuánto se movió y cuánto quedó en cada cuenta en un período. También el estado de resultados y la situación patrimonial.",
                label: "Sumas y saldos",
                icono: <Scale size={16} />,
              },
              {
                id: "plan",
                ayuda:
                  "La lista de cuentas de la contabilidad (caja, bancos, mercaderías, ventas, gastos…) ordenadas por código.",
                label: "Plan de cuentas",
                icono: <FolderTree size={16} />,
              },
              {
                id: "impuestos",
                ayuda:
                  "Monotributo o responsable inscripto: cuánto facturaste contra el tope, el IVA de cada mes e ingresos brutos.",
                label: "Impuestos",
                icono: <Landmark size={16} />,
              },
              {
                id: "guia",
                ayuda:
                  "Cómo funciona Contabilidad, explicado paso a paso con gráficos y ejemplos para quien no es contador. Se puede imprimir.",
                label: "Guía",
                icono: <BookOpenText size={16} />,
              },
            ]}
          />
        }
      >
        <BotonContador
          alcance={alcance}
          permissionCodes={permissionCodes}
          soloIcono={ICONO_SI_NO_ENTRA}
        />
        {pestana !== "guia" && (
          <Boton
            icono={<RefreshCw size={15} />}
            soloIcono={ICONO_SI_NO_ENTRA}
            onClick={() => setRevision((valor) => valor + 1)}
            ayuda={
              "Vuelve a consultar, por si se cargó algo desde otra computadora."
            }
          >
            Actualizar
          </Boton>
        )}
        {pestana === "diario" && (
          <>
            <Boton
              icono={<CalendarCheck size={15} />}
              soloIcono={ICONO_SI_NO_ENTRA}
              onClick={() => setVentana({ tipo: "periodos" })}
              ayuda={
                "Cerrar un mes para que nadie lo modifique, y cerrar el ejercicio (el año contable)."
              }
            >
              Períodos
            </Boton>
            {puedeOperar && (
              <>
                <Boton
                  icono={<Sparkles size={15} />}
                  soloIcono={ICONO_SI_ES_ANGOSTO}
                  onClick={() => setVentana({ tipo: "generar" })}
                  ayuda={
                    "Arma los asientos de ventas, cobros, compras, pagos, ajustes de stock, transferencias entre empresas e impuestos de un mes. Se puede repetir: no duplica."
                  }
                >
                  Generar asientos
                </Boton>
                <Boton
                  variante="primario"
                  icono={<FilePlus2 size={15} />}
                  disabled={!plan}
                  onClick={() => setVentana({ tipo: "asiento" })}
                  ayuda={
                    "Carga a mano algo que no sale del sistema: sueldos, amortizaciones, un ajuste del contador."
                  }
                >
                  Nuevo asiento
                </Boton>
              </>
            )}
          </>
        )}
        {pestana === "plan" && puedeOperar && (
          <Boton
            variante="primario"
            icono={<Plus size={15} />}
            disabled={!plan}
            onClick={() => setVentana({ tipo: "cuenta" })}
            ayuda={
              "Agrega una cuenta al plan, por ejemplo un gasto que querés ver por separado."
            }
          >
            Nueva cuenta
          </Boton>
        )}
      </BarraDeSeccion>
      {error && pestana !== "guia" && <Aviso>{error}</Aviso>}
      {pestana === "guia" && <GuiaContabilidad onIr={setPestana} />}
      {pestana === "diario" && (
        <div
          className={`space-y-4 ${sinSaber && esperandoPendientes ? "invisible" : ""}`}
        >
          {(conPendientes.length > 0 || lugarDelAviso) && (
            <div
              className={lugarDelAviso ? "invisible" : undefined}
              aria-hidden={lugarDelAviso || undefined}
            >
              <Aviso
                tono="atencion"
                titulo="Hay documentos sin asiento"
                acciones={
                  puedeOperar && (
                    <Boton
                      variante="suave"
                      disabled={!pendientesConfirmados}
                      icono={<Sparkles size={14} />}
                      ayuda="Arma los asientos que faltan del último mes con documentos pendientes."
                      onClick={() =>
                        setVentana({
                          tipo: "generar",
                          periodo: conPendientes.at(-1)?.periodo,
                        })
                      }
                    >
                      Generar asientos
                    </Boton>
                  )
                }
              >
                {conPendientes
                  .map(
                    (item) =>
                      `${item.cantidad} en ${periodoLargo(item.periodo)}`,
                  )
                  .join(", ")}
                . Son ventas, cobros, compras, pagos, ajustes de stock o
                transferencias entre empresas que todavía no están en el libro
                diario; generarlos no duplica nada.
              </Aviso>
            </div>
          )}
          <PestanaDiario
            alcance={alcance}
            revision={revision}
            consulta={consulta}
            puedeOperar={puedeOperar}
            onAnular={(asiento) => setVentana({ tipo: "anular", asiento })}
          />
        </div>
      )}
      {pestana === "sumas" && (
        <PestanaSumas
          alcance={alcance}
          revision={revision}
          consulta={consulta}
          plan={plan}
          onMayor={(cuenta) => setVentana({ tipo: "mayor", cuenta })}
        />
      )}
      {pestana === "plan" && (
        <PestanaPlan
          plan={plan}
          fallo={!!error}
          puedeOperar={puedeOperar}
          onMayor={(cuenta) => setVentana({ tipo: "mayor", cuenta })}
          onRenombrar={(cuenta) => setVentana({ tipo: "cuenta", cuenta })}
          onSubcuenta={(padre) =>
            setVentana({ tipo: "cuenta", padre: padre.id })
          }
          onActivar={(cuenta, activa) =>
            void editarCuentaContable(alcance, cuenta.id, { activa })
              .then(() =>
                listo(
                  `Cuenta ${cuenta.codigo} ${activa ? "activada" : "desactivada"}.`,
                ),
              )
              .catch((causa: unknown) => setError(mensaje(causa)))
          }
        />
      )}
      {pestana === "impuestos" && (
        <PestanaImpuestos
          alcance={alcance}
          revision={revision}
          puedeOperar={puedeOperar}
          onAviso={setAviso}
        />
      )}
      {ventana?.tipo === "asiento" && plan && (
        <DialogoAsiento
          alcance={alcance}
          plan={plan}
          onClose={() => setVentana(undefined)}
          onListo={listo}
        />
      )}
      {ventana?.tipo === "anular" && (
        <DialogoAnular
          alcance={alcance}
          asiento={ventana.asiento}
          onClose={() => setVentana(undefined)}
          onListo={listo}
        />
      )}
      {ventana?.tipo === "generar" && (
        <DialogoGenerar
          alcance={alcance}
          periodoInicial={ventana.periodo}
          onClose={() => setVentana(undefined)}
          onListo={listo}
        />
      )}
      {ventana?.tipo === "periodos" && (
        <DialogoPeriodos
          alcance={alcance}
          puedeOperar={puedeOperar}
          onClose={() => setVentana(undefined)}
          onCambio={(texto) => {
            setAviso(texto);
            setRevision((valor) => valor + 1);
          }}
        />
      )}
      {ventana?.tipo === "cuenta" && plan && (
        <DialogoCuentaContable
          alcance={alcance}
          plan={plan}
          cuenta={ventana.cuenta}
          padreInicial={ventana.padre}
          onClose={() => setVentana(undefined)}
          onListo={listo}
        />
      )}
      {ventana?.tipo === "mayor" && (
        <DialogoMayor
          alcance={alcance}
          cuenta={ventana.cuenta}
          onClose={() => setVentana(undefined)}
        />
      )}
    </div>
  );
}

// --- Libro diario ---

function PestanaDiario({
  alcance,
  revision,
  consulta,
  puedeOperar,
  onAnular,
}: {
  alcance: AlcanceFinanzas;
  revision: number;
  consulta: AvisarConsulta;
  puedeOperar: boolean;
  onAnular: (asiento: Asiento) => void;
}) {
  const [filtros, setFiltros] = useEnPantalla(
    "contabilidad.diario",
    FILTROS_DIARIO,
  );
  const memoria = useMemoriaDePantallas();
  const [datos, setDatos] = useState<Pagina<Asiento, "asientos"> | undefined>(
    () =>
      filtros === FILTROS_DIARIO
        ? memoria?.diario
        : (ultimaRespuesta(memoria, "diario", JSON.stringify(filtros)) ??
          memoria?.diario),
  );
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [abiertos, setAbiertos] = useEnPantalla<ReadonlySet<string>>(
    "contabilidad.abiertos",
    () => new Set(),
  );
  const [exportando, setExportando] = useState(false);
  const [errorExportacion, setErrorExportacion] = useState("");
  const { token, organizationId } = alcance;
  useEffect(() => {
    let vigente = true;
    const termina = consulta();
    setCargando(true);
    setErrorExportacion("");
    const espera = window.setTimeout(
      () => {
        obtenerDiario({ token, organizationId }, filtros)
          .then((resultado) => {
            if (!vigente) return;
            if (filtros !== FILTROS_DIARIO)
              recordarRespuesta(
                memoria,
                "diario",
                JSON.stringify(filtros),
                resultado,
              );
            else if (memoria) memoria.diario = resultado;
            setDatos(resultado);
            setError("");
          })
          .catch((causa: unknown) => vigente && setError(mensaje(causa)))
          .finally(() => {
            if (vigente) setCargando(false);
            termina();
          });
      },
      filtros.buscar.trim() ? 250 : 0,
    );
    return () => {
      vigente = false;
      window.clearTimeout(espera);
      termina();
    };
  }, [token, organizationId, filtros, revision, memoria, consulta]);
  const cambiar = (cambio: Partial<FiltrosDiario>) =>
    setFiltros({ ...filtros, pagina: 1, ...cambio });
  const alternar = (id: string) =>
    setAbiertos((actuales) => {
      const nuevos = new Set(actuales);
      if (nuevos.has(id)) nuevos.delete(id);
      else nuevos.add(id);
      return nuevos;
    });
  const exportar = async () => {
    setExportando(true);
    setErrorExportacion("");
    try {
      const asientos: Asiento[] = [];
      for (let pagina = 1; pagina <= 100; pagina++) {
        const parte = await obtenerDiario(alcance, { ...filtros, pagina });
        asientos.push(...parte.asientos);
        if (pagina * parte.porPagina >= parte.total) break;
      }
      descargar(
        `libro-diario-${hoyArgentina()}.csv`,
        aCsv([
          [
            "N.º",
            "Fecha",
            "Descripción",
            "Origen",
            "Código",
            "Cuenta",
            "Debe",
            "Haber",
            "Detalle",
          ],
          ...asientos
            .slice()
            .reverse()
            .flatMap((asiento) =>
              asiento.lineas.map((linea) => [
                asiento.numero,
                fechaCorta(asiento.fecha),
                asiento.descripcion,
                asiento.origenNombre,
                linea.codigo,
                linea.cuenta,
                linea.debeMinor !== "0"
                  ? importeParaPlanilla(linea.debeMinor)
                  : "",
                linea.haberMinor !== "0"
                  ? importeParaPlanilla(linea.haberMinor)
                  : "",
                linea.detalle ?? "",
              ]),
            ),
        ]),
      );
    } catch (causa) {
      setErrorExportacion(mensaje(causa));
    } finally {
      setExportando(false);
    }
  };
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <Buscador
          etiqueta="Buscar asientos"
          placeholder="Descripción o número"
          valor={filtros.buscar}
          onChange={(buscar) => cambiar({ buscar })}
        />
        <div className="w-full sm:w-60">
          <ProductFilterSelect
            flotante
            label="Origen"
            icon={<Tag size={18} />}
            value={filtros.origenes[0] ?? ""}
            options={[{ value: "", label: "Todos" }, ...ORIGENES_ASIENTO]}
            onChange={(valor) => cambiar({ origenes: valor ? [valor] : [] })}
          />
        </div>
        <div className="w-full sm:w-44">
          <SelectorFecha
            label="Desde"
            icon={<CalendarDays size={18} />}
            value={filtros.desde}
            max={filtros.hasta || hoyArgentina()}
            onChange={(desde) => cambiar({ desde })}
          />
        </div>
        <div className="w-full sm:w-44">
          <SelectorFecha
            label="Hasta"
            icon={<CalendarDays size={18} />}
            value={filtros.hasta}
            min={filtros.desde || undefined}
            onChange={(hasta) => cambiar({ hasta })}
          />
        </div>
        <Boton
          alto="h-12"
          icono={<Download size={15} />}
          disabled={!!error || exportando || !datos?.total}
          onClick={() => void exportar()}
        >
          {exportando ? "Exportando…" : "Exportar"}
        </Boton>
      </div>
      {(error || errorExportacion) && (
        <div className="p-3">
          <Aviso>{error || errorExportacion}</Aviso>
        </div>
      )}
      <DataTable
        label="Libro diario"
        minWidthClass="min-w-200"
        columns={[
          { label: "", className: "w-10" },
          {
            label: "N.º",
            hint: {
              title: "N.º",
              text: "Número correlativo del asiento. No se saltea ni se repite.",
            },
          },
          { label: "Fecha" },
          { label: "Descripción" },
          {
            label: "Origen",
            hint: {
              title: "Origen",
              text: "De dónde salió: una venta, un cobro, un pago a proveedor, un impuesto o un asiento manual.",
            },
          },
          {
            label: "Importe",
            align: "right",
            hint: {
              title: "Importe",
              text: "El total del asiento. El debe y el haber siempre suman lo mismo (partida doble). Abrí el asiento para ver las cuentas.",
            },
          },
          { label: "", align: "right" },
        ]}
        footer={
          datos ? (
            <Paginador
              pagina={datos.pagina}
              porPagina={datos.porPagina}
              total={datos.total}
              onChange={(pagina) => setFiltros({ ...filtros, pagina })}
            />
          ) : null
        }
      >
        {!datos && cargando ? (
          <DataTableEsperando filas={10} columnas={7} alto="h-13" />
        ) : !datos ? (
          <DataTableEmpty colSpan={7}>
            <SinRespuesta />
          </DataTableEmpty>
        ) : !datos.asientos.length ? (
          <DataTableEmpty colSpan={7}>
            No hay asientos con estos filtros. Los automáticos se arman con
            Generar asientos.
          </DataTableEmpty>
        ) : (
          datos.asientos.map((asiento) => {
            const abierto = abiertos.has(asiento.id);
            return (
              <Fragment key={asiento.id}>
                <DataTableRow onToggle={() => alternar(asiento.id)}>
                  <DataTableCell>
                    <button
                      type="button"
                      aria-expanded={abierto}
                      aria-controls={`asiento-${asiento.id}`}
                      aria-label={`${abierto ? "Ocultar" : "Ver"} líneas del asiento ${asiento.numero}`}
                      onClick={() => alternar(asiento.id)}
                      className="grid size-7 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                    >
                      {abierto ? (
                        <ChevronDown size={15} />
                      ) : (
                        <ChevronRight size={15} />
                      )}
                    </button>
                  </DataTableCell>
                  <DataTableCell numeric className="font-semibold">
                    {asiento.numero}
                  </DataTableCell>
                  <DataTableCell className="whitespace-nowrap">
                    {fechaCorta(asiento.fecha)}
                  </DataTableCell>
                  <DataTableCell>
                    <CellText
                      primary={asiento.descripcion}
                      secondary={asiento.actorNombre ?? undefined}
                    />
                  </DataTableCell>
                  <DataTableCell>
                    <span className="whitespace-nowrap">
                      {asiento.origenNombre}
                    </span>
                    {asiento.anuladoPorNumero !== null && (
                      <span className="ml-2">
                        <StatusLabel tone="danger">
                          Anulado (N.º {asiento.anuladoPorNumero})
                        </StatusLabel>
                      </span>
                    )}
                  </DataTableCell>
                  <DataTableCell align="right" numeric>
                    {pesos(asiento.totalMinor)}
                  </DataTableCell>
                  <DataTableCell align="right">
                    {puedeOperar &&
                      asiento.origenTipo === "MANUAL" &&
                      asiento.anuladoPorNumero === null && (
                        <MenuAcciones
                          etiqueta={`Más acciones del asiento ${asiento.numero}`}
                          acciones={[
                            {
                              label: "Anular asiento",
                              icono: <Undo2 size={15} />,
                              peligro: true,
                              detalle:
                                "Crea un contraasiento que lo deja sin efecto. El original no se borra.",
                              onClick: () => onAnular(asiento),
                            },
                          ]}
                        />
                      )}
                  </DataTableCell>
                </DataTableRow>
                {abierto && (
                  <DataTableDetailRow id={`asiento-${asiento.id}`} colSpan={7}>
                    <table
                      className="w-full max-w-3xl text-sm"
                      aria-label={`Líneas del asiento ${asiento.numero}`}
                    >
                      <tbody>
                        {asiento.lineas.map((linea, indice) => (
                          <tr key={indice}>
                            <td
                              className={`py-1 ${linea.haberMinor !== "0" ? "pl-8" : ""} text-slate-700`}
                            >
                              <span className="mr-2 tabular-nums text-slate-400">
                                {linea.codigo}
                              </span>
                              {linea.cuenta}
                              {linea.detalle && (
                                <span className="ml-2 text-xs text-slate-500">
                                  {linea.detalle}
                                </span>
                              )}
                            </td>
                            <td className="w-36 py-1 text-right tabular-nums">
                              {linea.debeMinor !== "0"
                                ? pesos(linea.debeMinor)
                                : ""}
                            </td>
                            <td className="w-36 py-1 text-right tabular-nums">
                              {linea.haberMinor !== "0"
                                ? pesos(linea.haberMinor)
                                : ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </DataTableDetailRow>
                )}
              </Fragment>
            );
          })
        )}
      </DataTable>
    </section>
  );
}

// --- Sumas y saldos y estados contables ---

type VistaSumas = "sumas" | "resultados" | "patrimonial";

function PestanaSumas({
  alcance,
  revision,
  consulta,
  plan,
  onMayor,
}: {
  alcance: AlcanceFinanzas;
  revision: number;
  consulta: AvisarConsulta;
  plan?: CuentaContable[];
  onMayor: (cuenta: CuentaContable) => void;
}) {
  const hoy = hoyArgentina();
  const [vista, setVista] = useEnPantalla<VistaSumas>(
    "contabilidad.vista",
    "sumas",
  );
  // Sin elegir, el año hasta hoy: que no quede fijo el día en que se entró.
  const [desde = `${hoy.slice(0, 4)}-01-01`, setDesde] = useEnPantalla<
    string | undefined
  >("contabilidad.desde", undefined);
  const [hasta = hoy, setHasta] = useEnPantalla<string | undefined>(
    "contabilidad.hasta",
    undefined,
  );
  const [soloConMovimiento, setSoloConMovimiento] = useEnPantalla(
    "contabilidad.con-movimiento",
    true,
  );
  const [datos, setDatos] = useRecordado<SumasYSaldos>(
    "sumas-y-saldos",
    desde,
    hasta,
    soloConMovimiento,
  );
  const [error, setError] = useState("");
  const { token, organizationId } = alcance;
  useEffect(() => {
    let vigente = true;
    const termina = consulta();
    obtenerSumasYSaldos(
      { token, organizationId },
      { desde, hasta, soloConMovimiento },
    )
      .then((resultado) => {
        if (!vigente) return;
        setDatos(resultado);
        setError("");
      })
      .catch((causa: unknown) => vigente && setError(mensaje(causa)))
      .finally(termina);
    return () => {
      vigente = false;
      termina();
    };
  }, [
    token,
    organizationId,
    desde,
    hasta,
    soloConMovimiento,
    revision,
    setDatos,
    consulta,
  ]);
  const resultados = useMemo(
    () => estadoDeResultados(datos?.cuentas ?? []),
    [datos],
  );
  const patrimonial = useMemo(
    () =>
      situacionPatrimonial(
        datos?.cuentas ?? [],
        BigInt(datos?.resultadoEjercicioMinor ?? "0"),
      ),
    [datos],
  );
  const resultado = datos ? BigInt(datos.resultadoMinor) : 0n;
  const abrirMayor = (id: string) => {
    const cuenta = plan?.find((item) => item.id === id);
    if (cuenta) onMayor(cuenta);
  };
  const exportar = () => {
    if (!datos) return;
    const nombre = `${vista === "sumas" ? "sumas-y-saldos" : vista === "resultados" ? "estado-de-resultados" : "situacion-patrimonial"}-${desde}-a-${hasta}.csv`;
    if (vista === "sumas") {
      descargar(
        nombre,
        aCsv([
          [
            "Código",
            "Cuenta",
            "Tipo",
            "Saldo anterior",
            "Debe",
            "Haber",
            "Saldo deudor",
            "Saldo acreedor",
          ],
          ...datos.cuentas.map((fila) => [
            fila.codigo,
            fila.nombre,
            NOMBRE_TIPO_CONTABLE[fila.tipo] ?? fila.tipo,
            importeParaPlanilla(fila.saldoAnteriorMinor),
            importeParaPlanilla(fila.debeMinor),
            importeParaPlanilla(fila.haberMinor),
            importeParaPlanilla(fila.saldoDeudorMinor),
            importeParaPlanilla(fila.saldoAcreedorMinor),
          ]),
          [
            "",
            "Totales",
            "",
            "",
            importeParaPlanilla(datos.totalDebeMinor),
            importeParaPlanilla(datos.totalHaberMinor),
            importeParaPlanilla(datos.totalDeudorMinor),
            importeParaPlanilla(datos.totalAcreedorMinor),
          ],
        ]),
      );
      return;
    }
    const secciones =
      vista === "resultados"
        ? [
            { titulo: "Ingresos", ...resultados.ingresos },
            { titulo: "Gastos", ...resultados.gastos },
          ]
        : [
            { titulo: "Activo", ...patrimonial.activo },
            { titulo: "Pasivo", ...patrimonial.pasivo },
            { titulo: "Patrimonio neto", ...patrimonial.patrimonio },
          ];
    descargar(
      nombre,
      aCsv([
        ["Código", "Cuenta", "Importe"],
        ...secciones.flatMap((seccion) => [
          ["", seccion.titulo.toUpperCase(), ""],
          ...seccion.renglones.map((renglon) => [
            renglon.codigo,
            renglon.nombre,
            importeParaPlanilla(renglon.importe.toString()),
          ]),
          [
            "",
            `Total ${seccion.titulo.toLowerCase()}`,
            importeParaPlanilla(seccion.total.toString()),
          ],
        ]),
        vista === "resultados"
          ? [
              "",
              "Resultado del período",
              importeParaPlanilla(resultados.resultado.toString()),
            ]
          : [
              "",
              "Resultado del ejercicio",
              importeParaPlanilla(patrimonial.resultadoEjercicio.toString()),
            ],
      ]),
    );
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <TarjetaDato
          etiqueta="Activo"
          valor={datos ? pesos(patrimonial.activo.total) : "—"}
          ayuda="Lo que tiene la empresa: plata en caja y bancos, mercaderías, lo que te deben los clientes."
          icono={<Scale size={14} />}
        />
        <TarjetaDato
          etiqueta="Pasivo"
          valor={datos ? pesos(patrimonial.pasivo.total) : "—"}
          ayuda="Lo que debe la empresa: proveedores, impuestos y otras deudas."
          icono={<Scale size={14} />}
        />
        <TarjetaDato
          etiqueta={
            resultado < 0n ? "Pérdida del período" : "Ganancia del período"
          }
          valor={datos ? pesos(resultado < 0n ? -resultado : resultado) : "—"}
          ayuda="Ingresos menos gastos (incluido el costo de lo vendido) entre las fechas elegidas."
          icono={<Sparkles size={14} />}
          tono={resultado < 0n ? "salida" : "entrada"}
        />
      </div>
      {datos && datos.ejerciciosSinCerrar.length > 0 && (
        <Aviso
          tono="atencion"
          titulo={`Falta cerrar el ejercicio ${datos.ejerciciosSinCerrar.join(", ")}`}
        >
          Sus ingresos y gastos siguen sumando en el resultado. Cerralo desde
          Libro diario → Períodos.
        </Aviso>
      )}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 max-sm:w-[calc(100%-2.5rem)]">
            {(
              [
                ["sumas", "Sumas y saldos"],
                ["resultados", "Resultados"],
                ["patrimonial", "Situación patrimonial"],
              ] as const
            ).map(([valor, texto]) => (
              <button
                key={valor}
                type="button"
                aria-pressed={vista === valor}
                onClick={() => setVista(valor)}
                className={`h-10 min-w-0 rounded-lg px-1 leading-4 sm:px-3 sm:whitespace-nowrap ${vista === valor ? "bg-white text-marca-535 shadow-sm" : "text-slate-600"}`}
              >
                <span className="block text-xs leading-4 font-semibold sm:text-sm">
                  {texto}
                </span>
              </button>
            ))}
          </div>
          <Ayuda
            titulo={
              vista === "sumas"
                ? "Sumas y saldos"
                : vista === "resultados"
                  ? "Estado de resultados"
                  : "Situación patrimonial"
            }
          >
            {vista === "sumas"
              ? "Cada cuenta con lo que traía, lo que se movió en el período (debe y haber) y cómo quedó. Si el debe total no da igual al haber total, hay un error."
              : vista === "resultados"
                ? "Si la empresa ganó o perdió entre las dos fechas: ingresos menos gastos."
                : "Una foto al día elegido: lo que la empresa tiene (activo), lo que debe (pasivo) y lo que es de los dueños (patrimonio neto). Activo = pasivo + patrimonio neto."}
          </Ayuda>
          <div className="w-full sm:w-44">
            <SelectorFecha
              label="Desde"
              icon={<CalendarDays size={18} />}
              value={desde}
              max={hasta}
              permitirVacio={false}
              onChange={setDesde}
            />
          </div>
          <div className="w-full sm:w-44">
            <SelectorFecha
              label="Hasta"
              icon={<CalendarDays size={18} />}
              value={hasta}
              min={desde}
              permitirVacio={false}
              onChange={setHasta}
            />
          </div>
          {/* Siempre en su lugar: si aparecía al llegar los datos, los botones
              de al lado bajaban a otro renglón (SISTEMA-194). */}
          <Boton
            alto="h-12"
            icono={<CalendarDays size={15} />}
            ayuda="Pone las fechas desde el inicio del ejercicio actual hasta hoy."
            disabled={!datos}
            onClick={() => {
              if (!datos) return;
              setDesde(inicioDeEjercicio(hoy, datos.mesCierreEjercicio));
              setHasta(hoy);
            }}
          >
            Ejercicio en curso
          </Boton>
          {vista === "sumas" && (
            <label className="flex h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-600 shadow-sm">
              <input
                type="checkbox"
                checked={soloConMovimiento}
                onChange={(evento) =>
                  setSoloConMovimiento(evento.target.checked)
                }
                className="size-4 accent-teal-700"
              />
              Sólo cuentas con saldo o movimiento
            </label>
          )}
          <span className="flex-1" />
          <Boton
            alto="h-12"
            icono={<Download size={15} />}
            disabled={!datos?.cuentas.length}
            onClick={exportar}
          >
            Exportar
          </Boton>
        </div>
        {error && (
          <div className="p-3">
            <Aviso>{error}</Aviso>
          </div>
        )}
        {vista === "sumas" ? (
          <TablaSumas datos={datos} fallo={!!error} onMayor={abrirMayor} />
        ) : !datos && error ? (
          <p className="p-6 text-center">
            <SinRespuesta />
          </p>
        ) : !datos ? (
          <p className="aparece-si-tarda p-6 text-center text-sm text-slate-500">
            Consultando…
          </p>
        ) : vista === "resultados" ? (
          <div className="p-4">
            <p className="mb-3 text-sm text-slate-500">
              Del {fechaCorta(desde)} al {fechaCorta(hasta)}
            </p>
            <SeccionDeEstado
              titulo="Ingresos"
              {...resultados.ingresos}
              onMayor={abrirMayor}
            />
            <SeccionDeEstado
              titulo="Gastos"
              {...resultados.gastos}
              onMayor={abrirMayor}
            />
            <TotalDeEstado
              texto={
                resultados.resultado < 0n
                  ? "Pérdida del período"
                  : "Ganancia del período"
              }
              importe={resultados.resultado}
            />
          </div>
        ) : (
          <div className="p-4">
            <p className="mb-3 text-sm text-slate-500">
              Al {fechaCorta(hasta)}
            </p>
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <SeccionDeEstado
                  titulo="Activo"
                  {...patrimonial.activo}
                  onMayor={abrirMayor}
                />
              </div>
              <div>
                <SeccionDeEstado
                  titulo="Pasivo"
                  {...patrimonial.pasivo}
                  onMayor={abrirMayor}
                />
                <SeccionDeEstado
                  titulo="Patrimonio neto"
                  {...patrimonial.patrimonio}
                  extra={{
                    texto: "Resultado del ejercicio (sin refundir)",
                    importe: patrimonial.resultadoEjercicio,
                  }}
                  total={patrimonial.patrimonioTotal}
                  onMayor={abrirMayor}
                />
                <TotalDeEstado
                  texto="Pasivo + patrimonio neto"
                  importe={patrimonial.pasivoMasPatrimonio}
                />
              </div>
            </div>
            <div className="mt-4">
              {patrimonial.cuadra ? (
                <StatusLabel tone="ok">
                  El activo es igual al pasivo más el patrimonio neto
                </StatusLabel>
              ) : (
                <StatusLabel tone="danger">
                  No cuadra por{" "}
                  {pesos(
                    patrimonial.activo.total - patrimonial.pasivoMasPatrimonio,
                  )}
                </StatusLabel>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function TablaSumas({
  datos,
  fallo,
  onMayor,
}: {
  datos?: SumasYSaldos;
  fallo: boolean;
  onMayor: (id: string) => void;
}) {
  return (
    <DataTable
      label="Sumas y saldos"
      minWidthClass="min-w-235"
      columns={[
        { label: "Cuenta" },
        {
          label: "Saldo anterior",
          align: "right",
          hint: {
            title: "Saldo anterior",
            text: "Lo que traía la cuenta antes de la fecha desde (D deudor, A acreedor). Ingresos y gastos vuelven a cero con cada cierre de ejercicio.",
          },
        },
        {
          label: "Debe",
          align: "right",
          hint: {
            title: "Debe",
            text: "Lo que se anotó del lado izquierdo de la cuenta. En caja y bancos, la plata que entra; en gastos, lo que se gastó.",
          },
        },
        {
          label: "Haber",
          align: "right",
          hint: {
            title: "Haber",
            text: "Lo que se anotó del lado derecho. En caja y bancos, la plata que sale; en ventas, lo vendido.",
          },
        },
        {
          label: "Saldo deudor",
          align: "right",
          hint: {
            title: "Saldo deudor",
            text: "Cuando el debe supera al haber: típico de lo que tenés (caja, bancos, mercaderías) y de los gastos.",
          },
        },
        {
          label: "Saldo acreedor",
          align: "right",
          hint: {
            title: "Saldo acreedor",
            text: "Cuando el haber supera al debe: típico de lo que debés (proveedores, impuestos), del capital y de las ventas.",
          },
        },
      ]}
      footer={
        datos ? (
          <div className="flex flex-wrap justify-end gap-x-8 gap-y-2 border-t border-slate-200 bg-niebla-973 px-4 py-3 text-sm font-semibold tabular-nums text-slate-800">
            {/* A la izquierda: a la derecha corría los totales de sus columnas (SISTEMA-160). */}
            <span className="mr-auto">
              {datos.totalDebeMinor === datos.totalHaberMinor &&
              datos.totalDeudorMinor === datos.totalAcreedorMinor ? (
                <StatusLabel tone="ok">Balancea</StatusLabel>
              ) : (
                <StatusLabel tone="danger">No balancea</StatusLabel>
              )}
            </span>
            <span>Debe {pesos(datos.totalDebeMinor)}</span>
            <span>Haber {pesos(datos.totalHaberMinor)}</span>
            <span>Deudor {pesos(datos.totalDeudorMinor)}</span>
            <span>Acreedor {pesos(datos.totalAcreedorMinor)}</span>
          </div>
        ) : null
      }
    >
      {!datos && fallo ? (
        <DataTableEmpty colSpan={6}>
          <SinRespuesta />
        </DataTableEmpty>
      ) : !datos ? (
        <DataTableEsperando filas={10} columnas={6} alto="h-12" />
      ) : !datos.cuentas.length ? (
        <DataTableEmpty colSpan={6}>
          No hay asientos hasta esa fecha.
        </DataTableEmpty>
      ) : (
        datos.cuentas.map((fila) => (
          <DataTableRow key={fila.id}>
            <DataTableCell>
              <span
                className={`flex items-center gap-2 ${fila.imputable ? "text-slate-700" : "font-semibold text-slate-900"}`}
                style={{ paddingLeft: `${(fila.nivel - 1) * 16}px` }}
              >
                <span className="tabular-nums text-slate-400">
                  {fila.codigo}
                </span>
                {fila.imputable ? (
                  <button
                    type="button"
                    className="text-left hover:text-teal-700 hover:underline"
                    onClick={() => onMayor(fila.id)}
                  >
                    {fila.nombre}
                  </button>
                ) : (
                  fila.nombre
                )}
              </span>
            </DataTableCell>
            <DataTableCell
              align="right"
              numeric
              className={`whitespace-nowrap text-slate-500 ${fila.imputable ? "" : "font-semibold"}`}
            >
              {saldoConLado(fila.saldoAnteriorMinor)}
            </DataTableCell>
            {(
              [
                fila.debeMinor,
                fila.haberMinor,
                fila.saldoDeudorMinor,
                fila.saldoAcreedorMinor,
              ] as const
            ).map((importe, indice) => (
              <DataTableCell
                key={indice}
                align="right"
                numeric
                className={fila.imputable ? "" : "font-semibold"}
              >
                {importe !== "0" ? pesos(importe) : ""}
              </DataTableCell>
            ))}
          </DataTableRow>
        ))
      )}
    </DataTable>
  );
}

const AYUDA_DE_SECCION: Record<string, string> = {
  Ingresos: "Lo que entró por vender y otros ingresos del período.",
  Gastos:
    "Costo de lo vendido, sueldos, alquiler, servicios, comisiones e impuestos del período.",
  Activo:
    "Lo que tiene la empresa: caja, bancos, tarjetas a acreditar, mercaderías y lo que le deben.",
  Pasivo:
    "Lo que debe la empresa: proveedores, impuestos a pagar y otras deudas.",
  "Patrimonio neto":
    "Lo que es de los dueños: el capital puesto más las ganancias acumuladas.",
};

function SeccionDeEstado({
  titulo,
  renglones,
  total,
  extra,
  onMayor,
}: {
  titulo: string;
  renglones: RenglonDeEstado[];
  total: bigint;
  extra?: { texto: string; importe: bigint };
  onMayor: (id: string) => void;
}) {
  return (
    <section className="mb-5">
      <h3 className="flex items-center gap-1 border-b border-slate-200 pb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {titulo}
        {AYUDA_DE_SECCION[titulo] && (
          <Ayuda titulo={titulo}>{AYUDA_DE_SECCION[titulo]}</Ayuda>
        )}
      </h3>
      <ul className="text-sm">
        {renglones.map((renglon) => (
          <li
            key={renglon.id}
            className={`flex items-center justify-between gap-3 py-1 ${renglon.imputable ? "text-slate-700" : "font-semibold text-slate-900"}`}
            style={{ paddingLeft: `${(renglon.nivel - 1) * 14}px` }}
          >
            {renglon.imputable ? (
              <button
                type="button"
                className="text-left hover:text-teal-700 hover:underline"
                onClick={() => onMayor(renglon.id)}
              >
                {renglon.nombre}
              </button>
            ) : (
              <span>{renglon.nombre}</span>
            )}
            <span className="tabular-nums">{pesos(renglon.importe)}</span>
          </li>
        ))}
        {extra && extra.importe !== 0n && (
          <li className="flex items-center justify-between gap-3 py-1 pl-3.5 italic text-slate-700">
            <span>{extra.texto}</span>
            <span className="tabular-nums">{pesos(extra.importe)}</span>
          </li>
        )}
        {!renglones.length && !extra?.importe && (
          <li className="py-1 text-slate-400">Sin saldo</li>
        )}
      </ul>
      <p className="mt-1 flex justify-between border-t border-slate-100 pt-1.5 text-sm font-semibold tabular-nums text-slate-900">
        <span>Total {titulo.toLowerCase()}</span>
        <span>{pesos(total)}</span>
      </p>
    </section>
  );
}

function TotalDeEstado({ texto, importe }: { texto: string; importe: bigint }) {
  return (
    <p
      className={`flex justify-between rounded-xl px-4 py-3 text-base font-semibold tabular-nums ${importe < 0n ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}
    >
      <span>{texto}</span>
      <span>{pesos(importe < 0n ? -importe : importe)}</span>
    </p>
  );
}

// --- Plan de cuentas ---

function PestanaPlan({
  plan,
  fallo,
  puedeOperar,
  onMayor,
  onRenombrar,
  onSubcuenta,
  onActivar,
}: {
  plan?: CuentaContable[];
  fallo: boolean;
  puedeOperar: boolean;
  onMayor: (cuenta: CuentaContable) => void;
  onRenombrar: (cuenta: CuentaContable) => void;
  onSubcuenta: (padre: CuentaContable) => void;
  onActivar: (cuenta: CuentaContable, activa: boolean) => void;
}) {
  const [buscar, setBuscar] = useEnPantalla("plan.buscar", "");
  const [tipo, setTipo] = useEnPantalla("plan.tipo", "");
  const [verInactivas, setVerInactivas] = useEnPantalla(
    "plan.inactivas",
    false,
  );
  const visibles = useMemo(() => {
    if (!plan) return [];
    const texto = buscar.trim().toLowerCase();
    return plan.filter(
      (cuenta) =>
        (verInactivas || cuenta.activa) &&
        (!tipo || cuenta.tipo === tipo) &&
        (!texto ||
          cuenta.codigo.startsWith(texto) ||
          cuenta.nombre.toLowerCase().includes(texto)),
    );
  }, [plan, buscar, tipo, verInactivas]);
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <Buscador
          etiqueta="Buscar cuentas"
          placeholder="Código o nombre"
          valor={buscar}
          onChange={setBuscar}
        />
        <div className="w-full sm:w-52">
          <ProductFilterSelect
            flotante
            label="Tipo"
            icon={<Tag size={18} />}
            value={tipo}
            options={[
              { value: "", label: "Todos" },
              ...Object.entries(NOMBRE_TIPO_CONTABLE).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
            onChange={setTipo}
          />
        </div>
        <label className="flex h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-600 shadow-sm">
          <input
            type="checkbox"
            checked={verInactivas}
            onChange={(evento) => setVerInactivas(evento.target.checked)}
            className="size-4 accent-teal-700"
          />
          Ver desactivadas
        </label>
      </div>
      <DataTable
        label="Plan de cuentas"
        minWidthClass="min-w-180"
        columns={[
          { label: "Cuenta" },
          {
            label: "Tipo",
            hint: {
              title: "Tipo",
              text: "Activo (lo que tenés), pasivo (lo que debés), patrimonio neto (de los dueños), ingresos o gastos.",
            },
          },
          {
            label: "Uso",
            hint: {
              title: "Uso",
              text: "Las cuentas que agrupan suman a sus subcuentas; los asientos van a las imputables. Las de sistema las usan los asientos automáticos.",
            },
          },
          { label: "", align: "right" },
        ]}
      >
        {!plan && fallo ? (
          <DataTableEmpty colSpan={4}>
            <SinRespuesta />
          </DataTableEmpty>
        ) : !plan ? (
          <DataTableEsperando filas={10} columnas={4} alto="h-12" />
        ) : !visibles.length ? (
          <DataTableEmpty colSpan={4}>
            No hay cuentas con estos filtros.
          </DataTableEmpty>
        ) : (
          visibles.map((cuenta) => {
            const puedeTenerHijas =
              cuenta.activa &&
              !cuenta.sistema &&
              (!cuenta.imputable || !cuenta.usada);
            return (
              <DataTableRow key={cuenta.id}>
                <DataTableCell>
                  <span
                    className={`flex items-center gap-2 ${cuenta.imputable ? "text-slate-700" : "font-semibold text-slate-900"} ${cuenta.activa ? "" : "opacity-50"}`}
                    style={{ paddingLeft: `${(cuenta.nivel - 1) * 18}px` }}
                  >
                    <span className="tabular-nums text-slate-400">
                      {cuenta.codigo}
                    </span>
                    {cuenta.nombre}
                  </span>
                </DataTableCell>
                <DataTableCell className="text-slate-500">
                  {NOMBRE_TIPO_CONTABLE[cuenta.tipo]}
                </DataTableCell>
                <DataTableCell>
                  <span className="flex flex-wrap gap-1.5">
                    {cuenta.imputable ? (
                      <StatusLabel tone="ok">Imputable</StatusLabel>
                    ) : (
                      <StatusLabel tone="muted">Agrupa</StatusLabel>
                    )}
                    {cuenta.sistema && (
                      <StatusLabel tone="info">Sistema</StatusLabel>
                    )}
                    {!cuenta.activa && (
                      <StatusLabel tone="danger">Desactivada</StatusLabel>
                    )}
                  </span>
                </DataTableCell>
                <DataTableCell align="right">
                  <MenuAcciones
                    etiqueta={`Más acciones de ${cuenta.codigo} ${cuenta.nombre}`}
                    acciones={[
                      {
                        label: "Ver mayor",
                        icono: <BookOpen size={15} />,
                        onClick: () => onMayor(cuenta),
                        oculta: !cuenta.imputable,
                        detalle: "Todo lo que pasó por esta cuenta y su saldo.",
                      },
                      {
                        label: "Agregar subcuenta",
                        icono: <Plus size={15} />,
                        onClick: () => onSubcuenta(cuenta),
                        detalle: "Una cuenta más detallada dentro de esta.",
                        oculta: !puedeOperar || !puedeTenerHijas,
                      },
                      {
                        label: "Renombrar",
                        icono: <Pencil size={15} />,
                        onClick: () => onRenombrar(cuenta),
                        oculta: !puedeOperar,
                      },
                      {
                        label: cuenta.activa ? "Desactivar" : "Activar",
                        icono: <Power size={15} />,
                        onClick: () => onActivar(cuenta, !cuenta.activa),
                        detalle: cuenta.activa
                          ? "No se podrá usar en asientos nuevos."
                          : "Se vuelve a poder usar en asientos.",
                        peligro: cuenta.activa,
                        oculta: !puedeOperar || Boolean(cuenta.sistema),
                      },
                    ]}
                  />
                </DataTableCell>
              </DataTableRow>
            );
          })
        )}
      </DataTable>
    </section>
  );
}
