import type { ReactNode } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import {
  CUENTAS_DE_LA_GUIA,
  enPesos,
  totalDelAsiento,
  type LineaDeEjemplo,
} from "../lib/guia-finanzas";

/**
 * Gráficos de la guía de Finanzas (SISTEMA-191): HTML con Tailwind, sin
 * librerías. Así se leen en el celular, cambian con el modo oscuro y salen
 * enteros al imprimir. Cada importe va escrito al lado de su barra.
 */

export const Figura = ({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) => (
  <figure className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 p-4">
    <figcaption className="mb-3 text-sm font-semibold text-slate-800">
      {titulo}
    </figcaption>
    {children}
  </figure>
);

type Caja = { titulo: string; detalle?: string; icono?: ReactNode };

function Casillero({
  caja,
  destacado = false,
}: {
  caja: Caja;
  destacado?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-xl border leading-5 ${destacado ? "border-teal-700 bg-teal-700 px-3 py-6 text-white" : "border-slate-200 bg-white p-3"}`}
    >
      {caja.icono && (
        <span
          aria-hidden
          className={`grid size-8 shrink-0 place-items-center rounded-lg ${destacado ? "bg-blanco/15" : "bg-marca-970 text-marca-535"}`}
        >
          {caja.icono}
        </span>
      )}
      <div className="min-w-0">
        <p
          className={`text-sm font-semibold ${destacado ? "" : "text-slate-900"}`}
        >
          {caja.titulo}
        </p>
        {caja.detalle && (
          <p className={`text-sm ${destacado ? "" : "text-slate-600"}`}>
            {caja.detalle}
          </p>
        )}
      </div>
    </div>
  );
}

const Flecha = () => (
  <span aria-hidden className="grid place-items-center text-teal-600">
    <ArrowDown size={20} className="@min-[40rem]:hidden" />
    <ArrowRight size={20} className="hidden @min-[40rem]:block" />
  </span>
);

/** De varios lugares, por uno, a un resultado. */
export function Embudo({
  desde,
  centro,
  hacia,
}: {
  desde: Caja[];
  centro: Caja;
  hacia: Caja[];
}) {
  return (
    <div className="@container">
      <div className="grid items-center gap-2 @min-[40rem]:grid-cols-[1fr_28px_0.9fr_28px_1fr]">
        <div className="grid gap-2">
          {desde.map((caja) => (
            <Casillero key={caja.titulo} caja={caja} />
          ))}
        </div>
        <Flecha />
        <Casillero caja={centro} destacado />
        <Flecha />
        <div className="grid gap-2">
          {hacia.map((caja) => (
            <Casillero key={caja.titulo} caja={caja} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Cinco etapas una atrás de la otra: en fila si hay lugar, si no hacia abajo. */
export function Recorrido({ etapas }: { etapas: Caja[] }) {
  return (
    <div className="@container">
      <ol className="grid gap-2 @min-[40rem]:grid-cols-[repeat(4,minmax(0,1fr)_18px)_minmax(0,1fr)]">
        {etapas.map((etapa, indice) => (
          <li key={etapa.titulo} className="contents">
            <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 leading-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 @min-[40rem]:block">
                <span
                  aria-hidden
                  className="grid size-6 shrink-0 place-items-center rounded-full bg-teal-700 text-xs text-white @min-[40rem]:mb-2"
                >
                  {indice + 1}
                </span>
                {etapa.titulo}
              </p>
              <p className="mt-1.5 text-sm text-slate-600">{etapa.detalle}</p>
            </div>
            {indice < etapas.length - 1 && (
              <span
                aria-hidden
                className="grid place-items-center text-teal-600"
              >
                <ArrowDown size={18} className="@min-[40rem]:hidden" />
                <ArrowRight size={18} className="hidden @min-[40rem]:block" />
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** "Esto va a parar allá", un renglón por caso. */
export function Destinos({
  filas,
}: {
  filas: { de: string; a: string; nota?: string }[];
}) {
  return (
    <ul className="space-y-2">
      {filas.map((fila) => (
        <li
          key={fila.de}
          className="grid grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)] items-center gap-2 rounded-lg @min-[40rem]:grid-cols-[14rem_20px_minmax(0,1fr)] border border-slate-200 bg-white px-3 py-2 text-sm leading-5"
        >
          <span className="text-slate-700">{fila.de}</span>
          <ArrowRight size={16} aria-hidden className="text-teal-600" />
          <span>
            <span className="font-semibold text-slate-900">{fila.a}</span>
            {fila.nota && (
              <span className="block text-slate-600">{fila.nota}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

export type Escalon = {
  texto: string;
  importe: bigint;
  /** `total`: arranca de cero. `suma` y `resta`: parten de lo anterior. */
  tipo: "total" | "suma" | "resta";
};

const COLOR_ESCALON = {
  total: "bg-teal-600",
  suma: "bg-emerald-500",
  resta: "bg-rose-500",
} as const;

/** Cascada: cómo se llega de un importe a otro, con cada paso a la vista. */
export function Cascada({ escalones }: { escalones: Escalon[] }) {
  let acumulado = 0n;
  const barras = escalones.map((escalon) => {
    const antes = escalon.tipo === "total" ? 0n : acumulado;
    const despues =
      escalon.tipo === "resta"
        ? antes - escalon.importe
        : antes + escalon.importe;
    acumulado = despues;
    return {
      ...escalon,
      desde: antes < despues ? antes : despues,
      hasta: antes < despues ? despues : antes,
    };
  });
  const maximo = barras.reduce(
    (mayor, barra) => (barra.hasta > mayor ? barra.hasta : mayor),
    1n,
  );
  const parte = (valor: bigint) => Number((valor * 10_000n) / maximo) / 100;
  const signo = { total: "", suma: "+ ", resta: "− " };
  return (
    <ul className="space-y-2.5">
      {barras.map((barra) => (
        <li key={barra.texto} className="text-sm leading-5">
          <p className="flex items-baseline justify-between gap-3">
            <span
              className={
                barra.tipo === "total"
                  ? "font-semibold text-slate-900"
                  : "text-slate-700"
              }
            >
              {barra.texto}
            </span>
            <span
              className={`whitespace-nowrap tabular-nums text-slate-900 ${barra.tipo === "total" ? "font-semibold" : ""}`}
            >
              {signo[barra.tipo]}
              {enPesos(barra.importe)}
            </span>
          </p>
          <div
            aria-hidden
            className="mt-1 h-3 overflow-hidden rounded-r bg-slate-200/60"
          >
            <div
              className={`h-full min-w-1 rounded-r ${COLOR_ESCALON[barra.tipo]}`}
              style={{
                marginLeft: `${parte(barra.desde)}%`,
                width: `${parte(barra.hasta - barra.desde)}%`,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Un asiento como se ve en el libro diario: lo del haber, corrido. */
export function AsientoDeEjemplo({
  titulo,
  lineas,
  compacto = false,
}: {
  titulo: string;
  lineas: readonly LineaDeEjemplo[];
  /** Sin el título a la vista: ya está escrito al lado. */
  compacto?: boolean;
}) {
  const total = totalDelAsiento(lineas);
  return (
    <div
      data-entero
      className="overflow-x-auto rounded-xl border border-slate-200 bg-white"
    >
      <table
        aria-label={titulo}
        className="w-full min-w-72 table-fixed text-sm leading-5 tabular-nums"
      >
        {!compacto && (
          <caption className="border-b border-slate-100 px-4 py-2.5 text-left font-semibold text-slate-900">
            {titulo}
          </caption>
        )}
        <thead className="text-slate-500">
          <tr>
            <th scope="col" className="px-4 pt-2 text-left font-medium">
              Cuenta
            </th>
            <th
              scope="col"
              className="w-25 px-2 pt-2 text-right font-medium max-sm:w-21 max-sm:px-1.5"
            >
              Debe
            </th>
            <th
              scope="col"
              className="w-27 px-4 pt-2 text-right font-medium max-sm:w-23 max-sm:pr-3 max-sm:pl-1.5"
            >
              Haber
            </th>
          </tr>
        </thead>
        <tbody>
          {lineas.map((linea) => (
            <tr key={linea.cuenta}>
              <td
                className={`py-1.5 pr-2 text-slate-800 ${linea.haber > 0n ? "pl-9 max-sm:pl-7" : "pl-4"}`}
              >
                {CUENTAS_DE_LA_GUIA[linea.cuenta].nombre}
              </td>
              <td className="whitespace-nowrap px-2 py-1.5 text-right max-sm:px-1.5">
                {linea.debe > 0n ? enPesos(linea.debe) : ""}
              </td>
              <td className="whitespace-nowrap px-4 py-1.5 text-right max-sm:pr-3 max-sm:pl-1.5">
                {linea.haber > 0n ? enPesos(linea.haber) : ""}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-slate-200 font-semibold text-slate-900">
          <tr>
            <td className="px-4 py-2">
              {compacto ? "Total" : "Los dos lados suman lo mismo"}
            </td>
            <td className="whitespace-nowrap px-2 py-2 text-right max-sm:px-1.5">
              {enPesos(total.debe)}
            </td>
            <td className="whitespace-nowrap px-4 py-2 text-right max-sm:pr-3 max-sm:pl-1.5">
              {enPesos(total.haber)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Los dos lados de una cuenta, como la «T» que dibuja un contador. */
export function CuentaEnT({
  cuenta,
  debe,
  haber,
  saldo,
}: {
  cuenta: string;
  debe: { texto: string; importe: bigint }[];
  haber: { texto: string; importe: bigint }[];
  saldo: string;
}) {
  const lado = (
    titulo: string,
    explicacion: string,
    filas: { texto: string; importe: bigint }[],
  ) => (
    <div className="p-3">
      <p className="text-sm font-semibold text-slate-900">{titulo}</p>
      <p className="mb-2 text-sm leading-5 text-slate-600">{explicacion}</p>
      <ul className="space-y-1 text-sm leading-5">
        {filas.map((fila) => (
          <li
            key={fila.texto}
            className="flex flex-wrap justify-between gap-x-2"
          >
            <span>{fila.texto}</span>
            <span className="tabular-nums text-slate-900">
              {enPesos(fila.importe)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <p className="border-b-2 border-slate-400 px-3 py-2 text-center font-semibold text-slate-900">
        {cuenta}
      </p>
      <div className="grid grid-cols-2 divide-x-2 divide-slate-400">
        {lado("Debe", "Lado izquierdo: acá, lo que entra", debe)}
        {lado("Haber", "Lado derecho: acá, lo que sale", haber)}
      </div>
      <p className="border-t border-slate-200 bg-marca-970 px-3 py-2 text-center text-sm font-semibold text-marca-437">
        {saldo}
      </p>
    </div>
  );
}

export type Tramo = {
  texto: string;
  importe: bigint;
  color: "teal" | "ambar" | "indigo" | "rosa" | "violeta" | "verde";
};

// Combinación comprobada para daltonismo en claro y en oscuro (ver FINANZAS.md).
const COLOR_TRAMO = {
  teal: "bg-teal-600",
  ambar: "bg-amber-600",
  indigo: "bg-indigo-500",
  rosa: "bg-rose-500",
  violeta: "bg-violet-500",
  verde: "bg-emerald-600",
} as const;

/** Barras del mismo largo, partidas: lo que se tiene y de quién es. */
export function BarrasIguales({
  barras,
}: {
  barras: { titulo: string; tramos: Tramo[] }[];
}) {
  return (
    <div className="space-y-5">
      {barras.map((barra) => {
        const total = barra.tramos.reduce(
          (suma, tramo) => suma + tramo.importe,
          0n,
        );
        return (
          <div key={barra.titulo}>
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm font-semibold text-slate-900">
              <span>{barra.titulo}</span>
              <span className="tabular-nums">{enPesos(total)}</span>
            </p>
            <div aria-hidden className="mt-1.5 flex h-7 gap-0.5">
              {barra.tramos.map((tramo) => (
                <div
                  key={tramo.texto}
                  className={`min-w-1 rounded ${COLOR_TRAMO[tramo.color]}`}
                  style={{
                    flexGrow: Number(tramo.importe / 100n),
                    flexBasis: 0,
                  }}
                />
              ))}
            </div>
            <ul className="mt-2 space-y-1 text-sm leading-5">
              {barra.tramos.map((tramo) => (
                <li key={tramo.texto} className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className={`size-3 shrink-0 rounded-sm ${COLOR_TRAMO[tramo.color]}`}
                  />
                  <span className="flex-1">{tramo.texto}</span>
                  <span className="whitespace-nowrap tabular-nums text-slate-900">
                    {enPesos(tramo.importe)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** El tope del monotributo con las dos marcas donde el sistema avisa. */
export function MedidorDelTope() {
  const zonas = [
    {
      ancho: "80%",
      color: "bg-emerald-500",
      titulo: "Hasta 80 %",
      detalle: "Bien. No hace falta hacer nada.",
    },
    {
      ancho: "15%",
      color: "bg-amber-500",
      titulo: "De 80 a 95 %",
      detalle: "Atención: aparece un aviso para que lo prevengas.",
    },
    {
      ancho: "5%",
      color: "bg-rose-500",
      titulo: "Más de 95 %",
      detalle: "Alerta: estás por pasar el tope de tu categoría.",
    },
  ];
  return (
    <div>
      <div aria-hidden className="flex h-5 gap-0.5">
        {zonas.map((zona) => (
          <div
            key={zona.titulo}
            className={`rounded ${zona.color}`}
            style={{ width: zona.ancho }}
          />
        ))}
      </div>
      <p
        aria-hidden
        className="relative mt-1 h-5 text-sm tabular-nums text-slate-600"
      >
        <span>0 %</span>
        <span className="absolute left-[80%] -translate-x-1/2">80 %</span>
        <span className="absolute right-0">100 %</span>
      </p>
      <ul className="mt-2 space-y-1.5 text-sm leading-5">
        {zonas.map((zona) => (
          <li key={zona.titulo} className="flex items-start gap-2">
            <span
              aria-hidden
              className={`mt-1 size-3 shrink-0 rounded-sm ${zona.color}`}
            />
            <span>
              <strong>{zona.titulo}:</strong> {zona.detalle}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Un pedazo del plan de cuentas, con sus niveles. */
export function ArbolDelPlan({
  filas,
}: {
  filas: { codigo: string; nombre: string; uso: string }[];
}) {
  return (
    <ul className="rounded-lg border border-slate-200 bg-white py-1.5 text-sm leading-5">
      {filas.map((fila) => {
        const nivel = fila.codigo.split(".").length - 1;
        return (
          <li
            key={fila.codigo}
            className="flex flex-wrap items-baseline gap-x-2 py-1.5 pr-3"
            style={{ paddingLeft: `${12 + nivel * 20}px` }}
          >
            <span className="tabular-nums text-slate-500">{fila.codigo}</span>
            <span
              className={
                fila.uso === "Agrupa"
                  ? "font-semibold text-slate-900"
                  : "text-slate-800"
              }
            >
              {fila.nombre}
            </span>
            <span className="ml-auto text-slate-500">{fila.uso}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Los doce meses de un ejercicio, con el estado de cada uno. */
export function MesesDelEjercicio({
  cerrados,
  enCurso,
}: {
  /** Cuántos meses, desde enero, ya se cerraron. */
  cerrados: number;
  /** Posición del mes en curso (0 = enero). */
  enCurso: number;
}) {
  const meses = [
    "Ene",
    "Feb",
    "Mar",
    "Abr",
    "May",
    "Jun",
    "Jul",
    "Ago",
    "Sep",
    "Oct",
    "Nov",
    "Dic",
  ];
  return (
    <ol className="grid grid-cols-3 gap-2 sm:grid-cols-4 @2xl:grid-cols-6">
      {meses.map((mes, indice) => {
        const estado =
          indice < cerrados
            ? { texto: "Cerrado", clase: "border-slate-300 bg-slate-200" }
            : indice === enCurso
              ? { texto: "En curso", clase: "border-teal-600 bg-marca-970" }
              : indice < enCurso
                ? {
                    texto: "Para cerrar",
                    clase: "border-amber-300 bg-amber-50",
                  }
                : { texto: "Falta", clase: "border-slate-200 bg-white" };
        return (
          <li
            key={mes}
            className={`rounded-lg border px-2 py-1.5 text-center text-sm leading-5 ${estado.clase}`}
          >
            <span className="block font-semibold text-slate-900">{mes}</span>
            <span className="text-slate-600">{estado.texto}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Pantalla dibujada con números, y abajo qué es cada número. */
export function RenglonExplicado({
  columnas,
  notas,
}: {
  columnas: { titulo: string; valor: ReactNode; derecha?: boolean }[];
  notas: ReactNode[];
}) {
  const numero = (indice: number) => (
    <span
      aria-hidden
      className="inline-grid size-5 shrink-0 place-items-center rounded-full bg-teal-700 text-xs font-semibold text-white"
    >
      {indice + 1}
    </span>
  );
  return (
    <div className="@container">
      <div className="hidden overflow-hidden rounded-lg border border-slate-200 bg-white @min-[44rem]:block">
        <table className="w-full text-sm leading-5">
          <thead className="bg-niebla-973 text-slate-600">
            <tr>
              {columnas.map((columna, indice) => (
                <th
                  key={columna.titulo}
                  scope="col"
                  className="px-3 py-2 font-semibold"
                >
                  <span
                    className={`flex items-center gap-1.5 ${columna.derecha ? "justify-end" : ""}`}
                  >
                    {numero(indice)}
                    {columna.titulo}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {columnas.map((columna) => (
                <td
                  key={columna.titulo}
                  className={`px-3 py-3 text-slate-900 ${columna.derecha ? "whitespace-nowrap text-right tabular-nums" : ""}`}
                >
                  {columna.valor}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <ol className="grid gap-x-6 gap-y-2 text-sm leading-5 @min-[44rem]:mt-3 @min-[44rem]:grid-cols-2">
        {notas.map((nota, indice) => (
          <li
            key={indice}
            data-entero
            className="flex gap-2 rounded-lg border border-slate-200 bg-white p-2.5 @min-[44rem]:border-0 @min-[44rem]:bg-transparent @min-[44rem]:p-0 @min-[44rem]:shadow-none!"
          >
            {numero(indice)}
            <div className="min-w-0 flex-1">
              {/* Sin lugar para el renglón entero, cada dato va con su nota. */}
              <div className="flex items-start justify-between gap-3 font-semibold text-slate-900 @min-[44rem]:hidden">
                <span>{columnas[indice]?.titulo}</span>
                <span className="text-right font-medium tabular-nums">
                  {columnas[indice]?.valor}
                </span>
              </div>
              {nota}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
