/**
 * Diseño propio del catálogo online (SISTEMA-139, "Opciones avanzadas"): cada
 * farmacia arma su página de inicio con secciones (carrusel, accesos rápidos,
 * mosaico de categorías, marcas, banners, productos, texto, el catálogo con
 * filtros...) y elige el estilo general y el encabezado. Lo guarda la API como
 * borrador y como publicado; el catálogo lo dibuja. Ver docs/CATALOGO_ONLINE.md.
 *
 * Los valores permitidos (listas) están en index.ts.
 */

/**
 * Una fila que se desliza puede pasar sola (se frena con el mouse encima o al
 * tocarla). NO: sólo con las flechas o el dedo, como siempre.
 */
export type PasaSolaDiseno = "NO" | "LENTO" | "NORMAL" | "RAPIDO";
/**
 * Cuando pasa sola, de a una tarjeta o toda la pantalla junta, con una pausa
 * más larga (SISTEMA-189). Sin el dato, de a una.
 */
export type AvanceDiseno = "UNO" | "PANTALLA";

/** Tipos de sección. */
export type TipoSeccionDiseno =
  | "CARRUSEL"
  | "ACCESOS"
  | "MOSAICO"
  | "MARCAS"
  | "BANNERS"
  | "PRODUCTOS"
  | "IMAGEN_TEXTO"
  | "TEXTO"
  | "CATALOGO"
  | "ESPACIO";

/** Páginas del catálogo a las que puede llevar un elemento. */
export type PaginaDiseno =
  | "INICIO"
  | "CATALOGO"
  | "OFERTAS"
  | "PRODUCTOS"
  | "JUEGOS"
  | "PEDIDOS"
  | "CUENTA"
  | "CARRITO";

/**
 * A dónde lleva un elemento (banner, acceso, tarjeta, logo, botón). Los de
 * productos son los mismos destinos de los banners de la Vitrina.
 */
export type DestinoDiseno =
  | { tipo: "OFFER" | "LABORATORY" | "CATEGORY" | "PRODUCT"; valores: string[] }
  | { tipo: "ALL_OFFERS" }
  | { tipo: "SEARCH"; texto: string }
  | { tipo: "PAGINA"; pagina: PaginaDiseno }
  /** Abre una ventanita con un texto (métodos de pago, preguntas, envíos). */
  | { tipo: "TEXTO"; titulo: string; texto: string }
  /** Otra página web (https), en otra pestaña. */
  | { tipo: "ENLACE"; url: string }
  | null;

/** Destino ya resuelto para el público: sólo lo que todavía se ve. */
export type DestinoPublicoDiseno =
  | {
      tipo:
        | "OFFER"
        | "LABORATORY"
        | "CATEGORY"
        | "PRODUCT"
        | "SEARCH"
        | "ALL_OFFERS";
      /** Texto de la búsqueda o el primer id. */
      valor: string | null;
      valores: string[];
      etiqueta: string;
    }
  | { tipo: "PAGINA"; pagina: PaginaDiseno; etiqueta: string }
  | { tipo: "TEXTO"; titulo: string; texto: string; etiqueta: string }
  | { tipo: "ENLACE"; url: string; etiqueta: string }
  | null;

/**
 * Un color elegido a mano (SISTEMA-140, "libertad completa" en el catálogo):
 * hex de 6 dígitos en minúsculas, como "#1d4ed8". Va donde también se puede
 * elegir uno de la paleta (fondo de sección, tarjeta, menú, franja).
 */
export type ColorPropioDiseno = `#${string}`;

/**
 * Los colores propios del catálogo (SISTEMA-140): reemplazan, sólo en el
 * catálogo, los de la paleta de la farmacia. Sin ellos (null), el catálogo
 * usa la paleta de la farmacia, como siempre.
 */
export type ColoresDiseno = {
  principal: ColorPropioDiseno;
  degrade1: ColorPropioDiseno;
  degrade2: ColorPropioDiseno;
  degrade3: ColorPropioDiseno;
  /** Ofertas: etiquetas, precios, destacados. */
  acento: ColorPropioDiseno;
};

