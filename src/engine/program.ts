/** Turns a brief into the list of rooms the templates must place. */
import type { Brief } from "./model";
import type { Unit } from "./strips";
import { rulesFor } from "@/rules";

export interface Program {
  brief: Brief;
  beds: Unit[];
  sharedBaths: number;
  /** Rooms that can sit in the private part of the house. */
  extras: Unit[];
  service: { store: boolean; laundry: boolean; inverter: boolean };
  wc: boolean;
  /** Two flats: the way in makes room for the stair they share. */
  flats: boolean;
  /** Self-contain rooms: the state wants the toilet and the shower in rooms of their own. */
  apart: boolean;
  /** Duplexes only: insist on a bedroom downstairs, or on none. */
  downstairsBedroom?: boolean;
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
    brief, beds, extras, flats: brief.houseType === "flats", apart: !!rulesFor(brief).rules.apartToilet,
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

/** The least strip length a unit can take, whatever the strip width. Kept slightly low on purpose. */
const least = (u: Unit) => (u.type === "bath" ? 1.6 : u.type === "bedroom" || u.type === "master" ? 3 : 2.85);

const splitCache = new Map<string, Unit[][][]>();
/** One shared list for each group of units, so that everything worked out for a list is worked out once. Never change a list from here. */
const lists = new Map<string, Map<number, Unit[]>>();
/**
 * Every way to split units between `n` strips. Bedrooms that are alike are not counted twice, and
 * splits that overfill a strip (longer than its cap in metres) are never started.
 */
export function splits(units: Unit[], n: number, caps: number[] = []): Unit[][][] {
  const who = units.map((u) => u.id + u.name + (u.ens ? "+" : "")).join(), key = `${n}/${caps.map((c) => c.toFixed(1)).join()}/${who}`;
  const had = splitCache.get(key);
  if (had) return had;
  const like = units.map((u, i) => (u.type !== "bedroom" ? -1 : units.findLastIndex((v, j) => j < i && v.type === "bedroom" && !!v.ens === !!u.ens)));
  if (lists.size > 400) lists.clear();
  let known = lists.get(who);
  if (!known) lists.set(who, (known = new Map()));
  const list = (mask: number) => {
    let l = known.get(mask);
    if (!l) known.set(mask, (l = orderUnits(units.filter((_, i) => mask & (1 << i)))));
    return l;
  };
  const slot: number[] = [], used: number[] = new Array(n).fill(0), all: Unit[][][] = [];
  const fill = (i: number) => {
    if (i === units.length) {
      const masks: number[] = new Array(n).fill(0);
      for (let k = 0; k < units.length; k++) masks[slot[k]!]! |= 1 << k;
      all.push(masks.map(list));
      return;
    }
    const need = least(units[i]!);
    for (let s = like[i]! >= 0 ? slot[like[i]!]! : 0; s < n; s++) {
      if (used[s]! + need > (caps[s] ?? 999)) continue;
      slot[i] = s; used[s]! += need;
      fill(i + 1);
      used[s]! -= need;
    }
  };
  fill(0);
  if (splitCache.size > 400) splitCache.clear();
  splitCache.set(key, all);
  return all;
}
