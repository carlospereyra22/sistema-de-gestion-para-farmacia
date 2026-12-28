import { impideHabilitarMercadoPago } from "./aplicacion";

describe("habilitar Mercado Pago en una empresa (SISTEMA-215)", () => {
  const VARIABLES = ["MP_APP_ID", "MP_CLIENT_SECRET", "MP_REDIRECT_URI"];
  const antes = VARIABLES.map((v) => [v, process.env[v]] as const);
  afterEach(() => {
    for (const [v, valor] of antes)
      if (valor === undefined) delete process.env[v];
      else process.env[v] = valor;
  });
  const prender = (yaEstaba = false, pedido: boolean | undefined = true) =>
    impideHabilitarMercadoPago(
      { mercadoPagoEnabled: yaEstaba },
      { mercadoPagoEnabled: pedido },
    );

  it("con la aplicación cargada se habilita", () => {
    for (const v of VARIABLES) process.env[v] = "de-prueba";
    expect(prender()).toBeNull();
  });

  it("si al servidor le falta algo, no se habilita y dice por qué", () => {
    for (const v of VARIABLES) process.env[v] = "de-prueba";
    delete process.env.MP_CLIENT_SECRET;
    expect(prender()).toContain("todavía no tiene cargada");
  });

  it("apagarlo, dejarlo como estaba o cambiar otro módulo siempre se puede", () => {
    for (const v of VARIABLES) delete process.env[v];
    expect(prender(true, false)).toBeNull();
    expect(prender(true, true)).toBeNull();
    expect(
      impideHabilitarMercadoPago({ mercadoPagoEnabled: false }, {}),
    ).toBeNull();
  });
});