/** Color de fondo de una sección, de la paleta de la farmacia. */
export type FondoSeccionDiseno =
  "NINGUNO" | "BLANCO" | "SUAVE" | "MARCA" | "DEGRADE" | "ACENTO" | "OSCURO";

/** Color de una tarjeta del mosaico, de la paleta de la farmacia. */
export type ColorDiseno =
  | "MARCA"
  | "MARCA_CLARO"
  | "DEGRADE"
  | "ACENTO"
  | "ACENTO_CLARO"
  | "OSCURO"
  | "BLANCO";

/** Íconos de los accesos rápidos (de lucide, por nombre). */
export type IconoDiseno =
  | "envio"
  | "tienda"
  | "tarjeta"
  | "billetera"
  | "pregunta"
  | "ubicacion"
  | "telefono"
  | "whatsapp"
  | "reloj"
  | "oferta"
  | "regalo"
  | "pastilla"
  | "bebe"
  | "corazon"
  | "escudo"
  | "brillo"
  | "estetoscopio"
  | "paquete"
  | "etiqueta"
  | "estrella"
  | "jeringa"
  | "anteojos"
  | "termometro"
  | "hoja"
  | "sol"
  | "receta"
  | "camion"
  | "porcentaje"
  | "sonrisa";

export type TipografiaDiseno =
  | "INTER"
  | "MONTSERRAT"
  | "NUNITO"
  | "POPPINS"
  | "PLAYFAIR"
  | "ROBOTO_CONDENSADA";

/**
 * La tarjeta de producto en todo el catálogo (SISTEMA-189). Sin ella, la de
 * siempre: a la izquierda, con el botón "Agregar".
 */
export type TarjetaProductoDiseno = {
  alineacion: "IZQUIERDA" | "CENTRO";
  /** El botón de siempre, o un campo con cuántas y el botón al lado. */
  comprar: "AGREGAR" | "CANTIDAD";
  /** Lo que dice el botón; vacío, "Agregar" o "Comprar". */
  textoBoton: string;
  /** La etiqueta del descuento: chica y suave, o grande y de color pleno. */
  descuento: "SUAVE" | "SOLIDO";
  /**
   * En cuántas cuotas sin interés se muestra el precio; 0, no se muestra. Es
   * un texto: lo que se cobra sale de las formas de pago de la farmacia.
   */
  cuotas: number;
  /** Lo que sigue a "6 cuotas de $1.000"; vacío, "sin interés". */
  textoCuotas: string;
  colorCuotas: FondoMenuDiseno | ColorPropioDiseno;
  /** El precio sin el IVA, en los productos que lo tienen cargado. */
  sinImpuestos: boolean;
};

export type EstiloDiseno = {
  /** Esquinas de tarjetas, botones y banners. */
  esquinas: "RECTAS" | "SUAVES" | "REDONDEADAS";
  tipografia: TipografiaDiseno;
  tipografiaTitulos: TipografiaDiseno;
  /** Fondo de la página. */
  fondo: "GRIS" | "BLANCO" | "MARCA";
  /** Tarjetas de producto. */
  tarjetas: "BORDE" | "SOMBRA" | "PLANA";
  /** Cómo se ven los títulos de las secciones. */
  titulos: "SIMPLE" | "GUIONES" | "SUBRAYADO" | "BARRA";
  alineacionTitulos: "IZQUIERDA" | "CENTRO";
  /**
   * Ancho del contenido de las secciones que no van de lado a lado. COMPLETO:
   * sin tope, ocupa toda la pantalla (sólo quedan los márgenes).
   */
  anchoContenido: "ANGOSTO" | "MEDIO" | "ANCHO" | "COMPLETO";
  /** Margen a los costados del contenido (en la compu). */
  margenes: "CHICOS" | "NORMALES" | "GRANDES";
  /**
   * Colores propios del catálogo (SISTEMA-140); null, los de la farmacia.
   * Los diseños de antes no lo tienen: la API lo completa con null.
   */
  colores: ColoresDiseno | null;
  /** La tarjeta de producto (SISTEMA-189); sin ella, la de siempre. */
  tarjeta?: TarjetaProductoDiseno;
};

