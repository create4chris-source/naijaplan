/*
 * On a weak network one lost file is enough to leave a page that looks fine and does nothing. offline.mjs puts this at the
 * very top of every finished page, so it needs none of our code. It loads the page again, at most twice: files that did
 * arrive come from the browser's own store. After that, or when 15 seconds pass, it says so and offers a button.
 * Old-style JavaScript on purpose: it must run where the rest may not. Connection.tsx calls __ready once the page works.
 */
(function () {
  var KEY = "naijaplan.retry", lost = false, up = false, box = null;
  // Without session storage we could not count, and might reload for ever. So then we never reload by ourselves.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  function tries() { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch (e) { return 9; } }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  function put(n) { try { sessionStorage.setItem(KEY, String(n)); return true; } catch (e) { return false; } }
  function again() { put(0); location.reload(); }
  function help() {
    if (box || up || !document.body) return;
    var p = document.createElement("p"), b = document.createElement("button");
    box = document.createElement("div");
    box.setAttribute("role", "alert");
    box.className = "fixed inset-x-0 top-0 z-50 flex items-center justify-between gap-4 bg-warning-tint px-4 py-2 font-semibold leading-snug text-warning shadow-rest";
    p.textContent = navigator.onLine === false ? "No network, so this page has not finished loading." : "This page has not finished loading. The network may be weak.";
    b.type = "button"; b.textContent = "Try again"; b.onclick = again;
    b.className = "press min-h-12 shrink-0 px-2 font-bold underline underline-offset-4";
    box.appendChild(p); box.appendChild(b); document.body.appendChild(box);
  }
  function retry() {
    if (lost) return;
    lost = true;
    var n = tries();
    if (n < 2 && navigator.onLine !== false && put(n + 1)) setTimeout(function () { location.reload(); }, n ? 3000 : 700);
    else help();
  }
  window.__ready = function () { up = true; if (!lost) put(0); if (box) { box.remove(); box = null; } };
  addEventListener("error", function (e) {
    var t = e.target;
    if (!up && t && ((t.tagName === "SCRIPT" && t.src) || (t.tagName === "LINK" && t.rel === "stylesheet"))) retry();
  }, true);
  addEventListener("online", function () { if (box && !up) again(); });
  setTimeout(help, 15000);
})();
