// The sheet formula language. Where it came from: PROVENANCE.md.
/**
 * A sheet formula: a small, safe expression language over a row's fields, in the spirit of
 * Airtable's. It is parsed into a tree and walked; nothing is ever passed to eval or Function.
 *
 *   {Price} * {Quantity}
 *   IF({Status} = "Won", "🎉", "")
 *   CONCATENATE({First}, " ", {Last})
 *   ROUND({Score} / 3, 2)
 *   DATETIME_DIFF(NOW(), {Created}, "days")
 *
 * Field references are `{Label}` (a field's label, or its key). Strings take "double" or
 * 'single' quotes. Operators: + - * / & (join text) = != <> < <= > >=, and unary minus.
 * The API evaluates formulas when it reads a row, so a formula is never stored stale; the
 * browser uses the same parser to check an expression while it is being typed.
 */

export type FormulaValue = number | string | boolean | null | FormulaValue[];

type Node =
  | { kind: "number"; value: number }
  | { kind: "string"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "field"; name: string }
  | { kind: "unary"; op: "-" | "+"; operand: Node }
  | { kind: "binary"; op: string; left: Node; right: Node }
  | { kind: "call"; name: string; args: Node[] };

export class FormulaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FormulaError";
  }
}

const MAX_LENGTH = 4000;
const MAX_DEPTH = 64;

type Token = { type: "number" | "string" | "field" | "ident" | "op" | "paren" | "comma"; text: string; at: number };

function tokenize(source: string): Token[] {
  if (source.length > MAX_LENGTH) throw new FormulaError("The formula is too long");
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index]!;
    if (/\s/.test(char!)) { index += 1; continue; }
    if (char === "{") {
      const end = source.indexOf("}", index + 1);
      if (end < 0) throw new FormulaError("A field name is missing its closing }");
      const name = source.slice(index + 1, end).trim();
      if (!name) throw new FormulaError("A field reference {} is empty");
      tokens.push({ type: "field", text: name, at: index });
      index = end + 1;
      continue;
    }
    if (char === '"' || char === "'") {
      let value = "";
      let cursor = index + 1;
      while (cursor < source.length && source[cursor] !== char) {
        if (source[cursor] === "\\" && cursor + 1 < source.length) { value += source[cursor + 1]; cursor += 2; continue; }
        value += source[cursor];
        cursor += 1;
      }
      if (cursor >= source.length) throw new FormulaError("A text value is missing its closing quote");
      tokens.push({ type: "string", text: value, at: index });
      index = cursor + 1;
      continue;
    }
    const number = /^(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(source.slice(index));
    if (number) { tokens.push({ type: "number", text: number[0], at: index }); index += number[0].length; continue; }
    const ident = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(index));
    if (ident) { tokens.push({ type: "ident", text: ident[0], at: index }); index += ident[0].length; continue; }
    const two = source.slice(index, index + 2);
    if (["!=", "<>", "<=", ">=", "&&", "||"].includes(two)) { tokens.push({ type: "op", text: two, at: index }); index += 2; continue; }
    if ("+-*/&=<>%".includes(char!)) { tokens.push({ type: "op", text: char!, at: index }); index += 1; continue; }
    if (char === "(" || char === ")") { tokens.push({ type: "paren", text: char, at: index }); index += 1; continue; }
    if (char === ",") { tokens.push({ type: "comma", text: char, at: index }); index += 1; continue; }
    throw new FormulaError(`"${char}" is not allowed in a formula`);
  }
  return tokens;
}

const PRECEDENCE: Record<string, number> = { "||": 1, "&&": 2, "=": 3, "!=": 3, "<>": 3, "<": 4, "<=": 4, ">": 4, ">=": 4, "&": 5, "+": 6, "-": 6, "*": 7, "/": 7, "%": 7 };

