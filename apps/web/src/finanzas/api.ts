import type { VistaTesoreria, VistaContabilidad } from "@gestion/contracts";
import { apiFetch as fetch } from "../lib/api-fetch";
import { apiBaseUrl } from "../lib/api";

/** Cliente de Finanzas (SISTEMA-151): Tesorería y Contabilidad. */

export type AlcanceFinanzas = { token: string; organizationId: string };

export class FinanzasError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function pedir<T>(
  alcance: AlcanceFinanzas,
  ruta: string,
  opciones: { metodo?: "GET" | "POST" | "PATCH"; cuerpo?: unknown } = {},
): Promise<T> {
  const response = await fetch(
    `${apiBaseUrl}/organizations/${alcance.organizationId}/finanzas/${ruta}`,
    {
      method: opciones.metodo ?? (opciones.cuerpo ? "POST" : "GET"),
      headers: {
        Authorization: `Bearer ${alcance.token}`,
        "Content-Type": "application/json",
      },
      body: opciones.cuerpo ? JSON.stringify(opciones.cuerpo) : undefined,
    },
  );
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
    };
    throw new FinanzasError(
      Array.isArray(error.message)
        ? error.message.join(" ")
        : (error.message ?? "No se pudo completar la operación."),
      response.status,
    );
  }
  return response.json() as Promise<T>;
}

const consulta = (datos: Record<string, string | undefined>) => {
  const params = new URLSearchParams();
  for (const [clave, valor] of Object.entries(datos))
    if (valor) params.set(clave, valor);
  const texto = params.toString();
  return texto ? `?${texto}` : "";
};

// --- Tesorería ---

export type TipoCuenta = "CAJA" | "BANCO" | "BILLETERA" | "TARJETAS" | "OTRA";
export type Rol =
  "TARJETAS" | "TRANSFERENCIA" | "MERCADO_PAGO" | "OTROS" | "EFECTIVO";

export type CuentaTesoreria = {
  id: string;
  tipo: TipoCuenta;
  nombre: string;
  detalle: string | null;
  rol: Rol | null;
  activa: boolean;
  cuentaContableId: string | null;
  cashRegisterId: string | null;
  sucursal: string | null;
  cajaAbierta: boolean;
  saldoMinor: string;
  ingresosHoyMinor: string;
  egresosHoyMinor: string;
  ultimoMovimiento: string | null;
  tieneSaldoInicial: boolean;
};

export type ResumenTesoreria = {
  desde: string;
  saldoTotalMinor: string;
  ingresosHoyMinor: string;
  egresosHoyMinor: string;
  cuentas: CuentaTesoreria[];
};

export const vistaTesoreria = (alcance: AlcanceFinanzas) =>
  pedir<VistaTesoreria<ResumenTesoreria>>(alcance, "tesoreria/vista-previa");
export const vistaContabilidad = (alcance: AlcanceFinanzas) =>
  pedir<VistaContabilidad<Pagina<Asiento, "asientos">>>(
    alcance,
    "contabilidad/vista-previa",
  );

export const obtenerCuentas = (alcance: AlcanceFinanzas) =>
  pedir<ResumenTesoreria>(alcance, "tesoreria/cuentas");

export const crearCuenta = (
  alcance: AlcanceFinanzas,
  cuerpo: { tipo: TipoCuenta; nombre: string; detalle?: string },
) => pedir<{ id: string }>(alcance, "tesoreria/cuentas", { cuerpo });

export const editarCuenta = (
  alcance: AlcanceFinanzas,
  id: string,
  cuerpo: {
    nombre?: string;
    detalle?: string | null;
    activa?: boolean;
    rol?: Rol | null;
    cuentaContableId?: string | null;
  },
) =>
  pedir<{ id: string }>(alcance, `tesoreria/cuentas/${id}`, {
    metodo: "PATCH",
    cuerpo,
  });

/** La cuenta empezó sin plata: el aviso de saldo inicial deja de pedirla. */
export const saldoInicialCero = (alcance: AlcanceFinanzas, id: string) =>
  pedir<{ id: string }>(alcance, `tesoreria/cuentas/${id}/saldo-inicial-cero`, {
    metodo: "POST",
  });

export type TipoOperacion =
  | "INGRESO"
  | "EGRESO"
  | "TRANSFERENCIA"
  | "AJUSTE"
  | "SALDO_INICIAL"
  | "LIQUIDACION";

