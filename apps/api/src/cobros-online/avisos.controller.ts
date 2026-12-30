import {
  Controller,
  HttpCode,
  Logger,
  Post,
  Req,
  UnauthorizedException,
} from "@nestjs/common";

import { CobrosOnlineService } from "./cobros-online.service";
import { entornoDeCobros } from "./entorno";
import { ModoCliente } from "./modo-cliente";
import {
  avisoFirmadoPorModo,
  claveDelAviso,
  type ClaveDeModo,
} from "./modo-reglas";

/** Una clave que no conocemos se busca como mucho cada 10 minutos. */
const ESPERA_DE_CLAVES_MS = 10 * 60_000;
/** Los que cambian algo; los intermedios (creado, escaneado) no se consultan. */
const TERMINADOS = ["ACCEPTED", "REJECTED", "REFUNDED", "PARTIAL_REFUND"];

/**
 * Avisos de MODO (SISTEMA-225). Es público: lo que vale es la firma, y aun
 * firmado sólo dice qué pago mirar; el estado se le pregunta a MODO con la
 * cuenta de la empresa. Cuelga de /catalogo/ porque es lo que la tienda reenvía
 * a la API (ver direccionDeAvisos).
 */
@Controller("catalogo/avisos")
export class CobrosAvisosController {
  private readonly logger = new Logger("CobrosAvisos");
  private claves: ClaveDeModo[] = [];
  private buscadasAt = 0;

  constructor(
    private readonly cobros: CobrosOnlineService,
    private readonly modo: ModoCliente,
  ) {}

  /** MODO pide bajar sus claves una sola vez y no en cada aviso. */
  private async clavesPara(kid: string): Promise<ClaveDeModo[]> {
    const conocida = this.claves.some((c) => !kid || c.kid === kid);
    if (!conocida && Date.now() - this.buscadasAt > ESPERA_DE_CLAVES_MS) {
      this.buscadasAt = Date.now();
      try {
        this.claves = await this.modo.claves(entornoDeCobros());
      } catch {
        // Sin las claves no se puede creer el aviso; el pago lo encuentra igual
        // la vuelta del cliente o la revisión de cada minuto.
        this.buscadasAt += 30_000 - ESPERA_DE_CLAVES_MS;
        this.logger.warn("No se pudieron bajar las claves públicas de MODO.");
      }
    }
    return this.claves;
  }

  @Post("modo")
  @HttpCode(200)
  async modoAvisa(@Req() request: { body?: unknown }) {
    const kid = claveDelAviso(request.body);
    const aviso =
      kid === null
        ? null
        : avisoFirmadoPorModo(request.body, await this.clavesPara(kid));
    if (!aviso) throw new UnauthorizedException("Aviso sin firma válida.");
    // Se contesta enseguida: si la consulta falla, la hacen la pantalla o el worker.
    if (aviso.status && TERMINADOS.includes(aviso.status))
      void this.cobros
        .avisar({ externalOrderId: aviso.id })
        .catch((causa: unknown) => {
          this.logger.warn(
            `No se pudo consultar el pago avisado: ${causa instanceof Error ? causa.message : "error"}.`,
          );
        });
    return { recibido: true };
  }
}