export function parseFormula(source: string): Node {
  const tokens = tokenize(source);
  if (!tokens.length) throw new FormulaError("The formula is empty");
  let position = 0;
  const peek = () => tokens[position];
  const next = () => tokens[position++];

  const primary = (depth: number): Node => {
    if (depth > MAX_DEPTH) throw new FormulaError("The formula is nested too deeply");
    const token = next();
    if (!token) throw new FormulaError("The formula ends too early");
    if (token.type === "number") return { kind: "number", value: Number(token.text) };
    if (token.type === "string") return { kind: "string", value: token.text };
    if (token.type === "field") return { kind: "field", name: token.text };
    if (token.type === "op" && (token.text === "-" || token.text === "+")) return { kind: "unary", op: token.text, operand: primary(depth + 1) };
    if (token.type === "paren" && token.text === "(") {
      const inner = expression(0, depth + 1);
      const close = next();
      if (!close || close.text !== ")") throw new FormulaError("A ( is missing its )");
      return inner;
    }
    if (token.type === "ident") {
      const upper = token.text.toUpperCase();
      if (upper === "TRUE" && peek()?.text !== "(") return { kind: "boolean", value: true };
      if (upper === "FALSE" && peek()?.text !== "(") return { kind: "boolean", value: false };
      const open = next();
      if (!open || open.text !== "(") throw new FormulaError(`${token.text} needs ( ) after it; a field goes in {braces}`);
      if (!FUNCTIONS[upper]) throw new FormulaError(`${token.text} is not a formula function`);
      const args: Node[] = [];
      if (peek()?.text !== ")") {
        for (;;) {
          args.push(expression(0, depth + 1));
          const separator = next();
          if (!separator) throw new FormulaError(`${upper}( is missing its )`);
          if (separator.text === ")") break;
          if (separator.type !== "comma") throw new FormulaError(`Expected , or ) in ${upper}(`);
        }
      } else {
        next();
      }
      return { kind: "call", name: upper, args };
    }
    throw new FormulaError(`Unexpected "${token.text}"`);
  };

  const expression = (minimum: number, depth: number): Node => {
    let left = primary(depth);
    for (;;) {
      const token = peek();
      if (!token || token.type !== "op") break;
      const precedence = PRECEDENCE[token.text];
      if (precedence === undefined || precedence < minimum) break;
      next();
      const right = expression(precedence + 1, depth + 1);
      left = { kind: "binary", op: token.text, left, right };
    }
    return left;
  };

  const tree = expression(0, 0);
  if (position < tokens.length) throw new FormulaError(`Unexpected "${tokens[position]!.text}"`);
  return tree;
}

/** Every field a formula reads, by the name written in its braces. */
export function formulaFieldNames(source: string): string[] {
  const names = new Set<string>();
  const walk = (node: Node) => {
    if (node.kind === "field") names.add(node.name);
    else if (node.kind === "unary") walk(node.operand);
    else if (node.kind === "binary") { walk(node.left); walk(node.right); }
    else if (node.kind === "call") node.args.forEach(walk);
  };
  walk(parseFormula(source));
  return [...names];
}

const isBlank = (value: FormulaValue): boolean => value === null || value === "" || (Array.isArray(value) && value.length === 0);

function toNumber(value: FormulaValue): number {
  if (value === null || value === "") return 0;
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (Array.isArray(value)) return value.length === 1 ? toNumber(value[0]!) : value.reduce<number>((sum, entry) => sum + toNumber(entry), 0);
  const parsed = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export function formulaText(value: FormulaValue): string {
  if (value === null) return "";
  if (Array.isArray(value)) return value.map(formulaText).join(", ");
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : String(Math.round(value * 1e10) / 1e10);
  return String(value);
}

const truthy = (value: FormulaValue): boolean => {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "number") return value !== 0 && !Number.isNaN(value);
  return Boolean(value);
};

const flat = (values: FormulaValue[]): FormulaValue[] => values.flatMap((value) => (Array.isArray(value) ? flat(value) : [value]));

function dateOf(value: FormulaValue): Date | null {
  if (value === null || value === "" || typeof value === "boolean" || Array.isArray(value)) return null;
  const date = new Date(typeof value === "number" ? value : String(value));
  return Number.isFinite(date.getTime()) ? date : null;
}

const UNIT_MS: Record<string, number> = { milliseconds: 1, seconds: 1000, minutes: 60_000, hours: 3_600_000, days: 86_400_000, weeks: 604_800_000 };

// The first arguments typed present (fn's min/max checks arity at the call; a missing optional one is undefined).
type Args = [FormulaValue, FormulaValue, FormulaValue, FormulaValue, ...FormulaValue[]];
type Fn = { min: number; max: number; call: (args: Args, context: FormulaContext) => FormulaValue };
const fn = (min: number, max: number, call: Fn["call"]): Fn => ({ min, max, call });

