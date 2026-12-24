import {
  ESPECIES,
  FILTROS_DE_PROXIMOS,
  SEXOS_DE_MASCOTA,
  TIPOS_DE_ATENCION,
  type Especie,
  type FiltroDeProximos,
  type SexoDeMascota,
  type TipoDeAtencion,
} from "@gestion/contracts";
import { Type } from "class-transformer";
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
const CODIGOS_DE_ESPECIE = ESPECIES.map(({ codigo }) => codigo);
const CODIGOS_DE_TIPO = TIPOS_DE_ATENCION.map(({ codigo }) => codigo);

// Se manda siempre la ficha entera: lo que viene vacío (null) queda vacío.
export class MascotaDto {
  @IsString() @Matches(/\S/) @MaxLength(80) name!: string;
  @IsIn(CODIGOS_DE_ESPECIE) especie!: Especie;
  @IsOptional() @IsString() @MaxLength(80) raza?: string | null;
  @IsOptional() @IsIn(SEXOS_DE_MASCOTA) sexo?: SexoDeMascota | null;
  @IsOptional() @IsBoolean() castrada?: boolean | null;
  @IsOptional() @Matches(FECHA) nacimiento?: string | null;
  @IsOptional() @IsString() @MaxLength(80) color?: string | null;
  @IsOptional() @IsString() @MaxLength(32) microchip?: string | null;
  @IsOptional() @IsString() @MaxLength(500) alergias?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) notas?: string | null;
  @IsOptional() @Matches(FECHA) fallecidaOn?: string | null;
}

export class NuevaMascotaDto extends MascotaDto {
  /** Lo genera la pantalla: reintentar no la crea dos veces. */
  @IsUUID() id!: string;
  @IsUUID() customerId!: string;
}

export class CambioDeMascotaDto extends MascotaDto {
  /** Cambia de dueño: pasa con toda su historia. */
  @IsOptional() @IsUUID() customerId?: string;
  @IsDateString() expectedUpdatedAt!: string;
}

export class EstadoDeMascotaDto {
  @IsBoolean() active!: boolean;
}

export class AtencionDto {
  @IsIn(CODIGOS_DE_TIPO) tipo!: TipoDeAtencion;
  @Matches(FECHA) fecha!: string;
  @IsString() @Matches(/\S/) @MaxLength(120) titulo!: string;
  @IsOptional() @IsString() @MaxLength(4000) detalle?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) indicaciones?: string | null;
  @IsOptional() @IsInt() @Min(1) @Max(2_000_000) pesoGramos?: number | null;
  @IsOptional() @IsInt() @Min(200) @Max(500) temperaturaDecimas?: number | null;
  @IsOptional() @IsString() @MaxLength(60) lote?: string | null;
  @IsOptional() @IsString() @MaxLength(120) profesional?: string | null;
  @IsOptional() @Matches(FECHA) proximaFecha?: string | null;
}

export class NuevaAtencionDto extends AtencionDto {
  /** Lo genera la pantalla: reintentar no la carga dos veces. */
  @IsUUID() id!: string;
  /** El turno que se está atendiendo: queda Atendido junto con la carga. */
  @IsOptional() @IsUUID() turnoId?: string;
}

export class CambioDeAtencionDto extends AtencionDto {
  @IsDateString() expectedUpdatedAt!: string;
}

export class AnularAtencionDto {
  @IsString() @Matches(/\S{3}/) @MaxLength(300) motivo!: string;
}

/** Contra qué fecha se actuó: si la cambiaron mientras tanto, se avisa. */
export class ProximaDto {
  @Matches(FECHA) proximaFecha!: string;
}

export class ListaDeMascotasQuery {
  @IsOptional() @IsString() @MaxLength(100) buscar?: string;
  @IsOptional() @IsIn(CODIGOS_DE_ESPECIE) especie?: Especie;
  @IsOptional() @IsUUID() cliente?: string;
  @IsOptional() @IsIn(["true", "false"]) archivadas?: "true" | "false";
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  pagina?: number;
}

export class ProximosQuery {
  @IsOptional() @IsIn(FILTROS_DE_PROXIMOS) filtro?: FiltroDeProximos;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  pagina?: number;
}
