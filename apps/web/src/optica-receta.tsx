import { useRef, useState } from "react";
import { ArrowLeftRight, Ban, ChevronDown, Eye, Save, X } from "lucide-react";
import {
  BASES_DE_PRISMA,
  USOS_DE_RECETA,
  type GraduacionDeOjo,
  type GraduacionDeReceta,
  type RecetaDeOptica,
  type UsoDeReceta,
} from "@gestion/contracts";

import { Ayuda } from "./ayuda";
import { Boton } from "./boton";
import { ElegirCliente } from "./elegir-cliente";
import { botonTexto } from "./lib/botones";
import { hoyEnArgentina, masPlazo, mensajeDe } from "./lib/mascotas";
import {
  camposDelUso,
  DE_ANTEOJOS,
  DE_CONTACTO,
  escribirMedida,
  esferaDeCerca,
  graduacionEscrita,
  graduacionParaEscribir,
  leerMedida,
  medida,
  MEDIDAS,
  MENOS_USADAS,
  nombreDeBase,
  nombreDeUso,
  transponer,
  type CampoDeOjo,
  type GraduacionEscrita,
  type OjoEscrito,
} from "./lib/optica";
import { anularReceta, cambiarReceta, crearReceta } from "./lib/optica-api";
import { columnasConDatos } from "./lib/optica-imprimir";
import { useUnaVez } from "./lib/una-vez";
import { Campo, Pie, type AlGuardar } from "./mascota-dialogos";
import { ProductFilterSelect } from "./product-filter-select";
import { SelectorFecha } from "./selector-fecha";
import { PayableDialog, field } from "./supplier-payables/dialog";

type Sesion = { token: string; organizationId: string };

const OJOS = [
  ["od", "Ojo derecho", "OD"],
  ["oi", "Ojo izquierdo", "OI"],
] as const;

const RENOVAR = [
  { texto: "6 meses", meses: 6 },
  { texto: "1 año", meses: 12 },
  { texto: "2 años", meses: 24 },
] as const;

