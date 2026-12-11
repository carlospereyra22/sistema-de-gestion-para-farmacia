import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CatalogoChatConfig, type CamposChat } from "./catalogo-chat-config";

const datos: CamposChat = {
  chatEnabled: true,
  chatBubble: "",
  chatGreeting: "Hola",
  chatQuickReplies: [],
  chatHours: [],
  chatHolidays: [],
  chatBotEnabled: false,
  chatBotMode: "FUERA_DE_HORARIO",
  chatBotStaffSilenceMinutes: 15,
  chatRetentionDays: null,
  chatBotAi: false,
  chatBotHabilitado: true,
  whatsappPhone: null,
};

describe("configuración del chat del catálogo", () => {
  it("se elige cada cuánto se borran los mensajes viejos (SISTEMA-137)", () => {
    const mostrar = (chatRetentionDays: number | null) =>
      renderToStaticMarkup(
        <CatalogoChatConfig
          datos={{ ...datos, chatRetentionDays }}
          onCambiar={() => undefined}
          abiertoAlInicio
        />,
      );
    expect(mostrar(null)).toContain("Mensajes viejos");
    expect(mostrar(null)).toContain("Nunca");
    expect(mostrar(30)).toContain("De más de 30 días");
  });
});
