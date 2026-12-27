import type { AutorizacionArca, VinculoArca } from "@gestion/contracts";
import { describe, expect, it } from "vitest";
import {
  altaTerminada,
  avisoDePausa,
  avisosDeFacturacion,
  caminoDe,
  pasoActual,
  pasosDeLaAutorizacion,
  pasosDelAlta,
  type CaminoDeConexion,
} from "./alta-fiscal";
import {
  AHORA,
  autorizacionDeEjemplo as autorizacion,
  CERTIFICADO as propio,
  CONECTADA as conectada,
  enDias,
  HOY,
  sucursalDeEjemplo as sucursal,
  vinculoDeEjemplo as vinculo,
} from "./vinculo-de-ejemplo";

/** "listo listo pendiente despues…" */
const estados = (uno: VinculoArca, elegido?: CaminoDeConexion) =>
  pasosDelAlta(uno, caminoDe(uno, elegido))
    .map(({ estado }) => estado)
    .join(" ");
const actual = (uno: VinculoArca, elegido?: CaminoDeConexion) => {
  const pasos = pasosDelAlta(uno, caminoDe(uno, elegido));
  return pasos.find(({ id }) => id === pasoActual(pasos))!;
};

describe("alta de la facturación paso a paso (SISTEMA-207)", () => {
  it("una empresa nueva empieza por sus datos y ve los siete pasos", () => {
    const nueva = vinculo({
      perfil: {
        cuit: "",
        razonSocial: "",
        condicionIva: "",
        faltan: ["CUIT", "Razón social", "Localidad"],
      },
    });
    expect(estados(nueva)).toBe(
      "pendiente despues despues despues despues despues despues",
    );
    expect(actual(nueva)).toMatchObject({
      id: "datos",
      detalle: "Faltan 3 datos",
    });
  });

  it("con uno o dos datos sin cargar dice cuáles", () => {
    const { perfil } = vinculo();
    expect(
      actual(
        vinculo({
          perfil: { ...perfil, faltan: ["Localidad", "Ingresos Brutos"] },
        }),
      ).detalle,
    ).toBe("Falta: Localidad, Ingresos Brutos");
  });

  it("con certificado propio son cinco pasos", () => {
    const pasos = pasosDelAlta(vinculo(), "CERTIFICADO");
    expect(pasos.map(({ id }) => id)).toEqual([
      "datos",
      "conexion",
      "certificado",
      "puntos",
      "activacion",
    ]);
  });

  it("sabe qué camino había elegido aunque vuelva otro día", () => {
    expect(caminoDe(vinculo())).toBeNull();
    expect(caminoDe(vinculo({ modalidad: "DELEGATED" }))).toBe("AUTORIZACION");
    expect(caminoDe(vinculo({ certificadoPedido: true }))).toBe("CERTIFICADO");
    expect(caminoDe(vinculo({ certificadoPropio: propio }))).toBe(
      "CERTIFICADO",
    );
    // Factura con el suyo y ya está pasando a la autorización.
    expect(
      caminoDe(
        vinculo({
          certificadoPropio: propio,
          autorizacion: autorizacion({ avisada: HOY }),
        }),
      ),
    ).toBe("AUTORIZACION");
    // Lo que toca en la pantalla vale hasta que el servidor lo sepa.
    expect(caminoDe(vinculo(), "CERTIFICADO")).toBe("CERTIFICADO");
  });

  it.each<[string, Partial<AutorizacionArca>, string, string]>([
    ["sin avisar", {}, "autorizacion", "Se hace una sola vez, en ARCA"],
    [
      "con algo para corregir",
      { nota: "Falta la constancia" },
      "autorizacion",
      "Hay algo para corregir",
    ],
    [
      "con otro CUIT",
      { cambioDeCuit: true },
      "autorizacion",
      "Cambió el CUIT: se hace de nuevo",
    ],
    ["avisada", { avisada: HOY }, "aprobacion", "La estamos revisando"],
    [
      "aprobada",
      { avisada: HOY, aprobada: HOY },
      "verificacion",
      "Falta comprobarla con ARCA",
    ],
    [
      "aprobada, y ARCA todavía no la muestra",
      {
        aprobada: HOY,
        control: { resultado: "ESPERAR", detalle: null, fecha: HOY },
      },
      "verificacion",
      "ARCA todavía no la muestra",
    ],
    [
      "aprobada, y ARCA la niega",
      {
        aprobada: HOY,
        conexion: "DENIED",
        control: { resultado: "NEGADA", detalle: null, fecha: HOY },
      },
      "verificacion",
      "ARCA no la reconoce",
    ],
    [
      "aprobada, y ARCA no contesta",
      {
        aprobada: HOY,
        control: { resultado: "SIN_RESPUESTA", detalle: null, fecha: HOY },
      },
      "verificacion",
      "ARCA no respondió",
    ],
    ["conectada", conectada, "puntos", "Uno por sucursal"],
  ])("autorización %s", (_, cambios, id, detalle) => {
    expect(
      actual(
        vinculo({
          modalidad: "DELEGATED",
          autorizacion: autorizacion(cambios),
        }),
      ),
    ).toMatchObject({ id, detalle });
  });

  it("si ya autorizó ese CUIT desde otra empresa, en ARCA no hay nada que hacer", () => {
    expect(
      actual(
        vinculo({
          modalidad: "DELEGATED",
          mismoCuitYaAutorizado: { empresa: "Farmacia Norte" },
        }),
      ).detalle,
    ).toBe("Ya está hecha en ARCA");
  });

  it("dice cuándo avisó, o cuándo pidió la conexión de prueba", () => {
    const detalle = (cambios: Partial<VinculoArca>) =>
      pasosDelAlta(
        vinculo({
          modalidad: "DELEGATED",
          autorizacion: autorizacion({ avisada: HOY }),
          ...cambios,
        }),
        "AUTORIZACION",
      )[2]!.detalle;
    expect(detalle({})).toMatch(/^Avisaste el \d\d\/12\/2026$/);
    expect(detalle({ ambiente: "HOMOLOGATION" })).toMatch(
      /^Pedida el \d\d\/12\/2026$/,
    );
  });

  it("quien factura con su certificado elige cuándo empezar con la autorización", () => {
    expect(
      actual(vinculo({ certificadoPropio: propio, autorizacion: conectada })),
    ).toMatchObject({
      id: "verificacion",
      estado: "pendiente",
      detalle: "Falta empezar a usarla",
    });
  });

  it.each<[string, Partial<VinculoArca>, string, string]>([
    [
      "sin pedir",
      { certificadoPropio: null },
      "pendiente",
      "Pedilo en ARCA y cargalo acá",
    ],
    [
      "pedido",
      { certificadoPedido: true },
      "pendiente",
      "Falta cargar el que te da ARCA",
    ],
    [
      "vencido",
      {
        certificadoPropio: { ...propio, vence: enDias(-1), vigente: false },
      },
      "problema",
      "Venció el 25/12/2026",
    ],
    [
      "sin probar",
      { certificadoPropio: { ...propio, comprobado: false } },
      "pendiente",
      "Falta probar la conexión",
    ],
  ])("certificado propio %s", (_, cambios, estado, detalle) => {
    expect(actual(vinculo(cambios), "CERTIFICADO")).toMatchObject({
      id: "certificado",
      estado,
      detalle,
    });
  });

  it("con el punto de una sucursal ya se puede activar esa", () => {
    const una = vinculo({
      modalidad: "DELEGATED",
      autorizacion: conectada,
      sucursales: [
        sucursal({ punto: 3 }),
        sucursal({ id: "norte", nombre: "Norte" }),
      ],
    });
    expect(estados(una)).toBe("listo listo listo listo listo listo pendiente");
    expect(pasosDelAlta(una, "AUTORIZACION")[5]!.detalle).toBe(
      "1 de 2 sucursales",
    );
    expect(actual({ ...una, activacionDisponible: false })).toMatchObject({
      estado: "espera",
      detalle: "Todavía no está habilitada",
    });
    expect(altaTerminada(una)).toBe(false);
    expect(
      altaTerminada({
        ...una,
        sucursales: [sucursal({ punto: 3, activa: HOY })],
      }),
    ).toBe(true);
  });

  it("en la ARCA de prueba el último paso es la factura de prueba", () => {
    const prueba = vinculo({
      ambiente: "HOMOLOGATION",
      modalidad: "DELEGATED",
      autorizacion: conectada,
      sucursales: [sucursal({ punto: 1 })],
      prueba: { autorizada: false, ultima: null },
    });
    expect(actual(prueba)).toMatchObject({
      titulo: "Factura de prueba",
      estado: "pendiente",
    });
    expect(
      actual({ ...prueba, prueba: { autorizada: false, ultima: "REJECTED" } })
        .estado,
    ).toBe("problema");
    expect(
      altaTerminada({
        ...prueba,
        prueba: { autorizada: true, ultima: "AUTHORIZED" },
      }),
    ).toBe(true);
  });
});

