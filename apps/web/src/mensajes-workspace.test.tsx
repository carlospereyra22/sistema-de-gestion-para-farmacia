import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Contexto, type MemoriaDePantallas } from "./lib/memoria-de-pantallas";
import type { ChatEnBandeja, MensajeChat } from "./lib/mensajes-api";
import { MensajesWorkspace } from "./mensajes-workspace";

const chat: ChatEnBandeja = {
  id: "chat-1",
  customerId: "cliente-1",
  customerName: "Farmacia del Sol",
  lastMessageAt: "2026-12-23T12:00:00.000Z",
  lastMessagePreview: "¿Tienen stock?",
  lastAuthor: "CUSTOMER",
  sinLeer: 0,
  leidoPorLaFarmacia: false,
};
const pregunta: MensajeChat = {
  id: "mensaje-1",
  author: "CUSTOMER",
  authorName: "Ana",
  body: "¿Les queda ibuprofeno de 600?",
  createdAt: "2026-12-23T12:00:00.000Z",
};

const ver = (recordado: [string, unknown][], puedeEnsenar = true) => {
  const memoria: MemoriaDePantallas = {
    inventario: {},
    compras: {},
    ofertas: {},
    productos: { pagina: {}, metricas: {} },
    pagar: { pagina: {}, opciones: {} },
    mensajes: [chat],
    vistas: new Map([["puesto:mensajes.abierto", "chat-1"], ...recordado]),
  };
  return renderToStaticMarkup(
    <Contexto.Provider value={memoria}>
      <MensajesWorkspace
        token="t"
        organizationId="o"
        puedeEnsenar={puedeEnsenar}
        onChatInicialUsado={() => undefined}
      />
    </Contexto.Provider>,
  );
};

describe("ir a otra pantalla y volver a Mensajes", () => {
  it("la conversación sigue abierta, con sus mensajes y lo que se escribía", () => {
    const html = ver([
      [JSON.stringify(["conversacion", "chat-1"]), [pregunta]],
      ["puesto:mensajes.texto.chat-1", "Sí, quedan tres"],
    ]);
    expect(html).toContain("¿Les queda ibuprofeno de 600?");
    expect(html).toContain("Sí, quedan tres</textarea>");
    expect(html).not.toContain("Cargando la conversación…");
  });

  it("un mensaje que no salió se sigue ofreciendo para reintentar", () => {
    const html = ver([
      [
        "puesto:mensajes.pendientes.chat-1",
        [
          {
            requestId: "r-1",
            body: "Te lo separo",
            desde: "2026-12-23T12:01:00.000Z",
            fallo: true,
          },
        ],
      ],
    ]);
    expect(html).toContain("Te lo separo");
    expect(html).toContain("No se envió. Reintentar");
  });

  it("enseñarle al asistente es sólo de quien administra (SISTEMA-217)", () => {
    const respuesta: MensajeChat = {
      ...pregunta,
      id: "mensaje-2",
      author: "STAFF",
      authorName: "Leo",
      body: "Sí, quedan tres",
    };
    const conversacion: [string, unknown][] = [
      [JSON.stringify(["conversacion", "chat-1"]), [pregunta, respuesta]],
    ];
    expect(ver(conversacion)).toContain("Enseñar");
    expect(ver(conversacion, false)).not.toContain("Enseñar");
    expect(ver(conversacion, false)).toContain("Sí, quedan tres");
  });

  it("cada cliente tiene lo suyo: lo escrito a otro no aparece", () => {
    const html = ver([["puesto:mensajes.texto.chat-2", "Es para otro"]]);
    expect(html).not.toContain("Es para otro");
    expect(html).toContain("Cargando la conversación…");
    // La bandeja ya sabe que espera respuesta: el botón no aparece después.
    expect(html.match(/Que conteste el asistente/g)?.length).toBeGreaterThan(0);
  });
});
