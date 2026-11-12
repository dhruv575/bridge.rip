import { createApp } from "./app.ts";
const { app } = await createApp({
  dir: process.env.DATA_DIR ?? ".data",
});
await app.listen({
  port: Number(process.env.PORT ?? 4310),
  host: process.env.HOST ?? "127.0.0.1",
});
console.log("Cosign Bridge listening on port " + (process.env.PORT ?? 4310));
for (const event of ["SIGINT", "SIGTERM"] as const)
  process.on(event, () => {
    void app.close().then(() => process.exit(0));
  });
