import type { VinculoArca } from "@gestion/contracts";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { DatosFiscales } from "./fiscal-datos";
import { ListaDeEventos } from "./fiscal-historial";
import { FiscalSettingsPanel } from "./fiscal-settings";
import type { SeccionFiscal } from "./lib/alta-fiscal";
import {
  autorizacionDeEjemplo,
  CERTIFICADO,
  CONECTADA,
  contextoDeEjemplo,
  dibujar,
  enDias,
  HOY,
  sucursalDeEjemplo,
  vinculoDeEjemplo,
} from "./lib/vinculo-de-ejemplo";

/** Una empresa que ya factura con la autorización. */
const facturando: Partial<VinculoArca> = {
  modalidad: "DELEGATED",
  autorizacion: CONECTADA,
  sucursales: [sucursalDeEjemplo({ punto: 3, activa: HOY })],
};
const pantalla = (
  cambios: Partial<VinculoArca> = {},
  seccion: SeccionFiscal = "puntos",
) =>
  dibujar(
    <MemoryRouter>
      <FiscalSettingsPanel token="t" organizationId="o" visible />
    </MemoryRouter>,
    {
      leido: {
        "vinculo-arca": vinculoDeEjemplo({ ...facturando, ...cambios }),
      },
      puesto: { "facturacion.seccion": seccion },
    },
  );

describe("facturación de una empresa que ya factura (SISTEMA-207)", () => {
  it("cada sucursal elige con qué comprobante empieza cada cobro", () => {
    const elegidos = (html: string) =>
      [
        ...html.matchAll(
          /aria-label="Comprobante de ([^"]+)".*?aria-pressed="true".*?<\/svg>([^<]+)</gs,
        ),
      ].map(([, sucursal, comprobante]) => [sucursal, comprobante]);
    const [centro] = facturando.sucursales!;
    // Viene en comprobante interno y, con una sola, no habla de sucursales.
    expect(elegidos(pantalla())).toEqual([["Centro", "Comprobante interno"]]);
    expect(pantalla()).not.toContain("Cada sucursal elige el suyo");
    const varias = pantalla({
      sucursales: [
        centro!,
        sucursalDeEjemplo({
          id: "norte",
          nombre: "Norte",
          punto: 4,
          facturaPorDefecto: true,
        }),
        sucursalDeEjemplo({ id: "sur", nombre: "Sur" }),
      ],
    });
    expect(elegidos(varias)).toEqual([
      ["Centro", "Comprobante interno"],
      ["Norte", "Factura"],
    ]);
    expect(varias).toContain("Cada sucursal elige el suyo");
    expect(varias).toContain("Las sucursales sin punto de venta");
  });
  it("sin ningún punto de venta no hay comprobante que elegir", () => {
    expect(pantalla({ sucursales: [sucursalDeEjemplo()] })).not.toContain(
      "Al cobrar, empezar con",
    );
  });
  it("dice de una mirada cómo está", () => {
    const html = pantalla({ sinResolver: 2 });
    for (const dato of [
      ">Facturando<",
      "Farmacia Norte SRL",
      "CUIT 30-71111111-8",
      "Monotributista",
      "Con la autorización",
      "1 de 1 sucursal",
      "2 en proceso",
      "Factura desde el 26/12/2026",
      "Ir a Ventas",
    ])
      expect(html).toContain(dato);
    // Todo en orden: ni avisos ni pasos del alta.
    expect(html).not.toContain("Resolverlo");
    expect(html).not.toContain("Pasos para facturar");
    expect(html).not.toContain("Modo prueba");
  });

  it("si algo impide facturar lo dice arriba y lleva a resolverlo", () => {
    const html = pantalla({
      modalidad: "OWN",
      autorizacion: null,
      certificadoPropio: {
        ...CERTIFICADO,
        vence: enDias(-3),
        vigente: false,
      },
    });
    expect(html).toContain("No se puede facturar");
    expect(html).toContain("Tu certificado venció");
    expect(html).toContain("Resolverlo");
    expect(html).not.toContain("Ir a Ventas");
  });

  it("una sucursal nueva se activa desde acá", () => {
    const sucursales = [
      sucursalDeEjemplo({ punto: 3, activa: HOY }),
      sucursalDeEjemplo({ id: "norte", nombre: "Norte", punto: 4 }),
    ];
    const html = pantalla({ sucursales });
    expect(html).toContain("1 de 2 sucursales");
    expect(html).toContain("Falta activarla");
    expect(html).toContain(">Activar<");
    expect(pantalla({ sucursales, activacionDisponible: false })).toContain(
      "Falta un paso nuestro",
    );
  });

  it("con la ARCA de prueba lo aclara y deja hacer otra factura de prueba", () => {
    const html = pantalla({
      ambiente: "HOMOLOGATION",
      sucursales: [sucursalDeEjemplo({ punto: 1 })],
      prueba: { autorizada: true, ultima: "AUTHORIZED" },
    });
    expect(html).toContain("Modo prueba.");
    expect(html).toContain("Lista para vender en modo prueba");
    expect(html).toContain(">Factura de prueba<");
    expect(html).not.toContain("Falta activarla");
    expect(pantalla()).not.toContain(">Factura de prueba<");
  });

  it("con el alta a medias muestra los pasos en lugar del resumen", () => {
    const html = pantalla({
      sucursales: [sucursalDeEjemplo()],
      autorizacion: autorizacionDeEjemplo({ avisada: HOY }),
    });
    expect(html).toContain("Pasos para facturar");
    expect(html).toContain("Podés dejarlo y seguir otro día");
  });

  it("sin abrir la pestaña no dibuja ni consulta nada", () => {
    expect(
      dibujar(
        <FiscalSettingsPanel token="t" organizationId="o" visible={false} />,
      ),
    ).toBe("");
  });
});

