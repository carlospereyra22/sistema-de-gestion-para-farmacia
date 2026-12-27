/**
 * Asistente con IA de la gestión (SISTEMA-135, de DRO-46 de la droguería).
 * La IA entiende el mensaje, el
 * sistema busca los datos y, si es una operación, devuelve un borrador: nada
 * se registra hasta que el usuario lo confirma, y la confirmación usa los
 * mismos endpoints que la pantalla manual.
 */

/** Un mensaje de la charla del panel (la charla no se guarda en la base). */
export type TurnoAsistenteGestion = {
  quien: "usuario" | "asistente";
  texto: string;
};

/** Lo que el usuario eligió de una repregunta ("¿cuál de estos clientes?"). */
export type ElegidosAsistenteGestion = {
  cliente?: string;
  proveedor?: string;
  producto?: string;
  oferta?: string;
};

export type PedidoAlAsistenteGestion = {
  mensaje: string;
  /** Los últimos turnos, del más viejo al más nuevo. */
  charla?: TurnoAsistenteGestion[];
  /** Sucursal en la que se trabaja: cobros y pagos son por sucursal. */
  branchId?: string;
  elegidos?: ElegidosAsistenteGestion;
};

/** Una opción para elegir: cliente, producto, factura... */
export type OpcionAsistenteGestion = {
  id: string;
  nombre: string;
  /** Lo que ayuda a distinguirla: presentación, CUIT, saldo. */
  detalle: string | null;
};

/** Botón de repregunta: vuelve a mandar el mensaje con lo elegido. */
export type EleccionAsistenteGestion = {
  campo: keyof ElegidosAsistenteGestion;
  id: string;
  texto: string;
};

export type RenglonBorradorPedido = {
  /** Lo que escribió el usuario ("ibuprofeno 400"). */
  busqueda: string;
  cantidad: number;
  /** El producto elegido; null si hay que elegirlo entre las opciones. */
  productId: string | null;
  opciones: OpcionAsistenteGestion[];
};

/**
 * Mover stock desde un archivo: «Ajustar» un lote que ya existe (sumar o
 * sacar) o «Recibir» en un lote nuevo, como en Inventario.
 */
export type ModoIngresoStock = "ajuste" | "recepcion";

/** Si el ajuste suma o saca unidades (DRO-47). */
export type DireccionDeAjuste = "sumar" | "sacar";

export type RenglonIngresoStock = {
  /** Lo que decía el archivo («apitena 5 mg x 60» o el código). */
  busqueda: string;
  cantidad: number;
  /** null si hay que elegirlo entre las opciones. */
  productId: string | null;
  opciones: OpcionAsistenteGestion[];
  /** Ajuste: el lote elegido (null: hay que elegirlo). */
  lotId: string | null;
  /** Recepción: lo que trajo el archivo. */
  lote: string | null;
  /** AAAA-MM-DD. */
  vence: string | null;
  costoMinor: string | null;
};

/**
 * Lo que el asistente leyó de un archivo para mover stock (DRO-47): se abre
 * Inventario, la pantalla de siempre, con el primero cargado en «Ajustar» o
 * «Recibir»; al registrarlo pasa al siguiente. El asistente no registra nada.
 */
export type ColaDeInventarioAsistente = {
  modo: ModoIngresoStock;
  /** Ajuste: si suma o saca. La recepción siempre suma. */
  direccion: DireccionDeAjuste;
  /** Motivo del ajuste (se puede cambiar en Inventario). */
  motivo: string;
  renglones: {
    /** null: el producto se elige en Inventario (había varios parecidos). */
    productId: string | null;
    /** Nombre del producto, o lo que decía el archivo si no se eligió. */
    nombre: string;
    cantidad: number;
    /** Ajuste: el lote, si se sabe cuál es. */
    lotId: string | null;
    /**
     * Ajuste: los lotes del producto en la sucursal, para elegir en el chat
     * (para restar, sólo los que tienen unidades).
     */
    lotes: {
      id: string;
      numero: string;
      /** AAAA-MM-DD. */
      vence: string | null;
      stock: number;
    }[];
    /**
     * Va como recepción en un lote nuevo aunque la lista sea un ajuste: no
     * tiene lotes o el usuario eligió «Lote nuevo» en el chat.
     */
    nuevo: boolean;
    /** No lleva lote o no vence (SISTEMA-183): no se pregunta. */
    sinLote?: boolean;
    sinVencimiento?: boolean;
    /** Recepción: número de lote, vencimiento (AAAA-MM-DD) y costo. */
    lote: string | null;
    vence: string | null;
    costoMinor: string | null;
  }[];
};

