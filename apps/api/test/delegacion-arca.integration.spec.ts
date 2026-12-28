import { randomBytes, randomUUID } from "node:crypto";
import type {
  AmbienteFiscal,
  EmpresaVinculada,
  ProveedorFiscal,
  PuntosDeLaEmpresa,
  SeriesDeLaSucursal,
  VinculoArca,
} from "@gestion/contracts";
import { hash } from "@node-rs/argon2";
import { ArcaSoap } from "../src/fiscal/arca-soap";
import { VinculosFiscalesService } from "../src/fiscal/vinculos-fiscales.service";
import { createPlatformAdmin } from "../src/platform/platform-admin.commands";
import { totpCode, totpStep } from "../src/platform/totp";
import {
  arcaConAutorizaciones,
  certificadoDeArca,
} from "./support/arca-con-autorizaciones";
import { startHttpApp, type HttpApp } from "./support/http-app";

/** Un CUIT de prueba con su dígito verificador. */
const cuit = (diez: string) => {
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const resto =
    11 -
    (pesos.reduce((suma, peso, i) => suma + Number(diez[i]) * peso, 0) % 11);
  return diez + (resto === 11 ? 0 : resto === 10 ? 9 : resto);
};
const PROVEEDOR = cuit("2011111111");
const COMPUTADOR = `${PROVEEDOR}/facturacion`;

type Empresa = Awaited<ReturnType<typeof empresa>>;
let http: HttpApp;
let admin: string;
const arca = arcaConAutorizaciones();

/** Un pedido que tiene que salir bien; devuelve la respuesta. */
async function pedir<T>(
  path: string,
  token: string,
  body?: object,
  method?: string,
): Promise<T> {
  const response = await http.request(path, token, body, method);
  const texto = await response.text();
  if (!response.ok) throw new Error(`${path} → ${response.status} ${texto}`);
  return JSON.parse(texto) as T;
}
/** Un pedido que tiene que fallar; devuelve con qué. */
async function falla(
  path: string,
  token: string,
  body?: object,
  method?: string,
) {
  const response = await http.request(path, token, body, method);
  const { message, code } = (await response.json()) as {
    message: string;
    code: string;
  };
  return { status: response.status, message, code };
}

/** Una empresa dada de alta desde el panel, con su dueño ya adentro. */
async function empresa(datos: {
  nombre: string;
  cuit: string;
  condicion?: string;
  dueno?: { email: string; token: string };
}) {
  const email = datos.dueno?.email ?? `${randomUUID()}@example.invalid`;
  const creada = await pedir<{ id: string; temporaryPassword: string }>(
    "/platform/organizations",
    admin,
    {
      organizationName: datos.nombre,
      branchName: "Central",
      ownerEmail: email,
      trialDays: 14,
      ...(datos.dueno ? { usarCuentaExistente: true } : {}),
    },
  );
  await http.db.user.update({
    where: { email },
    data: { mustChangePassword: false },
  });
  const token =
    datos.dueno?.token ?? (await http.login(email, creada.temporaryPassword));
  const branch = await http.db.branch.findFirstOrThrow({
    where: { organizationId: creada.id },
  });
  const duenoId = (await http.db.user.findUniqueOrThrow({ where: { email } }))
    .id;
  await http.db.priceList.create({
    data: { organizationId: creada.id, name: "Precio general" },
  });
  const caja = await http.db.cashRegister.create({
    data: { branchId: branch.id, name: "Caja" },
  });
  const sesion = await http.db.cashSession.create({
    data: {
      cashRegisterId: caja.id,
      openedById: duenoId,
      openingAmountMinor: 0n,
    },
  });
  const base = `/organizations/${creada.id}`;
  const perfil = (cambios: object = {}) =>
    pedir(
      `${base}/fiscal-profile`,
      token,
      {
        legalName: `${datos.nombre} SRL`,
        cuit: datos.cuit,
        vatCondition: datos.condicion ?? "MONOTAX",
        address: "Calle 123",
        city: "Posadas",
        province: "Misiones",
        postalCode: "3300",
        grossIncomeId: "901-123456-7",
        activityStart: "2020-01-01",
        ...cambios,
      },
      "PATCH",
    );
  await perfil();
  return {
    id: creada.id,
    nombre: datos.nombre,
    cuit: datos.cuit,
    email,
    token,
    duenoId,
    branchId: branch.id,
    base,
    perfil,
    arca: `${base}/vinculo-arca`,
    vender: (fiscalEnvironment: AmbienteFiscal = "PRODUCTION") =>
      pedir<{ id: string }>(`${base}/branches/${branch.id}/sales`, token, {
        documentType: "INVOICE",
        fiscalEnvironment,
        ...(fiscalEnvironment === "PRODUCTION"
          ? { confirmProduction: true }
          : { confirmHomologation: true }),
        clientOperationId: randomUUID(),
        fiscalOptions: { recipient: "FINAL_CONSUMER", voucherType: 11 },
        items: [
          { description: "Consulta", unitPriceMinor: 150000, quantity: 1 },
        ],
        payments: [
          { method: "CASH", amountMinor: 150000, cashSessionId: sesion.id },
        ],
      }),
    /** Vuelve a intentar la factura de una venta, como la cola. */
    reintentar: (saleId: string) =>
      pedir(
        `${base}/branches/${branch.id}/sales/${saleId}/invoice/process`,
        token,
        {},
      ),
    vinculo: () => pedir<VinculoArca>(`${base}/vinculo-arca`, token),
  };
}