/** Un texto que lleva a algún lado: submenús y columnas del pie. */
export type EnlaceDiseno = { texto: string; destino: DestinoDiseno };

export type ElementoMenuDiseno = {
  texto: string;
  destino: DestinoDiseno;
  /** Resaltado, con el color de ofertas (como "Belleza" en un menú). */
  destacado: boolean;
  /** Ícono antes del texto; null, sin ícono. */
  icono: IconoDiseno | null;
  /** Ícono propio subido por la farmacia (id de imagen); va en lugar de `icono`. */
  imagenIcono: string | null;
  /**
   * Enlaces que se abren al tocarlo (SISTEMA-189). Con alguno, el enlace es un
   * desplegable y su propio destino no se usa.
   */
  hijos?: EnlaceDiseno[];
};

/** Colores de la barra del menú del encabezado. */
export type FondoMenuDiseno =
  "BLANCO" | "SUAVE" | "MARCA" | "DEGRADE" | "ACENTO" | "OSCURO";

/**
 * Los enlaces que trae el catálogo en la barra (SISTEMA-143). Mis pedidos y
 * Mi cuenta siguen también en el menú de la cuenta (el círculo con la
 * inicial), aunque se saquen de la barra.
 */
export type EnlaceFijoDiseno =
  | "INICIO"
  | "CATALOGO"
  | "PRODUCTOS"
  | "OFERTAS"
  | "JUEGOS"
  | "PEDIDOS"
  | "CUENTA";

export type EncabezadoDiseno = {
  /**
   * CLASICA: el de siempre (logo y nombre a la izquierda, enlaces a la
   * derecha). BUSCADOR: logo, buscador al centro y cuenta y carrito a la
   * derecha, con los enlaces en una segunda fila.
   */
  disposicion: "CLASICA" | "BUSCADOR";
  mostrarNombre: boolean;
  /** Enlaces propios de la farmacia en una barra debajo del encabezado. */
  menu: ElementoMenuDiseno[];
  /** Color de esa barra, de la paleta de la farmacia o uno propio. */
  fondoMenu: FondoMenuDiseno | ColorPropioDiseno;
  /** Dónde van los enlaces en esa barra. */
  alineacionMenu: "IZQUIERDA" | "CENTRO" | "DERECHA";
  /**
   * Dónde va el menú en la compu con la disposición Clásica: en su barra
   * debajo del encabezado o arriba, al lado de los enlaces. En el celular y
   * con "Buscador", siempre en la barra.
   */
  lugarMenu: "BARRA" | "ARRIBA";
  /**
   * Los enlaces de siempre del catálogo (Inicio, Catálogo, Productos,
   * Ofertas, Juegos). Apagados quedan sólo los de la farmacia; Mis pedidos,
   * Mi cuenta y el carrito se ven siempre.
   */
  enlacesDeSiempre: boolean;
  /**
   * Cuáles de esos enlaces no van en la barra (SISTEMA-143), uno por uno.
   * Los diseños de antes no lo tienen: se toma de `enlacesDeSiempre`.
   */
  enlacesOcultos?: EnlaceFijoDiseno[];
  /**
   * De los que se sacan de la barra, cuáles van al menú de la cuenta (el
   * círculo con la inicial), con la sesión iniciada (SISTEMA-143). Mis
   * pedidos y Mi cuenta están siempre ahí. Sin él, ninguno.
   */
  enMenuCuenta?: EnlaceFijoDiseno[];
  /** El logo: chico con marco, como siempre, o grande y suelto (SISTEMA-189). */
  tamanoLogo?: "NORMAL" | "GRANDE";
  /** El buscador: redondo con la lupa o rectangular con el botón "Buscar". */
  buscador?: "REDONDO" | "BOTON";
  /** Lo que se lee en el buscador vacío; vacío, el de siempre. */
  textoBuscador?: string;
  /** La pestaña que despliega todas las categorías, al comienzo de la barra. */
  categorias?: { visible: boolean; texto: string };
  /** Los enlaces de la barra en mayúsculas y negrita. */
  mayusculas?: boolean;
  /**
   * La barra de arriba, el encabezado, el menú y el pie de punta a punta de la
   * pantalla, aunque el contenido sea más angosto. Sin él, todo con el ancho
   * del contenido.
   */
  anchoCompleto?: boolean;
  /** Ingresar y el carrito como íconos rellenos, sin el botón "Ingresar". */
  iconosPlenos?: boolean;
};

