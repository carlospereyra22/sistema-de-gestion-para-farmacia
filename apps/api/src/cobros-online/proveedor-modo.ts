import { Injectable } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";
import { aProveedorError, CobrosConexionesService } from "./conexiones.service";
import { direccionDeAvisos } from "./entorno";
import { ModoCliente, type AccesoModo } from "./modo-cliente";
import { estadoDeModo } from "./modo-estado";
import {
  datosDePagoModo,
  devolucionesEnModo,
  estadoDelPagoModo,
  motivoDeRechazoModo,
  pagoDeModoCoincide,
  type PagoModo,
} from "./modo-reglas";
import {
  ProveedorError,
  type EstadoDelProveedor,
  type IntentoParaProveedor,
  type ProveedorDeCobros,
  type Respuesta,
  type ResultadoDevolucion,
} from "./proveedor";

/** Lo que tarda MODO en informar un pago hecho sobre la hora de vencimiento. */
const MARGEN_MS = 2 * 60_000;
/** Lo que dura un pago si MODO no lo dice. */
const DURACION_MS = 10 * 60_000;

/**
 * MODO y apps bancarias como proveedor de cobros de la tienda (SISTEMA-225),
 * con la cuenta de cada empresa. El cliente paga en la página de MODO y vuelve
 * al pedido. Cada pago es de un solo uso y vence a los 10 minutos: si no se
 * aprueba, se abre otro. El estado siempre se le pregunta a MODO.
 */
@Injectable()
export class ProveedorModo implements ProveedorDeCobros {
  readonly nombre = "MODO" as const;

  constructor(
    private readonly prisma: PrismaService,
    private readonly conexiones: CobrosConexionesService,
    private readonly cliente: ModoCliente,
  ) {}

  async estado(organizationId: string): Promise<EstadoDelProveedor> {
    const estado = await estadoDeModo(this.prisma, organizationId);
    return {
      proveedor: this.nombre,
      conectada: estado.anda,
      verificada: estado.anda,
      // Con todo en regla, incluido el permiso de la plataforma.
      habilitada: estado.motivo === null,
      cuenta: estado.cuenta,
      motivo: estado.motivo,
      capacidades: {
        tarjeta: false,
        paginaPropia: true,
        validacionDelBanco: false,
        consultaDeCuotas: false,
        devolucionParcial: true,
      },
    };
  }

  /** Con la cuenta del intento; si la conexión es de otra cuenta, no se hace nada. */
  private async conLaCuenta<T>(
    intento: Pick<IntentoParaProveedor, "organizationId" | "providerAccount">,
    hacer: (acceso: AccesoModo, procesador: string) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.conexiones.conModo(
        intento.organizationId,
        (acceso, { cuenta, procesador }) => {
          if (cuenta !== intento.providerAccount)
            throw new ProveedorError(
              "El cobro se hizo con otra cuenta de MODO. Resolvelo desde esa cuenta.",
              false,
            );
          return hacer(acceso, procesador);
        },
      );
    } catch (causa) {
      throw aProveedorError(causa, "MODO");
    }
  }

  async iniciarEnPagina(
    intento: IntentoParaProveedor,
    datos: { titulo: string; vuelta: string },
  ): Promise<Respuesta> {
    return this.conLaCuenta(intento, async (acceso, procesador) => {
      const pago = await this.cliente.crearPago(acceso, {
        id: intento.id,
        amountMinor: intento.amountMinor,
        descripcion: datos.titulo,
        procesador,
        avisos: direccionDeAvisos("modo"),
      });
      if (typeof pago.id !== "string" || !pago.id || pago.id.length > 64)
        throw new ProveedorError("MODO no devolvió el pago.", true);
      const vence = Date.parse(pago.expiration_date ?? "");
      return {
        estado: "PENDIENTE",
        externalOrderId: pago.id,
        checkoutUrl: this.cliente.paginaDePago(
          acceso.entorno,
          pago.id,
          datos.vuelta,
        ),
        venceAt: new Date(
          (Number.isNaN(vence) ? Date.now() + DURACION_MS : vence) + MARGEN_MS,
        ),
        coincide: false,
      };
    });
  }

  async consultar(intento: IntentoParaProveedor): Promise<Respuesta | null> {
    const id = intento.externalOrderId;
    // Sin su id nadie recibió la página de pago: no hay nada que mirar.
    if (!id) return null;
    const pago = await this.conLaCuenta(intento, (acceso) =>
      this.cliente.pago(acceso, id),
    );
    return pago ? this.respuesta(intento, pago) : null;
  }

  private respuesta(intento: IntentoParaProveedor, pago: PagoModo): Respuesta {
    const estado = estadoDelPagoModo(pago.status);
    return {
      ...(estado === "PENDIENTE" ? {} : datosDePagoModo(pago)),
      estado,
      detalle:
        estado === "RECHAZADO"
          ? motivoDeRechazoModo(
              pago.transaction_data?.operation_error?.original_error,
            )
          : undefined,
      coincide: pagoDeModoCoincide(pago, intento),
    };
  }

  async devolver(
    intento: IntentoParaProveedor,
    devolucion: Parameters<ProveedorDeCobros["devolver"]>[1],
  ): Promise<ResultadoDevolucion> {
    const id = intento.externalOrderId;
    if (!id)
      return {
        estado: "RECHAZADA",
        detalle: "El cobro no tiene un pago para devolver.",
      };
    try {
      return await this.conLaCuenta(
        intento,
        async (acceso): Promise<ResultadoDevolucion> => {
          // Un intento anterior pudo haberse hecho sin que llegara la respuesta.
          if (devolucion.intentos > 0) {
            const pago = await this.cliente.pago(acceso, id);
            const anotadas = devolucion.hechas.filter(
              (importe) => importe === devolucion.amountMinor,
            ).length;
            if (
              pago?.status === "REFUNDED" ||
              (pago &&
                devolucionesEnModo(pago, devolucion.amountMinor) > anotadas)
            )
              return { estado: "HECHA", detalle: null };
          }
          // Todo de una vez va sin importe: es lo único que aceptan los pagos
          // con cuenta por Payway.
          const todo =
            !devolucion.hechas.length &&
            devolucion.amountMinor === intento.amountMinor;
          await this.cliente.devolver(
            acceso,
            id,
            todo ? undefined : devolucion.amountMinor,
          );
          return { estado: "HECHA", detalle: null };
        },
      );
    } catch (causa) {
      const error = aProveedorError(causa, "MODO");
      return {
        estado: error.incierto ? "PENDIENTE" : "RECHAZADA",
        detalle: error.message.slice(0, 300),
      };
    }
  }
}
