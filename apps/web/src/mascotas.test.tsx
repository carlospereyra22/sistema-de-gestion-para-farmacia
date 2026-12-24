import { renderToStaticMarkup } from "react-dom/server";
import type {
  AtencionDeMascota,
  Mascota,
  Rubro,
  TurnoDeMascota,
} from "@gestion/contracts";
import { describe, expect, it } from "vitest";

import { DashboardWelcome } from "./dashboard-welcome";
import { OtrasDelDueno, RenglonDeHistoria } from "./mascota-ficha";
import { hojaDeMascota } from "./lib/mascotas-imprimir";
import { filtrarHistoria, pesosDe } from "./lib/mascotas";
import { EvolucionDelPeso } from "./mascota-peso";
import { RenglonDeTurno } from "./turnos-agenda";
import { MascotasDelCliente } from "./mascotas-del-cliente";
import { RenglonDeMascota, RenglonParaAvisar } from "./mascotas-workspace";

const nada = () => undefined;
const luna: Mascota = {
  id: "m1",
  name: "Luna",
  especie: "PERRO",
  raza: "Caniche",
  sexo: "HEMBRA",
  castrada: true,
  nacimiento: "2022-12-24",
  color: null,
  microchip: null,
  alergias: null,
  notas: null,
  fallecidaOn: null,
  active: true,
  updatedAt: "2026-12-24T12:00:00.000Z",
  dueno: { id: "c1", name: "Ana Pérez", phone: "+5491122334455" },
  proximo: {
    atencionId: "a1",
    tipo: "VACUNA",
    titulo: "Antirrábica",
    fecha: "2026-12-20",
    dias: -4,
    avisadaEn: null,
  },
};
const vacuna: AtencionDeMascota = {
  id: "a1",
  tipo: "VACUNA",
  fecha: "2025-12-20",
  titulo: "Antirrábica",
  detalle: null,
  indicaciones: null,
  pesoGramos: 5250,
  temperaturaDecimas: null,
  lote: "L-88",
  profesional: "Dra. Gómez",
  proximaFecha: "2026-12-20",
  proximaPendiente: true,
  avisadaEn: null,
  anulada: null,
  cargadaPor: "Ana",
  updatedAt: "2025-12-20T12:00:00.000Z",
};
const historia = (cambios: Partial<AtencionDeMascota>, puedeCambiar = true) =>
  renderToStaticMarkup(
    <RenglonDeHistoria
      atencion={{ ...vacuna, ...cambios }}
      puedeCambiar={puedeCambiar}
      onCorregir={nada}
      onAnular={nada}
      onImprimir={nada}
      onMandar={nada}
      onYaEsta={nada}
    />,
  );

