import { Store } from "../server/store.ts";
const name = process.argv[2];
const password = process.env.NEW_USER_PASSWORD;
if (!name || !password || password.length < 16)
  throw new Error(
    "Usage: set NEW_USER_PASSWORD (16+ chars), then npm run user:add -- username [--admin]",
  );
const store = new Store(process.env.DATA_DIR ?? ".data");
store.addUser(name, password, process.argv.includes("--admin"));
store.db.close();
console.log("User created. Password not printed.");
