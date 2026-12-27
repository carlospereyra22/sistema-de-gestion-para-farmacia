import type { OrganizationsService } from "../organizations/organizations.service";
import type { PrismaService } from "../prisma/prisma.service";
import {
  ArcaConnectionService,
  AutorizacionNegada,
  PermisoDemorado,
  type ArcaAccess,
} from "./arca-connection.service";
import { ArcaSoap } from "./arca-soap";
import type { ConexionFiscal } from "./conexion-fiscal";
import type { CredentialVault } from "./credential-vault";
import type { PermisosArcaService } from "./permisos-arca.service";

describe("homologation point catalog", () => {
  const access = {
    token: "fixture",
    sign: "fixture",
    cuit: "20247237837",
    version: 1,
  };
  const soap = new ArcaSoap();
  const service = new ArcaConnectionService(
    {} as PrismaService,
    {} as OrganizationsService,
    {} as CredentialVault,
    soap,
    {} as PermisosArcaService,
  );
  afterEach(() => jest.restoreAllMocks());
  it("acepta los puntos de CAE de cualquier condición, nunca los de contingencia ni los cerrados", async () => {
    const punto = (
      Nro: string,
      EmisionTipo: string,
      Bloqueado = "N",
      FchBaja = "NULL",
    ) => ({ Nro, EmisionTipo, Bloqueado, FchBaja });
    const call = jest.spyOn(soap, "call").mockResolvedValue({
      ResultGet: {
        PtoVenta: [
          punto("3", "CAE - Monotributo"),
          punto("4", "CAE - Monotributo", "S"),
          punto("5", "CAE - Monotributo", "N", "20260927"),
          punto("6", "CAEA - Monotributo"),
          punto("7", "CAE - Fact. Elect. (RECE) - RI IVA"),
          punto("8", "Controlador fiscal"),
        ],
      },
    });
    expect(
      (await service.points({ ...access, environment: "PRODUCTION" })).map(
        (p) => p.number,
      ),
    ).toEqual([3, 7]);
    expect(call).toHaveBeenCalledWith(
      "wsfe",
      "FEParamGetPtosVenta",
      expect.any(String),
      "PRODUCTION",
    );
    // El asistente muestra también los que no se pueden usar, con el motivo.
    expect((await service.puntos(access)).map((p) => p.number)).toEqual([
      3, 4, 5, 6, 7,
    ]);
  });
  it("only treats explicit 602 as no catalog, never authentication failures", async () => {
    const call = jest.spyOn(soap, "call").mockResolvedValue({
      Errors: { Err: { Code: "602", Msg: "Sin resultados" } },
    });
    expect(await service.points(access)).toEqual([]);
    call.mockResolvedValue({
      Errors: {
        Err: [
          { Code: "602", Msg: "Sin resultados" },
          { Code: "600", Msg: "No autorizado" },
        ],
      },
    });
    await expect(service.points(access)).rejects.toThrow("600");
  });
  it("does not turn blocked/closed/CAEA-only points into an empty manual fallback", async () => {
    const call = jest.spyOn(soap, "call").mockResolvedValue({
      ResultGet: {
        PtoVenta: { Nro: "1", Bloqueado: "S", EmisionTipo: "CAE" },
      },
    });
    await expect(service.points(access)).rejects.toThrow("ninguno");
    call.mockResolvedValue({
      ResultGet: {
        PtoVenta: [
          { Nro: "1", Bloqueado: "N", EmisionTipo: "CAE", FchBaja: "NULL" },
          { Nro: "2", Bloqueado: "N", EmisionTipo: "CAEA" },
        ],
      },
    });
    expect((await service.points(access)).map((p) => p.number)).toEqual([1]);
  });
});

