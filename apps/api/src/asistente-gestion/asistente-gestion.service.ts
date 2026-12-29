import { esLoteInterno } from "../inventory/lote-interno";
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, type CatalogOrderStatus } from "@prisma/client";

import { ALL_BRANCHES } from "@gestion/contracts";
import type {
  ArchivoAlAsistenteGestion,
  BorradorAsistenteGestion,
  CampoDeCliente,
  CampoDeProveedor,
  ColaDeInventarioAsistente,
  DireccionDeAjuste,
  EleccionAsistenteGestion,
  ElegidosAsistenteGestion,
  EstadoAsistenteGestion,
  ModoIngresoStock,
  OpcionAsistenteGestion,
  PantallaDelAsistente,
  PedidoAlAsistenteGestion,
  RenglonIngresoStock,
  RespuestaAsistenteGestion,
  Rubro,
  TurnoAsistenteGestion,
} from "@gestion/contracts";

import { accountToday } from "../accounts/account-due-date";
import { AccountsService } from "../accounts/accounts.service";
import { PuntosService } from "../accounts/puntos.service";
import { CashService } from "../cash/cash.service";
import {
  COMPROBANTE_DE_LA_VENTA,
  numeroDelComprobante,
} from "../fiscal/factura-de-la-venta";
import { MedicineCatalogService } from "../catalog/medicine-catalog.service";
import { readCashSettings } from "../cash/cash-settings";
import { InventoryService } from "../inventory/inventory.service";
import { archivoDelChat } from "../catalogo-online/catalogo-chat-archivos";
import {
  filasDelArchivo,
  renglonesDeFilas,
  TIPOS_CON_LISTA,
} from "../catalogo-online/catalogo-chat-lista";
import { costosVigentes, type CostoVigente } from "../inventory/costo-vigente";
import { textoDelPadron } from "./padron";
import { rangoDeCodigo } from "../sales/historial-ventas";
import {
  configuracionIaDeGestion,
  IaLimitada,
  PLAZO_DE_LA_IA_MS,
  PLAZO_DEL_CHAT_MS,
  type ConfiguracionIa,
} from "../ia/ia-cadena";
import { OffersService } from "../offers/offers.service";
import { PreventaPedidosService } from "../preventa/preventa-pedidos.service";
import type { EstadoPreventa } from "../preventa/preventa-reglas";
import { PreventaService } from "../preventa/preventa.service";
import { CODIGOS_ROL_CONTADOR } from "../finanzas/contador-reglas";
import { modulosQueNoTiene } from "../organizations/modulos";
import { VISIBLE_PARA_EL_LOCAL } from "../catalogo-online/reservas-stock";
import { PrismaService } from "../prisma/prisma.service";
import { PurchasesService } from "../purchases/purchases.service";
import { ReportCustomersService } from "../reports/report-customers.service";
import { ReportInventoryService } from "../reports/report-inventory.service";
import { ReportOverviewService } from "../reports/report-overview.service";
import { ReportProductsService } from "../reports/report-products.service";
import { ReportProfitabilityService } from "../reports/report-profitability.service";
import { ReportPurchasesService } from "../reports/report-purchases.service";
import { ReportSalesService } from "../reports/report-sales.service";
import { SupplierPayablesService } from "../supplier-payables/supplier-payables.service";
import {
  entenderSinIa,
  siDebenLosClientes,
  siNoQuedoClaro,
  siPreguntaComoSeHace,
  siPreguntaPorPedidos,
} from "./correcciones-sin-base";
import { GUIA_DEL_SISTEMA, seccionesParaLaPregunta } from "./guia-del-sistema";
import {
  diasPorReglas,
  esPreguntaDeReporte,
  NOMBRE_DEL_TEMA,
  periodoPorReglas,
  pideUnRanking,
  rangoDeReporte,
  TEMAS_POR_PREGUNTA,
  temasPorReglas,
  textoDeClientes,
  textoDeCompras,
  textoDeInventario,
  textoDelResumen,
  textoDeProductos,
  textoDeRentabilidad,
  textoDeVentas,
  type RangoDeReporte,
  type TemaDeReporte,
} from "./consultas-reportes";
import {
  HERRAMIENTAS,
  herramientasDe,
  textoNoDisponible,
  type ModulosDeLaFarmacia,
  type NombreDeHerramienta,
} from "./herramientas";
import {
  altaEnCurso,
  altaPorReglas,
  esConfirmacion,
  prepararAlta,
  prepararCambios,
} from "./alta-sin-ia";
import {
  cuitsDelTexto,
  direccionDicha,
  modoDeIngresoDicho,
  muestraDelDocumento,
  renglonesDeLista,
  renglonesDeStock,
  tipoDicho,
  tipoPorReglas,
  variacion,
  type RenglonDeLista,
  type RenglonDeStock,
  type TipoDeDocumento,
} from "./documentos";
import {
  entenderDocumentoConIa,
  interpretarConIa,
  numeroDePedidoDelMensaje,
  pedidoPorReglas,
  ventaPorReglas,
  hablaDeCompras,
  pideSoloVencidas,
  redactarConIa,
  type CampoDeAlta,
  type DatosDeAlta,
  type Interpretacion,
} from "./asistente-gestion-ia";
import {
  accionPosible,
  busquedaAflojada,
  busquedasPosibles,
  coincidencias,
  completarConElMensaje,
  productoExacto,
  productoPorPalabras,
  ESTADOS_DE_LA_OFERTA,
  ESTADOS_DEL_PEDIDO,
  clienteDeLaCharla,
  esSeguimientoDeCuenta,
  fechaCorta,
  NOMBRE_DEL_PERIODO,
  normalizado,
  NO_TE_ENTENDI,
  pesos,
  DE_NADA,
  diaArgentino,
  pideLaAyuda,
  rangoDelPeriodo,
  SALUDO,
  TEXTO_DE_AYUDA,
  type Candidato,
} from "./asistente-gestion-reglas";

/** Mensajes por minuto de cada usuario (como el chat del catálogo). */
export const MENSAJES_POR_MINUTO = 20;
/** Turnos de la charla que se le pasan a la IA. */
const TURNOS_DE_CHARLA = 8;
/** Las intenciones que son herramientas (las demás son charla o ayuda). */
const ES_HERRAMIENTA = new Set<string>(HERRAMIENTAS.map((h) => h.nombre));
/** Opciones que se ofrecen en una repregunta o en un renglón. */
const OPCIONES = 5;
/** Presentaciones para elegir en un renglón del pedido (hay muchos Actron). */
const OPCIONES_DEL_RENGLON = 8;

const CON_TILDE = "áéíóúüñàèìòùâêîôûäëïö";
const SIN_TILDE = "aeiouunaeiouaeiouaeio";

type Contexto = {
  actorId: string;
  organizationId: string;
  branchId: string | null;
  codigos: Set<string>;
  elegidos: ElegidosAsistenteGestion;
  /** Los módulos que tiene habilitados la farmacia (SISTEMA-135). */
  modulos: ModulosDeLaFarmacia;
};

/** Lo que arma cada intención: texto del sistema, datos para redactar o borrador. */
type Hechos =
  | {
      texto: string;
      datos?: string;
      elegir?: EleccionAsistenteGestion[];
      pedidos?: { id: string; numero: string }[];
      irA?: PantallaDelAsistente;
      /** Va el texto del sistema tal cual (un detalle largo, con listas). */
      sinRedactar?: boolean;
    }
  | { texto: string; borrador: BorradorAsistenteGestion };

/** Busca uno: único, varios para elegir o ninguno. */
type Encontrado<T> = { uno: T } | { varios: T[] } | { ninguno: true };

/**
 * Asistente con IA de la gestión (DRO-46). La IA entiende el mensaje; el
 * sistema busca con los servicios de siempre y con el usuario que pregunta
 * (así valen sus permisos) y, si es una operación, devuelve un borrador que
 * el usuario confirma en la web con los endpoints de siempre. Este servicio
 * no registra ninguna operación.
 */
