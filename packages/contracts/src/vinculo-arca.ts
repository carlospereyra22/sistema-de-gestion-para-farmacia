/**
 * Conexión de cada empresa con ARCA para facturar (SISTEMA-207). Fechas en
 * ISO. La clave privada y los permisos de acceso nunca salen del servidor.
 */

export type AmbienteFiscal = "HOMOLOGATION" | "PRODUCTION";

/** OWN: con el certificado de la empresa. DELEGATED: autorizó al proveedor. */
export type ModalidadFiscal = "OWN" | "DELEGATED";

/**
 * Cómo salió el último control con ARCA:
 * - CONECTADA: ARCA contestó por el CUIT de la empresa.
 * - NEGADA: ARCA no reconoce la autorización.
 * - ESPERAR: ARCA todavía no la muestra; `detalle` dice cuándo volver a probar.
 * - SIN_RESPUESTA: no contestó. No cambia nada de lo que ya estaba.
 * - PROVEEDOR: el problema es del certificado del sistema.
 * - ERROR: contestó otra cosa.
 */
export type ResultadoDeControl =
  "CONECTADA" | "NEGADA" | "ESPERAR" | "SIN_RESPUESTA" | "PROVEEDOR" | "ERROR";

export type ControlDeConexion = {
  resultado: ResultadoDeControl;
  detalle: string | null;
  fecha: string;
};

export type ConstanciaArca = {
  id: string;
  nombre: string;
  /** CUIT que tenía cargado la empresa al subirla. */
  cuit: string;
  tamano: number;
  fecha: string;
};

/** Trámite para facturar con la autorización, visto por la empresa. */
export type AutorizacionArca = {
  /** La empresa avisó que la hizo. No habilita nada. */
  avisada: string | null;
  /** Aprobada para el CUIT que tiene cargado hoy. */
  aprobada: string | null;
  /** Se había aprobado para otro CUIT: hay que hacer todo de nuevo. */
  cambioDeCuit: boolean;
  /** Qué falta corregir, si la plataforma la revisó y no la aprobó. */
  nota: string | null;
  conexion: "PENDING" | "CONNECTED" | "DENIED";
  conectadaDesde: string | null;
  control: ControlDeConexion | null;
  pausada: { motivo: string | null } | null;
  constancias: ConstanciaArca[];
};

export type SucursalFiscal = {
  id: string;
  nombre: string;
  domicilio: string;
  punto: number | null;
  /** Desde cuándo factura en real. */
  activa: string | null;
  /** Cada cobro arranca en Factura; si no, en comprobante interno. */
  facturaPorDefecto: boolean;
};

export type VinculoArca = {
  ambiente: AmbienteFiscal;
  /** A quién hay que autorizar; null si todavía no está cargado. */
  proveedor: { cuit: string; nombre: string } | null;
  perfil: {
    cuit: string;
    razonSocial: string;
    condicionIva: string;
    /** Datos que faltan para facturar. */
    faltan: string[];
  };
  /**
   * Sólo la responsable inscripta: cuándo confirmó con qué IVA se facturan sus
   * productos. Hasta entonces no puede facturar.
   */
  iva: { confirmado: string | null } | null;
  /** Con qué factura hoy. */
  modalidad: ModalidadFiscal;
  certificadoPropio: {
    vence: string;
    vigente: boolean;
    /** ARCA ya contestó con él por el CUIT de la empresa. */
    comprobado: boolean;
  } | null;
  /** Generó la solicitud de un certificado propio y falta cargar el de ARCA. */
  certificadoPedido: boolean;
  autorizacion: AutorizacionArca | null;
  /**
   * Otra empresa del mismo dueño ya autorizó con este CUIT: en ARCA no hay que
   * hacer nada más. El nombre va sólo si quien mira trabaja en las dos.
   */
  mismoCuitYaAutorizado: { empresa: string | null } | null;
  sucursales: SucursalFiscal[];
  /** Opción a elegir en «Sistema» al crear un punto de venta en ARCA. */
  sistemaDelPunto: string | null;
  /** Se pueden completar los datos buscando el CUIT en ARCA. */
  buscaEnArca: boolean;
  /** Facturas en la ARCA de prueba; null si el alta es con la real. */
  prueba: { autorizada: boolean; ultima: string | null } | null;
  /** El servidor permite activar la facturación real. */
  activacionDisponible: boolean;
  /** Comprobantes que todavía no terminaron de salir. */
  sinResolver: number;
};

/** Cuántos productos activos se facturan con cada IVA. */
export type IvaDeLosProductos = {
  esMedicamento: boolean;
  alicuota: "IVA_21" | "IVA_10_5" | "EXENTO";
  cantidad: number;
}[];

/**
 * Datos fiscales de otra empresa del mismo dueño, para no cargarlos dos veces.
 * Sólo de las que administra quien mira.
 */
