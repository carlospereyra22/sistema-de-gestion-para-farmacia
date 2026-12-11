/**
 * Borradores de compra (SISTEMA-137): una compra a medio armar que el usuario
 * guarda para seguir después. No son registros comerciales: vencen solos.
 */

/** Días que dura un borrador desde la última vez que se modificó. */
export const DIAS_BORRADOR = 7;
/** Borradores que puede tener a la vez un usuario en una sucursal. */
export const MAXIMO_BORRADORES = 30;

const DIA_MS = 24 * 60 * 60 * 1000;

/** Hasta cuándo dura un borrador guardado en `ahora`. */
export function venceElBorrador(ahora: Date): Date {
  return new Date(ahora.getTime() + DIAS_BORRADOR * DIA_MS);
}

/** ¿El borrador ya venció en `ahora`? */
export function borradorVencido(
  borrador: { expiresAt: Date },
  ahora: Date,
): boolean {
  return borrador.expiresAt.getTime() <= ahora.getTime();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El proveedor del borrador para la columna: sólo si es un id válido. */
export function proveedorDelBorrador(supplierId: string): string | null {
  return UUID.test(supplierId) ? supplierId.toLowerCase() : null;
}
