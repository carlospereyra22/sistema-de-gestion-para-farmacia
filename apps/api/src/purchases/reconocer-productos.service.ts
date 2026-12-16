import { Injectable, Logger } from "@nestjs/common";
import {
  IaLimitada,
  MINIMO_PARA_PEDIR_MS,
  PLAZO_DE_LA_IA_MS,
  ServicioCaido,
  TIEMPO_MAXIMO_MS,
  cadenaDeModelos,
  configuracionIaDeGestion,
  pedirJson,
  type ConfiguracionIa,
} from "../ia/ia-cadena";
import { gtinOf } from "../catalog/medicine-reference-snapshot";
import { referenceFromCatalog } from "../catalog/medicine-catalog";
import { PrismaService } from "../prisma/prisma.service";
import { PurchasesService } from "./purchases.service";
import {
  INSTRUCCIONES_RECONOCER,
  RENGLONES_MAXIMOS,
  RENGLONES_POR_PEDIDO,
  candidatosDe,
  elegirConDosModelos,
  leerEleccion,
  mensajeParaIa,
  modelosParaCompras,
  prepararProductos,
  type RenglonConCandidatos,
} from "./reconocer-con-ia";
import {
  candidatosEnLaBase,
  palabrasParaConsultar,
  prepararMedicamentos,
} from "./reconocer-en-la-base";
import { analizarNombre, drogaParaReconocer } from "./reconocer-nombres";
import {
  INSTRUCCIONES_ARMADO,
  armadoControlado,
  armadoPorReglas,
  coincidenciasDeArmado,
  hablaDeBlisteres,
  leerArmadoDeIa,
  mensajeArmado,
  totalDeLaBase,
  totalDeLaFactura,
  type ArmadoDeCaja,
} from "./armado-de-caja";
import {
  claveDeCodigo,
  claveDeNombre,
  reconocerRenglones,
  type ProductoParaReconocer,
  type Reconocido,
  type RenglonFactura,
} from "./reconocer-productos";

/** Cuántos medicamentos de la base se comparan, como mucho, por renglón. */
const MEDICAMENTOS_POR_RENGLON = 2000;

/** El medicamento de la base sugerido para un renglón (SISTEMA-157). */
export type EnLaBase = {
  rowNumber: number;
  /** "reglas": el único candidato; "ia": lo eligieron dos modelos. */
  como: "reglas" | "ia";
  referencia: ReturnType<typeof referenceFromCatalog>;
  /**
   * El producto de la farmacia que ya es ese medicamento (SISTEMA-158): se
   * vincula, no se crea otro.
   */
  productoId?: string;
  /** Cómo viene armada la caja, controlado con la cuenta (SISTEMA-158). */
  armado?: ArmadoDeCaja;
  /** El total de unidades de la caja (factura o base), para armarlo a mano. */
  unidades?: number;
};

/** Alcance de lo aprendido: el proveedor o, sin proveedor, la farmacia. */
const ORGANIZACION = "ORG";
/** Los laboratorios del padrón son públicos y cambian poco: se guardan 10 min. */
const LABORATORIOS_MS = 10 * 60 * 1000;
/** Palabras de nombres de laboratorio que no lo identifican. */
const GENERICAS = new Set([
  "laboratorio",
  "laboratorios",
  "lab",
  "labs",
  "sa",
  "srl",
  "saic",
  "sacifi",
  "argentina",
  "pharma",
  "farma",
  "de",
  "del",
  "y",
]);

/**
 * Reconocer productos en las facturas de compra y aprender los vínculos que
 * se hacen a mano (SISTEMA-137). Ver reconocer-productos.ts.
 */
@Injectable()
export class ReconocerProductosService {
  private readonly log = new Logger("ReconocerProductos");
  private laboratoriosDelPadron?: { hasta: number; palabras: Set<string> };
  /** Para las pruebas: los servicios de IA y la llamada a ellos. */
  configuracionIa: () => ConfiguracionIa | null = configuracionIaDeGestion;
  llamar: typeof fetch = (url, init) => fetch(url, init);
  constructor(
    private readonly prisma: PrismaService,
    private readonly purchases: PurchasesService,
  ) {}

