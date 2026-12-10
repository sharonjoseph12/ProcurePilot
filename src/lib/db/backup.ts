import path from "node:path";
import { createSqliteBackup } from "../backup";
import { DEFAULT_DB_PATH } from "./index";

async function main() {
  const source = process.env.DATABASE_PATH || DEFAULT_DB_PATH;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const out =
    process.argv[2] ||
    path.join(process.cwd(), "data", "backups", `procurepilot-${stamp}.db`);

  const report = await createSqliteBackup(source, out);
  console.log(JSON.stringify(report, null, 2));
  if (!report.integrityOk) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
