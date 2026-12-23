import { lazy, Suspense, type ComponentType, type ReactNode } from "react";

/**
 * `lazy` que se puede adelantar (SISTEMA-194). Con `precargar()` al abrir la
 * pantalla, la parte ya está cuando la persona la elige y se dibuja en el
 * mismo cambio. Con `lazy` solo, aun descargada, React muestra al menos 300 ms
 * el «Abriendo…».
 */
export function cargaDiferida<P extends object>(
  importar: () => Promise<{ default: ComponentType<P> }>,
  espera: ReactNode,
) {
  let Listo: ComponentType<P> | undefined;
  let pedido: Promise<{ default: ComponentType<P> }> | undefined;
  const traer = () =>
    (pedido ??= importar().then((modulo) => {
      Listo = modulo.default;
      return modulo;
    }));
  const Diferido = lazy(traer) as unknown as ComponentType<P>;
  function Parte(props: P) {
    if (Listo) return <Listo {...props} />;
    return (
      <Suspense fallback={espera}>
        <Diferido {...props} />
      </Suspense>
    );
  }
  Parte.precargar = () => void traer().catch(() => undefined);
  return Parte;
}