  async reconocer(
    actorId: string,
    organizationId: string,
    branchId: string,
    supplierId: string | undefined,
    renglones: RenglonFactura[],
  ) {
    await this.purchases.puedeComprar(actorId, organizationId, branchId);
    if (!renglones.length) return [];
    const { resultado } = await this.porReglas(
      organizationId,
      branchId,
      supplierId,
      renglones,
    );
    return resultado;
  }

  /**
   * Lo que las reglas no reconocieron, con IA (SISTEMA-137): el mismo medicamento
   * escrito de otra manera. Sólo propone ("sugerido"); ver reconocer-con-ia.ts.
   * Sin IA configurada, o si no contesta, no propone nada.
   */
  async reconocerConIa(
    actorId: string,
    organizationId: string,
    branchId: string,
    supplierId: string | undefined,
    renglones: RenglonFactura[],
  ): Promise<Reconocido[]> {
    await this.purchases.puedeComprar(actorId, organizationId, branchId);
    const configuracion = this.configuracionIa();
    if (!configuracion || !renglones.length) return [];
    const { resultado, productos, laboratorios } = await this.porReglas(
      organizationId,
      branchId,
      supplierId,
      renglones,
    );
    // Sólo lo que las reglas no reconocieron ni dejaron para elegir.
    const yaReconocidos = new Set(resultado.map((r) => r.rowNumber));
    const preparados = prepararProductos(productos);
    const conCandidatos: RenglonConCandidatos[] = renglones
      .filter((r) => !yaReconocidos.has(r.rowNumber) && r.name.trim())
      .slice(0, RENGLONES_MAXIMOS)
      .flatMap((r) => {
        const candidatos = candidatosDe(r.name, preparados, laboratorios);
        return candidatos.length
          ? [{ rowNumber: r.rowNumber, name: r.name.trim(), candidatos }]
          : [];
      });
    const tandas: RenglonConCandidatos[][] = [];
    for (let i = 0; i < conCandidatos.length; i += RENGLONES_POR_PEDIDO)
      tandas.push(conCandidatos.slice(i, i + RENGLONES_POR_PEDIDO));
    // Todas las tandas a la vez, con el mismo plazo: la web corta a los 30 s.
    const conPlazo = {
      ...configuracion,
      hasta: Date.now() + PLAZO_DE_LA_IA_MS,
    };
    const elegidos = await Promise.all(
      tandas.map((tanda) => this.elegirConIa(conPlazo, tanda)),
    );
    return elegidos.flatMap((mapa) =>
      [...mapa].map(([rowNumber, productId]) => ({
        rowNumber,
        estado: "sugerido" as const,
        productId,
        como: "ia" as const,
      })),
    );
  }

