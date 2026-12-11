import { corteDeMensajes } from "./catalogo-chat-vencimiento";

describe("cuándo se borran los mensajes del chat (SISTEMA-137)", () => {
  const ahora = new Date("2026-12-10T12:00:00Z");

  it("con un plazo de la lista, conserva esos días", () => {
    expect(corteDeMensajes(7, ahora)?.toISOString()).toBe(
      "2026-12-03T12:00:00.000Z",
    );
    expect(corteDeMensajes(90, ahora)?.toISOString()).toBe(
      "2026-09-11T12:00:00.000Z",
    );
  });

  it("sin plazo, o con uno que no está en la lista, no borra nada", () => {
    expect(corteDeMensajes(null, ahora)).toBeNull();
    expect(corteDeMensajes(undefined, ahora)).toBeNull();
    expect(corteDeMensajes(5, ahora)).toBeNull();
    expect(corteDeMensajes(0, ahora)).toBeNull();
  });
});
