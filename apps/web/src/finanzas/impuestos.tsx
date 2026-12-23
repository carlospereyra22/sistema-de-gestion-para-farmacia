import { useEffect, useState } from "react";
import { useEnPantalla } from "../lib/en-pantalla";
import { useRecordado } from "../lib/recordado";
import {
  CalendarDays,
  Gauge,
  Landmark,
  Pencil,
  Receipt,
  Save,
  Scale,
  TrendingUp,
  X,
} from "lucide-react";
import { Boton } from "../boton";
import {
  CellText,
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableEsperando,
  DataTableRow,
  StatusLabel,
} from "../data-table";
import { MoneyInput } from "../money-input";
import { ProductFilterSelect } from "../product-filter-select";
import { SelectorFecha } from "../selector-fecha";
import {
  aCentavos,
  aPuntosBasicos,
  aTextoDeImporte,
  fechaCorta,
  hoyArgentina,
  iva21DeNeto,
  periodoCorto,
  periodoLargo,
  pesos,
  porcentaje,
  ultimosPeriodos,
} from "../lib/finanzas";
import {
  configurarImpuestos,
  guardarEscala,
  guardarIvaCompra,
  obtenerImpuestos,
  obtenerIvaCompras,
  type AlcanceFinanzas,
  type CondicionFiscal,
  type EvaluacionMonotributo,
  type FacturaIvaCompra,
  type ResumenImpuestos,
} from "./api";
import { Ayuda } from "../ayuda";
import { Aviso, campo, ConAyuda, Dialogo, TarjetaDato } from "./piezas";

/**
 * Impuestos (SISTEMA-151): la condición fiscal de la farmacia y lo que lleva
 * un contador cada mes: monotributo contra su tope, o IVA (débito, crédito,
 * percepciones y saldo), ingresos brutos y el libro IVA compras.
 */

const mensaje = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "No se pudo consultar los impuestos.";

const CATEGORIAS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K"];

export function PestanaImpuestos({
  alcance,
  puedeOperar,
  revision,
  onAviso,
}: {
  alcance: AlcanceFinanzas;
  puedeOperar: boolean;
  revision: number;
  onAviso: (texto: string) => void;
}) {
  const [datos, setDatos] = useRecordado<ResumenImpuestos>("impuestos");
  const [error, setError] = useState("");
  const [propia, setPropia] = useState(0);
  const [editarEscala, setEditarEscala] = useState(false);
  const { token, organizationId } = alcance;
  useEffect(() => {
    let vigente = true;
    obtenerImpuestos({ token, organizationId })
      .then((resultado) => {
        if (!vigente) return;
        setDatos(resultado);
        setError("");
      })
      .catch((causa: unknown) => vigente && setError(mensaje(causa)));
    return () => {
      vigente = false;
    };
  }, [token, organizationId, revision, propia, setDatos]);
  // El que guardó espera los datos nuevos: si no, la ventana se cerraba y se
  // veía un momento lo anterior (SISTEMA-194).
  const recargar = async (texto: string) => {
    try {
      setDatos(await obtenerImpuestos({ token, organizationId }));
    } catch {
      setPropia((valor) => valor + 1);
    }
    onAviso(texto);
  };
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos)
    return (
      <p className="aparece-si-tarda py-10 text-center text-sm text-slate-500">
        Calculando los impuestos de los últimos 12 meses…
      </p>
    );
  const ri = datos.condicionFiscal === "RESPONSABLE_INSCRIPTO";
  return (
    <div className="space-y-4">
      <CondicionFiscalCard
        alcance={alcance}
        datos={datos}
        puedeOperar={puedeOperar}
        onGuardado={recargar}
      />
      {ri ? (
        <PanelIva datos={datos} />
      ) : (
        <PanelMonotributo
          datos={datos}
          puedeOperar={puedeOperar}
          onEditarEscala={() => setEditarEscala(true)}
        />
      )}
      {datos.alicuotaIibbBp ? <PanelIibb datos={datos} /> : null}
      {ri && (
        <LibroIvaCompras
          alcance={alcance}
          puedeOperar={puedeOperar}
          onAviso={onAviso}
        />
      )}
      <Aviso tono="info" titulo="Cómo se registran los impuestos">
        Los impuestos del mes (cuota del monotributo o IVA, e ingresos brutos)
        se registran al generar los asientos de un mes terminado, a «Impuestos a
        pagar». El pago se carga en Tesorería como egreso contra esa cuenta.
        Esto ayuda al contador; no reemplaza las declaraciones juradas.
      </Aviso>
      {editarEscala && (
        <DialogoEscala
          alcance={alcance}
          datos={datos}
          onClose={() => setEditarEscala(false)}
          onListo={async (texto) => {
            await recargar(texto);
            setEditarEscala(false);
          }}
        />
      )}
    </div>
  );
}