/** Las redes de la farmacia: la dirección de cada una; vacía, no se muestra. */
export type RedesDiseno = {
  facebook: string;
  instagram: string;
  tiktok: string;
  youtube: string;
};

/** Espacio entre los textos de una cinta: la franja de avisos y la barra. */
export type SeparacionCinta = "COMPACT" | "NORMAL" | "WIDE" | "EXTRA";

/**
 * La barra fina arriba de todo (SISTEMA-189): un texto a la izquierda, una
 * promo al centro y las redes a la derecha. Quieta, salvo que se le prenda el
 * movimiento.
 */
export type BarraSuperiorDiseno = {
  visible: boolean;
  color: FondoMenuDiseno | ColorPropioDiseno;
  texto: string;
  promo: string;
  /** A dónde lleva la promo. */
  destino: DestinoDiseno;
  redes: boolean;
  /**
   * El texto y la promo pasan en una cinta, a esta velocidad (SISTEMA-198). Sin
   * él, la barra está quieta.
   */
  movimiento?: "LENTA" | "NORMAL" | "RAPIDA";
  /** Espacio entre los textos en movimiento (SISTEMA-200); sin él, normal. */
  separacion?: SeparacionCinta;
  /** Tamaño de la letra; sin él, normal. */
  tamano?: "CHICO" | "NORMAL" | "GRANDE";
};

/** Una promo que sale al entrar al catálogo (SISTEMA-189). */
export type VentanaEntradaDiseno = {
  visible: boolean;
  imagen: string | null;
  titulo: string;
  texto: string;
  boton: { texto: string; destino: DestinoDiseno } | null;
  /** Cada cuánto le vuelve a salir a la misma persona. */
  cada: "VISITA" | "DIA";
};

export type LogoPieDiseno = {
  imagen: string;
  nombre: string;
  destino: DestinoDiseno;
};

/**
 * El pie completo del catálogo (SISTEMA-189). Apagado, el simple de siempre
 * (dirección y teléfono).
 */
export type PieDiseno = {
  visible: boolean;
  color: FondoMenuDiseno | ColorPropioDiseno;
  /** La franja para dejar el mail y las redes. */
  novedades: {
    visible: boolean;
    texto: string;
    color: FondoMenuDiseno | ColorPropioDiseno;
  };
  redes: boolean;
  columnas: { titulo: string; enlaces: EnlaceDiseno[] }[];
  /** La dirección y el teléfono son los de la configuración. */
  contacto: {
    visible: boolean;
    titulo: string;
    nombre: string;
    mail: string;
    horario: string;
  };
  /** Grupos de logos: medios de pago, Data Fiscal, cámaras. */
  logos: { titulo: string; items: LogoPieDiseno[] }[];
  /** El botón de arrepentimiento, con su formulario. */
  arrepentimiento: boolean;
  /** El renglón de abajo ("© 2026 …"). */
  legal: string;
};

type BaseSeccion = {
  /** Lo genera quien edita (uuid); sirve para ordenar y editar. */
  id: string;
  visible: boolean;
  /** Grupos de clientes que la ven; vacío, todos. */
  grupos: string[];
  titulo: string;
  subtitulo: string;
  fondo: FondoSeccionDiseno | ColorPropioDiseno;
  /**
   * Imagen de fondo subida por la farmacia (id de imagen), detrás de todo el
   * contenido. El color de `fondo` se ve mientras carga y decide si el texto
   * va en blanco. Las secciones de antes no la tienen.
   */
  fondoImagen?: string | null;
  espacio: "COMPACTO" | "NORMAL" | "AMPLIO";
  /** De lado a lado de la pantalla o del ancho del contenido. */
  ancho: "CONTENIDO" | "COMPLETO";
};

