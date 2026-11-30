import { describe, expect, it } from "vitest";
import { readLoginTokenEmail } from "./remembered-login";

const tokenFor = (email: string) => `${Buffer.from(email).toString("base64url")}.123.sig`;

describe("readLoginTokenEmail", () => {
  it("reads the email a token was signed for", () => {
    expect(readLoginTokenEmail(tokenFor("arfm@arf.arf"))).toBe("arfm@arf.arf");
    expect(readLoginTokenEmail(tokenFor("ünï@x.io"))).toBe("ünï@x.io");
  });
  it("reads nothing from no token", () => {
    expect(readLoginTokenEmail(null)).toBeNull();
    expect(readLoginTokenEmail("")).toBeNull();
  });
});