export type OperacionInput = {
  requestId: string;
  tipo: TipoOperacion;
  cuentaId: string;
  cuentaDestinoId?: string;
  importeMinor?: string;
  saldoMinor?: string;
  saldoEsperadoMinor?: string;
  comisionMinor?: string;
  retencionesMinor?: string;
  fecha?: string;
  descripcion: string;
  contraparte?: string;
  cuentaContableId?: string;
};

export const registrarOperacion = (
  alcance: AlcanceFinanzas,
  cuerpo: OperacionInput,
) => pedir<{ id: string }>(alcance, "tesoreria/operaciones", { cuerpo });

export type MovimientoTesoreria = {
  id: string;
  fecha: string;
  cuentaId: string;
  cuenta: string;
  cuentaTipo: TipoCuenta;
  entradaMinor: string | null;
  salidaMinor: string | null;
  saldoMinor: string;
  tipo: string;
  tipoNombre: string;
  descripcion: string;
  contraparte: string | null;
  conciliado: boolean;
  operacionId: string | null;
};

export type FiltrosMovimientos = {
  cuentas: string[];
  tipos: string[];
  conciliado: "" | "SI" | "NO";
  desde: string;
  hasta: string;
  buscar: string;
  pagina: number;
};

export type Pagina<T, K extends string> = {
  pagina: number;
  porPagina: number;
  total: number;
} & Record<K, T[]>;

export const obtenerMovimientos = (
  alcance: AlcanceFinanzas,
  filtros: FiltrosMovimientos,
) =>
  pedir<Pagina<MovimientoTesoreria, "movimientos">>(
    alcance,
    `tesoreria/movimientos${consulta({
      cuentas: filtros.cuentas.join(","),
      tipos: filtros.tipos.join(","),
      conciliado: filtros.conciliado,
      desde: filtros.desde,
      hasta: filtros.hasta,
      buscar: filtros.buscar.trim(),
      pagina: filtros.pagina > 1 ? String(filtros.pagina) : undefined,
    })}`,
  );

export const conciliarMovimiento = (
  alcance: AlcanceFinanzas,
  id: string,
  conciliado: boolean,
) =>
  pedir<{ id: string; conciliado: boolean }>(
    alcance,
    `tesoreria/movimientos/${id}/conciliado`,
    { metodo: "PATCH", cuerpo: { conciliado } },
  );

export type CierreDeCaja = {
  numero: number;
  id: string;
  cerradaAt: string;
  abiertaAt: string;
  caja: string;
  cuentaId: string | null;
  sucursal: string;
  cerro: string | null;
  esperadoMinor: string | null;
  contadoMinor: string | null;
  diferenciaMinor: string | null;
  motivo: string | null;
  archivada: boolean;
  retiradoMinor: string | null;
  retiradoA: string | null;
  puedeRetirar: boolean;
};

export type FiltrosCierres = {
  cuentaId: string;
  desde: string;
  hasta: string;
  buscar: string;
  pagina: number;
};

export const obtenerCierres = (
  alcance: AlcanceFinanzas,
  filtros: FiltrosCierres,
) =>
  pedir<Pagina<CierreDeCaja, "cierres"> & { desde: string }>(
    alcance,
    `tesoreria/cierres${consulta({
      cuentaId: filtros.cuentaId,
      desde: filtros.desde,
      hasta: filtros.hasta,
      buscar: filtros.buscar.trim(),
      pagina: filtros.pagina > 1 ? String(filtros.pagina) : undefined,
    })}`,
  );

// --- Mercado Pago (SISTEMA-179) ---

export type EstadoLiquidacionMp =
  "SIN_DATOS" | "A_LIBERAR" | "ACREDITADO" | "DEVUELTO";

export type CobroMp = {
  origen: "QR" | "CATALOGO";
  cobroId: string;
  fecha: string;
  sucursal: string;
  /** Número del pedido del catálogo. */
  pedido: number | null;
  /** Sin venta: el pedido del catálogo todavía no se entregó. */
  saleId: string | null;
  importeMinor: string;
  estado: EstadoLiquidacionMp;
  paymentId: string | null;
  medio: string | null;
  tipoMedio: string | null;
  cuotas: number | null;
  cobradoMinor: string | null;
  pagadoMinor: string | null;
  comisionMinor: string | null;
  costoCuotasMinor: string | null;
  retencionesMinor: string | null;
  netoMinor: string | null;
  devueltoMinor: string | null;
  liberaAt: string | null;
  consultadaAt: string | null;
  detalle: string | null;
};

export type PlanDelTarifario = {
  cuotas: number;
  cobros: number;
  /** Puntos básicos sobre lo cobrado: 410 = 4,10 %. */
  comisionBps: number;
  costoCuotasBps: number;
};

