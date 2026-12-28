import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  IaLimitada,
  cadenaDeModelos,
  configuracionIa,
  enCadena,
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
 * Lo más que se espera en total, probando modelos de respaldo. En test y en
 * producción Netlify corta cada pedido a los 26 s (docs/NETLIFY.md); con 28, una
 * lectura lenta que en la PC salía bien allá se perdía (SISTEMA-216).
 */
export const PLAZO_TOTAL_MS = 24_000;
/**
 * Si un modelo no leyó la foto en este tiempo, se le pide también al próximo
 * (SISTEMA-157). Más que el relevo del chat: una factura con muchos renglones
 * tarda unos segundos aunque el modelo ande bien.
 */
export const RELEVO_FOTO_MS = 3_000;
/** Con menos plazo que esto no se empieza otra vuelta por los modelos. */
const MINIMO_PARA_REINTENTAR_MS = 5_000;
/** Entre una vuelta y otra, para que los modelos saturados se liberen. */
const ESPERA_ENTRE_VUELTAS_MS = 2_000;

const esperar = (ms: number) =>
  new Promise<void>((listo) => setTimeout(listo, ms));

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
  /** Para las pruebas: cuánto se espera antes de pedirle al próximo modelo. */
  relevoMs = RELEVO_FOTO_MS;
  /** Para las pruebas: la pausa entre una vuelta por los modelos y otra. */
  esperaEntreVueltasMs = ESPERA_ENTRE_VUELTAS_MS;
  /** Para las pruebas: lo más que se espera en total. */
  plazoMs = PLAZO_TOTAL_MS;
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
    const hasta = Date.now() + this.plazoMs;
    const cuantos = cadenaDeModelos(configuracion, "redactar").length;
    // Si algún modelo contestó sin renglones, el problema es la foto; si no
    // contestó ninguno, el servicio.
    let contesto = false;
    // Los modelos que contestaron sin renglones: con uno puede ser ese modelo
    // (GLM a veces no lee una foto buena); con dos ya es la foto.
    const sinRenglones = new Set<string>();
    let vueltas = 0;
    // SISTEMA-157: antes se probaba un modelo por vez y cada uno podía tardar
    // 25 s (Gemini saturado tarda 7 a 9 s en contestar 503). Ahora, si uno
    // tarda, se le pide también al próximo, sin cortar al primero, y vale la
    // primera lectura con renglones. Un modelo caído se saltea un minuto;
    // uno saturado (503), 10 s.
    let renglones: ReturnType<typeof renglonesDeFoto> = null;
    // Si ninguno contestó (todos saturados o caídos), se vuelve a probar
    // mientras quede plazo: la saturación de Gemini dura segundos. Si alguno
    // contestaron dos sin renglones, el problema es la foto y no se insiste.
    while (
      !renglones &&
      sinRenglones.size < Math.min(2, cuantos) &&
      hasta - Date.now() > MINIMO_PARA_REINTENTAR_MS
    ) {
      if (vueltas++ > 0) await esperar(this.esperaEntreVueltasMs);
      try {
        renglones = await enCadena(
          { ...configuracion, hasta },
          "redactar",
          async (servicio, modelo) => {
            const respuesta = await pedirJson(
              servicio,
              modelo,
              mensajes,
              8000,
              0,
              this.llamar,
              (motivo) => this.log.warn(`${modelo}: ${motivo}`),
              true,
              // Leer una factura entera tarda más que el tope de la cadena.
              Math.min(hasta - Date.now(), TIEMPO_POR_MODELO_MS),
            );
            if (respuesta !== null) contesto = true;
            const leidos = renglonesDeFoto(respuesta);
            if (!leidos && respuesta !== null) sinRenglones.add(modelo);
            if (!leidos)
              this.log.warn(`${modelo}: la respuesta no trae renglones`);
            return leidos;
          },
          this.relevoMs,
        );
      } catch (error) {
        // Todos topeados: para la farmacia es lo mismo que no contestar.
        if (!(error instanceof IaLimitada)) throw error;
      }
    }
    if (renglones) return { renglones };
    throw new ServiceUnavailableException(
      contesto
        ? "No se pudo leer la foto. Probá con una foto más nítida y derecha, o importá el PDF de la factura."
        : "El servicio que lee las fotos no responde ahora. Probá de nuevo en unos minutos o importá el PDF de la factura.",
    );
  }
}
