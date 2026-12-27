import {
  cantidad,
  documentoHtml,
  escapar,
  fecha,
  fechaHora,
  hojaHtml,
  pesos,
  type Columna,
  type DatosDeHoja,
  type FilaDeDetalle,
  type ParDeDatos,
  type Plantilla,
} from "@gestion/documentos";

import type { SesionParaImprimir } from "./api";
import { cashTimeline, type CashTimelineEntry } from "./cash-session-view";
import { fuenteDocumentos } from "./fuente-documentos";
import { argentineToday } from "./report-view";

/**
 * Movimientos de caja en A4 (SISTEMA-211, pedido del usuario): «Imprimir» en
 * Caja, filtrando por fecha, caja, usuario y tipo, con la hoja única de
 * documentos. El esperado, el contado y la diferencia de un cierre son los que
 * guardó la API; acá sólo se acumula el saldo renglón por renglón.
 */
export const TIPOS_DE_MOVIMIENTO = [
  { id: "", label: "Todos" },
  { id: "ventas", label: "Ventas" },
  { id: "cobros", label: "Cobros" },
  { id: "manuales", label: "Ingresos y egresos manuales" },
  { id: "notas", label: "Notas de crédito" },
  { id: "proveedores", label: "Pagos a proveedores" },
  { id: "tesoreria", label: "Tesorería" },
] as const;
export type TipoDeMovimiento = (typeof TIPOS_DE_MOVIMIENTO)[number]["id"];

const CATEGORIAS: Record<string, { tipo: TipoDeMovimiento; nombre: string }> = {
  SALE: { tipo: "ventas", nombre: "Ventas en efectivo" },
  SALE_CHANGE: { tipo: "ventas", nombre: "Vueltos" },
  SALE_CHANGE_REVERSAL: { tipo: "ventas", nombre: "Vueltos anulados" },
  ACCOUNT_COLLECTION: { tipo: "cobros", nombre: "Cobros de cuenta corriente" },
  PENDING_ASSIGNMENT: { tipo: "cobros", nombre: "Cobros incorporados" },
  PENDING_REVERSAL: { tipo: "cobros", nombre: "Cobros anulados" },
  CREDIT_NOTE: { tipo: "notas", nombre: "Notas de crédito" },
  SUPPLIER_PAYMENT: { tipo: "proveedores", nombre: "Pagos a proveedores" },
  SUPPLIER_PAYMENT_REVERSAL: {
    tipo: "proveedores",
    nombre: "Pagos a proveedores anulados",
  },
  TREASURY: { tipo: "tesoreria", nombre: "Tesorería" },
  MANUAL: { tipo: "manuales", nombre: "manuales" },
};
const categoriaDe = (m: CashTimelineEntry) =>
  CATEGORIAS[m.category] ?? CATEGORIAS.MANUAL!;

export type FiltroDeCaja = {
  desde: string;
  hasta: string;
  /** Vacío: todas las de la sucursal. */
  cajaId: string;
  usuario: string;
  tipo: TipoDeMovimiento;
  /** "cierres": un renglón por sesión, sin sus movimientos. */
  vista: "movimientos" | "cierres";
  /** Un renglón con los ingresos y los egresos al terminar cada caja. */
  totalPorCaja: boolean;
};

export type DatosDeLaHojaDeCaja = {
  empresa: string;
  sucursal: string;
  /** Nombre de la caja elegida, si se eligió una. */
  caja?: string;
  ahora: Date;
};

const diaDe = (instante: string) => argentineToday(new Date(instante));
const signo = (m: CashTimelineEntry) =>
  m.out ? -BigInt(m.amountMinor) : BigInt(m.amountMinor);
const sumar = (valores: bigint[]) => valores.reduce((s, v) => s + v, 0n);

/** Quiénes aparecen en lo traído, para elegir uno. */
export function usuariosDeCaja(sesiones: readonly SesionParaImprimir[]) {
  return [
    ...new Set(
      sesiones.flatMap((s) =>
        cashTimeline(s)
          .map((m) => m.actor)
          .filter((nombre) => nombre !== "—"),
      ),
    ),
  ].sort((a, b) => a.localeCompare(b, "es"));
}

