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

/**
 * The money someone has now, as they typed it. Private: it stays on this device, and never goes in a link, a message, the PDF or a project file,
 * because those are sent to builders.
 */
const MONEY = "naijaplan.money.v1";
let money: string | null = null;
const readText = () => { if (money === null) { try { money = (localStorage.getItem(MONEY) ?? "").slice(0, 20); } catch { money = ""; } } return money; };
export function setMoney(text: string) {
  money = text.slice(0, 20);
  try { if (money) localStorage.setItem(MONEY, money); else localStorage.removeItem(MONEY); } catch { /* kept for this visit only */ }
  listeners.forEach((f) => f());
}
export const useMoney = () => useSyncExternalStore(subscribe, readText, () => "");
