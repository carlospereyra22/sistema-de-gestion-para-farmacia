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
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { documentTypes } from "./payable-rules";
import { paymentMethods } from "./payment-rules";
import { creditReasons, creditStatuses } from "./credit-note-rules";
export class PaySupplierDto {
  @IsUUID() operationId!: string;
  @IsString() @Matches(/^\d{1,14}$/) amountMinor!: string;
  @IsString() @Matches(/^\d{1,14}$/) expectedBalanceMinor!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) paidOn!: string;
  @IsIn(paymentMethods) method!: string;
  @IsOptional() @IsString() @MaxLength(160) reference?: string;
  /** Cuenta de Tesorería de la que sale la plata (SISTEMA-151). */
  @IsOptional() @IsUUID() cuentaTesoreriaId?: string;
}
class CreditNoteItemDto {
  @IsOptional() @IsUUID() productId?: string;
  @IsString() @MaxLength(240) productName!: string;
  @IsInt() @Min(1) @Max(1000000) quantity!: number;
  @IsString() @Matches(/^\d{1,14}$/) unitCostMinor!: string;
}
/** Nota de crédito de un proveedor (SISTEMA-163). */
export class NewCreditNoteDto {
  @IsUUID() operationId!: string;
  @IsIn(creditStatuses) status!: (typeof creditStatuses)[number];
  @IsIn(creditReasons) reason!: (typeof creditReasons)[number];
  @IsBoolean() appliesToBalance!: boolean;
  @IsString() @Matches(/^\d{1,14}$/) amountMinor!: string;
  @IsString() @Matches(/^\d{1,14}$/) expectedBalanceMinor!: string;
  @IsOptional() @IsString() @MaxLength(10) pointOfSale?: string;
  @IsOptional() @IsString() @MaxLength(60) documentNumber?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) issuedOn?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => CreditNoteItemDto)
  items?: CreditNoteItemDto[];
}
/** La nota esperada llegó: número, fecha e importe final. */
export class ReceiveCreditNoteDto {
  @IsString() @Matches(/^\d{1,14}$/) amountMinor!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) issuedOn!: string;
  @IsOptional() @IsString() @MaxLength(10) pointOfSale?: string;
  @IsOptional() @IsString() @MaxLength(60) documentNumber?: string;
}
export class VoidSupplierPaymentDto {
  @IsString() @MaxLength(300) reason!: string;
}
class DueDto {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) dueOn!: string | null;
  @IsString() @Matches(/^\d{1,14}$/) amountMinor!: string;
}
export class PayableQueryDto {
  @IsOptional()
  @IsIn(["ALL", "OPEN", "PENDING", "PARTIAL", "PAID"])
  payment?: string;
  @IsOptional() @IsString() @MaxLength(160) search?: string;
  @IsOptional() @IsString() @MaxLength(36) supplierId?: string;
  @IsOptional()
  @IsIn(["ALL", "OVERDUE", "TODAY", "NEXT7", "NEXT30", "UNDATED"])
  due?: string;
  @IsOptional() @Matches(/^[1-9]\d{0,8}$/) page?: string;
}
export class NewPayableDto {
  @IsUUID() operationId!: string;
  @IsUUID() supplierId!: string;
  @IsOptional() @IsUUID() purchaseId?: string;
  @IsIn(documentTypes) documentType!: string;
  @IsString() @MaxLength(5) pointOfSale!: string;
  @IsString() @MaxLength(60) documentNumber!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) issuedOn!: string;
  @IsString() @Matches(/^\d{1,14}$/) amountMinor!: string;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(36)
  @ValidateNested({ each: true })
  @Type(() => DueDto)
  dues!: DueDto[];
}

class ReceiptDueDto {
  @IsString() @Matches(/^\d{1,14}$/) amountMinor!: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) dueOn!: string;
}
/** La deuda que se registra al recibir mercadería, en Compras o en Inventario. */
export class ReceiptDebtDto {
  @IsString() @Matches(/^\d{1,14}$/) amountMinor!: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) dueOn!: string | null;
  /** Un vencimiento por plazo de los productos (SISTEMA-204). */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(36)
  @ValidateNested({ each: true })
  @Type(() => ReceiptDueDto)
  dues?: ReceiptDueDto[];
}
/**
 * Ingreso cargado desde Inventario (SISTEMA-211): no hay compra que lo
 * identifique, así que la clave viene en la deuda.
 */
export class DeudaDelIngresoDto extends ReceiptDebtDto {
  @IsUUID() operationId!: string;
}
