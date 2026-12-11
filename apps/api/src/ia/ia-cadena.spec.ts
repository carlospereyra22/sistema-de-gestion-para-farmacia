import {
  type ConfiguracionIa,
  enCadena,
  IaLimitada,
  olvidarTopes,
  ServicioCaido,
  type ServicioIa,
} from "./ia-cadena";

const servicio = (url: string): ServicioIa => ({
  url,
  modelo: "m",
  modeloEntender: "m",
  clave: "k",
  razonamiento: null,
});

const configuracion: ConfiguracionIa = {
  ...servicio("https://principal"),
  redactar: true,
  otros: [servicio("https://respaldo")],
};

const tarda = <T>(ms: number, valor: T) =>
  new Promise<T>((resolver) => setTimeout(() => resolver(valor), ms));

describe("cadena de IA: carrera con el respaldo (SISTEMA-137)", () => {
  beforeEach(() => olvidarTopes());

  it("si el principal contesta rápido no se le pide al respaldo", async () => {
    const pedidos: string[] = [];
    const resultado = await enCadena(
      configuracion,
      "entender",
      (s) => {
        pedidos.push(s.url);
        return tarda(5, s.url);
      },
      50,
    );
    expect(resultado).toBe("https://principal");
    expect(pedidos).toEqual(["https://principal"]);
  });

  it("si el principal tarda, contesta el respaldo sin esperarlo", async () => {
    const desde = Date.now();
    const resultado = await enCadena(
      configuracion,
      "entender",
      (s) =>
        s.url === "https://principal"
          ? tarda(1_000, "lento")
          : tarda(5, "respaldo"),
      30,
    );
    expect(resultado).toBe("respaldo");
    expect(Date.now() - desde).toBeLessThan(500);
  });

  it("si el principal falla, pasa al respaldo enseguida", async () => {
    const resultado = await enCadena(
      configuracion,
      "entender",
      (s) => {
        if (s.url === "https://principal") throw new ServicioCaido();
        return tarda(5, "respaldo");
      },
      10_000,
    );
    expect(resultado).toBe("respaldo");
  });

  it("si todos fallan devuelve null, y si todos están topeados pide esperar", async () => {
    await expect(
      enCadena(configuracion, "entender", () => tarda(1, null), 10),
    ).resolves.toBeNull();
    olvidarTopes();
    await expect(
      enCadena(
        configuracion,
        "entender",
        () => Promise.reject(new IaLimitada(3_000)),
        10,
      ),
    ).rejects.toBeInstanceOf(IaLimitada);
  });
});
