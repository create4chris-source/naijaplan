/** Turns a brief into the list of rooms the templates must place. */
import type { Brief } from "./model";
import type { Unit } from "./strips";

export interface Program {
  brief: Brief;
  beds: Unit[];
  sharedBaths: number;
  /** Rooms that can sit in the private part of the house. */
  extras: Unit[];
  service: { store: boolean; laundry: boolean; inverter: boolean };
  wc: boolean;
}

export function programFrom(brief: Brief): Program {
  const has = (f: Brief["features"][number]) => brief.features.includes(f);
  const ens = Math.min(brief.ensuites, brief.bedrooms);
  const beds: Unit[] = [];
  for (let i = 0; i < brief.bedrooms; i++) {
    beds.push(i === 0
      ? { id: "bed1", type: "master", name: "Master bedroom", ens: ens > 0 }
      : { id: `bed${i + 1}`, type: "bedroom", name: `Bedroom ${i + 1}`, ens: i < ens });
  }
  const plain = beds.length - ens;
  const extras: Unit[] = [];
  if (has("study")) extras.push({ id: "study", type: "study", name: "Study" });
  if (has("prayerRoom")) extras.push({ id: "prayer", type: "prayer", name: "Prayer room" });
  if (has("familyLounge")) extras.push({ id: "lounge", type: "lounge", name: "Family lounge" });
  return {
    brief, beds, extras,
    sharedBaths: plain === 0 ? 0 : plain > 3 ? 2 : 1,
    service: { store: has("store"), laundry: has("laundry"), inverter: has("inverter") },
    wc: has("visitorsToilet"),
  };
}

export const sharedBath = (i: number, level = 0): Unit => ({ id: `bath${level ? "-up" : ""}${i + 1}`, type: "bath", name: "Bathroom" });

/** Front to back: shared rooms, plain bedrooms with their bathroom between them, en-suite rooms, master last. */
export function orderUnits(units: Unit[]): Unit[] {
  const extras = units.filter((u) => u.type === "study" || u.type === "prayer" || u.type === "lounge");
  const baths = units.filter((u) => u.type === "bath");
  const plain = units.filter((u) => u.type === "bedroom" && !u.ens);
  const ens = units.filter((u) => u.type === "bedroom" && u.ens);
  const master = units.filter((u) => u.type === "master");
  const mid = [...plain];
  mid.splice(Math.min(1, mid.length), 0, ...baths);
  return [...extras, ...mid, ...ens, ...master];
}

/** Every way to split units between `n` strips. */
export function* splits(units: Unit[], n: number): Generator<Unit[][]> {
  const total = n ** units.length;
  for (let k = 0; k < total; k++) {
    const out: Unit[][] = Array.from({ length: n }, () => []);
    let x = k;
    for (const u of units) { out[x % n]!.push(u); x = Math.floor(x / n); }
    yield out.map(orderUnits);
  }
}