export function CondicionFiscalCard({
  alcance,
  datos,
  puedeOperar,
  onGuardado,
}: {
  alcance: AlcanceFinanzas;
  datos: ResumenImpuestos;
  puedeOperar: boolean;
  onGuardado: (texto: string) => void | Promise<void>;
}) {
  // Sin tocar, lo guardado; lo cambiado sin guardar sigue al ir a otra pantalla
  // y volver (SISTEMA-194).
  const [borrador, setBorrador] = useEnPantalla<
    { condicion: CondicionFiscal; categoria: string; iibb: string } | undefined
  >("impuestos.condicion", undefined);
  const puesto = borrador ?? {
    condicion: datos.condicionFiscal,
    categoria: datos.categoriaMonotributo ?? "",
    iibb:
      datos.alicuotaIibbBp === null
        ? ""
        : String(datos.alicuotaIibbBp / 100).replace(".", ","),
  };
  const { condicion, categoria, iibb } = puesto;
  const setCondicion = (nueva: CondicionFiscal) =>
    setBorrador({ ...puesto, condicion: nueva });
  const setCategoria = (nueva: string) =>
    setBorrador({ ...puesto, categoria: nueva });
  const setIibb = (nueva: string) => setBorrador({ ...puesto, iibb: nueva });
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const alicuota = iibb.trim() ? aPuntosBasicos(iibb) : null;
  // Escrita pero no es un porcentaje: cuenta como cambio, para que Guardar lo
  // avise en lugar de quedar apagado sin decir por qué.
  const alicuotaMal = Boolean(iibb.trim()) && alicuota === null;
  const cambiado =
    condicion !== datos.condicionFiscal ||
    categoria !== (datos.categoriaMonotributo ?? "") ||
    alicuotaMal ||
    alicuota !== datos.alicuotaIibbBp;
  // Llegó lo guardado y es lo mismo: deja de ser un borrador. Sólo ahí, para no
  // tocar el campo mientras se escribe.
  useEffect(() => {
    if (!cambiado) setBorrador(undefined);
  }, [datos]); // eslint-disable-line react-hooks/exhaustive-deps
  const guardar = async () => {
    if (alicuotaMal) {
      setError(
        "La alícuota de ingresos brutos va como porcentaje, por ejemplo 3,5.",
      );
      return;
    }
    setOcupado(true);
    setError("");
    try {
      await configurarImpuestos(alcance, {
        condicionFiscal: condicion,
        ...(condicion === "MONOTRIBUTO" && categoria
          ? { categoriaMonotributo: categoria }
          : {}),
        ...(alicuota !== null ? { alicuotaIibbBp: alicuota } : {}),
      });
      await onGuardado("Condición fiscal guardada.");
    } catch (causa) {
      setError(mensaje(causa));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-3 flex items-center gap-2 font-semibold text-slate-800">
        <Landmark size={17} className="text-teal-700" /> Condición fiscal de la
        empresa
      </h3>
      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_200px_200px_auto]">
        <div className="text-sm text-slate-500">
          <p className="mb-1 flex items-center gap-1">
            Condición ante ARCA
            <Ayuda titulo="Condición ante ARCA">
              Monotributo: pagás una cuota fija por mes según cuánto facturás.
              Responsable inscripto: cobrás y pagás IVA cada mes. Figura en tu
              constancia de inscripción de ARCA.
            </Ayuda>
          </p>
          <ProductFilterSelect
            compact
            label="Condición ante ARCA"
            icon={null}
            value={condicion}
            disabled={!puedeOperar}
            options={[
              { value: "MONOTRIBUTO", label: "Monotributo" },
              {
                value: "RESPONSABLE_INSCRIPTO",
                label: "Responsable inscripto",
              },
            ]}
            onChange={(valor) => setCondicion(valor as CondicionFiscal)}
          />
        </div>
        {condicion === "MONOTRIBUTO" && (
          <div className="text-sm text-slate-500">
            <p className="mb-1 flex items-center gap-1">
              Categoría
              <Ayuda titulo="Categoría">
                La letra que figura en tu credencial del monotributo (A a K).
                Define el tope de facturación anual y la cuota.
              </Ayuda>
            </p>
            <ProductFilterSelect
              compact
              label="Categoría del monotributo"
              icon={null}
              value={categoria}
              disabled={!puedeOperar}
              options={[
                { value: "", label: "Elegí…" },
                ...CATEGORIAS.map((valor) => ({
                  value: valor,
                  label: `Categoría ${valor}`,
                })),
              ]}
              onChange={setCategoria}
            />
          </div>
        )}
        <label className="text-sm text-slate-500">
          <ConAyuda
            titulo="Ingresos brutos"
            ayuda="El porcentaje que cobra tu provincia sobre lo que vendés (por ejemplo 3,5). Lo dice tu contador o la constancia de la provincia. Vacío si no lo querés calcular."
          >
            Ingresos brutos (%)
          </ConAyuda>
          <input
            className={`${campo} mt-1 tabular-nums`}
            inputMode="decimal"
            placeholder="Ej. 3,5"
            disabled={!puedeOperar}
            value={iibb}
            onChange={(evento) => setIibb(evento.target.value)}
          />
        </label>
        {puedeOperar && (
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            disabled={!cambiado || ocupado}
            onClick={() => void guardar()}
          >
            {ocupado ? "Guardando…" : "Guardar"}
          </Boton>
        )}
      </div>
      {condicion === "RESPONSABLE_INSCRIPTO" &&
        datos.condicionFiscal === "MONOTRIBUTO" && (
          <div className="mt-3">
            <Aviso tono="atencion" titulo="La facturación no cambia">
              Un responsable inscripto factura A o B. Esta gestión emite factura
              C: el IVA se calcula sobre lo vendido para la contabilidad, pero
              la facturación electrónica sigue igual.
            </Aviso>
          </div>
        )}
      {error && (
        <div className="mt-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
    </section>
  );
}

const TONO_NIVEL: Record<string, "ok" | "warning" | "danger"> = {
  OK: "ok",
  ATENCION: "warning",
  ALERTA: "danger",
  EXCEDE_CATEGORIA: "danger",
  EXCLUSION: "danger",
};

function BarraDeUso({ evaluacion }: { evaluacion: EvaluacionMonotributo }) {
  const ancho = Math.min(100, evaluacion.usoBp / 100);
  const color =
    evaluacion.usoBp >= 9500
      ? "bg-rose-500"
      : evaluacion.usoBp >= 8000
        ? "bg-amber-500"
        : "bg-emerald-500";
  return (
    <div
      role="meter"
      aria-label="Uso del tope del monotributo"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ancho)}
      className="relative h-4 overflow-hidden rounded-full bg-slate-100"
    >
      <div className={`h-full ${color}`} style={{ width: `${ancho}%` }} />
      <span
        aria-hidden
        className="absolute inset-y-0 border-l-2 border-dashed border-slate-400"
        style={{ left: "80%" }}
      />
    </div>
  );
}