export type MedioCobroAsistente = "CASH" | "TRANSFER" | "CARD";

/** Renglones de una venta o un pedido de preventa armados por el asistente. */
type ArmadoDelAsistente = {
  renglones: RenglonBorradorPedido[];
  /** Lo que no se encontró en el catálogo. */
  noEncontrados: string[];
  /** Lo que está pero sin stock: no se carga (pedido del usuario). */
  sinStock: string[];
};
export type MedioPagoAsistente = "CASH" | "TRANSFER" | "CHECK" | "OTHER";
export type AccionOfertaAsistente =
  "publicar" | "pausar" | "reanudar" | "finalizar";

/** Los datos de un cliente que se pueden cambiar (los de la ficha de alta). */
export type CampoDeCliente =
  | "name"
  | "billingName"
  | "billingTaxId"
  | "billingVatCondition"
  | "billingAddress"
  | "billingCity"
  | "billingProvince"
  | "billingEmail"
  | "billingPhone";

/** Los datos de un proveedor que se pueden cambiar (el CUIT no). */
export type CampoDeProveedor =
  "name" | "phone" | "email" | "contactName" | "address";

export type BorradorAsistenteGestion =
  | ({
      /**
       * Venta de mostrador (SISTEMA-135): se abre Ventas con el carrito
       * cargado; el cobro, la caja y la factura se hacen ahí, como siempre.
       */
      tipo: "crear_venta";
      /** El cliente, si se nombró. */
      customerId: string | null;
      customerName: string | null;
    } & ArmadoDelAsistente)
  | ({
      /** Pedido de preventa (sólo con el módulo Preventa): abre «Nuevo pedido». */
      tipo: "crear_pedido";
      customerId: string;
      customerName: string;
    } & ArmadoDelAsistente)
  | {
      /** Cobro de la cuenta corriente de un cliente. */
      tipo: "cobrar_cliente";
      customerId: string;
      customerName: string;
      /** Saldo de la cuenta corriente (centavos); null sin permiso para verlo. */
      saldoMinor: string | null;
      /** Lo que dijo el usuario (centavos); null si no lo dijo. */
      amountMinor: string | null;
      method: MedioCobroAsistente;
      /** Cajas abiertas de la sucursal (el cobro en efectivo entra en una). */
      cajas: {
        id: string;
        nombre: string;
        cashRegisterId: string;
        openedByCurrentUser: boolean;
      }[];
      /** La sucursal exige una caja abierta para cobrar. */
      requiereCaja: boolean;
    }
  | {
      tipo: "pagar_proveedor";
      supplierId: string;
      supplierName: string;
      /** Facturas con saldo, la que vence primero arriba. */
      facturas: (OpcionAsistenteGestion & {
        balanceMinor: string;
        nextDueOn: string | null;
      })[];
      invoiceId: string | null;
      amountMinor: string | null;
      method: MedioPagoAsistente;
    }
  | {
      tipo: "cambiar_precio";
      productId: string;
      productName: string;
      /**
       * Las listas donde se puede cambiar (SISTEMA-135): el Precio general
       * sólo si el producto tiene precio manual (con PVP del padrón no va).
       */
      listas: {
        id: string;
        name: string;
        /** Precio general: se cambia como en el editor de Productos. */
        general: boolean;
        amountMinor: string | null;
      }[];
      priceListId: string;
      amountMinor: string | null;
    }
  | {
      tipo: "cambiar_oferta";
      offerId: string;
      offerName: string;
      /** Estado actual de la oferta (DRAFT, ACTIVE, PAUSED...). */
      estado: string;
      accion: AccionOfertaAsistente;
    }
  | {
      /** Alta de un cliente con los datos que dio en la charla. */
      tipo: "crear_cliente";
      nombre: string;
      /** CUIT o DNI. */
      documento: string | null;
      razonSocial: string | null;
      condicionIva: string | null;
      direccion: string | null;
      ciudad: string | null;
      provincia: string | null;
      email: string | null;
      telefono: string | null;
      /** Clientes que ya existen con un nombre parecido (para no duplicar). */
      parecidos: string[];
    }
  | {
      tipo: "crear_proveedor";
      nombre: string;
      documento: string | null;
      telefono: string | null;
      email: string | null;
      contacto: string | null;
      direccion: string | null;
      parecidos: string[];
    }
  | {
      /** Cambiar datos de un cliente que ya existe (sólo lo que cambia). */
      tipo: "modificar_cliente";
      customerId: string;
      nombre: string;
      cambios: Partial<Record<CampoDeCliente, string>>;
      /** Cómo estaba cada dato que cambia (null: vacío). */
      antes: Partial<Record<CampoDeCliente, string | null>>;
    }
  | {
      tipo: "modificar_proveedor";
      supplierId: string;
      nombre: string;
      cambios: Partial<Record<CampoDeProveedor, string>>;
      antes: Partial<Record<CampoDeProveedor, string | null>>;
    }
  | {
      tipo: "crear_oferta";
      /** Se abre la pantalla de Ofertas con esto cargado. */
      nombre: string | null;
      descuentoPorcentaje: number | null;
      productos: OpcionAsistenteGestion[];
    };