  /**
   * El medicamento de la base de los renglones sin código de barras que no
   * están en el catálogo (SISTEMA-157): con su código y su PVP se crea el
   * producto. Sólo sugiere; ver reconocer-en-la-base.ts. Un único candidato
   * (pasó todos los filtros estrictos) se sugiere solo: la IA a veces no se
   * anima con el exacto (SUPER-O 36 5 mg x 30). Entre varios, el que eligen
   * dos modelos; sin IA, ninguno.
   */
  async enLaBase(
    actorId: string,
    organizationId: string,
    branchId: string,
    renglones: RenglonFactura[],
  ): Promise<EnLaBase[]> {
    await this.purchases.puedeComprar(actorId, organizationId, branchId);
    // Con código de barras ya se busca por el código.
    const validos = renglones
      .filter((r) => r.name.trim() && !gtinOf(r.code.replace(/\s/g, "")))
      .slice(0, RENGLONES_MAXIMOS);
    if (!validos.length) return [];
    const laboratorios = await this.laboratorios(organizationId);
    const conCandidatos = await Promise.all(
      validos.map(async (r) => {
        const palabras = palabrasParaConsultar(r.name, laboratorios);
        const medicamentos = palabras.length
          ? await this.prisma.medicineCatalogItem.findMany({
              where: {
                OR: palabras.map((w) => ({ searchText: { contains: w } })),
              },
              include: { barcodes: { take: 1, orderBy: { gtin: "asc" } } },
              take: MEDICAMENTOS_POR_RENGLON,
            })
          : [];
        // Sin código de barras no se puede crear el producto.
        const conCodigo = medicamentos.filter((m) => m.barcodes.length);
        return {
          rowNumber: r.rowNumber,
          name: r.name.trim(),
          medicamentos: new Map(conCodigo.map((m) => [m.id, m])),
          candidatos: candidatosEnLaBase(
            r.name,
            prepararMedicamentos(conCodigo),
            laboratorios,
          ),
        };
      }),
    );
    const elegidos: {
      rowNumber: number;
      como: EnLaBase["como"];
      id: string;
    }[] = conCandidatos.flatMap((r) =>
      r.candidatos.length === 1
        ? [
            {
              rowNumber: r.rowNumber,
              como: "reglas" as const,
              id: r.candidatos[0]!.id,
            },
          ]
        : [],
    );
    const configuracion = this.configuracionIa();
    const paraIa = conCandidatos.filter((r) => r.candidatos.length > 1);
    // Los renglones que hablan de blísteres y las reglas no entienden solos:
    // el armado lo interpreta la IA, a la vez que elige (SISTEMA-158).
    const armadoParaIa = conCandidatos.filter(
      (r) =>
        r.candidatos.length &&
        hablaDeBlisteres(r.name) &&
        !armadoPorReglas(r.name, null),
    );
    let armadosDeIa = new Map<
      number,
      { blisteres: number; porBlister: number }
    >();
    if (configuracion && (paraIa.length || armadoParaIa.length)) {
      const tandas: RenglonConCandidatos[][] = [];
      for (let i = 0; i < paraIa.length; i += RENGLONES_POR_PEDIDO)
        tandas.push(paraIa.slice(i, i + RENGLONES_POR_PEDIDO));
      const conPlazo = {
        ...configuracion,
        hasta: Date.now() + PLAZO_DE_LA_IA_MS,
      };
      const [conIa, armados] = await Promise.all([
        Promise.all(tandas.map((tanda) => this.elegirConIa(conPlazo, tanda))),
        armadoParaIa.length
          ? this.armadosConIa(
              conPlazo,
              armadoParaIa.map((r) => ({
                renglon: r.rowNumber,
                texto: r.name,
              })),
            )
          : Promise.resolve(armadosDeIa),
      ]);
      armadosDeIa = armados;
      for (const mapa of conIa)
        for (const [rowNumber, id] of mapa)
          elegidos.push({ rowNumber, como: "ia", id });
    }
    // Lo que ya está en el catálogo no se ofrece crear (SISTEMA-158).
    const existentes = await this.yaEnElCatalogo(
      organizationId,
      branchId,
      elegidos.map((e) => e.id),
    );
    return elegidos.flatMap(({ rowNumber, como, id }) => {
      const renglon = conCandidatos.find((r) => r.rowNumber === rowNumber);
      const m = renglon?.medicamentos.get(id);
      if (!renglon || !m) return [];
      const productoId = existentes.get(id);
      const referencia = referenceFromCatalog(m, m.barcodes[0]!.barcode);
      // Cómo viene armada la caja, controlado con el total de la base.
      const base = totalDeLaBase(referencia.presentation);
      const deIa = armadosDeIa.get(rowNumber);
      const armado =
        armadoPorReglas(renglon.name, base) ??
        (deIa
          ? armadoControlado(
              deIa.blisteres,
              deIa.porBlister,
              { factura: totalDeLaFactura(renglon.name), base },
              "ia",
            )
          : null);
      const unidades = totalDeLaFactura(renglon.name) ?? base;
      return [
        {
          rowNumber,
          como,
          referencia,
          ...(productoId ? { productoId } : {}),
          ...(armado ? { armado } : {}),
          ...(unidades ? { unidades } : {}),
        },
      ];
    });
  }

