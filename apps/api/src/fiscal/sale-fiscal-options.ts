import { BadRequestException, ConflictException } from "@nestjs/common";
import { Type } from "class-transformer";
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  Matches,
  ValidateNested,
  IsDefined,
} from "class-validator";
import type { FacturaDelPedido, SaleFiscalOptions } from "@gestion/contracts";
import { TIPOS_DE_FACTURA, nombreDelTipo } from "@gestion/fiscal";
import { fiscalRecipient } from "./fiscal-recipient";

export class SaleFiscalOptionsDto implements SaleFiscalOptions {
  @IsIn(["FINAL_CONSUMER", "CUSTOMER"])
  recipient!: SaleFiscalOptions["recipient"];
  @IsOptional() @IsIn(TIPOS_DE_FACTURA) voucherType?: number;
  @IsOptional() @IsString() @MaxLength(160) consumerName?: string;
  @IsOptional()
  @IsString()
  @Matches(/^(?:\d{7,8}|\d{11})?$/)
  consumerDocument?: string;
}

/** La factura que se elige al entregar un pedido del catálogo o de preventa. */
export class FacturaDelPedidoDto implements FacturaDelPedido {
  @IsIn(["HOMOLOGATION", "PRODUCTION"])
  environment!: FacturaDelPedido["environment"];
  @IsDefined()
  @ValidateNested()
  @Type(() => SaleFiscalOptionsDto)
  options!: SaleFiscalOptionsDto;
}

/** Código con el que la API avisa que corresponde otra letra. */
export const CAMBIO_LA_LETRA = "CAMBIO_LA_LETRA";

/**
 * La letra la decide el sistema. Si en la pantalla figuraba otra (cambió la
 * condición del cliente o de la empresa), se avisa antes de emitir.
 */
export function exigirLaLetraVista(vista: number | undefined, tipo: number) {
  if (vista === undefined || vista === tipo) return;
  throw new ConflictException({
    error: CAMBIO_LA_LETRA,
    message: `Ahora corresponde ${nombreDelTipo(tipo)}, no ${nombreDelTipo(vista)}. Revisá los datos del cliente y volvé a confirmar.`,
    details: { voucherType: tipo },
  });
}

export function saleFiscalRecipient(
  customer: Parameters<typeof fiscalRecipient>[0],
  options?: SaleFiscalOptions,
) {
  // Older clients keep their historical customer selection semantics.
  if (!options) return fiscalRecipient(customer);
  if (options.recipient === "CUSTOMER") {
    if (!customer)
      throw new BadRequestException(
        "Seleccioná un cliente para usar sus datos fiscales.",
      );
    if (options.consumerName || options.consumerDocument)
      throw new BadRequestException(
        "No combines datos de consumidor final con los del cliente.",
      );
    return fiscalRecipient(customer);
  }
  if (options.recipient !== "FINAL_CONSUMER")
    throw new BadRequestException("Elegí un receptor fiscal válido.");
  const name = options.consumerName?.trim() || "Consumidor final";
  const document = options.consumerDocument || "";
  if (name.length > 160 || !/^(?:\d{7,8}|\d{11})?$/.test(document))
    throw new BadRequestException(
      "Revisá el nombre y el DNI o CUIT del consumidor final.",
    );
  return fiscalRecipient({
    name,
    billingName: null,
    billingVatCondition: "Consumidor final",
    billingTaxId: null,
    document,
    billingAddress: null,
    billingCity: null,
    billingProvince: null,
  });
}
