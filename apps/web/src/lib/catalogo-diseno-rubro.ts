import type {
  DestinoDiseno,
  DisenoCatalogo,
  IconoDiseno,
  Rubro,
  SeccionDiseno,
} from "@gestion/contracts";

/** Una sección sin su id (se le pone uno nuevo cada vez que se usa). */
type SinId<T> = T extends unknown ? Omit<T, "id"> : never;
type SeccionArmada = SinId<SeccionDiseno>;
export type DisenoArmado = Omit<DisenoCatalogo, "secciones"> & {
  secciones: SeccionArmada[];
};

// Los diseños de partida nacieron para farmacias: medicamentos, recetas,
// dermocosmética y sus marcas. En otro rubro se cambian al cargarlos
// (SISTEMA-194), en el orden en que aparecen, así sirve también para los
// diseños que se agreguen después.

/** [lo que se lee, lo que se busca] */
type Busqueda = readonly [titulo: string, texto: string];

const PANALERA: {
  menu: readonly (readonly [string, string, IconoDiseno])[];
  mosaico: readonly Busqueda[];
  productos: readonly Busqueda[];
  marcas: readonly string[];
} = {
  menu: [
    ["Pañales", "pañal", "bebe"],
    ["Higiene", "toallita", "brillo"],
    ["Alimentación", "leche", "hoja"],
    ["Ropa", "body", "etiqueta"],
  ],
  mosaico: [
    ["Pañales", "pañal"],
    ["Toallitas húmedas", "toallita"],
    ["Mamaderas y chupetes", "mamadera"],
    ["Leches y papillas", "leche"],
    ["Baño del bebé", "shampoo"],
    ["Cremas y óleo", "oleo"],
    ["Ropa de bebé", "body"],
    ["Juguetes", "juguete"],
    ["Lactancia", "mamario"],
    ["Cuidado del adulto", "adulto"],
    ["Colonias", "colonia"],
    ["Protección solar", "solar"],
    ["Baberos y vajilla", "babero"],
    ["Paseo", "bolso"],
  ],
  productos: [
    ["Pañales para cada etapa", "pañal"],
    ["Higiene de todos los días", "toallita"],
    ["La hora de comer", "leche"],
  ],
  marcas: [
    "Pampers",
    "Huggies",
    "Babysec",
    "Estrella",
    "Johnson's",
    "Avent",
    "Chicco",
    "Nutrilon",
  ],
};

const CONSULTAS: DestinoDiseno = {
  tipo: "TEXTO",
  titulo: "Preguntas frecuentes",
  texto: "¿Tenés dudas? Escribinos por el chat y te respondemos.",
};

const buscar = (texto: string): DestinoDiseno => ({ tipo: "SEARCH", texto });
const esBusqueda = (destino: DestinoDiseno | null | undefined) =>
  destino?.tipo === "SEARCH";

/** Mantiene las MAYÚSCULAS de los diseños que las usan. */
const comoEstaba = (antes: string, ahora: string) =>
  antes && antes === antes.toLocaleUpperCase("es-AR")
    ? ahora.toLocaleUpperCase("es-AR")
    : ahora;

/** Va dando los de la lista de a uno, sin repetir hasta que se terminan. */
function enOrden<T>(lista: readonly T[]) {
  let i = 0;
  return () => lista[i++ % lista.length]!;
}

/** «Tu farmacia…», «en la farmacia»: el nombre del negocio en cada texto. */
function sinFarmacia<T>(valor: T, negocio: string): T {
  if (typeof valor === "string")
    return valor
      .replace(/\bTu farmacia\b/g, `Tu ${negocio}`)
      .replace(/\bNuestra farmacia\b/g, "Nuestro local")
      .replace(/\b([Ee])n la farmacia\b/g, "$1n el local") as T;
  if (Array.isArray(valor))
    return valor.map((item: unknown) => sinFarmacia(item, negocio)) as T;
  if (valor && typeof valor === "object")
    return Object.fromEntries(
      Object.entries(valor).map(([k, v]) => [k, sinFarmacia(v, negocio)]),
    ) as T;
  return valor;
}

