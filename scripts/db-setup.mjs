#!/usr/bin/env node
// Applies db/schema.sql then db/seed.sql. Safe to run more than once.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  process.exit(1);
}

const client = new pg.Client({ connectionString, ssl: { rejectUnauthorized: false } });
await client.connect();
for (const file of ["db/schema.sql", "db/seed.sql"]) {
  const sql = readFileSync(join(root, file), "utf8");
  await client.query(sql);
  console.log(`applied ${file}`);
}
const { rows } = await client.query(
  "select (select count(*) from services) as services, (select count(*) from providers) as providers"
);
console.log(`services=${rows[0].services} providers=${rows[0].providers}`);
await client.end();
