import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";

import { MercadoPagoCobrosService } from "./cobros.service";
import { MercadoPagoConexionService } from "./conexion.service";
import { MercadoPagoDevolucionesService } from "./devoluciones.service";

const CADA_MS = 60_000;
const PRIMERA_VUELTA_MS = 25_000;
const RENOVAR_CADA_VUELTAS = 60;

/**
 * Lo que Mercado Pago deja pendiente (SISTEMA-136): cobros que ninguna pantalla
 * mira, devoluciones a reintentar y permisos por vencer. Corre sólo en el worker
 * (MERCADO_PAGO_WORKER=off la apaga) y cada paso es seguro con dos procesos.
 */
@Injectable()
export class MercadoPagoTareasService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("MercadoPagoTareas");
  private timer: NodeJS.Timeout | undefined;
  private apagada = false;
  private vueltas = 0;

  constructor(
    private readonly cobros: MercadoPagoCobrosService,
    private readonly devoluciones: MercadoPagoDevolucionesService,
    private readonly conexion: MercadoPagoConexionService,
  ) {}

  onModuleInit() {
    if (process.env.MERCADO_PAGO_WORKER === "off") return;
    this.timer = setTimeout(() => void this.vuelta(), PRIMERA_VUELTA_MS);
  }

  onModuleDestroy() {
    this.apagada = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private async vuelta() {
    const pasos: [string, () => Promise<number>][] = [
      ["conciliar cobros", () => this.cobros.conciliar()],
      ["procesar devoluciones", () => this.devoluciones.procesarPendientes()],
    ];
    if (this.vueltas++ % RENOVAR_CADA_VUELTAS === 0)
      pasos.push([
        "renovar permisos",
        () => this.conexion.renovarVencimientos(),
      ]);
    for (const [nombre, paso] of pasos)
      try {
        await paso();
      } catch (causa) {
        this.logger.error(
          `No se pudo ${nombre}.`,
          causa instanceof Error ? causa.stack : undefined,
        );
      }
    if (!this.apagada)
      this.timer = setTimeout(() => void this.vuelta(), CADA_MS);
  }
}