@Injectable()
export class AsistenteGestionService {
  private readonly log = new Logger("AsistenteGestion");
  /** Mensajes recientes de cada usuario (en memoria de este proceso). */
  private readonly recientes = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly preventa: PreventaService,
    private readonly pedidos: PreventaPedidosService,
    private readonly cuentas: AccountsService,
    private readonly puntos: PuntosService,
    private readonly caja: CashService,
    private readonly inventario: InventoryService,
    private readonly proveedores: SupplierPayablesService,
    private readonly ofertas: OffersService,
    private readonly compras: PurchasesService,
    private readonly resumenDeReportes: ReportOverviewService,
    private readonly ventasDeReportes: ReportSalesService,
    private readonly rentabilidad: ReportProfitabilityService,
    private readonly productosDeReportes: ReportProductsService,
    private readonly inventarioDeReportes: ReportInventoryService,
    private readonly comprasDeReportes: ReportPurchasesService,
    private readonly clientesDeReportes: ReportCustomersService,
    // Precio de un medicamento que la farmacia no tiene cargado (SISTEMA-163).
    private readonly medicamentos: MedicineCatalogService,
  ) {}

  /** Para las pruebas: la IA que se usa y cómo se la llama. */
  configuracionIa: () => ConfiguracionIa | null = configuracionIaDeGestion;
  llamarIa: typeof fetch = (...args) => fetch(...args);

  // ── Habilitación ────────────────────────────────────────────────────────

  async estado(
    actorId: string,
    organizationId: string,
  ): Promise<EstadoAsistenteGestion> {
    const { codigos, soloContador } = await this.membresia(
      actorId,
      organizationId,
    );
    if (!codigos.size)
      throw new ForbiddenException("No tenés acceso a esta empresa.");
    // El contador no usa la IA: para él, el asistente no existe.
    if (soloContador)
      return {
        habilitado: false,
        activo: false,
        iaConfigurada: false,
        puedeCambiar: false,
      };
    const organizacion = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { iaGestionEnabled: true, asistenteGestionActivo: true },
    });
    return {
      habilitado: organizacion.iaGestionEnabled,
      activo:
        organizacion.iaGestionEnabled && organizacion.asistenteGestionActivo,
      iaConfigurada: this.configuracionIa() !== null,
      puedeCambiar: codigos.has("ORGANIZATION_MANAGE"),
    };
  }

  /** La farmacia prende o apaga su asistente (si el superadmin lo habilitó). */
  async cambiarActivo(
    actorId: string,
    organizationId: string,
    activo: boolean,
  ) {
    const codigos = await this.codigos(actorId, organizationId);
    if (!codigos.has("ORGANIZATION_MANAGE"))
      throw new ForbiddenException(
        "No tenés permiso para cambiar la configuración de la empresa.",
      );
    await this.prisma.$transaction(async (tx) => {
      const antes = await tx.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { iaGestionEnabled: true, asistenteGestionActivo: true },
      });
      if (!antes.iaGestionEnabled)
        throw new BadRequestException(
          "El asistente con IA no está habilitado para esta empresa.",
        );
      if (antes.asistenteGestionActivo === activo) return;
      await tx.organization.update({
        where: { id: organizationId },
        data: { asistenteGestionActivo: activo },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "Organization",
          entityId: organizationId,
          action: activo
            ? "ASISTENTE_GESTION_ACTIVADO"
            : "ASISTENTE_GESTION_DESACTIVADO",
          before: { asistenteGestionActivo: antes.asistenteGestionActivo },
          after: { asistenteGestionActivo: activo },
        },
      });
    });
    return this.estado(actorId, organizationId);
  }

  // ── Conversar ───────────────────────────────────────────────────────────

  // ── Archivos ────────────────────────────────────────────────────────────

  /**
   * Un archivo subido al asistente (pedido del usuario): PDF, Excel, CSV o
   * TXT. Se lee con el mismo lector del chat del catálogo y, según qué es:
   * una factura de proveedor abre Compras con el archivo en su importador;
   * la lista de un cliente va a Ventas o a un pedido de preventa; una
   * lista de precios se compara con el costo y el precio, sin cambiar nada.
   */
  async leerArchivo(
    actorId: string,
    organizationId: string,
    datos: ArchivoAlAsistenteGestion,
    contenido: Buffer,
  ): Promise<RespuestaAsistenteGestion> {
    const codigos = await this.codigos(actorId, organizationId);
    const organizacion = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: SELECCION_DE_LA_FARMACIA,
    });
    if (
      !codigos.size ||
      !organizacion.iaGestionEnabled ||
      !organizacion.asistenteGestionActivo
    )
      throw new ForbiddenException(
        "El asistente no está habilitado para esta empresa.",
      );
    this.contarMensaje(actorId);
    if (datos.branchId)
      await this.exigirSucursal(actorId, organizationId, datos.branchId);
    const archivo = archivoDelChat(datos.nombre, contenido);
    if (!TIPOS_CON_LISTA.has(archivo.tipo))
      throw new BadRequestException(
        "Del asistente se leen PDF, Excel (.xlsx), CSV o TXT.",
      );
    const filas = await filasDelArchivo(archivo.tipo, contenido).catch(
      () => null,
    );
    if (!filas?.length)
      return {
        texto: `No pude leer «${archivo.nombre}». Si es un PDF escaneado (una foto), no tiene texto: probá con el Excel o un PDF con texto.`,
        conIa: false,
      };
    const muestra = muestraDelDocumento(filas);
    const mensaje = datos.mensaje?.trim().slice(0, 500) ?? "";
    const configuracion = this.configuracionIa();
    const entendido = configuracion
      ? await entenderDocumentoConIa(
          { ...configuracion, hasta: Date.now() + PLAZO_DE_LA_IA_MS },
          { nombre: archivo.nombre, mensaje, muestra },
          this.llamarIa,
        ).catch((error: unknown) => {
          if (error instanceof IaLimitada) return null;
          throw error;
        })
      : null;
    // Lo que escribió el usuario («cargalo en compras», «sumalo al stock»)
    // manda sobre la IA, que puede guiarse por el nombre del archivo.
    const tipo: TipoDeDocumento | null = datos.uso
      ? "pedido_cliente"
      : datos.ingreso
        ? "ingreso_stock"
        : (tipoDicho(mensaje) ??
          entendido?.tipo ??
          tipoPorReglas(archivo.nombre, mensaje, muestra));
    const c: Contexto = {
      actorId,
      organizationId,
      branchId: datos.branchId ?? null,
      codigos,
      elegidos: datos.cliente ? { cliente: datos.cliente } : {},
      modulos: modulosDe(organizacion),
    };
    try {
      switch (tipo) {
        case "factura_proveedor":
          // El importador de Compras lee Excel y PDF: un TXT o CSV se lee
          // acá y la compra se abre con los renglones.
          if (archivo.tipo === "text/plain" || archivo.tipo === "text/csv")
            return await this.compraDelArchivo(
              c,
              archivo.nombre,
              filas,
              muestra,
              entendido?.proveedor,
            );
          return await this.facturaDeProveedor(
            c,
            archivo.nombre,
            muestra,
            entendido?.proveedor,
          );
        case "ingreso_stock":
          return await this.ingresoDelArchivo(
            c,
            archivo.nombre,
            filas,
            datos.ingreso ?? modoDeIngresoDicho(mensaje),
            datos.direccion ?? direccionDicha(mensaje),
          );
        case "lista_precios":
          return await this.listaDePrecios(
            c,
            archivo.nombre,
            filas,
            entendido?.proveedor,
          );
        case "pedido_cliente":
          return await this.pedidoDelArchivo(
            c,
            archivo.nombre,
            filas,
            entendido?.cliente ?? mensaje,
            datos.uso ?? entendido?.uso,
          );
        case null:
          return {
            texto: `Leí «${archivo.nombre}», pero no sé qué es. ¿Es una factura de un proveedor, mercadería para el stock, la lista de un cliente o una lista de precios? Decímelo y lo vuelvo a leer.`,
            reintentarConArchivo: true,
            conIa: entendido !== null,
          };
      }
    } catch (error) {
      if (error instanceof ForbiddenException)
        return {
          texto: `No tenés permiso para eso: ${mensajeDe(error)}`,
          conIa: true,
        };
      if (error instanceof HttpException && error.getStatus() < 500)
        return { texto: mensajeDe(error), conIa: true };
      throw error;
    }
  }

  /**
   * Una compra o un movimiento de stock escritos en el chat (SISTEMA-137, de
   * DRO-48 de la droguería). Los renglones que entendió la IA se arman como
   * una planilla y siguen el mismo camino que un archivo: la misma revisión,
   * las mismas preguntas y las mismas pantallas.
   */
  private async renglonesEscritos(
    c: Contexto,
    interpretacion: Extract<
      Interpretacion,
      { intencion: "crear_compra" | "mover_stock" }
    >,
    mensaje: string,
  ): Promise<RespuestaAsistenteGestion> {
    const limpio = (valor: string | undefined) =>
      (valor ?? "").replace(/[\t\r\n]+/g, " ").trim();
    const filas: string[][] = [
      ["Producto", "Cantidad", "Lote", "Vencimiento", "Costo"],
      ...interpretacion.renglones.map((r) => [
        limpio(r.busqueda),
        String(r.cantidad),
        limpio(r.lote),
        limpio(r.vence),
        limpio(r.costo),
      ]),
    ];
    const archivoDeTexto = {
      nombre: "lo que escribiste.txt",
      contenido: filas.map((fila) => fila.join("\t")).join("\n"),
    };
    const nombre = "lo que escribiste";
    const respuesta =
      interpretacion.intencion === "mover_stock"
        ? await this.ingresoDelArchivo(
            c,
            nombre,
            filas,
            modoDeIngresoDicho(mensaje),
            direccionDicha(mensaje),
          )
        : await this.compraDelArchivo(
            c,
            nombre,
            filas,
            "",
            interpretacion.proveedor,
          );
    return { ...respuesta, archivoDeTexto };
  }

  /** Factura de proveedor: a Compras, con el archivo en su importador. */
  private async facturaDeProveedor(
    c: Contexto,
    nombre: string,
    muestra: string,
    proveedorNombrado?: string,
  ): Promise<RespuestaAsistenteGestion> {
    exigirAlguno(c, ["PURCHASE_MANAGE"], "cargar compras");
    exigirSucursalElegida(c);
    const proveedor = await this.proveedorDelDocumento(
      c,
      muestra,
      proveedorNombrado,
    );
    return {
      texto: [
        proveedor
          ? `Es una factura de ${proveedor.name}.`
          : proveedorNombrado
            ? `Es una factura de «${proveedorNombrado}», que no encontré entre tus proveedores: elegilo o crealo en Compras.`
            : "Es una factura de proveedor; no reconocí de cuál: elegilo en Compras.",
        `Tocá «Ir a Compras»: abro Nueva compra con «${nombre}» en el importador, para que revises productos, cantidades y costos, y la guardes como siempre.`,
      ].join("\n"),
      abrirCompra: {
        supplierId: proveedor?.id ?? null,
        supplierName: proveedor?.name ?? proveedorNombrado ?? null,
      },
      conIa: true,
    };
  }

  /**
   * Cada renglón leído de un archivo, con su producto: por el código y, si no
   * está, por el nombre que vino al lado. Con varias presentaciones posibles
   * queda sin elegir (con las opciones).
   */
  private async reconocerRenglones(c: Contexto, leidos: RenglonDeStock[]) {
    const renglones: RenglonIngresoStock[] = [];
    const noEncontrados: string[] = [];
    for (const leido of leidos) {
      const texto = leido.otraBusqueda ?? leido.busqueda;
      let ids = await this.idsDeProductos(c.organizationId, leido.busqueda);
      if (!ids.length && leido.otraBusqueda)
        ids = await this.idsDeProductos(c.organizationId, leido.otraBusqueda);
      if (!ids.length) {
        noEncontrados.push(texto);
        continue;
      }
      const productos = await this.prisma.product.findMany({
        where: { id: { in: ids.slice(0, 50) } },
        select: { id: true, name: true, presentation: true },
      });
      const uno =
        productos.length === 1
          ? productos[0]!
          : (productoExacto(productos, texto) ??
            productoPorPalabras(productos, texto));
      renglones.push({
        busqueda: leido.busqueda,
        cantidad: leido.cantidad,
        productId: uno?.id ?? null,
        opciones: uno
          ? [{ id: uno.id, nombre: uno.name, detalle: uno.presentation }]
          : ordenarProductos(productos, texto)
              .slice(0, OPCIONES_DEL_RENGLON)
              .map((p) => ({
                id: p.id,
                nombre: p.name,
                detalle: p.presentation,
              })),
        lotId: null,
        lote: leido.lote,
        vence: leido.vence,
        costoMinor: leido.costoMinor,
      });
    }
    return { renglones, noEncontrados };
  }

  /**
   * Una compra escrita en TXT o CSV (pedido del usuario: «cargalo en
   * compras»). El importador de Compras lee Excel y PDF, así que los
   * productos, cantidades y costos se reconocen acá y Nueva compra se abre con
   * esos renglones para revisarla y guardarla como siempre.
   */
  private async compraDelArchivo(
    c: Contexto,
    nombre: string,
    filas: string[][],
    muestra: string,
    proveedorNombrado?: string,
  ): Promise<RespuestaAsistenteGestion> {
    exigirAlguno(c, ["PURCHASE_MANAGE"], "cargar compras");
    exigirSucursalElegida(c);
    const leidos = renglonesDeStock(filas);
    if (!leidos.length)
      return {
        texto: `No encontré productos con cantidad en «${nombre}». Escribilos uno por renglón con la cantidad adelante («37 apitena 5 mg x 60») o con columnas: Producto, Cantidad, Costo.`,
        conIa: true,
      };
    const { renglones, noEncontrados } = await this.reconocerRenglones(
      c,
      leidos,
    );
    const proveedor = await this.proveedorDelDocumento(
      c,
      muestra,
      proveedorNombrado,
    );
    const listos = renglones.filter((r) => r.productId);
    const sinElegir = renglones.filter((r) => !r.productId);
    if (!listos.length)
      return {
        texto: [
          `No pude reconocer los productos de «${nombre}».`,
          ...(sinElegir.length
            ? [
                `Con varias presentaciones: ${sinElegir.map((r) => `«${r.busqueda}»`).join(", ")}. Escribilos con la presentación o el código de barras.`,
              ]
            : []),
          ...(noEncontrados.length
            ? [`No están en el catálogo: ${noEncontrados.join(", ")}.`]
            : []),
        ].join("\n"),
        conIa: true,
      };
    return {
      texto: [
        `Compra${proveedor ? ` a ${proveedor.name}` : ""}: ${listos
          .map(
            (r) => `${r.cantidad} u. de ${r.opciones[0]?.nombre ?? r.busqueda}`,
          )
          .join(", ")}.`,
        ...(sinElegir.length
          ? [
              `Con varias presentaciones (sumalos a mano en Compras): ${sinElegir.map((r) => `«${r.busqueda}» (${r.cantidad} u.)`).join(", ")}.`,
            ]
          : []),
        ...(noEncontrados.length
          ? [`No están en el catálogo: ${noEncontrados.join(", ")}.`]
          : []),
        ...(proveedor
          ? []
          : [
              proveedorNombrado
                ? `No encontré el proveedor «${proveedorNombrado}»: elegilo en Compras.`
                : "Elegí el proveedor en Compras.",
            ]),
        // El lote no hace falta para guardar la compra: se pide al recibir.
        ...(listos.some((r) => !r.lote)
          ? [
              listos.every((r) => !r.lote)
                ? "El archivo no trae lotes: los cargás al recibir la mercadería."
                : `Sin lote en el archivo (lo cargás al recibir): ${listos
                    .filter((r) => !r.lote)
                    .map((r) => r.opciones[0]?.nombre ?? r.busqueda)
                    .join(", ")}.`,
            ]
          : [
              "Los lotes y vencimientos del archivo quedan cargados para recibirla.",
            ]),
        "Tocá «Ir a Compras»: abro Nueva compra con estos productos para que revises cantidades y costos, y la guardes como siempre.",
      ].join("\n"),
      abrirCompra: {
        supplierId: proveedor?.id ?? null,
        supplierName: proveedor?.name ?? proveedorNombrado ?? null,
        renglones: listos.map((r) => ({
          productId: r.productId!,
          nombre: r.opciones[0]?.nombre ?? r.busqueda,
          cantidad: r.cantidad,
          costoMinor: r.costoMinor,
          lote: r.lote,
          vence: r.vence,
        })),
      },
      conIa: true,
    };
  }

  /** El proveedor del documento: por su CUIT y, si no, por el nombre. */
  private async proveedorDelDocumento(
    c: Contexto,
    muestra: string,
    proveedorNombrado?: string,
  ) {
    const proveedores = await this.prisma.supplier.findMany({
      where: { organizationId: c.organizationId, active: true },
      select: { id: true, name: true, taxId: true },
    });
    const cuits = cuitsDelTexto(muestra);
    const porCuit = proveedores.filter((p) =>
      cuits.includes(p.taxId?.replace(/\D/g, "") ?? "-"),
    );
    const porNombre = proveedorNombrado
      ? coincidencias(
          proveedores.map((p) => ({ id: p.id, nombre: p.name })),
          proveedorNombrado,
        )
      : [];
    return porCuit.length === 1
      ? porCuit[0]!
      : porNombre.length === 1
        ? (proveedores.find((p) => p.id === porNombre[0]!.id) ?? null)
        : null;
  }

  /**
   * Mercadería para mover el stock, desde un archivo. Como en Inventario: un
   * ajuste a un lote que ya existe (suma o saca) o una recepción en un lote
   * nuevo (suma). DRO-47, pedido del usuario:
   * - si dijo «ajustar», es un ajuste (no se pregunta ni se pasa a recepción);
   * - si no dijo si suma o saca, se pregunta con dos botones;
   * - no se arma una vista propia: se abre Inventario con el primero
   *   cargado y, al registrarlo, pasa al siguiente. El asistente no registra.
   */
  private async ingresoDelArchivo(
    c: Contexto,
    nombre: string,
    filas: string[][],
    modoDicho: ModoIngresoStock | null,
    direccionDada: DireccionDeAjuste | null,
  ): Promise<RespuestaAsistenteGestion> {
    exigirAlguno(c, ["INVENTORY_MANAGE"], "mover el stock");
    const branchId = exigirSucursalElegida(c);
    const leidos = renglonesDeStock(filas);
    if (!leidos.length)
      return {
        texto: `No encontré productos con cantidad en «${nombre}». Escribilos uno por renglón con la cantidad adelante («37 apitena 5 mg x 60») o con columnas: Producto, Cantidad, Lote, Vencimiento, Costo.`,
        conIa: true,
      };
    const cuantos = `${leidos.length} ${leidos.length === 1 ? "producto" : "productos"}`;
    // Sacar del stock siempre es un ajuste: una recepción sólo suma.
    const modo = modoDicho ?? (direccionDada === "sacar" ? "ajuste" : null);
    if (!modo)
      return {
        texto: [
          `Leí ${cuantos} de «${nombre}».`,
          "¿Es un ajuste de stock (sumar o sacar unidades de un lote que ya tenés) o mercadería que recibiste en un lote nuevo (con número de lote, vencimiento y costo)?",
        ].join("\n"),
        preguntarIngreso: true,
        conIa: true,
      };
    const direccion: DireccionDeAjuste | null =
      modo === "recepcion" ? "sumar" : direccionDada;
    if (!direccion)
      return {
        texto: `Leí ${cuantos} de «${nombre}» para ajustar el stock. ¿Los sumo o los resto del stock?`,
        preguntarDireccion: true,
        conIa: true,
      };
    const { renglones, noEncontrados } = await this.reconocerRenglones(
      c,
      leidos,
    );
    if (!renglones.length)
      return {
        texto: `No encontré en el catálogo ninguno de los productos de «${nombre}»: ${noEncontrados.join(", ")}.`,
        conIa: true,
      };
    // Los lotes de la sucursal de cada producto posible (para el ajuste).
    const lotes = (
      await this.prisma.productLot.findMany({
        where: {
          organizationId: c.organizationId,
          branchId,
          productId: {
            in: [
              ...new Set(renglones.flatMap((r) => r.opciones.map((o) => o.id))),
            ],
          },
        },
        orderBy: [{ expiresAt: { sort: "desc", nulls: "last" } }],
        select: {
          id: true,
          productId: true,
          number: true,
          expiresAt: true,
          quantity: true,
        },
      })
    ).map((l) => ({
      id: l.id,
      productId: l.productId,
      numero: l.number,
      vence: l.expiresAt?.toISOString().slice(0, 10) ?? null,
      stock: l.quantity,
    }));
    // Ajuste: sólo a un lote que ya existe. Un producto sin lotes en la
    // sucursal no se ajusta ni se pasa solo a recepción (pedido del
    // usuario: «si digo ajustar stock, tiene que ajustar stock»).
    // Lo que un producto no lleva (lote o vencimiento) no se pregunta (SISTEMA-183).
    const reglas = new Map(
      (
        await this.prisma.product.findMany({
          where: {
            organizationId: c.organizationId,
            id: { in: renglones.flatMap((r) => r.productId ?? []) },
            OR: [{ sinLote: true }, { sinVencimiento: true }],
          },
          select: { id: true, sinLote: true, sinVencimiento: true },
        })
      ).map((p) => [p.id, p]),
    );
    const sinLotes: string[] = [];
    const cola: ColaDeInventarioAsistente["renglones"] = [];
    for (const r of renglones) {
      const nombreDelProducto =
        r.opciones.find((o) => o.id === r.productId)?.nombre ?? r.busqueda;
      const { sinLote = false, sinVencimiento = false } =
        (r.productId && reglas.get(r.productId)) || {};
      let lotId: string | null = null;
      let nuevo = false;
      let suyos: typeof lotes = [];
      if (modo === "ajuste" && r.productId) {
        // Para restar, sólo los lotes que tienen unidades.
        suyos = lotes.filter(
          (l) =>
            l.productId === r.productId &&
            (direccion === "sumar" || l.stock > 0),
        );
        if (!suyos.length) {
          // Restar sin stock no se puede; sumar sin lotes es un lote nuevo
          // (el chat pregunta el número y el vencimiento).
          if (direccion === "sacar") {
            sinLotes.push(nombreDelProducto);
            continue;
          }
          nuevo = true;
        }
        // El lote que dice el archivo. Si no dice, al sumar no se supone
        // ninguno (puede ser un lote nuevo): se pregunta en el chat (DRO-47,
        // pedido del usuario). Al restar, si hay uno solo con stock, ése.
        // Sin lote, sumar va al interno que ya tiene. Si vence, al de esa
        // fecha; sin la fecha, se pregunta como siempre.
        const internos =
          sinLote && direccion === "sumar"
            ? suyos.filter((l) => esLoteInterno(l.numero))
            : [];
        const interno = sinVencimiento
          ? internos.at(-1)
          : internos.find((l) => r.vence && l.vence === r.vence);
        if (
          sinLote &&
          direccion === "sumar" &&
          !interno &&
          (sinVencimiento || r.vence || !internos.length)
        )
          nuevo = true;
        lotId =
          interno?.id ??
          suyos.find(
            (l) => r.lote && normalizado(l.numero) === normalizado(r.lote),
          )?.id ??
          (direccion === "sacar" && suyos.length === 1 ? suyos[0]!.id : null);
      }
      cola.push({
        productId: r.productId,
        nombre: nombreDelProducto,
        cantidad: r.cantidad,
        lotId,
        lotes: suyos.map((l) => ({
          id: l.id,
          numero: l.numero,
          vence: l.vence,
          stock: l.stock,
        })),
        nuevo,
        ...(sinLote ? { sinLote } : {}),
        ...(sinVencimiento ? { sinVencimiento } : {}),
        lote: sinLote ? null : r.lote,
        vence: sinVencimiento ? null : r.vence,
        costoMinor: r.costoMinor,
      });
    }
    const avisos = [
      ...(noEncontrados.length
        ? [`No encontré: ${noEncontrados.join(", ")}.`]
        : []),
      ...(sinLotes.length
        ? [
            `Sin stock en esta sucursal, no se puede restar: ${sinLotes.join(", ")}.`,
          ]
        : []),
    ];
    if (!cola.length)
      return { texto: avisos.join("\n"), irA: "Inventario", conIa: true };
    const que =
      modo === "recepcion"
        ? "Recepción"
        : direccion === "sumar"
          ? "Ajuste de stock (sumar)"
          : "Ajuste de stock (restar)";
    return {
      texto: [
        `${que}: ${cola.map((r) => `${r.cantidad} u. de ${r.nombre}`).join(", ")}.`,
        ...avisos,
        `Tocá «Ir a Inventario»: abro «${modo === "recepcion" ? "Recibir" : "Ajustar"}» con el primero cargado; revisalo y registralo, y pasa solo al siguiente.${modo === "recepcion" ? " Acá te voy preguntando el lote y el vencimiento de cada uno." : cola.some((r) => !r.lotId) ? ` Acá te pregunto a qué lote va cada uno${direccion === "sumar" ? " (o si es un lote nuevo)" : ""}.` : ""}${cola.some((r) => !r.productId) ? " Donde había varias presentaciones, elegí el producto ahí." : ""}`,
      ].join("\n"),
      abrirInventario: {
        modo,
        direccion,
        motivo:
          modo === "recepcion"
            ? "Recepción de mercadería"
            : direccion === "sumar"
              ? "Ajuste de stock: suma"
              : "Ajuste de stock: baja",
        renglones: cola,
      },
      conIa: true,
    };
  }

  /**
   * La lista de un cliente en un archivo (SISTEMA-135): va como venta de
   * mostrador o, si la farmacia tiene Preventa, como pedido de preventa.
   */
  private async pedidoDelArchivo(
    c: Contexto,
    nombre: string,
    filas: string[][],
    clienteNombrado: string,
    uso?: "venta" | "pedido",
  ): Promise<RespuestaAsistenteGestion> {
    const renglones = renglonesDeFilas(filas);
    if (!renglones.length)
      return {
        texto: `No encontré productos en «${nombre}».`,
        conIa: true,
      };
    // Sin Preventa sólo puede ser una venta.
    const destino = c.modulos.preventa ? uso : "venta";
    if (!destino)
      return {
        texto: `Leí ${renglones.length} productos de «${nombre}». ¿Los cargo como venta (en Ventas) o como pedido de preventa?`,
        preguntarUso: true,
        conIa: true,
      };
    if (destino === "venta") {
      const hechos = await this.borradorDeVenta(c, {
        intencion: "crear_venta",
        renglones,
      });
      return {
        texto: hechos.texto,
        ...("borrador" in hechos ? { borrador: hechos.borrador } : {}),
        conIa: true,
      };
    }
    // Pedido de preventa: el cliente elegido o el que nombró.
    const cliente = c.elegidos.cliente
      ? await this.cliente(c, "")
      : clienteNombrado.trim()
        ? await this.cliente(c, clienteNombrado)
        : ({ ninguno: true } as const);
    if ("ninguno" in cliente)
      return {
        texto: `Leí ${renglones.length} productos de «${nombre}». ¿Para qué cliente es el pedido? Escribí el nombre y lo vuelvo a leer.`,
        reintentarConArchivo: true,
        conIa: true,
      };
    if (!("uno" in cliente)) {
      const repregunta = this.repreguntar(
        cliente,
        "cliente",
        "cliente",
        clienteNombrado,
      );
      return {
        texto: repregunta.texto,
        ...("elegir" in repregunta && repregunta.elegir
          ? { elegir: repregunta.elegir }
          : {}),
        conIa: true,
      };
    }
    const hechos = await this.borradorDePedido(
      { ...c, elegidos: { ...c.elegidos, cliente: cliente.uno.id } },
      { intencion: "crear_pedido", cliente: cliente.uno.nombre, renglones },
    );
    return {
      texto: hechos.texto,
      ...("borrador" in hechos ? { borrador: hechos.borrador } : {}),
      conIa: true,
    };
  }

  /**
   * Lista de precios de un proveedor (pedido del usuario: comparar y avisar).
   * Reconoce cada producto por código de barras o por nombre y lo compara con
   * el último costo y el precio de la lista general. No cambia nada.
   */
  private async listaDePrecios(
    c: Contexto,
    nombre: string,
    filas: string[][],
    proveedor?: string,
  ): Promise<RespuestaAsistenteGestion> {
    exigirAlguno(c, ["CATALOG_READ"], "ver el catálogo");
    const renglones = renglonesDeLista(filas, 300);
    if (!renglones.length)
      return {
        texto: `No encontré precios en «${nombre}». Fijate que tenga una columna de precio.`,
        conIa: true,
      };
    const reconocidos: { productId: string; renglon: RenglonDeLista }[] = [];
    const sinReconocer: string[] = [];
    for (const renglon of renglones) {
      let productId: string | null = null;
      if (renglon.codigo)
        productId =
          (
            await this.prisma.productBarcode.findFirst({
              where: { organizationId: c.organizationId, code: renglon.codigo },
              select: { productId: true },
            })
          )?.productId ?? null;
      if (!productId && renglon.nombre) {
        const ids = await this.idsDeProductos(c.organizationId, renglon.nombre);
        if (ids.length === 1) productId = ids[0]!;
        else if (ids.length) {
          const candidatos = await this.prisma.product.findMany({
            where: { id: { in: ids.slice(0, 40) } },
            select: { id: true, name: true, presentation: true },
          });
          productId =
            (
              productoExacto(candidatos, renglon.nombre) ??
              productoPorPalabras(candidatos, renglon.nombre)
            )?.id ?? null;
        }
      }
      if (productId) reconocidos.push({ productId, renglon });
      else sinReconocer.push(renglon.nombre || renglon.codigo || "");
    }
    const ids = [...new Set(reconocidos.map((r) => r.productId))];
    const verCostos = c.codigos.has("COST_READ");
    const [costos, productos, general] = await Promise.all([
      verCostos
        ? costosVigentes(this.prisma, {
            organizationId: c.organizationId,
            branchId: c.branchId,
            productIds: ids,
          })
        : Promise.resolve(new Map<string, CostoVigente>()),
      this.prisma.product.findMany({
        where: { id: { in: ids }, organizationId: c.organizationId },
        select: { id: true, name: true, presentation: true },
      }),
      this.prisma.priceList.findFirst({
        where: { organizationId: c.organizationId, active: true },
        orderBy: [{ name: "asc" }],
        select: { id: true, name: true },
      }),
    ]);
    const precios = general
      ? new Map(
          (
            await this.prisma.productPrice.findMany({
              where: { priceListId: general.id, productId: { in: ids } },
              select: { productId: true, amountMinor: true },
            })
          ).map((p) => [p.productId, p.amountMinor]),
        )
      : new Map<string, bigint>();
    const nombreDe = new Map(
      productos.map((p) => [
        p.id,
        `${p.name}${p.presentation && !p.name.includes(p.presentation) ? ` ${p.presentation}` : ""}`,
      ]),
    );
    let subieron = 0;
    let bajaron = 0;
    let iguales = 0;
    let sinCosto = 0;
    const cambios: { texto: string; peso: number }[] = [];
    for (const { productId, renglon } of reconocidos) {
      const nuevo = BigInt(renglon.precioMinor);
      const costo = costos.get(productId)?.costoMinor;
      const precio = precios.get(productId);
      if (costo === undefined) {
        sinCosto += 1;
        continue;
      }
      if (nuevo > costo) subieron += 1;
      else if (nuevo < costo) bajaron += 1;
      else iguales += 1;
      if (nuevo === costo) continue;
      const cambio = variacion(costo, nuevo);
      cambios.push({
        texto: `• ${nombreDe.get(productId) ?? renglon.nombre}: tu costo ${pesos(costo.toString())} → lista ${pesos(renglon.precioMinor)} (${cambio})${precio !== undefined ? `; tu precio ${pesos(precio.toString())}${precio <= nuevo ? " ⚠ queda por debajo del costo nuevo" : ""}` : ""}`,
        peso: Math.abs(Number(((nuevo - costo) * 1000n) / (costo || 1n))),
      });
    }
    cambios.sort((a, b) => b.peso - a.peso);
    const texto = [
      `Lista de precios${proveedor ? ` de ${proveedor}` : ""} («${nombre}»): leí ${renglones.length} precios y reconocí ${reconocidos.length} productos.`,
      verCostos
        ? `Respecto de tu último costo: subieron ${subieron}, bajaron ${bajaron}, iguales ${iguales}${sinCosto ? `, sin costo cargado ${sinCosto}` : ""}.`
        : "No tenés permiso para ver costos: no puedo comparar.",
      ...(cambios.length
        ? ["Los que más cambian:", ...cambios.slice(0, 15).map((x) => x.texto)]
        : []),
      ...(cambios.length > 15 ? [`Y ${cambios.length - 15} más.`] : []),
      ...(sinReconocer.length
        ? [
            `No reconocí ${sinReconocer.length}: ${sinReconocer.slice(0, 5).join(", ")}${sinReconocer.length > 5 ? "…" : ""}.`,
          ]
        : []),
      "No cambié nada. Si querés ajustar precios, andá a Listas de precios.",
    ].join("\n");
    return { texto, irA: "Listas de precios", conIa: true };
  }

  async conversar(
    actorId: string,
    organizationId: string,
    pedido: PedidoAlAsistenteGestion,
  ): Promise<RespuestaAsistenteGestion> {
    const codigos = await this.codigos(actorId, organizationId);
    const organizacion = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { name: true, ...SELECCION_DE_LA_FARMACIA },
    });
    if (
      !codigos.size ||
      !organizacion.iaGestionEnabled ||
      !organizacion.asistenteGestionActivo
    )
      throw new ForbiddenException(
        "El asistente no está habilitado para esta empresa.",
      );
    this.contarMensaje(actorId);
    if (pedido.branchId)
      await this.exigirSucursal(actorId, organizationId, pedido.branchId);

    const configuracion = this.configuracionIa();
    if (!configuracion)
      return {
        texto:
          "El asistente todavía no tiene un servicio de IA configurado en el servidor. Avisale a quien administra el sistema.",
        conIa: false,
      };
    // Las herramientas de esta farmacia para este usuario («tipo MCP»).
    const modulos = modulosDe(organizacion);
    const herramientas = herramientasDe(modulos, codigos);
    const hasta = Date.now() + PLAZO_DEL_CHAT_MS;
    const conPlazo = { ...configuracion, hasta };
    const charla: TurnoAsistenteGestion[] = (pedido.charla ?? []).slice(
      -TURNOS_DE_CHARLA,
    );
    // Lo que enseñó la farmacia: la IA lo reconoce como pregunta frecuente.
    const aprendidas = await this.prisma.asistenteGestionRespuesta.findMany({
      where: { organizationId, active: true },
      orderBy: [{ uses: "desc" }, { createdAt: "desc" }],
      take: 60,
      select: { id: true, question: true, answer: true },
    });
    let interpretacion: Interpretacion | null = null;
    const motivos: string[] = [];
    let ocupados = false;
    try {
      interpretacion = await interpretarConIa(
        conPlazo,
        pedido.mensaje,
        charla,
        this.llamarIa,
        (motivo) => motivos.push(motivo),
        aprendidas,
        herramientas,
      );
    } catch (error) {
      if (!(error instanceof IaLimitada)) throw error;
      ocupados = true;
    }
    if (motivos.length)
      this.log.warn(`La IA no entendió: ${motivos.join(" | ")}`);
    const sinRespuesta =
      ocupados || motivos.includes("ningún servicio contestó a tiempo");
    // Sin IA (o con una respuesta inservible), un pedido escrito se lee
    // igual: no queda trabado.
    // También las consultas más comunes (SISTEMA-146).
    if (!interpretacion) interpretacion = entenderSinIa(pedido.mensaje, charla);
    // Si la IA resumió un producto y se comió la presentación («de 10 ml»),
    // va lo que escribió el usuario.
    else if (
      interpretacion.intencion === "crear_pedido" ||
      interpretacion.intencion === "crear_venta"
    ) {
      const delMensaje =
        (interpretacion.intencion === "crear_venta"
          ? ventaPorReglas(pedido.mensaje)
          : pedidoPorReglas(pedido.mensaje)
        )?.renglones ?? [];
      interpretacion = {
        ...interpretacion,
        renglones: completarConElMensaje(interpretacion.renglones, delMensaje),
      };
    }
    // Un cambio de datos: lo que tiene forma fija se lee del mensaje y el CUIT
    // se valida (con o sin guiones es el mismo; mal escrito se avisa).
    if (
      interpretacion?.intencion === "modificar_cliente" ||
      interpretacion?.intencion === "modificar_proveedor"
    )
      interpretacion = {
        ...interpretacion,
        datos: prepararCambios(interpretacion.datos, pedido.mensaje),
      };
    // Con un alta en curso, «así está bien» (o un dato suelto que la IA no
    // clasificó) sigue esa alta.
    const enCurso = altaEnCurso(charla);
    if (enCurso && esConfirmacion(pedido.mensaje))
      interpretacion = {
        intencion: enCurso === "cliente" ? "crear_cliente" : "crear_proveedor",
        datos: {},
      };
    else if (
      enCurso &&
      (interpretacion?.intencion === "desconocida" ||
        interpretacion?.intencion === "ayuda")
    )
      interpretacion = altaPorReglas(pedido.mensaje, charla) ?? interpretacion;
    // Un alta (con IA o sin ella): lo que tiene forma fija se lee también del
    // mensaje, se suma a lo que ya se venía armando y el CUIT se valida
    // (pedido del usuario: el CUIT no se pierde y uno mal escrito se avisa).
    if (
      interpretacion?.intencion === "crear_cliente" ||
      interpretacion?.intencion === "crear_proveedor"
    )
      interpretacion = {
        ...interpretacion,
        datos: prepararAlta(
          interpretacion.intencion === "crear_cliente"
            ? "cliente"
            : "proveedor",
          interpretacion.datos,
          pedido.mensaje,
          charla,
        ),
      };
    // Un número de pedido escrito en el mensaje manda: «P-00069» es ese
    // pedido aunque la IA no lo haya leído (pidió uno, se da uno).
    const nombrado = numeroDePedidoDelMensaje(pedido.mensaje);
    if (
      nombrado &&
      (!interpretacion ||
        interpretacion.intencion === "pedidos" ||
        interpretacion.intencion === "desconocida" ||
        interpretacion.intencion === "ayuda")
    )
      interpretacion = { intencion: "pedidos", numero: nombrado };
    // «¿Qué pedidos están pendientes?» es la lista de pedidos, no Reportes
    // (SISTEMA-137), con el estado que lee el sistema.
    interpretacion = siPreguntaPorPedidos(interpretacion, pedido.mensaje);
    interpretacion = siDebenLosClientes(interpretacion, pedido.mensaje);
    // «¿Cómo creo un cliente?» se explica, no se hace (DRO-47).
    interpretacion = siPreguntaComoSeHace(interpretacion, pedido.mensaje);
    // «¿Cuál es la última compra que hice?» son las compras a proveedores,
    // no los pedidos de los clientes (DRO-47, pedido del usuario).
    if (
      hablaDeCompras(pedido.mensaje) &&
      (!interpretacion ||
        interpretacion.intencion === "pedidos" ||
        interpretacion.intencion === "desconocida" ||
        interpretacion.intencion === "ayuda")
    )
      interpretacion = { intencion: "compras" };
    // «¿Tengo deudas vencidas?» es sólo lo vencido, no todo lo que se debe
    // (DRO-47, pedido del usuario).
    if (
      interpretacion?.intencion === "deuda_proveedor" &&
      pideSoloVencidas(pedido.mensaje)
    )
      interpretacion = { ...interpretacion, soloVencidas: true };
    // Rankings y totales de compras («¿a quién le compramos más?») van a
    // Reportes → Compras; la lista de compras es para una compra puntual
    // (SISTEMA-137).
    if (
      interpretacion?.intencion === "compras" &&
      !interpretacion.proveedor &&
      codigos.has("REPORT_READ") &&
      pideUnRanking(pedido.mensaje)
    )
      interpretacion = {
        intencion: "reporte",
        temas: ["compras"],
        periodo: periodoPorReglas(pedido.mensaje) ?? "ultimos_30",
      };
    // «¿Cuánto debe Juan Pérez?» es una consulta, no un cobro: la IA a veces
    // lo toma como cobrar (SISTEMA-137). Sin importe y preguntando por la
    // cuenta, va el saldo.
    if (
      interpretacion?.intencion === "cobrar_cliente" &&
      !interpretacion.importe &&
      !/\b(cobr|registr|anot|carg)/i.test(pedido.mensaje) &&
      esSeguimientoDeCuenta(pedido.mensaje)
    )
      interpretacion = {
        intencion: "saldo_cliente",
        cliente: interpretacion.cliente,
      };
    // «La deuda de Clínica Norte» la IA a veces la toma como deuda o pago a
    // un proveedor. Si el nombre es de un cliente y no de un proveedor, y no
    // dice pagar, va el saldo del cliente (SISTEMA-137).
    if (
      (interpretacion?.intencion === "deuda_proveedor" ||
        (interpretacion?.intencion === "pagar_proveedor" &&
          !interpretacion.importe)) &&
      interpretacion.proveedor &&
      !/\b(pag|abon|transfer)/i.test(pedido.mensaje)
    ) {
      const nombre = interpretacion.proveedor;
      const [cliente, proveedor] = await Promise.all([
        this.prisma.customer.findFirst({
          where: {
            organizationId,
            active: true,
            name: { contains: nombre, mode: "insensitive" },
          },
          select: { name: true },
        }),
        this.prisma.supplier.findFirst({
          where: {
            organizationId,
            active: true,
            name: { contains: nombre, mode: "insensitive" },
          },
          select: { id: true },
        }),
      ]);
      if (cliente && !proveedor)
        interpretacion = { intencion: "saldo_cliente", cliente: cliente.name };
    }
    // «¿María Gómez tiene algo vencido?» la IA a veces lo toma como los lotes
    // de un producto llamado «María Gómez» (prueba con la IA real,
    // SISTEMA-146). Si el nombre es de un cliente, va su cuenta.
    if (
      interpretacion?.intencion === "vencimientos" &&
      interpretacion.producto &&
      interpretacion.producto.trim().length >= 4 &&
      codigos.has("ACCOUNT_READ")
    ) {
      const cliente = await this.prisma.customer.findFirst({
        where: {
          organizationId,
          active: true,
          name: {
            contains: interpretacion.producto.trim(),
            mode: "insensitive",
          },
        },
        select: { name: true },
      });
      if (cliente)
        interpretacion = { intencion: "saldo_cliente", cliente: cliente.name };
    }
    // «¿Está vencida?» después de hablar de un cliente: su cuenta, aunque no
    // lo nombre y aunque la IA no ande (SISTEMA-137).
    if (
      (!interpretacion ||
        interpretacion.intencion === "desconocida" ||
        interpretacion.intencion === "ayuda") &&
      codigos.has("ACCOUNT_READ") &&
      esSeguimientoDeCuenta(pedido.mensaje) &&
      charla.length
    ) {
      const clientes = await this.prisma.customer.findMany({
        where: { organizationId, active: true },
        select: { name: true },
        take: 10_000,
      });
      const cliente = clienteDeLaCharla(
        charla,
        clientes.map((cl) => cl.name),
      );
      if (cliente) interpretacion = { intencion: "saldo_cliente", cliente };
    }
    // Una pregunta del negocio que la IA no supo dónde poner («¿qué cliente
    // me debe más?») va a Reportes, si el usuario los puede ver (SISTEMA-137).
    if (
      (!interpretacion || interpretacion.intencion === "desconocida") &&
      codigos.has("REPORT_READ") &&
      esPreguntaDeReporte(pedido.mensaje)
    )
      interpretacion = {
        intencion: "reporte",
        temas: [],
        periodo: periodoPorReglas(pedido.mensaje) ?? "ultimos_30",
      };
    // «¿Y en los últimos 60 días?» después de una pregunta de Reportes: la
    // misma pregunta con otro período.
    const dias = diasPorReglas(pedido.mensaje);
    const otroPeriodo = dias ?? periodoPorReglas(pedido.mensaje);
    const temasDeAntes = temasDeLaCharla(charla);
    if (
      (!interpretacion ||
        interpretacion.intencion === "desconocida" ||
        interpretacion.intencion === "ayuda") &&
      codigos.has("REPORT_READ") &&
      otroPeriodo !== null &&
      temasDeAntes.length
    )
      interpretacion = {
        intencion: "reporte",
        temas: [],
        periodo: periodoPorReglas(pedido.mensaje) ?? "ultimos_30",
      };
    // Los días dichos («últimos 60 días») los lee el sistema: mandan.
    if (
      dias !== null &&
      (interpretacion?.intencion === "reporte" ||
        interpretacion?.intencion === "ventas")
    )
      interpretacion = { ...interpretacion, dias };
    // Las pestañas que reconoce el sistema por las palabras van primero (son
    // más precisas que las que elige la IA) y se suman a las de la IA; sin
    // ninguna, las de la charla y si no, el resumen.
    if (interpretacion?.intencion === "reporte") {
      const propios = temasPorReglas(pedido.mensaje);
      // «¿Y en los últimos 90 días?»: un seguimiento sin tema propio sigue
      // con las pestañas de la pregunta anterior, aunque la IA elija el
      // resumen (prueba con la IA real, SISTEMA-137).
      const seguimiento =
        !propios.length &&
        temasDeAntes.length > 0 &&
        /^\s*¿?\s*y\b/i.test(pedido.mensaje);
      const temas = [
        ...new Set([
          ...propios,
          ...(seguimiento ? temasDeAntes : interpretacion.temas),
        ]),
      ].slice(0, TEMAS_POR_PREGUNTA);
      interpretacion = {
        ...interpretacion,
        temas: temas.length
          ? temas
          : temasDeAntes.length
            ? temasDeAntes
            : ["resumen"],
      };
    }
    if (!interpretacion) {
      if (!sinRespuesta)
        await this.anotarSinRespuesta(organizationId, actorId, pedido.mensaje);
      return {
        texto: sinRespuesta
          ? "Los servicios de IA no respondieron a tiempo. Probá de nuevo en unos segundos."
          : NO_TE_ENTENDI,
        conIa: false,
      };
    }
    // Una pregunta de verdad que la IA llamó «ayuda» o no entendió: la guía
    // del sistema, si habla del tema (SISTEMA-146).
    const aclarada = siNoQuedoClaro(interpretacion, pedido.mensaje, modulos);
    if (aclarada === "de_nada") return { texto: DE_NADA, conIa: true };
    interpretacion =
      aclarada.intencion === "crear_cliente" ||
      aclarada.intencion === "crear_proveedor"
        ? {
            ...aclarada,
            datos: prepararAlta(
              aclarada.intencion === "crear_cliente" ? "cliente" : "proveedor",
              aclarada.datos,
              pedido.mensaje,
              charla,
            ),
          }
        : aclarada;
    // Una pregunta que enseñó la farmacia: su respuesta, tal cual.
    if (interpretacion.intencion === "aprendida") {
      const id = interpretacion.respuestaId;
      const respuesta = aprendidas.find((r) => r.id === id);
      if (respuesta) {
        await this.prisma.asistenteGestionRespuesta.update({
          where: { id: respuesta.id },
          data: { uses: { increment: 1 } },
        });
        return { texto: respuesta.answer, conIa: true };
      }
      interpretacion = { intencion: "desconocida" };
    }
    // Sólo la gestión de esta farmacia (pedido del usuario).
    if (interpretacion.intencion === "fuera_de_tema")
      return {
        texto:
          "Sólo te puedo ayudar con el sistema de gestión de la empresa: ventas, caja, clientes, cuentas corrientes, proveedores, compras, pagos, precios, ofertas, stock y reportes.",
        conIa: true,
      };
    // Una herramienta que esta farmacia o este usuario no tiene (un módulo
    // apagado o sin permiso): se dice por qué, sin inventar otro camino.
    if (ES_HERRAMIENTA.has(interpretacion.intencion)) {
      const no = herramientas.noDisponibles.find(
        (n) => n.nombre === (interpretacion!.intencion as NombreDeHerramienta),
      );
      if (no) return { texto: textoNoDisponible(no), conIa: true };
    }
    // Lo que no supo contestar queda para que la farmacia se lo enseñe.
    if (interpretacion.intencion === "desconocida")
      await this.anotarSinRespuesta(organizationId, actorId, pedido.mensaje);

    const contexto: Contexto = {
      actorId,
      organizationId,
      branchId: pedido.branchId ?? null,
      codigos,
      elegidos: pedido.elegidos ?? {},
      modulos,
    };
    // Compra o stock escritos: van por el mismo camino que un archivo con
    // esos renglones (SISTEMA-137).
    if (
      interpretacion.intencion === "crear_compra" ||
      interpretacion.intencion === "mover_stock"
    )
      try {
        return await this.renglonesEscritos(
          contexto,
          interpretacion,
          pedido.mensaje,
        );
      } catch (error) {
        if (error instanceof ForbiddenException)
          return {
            texto: `No tenés permiso para eso: ${mensajeDe(error)}`,
            conIa: true,
          };
        if (error instanceof HttpException && error.getStatus() < 500)
          return { texto: mensajeDe(error), conIa: true };
        throw error;
      }
    // Un saludo se contesta corto; la lista entera, sólo si la pide.
    if (interpretacion.intencion === "ayuda" && !pideLaAyuda(pedido.mensaje))
      return { texto: SALUDO, conIa: true };
    let hechos: Hechos;
    try {
      hechos = await this.hechos(contexto, interpretacion);
    } catch (error) {
      // Los servicios son la autoridad: lo que rechazan se lo decimos.
      if (error instanceof ForbiddenException)
        return {
          texto: `No tenés permiso para eso: ${mensajeDe(error)}`,
          conIa: true,
        };
      if (error instanceof HttpException && error.getStatus() < 500)
        return { texto: mensajeDe(error), conIa: true };
      throw error;
    }
    if ("borrador" in hechos)
      return { texto: hechos.texto, borrador: hechos.borrador, conIa: true };
    // Consultas: la IA redacta con los datos; si inventa, va el del sistema.
    let texto = hechos.texto;
    if (hechos.datos && !hechos.sinRedactar && Date.now() < hasta) {
      const usuario = await this.nombreDelUsuario(actorId, organizationId);
      const redactado = await redactarConIa(
        conPlazo,
        {
          drogueria: organizacion.name,
          rubro: organizacion.rubro,
          usuario,
          intencion: interpretacion.intencion,
          datos: hechos.datos,
          historial: charla,
          mensaje: pedido.mensaje,
        },
        this.llamarIa,
        (motivo) => this.log.warn(`Redacción descartada: ${motivo}`),
      ).catch((error: unknown) => {
        if (error instanceof IaLimitada) return null;
        throw error;
      });
      if (redactado) texto = redactado;
    }
    return {
      texto,
      ...(hechos.elegir?.length ? { elegir: hechos.elegir } : {}),
      ...(hechos.pedidos?.length ? { pedidos: hechos.pedidos } : {}),
      ...(hechos.irA ? { irA: hechos.irA } : {}),
      conIa: true,
    };
  }

  private async hechos(
    c: Contexto,
    interpretacion: Interpretacion,
  ): Promise<Hechos> {
    switch (interpretacion.intencion) {
      case "saldo_cliente":
        return this.saldoDelCliente(c, interpretacion.cliente);
      case "pedidos":
        return this.pedidosDe(
          c,
          interpretacion.cliente,
          interpretacion.numero,
          interpretacion.estados,
        );
      case "producto":
        return this.producto(c, interpretacion.producto);
      case "ofertas":
        return this.ofertasVigentes(c, interpretacion.busqueda);
      case "compras":
        return this.comprasRecientes(c, interpretacion.proveedor);
      case "deuda_proveedor":
        return this.deudaConProveedores(
          c,
          interpretacion.proveedor,
          interpretacion.soloVencidas,
        );
      case "ventas":
        return this.ventas(
          c,
          rangoDeReporte(interpretacion.periodo, new Date(), interpretacion),
        );
      case "reporte":
        return this.reporte(c, interpretacion.temas, interpretacion);
      case "ultimas_ventas":
        return this.ultimasVentas(c, interpretacion);
      case "puntos_cliente":
        return this.puntosDelCliente(c, interpretacion.cliente);
      case "vencimientos":
        return this.vencimientos(c, interpretacion.producto);
      case "caja":
        return this.estadoDeLaCaja(c);
      case "crear_venta":
        return this.borradorDeVenta(c, interpretacion);
      case "crear_pedido":
        return this.borradorDePedido(c, interpretacion);
      case "cobrar_cliente":
        return this.borradorDeCobro(c, interpretacion);
      case "pagar_proveedor":
        return this.borradorDePago(c, interpretacion);
      case "cambiar_precio":
        return this.borradorDePrecio(c, interpretacion);
      case "cambiar_oferta":
        return this.borradorDeOferta(c, interpretacion);
      case "crear_oferta":
        return this.borradorDeOfertaNueva(c, interpretacion);
      case "crear_cliente":
        return this.borradorDeAlta(c, "cliente", interpretacion.datos);
      case "crear_proveedor":
        return this.borradorDeAlta(c, "proveedor", interpretacion.datos);
      case "modificar_cliente":
      case "modificar_proveedor":
        return this.borradorDeCambios(c, interpretacion);
      case "como_hago":
        return this.comoHago(c, interpretacion.tema);
      case "ayuda":
        return { texto: TEXTO_DE_AYUDA };
      // Se contestan antes (en conversar).
      case "crear_compra":
      case "mover_stock":
      case "aprendida":
      case "fuera_de_tema":
      case "desconocida":
        return { texto: NO_TE_ENTENDI };
    }
  }

  // ── Consultas ───────────────────────────────────────────────────────────

  private async saldoDelCliente(
    c: Contexto,
    busqueda: string,
  ): Promise<Hechos> {
    exigirAlguno(c, ["ACCOUNT_READ"], "ver cuentas corrientes");
    const cliente = await this.cliente(c, busqueda);
    if (!("uno" in cliente))
      return this.repreguntar(cliente, "cliente", "cliente", busqueda);
    const { id, nombre } = cliente.uno;
    // Lo mismo que Cuentas corrientes: el saldo de la lista y, de cada
    // compra a cuenta de la sucursal, lo que queda por pagar y cuándo vence
    // (la pestaña Vencimientos).
    const [cuentas, vencimientos] = await Promise.all([
      this.cuentas.list(c.actorId, c.organizationId),
      c.branchId
        ? this.cuentas.dueDates(c.actorId, c.organizationId, c.branchId)
        : Promise.resolve(null),
    ]);
    const ventas = (vencimientos?.rows ?? []).filter(
      (v) => v.customerId === id,
    );
    const cuenta = cuentas.find((x) => x.id === id);
    if (!cuenta?.creditEnabled && BigInt(cuenta?.balanceMinor ?? "0") === 0n)
      return {
        texto: `${nombre} no tiene cuenta corriente habilitada ni saldo.`,
        irA: "Cuentas corrientes",
      };
    const renglones = ventas
      .slice(0, 10)
      .map(
        (v) =>
          `• Compra${v.saleDate ? ` del ${fechaCorta(v.saleDate)}` : ""}: ${v.pendingMinor ? `${pesos(v.pendingMinor)} por pagar` : `para revisar (${v.reviewReason ?? "en Cuentas corrientes"})`}${v.dueDate ? `, vence ${fechaCorta(v.dueDate)}` : ""}`,
      );
    // Lo vencido, de todas las sucursales (la cuenta es una sola), va en la
    // primera línea (SISTEMA-137): «¿está vencida?» es lo siguiente que se
    // pregunta.
    const vencida = await this.cuentas.deudaVencidaDe(
      this.prisma,
      c.organizationId,
      id,
    );
    const hoy = accountToday(new Date());
    const masViejo = ventas
      .flatMap((v) =>
        v.dueDate && v.dueDate < hoy && v.pendingMinor ? [v.dueDate] : [],
      )
      .sort()[0];
    const saldo = cuenta?.balanceMinor ?? "0";
    const texto = [
      // En la misma oración: si se resume, lo vencido no queda afuera.
      `${nombre}: saldo ${pesos(saldo)}; ${
        vencida.ventas
          ? `de eso, ${pesos(vencida.vencidoMinor.toString())} está vencido (${vencida.ventas === 1 ? "1 compra" : `${vencida.ventas} compras`}${masViejo ? `, la más atrasada de esta sucursal venció el ${fechaCorta(masViejo)}` : ""})`
          : BigInt(saldo) > 0n
            ? "no tiene nada vencido: todo está dentro del plazo"
            : "no tiene nada vencido"
      }.`,
      ...(cuenta?.allowCreditWithOverdueDebt === false && vencida.ventas
        ? [
            "No puede seguir comprando a cuenta hasta pagar lo vencido (no tiene «Permitir seguir comprando con deuda vencida»).",
          ]
        : []),
      ...(cuenta?.creditLimitMinor
        ? [`Límite de crédito: ${pesos(cuenta.creditLimitMinor)}.`]
        : []),
      !vencimientos
        ? "Elegí una sucursal para ver qué compras tiene por pagar."
        : ventas.length
          ? `Compras con saldo en esta sucursal (${ventas.length}):\n${renglones.join("\n")}${ventas.length > 10 ? `\nHay ${ventas.length - 10} más.` : ""}`
          : "No tiene compras pendientes de pago en esta sucursal.",
    ].join("\n");
    // Plata de una cuenta: va el texto exacto del sistema, sin redactar (en
    // la droguería, al resumirlo, la IA dejaba afuera lo vencido).
    return { texto, irA: "Cuentas corrientes" };
  }

  /**
   * Ventas puntuales, como el Historial de ventas (SISTEMA-135, pedido del
   * usuario: «¿cuál fue la última venta?» no es el total de hoy): la última,
   * las últimas, una por código interno o número de factura, o las de un
   * cliente. De la sucursal elegida, de la más nueva a la más vieja.
   */
  private async ultimasVentas(
    c: Contexto,
    pedido: Extract<Interpretacion, { intencion: "ultimas_ventas" }>,
  ): Promise<Hechos> {
    exigirAlguno(c, ["SALE_READ"], "ver las ventas");
    const branchId = exigirSucursalElegida(c);
    let customerId: string | undefined;
    if (pedido.cliente) {
      const cliente = await this.cliente(c, pedido.cliente);
      if (!("uno" in cliente))
        return this.repreguntar(cliente, "cliente", "cliente", pedido.cliente);
      customerId = cliente.uno.id;
    }
    // Por número: «00001-00000057» es una factura; si no, el código interno.
    let ids: string[] | undefined;
    let rango: { gte: string; lte: string } | undefined;
    const factura = pedido.numero
      ? /(\d{1,5})\s*-\s*(\d{1,8})/.exec(pedido.numero)
      : null;
    if (factura) {
      // Los dos ambientes: también encuentra una venta con factura de prueba.
      const encontradas = await this.prisma.fiscalDocument.findMany({
        where: {
          organizationId: c.organizationId,
          kind: COMPROBANTE_DE_LA_VENTA,
          point: Number(factura[1]),
          number: Number(factura[2]),
        },
        select: { sourceSaleId: true },
      });
      ids = encontradas.map((f) => f.sourceSaleId);
    } else if (pedido.numero) {
      rango = rangoDeCodigo(pedido.numero);
      if (!rango)
        return {
          texto: `«${pedido.numero}» no es un código de venta ni un número de factura.`,
        };
    }
    // El período sólo si lo nombró («la última venta» es la última de
    // todas; «la última venta de hoy», la de hoy). Días de Argentina (UTC-3).
    const rangoFechas = pedido.periodo
      ? rangoDelPeriodo(pedido.periodo, new Date())
      : null;
    const desde = rangoFechas
      ? new Date(`${rangoFechas.desde}T03:00:00.000Z`)
      : null;
    const hasta = rangoFechas
      ? new Date(`${rangoFechas.hasta}T03:00:00.000Z`)
      : null;
    if (hasta) hasta.setUTCDate(hasta.getUTCDate() + 1);
    const ventas = await this.prisma.sale.findMany({
      where: {
        organizationId: c.organizationId,
        branchId,
        status: pedido.anuladas
          ? "CANCELLED"
          : { in: ["COMPLETED", "CANCELLED"] },
        ...(customerId ? { customerId } : {}),
        ...(ids ? { id: { in: ids } } : {}),
        ...(rango ? { id: rango } : {}),
        // La fecha de la venta es cuando se completó (como el Historial).
        ...(desde && hasta ? { completedAt: { gte: desde, lt: hasta } } : {}),
        ...(pedido.medio
          ? { payments: { some: { method: pedido.medio } } }
          : {}),
        ...(pedido.comprobante ? { documentType: pedido.comprobante } : {}),
      },
      orderBy:
        pedido.orden === "mayor"
          ? [{ totalMinor: "desc" }, { completedAt: "desc" }]
          : pedido.orden === "menor"
            ? [{ totalMinor: "asc" }, { completedAt: "desc" }]
            : [
                { completedAt: { sort: "desc", nulls: "last" } },
                { createdAt: "desc" },
              ],
      take: pedido.numero ? 1 : pedido.cantidad,
      select: {
        id: true,
        status: true,
        documentType: true,
        totalMinor: true,
        createdAt: true,
        completedAt: true,
        catalogOrderId: true,
        customerId: true,
        payments: { select: { method: true, amountMinor: true } },
      },
    });
    // Lo que se pidió, en palabras: «de hoy», «con tarjeta», «a Juan Pérez».
    const filtros = [
      pedido.periodo ? `de ${NOMBRE_DEL_PERIODO[pedido.periodo]}` : "",
      pedido.medio ? `con ${MEDIO[pedido.medio]}` : "",
      pedido.comprobante === "INVOICE"
        ? "con factura"
        : pedido.comprobante === "INTERNAL"
          ? "con comprobante interno"
          : "",
      pedido.cliente ? `a ${pedido.cliente}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (!ventas.length)
      return {
        texto: pedido.numero
          ? `No encontré la venta «${pedido.numero}» en esta sucursal.`
          : `No hubo ventas${pedido.anuladas ? " anuladas" : ""}${filtros ? ` ${filtros}` : ""} en esta sucursal.`,
        irA: "Ventas",
      };
    const saleIds = ventas.map((v) => v.id);
    const [facturas, pedidos, clientes] = await Promise.all([
      // Los dos ambientes, como el Historial.
      this.prisma.fiscalDocument.findMany({
        where: {
          organizationId: c.organizationId,
          kind: COMPROBANTE_DE_LA_VENTA,
          status: "AUTHORIZED",
          sourceSaleId: { in: saleIds },
          number: { not: null },
        },
        select: {
          sourceSaleId: true,
          status: true,
          voucherType: true,
          point: true,
          number: true,
        },
      }),
      this.prisma.catalogOrder.findMany({
        where: {
          organizationId: c.organizationId,
          id: {
            in: ventas.flatMap((v) =>
              v.catalogOrderId ? [v.catalogOrderId] : [],
            ),
          },
        },
        select: { id: true, number: true },
      }),
      this.prisma.customer.findMany({
        where: {
          organizationId: c.organizationId,
          id: {
            in: ventas.flatMap((v) => (v.customerId ? [v.customerId] : [])),
          },
        },
        select: { id: true, name: true },
      }),
    ]);
    const nombreDe = new Map(clientes.map((x) => [x.id, x.name]));
    const facturaDe = new Map(facturas.map((f) => [f.sourceSaleId, f]));
    const pedidoDe = new Map(pedidos.map((p) => [p.id, p.number]));
    const renglones = ventas.map((v) => {
      const f = facturaDe.get(v.id);
      const comprobante =
        (f && numeroDelComprobante(f)) ||
        `Compr. interno ${v.id.slice(0, 8).toUpperCase()}`;
      const fecha = fechaYHora(v.completedAt ?? v.createdAt);
      const origen = v.catalogOrderId
        ? `Tienda online (pedido #${pedidoDe.get(v.catalogOrderId) ?? "?"})`
        : "Mostrador";
      const pagos = v.payments
        .map(
          (p) =>
            `${MEDIO[p.method] ?? p.method} ${pesos(p.amountMinor.toString())}`,
        )
        .join(" + ");
      return `• ${comprobante} · ${fecha} · ${(v.customerId && nombreDe.get(v.customerId)) || "Público general"} · ${origen} · ${pesos(v.totalMinor.toString())}${pagos ? ` (${pagos})` : ""}${v.status === "CANCELLED" ? " · ANULADA" : ""}`;
    });
    const una = ventas.length === 1;
    const cual =
      pedido.orden === "mayor"
        ? una
          ? "La venta más grande"
          : `Las ${ventas.length} ventas más grandes`
        : pedido.orden === "menor"
          ? una
            ? "La venta más chica"
            : `Las ${ventas.length} ventas más chicas`
          : una
            ? "La última venta"
            : `Las últimas ${ventas.length} ventas`;
    const anulada = pedido.anuladas ? (una ? " anulada" : " anuladas") : "";
    const titulo = pedido.numero
      ? "La venta:"
      : `${cual}${anulada}${filtros ? ` ${filtros}` : ""} de esta sucursal:`;
    return {
      texto: [titulo, ...renglones].join("\n"),
      sinRedactar: true,
      irA: "Ventas",
    };
  }

  private async puntosDelCliente(
    c: Contexto,
    busqueda: string,
  ): Promise<Hechos> {
    const cliente = await this.cliente(c, busqueda);
    if (!("uno" in cliente))
      return this.repreguntar(cliente, "cliente", "cliente", busqueda);
    const puntos = await this.puntos.cliente(
      c.actorId,
      c.organizationId,
      cliente.uno.id,
    );
    const texto = [
      `${cliente.uno.nombre}: ${puntos.disponible} puntos disponibles${puntos.reservado ? ` (${puntos.reservado} apartados en pedidos de la tienda)` : ""}.`,
      ...(puntos.porVencer
        ? [
            `${puntos.porVencer.puntos} vencen el ${fechaCorta(puntos.porVencer.fecha)}.`,
          ]
        : []),
    ].join("\n");
    return { texto, datos: texto, irA: "Clientes" };
  }

  /**
   * Los pedidos de los clientes: los del catálogo online y los de preventa,
   * según los módulos que tenga la farmacia y los permisos del usuario.
   */
  private async pedidosDe(
    c: Contexto,
    busqueda?: string,
    numero?: number,
    /** Sólo esos estados (SISTEMA-137): «¿qué pedidos están pendientes?». */
    estados?: string[],
  ): Promise<Hechos> {
    const delCatalogo = c.modulos.catalogo && c.codigos.has("SALE_READ");
    const dePreventa = c.modulos.preventa && accedePreventa(c);
    if (!delCatalogo && !dePreventa)
      return {
        texto:
          !c.modulos.catalogo && !c.modulos.preventa
            ? "Esta empresa no tiene Tienda online ni Preventa: no hay pedidos de clientes. Las ventas de mostrador están en Ventas."
            : "No tenés permiso para ver los pedidos.",
      };
    let clienteId: string | undefined;
    let nombre: string | undefined;
    if (busqueda && !numero) {
      const cliente = await this.cliente(c, busqueda);
      if (!("uno" in cliente))
        return this.repreguntar(cliente, "cliente", "cliente", busqueda);
      clienteId = cliente.uno.id;
      nombre = cliente.uno.nombre;
    }
    type Renglon = {
      id: string;
      origen: "catalogo" | "preventa";
      numero: number;
      cliente: string;
      estado: string;
      totalMinor: string;
      creado: string;
    };
    const lista: Renglon[] = [];
    // Por estado: cada lista con los suyos (los del catálogo y los de
    // preventa tienen estados distintos) y la cuenta de cada estado.
    const filtrado = Boolean(estados?.length) && !numero;
    const delCatalogoEn = (
      filtrado ? estados!.filter((e) => ESTADOS_DEL_CATALOGO.has(e)) : []
    ) as CatalogOrderStatus[];
    const dePreventaEn = (
      filtrado ? estados!.filter((e) => ESTADOS_DE_PREVENTA.has(e)) : []
    ) as EstadoPreventa[];
    const cuantos: Record<string, number> = {};
    if (delCatalogo && (!filtrado || delCatalogoEn.length)) {
      const donde: Prisma.CatalogOrderWhereInput = {
        organizationId: c.organizationId,
        // Con pago online, sólo los pagados, como en Pedidos (SISTEMA-179).
        ...VISIBLE_PARA_EL_LOCAL,
        ...(numero ? { number: numero } : {}),
        ...(clienteId ? { portalUser: { customerId: clienteId } } : {}),
        ...(filtrado ? { status: { in: delCatalogoEn } } : {}),
      };
      if (filtrado)
        for (const grupo of await this.prisma.catalogOrder.groupBy({
          by: ["status"],
          where: donde,
          _count: true,
        }))
          cuantos[grupo.status] = (cuantos[grupo.status] ?? 0) + grupo._count;
      const pedidos = await this.prisma.catalogOrder.findMany({
        where: donde,
        orderBy: { createdAt: "desc" },
        take: 8,
        select: {
          id: true,
          number: true,
          status: true,
          totalMinor: true,
          createdAt: true,
          portalUser: { select: { customer: { select: { name: true } } } },
        },
      });
      lista.push(
        ...pedidos.map((p) => ({
          id: p.id,
          origen: "catalogo" as const,
          numero: p.number,
          cliente: p.portalUser.customer.name,
          estado: p.status,
          totalMinor: p.totalMinor.toString(),
          creado: p.createdAt.toISOString(),
        })),
      );
    }
    if (dePreventa && (!filtrado || dePreventaEn.length)) {
      const { items } = await this.pedidos.listar(c.actorId, c.organizationId, {
        ...(clienteId ? { clienteId } : {}),
        ...(filtrado ? { estados: dePreventaEn } : {}),
      });
      if (filtrado)
        for (const p of items) cuantos[p.status] = (cuantos[p.status] ?? 0) + 1;
      lista.push(
        ...items
          .filter((p) => !numero || p.number === numero)
          .slice(0, 8)
          .map((p) => ({
            id: p.id,
            origen: "preventa" as const,
            numero: p.number,
            cliente: p.customerName,
            estado: p.status,
            totalMinor: p.totalMinor,
            creado: p.createdAt,
          })),
      );
    }
    lista.sort((a, b) => b.creado.localeCompare(a.creado));
    const items = lista.slice(0, 8);
    const nombreDe = (estado: string) =>
      (ESTADOS_DEL_PEDIDO[estado] ?? estado).toLowerCase();
    const queEstados = filtrado ? estados!.map(nombreDe).join(", ") : "";
    if (!items.length)
      return {
        texto: numero
          ? `No encontré el pedido ${numero}.`
          : filtrado
            ? `No hay pedidos ${nombre ? `de ${nombre} ` : ""}${estados!.length > 2 ? "sin entregar" : `en estado ${queEstados}`}.`
            : nombre
              ? `${nombre} no tiene pedidos.`
              : "No hay pedidos.",
        irA: "Pedidos",
      };
    // Un pedido puntual de preventa: todo su detalle.
    const elNumerado =
      numero && items.length === 1 && items[0]!.origen === "preventa"
        ? items[0]
        : undefined;
    if (elNumerado) return this.detalleDelPedido(c, elNumerado.id);
    const renglones = items.map(
      (p) =>
        `• ${numeroDelPedido(p.origen, p.numero)} (${p.origen === "catalogo" ? "tienda" : "preventa"}), ${p.cliente}: ${ESTADOS_DEL_PEDIDO[p.estado] ?? p.estado}, ${pesos(p.totalMinor)} (${fechaCorta(p.creado)})`,
    );
    const total = Object.values(cuantos).reduce((suma, n) => suma + n, 0);
    const conCuenta = Object.entries(cuantos).filter(([, n]) => n > 0);
    const texto = [
      filtrado
        ? `Pedidos ${nombre ? `de ${nombre} ` : ""}${estados!.length > 2 ? "sin entregar" : `en estado ${queEstados}`}: ${total}${conCuenta.length > 1 ? ` (${conCuenta.map(([e, n]) => `${nombreDe(e)}: ${n}`).join(", ")})` : ""}.${total > items.length ? ` Los ${items.length} más nuevos:` : ""}`
        : nombre
          ? `Últimos pedidos de ${nombre}:`
          : "Últimos pedidos:",
      ...renglones,
    ].join("\n");
    // La lista va tal cual: el texto tiene que coincidir con los botones.
    const dePreventaConBoton = items.filter((p) => p.origen === "preventa");
    return {
      texto: dePreventaConBoton.length
        ? `${texto}\nLos de preventa se abren con su botón.`
        : texto,
      sinRedactar: true,
      irA: "Pedidos",
      pedidos: dePreventaConBoton.map((p) => ({
        id: p.id,
        numero: numeroDelPedido("preventa", p.numero),
      })),
    };
  }

  /** Todo lo de un pedido de preventa: estado, entrega, cobro y productos. */
  private async detalleDelPedido(c: Contexto, id: string): Promise<Hechos> {
    const p = await this.pedidos.detalle(c.actorId, c.organizationId, id);
    const cobros = p.payments.map(
      (pago) =>
        `${MEDIO[pago.method] ?? pago.method} ${pesos(pago.amountMinor)} (${fechaCorta(pago.createdAt)})`,
    );
    const numero = numeroDelPedido("preventa", p.number);
    const texto = [
      `${numero} · ${p.customerName} · ${ESTADOS_DEL_PEDIDO[p.status] ?? p.status} (${fechaCorta(p.createdAt)})`,
      `• Tomó el pedido: ${p.sellerName ?? "sin dato"}${p.delivererName ? `; reparte ${p.delivererName}` : ""}`,
      ...(p.deliveryAddress ? [`• Entrega en: ${p.deliveryAddress}`] : []),
      `• Cobro: ${COBRO[p.paymentStatus] ?? p.paymentStatus}, ${pesos(p.paidMinor)} de ${pesos(p.totalMinor)}${cobros.length ? ` · ${cobros.join(" · ")}` : ""}`,
      ...(p.cancelReason ? [`• Cancelado: ${p.cancelReason}`] : []),
      ...(p.notes ? [`• Nota: ${p.notes}`] : []),
      `Productos (${p.items.length}):`,
      ...p.items.map(
        (i) =>
          `• ${i.quantity} × ${i.productName}: ${pesos(i.totalMinor)}${BigInt(i.discountMinor) > 0n ? ` (oferta -${pesos(i.discountMinor)})` : ""}`,
      ),
      ...p.offers
        .slice(0, 3)
        .map((o) => `• Oferta ${o.label}: -${pesos(o.discountMinor)}`),
      `Total: ${pesos(p.totalMinor)}`,
    ].join("\n");
    return {
      texto,
      sinRedactar: true,
      pedidos: [{ id: p.id, numero }],
    };
  }

  /**
   * Precio, stock y ofertas de un producto, como en Productos. En farmacia el
   * precio de venta es el Precio general: el PVP del padrón en los vinculados
   * (se actualiza a las 9 y a las 17) o el que se cargó a mano en los demás.
   */
  private async producto(c: Contexto, busqueda: string): Promise<Hechos> {
    exigirAlguno(c, ["CATALOG_READ"], "ver el catálogo");
    const { ids, usada } = await this.buscarProductos(
      c.organizationId,
      busqueda,
    );
    // Encontró sólo con una palabra («ibuprofeno 600» → los ACTRON cargados):
    // lo pedido puede estar en el padrón (SISTEMA-164). Antes contestaba «no
    // tengo el precio del ibuprofeno 600» aunque el padrón lo tenía.
    const delPadron =
      usada && busquedaAflojada(busqueda, usada)
        ? await this.medicamentos.search(busqueda)
        : [];
    if (!ids.length) {
      // Como el buscador de Inicio: si no está cargado, el PVP del padrón.
      const texto = textoDelPadron(
        busqueda,
        await this.medicamentos.search(busqueda),
      );
      return { texto, datos: texto };
    }
    const productos = await this.datosDeProductos(c, ids.slice(0, OPCIONES));
    const verCostos = c.codigos.has("COST_READ");
    const renglones = productos.map((p) =>
      [
        `• ${p.nombre}`,
        p.precioMinor
          ? `precio de venta ${pesos(p.precioMinor)}${p.delPadron ? " (PVP del padrón)" : " (precio manual)"}`
          : "sin precio",
        c.branchId ? (p.stock > 0 ? `stock ${p.stock}` : "sin stock") : null,
        ...(verCostos && p.costoMinor
          ? [`último costo ${pesos(p.costoMinor)}`]
          : []),
        ...(p.bajoReceta ? ["bajo receta"] : []),
      ]
        .filter(Boolean)
        .join(", "),
    );
    const cargados = [
      ...renglones,
      ...(ids.length > OPCIONES ? [`Hay ${ids.length - OPCIONES} más.`] : []),
    ];
    if (delPadron.length && usada) {
      // Lo pedido según el padrón y lo parecido que está cargado: va tal cual,
      // porque la IA los mezclaba («el ibuprofeno 600 está cargado como
      // ACTRON») aunque los cargados no dicen 600.
      const texto = [
        textoDelPadron(busqueda, delPadron),
        `Cargados en el local con «${usada}»:`,
        ...cargados,
      ].join("\n");
      return { texto, datos: texto, irA: "Productos", sinRedactar: true };
    }
    const texto = cargados.join("\n");
    return { texto, datos: texto, irA: "Productos" };
  }

  /**
   * De cada producto: nombre, Precio general, si lo escribe el padrón, stock
   * de la sucursal (lotes con unidades) y último costo.
   */
  private async datosDeProductos(c: Contexto, ids: string[]) {
    const [productos, general, lotes, costos] = await Promise.all([
      this.prisma.product.findMany({
        where: { id: { in: ids }, organizationId: c.organizationId },
        select: {
          id: true,
          name: true,
          presentation: true,
          prescriptionRequired: true,
          priceManual: true,
          externalReferenceSource: true,
          externalReferenceName: true,
        },
      }),
      this.prisma.priceList.findFirst({
        where: { organizationId: c.organizationId, name: "Precio general" },
        select: { id: true },
      }),
      c.branchId
        ? this.prisma.productLot.groupBy({
            by: ["productId"],
            where: {
              organizationId: c.organizationId,
              branchId: c.branchId,
              productId: { in: ids },
              quantity: { gt: 0 },
            },
            _sum: { quantity: true },
          })
        : Promise.resolve([]),
      c.codigos.has("COST_READ")
        ? costosVigentes(this.prisma, {
            organizationId: c.organizationId,
            branchId: c.branchId,
            productIds: ids,
          })
        : Promise.resolve(new Map<string, CostoVigente>()),
    ]);
    const precios = general
      ? new Map(
          (
            await this.prisma.productPrice.findMany({
              where: { priceListId: general.id, productId: { in: ids } },
              select: { productId: true, amountMinor: true },
            })
          ).map((p) => [p.productId, p.amountMinor]),
        )
      : new Map<string, bigint>();
    const stock = new Map(
      lotes.map((l) => [l.productId, l._sum.quantity ?? 0]),
    );
    const orden = new Map(ids.map((id, i) => [id, i]));
    return productos
      .sort((a, b) => (orden.get(a.id) ?? 0) - (orden.get(b.id) ?? 0))
      .map((p) => ({
        id: p.id,
        nombre: `${p.name}${p.presentation && !p.name.includes(p.presentation) ? ` ${p.presentation}` : ""}`,
        name: p.name,
        presentation: p.presentation,
        precioMinor: precios.get(p.id)?.toString() ?? null,
        delPadron: Boolean(
          p.externalReferenceSource &&
          p.externalReferenceName &&
          !p.priceManual,
        ),
        stock: stock.get(p.id) ?? 0,
        costoMinor: costos.get(p.id)?.costoMinor.toString() ?? null,
        bajoReceta: p.prescriptionRequired,
      }));
  }

  /** Lotes de la sucursal que vencen en los próximos 90 días (o ya vencieron). */
  private async vencimientos(c: Contexto, busqueda?: string): Promise<Hechos> {
    const branchId = exigirSucursalElegida(c);
    const lotes = await this.inventario.expiring(
      c.actorId,
      c.organizationId,
      branchId,
    );
    const ids = busqueda
      ? new Set(await this.idsDeProductos(c.organizationId, busqueda))
      : null;
    const elegidos = lotes
      .filter((l) => l.quantity > 0 && (!ids || ids.has(l.productId)))
      .sort(
        (a, b) => (a.expiresAt?.getTime() ?? 0) - (b.expiresAt?.getTime() ?? 0),
      );
    if (!elegidos.length)
      return {
        texto: busqueda
          ? `No hay lotes de «${busqueda}» que venzan en los próximos 90 días.`
          : "No hay lotes con stock que venzan en los próximos 90 días.",
        irA: "Inventario",
      };
    const hoy = diaArgentino(new Date());
    const texto = [
      `Lotes que vencen en los próximos 90 días (${elegidos.length}):`,
      ...elegidos.slice(0, 15).map((l) => {
        const vence = l.expiresAt!.toISOString().slice(0, 10);
        return `• ${l.productName}, lote ${l.number}: ${l.quantity} u., ${vence < hoy ? "vencido el" : "vence el"} ${fechaCorta(vence)}`;
      }),
      ...(elegidos.length > 15 ? [`Y ${elegidos.length - 15} más.`] : []),
    ].join("\n");
    return { texto, datos: texto, irA: "Inventario" };
  }

  /** Cómo está la caja de la sucursal (lo que muestra Caja). */
  private async estadoDeLaCaja(c: Contexto): Promise<Hechos> {
    const branchId = exigirSucursalElegida(c);
    const caja = await this.caja.list(c.actorId, c.organizationId, branchId);
    const abiertas = caja.sessions.filter((s) => s.closedAt === null);
    const texto = abiertas.length
      ? [
          `Cajas abiertas (${abiertas.length}):`,
          ...abiertas.map(
            (s) =>
              `• ${caja.registers.find((r) => r.id === s.cashRegisterId)?.name ?? "Caja"}: abierta${s.openedBy ? ` por ${s.openedBy}` : ""} el ${fechaCorta(new Date(s.openedAt).toISOString())}, inicial ${pesos(s.openingAmountMinor)}, debería haber ${pesos(s.expectedAmountMinor)} en efectivo`,
          ),
        ].join("\n")
      : `No hay ninguna caja abierta en esta sucursal.${caja.settings.allowWithoutSession ? "" : " Para cobrar hay que abrir una."}`;
    return { texto, datos: texto, irA: "Caja" };
  }

  private async ofertasVigentes(
    c: Contexto,
    busqueda?: string,
  ): Promise<Hechos> {
    const ofertas = await this.ofertas.listar(c.actorId, c.organizationId, {
      ...(busqueda ? { q: busqueda } : {}),
    });
    const vigentes = ofertas.filter((o) =>
      ["ACTIVA", "PROGRAMADA", "PAUSADA"].includes(o.estado),
    );
    if (!vigentes.length)
      return {
        texto: busqueda
          ? `No hay ofertas vigentes de «${busqueda}».`
          : "No hay ofertas vigentes.",
      };
    const texto = [
      `Ofertas (${vigentes.length}):`,
      ...vigentes
        .slice(0, 10)
        .map((o) => `• ${o.name}: ${o.label} (${o.estado.toLowerCase()})`),
      ...(vigentes.length > 10 ? [`Hay ${vigentes.length - 10} más.`] : []),
    ].join("\n");
    return { texto, datos: texto, irA: "Ofertas" };
  }

  /**
   * Las últimas compras a proveedores de la sucursal (DRO-47): los pedidos
   * abiertos y lo de los últimos 90 días, como la pantalla Compras, con el
   * detalle de la más reciente. El total sólo si quien pregunta ve costos.
   */
  private async comprasRecientes(
    c: Contexto,
    busqueda?: string,
  ): Promise<Hechos> {
    const branchId = exigirSucursalElegida(c);
    let supplierId: string | undefined;
    let nombre: string | undefined;
    if (busqueda) {
      const proveedor = await this.proveedor(c, busqueda);
      if (!("uno" in proveedor))
        return this.repreguntar(proveedor, "proveedor", "proveedor", busqueda);
      supplierId = proveedor.uno.id;
      nombre = proveedor.uno.nombre;
    }
    const todas = await this.compras.list(
      c.actorId,
      c.organizationId,
      branchId,
    );
    const fecha = (p: (typeof todas)[number]) =>
      String(p.orderedAt ?? p.createdAt);
    const lista = todas
      .filter((p) => !supplierId || p.supplierId === supplierId)
      .filter((p) => p.status !== "DRAFT")
      .sort((a, b) => fecha(b).localeCompare(fecha(a)));
    if (!lista.length)
      return {
        texto: nombre
          ? `No hay compras a ${nombre} en los últimos 90 días en esta sucursal.`
          : "No hay compras en los últimos 90 días en esta sucursal.",
        irA: "Compras",
      };
    const total = (p: (typeof lista)[number]) => {
      let suma = 0n;
      for (const item of p.items) {
        // Sin permiso de ver costos, la lista llega sin el costo: sin total.
        const costo: unknown = (item as { unitCostMinor?: unknown })
          .unitCostMinor;
        if (costo === undefined || costo === null) return null;
        suma += BigInt(String(costo)) * BigInt(item.orderedQuantity);
      }
      return suma.toString();
    };
    const renglon = (p: (typeof lista)[number]) => {
      const importe = total(p);
      return `• ${p.supplierName}${p.reference ? ` (${p.reference})` : ""}: ${ESTADO_DE_COMPRA(p)}, ${p.items.length} ${p.items.length === 1 ? "producto" : "productos"}${importe !== null ? `, ${pesos(importe)}` : ""} (${fechaCorta(fecha(p))})`;
    };
    const ultima = lista[0]!;
    const nombres = new Map(
      (
        await this.prisma.product.findMany({
          where: {
            organizationId: c.organizationId,
            id: { in: ultima.items.map((i) => i.productId) },
          },
          select: { id: true, name: true },
        })
      ).map((p) => [p.id, p.name]),
    );
    const pendientes = lista.filter((p) =>
      ["ORDERED", "PARTIALLY_RECEIVED"].includes(p.status),
    ).length;
    const texto = [
      `La última compra${nombre ? ` a ${nombre}` : ""}:`,
      renglon(ultima),
      ...ultima.items
        .slice(0, 8)
        .map(
          (i) =>
            `   - ${i.orderedQuantity} u. de ${nombres.get(i.productId) ?? "producto"}`,
        ),
      ...(ultima.items.length > 8
        ? [`   y ${ultima.items.length - 8} productos más.`]
        : []),
      ...(lista.length > 1
        ? [
            `Las anteriores (pendientes de recibir: ${pendientes}):`,
            ...lista.slice(1, 5).map(renglon),
          ]
        : []),
    ].join("\n");
    return { texto, datos: texto, irA: "Compras" };
  }

  /**
   * Lo que se les debe a los proveedores. Con `soloVencidas` (DRO-47), sólo
   * las facturas con algo vencido y lo vencido de cada una.
   */
  private async deudaConProveedores(
    c: Contexto,
    busqueda?: string,
    soloVencidas = false,
  ): Promise<Hechos> {
    const branchId = exigirSucursalElegida(c);
    let supplierId: string | undefined;
    let nombre: string | undefined;
    if (busqueda) {
      const proveedor = await this.proveedor(c, busqueda);
      if (!("uno" in proveedor))
        return this.repreguntar(proveedor, "proveedor", "proveedor", busqueda);
      supplierId = proveedor.uno.id;
      nombre = proveedor.uno.nombre;
    }
    const lista = await this.proveedores.list(
      c.actorId,
      c.organizationId,
      branchId,
      {
        payment: "OPEN",
        ...(supplierId ? { supplierId } : {}),
        ...(soloVencidas ? { due: "OVERDUE" } : {}),
      },
    );
    if (soloVencidas) {
      if (!lista.total)
        return {
          texto: nombre
            ? `No tenemos deudas vencidas con ${nombre} en esta sucursal.`
            : "No hay deudas vencidas con proveedores en esta sucursal.",
          irA: "Cuentas por pagar",
        };
      const texto = [
        `${nombre ? `Deuda vencida con ${nombre}` : "Deuda vencida con proveedores"}: ${pesos(lista.overdueMinor)}.`,
        `Facturas vencidas (${lista.total}):`,
        ...lista.items.map(
          (f) =>
            `• ${f.supplierName} ${f.pointOfSale}-${f.documentNumber}: vencido ${pesos(f.overdueMinor)}${f.overdueMinor !== f.balanceMinor ? ` (saldo ${pesos(f.balanceMinor)})` : ""}${f.nextDueOn ? `, venció ${fechaCorta(f.nextDueOn)}` : ""}`,
        ),
        ...(lista.total > lista.items.length
          ? [`Hay ${lista.total - lista.items.length} más.`]
          : []),
      ].join("\n");
      return { texto, datos: texto, irA: "Cuentas por pagar" };
    }
    if (!lista.total)
      return {
        texto: nombre
          ? `No le debemos nada a ${nombre} en esta sucursal.`
          : "No hay facturas de proveedores con saldo en esta sucursal.",
      };
    const texto = [
      `${nombre ? `Le debemos a ${nombre}` : "Deuda con proveedores"}: ${pesos(lista.totalMinor)}${BigInt(lista.overdueMinor) > 0n ? `, vencido ${pesos(lista.overdueMinor)}` : ""}.`,
      `Facturas con saldo (${lista.total}):`,
      ...lista.items.map(
        (f) =>
          `• ${f.supplierName} ${f.pointOfSale}-${f.documentNumber}: ${pesos(f.balanceMinor)}${f.nextDueOn ? `, vence ${fechaCorta(f.nextDueOn)}` : ""}`,
      ),
      ...(lista.total > lista.items.length
        ? [`Hay ${lista.total - lista.items.length} más.`]
        : []),
    ].join("\n");
    return { texto, datos: texto, irA: "Cuentas por pagar" };
  }

  /**
   * Ventas de mostrador de la sucursal en un período: las completadas, como
   * las cuenta Inicio (sin restar devoluciones ni notas de crédito).
   */
  /**
   * Cuánto se vendió en un período (SISTEMA-137: también «los últimos 60
   * días» o «del 1 al 15»): las ventas de la sucursal elegida, como hasta
   * ahora, y, si puede ver Reportes, el resumen de todas sus sucursales con
   * la ganancia.
   */
  private async ventas(c: Contexto, rango: RangoDeReporte): Promise<Hechos> {
    exigirAlguno(c, ["SALE_READ", "REPORT_READ"], "ver las ventas");
    const conReportes = c.codigos.has("REPORT_READ");
    // Sin sucursal y sin Reportes no hay de dónde sacarlo.
    if (!c.branchId && !conReportes) exigirSucursalElegida(c);
    const partes: string[] = [];
    if (c.branchId) {
      const branchId = c.branchId;
      // Días de Argentina (UTC-3) pasados a instantes.
      const desde = new Date(`${rango.desde}T03:00:00.000Z`);
      const hasta = new Date(`${rango.hasta}T03:00:00.000Z`);
      hasta.setUTCDate(hasta.getUTCDate() + 1);
      const [ventas, porMedio] = await Promise.all([
        this.prisma.sale.aggregate({
          where: {
            organizationId: c.organizationId,
            branchId,
            status: "COMPLETED",
            completedAt: { gte: desde, lt: hasta },
          },
          _sum: { totalMinor: true },
          _count: true,
        }),
        this.prisma.salePayment.groupBy({
          by: ["method"],
          where: {
            sale: {
              organizationId: c.organizationId,
              branchId,
              status: "COMPLETED",
              completedAt: { gte: desde, lt: hasta },
            },
          },
          _sum: { amountMinor: true },
        }),
      ]);
      partes.push(
        [
          `Ventas de ${rango.nombre} en esta sucursal (${fechaCorta(rango.desde)} al ${fechaCorta(rango.hasta)}): ${ventas._count}, por ${pesos((ventas._sum.totalMinor ?? 0n).toString())}.`,
          ...porMedio
            .filter((m) => (m._sum.amountMinor ?? 0n) > 0n)
            .map(
              (m) =>
                `• ${MEDIO[m.method] ?? m.method}: ${pesos((m._sum.amountMinor ?? 0n).toString())}`,
            ),
          conReportes
            ? "Esto no resta devoluciones ni notas de crédito; lo de abajo (Reportes) sí."
            : "No resta devoluciones ni notas de crédito: el detalle está en Reportes.",
        ].join("\n"),
      );
    }
    if (conReportes)
      partes.push(
        `Reportes, todas tus sucursales (${fechaCorta(rango.desde)} al ${fechaCorta(rango.hasta)}):\n` +
          textoDelResumen(
            await this.resumenDeReportes.overview(
              c.actorId,
              c.organizationId,
              filtrosDe(rango),
            ),
          ),
      );
    const texto = partes.join("\n\n");
    return { texto, datos: texto, irA: c.branchId ? "Ventas" : "Reportes" };
  }

  /**
   * Preguntas del negocio (SISTEMA-137, de DRO-48 de la droguería): las
   * contestan las pestañas de Reportes, con los permisos del usuario. Lo que
   * su rol no ve se dice, no se calcula.
   */
  private async reporte(
    c: Contexto,
    temas: TemaDeReporte[],
    fechas: Parameters<typeof rangoDeReporte>[2] & {
      periodo: Parameters<typeof rangoDeReporte>[0];
    },
  ): Promise<Hechos> {
    exigirAlguno(c, ["REPORT_READ"], "ver reportes");
    const rango = rangoDeReporte(fechas.periodo, new Date(), fechas);
    const filtros = filtrosDe(rango);
    const partes = await Promise.all(
      temas.map(async (tema) => {
        try {
          return await this.textoDelTema(c, tema, filtros);
        } catch (error) {
          if (error instanceof ForbiddenException)
            return `${NOMBRE_DEL_TEMA[tema].toUpperCase()}: tu usuario no tiene permiso para ver esta parte de Reportes.`;
          throw error;
        }
      }),
    );
    // Inventario es el stock de hoy: el período no le cambia nada.
    const conPeriodo = temas.some((t) => t !== "inventario");
    const texto = [
      ...(conPeriodo
        ? [
            `Período consultado: ${rango.nombre} (del ${fechaCorta(rango.desde)} al ${fechaCorta(rango.hasta)}), todas tus sucursales.`,
          ]
        : []),
      ...partes,
    ].join("\n\n");
    return { texto, datos: texto, irA: "Reportes" };
  }

  private async textoDelTema(
    c: Contexto,
    tema: TemaDeReporte,
    filtros: ReturnType<typeof filtrosDe>,
  ): Promise<string> {
    const { actorId, organizationId } = c;
    switch (tema) {
      case "resumen":
        return textoDelResumen(
          await this.resumenDeReportes.overview(
            actorId,
            organizationId,
            filtros,
          ),
        );
      case "ventas":
        return textoDeVentas(
          await this.ventasDeReportes.sales(actorId, organizationId, filtros),
        );
      case "rentabilidad":
        return textoDeRentabilidad(
          await this.rentabilidad.profitability(
            actorId,
            organizationId,
            filtros,
          ),
        );
      case "productos":
        return textoDeProductos(
          await this.productosDeReportes.products(
            actorId,
            organizationId,
            filtros,
          ),
        );
      case "inventario":
        return textoDeInventario(
          await this.inventarioDeReportes.inventory(
            actorId,
            organizationId,
            filtros,
          ),
        );
      case "compras":
        return textoDeCompras(
          await this.comprasDeReportes.purchases(
            actorId,
            organizationId,
            filtros,
          ),
        );
      case "clientes":
        return textoDeClientes(
          await this.clientesDeReportes.customers(
            actorId,
            organizationId,
            filtros,
          ),
        );
    }
  }

  // ── Borradores ──────────────────────────────────────────────────────────

  private async borradorDePedido(
    c: Contexto,
    pedido: Extract<Interpretacion, { intencion: "crear_pedido" }>,
  ): Promise<Hechos> {
    if (!c.modulos.preventa)
      return {
        texto:
          "La Preventa no está habilitada en esta empresa. Si es una venta de mostrador, pedime «armame una venta con…».",
      };
    if (!puedeVender(c))
      throw new ForbiddenException(
        "hace falta el permiso para tomar pedidos de preventa.",
      );
    const cliente = await this.cliente(c, pedido.cliente);
    if (!("uno" in cliente))
      return this.repreguntar(cliente, "cliente", "cliente", pedido.cliente);
    const renglones = [];
    const noEncontrados: string[] = [];
    const sinStock: string[] = [];
    for (const renglon of pedido.renglones) {
      const ids = await this.idsDeProductos(c.organizationId, renglon.busqueda);
      if (!ids.length) {
        noEncontrados.push(renglon.busqueda);
        continue;
      }
      // Precio y stock con la lista del cliente, como en el pedido.
      const pagina = await this.preventa.productos(
        c.actorId,
        c.organizationId,
        {
          ids: ids.slice(0, 40),
          clienteId: cliente.uno.id,
        },
      );
      // Sin stock no se elige ni se carga (pedido del usuario): se avisa. Si
      // lo que pidió exactamente no tiene, se dice ese; si ninguna
      // presentación tiene, el producto.
      const exactoTodos =
        productoExacto(pagina.items, renglon.busqueda) ??
        productoPorPalabras(pagina.items, renglon.busqueda);
      if (exactoTodos && !exactoTodos.inStock) {
        sinStock.push(
          `${exactoTodos.name}${exactoTodos.presentation ? ` ${exactoTodos.presentation}` : ""}`,
        );
        continue;
      }
      const conStock = pagina.items.filter((p) => p.inStock);
      if (!conStock.length) {
        if (pagina.items.length) sinStock.push(renglon.busqueda);
        else noEncontrados.push(renglon.busqueda);
        continue;
      }
      const opciones = ordenarProductos(conStock, renglon.busqueda)
        .slice(0, OPCIONES_DEL_RENGLON)
        .map((p) => ({
          id: p.id,
          nombre: `${p.name}${p.presentation ? ` ${p.presentation}` : ""}`,
          detalle: [
            p.priceMinor ? pesos(p.priceMinor) : "sin precio",
            p.stock !== null
              ? `stock ${p.stock}`
              : p.inStock
                ? "con stock"
                : "sin stock",
          ].join(" · "),
        }));
      if (!opciones.length) {
        noEncontrados.push(renglon.busqueda);
        continue;
      }
      // Uno solo, o el que se llama exactamente así (nombre pegado del
      // catálogo): ya va elegido.
      const exacto =
        opciones.length === 1
          ? null
          : (productoExacto(conStock, renglon.busqueda) ??
            productoPorPalabras(conStock, renglon.busqueda));
      if (exacto && !opciones.some((o) => o.id === exacto.id))
        opciones.unshift({
          id: exacto.id,
          nombre: `${exacto.name}${exacto.presentation ? ` ${exacto.presentation}` : ""}`,
          detalle: exacto.priceMinor ? pesos(exacto.priceMinor) : "sin precio",
        });
      renglones.push({
        busqueda: renglon.busqueda,
        cantidad: renglon.cantidad,
        productId:
          opciones.length === 1 ? opciones[0]!.id : (exacto?.id ?? null),
        opciones,
      });
    }
    if (!renglones.length)
      return {
        texto: [
          ...(noEncontrados.length
            ? [`No encontré en el catálogo: ${noEncontrados.join(", ")}.`]
            : []),
          ...(sinStock.length ? [`Sin stock: ${sinStock.join(", ")}.`] : []),
        ].join(" "),
      };
    const porElegir = renglones.filter((r) => !r.productId).length;
    return {
      // Lo que armó, renglón por renglón, antes de ir a Nuevo pedido (se va
      // recién con el botón, pedido del usuario).
      texto: [
        `Pedido de preventa para ${cliente.uno.nombre}:`,
        ...renglones.map((r) => {
          const elegido = r.productId
            ? r.opciones.find((o) => o.id === r.productId)?.nombre
            : undefined;
          return elegido || (r.productId && !r.opciones.length)
            ? `• ${r.cantidad} × ${elegido ?? r.busqueda}`
            : `• ${r.cantidad} × «${r.busqueda}»: hay ${r.opciones.length} presentaciones, elegila en Nuevo pedido`;
        }),
        ...sinStock.map((b) => `• «${b}»: sin stock, no lo cargo`),
        ...noEncontrados.map((b) => `• «${b}»: no lo encontré`),
        porElegir || noEncontrados.length || sinStock.length
          ? "Tocá «Ir a Nuevo pedido»: cargo lo encontrado y te aviso ahí lo que falta."
          : "Tocá «Ir a Nuevo pedido» para cargarlo, revisarlo y guardarlo como siempre.",
      ].join("\n"),
      borrador: {
        tipo: "crear_pedido",
        customerId: cliente.uno.id,
        customerName: cliente.uno.nombre,
        renglones,
        noEncontrados,
        sinStock,
      },
    };
  }

  /**
   * Venta de mostrador (SISTEMA-135): arma el carrito y abre Ventas. Precio
   * y stock como en Productos; el precio que vale (lista del cliente,
   * ofertas) lo calcula Ventas, y el cobro, la caja y la factura se hacen
   * ahí como siempre. Sin stock no se carga: Ventas no vende sin stock.
   */
  private async borradorDeVenta(
    c: Contexto,
    venta: Extract<Interpretacion, { intencion: "crear_venta" }>,
  ): Promise<Hechos> {
    exigirAlguno(c, ["SALE_MANAGE"], "vender");
    exigirSucursalElegida(c);
    let cliente: Candidato | null = null;
    if (venta.cliente) {
      const encontrado = await this.cliente(c, venta.cliente);
      if (!("uno" in encontrado))
        return this.repreguntar(
          encontrado,
          "cliente",
          "cliente",
          venta.cliente,
        );
      cliente = encontrado.uno;
    }
    const renglones: BorradorDeVenta["renglones"] = [];
    const noEncontrados: string[] = [];
    const sinStock: string[] = [];
    for (const renglon of venta.renglones) {
      const ids = await this.idsDeProductos(c.organizationId, renglon.busqueda);
      if (!ids.length) {
        noEncontrados.push(renglon.busqueda);
        continue;
      }
      const productos = await this.datosDeProductos(c, ids.slice(0, 40));
      const exactoTodos =
        productoExacto(productos, renglon.busqueda) ??
        productoPorPalabras(productos, renglon.busqueda);
      if (exactoTodos && exactoTodos.stock <= 0) {
        sinStock.push(exactoTodos.nombre);
        continue;
      }
      const conStock = productos.filter((p) => p.stock > 0);
      if (!conStock.length) {
        sinStock.push(renglon.busqueda);
        continue;
      }
      const opciones = ordenarProductos(conStock, renglon.busqueda)
        .slice(0, OPCIONES_DEL_RENGLON)
        .map((p) => ({
          id: p.id,
          nombre: p.nombre,
          detalle: [
            p.precioMinor ? pesos(p.precioMinor) : "sin precio",
            `stock ${p.stock}`,
          ].join(" · "),
        }));
      const exacto =
        opciones.length === 1
          ? null
          : (productoExacto(conStock, renglon.busqueda) ??
            productoPorPalabras(conStock, renglon.busqueda));
      renglones.push({
        busqueda: renglon.busqueda,
        cantidad: renglon.cantidad,
        productId:
          opciones.length === 1 ? opciones[0]!.id : (exacto?.id ?? null),
        opciones,
      });
    }
    if (!renglones.length)
      return {
        texto: [
          ...(noEncontrados.length
            ? [`No encontré en el catálogo: ${noEncontrados.join(", ")}.`]
            : []),
          ...(sinStock.length
            ? [`Sin stock en esta sucursal: ${sinStock.join(", ")}.`]
            : []),
        ].join(" "),
      };
    const porElegir = renglones.filter((r) => !r.productId).length;
    return {
      texto: [
        `Venta${cliente ? ` a ${cliente.nombre}` : ""}:`,
        ...renglones.map((r) => {
          const elegido = r.productId
            ? r.opciones.find((o) => o.id === r.productId)?.nombre
            : undefined;
          return elegido
            ? `• ${r.cantidad} × ${elegido}`
            : `• ${r.cantidad} × «${r.busqueda}»: hay ${r.opciones.length} presentaciones, elegila antes de ir`;
        }),
        ...sinStock.map((b) => `• «${b}»: sin stock, no lo cargo`),
        ...noEncontrados.map((b) => `• «${b}»: no lo encontré`),
        porElegir
          ? "Elegí las presentaciones y tocá «Ir a Ventas»: cargo el carrito y ahí cobrás como siempre."
          : "Tocá «Ir a Ventas»: cargo el carrito y ahí revisás y cobrás como siempre.",
      ].join("\n"),
      borrador: {
        tipo: "crear_venta",
        customerId: cliente?.id ?? null,
        customerName: cliente?.nombre ?? null,
        renglones,
        noEncontrados,
        sinStock,
      },
    };
  }

  /**
   * Cobro de la cuenta corriente: el saldo y las cajas abiertas de la
   * sucursal; si la sucursal exige caja y no hay ninguna abierta, se avisa.
   */
  private async borradorDeCobro(
    c: Contexto,
    cobro: Extract<Interpretacion, { intencion: "cobrar_cliente" }>,
  ): Promise<Hechos> {
    exigirAlguno(c, ["ACCOUNT_COLLECT"], "registrar cobros");
    const branchId = exigirSucursalElegida(c);
    const cliente = await this.cliente(c, cobro.cliente);
    if (!("uno" in cliente))
      return this.repreguntar(cliente, "cliente", "cliente", cobro.cliente);
    const [cuentas, ajustes, registros] = await Promise.all([
      c.codigos.has("ACCOUNT_READ")
        ? this.cuentas.list(c.actorId, c.organizationId)
        : Promise.resolve(null),
      readCashSettings(this.prisma, branchId),
      this.prisma.cashRegister.findMany({
        where: { branchId, active: true },
        select: { id: true, name: true },
      }),
    ]);
    const abiertas = await this.prisma.cashSession.findMany({
      where: {
        closedAt: null,
        cashRegisterId: { in: registros.map((r) => r.id) },
      },
      select: { id: true, cashRegisterId: true, openedById: true },
    });
    const sesiones = abiertas.map((x) => ({
      id: x.id,
      cashRegisterId: x.cashRegisterId,
      openedByCurrentUser: x.openedById === c.actorId,
      nombre: registros.find((r) => r.id === x.cashRegisterId)?.name ?? "Caja",
    }));
    const cuenta = cuentas?.find((x) => x.id === cliente.uno.id);
    if (
      cuentas &&
      !cuenta?.creditEnabled &&
      BigInt(cuenta?.balanceMinor ?? "0") <= 0n
    )
      return {
        texto: `${cliente.uno.nombre} no tiene cuenta corriente ni saldo para cobrar.`,
        irA: "Cuentas corrientes",
      };
    const requiereCaja = !ajustes.allowWithoutSession;
    if (requiereCaja && !sesiones.length)
      return {
        texto: `Para cobrarle a ${cliente.uno.nombre} hace falta una caja abierta en esta sucursal y no hay ninguna. Abrí una en Caja y pedímelo de nuevo.`,
        irA: "Caja",
      };
    return {
      texto: `Cobro a ${cliente.uno.nombre}${cuenta ? ` (saldo ${pesos(cuenta.balanceMinor)})` : ""}. Revisá el importe, el medio y la caja, y confirmalo.`,
      borrador: {
        tipo: "cobrar_cliente",
        customerId: cliente.uno.id,
        customerName: cliente.uno.nombre,
        saldoMinor: cuenta?.balanceMinor ?? null,
        amountMinor: cobro.importe,
        method: cobro.medio,
        cajas: sesiones,
        requiereCaja,
      },
    };
  }

  private async borradorDePago(
    c: Contexto,
    pago: Extract<Interpretacion, { intencion: "pagar_proveedor" }>,
  ): Promise<Hechos> {
    exigirAlguno(c, ["PAYABLE_PAY"], "registrar pagos a proveedores");
    const branchId = exigirSucursalElegida(c);
    const proveedor = await this.proveedor(c, pago.proveedor);
    if (!("uno" in proveedor))
      return this.repreguntar(
        proveedor,
        "proveedor",
        "proveedor",
        pago.proveedor,
      );
    const facturas = await this.facturasConSaldo(c, branchId, proveedor.uno.id);
    if (!facturas.length)
      return {
        texto: `${proveedor.uno.nombre} no tiene facturas con saldo en esta sucursal.`,
      };
    // Con un solo importe que coincide o una sola factura, ya va elegida.
    const exacta = pago.importe
      ? facturas.find((f) => f.balanceMinor === pago.importe)
      : undefined;
    const elegida = exacta ?? (facturas.length === 1 ? facturas[0] : undefined);
    return {
      texto: `Pago a ${proveedor.uno.nombre}: ${facturas.length} factura${facturas.length === 1 ? "" : "s"} con saldo. Elegí la factura, revisá el importe y confirmalo.`,
      borrador: {
        tipo: "pagar_proveedor",
        supplierId: proveedor.uno.id,
        supplierName: proveedor.uno.nombre,
        facturas,
        invoiceId: elegida?.id ?? null,
        amountMinor: pago.importe ?? elegida?.balanceMinor ?? null,
        method: pago.medio,
      },
    };
  }

  /**
   * Cambiar un precio (SISTEMA-135, reglas de farmacia):
   * - Un medicamento vinculado al padrón vende al PVP, que se actualiza solo
   *   a las 9 y a las 17: desde el chat no se toca (en Productos se le pone
   *   un aumento sobre el PVP o se lo deja fijo).
   * - Un producto fraccionado calcula su precio: se cambia en Productos.
   * - Los demás tienen precio de venta manual: el Precio general se cambia
   *   como en el editor de Productos, y una lista personalizada como en
   *   Listas de precios.
   */
  private async borradorDePrecio(
    c: Contexto,
    precio: Extract<Interpretacion, { intencion: "cambiar_precio" }>,
  ): Promise<Hechos> {
    exigirAlguno(c, ["CATALOG_PRICE"], "cambiar precios");
    const producto = await this.productoUnico(c, precio.producto);
    if (!("uno" in producto))
      return this.repreguntar(
        producto,
        "producto",
        "producto",
        precio.producto,
      );
    const [ficha, listas] = await Promise.all([
      this.prisma.product.findFirstOrThrow({
        where: { id: producto.uno.id, organizationId: c.organizationId },
        select: {
          priceManual: true,
          priceDivisor: true,
          externalReferenceSource: true,
          externalReferenceName: true,
        },
      }),
      this.prisma.priceList.findMany({
        where: { organizationId: c.organizationId, active: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          prices: {
            where: { productId: producto.uno.id },
            select: { amountMinor: true },
          },
        },
      }),
    ]);
    if (!listas.length) return { texto: "No hay listas de precios cargadas." };
    const delPadron = Boolean(
      ficha.externalReferenceSource &&
      ficha.externalReferenceName &&
      !ficha.priceManual,
    );
    const nombrada = precio.lista
      ? coincidencias(
          listas.map((l) => ({ id: l.id, nombre: l.name })),
          precio.lista,
        )
      : [];
    const elegida =
      nombrada.length === 1
        ? listas.find((l) => l.id === nombrada[0]!.id)
        : undefined;
    const general = listas.find((l) => l.name === PRECIO_GENERAL);
    // Del Precio general, sólo los de precio manual y sin fraccionar.
    const generalEditable = !delPadron && !ficha.priceDivisor;
    const editables = listas.filter(
      (l) => l.name !== PRECIO_GENERAL || generalEditable,
    );
    const pideGeneral = !elegida || elegida.name === PRECIO_GENERAL;
    if (pideGeneral && !generalEditable) {
      const actual = general?.prices[0]?.amountMinor;
      const otras = editables.length
        ? ` Si querés otro precio en una lista (${editables.map((l) => l.name).join(", ")}), decime cuál.`
        : "";
      return {
        texto: delPadron
          ? `${producto.uno.nombre} vende al PVP del padrón${actual !== undefined ? ` (${pesos(actual.toString())})` : ""}, que se actualiza solo a las 9 y a las 17: no lo cambio desde acá. En Productos podés ponerle un aumento sobre el PVP o dejarlo fijo.${otras}`
          : `${producto.uno.nombre} es fraccionado: su precio sale del precio base. Cambialo en Productos.${otras}`,
        irA: "Productos",
      };
    }
    const lista = elegida ?? general ?? editables[0]!;
    return {
      texto: `Precio de ${producto.uno.nombre}. Revisá la lista y el importe, y confirmalo.`,
      borrador: {
        tipo: "cambiar_precio",
        productId: producto.uno.id,
        productName: producto.uno.nombre,
        listas: editables.map((l) => ({
          id: l.id,
          name: l.name,
          general: l.name === PRECIO_GENERAL,
          amountMinor: l.prices[0]?.amountMinor.toString() ?? null,
        })),
        priceListId: lista.id,
        amountMinor: precio.importe,
      },
    };
  }

  private async borradorDeOferta(
    c: Contexto,
    cambio: Extract<Interpretacion, { intencion: "cambiar_oferta" }>,
  ): Promise<Hechos> {
    exigirAlguno(c, ["OFFER_MANAGE"], "cambiar ofertas");
    const todas = await this.prisma.offer.findMany({
      where: {
        organizationId: c.organizationId,
        status: { not: "ARCHIVED" },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, status: true },
    });
    const candidatos = todas.map((o) => ({
      id: o.id,
      nombre: o.name,
      detalle: ESTADOS_DE_LA_OFERTA[o.status] ?? o.status,
      status: o.status,
    }));
    const encontrado = elegir(
      c.elegidos.oferta,
      candidatos,
      coincidencias(candidatos, cambio.oferta),
    );
    if (!("uno" in encontrado))
      return this.repreguntar(encontrado, "oferta", "oferta", cambio.oferta);
    const oferta = encontrado.uno;
    if (!accionPosible(oferta.status, cambio.accion))
      return {
        texto: `La oferta «${oferta.nombre}» está ${ESTADOS_DE_LA_OFERTA[oferta.status] ?? oferta.status}: no se puede ${cambio.accion}.`,
      };
    return {
      texto: `¿${cambio.accion[0]!.toUpperCase()}${cambio.accion.slice(1)} la oferta «${oferta.nombre}»? Confirmalo en la ventana.`,
      borrador: {
        tipo: "cambiar_oferta",
        offerId: oferta.id,
        offerName: oferta.nombre,
        estado: oferta.status,
        accion: cambio.accion,
      },
    };
  }

  /**
   * Alta de un cliente o un proveedor (pedido del usuario): sin el nombre,
   * pide los datos; con él, arma el resumen y avisa si ya hay uno parecido o
   * con el mismo CUIT. Se crea recién con el botón, con el endpoint de
   * Clientes / Proveedores.
   */
  private async borradorDeAlta(
    c: Contexto,
    que: "cliente" | "proveedor",
    datos: DatosDeAlta,
  ): Promise<Hechos> {
    if (que === "proveedor")
      exigirAlguno(c, ["SUPPLIER_MANAGE"], "dar de alta proveedores");
    else exigirAlguno(c, ["PARTY_MANAGE"], "dar de alta clientes");
    if (!datos.nombre)
      return {
        texto:
          que === "cliente"
            ? [
                "Para crear el cliente necesito el nombre (obligatorio) y, si los tenés:",
                "• CUIT o DNI y razón social",
                "• Condición de IVA (responsable inscripto, monotributo, exento o consumidor final)",
                "• Dirección, ciudad y provincia",
                "• Teléfono y email",
                "Escribímelos juntos, por ejemplo: «Juan Pérez, DNI 30123456, consumidor final, San Martín 123, Corrientes, tel 3794 123456».",
              ].join("\n")
            : [
                "Para crear el proveedor necesito el nombre (obligatorio) y, si los tenés:",
                "• CUIT",
                "• Persona de contacto, teléfono y email",
                "• Dirección",
                "Escribímelos juntos, por ejemplo: «Droguería del Sur, CUIT 30-70000000-1, contacto Juan Pérez, tel 11 5555 4444».",
              ].join("\n"),
      };
    const documento = datos.documento?.replace(/[^\d]/g, "") ?? "";
    const existentes =
      que === "cliente"
        ? (
            await this.prisma.customer.findMany({
              where: { organizationId: c.organizationId },
              select: {
                id: true,
                name: true,
                document: true,
                billingTaxId: true,
              },
            })
          ).map((x) => ({
            id: x.id,
            nombre: x.name,
            documentos: [x.document, x.billingTaxId],
          }))
        : (
            await this.prisma.supplier.findMany({
              where: { organizationId: c.organizationId },
              select: { id: true, name: true, taxId: true },
            })
          ).map((x) => ({ id: x.id, nombre: x.name, documentos: [x.taxId] }));
    const mismoDocumento = documento
      ? existentes.filter((x) =>
          x.documentos.some((d) => d?.replace(/[^\d]/g, "") === documento),
        )
      : [];
    const parecidos = [
      ...new Set([
        ...mismoDocumento.map((x) => x.nombre),
        ...coincidencias(existentes, datos.nombre).map((x) => x.nombre),
      ]),
    ].slice(0, 5);
    const renglones: [string, string | undefined][] =
      que === "cliente"
        ? [
            ["Nombre", datos.nombre],
            ["CUIT / DNI", datos.documento],
            ["Razón social", datos.razonSocial],
            ["Condición de IVA", datos.condicionIva],
            ["Dirección", datos.direccion],
            ["Ciudad", datos.ciudad],
            ["Provincia", datos.provincia],
            ["Teléfono", datos.telefono],
            ["Email", datos.email],
          ]
        : [
            ["Nombre", datos.nombre],
            ["CUIT", datos.documento],
            ["Contacto", datos.contacto],
            ["Teléfono", datos.telefono],
            ["Email", datos.email],
            ["Dirección", datos.direccion],
          ];
    const texto = [
      `${que === "cliente" ? "Cliente" : "Proveedor"} nuevo:`,
      ...renglones
        .filter(([, valor]) => valor)
        .map(([campo, valor]) => `• ${campo}: ${valor}`),
      ...(mismoDocumento.length
        ? [
            `Ojo: ya hay ${mismoDocumento.length === 1 ? "uno" : "varios"} con ese CUIT/DNI: ${mismoDocumento.map((x) => x.nombre).join(", ")}.`,
          ]
        : parecidos.length
          ? [
              `Ya hay ${que === "cliente" ? "clientes" : "proveedores"} parecidos: ${parecidos.join(", ")}. Fijate que no sea el mismo.`,
            ]
          : []),
      ...(datos.cuitMal
        ? [
            `⚠ El CUIT «${datos.cuitMal}» no es válido (tiene que tener 11 dígitos y el dígito verificador correcto): no lo cargué. Pasámelo de nuevo.`,
          ]
        : []),
    ].join("\n");
    // Seguimiento antes de crear (pedido del usuario): si faltan datos
    // importantes, se pregunta una vez; con «así está bien» se crea igual.
    const faltan = (
      que === "cliente"
        ? [
            [datos.documento, "el CUIT o DNI"],
            [datos.condicionIva, "la condición de IVA"],
            [datos.direccion, "la dirección"],
            [datos.telefono, "el teléfono"],
            [datos.email, "el email"],
          ]
        : [
            [datos.documento, "el CUIT"],
            [datos.contacto, "la persona de contacto"],
            [datos.telefono, "el teléfono"],
            [datos.email, "el email"],
          ]
    )
      .filter(([valor]) => !valor)
      .map(([, nombre]) => nombre!);
    if (faltan.length && !datos.listo && !datos.preguntado)
      return {
        texto: [
          texto,
          `Falta${faltan.length === 1 ? "" : "n"} ${faltan.slice(0, -1).join(", ")}${faltan.length > 1 ? " y " : ""}${faltan.at(-1)}. ¿Los agregás? Escribímelos, o decime «así está bien» y lo creo con lo que hay.`,
        ].join("\n"),
      };
    return {
      texto: [
        texto,
        `Si está bien, tocá «Crear ${que}» o «Revisar en ${que === "cliente" ? "Clientes" : "Proveedores"}» para verlo en el formulario.`,
      ].join("\n"),
      borrador:
        que === "cliente"
          ? {
              tipo: "crear_cliente",
              nombre: datos.nombre,
              documento: datos.documento ?? null,
              razonSocial: datos.razonSocial ?? null,
              condicionIva: datos.condicionIva ?? null,
              direccion: datos.direccion ?? null,
              ciudad: datos.ciudad ?? null,
              provincia: datos.provincia ?? null,
              email: datos.email ?? null,
              telefono: datos.telefono ?? null,
              parecidos,
            }
          : {
              tipo: "crear_proveedor",
              nombre: datos.nombre,
              documento: datos.documento ?? null,
              telefono: datos.telefono ?? null,
              email: datos.email ?? null,
              contacto: datos.contacto ?? null,
              direccion: datos.direccion ?? null,
              parecidos,
            },
    };
  }

  /**
   * Cambiar datos de un cliente o un proveedor que ya existe (pedido del
   * usuario): se muestra «antes → ahora» y se guarda con el botón, con la
   * misma edición de Clientes / Proveedores, o se revisa en su formulario.
   */
  private async borradorDeCambios(
    c: Contexto,
    pedido: Extract<
      Interpretacion,
      { intencion: "modificar_cliente" | "modificar_proveedor" }
    >,
  ): Promise<Hechos> {
    if (pedido.intencion === "modificar_proveedor")
      exigirAlguno(c, ["SUPPLIER_MANAGE"], "modificar proveedores");
    else exigirAlguno(c, ["PARTY_MANAGE"], "modificar clientes");
    const datos = pedido.datos;
    const avisoCuit = datos.cuitMal
      ? `⚠ El CUIT «${datos.cuitMal}» no es válido (tiene que tener 11 dígitos y el dígito verificador correcto): no lo cambié.`
      : null;
    const flecha = (antes: string | null | undefined, ahora: string) =>
      `${antes || "(vacío)"} → ${ahora}`;
    if (pedido.intencion === "modificar_cliente") {
      const encontrado = await this.cliente(c, pedido.quien);
      if (!("uno" in encontrado))
        return this.repreguntar(encontrado, "cliente", "cliente", pedido.quien);
      const actual = await this.prisma.customer.findFirstOrThrow({
        where: { id: encontrado.uno.id, organizationId: c.organizationId },
        select: {
          name: true,
          billingName: true,
          billingTaxId: true,
          billingVatCondition: true,
          billingAddress: true,
          billingCity: true,
          billingProvince: true,
          billingEmail: true,
          billingPhone: true,
        },
      });
      const mapa: [CampoDeAlta, CampoDeCliente, string][] = [
        ["nombre", "name", "Nombre"],
        ["documento", "billingTaxId", "CUIT / DNI"],
        ["razonSocial", "billingName", "Razón social"],
        ["condicionIva", "billingVatCondition", "Condición de IVA"],
        ["direccion", "billingAddress", "Dirección"],
        ["ciudad", "billingCity", "Ciudad"],
        ["provincia", "billingProvince", "Provincia"],
        ["email", "billingEmail", "Email"],
        ["telefono", "billingPhone", "Teléfono"],
      ];
      const cambios: Partial<Record<CampoDeCliente, string>> = {};
      const antes: Partial<Record<CampoDeCliente, string | null>> = {};
      const renglones: string[] = [];
      for (const [dato, campo, etiqueta] of mapa) {
        const valor = datos[dato];
        if (!valor || valor === actual[campo]) continue;
        cambios[campo] = valor;
        antes[campo] = actual[campo];
        renglones.push(`• ${etiqueta}: ${flecha(actual[campo], valor)}`);
      }
      if (!renglones.length)
        return {
          texto:
            avisoCuit ??
            `¿Qué dato le cambio a ${actual.name}? Por ejemplo: «el CUIT por 20-42641309-5» o «el teléfono por 3794 123456».`,
        };
      return {
        texto: [
          `Cambios para ${actual.name}:`,
          ...renglones,
          ...(avisoCuit ? [avisoCuit] : []),
          "Tocá «Guardar cambios» o «Revisar en Clientes» para verlo en su ficha.",
        ].join("\n"),
        borrador: {
          tipo: "modificar_cliente",
          customerId: encontrado.uno.id,
          nombre: actual.name,
          cambios,
          antes,
        },
      };
    }
    const encontrado = await this.proveedor(c, pedido.quien);
    if (!("uno" in encontrado))
      return this.repreguntar(
        encontrado,
        "proveedor",
        "proveedor",
        pedido.quien,
      );
    const actual = await this.prisma.supplier.findFirstOrThrow({
      where: { id: encontrado.uno.id, organizationId: c.organizationId },
      select: {
        name: true,
        phone: true,
        email: true,
        contactName: true,
        address: true,
      },
    });
    const mapa: [CampoDeAlta, CampoDeProveedor, string][] = [
      ["nombre", "name", "Nombre"],
      ["telefono", "phone", "Teléfono"],
      ["email", "email", "Email"],
      ["contacto", "contactName", "Contacto"],
      ["direccion", "address", "Dirección"],
    ];
    const cambios: Partial<Record<CampoDeProveedor, string>> = {};
    const antes: Partial<Record<CampoDeProveedor, string | null>> = {};
    const renglones: string[] = [];
    for (const [dato, campo, etiqueta] of mapa) {
      const valor = datos[dato];
      if (!valor || valor === actual[campo]) continue;
      cambios[campo] = valor;
      antes[campo] = actual[campo];
      renglones.push(`• ${etiqueta}: ${flecha(actual[campo], valor)}`);
    }
    // El sistema no permite cambiar el CUIT de un proveedor: se dice.
    const avisoCuitProveedor = datos.documento
      ? "El CUIT de un proveedor no se puede cambiar desde el sistema todavía."
      : null;
    if (!renglones.length)
      return {
        texto:
          [avisoCuit, avisoCuitProveedor].filter(Boolean).join("\n") ||
          `¿Qué dato le cambio a ${actual.name}? Por ejemplo: «el teléfono por 11 5555 4444» o «el contacto es Juan Pérez».`,
      };
    return {
      texto: [
        `Cambios para ${actual.name}:`,
        ...renglones,
        ...(avisoCuitProveedor ? [avisoCuitProveedor] : []),
        "Tocá «Guardar cambios» o «Revisar en Proveedores» para verlo en su ficha.",
      ].join("\n"),
      borrador: {
        tipo: "modificar_proveedor",
        supplierId: encontrado.uno.id,
        nombre: actual.name,
        cambios,
        antes,
      },
    };
  }

  private async borradorDeOfertaNueva(
    c: Contexto,
    nueva: Extract<Interpretacion, { intencion: "crear_oferta" }>,
  ): Promise<Hechos> {
    exigirAlguno(c, ["OFFER_MANAGE"], "crear ofertas");
    const productos: OpcionAsistenteGestion[] = [];
    const sinEncontrar: string[] = [];
    for (const busqueda of nueva.productos) {
      const producto = await this.productoUnico(c, busqueda);
      if ("uno" in producto)
        productos.push({
          id: producto.uno.id,
          nombre: producto.uno.nombre,
          detalle: null,
        });
      else sinEncontrar.push(busqueda);
    }
    return {
      texto: [
        "Te abro la pantalla de Ofertas con la oferta nueva para que la completes y la guardes.",
        sinEncontrar.length
          ? `No pude elegir: ${sinEncontrar.join(", ")} (buscalos ahí).`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
      borrador: {
        tipo: "crear_oferta",
        nombre: nueva.nombre ?? null,
        descuentoPorcentaje: nueva.descuento,
        productos,
      },
    };
  }

  // ── Búsquedas ───────────────────────────────────────────────────────────

  /** Farmacia por nombre (o la elegida), entre las que el usuario puede ver. */
  private async cliente(
    c: Contexto,
    busqueda: string,
  ): Promise<Encontrado<Candidato>> {
    let candidatos: Candidato[];
    // Quien atiende el mostrador, cobra o administra clientes los busca
    // entre todos; un preventista, en su cartera.
    if (
      [
        "PARTY_READ",
        "PARTY_MANAGE",
        "ACCOUNT_READ",
        "SALE_MANAGE",
        "PREVENTA_MANAGE",
      ].some((x) => c.codigos.has(x)) ||
      !c.modulos.preventa
    ) {
      const clientes = await this.prisma.customer.findMany({
        where: { organizationId: c.organizationId, active: true },
        select: { id: true, name: true, document: true, billingTaxId: true },
        take: 10_000,
      });
      candidatos = clientes.map((cl) => ({
        id: cl.id,
        nombre: cl.name,
        detalle: cl.document ?? cl.billingTaxId ?? null,
      }));
    } else {
      // El preventista: su cartera, con las reglas de la preventa.
      const clientes = await this.preventa.clientes(
        c.actorId,
        c.organizationId,
        {},
      );
      candidatos = clientes.map((cl) => ({
        id: cl.id,
        nombre: cl.name,
        detalle: cl.address ?? cl.document ?? null,
      }));
    }
    return elegir(
      c.elegidos.cliente,
      candidatos,
      coincidencias(candidatos, busqueda),
    );
  }

  private async proveedor(
    c: Contexto,
    busqueda: string,
  ): Promise<Encontrado<Candidato>> {
    exigirAlguno(c, ["PAYABLE_READ", "PURCHASE_READ"], "ver proveedores");
    const proveedores = await this.prisma.supplier.findMany({
      where: { organizationId: c.organizationId, active: true },
      select: { id: true, name: true, taxId: true },
    });
    const candidatos = proveedores.map((p) => ({
      id: p.id,
      nombre: p.name,
      detalle: p.taxId,
    }));
    return elegir(
      c.elegidos.proveedor,
      candidatos,
      coincidencias(candidatos, busqueda),
    );
  }

  /** Un producto (el elegido, o el único que coincide). */
  private async productoUnico(
    c: Contexto,
    busqueda: string,
  ): Promise<Encontrado<Candidato>> {
    if (c.elegidos.producto) {
      const elegido = await this.prisma.product.findFirst({
        where: { id: c.elegidos.producto, organizationId: c.organizationId },
        select: { id: true, name: true, presentation: true },
      });
      if (elegido)
        return {
          uno: {
            id: elegido.id,
            nombre: `${elegido.name}${elegido.presentation ? ` ${elegido.presentation}` : ""}`,
          },
        };
    }
    const ids = await this.idsDeProductos(c.organizationId, busqueda);
    if (!ids.length) return { ninguno: true };
    const productos = await this.prisma.product.findMany({
      where: { id: { in: ids.slice(0, 40) }, organizationId: c.organizationId },
      select: { id: true, name: true, presentation: true },
    });
    const ordenados = ordenarProductos(productos, busqueda).map((p) => ({
      id: p.id,
      nombre: `${p.name}${p.presentation ? ` ${p.presentation}` : ""}`,
    }));
    const exacto = ordenados.filter(
      (p) => normalizado(p.nombre) === normalizado(busqueda),
    );
    if (exacto.length === 1) return { uno: exacto[0]! };
    return ordenados.length === 1
      ? { uno: ordenados[0]! }
      : { varios: ordenados };
  }

  /**
   * Productos activos de la droguería que tienen todas las palabras (nombre,
   * marca, laboratorio o droga, sin tildes) o ese código de barras. La misma
   * búsqueda que la preventa.
   */
  /**
   * Prueba la búsqueda tal cual y, si no encuentra nada, sus variantes (en
   * singular, sin unidad ni forma, sólo la marca): «actrones» encuentra los
   * Actron. Devuelve los de la primera que encuentra algo.
   */
  private async idsDeProductos(organizationId: string, texto: string) {
    return (await this.buscarProductos(organizationId, texto)).ids;
  }

  /** Como {@link idsDeProductos}, y con qué variante los encontró. */
  private async buscarProductos(organizationId: string, texto: string) {
    for (const busqueda of busquedasPosibles(texto)) {
      const ids = await this.idsPorTexto(organizationId, busqueda);
      if (ids.length) return { ids, usada: busqueda };
    }
    return { ids: [] as string[], usada: null };
  }

  private async idsPorTexto(organizationId: string, texto: string) {
    const palabras = normalizado(texto)
      .split(" ")
      .filter(Boolean)
      .slice(0, 6)
      .map((palabra) => `%${palabra.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    if (!palabras.length) return [];
    const codigo = texto.trim();
    const filas = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM "Product" p
      LEFT JOIN "Laboratory" l ON l.id = p."laboratoryId"
      WHERE p."organizationId" = ${organizationId}::uuid
        AND p.active = true
        AND (
          (${Prisma.join(
            palabras.map(
              (patron) =>
                Prisma.sql`translate(lower(coalesce(p.name, '') || ' ' || coalesce(p.presentation, '') || ' ' || coalesce(p.brand, '') || ' ' || coalesce(l.name, '') || ' ' || coalesce(p."activeIngredient", '')), ${CON_TILDE}, ${SIN_TILDE}) LIKE ${patron}`,
            ),
            " AND ",
          )})
          OR EXISTS (
            SELECT 1 FROM "ProductBarcode" b
            WHERE b."organizationId" = p."organizationId"
              AND b."productId" = p.id
              AND b.code = ${codigo}
          )
        )
      ORDER BY length(p.name), p.name
      LIMIT 200`;
    return filas.map((f) => f.id);
  }

  private async facturasConSaldo(
    c: Contexto,
    branchId: string,
    supplierId: string,
  ) {
    const facturas = [];
    for (let pagina = 1; pagina <= 5; pagina++) {
      const lista = await this.proveedores.list(
        c.actorId,
        c.organizationId,
        branchId,
        {
          supplierId,
          payment: "OPEN",
          page: String(pagina),
        },
      );
      facturas.push(...lista.items);
      if (pagina >= lista.pages) break;
    }
    return facturas.map((f) => ({
      id: f.id,
      nombre: `${f.documentType} ${f.pointOfSale}-${f.documentNumber}`,
      detalle: `saldo ${pesos(f.balanceMinor)}${f.nextDueOn ? `, vence ${fechaCorta(f.nextDueOn)}` : ""}`,
      balanceMinor: f.balanceMinor,
      nextDueOn: f.nextDueOn,
    }));
  }

  private repreguntar(
    encontrado: Exclude<Encontrado<Candidato>, { uno: Candidato }>,
    campo: EleccionAsistenteGestion["campo"],
    que: string,
    busqueda: string,
  ): Hechos {
    if ("ninguno" in encontrado)
      return { texto: `No encontré ${articulo(que)} ${que} «${busqueda}».` };
    const opciones = encontrado.varios.slice(0, OPCIONES);
    return {
      texto: `Encontré ${encontrado.varios.length} con «${busqueda}». ¿Cuál es?${encontrado.varios.length > OPCIONES ? " Si no está, escribí el nombre más completo." : ""}`,
      elegir: opciones.map((o) => ({
        campo,
        id: o.id,
        texto: o.detalle ? `${o.nombre} (${o.detalle})` : o.nombre,
      })),
    };
  }

  // ── Permisos y límites ──────────────────────────────────────────────────

  /**
   * «¿Cómo hago…?»: lo que dice la guía del sistema sobre eso (la IA lo
   * redacta con esos datos) y el botón para ir a la pantalla. Si la guía no
   * lo tiene, queda anotado para que la droguería se lo enseñe.
   */
  private async comoHago(c: Contexto, tema: string): Promise<Hechos> {
    const secciones = seccionesParaLaPregunta(tema, 2, c.modulos);
    if (!secciones.length) {
      await this.anotarSinRespuesta(c.organizationId, c.actorId, tema);
      return {
        texto: [
          `No tengo una guía sobre «${tema}». Le pasé la pregunta a quien administra la empresa para que me la enseñe.`,
          `Las pantallas de la gestión son: ${[
            ...new Set(
              GUIA_DEL_SISTEMA.filter(
                (s) => !s.modulo || c.modulos[s.modulo],
              ).map((s) => s.pantalla),
            ),
          ].join(", ")}.`,
        ].join("\n"),
      };
    }
    const texto = secciones.map((s) => s.texto).join("\n\n");
    const ir = secciones[0]!.ir;
    return { texto, datos: texto, ...(ir ? { irA: ir } : {}) };
  }

  /**
   * Una pregunta que no supo contestar: queda en la lista para que la
   * droguería le enseñe la respuesta (como en el chat del catálogo). La misma
   * pregunta sin resolver no se repite.
   */
  private async anotarSinRespuesta(
    organizationId: string,
    actorId: string,
    pregunta: string,
  ) {
    const question = pregunta.replace(/\s+/g, " ").trim().slice(0, 1000);
    if (question.length < 3) return;
    const repetida = await this.prisma.asistenteGestionPregunta.findFirst({
      where: { organizationId, resolvedAt: null, question },
      select: { id: true },
    });
    if (!repetida)
      await this.prisma.asistenteGestionPregunta.create({
        data: { organizationId, question, askedById: actorId },
      });
  }

  // ── Lo que aprende ──────────────────────────────────────────────────────

  /** Lo que le enseñaron y lo que no supo contestar (quien administra). */
  async aprendizaje(actorId: string, organizationId: string) {
    const codigos = await this.codigos(actorId, organizationId);
    if (!codigos.has("ORGANIZATION_MANAGE"))
      throw new ForbiddenException(
        "Sólo quien administra la empresa le enseña al asistente.",
      );
    const [respuestas, sinResponder] = await Promise.all([
      this.prisma.asistenteGestionRespuesta.findMany({
        where: { organizationId },
        orderBy: [{ active: "desc" }, { createdAt: "desc" }],
        take: 200,
      }),
      this.prisma.asistenteGestionPregunta.findMany({
        where: { organizationId, resolvedAt: null },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);
    return {
      respuestas: respuestas.map((r) => ({
        id: r.id,
        question: r.question,
        answer: r.answer,
        active: r.active,
        uses: r.uses,
      })),
      sinResponder: sinResponder.map((p) => ({
        id: p.id,
        question: p.question,
        createdAt: p.createdAt.toISOString(),
      })),
    };
  }

  /** Enseñarle una respuesta (y sacar de la lista la pregunta que la originó). */
  async ensenar(
    actorId: string,
    organizationId: string,
    nueva: { question: string; answer: string; fromQuestionId?: string },
  ) {
    await this.aprendizaje(actorId, organizationId);
    const question = nueva.question.replace(/\s+/g, " ").trim();
    const answer = nueva.answer.trim();
    if (question.length < 3 || question.length > 300)
      throw new BadRequestException("La pregunta va de 3 a 300 letras.");
    if (answer.length < 2 || answer.length > 1000)
      throw new BadRequestException("La respuesta va de 2 a 1000 letras.");
    const activas = await this.prisma.asistenteGestionRespuesta.count({
      where: { organizationId, active: true },
    });
    if (activas >= 60)
      throw new BadRequestException(
        "El asistente puede tener hasta 60 respuestas. Quitá alguna para agregar otra.",
      );
    return this.prisma.$transaction(async (tx) => {
      const creada = await tx.asistenteGestionRespuesta.create({
        data: { organizationId, question, answer, createdById: actorId },
      });
      if (nueva.fromQuestionId)
        await tx.asistenteGestionPregunta.updateMany({
          where: { id: nueva.fromQuestionId, organizationId },
          data: { resolvedAt: new Date() },
        });
      return { id: creada.id };
    });
  }

  /** Cambiar, apagar o prender una respuesta enseñada. */
  async cambiarRespuesta(
    actorId: string,
    organizationId: string,
    id: string,
    cambio: { question?: string; answer?: string; active?: boolean },
  ) {
    await this.aprendizaje(actorId, organizationId);
    const actual = await this.prisma.asistenteGestionRespuesta.findFirst({
      where: { id, organizationId },
    });
    if (!actual) throw new NotFoundException("No encontré esa respuesta.");
    await this.prisma.asistenteGestionRespuesta.update({
      where: { id },
      data: {
        ...(cambio.question !== undefined
          ? {
              question: cambio.question
                .replace(/\s+/g, " ")
                .trim()
                .slice(0, 300),
            }
          : {}),
        ...(cambio.answer !== undefined
          ? { answer: cambio.answer.trim().slice(0, 1000) }
          : {}),
        ...(cambio.active !== undefined ? { active: cambio.active } : {}),
      },
    });
    return { id };
  }

  /** Sacar una pregunta de «sin respuesta» sin enseñar nada. */
  async descartarPregunta(actorId: string, organizationId: string, id: string) {
    await this.aprendizaje(actorId, organizationId);
    await this.prisma.asistenteGestionPregunta.updateMany({
      where: { id, organizationId, resolvedAt: null },
      data: { resolvedAt: new Date() },
    });
    return { id };
  }

  /**
   * Los permisos del usuario en la farmacia, vacíos si no puede usar el
   * asistente: sin membresía activa o con sólo el acceso del contador
   * (SISTEMA-151: el contador ve Finanzas y nada más, tampoco la IA).
   */
  private async codigos(actorId: string, organizationId: string) {
    const { codigos, soloContador } = await this.membresia(
      actorId,
      organizationId,
    );
    return soloContador ? new Set<string>() : codigos;
  }

  private async membresia(actorId: string, organizationId: string) {
    const membresia = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      select: {
        active: true,
        roles: {
          select: {
            role: {
              select: {
                code: true,
                permissions: {
                  select: { permission: { select: { code: true } } },
                },
              },
            },
          },
        },
      },
    });
    const roles = membresia?.active ? membresia.roles : [];
    return {
      codigos: new Set(
        roles.flatMap(({ role }) =>
          role.permissions.map(({ permission }) => permission.code),
        ),
      ),
      soloContador:
        roles.length > 0 &&
        roles.every(({ role }) => CODIGOS_ROL_CONTADOR.includes(role.code)),
    };
  }

  private async exigirSucursal(
    actorId: string,
    organizationId: string,
    branchId: string,
  ) {
    const asignada = await this.prisma.userBranch.findFirst({
      where: {
        userId: actorId,
        branchId,
        branch: { organizationId, active: true, deletedAt: null },
      },
      select: { branchId: true },
    });
    if (!asignada)
      throw new ForbiddenException("No tenés acceso a esa sucursal.");
  }

  private contarMensaje(actorId: string) {
    const ahora = Date.now();
    const recientes = (this.recientes.get(actorId) ?? []).filter(
      (t) => ahora - t < 60_000,
    );
    if (recientes.length >= MENSAJES_POR_MINUTO)
      throw new BadRequestException(
        "Mandaste muchos mensajes seguidos. Esperá un momento y volvé a intentarlo.",
      );
    recientes.push(ahora);
    this.recientes.set(actorId, recientes);
  }

  private async nombreDelUsuario(actorId: string, organizationId: string) {
    const membresia = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      select: { displayName: true, user: { select: { email: true } } },
    });
    return (
      membresia?.displayName ||
      membresia?.user.email.split("@")[0] ||
      "el usuario"
    );
  }
}

