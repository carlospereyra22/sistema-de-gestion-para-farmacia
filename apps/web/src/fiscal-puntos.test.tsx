import type {
  PuntoDeVentaArca,
  PuntosDeLaEmpresa,
  SeriesDeLaSucursal,
  VinculoArca,
} from "@gestion/contracts";
import { describe, expect, it } from "vitest";
import { ConfirmarActivacion } from "./fiscal-activacion";
import {
  ElegirPunto,
  NumeracionDelPunto,
  PuntosDeVenta,
} from "./fiscal-puntos";
import {
  CERTIFICADO,
  CONECTADA,
  HOY,
  autorizacionDeEjemplo,
  contextoDeEjemplo,
  dibujar,
  sucursalDeEjemplo,
  vinculoDeEjemplo,
} from "./lib/vinculo-de-ejemplo";

/** El texto sin las etiquetas, como lo lee la persona. */
const loQueSeLee = (html: string) => html.replace(/<[^>]+>/g, "");

const punto = (
  numero: number,
  cambios: Partial<PuntoDeVentaArca> = {},
): PuntoDeVentaArca => ({
  numero,
  tipo: "CAE - Monotributo",
  sirve: true,
  motivo: null,
  sucursalId: null,
  enOtraEmpresa: false,
  ...cambios,
});
const leidos = (
  cambios: Partial<PuntosDeLaEmpresa> = {},
): PuntosDeLaEmpresa => ({
  ambiente: "PRODUCTION",
  sinListado: false,
  puntos: [
    punto(3),
    punto(4, { sirve: false, motivo: "Está bloqueado en ARCA." }),
  ],
  porCrear: [],
  ...cambios,
});
const pantalla = (
  puntos?: PuntosDeLaEmpresa,
  cambios: Partial<VinculoArca> = {},
) =>
  dibujar(
    <PuntosDeVenta
      {...contextoDeEjemplo(
        vinculoDeEjemplo({
          modalidad: "DELEGATED",
          autorizacion: CONECTADA,
          ...cambios,
          sucursales: [
            sucursalDeEjemplo({ punto: 3 }),
            sucursalDeEjemplo({ id: "norte", nombre: "Norte", domicilio: "" }),
          ],
        }),
      )}
    />,
    { leido: puntos ? { "puntos-de-arca": puntos } : {} },
  );

describe("puntos de venta de cada sucursal (SISTEMA-207)", () => {
  it("muestra el de cada una y lo que falta elegir", () => {
    const html = pantalla(leidos());
    for (const dato of ["Centro", "00003", "Cambiar", "Norte", "Sin elegir"])
      expect(html).toContain(dato);
    expect(html).toContain("Otros puntos que tenés en ARCA (1)");
    expect(html).toContain("Está bloqueado en ARCA.");
    expect(html).toContain("Volver a leer de ARCA");
  });

  it("sin haberlos leído no deja elegir", () => {
    const html = pantalla();
    expect(html).toContain("Leyendo en ARCA los puntos de la empresa");
    expect(html.split('disabled=""')).toHaveLength(3);
  });

  it("sin conexión con ARCA muestra los que usa, pero no los va a leer", () => {
    const sinAprobar = pantalla(leidos(), {
      autorizacion: autorizacionDeEjemplo({ avisada: HOY }),
    });
    expect(sinAprobar).toContain("00003");
    expect(sinAprobar).toContain("cuando la empresa esté conectada");
    expect(sinAprobar).not.toContain("leer de ARCA");
    expect(sinAprobar.split('disabled=""')).toHaveLength(3);
    // Con certificado propio alcanza con que esté vigente.
    const propio = (vigente: boolean) =>
      pantalla(leidos(), {
        modalidad: "OWN",
        autorizacion: null,
        certificadoPropio: { ...CERTIFICADO, vigente },
      });
    expect(propio(true)).toContain("Volver a leer de ARCA");
    expect(propio(false)).toContain("cuando la empresa esté conectada");
  });

  it("dice cuál falta crear, con los datos que pide ARCA", () => {
    const html = pantalla(
      leidos({
        porCrear: [
          {
            sucursalId: "norte",
            sucursal: "Norte",
            numero: 5,
            sistema: "Factura electrónica - Monotributo - Web Services",
            domicilio: "",
          },
        ],
      }),
    );
    expect(html).toContain("Falta crear un punto de venta en ARCA");
    expect(html).toContain("A/B/M de puntos de venta");
    expect(html).toContain("Copiar para mi contador");
    expect(html).toContain("Ya lo creé, leer de ARCA");
    expect(html).toContain("el del local (tiene que estar cargado antes");
  });
});

