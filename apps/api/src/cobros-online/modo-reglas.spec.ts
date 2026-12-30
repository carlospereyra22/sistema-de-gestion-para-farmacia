import {
  constants,
  createHmac,
  generateKeyPairSync,
  sign,
  type KeyObject,
} from "node:crypto";

import {
  avisoFirmadoPorModo,
  claveDelAviso,
  datosDePagoModo,
  devolucionesEnModo,
  estadoDelPagoModo,
  importeDeModo,
  motivoDeRechazoModo,
  nombreParaModo,
  pagoDeModoCoincide,
  type ClaveDeModo,
  type PagoModo,
} from "./modo-reglas";

const pagado: PagoModo = {
  id: "5b6e2f0a-1111-4222-8333-444455556666",
  status: "ACCEPTED",
  transaction_data: {
    id: "mov-1",
    amount: "117.000",
    gateway_transaction_id: "987654",
    payment_method: "CARD",
    payment_method_detail: {
      type: "CREDIT",
      bank_name: "Banco de prueba",
      issuer_name: "VISA",
    },
    installments: { quantity: 13, real_quantity: 3 },
  },
};

describe("lo que informa MODO", () => {
  it("lee importes con tres decimales sin pasar por flotantes", () => {
    expect(importeDeModo("117.000")).toBe(11_700n);
    expect(importeDeModo("0.105")).toBe(11n);
    expect(importeDeModo(1500.5)).toBe(150_050n);
    expect(importeDeModo("120000")).toBe(12_000_000n);
    for (const malo of ["", "12,50", "-3", "1.2345", null, undefined, NaN])
      expect(importeDeModo(malo)).toBeUndefined();
  });

  it("sólo lo aprobado es un pago: lo desconocido queda pendiente", () => {
    expect(estadoDelPagoModo("ACCEPTED")).toBe("PAGADO");
    expect(estadoDelPagoModo("PARTIAL_REFUND")).toBe("PAGADO");
    expect(estadoDelPagoModo("REJECTED")).toBe("RECHAZADO");
    expect(estadoDelPagoModo("REFUNDED")).toBe("DEVUELTO");
    expect(estadoDelPagoModo("CREATED")).toBe("PENDIENTE");
    expect(estadoDelPagoModo("OTRO_NUEVO")).toBe("PENDIENTE");
  });

  it("guarda con qué se pagó y las cuotas de verdad, no el código del plan", () => {
    expect(datosDePagoModo(pagado)).toEqual({
      externalPaymentId: "987654",
      paidTotalMinor: 11_700n,
      installments: 3,
      cardBrand: "VISA",
      cardType: "credit_card",
      issuerName: "Banco de prueba",
    });
    // Con dinero en cuenta no hay tarjeta.
    expect(
      datosDePagoModo({
        id: "x",
        status: "ACCEPTED",
        transaction_data: {
          amount: "10.000",
          operation_code: "OP1",
          payment_method: "ACCOUNT",
        },
      }),
    ).toMatchObject({
      externalPaymentId: "OP1",
      installments: 1,
      cardBrand: undefined,
      cardType: "bank_transfer",
    });
  });

  it("es el pago del intento sólo con su id y al menos lo pedido", () => {
    const intento = { externalOrderId: pagado.id, amountMinor: 11_700n };
    expect(pagoDeModoCoincide(pagado, intento)).toBe(true);
    // De más es el interés de las cuotas; de menos, no.
    expect(
      pagoDeModoCoincide(pagado, { ...intento, amountMinor: 11_000n }),
    ).toBe(true);
    expect(
      pagoDeModoCoincide(pagado, { ...intento, amountMinor: 11_701n }),
    ).toBe(false);
    expect(
      pagoDeModoCoincide(pagado, { ...intento, externalOrderId: "otro" }),
    ).toBe(false);
  });

  it("cuenta las devoluciones ya hechas del mismo importe", () => {
    const pago: PagoModo = {
      ...pagado,
      transactions: [
        { status: "ACCEPTED", amount: "117.000" },
        { status: "PARTIAL_REFUND", amount: "17.000" },
        { status: "PARTIAL_REFUND", amount: "17.000" },
        { status: "PARTIAL_REFUND", amount: "20.000" },
      ],
    };
    expect(devolucionesEnModo(pago, 1_700n)).toBe(2);
    expect(devolucionesEnModo(pago, 2_000n)).toBe(1);
    // El pago original no es una devolución.
    expect(devolucionesEnModo(pago, 11_700n)).toBe(0);
    expect(devolucionesEnModo(pagado, 1_700n)).toBe(0);
  });

  it("explica el rechazo y arma el nombre que acepta MODO", () => {
    expect(motivoDeRechazoModo("INSUFFICIENT_FUNDS")).toMatch(/saldo/);
    expect(motivoDeRechazoModo("ALGO_NUEVO")).toMatch(/no se aprobó/);
    expect(motivoDeRechazoModo(undefined)).toMatch(/no se aprobó/);
    expect(nombreParaModo("Pañalera  Ñandú & Cía.")).toBe(
      "Panalera Nandu Cia.",
    );
    expect(nombreParaModo("★")).toBe("Comercio");
  });
});

