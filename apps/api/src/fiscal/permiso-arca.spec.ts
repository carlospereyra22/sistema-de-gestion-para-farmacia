import {
  cuitsDelPermiso,
  esperaEntrePermisos,
  esperaTrasError,
  leerPermiso,
  sigueVigente,
} from "./permiso-arca";

const respuesta = (
  vence: string,
  emitido = "2026-12-26T10:00:00.000-03:00",
) => ({
  loginCmsReturn: `<?xml version="1.0"?><loginTicketResponse version="1.0"><header><uniqueId>1</uniqueId><generationTime>${emitido}</generationTime><expirationTime>${vence}</expirationTime></header><credentials><token>ficha</token><sign>firma</sign></credentials></loginTicketResponse>`,
});
const enUnaHora = () => new Date(Date.now() + 3_600_000).toISOString();

describe("permiso de acceso de ARCA", () => {
  it("lee el permiso y cuándo se dio", () => {
    const permiso = leerPermiso(respuesta(enUnaHora()));
    expect(permiso).toMatchObject({ token: "ficha", sign: "firma" });
    expect(permiso.emitido.toISOString()).toBe("2026-12-26T13:00:00.000Z");
  });

  it("no acepta uno vencido, sin fecha o vacío", () => {
    expect(() => leerPermiso(respuesta("2020-01-01T00:00:00Z"))).toThrow(
      "vigente",
    );
    expect(() => leerPermiso(respuesta("nunca"))).toThrow("vigente");
    expect(() => leerPermiso({ loginCmsReturn: "<x/>" })).toThrow("vigente");
    expect(sigueVigente(new Date(Date.now() + 30_000))).toBe(false);
    expect(sigueVigente(null)).toBe(false);
  });

  it("lee qué CUIT puede representar", () => {
    const token = Buffer.from(
      `<sso version="2.0"><operation type="login" value="granted"><login entity="1"><relations><relation key="20111111112" reltype="4"/><relation key="30999999995" reltype="4"/></relations></login></operation></sso>`,
    ).toString("base64");
    expect(cuitsDelPermiso(token)).toEqual(
      new Set(["20111111112", "30999999995"]),
    );
    const sinNadie = Buffer.from("<sso><relations/></sso>").toString("base64");
    expect(cuitsDelPermiso(sinNadie)).toEqual(new Set());
    // Si ARCA cambia el formato no se adivina.
    expect(cuitsDelPermiso("otra cosa")).toBeNull();
  });

  it("espera según el error, sin insistir con lo que hay que arreglar", () => {
    const min = 60_000;
    expect(esperaEntrePermisos("PRODUCTION")).toBe(2 * min);
    expect(esperaEntrePermisos("HOMOLOGATION")).toBe(10 * min);
    expect(
      esperaTrasError(
        "ns1:coe.alreadyAuthenticated El CEE ya posee",
        "PRODUCTION",
      ),
    ).toBe(2 * min);
    expect(esperaTrasError("", "PRODUCTION")).toBe(min);
    expect(esperaTrasError("ns1:wsaa.unavailable", "PRODUCTION")).toBe(min);
    expect(esperaTrasError("ns1:wsn.unavailable", "PRODUCTION")).toBe(min);
    expect(
      esperaTrasError(
        "ns1:coe.notAuthorized Computador no autorizado",
        "PRODUCTION",
      ),
    ).toBe(15 * min);
    expect(esperaTrasError("ns1:cms.cert.expired", "PRODUCTION")).toBe(
      15 * min,
    );
  });
});
