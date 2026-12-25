import { describe, expect, it } from "vitest";
import { contactUrl, WHATSAPP } from "@/lib/contact";

describe("the WhatsApp contact", () => {
  it("is a number WhatsApp can open, or empty", () => expect(WHATSAPP).toMatch(/^([1-9]\d{9,14})?$/));
  it("types the first words, links and all", () => expect(contactUrl("Plan: https://x.y/design/#plan=4_b&o=a", "2348000000000")).toBe("https://wa.me/2348000000000?text=Plan%3A%20https%3A%2F%2Fx.y%2Fdesign%2F%23plan%3D4_b%26o%3Da"));
  it("gives no link without a number", () => expect(contactUrl("Hello", "")).toBeNull());
});
