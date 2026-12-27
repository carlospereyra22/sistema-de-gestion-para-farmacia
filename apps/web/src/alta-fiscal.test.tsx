import type { AutorizacionArca, VinculoArca } from "@gestion/contracts";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AltaFiscal } from "./alta-fiscal";
import {
  autorizacionDeEjemplo,
  CERTIFICADO,
  CONECTADA,
  contextoDeEjemplo,
  dibujar,
  HOY,
  sucursalDeEjemplo,
  vinculoDeEjemplo,
} from "./lib/vinculo-de-ejemplo";

const alta = (
  cambios: Partial<VinculoArca> = {},
  recordado?: Parameters<typeof dibujar>[1],
) =>
  dibujar(
    <MemoryRouter>
      <AltaFiscal
        {...contextoDeEjemplo(vinculoDeEjemplo(cambios))}
        tocada={{ current: false }}
      />
    </MemoryRouter>,
    recordado,
  );
/** Con la autorización elegida, en el punto del trámite que se pida. */
const autorizando = (
  autorizacion: Partial<AutorizacionArca> = {},
  cambios: Partial<VinculoArca> = {},
) =>
  alta({
    modalidad: "DELEGATED",
    autorizacion: autorizacionDeEjemplo(autorizacion),
    ...cambios,
  });
/** El paso que está abierto. */
const titulo = (html: string) =>
  html.match(/id="paso-de-facturacion"[^>]*>([^<]*)</)?.[1];
const pasosCerrados = (html: string) =>
  html.split("<ol")[1]!.split("</ol>")[0]!.split('disabled=""').length - 1;
/** El botón con ese texto, con sus atributos. */
const boton = (html: string, texto: string) =>
  html
    .split("<button")
    .map((parte) => parte.split("</button>")[0]!)
    .find((parte) => parte.includes(`>${texto}<`));

