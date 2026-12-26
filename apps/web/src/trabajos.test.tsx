import { renderToStaticMarkup } from "react-dom/server";
import type {
  FichaDeTrabajo,
  Rubro,
  TrabajoDeOptica,
} from "@gestion/contracts";
import { describe, expect, it } from "vitest";

import { DashboardWelcome } from "./dashboard-welcome";
import { Contexto } from "./lib/memoria-de-pantallas";
import { OpticaDelCliente } from "./optica-del-cliente";
import { TablaDeGraduacion } from "./optica-receta";
import { FichaDeTrabajoVista } from "./optica-trabajo-ficha";
import { RenglonDeTrabajo } from "./trabajos-workspace";

const nada = () => undefined;
const trabajo: TrabajoDeOptica = {
  id: "t1",
  numero: 12,
  tipo: "ANTEOJOS",
  estado: "EN_LABORATORIO",
  cliente: { id: "c1", name: "Ana Pérez", phone: null },
  resumen: "Armazón Vulk + Cristales",
  prometidoPara: "2026-12-20",
  dias: -2,
  laboratorio: { id: "l1", name: "Lab Sur" },
  totalMinor: "10000000",
  coberturaMinor: "3000000",
  cobrado: false,
  quedoACuenta: false,
  coberturaCobrada: false,
  avisadoEn: null,
  creadoEn: "2026-12-10T12:00:00.000Z",
  updatedAt: "2026-12-10T12:00:00.000Z",
};
const pagina = { total: 0, pagina: 1, porPagina: 20, puedeCambiar: true };

