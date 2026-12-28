import type { MedicineCatalogService } from "../catalog/medicine-catalog.service";
import type { MonografiasService } from "../catalog/monografias.service";
import { NotFoundException } from "@nestjs/common";

import type { PrismaService } from "../prisma/prisma.service";
import { textos } from "./catalogo-chat-asistente";
import { CatalogoChatAsistenteService } from "./catalogo-chat-asistente.service";
import type { CatalogoChatService } from "./catalogo-chat.service";
import { preguntaSinContestar } from "./catalogo-chat-ia";
import type { CatalogoOnlineService } from "./catalogo-online.service";
import type { CatalogoPublicoService } from "./catalogo-publico.service";

/**
 * La deuda en el chat del catálogo (SISTEMA-137): un cliente sin cuenta
 * corriente no debe nada, y un «buenas» después de una pregunta que nadie
 * contestó contesta esa pregunta con sus datos.
 */
describe("asistente del catálogo: la cuenta del cliente", () => {
  const ORG = "00000000-0000-4000-8000-000000000001";
  const FARMACIA = "Farmacia del Centro";

  function armar(
    anteriores: { author: "CUSTOMER" | "BOT" | "STAFF"; body: string }[],
  ) {
    const prisma = {
      catalogSettings: {
        findUnique: jest.fn(async () => ({ slug: "centro" })),
      },
      catalogChatAnswer: { findMany: jest.fn(async () => []) },
      catalogChatMessage: {
        // El historial viene del más nuevo al más viejo.
        findMany: jest.fn(async () => [...anteriores].reverse()),
      },
    };
    const publico = {
      catalogo: jest.fn(async () => ({
        organizationId: ORG,
        displayName: FARMACIA,
        organization: { rubro: "FARMACIA" },
        chatEnabled: true,
        chatBotEnabled: true,
        chatHours: null,
        chatHolidays: null,
        minimumOrderMinor: null,
        minimumOrderScope: "ALL",
        productListEnabled: true,
        stockLevelsEnabled: false,
      })),
      sesionDelUsuario: jest.fn(async () => ({
        customerId: "cliente-1",
        portalUserId: "usuario-1",
        name: "Ana",
        minimumOrderMinor: null,
      })),
      cuentaDeLaSesion: jest.fn(async () => {
        throw new NotFoundException(
          "No tenés cuenta corriente en la farmacia.",
        );
      }),
      productosParaLaSesion: jest.fn(async () => ({ total: 0 })),
    };
    const servicio = new CatalogoChatAsistenteService(
      prisma as unknown as PrismaService,
      {} as CatalogoChatService,
      publico as unknown as CatalogoPublicoService,
      {} as CatalogoOnlineService,
      {} as MonografiasService,
      {} as MedicineCatalogService,
    );
    const contestar = (body: string) =>
      servicio.armarRespuesta(
        {
          id: "m-nuevo",
          organizationId: ORG,
          chatId: "chat-1",
          createdAt: new Date(),
          body,
          portalUserId: "usuario-1",
          farmacia: "Ana",
        },
        fetch,
        { sinIa: true },
      );
    return { contestar, publico };
  }

  it("sin cuenta corriente contesta que no tiene deuda, sin reintentar", async () => {
    const { contestar } = armar([]);
    const respuesta = await contestar("¿cuánto es mi deuda?");
    expect(respuesta?.texto).toBe(textos.sinCuentaCorriente(FARMACIA));
    expect(respuesta?.resuelto).toBe(true);
  });

  it("un saludo después de una pregunta sin contestar contesta esa pregunta", async () => {
    const { contestar, publico } = armar([
      { author: "CUSTOMER", body: "me decis de cuanto es mi deuda ?" },
    ]);
    const respuesta = await contestar("buenas");
    expect(publico.cuentaDeLaSesion).toHaveBeenCalled();
    expect(respuesta?.texto).toBe(textos.sinCuentaCorriente(FARMACIA));
  });

  it("un saludo después de una charla ya contestada es sólo un saludo", async () => {
    const { contestar, publico } = armar([
      { author: "CUSTOMER", body: "me decis de cuanto es mi deuda ?" },
      { author: "BOT", body: textos.sinCuentaCorriente(FARMACIA) },
    ]);
    const respuesta = await contestar("buenas");
    expect(publico.cuentaDeLaSesion).not.toHaveBeenCalled();
    expect(respuesta?.texto).toBe(textos.saludo(FARMACIA));
  });
});

describe("la pregunta que quedó sin contestar", () => {
  it("es el último mensaje del cliente si nadie le respondió", () => {
    expect(
      preguntaSinContestar([
        { quien: "asistente", texto: "¡Hola!" },
        { quien: "farmacia", texto: "¿cuánto debo?" },
      ]),
    ).toBe("¿cuánto debo?");
  });

  it("no hay si el último en hablar fue el asistente o el equipo", () => {
    expect(
      preguntaSinContestar([
        { quien: "farmacia", texto: "¿cuánto debo?" },
        { quien: "equipo", texto: "Nada, estás al día." },
      ]),
    ).toBeNull();
    expect(preguntaSinContestar([])).toBeNull();
  });
});
