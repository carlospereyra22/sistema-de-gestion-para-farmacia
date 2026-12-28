/**
 * La pantalla pidió una parte del sistema que ya no está: se publicó una versión
 * nueva con esta pestaña abierta. Sólo se arregla recargando.
 */
export const esDeOtraVersion = (causa: unknown) =>
  causa instanceof Error &&
  /dynamically imported module|importing a module script|module script failed|preload CSS/i.test(
    `${causa.name} ${causa.message}`,
  );
