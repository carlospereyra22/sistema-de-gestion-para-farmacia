import { CODIGOS_ROL_CONTADOR } from "./contador-reglas";

/**
 * El contador es un acceso externo, no un usuario de la farmacia (SISTEMA-152):
 * no ocupa lugar en el cupo del plan ni cuenta entre los usuarios.
 */
export const sinContador = {
  roles: { none: { role: { code: { in: CODIGOS_ROL_CONTADOR } } } },
} as const;
