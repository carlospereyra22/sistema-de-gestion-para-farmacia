import {
  buscarEnLista,
  compararConPadron,
  fichaDeLaFila,
  medicamentosQueFaltan,
  parseFeb,
  parseIoma,
  parseSiafar,
  planLista,
  prepararBusqueda,
} from "./listas-precios";
import { ListasPreciosService } from "./listas-precios.service";

const celda = (x: number, texto: string) =>
  `BT ${x} 651.97 Td (${texto}) Tj ET\n`;
const renglon = (
  nombre: string,
  presentacion: string,
  precio: string,
  laboratorio = "Elea",
  pami = "-",
) =>
  celda(34.02, "abacavir") +
  celda(147.4, nombre) +
  celda(260.79, presentacion) +
  celda(365.67, laboratorio) +
  celda(461.7, precio) +
  celda(531.2, pami);
const pdf = (contenido: string) =>
  new Uint8Array(Buffer.from(`%PDF-1.3\n${contenido}`, "latin1"));

const item = (cambios = {}) => ({
  name: "ZOLOM",
  presentation: "10 mg comp.x 30",
  laboratory: "Elea",
  priceSource: "preciosderemedios",
  priceMinor: 100000n,
  sourceRowKey: "",
  ...cambios,
});
const fila = (priceMinor: number, cambios = {}) => ({
  nombre: "ZOLOM",
  presentacion: "10 mg comp.x 30",
  laboratorio: "Elea",
  priceMinor,
  ...cambios,
});

