import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Seguimiento de un cliente (SISTEMA-163): qué toma y cada cuánto. */
export class NuevoSeguimientoDto {
  @IsUUID() productId!: string;
  @IsInt() @Min(1) @Max(365) everyDays!: number;
  @IsOptional() @IsInt() @Min(1) @Max(999) quantity?: number;
  /** Desde cuándo; sin fecha, hoy. */
  @IsOptional() @IsString() @Matches(FECHA) startsOn?: string;
  /** Hasta cuándo dura el tratamiento; sin fecha, no termina. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @Matches(FECHA)
  endsOn?: string | null;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(300)
  notes?: string | null;
  /** Mensaje propio para este cliente; null vuelve al de la farmacia. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  message?: string | null;
  /** El cliente aceptó que le escribamos solos por WhatsApp. */
  @IsOptional() @IsBoolean() autoNotify?: boolean;
}

/** Cambios de un seguimiento: lo que no viene, queda como estaba. */
export class CambioDeSeguimientoDto {
  @IsOptional() @IsInt() @Min(1) @Max(365) everyDays?: number;
  @IsOptional() @IsInt() @Min(1) @Max(999) quantity?: number;
  @IsOptional() @IsString() @Matches(FECHA) startsOn?: string;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @Matches(FECHA)
  endsOn?: string | null;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(300)
  notes?: string | null;
  /** Mensaje propio para este cliente; null vuelve al de la farmacia. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  message?: string | null;
  /** El cliente aceptó que le escribamos solos por WhatsApp. */
  @IsOptional() @IsBoolean() autoNotify?: boolean;
}

/** Configuración de WhatsApp de la farmacia (SISTEMA-163). */
export class ConfiguracionWhatsappDto {
  @IsString() @MaxLength(500) mensaje!: string;
  @IsInt() @Min(0) @Max(7) diasAntes!: number;
  @IsBoolean() automatico!: boolean;
  @IsInt() @Min(7) @Max(21) hora!: number;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @Matches(/^\d{0,40}$/)
  phoneNumberId?: string | null;
  /** Sólo si se cambia: nunca vuelve a la web. */
  @IsOptional() @IsString() @MaxLength(1000) token?: string;
  @IsOptional() @IsBoolean() quitarToken?: boolean;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @Matches(/^[a-z0-9_]{0,120}$/)
  plantilla?: string | null;
  @IsOptional() @IsString() @Matches(/^[a-z]{2}(_[A-Z]{2})?$/) idioma?: string;
}

/** Aviso a mano: el texto que se abrió en WhatsApp. */
export class AvisoDto {
  @IsString() @MaxLength(1000) mensaje!: string;
}

export class DescarteDto {
  @IsUUID() customerId!: string;
  @IsUUID() productId!: string;
}

export class PruebaWhatsappDto {
  @IsString() @MaxLength(40) telefono!: string;
}
