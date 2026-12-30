import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";

import { CobrosOnlineService } from "./cobros-online.service";

const CADA_MS = 60_000;
const PRIMERA_VUELTA_MS = 30_000;

/**
 * Lo que dejan pendiente los cobros online del catálogo (SISTEMA-179): pagos
 * que ninguna pantalla está mirando, pedidos que no se pagaron a tiempo y
 * devoluciones a reintentar. Corre sólo en el worker, con la misma llave que
 * Mercado Pago (MERCADO_PAGO_WORKER=off la apaga en las copias de la API), y
 * cada paso es seguro con dos procesos.
 */
@Injectable()
export class CobrosOnlineTareasService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger("CobrosOnlineTareas");
  private timer: NodeJS.Timeout | undefined;
  private apagada = false;

  constructor(private readonly cobros: CobrosOnlineService) {}

  onModuleInit() {
    if (process.env.MERCADO_PAGO_WORKER === "off") return;
    this.timer = setTimeout(() => void this.vuelta(), PRIMERA_VUELTA_MS);
  }

  onModuleDestroy() {
    this.apagada = true;
    if (this.timer) clearTimeout(this.timer);
  }

  async vuelta() {
    const pasos: [string, () => Promise<number>][] = [
      ["conciliar cobros online", () => this.cobros.conciliar()],
      ["repasar pagos vencidos", () => this.cobros.repasarVencidos()],
      ["vencer pedidos sin pagar", () => this.cobros.vencerPedidos()],
      [
        "procesar devoluciones online",
        () => this.cobros.procesarDevolucionesPendientes(),
      ],
    ];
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