describe("lista de SIAFAR (SISTEMA-166)", () => {
  it("lee nombre, presentación, laboratorio y precio con centavos", () => {
    expect(
      parseSiafar(
        pdf(
          celda(31.18, "MONODROGA NOMBRE PRECIO") +
            renglon(
              "NI¥OS \\(X\\)",
              "300 mg comp.x 60",
              "1.118.930,71",
              "Elea",
              "12.487,43",
            ) +
            renglon("SIN PRECIO", "x 1", "-", "Elea", "9.000,00"),
        ),
      ),
    ).toEqual([
      {
        nombre: "NIÑOS (X)",
        presentacion: "300 mg comp.x 60",
        laboratorio: "Elea",
        priceMinor: 111893071,
      },
    ]);
  });

  it("rechaza lo que no es un PDF", () => {
    expect(() => parseSiafar(Buffer.from("<html>"))).toThrow("PDF");
  });

  it("confirma el mismo precio y aplica la suba", () => {
    // Los centavos que el padrón no trae no cuentan como cambio.
    expect(planLista([item()], [fila(100041)])).toMatchObject({
      aplicar: [{ priceMinor: 100000n }],
      cambiadas: 0,
      enlazadas: 1,
    });
    expect(planLista([item()], [fila(108000)])).toMatchObject({
      aplicar: [{ priceMinor: 108000n }],
      cambiadas: 1,
    });
  });

  it("nunca baja un precio ni aplica un salto de más del doble", () => {
    expect(planLista([item()], [fila(80000)])).toMatchObject({
      aplicar: [],
      atrasadas: 1,
    });
    expect(planLista([item()], [fila(250000)])).toMatchObject({
      aplicar: [],
      dudosas: 1,
      saltos: [{ priceMinor: 250000n }],
    });
  });

  it("no cambia lo leído de AlfaBeta, sólo lo confirma", () => {
    const propio = item({ priceSource: "alfabeta" });
    expect(planLista([propio], [fila(108000)]).aplicar).toEqual([]);
    expect(planLista([propio], [fila(100000)]).aplicar).toHaveLength(1);
    // Más del doble: se vuelve a mirar en AlfaBeta (SISTEMA-176).
    expect(planLista([propio], [fila(250000)])).toMatchObject({
      aplicar: [],
      saltos: [{ priceMinor: 250000n }],
    });
  });

  it("con el nombre cortado o repetido exige el laboratorio", () => {
    const largo = item({ name: "ABACAVIR LAMIVUDINA TRB PHARMA" });
    expect(
      planLista(
        [largo],
        [fila(100000, { nombre: "ABACAVIR LAMIVUDINA TRB P" })],
      ).aplicar,
    ).toHaveLength(1);
    const repetidas = [
      fila(100000),
      fila(120000, { laboratorio: "Otro laborator" }),
    ];
    expect(planLista([item()], repetidas).aplicar).toMatchObject([
      { priceMinor: 100000n },
    ]);
    expect(
      planLista([item({ laboratory: "Tercero" })], repetidas).aplicar,
    ).toEqual([]);
  });

  it("enlaza el mismo remedio escrito distinto y después sigue ese renglón", () => {
    const septicide = item({
      name: "SEPTICIDE 500",
      presentation: "500 mg comp.x 10",
    });
    const lista = (precio: number) => [
      fila(precio, { nombre: "SEPTICIDE", presentacion: "500 mg comp.x 10" }),
      fila(precio, { nombre: "SEPTICIDE", presentacion: "500 mg comp.x 20" }),
    ];
    const [enlazada] = planLista([septicide], lista(100000)).aplicar;
    expect(enlazada).toMatchObject({ priceMinor: 100000n });
    // Sin el mismo precio no hay prueba de que sea el mismo.
    expect(planLista([septicide], lista(103000)).aplicar).toEqual([]);
    const seguida = item({
      ...septicide,
      priceSource: "listas",
      sourceRowKey: enlazada!.rowKey,
    });
    expect(planLista([seguida], lista(103000))).toMatchObject({
      aplicar: [{ priceMinor: 103000n }],
      cambiadas: 1,
    });
  });

  it("no enlaza otra cantidad, dosis ni forma aunque cueste lo mismo", () => {
    const dactilus = item({ name: "DACTILUS 10", presentation: "comp.x 30" });
    for (const presentacion of [
      "10 mg comp.x 28",
      "20 mg comp.x 30",
      "10 mg gel x 30",
    ])
      expect(
        planLista(
          [dactilus],
          [fila(100000, { nombre: "DACTILUS", presentacion })],
        ).aplicar,
      ).toEqual([]);
  });

  it("no toma el renglón de otra ficha y corrige la que ya lo tomó (SISTEMA-171)", () => {
    const blister = item({
      name: "IBU 400",
      presentation: "400mg blist.comp.x 10",
      priceMinor: 364000n,
    });
    const comun = { name: "IBU 400", presentation: "400 mg comp.x 10" };
    const renglon = (presentacion: string, priceMinor: number) =>
      fila(priceMinor, { nombre: "IBU 400", presentacion, laboratorio: "" });
    const suyo = renglon("400mg blist.comp.x 10", 191300);
    const ajeno = renglon("400 mg comp.x 10", 364000);
    // Mismo precio y medidas, pero ese renglón es del IBU 400 común.
    expect(planLista([blister], [ajeno], [comun]).aplicar).toEqual([]);
    const cruzada = {
      ...blister,
      priceSource: "listas",
      sourceRowKey: "ibu400|400mgcompx10",
    };
    expect(planLista([cruzada], [ajeno], [comun]).aplicar).toEqual([]);
    expect(planLista([cruzada], [suyo, ajeno], [comun])).toMatchObject({
      aplicar: [{ priceMinor: 191300n, rowKey: "ibu400|400mgblistcompx10" }],
      cambiadas: 1,
      atrasadas: 0,
    });
    // Una enlazada a su propio renglón sigue sin bajar.
    expect(
      planLista(
        [{ ...cruzada, sourceRowKey: "ibu400|400mgblistcompx10" }],
        [suyo, ajeno],
        [comun],
      ),
    ).toMatchObject({ aplicar: [], atrasadas: 1 });
  });

  it("único con ese nombre: reconoce la presentación escrita de otra forma (SISTEMA-168)", () => {
    const dermicol = item({
      name: "DERMICOL TRIO",
      presentation: "fco.got. x 15 g",
    });
    const otra = (precio: number, presentacion = "emul.der.fco.got.x15g") =>
      fila(precio, {
        nombre: "DERMICOL TRIO",
        presentacion,
        laboratorio: "",
      });
    expect(planLista([dermicol], [otra(103000)]).aplicar).toMatchObject([
      { priceMinor: 103000n },
    ]);
    // Con otras medidas sólo vale si además cuesta lo mismo.
    expect(
      planLista([dermicol], [otra(100000, "fco.got. x 1 unid.")]).aplicar,
    ).toHaveLength(1);
    expect(
      planLista([dermicol], [otra(103000, "fco.got. x 30 g")]).aplicar,
    ).toEqual([]);
    // Si hay otro con ese nombre, en la lista o en la base, no se sabe cuál es.
    expect(
      planLista([dermicol], [otra(103000), otra(150000, "cr.x 30 g")]).aplicar,
    ).toEqual([]);
    expect(
      planLista(
        [dermicol],
        [otra(103000)],
        [{ name: "DERMICOL TRIO", presentation: "cr.x 30 g" }],
      ).aplicar,
    ).toEqual([]);
  });

  it("si discrepa con muchos no aplica ninguno", () => {
    const items = Array.from({ length: 20 }, (_, n) =>
      item({ name: `ZOLOM ${n}` }),
    );
    const plan = planLista(
      items,
      items.map((uno, n) => fila(n < 8 ? 1000 : 100000, { nombre: uno.name })),
    );
    expect(plan).toMatchObject({ sospechosa: true, aplicar: [] });
  });
});

