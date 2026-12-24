/**
 * Mascotas de una veterinaria (SISTEMA-202): la ficha de cada una, su historia
 * clínica y lo que le toca (vacunas, antiparasitarios, controles).
 */
import type {
  ESPECIES,
  ESTADOS_DE_TURNO,
  FILTROS_DE_PROXIMOS,
  SEXOS_DE_MASCOTA,
  TIPOS_DE_ATENCION,
} from "./index";

export type Especie = (typeof ESPECIES)[number]["codigo"];

export type SexoDeMascota = (typeof SEXOS_DE_MASCOTA)[number];

export type TipoDeAtencion = (typeof TIPOS_DE_ATENCION)[number]["codigo"];

export type FiltroDeProximos = (typeof FILTROS_DE_PROXIMOS)[number];

export type DuenoDeMascota = {
  id: string;
  name: string;
  phone: string | null;
};

/** Lo próximo que le toca y todavía no se hizo. */
export type ProximoDeMascota = {
  atencionId: string;
  tipo: TipoDeAtencion;
  titulo: string;
  /** "AAAA-MM-DD". */
  fecha: string;
  /** Días que faltan; negativo si ya pasó. */
  dias: number;
  /** Cuándo se le avisó al dueño por esta fecha. */
  avisadaEn: string | null;
};

export type Mascota = {
  id: string;
  name: string;
  especie: Especie;
  raza: string | null;
  sexo: SexoDeMascota | null;
  castrada: boolean | null;
  nacimiento: string | null;
  color: string | null;
  microchip: string | null;
  alergias: string | null;
  notas: string | null;
  fallecidaOn: string | null;
  active: boolean;
  updatedAt: string;
  dueno: DuenoDeMascota;
  proximo: ProximoDeMascota | null;
};

export type AtencionDeMascota = {
  id: string;
  tipo: TipoDeAtencion;
  fecha: string;
  titulo: string;
  detalle: string | null;
  /** Lo que tiene que hacer el dueño en su casa: se imprime y se manda. */
  indicaciones: string | null;
  pesoGramos: number | null;
  /** Décimas de grado: 385 es 38,5 °C. */
  temperaturaDecimas: number | null;
  lote: string | null;
  profesional: string | null;
  proximaFecha: string | null;
  /** La próxima fecha sigue pendiente. */
  proximaPendiente: boolean;
  avisadaEn: string | null;
  anulada: { fecha: string; motivo: string } | null;
  cargadaPor: string;
  updatedAt: string;
};

export type PaginaDeMascotas = {
  items: Mascota[];
  total: number;
  pagina: number;
  porPagina: number;
  puedeCambiar: boolean;
};

export type EstadoDeTurno = (typeof ESTADOS_DE_TURNO)[number]["codigo"];

export type ProximoTurno = {
  id: string;
  fecha: string;
  /** "HH:MM", hora de Argentina. */
  hora: string;
  motivo: string;
};

/** Un turno de la agenda de una sucursal. */
export type TurnoDeMascota = ProximoTurno & {
  minutos: number;
  tipo: TipoDeAtencion;
  profesional: string | null;
  notas: string | null;
  estado: EstadoDeTurno;
  /** Cuándo se le escribió al dueño por este turno. */
  avisadoEn: string | null;
  /** Lo que se cargó en la historia al atenderlo. */
  atencionId: string | null;
  updatedAt: string;
  mascota: Pick<Mascota, "id" | "name" | "especie" | "alergias" | "dueno">;
  /** El recordatorio para el dueño, ya armado. */
  mensaje: string;
};

export type AgendaDeTurnos = {
  items: TurnoDeMascota[];
  /** Los que ya se usaron, para elegir sin volver a escribir. */
  profesionales: string[];
  puedeCambiar: boolean;
};

export type DatosDeTurno = {
  mascotaId: string;
  fecha: string;
  hora: string;
  minutos: number;
  tipo: TipoDeAtencion;
  motivo: string;
  profesional: string | null;
  notas: string | null;
  /** Se avisó que se superpone con otro y se da igual. */
  igual?: boolean;
};

/** Otro animal del mismo dueño, para pasar de una ficha a la otra. */
export type OtraDelDueno = Pick<Mascota, "id" | "name" | "especie" | "proximo">;

export type FichaDeMascota = {
  mascota: Mascota;
  /** Los otros animales del dueño, sin archivados ni fallecidos. */
  otras: OtraDelDueno[];
  atenciones: AtencionDeMascota[];
  /** Los turnos que tiene de hoy en adelante, sin cancelados. */
  turnos: ProximoTurno[];
  puedeCambiar: boolean;
};

export type RenglonDeProximos = {
  mascota: Pick<Mascota, "id" | "name" | "especie" | "dueno">;
  proximo: ProximoDeMascota;
  /** El mensaje para el dueño, ya armado. */
  mensaje: string;
  /**
   * Lo demás que le toca a sus animales y todavía no se le avisó: se le puede
   * escribir una sola vez por todo.
   */
  tambien: {
    mascota: Pick<Mascota, "id" | "name">;
    proximo: ProximoDeMascota;
  }[];
  /** El mensaje por todo junto; null si no hay nada más. */
  mensajeDeTodo: string | null;
  /** Ya tiene turno: capaz no hace falta avisarle. */
  turno: ProximoTurno | null;
};

export type PaginaDeProximos = {
  items: RenglonDeProximos[];
  total: number;
  pagina: number;
  porPagina: number;
  cuenta: Record<FiltroDeProximos, number>;
  puedeCambiar: boolean;
};

/** Lo que se escribe de una mascota. */
export type DatosDeMascota = {
  name: string;
  especie: Especie;
  raza: string | null;
  sexo: SexoDeMascota | null;
  castrada: boolean | null;
  nacimiento: string | null;
  color: string | null;
  microchip: string | null;
  alergias: string | null;
  notas: string | null;
  fallecidaOn: string | null;
};

/** Lo que se escribe de una atención. */
export type DatosDeAtencion = {
  tipo: TipoDeAtencion;
  fecha: string;
  titulo: string;
  detalle: string | null;
  /** Lo que tiene que hacer el dueño en su casa: se imprime y se manda. */
  indicaciones: string | null;
  pesoGramos: number | null;
  temperaturaDecimas: number | null;
  lote: string | null;
  profesional: string | null;
  proximaFecha: string | null;
};
