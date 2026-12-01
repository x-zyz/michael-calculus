import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { formulaById } from "../src/data/formulas.ts";
import { sectionOf } from "./ch04-sections.ts";

const bankPath = fileURLToPath(new URL("../src/data/bank/ch04.json", import.meta.url));
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const json = (value) => JSON.stringify(value, null, 2) + "\n";
const contextKeys = ["id", "title", "prompt", "formula", "answer", "explanation", "solution", "steps"];
const bankKeys = ["guidedHints", "teaching", "formulaIds"];
const pick = (row, keys) => Object.fromEntries(keys.filter((key) => Object.hasOwn(row, key)).map((key) => [key, row[key]]));
const digest = (rows) => createHash("sha256").update(json(rows)).digest("hex");

function exportRow(row) {
  return {
    ...pick(row, contextKeys),
    guidedHints: row.guidedHints ?? null,
    eli5: row.teaching ?? null,
    formulaIds: row.formulaIds ?? null,
  };
}

const [mode, ...args] = process.argv.slice(2);
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert((mode === "export" && args.length === 1) || (mode === "merge" && args.length > 0),
    "Usage: node scripts/ch04-batches.mjs export <dir> | merge <batch.json> [...]");
  const bank = read(bankPath);
  const ids = bank.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length, "Duplicate bank ID");
  const sections = Map.groupBy(bank, sectionOf);

  if (mode === "export") {
    const [dir] = args;
    mkdirSync(dir, { recursive: true });
    for (const [section, rows] of sections) {
      const problems = rows.map(exportRow);
      const file = `ch04-${section}.json`;
      writeFileSync(join(dir, file), json({ section, base: digest(rows), problems }), { flag: "wx" });
      console.log(file, rows.length, Object.fromEntries(bankKeys.map((key) =>
        [key, rows.filter((row) => Array.isArray(row[key]) ? row[key].length > 0 : Boolean(row[key])).length])));
    }
  } else {
    const updates = new Map();
    for (const file of args) {
      const { section, base, problems } = read(file);
      const rows = sections.get(section);
      assert(rows && Array.isArray(problems), `${file}: invalid batch`);
      assert.equal(base, digest(rows), `${file}: stale batch, export again`);
      assert.deepEqual(problems.map(({ id }) => id).sort(), rows.map(({ id }) => id).sort(), `${file}: IDs differ`);
      const byId = new Map(problems.map((row) => [row.id, row]));
      for (const original of rows) {
        const { id } = original;
        const { guidedHints, eli5, formulaIds, ...context } = byId.get(id);
        assert(!updates.has(id), `${id}: repeated across batches`);
        assert.deepEqual(context, pick(original, contextKeys), `${id}: read-only fields changed`);
        assert(Array.isArray(guidedHints) && guidedHints.length === 3, `${id}: expected three guidedHints`);
        assert(Array.isArray(eli5?.steps) && eli5.steps.length === 3, `${id}: expected three ELI5 steps`);
        assert(Array.isArray(formulaIds) && formulaIds.length > 0, `${id}: missing formulaIds`);
        updates.set(id, { guidedHints, teaching: eli5, formulaIds });
      }
    }
    const merged = bank.map((row) => ({ ...row, ...updates.get(row.id) }));
    assert.equal(merged.length, bank.length);
    assert.deepEqual(merged.map(({ id }) => id), ids);
    const immutable = (row) => Object.fromEntries(Object.entries(row).filter(([key]) => !bankKeys.includes(key)));
    assert.deepEqual(merged.map(immutable), bank.map(immutable));
    for (const row of merged) {
      assert(Array.isArray(row.formulaIds ?? []) && (row.formulaIds ?? []).every((id) => formulaById.has(id)),
        `${row.id}: unknown formulaIds`);
    }
    const temporary = `${bankPath}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temporary, json(merged), { flag: "wx" });
      assert.deepEqual(read(bankPath), bank, "Bank changed during merge");
      renameSync(temporary, bankPath);
    } finally {
      rmSync(temporary, { force: true });
    }
    console.log(`Merged ${updates.size} of ${bank.length} Chapter 4 problems.`);
  }
}

