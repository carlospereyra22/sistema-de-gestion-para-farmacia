import { plainToInstance, Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  validateSync,
} from "class-validator";
import {
  ALINEACIONES_DE_ETIQUETA,
  BLOQUES_DE_ETIQUETA,
  BORDES_DE_ETIQUETA,
  DESTAQUES_DE_ETIQUETA,
  FORMAS_DE_ETIQUETA,
  LOGO_CON_NOMBRE,
  LUGARES_DE_OFERTA,
  LIMITES_DE_ETIQUETA as LIMITES,
  TAMANOS_DE_ETIQUETA_INTERNA,
  TIPOGRAFIAS_DE_ETIQUETA,
  type AlineacionDeEtiqueta,
  type BloqueDeEtiqueta,
  type BordeDeEtiqueta,
  type DestaqueDeEtiqueta,
  type FormaDeEtiqueta,
  type LogoConNombre,
  type OfertaDeEtiqueta,
  type PlantillaDeEtiqueta,
  type TamanoDeEtiquetaInterna,
  type TipografiaDeEtiqueta,
} from "@gestion/contracts";

// Diseño de la etiqueta de códigos internos (SISTEMA-208). Se guarda entero.

export class BloqueDeEtiquetaDto {
  @IsIn(BLOQUES_DE_ETIQUETA) tipo!: BloqueDeEtiqueta;
  @IsBoolean() visible!: boolean;
  @IsInt() @Min(LIMITES.letra.min) @Max(LIMITES.letra.max) letra!: number;
  @IsBoolean() negrita!: boolean;
  @IsIn(ALINEACIONES_DE_ETIQUETA) alinear!: AlineacionDeEtiqueta;
  @IsBoolean() mitad!: boolean;
  @IsIn(DESTAQUES_DE_ETIQUETA) destacar!: DestaqueDeEtiqueta;
}

const milimetros = { maxDecimalPlaces: 1 };
export class MedidaDeEtiquetaDto {
  @IsNumber(milimetros)
  @Min(LIMITES.ancho.min)
  @Max(LIMITES.ancho.max)
  ancho!: number;
  @IsNumber(milimetros)
  @Min(LIMITES.alto.min)
  @Max(LIMITES.alto.max)
  alto!: number;
  @IsNumber(milimetros)
  @Min(LIMITES.margen.min)
  @Max(LIMITES.margen.max)
  margen!: number;
  @IsNumber(milimetros)
  @Min(LIMITES.separacion.min)
  @Max(LIMITES.separacion.max)
  separacion!: number;
}

class OfertaDeEtiquetaDto implements OfertaDeEtiqueta {
  @IsBoolean() visible!: boolean;
  @IsOptional() @IsBoolean() correr?: boolean;
  @IsIn(LUGARES_DE_OFERTA) lugar!: OfertaDeEtiqueta["lugar"];
  @IsString()
  @MaxLength(LIMITES.oferta)
  @Matches(/^[^\p{Cc}]*$/u)
  texto!: string;
  @IsString() @Matches(/^#[0-9a-f]{6}$/) color!: string;
}

export class LabelTemplateDto implements PlantillaDeEtiqueta {
  @IsArray()
  @ArrayMaxSize(BLOQUES_DE_ETIQUETA.length)
  @ArrayUnique((bloque: BloqueDeEtiquetaDto) => bloque?.tipo)
  @ValidateNested({ each: true })
  @Type(() => BloqueDeEtiquetaDto)
  bloques!: BloqueDeEtiquetaDto[];
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @MaxLength(LIMITES.texto)
  @Matches(/^[^\p{Cc}]*$/u)
  texto!: string;
  @IsInt()
  @Min(LIMITES.renglones.min)
  @Max(LIMITES.renglones.max)
  renglones!: number;
  @IsBoolean() centavos!: boolean;
  @IsOptional() @IsIn(LOGO_CON_NOMBRE) logoConNombre?: LogoConNombre;
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => OfertaDeEtiquetaDto)
  oferta?: OfertaDeEtiquetaDto;
  @IsIn(FORMAS_DE_ETIQUETA) forma!: FormaDeEtiqueta;
  @IsString() @Matches(/^#[0-9a-f]{6}$/) color!: string;
  @IsIn(BORDES_DE_ETIQUETA) borde!: BordeDeEtiqueta;
  @IsIn(TIPOGRAFIAS_DE_ETIQUETA) tipografia!: TipografiaDeEtiqueta;
  @IsIn(TAMANOS_DE_ETIQUETA_INTERNA) tamano!: TamanoDeEtiquetaInterna;
  @IsObject()
  @ValidateNested()
  @Type(() => MedidaDeEtiquetaDto)
  medida!: MedidaDeEtiquetaDto;
}

/** Lo que el formato no alcanza a controlar; vacío si está bien. */
export function problemaDeLaPlantilla(plantilla: PlantillaDeEtiqueta): string {
  if (!plantilla.bloques.some(({ visible }) => visible))
    return "Elegí al menos un dato para la etiqueta.";
  const { ancho, alto, margen } = plantilla.medida;
  if (
    ancho + 2 * margen > LIMITES.hoja.ancho ||
    alto + 2 * margen > LIMITES.hoja.alto
  )
    return "La etiqueta a medida no entra en la hoja A4: achicá la medida o el margen.";
  return "";
}

/** La guardada, sólo si está bien; si no, null (la etiqueta de siempre). */
export function readLabelTemplate(saved: unknown): PlantillaDeEtiqueta | null {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return null;
  const plantilla = plainToInstance(LabelTemplateDto, saved);
  if (validateSync(plantilla).length || problemaDeLaPlantilla(plantilla))
    return null;
  return plantilla;
}
