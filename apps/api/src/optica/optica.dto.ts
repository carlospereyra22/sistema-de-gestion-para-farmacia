import {
  AVISOS_DE_OPTICA,
  BASES_DE_PRISMA,
  ESTADOS_DE_TRABAJO,
  PARTES_DE_COBRO,
  TIPOS_DE_RENGLON_DE_TRABAJO,
  TIPOS_DE_TRABAJO,
  USOS_DE_RECETA,
  type AvisoDeOptica,
  type BaseDePrisma,
  type EstadoDeTrabajo,
  type ParteDeCobro,
  type TipoDeRenglonDeTrabajo,
  type TipoDeTrabajo,
  type UsoDeReceta,
} from "@gestion/contracts";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const IMPORTE = /^\d{1,12}$/;
const codigos = <T extends string>(lista: readonly { codigo: T }[]) =>
  lista.map(({ codigo }) => codigo);

// Se manda siempre la ficha entera: lo que viene vacío (null) queda vacío. Los
// rangos de cada medida están en `problemaDeGraduacion`, que explica cuál es.
class OjoDto {
  @IsOptional() @IsInt() esfera: number | null = null;
  @IsOptional() @IsInt() cilindro: number | null = null;
  @IsOptional() @IsInt() eje: number | null = null;
  @IsOptional() @IsInt() adicion: number | null = null;
  @IsOptional() @IsInt() prisma: number | null = null;
  @IsOptional() @IsIn(codigos(BASES_DE_PRISMA)) base: BaseDePrisma | null =
    null;
  @IsOptional() @IsInt() distancia: number | null = null;
  @IsOptional() @IsInt() altura: number | null = null;
  @IsOptional() @IsInt() curvaBase: number | null = null;
  @IsOptional() @IsInt() diametro: number | null = null;
}

class GraduacionDto {
  @IsDefined() @ValidateNested() @Type(() => OjoDto) od!: OjoDto;
  @IsDefined() @ValidateNested() @Type(() => OjoDto) oi!: OjoDto;
  @IsOptional() @IsInt() distanciaTotal: number | null = null;
  @IsOptional() @IsString() @MaxLength(40) colorDeContacto: string | null =
    null;
}

export class RecetaDto {
  @Matches(FECHA) fecha!: string;
  @IsIn(codigos(USOS_DE_RECETA)) uso!: UsoDeReceta;
  @IsOptional() @IsString() @MaxLength(120) medico?: string | null;
  @IsOptional() @IsString() @MaxLength(40) matricula?: string | null;
  @IsDefined()
  @ValidateNested()
  @Type(() => GraduacionDto)
  graduacion!: GraduacionDto;
  @IsOptional() @IsString() @MaxLength(1000) notas?: string | null;
  @IsOptional() @Matches(FECHA) renovarEl?: string | null;
}

export class NuevaRecetaDto extends RecetaDto {
  /** Lo genera la pantalla: reintentar no la carga dos veces. */
  @IsUUID() id!: string;
  @IsUUID() customerId!: string;
}

export class CambioDeRecetaDto extends RecetaDto {
  @IsDateString() expectedUpdatedAt!: string;
}

export class MotivoDto {
  @IsString() @Matches(/\S{3}/) @MaxLength(300) motivo!: string;
}

class RenglonDto {
  @IsIn(codigos(TIPOS_DE_RENGLON_DE_TRABAJO)) tipo!: TipoDeRenglonDeTrabajo;
  @IsOptional() @IsUUID() productId?: string | null;
  @IsString() @Matches(/\S{3}|\S+\s+\S+/) @MaxLength(120) descripcion!: string;
  @IsInt() @Min(1) @Max(999) cantidad!: number;
  @IsString() @Matches(IMPORTE) precioMinor!: string;
}

