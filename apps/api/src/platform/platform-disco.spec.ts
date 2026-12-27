import { estadoDelDisco, leerDisco, leerMemoria } from "./platform-disco";

const GB = 1024 ** 3;

describe("estado del disco del servidor", () => {
  it("con poco uso está bien", () => {
    expect(estadoDelDisco(100 * GB, 60 * GB)).toEqual({
      totalBytes: 100 * GB,
      libreBytes: 60 * GB,
      usadoPorcentaje: 40,
      nivel: "ok",
    });
  });

  it("desde el 80 % avisa", () => {
    expect(estadoDelDisco(100 * GB, 20 * GB).nivel).toBe("alerta");
    expect(estadoDelDisco(100 * GB, 21 * GB).nivel).toBe("ok");
  });

  it("desde el 90 % es crítico", () => {
    expect(estadoDelDisco(100 * GB, 10 * GB).nivel).toBe("critico");
    expect(estadoDelDisco(100 * GB, 0).usadoPorcentaje).toBe(100);
  });

  it("un disco sin tamaño no divide por cero", () => {
    expect(estadoDelDisco(0, 0)).toMatchObject({
      usadoPorcentaje: 0,
      nivel: "ok",
    });
  });

  it("lee la memoria de la máquina (SISTEMA-210)", () => {
    const memoria = leerMemoria();
    expect(memoria.totalBytes).toBeGreaterThan(0);
    expect(memoria.libreBytes).toBeGreaterThan(0);
    expect(memoria.usadoPorcentaje).toBeLessThanOrEqual(100);
  });

  it("lee el disco real de la máquina", async () => {
    const estado = await leerDisco(process.cwd());
    expect(estado.totalBytes).toBeGreaterThan(0);
    expect(estado.usadoPorcentaje).toBeGreaterThanOrEqual(0);
    expect(estado.usadoPorcentaje).toBeLessThanOrEqual(100);
  });
});