describe("pasar a la autorización con el alta terminada (SISTEMA-207)", () => {
  const tramite = (cambios: Partial<AutorizacionArca>) =>
    pasosDeLaAutorizacion(
      vinculo({
        certificadoPropio: propio,
        autorizacion: autorizacion(cambios),
        sucursales: [sucursal({ punto: 3, activa: HOY })],
      }),
    ).map(({ id, estado }) => `${id}: ${estado}`);

  it("muestra sólo el trámite, sin repetir los datos ni el punto de venta", () => {
    expect(tramite({})).toEqual([
      "autorizacion: pendiente",
      "aprobacion: despues",
      "verificacion: despues",
    ]);
    expect(tramite({ avisada: HOY })).toEqual([
      "autorizacion: listo",
      "aprobacion: espera",
      "verificacion: despues",
    ]);
    // ARCA la reconoce, pero todavía factura con su certificado.
    expect(tramite(conectada)).toEqual([
      "autorizacion: listo",
      "aprobacion: listo",
      "verificacion: pendiente",
    ]);
  });
});

describe("avisos de quien ya factura (SISTEMA-207)", () => {
  it.each([
    ["Falta un dato", "Motivo: Falta un dato. Escribinos para reanudarla."],
    ["Falta un dato.", "Motivo: Falta un dato. Escribinos para reanudarla."],
    [null, "Escribinos para reanudarla."],
  ])("con el motivo %s arma la frase completa", (motivo, detalle) => {
    expect(
      avisoDePausa(
        vinculo({
          modalidad: "DELEGATED",
          autorizacion: autorizacion({ pausada: { motivo } }),
        }),
      )?.detalle,
    ).toBe(detalle);
  });

  const titulos = (uno: VinculoArca) =>
    avisosDeFacturacion(uno, AHORA).map(({ titulo }) => titulo);

  it("no molesta si está todo bien", () => {
    expect(titulos(vinculo({ certificadoPropio: propio }))).toEqual([]);
    expect(
      titulos(vinculo({ modalidad: "DELEGATED", autorizacion: conectada })),
    ).toEqual([]);
  });

  it.each<[string, Partial<AutorizacionArca>, string]>([
    [
      "pausada",
      { ...conectada, pausada: { motivo: "Falta un dato." } },
      "La facturación de la empresa está pausada",
    ],
    [
      "de otro CUIT",
      { ...conectada, aprobada: null, cambioDeCuit: true },
      "Cambió el CUIT de la empresa",
    ],
    ["desvinculada", {}, "La empresa no está conectada con ARCA"],
    [
      "revocada",
      { ...conectada, conexion: "DENIED" },
      "ARCA ya no reconoce la autorización",
    ],
    ["sin verificar", { aprobada: HOY }, "Falta verificar la autorización"],
  ])("con la autorización %s dice qué pasa", (_, cambios, titulo) => {
    expect(
      titulos(
        vinculo({
          modalidad: "DELEGATED",
          autorizacion: autorizacion(cambios),
        }),
      ),
    ).toEqual([titulo]);
  });

  it.each<[string, VinculoArca["certificadoPropio"], string]>([
    ["sin cargar", null, "Falta tu certificado"],
    [
      "vencido",
      { ...propio, vence: enDias(-3), vigente: false },
      "Tu certificado venció",
    ],
    [
      "sin probar",
      { ...propio, comprobado: false },
      "Falta probar tu certificado",
    ],
    [
      "por vencer",
      { ...propio, vence: enDias(20) },
      "Tu certificado está por vencer",
    ],
  ])("con el certificado propio %s también", (_, certificado, titulo) => {
    expect(titulos(vinculo({ certificadoPropio: certificado }))).toEqual([
      titulo,
    ]);
  });

  it("lleva a completar los datos que faltan", () => {
    const { perfil } = vinculo();
    expect(
      avisosDeFacturacion(
        vinculo({
          certificadoPropio: propio,
          perfil: { ...perfil, faltan: ["Ingresos Brutos"] },
        }),
        AHORA,
      ),
    ).toMatchObject([{ tono: "amber", ir: "datos" }]);
  });
});
