import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Ban,
  MessageCircle,
  PawPrint,
  Plus,
  Save,
  Stethoscope,
  X,
} from "lucide-react";
import {
  ESPECIES,
  TIPOS_DE_ATENCION,
  type AtencionDeMascota,
  type DuenoDeMascota,
  type Especie,
  type Mascota,
  type SexoDeMascota,
  type TipoDeAtencion,
} from "@gestion/contracts";

import { Boton } from "./boton";
import { CustomerEditor } from "./customer-editor";
import { getNombresDeListas, getParties, type Party } from "./lib/api";
import {
  anularAtencion,
  cambiarMascota,
  cargarAtencion,
  corregirAtencion,
  crearMascota,
} from "./lib/mascotas-api";
import {
  hoyEnArgentina,
  masPlazo,
  mensajeDe,
  nombreDeTipo,
  numeroEscrito,
  paraEscribir,
  PLAZOS,
  sugerencias,
} from "./lib/mascotas";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { useUnaVez } from "./lib/una-vez";
import { whatsappLink } from "./lib/whatsapp-link";
import { ProductFilterSelect } from "./product-filter-select";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { SelectorFecha } from "./selector-fecha";
import { PayableDialog, field } from "./supplier-payables/dialog";

/** Se cierra recién cuando la pantalla ya tiene los datos nuevos. */
export type AlGuardar = (mensaje: string, id: string) => Promise<void>;

type Sesion = { token: string; organizationId: string };

export function Campo({
  titulo,
  children,
  className = "",
}: {
  titulo: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`text-sm text-slate-500 ${className}`}>
      <p className="mb-1">{titulo}</p>
      {children}
    </div>
  );
}

export function Pie({
  error,
  children,
}: {
  error: string;
  children: ReactNode;
}) {
  return (
    <>
      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
        {children}
      </div>
    </>
  );
}

