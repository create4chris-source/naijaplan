import { expect, it } from "vitest";
import { EMAIL, emailUrl } from "@/lib/contact";

it("an email to us keeps the whole plan link", () => {
  const u = new URL(emailUrl("Plan: https://x.y/design/#plan=4_b&o=a"));
  expect([u.protocol, u.pathname, u.searchParams.get("body")]).toEqual(["mailto:", EMAIL, "Plan: https://x.y/design/#plan=4_b&o=a"]);
});
