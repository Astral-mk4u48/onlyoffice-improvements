import { describe, expect, it } from "vitest";
import { evaluateSpreadsheet } from "@/lib/formula-engine";
import { SPREADSHEET_PRESET } from "@/lib/presets";
import type { SpreadsheetCell } from "@/lib/schemas";

describe("spreadsheet formula engine", () => {
  it("evaluates starter ledger formulas accurately", () => {
    const evaluated = evaluateSpreadsheet(SPREADSHEET_PRESET.rows);
    // Compute nodes: 14 * 198.40 = 2777.60
    expect(evaluated[0]?.[4]?.value).toBeCloseTo(2777.6, 2);
    expect(evaluated[0]?.[4]?.formatted).toBe("$2,777.60");
    expect(evaluated[0]?.[5]?.value).toBe("Review");

    // Monthly total: 2777.6 + 1280 + 255 + 966 + 819 + 672 = 6769.6
    expect(evaluated[6]?.[4]?.value).toBeCloseTo(6769.6, 2);
    expect(evaluated[6]?.[5]?.value).toBe("On Budget");

    // Quarterly projection: 6769.6 * 3 = 20308.8
    expect(evaluated[7]?.[4]?.value).toBeCloseTo(20308.8, 2);
  });

  it("handles circular references, division by zero, and out-of-bounds refs", () => {
    const rows: SpreadsheetCell[][] = [
      [{ raw: "=B1+1" }, { raw: "=A1+1" }, { raw: "=10/0" }, { raw: "=Z99" }],
    ];
    const evaluated = evaluateSpreadsheet(rows);
    expect(evaluated[0]?.[0]?.error).toBe("#CYCLE!");
    expect(evaluated[0]?.[1]?.error).toBe("#CYCLE!");
    expect(evaluated[0]?.[2]?.error).toBe("#DIV/0!");
    expect(evaluated[0]?.[3]?.error).toBe("#REF!");
  });

  it("supports MIN, MAX, COUNT, ROUND, ABS, and percent formatting", () => {
    const rows: SpreadsheetCell[][] = [
      [{ raw: "10" }, { raw: "-4.56" }, { raw: "=ABS(B1)" }, { raw: "=ROUND(C1, 1)" }],
      [
        { raw: "=MIN(A1:D1)" },
        { raw: "=MAX(A1:D1)" },
        { raw: "=COUNT(A1:D1)" },
        { raw: "=0.254", format: "percent" },
      ],
    ];
    const evaluated = evaluateSpreadsheet(rows);
    expect(evaluated[0]?.[2]?.value).toBeCloseTo(4.56, 2);
    expect(evaluated[0]?.[3]?.value).toBe(4.6);
    expect(evaluated[1]?.[0]?.value).toBe(-4.56);
    expect(evaluated[1]?.[1]?.value).toBe(10);
    expect(evaluated[1]?.[2]?.value).toBe(4);
    expect(evaluated[1]?.[3]?.formatted).toBe("25.4%");
  });
});
