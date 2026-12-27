import { generateKeyPairSync } from "node:crypto";
import { BadGatewayException } from "@nestjs/common";
import * as forge from "node-forge";
import { PADRON_SERVICE } from "../../src/fiscal/arca-soap";
import type { FiscalEnvironment } from "../../src/fiscal/fiscal-environment";
import { esperaEntrePermisos } from "../../src/fiscal/permiso-arca";
import { arcaSimulada } from "./arca-simulada";

type PuntoInformado = {
  Nro: string;
  EmisionTipo: string;
  Bloqueado: string;
  FchBaja: string;
};

const falla = (arcaFault: string) =>
  Object.assign(new BadGatewayException("ARCA rechazó la conexión."), {
    arcaFault,
  });

/** Con qué firma la autoridad certificante de ARCA. */
let autoridad: forge.pki.rsa.PrivateKey | undefined;

/** Devuelve el certificado de una solicitud, como la página de ARCA. */
export function certificadoDeArca(csr: string, dias = 365) {
  const solicitud = forge.pki.certificationRequestFromPem(csr);
  if (!solicitud.verify()) throw new Error("La solicitud no es válida.");
  autoridad ??= forge.pki.privateKeyFromPem(
    generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    }).privateKey,
  );
  const certificado = forge.pki.createCertificate();
  certificado.publicKey = solicitud.publicKey!;
  certificado.serialNumber = forge.util.bytesToHex(
    forge.random.getBytesSync(8),
  );
  certificado.validity.notBefore = new Date(Date.now() - 60_000);
  certificado.validity.notAfter = new Date(Date.now() + dias * 86_400_000);
  certificado.setSubject(solicitud.subject.attributes);
  certificado.setIssuer([{ name: "commonName", value: "Computadores Test" }]);
  certificado.sign(autoridad, forge.md.sha256.create());
  return forge.pki.certificateToPem(certificado);
}

/** Quién firmó el pedido de acceso y para qué servicio. */
function leerPedido(content: string) {
  const cms = /<in0>([^<]+)<\/in0>/.exec(content)![1]!;
  const firmado = forge.pkcs7.messageFromAsn1(
    forge.asn1.fromDer(forge.util.decode64(cms)),
  ) as forge.pkcs7.PkcsSignedData & { rawCapture: { content: unknown } };
  const sujeto = firmado.certificates[0]!.subject;
  const dato = (name: string) => String(sujeto.getField({ name }).value);
  const xml = forge.asn1.toDer(
    firmado.rawCapture.content as forge.asn1.Asn1,
  ).data;
  return {
    /** Computador Fiscal: CUIT y alias. Renovar el certificado no lo cambia. */
    computador: `${dato("serialNumber").replace("CUIT ", "")}/${dato("commonName")}`,
    huella: forge.md.sha256
      .create()
      .update(
        forge.asn1
          .toDer(forge.pki.certificateToAsn1(firmado.certificates[0]!))
          .getBytes(),
      )
      .digest()
      .toHex(),
    servicio: /<service>([^<]+)<\/service>/.exec(xml)?.[1] ?? "",
  };
}

/**
 * ARCA simulada con permisos de acceso: cada uno lleva los CUIT que habían
 * autorizado a ese Computador Fiscal cuando se pidió, y sólo se contesta por
 * ellos. Un permiso nuevo no se da hasta que pasa el tiempo que pide ARCA.
 */
