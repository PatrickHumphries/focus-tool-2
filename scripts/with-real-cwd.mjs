/**
 * Runs a package CLI from the canonical (correctly cased) path. On Windows a
 * lower-case drive letter (c:\ vs C:\) makes Vitest load itself twice and fail
 * with "Cannot read properties of undefined (reading 'config')".
 *   node scripts/with-real-cwd.mjs vitest run
 *   node scripts/with-real-cwd.mjs playwright test
 */
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";

const BINS = { vitest: "node_modules/vitest/vitest.mjs", playwright: "node_modules/@playwright/test/cli.js" };
const cwd = realpathSync.native(process.cwd());
const [name, ...args] = process.argv.slice(2);
const bin = realpathSync.native(path.join(cwd, BINS[name]));
const r = spawnSync(process.execPath, [bin, ...args], { cwd, stdio: "inherit" });
process.exit(r.status ?? 1);
