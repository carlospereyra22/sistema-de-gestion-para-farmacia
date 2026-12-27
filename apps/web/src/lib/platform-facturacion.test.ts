import type {
  CertificadoDelProveedor,
  EmpresaVinculada,
  ProveedorFiscal,
} from "@gestion/contracts";
import { describe, expect, it } from "vitest";
import {
  avisosDelProveedor,
  filtrarEmpresas,
  motivoObligatorio,
  pasoDelCertificado,
  porDueno,
  situacionDe,
} from "./platform-facturacion";
import { textoDeVencimiento } from "./vencimiento-de-certificado";

const AHORA = Date.parse("2026-12-26T15:00:00Z");
const enDias = (dias: number) =>
  new Date(AHORA + dias * 86_400_000).toISOString();

const certificado = (
  cambios: Partial<CertificadoDelProveedor> = {},
): CertificadoDelProveedor => ({
  id: "c1",
  alias: "facturacion",
  estado: "ACTIVE",
  huella: "ab",
  vence: enDias(400),
  creado: enDias(-5),
  activado: enDias(-4),
  retirado: null,
  ...cambios,
});
const proveedor = (
  cambios: Partial<ProveedorFiscal> = {},
): ProveedorFiscal => ({
  ambiente: "PRODUCTION",
  puedeGuardarClaves: true,
  proveedor: { cuit: "20111111112", nombre: "Ana Pérez" },
  frenado: null,
  enUso: certificado(),
  preparado: null,
  anteriores: [],
  problema: null,
  ...cambios,
});
const CUIT = "30711111118";
const empresa = (
  cambios: Partial<EmpresaVinculada> = {},
): EmpresaVinculada => ({
  id: "e1",
  organizationId: "o1",
  empresa: "Farmacia Norte",
  duenos: [{ id: "d1", nombre: "Ana Pérez" }],
  cuit: CUIT,
  razonSocial: "Farmacia Norte SRL",
  condicionIva: "MONOTAX",
  modalidad: "DELEGATED",
  proveedorAnterior: false,
  avisada: null,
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
  ...cambios,
});
const avisada = { cuit: CUIT, fecha: enDias(-1) };
const aprobada = { cuit: CUIT, fecha: enDias(-1) };

describe("certificado con el que se firma (SISTEMA-207)", () => {
  it("dice cuánto falta para que venza", () => {
    expect(textoDeVencimiento(enDias(40), AHORA)).toBe(
      "Vence el 04/02/2027, en 40 días.",
    );
    expect(textoDeVencimiento(enDias(1), AHORA)).toBe(
      "Vence mañana (27/12/2026).",
    );
    expect(textoDeVencimiento(enDias(-2), AHORA)).toBe("Venció el 24/12/2026.");
  });

  it("no avisa nada si está todo bien o todavía no se usa", () => {
    expect(avisosDelProveedor(proveedor(), AHORA)).toEqual([]);
    expect(
      avisosDelProveedor(proveedor({ proveedor: null, enUso: null }), AHORA),
    ).toEqual([]);
  });

  it.each<[string, Partial<ProveedorFiscal>, string, "rose" | "amber"]>([
    [
      "frenada",
      { frenado: { desde: enDias(-1), motivo: "Se perdió la notebook." } },
      "La facturación con autorización está frenada",
      "rose",
    ],
    [
      "ARCA no da acceso",
      { problema: { detalle: "Certificado revocado.", desde: enDias(-1) } },
      "ARCA no le da acceso a tu certificado",
      "rose",
    ],
    ["sin certificado", { enUso: null }, "Falta tu certificado", "amber"],
    [
      "vencido",
      { enUso: certificado({ vence: enDias(-1) }) },
      "Tu certificado venció",
      "rose",
    ],
    [
      "por vencer",
      { enUso: certificado({ vence: enDias(30) }) },
      "Tu certificado está por vencer",
      "amber",
    ],
  ])("avisa si está %s", (_caso, cambios, titulo, tono) => {
    expect(avisosDelProveedor(proveedor(cambios), AHORA)).toEqual([
      expect.objectContaining({ titulo, tono }),
    ]);
  });

  it("sabe en qué paso está el certificado nuevo", () => {
    expect(pasoDelCertificado(null)).toBe("SOLICITUD");
    expect(pasoDelCertificado(certificado({ estado: "REQUESTED" }))).toBe(
      "CARGAR",
    );
    expect(pasoDelCertificado(certificado({ estado: "READY" }))).toBe("PROBAR");
  });
});