export function arcaConAutorizaciones() {
  /** Computador Fiscal → empresas que lo autorizaron. */
  const autorizaciones = new Map<string, Set<string>>();
  /** Computadores que además pueden consultar el padrón. */
  const conPadron = new Set<string>();
  const puntos = new Map<string, PuntoInformado[]>();
  const series = new Map<string, ReturnType<typeof arcaSimulada>>();
  const entregados = new Map<string, number>();
  const estado = { caida: false };
  /** Todo lo que se le pidió, para revisar por quién y con qué firma. */
  const pedidos: { operacion: string; cuit: string; computador: string }[] = [];

  const serie = (cuit: string, punto: number) => {
    const clave = `${cuit}/${punto}`;
    if (!series.has(clave)) series.set(clave, arcaSimulada(cuit, punto));
    return series.get(clave)!;
  };

  const darPermiso = (content: string, ambiente: FiscalEnvironment) => {
    const { computador, huella, servicio } = leerPedido(content);
    pedidos.push({ operacion: "loginCms", cuit: "", computador });
    if (
      servicio === PADRON_SERVICE
        ? !conPadron.has(computador)
        : servicio !== "wsfe" || !autorizaciones.has(computador)
    )
      throw falla(
        "ns1:coe.notAuthorized Computador no autorizado a acceder al servicio",
      );
    const entrega = `${huella}/${servicio}`;
    const ultimo = entregados.get(entrega);
    if (ultimo && Date.now() - ultimo < esperaEntrePermisos(ambiente))
      throw falla(
        "ns1:coe.alreadyAuthenticated El CEE ya posee un TA valido para el acceso al WSN solicitado",
      );
    entregados.set(entrega, Date.now());
    const relaciones = [...(autorizaciones.get(computador) ?? [])]
      .map((cuit) => `<relation key="${cuit}" reltype="4"/>`)
      .join("");
    const token = Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?><sso version="2.0"><operation type="login" value="granted"><login entity="33693450239" service="wsfe" uid="${computador}" authmethod="cms"><relations>${relaciones}</relations></login></operation></sso>`,
    ).toString("base64");
    const ahora = Date.now();
    return {
      loginCmsReturn: `<?xml version="1.0"?><loginTicketResponse version="1.0"><header><generationTime>${new Date(ahora).toISOString()}</generationTime><expirationTime>${new Date(ahora + 12 * 3_600_000).toISOString()}</expirationTime></header><credentials><token>${token}</token><sign>firma-secreta</sign></credentials></loginTicketResponse>`,
    };
  };

  const call = async (
    kind: string,
    operacion: string,
    content: string,
    ambiente: FiscalEnvironment = "HOMOLOGATION",
  ): Promise<Record<string, unknown>> => {
    if (estado.caida)
      throw new BadGatewayException(
        "No se pudo completar la comunicación con ARCA.",
      );
    if (kind === "wsaa") return darPermiso(content, ambiente);
    if (operacion === "FEDummy")
      return { AppServer: "OK", DbServer: "OK", AuthServer: "OK" };
    if (kind !== "wsfe") throw new Error(`Servicio inesperado ${kind}`);
    const valor = (tag: string) =>
      new RegExp(`<${tag}>([^<]+)</${tag}>`).exec(content)?.[1] ?? "";
    const cuit = valor("Cuit");
    const permiso = Buffer.from(valor("Token"), "base64").toString("utf8");
    pedidos.push({
      operacion,
      cuit,
      computador: /uid="([^"]+)"/.exec(permiso)?.[1] ?? "",
    });
    if (!permiso.includes(`<relation key="${cuit}"`))
      return {
        Errors: {
          Err: {
            Code: "600",
            Msg: `ValidacionDeToken: No apareció CUIT en lista de relaciones: ${cuit}`,
          },
        },
      };
    if (operacion === "FEParamGetPtosVenta") {
      const propios = puntos.get(cuit) ?? [];
      return propios.length
        ? { ResultGet: { PtoVenta: propios } }
        : { Errors: { Err: { Code: "602", Msg: "Sin Resultados" } } };
    }
    return serie(cuit, Number(valor("PtoVta"))).call(kind, operacion, content);
  };

  return {
    call,
    estado,
    pedidos,
    serie,
    /** El dueño autoriza y el proveedor lo asocia a su Computador Fiscal. */
    autorizar(cuit: string, computador: string) {
      const autorizados = autorizaciones.get(computador) ?? new Set<string>();
      autorizaciones.set(computador, autorizados.add(cuit));
    },
    /** El padrón es otro servicio: se le da a un Computador Fiscal aparte. */
    autorizarPadron: (computador: string) => void conPadron.add(computador),
    revocar(cuit: string, computador: string) {
      autorizaciones.get(computador)?.delete(cuit);
    },
    crearPunto(
      cuit: string,
      numero: number,
      tipo = "CAE - Monotributo",
      cambios: Partial<PuntoInformado> = {},
    ) {
      puntos.set(cuit, [
        ...(puntos.get(cuit) ?? []),
        {
          Nro: String(numero),
          EmisionTipo: tipo,
          Bloqueado: "N",
          FchBaja: "NULL",
          ...cambios,
        },
      ]);
    },
    /** Ya se puede pedir otro permiso con cualquier certificado. */
    pasoElTiempo: () => entregados.clear(),
    cuantos: (operacion: string) =>
      pedidos.filter((pedido) => pedido.operacion === operacion).length,
  };
}
export type ArcaConAutorizaciones = ReturnType<typeof arcaConAutorizaciones>;