  /**
   * Cómo vienen armadas las cajas que las reglas no entienden, con IA
   * (SISTEMA-158). Se les pregunta a dos modelos a la vez y vale lo que
   * coinciden (10 de 8 no es 8 de 10); con un solo modelo, lo que dice ese.
   * Después se controla la cuenta con el total (armadoControlado).
   */
  private async armadosConIa(
    configuracion: ConfiguracionIa & { hasta: number },
    renglones: { renglon: number; texto: string }[],
  ) {
    const preguntados = new Set(renglones.map((r) => r.renglon));
    const mensajes = [
      { role: "system" as const, content: INSTRUCCIONES_ARMADO },
      { role: "user" as const, content: mensajeArmado(renglones) },
    ];
    const modelos = modelosParaCompras(
      cadenaDeModelos(configuracion, "redactar"),
    ).slice(0, 2);
    const respuestas = await Promise.all(
      modelos.map(async ({ servicio, modelo }) => {
        const queda = configuracion.hasta - Date.now();
        if (queda < MINIMO_PARA_PEDIR_MS) return null;
        try {
          const crudo = await pedirJson(
            servicio,
            modelo,
            mensajes,
            1000 + 60 * renglones.length,
            0,
            this.llamar,
            (motivo) => this.log.warn(`${modelo}: ${motivo}`),
            true,
            Math.min(queda, TIEMPO_MAXIMO_MS),
          );
          return leerArmadoDeIa(crudo, preguntados);
        } catch (error) {
          if (error instanceof IaLimitada || error instanceof ServicioCaido)
            return null;
          throw error;
        }
      }),
    );
    return coincidenciasDeArmado(
      respuestas.filter((r): r is NonNullable<typeof r> => r !== null),
    );
  }

  /**
   * Para cada medicamento de la base, el producto de la farmacia que ya lo
   * tiene (SISTEMA-158): con cualquiera de sus códigos de barras, propio o
   * de su referencia. Si hay más de uno, ninguno: lo elige el usuario.
   */
  private async yaEnElCatalogo(
    organizationId: string,
    branchId: string,
    itemIds: string[],
  ) {
    const resultado = new Map<string, string>();
    if (!itemIds.length) return resultado;
    const codigos = await this.prisma.medicineCatalogBarcode.findMany({
      where: { itemId: { in: [...new Set(itemIds)] } },
      select: { itemId: true, barcode: true },
    });
    if (!codigos.length) return resultado;
    const todos = [...new Set(codigos.map((c) => c.barcode))];
    const productos = await this.prisma.product.findMany({
      where: {
        organizationId,
        active: true,
        branchStates: { none: { branchId, status: { not: "ACTIVE" } } },
        OR: [
          { barcodes: { some: { code: { in: todos } } } },
          // El blíster de una caja comparte la referencia de la caja: por la
          // referencia vale sólo la caja (SISTEMA-160).
          {
            externalReferenceBarcode: { in: todos },
            splitSources: { none: {} },
          },
        ],
      },
      select: {
        id: true,
        externalReferenceBarcode: true,
        barcodes: { select: { code: true } },
        splitSources: { select: { id: true }, take: 1 },
      },
    });
    const porCodigo = new Map<string, Set<string>>();
    for (const p of productos)
      for (const codigo of [
        ...p.barcodes.map((b) => b.code),
        ...(p.externalReferenceBarcode && !p.splitSources.length
          ? [p.externalReferenceBarcode]
          : []),
      ])
        porCodigo.set(codigo, (porCodigo.get(codigo) ?? new Set()).add(p.id));
    const porItem = new Map<string, Set<string>>();
    for (const c of codigos)
      for (const id of porCodigo.get(c.barcode) ?? [])
        porItem.set(c.itemId, (porItem.get(c.itemId) ?? new Set()).add(id));
    for (const [itemId, ids] of porItem)
      if (ids.size === 1) resultado.set(itemId, [...ids][0]!);
    return resultado;
  }

