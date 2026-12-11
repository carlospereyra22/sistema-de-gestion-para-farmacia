import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  IaLimitada,
  ServicioCaido,
  cadenaDeModelos,
  configuracionIa,
  pedirJson,
} from "../ia/ia-cadena";
import {
  INSTRUCCIONES_FOTO,
  PESO_MAXIMO_FOTO,
  TIPOS_DE_FOTO,
  renglonesDeFoto,
  type TipoDeFoto,
} from "./foto-factura";
import { PurchasesService } from "./purchases.service";

/** Lo que se le espera a cada modelo: leer una factura entera tarda. */
const TIEMPO_POR_MODELO_MS = 25_000;
/**
 * Lo más que se espera en total, probando modelos de respaldo: la web corta
 * cada pedido a los 30 s (TIEMPO_MAXIMO_MS de api-fetch).
 */
const PLAZO_TOTAL_MS = 28_000;

/**
 * Lee la foto de una factura de compra con una IA que ve imágenes (SISTEMA-137).
 * Usa los servicios `VISION_IA_*` (y `VISION_IA_2_*`... de respaldo), aparte
 * de los del chat: los modelos de texto no leen imágenes.
 */
@Injectable()
export class FotoFacturaService {
  private readonly log = new Logger("FotoFactura");
  /** Para las pruebas: reemplaza la llamada al servicio de IA. */
  llamar: typeof fetch = (url, init) => fetch(url, init);
  constructor(private readonly purchases: PurchasesService) {}

  async leer(
    actorId: string,
    organizationId: string,
    branchId: string,
    tipo: string,
    bytes: Buffer,
  ) {
    await this.purchases.puedeComprar(actorId, organizationId, branchId);
    if (!TIPOS_DE_FOTO.includes(tipo as TipoDeFoto))
      throw new BadRequestException("Elegí una foto JPG, PNG o WebP.");
    if (!bytes.length) throw new BadRequestException("La foto está vacía.");
    if (bytes.length > PESO_MAXIMO_FOTO)
      throw new BadRequestException("La foto pesa más de 8 MB.");
    const configuracion = configuracionIa(process.env, "VISION_IA_");
    if (!configuracion)
      throw new ServiceUnavailableException(
        "La lectura de fotos de facturas no está configurada en el servidor. Importá el Excel o el PDF de la factura.",
      );
    const mensajes = [
      { role: "system" as const, content: INSTRUCCIONES_FOTO },
      {
        role: "user" as const,
        content: [
          { type: "text" as const, text: "Factura de compra:" },
          {
            type: "image_url" as const,
            image_url: {
              url: `data:${tipo};base64,${bytes.toString("base64")}`,
            },
          },
        ],
      },
    ];
    const hasta = Date.now() + PLAZO_TOTAL_MS;
    // Si algún modelo contestó sin renglones, el problema es la foto; si no
    // contestó ninguno, el servicio.
    let contesto = false;
    for (const { servicio, modelo } of cadenaDeModelos(
      configuracion,
      "redactar",
    )) {
      const queda = hasta - Date.now();
      if (queda < 5_000) break;
      try {
        const respuesta = await pedirJson(
          servicio,
          modelo,
          mensajes,
          8000,
          0,
          this.llamar,
          (motivo) => this.log.warn(`${modelo}: ${motivo}`),
          true,
          Math.min(queda, TIEMPO_POR_MODELO_MS),
        );
        if (respuesta !== null) contesto = true;
        const renglones = renglonesDeFoto(respuesta);
        if (renglones) return { renglones };
        this.log.warn(`${modelo}: la respuesta no trae renglones`);
      } catch (error) {
        if (error instanceof IaLimitada || error instanceof ServicioCaido)
          continue;
        throw error;
      }
    }
    throw new ServiceUnavailableException(
      contesto
        ? "No se pudo leer la foto. Probá con una foto más nítida y derecha, o importá el PDF de la factura."
        : "El servicio que lee las fotos no responde ahora. Probá de nuevo en unos minutos o importá el PDF de la factura.",
    );
  }
}