/** Pantallas de la gestión a las que el asistente puede llevar. */
export type PantallaDelAsistente =
  | "Ventas"
  | "Caja"
  | "Preventa"
  | "Pedidos"
  | "Ofertas"
  | "Productos"
  | "Cuentas corrientes"
  | "Cuentas por pagar"
  | "Listas de precios"
  | "Clientes"
  | "Proveedores"
  | "Inventario"
  | "Compras"
  | "Reportes";

export type RespuestaAsistenteGestion = {
  texto: string;
  /** Repregunta: el usuario elige una opción y se vuelve a mandar el mensaje. */
  elegir?: EleccionAsistenteGestion[];
  /** Una operación lista para revisar y confirmar. */
  borrador?: BorradorAsistenteGestion;
  /** Pedidos nombrados en la respuesta: se abren con sus comprobantes. */
  pedidos?: { id: string; numero: string }[];
  /** Pantalla donde ver más de lo que se consultó (botón "Ir a …"). */
  irA?: PantallaDelAsistente;
  /**
   * Factura de proveedor subida (DRO-46): se abre Compras → Nueva compra con
   * el archivo en el importador de siempre y, si se reconoció, el proveedor.
   */
  abrirCompra?: {
    supplierId: string | null;
    supplierName: string | null;
    /**
     * Una compra en TXT o CSV (el importador lee Excel y PDF): los productos
     * reconocidos, para abrir Nueva compra con esos renglones.
     */
    renglones?: {
      productId: string;
      nombre: string;
      cantidad: number;
      costoMinor: string | null;
      /** Para el segundo paso (recibir): lote y vencimiento (AAAA-MM-DD). */
      lote: string | null;
      vence: string | null;
    }[];
  };
  /** Lista de un cliente en un archivo: ¿va como venta o como pedido de preventa? */
  preguntarUso?: boolean;
  /** Mercadería para sumar al stock: ¿es un ajuste o una recepción? */
  preguntarIngreso?: boolean;
  /** Ajuste de stock: ¿se suma o se saca? (DRO-47, botones «Sumar» y «Sacar»). */
  preguntarDireccion?: boolean;
  /** Mover stock: se abre Inventario con esto cargado (DRO-47). */
  abrirInventario?: ColaDeInventarioAsistente;
  /** Falta un dato (el cliente): el archivo queda adjunto para el próximo mensaje. */
  reintentarConArchivo?: boolean;
  /**
   * Una compra o un movimiento de stock escritos en el chat (SISTEMA-137): los
   * renglones armados como archivo de texto, para que los botones de la
   * respuesta («Ajuste», «Sumar»…) lo vuelvan a leer igual que un archivo
   * subido.
   */
  archivoDeTexto?: { nombre: string; contenido: string };
  /** Si entendió la IA (false: no hay IA configurada o no contestó). */
  conIa: boolean;
};

/** Lo que acompaña a un archivo subido al asistente. */
export type ArchivoAlAsistenteGestion = {
  nombre: string;
  mensaje?: string;
  branchId?: string;
  /** La respuesta a «¿venta o pedido de preventa?». */
  uso?: "venta" | "pedido";
  /** El cliente elegido en una repregunta. */
  cliente?: string;
  /** La respuesta a «¿ajuste o recepción?» (mercadería para el stock). */
  ingreso?: ModoIngresoStock;
  /** La respuesta a «¿sumar o sacar?» (DRO-47). */
  direccion?: DireccionDeAjuste;
};

export type EstadoAsistenteGestion = {
  /** El superadmin habilitó la IA de la gestión para esta farmacia. */
  habilitado: boolean;
  /** La farmacia lo prendió. */
  activo: boolean;
  /** El servidor tiene un servicio de IA configurado. */
  iaConfigurada: boolean;
  /** Quien pregunta puede prenderlo o apagarlo (ORGANIZATION_MANAGE). */
  puedeCambiar: boolean;
};