describe("empresa que autorizó al proveedor", () => {
  const CUIT = "20111111112";
  const permiso = (cuits: string[], haceMinutos: number) => ({
    token: Buffer.from(
      `<sso><relations>${cuits.map((c) => `<relation key="${c}" reltype="4"/>`).join("")}</relations></sso>`,
    ).toString("base64"),
    sign: "firma",
    emitido: new Date(Date.now() - haceMinutos * 60_000),
    vence: new Date(Date.now() + 3_600_000),
  });
  const conexion: ConexionFiscal = {
    modo: "DELEGATED",
    ambiente: "HOMOLOGATION",
    cuit: CUIT,
    version: 0,
    comprobada: null,
    vinculo: { id: "vinculo", conectado: false, negadaEl: null },
    firmante: {
      clave: "HOMOLOGATION:proveedor:uno",
      ambiente: "HOMOLOGATION",
      deQuien: "proveedor",
      certificado: "",
      clavePrivada: { cifrada: "", contexto: "" },
    },
  };
  function armar() {
    const tx = {
      fiscalLink: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      auditLog: { create: jest.fn() },
    };
    const prisma = {
      $transaction: jest.fn((hacer: (cliente: typeof tx) => unknown) =>
        hacer(tx),
      ),
    };
    const permisos = { obtener: jest.fn(), renovar: jest.fn() };
    const soap = { call: jest.fn() };
    const service = new ArcaConnectionService(
      prisma as unknown as PrismaService,
      {} as OrganizationsService,
      { provider: () => "AES256_GCM" } as CredentialVault,
      soap as unknown as ArcaSoap,
      permisos as unknown as PermisosArcaService,
    );
    return { tx, prisma, permisos, soap, service };
  }
  const acceso = (conectado: boolean): ArcaAccess => ({
    token: "ficha",
    sign: "firma",
    cuit: CUIT,
    version: 0,
    vinculo: { id: "vinculo", organizationId: "org", conectado },
  });

  it("usa el permiso guardado si ya incluye a la empresa", async () => {
    const { permisos, service } = armar();
    permisos.obtener.mockResolvedValue(permiso([CUIT, "30999999995"], 300));
    const access = await service.abrir(conexion, "org");
    expect(access).toMatchObject({
      cuit: CUIT,
      signer: "HOMOLOGATION:proveedor:uno",
      vinculo: { id: "vinculo", organizationId: "org", conectado: false },
    });
    expect(permisos.renovar).not.toHaveBeenCalled();
  });

  it("al verificar pide uno nuevo; si ARCA no lo da, sigue con el que sirve", async () => {
    const { permisos, service } = armar();
    const guardado = permiso([CUIT], 300);
    permisos.obtener.mockResolvedValue(guardado);
    // La empresa la sacó hace un rato: el permiso nuevo ya no la trae.
    const sinLaEmpresa = permiso([], 0);
    permisos.renovar.mockResolvedValueOnce(sinLaEmpresa);
    const verificar = async () =>
      (await service.abrir(conexion, "org", { reciente: true })).token;
    expect(await verificar()).toBe(sinLaEmpresa.token);
    permisos.renovar.mockResolvedValueOnce({ desde: new Date() });
    expect(await verificar()).toBe(guardado.token);
    permisos.renovar.mockRejectedValueOnce(new Error("ARCA no responde"));
    expect(await verificar()).toBe(guardado.token);
  });

  it("si el permiso es anterior a la autorización pide otro, o dice cuándo probar", async () => {
    const { permisos, service } = armar();
    permisos.obtener.mockResolvedValue(permiso([], 300));
    const nuevo = permiso([CUIT], 0);
    permisos.renovar.mockResolvedValueOnce(nuevo);
    expect(
      (await service.abrir(conexion, "org", { reciente: true })).token,
    ).toBe(nuevo.token);
    // 15:05 UTC son las 12:05 en Argentina.
    permisos.renovar.mockResolvedValueOnce({
      desde: new Date("2026-12-26T15:05:00Z"),
    });
    const demorado = service.abrir(conexion, "org", { reciente: true });
    await expect(demorado).rejects.toBeInstanceOf(PermisoDemorado);
    await expect(demorado).rejects.toThrow("después de las 12:05");
  });

  it("al facturar no renueva a cada rato: deja que conteste ARCA", async () => {
    const { permisos, service } = armar();
    permisos.obtener.mockResolvedValue(permiso([], 5));
    await service.abrir(conexion, "org");
    expect(permisos.renovar).not.toHaveBeenCalled();
    permisos.obtener.mockResolvedValue(permiso([], 61));
    permisos.renovar.mockResolvedValue({ desde: new Date() });
    await service.abrir(conexion, "org");
    expect(permisos.renovar).toHaveBeenCalledTimes(1);
  });

  it("si ARCA contesta que no la autorizó, queda negada y auditada", async () => {
    const { tx, soap, service } = armar();
    soap.call.mockResolvedValue({
      Errors: {
        Err: {
          Code: "600",
          Msg: `ValidacionDeToken: No aparecio CUIT en lista de relaciones: ${CUIT}`,
        },
      },
    });
    await expect(service.puntos(acceso(true))).rejects.toBeInstanceOf(
      AutorizacionNegada,
    );
    expect(tx.fiscalLink.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          connection: "DENIED",
          checkCode: "NEGADA",
        }),
      }),
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "ARCA_NIEGA" }),
    });
  });

  it("con el certificado de la empresa explica qué autorizar y no toca el vínculo", async () => {
    const { prisma, soap, service } = armar();
    soap.call.mockResolvedValue({
      Errors: {
        Err: {
          Code: "600",
          Msg: `ValidacionDeToken: No aparecio CUIT en lista de relaciones: ${CUIT}`,
        },
      },
    });
    const propio = { ...acceso(true), vinculo: undefined };
    const error = await service.puntos(propio).catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(AutorizacionNegada);
    expect((error as Error).message).toContain("no reconoce tu certificado");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("un corte o un permiso vencido nunca se toman como autorización revocada", async () => {
    const { prisma, soap, service } = armar();
    soap.call.mockRejectedValueOnce(new Error("No se pudo consultar ARCA."));
    await expect(service.puntos(acceso(true))).rejects.toThrow("consultar");
    soap.call.mockResolvedValueOnce({
      Errors: { Err: { Code: "600", Msg: "ValidacionDeToken: Token vencido" } },
    });
    await expect(service.puntos(acceso(true))).rejects.not.toBeInstanceOf(
      AutorizacionNegada,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("anota la conexión la primera vez, aunque todavía no tenga puntos", async () => {
    const { tx, prisma, soap, service } = armar();
    soap.call.mockResolvedValue({
      Errors: { Err: { Code: "602", Msg: "Sin resultados" } },
    });
    const access = acceso(false);
    expect(await service.puntos(access)).toEqual([]);
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "ARCA_RECONOCE" }),
    });
    await service.puntos(access);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});