describe("firma de los avisos de MODO", () => {
  const nueva = () => generateKeyPairSync("rsa", { modulusLength: 2048 });
  const modo = nueva();
  const publica = (key: KeyObject, kid = "clave-1"): ClaveDeModo => ({
    ...key.export({ format: "jwk" }),
    kid,
  });
  const parte = (valor: unknown) =>
    Buffer.from(JSON.stringify(valor)).toString("base64url");
  const aviso = (
    datos: unknown,
    { alg = "RS256", kid = "clave-1", clave = modo.privateKey } = {},
  ) => {
    const protegido = parte({ alg, kid });
    const payload = parte(datos);
    return {
      ...(datos as object),
      signature: {
        protected: protegido,
        payload,
        signature: sign(
          "RSA-SHA256",
          Buffer.from(`${protegido}.${payload}`),
          alg.startsWith("PS")
            ? {
                key: clave,
                padding: constants.RSA_PKCS1_PSS_PADDING,
                saltLength: constants.RSA_PSS_SALTLEN_DIGEST,
              }
            : clave,
        ).toString("base64url"),
      },
    };
  };
  const claves = [publica(modo.publicKey)];
  const datos = { id: "pago-1", status: "ACCEPTED" };

  it("acepta lo que firmó MODO", () => {
    expect(avisoFirmadoPorModo(aviso(datos), claves)).toEqual(datos);
    expect(avisoFirmadoPorModo(aviso(datos, { alg: "PS256" }), claves)).toEqual(
      datos,
    );
    expect(claveDelAviso(aviso(datos))).toBe("clave-1");
  });

  it("usa sólo lo firmado, aunque el resto del cuerpo diga otra cosa", () => {
    expect(
      avisoFirmadoPorModo({ ...aviso(datos), id: "pago-de-otro" }, claves),
    ).toEqual(datos);
  });

  it("rechaza firmas de otro, cambiadas, con otra clave o sin firma", () => {
    const ajena = nueva();
    const bueno = aviso(datos);
    const cambiado = {
      signature: {
        ...bueno.signature,
        payload: parte({ id: "pago-2", status: "ACCEPTED" }),
      },
    };
    for (const malo of [
      aviso(datos, { clave: ajena.privateKey }),
      cambiado,
      aviso(datos, { kid: "clave-que-no-esta" }),
      datos,
      null,
      "texto",
      { signature: { protected: "%%%", payload: "x", signature: "y" } },
    ])
      expect(avisoFirmadoPorModo(malo, claves)).toBeNull();
    expect(avisoFirmadoPorModo(bueno, [])).toBeNull();
  });

  it("no acepta «none» ni una firma hecha con la clave pública", () => {
    const sin = { protected: parte({ alg: "none" }), payload: parte(datos) };
    expect(
      avisoFirmadoPorModo({ signature: { ...sin, signature: "" } }, claves),
    ).toBeNull();
    const protegido = parte({ alg: "HS256", kid: "clave-1" });
    const secreto = modo.publicKey.export({ type: "spki", format: "pem" });
    expect(
      avisoFirmadoPorModo(
        {
          signature: {
            protected: protegido,
            payload: sin.payload,
            signature: createHmac("sha256", secreto)
              .update(`${protegido}.${sin.payload}`)
              .digest("base64url"),
          },
        },
        claves,
      ),
    ).toBeNull();
  });
});