/** La graduación como en el papel: una fila por ojo. */
export function TablaDeGraduacion({
  graduacion: g,
  uso,
}: {
  graduacion: GraduacionDeReceta;
  uso: UsoDeReceta;
}) {
  const columnas = columnasConDatos(g, uso);
  const deCerca = OJOS.flatMap(([ojo, , corto]) => {
    const valor = esferaDeCerca(g[ojo]);
    return valor === null ? [] : [`${corto} ${medida("esfera", valor)}`];
  });
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="text-xs text-slate-500">
              <th className="py-1 pr-2 text-left font-medium">Ojo</th>
              {columnas.map((campo) => (
                <th
                  key={campo}
                  className="px-2 py-1 text-center font-medium whitespace-nowrap"
                >
                  {MEDIDAS[campo].titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {OJOS.map(([ojo, nombre]) => (
              <tr key={ojo} className="border-t border-slate-100">
                <th className="py-2 pr-2 text-left font-medium whitespace-nowrap text-slate-700">
                  {nombre}
                </th>
                {columnas.map((campo) => (
                  <td
                    key={campo}
                    className="px-2 py-2 text-center font-semibold whitespace-nowrap text-slate-900"
                  >
                    {medida(campo, g[ojo][campo])}
                    {campo === "prisma" && g[ojo].base ? (
                      <span className="block text-xs font-normal text-slate-500">
                        {nombreDeBase(g[ojo].base)}
                      </span>
                    ) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {deCerca.length || g.distanciaTotal !== null || g.colorDeContacto ? (
        <p className="mt-1 border-t border-slate-100 pt-2 text-xs text-slate-500">
          {[
            deCerca.length ? `Esfera de cerca: ${deCerca.join(" · ")}` : null,
            g.distanciaTotal !== null
              ? `Distancia entre pupilas: ${medida("distancia", g.distanciaTotal)} mm`
              : null,
            g.colorDeContacto ? `Color: ${g.colorDeContacto}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}
    </div>
  );
}

/** Los campos de un ojo, en fila en la compu y de a tres en el celular. */
function CamposDelOjo({
  nombre,
  corto,
  ojo,
  campos,
  onCambiar,
}: {
  nombre: string;
  corto: string;
  ojo: OjoEscrito;
  campos: readonly CampoDeOjo[];
  onCambiar: (cambio: Partial<OjoEscrito>) => void;
}) {
  const leido = Object.fromEntries(
    campos.map((campo) => [
      campo,
      leerMedida(ojo[campo], MEDIDAS[campo].divisor) ?? null,
    ]),
  ) as unknown as GraduacionDeOjo;
  const alReves = transponer(leido);
  const cerca = esferaDeCerca(leido);
  return (
    <fieldset className="rounded-xl border border-slate-200 p-3">
      <legend className="px-1 text-sm font-semibold text-slate-800">
        {nombre} <span className="font-normal text-slate-400">({corto})</span>
      </legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(84px,1fr))]">
        {campos.map((campo) => {
          const { titulo, nombre: que, ejemplo } = MEDIDAS[campo];
          return (
            <label key={campo} className="min-w-0 text-xs text-slate-500">
              <span className="block truncate">{titulo}</span>
              <input
                aria-label={`${que} del ${nombre.toLocaleLowerCase("es")}`}
                inputMode={campo === "eje" ? "numeric" : "text"}
                autoComplete="off"
                maxLength={8}
                placeholder={ejemplo}
                value={ojo[campo]}
                onChange={(e) => onCambiar({ [campo]: e.target.value })}
                onBlur={() => {
                  // Queda como en la receta: con su signo y dos decimales.
                  const valor = leerMedida(ojo[campo], MEDIDAS[campo].divisor);
                  if (valor != null)
                    onCambiar({
                      [campo]: escribirMedida(valor, MEDIDAS[campo]),
                    });
                }}
                className={`${field} mt-1 px-2 text-center font-medium tabular-nums placeholder:font-normal placeholder:text-slate-300`}
              />
            </label>
          );
        })}
        {campos.includes("prisma") ? (
          <div className="col-span-2 min-w-32 text-xs text-slate-500 sm:col-span-1">
            <span className="mb-1 block">Base del prisma</span>
            <ProductFilterSelect
              compact
              label={`Base del prisma del ${nombre.toLocaleLowerCase("es")}`}
              icon={null}
              value={ojo.base}
              options={[
                { value: "", label: "No lleva" },
                ...BASES_DE_PRISMA.map(({ codigo, nombre: label }) => ({
                  value: codigo,
                  label,
                })),
              ]}
              onChange={(base) =>
                onCambiar({ base: base as OjoEscrito["base"] })
              }
            />
          </div>
        ) : null}
      </div>
      {alReves || cerca !== null ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          {cerca !== null ? (
            <span>
              De cerca:{" "}
              <strong className="font-semibold text-slate-700">
                {medida("esfera", cerca)}
              </strong>
            </span>
          ) : null}
          {alReves ? (
            <button
              type="button"
              title="Es la misma graduación escrita con el cilindro del otro signo."
              onClick={() =>
                onCambiar({
                  esfera: escribirMedida(alReves.esfera, MEDIDAS.esfera),
                  cilindro: escribirMedida(alReves.cilindro, MEDIDAS.cilindro),
                  eje: escribirMedida(alReves.eje, MEDIDAS.eje),
                })
              }
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-teal-700 hover:bg-teal-50"
            >
              <ArrowLeftRight size={13} aria-hidden />
              <span className="text-xs font-medium">
                Pasar a {medida("esfera", alReves.esfera)}{" "}
                {medida("cilindro", alReves.cilindro)} ×{" "}
                {medida("eje", alReves.eje)}
              </span>
            </button>
          ) : null}
        </p>
      ) : null}
    </fieldset>
  );
}

/** Alta y corrección de una receta. */
export function EditorDeReceta({
  token,
  organizationId,
  branchId,
  receta,
  cliente: fijo,
  uso: usoInicial = "LEJOS",
  onCerrar,
  onGuardada,
}: Sesion & {
  branchId?: string;
  receta?: RecetaDeOptica;
  /** Ya se sabe de quién es: no se elige. */
  cliente?: { id: string; name: string };
  uso?: UsoDeReceta;
  onCerrar: () => void;
  onGuardada: AlGuardar;
}) {
  const hoy = hoyEnArgentina();
  const deQuien = receta?.cliente ?? fijo;
  const [cliente, setCliente] = useState(deQuien?.id ?? "");
  const [fecha, setFecha] = useState(receta?.fecha ?? hoy);
  const [uso, setUso] = useState<UsoDeReceta>(receta?.uso ?? usoInicial);
  const [medico, setMedico] = useState(receta?.medico ?? "");
  const [matricula, setMatricula] = useState(receta?.matricula ?? "");
  const [g, setG] = useState<GraduacionEscrita>(() =>
    graduacionParaEscribir(receta?.graduacion),
  );
  const [notas, setNotas] = useState(receta?.notas ?? "");
  const [renovarEl, setRenovarEl] = useState(receta?.renovarEl ?? "");
  const cargada = receta?.graduacion;
  const [todas, setTodas] = useState(
    Boolean(
      cargada &&
      (["od", "oi"] as const).some((ojo) =>
        MENOS_USADAS.some((campo) => cargada[ojo][campo] !== null),
      ),
    ),
  );
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  // El mismo id en cada reintento: no se carga dos veces.
  const id = useRef(crypto.randomUUID());
  const deContacto = uso === "CONTACTO";
  const campos = deContacto
    ? DE_CONTACTO
    : todas
      ? camposDelUso(uso)
      : DE_ANTEOJOS;

  const guardar = () =>
    unaVez(async () => {
      if (!cliente) return setError("Elegí de quién es la receta.");
      const leida = graduacionEscrita(g, uso);
      if ("error" in leida) return setError(leida.error);
      setError("");
      const datos = {
        fecha,
        uso,
        medico: medico.trim() || null,
        matricula: matricula.trim() || null,
        graduacion: leida.graduacion,
        notas: notas.trim() || null,
        renovarEl: renovarEl || null,
      };
      try {
        const { id: guardada } = receta
          ? await cambiarReceta(token, organizationId, receta.id, {
              ...datos,
              expectedUpdatedAt: receta.updatedAt,
            })
          : await crearReceta(token, organizationId, {
              ...datos,
              id: id.current,
              customerId: cliente,
            });
        await onGuardada(
          receta ? "Receta corregida." : "Receta guardada.",
          guardada,
        );
      } catch (causa) {
        setError(mensajeDe(causa));
      }
    });

  return (
    <PayableDialog
      amplio
      title={
        receta ? `Corregir receta de ${receta.cliente.name}` : "Nueva receta"
      }
      icono={<Eye size={20} />}
      onClose={onCerrar}
    >
      <form
        onSubmit={(evento) => {
          evento.preventDefault();
          void guardar();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Campo titulo="Cliente" className="sm:col-span-2 lg:col-span-4">
            {deQuien ? (
              <p className="flex h-10 items-center rounded-lg bg-slate-50 px-3 font-medium text-slate-800">
                {deQuien.name}
              </p>
            ) : (
              <ElegirCliente
                token={token}
                organizationId={organizationId}
                {...(branchId ? { branchId } : {})}
                etiqueta="Cliente"
                valor={cliente}
                onElegir={setCliente}
              />
            )}
          </Campo>
          <Campo titulo="Para qué es">
            <ProductFilterSelect
              compact
              label="Para qué es"
              icon={null}
              value={uso}
              options={USOS_DE_RECETA.map(({ codigo, nombre }) => ({
                value: codigo,
                label: nombre,
              }))}
              onChange={(valor) => setUso(valor as UsoDeReceta)}
            />
          </Campo>
          <Campo titulo="Fecha de la receta">
            <SelectorFecha
              compact
              label="Fecha de la receta"
              value={fecha}
              max={hoy}
              permitirVacio={false}
              onChange={setFecha}
            />
          </Campo>
          <Campo titulo="Médico (opcional)">
            <input
              aria-label="Médico"
              maxLength={120}
              value={medico}
              onChange={(e) => setMedico(e.target.value)}
              className={field}
            />
          </Campo>
          <Campo titulo="Matrícula (opcional)">
            <input
              aria-label="Matrícula del médico"
              maxLength={40}
              value={matricula}
              onChange={(e) => setMatricula(e.target.value)}
              className={field}
            />
          </Campo>
        </div>

        <div className="mt-4 mb-2 flex flex-wrap items-center gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            Graduación
            <Ayuda titulo="Cómo se escribe">
              Con su signo y como está en la receta: −2,25 o +1,50. Si un ojo no
              lleva nada, dejalo vacío; si es neutro, poné 0.
            </Ayuda>
          </h3>
          {!deContacto ? (
            <button
              type="button"
              aria-expanded={todas}
              onClick={() => setTodas(!todas)}
              className={`${botonTexto} ml-auto`}
            >
              <ChevronDown
                size={14}
                aria-hidden
                className={todas ? "rotate-180" : ""}
              />
              {todas ? "Menos medidas" : "Altura y prisma"}
            </button>
          ) : null}
        </div>
        <div className="grid gap-3">
          {OJOS.map(([ojo, nombre, corto]) => (
            <CamposDelOjo
              key={ojo}
              nombre={nombre}
              corto={corto}
              ojo={g[ojo]}
              campos={campos}
              onCambiar={(cambio) =>
                setG((antes) => ({
                  ...antes,
                  [ojo]: { ...antes[ojo], ...cambio },
                }))
              }
            />
          ))}
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {deContacto ? (
            <Campo titulo="Color (opcional)">
              <input
                aria-label="Color de los lentes de contacto"
                maxLength={40}
                value={g.colorDeContacto}
                onChange={(e) =>
                  setG({ ...g, colorDeContacto: e.target.value })
                }
                className={field}
              />
            </Campo>
          ) : (
            <Campo titulo="Distancia entre pupilas en mm, si vino una sola">
              <input
                aria-label="Distancia entre pupilas"
                inputMode="decimal"
                maxLength={6}
                placeholder="63"
                value={g.distanciaTotal}
                onChange={(e) => setG({ ...g, distanciaTotal: e.target.value })}
                className={field}
              />
            </Campo>
          )}
          <Campo titulo="Próximo control (opcional): te lo recordamos en «Para avisar»">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1 basis-40">
                <SelectorFecha
                  compact
                  label="Próximo control"
                  value={renovarEl}
                  min={fecha}
                  onChange={setRenovarEl}
                />
              </div>
              {RENOVAR.map((plazo) => (
                <button
                  key={plazo.texto}
                  type="button"
                  aria-label={`Dentro de ${plazo.texto}`}
                  onClick={() => setRenovarEl(masPlazo(fecha, plazo))}
                  className="h-10 whitespace-nowrap rounded-md bg-slate-100 px-2.5 text-slate-700 hover:bg-teal-50 hover:text-teal-700"
                >
                  <span className="text-xs font-medium">{plazo.texto}</span>
                </button>
              ))}
            </div>
          </Campo>
          <Campo titulo="Notas (opcional)" className="sm:col-span-2">
            <textarea
              aria-label="Notas de la receta"
              rows={2}
              maxLength={1000}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              className={`${field} h-auto py-2`}
            />
          </Campo>
        </div>
        <Pie error={error}>
          <Boton icono={<X size={15} />} tecla="Esc" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            variante="primario"
            icono={<Save size={15} />}
            disabled={enviando}
          >
            Guardar receta
          </Boton>
        </Pie>
      </form>
    </PayableDialog>
  );
}

/** Pide el motivo y anula: nada se borra. */
export function AnularConMotivo({
  titulo,
  explicacion,
  ejemplo,
  boton,
  onAnular,
  onCerrar,
}: {
  titulo: string;
  explicacion: string;
  ejemplo: string;
  boton: string;
  /** Si falla, el mensaje queda a la vista y no se cierra. */
  onAnular: (motivo: string) => Promise<void>;
  onCerrar: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  return (
    <PayableDialog title={titulo} icono={<Ban size={20} />} onClose={onCerrar}>
      <form
        onSubmit={(evento) => {
          evento.preventDefault();
          void unaVez(async () => {
            if (motivo.trim().length < 3)
              return setError("Contá por qué se anula.");
            setError("");
            try {
              await onAnular(motivo.trim());
            } catch (causa) {
              setError(mensajeDe(causa));
            }
          });
        }}
      >
        <p className="mb-4 text-sm text-slate-600">{explicacion}</p>
        <Campo titulo="Motivo">
          <input
            aria-label="Motivo"
            autoFocus
            maxLength={300}
            placeholder={ejemplo}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            className={field}
          />
        </Campo>
        <Pie error={error}>
          <Boton icono={<X size={15} />} tecla="Esc" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            variante="peligro"
            icono={<Ban size={15} />}
            disabled={enviando}
          >
            {boton}
          </Boton>
        </Pie>
      </form>
    </PayableDialog>
  );
}

export function AnularReceta({
  token,
  organizationId,
  receta,
  onCerrar,
  onGuardada,
}: Sesion & {
  receta: RecetaDeOptica;
  onCerrar: () => void;
  onGuardada: AlGuardar;
}) {
  return (
    <AnularConMotivo
      titulo="Anular receta"
      explicacion={`La receta de ${nombreDeUso(receta.uso).toLocaleLowerCase("es")} de ${receta.cliente.name} queda guardada como anulada, con el motivo. No se borra.`}
      ejemplo="Ej.: se cargó a otro cliente"
      boton="Anular receta"
      onCerrar={onCerrar}
      onAnular={async (motivo) => {
        await anularReceta(token, organizationId, receta.id, motivo);
        await onGuardada("Receta anulada.", receta.id);
      }}
    />
  );
}
