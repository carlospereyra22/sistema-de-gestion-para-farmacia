import {
  ArrowLeftRight,
  BookOpenText,
  CalendarDays,
  CircleHelp,
  Flag,
  Info,
  List,
  NotebookTabs,
  Pencil,
  QrCode,
  ReceiptText,
  ShoppingCart,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { CashRegisterIcon } from "../cash-register-icon";
import {
  CIERRE_DE_EJEMPLO,
  COBRO_MP_DE_EJEMPLO,
  cuentasDelCierre,
  enPesos,
  estadosDelMes,
  LIQUIDACION_DE_EJEMPLO,
  LUGARES,
  MES_DE_EJEMPLO,
  netoDeLaLiquidacion,
  netoDelCobroMp,
  saldosDelMes,
  type Lugar,
} from "../lib/guia-finanzas";
import {
  Cascada,
  Destinos,
  Embudo,
  Figura,
  RenglonExplicado,
} from "./guia-graficos";
import {
  DosColumnas,
  DosListas,
  Ejemplo,
  EnPantalla,
  Glosario,
  Guia,
  Lista,
  Nota,
  Pasos,
  Preguntas,
  Subtitulo,
  TablaGuia,
  Texto,
  type ParteDeGuia,
} from "./guia-piezas";

/**
 * Guía de Tesorería (SISTEMA-191), para quien nunca usó una. Si cambia algo de
 * Tesorería, se actualiza acá (docs/FINANZAS.md).
 */

export type DestinoTesoreria =
  "cuentas" | "movimientos" | "cierres" | "mercado-pago";

const LUGARES_EN_ORDEN: Lugar[] = ["CAJA", "BANCO", "TARJETAS"];

/** Entrada en verde y con +, salida en rojo y con −: nunca sólo el color. */
function Cambio({ importe }: { importe?: bigint }) {
  if (!importe) return null;
  return (
    <span
      className={`block text-sm leading-5 ${importe < 0n ? "text-rose-700" : "text-emerald-700"}`}
    >
      {importe < 0n ? "− " : "+ "}
      {enPesos(importe < 0n ? -importe : importe)}
    </span>
  );
}

export default function GuiaTesoreria({
  onIr,
}: {
  onIr: (pestana: DestinoTesoreria) => void;
}) {
  const saldos = saldosDelMes();
  const ultimo = saldos[saldos.length - 1]!;
  const mes = estadosDelMes();
  const cierre = cuentasDelCierre();

  const partes: ParteDeGuia[] = [
    {
      titulo: "Primero, entenderla",
      detalle: "Qué es, un mes de ejemplo y cómo empezar.",
      secciones: [
        {
          id: "tesoreria-que-es",
          titulo: "Qué es Tesorería",
          icono: <Info size={18} />,
          enBreve:
            "Tesorería te muestra cuánta plata hay, en qué cuenta está y por qué cambió. Casi todo se anota solo.",
          contenido: (
            <>
              <Texto>
                La plata de un negocio nunca está en un solo lugar: hay efectivo
                en la caja, algo en el banco, algo en Mercado Pago y ventas con
                tarjeta que todavía no te depositaron. Acá se ve todo junto.
              </Texto>
              <Figura titulo="De dónde sale lo que muestra Tesorería">
                <Embudo
                  desde={[
                    {
                      titulo: "Ventas",
                      detalle: "Lo que cobrás, con cada medio de pago",
                      icono: <ShoppingCart size={16} />,
                    },
                    {
                      titulo: "Caja",
                      detalle: "Ingresos, gastos y cierres",
                      icono: <CashRegisterIcon size={16} />,
                    },
                    {
                      titulo: "Cuentas corrientes",
                      detalle: "Lo que pagan los clientes que debían",
                      icono: <NotebookTabs size={16} />,
                    },
                    {
                      titulo: "Cuentas por pagar",
                      detalle: "Lo que les pagás a los proveedores",
                      icono: <ReceiptText size={16} />,
                    },
                  ]}
                  centro={{
                    titulo: "Tesorería",
                    detalle: "Junta todo solo, sin cargarlo de nuevo",
                    icono: <Wallet size={16} />,
                  }}
                  hacia={[
                    {
                      titulo: "Cuánta plata hay",
                      detalle: "En total y por cuenta",
                    },
                    {
                      titulo: "Dónde está",
                      detalle: "Caja, banco, billetera o tarjeta",
                    },
                    {
                      titulo: "Por qué cambió",
                      detalle: "Cada entrada y cada salida, con su motivo",
                    },
                  ]}
                />
              </Figura>
              <Subtitulo>Cada cuenta es un bolsillo</Subtitulo>
              <Texto>
                A cada lugar donde hay plata lo llamamos <strong>cuenta</strong>
                . Cuando cobrás, la plata va sola a la cuenta que corresponde
                según cómo te pagaron:
              </Texto>
              <Figura titulo="El camino de cada cobro">
                <Destinos
                  filas={[
                    { de: "Efectivo", a: "La caja donde cobraste" },
                    { de: "Transferencia o cheque", a: "Banco" },
                    {
                      de: "Débito o crédito",
                      a: "Tarjetas a acreditar",
                      nota: "Queda ahí hasta que la tarjeta te deposita",
                    },
                    { de: "QR de Mercado Pago", a: "Billetera / QR" },
                    {
                      de: "Efectivo sin caja",
                      a: "Efectivo fuera de caja",
                      nota: "Por ejemplo, lo que cobra un preventista",
                    },
                  ]}
                />
              </Figura>
              <Subtitulo>Qué se anota solo y qué cargás vos</Subtitulo>
              <DosListas
                listas={[
                  {
                    titulo: "Se anota solo",
                    icono: <Sparkles size={15} />,
                    items: [
                      "Los cobros de ventas y de pedidos.",
                      "Lo que pagan los clientes con cuenta corriente.",
                      "Los pagos a proveedores.",
                      "Los movimientos, faltantes y sobrantes de caja.",
                      "Las devoluciones, las anulaciones y lo que descuenta Mercado Pago.",
                    ],
                  },
                  {
                    titulo: "Lo cargás vos",
                    icono: <Pencil size={15} />,
                    items: [
                      "Lo que ya había en cada cuenta al empezar.",
                      "Los gastos que pagás desde el banco: luz, alquiler, sueldos.",
                      "Los pases de plata de una cuenta a otra.",
                      "La plata que sacás de la caja después de cerrarla.",
                      "El depósito que te hace la tarjeta.",
                    ],
                  },
                ]}
              />
              <Nota tono="cuidado">
                no cargues a mano algo que ya registraste en otra pantalla. Si
                cobraste en Ventas y además hacés un ingreso en Tesorería, esa
                plata queda contada dos veces.
              </Nota>
              <Nota>
                una venta en cuenta corriente no aparece en Tesorería, porque
                todavía no entró plata. Aparece el día que el cliente paga.
              </Nota>
            </>
          ),
        },
        {
          id: "tesoreria-ejemplo",
          titulo: "Un mes de ejemplo, día por día",
          icono: <CalendarDays size={18} />,
          enBreve:
            "Vender no siempre es cobrar, y comprar no siempre es pagar. La plata se mueve recién cuando se cobra o se paga.",
          contenido: (
            <>
              <Texto>
                Para ver todo en acción, un negocio cualquiera con una caja, un
                banco y ventas con tarjeta. No hace falta entender cada botón
                todavía: mirá cómo se mueve la plata. Cada renglón muestra qué
                pasó, dónde se cargó y{" "}
                <strong>cuánto quedó en cada cuenta</strong>.
              </Texto>
              <TablaGuia
                etiqueta="Un mes de ejemplo en Tesorería"
                columnas={[
                  { titulo: "Día" },
                  { titulo: "Qué pasó", obvia: true },
                  ...LUGARES_EN_ORDEN.map((lugar) => ({
                    titulo: LUGARES[lugar],
                    derecha: true,
                  })),
                ]}
                filas={[
                  ...MES_DE_EJEMPLO.map((paso, indice) => ({
                    clave: String(paso.dia),
                    celdas: [
                      <span key="dia">
                        <span className="@min-[36rem]:hidden">Día </span>
                        {paso.dia}
                      </span>,
                      <span key="que">
                        <span className="block font-medium text-slate-900">
                          {paso.titulo}
                        </span>
                        <span className="block leading-5 text-slate-600">
                          {paso.donde}
                        </span>
                      </span>,
                      ...LUGARES_EN_ORDEN.map((lugar) => (
                        <span key={lugar}>
                          {enPesos(saldos[indice]![lugar])}
                          <Cambio importe={paso.plata[lugar]} />
                        </span>
                      )),
                    ],
                  })),
                  {
                    clave: "final",
                    fuerte: true,
                    celdas: [
                      "",
                      `Al final del mes hay ${enPesos(mes.plata)}`,
                      ...LUGARES_EN_ORDEN.map((lugar) =>
                        enPesos(ultimo[lugar]),
                      ),
                    ],
                  },
                ]}
              />
              <Subtitulo>Qué nos enseña este mes</Subtitulo>
              <Lista>
                <li>
                  El día 3 llegó mercadería y no cambió nada: se compró para
                  pagar después. La plata recién se movió el día 15, con el
                  pago.
                </li>
                <li>
                  El día 8 se vendió con tarjeta y el banco no subió. Subió el
                  día 25, cuando la tarjeta depositó, y con el descuento.
                </li>
                <li>
                  El día 20 la plata pasó de la caja al banco. El total quedó
                  igual.
                </li>
                <li>
                  La plata pasó de {enPesos(mes.alEmpezar)} a{" "}
                  {enPesos(mes.plata)}: subió{" "}
                  {enPesos(mes.plata - mes.alEmpezar)}. Eso{" "}
                  <strong>no es lo que se ganó</strong>. La ganancia de este
                  mismo mes fue de {enPesos(mes.ganancia)}: parte está en
                  mercadería que quedó en el local. Cómo se llega a ese número
                  está en la guía de Contabilidad.
                </li>
              </Lista>
            </>
          ),
        },
        {
          id: "tesoreria-primeros-pasos",
          titulo: "Primeros pasos en tu empresa",
          icono: <Flag size={18} />,
          enBreve:
            "Decile al sistema cuánta plata había en cada cuenta el día que empezaste. Se hace una sola vez.",
          ir: { texto: "Ir a Cuentas", onClick: () => onIr("cuentas") },
          contenido: (
            <>
              <Texto>
                Tesorería registra desde el primer día que la abriste, así que
                lo único que le falta saber es{" "}
                <strong>cuánta plata tenías ese día</strong>.
              </Texto>
              <Pasos
                pasos={[
                  {
                    titulo: "Mirá las cuentas que ya están creadas",
                    detalle: (
                      <>
                        Hay una por cada caja, más Banco, Billetera / QR,
                        Tarjetas a acreditar, Otros medios y Efectivo fuera de
                        caja. No hace falta usarlas todas.
                      </>
                    ),
                  },
                  {
                    titulo:
                      "Contestá el aviso «¿Estas cuentas ya tenían plata?»",
                    detalle: (
                      <>
                        Si había plata, tocá{" "}
                        <EnPantalla>Cargar saldo</EnPantalla> y escribí cuánto
                        había ese día. Si no había nada, tocá{" "}
                        <EnPantalla>Empezó sin plata</EnPantalla>. El aviso se
                        va cuando contestaste por todas.
                      </>
                    ),
                  },
                  {
                    titulo: "Poneles el nombre que usás todos los días",
                    detalle: (
                      <>
                        En el menú <EnPantalla>⋮</EnPantalla> de cada cuenta,
                        elegí <EnPantalla>Editar</EnPantalla>. Por ejemplo,
                        «Banco» puede pasar a ser «Galicia cuenta corriente»,
                        con su CBU o alias en el detalle.
                      </>
                    ),
                  },
                  {
                    titulo: "Agregá los lugares que falten",
                    detalle: (
                      <>
                        Con <EnPantalla>Nueva cuenta</EnPantalla>: un segundo
                        banco, otra billetera o una caja fuerte. Las cajas no se
                        crean acá: aparecen solas cuando las creás en Caja.
                      </>
                    ),
                  },
                ]}
              />
              <Ejemplo titulo="cargar el saldo del banco">
                <p>
                  Abriste Tesorería el 1.º de diciembre y ese día el banco tenía{" "}
                  {enPesos(mes.alEmpezar)}. Tocás <strong>Cargar saldo</strong>,
                  escribís ese importe y listo: desde ahí, cada cobro suma y
                  cada pago resta solo.
                </p>
              </Ejemplo>
              <Nota tono="cuidado">
                el saldo inicial se carga una sola vez por cuenta. Si te
                equivocaste, se corrige con <strong>Ajustar</strong>: está
                explicado en «Registrar plata a mano».
              </Nota>
            </>
          ),
        },
      ],
    },
    {
      titulo: "Cada pestaña",
      detalle: "En el mismo orden en que están arriba en la pantalla.",
      secciones: [
        {
          id: "tesoreria-cuentas",
          titulo: "Cuentas: cuánto hay en cada lugar",
          icono: <Wallet size={18} />,
          enBreve:
            "Una tarjeta por cada lugar donde hay plata, con lo que tiene ahora y los botones para moverla.",
          ir: { texto: "Ir a Cuentas", onClick: () => onIr("cuentas") },
          contenido: (
            <>
              <Texto>
                Arriba de todo hay tres números: <strong>Saldo total</strong>{" "}
                (la suma de todos los bolsillos), <strong>Entró hoy</strong> y{" "}
                <strong>Salió hoy</strong>. Abajo, una tarjeta por cada cuenta
                con lo que tiene ahora.
              </Texto>
              <TablaGuia
                etiqueta="Tipos de cuenta"
                columnas={[
                  { titulo: "Tipo" },
                  { titulo: "Qué guarda" },
                  { titulo: "Tené en cuenta" },
                ]}
                filas={[
                  {
                    clave: "caja",
                    celdas: [
                      "Caja",
                      "El efectivo que entra y sale de cada caja del local",
                      "Se crea sola y se corrige al cerrarla, no con Ajustar",
                    ],
                  },
                  {
                    clave: "banco",
                    celdas: [
                      "Banco",
                      "Una cuenta bancaria",
                      "Es la única que puede quedar en negativo (descubierto)",
                    ],
                  },
                  {
                    clave: "billetera",
                    celdas: [
                      "Billetera digital",
                      "Mercado Pago u otra cuenta virtual",
                      "Recibe los cobros con QR",
                    ],
                  },
                  {
                    clave: "tarjetas",
                    celdas: [
                      "Tarjetas a acreditar",
                      "Ventas con tarjeta que todavía no te depositaron",
                      "Es plata tuya, pero todavía no la podés usar",
                    ],
                  },
                  {
                    clave: "otra",
                    celdas: [
                      "Otra",
                      "Cualquier otro lugar: caja fuerte, efectivo en casa",
                      "Sirve para guardar lo que sacás de la caja",
                    ],
                  },
                ]}
              />
              <Subtitulo>Qué hace cada botón de la tarjeta</Subtitulo>
              <TablaGuia
                etiqueta="Botones de cada cuenta"
                columnas={[{ titulo: "Botón" }, { titulo: "Para qué sirve" }]}
                filas={[
                  {
                    clave: "transferir",
                    celdas: [
                      "Transferir",
                      "Pasar plata de esta cuenta a otra. El total no cambia: sólo cambia de lugar.",
                    ],
                  },
                  {
                    clave: "ajustar",
                    celdas: [
                      "Ajustar",
                      "Dejar el saldo igual al real cuando hay una diferencia que no encontrás.",
                    ],
                  },
                  {
                    clave: "movimientos",
                    celdas: [
                      "Movimientos",
                      "Ver todo lo que entró y salió de esa cuenta.",
                    ],
                  },
                  {
                    clave: "menu",
                    celdas: [
                      "⋮ (más acciones)",
                      "Editar, cargar un ingreso o egreso, acreditar la liquidación de la tarjeta, cargar el saldo inicial o desactivar.",
                    ],
                  },
                ]}
              />
              <Subtitulo>Cambiar qué cuenta recibe un medio de pago</Subtitulo>
              <Texto>
                La etiqueta «Recibe…» de cada tarjeta dice qué cobros entran
                ahí. Para cambiarlo, buscá la cuenta que los va a recibir y
                entrá en <EnPantalla>⋮</EnPantalla> ›{" "}
                <EnPantalla>Editar</EnPantalla> ›{" "}
                <EnPantalla>Recibe por defecto</EnPantalla>. Vale de ahí en
                adelante: lo que ya entró se queda donde entró.
              </Texto>
              <Nota>
                para desactivar una cuenta que ya no usás, primero tiene que
                quedar en cero y no recibir ningún medio de pago. Su historia no
                se borra.
              </Nota>
            </>
          ),
        },
        {
          id: "tesoreria-movimientos",
          titulo: "Movimientos: qué entró y qué salió",
          icono: <List size={18} />,
          enBreve:
            "La historia completa de cada cuenta, renglón por renglón. Sirve para controlarla contra el resumen del banco.",
          ir: { texto: "Ir a Movimientos", onClick: () => onIr("movimientos") },
          contenido: (
            <>
              <Texto>
                Es como el resumen del banco, pero de todas tus cuentas juntas.
                Cada renglón es una entrada o una salida.
              </Texto>
              <Figura titulo="Cómo se lee un renglón">
                <RenglonExplicado
                  columnas={[
                    { titulo: "Fecha", valor: "10/12 11:20" },
                    { titulo: "Cuenta", valor: "Banco" },
                    { titulo: "Movimiento", valor: "Pago de luz · Egreso" },
                    { titulo: "Entrada", valor: "", derecha: true },
                    {
                      titulo: "Salida",
                      valor: enPesos(3_000_000n),
                      derecha: true,
                    },
                    {
                      titulo: "Saldo",
                      valor: enPesos(47_000_000n),
                      derecha: true,
                    },
                    {
                      titulo: "Conciliado",
                      valor: (
                        <span
                          aria-label="Marcado"
                          className="mx-auto grid size-5 place-items-center rounded-[5px] bg-teal-700 text-xs font-bold text-white"
                        >
                          ✓
                        </span>
                      ),
                    },
                  ]}
                  notas={[
                    "Cuándo pasó.",
                    "De qué bolsillo salió o a cuál entró.",
                    "Qué fue, de qué tipo y con quién.",
                    "La plata que entró. Acá está vacío porque fue un pago.",
                    "La plata que salió.",
                    "Cuánto quedó en esa cuenta después del movimiento.",
                    "La marca que ponés cuando lo comprobaste contra el resumen del banco.",
                  ]}
                />
              </Figura>
              <Texto>
                Arriba podés filtrar por <strong>cuenta</strong>,{" "}
                <strong>tipo</strong>, <strong>conciliado</strong> y{" "}
                <strong>fechas</strong>, o buscar por texto. Con{" "}
                <EnPantalla>Exportar</EnPantalla> te llevás a Excel lo que estás
                viendo con esos filtros.
              </Texto>
              <Subtitulo>
                Conciliar: comparar con el resumen del banco
              </Subtitulo>
              <Texto>
                Conciliar es revisar que lo que dice el sistema y lo que dice el
                banco sean lo mismo. Hacelo una vez por semana o por mes: cuanto
                más seguido, más fácil es encontrar una diferencia.
              </Texto>
              <Pasos
                pasos={[
                  {
                    titulo: "Abrí el resumen de tu banco",
                    detalle: "Desde la página o la aplicación del banco.",
                  },
                  {
                    titulo: "Filtrá los movimientos de esa cuenta",
                    detalle: (
                      <>
                        Elegí la cuenta, las mismas fechas del resumen y{" "}
                        <strong>Sin conciliar</strong>.
                      </>
                    ),
                  },
                  {
                    titulo: "Marcá lo que está en los dos lados",
                    detalle:
                      "Por cada renglón que también está en el banco, tocá el casillero Conciliado.",
                  },
                  {
                    titulo: "Mirá lo que quedó sin marcar",
                    detalle:
                      "Si está en el sistema y no en el banco, puede ser algo que todavía no se acreditó. Si está en el banco y no en el sistema, falta cargarlo: casi siempre es una comisión o un débito automático.",
                  },
                ]}
              />
              <Ejemplo titulo="la diferencia era una comisión">
                <p>
                  El sistema dice {enPesos(47_000_000n)} y el banco{" "}
                  {enPesos(46_880_000n)}. Al conciliar aparece un débito de{" "}
                  {enPesos(120_000n)} por mantenimiento de cuenta que nadie
                  había cargado. Lo registrás como egreso y los dos saldos
                  quedan iguales.
                </p>
              </Ejemplo>
            </>
          ),
        },
        {
          id: "tesoreria-cargar",
          titulo: "Registrar plata a mano",
          icono: <ArrowLeftRight size={18} />,
          enBreve:
            "Sólo cargás lo que el sistema no puede saber: gastos del banco, pases entre cuentas y depósitos de la tarjeta.",
          ir: { texto: "Ir a Movimientos", onClick: () => onIr("movimientos") },
          contenido: (
            <>
              <Texto>Elegí según lo que pasó:</Texto>
              <TablaGuia
                etiqueta="Qué usar en cada caso"
                columnas={[
                  { titulo: "Qué pasó" },
                  { titulo: "Qué usás" },
                  { titulo: "Qué cambia" },
                ]}
                filas={[
                  {
                    clave: "gasto",
                    celdas: [
                      "Pagaste la luz desde el banco",
                      "Nuevo movimiento › Sale plata",
                      "Baja el banco",
                    ],
                  },
                  {
                    clave: "aporte",
                    celdas: [
                      "El dueño puso plata en el negocio",
                      "Nuevo movimiento › Entra plata",
                      "Sube esa cuenta",
                    ],
                  },
                  {
                    clave: "pase",
                    celdas: [
                      "Pasaste plata de Mercado Pago al banco",
                      "Transferir",
                      "Baja una y sube la otra: el total es el mismo",
                    ],
                  },
                  {
                    clave: "tarjeta",
                    celdas: [
                      "La tarjeta te depositó las ventas",
                      "⋮ de Tarjetas a acreditar › Acreditar liquidación",
                      "Baja Tarjetas y sube el banco, menos los descuentos",
                    ],
                  },
                  {
                    clave: "ajuste",
                    celdas: [
                      "El saldo no coincide y no encontrás por qué",
                      "Ajustar",
                      "La cuenta queda con el saldo real",
                    ],
                  },
                ]}
              />
              <Subtitulo>Ingreso o egreso, campo por campo</Subtitulo>
              <Lista>
                <li>
                  <strong>Entra plata / Sale plata:</strong> elegí uno de los
                  dos.
                </li>
                <li>
                  <strong>Cuenta:</strong> de dónde sale o adónde entra.
                </li>
                <li>
                  <strong>Fecha:</strong> puede ser un día anterior, nunca uno
                  futuro. Si es una caja, siempre es hoy.
                </li>
                <li>
                  <strong>Descripción:</strong> escribila pensando en leerla
                  dentro de seis meses. «Luz de noviembre» ayuda más que «pago».
                </li>
                <li>
                  <strong>Contraparte:</strong> a quién le pagaste o quién te
                  pagó. Es opcional.
                </li>
                <li>
                  <strong>Cuenta contable:</strong> de qué es, para
                  Contabilidad: Servicios, Alquileres, Sueldos. También es
                  opcional, pero si la elegís vas a poder ver en qué se va la
                  plata.
                </li>
              </Lista>
              <DosColumnas>
                <div className="space-y-4">
                  <Subtitulo>La liquidación de la tarjeta</Subtitulo>
                  <Texto>
                    Cuando vendés con tarjeta, la plata no llega en el momento.
                    Queda en <strong>Tarjetas a acreditar</strong> hasta que la
                    tarjeta te deposita, y te deposita menos: descuenta su
                    comisión y a veces impuestos.
                  </Texto>
                  <Texto>
                    Con el comprobante de la liquidación en la mano, tocá{" "}
                    <EnPantalla>Acreditar liquidación</EnPantalla> y copiá el
                    total, la comisión y las retenciones. El sistema calcula{" "}
                    <strong>Llega al banco</strong>: tiene que ser igual a lo
                    que te depositaron.
                  </Texto>
                </div>
                <Figura titulo="De lo que vendiste a lo que llega al banco">
                  <Cascada
                    escalones={[
                      {
                        texto: "Total liquidado",
                        importe: LIQUIDACION_DE_EJEMPLO.total,
                        tipo: "total",
                      },
                      {
                        texto: "Comisión y cargos",
                        importe: LIQUIDACION_DE_EJEMPLO.comision,
                        tipo: "resta",
                      },
                      {
                        texto: "Retenciones e impuestos",
                        importe: LIQUIDACION_DE_EJEMPLO.retenciones,
                        tipo: "resta",
                      },
                      {
                        texto: "Llega al banco",
                        importe: netoDeLaLiquidacion,
                        tipo: "total",
                      },
                    ]}
                  />
                </Figura>
              </DosColumnas>
              <Subtitulo>Cuándo conviene ajustar</Subtitulo>
              <Texto>
                Ajustar es el último recurso. Primero buscá qué falta cargar,
                porque un ajuste arregla el número pero no explica la
                diferencia. Si no aparece, tocá <EnPantalla>Ajustar</EnPantalla>
                , escribí el saldo real y el motivo: el sistema registra la
                diferencia y queda a la vista en Movimientos.
              </Texto>
              <Nota tono="cuidado">
                los movimientos no se editan ni se borran, para que la historia
                sea siempre confiable. Si cargaste uno mal, registrá el
                contrario: por un egreso de más, un ingreso igual que diga
                «Corrección de…».
              </Nota>
            </>
          ),
        },
        {
          id: "tesoreria-cierres",
          titulo: "Cierres de caja",
          icono: <CashRegisterIcon size={18} />,
          enBreve:
            "Compara lo que tenía que haber en la caja con lo que se contó, y anota adónde fue el efectivo.",
          ir: { texto: "Ir a Cierres de caja", onClick: () => onIr("cierres") },
          contenido: (
            <>
              <Texto>
                La caja se abre y se cierra en la pantalla Caja. Acá ves el
                resultado de cada cierre y anotás qué se hizo con el efectivo.
              </Texto>
              <DosColumnas>
                <div className="space-y-4">
                  <Lista>
                    <li>
                      <strong>Esperado:</strong> lo que tenía que haber según lo
                      que se registró.
                    </li>
                    <li>
                      <strong>Contado:</strong> los billetes que se contaron de
                      verdad.
                    </li>
                    <li>
                      <strong>Diferencia:</strong> contado menos esperado. Si es
                      positiva sobró plata; si es negativa, faltó.
                    </li>
                    <li>
                      <strong>Retiro:</strong> lo que se sacó de la caja y
                      adónde fue.
                    </li>
                  </Lista>
                  <Ejemplo titulo="faltaron unos pesos">
                    <p>
                      Tenía que haber {enPesos(cierre.esperado)} y se contaron{" "}
                      {enPesos(CIERRE_DE_EJEMPLO.contado)}: faltan{" "}
                      <strong>{enPesos(-cierre.diferencia)}</strong>. Puede ser
                      un vuelto mal dado. El sistema descuenta el faltante de la
                      cuenta de la caja sin que cargues nada.
                    </p>
                  </Ejemplo>
                </div>
                <Figura titulo="Cómo se calcula lo esperado">
                  <Cascada
                    escalones={[
                      {
                        texto: "Fondo con el que se abrió",
                        importe: CIERRE_DE_EJEMPLO.fondo,
                        tipo: "total",
                      },
                      {
                        texto: "Cobros en efectivo",
                        importe: CIERRE_DE_EJEMPLO.cobrosEnEfectivo,
                        tipo: "suma",
                      },
                      {
                        texto: "Pagos en efectivo",
                        importe: CIERRE_DE_EJEMPLO.pagosEnEfectivo,
                        tipo: "resta",
                      },
                      {
                        texto: "Esperado",
                        importe: cierre.esperado,
                        tipo: "total",
                      },
                    ]}
                  />
                </Figura>
              </DosColumnas>
              <Subtitulo>Registrar el retiro</Subtitulo>
              <Pasos
                pasos={[
                  {
                    titulo: "Contá y separá el fondo",
                    detalle: (
                      <>
                        Es la plata que dejás para dar vuelto al otro día. En el
                        ejemplo, {enPesos(CIERRE_DE_EJEMPLO.fondo)}.
                      </>
                    ),
                  },
                  {
                    titulo: "Tocá «Registrar retiro» en ese cierre",
                    detalle: (
                      <>
                        El importe viene con todo lo contado:{" "}
                        <strong>restale el fondo</strong>. En el ejemplo queda{" "}
                        {enPesos(cierre.retiro)}.
                      </>
                    ),
                  },
                  {
                    titulo: "Elegí adónde fue la plata",
                    detalle:
                      "El banco si la depositaste, o una cuenta «Caja fuerte» si la guardaste.",
                  },
                ]}
              />
              <Nota tono="cuidado">
                el fondo con el que abrís la caja no se suma en Tesorería. Si al
                cerrar retirás también el fondo, la caja puede quedar en
                negativo acá. Hay un solo retiro por cierre: revisá el importe
                antes de registrarlo.
              </Nota>
            </>
          ),
        },
        {
          id: "tesoreria-mercado-pago",
          titulo: "Mercado Pago",
          icono: <QrCode size={18} />,
          enBreve:
            "De cada cobro ves cuánto pagó el cliente, cuánto te descontaron y desde qué día podés usar la plata.",
          ir: {
            texto: "Ir a Mercado Pago",
            onClick: () => onIr("mercado-pago"),
          },
          contenido: (
            <>
              <Texto>
                Aparecen los cobros hechos con el QR de Ventas y en el catálogo
                online. Los datos los trae el sistema; no hay que cargar nada.
              </Texto>
              <DosColumnas>
                <div className="space-y-4">
                  <Lista>
                    <li>
                      <strong>Comisión:</strong> lo que cobra Mercado Pago por
                      cada pago.
                    </li>
                    <li>
                      <strong>Cuotas sin interés:</strong> lo que te cuesta
                      ofrecerlas. Si el interés lo paga el cliente, no se resta.
                    </li>
                    <li>
                      <strong>Retenciones:</strong> impuestos que descuentan
                      antes de darte la plata.
                    </li>
                    <li>
                      <strong>Neto:</strong> lo que te queda de verdad.
                    </li>
                    <li>
                      <strong>A liberar:</strong> plata tuya que Mercado Pago
                      todavía no te deja usar. Cada cobro dice qué día se
                      libera.
                    </li>
                  </Lista>
                </div>
                <Figura titulo="Un cobro en cuotas sin interés">
                  <Cascada
                    escalones={[
                      {
                        texto: "Pagó el cliente",
                        importe: COBRO_MP_DE_EJEMPLO.cobrado,
                        tipo: "total",
                      },
                      {
                        texto: "Comisión",
                        importe: COBRO_MP_DE_EJEMPLO.comision,
                        tipo: "resta",
                      },
                      {
                        texto: "Cuotas sin interés",
                        importe: COBRO_MP_DE_EJEMPLO.cuotas,
                        tipo: "resta",
                      },
                      {
                        texto: "Retenciones",
                        importe: COBRO_MP_DE_EJEMPLO.retenciones,
                        tipo: "resta",
                      },
                      {
                        texto: "Te queda (neto)",
                        importe: netoDelCobroMp,
                        tipo: "total",
                      },
                    ]}
                  />
                </Figura>
              </DosColumnas>
              <Subtitulo>Los estados de un cobro</Subtitulo>
              <TablaGuia
                etiqueta="Estados de un cobro de Mercado Pago"
                columnas={[
                  { titulo: "Estado" },
                  { titulo: "Qué quiere decir" },
                ]}
                filas={[
                  {
                    clave: "sin",
                    celdas: [
                      "Sin datos",
                      "Mercado Pago todavía no lo informó. No suma en los totales hasta que llegue.",
                    ],
                  },
                  {
                    clave: "liberar",
                    celdas: [
                      "A liberar",
                      "Está cobrado, pero falta que se cumpla el plazo.",
                    ],
                  },
                  {
                    clave: "acreditado",
                    celdas: ["Acreditado", "Ya podés usar la plata."],
                  },
                  {
                    clave: "devuelto",
                    celdas: ["Devuelto", "Se le devolvió la plata al cliente."],
                  },
                ]}
              />
              <Texto>
                Los importes del ejemplo son inventados. Lo que te cobra a vos
                está al final de esa pestaña, en{" "}
                <strong>Lo que te cobra Mercado Pago</strong>, calculado con tus
                propios cobros de los últimos 90 días.
              </Texto>
              <Nota>
                el sistema consulta a Mercado Pago varias veces por día. Si
                querés el dato ahora, tocá{" "}
                <strong>Consultar en Mercado Pago</strong>.
              </Nota>
            </>
          ),
        },
      ],
    },
    {
      titulo: "Para consultar",
      detalle: "Cuando tengas una duda puntual.",
      secciones: [
        {
          id: "tesoreria-permisos",
          titulo: "Quién puede ver y quién puede registrar",
          icono: <Users size={18} />,
          enBreve:
            "Mirar y registrar son permisos distintos. A tu contador le podés dar uno o los dos.",
          contenido: (
            <>
              <Texto>
                Se dan en Administración, en Roles y permisos, dentro del módulo
                Tesorería.
              </Texto>
              <TablaGuia
                etiqueta="Permisos de Tesorería"
                columnas={[
                  { titulo: "Con este permiso" },
                  { titulo: "Se puede" },
                ]}
                filas={[
                  {
                    clave: "ver",
                    celdas: [
                      "Ver",
                      "Mirar cuentas, movimientos, cierres y Mercado Pago, exportar y leer esta guía.",
                    ],
                  },
                  {
                    clave: "registrar",
                    celdas: [
                      "Registrar",
                      "Además, cargar ingresos y egresos, transferir, ajustar, conciliar, registrar retiros y crear o editar cuentas.",
                    ],
                  },
                ]}
              />
              <Texto>
                <strong>Si trabajás con un contador:</strong> con el botón{" "}
                <EnPantalla>Contador</EnPantalla> generás un link para que entre
                con su propio usuario y vea sólo Finanzas. Elegís si sólo mira o
                si también puede registrar, y si además de Contabilidad ve
                Tesorería. El link vale 7 días y una sola vez. El botón lo ve
                quien administra los usuarios.
              </Texto>
            </>
          ),
        },
        {
          id: "tesoreria-preguntas",
          titulo: "Preguntas frecuentes",
          icono: <CircleHelp size={18} />,
          enBreve: "Los problemas que más aparecen y cómo resolverlos.",
          contenido: (
            <Preguntas
              preguntas={[
                {
                  pregunta: "¿Por qué dice «No alcanza el saldo»?",
                  respuesta: (
                    <p>
                      Porque querés sacar más de lo que hay en esa cuenta, y
                      sólo el banco puede quedar en negativo. Fijate si el
                      importe está bien o si falta cargar un ingreso. Si la
                      cuenta ya tenía plata antes de usar Tesorería, cargá su
                      saldo inicial.
                    </p>
                  ),
                },
                {
                  pregunta: "El saldo no coincide con el banco. ¿Qué hago?",
                  respuesta: (
                    <>
                      <p>Buscá en este orden:</p>
                      <Lista>
                        <li>Si cargaste bien el saldo inicial.</li>
                        <li>
                          Débitos que el banco hizo solo: comisiones, seguros,
                          impuestos.
                        </li>
                        <li>Liquidaciones de tarjeta que falta acreditar.</li>
                        <li>
                          Transferencias que hiciste desde la aplicación del
                          banco y no cargaste acá.
                        </li>
                      </Lista>
                      <p>
                        Conciliar te muestra cuál es. Si no aparece, usá
                        Ajustar.
                      </p>
                    </>
                  ),
                },
                {
                  pregunta: "Cargué mal un movimiento. ¿Cómo lo borro?",
                  respuesta: (
                    <p>
                      No se borra. Registrá uno contrario por el mismo importe,
                      explicá el motivo en la descripción y después cargá el
                      correcto. Así se entiende qué pasó cuando alguien lo mire
                      más adelante.
                    </p>
                  ),
                },
                {
                  pregunta: "¿Por qué no puedo ajustar una caja?",
                  respuesta: (
                    <p>
                      Porque el efectivo se corrige contándolo. Cerrá la caja
                      desde Caja y escribí lo que contaste: el faltante o
                      sobrante llega solo a Tesorería.
                    </p>
                  ),
                },
                {
                  pregunta:
                    "En el cajón hay más plata de la que Tesorería dice que tiene la caja",
                  respuesta: (
                    <p>
                      Suele ser el fondo con el que abriste. El fondo de
                      apertura no se suma en Tesorería: compará el saldo de la
                      cuenta con el efectivo del cajón menos el fondo.
                    </p>
                  ),
                },
                {
                  pregunta: "Quiero sacar plata de una caja y no me deja",
                  respuesta: (
                    <p>
                      Para mover efectivo de una caja tiene que estar abierta y
                      tener esa plata. Si ya la cerraste, usá Registrar retiro
                      en Cierres de caja.
                    </p>
                  ),
                },
                {
                  pregunta: "El banco quedó en negativo, ¿está mal?",
                  respuesta: (
                    <p>
                      Puede ser real, si el banco te permite girar en
                      descubierto. Si tu cuenta no está en rojo, falta cargar
                      algo: lo más común es el saldo inicial o una liquidación
                      de tarjeta.
                    </p>
                  ),
                },
                {
                  pregunta: "¿Dónde cargo el alquiler y los sueldos?",
                  respuesta: (
                    <p>
                      Si los pagás desde el banco, con Nuevo movimiento › Sale
                      plata. Si los pagás con efectivo de una caja, también, con
                      la caja abierta. Elegí la cuenta contable para verlos
                      separados en Contabilidad: «Alquileres» o «Sueldos y
                      jornales». Si ya se cargó el asiento de sueldos del mes,
                      elegí «Sueldos a pagar».
                    </p>
                  ),
                },
                {
                  pregunta: "Vendí en cuenta corriente y no lo veo",
                  respuesta: (
                    <p>
                      Es así: todavía no entró plata. Lo que te deben está en
                      Cuentas corrientes y llega a Tesorería cuando te pagan.
                    </p>
                  ),
                },
              ]}
            />
          ),
        },
        {
          id: "tesoreria-glosario",
          titulo: "Glosario",
          icono: <BookOpenText size={18} />,
          enBreve: "Las palabras de esta pantalla, explicadas en una línea.",
          contenido: (
            <Glosario
              palabras={[
                {
                  palabra: "Saldo",
                  significado: "Lo que hay en una cuenta en este momento.",
                },
                {
                  palabra: "Ingreso y egreso",
                  significado: "Plata que entra y plata que sale.",
                },
                {
                  palabra: "Acreditar",
                  significado: "Que la plata llegue de verdad a tu cuenta.",
                },
                {
                  palabra: "Liquidación",
                  significado:
                    "El resumen con el que la tarjeta te deposita varias ventas juntas.",
                },
                {
                  palabra: "Bruto y neto",
                  significado:
                    "Bruto es el total; neto, lo que queda después de los descuentos.",
                },
                {
                  palabra: "Retención",
                  significado:
                    "Impuesto que te descuentan antes de darte la plata. Muchas veces se resta de lo que después tenés que pagar.",
                },
                {
                  palabra: "Conciliar",
                  significado:
                    "Comparar el sistema con el resumen del banco y marcar lo que coincide.",
                },
                {
                  palabra: "Descubierto",
                  significado:
                    "Cuando el banco te deja gastar más de lo que tenés y el saldo queda en negativo.",
                },
                {
                  palabra: "Fondo de caja",
                  significado:
                    "El efectivo que queda en la caja para dar vuelto.",
                },
                {
                  palabra: "Arqueo",
                  significado:
                    "Contar el efectivo y compararlo con lo que tenía que haber.",
                },
                {
                  palabra: "Contraparte",
                  significado:
                    "La otra persona o empresa: a quién pagás o quién te paga.",
                },
              ]}
            />
          ),
        },
      ],
    },
  ];

  return (
    <Guia
      titulo="Guía de Tesorería"
      resumen="Cómo saber cuánta plata hay, dónde está y por qué cambió. Explicado desde cero, con ejemplos."
      partes={partes}
    />
  );
}
