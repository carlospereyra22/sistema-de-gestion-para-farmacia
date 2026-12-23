import type { RedesDiseno } from "@gestion/contracts";

/** Logos de las redes, de una sola tinta: toman el color del texto. */
export const TRAZOS: Record<
  keyof RedesDiseno,
  { nombre: string; trazo: string }
> = {
  facebook: {
    nombre: "Facebook",
    trazo:
      "M14 13.5h2.6l1-4H14v-2c0-1.03 0-2 2-2h1.6V2.14C17.27 2.1 15.97 2 14.6 2 11.73 2 9.7 3.75 9.7 6.95V9.5H6.6v4h3.1V22H14v-8.5Z",
  },
  instagram: {
    nombre: "Instagram",
    trazo:
      "M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9a5.5 5.5 0 0 1-5.5 5.5h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2Zm0 2A3.5 3.5 0 0 0 4 7.5v9A3.5 3.5 0 0 0 7.5 20h9a3.5 3.5 0 0 0 3.5-3.5v-9A3.5 3.5 0 0 0 16.5 4h-9ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm5.25-3.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z",
  },
  tiktok: {
    nombre: "TikTok",
    trazo:
      "M16.5 2c.3 2.4 1.7 4 4 4.2v3.2a8 8 0 0 1-4-1.2v6.6c0 4.6-3.3 7.2-6.8 7.2-3.7 0-6.7-3-6.7-6.7 0-4 3.4-7.2 7.7-6.6v3.4c-2.2-.6-4.2.9-4.2 3.1 0 1.9 1.5 3.3 3.2 3.3 1.9 0 3.3-1.4 3.3-3.6V2h3.5Z",
  },
  youtube: {
    nombre: "YouTube",
    trazo:
      "M23 12s0-3.6-.46-5.33a2.78 2.78 0 0 0-1.95-1.96C18.88 4.25 12 4.25 12 4.25s-6.88 0-8.59.46a2.78 2.78 0 0 0-1.95 1.96C1 8.4 1 12 1 12s0 3.6.46 5.33c.25.95 1 1.7 1.95 1.96 1.71.46 8.59.46 8.59.46s6.88 0 8.59-.46a2.78 2.78 0 0 0 1.95-1.96C23 15.6 23 12 23 12ZM9.75 15.27V8.73L15.5 12l-5.75 3.27Z",
  },
};

export const REDES = Object.keys(TRAZOS) as (keyof RedesDiseno)[];

/** ¿Cargó alguna red? Sin ninguna, no se dibuja nada. */
export const hayRedes = (redes: RedesDiseno | undefined) =>
  Boolean(redes) && REDES.some((red) => redes?.[red]);
