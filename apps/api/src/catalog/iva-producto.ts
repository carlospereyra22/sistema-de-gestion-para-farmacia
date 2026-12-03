// IVA de cada producto (SISTEMA-132, de DRO-31 de la droguería): Con IVA (21 %
// salvo que se elija 10,5 %) o Sin IVA (exento). Farmacia emite Factura C, que
// no discrimina el IVA: por ahora es un dato del producto y no cambia la
// facturación.

export const ALICUOTAS_IVA = ["IVA_21", "IVA_10_5", "EXENTO"] as const;
export type AlicuotaIva = (typeof ALICUOTAS_IVA)[number];

/** Lo que vale si no se elige: medicamentos sin IVA, el resto 21 %. */
export const ivaPredeterminado = (esMedicamento: boolean): AlicuotaIva =>
  esMedicamento ? "EXENTO" : "IVA_21";
