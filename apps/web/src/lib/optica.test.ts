import type { FichaDeTrabajo, GraduacionDeOjo } from "@gestion/contracts";
import { describe, expect, it } from "vitest";

import {
  cuandoDelAviso,
  cuandoSeEntrega,
  escribirMedida,
  esferaDeCerca,
  graduacionEnTexto,
  graduacionEscrita,
  graduacionParaEscribir,
  leerMedida,
  MEDIDAS,
  medida,
  transponer,
} from "./optica";
import {
  comoSeCobro,
  hojaDelLibro,
  hojaDeOrden,
  hojaDeRetiro,
  ordenEnTexto,
} from "./optica-imprimir";
import {
  conPrecioDeLista,
  conPreciosDeHoy,
  cuentaDe,
  datosDelTrabajo,
  renglonNuevo,
  trabajoParaEditar,
  trabajoParaRepetir,
  trabajoVacio,
} from "./optica-trabajo";

const vacio: GraduacionDeOjo = {
  esfera: null,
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
const od: GraduacionDeOjo = {
  ...vacio,
  esfera: -225,
  cilindro: -75,
  eje: 180,
  adicion: 200,
  distancia: 315,
};
const graduacion = {
  od,
  oi: { ...vacio, esfera: 150 },
  distanciaTotal: null,
  colorDeContacto: null,
};

const trabajo: FichaDeTrabajo = {
  id: "t1",
  numero: 12,
  tipo: "ANTEOJOS",
  estado: "LISTO",
  cliente: { id: "c1", name: "Ana <Pérez>", phone: "+5491122334455" },
  resumen: "Armazón + Cristales",
  prometidoPara: "2026-12-30",
  dias: 4,
  laboratorio: { id: "l1", name: "Lab Sur" },
  totalMinor: "10000000",
  coberturaMinor: "3000000",
  cobrado: true,
  quedoACuenta: true,
  coberturaCobrada: false,
  avisadoEn: null,
  creadoEn: "2026-12-26T01:30:00.000Z",
  updatedAt: "2026-12-26T12:00:00.000Z",
  domicilio: "Mitre 100, Avellaneda",
  recetaId: "r1",
  receta: {
    id: "r1",
    cliente: { id: "c1", name: "Ana <Pérez>", phone: null },
    fecha: "2026-12-20",
    uso: "MULTIFOCAL",
    medico: "Dra. Gómez",
    matricula: "123",
    graduacion,
    notas: null,
    renovarEl: null,
    anulada: null,
    cargadaPor: "Caro",
    updatedAt: "2026-12-20T12:00:00.000Z",
  },
  tipoDeCristal: "Multifocal",
  material: "Orgánico",
  tratamientos: ["Antirreflejo"],
  medidas: "52-18-140",
  indicaciones: "Bisel fino",
  notas: "Es amiga de Laura",
  laboratorioId: "l1",
  veCostos: true,
  costoMinor: "2500000",
  obraSocialId: "os1",
  obraSocial: { id: "os1", name: "OSDE" },
  afiliado: "55-1",
  autorizacion: "A9",
  renglones: [
    {
      tipo: "ARMAZON",
      productId: "p1",
      descripcion: "Armazón Vulk",
      cantidad: 1,
      precioMinor: "6000000",
    },
    {
      tipo: "CRISTALES",
      productId: null,
      descripcion: "Cristales",
      cantidad: 2,
      precioMinor: "2000000",
    },
  ],
  reponerEl: null,
  cobro: {
    saleId: "s1",
    fecha: "2026-12-26T13:00:00.000Z",
    totalMinor: "7000000",
    aCuentaMinor: "4000000",
  },
  cobroDeObraSocial: null,
  saldoDelClienteMinor: "4000000",
  mensajeDeRetiro: "",
  enLaboratorioEn: null,
  listoEn: null,
  entregadoEn: null,
  anulado: null,
  cargadoPor: "Caro",
  tecnico: { tecnicoNombre: "Luis Paz", tecnicoMatricula: "77" },
  puedeCambiar: true,
};

describe("graduación (SISTEMA-206)", () => {
  it("lee lo escrito sin adivinar", () => {
    expect(leerMedida("-2,25", 100)).toBe(-225);
    expect(leerMedida("−2.5", 100)).toBe(-250);
    expect(leerMedida("+1,5", 100)).toBe(150);
    expect(leerMedida("0,75", 100)).toBe(75);
    expect(leerMedida("neutro", 100)).toBe(0);
    expect(leerMedida("180°", 1)).toBeUndefined();
    expect(leerMedida("180", 1)).toBe(180);
    expect(leerMedida("31,5", 10)).toBe(315);
    expect(leerMedida("", 100)).toBeNull();
    for (const mal of ["2,255", "-", "1,2,3", "dos", "--2", "31,55"])
      expect(leerMedida(mal, mal === "31,55" ? 10 : 100)).toBeUndefined();
    // Nunca «menos cero».
    expect(Object.is(leerMedida("-0", 100), -0)).toBe(false);
  });

  it("escribe siempre con su signo y sus decimales", () => {
    expect(escribirMedida(-225, MEDIDAS.esfera)).toBe("-2,25");
    expect(escribirMedida(150, MEDIDAS.esfera)).toBe("+1,50");
    expect(escribirMedida(0, MEDIDAS.esfera)).toBe("0,00");
    expect(escribirMedida(860, MEDIDAS.curvaBase)).toBe("8,60");
    expect(escribirMedida(315, MEDIDAS.distancia)).toBe("31,5");
    expect(escribirMedida(320, MEDIDAS.distancia)).toBe("32");
    expect(medida("esfera", -225)).toBe("−2,25");
    expect(medida("eje", 5)).toBe("5°");
    expect(medida("eje", null)).toBe("—");
  });

  it("lo que se guarda vuelve igual al corregirlo", () => {
    expect(
      graduacionEscrita(graduacionParaEscribir(graduacion), "MULTIFOCAL"),
    ).toEqual({ graduacion });
  });

  it("dice qué no se entiende y no guarda lo que no se ve", () => {
    const g = graduacionParaEscribir(graduacion);
    expect(
      graduacionEscrita(
        { ...g, oi: { ...g.oi, cilindro: "mucho" } },
        "MULTIFOCAL",
      ),
    ).toEqual({
      error: "Revisá cilindro del ojo izquierdo: va, por ejemplo, -0,75.",
    });
    expect(
      graduacionEscrita(graduacionParaEscribir(undefined), "LEJOS"),
    ).toEqual({ error: "Cargá la graduación de al menos un ojo." });
    // Pasó a lentes de contacto: la distancia pupilar ya no va.
    const deContacto = graduacionEscrita(
      { ...g, od: { ...g.od, curvaBase: "8,6" }, distanciaTotal: "63" },
      "CONTACTO",
    );
    expect(deContacto).toMatchObject({
      graduacion: {
        od: { distancia: null, curvaBase: 860 },
        distanciaTotal: null,
      },
    });
  });

  it("transpone y suma la adición", () => {
    expect(transponer(od)).toMatchObject({
      esfera: -300,
      cilindro: 75,
      eje: 90,
    });
    expect(transponer({ ...od, eje: 20 })?.eje).toBe(110);
    // Ida y vuelta queda igual.
    expect(transponer(transponer({ ...od, eje: 20 })!)).toEqual({
      ...od,
      eje: 20,
    });
    expect(transponer({ ...od, cilindro: null })).toBeNull();
    expect(esferaDeCerca(od)).toBe(-25);
    expect(graduacionEnTexto(graduacion)).toBe(
      "OD −2,25 −0,75 × 180° Ad +2,00 · OI +1,50",
    );
  });
});

describe("cómo viene un trabajo", () => {
  it("un trabajo listo no está atrasado", () => {
    expect(cuandoSeEntrega("EN_LABORATORIO", -1)?.texto).toBe("Atrasado 1 día");
    expect(cuandoSeEntrega("LISTO", -3)).toBeNull();
    expect(cuandoSeEntrega("LISTO", 7)).toBeNull();
    expect(cuandoSeEntrega("A_PEDIR", 0)?.texto).toBe("Para hoy");
    expect(cuandoSeEntrega("ENTREGADO", -3)).toBeNull();
    expect(cuandoSeEntrega("A_PEDIR", null)).toBeNull();
  });
  it("cada aviso lo dice a su manera", () => {
    const con = (dias: number) => ({ dias, fecha: "2026-10-01" });
    expect(cuandoDelAviso("RETIRAR", con(-20))).toEqual({
      texto: "Listo hace 20 días",
      tono: "rojo",
    });
    expect(cuandoDelAviso("RENOVAR", con(-90)).texto).toBe(
      "Le tocaba el 01/10/2026",
    );
    expect(cuandoDelAviso("REPONER", con(3)).texto).toBe("Le toca en 3 días");
  });
});

describe("formulario de un trabajo", () => {
  const base = { ...trabajoVacio("c1"), tipoDeCristal: "Monofocal" };
  const conPrecio = base.renglones.map((r) => ({ ...r, precio: "1.000,50" }));

  it("completa solo la descripción y saca los renglones vacíos", () => {
    const listo = datosDelTrabajo(
      { ...base, renglones: [...conPrecio, renglonNuevo("OTRO")] },
      false,
    );
    expect(listo).toMatchObject({
      datos: {
        customerId: "c1",
        coberturaMinor: "0",
        renglones: [
          { tipo: "ARMAZON", descripcion: "Armazón", precioMinor: "100050" },
          { tipo: "CRISTALES", descripcion: "Cristales: monofocal" },
        ],
      },
    });
    // Sin permiso para ver costos no se manda: la API no lo toca.
    expect("datos" in listo && "costoMinor" in listo.datos).toBe(false);
  });

  it("avisa lo que falta", () => {
    const error = (cambio: Partial<typeof base>) => {
      const r = datosDelTrabajo(
        { ...base, renglones: conPrecio, ...cambio },
        true,
      );
      return "error" in r ? r.error : null;
    };
    expect(error({})).toBeNull();
    expect(error({ clienteId: "" })).toContain("para quién");
    expect(error({ tipoDeCristal: "", renglones: [] })).toContain("qué lleva");
    // Los cristales elegidos no se pierden por no tener precio.
    expect(error({ renglones: base.renglones })).toContain("Falta el precio");
    expect(error({ cobertura: "500" })).toContain("Elegí la obra social");
    expect(
      error({ renglones: [renglonNuevo("OTRO", { precio: "10" })] }),
    ).toContain("Escribí qué es");
  });

  it("la cuenta resta lo que cubre la obra social", () => {
    expect(
      cuentaDe({
        cobertura: "3.000",
        renglones: [
          renglonNuevo("ARMAZON", { precio: "10.000" }),
          renglonNuevo("CRISTALES", { precio: "2.500", cantidad: "2" }),
        ],
      }),
    ).toEqual({ total: 1500000n, cobertura: 300000n, cliente: 1200000n });
  });

  it("editar sin tocar manda lo mismo; repetir arranca de cero en lo de esa vez", () => {
    const igual = datosDelTrabajo(trabajoParaEditar(trabajo), true);
    expect(igual).toMatchObject({
      datos: {
        coberturaMinor: "3000000",
        costoMinor: "2500000",
        afiliado: "55-1",
        renglones: trabajo.renglones,
      },
    });
    expect(trabajoParaRepetir(trabajo)).toMatchObject({
      recetaId: "r1",
      obraSocialId: "os1",
      afiliado: "55-1",
      autorizacion: "",
      cobertura: "",
      prometidoPara: "",
      costo: "",
    });
    const anulada = {
      ...trabajo,
      receta: { ...trabajo.receta!, anulada: { fecha: "x", motivo: "y" } },
    };
    expect(trabajoParaRepetir(anulada).recetaId).toBe("");
  });

  it("el precio que se puso solo sigue a la lista; el escrito a mano queda", () => {
    const [puesto, tocado, aMano] = conPreciosDeHoy(
      [
        renglonNuevo("ARMAZON", {
          productId: "p1",
          precio: "50.000,00",
          deLista: "50.000,00",
        }),
        renglonNuevo("ARMAZON", {
          productId: "p2",
          precio: "40.000,00",
          deLista: "50.000,00",
        }),
        renglonNuevo("CRISTALES", { precio: "30.000,00" }),
      ],
      new Map([
        ["p1", "4500000"],
        ["p2", "4500000"],
      ]),
    );
    expect(puesto).toMatchObject({ precio: "45.000,00", deLista: "45.000,00" });
    expect(tocado!.precio).toBe("40.000,00");
    expect(aMano!.precio).toBe("30.000,00");
    // Ya no se vende: queda sin precio, no con el de antes.
    expect(conPreciosDeHoy([puesto!], new Map([["p1", null]]))[0]!.precio).toBe(
      "",
    );
    // Uno que se corrige va con lo acordado; repetido, con el de hoy.
    const conStock = {
      ...trabajo,
      renglones: trabajo.renglones.map((r) => ({ ...r, productId: "p1" })),
    };
    expect(conPrecioDeLista(trabajoParaEditar(conStock).renglones)).toEqual([]);
    expect(
      conPrecioDeLista(trabajoParaRepetir(conStock).renglones),
    ).toHaveLength(conStock.renglones.length);
  });
});

describe("lo que se imprime", () => {
  it("al laboratorio no le llegan precios, teléfono ni notas internas", () => {
    for (const texto of [
      hojaDeOrden(trabajo, "Óptica Sol"),
      ordenEnTexto(trabajo, "Óptica Sol"),
    ]) {
      expect(texto).toContain("12");
      expect(texto).toContain("−2,25");
      expect(texto).toContain("Bisel fino");
      expect(texto).not.toMatch(/\$ |5491122334455|amiga|OSDE/);
    }
    expect(hojaDeOrden(trabajo, "Óptica Sol")).toContain("Ana &lt;Pérez&gt;");
  });

  it("el cliente ve lo que pagó y lo que le resta", () => {
    const hoja = hojaDeRetiro(trabajo, "Óptica Sol");
    expect(hoja).toContain("Cubre OSDE");
    expect(hoja).toMatch(/Pagado<\/span><span>\$ 30\.000,00/);
    expect(hoja).toMatch(/Resta pagar<\/span><span>\$ 40\.000,00/);
    expect(hoja).not.toMatch(/amiga|25\.000,00/);
    // De noche en Argentina todavía es el día anterior al de UTC.
    expect(hoja).toContain("25/12/2026");
    expect(hojaDeRetiro({ ...trabajo, cobro: null }, "Óptica Sol")).toMatch(
      /Resta pagar<\/span><span>\$ 70\.000,00/,
    );
  });

  it("el libro lleva todo lo pedido, con los anulados a la vista", () => {
    const hoja = hojaDelLibro(
      {
        desde: "2026-12-01",
        hasta: "2026-12-31",
        tecnico: trabajo.tecnico,
        asientos: [
          {
            numero: 12,
            tipo: "ANTEOJOS",
            fecha: "2026-12-25",
            paciente: "Ana",
            domicilio: "Mitre 100",
            fechaDeReceta: "2026-12-20",
            medico: "Dra. Gómez",
            matricula: "123",
            uso: "MULTIFOCAL",
            graduacion,
            entregado: null,
            anulado: true,
          },
        ],
      },
      "Óptica Sol",
      "Centro",
    );
    for (const dato of [
      "Ana",
      "Mitre 100",
      "Dra. Gómez",
      "20/12/2026",
      "31,5 / —",
      "Anulado",
      "Luis Paz",
      "Mat. 77",
      "landscape",
    ])
      expect(hoja).toContain(dato);
  });

  it("dice cómo se cobró", () => {
    expect(comoSeCobro(trabajo.cobro!)).toBe(
      "Pagó $ 30.000,00 · $ 40.000,00 a cuenta · el 26/12/2026, 10:00",
    );
  });
});
