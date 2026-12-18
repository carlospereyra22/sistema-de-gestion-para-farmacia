import type { MedicineCatalogService } from "../catalog/medicine-catalog.service";
import type { MonografiasService } from "../catalog/monografias.service";
import {
  IaLimitada,
  PLAZO_DE_LA_IA_MS,
  PLAZO_DEL_CHAT_MS,
  RELEVO_MS,
} from "../ia/ia-cadena";
import type { PrismaService } from "../prisma/prisma.service";
import { CatalogoChatAsistenteService } from "./catalogo-chat-asistente.service";
import type { CatalogoChatService } from "./catalogo-chat.service";
import type { CatalogoOnlineService } from "./catalogo-online.service";
import type { CatalogoPublicoService } from "./catalogo-publico.service";

/** La IA del chat tiene que contestar siempre rápido (SISTEMA-164). */
describe("la IA del chat contesta rápido", () => {
  it("el plazo de un mensaje del chat es corto y el relevo, menor a 2 s", () => {
    expect(PLAZO_DEL_CHAT_MS).toBeLessThanOrEqual(10_000);
    expect(PLAZO_DEL_CHAT_MS).toBeLessThan(PLAZO_DE_LA_IA_MS);
    expect(RELEVO_MS).toBeLessThan(2_000);
  });

  it("con todos los servicios en su tope contesta enseguida sin IA, sin dejar el mensaje esperando", async () => {
    const actualizados: { data: Record<string, unknown> }[] = [];
    const prisma = {
      catalogChatMessage: {
        findUnique: jest.fn(async () => ({
          id: "m1",
          organizationId: "org",
          chatId: "c1",
          createdAt: new Date(),
          body: "¿tienen ibuprofeno?",
          author: "CUSTOMER",
          portalUserId: "u1",
          botRequestedAt: null,
          attachmentName: null,
          attachmentType: null,
          chat: { customerId: "cli", customer: { name: "Farmacia Cliente" } },
        })),
        update: jest.fn(async (args: { data: Record<string, unknown> }) => {
          actualizados.push(args);
          return {};
        }),
      },
    };
    const servicio = new CatalogoChatAsistenteService(
      prisma as unknown as PrismaService,
      {} as CatalogoChatService,
      {} as CatalogoPublicoService,
      {} as CatalogoOnlineService,
      {} as MonografiasService,
      {} as MedicineCatalogService,
    );
    const opcionesPedidas: unknown[] = [];
    jest
      .spyOn(servicio, "armarRespuesta")
      .mockImplementation(async (_mensaje, _llamar, opciones) => {
        opcionesPedidas.push(opciones);
        if (!opciones) throw new IaLimitada(15_000);
        return null;
      });

    await (
      servicio as unknown as {
        contestar: (id: string, llamar: typeof fetch) => Promise<void>;
      }
    ).contestar("m1", fetch);

    expect(opcionesPedidas).toEqual([undefined, { sinIa: true }]);
    // No queda programado para más tarde: se cierra ya.
    expect(actualizados).toEqual([
      expect.objectContaining({ data: { botPendingAt: null } }),
    ]);
  });
});
