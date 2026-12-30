import { access } from "node:fs/promises";
import { z } from "zod";
import groups from "../fixtures/muscle-groups.json";
import { seedMuscles } from "../lib/gym/queries";
import { muscle } from "../lib/gym/schemas";

async function main() {
  const data = z.array(muscle).parse(groups);
  await Promise.all(data.map((item) => access(`public${item.image}`)));
  await seedMuscles(data);
  console.log(`Seeded ${data.length} muscle groups`);
}
void main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : "Seed failed");
    process.exit(1);
  },
);