/** Lo de una sesión que cae en el período, con el saldo de arranque. */
export function tramoDeSesion(
  sesion: SesionParaImprimir,
  filtro: Pick<FiltroDeCaja, "desde" | "hasta" | "usuario" | "tipo">,
) {
  const todos = cashTimeline(sesion).sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
  const saldoInicial =
    BigInt(sesion.openingAmountMinor) +
    sumar(todos.filter((m) => diaDe(m.date) < filtro.desde).map(signo));
  const delPeriodo = todos.filter((m) => {
    const dia = diaDe(m.date);
    return dia >= filtro.desde && dia <= filtro.hasta;
  });
  const abrioAntes = diaDe(sesion.openedAt) < filtro.desde;
  const cerro = Boolean(
    sesion.closedAt && diaDe(sesion.closedAt) <= filtro.hasta,
  );
  return {
    sesion,
    /** Viene de días anteriores: arranca del saldo y no del fondo. */
    arrastra: abrioAntes || saldoInicial !== BigInt(sesion.openingAmountMinor),
    /** Cerró dentro del período: su arqueo va en la hoja. */
    cerro,
    /** Entera adentro: sus totales de tarjeta y demás son del período. */
    completa:
      !abrioAntes &&
      (cerro || (!sesion.closedAt && todos.length === delPeriodo.length)),
    saldoInicial,
    saldoFinal: saldoInicial + sumar(delPeriodo.map(signo)),
    movimientos: delPeriodo.filter(
      (m) =>
        (!filtro.usuario || m.actor === filtro.usuario) &&
        (!filtro.tipo || categoriaDe(m).tipo === filtro.tipo),
    ),
  };
}
type Tramo = ReturnType<typeof tramoDeSesion>;

const importe = (minor: bigint) => pesos(minor < 0n ? -minor : minor);
const conSigno = (minor: bigint) => pesos(minor);
const diferencia = (minor: string | null) => {
  const valor = BigInt(minor ?? "0");
  return valor === 0n
    ? { nombre: "Sin diferencia", valor: pesos(0n) }
    : { nombre: valor < 0n ? "Faltante" : "Sobrante", valor: importe(valor) };
};

const textoDeDiferencia = (minor: string | null) => {
  const { nombre, valor } = diferencia(minor);
  return BigInt(minor ?? "0") === 0n ? nombre : `${nombre} ${valor}`;
};

/** "27/12/2026 08:00" → "27/12 08:00": el año ya está arriba. */
const corta = (instante: string) =>
  fechaHora(instante).replace(/^(\d{2}\/\d{2})\/\d{4},?/, "$1");

/** Cuándo abrió y cerró, y quién: una sola vez si fue la misma persona. */
export function turnoDe({
  openedAt,
  closedAt,
  openedBy,
  closedBy,
}: Pick<
  SesionParaImprimir,
  "openedAt" | "closedAt" | "openedBy" | "closedBy"
>) {
  const cierre = closedAt ? corta(closedAt) : "";
  return {
    horario: !closedAt
      ? `${corta(openedAt)} · sigue abierta`
      : `${corta(openedAt)} a ${diaDe(openedAt) === diaDe(closedAt) ? cierre.slice(6) : cierre}`,
    quien:
      openedBy && closedBy && openedBy !== closedBy
        ? `Abrió ${openedBy} · Cerró ${closedBy}`
        : (openedBy ?? closedBy ?? ""),
  };
}

/** Cada concepto con su total, primero los ingresos. */
function resumenDelEfectivo(movimientos: CashTimelineEntry[]): ParDeDatos[] {
  const totales = new Map<string, { total: bigint; sale: boolean }>();
  for (const m of movimientos) {
    const { nombre } = categoriaDe(m);
    const clave =
      nombre === "manuales"
        ? m.out
          ? "Egresos manuales"
          : "Ingresos manuales"
        : nombre === "Tesorería"
          ? m.out
            ? "Egresos de Tesorería"
            : "Ingresos de Tesorería"
          : nombre;
    const anterior = totales.get(clave)?.total ?? 0n;
    totales.set(clave, {
      total: anterior + BigInt(m.amountMinor),
      sale: m.out,
    });
  }
  return [...totales]
    .sort(([, a], [, b]) => Number(a.sale) - Number(b.sale))
    .map(([nombre, { total, sale }]) => [
      nombre,
      `${sale ? "− " : "+ "}${pesos(total)}`,
    ]);
}

const totalDe = (movimientos: CashTimelineEntry[], sale: boolean) =>
  pesos(
    sumar(
      movimientos
        .filter((m) => m.out === sale)
        .map((m) => BigInt(m.amountMinor)),
    ),
  );