  /** Doble control con dos modelos distintos (ver elegirConDosModelos). */
  private elegirConIa(
    configuracion: ConfiguracionIa & { hasta: number },
    tanda: RenglonConCandidatos[],
  ) {
    const mensajes = [
      { role: "system" as const, content: INSTRUCCIONES_RECONOCER },
      { role: "user" as const, content: mensajeParaIa(tanda) },
    ];
    return elegirConDosModelos(
      modelosParaCompras(cadenaDeModelos(configuracion, "redactar")),
      async ({ servicio, modelo }) => {
        const queda = configuracion.hasta - Date.now();
        if (queda < MINIMO_PARA_PEDIR_MS) return null;
        try {
          const crudo = await pedirJson(
            servicio,
            modelo,
            mensajes,
            // Los modelos que razonan gastan tokens antes de contestar.
            2000 + 100 * tanda.length,
            0,
            this.llamar,
            (motivo) => this.log.warn(`${modelo}: ${motivo}`),
            true,
            Math.min(queda, TIEMPO_MAXIMO_MS),
          );
          const eleccion = leerEleccion(crudo, tanda);
          if (!eleccion && crudo !== null)
            this.log.warn(`${modelo}: la respuesta no sirve`);
          return eleccion;
        } catch (error) {
          if (error instanceof IaLimitada || error instanceof ServicioCaido)
            return null;
          throw error;
        }
      },
    );
  }

  private async porReglas(
    organizationId: string,
    branchId: string,
    supplierId: string | undefined,
    renglones: RenglonFactura[],
  ) {
    const [productos, aprendido, padron, laboratorios] = await Promise.all([
      this.productos(organizationId, branchId),
      this.aprendido(organizationId, supplierId, renglones),
      this.padron(renglones),
      this.laboratorios(organizationId),
    ]);
    return {
      productos,
      laboratorios,
      resultado: reconocerRenglones(
        renglones,
        productos,
        aprendido,
        padron,
        laboratorios,
      ),
    };
  }

  /**
   * Guarda que el código y la descripción del renglón son ese producto, para
   * ese proveedor. Si ya había otro vínculo para lo mismo, lo reemplaza.
   */
  async aprender(
    actorId: string,
    organizationId: string,
    branchId: string,
    supplierId: string | undefined,
    vinculos: { code: string; name: string; productId: string }[],
  ) {
    await this.purchases.puedeComprar(actorId, organizationId, branchId);
    const scope = supplierId ?? ORGANIZACION;
    if (supplierId) {
      const proveedor = await this.prisma.supplier.findFirst({
        where: { id: supplierId, organizationId },
        select: { id: true },
      });
      if (!proveedor) return { saved: 0 };
    }
    const validos = new Set(
      (
        await this.prisma.product.findMany({
          where: {
            organizationId,
            active: true,
            id: { in: [...new Set(vinculos.map((v) => v.productId))] },
          },
          select: { id: true },
        })
      ).map((p) => p.id),
    );
    const claves = new Map<
      string,
      { kind: string; key: string; productId: string }
    >();
    for (const v of vinculos) {
      if (!validos.has(v.productId)) continue;
      const codigo = v.code.trim() ? claveDeCodigo(v.code) : "";
      const nombre = v.name.trim() ? claveDeNombre(v.name) : "";
      if (codigo)
        claves.set(`CODE:${codigo}`, {
          kind: "CODE",
          key: codigo.slice(0, 400),
          productId: v.productId,
        });
      if (nombre)
        claves.set(`NAME:${nombre}`, {
          kind: "NAME",
          key: nombre.slice(0, 400),
          productId: v.productId,
        });
    }
    await this.prisma.$transaction(
      [...claves.values()].map((c) =>
        this.prisma.purchaseProductAlias.upsert({
          where: {
            organizationId_scope_kind_key: {
              organizationId,
              scope,
              kind: c.kind,
              key: c.key,
            },
          },
          create: {
            organizationId,
            scope,
            kind: c.kind,
            key: c.key,
            productId: c.productId,
            createdById: actorId,
          },
          update: { productId: c.productId, uses: { increment: 1 } },
        }),
      ),
    );
    return { saved: claves.size };
  }

