import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";

describe("toCsv", () => {
  it("writes a BOM, a header row and CRLF line endings", () => {
    const out = toCsv(["nome", "email"], [["Maria", "maria@x.com"]]);
    expect(out).toBe("﻿nome;email\r\nMaria;maria@x.com\r\n");
  });

  it("quotes fields containing separators, quotes or line breaks", () => {
    const out = toCsv(["a"], [['diz "oi"; tchau\nfim']]);
    expect(out).toBe('﻿a\r\n"diz ""oi""; tchau\nfim"\r\n');
  });

  it("neutralizes spreadsheet formulas", () => {
    const out = toCsv(["a"], [["=1+1"], ["+55 11"], ["-x"], ["@cmd"]]);
    expect(out.split("\r\n").slice(1, 5)).toEqual(["'=1+1", "'+55 11", "'-x", "'@cmd"]);
  });

  it("renders null, undefined, numbers and dates", () => {
    const out = toCsv(["a", "b", "c", "d"], [[null, undefined, 12.5, new Date("2026-11-13T12:00:00Z")]]);
    expect(out).toBe("﻿a;b;c;d\r\n;;12.5;2026-11-13T12:00:00.000Z\r\n");
  });
});
