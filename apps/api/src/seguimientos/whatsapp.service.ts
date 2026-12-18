import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";

import { CredentialVault } from "../fiscal/credential-vault";
import { PrismaService } from "../prisma/prisma.service";
import { alcanceDe, exigir, nombreDeLaFarmacia } from "./acceso";
import {
  armarMensaje,
  MENSAJE_POR_DEFECTO,
  numeroDeWhatsapp,
  textoParaPlantilla,
} from "./reglas";
import type { ConfiguracionWhatsappDto } from "./seguimientos.dto";
import { WhatsappCliente, WhatsappError } from "./whatsapp-cliente";

const contexto = (org: string) => `whatsapp:v1:token:${org}`;

/** Error de WhatsApp en palabras de la farmacia. */
export function errorDeWhatsapp(causa: unknown): Error {
  if (!(causa instanceof WhatsappError))
    return causa instanceof Error ? causa : new Error("Error desconocido");
  if (causa.incierto)
    return new ServiceUnavailableException(
      "WhatsApp no respondió a tiempo. Puede que el mensaje haya salido: revisalo antes de mandarlo de nuevo.",
    );
  return new BadGatewayException(
    `WhatsApp no aceptó el mensaje: ${causa.message}`,
  );
}

/**
 * WhatsApp de cada farmacia para los seguimientos (SISTEMA-163): el mensaje
 * general, cuántos días antes avisar y, para el envío automático, la cuenta
 * de WhatsApp Business. El token se guarda cifrado y nunca vuelve a la web.
 */