/** Sin renglones de título: la caja ya está arriba y cada dato, en su columna. */
function filasDelTramo(
  tramo: Tramo,
  conSaldo: boolean,
  conNombre: boolean,
  conTotal: boolean,
): FilaDeDetalle[] {
  const { sesion } = tramo;
  const saldo = (valor: bigint) => (conSaldo ? [conSigno(valor)] : []);
  let acumulado = tramo.saldoInicial;
  return [
    ...(conNombre
      ? [{ tipo: "grupo" as const, titulo: sesion.cashRegisterName }]
      : []),
    ...(conSaldo
      ? [
          {
            celdas: [
              tramo.arrastra ? "" : corta(sesion.openedAt),
              {
                texto: tramo.arrastra
                  ? "Saldo anterior"
                  : "Apertura · Fondo inicial",
                fuerte: true,
              },
              tramo.arrastra ? "" : (sesion.openedBy ?? ""),
              "",
              "",
              ...saldo(tramo.saldoInicial),
            ],
          },
        ]
      : []),
    ...tramo.movimientos.map((m): FilaDeDetalle => {
      acumulado += signo(m);
      return {
        celdas: [
          corta(m.date),
          m.label,
          m.actor,
          m.out ? "" : pesos(m.amountMinor),
          m.out ? pesos(m.amountMinor) : "",
          ...saldo(acumulado),
        ],
      };
    }),
    ...(conSaldo && tramo.cerro
      ? [
          {
            celdas: [
              corta(sesion.closedAt!),
              {
                texto: "Cierre · Contado",
                fuerte: true,
                detalle: [
                  `Esperado ${pesos(sesion.expectedAmountMinor)}`,
                  textoDeDiferencia(sesion.differenceMinor),
                  sesion.differenceMinor !== "0" ? sesion.reason : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
                  // El signo no se separa del número al cortar el renglón.
                  .replaceAll("$ ", "$\u00a0"),
              },
              sesion.closedBy ?? "",
              "",
              "",
              sesion.closingAmountMinor === null
                ? "Sin contar"
                : pesos(sesion.closingAmountMinor),
            ],
          },
        ]
      : []),
    ...(conTotal
      ? [
          {
            tipo: "total" as const,
            titulo: conNombre ? `Total ${sesion.cashRegisterName}` : "Total",
            valores: [
              totalDe(tramo.movimientos, false),
              totalDe(tramo.movimientos, true),
              // El saldo ya está en el último renglón.
              ...(conSaldo ? [""] : []),
            ],
          },
        ]
      : []),
  ];
}

function hojaDeMovimientos(
  tramos: Tramo[],
  filtro: FiltroDeCaja,
): Pick<DatosDeHoja, "columnas" | "filas" | "totales" | "resumen" | "notas"> & {
  conceptos: ParDeDatos[];
} {
  const filtrada = Boolean(filtro.usuario || filtro.tipo);
  const visibles = filtrada
    ? tramos.filter((t) => t.movimientos.length)
    : tramos;
  const conSaldo = !filtrada;
  const variasCajas =
    new Set(visibles.map((t) => t.sesion.cashRegisterId)).size > 1;
  const movimientos = visibles.flatMap((t) => t.movimientos);
  const ingresos = sumar(movimientos.filter((m) => !m.out).map(signo));
  const egresos = sumar(movimientos.filter((m) => m.out).map(signo));
  const columnas: Columna[] = [
    { titulo: "Fecha", tipo: "fecha", ancho: 12 },
    { titulo: "Concepto" },
    // Sin nombre cargado es el correo: chico y en un renglón.
    { titulo: "Usuario", tipo: "codigo" },
    { titulo: "Ingreso", tipo: "num", ancho: 14 },
    { titulo: "Egreso", tipo: "num", ancho: 14 },
    ...(conSaldo ? [{ titulo: "Saldo", tipo: "num", ancho: 14 } as const] : []),
  ];
  const unica = conSaldo && visibles.length === 1 ? visibles[0] : undefined;
  const cerradas = visibles.filter((t) => t.cerro);
  const diferencias = sumar(
    cerradas.map((t) => BigInt(t.sesion.differenceMinor ?? "0")),
  );
  const notas: string[] = [];
  const medios = (
    [
      ["Tarjeta", "cardMinor"],
      ["Transferencia", "transferMinor"],
      ["Mercado Pago", "mercadoPagoMinor"],
    ] as const
  )
    .map(
      ([nombre, clave]) =>
        [
          nombre,
          sumar(visibles.map((t) => BigInt(t.sesion[clave] ?? "0"))),
        ] as const,
    )
    .filter(([, total]) => total !== 0n);
  // Esos totales son de toda la sesión: con una a medias no serían del período.
  if (conSaldo && medios.length && visibles.every((t) => t.completa))
    notas.push(
      `<p><strong>Otros medios, no entran al efectivo:</strong> ${medios
        .map(([nombre, total]) => `${nombre} ${escapar(pesos(total))}`)
        .join(" · ")}</p>`,
    );
  if (
    conSaldo &&
    cerradas.some((t) => BigInt(t.sesion.expectedAmountMinor) !== t.saldoFinal)
  )
    notas.push(
      "<p>El efectivo esperado es el que quedó guardado al cerrar. No coincide con el saldo si después se anuló una venta.</p>",
    );
  return {
    columnas,
    filas: visibles.length
      ? visibles.flatMap((t) =>
          filasDelTramo(t, conSaldo, variasCajas, filtro.totalPorCaja),
        )
      : [{ tipo: "grupo", titulo: "Sin movimientos con estos filtros" }],
    resumen: `${cantidad(movimientos.length)} ${movimientos.length === 1 ? "movimiento" : "movimientos"}`,
    notas,
    conceptos: resumenDelEfectivo(movimientos),
    totales: [
      ...(unica
        ? [
            {
              etiqueta: unica.arrastra ? "Saldo anterior" : "Fondo inicial",
              valor: conSigno(unica.saldoInicial),
            },
          ]
        : []),
      { etiqueta: "Ingresos", valor: `+ ${importe(ingresos)}` },
      { etiqueta: "Egresos", valor: `− ${importe(egresos)}` },
      ...(unica?.cerro
        ? [
            {
              etiqueta: "Efectivo esperado",
              valor: pesos(unica.sesion.expectedAmountMinor),
            },
            {
              etiqueta: "Contado",
              valor:
                unica.sesion.closingAmountMinor === null
                  ? "Sin contar"
                  : pesos(unica.sesion.closingAmountMinor),
            },
            {
              etiqueta: diferencia(unica.sesion.differenceMinor).nombre,
              valor: diferencia(unica.sesion.differenceMinor).valor,
              fuerte: true,
            },
          ]
        : [
            ...(cerradas.length > 1
              ? [
                  {
                    etiqueta: "Diferencia de los cierres",
                    valor: conSigno(diferencias),
                  },
                ]
              : []),
            unica
              ? {
                  etiqueta: "Saldo final",
                  valor: conSigno(unica.saldoFinal),
                  fuerte: true,
                }
              : {
                  etiqueta: "Movimiento neto",
                  valor: conSigno(ingresos + egresos),
                  fuerte: true,
                },
          ]),
    ],
  };
}

function hojaDeCierres(tramos: Tramo[]) {
  const visibles = tramos.filter((t) => t.cerro || !t.sesion.closedAt);
  const cerradas = visibles.filter((t) => t.cerro);
  const total = (
    clave: "expectedAmountMinor" | "closingAmountMinor" | "differenceMinor",
  ) => sumar(cerradas.map((t) => BigInt(t.sesion[clave] ?? "0")));
  // Con una sola, su nombre ya está arriba.
  const variasCajas =
    new Set(visibles.map((t) => t.sesion.cashRegisterId)).size > 1;
  const columnas: Columna[] = [
    { titulo: variasCajas ? "Caja" : "Apertura y cierre" },
    { titulo: "Fondo", tipo: "num", ancho: 13 },
    { titulo: "Ingresos", tipo: "num", ancho: 14 },
    { titulo: "Egresos", tipo: "num", ancho: 14 },
    { titulo: "Esperado", tipo: "num", ancho: 14 },
    { titulo: "Contado", tipo: "num", ancho: 14 },
  ];
  return {
    columnas,
    filas: visibles.length
      ? visibles.map(({ sesion: s }): FilaDeDetalle => {
          const { horario, quien } = turnoDe(s);
          const motivo =
            s.closedAt && s.differenceMinor !== "0" ? s.reason : null;
          return {
            celdas: [
              {
                texto: variasCajas ? s.cashRegisterName : horario,
                detalle: [variasCajas ? horario : null, quien, motivo]
                  .filter(Boolean)
                  .join("\n"),
              },
              pesos(s.openingAmountMinor),
              pesos(BigInt(s.cashSalesMinor) + BigInt(s.manualInMinor)),
              pesos(s.manualOutMinor),
              pesos(s.expectedAmountMinor),
              s.closedAt
                ? {
                    texto:
                      s.closingAmountMinor === null
                        ? "Sin contar"
                        : pesos(s.closingAmountMinor),
                    detalle: textoDeDiferencia(s.differenceMinor),
                  }
                : "—",
            ],
          };
        })
      : [
          {
            tipo: "grupo",
            titulo: "Sin cierres en estas fechas",
          } as FilaDeDetalle,
        ],
    resumen: `${cantidad(cerradas.length)} ${cerradas.length === 1 ? "cierre" : "cierres"}`,
    notas: [],
    conceptos: [] as ParDeDatos[],
    totales: [
      {
        etiqueta: "Efectivo esperado",
        valor: pesos(total("expectedAmountMinor")),
      },
      { etiqueta: "Contado", valor: pesos(total("closingAmountMinor")) },
      {
        etiqueta: "Diferencia",
        valor: conSigno(total("differenceMinor")),
        fuerte: true,
      },
    ],
  };
}

export function hojaDeCaja(
  sesiones: readonly SesionParaImprimir[],
  filtro: FiltroDeCaja,
  datos: DatosDeLaHojaDeCaja,
  plantilla: Plantilla = {},
): string {
  const cierres = filtro.vista === "cierres";
  const tramos = sesiones
    .filter((s) => !filtro.cajaId || s.cashRegisterId === filtro.cajaId)
    .map((s) =>
      tramoDeSesion(s, cierres ? { ...filtro, usuario: "", tipo: "" } : filtro),
    );
  const { conceptos, ...cuerpo } = cierres
    ? hojaDeCierres(tramos)
    : hojaDeMovimientos(tramos, filtro);
  const unica = tramos.length === 1 ? tramos[0]!.sesion : undefined;
  const momento = (cuando: string, quien?: string | null) =>
    [fechaHora(cuando).replace(",", ""), quien].filter(Boolean).join(" · ");
  const responsables = [
    ...new Set(
      tramos.map((t) => t.sesion.registerResponsibleName).filter(Boolean),
    ),
  ];
  return hojaHtml(
    {
      emisor: {
        nombre: datos.empresa,
        lineas: datos.sucursal !== datos.empresa ? [datos.sucursal] : [],
      },
      tipo: cierres ? "Cierres de caja" : "Movimientos de caja",
      datos: [
        [
          "Período",
          filtro.desde === filtro.hasta
            ? fecha(filtro.desde)
            : `${fecha(filtro.desde)} al ${fecha(filtro.hasta)}`,
        ],
        ["Impreso", fechaHora(datos.ahora.toISOString()).replace(",", "")],
      ],
      recuadros: [
        {
          titulo: "Caja",
          enLinea: true,
          destacado:
            datos.caja ??
            // Con una sola en la hoja, su nombre: la tabla no lo repite.
            (new Set(tramos.map((t) => t.sesion.cashRegisterId)).size === 1
              ? tramos[0]!.sesion.cashRegisterName
              : "Todas las cajas"),
          filas: [
            ["Sucursal", datos.sucursal],
            ...(unica
              ? ([
                  ["Abrió", momento(unica.openedAt, unica.openedBy)],
                  [
                    "Cerró",
                    unica.closedAt
                      ? momento(unica.closedAt, unica.closedBy)
                      : "Sigue abierta",
                  ],
                ] as const)
              : []),
            ["Responsable", responsables.join(", ")],
            ["Usuario", cierres ? null : filtro.usuario],
            [
              "Movimientos",
              cierres || !filtro.tipo
                ? null
                : TIPOS_DE_MOVIMIENTO.find((t) => t.id === filtro.tipo)?.label,
            ],
          ],
        },
        ...(conceptos.length
          ? [{ titulo: "Efectivo del período", filas: conceptos }]
          : []),
      ],
      ...cuerpo,
    },
    plantilla,
  );
}

/** El informe como documento A4 completo, para la vista previa. */
export function cajaParaImprimirHtml(
  sesiones: readonly SesionParaImprimir[],
  filtro: FiltroDeCaja,
  datos: DatosDeLaHojaDeCaja,
  plantilla: Plantilla = {},
): string {
  return documentoHtml({
    titulo: `Caja ${fecha(filtro.desde).replaceAll("/", "-")}${filtro.hasta === filtro.desde ? "" : ` a ${fecha(filtro.hasta).replaceAll("/", "-")}`}`,
    hojas: [hojaDeCaja(sesiones, filtro, datos, plantilla)],
    plantilla,
    fuente: fuenteDocumentos(),
  });
}
