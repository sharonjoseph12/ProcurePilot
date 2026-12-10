import { verifyBackupAndRestoreDrill } from "../backup";
import { DEFAULT_DB_PATH } from "./index";

async function main() {
  const backupFile = process.argv[2];
  if (!backupFile) {
    console.error("Usage: pnpm db:restore <backup-file> [restore-target-path]");
    process.exit(1);
  }
  const target = process.argv[3] || `${process.env.DATABASE_PATH || DEFAULT_DB_PATH}.restored`;
  const report = await verifyBackupAndRestoreDrill(backupFile, target);
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