describe("lista de FEB (SISTEMA-166)", () => {
  const tr = (nombre: string, presentacion: string, precio: string) =>
    `<tr class="">
      <td>ampicilina<br /></td>
      <td>${nombre}</td>
      <td>${presentacion}</td>
      <td class="ar"><span class="dn">PRECIO DE LISTA: </span>${precio}</td>
      <td class="ar"><span class="dn">IOMA: </span>$7.702,00</td>
      <td class="ar"><span class="dn">A CARGO DEL AFILIADO: </span>$31.111,00</td>
    </tr>`;

  it("toma el precio de lista, no lo que paga el afiliado", () => {
    expect(
      parseFeb(
        `<table><tr class="tal"><th>Medicamento</th></tr>${tr("AMPIGEN &amp; CIA", "500 mg  f.a. x 100", "$1.192.552,00")}${tr("SIN PRECIO", "x 1", "$0,00")}${tr("OTRO", "x 1", "-")}</table>`,
      ),
    ).toEqual([
      {
        nombre: "AMPIGEN & CIA",
        presentacion: "500 mg f.a. x 100",
        laboratorio: "",
        priceMinor: 119255200,
        droga: "ampicilina",
      },
    ]);
    expect(parseFeb("<html>error</html>")).toEqual([]);
  });

  it("con el nombre entero distingue los que sólo difieren al final", () => {
    const largos = ["SECA", "GRASA"].map((piel) =>
      item({ name: `CREMA HIDRATANTE FACIAL PIEL ${piel}` }),
    );
    const lista = largos.map(({ name }, n) =>
      fila(100000 + n * 5000, { nombre: name, laboratorio: "" }),
    );
    expect(
      planLista(largos, lista).aplicar.map(({ priceMinor }) => priceMinor),
    ).toEqual([100000n, 105000n]);
    const geles = ["ENARGY GEL", "ENARGY GEL +"].map((name) => item({ name }));
    expect(
      planLista(
        geles,
        geles.map(({ name }, n) =>
          fila(100000 + n * 5000, { nombre: name, laboratorio: "" }),
        ),
      ).aplicar.map(({ priceMinor }) => priceMinor),
    ).toEqual([100000n, 105000n]);
    // La lista sólo trae el que no lleva "+": no vale para el otro.
    expect(
      planLista(geles.slice(1), [fila(100000, { nombre: "ENARGY GEL" })])
        .aplicar,
    ).toEqual([]);
    // Dos fichas iguales y la lista no dice el laboratorio: no se elige.
    const iguales = [item({ laboratory: "" }), item()];
    expect(
      planLista(iguales, [fila(105000, { laboratorio: "" })]).aplicar,
    ).toEqual([]);
  });

  it("un precio heredado de Precios de Remedios y mayor queda en discusión", () => {
    const viejo = item();
    expect(planLista([viejo], [fila(70000)])).toMatchObject({
      aplicar: [],
      atrasadas: 1,
      discutidas: [viejo],
    });
    for (const priceSource of ["alfabeta", "listas"])
      expect(
        planLista([item({ priceSource })], [fila(70000)]).discutidas,
      ).toEqual([]);
  });

  it("dos del mismo nombre sin laboratorio: es el de su mismo precio", () => {
    const lista = [100000, 102000].map((precio) =>
      fila(precio, { laboratorio: "" }),
    );
    expect(planLista([item()], lista).aplicar).toMatchObject([
      { priceMinor: 100000n },
    ]);
    expect(planLista([item({ priceMinor: 99000n })], lista).aplicar).toEqual(
      [],
    );
  });

  it("deja para probar sólo diferencias razonables de fuentes dudosas", () => {
    const probar = (priceSource: string, precio: number) =>
      planLista([item({ priceSource })], [fila(precio)]).porProbar.map(
        ({ priceMinor }) => priceMinor,
      );
    expect(probar("preciosderemedios", 70000)).toEqual([70000n]);
    expect(probar("preciosderemedios", 40000)).toEqual([]);
    expect(probar("alfabeta", 120000)).toEqual([120000n]);
    expect(probar("alfabeta", 90000)).toEqual([]);
    expect(probar("listas", 90000)).toEqual([]);
    expect(probar("alfabeta", 250000)).toEqual([]);
  });

  it("compara con el padrón sin contar el redondeo", () => {
    const oficial = { ...item(), priceUpdatedAt: null };
    const contra = (precio: number) =>
      compararConPadron([oficial], [fila(precio)]).map((c) => c.atrasada);
    expect(contra(99950)).toEqual([false]);
    expect(contra(95000)).toEqual([true]);
    expect(contra(105000)).toEqual([false]);
    expect(compararConPadron([oficial], [])).toEqual([]);
  });

  it("rechaza una respuesta incompleta", async () => {
    const real = global.fetch;
    global.fetch = jest.fn(
      async () => new Response(tr("ZOLOM", "x 1", "$1.000,00").repeat(100)),
    );
    await expect(new ListasPreciosService().leer("feb")).rejects.toThrow(
      "FEB trajo sólo 100",
    );
    global.fetch = real;
  });
});

