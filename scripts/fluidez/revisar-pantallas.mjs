// Ejecutar sólo dentro del navegador efímero de probar-fluidez.mjs.
function medir() {
  const zona =
    document.querySelector(
      'dialog[aria-labelledby="distribution-title"][open]',
    ) ?? document.querySelector(".workspace-content");
  if (!zona)
    throw new Error(
      "Falta la pantalla activa en " +
        location.pathname +
        ": " +
        document.body.innerText.slice(0, 100),
    );
  const texto = zona.innerText.replace(/\s+/g, " ").trim();
  const cuerpos = [...zona.querySelectorAll("tbody")].filter(
    (e) => e.offsetParent,
  );
  return {
    texto: texto.slice(0, 1400),
    largo: texto.length,
    filas: cuerpos.reduce(
      (n, t) =>
        n +
        [...t.rows].filter((f) => f.cells.length > 1 && f.innerText.trim())
          .length,
      0,
    ),
    opacidad: cuerpos.map((t) => getComputedStyle(t).opacity),
    efectos: [
      ...new Set(
        zona
          .getAnimations({ subtree: true })
          .map((a) => a.animationName || a.transitionProperty),
      ),
    ],
    espera: texto
      .match(
        /(?:cargando|consultando|actualizando|buscando|preparando|no hay|sin resultados|todavía no)[^…]{0,28}/gi,
      )
      ?.slice(0, 3),
  };
}

// Estas marcas corresponden exclusivamente a los datos descartables de la prueba.
const marcas = {
  Inicio: ["7.850,20"],
  Ventas: ["PRECIO"],
  "Catálogo online": ["Consulta de prueba"],
  Preventa: ["P-00072", "3.350,00"],
  Pedidos: ["3.350,00", "5.800,00", "Preventista"],
  Productos: ["Stock bajo"],
  "Categorías y laboratorios": ["Dermocosmética"],
  "Listas de precios": ["Precio general"],
  Ofertas: ["Segunda unidad en Perfumería", "3x2 en Higiene"],
  Inventario: ["VENDIBLES"],
  Distribución: ["Salida por distribución"],
  "Historial de distribución": ["Destino Central"],
  Caja: ["8.350,00", "Registrar ingreso", "Sin cobros pendientes"],
  Compras: ["Compra Central"],
  Transferencias: ["Borrador", "Preparada"],
  Reportes: ["Ventas netas"],
  Clientes: ["Cliente 00001"],
  "Cuentas corrientes": ["7.850,20", "Cliente 00001"],
  "Cuentas por pagar": ["5.461,33", "3.961,33"],
  Proveedores: ["Droguería 1"],
  Tesorería: ["8.290,00", "Banco Central", "Cargar saldo"],
  Contabilidad: ["Asiento inicial", "Hay documentos sin asiento"],
  Usuarios: ["duenio@fluidez.local"],
  "Roles y permisos": ["permisos para repartir", "2 usuarios"],
  Organización: ["Nombre del comercio", "Cambiar logo"],
};

function vigilar(medir, indicadores) {
  const registro = {
    cuadros: 0,
    minimo: Infinity,
    ausentes: [],
    efectos: [],
    atenuado: false,
  };
  window.__revisionVisual = registro;
  function comprobar() {
    if (window.__revisionVisual !== registro) return;
    const muestra = medir();
    registro.cuadros++;
    registro.minimo = Math.min(registro.minimo, muestra.filas);
    registro.atenuado ||= muestra.opacidad.some((o) => Number(o) < 1);
    for (const marca of indicadores)
      if (!muestra.texto.includes(marca) && !registro.ausentes.includes(marca))
        registro.ausentes.push(marca);
    for (const efecto of muestra.efectos)
      if (!registro.efectos.includes(efecto)) registro.efectos.push(efecto);
    requestAnimationFrame(comprobar);
  }
  comprobar();
}

