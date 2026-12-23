import { describe, expect, it, vi } from "vitest";
import { unoALaVez } from "./una-vez";

describe("un envío a la vez", () => {
  it("un doble clic manda una sola vez", async () => {
    let terminar = () => {};
    const guardar = vi.fn(
      () => new Promise<void>((listo) => (terminar = listo)),
    );
    const avisos: boolean[] = [];
    const unaVez = unoALaVez((enviando) => avisos.push(enviando));
    const primero = unaVez(guardar);
    await unaVez(guardar);
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(avisos).toEqual([true]);
    terminar();
    await primero;
    expect(avisos).toEqual([true, false]);
  });

  it("cuando termina se puede mandar otro, también si falló", async () => {
    const unaVez = unoALaVez(() => {});
    const guardar = vi.fn(() => Promise.resolve());
    await unaVez(guardar);
    await expect(
      unaVez(() => Promise.reject(new Error("sin conexión"))),
    ).rejects.toThrow("sin conexión");
    await unaVez(guardar);
    expect(guardar).toHaveBeenCalledTimes(2);
  });
});
