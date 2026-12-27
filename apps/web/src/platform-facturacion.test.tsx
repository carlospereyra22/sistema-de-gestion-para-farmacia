import type {
  AmbienteFiscal,
  CertificadoDelProveedor,
  EmpresaVinculada,
  ProveedorFiscal,
} from "@gestion/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlatformApiError } from "./lib/platform-api";
import type { TareaDelPanel } from "./lib/use-tarea-del-panel";
import { AvisoFiscal } from "./platform-aviso-fiscal";
import { TarjetaDeArca } from "./platform-facturacion";
import {
  MiCertificado,
  ProblemaDePrueba,
} from "./platform-facturacion-certificado";
import {
  DetalleDeEmpresa,
  EmpresasVinculadas,
} from "./platform-facturacion-empresas";

const tarea = {
  enviando: false,
  haciendo: undefined,
  aviso: undefined,
  setAviso: () => {},
  hacer: async () => {},
  conIngreso: async <T,>(valor: Promise<T>) => valor,
} satisfies TareaDelPanel;

const certificado: CertificadoDelProveedor = {
  id: "c1",
  alias: "facturacion",
  estado: "ACTIVE",
  huella: "ab",
  vence: "2099-01-02T12:00:00.000Z",
  creado: "2026-12-20T12:00:00.000Z",
  activado: "2026-12-21T12:00:00.000Z",
  retirado: null,
};
const estado: ProveedorFiscal = {
  ambiente: "PRODUCTION",
  puedeGuardarClaves: true,
  proveedor: { cuit: "20111111112", nombre: "Ana Pérez" },
  frenado: null,
  enUso: certificado,
  preparado: null,
  anteriores: [],
  problema: null,
};
const empresa: EmpresaVinculada = {
  id: "e1",
  organizationId: "o1",
  empresa: "Farmacia Norte",
  duenos: [{ id: "d1", nombre: "Ana Pérez" }],
  cuit: "30711111118",
  razonSocial: "Farmacia Norte SRL",
  condicionIva: "REGISTERED",
  modalidad: "DELEGATED",
  proveedorAnterior: false,
  avisada: { cuit: "30711111118", fecha: "2026-12-26T12:00:00.000Z" },
  designacionAceptada: null,
  computadorAsociado: null,
  aprobada: null,
  nota: null,
  conexion: "PENDING",
  control: null,
  pausada: null,
  constancias: [],
  mismoDuenoYaAprobado: false,
  yaHechaEnArca: false,
  otroDueno: null,
  sucursalesFacturando: 0,
};

const mio = (cambios: Partial<ProveedorFiscal> = {}) =>
  renderToStaticMarkup(
    <MiCertificado
      token="t"
      estado={{ ...estado, ...cambios }}
      poner={() => {}}
      tarea={tarea}
    />,
  );

