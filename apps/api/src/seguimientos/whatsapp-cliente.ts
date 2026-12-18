import { Injectable } from "@nestjs/common";

const API = "https://graph.facebook.com/v21.0";
const ESPERA_MS = 10_000;
const RESPUESTA_MAXIMA = 200_000;

/**
 * Falla de WhatsApp. `incierto`: no sabemos si el mensaje salió, así que no
 * se repite (mejor un aviso de menos que dos iguales). `reintentable`: Meta
 * contestó que probemos más tarde (límite de envíos o caída).
 */
export class WhatsappError extends Error {
  constructor(
    mensaje: string,
    readonly incierto: boolean,
    readonly reintentable: boolean,
  ) {
    super(mensaje);
  }
}

export type EnvioDePlantilla = {
  token: string;
  phoneNumberId: string;
  para: string;
  plantilla: string;
  idioma: string;
  texto: string;
};

/**
 * Única llamada a WhatsApp Business (Cloud API de Meta, SISTEMA-163): manda
 * una plantilla aprobada con una variable, el mensaje del seguimiento. Fuera
 * de la ventana de 24 horas Meta sólo acepta plantillas. Los tests lo
 * reemplazan por uno simulado.
 */
@Injectable()
export class WhatsappCliente {
  async enviarPlantilla(envio: EnvioDePlantilla): Promise<string> {
    let respuesta: Response;
    let texto: string;
    try {
      respuesta = await fetch(
        `${API}/${encodeURIComponent(envio.phoneNumberId)}/messages`,
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(ESPERA_MS),
          headers: {
            Authorization: `Bearer ${envio.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: envio.para,
            type: "template",
            template: {
              name: envio.plantilla,
              language: { code: envio.idioma },
              components: [
                {
                  type: "body",
                  parameters: [{ type: "text", text: envio.texto }],
                },
              ],
            },
          }),
        },
      );
      texto = await respuesta.text();
    } catch {
      throw new WhatsappError("WhatsApp no respondió.", true, false);
    }
    let datos: {
      messages?: { id?: string }[];
      error?: { message?: string; code?: number };
    } = {};
    try {
      if (texto.length <= RESPUESTA_MAXIMA) datos = JSON.parse(texto);
    } catch {
      // Sin JSON: se decide por el código.
    }
    if (respuesta.ok) {
      const id = datos.messages?.[0]?.id;
      if (!id)
        throw new WhatsappError("WhatsApp no confirmó el envío.", true, false);
      return id.slice(0, 128);
    }
    const detalle = (datos.error?.message ?? `Error ${respuesta.status}`).slice(
      0,
      250,
    );
    throw new WhatsappError(
      detalle,
      false,
      respuesta.status === 429 || respuesta.status >= 500,
    );
  }
}