const enElPanel = async (una: Empresa) => {
  const lista = await pedir<EmpresaVinculada[]>(
    "/platform/arca/empresas",
    admin,
  );
  return lista.find(({ organizationId }) => organizationId === una.id)!;
};

/** Pasan unos minutos: ARCA ya da otro permiso y el guardado quedó viejo. */
async function pasan(minutos: number) {
  arca.pasoElTiempo();
  await http.db
    .$executeRaw`UPDATE "FiscalAccessTicket" SET "issuedAt" = "issuedAt" - make_interval(mins => ${minutos}::int), "retryAt" = NULL`;
}

/** El trámite completo hasta que ARCA la reconoce. */
async function autorizada(una: Empresa) {
  await pedir(`${una.arca}/modalidad`, una.token, { modo: "DELEGATED" });
  arca.autorizar(una.cuit, COMPUTADOR);
  await pedir(`${una.arca}/aviso`, una.token, {});
  await http.app
    .get(VinculosFiscalesService)
    .subirConstancia(
      una.duenoId,
      una.id,
      "constancia.pdf",
      Buffer.from("%PDF-1.4 F3283/E"),
    );
  const { id } = await enElPanel(una);
  await pasan(5);
  await pedir(`/platform/arca/empresas/${id}/aprobar`, admin, {
    cuit: una.cuit,
  });
  return id;
}

/** Punto creado en ARCA, asignado a la sucursal y activado. */
async function facturando(una: Empresa, punto: number) {
  arca.crearPunto(una.cuit, punto);
  await pedir(
    `${una.arca}/puntos/${una.branchId}`,
    una.token,
    { punto, exclusivo: true },
    "PUT",
  );
  await pedir(`${una.base}/fiscal-production/activate`, una.token, {
    branchId: una.branchId,
    point: punto,
    exclusive: true,
  });
}

const facturaDe = (
  saleId: string,
  environment: AmbienteFiscal = "PRODUCTION",
) =>
  http.db.fiscalDocument.findFirstOrThrow({
    where: { sourceSaleId: saleId, environment },
    include: { attempts: { orderBy: { sequence: "asc" } } },
  });