describe("mi certificado (SISTEMA-207)", () => {
  it("lo que contestó ARCA al probarlo queda escrito, con su código", () => {
    const problema = (codigo: string, falla?: string) =>
      renderToStaticMarkup(
        <ProblemaDePrueba
          problema={new PlatformApiError("Qué revisar.", 422, codigo, falla)}
        />,
      );
    const rechazo = problema("ARCA_RECHAZO", "ns1:cms.cert.untrusted");
    expect(rechazo).toContain("ARCA todavía no lo acepta");
    expect(rechazo).toContain("Qué revisar.");
    expect(rechazo).toContain("Código de ARCA: ns1:cms.cert.untrusted");
    const caida = problema("ARCA_SIN_RESPUESTA");
    expect(caida).toContain("ARCA no contestó");
    expect(caida).not.toContain("Código de ARCA");
  });

  it("primero pide a nombre de quién, sin sugerir ningún CUIT", () => {
    const html = mio({ proveedor: null, enUso: null });
    expect(html).toContain("Es el CUIT que cada empresa va a autorizar");
    expect(html).toContain('value=""');
    expect(html).not.toMatch(/value="\d/);
    expect(html).not.toContain("Generar y descargar");
  });

  it("después, los pasos para sacar el certificado de a uno", () => {
    const generar = mio({ enUso: null });
    expect(generar).toContain("Generar y descargar la solicitud");
    expect(generar).toContain('value="facturacion"');
    expect(generar).not.toContain("Agregar Alias");

    const preparado = { ...certificado, estado: "REQUESTED" as const };
    const pedir = mio({ enUso: null, preparado });
    expect(pedir).toContain("Administración de Certificados Digitales");
    expect(pedir).toContain("Agregar Alias");
    expect(pedir).toContain("Cargar certificado");
    expect(pedir).not.toContain("Generar y descargar");
    // En la ARCA de prueba se saca en otra página.
    const deprueba = mio({
      ambiente: "HOMOLOGATION",
      enUso: null,
      preparado,
    });
    expect(deprueba).toContain("WSASS");
    expect(deprueba).not.toContain("Agregar Alias");

    const probar = mio({
      enUso: null,
      preparado: { ...certificado, estado: "READY" },
    });
    expect(probar).toContain("Empezar a usarlo");
    expect(probar).toContain("Nueva Relación");
  });

  it("al lado del certificado dice si es de prueba o real", () => {
    expect(mio({ ambiente: "HOMOLOGATION" })).toContain(">De prueba</span>");
    const real = mio({ ambiente: "PRODUCTION" });
    expect(real).toContain(">Real</span>");
    expect(real).not.toContain("De prueba");
  });

  it("al renovar con el mismo nombre no hay que autorizar de nuevo", () => {
    const html = mio({
      preparado: { ...certificado, id: "c2", estado: "READY" },
    });
    expect(html).toContain("en ARCA no hay que autorizar nada más");
    expect(html).not.toContain("Nueva Relación");
  });

  it("muestra el que está en uso, los anteriores y el freno", () => {
    const html = mio({
      anteriores: [{ ...certificado, id: "c0", alias: "viejo" }],
    });
    expect(html).toContain("Certificado en uso");
    expect(html).toContain("02/01/2099");
    expect(html).toContain("Volver a usarlo");
    expect(html).toContain("Frenar la facturación");
    expect(html).not.toContain("Generar y descargar");
    expect(
      mio({ frenado: { desde: "2026-12-26T12:00:00.000Z", motivo: null } }),
    ).toContain("Reanudar la facturación");
  });

  it("avisa si el servidor no puede guardar la clave", () => {
    expect(mio({ enUso: null, puedeGuardarClaves: false })).toContain(
      "falta configurar el custodio fiscal",
    );
  });
});

describe("empresas que te autorizaron (SISTEMA-207)", () => {
  const lista = (empresas: EmpresaVinculada[]) =>
    renderToStaticMarkup(
      <EmpresasVinculadas
        token="t"
        ambiente="PRODUCTION"
        computador="facturacion"
        empresas={empresas}
        poner={() => {}}
        tarea={tarea}
      />,
    );

  it("muestra cada una con su dueño, CUIT, condición y qué falta", () => {
    const html = lista([empresa]);
    for (const dato of [
      "Ana Pérez",
      "Farmacia Norte",
      "30-71111111-8",
      "Responsable inscripto",
      "Para revisar",
      "Revisar",
    ])
      expect(html).toContain(dato);
  });

  const detalle = (
    cambios: Partial<EmpresaVinculada>,
    ambiente: AmbienteFiscal = "PRODUCTION",
  ) =>
    renderToStaticMarkup(
      <DetalleDeEmpresa
        empresa={{ ...empresa, ...cambios }}
        token="t"
        ambiente={ambiente}
        computador="facturacion"
        poner={() => {}}
        tarea={tarea}
      />,
    );

  it("dice qué hacer en ARCA y pide la constancia sólo en la real", () => {
    const html = detalle({});
    expect(html).toContain("Aceptación de Designación");
    expect(html).toContain("Constancia de ARCA (F3283/E)");
    const deprueba = detalle({}, "HOMOLOGATION");
    expect(deprueba).toContain("WSASS");
    expect(deprueba).not.toContain("F3283/E");
  });

  it("si el dueño ya lo hizo para ese CUIT con otra empresa, no repite los pasos", () => {
    const hecha = { mismoDuenoYaAprobado: true, yaHechaEnArca: true };
    const html = detalle(hecha);
    expect(html).toContain("alcanza con aprobarla");
    expect(html).toContain("Ya está hecha.");
    expect(html).not.toContain("Aceptación de Designación");
    // Aprobada, ya no hace falta decir que alcanza con eso.
    expect(detalle({ ...hecha, aprobada: empresa.avisada })).not.toContain(
      "alcanza con aprobarla",
    );
    // La otra factura con su certificado: el CUIT es suyo, falta autorizarnos.
    const conCertificado = detalle({ mismoDuenoYaAprobado: true });
    expect(conCertificado).toContain("ya usa este CUIT en otra empresa");
    expect(conCertificado).toContain("Aceptación de Designación");
    // Si ARCA la niega hay que volver a mirar los pasos.
    expect(detalle({ ...hecha, conexion: "DENIED" })).toContain(
      "Aceptación de Designación",
    );
  });

  it("sin ninguna explica cuándo aparecen", () => {
    expect(lista([])).toContain("Todavía ninguna empresa eligió");
  });
});

describe("aviso arriba del panel (SISTEMA-207)", () => {
  const aviso = (
    proveedor: Partial<ProveedorFiscal>,
    empresas: EmpresaVinculada[],
  ) =>
    renderToStaticMarkup(
      <AvisoFiscal
        datos={{ proveedor: { ...estado, ...proveedor }, empresas }}
        onAbrir={() => {}}
      />,
    );

  it("cuenta las empresas que esperan", () => {
    expect(aviso({}, [empresa])).toContain(
      "Farmacia Norte te autorizó en ARCA",
    );
    const dos = aviso({}, [empresa, { ...empresa, id: "e2" }]);
    expect(dos).toContain("2 empresas te autorizaron en ARCA");
    expect(dos).toContain("y esperan que las revises");
    // En la de prueba no autorizan a nadie: piden que se arme la conexión.
    expect(aviso({ ambiente: "HOMOLOGATION" }, [empresa])).toContain(
      "Farmacia Norte pidió la conexión de prueba",
    );
  });

  it("avisa si ARCA deja de reconocer a una que facturaba", () => {
    const negada = {
      ...empresa,
      aprobada: empresa.avisada,
      conexion: "DENIED" as const,
    };
    const html = aviso({}, [negada]);
    expect(html).toContain(
      "ARCA no reconoce la autorización de Farmacia Norte",
    );
    expect(html).toContain(": no puede facturar.");
    expect(html).toContain('role="alert"');
    // Con su propio certificado factura igual, y una pausada ya se sabe.
    expect(aviso({}, [{ ...negada, modalidad: "OWN" }])).toBe("");
    expect(
      aviso({}, [
        { ...negada, pausada: { desde: empresa.avisada!.fecha, motivo: null } },
      ]),
    ).toBe("");
  });

  it("no aparece si nadie usa la autorización o está todo bien", () => {
    expect(aviso({ proveedor: null, enUso: null }, [])).toBe("");
    expect(aviso({ enUso: null }, [])).toBe("");
    const conectada = {
      ...empresa,
      aprobada: empresa.avisada,
      conexion: "CONNECTED" as const,
    };
    expect(aviso({}, [conectada])).toBe("");
    expect(aviso({ enUso: null }, [conectada])).toContain(
      "Falta tu certificado",
    );
  });
});

describe("si ARCA responde (SISTEMA-207)", () => {
  it.each<[boolean | null | undefined, string]>([
    [undefined, "Consultando…"],
    [null, "No se pudo consultar"],
    [true, "Responde"],
    [false, "No responde"],
  ])("con %s dice %s", (anda, texto) => {
    expect(
      renderToStaticMarkup(
        <TarjetaDeArca
          ambiente="HOMOLOGATION"
          anda={anda}
          consultando={false}
          onConsultar={() => {}}
        />,
      ),
    ).toContain(`>${texto}<`);
  });
});