export function PanelMonotributo({
  datos,
  puedeOperar,
  onEditarEscala,
}: {
  datos: ResumenImpuestos;
  puedeOperar: boolean;
  onEditarEscala: () => void;
}) {
  const { porFacturado, porVentas } = datos.monotributo;
  const vendioMasQueFacturo =
    BigInt(datos.monotributo.ventas12MesesMinor) >
    BigInt(datos.monotributo.facturado12MesesMinor);
  const escalaDesde = datos.escala[0]?.vigenteDesde;
  return (
    <section className="space-y-4">
      {!datos.categoriaMonotributo && (
        <Aviso tono="atencion" titulo="Falta la categoría del monotributo">
          Elegila arriba, en «Condición fiscal», para compararla con su tope y
          registrar la cuota de cada mes.
        </Aviso>
      )}
      {porFacturado.mensaje && (
        <Aviso
          tono={porFacturado.nivel === "ATENCION" ? "atencion" : "error"}
          titulo={
            porFacturado.nivel === "ATENCION"
              ? "Te acercás al tope de la categoría"
              : porFacturado.nivel === "ALERTA"
                ? "Estás muy cerca del tope de la categoría"
                : porFacturado.nivel === "EXCLUSION"
                  ? "Superaste el tope del monotributo"
                  : "Superaste el tope de tu categoría"
          }
        >
          {porFacturado.mensaje}
        </Aviso>
      )}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="flex items-center gap-2 font-semibold text-slate-800">
            <Gauge size={17} className="text-teal-700" /> Facturado en los
            últimos 12 meses
            <Ayuda titulo="Facturado en los últimos 12 meses">
              ARCA mira lo facturado en los últimos doce meses y lo compara con
              el tope de tu categoría. La raya punteada marca el 80 %: desde ahí
              conviene prever la recategorización.
            </Ayuda>
          </h3>
          <StatusLabel tone={TONO_NIVEL[porFacturado.nivel] ?? "ok"}>
            {porcentaje(porFacturado.usoBp)} del tope
            {porFacturado.categoriaDeReferencia
              ? ` de la ${porFacturado.categoriaDeReferencia}`
              : ""}
          </StatusLabel>
        </div>
        <BarraDeUso evaluacion={porFacturado} />
        <p className="mt-2 text-sm tabular-nums text-slate-600">
          {pesos(datos.monotributo.facturado12MesesMinor)} de{" "}
          {pesos(porFacturado.topeMinor)}
          {BigInt(porFacturado.margenMinor) > 0n
            ? ` · quedan ${pesos(porFacturado.margenMinor)}`
            : ""}
          {porFacturado.mesesHastaTope !== null &&
            porFacturado.mesesHastaTope < 12 &&
            ` · al ritmo actual llegás al tope en unos ${porFacturado.mesesHastaTope} meses`}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaDato
          etiqueta="Categoría actual"
          ayuda="La que tenés hoy, según lo que elegiste arriba."
          valor={datos.categoriaMonotributo ?? "—"}
          icono={<Scale size={14} />}
        />
        <TarjetaDato
          etiqueta="Corresponde por lo facturado"
          ayuda="La categoría más baja cuyo tope cubre lo facturado en 12 meses. Si es mayor que la actual, te toca recategorizarte (ARCA recategoriza en enero y julio)."
          valor={porFacturado.categoriaQueCorresponde ?? "Excede la K"}
          icono={<TrendingUp size={14} />}
          tono={
            porFacturado.categoriaQueCorresponde &&
            porFacturado.categoriaQueCorresponde <=
              (datos.categoriaMonotributo ?? "K")
              ? "entrada"
              : "salida"
          }
        />
        <TarjetaDato
          etiqueta="Cuota mensual"
          ayuda="Lo que se paga por mes en tu categoría actual: impuesto, jubilación y obra social."
          valor={pesos(porFacturado.cuotaMinor)}
          icono={<Receipt size={14} />}
        />
        <TarjetaDato
          etiqueta="Vendido en 12 meses"
          ayuda="Todas las ventas, con o sin factura electrónica, menos anulaciones y devoluciones. Para ARCA también cuentan."
          valor={pesos(datos.monotributo.ventas12MesesMinor)}
          icono={<TrendingUp size={14} />}
        />
      </div>
      {vendioMasQueFacturo && (
        <Aviso
          tono={porVentas.nivel === "OK" ? "info" : "atencion"}
          titulo="Se vendió más de lo facturado"
        >
          Hay ventas con comprobante interno, sin factura electrónica. Para el
          monotributo cuentan todos los ingresos: con lo vendido usarías el{" "}
          {porcentaje(porVentas.usoBp)} del tope
          {porVentas.categoriaQueCorresponde
            ? ` y correspondería la ${porVentas.categoriaQueCorresponde}`
            : ""}
          .
        </Aviso>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <DataTable
          label="Ingresos por mes"
          columns={[
            { label: "Mes" },
            {
              label: "Vendido",
              align: "right",
              hint: {
                title: "Vendido",
                text: "Ventas del mes, con o sin factura electrónica, menos anulaciones y devoluciones.",
              },
            },
            {
              label: "Facturado",
              align: "right",
              hint: {
                title: "Facturado",
                text: "Lo facturado electrónicamente en el mes. Las notas de crédito restan.",
              },
            },
          ]}
        >
          {datos.meses
            .slice()
            .reverse()
            .map((mes) => (
              <DataTableRow key={mes.periodo}>
                <DataTableCell>
                  {periodoLargo(mes.periodo)}
                  {mes.enCurso && (
                    <span className="ml-2 text-xs text-slate-500">
                      (en curso)
                    </span>
                  )}
                </DataTableCell>
                <DataTableCell align="right" numeric>
                  {pesos(mes.ventasNetasMinor)}
                </DataTableCell>
                <DataTableCell align="right" numeric>
                  {pesos(mes.facturadoMinor)}
                </DataTableCell>
              </DataTableRow>
            ))}
        </DataTable>
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm text-slate-500">
              Escala de venta de bienes
              {escalaDesde
                ? `, vigente desde el ${fechaCorta(escalaDesde)}`
                : ""}
            </p>
            {puedeOperar && (
              <Boton
                icono={<Pencil size={14} />}
                ayuda="Carga los nuevos topes y cuotas cuando ARCA los actualiza (cada seis meses)."
                onClick={onEditarEscala}
              >
                Actualizar escala
              </Boton>
            )}
          </div>
          <DataTable
            label="Escala del monotributo"
            columns={[
              { label: "Cat." },
              {
                label: "Tope anual",
                align: "right",
                hint: {
                  title: "Tope anual",
                  text: "Lo máximo que se puede facturar en 12 meses en esa categoría.",
                },
              },
              {
                label: "Cuota mensual",
                align: "right",
                hint: {
                  title: "Cuota mensual",
                  text: "Lo que se paga por mes en esa categoría.",
                },
              },
            ]}
          >
            {datos.escala.map((fila) => (
              <DataTableRow key={fila.categoria}>
                <DataTableCell
                  className={
                    fila.categoria === datos.categoriaMonotributo
                      ? "font-semibold text-teal-800"
                      : ""
                  }
                >
                  {fila.categoria}
                  {fila.categoria === datos.categoriaMonotributo && " (actual)"}
                </DataTableCell>
                <DataTableCell align="right" numeric>
                  {pesos(fila.topeMinor)}
                </DataTableCell>
                <DataTableCell align="right" numeric>
                  {pesos(fila.cuotaMinor)}
                </DataTableCell>
              </DataTableRow>
            ))}
          </DataTable>
          <p className="mt-2 text-xs text-slate-500">
            ARCA actualiza la escala cada seis meses: cuando publique la nueva,
            cargala con «Actualizar escala». Además de los ingresos, la
            categoría depende de superficie, energía y alquileres: revisalos con
            tu contador.
          </p>
        </div>
      </div>
    </section>
  );
}

export function PanelIva({ datos }: { datos: ResumenImpuestos }) {
  const sinAlicuota = datos.meses.reduce(
    (total, mes) => total + BigInt(mes.sinAlicuotaMinor),
    0n,
  );
  const sinIva = datos.meses.reduce(
    (total, mes) => total + mes.comprasSinIva,
    0,
  );
  const actual = datos.meses.at(-2) ?? datos.meses.at(-1);
  return (
    <section className="space-y-4">
      {actual && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <TarjetaDato
            etiqueta={`Débito fiscal ${periodoCorto(actual.periodo)}`}
            ayuda="El IVA que cobraste en tus ventas del mes. Es plata que le debés a ARCA."
            valor={pesos(actual.debitoMinor)}
            icono={<TrendingUp size={14} />}
          />
          <TarjetaDato
            etiqueta={`Crédito fiscal ${periodoCorto(actual.periodo)}`}
            ayuda="El IVA que pagaste en tus compras del mes (cargado en el libro IVA compras). Se descuenta del débito."
            valor={pesos(actual.creditoMinor)}
            icono={<Receipt size={14} />}
          />
          <TarjetaDato
            etiqueta={`IVA a pagar ${periodoCorto(actual.periodo)}`}
            ayuda="Débito menos crédito, percepciones y saldo a favor. Es lo que se paga con la declaración jurada del mes."
            valor={pesos(actual.ivaAPagarMinor)}
            icono={<Scale size={14} />}
            tono="salida"
          />
          <TarjetaDato
            etiqueta="Saldo a favor"
            ayuda="Cuando el crédito supera al débito, lo que sobra queda a tu favor y se descuenta el mes siguiente."
            valor={pesos(actual.ivaSaldoAFavorMinor)}
            icono={<Scale size={14} />}
            tono="entrada"
          />
        </div>
      )}
      {sinAlicuota > 0n && (
        <Aviso tono="atencion" titulo="Productos sin alícuota de IVA">
          Hay {pesos(sinAlicuota)} vendidos de productos sin alícuota de IVA
          cargada: se calcularon al 21 %. Completá el IVA en Productos.
        </Aviso>
      )}
      {sinIva > 0 && (
        <Aviso tono="atencion" titulo="Compras sin IVA cargado">
          {sinIva} facturas de proveedor no tienen el IVA cargado: no suman
          crédito fiscal. Cargalo en el libro IVA compras de abajo.
        </Aviso>
      )}
      <DataTable
        label="Posición de IVA por mes"
        minWidthClass="min-w-200"
        columns={[
          { label: "Mes" },
          {
            label: "Débito fiscal",
            align: "right",
            hint: {
              title: "Débito fiscal",
              text: "El IVA de lo vendido en el mes.",
            },
          },
          {
            label: "Crédito fiscal",
            align: "right",
            hint: {
              title: "Crédito fiscal",
              text: "El IVA de lo comprado en el mes, según el libro IVA compras.",
            },
          },
          {
            label: "Percepciones",
            align: "right",
            hint: {
              title: "Percepciones",
              text: "IVA que te cobraron de más los proveedores en sus facturas. Se descuenta del IVA a pagar.",
            },
          },
          {
            label: "A pagar",
            align: "right",
            hint: {
              title: "A pagar",
              text: "Lo que queda para pagar a ARCA ese mes.",
            },
          },
          {
            label: "Saldo a favor",
            align: "right",
            hint: {
              title: "Saldo a favor",
              text: "Lo que sobra de crédito pasa al mes siguiente. Se arrastra desde el primer mes de la lista.",
            },
          },
        ]}
      >
        {datos.meses
          .slice()
          .reverse()
          .map((mes) => (
            <DataTableRow key={mes.periodo}>
              <DataTableCell>
                {periodoLargo(mes.periodo)}
                {mes.enCurso && (
                  <span className="ml-2 text-xs text-slate-500">
                    (en curso)
                  </span>
                )}
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {pesos(mes.debitoMinor)}
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {pesos(mes.creditoMinor)}
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {pesos(mes.percepcionIvaMinor)}
              </DataTableCell>
              <DataTableCell
                align="right"
                numeric
                className="font-semibold text-rose-700"
              >
                {mes.ivaAPagarMinor !== "0" ? pesos(mes.ivaAPagarMinor) : ""}
              </DataTableCell>
              <DataTableCell align="right" numeric className="text-emerald-700">
                {mes.ivaSaldoAFavorMinor !== "0"
                  ? pesos(mes.ivaSaldoAFavorMinor)
                  : ""}
              </DataTableCell>
            </DataTableRow>
          ))}
      </DataTable>
    </section>
  );
}

function PanelIibb({ datos }: { datos: ResumenImpuestos }) {
  return (
    <section>
      <p className="mb-2 text-sm font-semibold text-slate-700">
        <ConAyuda
          titulo="Ingresos brutos"
          ayuda="Impuesto de la provincia sobre lo vendido. Se paga por mes; las percepciones que te hicieron los proveedores se descuentan."
        >
          Ingresos brutos al {porcentaje(datos.alicuotaIibbBp ?? 0)}
        </ConAyuda>
      </p>
      <DataTable
        label="Ingresos brutos por mes"
        columns={[
          { label: "Mes" },
          {
            label: "Base imponible",
            align: "right",
            hint: {
              title: "Base imponible",
              text: "Lo vendido en el mes sobre lo que se calcula el impuesto (sin IVA para el responsable inscripto).",
            },
          },
          {
            label: "Impuesto",
            align: "right",
            hint: {
              title: "Impuesto",
              text: "Base imponible por la alícuota.",
            },
          },
          {
            label: "Percepciones sufridas",
            align: "right",
            hint: {
              title: "Percepciones sufridas",
              text: "Ingresos brutos que te cobraron los proveedores en sus facturas. Se descuentan del impuesto.",
            },
          },
        ]}
      >
        {datos.meses
          .slice()
          .reverse()
          .map((mes) => (
            <DataTableRow key={mes.periodo}>
              <DataTableCell>{periodoLargo(mes.periodo)}</DataTableCell>
              <DataTableCell align="right" numeric>
                {pesos(mes.baseIibbMinor)}
              </DataTableCell>
              <DataTableCell align="right" numeric className="font-semibold">
                {pesos(mes.iibbMinor)}
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {mes.percepcionIibbMinor !== "0"
                  ? pesos(mes.percepcionIibbMinor)
                  : ""}
              </DataTableCell>
            </DataTableRow>
          ))}
      </DataTable>
    </section>
  );
}

function LibroIvaCompras({
  alcance,
  puedeOperar,
  onAviso,
}: {
  alcance: AlcanceFinanzas;
  puedeOperar: boolean;
  onAviso: (texto: string) => void;
}) {
  const [periodo = hoyArgentina().slice(0, 7), setPeriodo] = useEnPantalla<
    string | undefined
  >("impuestos.periodo", undefined);
  const [facturas, setFacturas] = useRecordado<FacturaIvaCompra[]>(
    "iva-compras",
    periodo,
  );
  const [error, setError] = useState("");
  const [editando, setEditando] = useState<FacturaIvaCompra>();
  const [revision, setRevision] = useState(0);
  const { token, organizationId } = alcance;
  useEffect(() => {
    let vigente = true;
    obtenerIvaCompras({ token, organizationId }, periodo)
      .then((lista) => vigente && setFacturas(lista))
      .catch((causa: unknown) => vigente && setError(mensaje(causa)));
    return () => {
      vigente = false;
    };
  }, [token, organizationId, periodo, revision, setFacturas]);
  const suma = (
    campo:
      | "ivaMinor"
      | "percepcionIvaMinor"
      | "percepcionIibbMinor"
      | "netoGravadoMinor",
  ) =>
    (facturas ?? []).reduce(
      (total, factura) => total + BigInt(factura.iva?.[campo] ?? "0"),
      0n,
    );
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <h3 className="flex flex-1 items-center gap-2 font-semibold text-slate-800">
          <Receipt size={17} className="text-teal-700" /> Libro IVA compras
          <Ayuda titulo="Libro IVA compras">
            Las facturas de proveedores del mes con su IVA separado. Cargá el
            IVA de cada una para que sume crédito fiscal y baje el IVA a pagar.
          </Ayuda>
        </h3>
        <div className="w-52">
          <ProductFilterSelect
            flotante
            label="Mes"
            icon={<CalendarDays size={18} />}
            value={periodo}
            options={ultimosPeriodos(hoyArgentina(), 24).map((valor) => ({
              value: valor,
              label: periodoLargo(valor),
            }))}
            onChange={setPeriodo}
          />
        </div>
      </div>
      {error && (
        <div className="p-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
      <DataTable
        label="Libro IVA compras"
        minWidthClass="min-w-235"
        columns={[
          { label: "Fecha" },
          { label: "Proveedor" },
          {
            label: "Neto gravado",
            align: "right",
            hint: {
              title: "Neto gravado",
              text: "El importe de la factura sin IVA.",
            },
          },
          {
            label: "IVA",
            align: "right",
            hint: {
              title: "IVA",
              text: "El IVA discriminado en la factura del proveedor.",
            },
          },
          {
            label: "Percepciones",
            align: "right",
            hint: {
              title: "Percepciones",
              text: "IVA que te cobraron de más los proveedores en sus facturas. Se descuenta del IVA a pagar.",
            },
          },
          { label: "Total", align: "right" },
          { label: "", align: "right" },
        ]}
        footer={
          facturas?.length ? (
            <div className="flex flex-wrap justify-end gap-x-8 border-t border-slate-200 bg-niebla-973 px-4 py-3 text-sm font-semibold tabular-nums text-slate-800">
              <span>Neto {pesos(suma("netoGravadoMinor"))}</span>
              <span>IVA {pesos(suma("ivaMinor"))}</span>
              <span>
                Percepciones{" "}
                {pesos(
                  suma("percepcionIvaMinor") + suma("percepcionIibbMinor"),
                )}
              </span>
            </div>
          ) : null
        }
      >
        {!facturas ? (
          <DataTableEsperando filas={6} columnas={7} alto="h-13" />
        ) : !facturas.length ? (
          <DataTableEmpty colSpan={7}>
            No hay facturas de proveedor en este mes.
          </DataTableEmpty>
        ) : (
          facturas.map((factura) => (
            <DataTableRow key={factura.id}>
              <DataTableCell className="whitespace-nowrap">
                {fechaCorta(factura.fecha)}
              </DataTableCell>
              <DataTableCell>
                <CellText
                  primary={factura.proveedor}
                  secondary={factura.comprobante}
                />
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {factura.iva ? pesos(factura.iva.netoGravadoMinor) : ""}
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {factura.iva ? (
                  pesos(factura.iva.ivaMinor)
                ) : (
                  <StatusLabel tone="warning">Sin cargar</StatusLabel>
                )}
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {factura.iva
                  ? pesos(
                      BigInt(factura.iva.percepcionIvaMinor) +
                        BigInt(factura.iva.percepcionIibbMinor),
                    )
                  : ""}
              </DataTableCell>
              <DataTableCell align="right" numeric className="font-semibold">
                {pesos(factura.totalMinor)}
              </DataTableCell>
              <DataTableCell align="right">
                {factura.contabilizada ? (
                  <StatusLabel tone="muted">Contabilizada</StatusLabel>
                ) : (
                  puedeOperar && (
                    <Boton
                      variante="suave"
                      icono={<Pencil size={14} />}
                      onClick={() => setEditando(factura)}
                    >
                      {factura.iva ? "Editar" : "Cargar IVA"}
                    </Boton>
                  )
                )}
              </DataTableCell>
            </DataTableRow>
          ))
        )}
      </DataTable>
      {editando && (
        <DialogoIvaCompra
          alcance={alcance}
          factura={editando}
          onClose={() => setEditando(undefined)}
          onListo={async () => {
            try {
              setFacturas(
                await obtenerIvaCompras({ token, organizationId }, periodo),
              );
            } catch {
              setRevision((valor) => valor + 1);
            }
            setEditando(undefined);
            onAviso(`IVA de ${editando.proveedor} guardado.`);
          }}
        />
      )}
    </section>
  );
}

function DialogoIvaCompra({
  alcance,
  factura,
  onClose,
  onListo,
}: {
  alcance: AlcanceFinanzas;
  factura: FacturaIvaCompra;
  onClose: () => void;
  onListo: () => void | Promise<void>;
}) {
  const inicial = (valor?: string) =>
    valor && valor !== "0" ? aTextoDeImporte(valor) : "";
  const [neto, setNeto] = useState(inicial(factura.iva?.netoGravadoMinor));
  const [iva, setIva] = useState(inicial(factura.iva?.ivaMinor));
  const [percepcionIva, setPercepcionIva] = useState(
    inicial(factura.iva?.percepcionIvaMinor),
  );
  const [percepcionIibb, setPercepcionIibb] = useState(
    inicial(factura.iva?.percepcionIibbMinor),
  );
  const [noGravado, setNoGravado] = useState(
    inicial(factura.iva?.noGravadoMinor),
  );
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const centavos = (valor: string) => BigInt(aCentavos(valor) || "0");
  const total = BigInt(factura.totalMinor);
  const cargado =
    centavos(neto) +
    centavos(iva) +
    centavos(percepcionIva) +
    centavos(percepcionIibb) +
    centavos(noGravado);
  const diferencia = total - cargado;
  const guardar = async () => {
    if (diferencia !== 0n) {
      setError(`Lo cargado no suma el total: faltan ${pesos(diferencia)}.`);
      return;
    }
    setOcupado(true);
    setError("");
    try {
      await guardarIvaCompra(alcance, factura.id, {
        netoGravadoMinor: centavos(neto).toString(),
        ivaMinor: centavos(iva).toString(),
        percepcionIvaMinor: centavos(percepcionIva).toString(),
        percepcionIibbMinor: centavos(percepcionIibb).toString(),
        noGravadoMinor: centavos(noGravado).toString(),
      });
      await onListo();
    } catch (causa) {
      setError(mensaje(causa));
      setOcupado(false);
    }
  };
  return (
    <Dialogo
      titulo="IVA de la factura"
      icono={<Receipt size={18} />}
      onClose={() => !ocupado && onClose()}
      pie={
        <>
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={ocupado}
            onClick={onClose}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            disabled={ocupado}
            onClick={() => void guardar()}
          >
            {ocupado ? "Guardando…" : "Guardar"}
          </Boton>
        </>
      }
    >
      <div className="mb-4 rounded-xl bg-slate-50 p-3 text-sm">
        <p className="font-semibold text-slate-800">{factura.proveedor}</p>
        <p className="text-slate-500">
          {factura.comprobante} · {fechaCorta(factura.fecha)} · Total{" "}
          {pesos(factura.totalMinor)}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <MoneyInput
          label={
            <ConAyuda
              titulo="Neto gravado"
              ayuda="El importe de la factura sin IVA, como figura en la factura A del proveedor."
            >
              Neto gravado
            </ConAyuda>
          }
          labelClassName="text-sm text-slate-500"
          value={neto}
          onChange={(valor) => {
            setNeto(valor);
            if (!iva) setIva(aTextoDeImporte(iva21DeNeto(centavos(valor))));
          }}
        />
        <MoneyInput
          label={
            <ConAyuda
              titulo="IVA"
              ayuda="El IVA discriminado en la factura. Al escribir el neto se propone el 21 %; corregilo si es 10,5 %."
            >
              IVA
            </ConAyuda>
          }
          labelClassName="text-sm text-slate-500"
          value={iva}
          onChange={setIva}
        />
        <MoneyInput
          label={
            <ConAyuda
              titulo="Percepción de IVA"
              ayuda="Si la factura tiene una percepción de IVA, va acá. Se descuenta del IVA a pagar."
            >
              Percepción de IVA
            </ConAyuda>
          }
          labelClassName="text-sm text-slate-500"
          required={false}
          value={percepcionIva}
          onChange={setPercepcionIva}
        />
        <MoneyInput
          label={
            <ConAyuda
              titulo="Percepción de ingresos brutos"
              ayuda="Si la factura tiene una percepción de ingresos brutos, va acá. Se descuenta de ese impuesto."
            >
              Percepción de ingresos brutos
            </ConAyuda>
          }
          labelClassName="text-sm text-slate-500"
          required={false}
          value={percepcionIibb}
          onChange={setPercepcionIibb}
        />
        <MoneyInput
          label={
            <ConAyuda
              titulo="No gravado y exento"
              ayuda="Lo que no lleva IVA: conceptos exentos, impuestos internos u otros cargos."
            >
              No gravado y exento
            </ConAyuda>
          }
          labelClassName="text-sm text-slate-500"
          required={false}
          value={noGravado}
          onChange={setNoGravado}
        />
        <div className="text-sm text-slate-500">
          <p className="mb-1 flex items-center gap-1">
            Falta cargar
            <Ayuda titulo="Falta cargar">
              Total de la factura menos lo cargado. Tiene que quedar en cero
              para guardar.
            </Ayuda>
          </p>
          <p
            className={`flex h-10 items-center rounded-lg px-3 font-semibold tabular-nums ${diferencia === 0n ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}
          >
            {diferencia === 0n ? "Cuadra con el total" : pesos(diferencia)}
          </p>
        </div>
      </div>
      {error && (
        <div className="mt-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
    </Dialogo>
  );
}

function DialogoEscala({
  alcance,
  datos,
  onClose,
  onListo,
}: {
  alcance: AlcanceFinanzas;
  datos: ResumenImpuestos;
  onClose: () => void;
  onListo: (texto: string) => void | Promise<void>;
}) {
  const [desde, setDesde] = useState(hoyArgentina());
  const [filas, setFilas] = useState(
    datos.escala.map((fila) => ({
      categoria: fila.categoria,
      tope: aTextoDeImporte(fila.topeMinor),
      cuota: aTextoDeImporte(fila.cuotaMinor),
    })),
  );
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (
    categoria: string,
    cambio: { tope?: string; cuota?: string },
  ) =>
    setFilas((actuales) =>
      actuales.map((fila) =>
        fila.categoria === categoria ? { ...fila, ...cambio } : fila,
      ),
    );
  const guardar = async () => {
    if (filas.some((fila) => !aCentavos(fila.tope) || !aCentavos(fila.cuota))) {
      setError("Completá el tope y la cuota de cada categoría.");
      return;
    }
    setOcupado(true);
    setError("");
    try {
      await guardarEscala(alcance, {
        vigenteDesde: desde,
        categorias: filas.map((fila) => ({
          categoria: fila.categoria,
          topeMinor: aCentavos(fila.tope),
          cuotaMinor: aCentavos(fila.cuota),
        })),
      });
      await onListo("Escala del monotributo actualizada.");
    } catch (causa) {
      setError(mensaje(causa));
      setOcupado(false);
    }
  };
  return (
    <Dialogo
      titulo="Escala del monotributo"
      icono={<Scale size={18} />}
      ancho="lg"
      onClose={() => !ocupado && onClose()}
      pie={
        <>
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={ocupado}
            onClick={onClose}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            disabled={ocupado}
            onClick={() => void guardar()}
          >
            {ocupado ? "Guardando…" : "Guardar escala"}
          </Boton>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-600">
        Copiá los topes de ingresos brutos anuales y la cuota mensual total de
        venta de bienes que publica ARCA en «Categorías del monotributo».
      </p>
      <div className="mb-3 w-52 text-sm text-slate-500">
        <p className="mb-1 flex items-center gap-1">
          Vigente desde
          <Ayuda titulo="Vigente desde">
            Desde cuándo rige la nueva escala, según lo publicado por ARCA.
          </Ayuda>
        </p>
        <SelectorFecha
          compact
          label="Vigente desde"
          value={desde}
          permitirVacio={false}
          onChange={setDesde}
        />
      </div>
      <div className="grid gap-2">
        {filas.map((fila) => (
          <div
            key={fila.categoria}
            className="grid grid-cols-[40px_1fr_1fr] items-center gap-2"
          >
            <span className="text-center font-semibold text-slate-700">
              {fila.categoria}
            </span>
            <MoneyInput
              label=""
              labelClassName="block [&>span]:mt-0"
              ariaLabel={`Tope anual de la categoría ${fila.categoria}`}
              value={fila.tope}
              onChange={(tope) => cambiar(fila.categoria, { tope })}
            />
            <MoneyInput
              label=""
              labelClassName="block [&>span]:mt-0"
              ariaLabel={`Cuota mensual de la categoría ${fila.categoria}`}
              value={fila.cuota}
              onChange={(cuota) => cambiar(fila.categoria, { cuota })}
            />
          </div>
        ))}
      </div>
      {error && (
        <div className="mt-3">
          <Aviso>{error}</Aviso>
        </div>
      )}
    </Dialogo>
  );
}