export type LiquidacionesMp = {
  totales: {
    cobros: number;
    cobradoMinor: string;
    comisionMinor: string;
    costoCuotasMinor: string;
    retencionesMinor: string;
    netoMinor: string;
    devueltoMinor: string;
    aLiberarMinor: string;
    sinDatos: number;
  };
  cobros: CobroMp[];
  pagina: number;
  porPagina: number;
  total: number;
  tarifario: { dias: number; planes: PlanDelTarifario[] };
};

export type FiltrosLiquidacionesMp = {
  desde: string;
  hasta: string;
  pagina: number;
};

export const obtenerLiquidacionesMp = (
  alcance: AlcanceFinanzas,
  filtros: FiltrosLiquidacionesMp,
) =>
  pedir<LiquidacionesMp>(
    alcance,
    `tesoreria/mercado-pago${consulta({
      desde: filtros.desde,
      hasta: filtros.hasta,
      pagina: filtros.pagina > 1 ? String(filtros.pagina) : undefined,
    })}`,
  );

export const actualizarLiquidacionesMp = (alcance: AlcanceFinanzas) =>
  pedir<{ consultados: number }>(alcance, "tesoreria/mercado-pago/actualizar", {
    metodo: "POST",
  });

export const registrarRetiro = (
  alcance: AlcanceFinanzas,
  sessionId: string,
  cuerpo: { requestId: string; cuentaDestinoId: string; importeMinor: string },
) =>
  pedir<{ id: string }>(alcance, `tesoreria/cierres/${sessionId}/retiro`, {
    cuerpo,
  });

export type CuentaParaPagar = {
  id: string;
  tipo: TipoCuenta;
  nombre: string;
  branchId: string | null;
  rol: Rol | null;
  cajaAbierta: boolean;
};

export const obtenerCuentasParaPagar = (alcance: AlcanceFinanzas) =>
  pedir<CuentaParaPagar[]>(alcance, "tesoreria/cuentas-para-pagar");

// --- Contabilidad ---

export type TipoCuentaContable =
  "ACTIVO" | "PASIVO" | "PATRIMONIO" | "INGRESO" | "GASTO";

export type CuentaContable = {
  id: string;
  codigo: string;
  nombre: string;
  tipo: TipoCuentaContable;
  imputable: boolean;
  nivel: number;
  padreId: string | null;
  sistema: string | null;
  activa: boolean;
  usada: boolean;
};

export const obtenerPlan = (alcance: AlcanceFinanzas) =>
  pedir<CuentaContable[]>(alcance, "contabilidad/plan");

/** Las mismas cuentas, para elegir contrapartida desde Tesorería. */
export const obtenerContrapartidas = (alcance: AlcanceFinanzas) =>
  pedir<CuentaContable[]>(alcance, "tesoreria/contrapartidas");

export const crearCuentaContable = (
  alcance: AlcanceFinanzas,
  cuerpo: { codigo: string; nombre: string; tipo?: TipoCuentaContable },
) => pedir<{ id: string }>(alcance, "contabilidad/plan", { cuerpo });

export const editarCuentaContable = (
  alcance: AlcanceFinanzas,
  id: string,
  cuerpo: { nombre?: string; activa?: boolean },
) =>
  pedir<{ id: string }>(alcance, `contabilidad/plan/${id}`, {
    metodo: "PATCH",
    cuerpo,
  });

export type LineaDeAsiento = {
  cuentaId: string;
  codigo: string;
  cuenta: string;
  debeMinor: string;
  haberMinor: string;
  detalle: string | null;
};

export type Asiento = {
  id: string;
  numero: number;
  fecha: string;
  descripcion: string;
  origenTipo: string;
  origenNombre: string;
  totalMinor: string;
  actorNombre: string | null;
  anuladoPorNumero: number | null;
  lineas: LineaDeAsiento[];
};

export type FiltrosDiario = {
  origenes: string[];
  desde: string;
  hasta: string;
  buscar: string;
  pagina: number;
};

export const obtenerDiario = (
  alcance: AlcanceFinanzas,
  filtros: FiltrosDiario,
) =>
  pedir<Pagina<Asiento, "asientos">>(
    alcance,
    `contabilidad/asientos${consulta({
      origenes: filtros.origenes.join(","),
      desde: filtros.desde,
      hasta: filtros.hasta,
      buscar: filtros.buscar.trim(),
      pagina: filtros.pagina > 1 ? String(filtros.pagina) : undefined,
    })}`,
  );

export type PeriodoPendiente = {
  periodo: string;
  cerrado: boolean;
  cantidad: number;
};

