import type { FieldKey } from "./mapping";
import type { ParsedTable } from "./parse";

/** Dónde está el código cuando viene dentro de la descripción. */
export type CodeSplit = "none" | "dash" | "first" | "last";

export const CODE_SPLIT_LABELS: Record<CodeSplit, string> = {
  none: "No separar",
  dash: "Hasta el guion",
  first: "Primera palabra",
  last: "Última palabra",
};

export const SPLIT_HEADER = "Código (sacado de la descripción)";

const clean = (s: string) => s.replace(/^[([{#]+|[)\]}.,:;]+$/g, "").trim();

/** Separa el código del texto de la descripción. Si no se puede, el código queda vacío. */
export function splitCode(text: string, mode: CodeSplit): { code: string; name: string } {
  const t = text.trim().replace(/\s+/g, " ");
  let m: RegExpMatchArray | null = null;
  if (mode === "dash") {
    // "CT-1102 - Cartera" corta en " - "; "16417-Gorro" corta en el primer guion.
    m = t.match(/^(.+?)\s+[-–]\s+(.+)$/) ?? t.match(/^(\S+?)\s*[-–]\s*(.+)$/);
    if (m) return { code: clean(m[1]), name: m[2].trim() };
  } else if (mode === "first") {
    m = t.match(/^(\S+)\s+(.+)$/);
    if (m) return { code: clean(m[1]), name: m[2].replace(/^[-–]\s*/, "").trim() };
  } else if (mode === "last") {
    m = t.match(/^(.+?)\s+(\S+)$/);
    if (m) return { code: clean(m[2]), name: m[1].replace(/\s*[-–]$/, "").trim() };
  }
  return { code: "", name: t };
}

/**
 * Si se pidió separar, agrega una columna de código sacada de la columna de descripción
 * y deja en esa columna solo el texto. La columna marcada antes como código deja de usarse.
 */
export function applyCodeSplit(table: ParsedTable, mapping: FieldKey[], mode: CodeSplit): { table: ParsedTable; mapping: FieldKey[] } {
  const cName = mapping.indexOf("name");
  if (mode === "none" || cName < 0) return { table, mapping };
  const rows = table.rows.map((r) => {
    const { code, name } = splitCode(r[cName] ?? "", mode);
    const out = [...r];
    out[cName] = name;
    out[table.headers.length] = code;
    return out;
  });
  return {
    table: { ...table, headers: [...table.headers, SPLIT_HEADER], rows },
    mapping: [...mapping.map((k) => (k === "code" ? "ignore" : k)), "code"],
  };
}