export class TrabajoDto {
  @IsIn(codigos(TIPOS_DE_TRABAJO)) tipo!: TipoDeTrabajo;
  @IsUUID() customerId!: string;
  @IsOptional() @IsUUID() recetaId?: string | null;
  @IsOptional() @Matches(FECHA) prometidoPara?: string | null;
  @IsOptional() @IsString() @MaxLength(60) tipoDeCristal?: string | null;
  @IsOptional() @IsString() @MaxLength(60) material?: string | null;
  @IsArray()
  @ArrayMaxSize(12)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tratamientos!: string[];
  @IsOptional() @IsString() @MaxLength(60) medidas?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) indicaciones?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) notas?: string | null;
  @IsOptional() @IsUUID() laboratorioId?: string | null;
  /** Sin el campo, no se toca: quien no ve costos no lo manda. */
  @IsOptional() @IsString() @Matches(IMPORTE) costoMinor?: string | null;
  @IsOptional() @IsUUID() obraSocialId?: string | null;
  @IsOptional() @IsString() @MaxLength(40) afiliado?: string | null;
  @IsOptional() @IsString() @MaxLength(40) autorizacion?: string | null;
  @IsString() @Matches(IMPORTE) coberturaMinor!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => RenglonDto)
  renglones!: RenglonDto[];
  @IsOptional() @Matches(FECHA) reponerEl?: string | null;
}

export class NuevoTrabajoDto extends TrabajoDto {
  /** Lo genera la pantalla: reintentar no lo carga dos veces. */
  @IsUUID() id!: string;
  @IsUUID() branchId!: string;
}

export class CambioDeTrabajoDto extends TrabajoDto {
  @IsDateString() expectedUpdatedAt!: string;
}

const SIN_ANULAR = codigos(ESTADOS_DE_TRABAJO).filter((e) => e !== "ANULADO");

export class EstadoDeTrabajoDto {
  /** Anular va aparte, con su motivo. */
  @IsIn(SIN_ANULAR) estado!: Exclude<EstadoDeTrabajo, "ANULADO">;
  @IsDateString() expectedUpdatedAt!: string;
}

export class AvisoDto {
  @IsIn(["AVISADO", "DESCARTADO"]) que!: "AVISADO" | "DESCARTADO";
}

class PaginaQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  pagina?: number;
}

export class ListaDeRecetasQuery extends PaginaQuery {
  @IsOptional() @IsString() @MaxLength(100) buscar?: string;
  @IsOptional() @IsUUID() cliente?: string;
}

export class ListaDeTrabajosQuery extends PaginaQuery {
  @IsUUID() branchId!: string;
  @IsOptional() @IsString() @MaxLength(100) buscar?: string;
  @IsOptional() @IsUUID() cliente?: string;
  @IsOptional()
  @IsIn(["ABIERTOS", "TODOS", ...codigos(ESTADOS_DE_TRABAJO)])
  estado?: "ABIERTOS" | "TODOS" | EstadoDeTrabajo;
}

export class AvisosQuery extends PaginaQuery {
  @IsUUID() branchId!: string;
  @IsOptional() @IsIn(AVISOS_DE_OPTICA) filtro?: AvisoDeOptica;
}

export class SucursalQuery {
  @IsUUID() branchId!: string;
}

export class LibroQuery extends SucursalQuery {
  @Matches(FECHA) desde!: string;
  @Matches(FECHA) hasta!: string;
}

export class CobroQuery extends SucursalQuery {
  @IsIn(PARTES_DE_COBRO) parte!: ParteDeCobro;
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.split(",") : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID("all", { each: true })
  trabajos!: string[];
}

export class AjustesDto extends SucursalQuery {
  @IsOptional() @IsString() @MaxLength(120) tecnicoNombre?: string | null;
  @IsOptional() @IsString() @MaxLength(40) tecnicoMatricula?: string | null;
}

/** En la venta que cobra trabajos (`CompleteSaleDto`). */
export class OpticaEnLaVentaDto {
  @IsIn(PARTES_DE_COBRO) parte!: ParteDeCobro;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID("all", { each: true })
  trabajoIds!: string[];
}
