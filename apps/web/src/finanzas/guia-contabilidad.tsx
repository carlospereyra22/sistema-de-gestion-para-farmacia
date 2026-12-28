import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenText,
  CalendarCheck,
  CalendarDays,
  CircleHelp,
  FileText,
  FolderTree,
  Info,
  Landmark,
  Route,
  Scale,
  UserRoundPen,
  Columns2,
} from "lucide-react";
import {
  ASIENTOS_SUELTOS,
  enPesos,
  estadosDelMes,
  IVA_DE_EJEMPLO,
  ivaAPagarDelEjemplo,
  MES_DE_EJEMPLO,
} from "../lib/guia-finanzas";
import {
  ArbolDelPlan,
  AsientoDeEjemplo,
  BarrasIguales,
  Cascada,
  CuentaEnT,
  Figura,
  MedidorDelTope,
  MesesDelEjercicio,
  Recorrido,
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
 * Guía de Contabilidad (SISTEMA-191), para quien no es contador. Si cambia algo
 * de Contabilidad, se actualiza acá (docs/FINANZAS.md). Los topes y cuotas de
 * ARCA no se escriben: vencen; se remite a la escala de la pantalla.
 */

export type DestinoContabilidad = "diario" | "sumas" | "plan" | "impuestos";

/** El paso de un día del mes de ejemplo. */
const paso = (dia: number) => MES_DE_EJEMPLO.find((item) => item.dia === dia)!;

export default function GuiaContabilidad({
  onIr,
}: {
  onIr: (pestana: DestinoContabilidad) => void;
}) {
  const mes = estadosDelMes();
  const ventaEnEfectivo = paso(5).plata.CAJA ?? 0n;
  const deposito = paso(20).plata.BANCO ?? 0n;
  const luz = paso(10);
  const { ventaACuenta, cobroDeCuenta, devolucion, faltante, sueldos } =
    ASIENTOS_SUELTOS;

  const partes: ParteDeGuia[] = [
    {
      titulo: "Primero, entenderla",
      detalle:
        "Qué es, las palabras básicas, un mes de ejemplo y qué te toca hacer.",
      secciones: [
        {
          id: "contabilidad-que-es",
          titulo: "Qué es Contabilidad",
          icono: <Info size={18} />,
          enBreve:
            "Tesorería te dice dónde está la plata. Contabilidad te dice si el negocio gana, qué tiene y qué debe.",
          contenido: (
            <>
              <Texto>
                No es lo mismo tener plata que ganar plata. Podés tener mucha
                plata en el banco y estar perdiendo, o estar ganando y no tener
                efectivo porque está todo en mercadería.
              </Texto>
              <TablaGuia
                etiqueta="La misma operación en Tesorería y en Contabilidad"
                columnas={[
                  { titulo: "Qué pasó" },
                  { titulo: "En Tesorería" },
                  { titulo: "En Contabilidad" },
                ]}
                filas={[
                  {
                    clave: "compra",
                    celdas: [
                      "Compraste mercadería para pagar en 30 días",
                      "Nada: todavía no salió plata",
                      "Tenés más mercadería y le debés al proveedor",
                    ],
                  },
                  {
                    clave: "cuenta",
                    celdas: [
                      "Vendiste en cuenta corriente",
                      "Nada: todavía no entró plata",
                      "Es una venta, y el cliente te debe",
                    ],
                  },
                  {
                    clave: "efectivo",
                    celdas: [
                      "Vendiste en efectivo",
                      "Entró plata en la caja",
                      "Es una venta, y además se anota cuánto te había costado",
                    ],
                  },
                  {
                    clave: "pase",
                    celdas: [
                      "Depositaste efectivo en el banco",
                      "Bajó la caja y subió el banco",
                      "Ni ganaste ni perdiste: es la misma plata en otro lugar",
                    ],
                  },
                ]}
              />
              <Texto>
                No tenés que saber contabilidad para usarla. El sistema arma
                casi todo a partir de lo que ya cargaste; tu trabajo, o el de tu
                contador, es generarlo una vez por mes y revisarlo.
              </Texto>
              <Nota tono="cuidado">
                esto ordena la información y te ayuda a decidir, pero no
                reemplaza a tu contador ni las declaraciones juradas que se
                presentan ante ARCA y tu provincia.
              </Nota>
            </>
          ),
        },
        {
          id: "contabilidad-palabras",
          titulo: "Las cuatro palabras que vas a ver",
          icono: <Columns2 size={18} />,
          enBreve:
            "Cuenta, tipo, debe y haber, y asiento. Con estas cuatro se entiende el resto de la guía.",
          contenido: (
            <>
              <Subtitulo>Primero, la cuenta</Subtitulo>
              <Texto>
                Es un cajoncito con nombre donde se anota siempre lo mismo. En{" "}
                <strong>Caja</strong> se anota el efectivo; en{" "}
                <strong>Servicios</strong>, la luz y el teléfono; en{" "}
                <strong>Proveedores</strong>, lo que les debés. Acá una cuenta
                no es sólo un lugar con plata, como en Tesorería: también hay
                cuentas para los gastos, las ventas y las deudas.
              </Texto>
              <Subtitulo>Segundo, el tipo de cuenta</Subtitulo>
              <Texto>
                Hay cinco tipos y cada uno contesta una pregunta. Los tres
                primeros son la foto de hoy; los dos últimos, lo que pasó en el
                período.
              </Texto>
              <TablaGuia
                etiqueta="Los cinco tipos de cuenta"
                columnas={[
                  { titulo: "Tipo" },
                  { titulo: "Qué pregunta contesta" },
                  { titulo: "Cuentas de ese tipo" },
                ]}
                filas={[
                  {
                    clave: "activo",
                    celdas: [
                      "Activo",
                      "¿Qué tengo?",
                      "Caja, Bancos, Mercaderías, lo que te deben los clientes",
                    ],
                  },
                  {
                    clave: "pasivo",
                    celdas: [
                      "Pasivo",
                      "¿Qué debo?",
                      "Proveedores, Impuestos a pagar, Sueldos a pagar",
                    ],
                  },
                  {
                    clave: "patrimonio",
                    celdas: [
                      "Patrimonio neto",
                      "¿Cuánto es de los dueños?",
                      "Capital puesto y ganancias acumuladas",
                    ],
                  },
                  {
                    clave: "ingreso",
                    celdas: [
                      "Ingreso",
                      "¿Qué me hizo ganar?",
                      "Ventas, Intereses ganados",
                    ],
                  },
                  {
                    clave: "gasto",
                    celdas: [
                      "Gasto",
                      "¿En qué gasté?",
                      "Costo de lo vendido, Sueldos, Alquileres, Servicios",
                    ],
                  },
                ]}
              />
              <Subtitulo>Tercero, el debe y el haber</Subtitulo>
              <Texto>
                Toda cuenta tiene dos lados: el izquierdo se llama{" "}
                <strong>debe</strong> y el derecho, <strong>haber</strong>. Un
                lado la hace crecer y el otro la baja. Cuál es cuál depende del
                tipo:
              </Texto>
              <DosListas
                listas={[
                  {
                    titulo: "Crecen en el debe (izquierda)",
                    icono: <ArrowLeft size={15} />,
                    items: [
                      "Activo: entra plata en la caja.",
                      "Gasto: pagás la luz.",
                    ],
                  },
                  {
                    titulo: "Crecen en el haber (derecha)",
                    icono: <ArrowRight size={15} />,
                    items: [
                      "Pasivo: le quedás debiendo a un proveedor.",
                      "Patrimonio neto: el dueño pone capital.",
                      "Ingreso: hacés una venta.",
                    ],
                  },
                ]}
              />
              <Figura titulo="Un ejemplo: la cuenta Caja, que es un activo">
                <CuentaEnT
                  cuenta="Caja"
                  debe={[
                    { texto: "Ventas en efectivo", importe: ventaEnEfectivo },
                  ]}
                  haber={[{ texto: "Depósito en el banco", importe: deposito }]}
                  saldo={`Quedan ${enPesos(ventaEnEfectivo - deposito)} en la caja`}
                />
              </Figura>
              <Nota tono="cuidado">
                «debe» no quiere decir que debas algo, ni «haber» que lo tengas.
                Son sólo los nombres de los dos lados.
              </Nota>
              <Subtitulo>Cuarto, el asiento</Subtitulo>
              <Texto>
                Es la anotación de una operación. Siempre toca al menos dos
                cuentas, porque la plata va a un lado y sale de otro, y los dos
                lados suman lo mismo. Así se anota el pago de la luz:
              </Texto>
              <DosColumnas>
                <AsientoDeEjemplo titulo={luz.titulo} lineas={luz.asiento} />
                <Pasos
                  pasos={[
                    {
                      titulo: "Mirá el debe: Servicios",
                      detalle:
                        "Es un gasto y creció. Quiere decir que gastaste en luz.",
                    },
                    {
                      titulo: "Mirá el haber: Bancos",
                      detalle:
                        "Es un activo y bajó. Quiere decir que esa plata salió del banco.",
                    },
                    {
                      titulo: "Compará los totales",
                      detalle:
                        "Son iguales. Si no lo fueran, el sistema no lo dejaría guardar.",
                    },
                  ]}
                />
              </DosColumnas>
            </>
          ),
        },
        {
          id: "contabilidad-ejemplo",
          titulo: "Un mes de ejemplo, día por día",
          icono: <CalendarDays size={18} />,
          enBreve:
            "El mismo mes de la guía de Tesorería: acá se ve cómo se anota cada operación y cuánto se ganó.",
          contenido: (
            <>
              <Texto>
                Cada día tiene dos partes: qué pasó y qué significa, y el
                asiento con que se anota. Los asientos los arma el sistema: esto
                es para que los entiendas, no para que los cargues.
              </Texto>
              <div className="divide-y divide-slate-200 border-y border-slate-200">
                {MES_DE_EJEMPLO.map((item) => (
                  <div key={item.dia} data-entero className="py-5">
                    <DosColumnas>
                      <div>
                        <p className="text-sm font-semibold text-teal-700">
                          Día {item.dia}
                        </p>
                        <p className="font-semibold text-slate-900">
                          {item.titulo}
                        </p>
                        <p className="mt-1">{item.significa}</p>
                      </div>
                      <AsientoDeEjemplo
                        compacto
                        titulo={`Asiento del día ${item.dia}`}
                        lineas={item.asiento}
                      />
                    </DosColumnas>
                  </div>
                ))}
              </div>
              <Subtitulo>¿Cuánto ganó, y dónde está esa plata?</Subtitulo>
              <Texto>
                A las ventas se les resta lo que costó esa mercadería y los
                gastos del mes: vendió {enPesos(mes.ventas)} y ganó{" "}
                <strong>{enPesos(mes.ganancia)}</strong>. Pero la caja y el
                banco subieron sólo {enPesos(mes.plata - mes.alEmpezar)}.
              </Texto>
              <Texto>
                La diferencia no se perdió. Quedan {enPesos(mes.mercaderias)} en
                mercadería sin vender y {enPesos(mes.impuestosAFavor)} de
                impuestos ya adelantados, y todavía se le deben{" "}
                {enPesos(mes.proveedores)} al proveedor. Las dos cuentas llegan
                al mismo número:
              </Texto>
              <DosColumnas parejas>
                <Figura titulo="De las ventas a la ganancia">
                  <Cascada
                    escalones={[
                      { texto: "Ventas", importe: mes.ventas, tipo: "total" },
                      {
                        texto: "Costo de lo vendido",
                        importe: mes.costo,
                        tipo: "resta",
                      },
                      {
                        texto: "Servicios (luz)",
                        importe: mes.servicios,
                        tipo: "resta",
                      },
                      {
                        texto: "Comisión de la tarjeta",
                        importe: mes.comisiones,
                        tipo: "resta",
                      },
                      {
                        texto: "Ganancia",
                        importe: mes.ganancia,
                        tipo: "total",
                      },
                    ]}
                  />
                </Figura>
                <Figura titulo="Dónde está esa ganancia">
                  <Cascada
                    escalones={[
                      {
                        texto: "Plata de más en caja y banco",
                        importe: mes.plata - mes.alEmpezar,
                        tipo: "total",
                      },
                      {
                        texto: "Mercadería que quedó en el local",
                        importe: mes.mercaderias,
                        tipo: "suma",
                      },
                      {
                        texto: "Impuestos a favor",
                        importe: mes.impuestosAFavor,
                        tipo: "suma",
                      },
                      {
                        texto: "Lo que se le debe al proveedor",
                        importe: mes.proveedores,
                        tipo: "resta",
                      },
                      {
                        texto: "Ganancia",
                        importe: mes.ganancia,
                        tipo: "total",
                      },
                    ]}
                  />
                </Figura>
              </DosColumnas>
              <Nota>
                para que sea fácil de seguir, el ejemplo no incluye sueldos,
                alquiler ni impuestos del mes. En tu negocio también se restan.
              </Nota>
            </>
          ),
        },
        {
          id: "contabilidad-recorrido",
          titulo: "Qué hacés vos cada mes",
          icono: <Route size={18} />,
          enBreve:
            "Trabajás como siempre. Cuando termina el mes tocás un botón, completás lo que falta, mirás el resultado y lo cerrás.",
          ir: { texto: "Ir a Libro diario", onClick: () => onIr("diario") },
          contenido: (
            <>
              <Figura titulo="El recorrido, de la venta al cierre del año">
                <Recorrido
                  etapas={[
                    { titulo: "Trabajás", detalle: "Todos los días" },
                    {
                      titulo: "Generás los asientos",
                      detalle: "Una vez por mes",
                    },
                    {
                      titulo: "Completás y revisás",
                      detalle: "Una vez por mes",
                    },
                    { titulo: "Cerrás el mes", detalle: "Una vez por mes" },
                    { titulo: "Cerrás el año", detalle: "Una vez por año" },
                  ]}
                />
              </Figura>
              <Pasos
                pasos={[
                  {
                    titulo: "Trabajás",
                    detalle:
                      "Vendés, cobrás, comprás y pagás en el sistema. En Contabilidad no hacés nada.",
                  },
                  {
                    titulo: "Generás los asientos",
                    detalle: (
                      <>
                        Cuando termina el mes, en Libro diario tocás{" "}
                        <EnPantalla>Generar asientos</EnPantalla>, elegís el mes
                        y confirmás. El sistema anota todo lo que pasó.
                      </>
                    ),
                  },
                  {
                    titulo: "Completás y revisás",
                    detalle: (
                      <>
                        Con <EnPantalla>Nuevo asiento</EnPantalla> cargás lo que
                        el sistema no puede saber, como los sueldos. Después, en
                        Sumas y saldos, mirás si ganaste o perdiste.
                      </>
                    ),
                  },
                  {
                    titulo: "Cerrás el mes",
                    detalle: (
                      <>
                        En Libro diario, con <EnPantalla>Períodos</EnPantalla>.
                        Queda con candado para que nadie lo cambie por error. Si
                        trabajás con un contador, acuerden quién lo cierra.
                      </>
                    ),
                  },
                  {
                    titulo: "Cerrás el año",
                    detalle:
                      "En el mismo lugar, una vez por año. Se calcula la ganancia final y los ingresos y gastos vuelven a empezar de cero.",
                  },
                ]}
              />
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
          id: "contabilidad-diario",
          titulo: "Libro diario",
          icono: <BookOpen size={18} />,
          enBreve:
            "La lista de todos los asientos. Acá los generás, cargás los tuyos y corregís errores.",
          ir: { texto: "Ir a Libro diario", onClick: () => onIr("diario") },
          contenido: (
            <>
              <Texto>
                Cada renglón es un asiento, con su número, fecha, descripción y
                origen. Tocalo para ver qué cuentas usó. Lo del debe va a la
                izquierda; lo del haber, un poco corrido a la derecha.
              </Texto>
              <Subtitulo>Generar los asientos del mes</Subtitulo>
              <Texto>
                Los asientos no se arman en el momento de vender: se generan
                todos juntos cuando tocás{" "}
                <EnPantalla>Generar asientos</EnPantalla>. Podés hacerlo las
                veces que quieras, porque <strong>nunca se duplican</strong>:
                sólo agrega los que faltan. Si quedó algo pendiente, aparece el
                aviso «Hay documentos sin asiento».
              </Texto>
              <Nota>
                los impuestos del mes se agregan recién cuando el mes terminó.
                Si generaste antes, volvé a generar al mes siguiente.
              </Nota>
              <Subtitulo>Cargar un asiento a mano</Subtitulo>
              <Texto>
                Sirve para lo que no pasa por el sistema: sueldos,
                amortizaciones o la mercadería que ya tenías al empezar. El caso
                más común son los sueldos.
              </Texto>
              <DosColumnas>
                <Pasos
                  pasos={[
                    {
                      titulo: "Tocá «Nuevo asiento»",
                      detalle:
                        "Poné la fecha y una descripción clara: «Sueldos de noviembre».",
                    },
                    {
                      titulo: "Cargá una línea por cuenta",
                      detalle:
                        "Buscá la cuenta por nombre y escribí el importe en el debe o en el haber, nunca en los dos.",
                    },
                    {
                      titulo: "Esperá el cartel «Balancea»",
                      detalle:
                        "Aparece cuando los dos lados suman igual. Si no, te dice la diferencia y no te deja registrarlo.",
                    },
                    {
                      titulo: "El día que los pagás, usá Tesorería",
                      detalle:
                        "Registrá un egreso y elegí la cuenta contable «Sueldos a pagar». Así se cancela la deuda y el gasto no queda dos veces.",
                    },
                  ]}
                />
                <AsientoDeEjemplo
                  titulo={sueldos.titulo}
                  lineas={sueldos.asiento}
                />
              </DosColumnas>
              <Nota tono="cuidado">
                no cargues a mano una venta, un cobro, un pago a proveedor ni un
                movimiento de Tesorería: ya tienen su asiento automático y
                quedarían dos veces.
              </Nota>
              <Subtitulo>Corregir un asiento</Subtitulo>
              <Lista>
                <li>
                  <strong>Si lo cargaste a mano:</strong> menú{" "}
                  <EnPantalla>⋮</EnPantalla> ›{" "}
                  <EnPantalla>Anular asiento</EnPantalla>. No se borra: se
                  registra hoy uno al revés que lo deja sin efecto. Después
                  cargás el correcto.
                </li>
                <li>
                  <strong>Si lo armó el sistema:</strong> se corrige en el lugar
                  de origen. Por ejemplo, anulás la venta en Ventas y el asiento
                  contrario sale al generar.
                </li>
              </Lista>
            </>
          ),
        },
        {
          id: "contabilidad-sumas",
          titulo: "Sumas y saldos: cómo te fue",
          icono: <Scale size={18} />,
          enBreve:
            "Acá ves si ganaste o perdiste, qué tiene el negocio y qué debe, entre las fechas que elijas.",
          ir: { texto: "Ir a Sumas y saldos", onClick: () => onIr("sumas") },
          contenido: (
            <>
              <Texto>
                Elegís las fechas y tenés tres vistas de la misma información:
              </Texto>
              <TablaGuia
                etiqueta="Las tres vistas de Sumas y saldos"
                columnas={[
                  { titulo: "Vista" },
                  { titulo: "Qué contesta" },
                  { titulo: "Cuándo mirarla" },
                ]}
                filas={[
                  {
                    clave: "resultados",
                    celdas: [
                      "Resultados",
                      "¿Gané o perdí entre estas dos fechas?",
                      "Todos los meses. Es la primera que conviene mirar",
                    ],
                  },
                  {
                    clave: "patrimonial",
                    celdas: [
                      "Situación patrimonial",
                      "¿Qué tengo y qué debo hoy?",
                      "Al cerrar el año, o si te lo pide un banco",
                    ],
                  },
                  {
                    clave: "sumas",
                    celdas: [
                      "Sumas y saldos",
                      "¿Está todo bien anotado?",
                      "La que más usa el contador, para controlar",
                    ],
                  },
                ]}
              />
              <Subtitulo>Resultados</Subtitulo>
              <Texto>
                Es la misma resta del mes de ejemplo: ingresos menos gastos.
                Allá daba {enPesos(mes.ganancia)} de ganancia. Si un gasto te
                parece alto, tocá su nombre: se abre el <strong>mayor</strong>,
                con cada movimiento que lo formó.
              </Texto>
              <DosColumnas>
                <div className="space-y-4">
                  <Subtitulo>Situación patrimonial</Subtitulo>
                  <Texto>
                    Es una foto del negocio en un día. De un lado, todo lo que
                    hay. Del otro, de quién es: una parte se la debés a otros y
                    el resto es tuyo.
                  </Texto>
                  <Texto>
                    Por eso los dos lados siempre dan igual, como en el mes de
                    ejemplo: <strong>activo = pasivo + patrimonio neto</strong>.
                    La pantalla lo controla y te avisa si no cuadra.
                  </Texto>
                </div>
                <Figura titulo="Los dos lados miden lo mismo">
                  <BarrasIguales
                    barras={[
                      {
                        titulo: "Lo que hay (activo)",
                        tramos: [
                          {
                            texto: "Plata en caja y banco",
                            importe: mes.plata,
                            color: "teal",
                          },
                          {
                            texto: "Mercadería",
                            importe: mes.mercaderias,
                            color: "ambar",
                          },
                          {
                            texto: "Impuestos a favor",
                            importe: mes.impuestosAFavor,
                            color: "indigo",
                          },
                        ],
                      },
                      {
                        titulo: "De quién es (pasivo + patrimonio neto)",
                        tramos: [
                          {
                            texto: "Se le debe al proveedor",
                            importe: mes.proveedores,
                            color: "rosa",
                          },
                          {
                            texto: "Lo que ya tenía el negocio",
                            importe: mes.alEmpezar,
                            color: "violeta",
                          },
                          {
                            texto: "Lo que ganó este mes",
                            importe: mes.ganancia,
                            color: "verde",
                          },
                        ],
                      },
                    ]}
                  />
                </Figura>
              </DosColumnas>
              <Subtitulo>Sumas y saldos</Subtitulo>
              <Texto>
                Muestra cada cuenta con lo que traía, lo que se movió de cada
                lado y cómo quedó. Abajo tiene que decir{" "}
                <strong>Balancea</strong>: quiere decir que el debe y el haber
                suman lo mismo.
              </Texto>
              <Nota>
                <strong>Exportar</strong> baja a Excel la vista que estás
                mirando, con esas fechas. <strong>Ejercicio en curso</strong>{" "}
                pone las fechas desde que empezó tu año contable hasta hoy.
              </Nota>
            </>
          ),
        },
        {
          id: "contabilidad-plan",
          titulo: "Plan de cuentas",
          icono: <FolderTree size={18} />,
          enBreve:
            "La lista de todas las cuentas, ordenada por tipo. Ya viene armada: se toca sólo si querés ver algo por separado.",
          ir: { texto: "Ir a Plan de cuentas", onClick: () => onIr("plan") },
          contenido: (
            <>
              <DosColumnas>
                <div className="space-y-4">
                  <Texto>
                    Las cuentas están ordenadas como carpetas dentro de
                    carpetas. El código indica el lugar: cada punto es un nivel
                    más adentro. El primer número es el tipo: 1 activo, 2
                    pasivo, 3 patrimonio neto, 4 ingresos y 5 gastos.
                  </Texto>
                  <Lista>
                    <li>
                      <strong>Agrupa:</strong> es una carpeta. Suma lo que tiene
                      adentro y no recibe asientos.
                    </li>
                    <li>
                      <strong>Imputable:</strong> es donde se anota de verdad.
                    </li>
                    <li>
                      <strong>Sistema:</strong> la usan los asientos
                      automáticos. Le podés cambiar el nombre, pero no
                      desactivarla.
                    </li>
                  </Lista>
                </div>
                <Figura titulo="Un pedacito del plan">
                  <ArbolDelPlan
                    filas={[
                      { codigo: "5", nombre: "Egresos", uso: "Agrupa" },
                      {
                        codigo: "5.3",
                        nombre: "Gastos de administración",
                        uso: "Agrupa",
                      },
                      {
                        codigo: "5.3.01",
                        nombre: "Sueldos y jornales",
                        uso: "Imputable",
                      },
                      {
                        codigo: "5.3.03",
                        nombre: "Alquileres",
                        uso: "Imputable",
                      },
                      {
                        codigo: "5.3.04",
                        nombre: "Servicios",
                        uso: "Imputable",
                      },
                      {
                        codigo: "5.3.08",
                        nombre: "Monotributo",
                        uso: "Imputable · Sistema",
                      },
                    ]}
                  />
                </Figura>
              </DosColumnas>
              <Ejemplo titulo="ver la luz separada de internet">
                <p>
                  En <strong>Servicios</strong>, tocá ⋮ › Agregar subcuenta y
                  creá «Luz»; después repetilo con «Internet». Desde ahí, cuando
                  cargues el pago en Tesorería, elegís una u otra. Servicios
                  pasa a mostrar la suma de las dos.
                </p>
              </Ejemplo>
              <Nota>
                hacelo antes de empezar a usar la cuenta. Una que ya tiene
                asientos no puede pasar a ser carpeta: en ese caso, creá cuentas
                nuevas al lado, dentro de Gastos de administración.
              </Nota>
            </>
          ),
        },
        {
          id: "contabilidad-impuestos",
          titulo: "Impuestos",
          icono: <Landmark size={18} />,
          enBreve:
            "Te muestra cuánto te falta para el tope del monotributo, o cuánto IVA e ingresos brutos te tocan cada mes.",
          ir: { texto: "Ir a Impuestos", onClick: () => onIr("impuestos") },
          contenido: (
            <>
              <Texto>
                Primero completá <strong>Condición fiscal de la empresa</strong>
                : monotributo o responsable inscripto, la categoría y el
                porcentaje de ingresos brutos. La condición y la categoría están
                en tu constancia de ARCA; el porcentaje te lo dice tu contador.
              </Texto>
              <DosColumnas>
                <div className="space-y-4">
                  <Subtitulo>Si sos monotributista</Subtitulo>
                  <Texto>
                    Cada categoría tiene un tope de lo que podés facturar en 12
                    meses. La pantalla suma tus últimos 12 meses y te muestra
                    qué parte del tope llevás usada.
                  </Texto>
                  <Lista>
                    <li>
                      <strong>Corresponde por lo facturado</strong> es la
                      categoría que te toca con esos números. Si es más alta que
                      la tuya, hay que recategorizarse.
                    </li>
                    <li>
                      <strong>Vendido en 12 meses</strong> cuenta todas las
                      ventas, con y sin factura electrónica. Para ARCA valen
                      todas.
                    </li>
                  </Lista>
                  <Texto>
                    ARCA cambia los topes y las cuotas cada seis meses. Los que
                    usa el sistema están en la escala, en esa misma pantalla, y
                    se cambian con <EnPantalla>Actualizar escala</EnPantalla>.
                  </Texto>
                </div>
                <Figura titulo="Cuánto del tope llevás usado">
                  <MedidorDelTope />
                </Figura>
              </DosColumnas>
              <DosColumnas>
                <div className="space-y-4">
                  <Subtitulo>Si sos responsable inscripto</Subtitulo>
                  <Texto>
                    Al vender cobrás IVA que no es tuyo: es de ARCA. Al comprar
                    pagás IVA que podés descontar. Cada mes se paga la
                    diferencia.
                  </Texto>
                  <Lista>
                    <li>
                      <strong>Débito fiscal:</strong> el IVA de tus ventas.
                    </li>
                    <li>
                      <strong>Crédito fiscal:</strong> el IVA de tus compras.
                      Sólo cuenta si lo cargás en el{" "}
                      <strong>Libro IVA compras</strong>, factura por factura.
                    </li>
                    <li>
                      <strong>Percepciones:</strong> IVA que ya te cobraron por
                      adelantado.
                    </li>
                  </Lista>
                  <Texto>
                    Si un mes el crédito supera al débito, no pagás y lo que
                    sobra queda a favor para el mes siguiente.
                  </Texto>
                </div>
                <Figura titulo="El IVA de un mes">
                  <Cascada
                    escalones={[
                      {
                        texto: "IVA de lo que vendiste",
                        importe: IVA_DE_EJEMPLO.debito,
                        tipo: "total",
                      },
                      {
                        texto: "IVA de lo que compraste",
                        importe: IVA_DE_EJEMPLO.credito,
                        tipo: "resta",
                      },
                      {
                        texto: "Percepciones",
                        importe: IVA_DE_EJEMPLO.percepciones,
                        tipo: "resta",
                      },
                      {
                        texto: "A pagar",
                        importe: ivaAPagarDelEjemplo,
                        tipo: "total",
                      },
                    ]}
                  />
                </Figura>
              </DosColumnas>
              <Nota>
                esto sólo cambia las cuentas de la contabilidad. La letra de tus
                facturas sale de la condición frente al IVA que cargaste en
                Organización → Facturación.
              </Nota>
              <Subtitulo>Ingresos brutos</Subtitulo>
              <Texto>
                Es un impuesto de la provincia: un porcentaje de lo que vendés,
                ganes o no. Con un 3,5 %, por cada {enPesos(10_000_000n)}{" "}
                vendidos se pagan {enPesos(350_000n)}. Lo que ya te cobraron los
                proveedores por adelantado se descuenta. Si no lo querés
                calcular, dejá el campo vacío.
              </Texto>
              <Subtitulo>Cómo se registran y se pagan</Subtitulo>
              <Pasos
                pasos={[
                  {
                    titulo: "Generá los asientos del mes terminado",
                    detalle:
                      "Ahí se anota el impuesto como una deuda: todavía no salió plata.",
                  },
                  {
                    titulo: "Cuando lo pagás, cargalo en Tesorería",
                    detalle: (
                      <>
                        Nuevo movimiento › Sale plata. En la cuenta contable
                        elegí «Impuestos a pagar» para la cuota del monotributo,
                        «IVA a pagar» o «Ingresos brutos a pagar».
                      </>
                    ),
                  },
                ]}
              />
            </>
          ),
        },
        {
          id: "contabilidad-periodos",
          titulo: "Cerrar meses y ejercicios",
          icono: <CalendarCheck size={18} />,
          enBreve:
            "Cerrar es poner un candado: lo que ya revisaste no cambia más por error.",
          ir: { texto: "Ir a Libro diario", onClick: () => onIr("diario") },
          contenido: (
            <>
              <Texto>
                Conviene cerrar un mes cuando ya lo revisaste o cuando tu
                contador lo presentó. Se hace en Libro diario, con el botón{" "}
                <EnPantalla>Períodos</EnPantalla>.
              </Texto>
              <Figura titulo="Un año visto en septiembre">
                <MesesDelEjercicio cerrados={6} enCurso={8} />
              </Figura>
              <DosColumnas>
                <div className="space-y-3">
                  <Subtitulo>Cerrar un mes</Subtitulo>
                  <Lista>
                    <li>
                      El mes tiene que haber terminado y no tener documentos sin
                      asiento.
                    </li>
                    <li>
                      Cerrado, no se puede cargar, generar ni anular nada en ese
                      mes.
                    </li>
                    <li>
                      Si hace falta corregir, se puede reabrir, siempre que el
                      año no esté cerrado.
                    </li>
                  </Lista>
                </div>
                <div className="space-y-3">
                  <Subtitulo>Cerrar un ejercicio</Subtitulo>
                  <Lista>
                    <li>
                      El ejercicio es tu año contable: doce meses que terminan
                      en el mes de cierre. Suele ser diciembre; confirmalo con
                      tu contador, porque después del primer cierre ya no se
                      cambia.
                    </li>
                    <li>
                      Al cerrarlo, los ingresos y gastos vuelven a cero y la
                      ganancia o pérdida pasa a «Resultado del ejercicio». Ese
                      paso se llama <strong>refundición</strong> y lo hace el
                      sistema.
                    </li>
                    <li>
                      Se cierran en orden y sólo se puede reabrir el último.
                    </li>
                  </Lista>
                </div>
              </DosColumnas>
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
          id: "contabilidad-operaciones",
          titulo: "Qué asiento arma cada operación",
          icono: <FileText size={18} />,
          enBreve:
            "La lista de asientos automáticos, para cuando ves uno y querés saber de dónde salió.",
          contenido: (
            <>
              <TablaGuia
                etiqueta="Asientos automáticos"
                columnas={[
                  { titulo: "Operación" },
                  { titulo: "Debe (adónde fue)" },
                  { titulo: "Haber (de dónde salió)" },
                ]}
                filas={[
                  {
                    clave: "venta",
                    celdas: [
                      "Venta",
                      "Caja, banco, tarjetas o deudores, según cómo pagó",
                      "Ventas de mercaderías",
                    ],
                  },
                  {
                    clave: "costo",
                    celdas: [
                      "El costo de esa venta",
                      "Costo de mercaderías vendidas",
                      "Mercaderías",
                    ],
                  },
                  {
                    clave: "cobro",
                    celdas: [
                      "Pago de un cliente con cuenta corriente",
                      "Caja, banco o billetera",
                      "Deudores por ventas",
                    ],
                  },
                  {
                    clave: "factura",
                    celdas: [
                      "Factura de un proveedor",
                      "Mercaderías",
                      "Proveedores",
                    ],
                  },
                  {
                    clave: "pago",
                    celdas: [
                      "Pago a un proveedor",
                      "Proveedores",
                      "La cuenta de donde salió la plata",
                    ],
                  },
                  {
                    clave: "mermas",
                    celdas: [
                      "Mercadería rota o vencida que restaste del stock",
                      "Mermas y diferencias de stock",
                      "Mercaderías",
                    ],
                  },
                  {
                    clave: "empresas-envia",
                    celdas: [
                      "Mercadería que mandaste a otra empresa tuya",
                      "Créditos con otras empresas del dueño",
                      "Mercaderías",
                    ],
                  },
                  {
                    clave: "empresas-recibe",
                    celdas: [
                      "Mercadería que recibiste de otra empresa tuya",
                      "Mercaderías",
                      "Deudas con otras empresas del dueño",
                    ],
                  },
                  {
                    clave: "mp",
                    celdas: [
                      "Descuentos de Mercado Pago",
                      "Comisiones de tarjetas, costo de cuotas sin interés e impuestos a favor",
                      "La billetera de Mercado Pago",
                    ],
                  },
                  {
                    clave: "gasto",
                    celdas: [
                      "Egreso de Caja o de Tesorería",
                      "La cuenta contable que elegiste, o Gastos generales",
                      "La cuenta de donde salió la plata",
                    ],
                  },
                  {
                    clave: "ingreso",
                    celdas: [
                      "Ingreso de Caja o de Tesorería",
                      "La cuenta donde entró la plata",
                      "La cuenta contable que elegiste, u Otros ingresos",
                    ],
                  },
                ]}
              />
              <Subtitulo>Algunos con números</Subtitulo>
              <DosColumnas parejas>
                <AsientoDeEjemplo
                  titulo={ventaACuenta.titulo}
                  lineas={ventaACuenta.asiento}
                />
                <AsientoDeEjemplo
                  titulo={cobroDeCuenta.titulo}
                  lineas={cobroDeCuenta.asiento}
                />
                <AsientoDeEjemplo
                  titulo={devolucion.titulo}
                  lineas={devolucion.asiento}
                />
                <AsientoDeEjemplo
                  titulo={faltante.titulo}
                  lineas={faltante.asiento}
                />
              </DosColumnas>
              <Nota tono="cuidado">
                si un producto se vendió sin tener cargado cuánto costó, el
                sistema no lo inventa: registra la venta sin el costo y te avisa
                cuántas fueron. En ese caso la ganancia aparece más alta de lo
                que es. Cargá el costo al recibir la mercadería.
              </Nota>
            </>
          ),
        },
        {
          id: "contabilidad-contador",
          titulo: "Trabajar con tu contador",
          icono: <UserRoundPen size={18} />,
          enBreve:
            "Le mandás un link, entra con su usuario y ve sólo Finanzas. Vos decidís si puede modificar.",
          contenido: (
            <>
              <Texto>
                No ve ventas, stock, clientes ni configuración: sólo
                Contabilidad y, si querés, Tesorería.
              </Texto>
              <Pasos
                pasos={[
                  {
                    titulo: "Tocá «Contador», arriba a la derecha",
                    detalle:
                      "El botón lo ve quien administra los usuarios de la empresa.",
                  },
                  {
                    titulo: "Elegí qué puede hacer",
                    detalle: (
                      <>
                        <strong>Sólo ver</strong> mira y exporta.{" "}
                        <strong>Puede modificar</strong> además carga asientos,
                        genera los del mes y cierra períodos. También decidís si
                        ve Tesorería.
                      </>
                    ),
                  },
                  {
                    titulo: "Mandale el link",
                    detalle:
                      "Se copia o se envía por WhatsApp. Vale 7 días y una sola vez. Con ese link crea su usuario.",
                  },
                ]}
              />
              <Texto>
                En la misma ventana podés cambiarle el acceso o quitárselo
                cuando quieras. Lo que haya registrado queda.
              </Texto>
              <Subtitulo>Qué conviene preguntarle al empezar</Subtitulo>
              <Lista>
                <li>En qué mes cierra tu ejercicio.</li>
                <li>
                  Cómo cargar lo que ya tenías: mercadería, muebles, deudas y
                  préstamos. El sistema no lo sabe, y se carga una vez con un
                  asiento a mano.
                </li>
                <li>Tu porcentaje de ingresos brutos.</li>
                <li>Quién genera los asientos y cierra el mes.</li>
              </Lista>
            </>
          ),
        },
        {
          id: "contabilidad-preguntas",
          titulo: "Preguntas frecuentes",
          icono: <CircleHelp size={18} />,
          enBreve: "Los problemas que más aparecen y cómo resolverlos.",
          contenido: (
            <Preguntas
              preguntas={[
                {
                  pregunta: "Vendí hoy y no aparece nada en Contabilidad",
                  respuesta: (
                    <p>
                      Los asientos no se arman al vender. Tocá Generar asientos,
                      elegí el mes y van a aparecer.
                    </p>
                  ),
                },
                {
                  pregunta: "¿Pasa algo si genero dos veces el mismo mes?",
                  respuesta: (
                    <p>
                      No. Sólo agrega lo que falta. Podés generar todas las
                      semanas si querés ir viendo los números.
                    </p>
                  ),
                },
                {
                  pregunta: "La ganancia me parece demasiado alta",
                  respuesta: (
                    <>
                      <p>Casi siempre falta cargar algo. Revisá:</p>
                      <Lista>
                        <li>
                          Ventas sin costo: el sistema te avisa cuántas hubo al
                          generar.
                        </li>
                        <li>Los sueldos y las cargas sociales del mes.</li>
                        <li>
                          Gastos que pagaste por afuera y no están en Tesorería.
                        </li>
                        <li>
                          Los impuestos, que se agregan recién con el mes
                          terminado.
                        </li>
                      </Lista>
                    </>
                  ),
                },
                {
                  pregunta: "La mercadería aparece en negativo o muy baja",
                  respuesta: (
                    <p>
                      Pasa cuando ya tenías mercadería antes de usar el sistema:
                      las ventas la descuentan, pero nunca se cargó la que
                      había. Se arregla con un asiento inicial, que conviene
                      hacer con tu contador.
                    </p>
                  ),
                },
                {
                  pregunta: "No me deja cerrar el mes",
                  respuesta: (
                    <p>
                      Puede ser que el mes no haya terminado o que haya
                      documentos sin asiento. Generá los asientos de ese mes y
                      probá de nuevo.
                    </p>
                  ),
                },
                {
                  pregunta: "El dueño retiró plata para él. ¿Es un gasto?",
                  respuesta: (
                    <p>
                      No: no es un gasto del negocio. Registralo en Tesorería
                      como egreso y elegí la cuenta contable «Retiros del
                      titular». Así no baja la ganancia.
                    </p>
                  ),
                },
                {
                  pregunta:
                    "Compré mercadería. ¿Por qué no aparece como gasto?",
                  respuesta: (
                    <p>
                      Porque todavía la tenés: cambiaste plata por mercadería.
                      Pasa a ser un costo cuando la vendés.
                    </p>
                  ),
                },
                {
                  pregunta:
                    "Le mandé mercadería a otra empresa mía. ¿Es una venta?",
                  respuesta: (
                    <>
                      <p>
                        No. Pasa a lo que costó, sin ganancia: en una queda
                        anotado que le deben esa mercadería y en la otra, que la
                        debe. Se anota cuando la recibe.
                      </p>
                      <p>
                        Si después la pagan, registralo en Tesorería de las dos.
                        En la que mandó, un ingreso con la cuenta contable
                        «Créditos con otras empresas del dueño». En la que
                        recibió, un egreso con «Deudas con otras empresas del
                        dueño».
                      </p>
                      <p>
                        Si tienen distinto CUIT, preguntale a tu contador cómo
                        se factura.
                      </p>
                    </>
                  ),
                },
                {
                  pregunta: "Me equivoqué en un asiento",
                  respuesta: (
                    <p>
                      Si lo cargaste a mano, anulalo desde el menú ⋮ y cargá el
                      correcto. Si lo armó el sistema, corregí la operación
                      original: la venta, el pago o el movimiento.
                    </p>
                  ),
                },
              ]}
            />
          ),
        },
        {
          id: "contabilidad-glosario",
          titulo: "Glosario",
          icono: <BookOpenText size={18} />,
          enBreve: "Las palabras de esta pantalla, explicadas en una línea.",
          contenido: (
            <Glosario
              palabras={[
                {
                  palabra: "Asiento",
                  significado:
                    "La anotación de una operación, con sus dos lados iguales.",
                },
                {
                  palabra: "Partida doble",
                  significado:
                    "La regla de anotar todo dos veces: adónde fue y de dónde salió.",
                },
                {
                  palabra: "Contrapartida",
                  significado:
                    "La otra cuenta del asiento, la del lado contrario.",
                },
                {
                  palabra: "Mayor",
                  significado: "Todos los movimientos de una sola cuenta.",
                },
                {
                  palabra: "Saldo deudor y acreedor",
                  significado:
                    "Deudor, si suma más el debe. Acreedor, si suma más el haber.",
                },
                {
                  palabra: "Costo de lo vendido",
                  significado:
                    "Lo que te había costado la mercadería que vendiste.",
                },
                {
                  palabra: "Patrimonio neto",
                  significado:
                    "Lo que queda para los dueños: lo que hay menos lo que se debe.",
                },
                {
                  palabra: "Ejercicio",
                  significado: "El año contable, de doce meses.",
                },
                {
                  palabra: "Refundición",
                  significado:
                    "El asiento de fin de año que deja ingresos y gastos en cero y muestra la ganancia.",
                },
                {
                  palabra: "Amortización",
                  significado:
                    "El desgaste de los muebles y equipos, repartido como gasto a lo largo de los años.",
                },
                {
                  palabra: "Percepción y retención",
                  significado:
                    "Impuesto que te cobran o descuentan por adelantado. Después se resta de lo que tenés que pagar.",
                },
                {
                  palabra: "Recategorización",
                  significado:
                    "Cambiar de categoría en el monotributo según lo que facturaste.",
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
      titulo="Guía de Contabilidad"
      resumen="Cómo saber si el negocio gana, qué tiene y qué debe. Explicado para quien no es contador, con ejemplos."
      partes={partes}
    />
  );
}
