import {
  ESTADOS_DE_TURNO,
  TIPOS_DE_ATENCION,
  type EstadoDeTurno,
  type TipoDeAtencion,
} from "@gestion/contracts";
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class TurnoDto {
  @IsUUID() mascotaId!: string;
  @Matches(FECHA) fecha!: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) hora!: string;
  @IsInt() @Min(5) @Max(480) minutos!: number;
  @IsIn(TIPOS_DE_ATENCION.map(({ codigo }) => codigo)) tipo!: TipoDeAtencion;
  @IsString() @Matches(/\S/) @MaxLength(120) motivo!: string;
  @IsOptional() @IsString() @MaxLength(120) profesional?: string | null;
  @IsOptional() @IsString() @MaxLength(500) notas?: string | null;
  /** Se avisó que se pisa con otro y se da igual (una urgencia). */
  @IsOptional() @IsBoolean() igual?: boolean;
}

export class NuevoTurnoDto extends TurnoDto {
  /** Lo genera la pantalla: reintentar no lo da dos veces. */
  @IsUUID() id!: string;
  @IsUUID() branchId!: string;
}

export class CambioDeTurnoDto extends TurnoDto {
  @IsDateString() expectedUpdatedAt!: string;
}

export class EstadoDeTurnoDto {
  @IsIn(ESTADOS_DE_TURNO.map(({ codigo }) => codigo)) estado!: EstadoDeTurno;
}

export class AgendaQuery {
  @IsUUID() branchId!: string;
  @Matches(FECHA) desde!: string;
  @Matches(FECHA) hasta!: string;
}
