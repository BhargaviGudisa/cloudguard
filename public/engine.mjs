export const sample = [
  ["api-prod", "us-east1", "0.42", "720", "61"],
  ["batch-dev", "us-west1", "0.28", "640", "3"],
  ["test-db", "europe-west1", "0.19", "730", "2"],
  ["worker", "us-east1", "0.32", "512", "42"],
];
export const fields = ["Instance", "Region", "Hourly USD", "Hours", "CPU %"];
export const moves = {};
export function transition(state, action) {
  if (!moves[state]?.includes(action)) throw Error("Invalid transition");
  return action;
}
function num(s, max) {
  if (!/^\d+(\.\d+)?$/.test(s) || +s > max)
    throw Error("Expected a number between 0 and " + max);
  return Number(s);
}
const money = (cents) => "$" + (cents / 100).toFixed(2);
export function run(data, log = [], now = Date.now()) {
  if (
    !Array.isArray(data) ||
    !data.length ||
    data.length > 500 ||
    data.some(
      (r) =>
        !Array.isArray(r) ||
        r.length !== fields.length ||
        r.some((s) => typeof s !== "string" || !s.trim()),
    )
  )
    throw Error("Provide 1–500 complete rows");

  let cost = 0,
    idle = 0;
  const rows = data.map(([name, region, rate, hours, cpu]) => {
    const spend = Math.round(num(rate, 10000) * num(hours, 744) * 100);
    const low = num(cpu, 100) < 5 && +hours >= 168;
    cost += spend;
    if (low) idle += spend;
    return [
      name,
      region,
      money(spend),
      cpu + "%",
      low ? "Check idle usage" : "Monitor",
      spend,
    ];
  });
  return {
    rows,
    stats: {
      "Monthly estimate": money(cost),
      "Idle spend": money(idle),
      Instances: rows.length,
    },
    unit: "cents",
  };
}
