/**
 * Toda pantalla, ruta y acción de `/admin` comprueba el rol en el servidor (docs/plan/m6-admin.md,
 * tarea 1). Esta prueba lee el código de `src/app/admin/` y falla si algo nuevo se olvida de la
 * guarda, antes de que llegue a producción.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ADMIN_APP = "src/app/admin";
const ADMIN_COMPONENTS = "src/components/admin";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

function parse(file: string): ts.SourceFile {
  return ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
}

function isDirective(statement: ts.Statement, text: string): boolean {
  return (
    ts.isExpressionStatement(statement) &&
    ts.isStringLiteral(statement.expression) &&
    statement.expression.text === text
  );
}

function hasFileDirective(source: ts.SourceFile, text: string): boolean {
  for (const statement of source.statements) {
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break;
    if (statement.expression.text === text) return true;
  }
  return false;
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === kind);
}

/** ¿La primera instrucción del cuerpo llama a alguna de estas funciones? */
function startsWithCall(body: ts.Block | undefined, names: readonly string[]): boolean {
  const first = body?.statements[0];
  if (!first) return false;
  let found = false;
  const visit = (node: ts.Node) => {
    if (found || ts.isFunctionLike(node)) return;
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      names.includes(node.expression.text)
    ) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(first);
  return found;
}

/** Funciones exportadas de un archivo (declaraciones y `export const x = …`). */
function exportedFunctions(source: ts.SourceFile) {
  const result: {
    name: string;
    body: ts.Block | undefined;
    isDefault: boolean;
    isConst: boolean;
  }[] = [];
  for (const statement of source.statements) {
    if (
      ts.isFunctionDeclaration(statement) &&
      hasModifier(statement, ts.SyntaxKind.ExportKeyword)
    ) {
      result.push({
        name: statement.name?.text ?? "default",
        body: statement.body,
        isDefault: hasModifier(statement, ts.SyntaxKind.DefaultKeyword),
        isConst: false,
      });
    }
    if (ts.isVariableStatement(statement) && hasModifier(statement, ts.SyntaxKind.ExportKeyword)) {
      for (const declaration of statement.declarationList.declarations) {
        const init = declaration.initializer;
        if (
          init &&
          (ts.isArrowFunction(init) || ts.isFunctionExpression(init) || ts.isCallExpression(init))
        ) {
          result.push({
            name: declaration.name.getText(source),
            body: ts.isCallExpression(init) || !ts.isBlock(init.body) ? undefined : init.body,
            isDefault: false,
            isConst: true,
          });
        }
      }
    }
  }
  return result;
}

const appFiles = walk(ADMIN_APP).filter((file) => /\.(ts|tsx)$/.test(file));
const rel = (file: string) => file.split(path.sep).join("/");

describe("guardas de /admin", () => {
  it("hay pantallas de admin para revisar", () => {
    expect(appFiles.some((file) => file.endsWith("page.tsx"))).toBe(true);
  });

  it("no hay loading.tsx: el 404 tiene que salir antes de empezar a mandar la página", () => {
    expect(appFiles.filter((file) => /loading\.tsx$/.test(file)).map(rel)).toEqual([]);
  });

  it("cada página empieza con requireAdmin y no exporta otras funciones", () => {
    const problems: string[] = [];
    for (const file of appFiles.filter((f) => f.endsWith("page.tsx"))) {
      const functions = exportedFunctions(parse(file));
      const page = functions.find((fn) => fn.isDefault);
      if (!page || !startsWithCall(page.body, ["requireAdmin"]))
        problems.push(`${rel(file)}: falta requireAdmin`);
      for (const fn of functions.filter((f) => !f.isDefault))
        problems.push(`${rel(file)}: exporta ${fn.name}`);
    }
    expect(problems).toEqual([]);
  });

  it("cada ruta empieza comprobando el admin", () => {
    const problems: string[] = [];
    for (const file of appFiles.filter((f) => /route\.tsx?$/.test(f))) {
      for (const fn of exportedFunctions(parse(file))) {
        if (!startsWithCall(fn.body, ["getAdminForRoute"]))
          problems.push(`${rel(file)}: ${fn.name}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("cada acción es una función async que empieza con `return runAdminAction(...)`", () => {
    const problems: string[] = [];
    for (const file of appFiles) {
      const source = parse(file);
      if (!hasFileDirective(source, "use server")) continue;
      for (const statement of source.statements) {
        if (!hasModifier(statement, ts.SyntaxKind.ExportKeyword)) continue;
        if (ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement)) continue;
        if (
          !ts.isFunctionDeclaration(statement) ||
          !hasModifier(statement, ts.SyntaxKind.AsyncKeyword)
        ) {
          problems.push(`${rel(file)}: exporta algo que no es una función async`);
          continue;
        }
        const first = statement.body?.statements[0];
        const guarded =
          first !== undefined &&
          ts.isReturnStatement(first) &&
          first.expression !== undefined &&
          ts.isCallExpression(first.expression) &&
          ts.isIdentifier(first.expression.expression) &&
          first.expression.expression.text === "runAdminAction";
        if (!guarded) problems.push(`${rel(file)}: ${statement.name?.text ?? "?"}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("no hay acciones de servidor sueltas dentro de funciones", () => {
    const problems: string[] = [];
    const files = [...appFiles, ...walk(ADMIN_COMPONENTS)].filter((f) => /\.(ts|tsx)$/.test(f));
    for (const file of files) {
      const source = parse(file);
      const visit = (node: ts.Node) => {
        if (ts.isFunctionLike(node) && "body" in node && node.body && ts.isBlock(node.body)) {
          if (node.body.statements.some((s) => isDirective(s, "use server")))
            problems.push(rel(file));
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(problems).toEqual([]);
  });
});

describe("DNI en claro", () => {
  // Ver un DNI exige una acción explícita que queda en audit_log (docs/plan/m6-admin.md, tarea 6).
  const ALLOWED = new Set([
    "src/lib/crypto.ts",
    "src/modules/moderation/identity.ts",
    "src/modules/payments/export.ts",
  ]);

  it("solo dos módulos descifran el DNI", () => {
    const offenders = walk("src")
      .filter((file) => /\.(ts|tsx)$/.test(file))
      .map(rel)
      .filter((file) => !ALLOWED.has(file) && /\bdecryptText\b/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
    // Recorre todo `src`: en Windows puede tardar más que el límite por defecto.
  }, 30_000);
});
