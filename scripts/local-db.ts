/**
 * Starts a real PostgreSQL server for local development without Docker.
 * Data lives in ./.pgdata (git-ignored). Stop with Ctrl+C.
 *
 *   npm run db:local
 *
 * Connection: postgres://lamplit:lamplit@localhost:54329/lamplit
 */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";

const port = Number(process.env.LOCAL_PG_PORT ?? 54329);
const dataDir = path.resolve(process.env.LOCAL_PG_DIR ?? ".pgdata");

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "lamplit",
  password: "lamplit",
  port,
  persistent: true,
  onLog: () => {},
});

/** True if something is already accepting connections on the port. */
function portInUse(p: number) {
  return new Promise<boolean>((resolve) => {
    const sock = net.connect({ port: p, host: "127.0.0.1" });
    sock.once("connect", () => {
      sock.destroy();
      resolve(true);
    });
    sock.once("error", () => resolve(false));
  });
}

async function main() {
  if (await portInUse(port)) {
    console.log(`Port ${port} is already in use — PostgreSQL is probably already running (another terminal?).`);
    console.log("If so you can just run `npm run dev`. Otherwise stop whatever holds the port and try again.");
    process.exit(1);
  }
  const fresh = !existsSync(path.join(dataDir, "PG_VERSION"));
  if (fresh) await pg.initialise();
  await pg.start();
  for (const name of ["lamplit", "lamplit_test"]) {
    try {
      await pg.createDatabase(name);
    } catch {
      /* already exists */
    }
  }
  console.log(`PostgreSQL ready on postgres://lamplit:lamplit@localhost:${port}/lamplit (and /lamplit_test)`);
  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((err) => {
  console.error("Could not start PostgreSQL:", err ?? "unknown error");
  console.error(`If a previous run crashed, delete ${path.join(dataDir, "postmaster.pid")} and try again.`);
  process.exit(1);
});
