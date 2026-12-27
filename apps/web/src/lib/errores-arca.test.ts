import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorDeArca, fiscalTesting } from "./api";
import { SinConexionError } from "./api-fetch";
import { conectividad, marcarEnLinea } from "./conectividad";
import { traducirErrorDeArca } from "./errores-arca";

afterEach(() => vi.unstubAllGlobals());

const rechazo = (mensaje: string, falla?: string) =>
  new ErrorDeArca(mensaje, "ARCA_RECHAZO", falla);

describe("probar conexión con ARCA en palabras simples (SISTEMA-97)", () => {
  it.each([
    [
      rechazo(
        "ARCA rechazó la conexión. En WSASS autorizá el alias para el servicio wsfe y el CUIT representado.",
        "ns1:coe.notAuthorized Computador no autorizado a acceder al servicio",
      ),
      "no-autorizado",
      "Falta autorizar la factura electrónica",
    ],
    [
      new Error(
        "Cambió el CUIT de la farmacia. Revisá su configuración antes de conectar.",
      ),
      "cuit",
      "El CUIT no coincide",
    ],
    [
      new Error("Cargá un certificado vigente del ambiente seleccionado."),
      "sin-certificado",
      "Falta un certificado vigente",
    ],
    [
      new Error("El certificado está vencido."),
      "vencido",
      "El certificado venció",
    ],
    [
      rechazo(
        "ARCA rechazó la conexión. El certificado no fue aceptado por homologación.",
        "ns1:cms.cert.untrusted",
      ),
      "no-aceptado",
      "ARCA no acepta este certificado",
    ],
    [
      rechazo(
        "ARCA rechazó la conexión. ARCA ya emitió un acceso vigente para este certificado.",
        "ns1:coe.alreadyAuthenticated",
      ),
      "otra-instalacion",
      "ARCA ya dio un acceso a este certificado",
    ],
    [
      rechazo(
        "ARCA rechazó la conexión. El certificado venció: hay que pedir uno nuevo en ARCA.",
        "ns1:cms.cert.expired Certificado expirado",
      ),
      "vencido",
      "El certificado venció",
    ],
    [
      // No es el certificado: es el pedido, que se firma con la hora de acá.
      rechazo(
        "ARCA rechazó la conexión. La fecha y la hora del servidor no coinciden con las de ARCA.",
        "ns1:xml.expirationTime.expired El tiempo de expiración es inferior a la hora actual",
      ),
      "hora",
      "La hora no coincide con la de ARCA",
    ],
    [
      new ErrorDeArca(
        "No se pudo completar la comunicación con ARCA homologación.",
        "ARCA_SIN_RESPUESTA",
      ),
      "sin-conexion",
      "Sin conexión con ARCA",
    ],
    [new SinConexionError(), "sin-conexion", "Sin conexión con ARCA"],
    [new Error("Algo raro"), "otro", "No se pudo conectar con ARCA"],
  ])("%s → %s", (error, tipo, titulo) => {
    const resultado = traducirErrorDeArca(error);
    expect(resultado.tipo).toBe(tipo);
    expect(resultado.titulo).toBe(titulo);
    expect(resultado.queHacer.length).toBeGreaterThan(20);
  });

  it("conserva el detalle técnico con el código de ARCA", () => {
    const resultado = traducirErrorDeArca(
      rechazo("ARCA rechazó la conexión.", "ns1:coe.notAuthorized"),
    );
    expect(resultado.detalle).toBe(
      "ARCA rechazó la conexión. · Código de ARCA: ns1:coe.notAuthorized",
    );
    // El texto principal no usa jerga.
    expect(resultado.titulo + resultado.queHacer).not.toMatch(/WSAA|coe\./);
  });

  it("con la autorización no habla de un certificado que la empresa no tiene", () => {
    const servidor =
      "Estamos con un problema para conectarnos con ARCA. Ya lo estamos viendo.";
    expect(
      traducirErrorDeArca(rechazo(servidor, "ns1:coe.notAuthorized"), {
        modalidad: "DELEGATED",
      }),
    ).toEqual({
      tipo: "otro",
      titulo: "No se pudo consultar a ARCA",
      queHacer: servidor,
      detalle: "Código de ARCA: ns1:coe.notAuthorized",
    });
    expect(
      traducirErrorDeArca(new SinConexionError(), { modalidad: "DELEGATED" })
        .tipo,
    ).toBe("sin-conexion");
  });

  it("dice a qué página de ARCA ir según sea prueba o real", () => {
    const queHacer = (falla: string, ambiente: "HOMOLOGATION" | "PRODUCTION") =>
      traducirErrorDeArca(rechazo("ARCA rechazó la conexión.", falla), {
        ambiente,
      }).queHacer;
    expect(queHacer("ns1:coe.notAuthorized", "HOMOLOGATION")).toContain(
      "Crear autorización a servicio",
    );
    expect(queHacer("ns1:coe.notAuthorized", "PRODUCTION")).toContain(
      "Nueva Relación",
    );
    expect(queHacer("ns1:cms.cert.untrusted", "PRODUCTION")).toContain(
      "no el de prueba",
    );
  });

  it("un rechazo de ARCA no pasa la app a sin conexión", async () => {
    marcarEnLinea();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            code: "ARCA_RECHAZO",
            message: "ARCA rechazó la conexión.",
            details: { codigo: "ns1:coe.notAuthorized" },
          }),
          { status: 422, headers: { "content-type": "application/json" } },
        ),
      ),
    );
    const error = await fiscalTesting("t", "o", "connect", {}).catch(
      (cause: unknown) => cause,
    );
    expect(error).toBeInstanceOf(ErrorDeArca);
    expect((error as ErrorDeArca).falla).toBe("ns1:coe.notAuthorized");
    expect(conectividad().enLinea).toBe(true);
  });
});