export const obtenerPendientes = (alcance: AlcanceFinanzas) =>
  pedir<{ periodos: PeriodoPendiente[] }>(alcance, "contabilidad/pendientes");

export type ResultadoGenerar = {
  periodo: string;
  generados: number;
  desbalanceados: number;
  ventasSinCosto: number;
};

export const generarAsientos = (alcance: AlcanceFinanzas, periodo: string) =>
  pedir<ResultadoGenerar>(alcance, "contabilidad/generar", {
    cuerpo: { periodo },
  });

export type AsientoManualInput = {
  requestId: string;
  fecha: string;
  descripcion: string;
  lineas: {
    cuentaId: string;
    debeMinor: string;
    haberMinor: string;
    detalle?: string;
  }[];
};

export const crearAsiento = (
  alcance: AlcanceFinanzas,
  cuerpo: AsientoManualInput,
) =>
  pedir<{ id: string; numero: number }>(alcance, "contabilidad/asientos", {
    cuerpo,
  });

export const anularAsiento = (
  alcance: AlcanceFinanzas,
  id: string,
  motivo: string,
) =>
  pedir<{ id: string; numero: number }>(
    alcance,
    `contabilidad/asientos/${id}/anular`,
    { cuerpo: { motivo } },
  );

export type FilaSumas = {
  id: string;
  codigo: string;
  nombre: string;
  tipo: TipoCuentaContable;
  nivel: number;
  imputable: boolean;
  /** Debe menos haber de todo lo anterior a `desde`. */
  saldoAnteriorMinor: string;
  debeMinor: string;
  haberMinor: string;
  saldoDeudorMinor: string;
  saldoAcreedorMinor: string;
  saldoNaturalMinor: string;
};

export type SumasYSaldos = {
  desde: string;
  hasta: string;
  cuentas: FilaSumas[];
  totalDebeMinor: string;
  totalHaberMinor: string;
  totalDeudorMinor: string;
  totalAcreedorMinor: string;
  /** Ingresos menos gastos del período (sin la refundición). */
  resultadoMinor: string;
  /** Resultado acumulado del ejercicio a la fecha `hasta`. */
  resultadoEjercicioMinor: string;
  mesCierreEjercicio: number;
  /** Ejercicios terminados, con asientos, que falta cerrar. */
  ejerciciosSinCerrar: number[];
};

export const obtenerSumasYSaldos = (
  alcance: AlcanceFinanzas,
  filtros: { desde: string; hasta: string; soloConMovimiento: boolean },
) =>
  pedir<SumasYSaldos>(
    alcance,
    `contabilidad/sumas-y-saldos${consulta({
      desde: filtros.desde,
      hasta: filtros.hasta,
      soloConMovimiento: filtros.soloConMovimiento ? "SI" : "NO",
    })}`,
  );

export type Mayor = {
  cuenta: {
    id: string;
    codigo: string;
    nombre: string;
    tipo: TipoCuentaContable;
  };
  saldoAnteriorMinor: string;
  lineas: {
    numero: number;
    fecha: string;
    descripcion: string;
    debeMinor: string;
    haberMinor: string;
    saldoMinor: string;
  }[];
};

export const obtenerMayor = (
  alcance: AlcanceFinanzas,
  cuentaId: string,
  filtros: { desde: string; hasta: string },
) =>
  pedir<Mayor>(
    alcance,
    `contabilidad/plan/${cuentaId}/mayor${consulta(filtros)}`,
  );

export type PeriodoCerrado = {
  periodo: string;
  cerradoAt: string;
  cerradoPor: string;
};

export const obtenerPeriodos = (alcance: AlcanceFinanzas) =>
  pedir<PeriodoCerrado[]>(alcance, "contabilidad/periodos");

export const cerrarPeriodo = (alcance: AlcanceFinanzas, periodo: string) =>
  pedir<{ periodo: string }>(alcance, "contabilidad/periodos/cerrar", {
    cuerpo: { periodo },
  });

export const reabrirPeriodo = (alcance: AlcanceFinanzas, periodo: string) =>
  pedir<{ periodo: string }>(alcance, "contabilidad/periodos/reabrir", {
    cuerpo: { periodo },
  });

export type Ejercicio = {
  anio: number;
  desde: string;
  hasta: string;
  terminado: boolean;
  asientos: number;
  cerradoAt: string | null;
  cerradoPor: string | null;
};

export const obtenerEjercicios = (alcance: AlcanceFinanzas) =>
  pedir<{
    mesCierreEjercicio: number;
    puedeCambiarMes: boolean;
    ejercicios: Ejercicio[];
  }>(alcance, "contabilidad/ejercicios");

