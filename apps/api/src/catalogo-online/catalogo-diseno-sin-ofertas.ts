import type {
  DestinoDiseno,
  DisenoCatalogo,
  ElementoMenuDiseno,
  EnlaceDiseno,
  SeccionDiseno,
} from "@gestion/contracts";

// Los diseños de partida cuentan con que haya ofertas: una vidriera, promos,
// accesos y enlaces que llevan a ellas. Sin ninguna vigente (SISTEMA-204) el
// inicio quedaba sin productos y con carteles que no llevaban a ningún lado.
// Acá se muestra lo mismo con los productos de siempre. El diseño guardado no
// se toca: con la primera oferta vigente vuelve a verse como se armó.

const CATALOGO: DestinoDiseno = { tipo: "PAGINA", pagina: "CATALOGO" };

const llevaAOfertas = (destino: DestinoDiseno | undefined) =>
  destino?.tipo === "ALL_OFFERS" ||
  (destino?.tipo === "PAGINA" && destino.pagina === "OFERTAS");

const llevaAlCatalogo = (destino: DestinoDiseno) =>
  destino?.tipo === "PAGINA" && destino.pagina === "CATALOGO";

const hablaDeOfertas = (texto: string) =>
  /ofert|promo|descuent|rebaj|precios? especial/i.test(texto);

/** El texto nuevo si el de antes hablaba de ofertas; respeta las MAYÚSCULAS. */
function cambiar(antes: string, ahora: string) {
  if (!hablaDeOfertas(antes)) return antes;
  return antes === antes.toLocaleUpperCase("es-AR")
    ? ahora.toLocaleUpperCase("es-AR")
    : ahora;
}

/** Un botón o un enlace que iba a las ofertas pasa a ir al catálogo. */
const enlaceSinOfertas = <T extends EnlaceDiseno>(enlace: T, texto: string) =>
  llevaAOfertas(enlace.destino)
    ? { ...enlace, texto: cambiar(enlace.texto, texto), destino: CATALOGO }
    : enlace;

/** Una lista de enlaces: si ya hay uno al catálogo, el de ofertas sobra. */
function enlacesSinOfertas<T extends EnlaceDiseno>(
  enlaces: readonly T[],
  texto: string,
  yaEsta = false,
): T[] {
  const sobra = yaEsta || enlaces.some((e) => llevaAlCatalogo(e.destino));
  return enlaces
    .filter((e) => !(sobra && llevaAOfertas(e.destino)))
    .map((e) => enlaceSinOfertas(e, texto));
}

function menuSinOfertas({
  menu,
  enlacesOcultos,
  enlacesDeSiempre,
}: DisenoCatalogo["encabezado"]): ElementoMenuDiseno[] {
  const catalogoFijo = enlacesOcultos
    ? !enlacesOcultos.includes("CATALOGO")
    : enlacesDeSiempre;
  // Los que despliegan otros no usan su propio destino.
  const conHijos = menu.map((m) =>
    m.hijos?.length
      ? { ...m, hijos: enlacesSinOfertas(m.hijos, "Todos los productos") }
      : llevaAOfertas(m.destino)
        ? // Sin el color de ofertas ni el ícono del descuento.
          {
            ...m,
            destacado: false,
            icono:
              m.icono === "porcentaje" || m.icono === "oferta"
                ? ("etiqueta" as const)
                : m.icono,
          }
        : m,
  );
  return enlacesSinOfertas(conHijos, "Productos", catalogoFijo);
}

