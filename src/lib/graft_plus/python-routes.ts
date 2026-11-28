/** Lexical source scanner: never interpret examples inside strings as Python code. */
type StringSpan = { start: number; end: number; value: string | undefined };
type SourceView = { code: string; strings: StringSpan[] };

export function pythonSourceView(source: string): SourceView {
  const code = source.split("");
  const strings: StringSpan[] = [];
  const blank = (start: number, end: number) => {
    for (let i = start; i < end; i++) {
      if (code[i] !== "\n" && code[i] !== "\r") code[i] = " ";
    }
  };
  for (let i = 0; i < source.length;) {
    const c = source[i];
    if (c === "#") {
      const newline = source.indexOf("\n", i);
      const end = newline < 0 ? source.length : newline;
      blank(i, end);
      i = end;
    } else if (c === "'" || c === '"') {
      const start = i;
      const delimiter = source.startsWith(c.repeat(3), i) ? c.repeat(3) : c;
      i += delimiter.length;
      const bodyStart = i;
      let closed = false;
      while (i < source.length) {
        if (source[i] === "\\") { i = Math.min(source.length, i + 2); continue; }
        if (source.startsWith(delimiter, i)) { closed = true; break; }
        if (delimiter.length === 1 && /[\r\n]/.test(source[i])) break;
        i++;
      }
      const body = source.slice(bodyStart, i);
      if (closed) i += delimiter.length;
      strings.push({ start, end: i, value: closed && !/[\\\r\n]/.test(body) ? body : undefined });
      blank(start, i);
    } else {
      i++;
    }
  }
  return { code: code.join(""), strings };
}

export function closeParen(code: string, open: number): number {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (code[i] === "(") depth++;
    if (code[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

function firstLiteral(view: SourceView, open: number, close: number): string | undefined {
  const spans = view.strings.filter((span) => span.start > open && span.end <= close);
  const first = spans[0];
  if (!first || !/^\s*(?:[rRuU])?$/.test(view.code.slice(open + 1, first.start))) return undefined;
  const remainder = view.code.slice(first.end, close);
  const separator = remainder.search(/\S/);
  const end = separator < 0 ? close : first.end + separator;
  if (spans.some((span) => span.start > first.start && span.start < end)) return undefined;
  if (separator >= 0 && remainder[separator] !== ",") return undefined;
  return first.value;
}

function nextHandler(code: string, start: number): { name: string; offset: number } | undefined {
  let cursor = start;
  while (cursor < code.length) {
    while (/\s/.test(code[cursor] ?? "")) cursor++;
    const tail = code.slice(cursor);
    const handler = /^(?:async[ \t]+)?def[ \t]+([A-Za-z_][A-Za-z0-9_]*)\s*\(/.exec(tail);
    if (handler) return { name: handler[1], offset: cursor };
    const decorator = /^@[A-Za-z_][\w.]*(?:[ \t]*\()?/u.exec(tail);
    if (!decorator) return undefined;
    cursor += decorator[0].length;
    if (decorator[0].endsWith("(")) {
      const close = closeParen(code, cursor - 1);
      if (close < 0) return undefined;
      cursor = close + 1;
    }
  }
  return undefined;
}

const ROUTE_NAMES = new Set(["get", "post", "put", "patch", "delete", "head", "options", "websocket", "route"]);

export type PythonRouteDecorator = {
  owner: string;
  method: string;
  path: string | undefined;
  flaskMethods: string[];
  handler: string;
  line: number;
  endLine: number;
  handlerLine: number;
};

/** Recognize exact literal route decorators, including multiline and stacked forms. */
export function scanPythonRouteDecorators(source: string, view = pythonSourceView(source)): PythonRouteDecorator[] {
  const out: PythonRouteDecorator[] = [];
  const lineAt = (offset: number) => source.slice(0, offset).split("\n").length;
  const pattern = /^[ \t]*@([A-Za-z_][\w.]*)[ \t]*\(/gm;
  for (const match of view.code.matchAll(pattern)) {
    const names = match[1].split(".");
    const method = names.pop()!.toLowerCase();
    const owner = names.join(".");
    if (!owner || !ROUTE_NAMES.has(method) || owner === "mock" || owner.endsWith(".mock")) continue;
    const offset = match.index!;
    const open = offset + match[0].length - 1;
    const close = closeParen(view.code, open);
    if (close < 0) continue;
    const handler = nextHandler(view.code, close + 1);
    if (!handler) continue;
    const path = firstLiteral(view, open, close);
    const flaskMethods: string[] = [];
    if (method === "route") {
      const args = view.code.slice(open + 1, close);
      const methods = /\bmethods\s*=\s*\[([^\]]*)\]/.exec(args);
      if (methods) {
        const start = open + 1 + methods.index;
        const end = start + methods[0].length;
        for (const span of view.strings) {
          if (span.start >= start && span.end <= end && span.value) flaskMethods.push(span.value.toUpperCase());
        }
      }
      if (!flaskMethods.length) flaskMethods.push("GET");
    }
    out.push({ owner: names.at(-1)!, method, path, flaskMethods, handler: handler.name, line: lineAt(offset), endLine: lineAt(handler.offset), handlerLine: lineAt(handler.offset) });
  }
  return out;
}

/** Read only a top-level literal prefix; dynamic expressions are not proof. */
export function literalRouterPrefix(view: SourceView, open: number, close: number): string | undefined {
  let depth = 0;
  let start = open + 1;
  for (let i = start; i <= close; i++) {
    const c = view.code[i];
    if (i === close || (c === "," && depth === 0)) {
      const arg = view.code.slice(start, i);
      const prefix = /^\s*prefix\s*=\s*$/.exec(arg);
      if (prefix) {
        const spans = view.strings.filter(span => span.start >= start && span.end <= i);
        if (spans.length !== 1 || spans[0].start < start + arg.indexOf("=") + 1) return undefined;
        return spans[0].value;
      }
      if (/^\s*prefix\s*=/.test(arg)) return undefined;
      start = i + 1;
    } else if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
  }
  return "";
}

/** Module-level import bindings, including parenthesized from-import lists. */
export function scanRouterImports(code: string, module: string, path: string) {
  const symbols = new Map<string, { module: string; name: string }>();
  const modules = new Map<string, string>();
  for (const match of code.matchAll(/^from[ \t]+([\w.]+)[ \t]+import[ \t]*(\([^)]*\)|[^\r\n]+)/gm)) {
    let target = match[1];
    if (target.startsWith(".")) {
      const dots = target.match(/^\.+/)![0].length;
      const parts = module.split(".");
      if (!path.endsWith("/__init__.py") && path !== "__init__.py") parts.pop();
      if (dots > parts.length) continue;
      parts.splice(parts.length - dots + 1);
      target = [...parts, target.slice(dots)].filter(Boolean).join(".");
    }
    if (!target) continue;
    for (const item of match[2].replace(/^\(|\)$/g, "").split(",")) {
      const parsed = /^\s*([A-Za-z_]\w*)(?:\s+as\s+([A-Za-z_]\w*))?\s*$/.exec(item);
      if (parsed) symbols.set(parsed[2] ?? parsed[1], { module: target, name: parsed[1] });
    }
  }
  for (const match of code.matchAll(/^import[ \t]+([^\r\n]+)/gm)) {
    for (const item of match[1].split(",")) {
      const parsed = /^\s*([A-Za-z_][\w.]*)(?:\s+as\s+([A-Za-z_]\w*))?\s*$/.exec(item);
      if (parsed) modules.set(parsed[2] ?? parsed[1], parsed[1]);
    }
  }
  return { symbols, modules };
}
