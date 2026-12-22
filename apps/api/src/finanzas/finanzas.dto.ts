import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { TIPOS_CUENTA_CONTABLE } from "./plan-de-cuentas";
import { CATEGORIAS, CONDICIONES_FISCALES } from "./impuestos-reglas";
import { ROLES, TIPOS_CUENTA_MANUAL } from "./tesoreria-reglas";

const IMPORTE = /^\d{1,14}$/;
const IMPORTE_CON_SIGNO = /^-?\d{1,14}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const PERIODO = /^\d{4}-(0[1-9]|1[0-2])$/;

// --- Tesorería ---

export class CrearCuentaDto {
  @IsIn(TIPOS_CUENTA_MANUAL) tipo!: (typeof TIPOS_CUENTA_MANUAL)[number];
  @IsString() @Length(2, 80) nombre!: string;
  @IsOptional() @IsString() @MaxLength(160) detalle?: string;
}

export class EditarCuentaDto {
  @IsOptional() @IsString() @Length(2, 80) nombre?: string;
  @IsOptional()
  @ValidateIf((_, valor) => valor !== null)
  @IsString()
  @MaxLength(160)
  detalle?: string | null;
  @IsOptional() @IsBoolean() activa?: boolean;
  /** Medio que entra acá por defecto; null lo saca. */
  @IsOptional()
  @ValidateIf((_, valor) => valor !== null)
  @IsIn(ROLES)
  rol?: (typeof ROLES)[number] | null;
  @IsOptional()
  @ValidateIf((_, valor) => valor !== null)
  @IsUUID()
  cuentaContableId?: string | null;
}

export const TIPOS_OPERACION = [
  "INGRESO",
  "EGRESO",
  "TRANSFERENCIA",
  "AJUSTE",
  "SALDO_INICIAL",
  "LIQUIDACION",
] as const;
export type TipoOperacion = (typeof TIPOS_OPERACION)[number];

export class OperacionDto {
  @IsUUID() requestId!: string;
  @IsIn(TIPOS_OPERACION) tipo!: TipoOperacion;
  @IsUUID() cuentaId!: string;
  /** Transferencia y liquidación: adónde va la plata. */
  @IsOptional() @IsUUID() cuentaDestinoId?: string;
  /** Ingreso, egreso, transferencia y total liquidado. */
  @IsOptional() @IsString() @Matches(IMPORTE) importeMinor?: string;
  /** Ajuste (saldo real) y saldo inicial. Puede ser negativo. */
  @IsOptional() @IsString() @Matches(IMPORTE_CON_SIGNO) saldoMinor?: string;
  /** Ajuste: el saldo que se veía, para no ajustar sobre otro. */
  @IsOptional()
  @IsString()
  @Matches(IMPORTE_CON_SIGNO)
  saldoEsperadoMinor?: string;
  @IsOptional() @IsString() @Matches(IMPORTE) comisionMinor?: string;
  @IsOptional() @IsString() @Matches(IMPORTE) retencionesMinor?: string;
  @IsOptional() @Matches(FECHA) fecha?: string;
  @IsString() @Length(3, 300) descripcion!: string;
  @IsOptional() @IsString() @MaxLength(160) contraparte?: string;
  @IsOptional() @IsUUID() cuentaContableId?: string;
}

export class ConciliarDto {
  @IsBoolean() conciliado!: boolean;
}

export class RetiroDto {
  @IsUUID() requestId!: string;
  @IsUUID() cuentaDestinoId!: string;
  @IsString() @Matches(IMPORTE) importeMinor!: string;
}

export class MovimientosQueryDto {
  /** Ids de cuenta separados por coma. */
  @IsOptional() @IsString() @MaxLength(2000) cuentas?: string;
  @IsOptional() @IsString() @MaxLength(400) tipos?: string;
  @IsOptional() @IsIn(["SI", "NO"]) conciliado?: "SI" | "NO";
  @IsOptional() @Matches(FECHA) desde?: string;
  @IsOptional() @Matches(FECHA) hasta?: string;
  @IsOptional() @IsString() @MaxLength(120) buscar?: string;
  @IsOptional() @Matches(/^[1-9]\d{0,5}$/) pagina?: string;
}

/** Tesorería → Mercado Pago (SISTEMA-179). */
export class LiquidacionesMpQueryDto {
  @IsOptional() @Matches(FECHA) desde?: string;
  @IsOptional() @Matches(FECHA) hasta?: string;
  @IsOptional() @Matches(/^[1-9]\d{0,5}$/) pagina?: string;
}

