import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Al cerrar «Editar proveedor» la ficha quedaba repetida (SISTEMA-214): la ficha
 * y la ventana eran hermanas y las dos usaban de `key` el id del proveedor. Con
 * dos hermanos de igual `key`, React deja uno de más. Por eso, entre hermanos
 * que no son una lista, sólo uno puede llevar una `key` sin texto propio; los
 * demás van como `ficha:${id}`.
 */
type Elemento = ts.JsxElement | ts.JsxSelfClosingElement;

function elementos(nodo: ts.Node | undefined): Elemento[] {
  if (!nodo) return [];
  if (ts.isJsxElement(nodo) || ts.isJsxSelfClosingElement(nodo)) return [nodo];
  if (ts.isParenthesizedExpression(nodo) || ts.isJsxExpression(nodo))
    return elementos(nodo.expression);
  if (ts.isConditionalExpression(nodo))
    return [...elementos(nodo.whenTrue), ...elementos(nodo.whenFalse)];
  if (ts.isBinaryExpression(nodo))
    return [...elementos(nodo.left), ...elementos(nodo.right)];
  return [];
}

/** La `key` del elemento si no tiene ningún texto propio que la distinga. */
function llaveSinTexto(elemento: Elemento): string | undefined {
  const { properties } = (
    ts.isJsxElement(elemento) ? elemento.openingElement : elemento
  ).attributes;
  for (const p of properties) {
    if (!ts.isJsxAttribute(p) || p.name.getText() !== "key") continue;
    const valor =
      p.initializer && ts.isJsxExpression(p.initializer)
        ? p.initializer.expression
        : p.initializer;
    if (!valor || ts.isStringLiteralLike(valor)) return undefined;
    if (
      ts.isTemplateExpression(valor) &&
      [valor.head, ...valor.templateSpans.map((s) => s.literal)].some((l) =>
        l.text.trim(),
      )
    )
      return undefined;
    return valor.getText();
  }
  return undefined;
}

function hermanosConfundibles(nombre: string, codigo: string): string[] {
  const archivo = ts.createSourceFile(
    nombre,
    codigo,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const hallados: string[] = [];
  const recorrer = (nodo: ts.Node) => {
    if (ts.isJsxElement(nodo) || ts.isJsxFragment(nodo)) {
      const llaves = nodo.children
        .map((hijo) => elementos(hijo).flatMap((e) => llaveSinTexto(e) ?? []))
        .filter((l) => l.length);
      if (llaves.length > 1) {
        const { line } = archivo.getLineAndCharacterOfPosition(nodo.getStart());
        hallados.push(`${nombre}:${line + 1} ${llaves.flat().join(" / ")}`);
      }
    }
    ts.forEachChild(nodo, recorrer);
  };
  recorrer(archivo);
  return hallados;
}

describe("llaves de elementos hermanos", () => {
  it("detecta la ficha y su ventana con el mismo id", () => {
    const pantalla = (ficha: string) =>
      `const a = <div>{s ? <Ficha key={${ficha}} /> : null}{e && <Editor key={e.s?.id ?? "x"} />}</div>;`;
    expect(hermanosConfundibles("a.tsx", pantalla("s.id"))).toEqual([
      'a.tsx:1 s.id / e.s?.id ?? "x"',
    ]);
    expect(hermanosConfundibles("a.tsx", pantalla("`ficha:${s.id}`"))).toEqual(
      [],
    );
  });

  it.each(["web", "catalogo"])("ninguna pantalla de %s los tiene", (app) => {
    const base = resolve(__dirname, "../..", app, "src");
    const archivos = readdirSync(base, { recursive: true, encoding: "utf8" });
    expect(
      archivos
        .filter((f) => f.endsWith(".tsx") && !f.includes(".test."))
        .flatMap((f) =>
          hermanosConfundibles(f, readFileSync(join(base, f), "utf8")),
        ),
    ).toEqual([]);
  });
});
