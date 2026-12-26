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

/** Lo que ofrece un rubro que se sabe qué vende. */
type LoSuyo = {
  negocio: string;
  menu: readonly (readonly [string, string, IconoDiseno])[];
  mosaico: readonly Busqueda[];
  productos: readonly Busqueda[];
  marcas: readonly string[];
};

const PANALERA: LoSuyo = {
  negocio: "pañalera",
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

const VETERINARIA: LoSuyo = {
  negocio: "veterinaria",
  menu: [
    ["Perros", "perro", "corazon"],
    ["Gatos", "gato", "corazon"],
    ["Antipulgas", "pipeta", "escudo"],
    ["Accesorios", "collar", "etiqueta"],
  ],
  mosaico: [
    ["Alimento para perros", "alimento perro"],
    ["Alimento para gatos", "alimento gato"],
    ["Pipetas y antipulgas", "pipeta"],
    ["Antiparasitarios", "antiparasitario"],
    ["Snacks y premios", "snack"],
    ["Piedras y arena", "piedras"],
    ["Shampoo", "shampoo"],
    ["Collares y correas", "collar"],
    ["Camas y cuchas", "cama"],
    ["Juguetes", "juguete"],
    ["Comederos", "comedero"],
    ["Transportadoras", "transportadora"],
    ["Alimento húmedo", "pouch"],
    ["Aves y roedores", "semillas"],
  ],
  productos: [
    ["Alimentos para tu mascota", "alimento"],
    ["Sin pulgas ni garrapatas", "pipeta"],
    ["Para jugar y pasear", "juguete"],
  ],
  marcas: [
    "Royal Canin",
    "Pro Plan",
    "Eukanuba",
    "Old Prince",
    "Excellent",
    "Pedigree",
    "Whiskas",
    "Frontline",
  ],
};

const OPTICA: LoSuyo = {
  negocio: "óptica",
  menu: [
    ["Armazones", "armazon", "anteojos"],
    ["Anteojos de sol", "sol", "sol"],
    ["Lentes de contacto", "contacto", "brillo"],
    ["Accesorios", "estuche", "etiqueta"],
  ],
  mosaico: [
    ["Armazones", "armazon"],
    ["Anteojos de sol", "sol"],
    ["Lentes de contacto", "contacto"],
    ["Líquidos y soluciones", "liquido"],
    ["Anteojos de lectura", "lectura"],
    ["Estuches", "estuche"],
    ["Armazones infantiles", "infantil"],
    ["Cristales", "cristal"],
    ["Clip on", "clip"],
    ["Paños y limpieza", "paño"],
    ["Cadenas y cordones", "cadena"],
    ["Polarizados", "polarizado"],
    ["Armazones deportivos", "deportivo"],
    ["Repuestos", "plaquetas"],
  ],
  productos: [
    ["Armazones para cada estilo", "armazon"],
    ["Para los días de sol", "sol"],
    ["Lentes de contacto y cuidado", "contacto"],
  ],
  marcas: [
    "Ray-Ban",
    "Vulk",
    "Rusty",
    "Infinit",
    "Reef",
    "Oakley",
    "Acuvue",
    "Air Optix",
  ],
};

/** Los demás rubros no están: de un comercio no se sabe qué vende. */
const LO_SUYO: Partial<Record<Rubro, LoSuyo>> = {
  PANALERA,
  VETERINARIA,
  OPTICA,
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
    return (
      valor
        .replace(/\bTu farmacia\b/g, `Tu ${negocio}`)
        .replace(/\bNuestra farmacia\b/g, "Nuestro local")
        .replace(/\b([Ee])n la farmacia\b/g, "$1n el local")
        // Una rutina es de cremas: acá no se vende eso (SISTEMA-206).
        .replace("Armá tu rutina", "Para todos los días") as T
    );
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
  const suyo = LO_SUYO[rubro];
  const diseno = sinFarmacia(armado, suyo?.negocio ?? "negocio");
  const { menu } = diseno.encabezado;
  const secciones = diseno.secciones.map(sinReceta);

  if (!suyo) {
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

  const delMenu = enOrden(suyo.menu);
  const delMosaico = enOrden(suyo.mosaico);
  const deProductos = enOrden(suyo.productos);
  const deMarcas = enOrden(suyo.marcas);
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
