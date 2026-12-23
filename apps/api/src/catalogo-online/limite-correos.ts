import { HttpException, HttpStatus, Injectable } from "@nestjs/common";

/** Correos que puede pedir un mismo correo en la ventana. */
export const CORREOS_POR_DIRECCION = 3;
/** Correos que puede mandar una farmacia en la ventana (todos sus clientes). */
export const CORREOS_POR_FARMACIA = 60;
export const VENTANA_CORREOS_MS = 15 * 60_000;
/** Tope de claves en memoria, como el límite de ingreso. */
const CLAVES_MAXIMAS = 10_000;

type Registro = { cantidad: number; desde: number };

/**
 * Tope de correos del registro y de "Olvidé mi contraseña" (SISTEMA-172), para
 * que no se use la página como máquina de mandar correos a terceros. Cuenta
 * cada pedido (no sólo los fallidos, como `LimiteDeLogin`), por dirección y por
 * farmacia: detrás del proxy todos los clientes llegan con la misma IP. Vive en
 * memoria de cada copia de la API, sin tablas.
 */
@Injectable()
export class LimiteDeCorreos {
  private readonly registros = new Map<string, Registro>();

  /** Lanza 429 si alguna clave llegó a su tope; si no, las cuenta. */
  contar(
    claves: { clave: string; tope: number }[],
    ahora = Date.now(),
    aviso = (minutos: number) =>
      `Ya te mandamos varios correos. Revisá tu casilla (y la carpeta de spam) o esperá ${minutos} min.`,
  ): void {
    for (const { clave, tope } of claves) {
      const registro = this.vigente(clave, ahora);
      if (registro && registro.cantidad >= tope) {
        const minutos = Math.ceil(
          (registro.desde + VENTANA_CORREOS_MS - ahora) / 60_000,
        );
        throw new HttpException(aviso(minutos), HttpStatus.TOO_MANY_REQUESTS);
      }
    }
    for (const { clave } of claves) {
      const registro = this.vigente(clave, ahora);
      if (registro) registro.cantidad += 1;
      else {
        if (this.registros.size >= CLAVES_MAXIMAS) this.limpiar(ahora);
        this.registros.set(clave, { cantidad: 1, desde: ahora });
      }
    }
  }

  private vigente(clave: string, ahora: number): Registro | null {
    const registro = this.registros.get(clave);
    if (!registro) return null;
    if (registro.desde + VENTANA_CORREOS_MS <= ahora) {
      this.registros.delete(clave);
      return null;
    }
    return registro;
  }

  private limpiar(ahora: number): void {
    for (const [clave, registro] of this.registros)
      if (registro.desde + VENTANA_CORREOS_MS <= ahora)
        this.registros.delete(clave);
    for (const clave of this.registros.keys()) {
      if (this.registros.size < CLAVES_MAXIMAS) break;
      this.registros.delete(clave);
    }
  }
}

/** Claves del tope para un correo de una farmacia. */
export function clavesDeCorreo(
  tipo: "registro" | "recuperar",
  organizationId: string,
  email: string,
) {
  return [
    {
      clave: `${tipo}:${organizationId}:${email}`,
      tope: CORREOS_POR_DIRECCION,
    },
    { clave: `farmacia:${organizationId}`, tope: CORREOS_POR_FARMACIA },
  ];
}