export type AccesoDiseno = {
  icono: IconoDiseno;
  /**
   * Ícono propio subido por la farmacia (id de imagen); va en lugar de
   * `icono`. Los accesos de antes no lo tienen.
   */
  imagenIcono?: string | null;
  titulo: string;
  texto: string;
  destino: DestinoDiseno;
};

/**
 * Qué parte de la foto se ve en la tarjeta del mosaico, cuando no tiene su
 * misma forma: se recorta dejando arriba, el centro o abajo; ENTERA no
 * recorta (queda el color de la tarjeta a los costados o arriba y abajo).
 */
export type EncuadreDiseno = "ARRIBA" | "CENTRO" | "ABAJO" | "ENTERA";

export type TarjetaMosaicoDiseno = {
  titulo: string;
  /** Id de una imagen del diseño; null, sólo el color. */
  imagen: string | null;
  /** Las tarjetas de antes no lo tienen: el centro. */
  encuadre?: EncuadreDiseno;
  color: ColorDiseno | ColorPropioDiseno;
  destino: DestinoDiseno;
};

export type MarcaDiseno = {
  nombre: string;
  imagen: string | null;
  destino: DestinoDiseno;
};

export type BannerDiseno = {
  /** Vacía: el banner es su título sobre un color (SISTEMA-189). */
  imagen: string;
  titulo: string;
  destino: DestinoDiseno;
  /** Sin imagen: una línea debajo del título. */
  detalle?: string;
  /** Sin imagen: el color. */
  color?: ColorDiseno | ColorPropioDiseno;
  /** Bases y condiciones: agrega "Ver legal", que las abre. */
  legal?: string;
};

/** De dónde salen los productos de una sección de productos. */
export type OrigenProductosDiseno =
  | { tipo: "OFFER" | "LABORATORY" | "CATEGORY" | "PRODUCT"; valores: string[] }
  | { tipo: "ALL_OFFERS" }
  | { tipo: "SEARCH"; texto: string };

/** Lo propio de cada tipo de sección. */
export type CuerpoSeccionDiseno =
  | {
      tipo: "CARRUSEL";
      /** Los banners de la Vitrina. */
      alto: "BAJO" | "MEDIO" | "ALTO";
    }
  | {
      tipo: "ACCESOS";
      estilo: "TARJETA" | "SIMPLE" | "CIRCULO";
      /** Los íconos de la lista, rellenos en vez de en línea (SISTEMA-189). */
      macizos?: boolean;
      items: AccesoDiseno[];
    }
  | {
      tipo: "MOSAICO";
      columnas: number;
      /** BOTON: sólo el nombre, con una línea de su color abajo. */
      forma:
        | "CUADRADO"
        | "VERTICAL"
        | "APAISADO"
        | "CIRCULO"
        | "PANORAMICO"
        | "BOTON";
      /**
       * Dónde va el título de cada tarjeta. BANDA: en una banda del color de la
       * tarjeta, arriba de la foto (SISTEMA-189).
       */
      textoEn: "ARRIBA" | "ABAJO" | "CENTRO" | "BANDA";
      items: TarjetaMosaicoDiseno[];
    }
  | {
      tipo: "MARCAS";
      modo: "CARRUSEL" | "GRILLA";
      /** En fila: si se pasa sola y a qué velocidad. */
      pasaSola: PasaSolaDiseno;
      /** Cada logo en su recuadro; sin el dato, sí (SISTEMA-189). */
      borde?: boolean;
      items: MarcaDiseno[];
    }
  | {
      tipo: "BANNERS";
      columnas: number;
      proporcion:
        "ANCHA" | "APAISADA" | "CUADRADA" | "VERTICAL" | "FRANJA" | "TARJETA";
      /** En grilla, como siempre, o en una fila que se desliza (SISTEMA-189). */
      modo?: "GRILLA" | "CARRUSEL";
      pasaSola?: PasaSolaDiseno;
      /**
       * En fila, si pasa sola en el celular, de a uno (SISTEMA-201). Sin el
       * dato, sí: a la velocidad de la compu o, si ahí está quieta, normal.
       */
      pasaSolaCelular?: PasaSolaDiseno;
      avance?: AvanceDiseno;
      /** Con aire entre uno y otro, o pegados como una sola franja. */
      separacion?: "NORMAL" | "PEGADOS";
      /** Cada banner con un borde fino. */
      borde?: boolean;
      /** Un botón al centro de todos (en grilla). */
      boton?: { texto: string; destino: DestinoDiseno } | null;
      items: BannerDiseno[];
    }
  | {
      tipo: "PRODUCTOS";
      origen: OrigenProductosDiseno;
      cantidad: number;
      modo: "CARRUSEL" | "GRILLA";
      /** En fila: si se pasa sola y a qué velocidad. */
      pasaSola: PasaSolaDiseno;
      avance?: AvanceDiseno;
      /** Botón "Ver todos" que lleva al catálogo con ese filtro. */
      verTodos: boolean;
      /** Un banner vertical al lado de los productos (SISTEMA-189). */
      banner?: {
        /** Null: el título sobre el degradé de la farmacia. */
        imagen: string | null;
        titulo: string;
        destino: DestinoDiseno;
        lado: "IZQUIERDA" | "DERECHA";
      } | null;
      /** En fila: puntitos abajo, uno por pantalla. */
      puntos?: boolean;
      /** Un cartelito en cada producto ("Exclusivo online"). */
      etiqueta?: string;
    }
  | {
      tipo: "IMAGEN_TEXTO";
      imagen: string | null;
      texto: string;
      lado: "IZQUIERDA" | "DERECHA";
      boton: { texto: string; destino: DestinoDiseno } | null;
    }
  | {
      tipo: "TEXTO";
      texto: string;
      alineacion: "IZQUIERDA" | "CENTRO";
    }
  | {
      /** La grilla con filtros de siempre (una sola por página). */
      tipo: "CATALOGO";
      filtros: boolean;
      destacadas: boolean;
    }
  | {
      tipo: "ESPACIO";
      alto: "CHICO" | "MEDIO" | "GRANDE";
      linea: boolean;
    };