/** Lo que se lee y a dónde lleva cada parte de una sección. */
function seccionSinOfertas(s: SeccionDiseno): SeccionDiseno {
  switch (s.tipo) {
    case "ACCESOS":
      return {
        ...s,
        items: s.items.map((item) =>
          llevaAOfertas(item.destino)
            ? {
                ...item,
                icono:
                  item.icono === "porcentaje" || item.icono === "oferta"
                    ? "etiqueta"
                    : item.icono,
                titulo: cambiar(item.titulo, "Productos"),
                texto: cambiar(item.texto, "Mirá todo lo que tenemos"),
                destino: CATALOGO,
              }
            : item,
        ),
      };
    case "MOSAICO":
      return {
        ...s,
        items: s.items.map((item) =>
          llevaAOfertas(item.destino)
            ? {
                ...item,
                titulo: cambiar(item.titulo, "Todos los productos"),
                destino: CATALOGO,
              }
            : item,
        ),
      };
    case "BANNERS":
      return {
        ...s,
        ...(s.boton ? { boton: enlaceSinOfertas(s.boton, "Ver más") } : {}),
        items: s.items.map((item) =>
          llevaAOfertas(item.destino)
            ? {
                ...item,
                titulo: cambiar(item.titulo, "Nuestros productos"),
                ...(item.detalle
                  ? {
                      detalle: cambiar(
                        item.detalle,
                        "Elegí lo que necesitás y armá tu pedido",
                      ),
                    }
                  : {}),
                destino: CATALOGO,
              }
            : item,
        ),
      };
    case "IMAGEN_TEXTO":
      return {
        ...s,
        boton: s.boton ? enlaceSinOfertas(s.boton, "Ver los productos") : null,
      };
    case "PRODUCTOS":
      return s.banner && llevaAOfertas(s.banner.destino)
        ? {
            ...s,
            banner: {
              ...s.banner,
              titulo: cambiar(s.banner.titulo, "Conocé nuestros productos"),
              destino: CATALOGO,
            },
          }
        : s;
    default:
      return s;
  }
}

/** La vidriera de ofertas, con los productos del catálogo. */
function vidrieraSinOfertas(
  s: SeccionDiseno & { tipo: "PRODUCTOS" },
): SeccionDiseno {
  return {
    ...s,
    // Una búsqueda sin texto trae todos; "Ver todos" abre el catálogo.
    origen: { tipo: "SEARCH", texto: "" },
    titulo: s.titulo ? "Nuestros productos" : "",
    subtitulo: "",
    etiqueta: s.etiqueta && hablaDeOfertas(s.etiqueta) ? "" : s.etiqueta,
    banner: s.banner
      ? {
          ...s.banner,
          // Una foto de la promo no va con los productos de siempre.
          imagen: null,
          titulo: "Conocé nuestros productos",
          destino: CATALOGO,
        }
      : s.banner,
  };
}

/**
 * El diseño para cuando no hay ninguna oferta vigente. `secciones` son las que
 * ve ese cliente. Con el catálogo completo en el inicio los productos ya
 * están: la vidriera de ofertas no se repite.
 */
export function disenoSinOfertas(diseno: DisenoCatalogo): DisenoCatalogo {
  let conProductos = diseno.secciones.some((s) => s.tipo === "CATALOGO");
  const secciones: SeccionDiseno[] = [];
  for (const s of diseno.secciones) {
    if (s.tipo !== "PRODUCTOS" || s.origen.tipo !== "ALL_OFFERS") {
      secciones.push(seccionSinOfertas(s));
      continue;
    }
    if (conProductos) continue;
    conProductos = true;
    secciones.push(vidrieraSinOfertas(s));
  }
  const { barraSuperior: barra, ventanaEntrada: ventana, pie } = diseno;
  return {
    ...diseno,
    encabezado: {
      ...diseno.encabezado,
      menu: menuSinOfertas(diseno.encabezado),
    },
    secciones,
    ...(barra && llevaAOfertas(barra.destino)
      ? {
          barraSuperior: {
            ...barra,
            promo: cambiar(barra.promo, "Mirá todos nuestros productos"),
            destino: CATALOGO,
          },
        }
      : {}),
    ...(ventana?.boton
      ? {
          ventanaEntrada: {
            ...ventana,
            boton: enlaceSinOfertas(ventana.boton, "Ver los productos"),
          },
        }
      : {}),
    ...(pie
      ? {
          pie: {
            ...pie,
            columnas: pie.columnas.map((c) => ({
              ...c,
              enlaces: enlacesSinOfertas(c.enlaces, "Todos los productos"),
            })),
          },
        }
      : {}),
  };
}