const FUNCTIONS: Record<string, Fn> = {
  IF: fn(2, 3, ([condition, yes, no]) => (truthy(condition) ? yes : (no ?? null))),
  AND: fn(1, 50, (args) => flat(args).every(truthy)),
  OR: fn(1, 50, (args) => flat(args).some(truthy)),
  NOT: fn(1, 1, ([value]) => !truthy(value)),
  BLANK: fn(0, 0, () => null),
  ISBLANK: fn(1, 1, ([value]) => isBlank(value)),
  SUM: fn(1, 100, (args) => flat(args).reduce<number>((sum, value) => sum + toNumber(value), 0)),
  AVERAGE: fn(1, 100, (args) => { const values = flat(args).filter((value) => !isBlank(value)); return values.length ? values.reduce<number>((sum, value) => sum + toNumber(value), 0) / values.length : null; }),
  MIN: fn(1, 100, (args) => { const values = flat(args).filter((value) => !isBlank(value)).map(toNumber); return values.length ? Math.min(...values) : null; }),
  MAX: fn(1, 100, (args) => { const values = flat(args).filter((value) => !isBlank(value)).map(toNumber); return values.length ? Math.max(...values) : null; }),
  COUNT: fn(1, 100, (args) => flat(args).filter((value) => typeof value === "number").length),
  COUNTA: fn(1, 100, (args) => flat(args).filter((value) => !isBlank(value)).length),
  ROUND: fn(1, 2, ([value, places]) => { const factor = 10 ** Math.trunc(toNumber(places ?? 0)); return Math.round(toNumber(value) * factor) / factor; }),
  ROUNDUP: fn(1, 2, ([value, places]) => { const factor = 10 ** Math.trunc(toNumber(places ?? 0)); return Math.ceil(toNumber(value) * factor) / factor; }),
  ROUNDDOWN: fn(1, 2, ([value, places]) => { const factor = 10 ** Math.trunc(toNumber(places ?? 0)); return Math.floor(toNumber(value) * factor) / factor; }),
  ABS: fn(1, 1, ([value]) => Math.abs(toNumber(value))),
  INT: fn(1, 1, ([value]) => Math.floor(toNumber(value))),
  MOD: fn(2, 2, ([value, divisor]) => toNumber(value) % toNumber(divisor)),
  POWER: fn(2, 2, ([value, power]) => toNumber(value) ** toNumber(power)),
  SQRT: fn(1, 1, ([value]) => Math.sqrt(toNumber(value))),
  VALUE: fn(1, 1, ([value]) => toNumber(value)),
  CONCATENATE: fn(1, 100, (args) => args.map(formulaText).join("")),
  LEN: fn(1, 1, ([value]) => formulaText(value).length),
  UPPER: fn(1, 1, ([value]) => formulaText(value).toUpperCase()),
  LOWER: fn(1, 1, ([value]) => formulaText(value).toLowerCase()),
  TRIM: fn(1, 1, ([value]) => formulaText(value).trim()),
  LEFT: fn(2, 2, ([value, count]) => formulaText(value).slice(0, Math.max(0, toNumber(count)))),
  RIGHT: fn(2, 2, ([value, count]) => { const text = formulaText(value); const n = Math.max(0, toNumber(count)); return n ? text.slice(-n) : ""; }),
  MID: fn(3, 3, ([value, start, count]) => formulaText(value).substr(Math.max(0, toNumber(start) - 1), Math.max(0, toNumber(count)))),
  FIND: fn(2, 3, ([needle, haystack, start]) => formulaText(haystack).indexOf(formulaText(needle), Math.max(0, toNumber(start ?? 1) - 1)) + 1),
  SUBSTITUTE: fn(3, 3, ([value, from, to]) => { const search = formulaText(from); return search ? formulaText(value).split(search).join(formulaText(to)) : formulaText(value); }),
  REPT: fn(2, 2, ([value, count]) => formulaText(value).repeat(Math.min(1000, Math.max(0, Math.trunc(toNumber(count)))))),
  ARRAYJOIN: fn(1, 2, ([values, separator]) => flat(Array.isArray(values) ? values : [values]).map(formulaText).join(separator === undefined ? ", " : formulaText(separator))),
  TODAY: fn(0, 0, (_args, context) => context.now().toISOString().slice(0, 10)),
  NOW: fn(0, 0, (_args, context) => context.now().toISOString()),
  YEAR: fn(1, 1, ([value]) => dateOf(value)?.getUTCFullYear() ?? null),
  MONTH: fn(1, 1, ([value]) => { const date = dateOf(value); return date ? date.getUTCMonth() + 1 : null; }),
  DAY: fn(1, 1, ([value]) => dateOf(value)?.getUTCDate() ?? null),
  WEEKDAY: fn(1, 1, ([value]) => dateOf(value)?.getUTCDay() ?? null),
  DATETIME_DIFF: fn(2, 3, ([later, earlier, unit]) => {
    const a = dateOf(later);
    const b = dateOf(earlier);
    if (!a || !b) return null;
    const size = UNIT_MS[formulaText(unit ?? "seconds").toLowerCase()] ?? UNIT_MS.seconds!;
    return Math.trunc((a.getTime() - b.getTime()) / size);
  }),
  DATEADD: fn(3, 3, ([value, count, unit]) => {
    const date = dateOf(value);
    const size = UNIT_MS[formulaText(unit).toLowerCase()];
    if (!date || !size) return null;
    return new Date(date.getTime() + toNumber(count) * size).toISOString();
  }),
  DATESTR: fn(1, 1, ([value]) => dateOf(value)?.toISOString().slice(0, 10) ?? null),
};

