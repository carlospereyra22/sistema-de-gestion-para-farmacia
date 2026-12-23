import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2, MailCheck, RotateCcw, UserPlus } from "lucide-react";

import type { ContextoCatalogo } from "./catalogo";
import { IngresoConGoogle } from "./ingreso-google";
import { confirmarRegistro, registrarseEnElCatalogo } from "./lib/api";
import {
  conVolver,
  destinoTrasIngresar,
  errorDeRegistro,
  mensajeDe,
  puedeCrearUsuario,
} from "./lib/registro";
import {
  AvisoBien,
  AvisoError,
  CampoContrasena,
  SeparadorO,
  TarjetaCuenta,
  clasesBotonPrincipal,
  clasesCampo,
  clasesEnlace,
} from "./piezas-cuenta";

/**
 * "Creá tu cuenta" del catálogo (SISTEMA-172): nombre, correo y contraseña.
 * Le llega un correo con el link para confirmarlo; hasta abrirlo no hay
 * usuario. Con Google se crea en el momento.
 */
export function CatalogoPublicoRegistrarme({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  const { slug, portada } = contexto;
  const [params] = useSearchParams();
  const volver = params.get("volver");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repetida, setRepetida] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [falla, setFalla] = useState("");
  const [enviadoA, setEnviadoA] = useState<string | null>(null);
  const [reenviado, setReenviado] = useState(false);
  // Un doble clic no manda dos correos (hay un tope por dirección).
  const enCurso = useRef(false);
  const registro = portada.registro;

  if (!registro || !puedeCrearUsuario(registro))
    return (
      <TarjetaCuenta
        icono={<UserPlus size={24} aria-hidden />}
        titulo="Creá tu cuenta"
        bajada={`${portada.name} no tiene el registro abierto. Pedile tu usuario al local.`}
      >
        <Link
          to={conVolver(`/${slug}/ingresar`, volver)}
          className={clasesEnlace}
        >
          Ya tengo usuario
        </Link>
      </TarjetaCuenta>
    );

  const enviar = async () => {
    if (enCurso.current) return;
    const error = errorDeRegistro({ name, email, password, repetida });
    if (error) {
      setFalla(error);
      return;
    }
    enCurso.current = true;
    setEnviando(true);
    setFalla("");
    try {
      const respuesta = await registrarseEnElCatalogo(slug, {
        name: name.trim(),
        email: email.trim(),
        password,
      });
      if (enviadoA) setReenviado(true);
      setEnviadoA(respuesta.email);
    } catch (cause) {
      setFalla(mensajeDe(cause));
    } finally {
      setEnviando(false);
      enCurso.current = false;
    }
  };

  if (enviadoA)
    return (
      <TarjetaCuenta
        icono={<MailCheck size={24} aria-hidden />}
        titulo="Revisá tu correo"
        bajada={
          <>
            Te mandamos un link a <strong>{enviadoA}</strong>. Abrilo para
            terminar de crear tu usuario; vale por 24 horas.
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Si no lo ves en unos minutos, mirá en la carpeta de spam o de
          promociones.
        </p>
        {reenviado ? <AvisoBien>Te lo mandamos de nuevo.</AvisoBien> : null}
        {falla ? <AvisoError>{falla}</AvisoError> : null}
        <button
          type="button"
          disabled={enviando}
          onClick={() => void enviar()}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[15px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RotateCcw size={18} aria-hidden />
          {enviando ? "Mandando…" : "Mandar el correo de nuevo"}
        </button>
        <button
          type="button"
          onClick={() => {
            setEnviadoA(null);
            setReenviado(false);
            setFalla("");
          }}
          className={clasesEnlace}
        >
          Me equivoqué de correo
        </button>
      </TarjetaCuenta>
    );

  return (
    <TarjetaCuenta
      icono={<UserPlus size={24} aria-hidden />}
      titulo="Creá tu cuenta"
      bajada={`Para ver tus precios y hacer pedidos en ${portada.name}.`}
      onSubmit={() => void enviar()}
    >
      {registro.googleClientId ? (
        <>
          <IngresoConGoogle contexto={contexto} texto="continue_with" />
          {registro.conCorreo ? <SeparadorO /> : null}
        </>
      ) : null}
      {registro.conCorreo ? (
        <>
          <label className="text-sm font-medium">
            Nombre y apellido
            <input
              required
              autoComplete="name"
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={clasesCampo}
            />
          </label>
          <label className="text-sm font-medium">
            Correo
            <input
              type="email"
              inputMode="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="tu@correo.com"
              className={clasesCampo}
            />
          </label>
          <CampoContrasena
            label="Contraseña (al menos 8 caracteres)"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
          />
          <CampoContrasena
            label="Repetí la contraseña"
            value={repetida}
            onChange={setRepetida}
            autoComplete="new-password"
          />
          {falla ? <AvisoError>{falla}</AvisoError> : null}
          <button
            type="submit"
            disabled={enviando}
            className={clasesBotonPrincipal}
          >
            <UserPlus size={18} aria-hidden />
            {enviando ? "Creando…" : "Crear mi cuenta"}
          </button>
        </>
      ) : null}
      <p className="text-center text-sm text-slate-600">
        ¿Ya tenés usuario?{" "}
        <Link
          to={conVolver(`/${slug}/ingresar`, volver)}
          className="font-semibold text-teal-700 hover:text-teal-900"
        >
          Ingresá
        </Link>
      </p>
    </TarjetaCuenta>
  );
}

/**
 * Un mismo link se confirma una sola vez: en desarrollo React monta la página
 * dos veces y la segunda encontraría el link ya usado.
 */
const confirmaciones = new Map<string, Promise<unknown>>();

/** Abrió el link del correo: se crea su usuario y queda ingresado (SISTEMA-172). */
export function CatalogoPublicoConfirmar({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  const { slug, portada, recargar } = contexto;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [falla, setFalla] = useState(token ? "" : "El link está incompleto.");

  useEffect(() => {
    if (!token) return;
    let vigente = true;
    const clave = `${slug}:${token}`;
    if (!confirmaciones.has(clave))
      confirmaciones.set(clave, confirmarRegistro(slug, token));
    confirmaciones
      .get(clave)!
      .then(async () => {
        if (!vigente) return;
        await recargar();
        navigate(destinoTrasIngresar(slug, null), { replace: true });
      })
      .catch((cause: unknown) => {
        if (vigente) setFalla(mensajeDe(cause));
      });
    return () => {
      vigente = false;
    };
  }, [slug, token, recargar, navigate]);

  // El link ya se usó pero quedó adentro (abrió el correo dos veces, o en dos
  // pestañas): su usuario ya está creado, no es un error.
  if (falla && portada.user)
    return (
      <TarjetaCuenta
        icono={<MailCheck size={24} aria-hidden />}
        titulo="Tu usuario ya está listo"
        bajada={`Ya ingresaste como ${portada.user.email}.`}
      >
        <Link to={contexto.rutaCatalogo} className={clasesBotonPrincipal}>
          Ir al catálogo
        </Link>
      </TarjetaCuenta>
    );

  return (
    <TarjetaCuenta
      icono={<MailCheck size={24} aria-hidden />}
      titulo={falla ? "No pudimos confirmar" : "Confirmando tu correo…"}
    >
      {falla ? (
        <>
          <AvisoError>{falla}</AvisoError>
          <Link to={`/${slug}/registrarme`} className={clasesEnlace}>
            Registrarme de nuevo
          </Link>
          <Link to={`/${slug}/ingresar`} className={clasesEnlace}>
            Ya tengo usuario
          </Link>
        </>
      ) : (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 size={16} className="animate-spin" aria-hidden />
          Estamos creando tu usuario.
        </p>
      )}
    </TarjetaCuenta>
  );
}
