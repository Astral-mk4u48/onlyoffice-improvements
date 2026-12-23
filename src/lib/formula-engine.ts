import type { CellFormat, SpreadsheetCell } from "./schemas";

export interface EvaluatedCell {
  raw: string;
  value: number | string;
  formatted: string;
  isFormula: boolean;
  error: string | null;
}

type Token =
  | { type: "number"; value: number }
  | { type: "string"; value: string }
  | { type: "ident"; value: string }
  | { type: "op"; value: string }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "comma" }
  | { type: "colon" };

export function colIndexToLetter(index: number): string {
  let col = "";
  let n = index;
  while (n >= 0) {
    col = String.fromCharCode((n % 26) + 65) + col;
    n = Math.floor(n / 26) - 1;
  }
  return col;
}

export function cellRefToCoords(ref: string): { row: number; col: number } | null {
  const match = /^([A-Za-z]+)([1-9][0-9]*)$/.exec(ref.trim());
  if (!match) return null;
  const letters = match[1]!.toUpperCase();
  const rowNum = Number.parseInt(match[2]!, 10);
  let col = 0;
  for (let i = 0; i < letters.length; i += 1) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return { row: rowNum - 1, col: col - 1 };
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i += 1;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma" });
      i += 1;
      continue;
    }
    if (ch === ":") {
      tokens.push({ type: "colon" });
      i += 1;
      continue;
    }
    if (ch === '"') {
      let str = "";
      i += 1;
      while (i < input.length && input[i] !== '"') {
        str += input[i];
        i += 1;
      }
      if (input[i] !== '"') {
        throw new Error("#SYNTAX!");
      }
      i += 1;
      tokens.push({ type: "string", value: str });
      continue;
    }
    const twoChar = input.slice(i, i + 2);
    if (twoChar === ">=" || twoChar === "<=" || twoChar === "!=" || twoChar === "<>") {
      tokens.push({ type: "op", value: twoChar === "<>" ? "!=" : twoChar });
      i += 2;
      continue;
    }
    if ("+-*/=><".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      while (i < input.length && /[0-9.]/.test(input[i]!)) {
        numStr += input[i];
        i += 1;
      }
      const num = Number(numStr);
      if (Number.isNaN(num)) {
        throw new Error("#VALUE!");
      }
      tokens.push({ type: "number", value: num });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let ident = "";
      while (i < input.length && /[A-Za-z0-9_]/.test(input[i]!)) {
        ident += input[i];
        i += 1;
      }
      tokens.push({ type: "ident", value: ident.toUpperCase() });
      continue;
    }
    throw new Error("#SYNTAX!");
  }
  return tokens;
}