// SISTEMA-207: la empresa autoriza al proveedor y factura con su propio CUIT.
describe("facturar con la autorización en ARCA (API completa, esquema aislado, ARCA simulada)", () => {
  const variables = [
    "FISCAL_VAULT_KEY",
    "FISCAL_PRODUCTION_ISSUANCE",
    "FISCAL_RECOVERY_VERIFIED",
    "FISCAL_LOCAL_TESTING",
  ] as const;
  const anteriores = variables.map((nombre) => process.env[nombre]);
  let norte: Empresa;
  let sur: Empresa;

  beforeAll(async () => {
    process.env.FISCAL_VAULT_KEY = randomBytes(32).toString("hex");
    process.env.FISCAL_PRODUCTION_ISSUANCE = "enabled";
    process.env.FISCAL_RECOVERY_VERIFIED = "yes";
    delete process.env.FISCAL_LOCAL_TESTING;
    // Nada de esto sale a internet: toda llamada va a la ARCA simulada.
    http = await startHttpApp("delegacion_arca", [
      { provide: ArcaSoap, useValue: arca },
    ]);
    const password = "clave-de-plataforma-1234";
    const email = `${randomUUID()}@example.invalid`;
    await createPlatformAdmin(http.db, email, await hash(password));
    admin = await http.login(email, password);
    const { secret } = await pedir<{ secret: string }>(
      "/platform/totp/enroll",
      admin,
      {},
    );
    await pedir("/platform/totp/confirm", admin, {
      code: totpCode(secret, totpStep(new Date())),
    });
  }, 120_000);

  afterAll(async () => {
    await http?.close();
    variables.forEach((nombre, i) => {
      if (anteriores[i] === undefined) delete process.env[nombre];
      else process.env[nombre] = anteriores[i];
    });
  });

  it("el certificado del proveedor se genera, se prueba con ARCA y recién ahí se usa", async () => {
    // Sin proveedor cargado una empresa todavía no puede elegir la autorización.
    norte = await empresa({
      nombre: "Farmacia Norte",
      cuit: cuit("2711111111"),
    });
    expect(
      await falla(`${norte.arca}/modalidad`, norte.token, {
        modo: "DELEGATED",
      }),
    ).toMatchObject({ status: 409 });

    await pedir(
      "/platform/arca/proveedor",
      admin,
      { cuit: PROVEEDOR, nombre: "Proveedor de prueba" },
      "PUT",
    );
    const { preparado } = await pedir<ProveedorFiscal>(
      "/platform/arca/certificados",
      admin,
      { alias: "facturacion" },
    );
    const ruta = `/platform/arca/certificados/${preparado!.id}`;
    const { csr } = await pedir<{ csr: string }>(`${ruta}/solicitud`, admin);
    const cargado = await pedir<ProveedorFiscal>(`${ruta}/archivo`, admin, {
      certificado: certificadoDeArca(csr),
    });
    expect(cargado).toMatchObject({
      ambiente: "PRODUCTION",
      enUso: null,
      preparado: { estado: "READY", alias: "facturacion" },
    });
    // Todavía no se asoció el servicio en ARCA: no se puede poner en uso.
    expect(await falla(`${ruta}/activar`, admin, {})).toMatchObject({
      status: 422,
      code: "ARCA_RECHAZO",
    });
    arca.autorizar(PROVEEDOR, COMPUTADOR);
    expect(
      await pedir<ProveedorFiscal>(`${ruta}/activar`, admin, {}),
    ).toMatchObject({ preparado: null, enUso: { estado: "ACTIVE" } });
    // El padrón se autoriza aparte: sin él se factura igual, pero no se ofrece.
    expect(await pedir(`${ruta}/probar`, admin, {})).toEqual({
      autorizados: 1,
      faltan: [],
      padron: false,
    });
    expect((await norte.vinculo()).buscaEnArca).toBe(false);
    const padron = `/organizations/${norte.id}/fiscal/padron`;
    expect(await pedir(padron, norte.token)).toEqual({ disponible: false });
    arca.autorizarPadron(COMPUTADOR);
    expect(await pedir(`${ruta}/probar`, admin, {})).toMatchObject({
      padron: true,
    });
    // Aunque el permiso guardado sirva, si ARCA no contesta lo dice.
    arca.estado.caida = true;
    expect(await falla(`${ruta}/probar`, admin, {})).toMatchObject({
      status: 422,
      code: "ARCA_SIN_RESPUESTA",
    });
    arca.estado.caida = false;
    // Lo mismo decide el botón al cargar un cliente (SISTEMA-218).
    expect(await pedir(padron, norte.token)).toEqual({ disponible: true });
    expect(await norte.vinculo()).toMatchObject({
      buscaEnArca: true,
      sistemaDelPunto: "Factura electrónica - Monotributo - Web Services",
      certificadoPedido: false,
      prueba: null,
    });
    // La clave queda cifrada y no sale por ninguna ruta.
    const guardado = await http.db.fiscalProviderCertificate.findFirstOrThrow();
    expect(guardado.encryptedPrivateKey).toContain("AES256_GCM");
    expect(JSON.stringify(cargado)).not.toContain("PRIVATE KEY");
  }, 60_000);

  it("dos farmacias con el mismo firmante y el mismo punto facturan cada una con su CUIT", async () => {
    sur = await empresa({ nombre: "Farmacia Sur", cuit: cuit("3071111111") });
    await autorizada(norte);
    // Avisar no habilita nada: hasta aprobarla no se puede ni preguntar a ARCA.
    await pedir(`${sur.arca}/modalidad`, sur.token, { modo: "DELEGATED" });
    await pedir(`${sur.arca}/aviso`, sur.token, {});
    expect(await falla(`${sur.arca}/verificar`, sur.token, {})).toMatchObject({
      status: 400,
      message: expect.stringContaining("Todavía no está aprobada"),
    });
    await autorizada(sur);
    for (const una of [norte, sur])
      expect((await una.vinculo()).autorizacion).toMatchObject({
        conexion: "CONNECTED",
        control: { resultado: "CONECTADA" },
      });

    await facturando(norte, 3);
    await facturando(sur, 3);
    for (const una of [norte, sur]) {
      const factura = await facturaDe((await una.vender()).id);
      expect(factura).toMatchObject({
        status: "AUTHORIZED",
        issuerCuit: una.cuit,
        point: 3,
        number: 1,
      });
      // Quedó anotado con qué certificado se firmó.
      expect(factura.attempts[0]!.signer).toContain("PRODUCTION:proveedor:");
      // ARCA la recibió por la empresa, firmada por el proveedor.
      expect(arca.pedidos).toContainEqual({
        operacion: "FECAESolicitar",
        cuit: una.cuit,
        computador: COMPUTADOR,
      });
    }
    expect(
      arca.pedidos.some(
        ({ operacion, cuit: por }) =>
          operacion === "FECAESolicitar" && por === PROVEEDOR,
      ),
    ).toBe(false);
  }, 60_000);

  it("si ARCA todavía no la muestra dice cuándo volver a probar, y no la da por negada", async () => {
    const nueva = await empresa({
      nombre: "Farmacia Nueva",
      cuit: cuit("3072222222"),
    });
    await pedir(`${nueva.arca}/modalidad`, nueva.token, { modo: "DELEGATED" });
    await pedir(`${nueva.arca}/aviso`, nueva.token, {});
    const { id } = await enElPanel(nueva);
    // Sin constancia ni motivo no se aprueba.
    expect(
      await falla(`/platform/arca/empresas/${id}/aprobar`, admin, {
        cuit: nueva.cuit,
      }),
    ).toMatchObject({
      status: 400,
      message: expect.stringContaining("Falta la constancia"),
    });
    // Se devuelve con lo que falta y la empresa lo lee.
    await pedir(`/platform/arca/empresas/${id}/corregir`, admin, {
      nota: "La constancia es de otra empresa.",
    });
    expect((await nueva.vinculo()).autorizacion).toMatchObject({
      avisada: null,
      nota: "La constancia es de otra empresa.",
    });
    await pedir(`${nueva.arca}/aviso`, nueva.token, {});
    arca.autorizar(nueva.cuit, COMPUTADOR);
    // El permiso guardado es de recién: ARCA no da otro enseguida.
    await http.db.fiscalAccessTicket.updateMany({
      data: { issuedAt: new Date() },
    });
    await pedir(`/platform/arca/empresas/${id}/aprobar`, admin, {
      cuit: nueva.cuit,
      motivo: "La dueña mostró la constancia en el local.",
    });
    expect((await nueva.vinculo()).autorizacion).toMatchObject({
      conexion: "PENDING",
      control: {
        resultado: "ESPERAR",
        detalle: expect.stringMatching(
          /Volvé a probar después de las \d\d:\d\d\.$/,
        ),
      },
    });
    await pasan(3);
    const { autorizacion } = await pedir<VinculoArca>(
      `${nueva.arca}/verificar`,
      nueva.token,
      {},
    );
    expect(autorizacion).toMatchObject({ conexion: "CONNECTED", nota: null });
  }, 60_000);

  it("otra empresa del mismo dueño y CUIT no repite el trámite, y usa otro punto", async () => {
    const segunda = await empresa({
      nombre: "Pañalera Norte",
      cuit: norte.cuit,
      dueno: norte,
    });
    // Los datos ya cargados se ofrecen para copiar.
    expect(
      await pedir(`${segunda.arca}/otras-empresas`, segunda.token),
    ).toMatchObject([
      {
        id: norte.id,
        cuit: norte.cuit,
        razonSocial: "Farmacia Norte SRL",
        domicilio: "Calle 123",
        localidad: "Posadas",
        provincia: "Misiones",
        codigoPostal: "3300",
      },
    ]);
    await pedir(`${segunda.arca}/modalidad`, segunda.token, {
      modo: "DELEGATED",
    });
    expect((await segunda.vinculo()).mismoCuitYaAutorizado).toEqual({
      empresa: "Farmacia Norte",
    });
    const { id, ...enPanel } = await enElPanel(segunda);
    expect(enPanel).toMatchObject({
      mismoDuenoYaAprobado: true,
      yaHechaEnArca: true,
    });
    // Sin constancia: el mismo dueño ya lo tiene aprobado.
    await pedir(`/platform/arca/empresas/${id}/aprobar`, admin, {
      cuit: segunda.cuit,
    });
    const puntos = await pedir<PuntosDeLaEmpresa>(
      `${segunda.arca}/puntos`,
      segunda.token,
    );
    expect(puntos.puntos).toMatchObject([
      { numero: 3, sirve: true, enOtraEmpresa: true, sucursalId: null },
    ]);
    expect(puntos.porCrear).toMatchObject([
      {
        numero: 4,
        sistema: "Factura electrónica - Monotributo - Web Services",
      },
    ]);
    const asignar = (punto: number) =>
      [
        `${segunda.arca}/puntos/${segunda.branchId}`,
        segunda.token,
        { punto, exclusivo: true },
        "PUT",
      ] as const;
    expect(await falla(...asignar(3))).toMatchObject({
      status: 409,
      message: expect.stringContaining("ya está en uso"),
    });
    await facturando(segunda, 4);
    expect(await facturaDe((await segunda.vender()).id)).toMatchObject({
      status: "AUTHORIZED",
      issuerCuit: norte.cuit,
      point: 4,
      number: 1,
    });

    // Un mismo CUIT tiene una sola condición frente al IVA.
    const tercera = await empresa({
      nombre: "Veterinaria Norte",
      cuit: norte.cuit,
      condicion: "EXEMPT",
      dueno: norte,
    });
    await pedir(`${tercera.arca}/modalidad`, tercera.token, {
      modo: "DELEGATED",
    });
    await pedir(
      `/platform/arca/empresas/${(await enElPanel(tercera)).id}/aprobar`,
      admin,
      { cuit: tercera.cuit },
    );
    arca.crearPunto(tercera.cuit, 5, "CAE - Exento en IVA");
    await pedir(
      `${tercera.arca}/puntos/${tercera.branchId}`,
      tercera.token,
      { punto: 5, exclusivo: true },
      "PUT",
    );
    expect(
      await falla(`${tercera.base}/fiscal-production/activate`, tercera.token, {
        branchId: tercera.branchId,
        point: 5,
        exclusive: true,
      }),
    ).toMatchObject({
      status: 409,
      message: expect.stringContaining("otra condición frente al IVA"),
    });
  }, 60_000);

  it("si otro dueño carga ese CUIT queda frenado hasta revisarlo", async () => {
    const ajena = await empresa({ nombre: "Farmacia Ajena", cuit: norte.cuit });
    await pedir(`${ajena.arca}/modalidad`, ajena.token, { modo: "DELEGATED" });
    await pedir(`${ajena.arca}/aviso`, ajena.token, {});
    const vinculo = await enElPanel(ajena);
    expect(vinculo).toMatchObject({
      mismoDuenoYaAprobado: false,
      otroDueno: "Farmacia Norte",
    });
    // A la empresa no se le dice de quién es.
    expect(JSON.stringify(await ajena.vinculo())).not.toContain(
      "Farmacia Norte",
    );
    const ruta = `/platform/arca/empresas/${vinculo.id}/aprobar`;
    expect(
      await falla(ruta, admin, {
        cuit: ajena.cuit,
        motivo: "Me lo pidieron por teléfono.",
      }),
    ).toMatchObject({ status: 409, code: "OTRO_DUENO" });
    expect(await falla(`${ajena.arca}/puntos`, ajena.token)).toMatchObject({
      status: 400,
    });
    // Si lo que se ve en el panel ya no es lo que tiene la empresa, tampoco.
    await ajena.perfil({ cuit: cuit("3075555555") });
    expect(await falla(ruta, admin, { cuit: norte.cuit })).toMatchObject({
      status: 409,
      message: expect.stringContaining("cambió su CUIT"),
    });
  }, 60_000);

  it("al cambiar de CUIT la aprobación deja de valer y las facturas hechas no cambian", async () => {
    const venta = await sur.vender();
    await sur.perfil({ cuit: cuit("3076666666") });
    expect((await sur.vinculo()).autorizacion).toMatchObject({
      aprobada: null,
      cambioDeCuit: true,
    });
    expect(await falla(`${sur.arca}/verificar`, sur.token, {})).toMatchObject({
      status: 400,
      message: expect.stringContaining("Cambió el CUIT"),
    });
    await expect(sur.vender()).rejects.toThrow("CUIT");
    expect(await facturaDe(venta.id)).toMatchObject({
      status: "AUTHORIZED",
      issuerCuit: sur.cuit,
    });
    await sur.perfil();
    expect((await sur.vinculo()).autorizacion?.aprobada).not.toBeNull();
  }, 60_000);

  it("un corte no se toma como revocada; una negativa frena sólo a esa empresa", async () => {
    arca.estado.caida = true;
    expect(
      (await pedir<VinculoArca>(`${sur.arca}/verificar`, sur.token, {}))
        .autorizacion,
    ).toMatchObject({
      conexion: "CONNECTED",
      control: { resultado: "SIN_RESPUESTA" },
    });
    arca.estado.caida = false;

    arca.revocar(sur.cuit, COMPUTADOR);
    await pasan(5);
    expect(
      (await pedir<VinculoArca>(`${sur.arca}/verificar`, sur.token, {}))
        .autorizacion,
    ).toMatchObject({
      conexion: "DENIED",
      control: { resultado: "NEGADA" },
    });
    await expect(sur.vender()).rejects.toThrow(
      "ARCA no reconoce la autorización",
    );
    expect(await facturaDe((await norte.vender()).id)).toMatchObject({
      status: "AUTHORIZED",
    });

    // La vuelve a autorizar en ARCA y sigue como antes, sin aprobar de nuevo.
    arca.autorizar(sur.cuit, COMPUTADOR);
    await pasan(5);
    await pedir(`${sur.arca}/verificar`, sur.token, {});
    expect(await facturaDe((await sur.vender()).id)).toMatchObject({
      status: "AUTHORIZED",
    });
    const historial = await pedir<{ que: string }[]>(
      `${sur.arca}/historial`,
      sur.token,
    );
    const textos = historial.map(({ que }) => que);
    expect(textos).toContain("ARCA dejó de reconocer la autorización.");
    expect(textos.indexOf("ARCA reconoció la autorización.")).toBeLessThan(
      textos.indexOf("ARCA dejó de reconocer la autorización."),
    );
  }, 60_000);

  it("sólo se asignan puntos que sirven, y cambiar el de una sucursal activa pide confirmar", async () => {
    const cuando = { Bloqueado: "S" };
    arca.crearPunto(sur.cuit, 7, "CAE - Monotributo", cuando);
    arca.crearPunto(sur.cuit, 8, "CAE - Monotributo", { FchBaja: "20260101" });
    arca.crearPunto(sur.cuit, 9, "CAEA - Monotributo - Contingencias");
    arca.crearPunto(sur.cuit, 10, "CAE - RI IVA");
    arca.crearPunto(sur.cuit, 11);
    const asignar = (punto: number, extra: object = {}) =>
      [
        `${sur.arca}/puntos/${sur.branchId}`,
        sur.token,
        { punto, exclusivo: true, ...extra },
        "PUT",
      ] as const;
    for (const [punto, motivo] of [
      [7, "bloqueado"],
      [8, "dado de baja"],
      [9, "contingencia"],
      [10, "otra condición"],
      [12, "ARCA no tiene el punto 00012"],
    ] as const)
      expect(await falla(...asignar(punto))).toMatchObject({
        status: 400,
        message: expect.stringContaining(motivo),
      });
    expect(await falla(...asignar(99999))).toMatchObject({ status: 400 });
    expect(await falla(...asignar(11))).toMatchObject({
      status: 409,
      code: "CAMBIO_DE_PUNTO",
    });

    // El 11 ya tenía facturas de otro sistema: se avisa y se sigue desde ahí.
    arca.serie(sur.cuit, 11).deOtroSistema(11, 40);
    const antesDeElegir = `${sur.arca}/puntos/${sur.branchId}/series?punto=`;
    expect(
      await pedir<SeriesDeLaSucursal>(`${antesDeElegir}11`, sur.token),
    ).toMatchObject({
      punto: 11,
      deOtroSistema: true,
      series: [{ nombre: "Factura C", ultimo: 40 }, { ultimo: 0 }],
    });
    expect(await falla(`${antesDeElegir}99999`, sur.token)).toMatchObject({
      status: 400,
    });
    await pedir(...asignar(11, { confirmarCambio: true }));
    expect(
      await pedir<SeriesDeLaSucursal>(
        `${sur.arca}/puntos/${sur.branchId}/series`,
        sur.token,
      ),
    ).toEqual({
      punto: 11,
      deOtroSistema: true,
      series: [
        { tipo: 11, nombre: "Factura C", ultimo: 40 },
        { tipo: 13, nombre: "Nota de crédito C", ultimo: 0 },
      ],
    });
    expect(await facturaDe((await sur.vender()).id)).toMatchObject({
      status: "AUTHORIZED",
      point: 11,
      number: 41,
    });
  }, 60_000);

  it("quien ya factura con su certificado sigue con él hasta que la autorización esté lista, y puede volver", async () => {
    const propia = await empresa({
      nombre: "Farmacia Propia",
      cuit: cuit("2077777777"),
    });
    const real = `${propia.base}/fiscal-production`;
    const { version } = await pedir<{ version: number }>(
      `${real}/credentials/request`,
      propia.token,
      { holderCuit: propia.cuit, expectedVersion: 0 },
    );
    const { csr } = await pedir<{ csr: string }>(
      `${real}/credentials/request`,
      propia.token,
    );
    // Si deja acá y vuelve otro día, sabe que falta cargar el de ARCA.
    expect(await propia.vinculo()).toMatchObject({
      certificadoPedido: true,
      certificadoPropio: null,
    });
    await pedir(`${real}/credentials/certificate`, propia.token, {
      holderCuit: propia.cuit,
      expectedVersion: version,
      certificate: certificadoDeArca(csr),
    });
    const suComputador = `${propia.cuit}/SistemaGestionHomologacion`;
    arca.autorizar(propia.cuit, suComputador);
    arca.crearPunto(propia.cuit, 2);
    await pedir(`${real}/authenticate`, propia.token, {});
    await pedir(`${real}/points`, propia.token, {});
    await pedir(`${real}/activate`, propia.token, {
      branchId: propia.branchId,
      point: 2,
      exclusive: true,
    });
    const firmante = async () =>
      (await facturaDe((await propia.vender()).id)).attempts[0]!.signer;
    expect(await firmante()).toContain("PRODUCTION:empresa:");

    // Elegir la autorización todavía no cambia con qué factura.
    const elegir = (modo: string) =>
      pedir<VinculoArca>(`${propia.arca}/modalidad`, propia.token, { modo });
    expect(await elegir("DELEGATED")).toMatchObject({
      modalidad: "OWN",
      certificadoPropio: { vigente: true, comprobado: true },
    });
    expect(await firmante()).toContain("PRODUCTION:empresa:");
    await pedir(`${propia.arca}/aviso`, propia.token, {});
    // Si se arrepiente y se queda con su certificado, no hay nada que revisar.
    expect(await elegir("OWN")).toMatchObject({
      modalidad: "OWN",
      autorizacion: { avisada: null, aprobada: null },
    });
    await pedir(`${propia.arca}/aviso`, propia.token, {});
    arca.autorizar(propia.cuit, COMPUTADOR);
    await pasan(5);
    await pedir(
      `/platform/arca/empresas/${(await enElPanel(propia)).id}/aprobar`,
      admin,
      { cuit: propia.cuit, motivo: "Mandó la constancia por correo." },
    );
    expect((await propia.vinculo()).modalidad).toBe("OWN");
    expect((await elegir("DELEGATED")).modalidad).toBe("DELEGATED");
    // Sigue la misma numeración: no hace falta activar de nuevo.
    const venta = await facturaDe((await propia.vender()).id);
    expect(venta).toMatchObject({ status: "AUTHORIZED", point: 2, number: 3 });
    expect(venta.attempts[0]!.signer).toContain("PRODUCTION:proveedor:");

    // Para volver ARCA tiene que contestar con su certificado.
    arca.estado.caida = true;
    expect(
      await falla(`${propia.arca}/modalidad`, propia.token, { modo: "OWN" }),
    ).toMatchObject({ status: 422 });
    expect((await propia.vinculo()).modalidad).toBe("DELEGATED");
    arca.estado.caida = false;
    // «Probar la conexión» prueba el certificado, no la autorización en uso.
    const probar = async () => {
      // Sin un permiso anterior, como recién cargado.
      await http.db.fiscalAccessTicket.deleteMany({
        where: { key: { startsWith: "PRODUCTION:empresa:" } },
      });
      await pasan(5);
      await pedir(`${real}/authenticate`, propia.token, {});
      return falla(`${real}/points`, propia.token, {});
    };
    arca.revocar(propia.cuit, suComputador);
    expect(await probar()).toMatchObject({
      status: 400,
      message: expect.stringContaining("ARCA no reconoce tu certificado"),
    });
    expect(await firmante()).toContain("PRODUCTION:proveedor:");
    arca.autorizar(propia.cuit, suComputador);
    expect(await probar()).toMatchObject({ status: 201 });
    expect((await elegir("OWN")).modalidad).toBe("OWN");
    expect(await firmante()).toContain("PRODUCTION:empresa:");

    // Renovarlo no obliga a activar de nuevo la sucursal: alcanza con probarlo.
    const enUso = await pedir<{ version: number }>(
      `${real}/credentials`,
      propia.token,
    );
    const pedida = await pedir<{ version: number }>(
      `${real}/credentials/request`,
      propia.token,
      {
        holderCuit: propia.cuit,
        expectedVersion: enUso.version,
        replace: true,
      },
    );
    const renovado = await pedir<{ csr: string }>(
      `${real}/credentials/request`,
      propia.token,
    );
    await pedir(`${real}/credentials/certificate`, propia.token, {
      holderCuit: propia.cuit,
      expectedVersion: pedida.version,
      certificate: certificadoDeArca(renovado.csr),
    });
    expect((await propia.vinculo()).certificadoPropio).toMatchObject({
      vigente: true,
      comprobado: false,
    });
    await expect(propia.vender()).rejects.toThrow("Comprobá la conexión");
    await pedir(`${real}/authenticate`, propia.token, {});
    await pedir(`${real}/points`, propia.token, {});
    expect(await firmante()).toContain("PRODUCTION:empresa:");
  }, 60_000);

  it("ni un cajero ni otra empresa llegan a la conexión; el panel no existe para ellos", async () => {
    const cajero = await http.db.user.create({
      data: {
        email: `${randomUUID()}@example.invalid`,
        passwordHash: await hash("clave-del-cajero-1"),
      },
    });
    const rol = await http.db.role.findFirstOrThrow({
      where: { organizationId: norte.id, code: "EMPLEADO" },
    });
    await http.db.userOrganization.create({
      data: {
        organizationId: norte.id,
        userId: cajero.id,
        roles: { create: { roleId: rol.id } },
      },
    });
    const deCajero = await http.login(cajero.email, "clave-del-cajero-1");
    const pedidos: [string, object?, string?][] = [
      [""],
      ["/historial"],
      ["/otras-empresas"],
      ["/puntos"],
      [`/puntos/${norte.branchId}/series`],
      ["/modalidad", { modo: "OWN" }],
      ["/aviso", {}],
      ["/verificar", {}],
      ["/desvincular", {}],
      [`/puntos/${norte.branchId}`, { punto: 3, exclusivo: true }, "PUT"],
    ];
    for (const [ruta, cuerpo, metodo] of pedidos)
      for (const token of [deCajero, sur.token])
        expect(
          (await http.request(norte.arca + ruta, token, cuerpo, metodo)).status,
        ).toBe(403);
    for (const ruta of ["proveedor", "empresas", "estado"])
      for (const token of [norte.token, deCajero])
        expect(
          (await http.request(`/platform/arca/${ruta}`, token)).status,
        ).toBe(404);
    // Lo que ve la empresa no nombra el certificado ni a las demás.
    const visto = JSON.stringify(await norte.vinculo());
    for (const secreto of ["huella", "alias", "facturacion", "Farmacia Sur"])
      expect(visto).not.toContain(secreto);
    // Soporte tampoco cambia nada con la ARCA real.
    const { accessToken } = await pedir<{ accessToken: string }>(
      `/platform/organizations/${norte.id}/users/${norte.duenoId}/soporte`,
      admin,
      {},
    );
    expect((await http.request(norte.arca, accessToken)).status).toBe(200);
    expect(
      await falla(`${norte.arca}/desvincular`, accessToken, {}),
    ).toMatchObject({ status: 403, code: "SOPORTE_SIN_ARCA_PRODUCCION" });
  }, 60_000);

  it("renovar el certificado avisa si deja a alguien afuera, y se puede frenar todo", async () => {
    const { preparado } = await pedir<ProveedorFiscal>(
      "/platform/arca/certificados",
      admin,
      { alias: "facturacion2" },
    );
    const ruta = `/platform/arca/certificados/${preparado!.id}`;
    const { csr } = await pedir<{ csr: string }>(`${ruta}/solicitud`, admin);
    await pedir(`${ruta}/archivo`, admin, {
      certificado: certificadoDeArca(csr),
    });
    // En ARCA quedó asociado sólo a una de las empresas.
    const nuevo = `${PROVEEDOR}/facturacion2`;
    arca.autorizar(norte.cuit, nuevo);
    const aviso = await falla(`${ruta}/activar`, admin, {});
    expect(aviso).toMatchObject({ status: 409, code: "FALTAN_EMPRESAS" });
    expect(aviso.message).toContain("Farmacia Sur");
    expect(aviso.message).not.toContain("Farmacia Norte");
    // Mientras tanto se sigue facturando con el anterior.
    expect(await facturaDe((await sur.vender()).id)).toMatchObject({
      status: "AUTHORIZED",
    });
    for (const { cuit: autorizado } of [sur, { cuit: cuit("3072222222") }])
      arca.autorizar(autorizado, nuevo);
    await pasan(5);
    const activado = await pedir<ProveedorFiscal>(`${ruta}/activar`, admin, {});
    expect(activado).toMatchObject({
      enUso: { alias: "facturacion2" },
      anteriores: [{ alias: "facturacion", estado: "RETIRED" }],
    });
    const venta = await sur.vender();
    expect((await facturaDe(venta.id)).attempts[0]!.signer).toContain(
      preparado!.id,
    );

    await pedir("/platform/arca/frenar", admin, {
      motivo: "Se filtró el certificado.",
    });
    // La venta se hace igual: la factura espera a que se resuelva.
    const frenada = await sur.vender();
    const { status, detail } = await facturaDe(frenada.id);
    expect(status).toBe("QUEUED");
    expect(detail).toContain("La conexión con ARCA está pausada");
    // El motivo es para el panel, no para las empresas.
    expect(detail).not.toContain("filtró");
    await pedir("/platform/arca/reanudar", admin, {});
    await sur.reintentar(frenada.id);
    expect(await facturaDe(frenada.id)).toMatchObject({ status: "AUTHORIZED" });

    // Pausar una no toca a las demás.
    const { id } = await enElPanel(sur);
    await pedir(`/platform/arca/empresas/${id}/pausar`, admin, {
      motivo: "Pidió la baja.",
    });
    await expect(sur.vender()).rejects.toThrow("Pidió la baja.");
    expect(await facturaDe((await norte.vender()).id)).toMatchObject({
      status: "AUTHORIZED",
    });
    await pedir(`/platform/arca/empresas/${id}/reanudar`, admin, {});
  }, 90_000);

  it("desvincular frena las facturas nuevas y conserva las hechas", async () => {
    const venta = await sur.vender();
    const despues = await pedir<VinculoArca>(
      `${sur.arca}/desvincular`,
      sur.token,
      {},
    );
    expect(despues).toMatchObject({
      modalidad: "DELEGATED",
      autorizacion: { aprobada: null, avisada: null, conexion: "PENDING" },
    });
    expect(despues.autorizacion!.constancias).toHaveLength(1);
    await expect(sur.vender()).rejects.toThrow("Todavía no está aprobada");
    expect(await facturaDe(venta.id)).toMatchObject({ status: "AUTHORIZED" });
  }, 60_000);

  it("en la ARCA de prueba se aprueba sin constancia, y cuenta lo que falta salir", async () => {
    process.env.FISCAL_LOCAL_TESTING = "true";
    try {
      await pedir(
        "/platform/arca/proveedor",
        admin,
        { cuit: PROVEEDOR, nombre: "Proveedor de prueba" },
        "PUT",
      );
      const { preparado } = await pedir<ProveedorFiscal>(
        "/platform/arca/certificados",
        admin,
        { alias: "facturacion" },
      );
      const ruta = `/platform/arca/certificados/${preparado!.id}`;
      const { csr } = await pedir<{ csr: string }>(`${ruta}/solicitud`, admin);
      await pedir(`${ruta}/archivo`, admin, {
        certificado: certificadoDeArca(csr),
      });
      await pedir(`${ruta}/activar`, admin, {});

      const prueba = await empresa({
        nombre: "Farmacia Prueba",
        cuit: cuit("3078888888"),
      });
      await pedir(`${prueba.arca}/modalidad`, prueba.token, {
        modo: "DELEGATED",
      });
      await pedir(`${prueba.arca}/aviso`, prueba.token, {});
      arca.autorizar(prueba.cuit, COMPUTADOR);
      await pasan(15);
      const { id } = await enElPanel(prueba);
      await pedir(`/platform/arca/empresas/${id}/aprobar`, admin, {
        cuit: prueba.cuit,
      });
      expect(await prueba.vinculo()).toMatchObject({
        ambiente: "HOMOLOGATION",
        autorizacion: {
          aprobada: expect.any(String) as string,
          constancias: [],
          conexion: "CONNECTED",
        },
        sinResolver: 0,
      });

      arca.crearPunto(prueba.cuit, 1);
      await pedir(
        `${prueba.arca}/puntos/${prueba.branchId}`,
        prueba.token,
        { punto: 1, exclusivo: true },
        "PUT",
      );
      // El mismo CUIT en otra sucursal y en otra empresa del dueño: el punto es
      // de una sola, igual que en la real.
      const sucursal = await http.db.branch.create({
        data: { organizationId: prueba.id, name: "Sur", code: "SUR" },
      });
      const hermana = await empresa({
        nombre: "Pañalera Prueba",
        cuit: prueba.cuit,
        dueno: prueba,
      });
      await pedir(`${hermana.arca}/modalidad`, hermana.token, {
        modo: "DELEGATED",
      });
      await pedir(
        `/platform/arca/empresas/${(await enElPanel(hermana)).id}/aprobar`,
        admin,
        { cuit: hermana.cuit },
      );
      arca.crearPunto(prueba.cuit, 2);
      expect(
        (
          await pedir<PuntosDeLaEmpresa>(
            `${hermana.arca}/puntos`,
            hermana.token,
          )
        ).puntos,
      ).toMatchObject([
        { numero: 1, enOtraEmpresa: true },
        { numero: 2, enOtraEmpresa: false },
      ]);
      const usar = (una: Empresa, branchId: string, punto: number) =>
        [
          `${una.arca}/puntos/${branchId}`,
          una.token,
          { punto, exclusivo: true },
          "PUT",
        ] as const;
      expect(await falla(...usar(prueba, sucursal.id, 1))).toMatchObject({
        status: 409,
        message: expect.stringContaining("otra sucursal"),
      });
      expect(await falla(...usar(hermana, hermana.branchId, 1))).toMatchObject({
        status: 409,
        message: expect.stringContaining("ya está en uso"),
      });
      await pedir(...usar(hermana, hermana.branchId, 2));
      arca.estado.caida = true;
      const venta = await prueba.vender("HOMOLOGATION");
      expect(await prueba.vinculo()).toMatchObject({ sinResolver: 1 });
      arca.estado.caida = false;
      await prueba.reintentar(venta.id);
      expect(await facturaDe(venta.id, "HOMOLOGATION")).toMatchObject({
        status: "AUTHORIZED",
        point: 1,
      });
      expect(await prueba.vinculo()).toMatchObject({ sinResolver: 0 });
    } finally {
      delete process.env.FISCAL_LOCAL_TESTING;
      arca.estado.caida = false;
    }
  }, 90_000);
});