describe("alta de la facturación en pantalla (SISTEMA-207)", () => {
  it("empieza por los datos y no deja saltear pasos", () => {
    const { perfil } = vinculoDeEjemplo();
    const html = alta(
      { perfil: { ...perfil, cuit: "", faltan: ["CUIT"] } },
      {
        puesto: {
          "facturacion.datos": {
            legalName: "",
            cuit: "",
            vatCondition: "",
            address: "",
            city: "",
            province: "",
            postalCode: "",
            grossIncomeId: "",
            activityStart: "",
          },
        },
      },
    );
    expect(titulo(html)).toBe("Datos de la empresa");
    expect(html).toContain("Paso 1 de 7");
    expect(html).toContain("Guardar y continuar");
    expect(pasosCerrados(html)).toBe(6);
  });

  it("la inscripta confirma el IVA de sus productos antes de conectarse", () => {
    const { perfil } = vinculoDeEjemplo();
    const inscripta = { ...perfil, condicionIva: "REGISTERED" };
    const leido = {
      "iva-de-productos": [
        { esMedicamento: true, alicuota: "EXENTO", cantidad: 5231 },
        { esMedicamento: false, alicuota: "IVA_21", cantidad: 1 },
      ],
    };
    const html = alta(
      { perfil: inscripta, iva: { confirmado: null } },
      { leido },
    );
    expect(titulo(html)).toBe("IVA de tus productos");
    expect(html).toContain("Paso 2 de 8");
    expect(html).toContain("5.231");
    expect(html).toContain("Exentos, sin IVA");
    expect(html).toContain("IVA 21 %");
    expect(html).toContain("Tus precios no cambian");
    expect(boton(html, "Está bien, confirmar")).not.toContain("disabled=");
    // Confirmado, sigue con la conexión.
    expect(
      titulo(alta({ perfil: inscripta, iva: { confirmado: HOY } }, { leido })),
    ).toBe("Cómo te conectás");
  });

  it("ofrece la autorización como recomendada y el certificado como alternativa", () => {
    const html = alta();
    expect(titulo(html)).toBe("Cómo te conectás");
    expect(html).toContain("Recomendado");
    expect(boton(html, "Elegir autorización")).not.toContain("disabled=");
    expect(boton(html, "Elegir certificado")).not.toContain("disabled=");
  });

  it("si todavía no hay a quién autorizar, lo dice y deja usar el certificado", () => {
    const html = alta({ proveedor: null });
    expect(html).toContain("Todavía no está disponible");
    expect(boton(html, "Elegir autorización")).toContain('disabled=""');
    expect(boton(html, "Elegir certificado")).not.toContain("disabled=");
  });

  it("para autorizar da el CUIT, el nombre y los pasos de ARCA", () => {
    const html = autorizando();
    expect(titulo(html)).toBe("Autorización en ARCA");
    for (const dato of [
      "20-11111111-2",
      "Ana Pérez",
      "Nueva Relación",
      "Facturación Electrónica",
      "F3283/E",
      "nunca te la pedimos",
    ])
      expect(html).toContain(dato);
    // Avisar no habilita nada, y se aclara.
    expect(boton(html, "Ya hice la autorización")).toBeDefined();
    expect(html).toContain("Todavía no empieza a facturar");
  });

  it("si el CUIT ya autorizó por otra empresa, en ARCA no hay nada que hacer", () => {
    const html = autorizando(
      {},
      { mismoCuitYaAutorizado: { empresa: "Farmacia Sur" } },
    );
    expect(html).toContain("ya nos autorizó por Farmacia Sur");
    expect(boton(html, "Pedir la aprobación")).toBeDefined();
    expect(html).not.toContain("Nueva Relación");
  });

  it("en la ARCA de prueba tampoco: la relación la arma quien tiene el certificado", () => {
    const html = autorizando(
      {},
      {
        ambiente: "HOMOLOGATION",
        prueba: { autorizada: false, ultima: null },
      },
    );
    expect(boton(html, "Pedir la conexión de prueba")).toBeDefined();
    expect(html).not.toContain("Nueva Relación");
    expect(html).toContain("Factura de prueba");
  });

  it("muestra qué hay que corregir si no se aprobó, y dónde", () => {
    const html = autorizando({ nota: "La constancia es de otro CUIT." });
    expect(html).toContain("Hay algo para corregir");
    expect(html).toContain("La constancia es de otro CUIT.");
    expect(boton(html, "Cambiar los datos")).toBeDefined();
    expect(boton(html, "Ya lo corregí")).toBeDefined();
    expect(boton(html, "Ya hice la autorización")).toBeUndefined();
    expect(
      autorizando(
        { nota: "El CUIT es de otra empresa." },
        { ambiente: "HOMOLOGATION" },
      ),
    ).toContain("Cuando esté corregido, pedila de nuevo");
  });

  it("mientras espera la aprobación adelanta el punto de venta", () => {
    const html = autorizando({ avisada: HOY });
    expect(titulo(html)).toBe("Nuestra aprobación");
    expect(html).toContain("Estamos revisando la autorización");
    expect(html).toContain("Mientras tanto, creá el punto de venta en ARCA");
    expect(html).toContain("Factura electrónica - Monotributo - Web Services");
    expect(html).toContain("el que sigue al último que tengas");
    expect(html).toContain("Nos llegó tu aviso el 26/12/2026.");
    expect(pasosCerrados(html)).toBe(3);
    // En la de prueba no autoriza a nadie ni tiene puntos para crear.
    const deprueba = autorizando(
      { avisada: HOY },
      { ambiente: "HOMOLOGATION" },
    );
    expect(deprueba).toContain("Nos llegó tu pedido el 26/12/2026.");
    expect(deprueba).not.toContain("creá el punto de venta");
  });

  it("verifica con ARCA, y si la niega dice qué revisar", () => {
    const aprobada = { avisada: HOY, aprobada: HOY };
    expect(boton(autorizando(aprobada), "Verificar con ARCA")).toBeDefined();
    const negada = autorizando({
      ...aprobada,
      conexion: "DENIED",
      control: {
        resultado: "NEGADA",
        detalle: "ARCA no reconoce la autorización de la empresa.",
        fecha: HOY,
      },
    });
    expect(titulo(negada)).toBe("Verificación");
    expect(negada).toContain("ARCA no reconoce la autorización de la empresa.");
    expect(negada).toContain("para la empresa correcta");
    expect(boton(negada, "Ver los pasos en ARCA")).toBeDefined();
  });

  it("con certificado propio pide, carga y prueba el suyo", () => {
    const html = alta({
      certificadoPropio: { ...CERTIFICADO, comprobado: false },
    });
    expect(titulo(html)).toBe("Tu certificado");
    expect(html).toContain("Paso 3 de 5");
    expect(boton(html, "Probar la conexión")).toBeDefined();
    // Todavía no factura: no hay nada que se pueda cortar al renovarlo.
    expect(html).not.toContain("Cambialo en un momento tranquilo");
  });

  it("el último paso activa cada sucursal con punto, o avisa que falta habilitarlo", () => {
    const sucursales = [
      sucursalDeEjemplo({ punto: 3 }),
      sucursalDeEjemplo({ id: "norte", nombre: "Norte" }),
    ];
    const lista = autorizando(CONECTADA, { sucursales });
    expect(titulo(lista)).toBe("Activación");
    expect(lista).toContain("Punto de venta 00003");
    expect(lista.split(">Revisar y activar<")).toHaveLength(2);
    const pendiente = autorizando(CONECTADA, {
      sucursales,
      activacionDisponible: false,
    });
    expect(pendiente).toContain("Falta un paso nuestro");
    expect(pendiente).not.toContain("Revisar y activar");
  });

  it("si la plataforma la frenó lo dice en cualquier paso", () => {
    expect(
      autorizando({ avisada: HOY, pausada: { motivo: "Falta un dato." } }),
    ).toContain("Motivo: Falta un dato.");
  });

  it("al volver muestra el paso que había quedado abierto", () => {
    const html = alta(
      {
        modalidad: "DELEGATED",
        autorizacion: autorizacionDeEjemplo({ avisada: HOY }),
      },
      { puesto: { "facturacion.paso": "conexion" } },
    );
    expect(titulo(html)).toBe("Cómo te conectás");
    expect(html).toContain("Es la que elegiste");
    expect(boton(html, "Continuar")).toBeDefined();
    // Uno que todavía no se puede abrir no se abre aunque haya quedado puesto.
    expect(
      titulo(
        alta(
          {
            modalidad: "DELEGATED",
            autorizacion: autorizacionDeEjemplo({ avisada: HOY }),
          },
          { puesto: { "facturacion.paso": "activacion" } },
        ),
      ),
    ).toBe("Nuestra aprobación");
  });
});
