import { createApp } from "./app.ts";
const { app, store } = await createApp({
  dir: process.env.DATA_DIR ?? ".data",
});
if (
  process.env.BOOTSTRAP_USER &&
  process.env.BOOTSTRAP_PASSWORD &&
  !store.db.prepare("SELECT 1 FROM users LIMIT 1").get()
) {
  if (process.env.BOOTSTRAP_PASSWORD.length < 16)
    throw new Error("Bootstrap password must have at least 16 characters");
  store.addUser(
    process.env.BOOTSTRAP_USER,
    process.env.BOOTSTRAP_PASSWORD,
    true,
  );
}
await app.listen({
  port: Number(process.env.PORT ?? 4310),
  host: process.env.HOST ?? "127.0.0.1",
});
console.log("Cosign Bridge listening on port " + (process.env.PORT ?? 4310));
for (const event of ["SIGINT", "SIGTERM"] as const)
  process.on(event, () => {
    void app.close().then(() => process.exit(0));
  });
