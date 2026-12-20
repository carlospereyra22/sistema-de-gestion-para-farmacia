import type { MedicineCatalogService } from "../catalog/medicine-catalog.service";
import type { MonografiasService } from "../catalog/monografias.service";
import { BadRequestException } from "@nestjs/common";

import type { PrismaService } from "../prisma/prisma.service";
import { CatalogoChatAsistenteService } from "./catalogo-chat-asistente.service";
import type { CatalogoChatService } from "./catalogo-chat.service";
import type { CatalogoOnlineService } from "./catalogo-online.service";
import type { CatalogoPublicoService } from "./catalogo-publico.service";

/** Botón de la gestión: que el asistente conteste los que esperan (DRO-39). */
describe("pedirle al asistente que conteste", () => {
  const ORG = "00000000-0000-4000-8000-000000000001";
  const ultimos: Record<string, { id: string; portalUserId: string | null }> = {
    c1: { id: "m1", portalUserId: "u1" },
    c2: { id: "m2", portalUserId: "u2" },
    // Sin usuario del portal (no se le puede contestar como la farmacia).
    c3: { id: "m3", portalUserId: null },
  };

  function armar(
    ajustes: { chatEnabled: boolean; chatBotEnabled: boolean },
    // La IA del catálogo la habilita el superadmin (DRO-46).
    iaCatalogoEnabled = true,
  ) {
    const marcados: { where: unknown; data: Record<string, unknown> }[] = [];
    const buscados: unknown[] = [];
    const prisma = {
      catalogSettings: {
        findUnique: jest.fn(async () => ({
          ...ajustes,
          organization: { iaCatalogoEnabled },
        })),
      },
      catalogChat: {
        findMany: jest.fn(
          async (args: { where: { id?: { in: string[] } } }) => {
            buscados.push(args.where);
            const ids = args.where.id?.in ?? Object.keys(ultimos);
            return ids.map((id) => ({ id }));
          },
        ),
      },
      catalogChatMessage: {
        findFirst: jest.fn(
          async (args: { where: { chatId: string } }) =>
            ultimos[args.where.chatId] ?? null,
        ),
        updateMany: jest.fn(
          async (args: { where: unknown; data: Record<string, unknown> }) => {
            marcados.push(args);
            return { count: 0 };
          },
        ),
      },
    };
    const gestion = {
      exigir: jest.fn(async () => undefined),
      // Sólo las conversaciones de sus sucursales (SISTEMA-173).
      sucursalesDelUsuario: jest.fn(async () => ["suc-1"]),
    };
    const servicio = new CatalogoChatAsistenteService(
      prisma as unknown as PrismaService,
      {} as CatalogoChatService,
      {} as CatalogoPublicoService,
      gestion as unknown as CatalogoOnlineService,
      {} as MonografiasService,
      {} as MedicineCatalogService,
    );
    return { servicio, marcados, buscados, gestion };
  }

  it("deja en cola el último mensaje de cada conversación que espera", async () => {
    const { servicio, marcados, buscados, gestion } = armar({
      chatEnabled: true,
      chatBotEnabled: true,
    });
    await expect(servicio.pedirRespuestas("yo", ORG)).resolves.toEqual({
      enCola: 2,
    });
    expect(gestion.exigir).toHaveBeenCalledWith("yo", ORG, expect.anything());
    expect(buscados).toEqual([
      {
        organizationId: ORG,
        branchId: { in: ["suc-1"] },
        lastAuthor: "CUSTOMER",
      },
    ]);
    expect(marcados).toHaveLength(1);
    expect(marcados[0]!.where).toEqual({
      id: { in: ["m1", "m2"] },
      organizationId: ORG,
    });
    expect(marcados[0]!.data).toMatchObject({ botUnanswered: false });
    expect(marcados[0]!.data.botPendingAt).toBeInstanceOf(Date);
    expect(marcados[0]!.data.botRequestedAt).toBe(
      marcados[0]!.data.botPendingAt,
    );
  });

  it("sólo las conversaciones elegidas", async () => {
    const { servicio, marcados, buscados } = armar({
      chatEnabled: true,
      chatBotEnabled: true,
    });
    await expect(servicio.pedirRespuestas("yo", ORG, ["c2"])).resolves.toEqual({
      enCola: 1,
    });
    expect(buscados).toEqual([
      {
        organizationId: ORG,
        branchId: { in: ["suc-1"] },
        lastAuthor: "CUSTOMER",
        id: { in: ["c2"] },
      },
    ]);
    expect(marcados[0]!.where).toEqual({
      id: { in: ["m2"] },
      organizationId: ORG,
    });
  });

  it("con el asistente apagado avisa que hay que prenderlo", async () => {
    const { servicio, marcados } = armar({
      chatEnabled: true,
      chatBotEnabled: false,
    });
    await expect(servicio.pedirRespuestas("yo", ORG)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(marcados).toEqual([]);
  });

  it("sin la IA del catálogo habilitada por el superadmin no contesta (DRO-46)", async () => {
    const { servicio, marcados } = armar(
      { chatEnabled: true, chatBotEnabled: true },
      false,
    );
    await expect(servicio.pedirRespuestas("yo", ORG)).rejects.toThrow(
      /no está habilitada/,
    );
    expect(marcados).toEqual([]);
  });
});
