import { IsBoolean, IsInt, IsUUID, Max, Min } from "class-validator";
import { PUNTO_MAXIMO } from "../fiscal/puntos-arca";

export class FiscalPointDto {
  @IsUUID() branchId!: string;
  @IsInt() @Min(1) @Max(PUNTO_MAXIMO) number!: number;
}
export class FiscalPointStatusDto {
  @IsBoolean() active!: boolean;
}