describe("Trabajos de una óptica (SISTEMA-206)", () => {
  it("en el listado se ve cómo va, si se atrasó y si falta cobrar", () => {
    const ver = (cambios: Partial<TrabajoDeOptica> = {}) =>
      renderToStaticMarkup(
        <RenglonDeTrabajo
          trabajo={{ ...trabajo, ...cambios }}
          onAbrir={nada}
        />,
      );
    for (const texto of [
      "Ana Pérez",
      "N° 12",
      "En el laboratorio",
      "Atrasado 2 días",
      "Lab Sur",
      "$ 70.000,00",
      "Sin cobrar",
    ])
      expect(ver()).toContain(texto);
    expect(ver({ cobrado: true })).toContain("Cobrado");
    expect(ver({ cobrado: true, quedoACuenta: true })).toContain(
      "Dejó a cuenta",
    );
    // Anulado, o todo a cargo de la obra social: no hay nada que cobrar.
    expect(ver({ estado: "ANULADO" })).not.toContain("Sin cobrar");
    expect(ver({ coberturaMinor: "10000000" })).not.toContain("Sin cobrar");
  });

  it("quien vende cobra el trabajo aunque no lo pueda cambiar", () => {
    const ficha: FichaDeTrabajo = {
      ...trabajo,
      domicilio: null,
      recetaId: null,
      receta: null,
      tipoDeCristal: null,
      material: null,
      tratamientos: [],
      medidas: null,
      indicaciones: null,
      notas: null,
      laboratorioId: null,
      veCostos: false,
      costoMinor: null,
      obraSocialId: "os1",
      obraSocial: { id: "os1", name: "OSDE" },
      afiliado: null,
      autorizacion: null,
      renglones: [],
      reponerEl: null,
      cobro: null,
      cobroDeObraSocial: null,
      saldoDelClienteMinor: "0",
      mensajeDeRetiro: "",
      enLaboratorioEn: null,
      listoEn: null,
      entregadoEn: null,
      anulado: null,
      cargadoPor: "Caro",
      tecnico: { tecnicoNombre: null, tecnicoMatricula: null },
      puedeCambiar: false,
    };
    const ver = (cambios: Partial<FichaDeTrabajo>, vende: boolean) =>
      renderToStaticMarkup(
        <Contexto.Provider
          value={{
            inventario: {},
            compras: {},
            ofertas: {},
            pagar: { pagina: {}, opciones: {} },
            productos: { pagina: {}, metricas: {} },
            vistas: new Map([
              [JSON.stringify(["trabajo", "t1"]), { ...ficha, ...cambios }],
            ]),
          }}
        >
          <FichaDeTrabajoVista
            token="t"
            organizationId="o"
            branchId="b"
            veCostos={false}
            id="t1"
            empresa="Óptica"
            {...(vende ? { onCobrar: nada } : {})}
            onVolver={nada}
            onAbrir={nada}
            onAviso={nada}
          />
        </Contexto.Provider>,
      );
    const cajero = ver({}, true);
    expect(cajero).toContain("Cobrar $");
    expect(cajero).toContain("Cargar a OSDE");
    expect(cajero).not.toContain(">Editar<");
    expect(ver({}, false)).not.toContain("Cobrar $");
    const anulado = { fecha: "2026-12-26T12:00:00.000Z", motivo: "Error" };
    expect(ver({ estado: "ANULADO", anulado }, true)).not.toContain("Cobrar $");
  });

  it("la tabla muestra sólo las columnas con algo", () => {
    const ojo = {
      esfera: -225,
      cilindro: null,
      eje: null,
      adicion: null,
      prisma: null,
      base: null,
      distancia: null,
      altura: null,
      curvaBase: null,
      diametro: null,
    };
    const tabla = renderToStaticMarkup(
      <TablaDeGraduacion
        uso="LEJOS"
        graduacion={{
          od: ojo,
          oi: { ...ojo, prisma: 100, base: "NASAL" },
          distanciaTotal: 630,
          colorDeContacto: null,
        }}
      />,
    );
    expect(tabla).toContain("−2,25");
    expect(tabla).toContain("Prisma");
    expect(tabla).toContain("Nasal");
    expect(tabla).toContain("63 mm");
    expect(tabla).not.toContain("Altura");
    expect(tabla).not.toContain("Curva base");
  });

  it("en la ficha del cliente no se dice que no tiene si no se pudo leer", () => {
    const ver = (leido: boolean, puedeCambiar = true) =>
      renderToStaticMarkup(
        <OpticaDelCliente
          token="t"
          organizationId="o"
          cliente={{ id: "c1", name: "Ana", active: true }}
          optica={{
            branchId: "b1",
            empresa: "Óptica",
            veCostos: false,
            onAbrirTrabajo: nada,
          }}
          recetas={leido ? { ...pagina, puedeCambiar, items: [] } : undefined}
          trabajos={
            leido
              ? {
                  ...pagina,
                  puedeCambiar,
                  items: [trabajo],
                  cuenta: {
                    A_PEDIR: 0,
                    EN_LABORATORIO: 1,
                    LISTO: 0,
                    ENTREGADO: 0,
                    ANULADO: 0,
                  },
                }
              : undefined
          }
          onCambio={nada}
        />,
      );
    expect(ver(false)).toContain("No se pudieron traer sus recetas");
    expect(ver(true)).toContain("Todavía no tiene recetas");
    expect(ver(true)).toContain("Trabajo N° 12");
    expect(ver(true)).toContain(">Receta<");
    expect(ver(true, false)).not.toContain(">Receta<");
  });

  it("Inicio lleva los anteojos sólo en una óptica", () => {
    const inicio = (rubro: Rubro) =>
      renderToStaticMarkup(
        <DashboardWelcome
          branchName="Centro"
          conMedicamentos={rubro === "FARMACIA"}
          rubro={rubro}
        />,
      );
    const cristal = 'width="49" height="40"';
    expect(inicio("OPTICA")).toContain(cristal);
    expect(inicio("OPTICA")).not.toContain("M161 24h27");
    for (const rubro of ["FARMACIA", "VETERINARIA", "COMERCIO"] as const)
      expect(inicio(rubro)).not.toContain(cristal);
  });
});
