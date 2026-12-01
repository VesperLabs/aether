import { describe, expect, it } from "vitest";
import { revealHtml, visibleCharAt, visibleLength } from "./typewriter-html";

const LINE = "Hi, I'm <strong>Rae</strong> &amp; co.";

describe("typewriter html", () => {
  it("counts only visible characters, an entity as one", () => {
    expect(visibleLength(LINE)).toBe("Hi, I'm Rae & co.".length);
    expect(visibleCharAt(LINE, 8)).toBe("R");
  });

  it("shows everything once all characters are revealed", () => {
    expect(revealHtml(LINE, visibleLength(LINE))).toBe(LINE);
  });

  it("hides the rest in place, keeping tags whole", () => {
    expect(revealHtml(LINE, 9)).toBe(
      "Hi, I'm <strong>R" +
        '<span style="visibility:hidden">ae</span></strong>' +
        '<span style="visibility:hidden"> &amp; co.</span>',
    );
  });

  it("hides everything at zero", () => {
    expect(revealHtml("ab", 0)).toBe('<span style="visibility:hidden">ab</span>');
  });
});
