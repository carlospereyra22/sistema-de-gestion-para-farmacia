import type { EjemplosDiseno } from "@gestion/contracts";

import type { BannerCatalogo, PortadaCatalogo } from "./api";
import { conMedicamentos } from "./palabras";

// Banners y franjas de ejemplo de los diseños (SISTEMA-194): un diseño recién
// elegido se ve completo aunque la empresa todavía no cargó los suyos. Son
// dibujos con los colores de cada negocio, no fotos. Con el primer banner (o
// aviso) propio dejan de verse. Los textos valen para cualquier negocio del
// rubro: nada de descuentos, horarios ni envíos que no se sepa que tiene.

type Rubro = "FARMACIA" | "PANALERA" | "VETERINARIA" | "OPTICA" | "COMERCIO";
export type RubroDeEjemplo = Rubro;

/** Dibujo y colores de un banner de ejemplo. */
export type EjemploDeBanner = {
  dibujo:
    | "REMEDIOS"
    | "BEBE"
    | "MASCOTA"
    | "ANTEOJOS"
    | "BOLSA"
    | "CELULAR"
    | "OFERTAS"
    | "CUIDADO";
  /** DEGRADE y OFERTA van con letras blancas; SUAVE, con oscuras. */
  color: "DEGRADE" | "SUAVE" | "OFERTA";
  bajada: string;
};

type DatosDePortada = Pick<
  PortadaCatalogo,
  "rubro" | "hayOfertas" | "pickupEnabled" | "deliveryEnabled"
>;

export const rubroDe = (portada: Pick<DatosDePortada, "rubro">): Rubro =>
  portada.rubro === "PANALERA" ||
  portada.rubro === "VETERINARIA" ||
  portada.rubro === "OPTICA" ||
  portada.rubro === "COMERCIO"
    ? portada.rubro
    : portada.rubro === "FARMACIA" || conMedicamentos()
      ? "FARMACIA"
      : "COMERCIO";

const PRESENTACION: Record<
  Rubro,
  { titulo: string } & Pick<EjemploDeBanner, "bajada" | "dibujo">
> = {
  FARMACIA: {
    titulo: "Todo para tu salud, en un solo lugar",
    bajada: "Medicamentos, cuidado personal y bienestar",
    dibujo: "REMEDIOS",
  },
  PANALERA: {
    titulo: "Todo para tu bebé, en un solo lugar",
    bajada: "Pañales, higiene, alimentación y accesorios",
    dibujo: "BEBE",
  },
  VETERINARIA: {
    titulo: "Todo para tu mascota, en un solo lugar",
    bajada: "Alimentos, antiparasitarios, higiene y accesorios",
    dibujo: "MASCOTA",
  },
  OPTICA: {
    titulo: "Todo para tu vista, en un solo lugar",
    bajada: "Armazones, anteojos de sol, lentes de contacto y accesorios",
    dibujo: "ANTEOJOS",
  },
  COMERCIO: {
    titulo: "Todo lo que buscás, en un solo lugar",
    bajada: "Mirá los productos y armá tu pedido",
    dibujo: "BOLSA",
  },
};

const CUIDADO: Record<Rubro, { titulo: string; bajada: string }> = {
  FARMACIA: {
    titulo: "Tu rutina de cuidado, todos los días",
    bajada: "Higiene, cuidado de la piel y protección",
  },
  PANALERA: {
    titulo: "Cuidado suave para cada etapa",
    bajada: "Higiene y protección para su piel",
  },
  VETERINARIA: {
    titulo: "Cuidalo todos los días",
    bajada: "Higiene, protección y todo lo que necesita",
  },
  OPTICA: {
    titulo: "Cuidá tus lentes, todos los días",
    bajada: "Líquidos, estuches, paños y todo lo que necesitás",
  },
  COMERCIO: {
    titulo: "Lo que necesitás, todos los días",
    bajada: "Encontralo rápido con el buscador",
  },
};

export function bannersDeEjemplo(portada: DatosDePortada): BannerCatalogo[] {
  const rubro = rubroDe(portada);
  const { titulo, bajada, dibujo } = PRESENTACION[rubro];
  const banner = (
    id: string,
    title: string,
    ejemplo: EjemploDeBanner,
    destino: BannerCatalogo["destino"] = null,
  ): BannerCatalogo => ({
    id: `ejemplo-${id}`,
    title,
    version: "ejemplo",
    destino,
    ejemplo,
  });
  return [
    banner("presentacion", titulo, { dibujo, color: "DEGRADE", bajada }),
    banner("pedido", "Armá tu pedido desde tu casa", {
      dibujo: "CELULAR",
      color: "SUAVE",
      bajada: "Elegí los productos y envialo en minutos",
    }),
    portada.hayOfertas
      ? banner(
          "ofertas",
          "Ofertas para aprovechar",
          {
            dibujo: "OFERTAS",
            color: "OFERTA",
            bajada: "Mirá todas las que están vigentes",
          },
          { tipo: "ALL_OFFERS", valor: null, etiqueta: "Ofertas" },
        )
      : banner("cuidado", CUIDADO[rubro].titulo, {
          dibujo: "CUIDADO",
          color: "OFERTA",
          bajada: CUIDADO[rubro].bajada,
        }),
  ];
}

export function avisosDeEjemplo(portada: DatosDePortada): string[] {
  return [
    "Hacé tu pedido online a cualquier hora",
    ...(portada.hayOfertas ? ["Mirá las ofertas vigentes"] : []),
    ...(portada.pickupEnabled ? ["Retirá tu pedido en el local"] : []),
    ...(portada.deliveryEnabled ? ["Hacemos envíos a domicilio"] : []),
    "Encontrá lo que buscás en segundos",
  ];
}

/** Los banners de la empresa; si no cargó ninguno, los de ejemplo del diseño. */
export function bannersDelCatalogo(
  portada: DatosDePortada & Pick<PortadaCatalogo, "banners">,
  ejemplos: EjemplosDiseno | undefined,
): BannerCatalogo[] {
  if (portada.banners?.length) return portada.banners;
  return ejemplos?.banners ? bannersDeEjemplo(portada) : [];
}

/** Los avisos de la empresa; si no escribió ninguno, los de ejemplo. */
export function avisosDelCatalogo(
  portada: DatosDePortada & Pick<PortadaCatalogo, "announcements">,
  ejemplos: EjemplosDiseno | undefined,
): string[] {
  const propios = (portada.announcements ?? []).filter((a) => a.trim());
  if (propios.length) return propios;
  return ejemplos?.avisos ? avisosDeEjemplo(portada) : [];
}