class FormulaParser {
  private pos = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly resolveCell: (row: number, col: number) => number | string
  ) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token | undefined {
    const tok = this.tokens[this.pos];
    this.pos += 1;
    return tok;
  }

  parse(): number | string {
    const result = this.parseComparison();
    if (this.pos < this.tokens.length) {
      throw new Error("#SYNTAX!");
    }
    return result;
  }

  private parseComparison(): number | string {
    let left = this.parseAdditive();
    while (true) {
      const tok = this.peek();
      if (tok?.type === "op" && ["=", "!=", ">", "<", ">=", "<="].includes(tok.value)) {
        this.consume();
        const right = this.parseAdditive();
        const lNum = typeof left === "number" ? left : Number(left);
        const rNum = typeof right === "number" ? right : Number(right);
        const numericCompare = !Number.isNaN(lNum) && !Number.isNaN(rNum) && left !== "" && right !== "";
        let ok = false;
        switch (tok.value) {
          case "=":
            ok = numericCompare ? lNum === rNum : String(left) === String(right);
            break;
          case "!=":
            ok = numericCompare ? lNum !== rNum : String(left) !== String(right);
            break;
          case ">":
            ok = lNum > rNum;
            break;
          case "<":
            ok = lNum < rNum;
            break;
          case ">=":
            ok = lNum >= rNum;
            break;
          case "<=":
            ok = lNum <= rNum;
            break;
        }
        left = ok ? 1 : 0;
      } else {
        break;
      }
    }
    return left;
  }

  private parseAdditive(): number | string {
    let left = this.parseMultiplicative();
    while (true) {
      const tok = this.peek();
      if (tok?.type === "op" && (tok.value === "+" || tok.value === "-")) {
        this.consume();
        const right = this.parseMultiplicative();
        const l = this.toNumber(left);
        const r = this.toNumber(right);
        left = tok.value === "+" ? l + r : l - r;
      } else {
        break;
      }
    }
    return left;
  }

  private parseMultiplicative(): number | string {
    let left = this.parseUnary();
    while (true) {
      const tok = this.peek();
      if (tok?.type === "op" && (tok.value === "*" || tok.value === "/")) {
        this.consume();
        const right = this.parseUnary();
        const l = this.toNumber(left);
        const r = this.toNumber(right);
        if (tok.value === "/") {
          if (r === 0) throw new Error("#DIV/0!");
          left = l / r;
        } else {
          left = l * r;
        }
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): number | string {
    const tok = this.peek();
    if (tok?.type === "op" && (tok.value === "-" || tok.value === "+")) {
      this.consume();
      const val = this.toNumber(this.parseUnary());
      return tok.value === "-" ? -val : val;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number | string {
    const tok = this.peek();
    if (!tok) throw new Error("#SYNTAX!");

    if (tok.type === "number") {
      this.consume();
      return tok.value;
    }

    if (tok.type === "string") {
      this.consume();
      return tok.value;
    }

    if (tok.type === "lparen") {
      this.consume();
      const val = this.parseComparison();
      const next = this.consume();
      if (next?.type !== "rparen") throw new Error("#SYNTAX!");
      return val;
    }

    if (tok.type === "ident") {
      this.consume();
      const next = this.peek();
      if (next?.type === "lparen") {
        return this.parseFunctionCall(tok.value);
      }
      const coords = cellRefToCoords(tok.value);
      if (!coords) throw new Error("#NAME?");
      return this.resolveCell(coords.row, coords.col);
    }

    throw new Error("#SYNTAX!");
  }

  private parseFunctionCall(name: string): number | string {
    this.consume(); // lparen
    const args: Array<number | string | Array<number | string>> = [];

    if (this.peek()?.type !== "rparen") {
      while (true) {
        const cur = this.peek();
        const after = this.tokens[this.pos + 1];
        const endTok = this.tokens[this.pos + 2];
        if (
          cur?.type === "ident" &&
          after?.type === "colon" &&
          endTok?.type === "ident"
        ) {
          this.pos += 3;
          args.push(this.expandRange(cur.value, endTok.value));
        } else {
          args.push(this.parseComparison());
        }

        if (this.peek()?.type === "comma") {
          this.consume();
        } else {
          break;
        }
      }
    }

    if (this.consume()?.type !== "rparen") {
      throw new Error("#SYNTAX!");
    }

    const flatNumbers = (): number[] => {
      const nums: number[] = [];
      for (const arg of args) {
        if (Array.isArray(arg)) {
          for (const item of arg) {
            if (typeof item === "number" && !Number.isNaN(item)) {
              nums.push(item);
            } else if (typeof item === "string" && item.trim() !== "" && !Number.isNaN(Number(item))) {
              nums.push(Number(item));
            }
          }
        } else if (typeof arg === "number") {
          nums.push(arg);
        } else if (arg.trim() !== "" && !Number.isNaN(Number(arg))) {
          nums.push(Number(arg));
        }
      }
      return nums;
    };

    switch (name) {
      case "SUM": {
        return flatNumbers().reduce((acc, n) => acc + n, 0);
      }
      case "AVERAGE":
      case "AVG": {
        const nums = flatNumbers();
        if (nums.length === 0) throw new Error("#DIV/0!");
        return nums.reduce((acc, n) => acc + n, 0) / nums.length;
      }
      case "MIN": {
        const nums = flatNumbers();
        return nums.length === 0 ? 0 : Math.min(...nums);
      }
      case "MAX": {
        const nums = flatNumbers();
        return nums.length === 0 ? 0 : Math.max(...nums);
      }
      case "COUNT": {
        return flatNumbers().length;
      }
      case "ABS": {
        const first = args[0];
        if (first === undefined || Array.isArray(first)) throw new Error("#VALUE!");
        return Math.abs(this.toNumber(first));
      }
      case "ROUND": {
        const val = args[0];
        const digits = args[1] ?? 0;
        if (val === undefined || Array.isArray(val) || Array.isArray(digits)) {
          throw new Error("#VALUE!");
        }
        const factor = Math.pow(10, Math.round(this.toNumber(digits)));
        return Math.round(this.toNumber(val) * factor) / factor;
      }
      case "IF": {
        const cond = args[0];
        const truthy = args[1] ?? "";
        const falsy = args[2] ?? "";
        if (Array.isArray(cond) || Array.isArray(truthy) || Array.isArray(falsy)) {
          throw new Error("#VALUE!");
        }
        const isTrue = typeof cond === "number" ? cond !== 0 : Boolean(cond);
        return isTrue ? truthy : falsy;
      }
      default:
        throw new Error("#NAME?");
    }
  }

  private expandRange(startRef: string, endRef: string): Array<number | string> {
    const start = cellRefToCoords(startRef);
    const end = cellRefToCoords(endRef);
    if (!start || !end) throw new Error("#REF!");

    const minRow = Math.min(start.row, end.row);
    const maxRow = Math.max(start.row, end.row);
    const minCol = Math.min(start.col, end.col);
    const maxCol = Math.max(start.col, end.col);

    const values: Array<number | string> = [];
    for (let r = minRow; r <= maxRow; r += 1) {
      for (let c = minCol; c <= maxCol; c += 1) {
        values.push(this.resolveCell(r, c));
      }
    }
    return values;
  }

  private toNumber(val: number | string): number {
    if (typeof val === "number") return val;
    if (val.trim() === "") return 0;
    const parsed = Number(val);
    if (Number.isNaN(parsed)) throw new Error("#VALUE!");
    return parsed;
  }
}

export function formatCellValue(value: number | string, format?: CellFormat): string {
  if (typeof value === "string") return value;
  if (!Number.isFinite(value)) return "#NUM!";

  switch (format) {
    case "currency":
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    case "percent":
      return `${(value * 100).toFixed(1)}%`;
    case "number":
      return new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 2,
      }).format(value);
    default:
      return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
  }
}

export function evaluateSpreadsheet(rows: SpreadsheetCell[][]): EvaluatedCell[][] {
  const cache = new Map<string, number | string>();
  const errors = new Map<string, string>();
  const visiting = new Set<string>();

  const evalCell = (r: number, c: number): number | string => {
    const key = `${r}:${c}`;
    if (errors.has(key)) throw new Error(errors.get(key));
    if (cache.has(key)) return cache.get(key)!;
    if (visiting.has(key)) throw new Error("#CYCLE!");

    const cell = rows[r]?.[c];
    if (!cell) return 0;

    const raw = cell.raw.trim();
    if (!raw.startsWith("=")) {
      if (raw !== "" && !Number.isNaN(Number(raw))) {
        const num = Number(raw);
        cache.set(key, num);
        return num;
      }
      cache.set(key, cell.raw);
      return cell.raw;
    }

    visiting.add(key);
    try {
      const tokens = tokenize(raw.slice(1));
      const parser = new FormulaParser(tokens, (rr, cc) => {
        if (rr < 0 || cc < 0 || rr >= rows.length || cc >= (rows[0]?.length ?? 0)) {
          throw new Error("#REF!");
        }
        return evalCell(rr, cc);
      });
      const val = parser.parse();
      cache.set(key, val);
      return val;
    } catch (err) {
      const code = err instanceof Error && err.message.startsWith("#") ? err.message : "#ERROR!";
      errors.set(key, code);
      throw new Error(code);
    } finally {
      visiting.delete(key);
    }
  };

  return rows.map((row, rIdx) =>
    row.map((cell, cIdx) => {
      const isFormula = cell.raw.trim().startsWith("=");
      try {
        const value = evalCell(rIdx, cIdx);
        return {
          raw: cell.raw,
          value,
          formatted: formatCellValue(value, cell.format),
          isFormula,
          error: null,
        };
      } catch (err) {
        const code = err instanceof Error ? err.message : "#ERROR!";
        return {
          raw: cell.raw,
          value: code,
          formatted: code,
          isFormula,
          error: code,
        };
      }
    })
  );
}
