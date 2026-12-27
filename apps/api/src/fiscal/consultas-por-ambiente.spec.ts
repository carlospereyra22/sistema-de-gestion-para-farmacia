import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import * as ts from "typescript";

const RAIZ = join(__dirname, "..");
/** El motor trabaja igual con pruebas y reales: puede buscar uno por su id. */
const MOTOR = [
  "fiscal/emision-fiscal.service.ts",
  "fiscal/cola-fiscal.service.ts",
  "fiscal/notas-fiscales.service.ts",
];

/**
 * Las consultas de comprobantes que no dicen de qué ambiente son. Vale decirlo
 * con `environment`, usar `facturaEnLista` o explicar arriba, en un comentario,
 * por qué toma «los dos ambientes».
 */
function sinAmbiente(archivo: string, codigo: string) {
  const fuente = ts.createSourceFile(
    archivo,
    codigo,
    ts.ScriptTarget.Latest,
    true,
  );
  const lineas = codigo.split(/\r?\n/);
  const encontradas: string[] = [];
  const revisar = (nodo: ts.Node, texto: string) => {
    if (/\benvironment\b|facturaEnLista/.test(texto)) return;
    const porId = /where:\s*\{\s*id\b|WHERE id\s*=/.test(texto);
    if (MOTOR.includes(archivo) && porId) return;
    const { line } = fuente.getLineAndCharacterOfPosition(nodo.getStart());
    const arriba = lineas.slice(Math.max(0, line - 4), line + 1).join("\n");
    if (/los dos ambientes/i.test(arriba)) return;
    encontradas.push(`${archivo}:${line + 1}`);
  };
  const recorrer = (nodo: ts.Node): void => {
    // tx.fiscalDocument.findMany({ ... })
    if (
      ts.isCallExpression(nodo) &&
      ts.isPropertyAccessExpression(nodo.expression) &&
      ts.isPropertyAccessExpression(nodo.expression.expression) &&
      nodo.expression.expression.name.text === "fiscalDocument"
    )
      revisar(nodo, nodo.arguments.map((a) => a.getText()).join(","));
    // include: { fiscalDocuments: { ... } }
    else if (
      ts.isPropertyAssignment(nodo) &&
      nodo.name.getText() === "fiscalDocuments"
    )
      revisar(nodo, nodo.initializer.getText());
    // SQL directo sobre la tabla
    else if (
      (ts.isTemplateExpression(nodo) ||
        ts.isNoSubstitutionTemplateLiteral(nodo)) &&
      nodo.getText().includes('"FiscalDocument"')
    )
      revisar(nodo, nodo.getText());
    ts.forEachChild(nodo, recorrer);
  };
  recorrer(fuente);
  return encontradas;
}

const archivos = (carpeta: string): string[] =>
  readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = join(carpeta, entrada.name);
    if (entrada.isDirectory()) return archivos(ruta);
    return /\.ts$/.test(entrada.name) && !/\.spec\.ts$/.test(entrada.name)
      ? [ruta]
      : [];
  });

// Las facturas de prueba y las reales comparten tabla (SISTEMA-207): una
// consulta que se olvide del ambiente mostraría una prueba como si valiera.
describe("toda consulta de comprobantes dice de qué ambiente es", () => {
  it("en el código de la API", () => {
    const conComprobantes = archivos(RAIZ)
      .map((ruta) => ({
        archivo: relative(RAIZ, ruta).replaceAll("\\", "/"),
        codigo: readFileSync(ruta, "utf8"),
      }))
      .filter(({ codigo }) => /fiscalDocument/i.test(codigo));
    expect(conComprobantes.length).toBeGreaterThan(8);
    expect(
      conComprobantes.flatMap(({ archivo, codigo }) =>
        sinAmbiente(archivo, codigo),
      ),
    ).toEqual([]);
  });

  it("y el control encuentra las que se lo olvidan", () => {
    const revisar = (codigo: string, archivo = "reportes/x.ts") =>
      sinAmbiente(archivo, codigo).length;
    expect(revisar("db.fiscalDocument.findMany({ where: { status } })")).toBe(
      1,
    );
    expect(revisar("db.fiscalDocument.findFirst({ where: { id } })")).toBe(1);
    expect(revisar("({ include: { fiscalDocuments: true } })")).toBe(1);
    expect(revisar('sql`SELECT 1 FROM "FiscalDocument"`')).toBe(1);

    expect(revisar("db.fiscalDocument.count({ where: { environment } })")).toBe(
      0,
    );
    expect(revisar("({ include: { fiscalDocuments: facturaEnLista } })")).toBe(
      0,
    );
    expect(
      revisar("// Los dos ambientes: es un aviso.\ndb.fiscalDocument.count()"),
    ).toBe(0);
    expect(
      revisar("db.fiscalDocument.findFirst({ where: { id } })", MOTOR[0]),
    ).toBe(0);
    expect(
      revisar("db.fiscalDocument.findFirst({ where: { number } })", MOTOR[0]),
    ).toBe(1);
  });
});
