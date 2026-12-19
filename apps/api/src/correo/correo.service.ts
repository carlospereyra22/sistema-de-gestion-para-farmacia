import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createTransport, type Transporter } from "nodemailer";

import {
  configuracionCorreo,
  remitente,
  type ConfiguracionCorreo,
} from "./configuracion-correo";
import type { Correo } from "./plantillas-correo";

export type MensajeDeCorreo = Correo & {
  para: string;
  /** Nombre que ve quien lo recibe (el de la farmacia). */
  nombreRemitente: string;
};

/**
 * Manda los correos de la plataforma (SISTEMA-172) por el SMTP de `SMTP_*`.
 * Sin SMTP en la PC, el correo se escribe en el log (con el link) para poder
 * probar el registro; en producción sin SMTP no se ofrece lo que lo necesita.
 */
@Injectable()
export class CorreoService {
  private readonly logger = new Logger(CorreoService.name);
  private transporte?: { clave: string; valor: Transporter };
  /** De dónde salen las variables; los tests lo reemplazan. */
  entorno: () => NodeJS.ProcessEnv = () => process.env;

  /** Hay un SMTP configurado. */
  configurado(): boolean {
    return configuracionCorreo(this.entorno()) !== null;
  }

  /** Se pueden mandar correos: hay SMTP, o es la PC y van al log. */
  disponible(): boolean {
    return this.configurado() || this.entorno().NODE_ENV !== "production";
  }

  /**
   * Lo manda sin esperar: la respuesta tarda lo mismo haya o no correo que
   * mandar (no se averigua quién tiene usuario) y una falla del SMTP queda en
   * el log del servidor.
   */
  enviarSinEsperar(mensaje: MensajeDeCorreo): void {
    void this.enviar(mensaje).catch((error: unknown) =>
      this.logger.error(
        `No se pudo mandar el correo "${mensaje.asunto}": ${error instanceof Error ? error.message : String(error)}`,
      ),
    );
  }

  async enviar(mensaje: MensajeDeCorreo): Promise<void> {
    const configuracion = configuracionCorreo(this.entorno());
    if (!configuracion) {
      if (this.entorno().NODE_ENV === "production")
        throw new ServiceUnavailableException(
          "El envío de correos no está configurado.",
        );
      this.logger.log(
        `Correo sin SMTP (sólo en la PC) para ${mensaje.para}: ${mensaje.asunto}\n${mensaje.texto}`,
      );
      return;
    }
    await this.transporteDe(configuracion).sendMail({
      from: remitente(mensaje.nombreRemitente, configuracion.from),
      to: mensaje.para,
      subject: mensaje.asunto,
      text: mensaje.texto,
      html: mensaje.html,
      // Que Gmail no lo tome por inglés y ofrezca traducirlo.
      headers: { "Content-Language": "es-AR" },
    });
  }

  /** Un transporte por configuración: si cambian las variables, se arma otro. */
  private transporteDe(configuracion: ConfiguracionCorreo): Transporter {
    const clave = JSON.stringify(configuracion);
    if (this.transporte?.clave !== clave)
      this.transporte = {
        clave,
        valor: createTransport({
          host: configuracion.host,
          port: configuracion.port,
          secure: configuracion.secure,
          auth: configuracion.user
            ? { user: configuracion.user, pass: configuracion.password ?? "" }
            : undefined,
          // Que un SMTP colgado no deje esperando para siempre.
          connectionTimeout: 15_000,
          greetingTimeout: 15_000,
          socketTimeout: 30_000,
        }),
      };
    return this.transporte.valor;
  }
}