export type SeccionDiseno = BaseSeccion & CuerpoSeccionDiseno;

/**
 * La página "Catálogo" (`/<slug>/buscar`), cuando el inicio no tiene la
 * sección del catálogo completo: qué partes muestra.
 */
export type PaginaCatalogoDiseno = {
  /** El carrusel de banners arriba de los productos. */
  carrusel: boolean;
  /** La columna de filtros a la izquierda (en la compu). */
  filtros: boolean;
  /** La columna de ofertas destacadas a la derecha. */
  destacadas: boolean;
  /** Alto del carrusel de banners. */
  altoCarrusel: "BAJO" | "MEDIO" | "ALTO";
  /** Título arriba de los productos; vacío, sin título. */
  titulo: string;
  /** Una línea debajo del título. */
  subtitulo: string;
  /** Lo que se lee en el buscador vacío; vacío, el de siempre. */
  textoBuscador: string;
  /** Tamaño de las tarjetas de productos: más chicas entran más por fila. */
  tarjetas: "CHICAS" | "NORMALES" | "GRANDES";
};

/**
 * La franja de avisos que pasa arriba de todas las páginas. Los textos son
 * los de la Vitrina (se guardan aparte, al momento); acá, si se ve y su color.
 */
export type AvisosDiseno = {
  visible: boolean;
  color: FondoMenuDiseno | ColorPropioDiseno;
  /** Qué tan rápido pasa la cinta. */
  velocidad: "LENTA" | "NORMAL" | "RAPIDA";
  /** Tamaño de la letra (y alto de la franja). */
  tamano: "CHICO" | "NORMAL" | "GRANDE";
  /**
   * Arriba de todo (SISTEMA-200): si la barra de arriba está a la vista, van
   * juntas en una sola cinta con el aspecto de la barra. Sin él, debajo del
   * menú, como siempre.
   */
  posicion?: "ARRIBA";
};

/**
 * Contenido de ejemplo del diseño (SISTEMA-194): mientras la empresa no carga
 * los suyos, el catálogo muestra banners y avisos listos, con sus colores.
 */
export type EjemplosDiseno = { banners: boolean; avisos: boolean };

