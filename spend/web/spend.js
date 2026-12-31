// uihub: siso:kit-pattern-states
// The spend page's three forms, on top of the kit's siso.js (drawers, theme, nav): add a cost, import a file with a
// preview step, end a commitment. Each posts JSON to the block's API and reloads on success; a refusal shows its own
// words in the form, never a silent failure. Plain script, no build step.
(() => {
  const conf = JSON.parse(document.getElementById("spend-page")?.textContent || "{}");
  const api = conf.api || "/api/b/spend";

  const show = (form, message) => {
    const p = form.querySelector(".spend-error");
    if (!p) return;
    p.textContent = message || "";
    p.hidden = !message;
  };
  const busy = (button, on) => {
    if (!button) return;
    button.setAttribute("aria-busy", String(on));
    button.disabled = on;
  };
  const send = async (method, path, body) => {
    let res;
    try {
      res = await fetch(api + path, { method, headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) });
    } catch {
      return { ok: false, status: 0, body: { error: { message: "The box didn't answer. Check the connection and try again." } } };
    }
    let parsed = null;
    try {
      parsed = await res.json();
    } catch {
      parsed = null;
    }
    return { ok: res.ok, status: res.status, body: parsed };
  };
  const why = (r) => r.body?.error?.message || r.body?.detail || `The box answered ${r.status}.`;
  const values = (form) => Object.fromEntries([...new FormData(form).entries()].filter(([, v]) => typeof v === "string" && v.trim() !== "").map(([k, v]) => [k, v.trim()]));

  const el = (tag, attrs = {}, text) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    return e;
  };

  function renderPreview(box, result, onCommit) {
    box.replaceChildren();
    const c = result.counts;
    const summary = el("p", {}, `${c.new} new, ${c.same} the same, ${c.changed} changed, ${c.error} with an error` + (result.skipped ? `; ${result.skipped} log lines skipped` : "") + ".");
    box.append(summary);
    for (const note of result.notes || []) box.append(el("p", { class: "k-muted" }, note));
    const table = el("table", { class: "k-table" });
    const head = el("thead");
    const hr = el("tr");
    for (const h of ["Row", "Status", "What", "Detail"]) hr.append(el("th", {}, h));
    head.append(hr);
    const body = el("tbody");
    for (const line of result.rows.slice(0, 100)) {
      const tr = el("tr");
      tr.append(el("td", {}, String(line.row)));
      const st = el("td", { "data-label": "Status" });
      st.append(el("span", { class: "k-pill", "data-tone": line.status === "error" ? "bad" : line.status === "new" ? "ok" : line.status === "changed" ? "warn" : "idle" }, line.status));
      tr.append(st);
      tr.append(el("td", { "data-label": "What" }, line.label || ""));
      const detail = line.errors ? line.errors.join("; ") : line.changes ? line.changes.map((ch) => `${ch.field}: ${ch.from ?? "—"} → ${ch.to ?? "—"}`).join("; ") : "";
      tr.append(el("td", { "data-label": "Detail" }, detail));
      body.append(tr);
    }
    table.append(head, body);
    box.append(table);
    if (result.rows.length > 100) box.append(el("p", { class: "k-muted" }, `and ${result.rows.length - 100} more rows.`));
    const writes = c.new + c.changed;
    if (c.error) box.append(el("p", { class: "spend-error" }, "Fix the rows with an error first: an import writes every row or none."));
    else if (!writes) box.append(el("p", { class: "k-muted" }, "Nothing to write: every row is already in the ledger."));
    else {
      const go = el("button", { class: "k-btn", type: "button" }, `Import ${writes} row${writes === 1 ? "" : "s"}`);
      go.addEventListener("click", () => onCommit(go));
      box.append(go);
    }
    box.hidden = false;
  }

  document.addEventListener("submit", async (e) => {
    const form = e.target.closest?.("form.spend-form");
    if (!form) return;
    e.preventDefault();
    show(form, "");
    const button = form.querySelector('button[type="submit"]');
    const kind = form.dataset.spend;
    if (kind === "add") {
      const body = values(form);
      if (body.currency) body.currency = body.currency.toUpperCase();
      busy(button, true);
      const r = await send("POST", "/commitments", body);
      busy(button, false);
      if (r.ok) location.reload();
      else show(form, why(r));
    } else if (kind === "end") {
      busy(button, true);
      const r = await send("POST", `/commitments/${encodeURIComponent(form.dataset.id)}/end`, values(form));
      busy(button, false);
      if (r.ok) location.reload();
      else show(form, why(r));
    } else if (kind === "import") {
      const file = form.querySelector('input[type="file"]').files?.[0];
      if (!file) return show(form, "Choose a file first.");
      if (file.size > 1900 * 1024) return show(form, "That file is over 1.9 MB; split it, or use the import script on the box.");
      const object = form.querySelector('select[name="object"]').value;
      const text = await file.text();
      const box = form.parentElement.querySelector(".spend-preview");
      busy(button, true);
      const r = await send("POST", "/import", { object, text, commit: false });
      busy(button, false);
      if (!r.ok) return show(form, why(r));
      renderPreview(box, r.body.data, async (go) => {
        busy(go, true);
        const done = await send("POST", "/import", { object, text, commit: true });
        busy(go, false);
        if (done.ok) location.reload();
        else if (done.body?.data) renderPreview(box, done.body.data, () => undefined);
        else show(form, why(done));
      });
    }
  });
})();