describe("empresas que autorizaron (SISTEMA-207)", () => {
  it.each<[string, Partial<EmpresaVinculada>, string, string]>([
    ["no avisó", {}, "ESPERA", "Todavía no avisó"],
    ["avisó", { avisada }, "REVISAR", "Para revisar"],
    [
      "tiene algo para corregir",
      { nota: "Falta la constancia." },
      "ESPERA",
      "Tiene que corregir",
    ],
    [
      "aprobada y ARCA no contestó",
      { avisada, aprobada },
      "PROBLEMA",
      "Falta que ARCA la reconozca",
    ],
    [
      "ARCA la negó",
      { aprobada, conexion: "DENIED" },
      "PROBLEMA",
      "ARCA no la reconoce",
    ],
    [
      "conectada",
      { aprobada, conexion: "CONNECTED" },
      "CONECTADA",
      "Conectada",
    ],
    [
      "cambió de CUIT",
      { aprobada: { ...aprobada, cuit: "20222222223" }, conexion: "CONNECTED" },
      "PROBLEMA",
      "Cambió de CUIT",
    ],
    [
      "cambió de CUIT y volvió a avisar",
      { avisada, aprobada: { ...aprobada, cuit: "20222222223" } },
      "REVISAR",
      "Para revisar",
    ],
    [
      "pausada, aunque esté conectada",
      {
        aprobada,
        conexion: "CONNECTED",
        pausada: { desde: enDias(-1), motivo: "Pidió la baja." },
      },
      "PAUSADA",
      "Pausada",
    ],
  ])("si %s", (_caso, cambios, situacion, texto) => {
    expect(situacionDe(empresa(cambios))).toMatchObject({ situacion, texto });
  });

  it("aclara cuándo una conectada todavía no factura con la autorización", () => {
    const conectada = { aprobada, conexion: "CONNECTED" } as const;
    expect(
      situacionDe(empresa({ ...conectada, modalidad: "OWN" })).detalle,
    ).toContain("su propio certificado");
    expect(situacionDe(empresa(conectada)).detalle).toContain(
      "elegir el punto de venta",
    );
    expect(
      situacionDe(empresa({ ...conectada, sucursalesFacturando: 2 })).detalle,
    ).toBe("Factura en 2 sucursales.");
  });

  it("en la ARCA de prueba no habla de pasos que ahí no existen", () => {
    const detalle = (cambios: Partial<EmpresaVinculada>) =>
      situacionDe(empresa(cambios), "HOMOLOGATION").detalle;
    expect(detalle({})).toContain("todavía no pidió la conexión");
    expect(detalle({ avisada })).toMatch(/^Pidió la conexión de prueba el /);
    expect(detalle({ aprobada, conexion: "CONNECTED" })).toBe(
      "Le falta elegir el punto de venta.",
    );
  });

  it("junta las del mismo dueño y pone primero lo que hay que atender", () => {
    const ana = { id: "d1", nombre: "Ana Pérez" };
    const luis = { id: "d2", nombre: "Luis Gómez" };
    const eva = { id: "d3", nombre: "Eva Ríos" };
    const grupos = porDueno([
      empresa({ id: "1", empresa: "Norte", duenos: [ana] }),
      empresa({
        id: "2",
        empresa: "Kiosco",
        duenos: [eva],
        aprobada,
        conexion: "CONNECTED",
      }),
      empresa({ id: "3", empresa: "Sur", duenos: [luis] }),
      // Socios de las dos: las tres van juntas.
      empresa({ id: "4", empresa: "Este", duenos: [luis, ana], avisada }),
    ]);
    expect(
      grupos.map(({ duenos, empresas }) => [
        duenos,
        empresas.map(({ empresa: nombre }) => nombre),
      ]),
    ).toEqual([
      ["Ana Pérez y Luis Gómez", ["Este", "Norte", "Sur"]],
      ["Eva Ríos", ["Kiosco"]],
    ]);
  });

  it("busca por nombre, dueño o CUIT y filtra por estado", () => {
    const lista = [
      empresa({ id: "1", avisada }),
      empresa({
        id: "2",
        empresa: "Pañalera Ñandú",
        razonSocial: "Eva Ríos",
        cuit: "27222222224",
        duenos: [{ id: "d3", nombre: "Eva Ríos" }],
      }),
    ];
    const ids = (...pedido: ["TODAS" | "REVISAR", string]) =>
      filtrarEmpresas(lista, ...pedido).map(({ id }) => id);
    expect(ids("TODAS", "")).toEqual(["1", "2"]);
    expect(ids("TODAS", "panalera")).toEqual(["2"]);
    expect(ids("TODAS", "ríos")).toEqual(["2"]);
    expect(ids("TODAS", "30-71111111-8")).toEqual(["1"]);
    expect(ids("REVISAR", "")).toEqual(["1"]);
    expect(ids("REVISAR", "ríos")).toEqual([]);
  });

  it("pide el motivo cuando no hay con qué comprobar el CUIT", () => {
    const constancia = {
      id: "f",
      nombre: "constancia.pdf",
      cuit: CUIT,
      tamano: 1,
      fecha: enDias(-1),
    };
    expect(motivoObligatorio(empresa())).toBe("SIN_CONSTANCIA");
    expect(
      motivoObligatorio(
        empresa({ constancias: [{ ...constancia, cuit: "20222222223" }] }),
      ),
    ).toBe("SIN_CONSTANCIA");
    expect(
      motivoObligatorio(empresa({ constancias: [constancia] })),
    ).toBeNull();
    expect(
      motivoObligatorio(empresa({ mismoDuenoYaAprobado: true })),
    ).toBeNull();
    expect(
      motivoObligatorio(
        empresa({ constancias: [constancia], otroDueno: "Farmacia Sur" }),
      ),
    ).toBe("OTRO_DUENO");
    // La de prueba no da constancia, pero el CUIT de otro dueño se explica igual.
    expect(motivoObligatorio(empresa(), "HOMOLOGATION")).toBeNull();
    expect(
      motivoObligatorio(empresa({ otroDueno: "Farmacia Sur" }), "HOMOLOGATION"),
    ).toBe("OTRO_DUENO");
  });
});