describe("descarga de SIAFAR", () => {
  const real = global.fetch;
  afterEach(() => {
    global.fetch = real;
  });
  const responder = (archivo: string, filas: number) => {
    const respuesta = new Response(
      pdf(renglon("ZOLOM", "x 1", "1.000,00").repeat(filas)),
    );
    Object.defineProperty(respuesta, "url", {
      value: `https://siafar.com/precios/pdf/pdf/${archivo}`,
    });
    global.fetch = jest.fn().mockResolvedValue(respuesta);
  };
  const ahora = new Date("2026-12-18T20:00:00.000Z");

  it("acepta la lista del día", async () => {
    responder("Precios261218.pdf", 8000);
    expect(await new ListasPreciosService().leer("siafar", ahora)).toHaveLength(
      8000,
    );
  });

  it("lee el vademécum de IOMA y rechaza uno incompleto", async () => {
    const data = Array.from({ length: 4000 }, () => ({
      producto: "ZOLOM      ",
      presentacion: "10 mg comp.x 30  ",
      laboratorio: "Elea   ",
      precio_venta: 61304.96,
    }));
    global.fetch = jest.fn(async () => Response.json({ data }));
    const [primera, ...resto] = await new ListasPreciosService().leer("ioma");
    expect(primera).toEqual({
      nombre: "ZOLOM",
      presentacion: "10 mg comp.x 30",
      laboratorio: "Elea",
      priceMinor: 6130496,
    });
    expect(resto).toHaveLength(3999);
    data.pop();
    await expect(new ListasPreciosService().leer("ioma")).rejects.toThrow(
      "sólo 3999",
    );
    expect(() => parseIoma({ error: "x" })).toThrow("IOMA");
    expect(
      parseIoma({ data: [{ producto: "X", precio_venta: null }] }),
    ).toEqual([]);
  });

  it("rechaza una lista vieja, incompleta o con otro nombre", async () => {
    responder("Precios261201.pdf", 8000);
    await expect(
      new ListasPreciosService().leer("siafar", ahora),
    ).rejects.toThrow("atrasada");
    responder("Precios261218.pdf", 100);
    await expect(
      new ListasPreciosService().leer("siafar", ahora),
    ).rejects.toThrow("sólo 100");
    responder("otra.pdf", 8000);
    await expect(
      new ListasPreciosService().leer("siafar", ahora),
    ).rejects.toThrow("nombre");
  });
});

