import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { claveGuia } from "./guias-principio-activo";
import { analizarNombre } from "../purchases/reconocer-nombres";
import {
  buscarEnLaBase,
  prepararBase,
  type IndiceDeLaBase,
} from "./medicamento-de-la-base";
import {
  medicamentoDelNombre,
  prepararIndice,
  type IndiceDeNombres,
  type MedicamentoDelNombre,
} from "./medicamento-por-nombre";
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

  private nombres: {
    hasta: number;
    valor: Promise<{ porDroga: IndiceDeNombres; base: IndiceDeLaBase }>;
  } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * La droga, la dosis y la forma que dice el nombre, si es un medicamento: por
   * la droga o por la marca (SISTEMA-221). La droga puede venir vacía.
   */
  async leerNombre(
    nombre: string | undefined | null,
  ): Promise<MedicamentoDelNombre | null> {
    // Sin un número ni la forma no se puede saber: no hace falta el índice.
    if (!nombre || !(/\d/.test(nombre) || analizarNombre(nombre).forma))
      return null;
    try {
      const { porDroga, base } = await this.cargarNombres();
      const leido = medicamentoDelNombre(nombre, porDroga);
      if (leido) return leido;
      const hallado = buscarEnLaBase(nombre, base);
      return (
        hallado && {
          activeIngredient: hallado.activeIngredient,
          concentration: hallado.concentration,
          pharmaceuticalForm: hallado.pharmaceuticalForm,
        }
      );
    } catch {
      this.nombres = null;
      return null;
    }
  }

  private cargarNombres() {
    if (this.nombres && this.nombres.hasta > Date.now())
      return this.nombres.valor;
    const valor = Promise.all([
      this.cargar(),
      this.prisma.medicineCatalogItem.findMany({
        select: {
          name: true,
          presentation: true,
          laboratory: true,
          guideKey: true,
          activeIngredient: true,
          doseText: true,
          saleCondition: true,
          therapeuticAction: true,
        },
      }),
    ]).then(([claves, items]) => ({
      porDroga: prepararIndice(claves, [
        ...new Set(items.map((item) => item.laboratory).filter(Boolean)),
      ]),
      base: prepararBase(items),
    }));
    this.nombres = { hasta: Date.now() + VIGENCIA_MS, valor };
    valor.catch(() => {
      this.nombres = null;
    });
    return valor;
  }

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