export type DatosDeOtraEmpresa = {
  id: string;
  nombre: string;
  cuit: string;
  razonSocial: string;
  condicionIva: string;
  /** ARCA le autorizó la A «Operación sujeta a retención». */
  aConRetencion: boolean;
  ingresosBrutos: string;
  /** Fecha AAAA-MM-DD, o vacío. */
  inicioActividades: string;
  /** El fiscal: es uno por CUIT, aunque cada local esté en otro lado. */
  domicilio: string;
  localidad: string;
  provincia: string;
  codigoPostal: string;
};

/** Algo que pasó con la facturación de la empresa. */
export type EventoFiscal = {
  id: string;
  fecha: string;
  que: string;
  /** null: lo hizo el sistema o la plataforma. */
  quien: string | null;
  sucursal: string | null;
};

export type PuntoDeVentaArca = {
  numero: number;
  /** Como lo llama ARCA. */
  tipo: string;
  sirve: boolean;
  /** Por qué no se puede usar para facturar todos los días. */
  motivo: string | null;
  /** Sucursal de esta empresa que ya lo usa. */
  sucursalId: string | null;
  /** Lo usa otra empresa con el mismo CUIT. */
  enOtraEmpresa: boolean;
};

/** Punto de venta que falta crear en ARCA, con los datos para copiar. */
export type PuntoPorCrear = {
  sucursalId: string;
  sucursal: string;
  numero: number;
  /** Opción a elegir en el campo «Sistema». */
  sistema: string;
  domicilio: string;
};

export type PuntosDeLaEmpresa = {
  ambiente: AmbienteFiscal;
  /** ARCA no devolvió ninguno: pasa siempre en homologación. */
  sinListado: boolean;
  puntos: PuntoDeVentaArca[];
  porCrear: PuntoPorCrear[];
};

export type SeriesDeLaSucursal = {
  punto: number;
  /** Último número autorizado por ARCA; 0 si todavía no hubo. */
  series: { tipo: number; nombre: string; ultimo: number }[];
  /** El punto ya tiene comprobantes que no hizo este sistema. */
  deOtroSistema: boolean;
};

export type CertificadoDelProveedor = {
  id: string;
  /** Nombre del Computador Fiscal en ARCA. */
  alias: string;
  estado: "REQUESTED" | "READY" | "ACTIVE" | "RETIRED";
  huella: string | null;
  vence: string | null;
  creado: string;
  activado: string | null;
  retirado: string | null;
};

/** Quien firma por las empresas, para el panel de plataforma. */
export type ProveedorFiscal = {
  ambiente: AmbienteFiscal;
  /** false si este servidor no puede guardar la clave de ese ambiente. */
  puedeGuardarClaves: boolean;
  proveedor: { cuit: string; nombre: string } | null;
  /** Freno general: ninguna empresa que lo autorizó factura. */
  frenado: { desde: string; motivo: string | null } | null;
  enUso: CertificadoDelProveedor | null;
  preparado: CertificadoDelProveedor | null;
  /** Retirados que todavía están vigentes: se puede volver a usarlos. */
  anteriores: CertificadoDelProveedor[];
  /** Último problema al pedirle acceso a ARCA. */
  problema: { detalle: string; desde: string } | null;
};

/** Qué puede hacer un certificado, según el permiso que dio ARCA. */
export type PruebaDeCertificado = {
  /** Cuántos CUIT lo autorizaron; null si ARCA no lo dijo. */
  autorizados: number | null;
  /** Empresas conectadas que no lo autorizaron. */
  faltan: string[];
  /** También sirve para completar los datos de una empresa con su CUIT. */
  padron: boolean;
};

/** Una empresa que pidió facturar con la autorización, para la plataforma. */
export type EmpresaVinculada = {
  id: string;
  organizationId: string;
  empresa: string;
  duenos: { id: string; nombre: string }[];
  cuit: string;
  razonSocial: string;
  condicionIva: string;
  modalidad: ModalidadFiscal;
  /** Autorizó a un proveedor que ya no es el actual. */
  proveedorAnterior: boolean;
  avisada: { cuit: string; fecha: string } | null;
  designacionAceptada: string | null;
  computadorAsociado: string | null;
  aprobada: { cuit: string; fecha: string } | null;
  nota: string | null;
  conexion: "PENDING" | "CONNECTED" | "DENIED";
  control: ControlDeConexion | null;
  pausada: { desde: string; motivo: string | null } | null;
  constancias: ConstanciaArca[];
  /** El mismo dueño ya tiene comprobado ese CUIT en otra empresa. */
  mismoDuenoYaAprobado: boolean;
  /** Esa otra empresa ya está conectada: en ARCA no hay que hacer nada más. */
  yaHechaEnArca: boolean;
  /** Otra empresa, de otro dueño, ya factura con ese CUIT. */
  otroDueno: string | null;
  sucursalesFacturando: number;
};
