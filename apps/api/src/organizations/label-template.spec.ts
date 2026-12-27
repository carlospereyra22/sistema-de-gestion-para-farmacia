import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import type { PrismaService } from "../prisma/prisma.service";
import { LabelTemplateDto, readLabelTemplate } from "./label-template";
import { OrganizationsService } from "./organizations.service";

const bloque = (tipo: string, extra: object = {}) => ({
  tipo,
  visible: true,
  letra: 100,
  negrita: false,
  alinear: "centro",
  mitad: false,
  destacar: "no",
  ...extra,
});
const oferta = {
  visible: true,
  lugar: "derecha",
  correr: true,
  texto: "OFERTA",
  color: "#facc15",
};
const plantilla = (extra: object = {}) => ({
  bloques: [bloque("nombre"), bloque("precio", { letra: 150 })],
  texto: "Gracias",
  renglones: 2,
  centavos: false,
  logoConNombre: "lado",
  oferta,
  forma: "sello",
  color: "#0f9b8e",
  borde: "corte",
  tipografia: "normal",
  tamano: "mediana",
  medida: { ancho: 50.5, alto: 30, margen: 8, separacion: 2 },
  ...extra,
});
const valida = (input: object) =>
  validateSync(plainToInstance(LabelTemplateDto, input), {
    whitelist: true,
    forbidNonWhitelisted: true,
  }).length === 0;

describe("diseño de la etiqueta", () => {
  it("acepta un diseño completo y lo lee igual", () => {
    expect(valida(plantilla())).toBe(true);
    expect(readLabelTemplate(plantilla())).toEqual(plantilla());
  });
  it.each([
    { bloques: [bloque("nombre"), bloque("nombre")] },
    { bloques: [bloque("costo")] },
    { bloques: [bloque("nombre", { letra: 20 })] },
    { bloques: [bloque("nombre", { color: "rojo" })] },
    { bloques: undefined },
    { texto: "x".repeat(61) },
    { texto: "a\u0000b" },
    { renglones: 0 },
    { borde: "doble" },
    { forma: "estrella" },
    { logoConNombre: "abajo" },
    { oferta: "si" },
    { oferta: { ...oferta, correr: "si" } },
    { oferta: { ...oferta, lugar: "centro" } },
    { oferta: { ...oferta, texto: "x".repeat(21) } },
    { oferta: { ...oferta, color: "red;}" } },
    { color: "red;}" },
    { bloques: [bloque("nombre", { destacar: "neon" })] },
    { tamano: "gigante" },
    { medida: { ancho: 5, alto: 30, margen: 8, separacion: 0 } },
    { medida: undefined },
  ])("rechaza %j", (extra) => {
    expect(valida(plantilla(extra))).toBe(false);
  });
  it("sin configurar o con algo roto, la de siempre", () => {
    for (const roto of [
      null,
      [],
      "x",
      {},
      plantilla({ bloques: [bloque("nombre", { visible: false })] }),
      plantilla({ medida: { ancho: 200, alto: 30, margen: 8, separacion: 0 } }),
    ])
      expect(readLabelTemplate(roto)).toBeNull();
  });
});

const miembro = (...codes: string[]) => ({
  active: true,
  roles: [
    { role: { permissions: codes.map((code) => ({ permission: { code } })) } },
  ],
});

describe("guardar el diseño de la etiqueta", () => {
  const armar = (...permisos: string[]) => {
    const update = jest.fn().mockResolvedValue({});
    const audit = jest.fn().mockResolvedValue({});
    const buscar = jest.fn().mockResolvedValue({ labelTemplate: null });
    const service = new OrganizationsService({
      userOrganization: {
        findUnique: jest.fn().mockResolvedValue(miembro(...permisos)),
      },
      organization: { findUniqueOrThrow: buscar },
      $transaction: jest.fn(async (fn: (tx: object) => Promise<unknown>) =>
        fn({
          $queryRaw: jest.fn().mockResolvedValue([]),
          organization: { update, findUniqueOrThrow: buscar },
          auditLog: { create: audit },
        }),
      ),
    } as unknown as PrismaService);
    return { service, update, audit };
  };
  const dto = (extra: object = {}) =>
    plainToInstance(LabelTemplateDto, plantilla(extra));

  it("lo lee quien ve el catálogo; sin configurar es null", async () => {
    const { service } = armar("CATALOG_READ");
    await expect(service.labelTemplate("a", "org")).resolves.toEqual({
      plantilla: null,
    });
    await expect(
      armar("CASH_READ").service.labelTemplate("a", "org"),
    ).rejects.toThrow("permiso");
  });
  it("lo cambia quien administra el catálogo, con auditoría", async () => {
    const { service, update, audit } = armar("CATALOG_MANAGE");
    await expect(
      service.updateLabelTemplate("a", "org", dto()),
    ).resolves.toEqual({ plantilla: plantilla() });
    expect(update).toHaveBeenCalledWith({
      where: { id: "org" },
      data: { labelTemplate: plantilla() },
    });
    expect(audit).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "LABEL_TEMPLATE_UPDATED",
        organizationId: "org",
        after: plantilla(),
      }),
    });
    const sinPermiso = armar("CATALOG_READ");
    await expect(
      sinPermiso.service.updateLabelTemplate("a", "org", dto()),
    ).rejects.toThrow("permiso");
    expect(sinPermiso.update).not.toHaveBeenCalled();
  });
  it("no guarda una etiqueta vacía ni una que no entra en la hoja", async () => {
    const { service, update } = armar("CATALOG_MANAGE");
    await expect(
      service.updateLabelTemplate("a", "org", dto({ bloques: [] })),
    ).rejects.toThrow("al menos un dato");
    await expect(
      service.updateLabelTemplate(
        "a",
        "org",
        dto({ medida: { ancho: 50, alto: 290, margen: 8, separacion: 0 } }),
      ),
    ).rejects.toThrow("no entra en la hoja");
    expect(update).not.toHaveBeenCalled();
  });
});