// ── Ayudas ──────────────────────────────────────────────────────────────────

/** El estado de una compra, como en la pantalla Compras. */
const ESTADO_DE_COMPRA = (p: { status: string; closedAt?: unknown }) =>
  p.closedAt
    ? "saldo cerrado"
    : ({
        ORDERED: "pendiente de recepción",
        PARTIALLY_RECEIVED: "recibida parcialmente",
        RECEIVED: "recibida",
        CANCELLED: "cancelada",
        DRAFT: "borrador",
      }[p.status] ?? p.status.toLowerCase());

const COBRO: Record<string, string> = {
  PAGADO: "Pagado",
  PARCIAL: "Pago parcial",
  SIN_PAGO: "Sin pagar",
};

const MEDIO: Record<string, string> = {
  CASH: "efectivo",
  TRANSFER: "transferencia",
  CARD: "tarjeta",
  ACCOUNT: "cuenta corriente",
  OTHER: "otro",
  MERCADO_PAGO: "Mercado Pago",
};

/** Tipos de comprobante de ARCA. */

function mensajeDe(error: HttpException) {
  const respuesta = error.getResponse();
  if (typeof respuesta === "string") return respuesta;
  const mensaje = (respuesta as { message?: string | string[] }).message;
  return Array.isArray(mensaje)
    ? mensaje.join(", ")
    : (mensaje ?? error.message);
}

