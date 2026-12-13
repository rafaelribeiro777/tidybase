// The live site uses PostgreSQL; development uses SQLite. prisma/schema.prisma is the only file to
// edit. This script derives prisma/production/ from it:
//   npm run db:migration -- <name>   after a schema change: writes the PostgreSQL migration
//   npm run db:check-production      fails if the production schema is out of date (run by the build)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SOURCE = "prisma/schema.prisma";
const TARGET = "prisma/production/schema.prisma";
const MIGRATIONS = "prisma/production/migrations";
const [mode, name] = process.argv.slice(2);

const wanted =
  "// GENERATED from prisma/schema.prisma by `npm run db:migration`. Do not edit.\n" +
  fs.readFileSync(SOURCE, "utf8").replace(/\r/g, "").replace('provider = "sqlite"', 'provider = "postgresql"');
if (!wanted.includes('provider = "postgresql"')) throw new Error("No SQLite provider found in " + SOURCE);
const current = fs.existsSync(TARGET) ? fs.readFileSync(TARGET, "utf8").replace(/\r/g, "") : null;

if (mode === "check") {
  if (current !== wanted) {
    console.error("The production schema is out of date. Run: npm run db:migration -- <short-name>");
    process.exit(1);
  }
  console.log("Production schema is up to date.");
} else if (mode === "migration") {
  if (!/^[a-z0-9_-]+$/.test(name ?? "")) throw new Error("Give the migration a short name, e.g. npm run db:migration -- add_customer_tags");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tidybase-schema-"));
  const next = path.join(dir, "next.prisma");
  fs.writeFileSync(next, wanted);
  const from = current ? ["--from-schema-datamodel", TARGET] : ["--from-empty"];
  const sql = execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "diff", ...from, "--to-schema-datamodel", next, "--script"], { encoding: "utf8" });
  fs.mkdirSync(path.dirname(TARGET), { recursive: true });
  if (/^(CREATE|ALTER|DROP)/m.test(sql)) {
    const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
    const folder = path.join(MIGRATIONS, `${stamp}_${name}`);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "migration.sql"), sql);
    fs.writeFileSync(path.join(MIGRATIONS, "migration_lock.toml"), '# Managed by scripts/production-schema.mjs\nprovider = "postgresql"\n');
    console.log(`Wrote ${folder}. Read the SQL before deploying, above all any DROP.`);
  } else console.log("No database change; production schema refreshed.");
  fs.writeFileSync(TARGET, wanted);
  fs.rmSync(dir, { recursive: true });
} else throw new Error("Use: migration <name> | check");