describe("elegir el punto de una sucursal (SISTEMA-207)", () => {
  const ventana = (puntos: PuntosDeLaEmpresa, actual: number | null = null) =>
    dibujar(
      <ElegirPunto
        sucursal={sucursalDeEjemplo({ punto: actual })}
        puntos={puntos}
        leerSeries={async (numero) => ({
          punto: numero,
          series: [],
          deOtroSistema: false,
        })}
        onGuardar={async () => undefined}
        onClose={() => undefined}
      />,
    );

  it("si hay uno solo viene elegido, pero hay que confirmar que no se comparte", () => {
    const html = ventana(leidos());
    expect(html).toContain("00003 · CAE - Monotributo");
    expect(html).toContain("Este punto lo usa sólo este sistema");
    expect(html).toMatch(/<button type="submit"[^>]*disabled=""/);
  });

  it("al elegirlo pregunta por qué número va", () => {
    const con = ventana(leidos());
    expect(con).toContain("Consultando en ARCA por qué número va");
    expect(ventana(leidos({ puntos: [punto(3), punto(5)] }))).not.toContain(
      "Consultando en ARCA",
    );
  });

  it("quien viene de otro programa ve que la numeración sigue donde quedó", () => {
    const con = (ultimo: number) =>
      dibujar(
        <NumeracionDelPunto
          leidas={{
            punto: 3,
            series: [{ tipo: 11, nombre: "Factura C", ultimo }],
            deOtroSistema: ultimo > 0,
          }}
        />,
      );
    expect(loQueSeLee(con(128))).toContain(
      "La última Factura C fue la 00003-00000128 y la próxima sale con el 00003-00000129.",
    );
    expect(loQueSeLee(con(0))).toContain(
      "la primera sale con el 00003-00000001.",
    );
  });

  it("si no queda ninguno libre explica qué hacer", () => {
    expect(
      ventana(leidos({ puntos: [punto(3, { enOtraEmpresa: true })] })),
    ).toContain("No hay puntos libres");
  });

  it("en la ARCA de prueba se escribe, porque no los informa", () => {
    const html = ventana(leidos({ sinListado: true, puntos: [] }));
    expect(html).toContain("La ARCA de prueba no informa los puntos");
    expect(html).toContain('inputMode="numeric"');
  });
});

describe("activar una sucursal (SISTEMA-207)", () => {
  const series: SeriesDeLaSucursal = {
    punto: 3,
    series: [
      { tipo: 11, nombre: "Factura C", ultimo: 127 },
      { tipo: 13, nombre: "Nota de crédito C", ultimo: 0 },
    ],
    deOtroSistema: false,
  };
  const ventana = (leidas?: SeriesDeLaSucursal) =>
    dibujar(
      <ConfirmarActivacion
        sucursal="Centro"
        perfil={vinculoDeEjemplo().perfil}
        leidas={leidas}
        onReintentar={() => undefined}
        onConfirm={async () => undefined}
        onClose={() => undefined}
      />,
    );
  const principal = (html: string) =>
    html.match(/<button type="submit"[^>]*>/)![0];

  it("muestra con qué número sigue cada comprobante", () => {
    const html = ventana(series);
    for (const dato of [
      "Activar la facturación en Centro",
      "Farmacia Norte SRL",
      "30-71111111-8",
      "Próxima Factura C",
      "00003-00000128",
      "Próxima Nota de crédito C",
      "00003-00000001",
      "Activar no emite ninguna",
    ])
      expect(html).toContain(dato);
    expect(principal(html)).not.toContain("disabled=");
  });

  it("sin saber por qué número va no se puede activar", () => {
    expect(principal(ventana())).toContain('disabled=""');
  });

  it("si el punto era de otro programa pide confirmar que ya no lo usa", () => {
    const html = ventana({ ...series, deOtroSistema: true });
    expect(loQueSeLee(html)).toContain("Última Factura C: 00003-00000127.");
    expect(html).toContain("El otro programa ya no factura con este punto.");
    expect(principal(html)).toContain('disabled=""');
  });
});