/**
 * Las pestañas de la última pregunta de Reportes de la charla, para «¿y en
 * los últimos 60 días?» (SISTEMA-137).
 */
function temasDeLaCharla(charla: readonly TurnoAsistenteGestion[]) {
  for (const turno of [...charla].reverse()) {
    if (turno.quien !== "usuario") continue;
    const temas = temasPorReglas(turno.texto);
    if (temas.length) return temas;
  }
  return [];
}

/** Los filtros de Reportes para un período: todas las sucursales del usuario. */
const filtrosDe = (rango: RangoDeReporte) => ({
  from: rango.desde,
  to: rango.hasta,
  branchId: ALL_BRANCHES,
  comparison: "previous" as const,
});

/** Estados de cada lista de pedidos, para filtrar «¿qué pedidos…?». */
const ESTADOS_DEL_CATALOGO = new Set<string>([
  "RECEIVED",
  "CONFIRMED",
  "REJECTED",
  "DELIVERED",
  "CANCELLED",
]);
const ESTADOS_DE_PREVENTA = new Set<string>([
  "PENDING",
  "IN_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);

function exigirAlguno(c: Contexto, codigos: string[], para: string) {
  if (!codigos.some((codigo) => c.codigos.has(codigo)))
    throw new ForbiddenException(`hace falta el permiso para ${para}.`);
}

function exigirSucursalElegida(c: Contexto) {
  if (!c.branchId)
    throw new BadRequestException("Elegí una sucursal para operar.");
  return c.branchId;
}

/** "1/12/2026, 00:28" en hora de Argentina (como el Historial de ventas). */
const fechaYHora = (fecha: Date) =>
  fecha.toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

/** Toma pedidos de preventa (con el módulo prendido). */
const puedeVender = (c: Contexto) =>
  c.modulos.preventa &&
  (c.codigos.has("PREVENTA_SELL") || c.codigos.has("PREVENTA_MANAGE"));

/** Ve pedidos de preventa (vende, reparte o administra). */
const accedePreventa = (c: Contexto) =>
  ["PREVENTA_SELL", "PREVENTA_DELIVER", "PREVENTA_MANAGE"].some((x) =>
    c.codigos.has(x),
  );

const articulo = (que: string) => (que === "oferta" ? "una" : "un");

/** La lista protegida de farmacia: el precio de venta al público. */
const PRECIO_GENERAL = "Precio general";

/** Lo que se lee de la farmacia para el asistente: habilitación y módulos. */
const SELECCION_DE_LA_FARMACIA = {
  iaGestionEnabled: true,
  asistenteGestionActivo: true,
  catalogEnabled: true,
  preventaEnabled: true,
  pointsEnabled: true,
  juegosEnabled: true,
  modulosApagados: true,
  rubro: true,
} as const;

const modulosDe = (o: {
  catalogEnabled: boolean;
  preventaEnabled: boolean;
  pointsEnabled: boolean;
  juegosEnabled: boolean;
  modulosApagados: string[];
  rubro: Rubro;
}): ModulosDeLaFarmacia => {
  const noTiene = modulosQueNoTiene(o);
  return {
    catalogo: o.catalogEnabled,
    preventa: o.preventaEnabled,
    puntos: o.pointsEnabled,
    juegos: o.juegosEnabled,
    ofertas: !noTiene.includes("OFERTAS"),
    compras: !noTiene.includes("COMPRAS"),
    mascotas: !noTiene.includes("MASCOTAS"),
    optica: !noTiene.includes("OPTICA"),
    seguimientos: !noTiene.includes("SEGUIMIENTOS"),
    transferencias: !noTiene.includes("TRANSFERENCIAS"),
    finanzas: !noTiene.includes("FINANZAS"),
  };
};

/**
 * Número de un pedido como lo muestra la gestión: los de preventa «P-00007»
 * (lib/preventa.ts) y los del catálogo «000007» (lib/catalogo-online.ts).
 */
const numeroDelPedido = (origen: "catalogo" | "preventa", numero: number) =>
  origen === "preventa"
    ? `P-${String(numero).padStart(5, "0")}`
    : String(numero).padStart(6, "0");

type BorradorDeVenta = Extract<
  BorradorAsistenteGestion,
  { tipo: "crear_venta" }
>;

/** El elegido en una repregunta, o lo que se encontró por nombre. */
function elegir<T extends Candidato>(
  elegidoId: string | undefined,
  todos: readonly T[],
  encontrados: readonly T[],
): Encontrado<T> {
  const elegido = elegidoId ? todos.find((t) => t.id === elegidoId) : undefined;
  if (elegido) return { uno: elegido };
  if (encontrados.length === 1) return { uno: encontrados[0]! };
  return encontrados.length ? { varios: [...encontrados] } : { ninguno: true };
}

/**
 * Los productos que mejor coinciden primero: los que tienen en el nombre
 * todas las palabras de la búsqueda, y entre ellos los de nombre más corto
 * («ibuprofeno 400» antes que «ibuprofeno 400 suspensión pediátrica»).
 */
export function ordenarProductos<
  T extends { name: string; presentation: string | null },
>(productos: readonly T[], busqueda: string): T[] {
  const palabras = normalizado(busqueda).split(" ").filter(Boolean);
  const puntaje = (p: T) => {
    const nombre = normalizado(`${p.name} ${p.presentation ?? ""}`);
    return palabras.filter((palabra) => nombre.includes(palabra)).length;
  };
  return [...productos].sort(
    (a, b) =>
      puntaje(b) - puntaje(a) ||
      a.name.length - b.name.length ||
      a.name.localeCompare(b.name),
  );
}
