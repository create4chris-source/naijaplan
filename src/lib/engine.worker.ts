import { generate } from "@/engine/generate";
import type { Brief } from "@/engine/model";

self.onmessage = (e: MessageEvent<{ id: number; brief: Brief }>) => {
  try { self.postMessage({ id: e.data.id, result: generate(e.data.brief) }); } catch { self.postMessage({ id: e.data.id, error: true }); }
};
