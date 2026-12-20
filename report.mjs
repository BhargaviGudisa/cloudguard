import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { run, sample } from "./public/engine.mjs";
const db = new DatabaseSync("reports.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, payload TEXT NOT NULL, result TEXT NOT NULL)",
);
const path = process.argv[2];
if (path === "--history") {
  console.table(
    db
      .prepare(
        "SELECT id,created,json_extract(result,'$.stats') stats FROM runs ORDER BY id desc LIMIT 20",
      )
      .all(),
  );
} else {
  const payload = path
    ? JSON.parse(readFileSync(path, "utf8"))
    : { data: sample };
  const result = run(payload.data, payload.log);
  db.prepare("INSERT INTO runs(payload,result) VALUES (?,?)").run(
    JSON.stringify(payload),
    JSON.stringify(result),
  );
  console.table(result.stats);
  console.table(result.rows);
}
db.close();
