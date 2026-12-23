"use client";
/** The finish, ground and other cost choices, kept on this device and shared by every plan so options can be compared. */
import { useSyncExternalStore } from "react";
import { cleanChoices, DEFAULTS, type Choices } from "@/cost/estimate";

const KEY = "naijaplan.cost.v1";
let state: Choices | null = null;
const listeners = new Set<() => void>();

function read(): Choices {
  if (!state) { try { state = cleanChoices(JSON.parse(localStorage.getItem(KEY) ?? "null")); } catch { state = DEFAULTS; } }
  return state;
}
export function setChoices(next: Partial<Choices>) {
  state = cleanChoices({ ...read(), ...next });
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* kept for this visit only */ }
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useChoices = () => useSyncExternalStore(subscribe, read, () => DEFAULTS);