  /** Productos activos en la sucursal, con sus nombres y códigos. */
  private async productos(
    organizationId: string,
    branchId: string,
  ): Promise<ProductoParaReconocer[]> {
    const filas = await this.prisma.product.findMany({
      where: {
        organizationId,
        active: true,
        branchStates: { none: { branchId, status: { not: "ACTIVE" } } },
      },
      select: {
        id: true,
        name: true,
        presentation: true,
        externalReferenceName: true,
        externalReferencePresentation: true,
        externalReferenceBarcode: true,
        barcodes: { select: { code: true } },
        laboratory: { select: { name: true } },
        activeIngredient: true,
        concentration: true,
        pharmaceuticalForm: true,
        splitSources: { select: { id: true }, take: 1 },
      },
    });
    return filas.map(productoParaReconocer);
  }

  /**
   * Palabras de los nombres de laboratorio (padrón y catálogo de la
   * farmacia): lo único que una factura puede decir de más sobre un producto.
   */
  private async laboratorios(organizationId: string) {
    const ahora = Date.now();
    if (
      !this.laboratoriosDelPadron ||
      this.laboratoriosDelPadron.hasta < ahora
    ) {
      const filas = await this.prisma.medicineCatalogItem.findMany({
        distinct: ["laboratory"],
        select: { laboratory: true },
      });
      this.laboratoriosDelPadron = {
        hasta: ahora + LABORATORIOS_MS,
        palabras: palabrasDeLaboratorio(filas.map((f) => f.laboratory)),
      };
    }
    const propios = await this.prisma.laboratory.findMany({
      where: { organizationId },
      select: { name: true },
    });
    return new Set([
      ...this.laboratoriosDelPadron.palabras,
      ...palabrasDeLaboratorio(propios.map((l) => l.name)),
    ]);
  }

  private async aprendido(
    organizationId: string,
    supplierId: string | undefined,
    renglones: RenglonFactura[],
  ) {
    const claves = renglones.flatMap((r) => [
      ...(r.code.trim() ? [{ kind: "CODE", key: claveDeCodigo(r.code) }] : []),
      ...(r.name.trim() && claveDeNombre(r.name)
        ? [{ kind: "NAME", key: claveDeNombre(r.name) }]
        : []),
    ]);
    const filas = claves.length
      ? await this.prisma.purchaseProductAlias.findMany({
          where: {
            organizationId,
            scope: {
              in: supplierId ? [supplierId, ORGANIZACION] : [ORGANIZACION],
            },
            OR: claves,
          },
          select: { scope: true, kind: true, key: true, productId: true },
        })
      : [];
    const mapa = (scope: string) =>
      new Map(
        filas
          .filter((f) => f.scope === scope)
          .map((f) => [`${f.kind}:${f.key}`, f.productId] as const),
      );
    return {
      proveedor: supplierId ? mapa(supplierId) : new Map<string, string>(),
      organizacion: mapa(ORGANIZACION),
    };
  }