export const configurarContabilidad = (
  alcance: AlcanceFinanzas,
  mesCierreEjercicio: number,
) =>
  pedir<{ mesCierreEjercicio: number }>(alcance, "contabilidad/config", {
    metodo: "PATCH",
    cuerpo: { mesCierreEjercicio },
  });

export const cerrarEjercicio = (alcance: AlcanceFinanzas, anio: number) =>
  pedir<{ anio: number }>(alcance, "contabilidad/ejercicios/cerrar", {
    cuerpo: { anio },
  });

export const reabrirEjercicio = (alcance: AlcanceFinanzas, anio: number) =>
  pedir<{ anio: number }>(alcance, "contabilidad/ejercicios/reabrir", {
    cuerpo: { anio },
  });

// --- Impuestos ---

export type CondicionFiscal = "MONOTRIBUTO" | "RESPONSABLE_INSCRIPTO";
export type NivelMonotributo =
  "OK" | "ATENCION" | "ALERTA" | "EXCEDE_CATEGORIA" | "EXCLUSION";

export type EvaluacionMonotributo = {
  categoriaQueCorresponde: string | null;
  categoriaDeReferencia: string | null;
  topeMinor: string;
  usoBp: number;
  margenMinor: string;
  nivel: NivelMonotributo;
  mesesHastaTope: number | null;
  cuotaMinor: string | null;
  mensaje: string | null;
};

export type MesFiscal = {
  periodo: string;
  enCurso: boolean;
  ventasNetasMinor: string;
  facturadoMinor: string;
  debitoMinor: string;
  sinAlicuotaMinor: string;
  creditoMinor: string;
  percepcionIvaMinor: string;
  percepcionIibbMinor: string;
  comprasSinIva: number;
  ivaAPagarMinor: string;
  ivaSaldoAFavorMinor: string;
  baseIibbMinor: string;
  iibbMinor: string;
};

export type CategoriaEscala = {
  categoria: string;
  topeMinor: string;
  cuotaMinor: string;
  vigenteDesde: string;
};

export type ResumenImpuestos = {
  condicionFiscal: CondicionFiscal;
  categoriaMonotributo: string | null;
  alicuotaIibbBp: number | null;
  escala: CategoriaEscala[];
  meses: MesFiscal[];
  monotributo: {
    facturado12MesesMinor: string;
    ventas12MesesMinor: string;
    porFacturado: EvaluacionMonotributo;
    porVentas: EvaluacionMonotributo;
  };
};

export const obtenerImpuestos = (alcance: AlcanceFinanzas) =>
  pedir<ResumenImpuestos>(alcance, "contabilidad/impuestos");

export const obtenerAvisoFiscal = (alcance: AlcanceFinanzas) =>
  pedir<{ nivel: NivelMonotributo; mensaje: string | null; usoBp?: number }>(
    alcance,
    "contabilidad/impuestos/aviso",
  );

export const configurarImpuestos = (
  alcance: AlcanceFinanzas,
  cuerpo: {
    condicionFiscal: CondicionFiscal;
    categoriaMonotributo?: string;
    alicuotaIibbBp?: number;
  },
) =>
  pedir<unknown>(alcance, "contabilidad/impuestos/config", {
    metodo: "PATCH",
    cuerpo,
  });

export const guardarEscala = (
  alcance: AlcanceFinanzas,
  cuerpo: {
    vigenteDesde: string;
    categorias: { categoria: string; topeMinor: string; cuotaMinor: string }[];
  },
) => pedir<unknown>(alcance, "contabilidad/impuestos/escala", { cuerpo });

export type ImportesIvaCompra = {
  netoGravadoMinor: string;
  ivaMinor: string;
  percepcionIvaMinor: string;
  percepcionIibbMinor: string;
  noGravadoMinor: string;
};

export type FacturaIvaCompra = {
  id: string;
  fecha: string;
  proveedor: string;
  comprobante: string;
  totalMinor: string;
  contabilizada: boolean;
  iva: ImportesIvaCompra | null;
};

export const obtenerIvaCompras = (alcance: AlcanceFinanzas, periodo: string) =>
  pedir<FacturaIvaCompra[]>(
    alcance,
    `contabilidad/iva-compras?periodo=${periodo}`,
  );

export const guardarIvaCompra = (
  alcance: AlcanceFinanzas,
  invoiceId: string,
  cuerpo: ImportesIvaCompra,
) =>
  pedir<unknown>(alcance, `contabilidad/iva-compras/${invoiceId}`, { cuerpo });
