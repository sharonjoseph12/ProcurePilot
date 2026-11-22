import path from "node:path";
import { createDb, DEFAULT_DB_PATH } from "./index";

const filename = process.env.DATABASE_PATH || DEFAULT_DB_PATH;
createDb(filename);
console.log(`Database ready: ${path.resolve(filename)}`);
