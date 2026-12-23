import { useEffect, useState } from "react";
import { useEnPantalla } from "../lib/en-pantalla";
import { useRecordado } from "../lib/recordado";
import {
  CalendarDays,
  CircleDollarSign,
  Clock,
  Percent,
  ReceiptText,
  RefreshCw,
  Wallet,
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
import { SelectorFecha } from "../selector-fecha";
import { fechaYHora, hoyArgentina, pesos } from "../lib/finanzas";
import {
  ESTADO_LIQUIDACION,
  nombreDelMedio,
  porcentaje,
} from "../lib/liquidaciones-mp";
import {
  actualizarLiquidacionesMp,
  obtenerLiquidacionesMp,
  type AlcanceFinanzas,
  type CobroMp,
  type FiltrosLiquidacionesMp,
  type LiquidacionesMp,
} from "./api";
import { Aviso, Paginador, TarjetaDato } from "./piezas";
import { SinRespuesta } from "../sin-respuesta";
import { filasRecordadas, recordarFilas } from "../lib/filas-de-espera";

/**
 * Tesorería → Mercado Pago (SISTEMA-179): lo que cobró cada venta por
 * Mercado Pago (QR y catálogo), lo que descontó Mercado Pago, el neto y
 * cuándo se libera. Los datos los trae el sistema solo desde Mercado Pago.
 */

const FILTROS: FiltrosLiquidacionesMp = { desde: "", hasta: "", pagina: 1 };

const mensaje = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "No se pudo consultar Mercado Pago en Tesorería.";

const soloFecha = (instante: string) => fechaYHora(instante).slice(0, 10);

export function PestanaMercadoPago({
  alcance,
  revision,
  onAviso,
}: {
  alcance: AlcanceFinanzas;
  revision: number;
  onAviso: (texto: string) => void;
}) {
  const [filtros, setFiltros] = useEnPantalla(
    "tesoreria.mercado-pago",
    FILTROS,
  );
  const [datos, setDatos] = useRecordado<LiquidacionesMp>(
    "liquidaciones-de-mercado-pago",
    filtros,
  );
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState("");
  const { token, organizationId } = alcance;
  // Tantas filas grises como cobros había: lo de abajo no sube de golpe.
  const claveDeFilas = `liquidaciones-mp:${organizationId}`;

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    obtenerLiquidacionesMp({ token, organizationId }, filtros)
      .then((resultado) => {
        if (!vigente) return;
        setDatos(resultado);
        recordarFilas(claveDeFilas, resultado.cobros.length || 1);
        setError("");
      })
      .catch((causa: unknown) => vigente && setError(mensaje(causa)))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [
    token,
    organizationId,
    filtros,
    revision,
    vuelta,
    setDatos,
    claveDeFilas,
  ]);

  const cambiar = (cambio: Partial<FiltrosLiquidacionesMp>) =>
    setFiltros({ ...filtros, pagina: 1, ...cambio });

  const actualizar = () => {
    setActualizando(true);
    actualizarLiquidacionesMp({ token, organizationId })
      .then(({ consultados }) => {
        onAviso(
          consultados
            ? `Listo: se consultaron ${consultados} cobros en Mercado Pago.`
            : "No había cobros para consultar en Mercado Pago.",
        );
        setVuelta((valor) => valor + 1);
      })
      .catch((causa: unknown) => setError(mensaje(causa)))
      .finally(() => setActualizando(false));
  };

  const totales = datos?.totales;
  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3">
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
            max={hoyArgentina()}
            onChange={(hasta) => cambiar({ hasta })}
          />
        </div>
        <p className="min-w-0 flex-1 basis-72 text-sm text-slate-500 max-sm:basis-full">
          {filtros.desde || filtros.hasta
            ? "Cobros del período elegido."
            : "Cobros de los últimos 30 días."}{" "}
          El sistema consulta cada cobro en Mercado Pago solo, varias veces por
          día.
        </p>
        <Boton
          alto="h-12"
          icono={<RefreshCw size={15} />}
          disabled={actualizando}
          onClick={actualizar}
          ayuda="Consulta ya en Mercado Pago los cobros que faltan y los que todavía no se liberaron, sin esperar la consulta automática."
        >
          {actualizando ? "Consultando…" : "Consultar en Mercado Pago"}
        </Boton>
      </section>

      {error && <Aviso>{error}</Aviso>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <TarjetaDato
          etiqueta="Cobrado"
          valor={pesos(totales?.cobradoMinor)}
          icono={<CircleDollarSign size={15} />}
          ayuda="Lo que pagaron los clientes por Mercado Pago, sin lo devuelto y al precio de contado (el interés de las cuotas lo paga el cliente y no es de la empresa). Cobrado menos comisión, cuotas y retenciones da el neto."
        />
        <TarjetaDato
          etiqueta="Comisión"
          valor={pesos(totales?.comisionMinor)}
          icono={<Percent size={15} />}
          tono="salida"
          ayuda="Lo que cobró Mercado Pago por procesar cada pago."
        />
        <TarjetaDato
          etiqueta="Cuotas sin interés"
          valor={pesos(totales?.costoCuotasMinor)}
          icono={<ReceiptText size={15} />}
          tono="salida"
          ayuda="Lo que pagó la empresa por ofrecer cuotas sin interés. Va a su propia cuenta en Contabilidad."
        />
        <TarjetaDato
          etiqueta="Retenciones"
          valor={pesos(totales?.retencionesMinor)}
          icono={<ReceiptText size={15} />}
          tono="salida"
          ayuda="Impuestos que Mercado Pago retuvo de los cobros. Es lo cobrado menos el neto, la comisión y las cuotas, tal como lo informa Mercado Pago."
        />
        <TarjetaDato
          etiqueta="Neto"
          valor={pesos(totales?.netoMinor)}
          icono={<Wallet size={15} />}
          tono="entrada"
          ayuda="Lo que le queda a la empresa de esos cobros, según Mercado Pago."
        />
        <TarjetaDato
          etiqueta="A liberar"
          valor={pesos(totales?.aLiberarMinor)}
          icono={<Clock size={15} />}
          ayuda="Neto que Mercado Pago todavía no dejó disponible en la cuenta: se libera en la fecha de cada cobro."
        />
      </div>

      {totales && totales.sinDatos > 0 && (
        <Aviso tono="info">
          {totales.sinDatos === 1
            ? "Un cobro todavía no tiene datos de Mercado Pago"
            : `${totales.sinDatos} cobros todavía no tienen datos de Mercado Pago`}
          : no se suman a los totales hasta que Mercado Pago los informe.
        </Aviso>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <DataTable
          label="Cobros de Mercado Pago"
          minWidthClass="min-w-245"
          columns={[
            { label: "Cobro" },
            { label: "Medio" },
            { label: "Cobrado", align: "right" },
            {
              label: "Descuentos",
              align: "right",
              hint: {
                title: "Descuentos",
                text: "Comisión, costo de cuotas sin interés y retenciones que Mercado Pago descontó de ese cobro.",
              },
            },
            { label: "Neto", align: "right" },
            { label: "Estado" },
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
            <DataTableEsperando
              filas={filasRecordadas(claveDeFilas) || 6}
              columnas={6}
              alto="h-13"
            />
          ) : !datos ? (
            <DataTableEmpty colSpan={6}>
              <SinRespuesta />
            </DataTableEmpty>
          ) : !datos.cobros.length ? (
            <DataTableEmpty colSpan={6}>
              No hay cobros de Mercado Pago en estas fechas.
            </DataTableEmpty>
          ) : (
            datos.cobros.map((cobro) => (
              <FilaCobro
                key={`${cobro.origen}-${cobro.cobroId}`}
                cobro={cobro}
              />
            ))
          )}
        </DataTable>
      </section>

      {/* Con la respuesta: la tabla de arriba cambia de alto al llegar. */}
      {datos || !cargando ? <Tarifario datos={datos} /> : null}
    </div>
  );
}

function FilaCobro({ cobro }: { cobro: CobroMp }) {
  const estado = ESTADO_LIQUIDACION[cobro.estado];
  const descuentos =
    cobro.comisionMinor === null
      ? null
      : BigInt(cobro.comisionMinor) +
        BigInt(cobro.costoCuotasMinor ?? "0") +
        BigInt(cobro.retencionesMinor ?? "0");
  const partes = [
    cobro.comisionMinor && `Comisión ${pesos(cobro.comisionMinor)}`,
    cobro.costoCuotasMinor !== null &&
      cobro.costoCuotasMinor !== "0" &&
      `Cuotas ${pesos(cobro.costoCuotasMinor)}`,
    cobro.retencionesMinor !== null &&
      cobro.retencionesMinor !== "0" &&
      `Retenciones ${pesos(cobro.retencionesMinor)}`,
  ].filter(Boolean);
  const origen =
    cobro.origen === "QR"
      ? "Ventas · QR"
      : `Catálogo · Pedido ${cobro.pedido ?? ""}`.trim();
  const secundario =
    cobro.estado === "SIN_DATOS"
      ? (cobro.detalle ?? "Se consulta en Mercado Pago en un rato.")
      : cobro.estado === "A_LIBERAR" && cobro.liberaAt
        ? `Se libera el ${soloFecha(cobro.liberaAt)}`
        : cobro.estado === "DEVUELTO" && cobro.devueltoMinor
          ? `Devuelto ${pesos(cobro.devueltoMinor)}`
          : cobro.origen === "CATALOGO" && !cobro.saleId
            ? "El pedido todavía no se entregó"
            : undefined;
  return (
    <DataTableRow>
      <DataTableCell>
        <CellText
          primary={fechaYHora(cobro.fecha)}
          secondary={`${origen} · ${cobro.sucursal}`}
        />
      </DataTableCell>
      <DataTableCell>
        <CellText
          primary={nombreDelMedio(cobro.medio, cobro.tipoMedio, cobro.cuotas)}
          secondary={cobro.paymentId ? `Pago ${cobro.paymentId}` : undefined}
        />
      </DataTableCell>
      <DataTableCell align="right" numeric>
        {pesos(cobro.cobradoMinor ?? cobro.importeMinor)}
      </DataTableCell>
      <DataTableCell align="right" numeric>
        {descuentos === null ? (
          <span className="text-slate-400">Sin datos</span>
        ) : (
          <CellText
            primary={pesos(-descuentos)}
            secondary={partes.join(" · ") || undefined}
          />
        )}
      </DataTableCell>
      <DataTableCell align="right" numeric>
        {pesos(cobro.netoMinor)}
      </DataTableCell>
      <DataTableCell>
        <div className="space-y-1">
          <StatusLabel tone={estado.tono}>{estado.texto}</StatusLabel>
          {secundario && <p className="text-sm text-slate-500">{secundario}</p>}
        </div>
      </DataTableCell>
    </DataTableRow>
  );
}

function Tarifario({ datos }: { datos?: LiquidacionesMp }) {
  const planes = datos?.tarifario.planes ?? [];
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="text-base font-semibold text-slate-800">
        Lo que te cobra Mercado Pago
      </h3>
      <p className="mt-1 text-sm text-slate-500">
        Calculado con tus cobros reales de los últimos{" "}
        {datos?.tarifario.dias ?? 90} días, sin los devueltos. Mercado Pago no
        publica las tarifas de cada cuenta para consultarlas: cambian según el
        plazo de acreditación que elegiste en tu cuenta.
      </p>
      {!planes.length ? (
        <p className="mt-3 text-sm text-slate-500">
          {datos
            ? "Todavía no hay cobros con datos de Mercado Pago para calcularlo."
            : "\u00a0"}
        </p>
      ) : (
        <div className="mt-3 max-w-2xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-120 text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="py-2 pr-3 font-medium">Pago</th>
                  <th className="py-2 pr-3 text-right font-medium">Comisión</th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Cuotas sin interés
                  </th>
                  <th className="py-2 text-right font-medium">Cobros</th>
                </tr>
              </thead>
              <tbody>
                {planes.map((plan) => (
                  <tr
                    key={plan.cuotas}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="py-2 pr-3 text-slate-800">
                      {plan.cuotas > 1 ? `${plan.cuotas} cuotas` : "En un pago"}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-800">
                      {porcentaje(plan.comisionBps)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-800">
                      {plan.costoCuotasBps
                        ? porcentaje(plan.costoCuotasBps)
                        : "—"}
                    </td>
                    <td className="py-2 text-right tabular-nums text-slate-600">
                      {plan.cobros}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
