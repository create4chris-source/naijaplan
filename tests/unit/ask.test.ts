import { describe, expect, it } from "vitest";
import { generate } from "@/engine/generate";
import { clearRect, mainBuilding } from "@/engine/geometry";
import type { Plan } from "@/engine/model";
import { validatePlan } from "@/engine/validate";
import { ask, examples, normalise, type Reply } from "@/lib/ask";
import { decodeBrief } from "@/lib/share";
import { randomBrief } from "../random-briefs";

const first = (code: string): Plan => { const r = generate(decodeBrief(code)!.brief); if (!r.ok) throw new Error("no plan"); return r.plans[0]!; };
const duplex = first("1_60x120ft_b_0_lagos_d4_3_2_5");
const size = (p: Plan, name: string) => { for (const s of mainBuilding(p).storeys) { const r = s.rooms.find((q) => q.name === name); if (r) return clearRect(s, r); } throw new Error(name); };
const done = (r: Reply) => { if (r.kind !== "done") throw new Error(`${r.kind}: ${"says" in r ? r.says : ""}`); return r.ways[0]!; };
const says = (t: string, p = duplex) => { const r = ask(t, p); return "says" in r ? r.says : r.kind; };

describe("changing a plan by typing", () => {
  it("reads everyday words, small spelling mistakes and units", () => {
    expect(normalise("Make the PARLOUR 2ft wider!")).toBe("make the living room 2ft wider");
    expect(normalise("kichen biger")).toBe("kitchen bigger");
    expect(normalise("room 3 is too small")).toBe("bedroom 3 bigger");
    for (const [t, room] of [["master bedroom 1 ft narrower", "Master bedroom"], ["bedroom 2 is 1 ft too narrow", "Bedroom 2"], ["make bedroom 3 2 ft wider", "Bedroom 3"], ["master bedroom 5 m wide", "Master bedroom"]] as const) { const d = done(ask(t, duplex)); expect(mainBuilding(d.plan).storeys[1]!.rooms.find((r) => r.id === d.room)!.name).toBe(room); }
    expect(ask("bedroom 2 ft wider", duplex).kind).toBe("choose");
    expect(normalise("sitting room 2 ft wider")).toBe("living room 2 ft wider");
  });
  it.each([
    ["make the parlour 2 ft wider", "Living room", 0.61, 0], ["increase the living room by 1 metre deeper", "Living room", 0, 1], ["Kitchen 1 ft wider", "Kitchen", 0.3, 0],
    ["make bedroom 2 20cm narrower", "Bedroom 2", -0.2, 0], ["dining: 1 ft 6 in deeper", "Dining", 0, 0.46], ["push the living room left wall out 1 ft", "Living room", 0.3, 0],
  ])("%s", (text, room, w, h) => {
    const was = size(duplex, room), now = size(done(ask(text, duplex)).plan, room);
    expect(now.w - was.w).toBeCloseTo(w, 2); expect(now.h - was.h).toBeCloseTo(h, 2);
  });
  it("gives a room the size that was asked, either way round", () => {
    const k = size(done(ask("kitchen 4.5 x 3.5", duplex)).plan, "Kitchen"); expect(k.w).toBeCloseTo(4.5, 2); expect(k.h).toBeCloseTo(3.5, 2);
    const m = size(done(ask("make the master bedroom 14 by 16", duplex)).plan, "Master bedroom"); expect([m.w, m.h].sort()).toEqual([expect.closeTo(4.27, 1), expect.closeTo(4.88, 1)]);
  });
  it("goes as far as it can, and says so", () => expect(done(ask("make the kitchen 40 ft wide", duplex)).says).toContain("That is as far as it goes."));
  it("asks which one when a name fits several rooms, and each answer works", () => {
    const r = ask("bedroom bigger", duplex); if (r.kind !== "choose") throw new Error(r.kind);
    expect(r.choices.map((c) => c.label).sort()).toEqual(["Bedroom 2", "Bedroom 3", "Bedroom 4", "Master bedroom"]);
    for (const c of r.choices) expect(["done", "no"]).toContain(ask(c.text, duplex).kind);
  });
  it("changes the room that was named, for every room, and never asks the same question twice", () => {
    let right = 0;
    for (let i = 500; i < 511; i++) {
      const g = generate(randomBrief(i)); if (!g.ok) continue;
      for (const s of mainBuilding(g.plans[0]!).storeys) for (const q of s.rooms) {
        const own = s.rooms.find((x) => x.id === q.servesRoom)?.name, name = own ? `${own} ${q.type === "wardrobe" ? "wardrobe" : "bathroom"}` : q.name;
        let r = ask(`make the ${name} 1 ft wider`, g.plans[0]!);
        if (r.kind === "choose") { expect(new Set(r.choices.map((c) => c.label)).size).toBe(r.choices.length); r = ask(r.choices.find((c) => c.text.startsWith(`[${s.level} room ${q.id}]`))!.text, g.plans[0]!); }
        if (r.kind === "done") { expect([r.ways[0]!.level, r.ways[0]!.room]).toEqual([s.level, q.id]); right++; } else { expect(r.kind).toBe("no"); expect("says" in r && r.says).not.toContain("did not understand"); }
      }
    }
    expect(right).toBeGreaterThan(60);
  });
  it("changes a door", () => {
    const d = done(ask("swap the hinge on the store door", duplex));
    expect(d.plan.edits?.doors).toHaveLength(1); expect(d.door).toBe(mainBuilding(duplex).storeys[0]!.doors.find((q) => q.id === d.door)!.id);
    expect(done(ask("open the store door into the kitchen", duplex)).plan.edits?.doors?.[0]?.door).toBe(d.door);
  });
  it("does several things in turn", () => {
    const p = done(ask("make the kitchen and dining bigger, then swap the hinge on the store door", duplex)).plan;
    expect(size(p, "Kitchen").w * size(p, "Kitchen").h).toBeGreaterThan(size(duplex, "Kitchen").w * size(duplex, "Kitchen").h);
    expect(size(p, "Dining").h).toBeGreaterThan(size(duplex, "Dining").h); expect(p.edits?.doors).toHaveLength(1);
  });
  it("offers new plans for a different house, and never draws them unasked", () => {
    const b = (t: string) => { const r = ask(t, duplex); if (r.kind !== "redraw") throw new Error(`${t}: ${r.kind}`); return r.brief; };
    expect(b("add a study").features).toContain("study"); expect(b("remove the visitors' toilet").features).not.toContain("visitorsToilet");
    expect(b("I want 5 bedrooms").bedrooms).toBe(5); expect(b("add another bedroom").bedrooms).toBe(5); expect(b("make it a bungalow").houseType).toBe("bungalow"); expect(b("3 cars").parking).toBe(3);
    expect(b("add BQ and a borehole").features).toEqual(expect.arrayContaining(["bq", "borehole"]));
    expect(says("7 bedrooms")).toContain("1 to 5"); expect(says("9 cars")).toContain("up to 4");
  });
  it("says no plainly when it cannot", () => {
    expect(says("don't touch the kitchen")).toContain("not what to leave alone"); expect(says("remove the wall between kitchen and dining")).toContain("cannot take a wall out");
    expect(says("add a door to the store")).toContain("cannot add a door"); expect(says("bigger windows")).toContain("Windows place themselves");
    expect(says("study bigger")).toContain("no study"); expect(says("living room 20")).toContain("metres or feet"); for (const t of ["", "asdf", "😀", "[9 x] door", "x".repeat(5000)]) expect(ask(t, duplex).kind).toBe("no");
    expect(ask("undo", duplex).kind).toBe("undo");
  });
  it("always gives a sound plan, and the same one every time, on 24 random briefs", () => {
    let n = 0;
    for (let i = 300; i < 324; i++) {
      const r = generate(randomBrief(i)); if (!r.ok) continue;
      const p = r.plans[0]!;
      for (const t of [...examples(p), "make the kitchen 12 x 14 ft", "master bedroom 1 ft narrower", "bathroom bigger", "living room 50 cm deeper and the kitchen smaller", "move the front door left", "open the store door the other way"]) {
        const a = ask(t, p); expect(JSON.stringify(ask(t, p))).toBe(JSON.stringify(a));
        if (a.kind === "done") for (const w of a.ways) { expect(validatePlan(w.plan)).toEqual([]); n++; }
        if (a.kind === "redraw") expect(() => generate(a.brief)).not.toThrow();
      }
    }
    expect(n).toBeGreaterThan(150);
  }, 180_000);
});
