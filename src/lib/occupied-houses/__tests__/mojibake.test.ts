import { describe, expect, it } from "vitest";
import { repairMojibakeDeep, repairMojibakeText } from "../mojibake";

function asWindows1252(value: string): string {
  return new TextDecoder("windows-1252").decode(Buffer.from(value, "utf8"));
}

function asLatin1(value: string): string {
  return new TextDecoder("latin1").decode(Buffer.from(value, "utf8"));
}

describe("repairMojibakeText", () => {
  it("repairs Ethiopic UTF-8 decoded as Windows-1252 or Latin-1", () => {
    for (const clean of [
      "አበበ ከበደ",
      "የተያዙ ቤቶች መዝገብ",
      "ፋብሪካ ኦፕሬሽን",
      "ብርቱካን ሰፈር",
    ]) {
      expect(repairMojibakeText(asWindows1252(clean))).toBe(clean);
      expect(repairMojibakeText(asLatin1(clean))).toBe(clean);
    }
  });

  it("repairs repeated (double) encoding round-trips", () => {
    const clean = "አበበ ከበደ";
    const once = asWindows1252(clean);
    const twice = asWindows1252(once);
    expect(repairMojibakeText(twice)).toBe(clean);
    expect(repairMojibakeText(asWindows1252("–"))).toBe("–");
  });

  it("repairs mojibake spans inside otherwise-clean mixed text", () => {
    const clean = "D-House / የሰፈር ስም - ብርቱካን";
    const mojibake = `D-House / ${asWindows1252("የሰፈር ስም")} - ብርቱካን`;
    expect(repairMojibakeText(mojibake)).toBe(clean);
  });

  it("repairs punctuation symbols corrupted by CP1252", () => {
    expect(repairMojibakeText("â€“")).toBe("–");
    expect(repairMojibakeText("â€”")).toBe("—");
    expect(repairMojibakeText("âˆž")).toBe("∞");
    expect(repairMojibakeText("Ã—")).toBe("×");
    expect(repairMojibakeText(asWindows1252("“hello”"))).toBe("“hello”");
  });

  it("leaves clean text and nullish values untouched", () => {
    expect(repairMojibakeText("D-House")).toBe("D-House");
    expect(repairMojibakeText("የተያዙ ቤቶች መዝገብ")).toBe("የተያዙ ቤቶች መዝገብ");
    expect(repairMojibakeText("café")).toBe("café");
    expect(repairMojibakeText("SÃO PAULO")).toBe("SÃO PAULO");
    expect(repairMojibakeText(null)).toBeNull();
    expect(repairMojibakeText("")).toBe("");
  });
});

describe("repairMojibakeDeep", () => {
  it("repairs strings nested inside importRaw objects and arrays", () => {
    const result = repairMojibakeDeep({
      name: asWindows1252("አበበ ከበደ"),
      importRaw: {
        remark: asWindows1252("ጡረተኛ"),
        houseNo: "D-01",
      },
      list: [asWindows1252("–")],
    });
    expect(result).toEqual({
      name: "አበበ ከበደ",
      importRaw: { remark: "ጡረተኛ", houseNo: "D-01" },
      list: ["–"],
    });
  });
});