describe("medicamentos que la base no tiene (SISTEMA-169)", () => {
  // Con una base chica, uno que falta ya sería una lista desconocida.
  const conocidos = Array.from({ length: 20 }, (_, n) => ({
    name: `CONOCIDO ${"ABCDEFGHIJKLMNOPQRST"[n]}`,
  }));
  const faltan = (base: object[], lista: object[]) =>
    medicamentosQueFaltan(
      [...conocidos, ...base].map((uno) => item(uno)),
      [...conocidos.map(({ name }) => ({ nombre: name })), ...lista].map(
        (una) => fila(100000, { laboratorio: "", ...una }),
      ),
    ).map(({ nombre, presentacion }) => `${nombre} ${presentacion}`);

  it("trae los que faltan, también otra presentación de uno conocido", () => {
    expect(
      faltan(
        [{ name: "EFLUELDA" }],
        [
          { nombre: "EFLUELDA" },
          { nombre: "EFLUELDA", presentacion: "20 mg comp.x 30" },
          { nombre: "BIOFERON", presentacion: "f.a. x 1" },
        ],
      ),
    ).toEqual(["EFLUELDA 20 mg comp.x 30", "BIOFERON f.a. x 1"]);
  });

  it("no repite el que la base tiene escrito de otra forma", () => {
    expect(
      faltan(
        [
          { name: "DERMICOL", presentation: "fco.got. x 15 g", priceMinor: 1n },
          { name: "ALTERNA", presentation: "botella x 1000 ml" },
          { name: "VACUNA", presentation: "jga.prell.x 1 x 0.5 ml" },
          {
            name: "SUERO",
            presentation: "env.x 100 ml x 60 unid.",
            priceSource: "listas",
            priceMinor: 5n,
            sourceRowKey: "suero|envx100mlx1unid",
          },
        ],
        [
          { nombre: "DERMICOL", presentacion: "emul.der.fco.got.x15g" },
          { nombre: "ALTERNA", presentacion: "env. x 1000 ml" },
          { nombre: "VACUNA", presentacion: "jga.prell.x 0.5 ml" },
          { nombre: "SUERO", presentacion: "env.x 100 ml x 1 unid." },
        ],
      ),
    ).toEqual([]);
  });

  it("si el parecido tiene su propio renglón, es otro medicamento", () => {
    expect(
      faltan(
        [{ name: "JEVITY", presentation: "env.x 220 ml" }],
        [
          { nombre: "JEVITY", presentacion: "env.x 220 ml" },
          { nombre: "JEVITY", presentacion: "env.bot.x 220 ml" },
        ],
      ),
    ).toEqual(["JEVITY env.bot.x 220 ml"]);
  });

  it("descarta el repetido con dos precios y una lista desconocida", () => {
    expect(
      faltan(
        [],
        [{ nombre: "DOBLE" }, { nombre: "DOBLE", priceMinor: 200000 }],
      ),
    ).toEqual([]);
    expect(
      faltan(
        [],
        Array.from({ length: 10 }, (_, n) => ({ nombre: `INVENTADO ${n}` })),
      ),
    ).toEqual([]);
  });
});

