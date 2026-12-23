import { useEffect, useRef, useState } from "react";
import { FileUp, RotateCcw, Store } from "lucide-react";

import { Boton } from "./boton";
import { Espera } from "./espera";
import {
  getLogoCatalogo,
  guardarLogoCatalogo,
  type LogosCatalogo,
} from "./lib/catalogo-online-api";
import {
  prepararLogoCatalogo,
  volverAlLogoDeLaEmpresa,
} from "./lib/logo-de-la-farmacia";
import { useRecordado } from "./lib/recordado";

/**
 * Logo del catálogo online (SISTEMA-125). Por defecto, el de la empresa (el de
 * la gestión o, si no hay, el del Comprobante A4); se puede elegir uno propio.
 * "Usar el de la empresa" está siempre (SISTEMA-133) y saca el propio, así el
 * catálogo sigue al de la gestión (SISTEMA-189). Se guarda al elegirlo, aparte
 * del botón Guardar.
 */
export function CatalogoLogo({
  token,
  organizationId,
  onError,
  onGuardado,
}: {
  token: string;
  organizationId: string;
  onError: (message: string) => void;
  onGuardado: (mensaje: string) => void;
}) {
  const archivo = useRef<HTMLInputElement>(null);
  const [logos, setLogos] = useRecordado<LogosCatalogo>("logo-del-catalogo");
  const [ocupado, setOcupado] = useState(false);
  const [sinRespuesta, setSinRespuesta] = useState(false);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    void getLogoCatalogo(token, organizationId)
      .then((leidos) => {
        setLogos(leidos);
        setSinRespuesta(false);
      })
      .catch((cause: unknown) => {
        setSinRespuesta(true);
        onError(cause instanceof Error ? cause.message : String(cause));
      });
  }, [token, organizationId, onError, setLogos, intento]);

  const guardar = async (dataUrl: string | null, mensaje: string) => {
    setOcupado(true);
    try {
      setLogos(await guardarLogoCatalogo(token, organizationId, dataUrl));
      onGuardado(mensaje);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setOcupado(false);
    }
  };

  const elegir = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await prepararLogoCatalogo(file);
      await guardar(dataUrl, "Logo del catálogo guardado.");
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (archivo.current) archivo.current.value = "";
    }
  };

  const usarElDeLaFarmacia = async () => {
    setOcupado(true);
    try {
      setLogos(
        await volverAlLogoDeLaEmpresa(
          () => getLogoCatalogo(token, organizationId),
          () => guardarLogoCatalogo(token, organizationId, null),
        ),
      );
      onGuardado("El catálogo usa el logo de la empresa.");
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setOcupado(false);
    }
  };

  const actual = logos?.propio ?? logos?.deLaFarmacia ?? null;
  const origen =
    !logos && sinRespuesta ? (
      <>
        No se pudo ver cuál está puesto.{" "}
        <button
          type="button"
          className="font-medium text-teal-700 underline"
          onClick={() => {
            setSinRespuesta(false);
            setIntento((n) => n + 1);
          }}
        >
          Reintentar
        </button>
      </>
    ) : !logos ? (
      <Espera>Cargando…</Espera>
    ) : logos.propio ? (
      "Logo propio del catálogo."
    ) : logos.deLaFarmacia ? (
      "Es el logo de la empresa."
    ) : (
      "La empresa no tiene logo: se ve un ícono con sus colores."
    );

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4">
      {actual ? (
        <img
          src={actual}
          alt="Logo del catálogo"
          className="size-16 shrink-0 rounded-xl object-contain ring-1 ring-slate-200"
        />
      ) : (
        <span className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 text-white">
          <Store size={26} aria-hidden />
        </span>
      )}
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-medium text-slate-800">Logo del catálogo</p>
        <p className="text-xs text-slate-500">
          Lo ven tus clientes arriba del catálogo. {origen}
        </p>
      </div>
      <input
        ref={archivo}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Logo del catálogo"
        className="hidden"
        onChange={(event) => void elegir(event.target.files?.[0])}
      />
      <div className="flex flex-wrap gap-2">
        <Boton
          icono={<RotateCcw size={15} />}
          disabled={ocupado || !logos}
          onClick={() => void usarElDeLaFarmacia()}
        >
          Usar el de la empresa
        </Boton>
        <Boton
          variante="suave"
          icono={<FileUp size={15} />}
          disabled={ocupado || !logos}
          onClick={() => archivo.current?.click()}
        >
          {logos?.propio ? "Cambiar logo" : "Elegir otro logo"}
        </Boton>
      </div>
    </section>
  );
}
