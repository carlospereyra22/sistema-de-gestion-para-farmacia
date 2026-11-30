import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { claveGuia } from "./guias-principio-activo";
import {
  clavesDeLaDroga,
  indexarClaves,
  type ClaveIndexada,
} from "./principio-activo";

// El padrón cambia con la importación diaria; una hora alcanza.
const VIGENCIA_MS = 60 * 60_000;

/**
 * Traduce el principio activo cargado en la farmacia ("Ketorolaco",
 * "Ácido clavulánico", "Metformina clorhidrato") a las claves del padrón
 * ("ketorolac", "clavulanico,ac.", "metformina,clorh."). SISTEMA-128.
 */
@Injectable()
export class ClavesDrogaService {
  private indice: { hasta: number; valor: Promise<ClaveIndexada[]> } | null =
    null;

  constructor(private readonly prisma: PrismaService) {}

  /** Claves del padrón de esa droga, de la más parecida a la menos. */
  async clavesDe(principioActivo: string | undefined | null) {
    if (!claveGuia(principioActivo ?? "")) return [];
    try {
      return clavesDeLaDroga(principioActivo ?? "", await this.cargar());
    } catch {
      // Sin el índice queda la comparación exacta de siempre.
      this.indice = null;
      return [claveGuia(principioActivo ?? "")];
    }
  }

  private cargar(): Promise<ClaveIndexada[]> {
    if (this.indice && this.indice.hasta > Date.now()) return this.indice.valor;
    const valor = Promise.all([
      this.prisma.medicineActiveGuide.findMany({ select: { activeKey: true } }),
      this.prisma.medicineCatalogItem.findMany({
        where: { guideKey: { not: "" } },
        select: { guideKey: true },
        distinct: ["guideKey"],
      }),
    ]).then(([guias, items]) =>
      indexarClaves([
        ...guias.map((guia) => guia.activeKey),
        ...items.map((item) => item.guideKey),
      ]),
    );
    this.indice = { hasta: Date.now() + VIGENCIA_MS, valor };
    valor.catch(() => {
      this.indice = null;
    });
    return valor;
  }
}
