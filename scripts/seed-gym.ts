import assert from "node:assert/strict";
import { z } from "zod";
import groups from "../fixtures/muscle-groups.json";
import { findApprovedEmail } from "../lib/auth/queries";
import { importGymTemplate, inspectGymTemplate } from "../lib/gym/queries";
import { communityGym, gymTemplateInput } from "../lib/gym/fixtures";
import { seedMuscles } from "../lib/gym/queries";
import { muscle } from "../lib/gym/schemas";

async function main() {
  const args = process.argv.slice(2);
  const email =
    args.find((argument) => argument !== "--compare") ||
    process.env["FIXTURE_USER_EMAIL"];
  const option = args.includes("--compare") ? "--compare" : undefined;
  const target = z.email().safeParse(email);
  if (!target.success || (option && option !== "--compare")) {
    throw new Error(
      "Usage: pnpm run db:seed-fixtures person@example.com [--compare]",
    );
  }
  const user = await findApprovedEmail(target.data.toLowerCase());
  if (!user)
    throw new Error(
      "The fixture account needs email sign-in and admin approval on this database",
    );
  const input = gymTemplateInput.parse({ template: "community-gym" });
  if (option === "--compare") {
    const [seeded, mcp] = await Promise.all([
      inspectGymTemplate(user.id, input),
      inspectGymTemplate(user.id, { ...input, nameSuffix: "(MCP)" }),
    ]);
    assert.deepEqual(mcp, seeded);
    const muscleCount = new Set(
      seeded.exercises.flatMap((exercise) => exercise.muscleIds),
    ).size;
    console.log(
      `Parity verified: ${seeded.types.length} equipment types, ${seeded.machines.length} machines, ${seeded.exercises.length} exercises, ${muscleCount} muscle groups, ${seeded.equipmentPhotos.length + seeded.exercisePhotos.length} identical images per copy`,
    );
    return;
  }
  const muscles = z.array(muscle).parse(groups);
  const covered = new Set(
    Object.values(communityGym.exercises).flatMap(
      (exercise) => exercise.muscleIds,
    ),
  );
  assert.deepEqual(new Set(muscles.map((group) => group.id)), covered);
  await seedMuscles(muscles);
  const result = await importGymTemplate(user.id, input);
  await inspectGymTemplate(user.id, input);
  console.log(
    `Seeded and verified ${JSON.stringify(result)} for ${user.email}`,
  );
}

void main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(
      error instanceof Error ? error.message : "Fixture seed failed",
    );
    process.exit(1);
  },
);
