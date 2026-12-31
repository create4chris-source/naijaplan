/**
 * The cost section's one line. It runs down the left of the list and bends into a small picture at each building stage.
 * Every part starts at (8, 0) and ends at (8, 64), so the parts join up. Our own drawings.
 */
import type { PhaseKey } from "@/cost/phases";

const FENCE = "M8 0V44H14V16H20V44H27V16H33V44H40V16H46V44H56V52H8V64";
export const PARTS: Record<PhaseKey, string> = {
  first: FENCE,
  // The ground cut open, with a wall standing on its footing.
  foundation: "M8 0V18H27V38H18V46H46V38H37V18H56V56H8V64",
  // Two walls with the decking on top.
  walls: "M8 0V12H56V20H49V50H41V20H23V50H15V20H8V64",
  // The decking again, now with the upstairs walls on it.
  upper: "M8 0V44H15V12H23V44H41V12H49V44H56V52H8V64",
  roof: "M8 0V40L32 14L56 40V47H8V64",
  close: "M8 0V12H56V50H32V12H8V50H32H8V64",
  // A pipe that turns back on itself.
  services: "M8 0V8Q8 16 16 16H46Q55 16 55 25T46 34H17Q8 34 8 43V64",
  // Floor tiles, seen from the side.
  finish: "M8 0V32L32 18L56 32L32 46L8 32L20 25L44 39L56 32L44 25L20 39L8 32V64",
  compound: FENCE,
};