export const FORMULA_FUNCTION_NAMES = Object.keys(FUNCTIONS).sort();

export type FormulaContext = {
  /** A field's value by the name written in the formula's braces; undefined when no such field. */
  field: (name: string) => FormulaValue | undefined;
  now: () => Date;
};

function evaluateNode(node: Node, context: FormulaContext): FormulaValue {
  switch (node.kind) {
    case "number": return node.value;
    case "string": return node.value;
    case "boolean": return node.value;
    case "field": {
      const value = context.field(node.name);
      if (value === undefined) throw new FormulaError(`{${node.name}} is not a field of this table`);
      return value;
    }
    case "unary": {
      const value = toNumber(evaluateNode(node.operand, context));
      return node.op === "-" ? -value : value;
    }
    case "binary": {
      if (node.op === "&&") return truthy(evaluateNode(node.left, context)) && truthy(evaluateNode(node.right, context));
      if (node.op === "||") return truthy(evaluateNode(node.left, context)) || truthy(evaluateNode(node.right, context));
      const left = evaluateNode(node.left, context);
      const right = evaluateNode(node.right, context);
      switch (node.op) {
        case "&": return formulaText(left) + formulaText(right);
        case "+": {
          if ((typeof left === "string" && Number.isNaN(toNumber(left))) || (typeof right === "string" && Number.isNaN(toNumber(right)))) return formulaText(left) + formulaText(right);
          return toNumber(left) + toNumber(right);
        }
        case "-": return toNumber(left) - toNumber(right);
        case "*": return toNumber(left) * toNumber(right);
        case "/": { const divisor = toNumber(right); return divisor === 0 ? null : toNumber(left) / divisor; }
        case "%": { const divisor = toNumber(right); return divisor === 0 ? null : toNumber(left) % divisor; }
        case "=": return compare(left, right) === 0;
        case "!=": case "<>": return compare(left, right) !== 0;
        case "<": return compare(left, right) < 0;
        case "<=": return compare(left, right) <= 0;
        case ">": return compare(left, right) > 0;
        case ">=": return compare(left, right) >= 0;
        default: throw new FormulaError(`"${node.op}" is not an operator`);
      }
    }
    case "call": {
      const definition = FUNCTIONS[node.name];
      if (!definition) throw new FormulaError(`${node.name} is not a formula function`);
      if (node.args.length < definition.min || node.args.length > definition.max) {
        throw new FormulaError(`${node.name} takes ${definition.min === definition.max ? definition.min : `${definition.min} to ${definition.max}`} argument${definition.max === 1 ? "" : "s"}`);
      }
      // IF evaluates only the branch it takes, so a guarded division never runs.
      if (node.name === "IF") {
        return truthy(evaluateNode(node.args[0]!, context)) ? evaluateNode(node.args[1]!, context) : node.args[2] ? evaluateNode(node.args[2], context) : null;
      }
      return definition.call(node.args.map((arg) => evaluateNode(arg, context)) as Args, context);
    }
  }
}

function compare(left: FormulaValue, right: FormulaValue): number {
  const leftNumber = typeof left === "number" || typeof left === "boolean";
  const rightNumber = typeof right === "number" || typeof right === "boolean";
  if (leftNumber || rightNumber) {
    const a = toNumber(left);
    const b = toNumber(right);
    if (!Number.isNaN(a) && !Number.isNaN(b)) return a === b ? 0 : a < b ? -1 : 1;
  }
  return formulaText(left).localeCompare(formulaText(right));
}

/** Evaluates a parsed formula. A NaN or infinite number becomes null (a blank cell). */
export function evaluateFormula(tree: Node, context: FormulaContext): FormulaValue {
  const value = evaluateNode(tree, context);
  if (typeof value === "number" && !Number.isFinite(value)) return null;
  return value;
}

export type ParsedFormula = ReturnType<typeof parseFormula>;
