import { BadRequestException } from "@nestjs/common";

export type FiscalEnvironment = "HOMOLOGATION" | "PRODUCTION";
export function assertFiscalEnvironment(
  value: string,
): asserts value is FiscalEnvironment {
  if (value !== "HOMOLOGATION" && value !== "PRODUCTION")
    throw new BadRequestException("Ambiente fiscal inválido.");
}
/**
 * En qué ARCA se da de alta la facturación en este servidor: en la de prueba
 * (la PC y preproducción) o en la real.
 */
export const ambienteDelAlta = (): FiscalEnvironment =>
  process.env.FISCAL_LOCAL_TESTING === "true" ? "HOMOLOGATION" : "PRODUCTION";
export const fiscalCredentialContext = (
  org: string,
  environment: FiscalEnvironment,
) => `fiscal-credential:v1:${environment}:${org}`;