export class CierresQueryDto {
  @IsOptional() @Matches(FECHA) desde?: string;
  @IsOptional() @Matches(FECHA) hasta?: string;
  @IsOptional() @IsUUID() cuentaId?: string;
  @IsOptional() @IsString() @MaxLength(120) buscar?: string;
  @IsOptional() @Matches(/^[1-9]\d{0,5}$/) pagina?: string;
}

// --- Contabilidad ---

export class CrearCuentaContableDto {
  @IsString() @Length(1, 20) codigo!: string;
  @IsString() @Length(2, 120) nombre!: string;
  /** Sólo para una cuenta de primer nivel; las demás heredan el del padre. */
  @IsOptional() @IsIn(TIPOS_CUENTA_CONTABLE) tipo?: string;
}

export class EditarCuentaContableDto {
  @IsOptional() @IsString() @Length(2, 120) nombre?: string;
  @IsOptional() @IsBoolean() activa?: boolean;
}

class LineaDto {
  @IsUUID() cuentaId!: string;
  @IsString() @Matches(IMPORTE) debeMinor!: string;
  @IsString() @Matches(IMPORTE) haberMinor!: string;
  @IsOptional() @IsString() @MaxLength(160) detalle?: string;
}

export class AsientoManualDto {
  @IsUUID() requestId!: string;
  @Matches(FECHA) fecha!: string;
  @IsString() @Length(3, 300) descripcion!: string;
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => LineaDto)
  lineas!: LineaDto[];
}

export class AnularAsientoDto {
  @IsString() @Length(3, 300) motivo!: string;
}

export class PeriodoDto {
  @Matches(PERIODO) periodo!: string;
}

export class EjercicioDto {
  @IsInt() @Min(2000) @Max(2999) anio!: number;
}

export class ConfigContableDto {
  @IsInt() @Min(1) @Max(12) mesCierreEjercicio!: number;
}

export class DiarioQueryDto {
  @IsOptional() @Matches(FECHA) desde?: string;
  @IsOptional() @Matches(FECHA) hasta?: string;
  @IsOptional() @IsString() @MaxLength(400) origenes?: string;
  @IsOptional() @IsString() @MaxLength(120) buscar?: string;
  @IsOptional() @Matches(/^[1-9]\d{0,5}$/) pagina?: string;
}

export class SumasQueryDto {
  @Matches(FECHA) desde!: string;
  @Matches(FECHA) hasta!: string;
  @IsOptional() @IsIn(["SI", "NO"]) soloConMovimiento?: "SI" | "NO";
}

export class MayorQueryDto {
  @Matches(FECHA) desde!: string;
  @Matches(FECHA) hasta!: string;
}

// --- Impuestos ---

export class ConfigFiscalDto {
  @IsIn(CONDICIONES_FISCALES)
  condicionFiscal!: (typeof CONDICIONES_FISCALES)[number];
  @IsOptional()
  @IsIn(CATEGORIAS)
  categoriaMonotributo?: (typeof CATEGORIAS)[number];
  /** Centésimos de por ciento: 350 = 3,5 %. */
  @IsOptional() @IsInt() @Min(0) @Max(10000) alicuotaIibbBp?: number;
}

class CategoriaEscalaDto {
  @IsIn(CATEGORIAS) categoria!: (typeof CATEGORIAS)[number];
  @IsString() @Matches(/^[1-9]\d{0,13}$/) topeMinor!: string;
  @IsString() @Matches(IMPORTE) cuotaMinor!: string;
}

export class EscalaMonotributoDto {
  @Matches(FECHA) vigenteDesde!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(11)
  @ValidateNested({ each: true })
  @Type(() => CategoriaEscalaDto)
  categorias!: CategoriaEscalaDto[];
}

export class IvaCompraDto {
  @IsString() @Matches(IMPORTE) netoGravadoMinor!: string;
  @IsString() @Matches(IMPORTE) ivaMinor!: string;
  @IsOptional() @IsString() @Matches(IMPORTE) percepcionIvaMinor?: string;
  @IsOptional() @IsString() @Matches(IMPORTE) percepcionIibbMinor?: string;
  @IsOptional() @IsString() @Matches(IMPORTE) noGravadoMinor?: string;
}

export class IvaComprasQueryDto {
  @Matches(PERIODO) periodo!: string;
}