describe("buscador de FEB (SISTEMA-170)", () => {
  const feb = (
    nombre: string,
    presentacion: string,
    priceMinor = 100000,
    droga = "ibuprofeno",
  ) => ({ nombre, presentacion, laboratorio: "", priceMinor, droga });
  const buscar = (texto: string, ...filas: ReturnType<typeof feb>[]) =>
    buscarEnLista(prepararBusqueda(filas), texto, 30).map(
      ({ nombre, presentacion }) => `${nombre} ${presentacion}`,
    );

  it("busca todas las palabras en nombre, presentación y droga", () => {
    const filas = [
      feb("IBUPIRAC", "400 mg comp.x 10"),
      feb("ACTRON 600", "cáps.x 10"),
      feb("ACTRON", "4000 mg cáps.x 10"),
      feb("ACTRON 400", "cáps.x 20"),
      feb("ACTRON 400", "cáps.x 20"),
    ];
    expect(buscar("Ibuprofeno 400", ...filas)).toEqual([
      "ACTRON 400 cáps.x 20",
      "IBUPIRAC 400 mg comp.x 10",
    ]);
    expect(buscar("actron 400mg", ...filas)).toEqual([]);
    expect(buscar("áctron", ...filas)).toHaveLength(3);
    expect(buscar("--", ...filas)).toEqual([]);
  });

  it("pone primero los nombres que empiezan con lo buscado", () => {
    expect(
      buscar("actron", feb("A PLUS ACTRON", "x 1"), feb("ACTRON", "x 1")),
    ).toEqual(["ACTRON x 1", "A PLUS ACTRON x 1"]);
  });

  const ficha = (
    filas: ReturnType<typeof feb>[],
    fichas: ReturnType<typeof item>[],
  ) => fichaDeLaFila(filas[0]!, fichas, prepararBusqueda(filas).precios);

  it("une la fila con su ficha, aunque el precio todavía difiera", () => {
    const suya = item({ name: "ACTRON", presentation: "cáps.x 10" });
    const otra = item({ name: "ACTRON", presentation: "cáps.x 20" });
    expect(ficha([feb("ACTRON", "cáps.x 10", 90000)], [otra, suya])).toBe(suya);
    const distinta = item({ name: "DERMICOL", presentation: "got.fco.x 15" });
    expect(ficha([feb("DERMICOL", "fco.got. x 15")], [distinta])).toBe(
      distinta,
    );
    const enlazada = item({
      name: "SUERO",
      presentation: "env.x 60",
      priceSource: "listas",
      priceMinor: 5n,
      sourceRowKey: "suero|envx100mlx1unid",
    });
    expect(ficha([feb("SUERO", "env.x 100 ml x 1 unid.")], [enlazada])).toBe(
      enlazada,
    );
  });

  it("ante la duda no elige ninguna", () => {
    const una = item({ name: "ACTRON", presentation: "cáps.x 10" });
    // Dos laboratorios con el mismo nombre y precio.
    expect(
      ficha([feb("ACTRON", "cáps.x 10")], [una, { ...una }]),
    ).toBeUndefined();
    // FEB lo trae con dos precios: sólo vale el que coincide.
    const dos = [
      feb("ACTRON", "cáps.x 10", 200000),
      feb("ACTRON", "cáps.x 10"),
    ];
    expect(ficha(dos, [una])).toBeUndefined();
    expect(ficha([...dos].reverse(), [una])).toBe(una);
    // La parecida tiene su propio renglón.
    expect(
      ficha([feb("ACTRON", "x 10 cáps."), feb("ACTRON", "cáps.x 10")], [una]),
    ).toBeUndefined();
  });

  it("baja la lista una sola vez por hora y avisa si FEB no responde", async () => {
    const pedido = jest
      .spyOn(global, "fetch")
      .mockRejectedValueOnce(new Error("sin red"))
      .mockImplementation(
        async () =>
          new Response(
            Array.from(
              { length: 14_000 },
              (_, n) =>
                `<tr><td>x</td><td>REMEDIO ${n}</td><td>x 1</td><td>PRECIO DE LISTA: $ 10,00</td></tr>`,
            ).join(""),
          ),
      );
    const listas = new ListasPreciosService();
    await expect(listas.paraBuscarEnFeb()).rejects.toThrow(
      "FEB no está disponible",
    );
    const [una, otra] = await Promise.all([
      listas.paraBuscarEnFeb(),
      listas.paraBuscarEnFeb(),
    ]);
    expect(una).toBe(otra);
    expect(buscarEnLista(una, "remedio 7", 30)).toHaveLength(1);
    expect(pedido).toHaveBeenCalledTimes(2);
    pedido.mockRestore();
  });
});