/** Alta y cambio de una mascota. El dueño es un cliente, nuevo o de siempre. */
export function EditorDeMascota({
  token,
  organizationId,
  branchId,
  mascota,
  dueno,
  onCerrar,
  onGuardada,
}: Sesion & {
  branchId?: string;
  mascota?: Mascota;
  /** Viene de la ficha de ese cliente: ya se sabe de quién es. */
  dueno?: { id: string; name: string };
  onCerrar: () => void;
  onGuardada: AlGuardar;
}) {
  const memoria = useMemoriaDePantallas();
  const [clientes, setClientes] = useState<Party[]>(memoria?.clientes ?? []);
  const [listas, setListas] = useState<{ id: string; name: string }[]>([]);
  const [altaDeCliente, setAltaDeCliente] = useState(false);
  const inicial = mascota?.dueno ?? dueno;
  const [cliente, setCliente] = useState(inicial?.id ?? "");
  const [nombre, setNombre] = useState(mascota?.name ?? "");
  const [especie, setEspecie] = useState<Especie>(mascota?.especie ?? "PERRO");
  const [raza, setRaza] = useState(mascota?.raza ?? "");
  const [sexo, setSexo] = useState<SexoDeMascota | "">(mascota?.sexo ?? "");
  const [castrada, setCastrada] = useState(
    mascota?.castrada == null ? "" : mascota.castrada ? "si" : "no",
  );
  const [nacimiento, setNacimiento] = useState(mascota?.nacimiento ?? "");
  const [color, setColor] = useState(mascota?.color ?? "");
  const [microchip, setMicrochip] = useState(mascota?.microchip ?? "");
  const [alergias, setAlergias] = useState(mascota?.alergias ?? "");
  const [notas, setNotas] = useState(mascota?.notas ?? "");
  const [fallecidaOn, setFallecidaOn] = useState(mascota?.fallecidaOn ?? "");
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  // El mismo id en cada reintento: no se crea dos veces.
  const id = useRef(crypto.randomUUID());
  const hoy = hoyEnArgentina();
  const elegible = !dueno;

  useEffect(() => {
    if (!elegible) return;
    let vigente = true;
    void getParties(token, organizationId, "customers")
      .then((leidos) => {
        if (!vigente) return;
        if (memoria) memoria.clientes = leidos;
        setClientes(leidos);
      })
      .catch(() => undefined);
    void getNombresDeListas(token, organizationId)
      .then((leidas) => vigente && setListas(leidas))
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [elegible, memoria, token, organizationId]);

  const opciones = useMemo(() => {
    const activos = clientes
      .filter((c) => c.active)
      .map((c) => ({
        value: c.id,
        label: [c.name, c.billingTaxId || c.document, c.billingPhone]
          .filter(Boolean)
          .join(" · "),
      }));
    return inicial && !activos.some((o) => o.value === inicial.id)
      ? [{ value: inicial.id, label: inicial.name }, ...activos]
      : activos;
  }, [clientes, inicial]);

  const guardar = () =>
    unaVez(async () => {
      if (!cliente) return setError("Elegí de quién es la mascota.");
      if (!nombre.trim()) return setError("Escribí el nombre de la mascota.");
      setError("");
      const datos = {
        customerId: cliente,
        name: nombre.trim(),
        especie,
        raza: raza.trim() || null,
        sexo: sexo || null,
        castrada: castrada ? castrada === "si" : null,
        nacimiento: nacimiento || null,
        color: color.trim() || null,
        microchip: microchip.trim() || null,
        alergias: alergias.trim() || null,
        notas: notas.trim() || null,
        fallecidaOn: fallecidaOn || null,
      };
      try {
        const { id: guardada } = mascota
          ? await cambiarMascota(token, organizationId, mascota.id, {
              ...datos,
              expectedUpdatedAt: mascota.updatedAt,
            })
          : await crearMascota(token, organizationId, {
              ...datos,
              id: id.current,
            });
        await onGuardada(
          mascota ? "Mascota guardada." : `${datos.name} ya tiene su ficha.`,
          guardada,
        );
      } catch (causa) {
        setError(mensajeDe(causa));
      }
    });

  return (
    <>
      <PayableDialog
        title={mascota ? `Editar a ${mascota.name}` : "Nueva mascota"}
        icono={<PawPrint size={20} />}
        onClose={onCerrar}
      >
        <form
          onSubmit={(evento) => {
            evento.preventDefault();
            void guardar();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo titulo="Dueño" className="sm:col-span-2">
              {dueno ? (
                <p className="flex h-10 items-center rounded-lg bg-slate-50 px-3 font-medium text-slate-800">
                  {dueno.name}
                </p>
              ) : (
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-0 flex-1 basis-60">
                    <SearchableSaleSelect
                      floatingOptions
                      label="Dueño"
                      placeholder="Buscá al cliente por nombre, documento o teléfono…"
                      value={cliente}
                      options={opciones}
                      maxResults={30}
                      onChange={setCliente}
                    />
                  </div>
                  <Boton
                    variante="suave"
                    icono={<Plus size={15} />}
                    onClick={() => setAltaDeCliente(true)}
                  >
                    Cliente nuevo
                  </Boton>
                </div>
              )}
            </Campo>
            <Campo titulo="Nombre">
              <input
                aria-label="Nombre de la mascota"
                autoFocus={Boolean(inicial)}
                maxLength={80}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className={field}
              />
            </Campo>
            <Campo titulo="Especie">
              <ProductFilterSelect
                compact
                label="Especie"
                icon={null}
                value={especie}
                options={ESPECIES.map(({ codigo, nombre: label }) => ({
                  value: codigo,
                  label,
                }))}
                onChange={(valor) => setEspecie(valor as Especie)}
              />
            </Campo>
            <Campo titulo="Raza (opcional)">
              <input
                aria-label="Raza"
                maxLength={80}
                placeholder="Ej.: caniche, mestizo…"
                value={raza}
                onChange={(e) => setRaza(e.target.value)}
                className={field}
              />
            </Campo>
            <Campo titulo="Fecha de nacimiento (aproximada sirve)">
              <SelectorFecha
                compact
                label="Fecha de nacimiento"
                value={nacimiento}
                max={hoy}
                onChange={setNacimiento}
              />
            </Campo>
            <Campo titulo="Sexo">
              <ProductFilterSelect
                compact
                label="Sexo"
                icon={null}
                value={sexo}
                options={[
                  { value: "", label: "Sin cargar" },
                  { value: "HEMBRA", label: "Hembra" },
                  { value: "MACHO", label: "Macho" },
                ]}
                onChange={(valor) => setSexo(valor as SexoDeMascota | "")}
              />
            </Campo>
            <Campo titulo="Castración">
              <ProductFilterSelect
                compact
                label="Castración"
                icon={null}
                value={castrada}
                options={[
                  { value: "", label: "Sin cargar" },
                  { value: "si", label: "Sí" },
                  { value: "no", label: "No" },
                ]}
                onChange={setCastrada}
              />
            </Campo>
            <Campo titulo="Color o señas (opcional)">
              <input
                aria-label="Color o señas"
                maxLength={80}
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className={field}
              />
            </Campo>
            <Campo titulo="Microchip (opcional)">
              <input
                aria-label="Microchip"
                maxLength={32}
                value={microchip}
                onChange={(e) => setMicrochip(e.target.value)}
                className={field}
              />
            </Campo>
            <Campo
              titulo="Alergias o cuidados (se ven siempre arriba de su ficha)"
              className="sm:col-span-2"
            >
              <input
                aria-label="Alergias o cuidados"
                maxLength={500}
                placeholder="Ej.: alérgica a la penicilina, muerde…"
                value={alergias}
                onChange={(e) => setAlergias(e.target.value)}
                className={field}
              />
            </Campo>
            <Campo titulo="Notas (opcional)" className="sm:col-span-2">
              <textarea
                aria-label="Notas"
                rows={2}
                maxLength={1000}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                className={`${field} h-auto py-2`}
              />
            </Campo>
            {mascota ? (
              <Campo titulo="Falleció (no se avisa más por ella)">
                <SelectorFecha
                  compact
                  label="Fecha de fallecimiento"
                  value={fallecidaOn}
                  vacio="No"
                  max={hoy}
                  {...(nacimiento ? { min: nacimiento } : {})}
                  onChange={setFallecidaOn}
                />
              </Campo>
            ) : null}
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
              Guardar mascota
            </Boton>
          </Pie>
        </form>
      </PayableDialog>
      {altaDeCliente ? (
        <CustomerEditor
          customers={clientes}
          priceLists={listas}
          token={token}
          organizationId={organizationId}
          {...(branchId ? { branchId } : {})}
          onClose={() => setAltaDeCliente(false)}
          onSaved={(nuevo) => {
            // La lista nueva primero: si no, se ve un instante sin su nombre.
            void getParties(token, organizationId, "customers")
              .then((leidos) => {
                if (memoria) memoria.clientes = leidos;
                setClientes(leidos);
                setCliente(nuevo);
              })
              .catch(() =>
                setError(
                  "El cliente se guardó, pero no se pudo actualizar la lista. Cerrá y volvé a abrir.",
                ),
              )
              .finally(() => setAltaDeCliente(false));
          }}
        />
      ) : null}
    </>
  );
}

/** Lo que cada tipo pide en el renglón principal. */
const QUE_SE_HIZO: Record<TipoDeAtencion, string> = {
  CONSULTA: "Motivo de la consulta",
  VACUNA: "Qué vacuna",
  DESPARASITACION: "Interna, externa o el producto",
  CIRUGIA: "Qué cirugía",
  ESTUDIO: "Qué estudio",
  PELUQUERIA: "Qué se hizo",
};
const PROXIMA: Record<TipoDeAtencion, string> = {
  CONSULTA: "Próximo control",
  VACUNA: "Próxima dosis",
  DESPARASITACION: "Próxima dosis",
  CIRUGIA: "Próximo control",
  ESTUDIO: "Próximo control",
  PELUQUERIA: "Próximo baño",
};

/** Un renglón de la historia clínica: nuevo o para corregir. */
export function EditorDeAtencion({
  token,
  organizationId,
  mascota,
  atencion,
  inicial,
  turnoId,
  onCerrar,
  onGuardada,
}: Sesion & {
  mascota: Pick<Mascota, "id" | "name" | "especie">;
  atencion?: AtencionDeMascota;
  /** Lo que le tocaba: abre con esa vacuna ya puesta. */
  inicial?: { tipo: TipoDeAtencion; titulo: string; profesional?: string };
  /** El turno que se atiende: queda Atendido al guardar. */
  turnoId?: string;
  onCerrar: () => void;
  onGuardada: AlGuardar;
}) {
  const hoy = hoyEnArgentina();
  const [tipo, setTipo] = useState<TipoDeAtencion>(
    atencion?.tipo ?? inicial?.tipo ?? "CONSULTA",
  );
  const [titulo, setTitulo] = useState(
    atencion?.titulo ?? inicial?.titulo ?? "",
  );
  const [fecha, setFecha] = useState(atencion?.fecha ?? hoy);
  const [detalle, setDetalle] = useState(atencion?.detalle ?? "");
  const [indicaciones, setIndicaciones] = useState(
    atencion?.indicaciones ?? "",
  );
  const [peso, setPeso] = useState(
    paraEscribir(atencion?.pesoGramos ?? null, 3),
  );
  const [grados, setGrados] = useState(
    paraEscribir(atencion?.temperaturaDecimas ?? null, 1),
  );
  const [lote, setLote] = useState(atencion?.lote ?? "");
  const [profesional, setProfesional] = useState(
    atencion?.profesional ?? inicial?.profesional ?? "",
  );
  const [proxima, setProxima] = useState(atencion?.proximaFecha ?? "");
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  const id = useRef(crypto.randomUUID());
  const conLote = tipo === "VACUNA" || tipo === "DESPARASITACION";
  const clinica = tipo !== "PELUQUERIA";

  const guardar = () =>
    unaVez(async () => {
      const pesoGramos = numeroEscrito(peso, 3);
      const temperaturaDecimas = clinica ? numeroEscrito(grados, 1) : null;
      if (!titulo.trim()) return setError(`Completá: ${QUE_SE_HIZO[tipo]}.`);
      if (pesoGramos === undefined || pesoGramos === 0)
        return setError("Revisá el peso: va en kilos, por ejemplo 12,5.");
      if (
        temperaturaDecimas === undefined ||
        (temperaturaDecimas !== null &&
          (temperaturaDecimas < 200 || temperaturaDecimas > 500))
      )
        return setError("Revisá la temperatura: por ejemplo 38,5.");
      if (proxima && proxima <= fecha)
        return setError(
          "La próxima fecha tiene que ser posterior a la de la atención.",
        );
      setError("");
      const datos = {
        tipo,
        fecha,
        titulo: titulo.trim(),
        detalle: detalle.trim() || null,
        indicaciones: clinica ? indicaciones.trim() || null : null,
        pesoGramos,
        temperaturaDecimas,
        lote: conLote ? lote.trim() || null : null,
        profesional: profesional.trim() || null,
        proximaFecha: proxima || null,
      };
      try {
        const { id: guardada } = atencion
          ? await corregirAtencion(
              token,
              organizationId,
              mascota.id,
              atencion.id,
              { ...datos, expectedUpdatedAt: atencion.updatedAt },
            )
          : await cargarAtencion(token, organizationId, mascota.id, {
              ...datos,
              id: id.current,
              ...(turnoId ? { turnoId } : {}),
            });
        await onGuardada(
          atencion ? "Atención corregida." : "Atención guardada.",
          guardada,
        );
      } catch (causa) {
        setError(mensajeDe(causa));
      }
    });

  return (
    <PayableDialog
      title={
        atencion
          ? `Corregir atención de ${mascota.name}`
          : `Atender a ${mascota.name}`
      }
      icono={<Stethoscope size={20} />}
      onClose={onCerrar}
    >
      <form
        onSubmit={(evento) => {
          evento.preventDefault();
          void guardar();
        }}
      >
        <div
          role="radiogroup"
          aria-label="Qué se hizo"
          className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3"
        >
          {TIPOS_DE_ATENCION.map(({ codigo, nombre }) => (
            <button
              key={codigo}
              type="button"
              role="radio"
              aria-checked={tipo === codigo}
              onClick={() => {
                // Lo escrito a mano se conserva; una sugerencia de otro tipo no.
                if (sugerencias(tipo, mascota.especie).includes(titulo))
                  setTitulo("");
                setTipo(codigo);
              }}
              className={`h-10 rounded-lg border px-2 ${tipo === codigo ? "border-teal-600 bg-marca-970 text-marca-535" : "border-slate-200 bg-white text-slate-700 hover:border-marca-908"}`}
            >
              <span className="text-sm font-medium">{nombre}</span>
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo titulo={QUE_SE_HIZO[tipo]} className="sm:col-span-2">
            <input
              aria-label={QUE_SE_HIZO[tipo]}
              autoFocus
              maxLength={120}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              className={field}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {sugerencias(tipo, mascota.especie).map((texto) => (
                <button
                  key={texto}
                  type="button"
                  onClick={() => setTitulo(texto)}
                  className="rounded-md bg-teal-50 px-2 py-1 text-teal-700 hover:bg-teal-100"
                >
                  <span className="text-xs font-medium">{texto}</span>
                </button>
              ))}
            </div>
          </Campo>
          <Campo titulo="Fecha">
            <SelectorFecha
              compact
              label="Fecha de la atención"
              value={fecha}
              max={hoy}
              permitirVacio={false}
              onChange={setFecha}
            />
          </Campo>
          <Campo titulo="Quién la atendió (opcional)">
            <input
              aria-label="Quién la atendió"
              maxLength={120}
              value={profesional}
              onChange={(e) => setProfesional(e.target.value)}
              className={field}
            />
          </Campo>
          <Campo titulo="Peso en kilos (opcional)">
            <input
              aria-label="Peso en kilos"
              inputMode="decimal"
              placeholder="12,5"
              value={peso}
              onChange={(e) => setPeso(e.target.value)}
              className={field}
            />
          </Campo>
          {conLote ? (
            <Campo titulo="Marca y lote (opcional)">
              <input
                aria-label="Marca y lote"
                maxLength={60}
                value={lote}
                onChange={(e) => setLote(e.target.value)}
                className={field}
              />
            </Campo>
          ) : clinica ? (
            <Campo titulo="Temperatura en °C (opcional)">
              <input
                aria-label="Temperatura"
                inputMode="decimal"
                placeholder="38,5"
                value={grados}
                onChange={(e) => setGrados(e.target.value)}
                className={field}
              />
            </Campo>
          ) : null}
          <Campo
            titulo={
              tipo === "CONSULTA"
                ? "Diagnóstico y tratamiento"
                : "Observaciones (opcional)"
            }
            className="sm:col-span-2"
          >
            <textarea
              aria-label="Detalle"
              rows={tipo === "CONSULTA" ? 4 : 2}
              maxLength={4000}
              value={detalle}
              onChange={(e) => setDetalle(e.target.value)}
              className={`${field} h-auto py-2 leading-relaxed`}
            />
          </Campo>
          {clinica ? (
            <Campo
              titulo="Indicaciones para el dueño (opcional): se imprimen y se mandan por WhatsApp"
              className="sm:col-span-2"
            >
              <textarea
                aria-label="Indicaciones para el dueño"
                rows={3}
                maxLength={2000}
                value={indicaciones}
                onChange={(e) => setIndicaciones(e.target.value)}
                className={`${field} h-auto py-2 leading-relaxed`}
              />
            </Campo>
          ) : null}
          <Campo
            titulo={`${PROXIMA[tipo]} (opcional): te lo recordamos en «Para avisar»`}
            className="sm:col-span-2"
          >
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1 basis-52">
                <SelectorFecha
                  compact
                  label={PROXIMA[tipo]}
                  value={proxima}
                  min={fecha}
                  onChange={setProxima}
                />
              </div>
              {PLAZOS.map((plazo) => (
                <button
                  key={plazo.texto}
                  type="button"
                  aria-label={`Dentro de ${plazo.texto}`}
                  onClick={() => setProxima(masPlazo(fecha, plazo))}
                  className="h-10 whitespace-nowrap rounded-md bg-slate-100 px-2.5 text-slate-700 hover:bg-teal-50 hover:text-teal-700"
                >
                  <span className="text-xs font-medium">{plazo.texto}</span>
                </button>
              ))}
            </div>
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
            Guardar atención
          </Boton>
        </Pie>
      </form>
    </PayableDialog>
  );
}

export function AnularAtencion({
  token,
  organizationId,
  mascota,
  atencion,
  onCerrar,
  onGuardada,
}: Sesion & {
  mascota: Pick<Mascota, "id" | "name">;
  atencion: AtencionDeMascota;
  onCerrar: () => void;
  onGuardada: AlGuardar;
}) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  return (
    <PayableDialog
      title="Anular atención"
      icono={<Ban size={20} />}
      onClose={onCerrar}
    >
      <form
        onSubmit={(evento) => {
          evento.preventDefault();
          void unaVez(async () => {
            if (motivo.trim().length < 3)
              return setError("Contá por qué se anula.");
            setError("");
            try {
              await anularAtencion(
                token,
                organizationId,
                mascota.id,
                atencion.id,
                motivo.trim(),
              );
              await onGuardada("Atención anulada.", atencion.id);
            } catch (causa) {
              setError(mensajeDe(causa));
            }
          });
        }}
      >
        <p className="mb-4 text-sm text-slate-600">
          {nombreDeTipo(atencion.tipo)} «{atencion.titulo}» de {mascota.name}{" "}
          queda tachada en su historia, con el motivo. No se borra.
        </p>
        <Campo titulo="Motivo">
          <input
            aria-label="Motivo"
            autoFocus
            maxLength={300}
            placeholder="Ej.: se cargó en otra mascota"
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
            Anular atención
          </Boton>
        </Pie>
      </form>
    </PayableDialog>
  );
}

/** El mensaje de WhatsApp al dueño, para retocarlo antes de abrirlo. */
export function AvisarDueno({
  dueno,
  mensaje,
  todoJunto,
  onAbierto,
  onCerrar,
}: {
  dueno: DuenoDeMascota;
  mensaje: string;
  /** Lo demás que les toca a sus animales, para escribirle una sola vez. */
  todoJunto?: { detalle: string; mensaje: string };
  /** Se abrió WhatsApp: lo anota quien lo pidió. */
  onAbierto: (todo: boolean) => Promise<void>;
  onCerrar: () => void;
}) {
  // De entrada, un solo mensaje por todos sus animales.
  const [todo, setTodo] = useState(Boolean(todoJunto));
  const [texto, setTexto] = useState(todoJunto?.mensaje ?? mensaje);
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  const enlace = whatsappLink(dueno.phone);
  const abrir = () =>
    unaVez(async () => {
      if (!enlace) return;
      window.open(
        `${enlace}?text=${encodeURIComponent(texto)}`,
        "_blank",
        "noopener",
      );
      try {
        await onAbierto(todo);
      } catch (causa) {
        setError(
          `WhatsApp se abrió, pero el aviso no quedó anotado. ${mensajeDe(causa)}`,
        );
      }
    });
  return (
    <PayableDialog
      title={`Escribirle a ${dueno.name}`}
      icono={<MessageCircle size={20} />}
      onClose={onCerrar}
    >
      {todoJunto ? (
        <label className="mb-4 flex cursor-pointer gap-3 rounded-lg border border-slate-200 p-3 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={todo}
            onChange={(e) => {
              setTodo(e.target.checked);
              setTexto(e.target.checked ? todoJunto.mensaje : mensaje);
            }}
            className="mt-0.5 size-4 shrink-0 accent-teal-600"
          />
          <span className="min-w-0">
            <strong className="font-semibold text-slate-800">
              Avisar todo junto
            </strong>
            <span className="mt-0.5 block break-words">
              También: {todoJunto.detalle}.
            </span>
          </span>
        </label>
      ) : null}
      <Campo titulo="Mensaje">
        <textarea
          aria-label="Mensaje"
          rows={todo ? 7 : 5}
          maxLength={2500}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          className={`${field} h-auto py-2 leading-relaxed`}
        />
      </Campo>
      {!enlace ? (
        <p className="mt-3 flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />
          El dueño no tiene un teléfono con código de país. Cargalo en su ficha
          de Clientes para poder escribirle.
        </p>
      ) : null}
      <Pie error={error}>
        <Boton icono={<X size={15} />} tecla="Esc" onClick={onCerrar}>
          Cancelar
        </Boton>
        <Boton
          variante="primario"
          icono={<MessageCircle size={15} />}
          disabled={!enlace || !texto.trim() || enviando}
          onClick={() => void abrir()}
        >
          Abrir WhatsApp
        </Boton>
      </Pie>
    </PayableDialog>
  );
}
