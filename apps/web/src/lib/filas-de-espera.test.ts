import { beforeEach, describe, expect, it, vi } from "vitest";

describe("filas de espera de Productos (SISTEMA-189)", () => {
  const guardado = new Map<string, string>();
  beforeEach(() => {
    vi.resetModules();
    guardado.clear();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (clave: string) => guardado.get(clave) ?? null,
        setItem: (clave: string, valor: string) => guardado.set(clave, valor),
      },
    });
  });

  it("una empresa sin productos no dibuja filas vacías", async () => {
    const { filasRecordadas, filasSabidas, recordarFilas } =
      await import("./filas-de-espera");
    expect(filasRecordadas("o:s")).toBe(0);
    expect(filasSabidas("o:s")).toBe(false);
    recordarFilas("o:s", 0);
    expect(filasRecordadas("o:s")).toBe(0);
    // Saber que no hay ninguna no es lo mismo que no haber preguntado.
    expect(filasSabidas("o:s")).toBe(true);
  });

  it("recuerda las de la última vez, hasta una página", async () => {
    const primera = await import("./filas-de-espera");
    primera.recordarFilas("o:s", 3);
    primera.recordarFilas("o:otra", 5000);
    vi.resetModules();
    const { filasRecordadas } = await import("./filas-de-espera");
    expect(filasRecordadas("o:s")).toBe(3);
    expect(filasRecordadas("o:otra")).toBe(10);
  });

  it("no se rompe con algo raro guardado", async () => {
    guardado.set("productos-filas:o:s", "hola");
    const { filasRecordadas } = await import("./filas-de-espera");
    expect(filasRecordadas("o:s")).toBe(0);
  });
});
