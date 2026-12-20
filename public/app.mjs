import { run, sample, fields, moves } from "./engine.mjs";
const $ = (s) => document.querySelector(s);
const key = "cloudguard-v1";
let { data, log } = JSON.parse(localStorage.getItem(key) || "null") || {
  data: structuredClone(sample),
  log: [],
};
const make = (tag, text, parent) => {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
};
function button(label, parent, click) {
  const b = make("button", label, parent);
  b.onclick = click;
}
function edit() {
  $("#inputs").replaceChildren();
  data.forEach((row, i) => {
    const group = make("fieldset", "", $("#inputs"));
    make("legend", "Record " + (i + 1), group);
    fields.forEach((name, j) => {
      const label = make("label", name, group);
      const input = make("input", "", label);
      input.value = row[j];
      input.oninput = () => {
        row[j] = input.value.trim();
        $("#output").hidden = true;
        $("#projection").textContent = "Run analysis to refresh the estimate.";
        $("#cut").disabled = true;
      };
    });
    button("Remove", group, () => {
      data.splice(i, 1);
      edit();
      $("#output").hidden = true;
      $("#projection").textContent = "Run analysis to refresh the estimate.";
      $("#cut").disabled = true;
    });
  });
}
function render() {
  $("#error").textContent = "";
  try {
    const { rows, stats, chart, unit } = run(data, log);
    $("#cut").disabled = false;
    const project = () => {
      const share = Number($("#cut").value);
      $("#percent").textContent = share + "%";
      const savings = (Number(stats["Idle spend"].slice(1)) * share) / 100;
      $("#projection").textContent =
        "Potential savings $" +
        savings.toFixed(2) +
        " · Remaining estimate $" +
        (Number(stats["Monthly estimate"].slice(1)) - savings).toFixed(2);
    };
    $("#cut").oninput = project;
    project();
    localStorage.setItem(key, JSON.stringify({ data, log }));
    $("#output").hidden = false;
    for (const id of ["#stats", "#chart", "tbody", "#history"])
      $(id).replaceChildren();
    for (const [name, value] of Object.entries(stats))
      make("strong", value, make("div", name, $("#stats")));
    const bars = chart || rows.map((r) => [r[0], r.at(-1)]);
    const max = Math.max(1, ...bars.map((b) => b[1]));
    for (const [name, value] of bars.slice(0, 12)) {
      const line = make("div", "", $("#chart"));
      make("span", name, line);
      make("i", "", line).style.width = (100 * value) / max + "%";
      make(
        "b",
        unit === "cents" ? "$" + (value / 100).toFixed(2) : value + " " + unit,
        line,
      );
    }
    rows.forEach((row, i) => {
      const tr = make("tr", "", $("tbody"));
      row.slice(0, -1).forEach((v) => make("td", v, tr));
      const actions = moves[row[4]] || moves.any || [];
      if (Object.keys(moves).length) {
        const td = make("td", "", tr);
        for (const action of actions)
          button(action, td, () => {
            log.push({
              key: JSON.stringify(data[i]),
              action,
              at: new Date().toISOString(),
            });
            render();
          });
      }
    });
    if (log.length) {
      make("h2", "Activity history", $("#history"));
      for (const e of log.slice().reverse())
        make(
          "p",
          e.at + " · " + JSON.parse(e.key).join(" / ") + " → " + e.action,
          $("#history"),
        );
    }
    $("#export").onclick = () => {
      const link = document.createElement("a");
      link.download = "cloudguard-report.json";
      link.href = URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              {
                data,
                log,
                stats,
                columns: ["Instance", "Region", "Spend", "CPU", "Review"],
                results: rows.map((r) => r.slice(0, -1)),
              },
              null,
              2,
            ),
          ],
          { type: "application/json" },
        ),
      );
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
  } catch (e) {
    $("#output").hidden = true;
    $("#projection").textContent = "Run analysis to refresh the estimate.";
    $("#cut").disabled = true;
    $("#error").textContent = e.message;
  }
}
$("#add").onclick = () => {
  data.push(fields.map(() => ""));
  edit();
  $("#output").hidden = true;
  $("#projection").textContent = "Run analysis to refresh the estimate.";
  $("#cut").disabled = true;
  $("#inputs fieldset:last-child input").focus();
};
$("#reset").onclick = () => {
  data = structuredClone(sample);
  log = [];
  edit();
  render();
};
$("#run").onclick = () => {
  render();
  if (!$("#output").hidden) $("#editor").open = false;
};
edit();
render();

$("#upload").onchange = async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 1000000) throw Error("Choose a file under 1 MB");
    const incoming = JSON.parse(await file.text()).data;
    run(incoming);
    data = incoming;
    log = [];
    edit();
    render();
    event.target.closest("details").open = false;
  } catch (e) {
    $("#error").textContent = "Import failed. " + e.message;
  }
  event.target.value = "";
};