/** El acceso «Recetas» pasa a ser el de las consultas. */
const sinReceta = (seccion: SeccionArmada): SeccionArmada =>
  seccion.tipo !== "ACCESOS"
    ? seccion
    : {
        ...seccion,
        items: seccion.items.map((item) =>
          item.icono === "receta"
            ? {
                ...item,
                icono: "pregunta",
                titulo: comoEstaba(item.titulo, "Preguntas"),
                texto: item.texto ? "Escribinos" : "",
                destino: CONSULTAS,
              }
            : item,
        ),
      };

/** El diseño de partida con lo de cada rubro. El de la farmacia queda igual. */
export function disenoDelRubro(
  armado: DisenoArmado,
  rubro: Rubro,
): DisenoArmado {
  if (rubro === "FARMACIA") return armado;
  const diseno = sinFarmacia(
    armado,
    rubro === "PANALERA" ? "pañalera" : "negocio",
  );
  const { menu } = diseno.encabezado;
  const secciones = diseno.secciones.map(sinReceta);

  if (rubro !== "PANALERA") {
    // De un comercio no se sabe qué vende: nada de rubros ni marcas
    // inventados. En su lugar, el catálogo con sus propios productos.
    const quedan = secciones.filter(
      (s) =>
        s.tipo !== "MARCAS" &&
        !(s.tipo === "PRODUCTOS" && s.origen.tipo === "SEARCH") &&
        !(s.tipo === "MOSAICO" && s.items.some((i) => esBusqueda(i.destino))),
    );
    return {
      ...diseno,
      encabezado: {
        ...diseno.encabezado,
        menu: menu.filter((enlace) => !esBusqueda(enlace.destino)),
      },
      secciones: quedan.some((s) => s.tipo === "CATALOGO")
        ? quedan
        : [
            ...quedan,
            {
              tipo: "CATALOGO",
              filtros: true,
              destacadas: false,
              visible: true,
              grupos: [],
              titulo: "Nuestros productos",
              subtitulo: "",
              fondo: "NINGUNO",
              espacio: "NORMAL",
              ancho: "CONTENIDO",
            },
          ],
    };
  }

  const delMenu = enOrden(PANALERA.menu);
  const delMosaico = enOrden(PANALERA.mosaico);
  const deProductos = enOrden(PANALERA.productos);
  const deMarcas = enOrden(PANALERA.marcas);
  return {
    ...diseno,
    encabezado: {
      ...diseno.encabezado,
      menu: menu.map((enlace) => {
        if (!esBusqueda(enlace.destino)) return enlace;
        const [texto, busca, icono] = delMenu();
        return {
          ...enlace,
          texto: comoEstaba(enlace.texto, texto),
          destino: buscar(busca),
          icono: enlace.icono ? icono : enlace.icono,
        };
      }),
    },
    secciones: secciones.map((s): SeccionArmada => {
      if (s.tipo === "MOSAICO")
        return {
          ...s,
          items: s.items.map((item) => {
            if (!esBusqueda(item.destino)) return item;
            const [titulo, busca] = delMosaico();
            return {
              ...item,
              titulo: comoEstaba(item.titulo, titulo),
              destino: buscar(busca),
            };
          }),
        };
      if (s.tipo === "PRODUCTOS" && s.origen.tipo === "SEARCH") {
        const [titulo, texto] = deProductos();
        return { ...s, titulo, origen: { tipo: "SEARCH", texto } };
      }
      if (s.tipo === "MARCAS")
        return {
          ...s,
          items: s.items.map((item) => {
            const nombre = deMarcas();
            return { ...item, nombre, destino: buscar(nombre) };
          }),
        };
      return s;
    }),
  };
}