export async function revisarPantallas({
  nav,
  pantallas,
  demorar,
  dormir,
  dibujado,
  unificados,
}) {
  const leer = () => nav.evaluar("(" + medir.toString() + ")()");
  const lista = (unificados ? ["Inicio", "Pedidos"] : pantallas).flatMap((n) =>
    n === "Inventario"
      ? [n, "Distribución", "Historial de distribución"]
      : n === "Finanzas"
        ? ["Tesorería", "Contabilidad"]
        : n,
  );
  const resultados = [];
  console.log("Menú", lista.join(", "));
  await demorar(450);
  for (const vuelta of [1, 2]) {
    for (const nombre of lista) {
      const finanzas = ["Tesorería", "Contabilidad"].includes(nombre);
      if (finanzas) {
        await nav.evaluar(
          "document.querySelector('nav button[aria-label=\"Finanzas\"]').click()",
        );
        await nav.evaluar(dibujado);
      }
      const inicio = Date.now();
      if (nombre === "Distribución" || nombre === "Historial de distribución") {
        const boton = nombre === "Distribución" ? "Distribuir" : "Historial";
        await nav.evaluar(
          `[...document.querySelectorAll(${JSON.stringify(boton === "Historial" ? "dialog[open] button" : "button")})].find(b=>b.innerText.trim()===${JSON.stringify(boton)}).click()`,
        );
      } else
        await nav.evaluar(
          finanzas
            ? `[...document.querySelectorAll('[role="menuitem"]')].find(b=>b.innerText.includes(${JSON.stringify(nombre)})).click()`
            : `[...document.querySelectorAll("nav button")].find(b=>b.getAttribute("aria-label")===${JSON.stringify(nombre)}).click()`,
        );
      await nav.evaluar(dibujado);
      const primero = await leer().catch((e) => {
        throw new Error(nombre + " " + e.message);
      });
      const ms = Date.now() - inicio;
      const indicadores = marcas[nombre];
      if (!indicadores) throw new Error("Faltan comprobaciones para " + nombre);
      await nav.evaluar(
        `(${vigilar.toString()})(${medir.toString()},${JSON.stringify(indicadores)})`,
      );
      await dormir(135);
      const medio = await leer();
      while (
        Date.now() - inicio < 5100 &&
        (Date.now() - inicio < 620 ||
          nav.red.enCurso.size ||
          Date.now() - nav.red.ultimo < 150)
      )
        await dormir(80);
      const final = await leer();
      const registro = await nav.evaluar(
        "(()=>{const r=window.__revisionVisual;delete window.__revisionVisual;return r})()",
      );
      if (nombre === "Historial de distribución")
        await nav.evaluar(
          "document.querySelector('button[aria-label=\"Cerrar distribución\"]').click()",
        );

      const fallas = [];
      if (!registro.cuadros || !final.largo) fallas.push("Sin contenido");
      for (const marca of indicadores) {
        if (!final.texto.includes(marca))
          fallas.push("Falta al terminar " + marca);
        else if (
          !primero.texto.includes(marca) ||
          registro.ausentes.includes(marca)
        )
          fallas.push("Aparece tarde o desaparece " + marca);
      }
      if (primero.filas !== final.filas || registro.minimo < final.filas)
        fallas.push("Cambian filas");
      if (
        [
          "Ventas",
          "Productos",
          "Inventario",
          "Listas de precios",
          "Ofertas",
          "Cuentas por pagar",
          "Pedidos",
        ].includes(nombre) &&
        !final.filas
      )
        fallas.push("Tabla vacía");
      if (
        registro.atenuado ||
        registro.efectos.some((e) => /opacity|pulse|aparicion|entrada/.test(e))
      )
        fallas.push("Atenuación");
      if (fallas.length) console.error("Falla visual", nombre, fallas);
      const linea = {
        vuelta,
        nombre,
        ms,
        primero,
        medio,
        final,
        registro,
        fallas,
      };
      resultados.push(linea);
      console.log(
        "Vista",
        vuelta,
        nombre,
        ms,
        primero.filas,
        final.filas,
        primero.largo,
        final.largo,
        primero.opacidad.join(","),
        primero.efectos.join(","),
        primero.espera?.join(" ") ?? "",
      );
    }
  }
  await demorar(0);
  return resultados;
}