  /**
   * Para cada código de la factura, todos los códigos de esa presentación en
   * el padrón (por código de barras, GTIN o troquel).
   */
  private async padron(renglones: RenglonFactura[]) {
    const codigos = [
      ...new Set(
        renglones
          .map((r) => r.code.replace(/\s/g, ""))
          .filter((c) => /^\d{4,14}$/.test(c)),
      ),
    ];
    const resultado = new Map<string, string[]>();
    if (!codigos.length) return resultado;
    const claves = codigos.map(claveDeCodigo);
    const [porBarra, porTroquel] = await Promise.all([
      this.prisma.medicineCatalogBarcode.findMany({
        where: {
          OR: [{ barcode: { in: codigos } }, { gtin: { in: claves } }],
        },
        select: { barcode: true, gtin: true, itemId: true },
      }),
      this.prisma.medicineCatalogItem.findMany({
        where: { troquel: { in: codigos.filter((c) => c.length <= 8) } },
        select: { id: true, troquel: true },
      }),
    ]);
    const itemsDe = new Map<string, Set<string>>();
    const sumar = (clave: string, itemId: string) =>
      itemsDe.set(clave, (itemsDe.get(clave) ?? new Set()).add(itemId));
    for (const b of porBarra) {
      sumar(claveDeCodigo(b.barcode), b.itemId);
      if (b.gtin) sumar(b.gtin, b.itemId);
    }
    for (const t of porTroquel) sumar(claveDeCodigo(t.troquel), t.id);
    const items = [...new Set([...itemsDe.values()].flatMap((s) => [...s]))];
    if (!items.length) return resultado;
    const hermanos = await this.prisma.medicineCatalogBarcode.findMany({
      where: { itemId: { in: items } },
      select: { itemId: true, barcode: true },
    });
    for (const codigo of codigos) {
      const clave = claveDeCodigo(codigo);
      const ids = itemsDe.get(clave);
      if (!ids) continue;
      resultado.set(
        clave,
        hermanos.filter((h) => ids.has(h.itemId)).map((h) => h.barcode),
      );
    }
    return resultado;
  }
}

/** Un producto de la farmacia, como lo compara el reconocimiento de compras. */
export function productoParaReconocer(p: {
  id: string;
  name: string;
  presentation: string | null;
  externalReferenceName: string | null;
  externalReferencePresentation: string | null;
  externalReferenceBarcode: string | null;
  barcodes: { code: string }[];
  laboratory: { name: string } | null;
  activeIngredient: string | null;
  concentration: string | null;
  pharmaceuticalForm: string | null;
  /** Las cajas que se abren en este producto (SISTEMA-103). */
  splitSources: { id: string }[];
}): ProductoParaReconocer {
  // El blíster que sale de abrir una caja (SISTEMA-160) no se le compra a
  // la droguería: tiene la misma droga, laboratorio y referencia que la
  // caja y la volvía dudosa ("hay varios parecidos"). Cuenta sólo por su
  // propio código de barras.
  if (p.splitSources.length)
    return {
      id: p.id,
      nombres: [],
      codigos: p.barcodes.map((b) => b.code),
    };
  const droga = p.activeIngredient?.trim()
    ? drogaParaReconocer(p.activeIngredient)
    : "";
  // Como genérico (SISTEMA-158): la droga con lo cargado del producto y
  // con la presentación del padrón ("500 mg comp.x 80").
  const porDroga = droga
    ? [
        [droga, p.concentration, p.pharmaceuticalForm, p.presentation]
          .filter((parte) => parte?.trim())
          .join(" "),
        p.externalReferencePresentation?.trim()
          ? `${droga} ${p.externalReferencePresentation}`
          : "",
      ].filter((texto) => texto !== droga && texto)
    : [];
  return {
    id: p.id,
    nombres: [
      p.name,
      // La presentación a veces está aparte ("Ibuprofeno 400" + "x 20 comp").
      p.presentation?.trim() ? `${p.name} ${p.presentation}` : "",
      p.externalReferenceName?.trim()
        ? `${p.externalReferenceName} ${p.externalReferencePresentation ?? ""}`
        : "",
    ].filter(Boolean),
    codigos: [
      ...p.barcodes.map((b) => b.code),
      ...(p.externalReferenceBarcode ? [p.externalReferenceBarcode] : []),
    ],
    ...(p.laboratory?.name ? { laboratorio: p.laboratory.name } : {}),
    ...(p.activeIngredient?.trim() ? { droga: p.activeIngredient } : {}),
    ...(porDroga.length ? { porDroga } : {}),
  };
}

function palabrasDeLaboratorio(nombres: string[]) {
  const palabras = new Set<string>();
  for (const nombre of nombres)
    for (const p of analizarNombre(nombre).palabras)
      if (p.length >= 3 && !GENERICAS.has(p)) palabras.add(p);
  return palabras;
}
