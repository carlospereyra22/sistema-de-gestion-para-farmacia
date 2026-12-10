import {
  altaAnterior,
  altaPorReglas,
  completarAlta,
  cuitEscrito,
  cuitValido,
  esConfirmacion,
  modificacionPorReglas,
  prepararAlta,
  prepararCambios,
} from "./alta-sin-ia";

describe("alta de cliente o proveedor sin IA (DRO-46)", () => {
  const pidioDatos = [
    { quien: "usuario" as const, texto: "quiero crear un cliente" },
    {
      quien: "asistente" as const,
      texto: "Para crear el cliente necesito el nombre (obligatorio) y…",
    },
  ];

  it("la respuesta con los datos (Farmacia Vladimir)", () => {
    expect(
      altaPorReglas(
        "Farmacia Vladimir, Cuit 20-42888641-2 responsable inscripto",
        pidioDatos,
      ),
    ).toEqual({
      intencion: "crear_cliente",
      datos: {
        nombre: "Farmacia Vladimir",
        documento: "20-42888641-2",
        condicionIva: "Responsable inscripto",
      },
    });
  });

  it("todo junto en el pedido", () => {
    expect(
      altaPorReglas(
        "creá un cliente: Farmacia San Juan, CUIT 30712345678, monotributo, San Martín 123, tel 3794 123456, sanjuan@mail.com",
      ),
    ).toEqual({
      intencion: "crear_cliente",
      datos: {
        nombre: "Farmacia San Juan",
        documento: "30-71234567-8",
        condicionIva: "Monotributo",
        direccion: "San Martín 123",
        telefono: "3794 123456",
        email: "sanjuan@mail.com",
      },
    });
  });

  it("un proveedor", () => {
    expect(
      altaPorReglas("agregá el proveedor Droguería del Sur, CUIT 30-70000000-1")
        ?.intencion,
    ).toBe("crear_proveedor");
  });

  it("«quiero crear un cliente» sin datos: pide los datos", () => {
    expect(altaPorReglas("quiero crear un cliente")).toEqual({
      intencion: "crear_cliente",
      datos: {},
    });
  });

  it("la IA se comió el CUIT: lo completa el mensaje (Farmacia vladimir)", () => {
    const mensaje =
      "Bueno crea un cliente llamado Farmacia vladimir con cuit 20-48488009-8";
    const leido = altaPorReglas(mensaje)?.datos ?? {};
    expect(completarAlta({ nombre: "Farmacia vladimir" }, leido)).toEqual({
      nombre: "Farmacia vladimir",
      documento: "20-48488009-8",
    });
  });

  it("el CUIT: 11 dígitos y el verificador", () => {
    expect(cuitValido("20-48488009-8")).toBe(false);
    expect(cuitValido("30-71234567-1")).toBe(true);
    // Con o sin guiones es el mismo CUIT (pedido del usuario).
    expect(cuitValido("20-42641309-5")).toBe(cuitValido("20426413095"));
    for (const escrito of ["20-42641309-5", "20426413095"])
      expect(
        altaPorReglas(`crear cliente Farmacia Uno, cuit ${escrito}`)?.datos
          .documento,
      ).toBe("20-42641309-5");
    expect(cuitValido("2048484846")).toBe(false);
    expect(cuitEscrito("Y PONE EL CUIT 2048484846")).toBe("2048484846");
    expect(cuitEscrito("cuit: 20-42888641-2")).toBe("20-42888641-2");
    expect(cuitEscrito("sin número")).toBeNull();
  });

  it("lo que ya se venía armando sale del último resumen", () => {
    expect(
      altaAnterior(
        [
          {
            quien: "asistente",
            texto:
              "Cliente nuevo:\n• Nombre: Farmacia Vladimir\n• Condición de IVA: Monotributo\nSi falta algo, decímelo.",
          },
        ],
        "cliente",
      ),
    ).toEqual({ nombre: "Farmacia Vladimir", condicionIva: "Monotributo" });
    expect(altaAnterior([], "cliente")).toEqual({});
  });

  it("«y poné el CUIT…» se suma a lo armado; uno mal se avisa y no se carga", () => {
    const charla = [
      {
        quien: "asistente" as const,
        texto:
          "Cliente nuevo:\n• Nombre: Farmacia vladimir\nSi falta algo, decímelo y lo agrego.",
      },
    ];
    // La IA puso «VLADIMIR» de nombre: no está en el mensaje, no vale.
    expect(
      prepararAlta(
        "cliente",
        { nombre: "VLADIMIR" },
        "Y PONE EL CUIT 2048484846",
        charla,
      ),
    ).toEqual({ nombre: "Farmacia vladimir", cuitMal: "2048484846" });
    expect(
      prepararAlta("cliente", {}, "y poné el cuit 20426413095", charla),
    ).toEqual({ nombre: "Farmacia vladimir", documento: "20-42641309-5" });
  });

  it("cambiar el CUIT de un cliente (12 dígitos: se avisa y no se cambia)", () => {
    expect(
      modificacionPorReglas(
        "Necesito cambiar el cuit de la farmacia vladimir por 204264130956",
      ),
    ).toEqual({
      intencion: "modificar_cliente",
      quien: "vladimir",
      datos: { cuitMal: "204264130956" },
    });
    expect(
      modificacionPorReglas(
        "cambiá el cuit de la farmacia vladimir por 20426413095",
      )?.datos,
    ).toEqual({ documento: "20-42641309-5" });
  });

  it("en un cambio, el nombre de quién no se toma como nombre nuevo", () => {
    expect(
      prepararCambios(
        { nombre: "Farmacia Vladimir", telefono: "3794 111222" },
        "el teléfono de Farmacia Vladimir ahora es 3794 111222",
      ),
    ).toEqual({ telefono: "3794 111222" });
    expect(
      prepararCambios(
        { nombre: "Farmacia Vladimir SRL" },
        "cambiale el nombre a Farmacia Vladimir SRL",
      ),
    ).toEqual({ nombre: "Farmacia Vladimir SRL" });
  });

  it("seguimiento: pregunta una vez y «así está bien» lo deja crear", () => {
    expect(esConfirmacion("así está bien")).toBe(true);
    expect(esConfirmacion("No")).toBe(true);
    expect(esConfirmacion("dale")).toBe(true);
    expect(esConfirmacion("no, el cuit es 20-42641309-5")).toBe(false);
    const pregunto = [
      {
        quien: "asistente" as const,
        texto:
          "Cliente nuevo:\n• Nombre: Carlos Pereyra\nFaltan el CUIT o DNI y el email. ¿Los agregás?",
      },
    ];
    expect(prepararAlta("cliente", {}, "así está bien", pregunto)).toEqual({
      nombre: "Carlos Pereyra",
      preguntado: true,
      listo: true,
    });
  });

  it.each([
    [
      "Bueno mira necesito crear un cliente llamado Farmacia los pibes chorros",
      "Farmacia los pibes chorros",
    ],
    ["creame un cliente llamado Carlos pereyra", "Carlos pereyra"],
    ["agregá la farmacia La Plaza, cuit 20-42641309-5", "farmacia La Plaza"],
    [
      "quiero dar de alta un cliente que se llama Farmacia Sol con cuit 20426413095",
      "Farmacia Sol",
    ],
    ["che, creá el cliente Farmacia Del Centro", "Farmacia Del Centro"],
  ])("el nombre en lenguaje natural: %s", (mensaje, nombre) => {
    expect(altaPorReglas(mensaje)?.datos.nombre).toBe(nombre);
  });

  it("si no es un alta, nada", () => {
    expect(altaPorReglas("¿cuánto debe Belgrano?")).toBeNull();
  });
});
