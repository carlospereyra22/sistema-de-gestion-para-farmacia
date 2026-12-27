import { randomBytes, randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import type { ArcaSoap } from "../src/fiscal/arca-soap";
import { createCertificateRequest } from "../src/fiscal/certificate-files";
import type { Firmante } from "../src/fiscal/conexion-fiscal";
import { CredentialVault } from "../src/fiscal/credential-vault";
import { cuitsDelPermiso } from "../src/fiscal/permiso-arca";
import { PermisosArcaService } from "../src/fiscal/permisos-arca.service";
import { PrismaService } from "../src/prisma/prisma.service";
import {
  arcaConAutorizaciones,
  certificadoDeArca,
} from "./support/arca-con-autorizaciones";

const CUIT = "20111111112";
const EMPRESA = "27111111117";
const COMPUTADOR = `${CUIT}/facturacion`;

// SISTEMA-207: un solo permiso de ARCA por certificado, entre todos los procesos.
describe("permiso de acceso de ARCA (base local, ARCA simulada)", () => {
  let app: TestingModule;
  let prisma: PrismaService;
  let solicitud: Awaited<ReturnType<typeof createCertificateRequest>>;
  const vault = new CredentialVault();
  const claveAnterior = process.env.FISCAL_VAULT_KEY;
  const claves: string[] = [];

  beforeAll(async () => {
    process.env.FISCAL_VAULT_KEY = randomBytes(32).toString("hex");
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1", "::1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Sólo base local de desarrollo");
    prisma = app.get(PrismaService);
    await prisma.$connect();
    solicitud = await createCertificateRequest(
      "Proveedor de prueba",
      CUIT,
      "facturacion",
    );
  });
  afterAll(async () => {
    // Sólo las filas de estas pruebas.
    await prisma?.fiscalAccessTicket.deleteMany({
      where: { key: { in: claves } },
    });
    await app?.close();
    if (claveAnterior === undefined) delete process.env.FISCAL_VAULT_KEY;
    else process.env.FISCAL_VAULT_KEY = claveAnterior;
  });

  /** Un certificado nuevo contra su propia ARCA, y procesos que lo usan. */
  async function preparar() {
    const arca = arcaConAutorizaciones();
    arca.autorizar(EMPRESA, COMPUTADOR);
    const clave = `HOMOLOGATION:prueba:${randomUUID()}`;
    claves.push(`${clave}:wsfe`);
    const firmante: Firmante = {
      clave,
      ambiente: "HOMOLOGATION",
      deQuien: "proveedor",
      certificado: certificadoDeArca(solicitud.csr),
      clavePrivada: {
        cifrada: await vault.seal(solicitud.privateKey, clave),
        contexto: clave,
      },
    };
    const proceso = () =>
      new PermisosArcaService(prisma, vault, arca as unknown as ArcaSoap);
    const fila = () =>
      prisma.fiscalAccessTicket.findUniqueOrThrow({
        where: { key: `${clave}:wsfe` },
      });
    return { arca, firmante, proceso, fila };
  }

  it("varios procesos a la vez piden uno solo y usan todos el mismo", async () => {
    const { arca, firmante, proceso, fila } = await preparar();
    const permisos = await Promise.all(
      [proceso(), proceso(), proceso(), proceso(), proceso()].map((uno) =>
        uno.obtener(firmante, "wsfe"),
      ),
    );
    expect(arca.cuantos("loginCms")).toBe(1);
    expect(new Set(permisos.map(({ token }) => token)).size).toBe(1);
    expect([...cuitsDelPermiso(permisos[0]!.token)!]).toEqual([EMPRESA]);
    // Queda cifrado y con el turno libre.
    const guardado = await fila();
    expect(guardado.encryptedTicket).not.toContain(permisos[0]!.token);
    expect(guardado).toMatchObject({ leaseId: null, leaseUntil: null });
    // Otro proceso lo usa sin volver a pedirlo.
    await proceso().obtener(firmante, "wsfe");
    expect(arca.cuantos("loginCms")).toBe(1);
  }, 30_000);

  it("si el proceso que lo pedía se cayó, lo pide otro cuando vence el turno", async () => {
    const { arca, firmante, proceso, fila } = await preparar();
    await prisma.fiscalAccessTicket.create({
      data: {
        key: `${firmante.clave}:wsfe`,
        leaseId: randomUUID(),
        leaseUntil: new Date(Date.now() + 900),
      },
    });
    const empezo = Date.now();
    await proceso().obtener(firmante, "wsfe");
    expect(Date.now() - empezo).toBeGreaterThan(600);
    expect(arca.cuantos("loginCms")).toBe(1);
    expect((await fila()).leaseId).toBeNull();
  }, 30_000);

  it("con un certificado vencido o sin asociar no insiste con ARCA", async () => {
    const { arca, firmante, proceso, fila } = await preparar();
    arca.revocar(EMPRESA, COMPUTADOR);
    const otro = arcaConAutorizaciones();
    const sinAsociar = new PermisosArcaService(
      prisma,
      vault,
      otro as unknown as ArcaSoap,
    );
    await expect(sinAsociar.obtener(firmante, "wsfe")).rejects.toMatchObject({
      arcaFault: expect.stringContaining("coe.notAuthorized"),
    });
    // El segundo intento no llega a ARCA: espera los 15 minutos.
    await expect(sinAsociar.obtener(firmante, "wsfe")).rejects.toThrow(
      "ARCA rechazó la conexión",
    );
    expect(otro.cuantos("loginCms")).toBe(1);
    expect((await fila()).retryAt!.getTime()).toBeGreaterThan(
      Date.now() + 14 * 60_000,
    );
    // Quien ya lo corrigió en ARCA puede volver a probar en el momento.
    otro.autorizar(EMPRESA, COMPUTADOR);
    await sinAsociar.obtener(firmante, "wsfe", { insistir: true });
    expect(await fila()).toMatchObject({ errorCode: null, retryAt: null });
    expect(await proceso().problema(firmante, "wsfe")).toBeNull();
  }, 30_000);

  it("con ARCA caída no borra el permiso que ya tenía", async () => {
    const { arca, firmante, proceso } = await preparar();
    const antes = await proceso().obtener(firmante, "wsfe");
    arca.estado.caida = true;
    const despues = await proceso().obtener(firmante, "wsfe");
    expect(despues.token).toBe(antes.token);
  }, 30_000);

  it("una empresa recién autorizada aparece en el permiso siguiente", async () => {
    const { arca, firmante, proceso } = await preparar();
    const viejo = await proceso().obtener(firmante, "wsfe");
    arca.autorizar("30711111118", COMPUTADOR);
    // ARCA no da otro enseguida: dice desde cuándo.
    const demora = await proceso().renovar(firmante, "wsfe", viejo);
    expect(demora).toHaveProperty("desde");
    expect(arca.cuantos("loginCms")).toBe(1);

    arca.pasoElTiempo();
    await prisma.fiscalAccessTicket.update({
      where: { key: `${firmante.clave}:wsfe` },
      data: { issuedAt: new Date(viejo.emitido.getTime() - 11 * 60_000) },
    });
    const hace11 = await proceso().obtener(firmante, "wsfe");
    const [uno, dos] = await Promise.all([
      proceso().renovar(firmante, "wsfe", hace11),
      proceso().renovar(firmante, "wsfe", hace11),
    ]);
    expect(arca.cuantos("loginCms")).toBe(2);
    for (const nuevo of [uno, dos])
      expect(
        "token" in nuevo && cuitsDelPermiso(nuevo.token)!.has("30711111118"),
      ).toBe(true);
  }, 30_000);

  it("un certificado nuevo nunca usa el permiso del anterior", async () => {
    const { arca, firmante, proceso } = await preparar();
    const viejo = await proceso().obtener(firmante, "wsfe");
    const renovado: Firmante = {
      ...firmante,
      clave: `${firmante.clave}-nuevo`,
      certificado: certificadoDeArca(solicitud.csr),
    };
    claves.push(`${renovado.clave}:wsfe`);
    const nuevo = await proceso().obtener(renovado, "wsfe");
    expect(arca.cuantos("loginCms")).toBe(2);
    expect(nuevo.emitido.getTime()).toBeGreaterThanOrEqual(
      viejo.emitido.getTime(),
    );
  }, 30_000);
});