@Injectable()
export class WhatsappService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: CredentialVault,
    private readonly cliente: WhatsappCliente,
  ) {}

  /** La configuración, o la de siempre si la farmacia no guardó nada. */
  async configuracion(organizationId: string) {
    const fila = await this.prisma.whatsappConfig.findUnique({
      where: { organizationId },
    });
    return {
      mensaje: fila?.defaultMessage ?? MENSAJE_POR_DEFECTO,
      diasAntes: fila?.daysBefore ?? 1,
      automatico: fila?.autoEnabled ?? false,
      hora: fila?.sendHour ?? 10,
      phoneNumberId: fila?.phoneNumberId ?? null,
      tokenCargado: Boolean(fila?.encryptedToken),
      plantilla: fila?.templateName ?? null,
      idioma: fila?.templateLanguage ?? "es_AR",
      cuentaCompleta: Boolean(
        fila?.phoneNumberId && fila.encryptedToken && fila.templateName,
      ),
      ultimoError: fila?.lastError ?? null,
      ultimoErrorAt: fila?.lastErrorAt?.toISOString() ?? null,
    };
  }

  async ver(actorId: string, organizationId: string) {
    const alcance = await alcanceDe(this.prisma, actorId, organizationId);
    exigir(alcance, "PARTY_READ");
    return {
      puedeConfigurar: alcance.codigos.has("ORGANIZATION_MANAGE"),
      farmacia: await nombreDeLaFarmacia(this.prisma, organizationId),
      ...(await this.configuracion(organizationId)),
    };
  }

  async guardar(
    actorId: string,
    organizationId: string,
    datos: ConfiguracionWhatsappDto,
  ) {
    const alcance = await alcanceDe(this.prisma, actorId, organizationId);
    exigir(alcance, "ORGANIZATION_MANAGE");
    const antes = await this.prisma.whatsappConfig.findUnique({
      where: { organizationId },
    });
    const token = datos.token?.trim();
    const encryptedToken = datos.quitarToken
      ? null
      : token
        ? await this.vault.seal(token, contexto(organizationId))
        : (antes?.encryptedToken ?? null);
    const valores = {
      defaultMessage: datos.mensaje.trim() || MENSAJE_POR_DEFECTO,
      daysBefore: datos.diasAntes,
      sendHour: datos.hora,
      phoneNumberId: datos.phoneNumberId?.trim() || null,
      templateName: datos.plantilla?.trim() || null,
      templateLanguage: datos.idioma?.trim() || "es_AR",
      encryptedToken,
    };
    const completa = Boolean(
      valores.phoneNumberId && valores.encryptedToken && valores.templateName,
    );
    if (datos.automatico && !completa)
      throw new BadRequestException(
        "Para mandar los avisos solos, cargá el número, el token y la plantilla de WhatsApp Business.",
      );
    await this.prisma.$transaction(async (tx) => {
      await tx.whatsappConfig.upsert({
        where: { organizationId },
        create: {
          organizationId,
          ...valores,
          autoEnabled: datos.automatico,
          updatedById: actorId,
        },
        update: {
          ...valores,
          autoEnabled: datos.automatico,
          updatedById: actorId,
          // Un cambio de cuenta borra el error viejo.
          ...(token || datos.quitarToken
            ? { lastError: null, lastErrorAt: null }
            : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "WhatsappConfig",
          entityId: organizationId,
          action: "WHATSAPP_CONFIG_UPDATED",
          after: {
            daysBefore: valores.daysBefore,
            sendHour: valores.sendHour,
            autoEnabled: datos.automatico,
            phoneNumberId: valores.phoneNumberId,
            templateName: valores.templateName,
            templateLanguage: valores.templateLanguage,
            tokenChanged: Boolean(token) || Boolean(datos.quitarToken),
          },
        },
      });
    });
    return this.ver(actorId, organizationId);
  }

  /**
   * Manda una plantilla con la cuenta de la farmacia. Devuelve el id del
   * mensaje en WhatsApp. Si Meta lo rechaza (no por demora), queda anotado
   * para mostrarlo en la configuración.
   */
  async enviar(organizationId: string, para: string, texto: string) {
    const fila = await this.prisma.whatsappConfig.findUnique({
      where: { organizationId },
    });
    if (!fila?.phoneNumberId || !fila.encryptedToken || !fila.templateName)
      throw new BadRequestException(
        'WhatsApp Business no está configurado. Cargalo en Clientes, Seguimientos, "WhatsApp y mensaje".',
      );
    const token = await this.vault.open(
      fila.encryptedToken,
      contexto(organizationId),
    );
    try {
      return await this.cliente.enviarPlantilla({
        token,
        phoneNumberId: fila.phoneNumberId,
        para,
        plantilla: fila.templateName,
        idioma: fila.templateLanguage,
        texto: textoParaPlantilla(texto),
      });
    } catch (causa) {
      if (causa instanceof WhatsappError && !causa.incierto)
        await this.prisma.whatsappConfig.update({
          where: { organizationId },
          data: {
            lastError: causa.message.slice(0, 300),
            lastErrorAt: new Date(),
          },
        });
      throw causa;
    }
  }

  /** Mensaje de prueba a un número, con el texto general de la farmacia. */
  async probar(actorId: string, organizationId: string, telefono: string) {
    const alcance = await alcanceDe(this.prisma, actorId, organizationId);
    exigir(alcance, "ORGANIZATION_MANAGE");
    const para = numeroDeWhatsapp(telefono);
    if (!para)
      throw new BadRequestException(
        "Revisá el número: va con el código de país, por ejemplo +54 9 376 412-3456.",
      );
    const config = await this.configuracion(organizationId);
    const texto = armarMensaje(config.mensaje, {
      cliente: alcance.nombre,
      producto: "PRODUCTO DE PRUEBA",
      farmacia: await nombreDeLaFarmacia(this.prisma, organizationId),
      fecha: null,
    });
    try {
      await this.enviar(organizationId, para, texto);
    } catch (causa) {
      throw errorDeWhatsapp(causa);
    }
    await this.prisma.whatsappConfig.update({
      where: { organizationId },
      data: { lastError: null, lastErrorAt: null },
    });
    return { enviado: true };
  }
}