describe("conexión con ARCA (SISTEMA-207)", () => {
  it("con la autorización muestra a quién, desde cuándo y cómo dejarla", () => {
    const html = pantalla({}, "conexion");
    expect(html).toContain("Ana Pérez · CUIT 20-11111111-2");
    expect(html).toContain("Conectada desde el");
    expect(html).toContain(">Desvincular<");
    // Lo que casi nadie usa queda cerrado.
    expect(html).toContain("Pasar a un certificado propio");
    expect(html).not.toContain("Probar la conexión");
  });

  it("si dejó de estar conectada, vuelve a mostrar el trámite", () => {
    const html = pantalla(
      { autorizacion: autorizacionDeEjemplo() },
      "conexion",
    );
    expect(html).toContain("La empresa no está conectada con ARCA");
    // Ya está donde se resuelve: el botón no llevaría a ningún lado.
    expect(html).not.toContain("Resolverlo");
    expect(html).toContain("Pasos de la autorización");
    expect(html).toContain("Ya hice la autorización");
    expect(html).not.toContain(">Desvincular<");
  });

  it("si ARCA la niega deja volver a ver lo que se hace allá", () => {
    const negada = {
      autorizacion: autorizacionDeEjemplo({
        avisada: HOY,
        aprobada: HOY,
        conexion: "DENIED" as const,
        control: {
          resultado: "NEGADA" as const,
          detalle: "Contestó que ese CUIT no tiene hecha la autorización.",
          fecha: HOY,
        },
      }),
    };
    const html = pantalla(negada, "conexion");
    expect(html).toContain("ARCA ya no reconoce la autorización");
    expect(html).toContain(">Ver los pasos en ARCA<");
    // En la de prueba no hay pasos que hacer.
    const prueba = pantalla(
      {
        ...negada,
        ambiente: "HOMOLOGATION",
        prueba: { autorizada: true, ultima: "AUTHORIZED" },
      },
      "conexion",
    );
    expect(prueba).toContain("Pedida el 26/12/2026");
    expect(prueba).not.toContain(">Ver los pasos en ARCA<");
  });

  it("con certificado propio lo renueva ahí y ofrece pasar a la autorización", () => {
    const html = pantalla(
      {
        modalidad: "OWN",
        autorizacion: null,
        certificadoPropio: CERTIFICADO,
      },
      "conexion",
    );
    // Con uno que anda no se muestran los pasos para conseguirlo.
    expect(html).toContain("ARCA ya lo reconoció para facturar por la empresa");
    expect(html).toContain(">Renovar el certificado<");
    expect(html).not.toContain("Conseguir el certificado");
    expect(html).toContain("Pasar a la autorización en ARCA");
    // Va arriba del certificado: abajo la tapaba la guía para renovarlo.
    expect(html.indexOf("Pasar a la autorización en ARCA")).toBeLessThan(
      html.indexOf("Certificado cargado"),
    );
    expect(html).toContain(">Ver cómo se hace<");
    expect(html).not.toContain("Seguís facturando con tu certificado");
  });

  it("mientras hace el trámite sigue facturando con el suyo", () => {
    const html = pantalla(
      {
        modalidad: "OWN",
        certificadoPropio: CERTIFICADO,
        autorizacion: CONECTADA,
      },
      "conexion",
    );
    expect(html).toContain("Seguís facturando con tu certificado");
    expect(html).toContain("Empezar a usar la autorización");
    expect(html).toContain("Seguir con mi certificado");
  });
});

describe("datos y cambios de la empresa (SISTEMA-207)", () => {
  const vacio = {
    legalName: "",
    cuit: "",
    vatCondition: "",
    address: "",
    city: "",
    province: "",
    postalCode: "",
    grossIncomeId: "",
    activityStart: "",
  };
  const otra = {
    id: "sur",
    nombre: "Farmacia Sur",
    cuit: "30711111118",
    razonSocial: "Farmacia Sur SRL",
    condicionIva: "MONOTAX",
    ingresosBrutos: "901-1",
    inicioActividades: "2020-03-01",
    domicilio: "Calle 123",
    localidad: "Posadas",
    provincia: "Misiones",
    codigoPostal: "3300",
  };
  const datos = (cuit: string) =>
    dibujar(
      <DatosFiscales
        {...contextoDeEjemplo(vinculoDeEjemplo())}
        tocada={{ current: false }}
      />,
      {
        leido: { "datos-de-otras-empresas": [otra] },
        puesto: { "facturacion.datos": { ...vacio, cuit } },
      },
    );

  it("ofrece copiar los de otra empresa del dueño sólo si no hay CUIT", () => {
    expect(datos("")).toContain("Copiar sus datos");
    expect(datos("30711111118")).not.toContain("Copiar sus datos");
  });

  it("el historial dice qué, quién y dónde, de a diez", () => {
    const eventos = Array.from({ length: 12 }, (_, indice) => ({
      id: String(indice),
      fecha: HOY,
      que: `Cambio ${indice}`,
      quien: indice ? "Ana Pérez" : null,
      sucursal: indice ? null : "Centro",
    }));
    const html = dibujar(<ListaDeEventos eventos={eventos} />);
    expect(html).toContain("El sistema");
    expect(html).toContain("Ana Pérez");
    expect(html).toContain("Centro");
    expect(html).toContain("Cambio 9");
    expect(html).not.toContain("Cambio 10");
    expect(dibujar(<ListaDeEventos eventos={[]} />)).toContain(
      "Todavía no hubo ningún cambio",
    );
  });
});