describe("Mascotas (SISTEMA-202)", () => {
  it("en el listado se ve de quién es, qué le toca y si tiene alergias", () => {
    const ver = (mascota: Mascota) =>
      renderToStaticMarkup(
        <RenglonDeMascota mascota={mascota} hoy="2026-12-24" onAbrir={nada} />,
      );
    expect(ver(luna)).toContain("Ana Pérez");
    expect(ver(luna)).toContain("Antirrábica");
    expect(ver(luna)).not.toContain("alergias");
    expect(ver({ ...luna, alergias: "Penicilina" })).toContain(
      "Tiene alergias o cuidados",
    );
  });

  it("de una que falleció no se muestra que le toca algo", () => {
    const html = renderToStaticMarkup(
      <RenglonDeMascota
        mascota={{ ...luna, fallecidaOn: "2026-12-01" }}
        hoy="2026-12-24"
        onAbrir={nada}
      />,
    );
    expect(html).toContain("Falleció");
    expect(html).not.toContain("Antirrábica");
  });

  it("la historia muestra el peso, el lote y la próxima fecha", () => {
    const html = historia({});
    expect(html).toContain("5,25 kg");
    expect(html).toContain("L-88");
    expect(html).toContain("Ya está");
    expect(historia({ proximaPendiente: false })).toContain("lista");
  });

  it("una anulada queda a la vista, con el motivo y sin botones", () => {
    const html = historia({
      anulada: { motivo: "Era de otra mascota", fecha: "2026-01-01T12:00:00Z" },
    });
    expect(html).toContain("Era de otra mascota");
    expect(html).toContain("line-through");
    expect(html).not.toContain("<button");
  });

  it("sin permiso para cambiar, no hay botones", () => {
    expect(historia({}, false)).not.toContain("<button");
    const aviso = (puedeCambiar: boolean) =>
      renderToStaticMarkup(
        <RenglonParaAvisar
          renglon={{
            mascota: luna,
            proximo: luna.proximo!,
            mensaje: "Hola",
            tambien: [],
            mensajeDeTodo: null,
            turno: null,
          }}
          puedeCambiar={puedeCambiar}
          ocupado={false}
          onAbrir={nada}
          onAvisar={nada}
          onYaEsta={nada}
        />,
      );
    expect(aviso(true)).toContain("Avisar");
    expect(aviso(false)).not.toContain("Ya está");
  });

  it("la curva del peso sale con dos o más y sin los anulados", () => {
    const antes = {
      ...vacuna,
      id: "a0",
      fecha: "2025-06-01",
      pesoGramos: 4000,
    };
    const mal = {
      ...vacuna,
      id: "a9",
      fecha: "2025-07-01",
      pesoGramos: 90000,
      anulada: { fecha: "2025-07-01T12:00:00Z", motivo: "Error" },
    };
    expect(pesosDe([vacuna, mal, antes]).map((p) => p.gramos)).toEqual([
      4000, 5250,
    ]);
    const ver = (lista: AtencionDeMascota[]) =>
      renderToStaticMarkup(<EvolucionDelPeso atenciones={lista} />);
    expect(ver([vacuna])).toBe("");
    expect(ver([vacuna, antes])).toContain("de 4 kg a 5,25 kg");
    // Siempre el mismo peso: sin dividir por cero.
    expect(ver([vacuna, { ...antes, pesoGramos: 5250 }])).not.toContain("NaN");
  });

  it("lo impreso no lleva anuladas ni deja pasar código", () => {
    const datos = {
      empresa: "Vet <Sur>",
      mascota: { ...luna, name: "<b>Luna</b>" },
      hoy: "2026-12-24",
    };
    const anulada = {
      ...vacuna,
      titulo: "Mal cargada",
      anulada: { fecha: "2026-01-01T12:00:00Z", motivo: "Error" },
    };
    const libreta = hojaDeMascota(
      { que: "libreta" },
      { ...datos, atenciones: [vacuna, anulada] },
    );
    expect(libreta).toContain("Antirrábica");
    expect(libreta).toContain("20/12/2026");
    expect(libreta).not.toContain("Mal cargada");
    expect(libreta).not.toContain("<b>Luna");
    expect(libreta).toContain("Vet &lt;Sur&gt;");
    // Las indicaciones que se lleva el dueño no traen el diagnóstico.
    const hoja = hojaDeMascota(
      {
        que: "indicaciones",
        atencion: {
          ...vacuna,
          detalle: "Diagnóstico interno",
          indicaciones: "Reposo 3 días",
        },
      },
      { ...datos, atenciones: [] },
    );
    expect(hoja).toContain("Reposo 3 días");
    expect(hoja).not.toContain("Diagnóstico interno");
  });

  it("un turno muestra lo que se puede hacer según cómo va", () => {
    const turno: TurnoDeMascota = {
      id: "t1",
      fecha: "2026-12-26",
      hora: "10:30",
      minutos: 45,
      tipo: "CONSULTA",
      motivo: "Control general",
      profesional: "Dra. Gómez",
      notas: null,
      estado: "PENDIENTE",
      avisadoEn: null,
      atencionId: null,
      updatedAt: "2026-12-24T12:00:00.000Z",
      mascota: luna,
      mensaje: "Hola",
    };
    const ver = (cambios: Partial<TurnoDeMascota>, puedeCambiar = true) =>
      renderToStaticMarkup(
        <RenglonDeTurno
          turno={{ ...turno, ...cambios }}
          puedeCambiar={puedeCambiar}
          ocupado={false}
          onAbrir={nada}
          onEstado={nada}
          onHacer={nada}
        />,
      );
    expect(ver({})).toContain("a 11:15");
    expect(ver({})).toContain("Atender");
    expect(ver({ estado: "ATENDIDO", atencionId: "a1" })).not.toContain(
      "Atender",
    );
    expect(ver({ estado: "CANCELADO" })).not.toContain("Recordarle");
    expect(ver({}, false)).not.toContain("Atender");
  });

  it("un cliente con varios animales: se ve qué le toca a cada uno", () => {
    const html = renderToStaticMarkup(
      <OtrasDelDueno
        dueno="Ana Pérez"
        actual="Luna"
        otras={[
          { id: "m2", name: "Milo", especie: "GATO", proximo: luna.proximo },
          { id: "m3", name: "Kira", especie: "PERRO", proximo: null },
        ]}
        onAbrir={nada}
      />,
    );
    for (const texto of ["Luna", "Milo", "Kira"]) expect(html).toContain(texto);
    expect(html.match(/bg-rose-50/g)).toHaveLength(1);
    // Sin permiso para cargar no se ofrece otra.
    expect(html).not.toContain("Otra mascota");
  });

  it("la historia se puede seguir por tipo o por peso", () => {
    const consulta = {
      ...vacuna,
      id: "a2",
      tipo: "CONSULTA" as const,
      pesoGramos: null,
    };
    const ids = (filtro: Parameters<typeof filtrarHistoria>[1]) =>
      filtrarHistoria([vacuna, consulta], filtro).map((a) => a.id);
    expect(ids("TODO")).toEqual(["a1", "a2"]);
    expect(ids("CONSULTA")).toEqual(["a2"]);
    expect(ids("PESO")).toEqual(["a1"]);
  });

  it("en la ficha del cliente, si la lectura falló no dice que no tiene", () => {
    const ver = (
      mascotas: Parameters<typeof MascotasDelCliente>[0]["mascotas"],
    ) =>
      renderToStaticMarkup(
        <MascotasDelCliente
          token="t"
          organizationId="o"
          cliente={{ id: "c1", name: "Ana Pérez", active: true }}
          mascotas={mascotas}
          onVer={nada}
        />,
      );
    expect(ver(undefined)).toContain("No se pudieron traer");
    const vacia = { items: [], total: 0, pagina: 1, porPagina: 20 };
    expect(ver({ ...vacia, puedeCambiar: true })).toContain(
      "Todavía no tiene mascotas",
    );
    expect(ver({ ...vacia, puedeCambiar: true })).toContain("Agregar");
    expect(ver({ ...vacia, puedeCambiar: false })).not.toContain("Agregar");
  });

  it("Inicio lleva el dibujo de la veterinaria sólo en ese rubro", () => {
    const inicio = (rubro: Rubro) =>
      renderToStaticMarkup(
        <DashboardWelcome
          branchName="Centro"
          conMedicamentos={rubro === "FARMACIA"}
          rubro={rubro}
        />,
      );
    // La cabeza del perro.
    const perro = 'rx="31" ry="33"';
    expect(inicio("VETERINARIA")).toContain(perro);
    // Ni la cruz de la farmacia.
    expect(inicio("VETERINARIA")).not.toContain("M161 24h27");
    for (const rubro of ["FARMACIA", "PANALERA", "COMERCIO"] as const)
      expect(inicio(rubro)).not.toContain(perro);
  });
});
