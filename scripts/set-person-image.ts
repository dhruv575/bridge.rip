import fs from "node:fs";
import { z } from "zod";
import { Store } from "../server/store.ts";
import { normalizePhoto } from "../server/media.ts";
// Run on the backend host with DATA_DIR pointing at the persistent Bridge volume.
// Only explicitly supplied administrator images are shared; Signal photos are never copied globally.
const [rawId, imagePath] = process.argv.slice(2),
  id = z.uuid().parse(rawId).toLowerCase();
if (!imagePath || !process.env.DATA_DIR)
  throw Error(
    "Usage: DATA_DIR=/data npx tsx scripts/set-person-image.ts <Signal UUID> <image path>",
  );
const photo = await normalizePhoto(fs.readFileSync(imagePath)),
  store = new Store(process.env.DATA_DIR);
try {
  store.db
    .prepare(
      "INSERT INTO shared_people VALUES(?,?,?,?,?) ON CONFLICT(person_id) DO UPDATE SET image=excluded.image,width=excluded.width,height=excluded.height,updated=excluded.updated",
    )
    .run(id, photo.data, photo.width, photo.height, Date.now());
  console.log("Shared person image updated.");
} finally {
  store.db.close();
}