export type DisenoCatalogo = {
  version: 1;
  estilo: EstiloDiseno;
  encabezado: EncabezadoDiseno;
  secciones: SeccionDiseno[];
  paginaCatalogo: PaginaCatalogoDiseno;
  avisos: AvisosDiseno;
  /**
   * SISTEMA-189. Los diseños de antes no los tienen: la API los completa
   * apagados, así se ven como siempre.
   */
  redes?: RedesDiseno;
  barraSuperior?: BarraSuperiorDiseno;
  ventanaEntrada?: VentanaEntradaDiseno;
  pie?: PieDiseno;
  /** El botón redondo para volver arriba. */
  botonSubir?: boolean;
  /** Los diseños de antes no lo tienen: sin él no hay ejemplos. */
  ejemplos?: EjemplosDiseno;
};

/**
 * Los diseños de partida del catálogo (SISTEMA-140). SIEMPRE: el catálogo de
 * siempre (sin diseño propio). EJEMPLO: el de "Empezar con un ejemplo".
 * BIENESTAR: un inicio editorial de letras finas y colores suaves. La farmacia
 * marca uno como predeterminado y "Volver al de siempre" vuelve a ése.
 * TIENDA (SISTEMA-189): una tienda online completa, con barra superior, menú de
 * categorías, promos de medios de pago y un pie con toda la información.
 */
export type BaseDisenoCatalogo = "SIEMPRE" | "EJEMPLO" | "BIENESTAR" | "TIENDA";

/** Un diseño guardado en "Mis diseños" (sin el documento). */
export type DisenoGuardado = {
  id: string;
  nombre: string;
  /** Cuántas secciones tiene el inicio, para reconocerlo. */
  secciones: number;
  creadoEn: string;
  actualizadoEn: string;
};

/**
 * Lo que recibe el catálogo: el diseño publicado (o el borrador, en la vista
 * previa) con los destinos resueltos, sin lo que el cliente no ve (secciones
 * ocultas o de otros grupos).
 */
type Publico<T> = T extends { destino: DestinoDiseno }
  ? Omit<T, "destino"> & { destino: DestinoPublicoDiseno }
  : T;

/** Un botón o banner suelto (o nada) con el destino resuelto. */
type SueltoPublico<B> = B extends { destino: DestinoDiseno }
  ? Omit<B, "destino"> & { destino: DestinoPublicoDiseno }
  : B;

type CuerpoPublico<C> = C extends unknown
  ? {
      [K in keyof C]: K extends "items"
        ? C[K] extends (infer I)[]
          ? Publico<I>[]
          : C[K]
        : K extends "boton" | "banner"
          ? SueltoPublico<C[K]>
          : C[K];
    }
  : never;

export type EnlacePublicoDiseno = SueltoPublico<EnlaceDiseno>;

export type PiePublicoDiseno = Omit<PieDiseno, "columnas" | "logos"> & {
  columnas: { titulo: string; enlaces: EnlacePublicoDiseno[] }[];
  logos: { titulo: string; items: SueltoPublico<LogoPieDiseno>[] }[];
};

export type SeccionPublicaDiseno = Omit<BaseSeccion, "grupos" | "visible"> &
  CuerpoPublico<CuerpoSeccionDiseno>;

export type DisenoPublicoCatalogo = {
  estilo: EstiloDiseno;
  encabezado: Omit<EncabezadoDiseno, "menu"> & {
    menu: (Omit<SueltoPublico<ElementoMenuDiseno>, "hijos"> & {
      hijos?: EnlacePublicoDiseno[];
    })[];
  };
  secciones: SeccionPublicaDiseno[];
  /** La página tiene la sección del catálogo con filtros. */
  conCatalogo: boolean;
  paginaCatalogo: PaginaCatalogoDiseno;
  avisos: AvisosDiseno;
  redes?: RedesDiseno;
  barraSuperior?: SueltoPublico<BarraSuperiorDiseno>;
  ventanaEntrada?: Omit<VentanaEntradaDiseno, "boton"> & {
    boton: SueltoPublico<NonNullable<VentanaEntradaDiseno["boton"]>> | null;
  };
  pie?: PiePublicoDiseno;
  botonSubir?: boolean;
  ejemplos?: EjemplosDiseno;
};
