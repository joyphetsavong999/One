import { describe, expect, it } from "vitest";
import { sections, slug } from "./markdown";

describe("manual markdown", () => {
  it("splits into ## sections for search", () => {
    const s = sections("intro\n## ເປີດກະ\n- ກົດ **ເປີດກະ**\n## ປິດກະ\nນັບເງິນ");
    expect(s.map((x) => x.title)).toEqual(["ເປີດກະ", "ປິດກະ"]);
    expect(s[0].text).toContain("ເປີດກະ");
    expect(s[1].id).toBe(slug("ປິດກະ"));
  });
  it("slug keeps Lao letters and marks", () => {
    expect(slug("ຮັບ ເຄື່ອງ")).toBe("ຮັບ-ເຄື່ອງ");
  });
});
