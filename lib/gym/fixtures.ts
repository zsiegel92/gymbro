import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import catalog from "../../fixtures/gym/community-gym.json";
import { exerciseInput, machineTypeInput, name, photoInput } from "./schemas";

const slug = z.string().regex(/^[a-z][a-z0-9-]*$/);
const filename = z.string().regex(/^[a-z][a-z0-9-]*\.webp$/);
export const gymTemplateInput = z.object({
  template: z.literal("community-gym"),
  nameSuffix: z.string().trim().min(1).max(30).optional(),
});
export type GymTemplateInput = z.infer<typeof gymTemplateInput>;

const fixture = z.object({
  name,
  equipment: z.record(
    slug,
    machineTypeInput.extend({ machineName: name, image: filename }),
  ),
  exercises: z.record(
    slug,
    z.object({
      name,
      equipment: slug,
      muscleIds: exerciseInput.shape.muscleIds.min(1),
    }),
  ),
});
export const communityGym = fixture.parse(catalog);

function fixtureId(
  userId: string,
  template: string,
  suffix: string,
  role: string,
  key: string,
) {
  const hex = createHash("sha256")
    .update(JSON.stringify([userId, template, suffix, role, key]))
    .digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export async function buildGymTemplate(
  userId: string,
  { template, nameSuffix }: GymTemplateInput,
) {
  const key = (role: string, slug: string) =>
    fixtureId(userId, template, nameSuffix ?? "", role, slug);
  const label = (value: string) =>
    name.parse(nameSuffix ? `${value} ${nameSuffix}` : value);
  const gym = { id: key("gym", "gym"), userId, name: label(communityGym.name) };
  const root = join(process.cwd(), "fixtures/gym");
  const exerciseImages = new Set(await readdir(join(root, "exercises")));
  const types = Object.entries(communityGym.equipment).map(([slug, type]) => ({
    id: key("type", slug),
    userId,
    name: label(type.name),
    settings: type.settings,
  }));
  const machines = Object.entries(communityGym.equipment).map(
    ([slug, type]) => ({
      id: key("machine", slug),
      userId,
      name: label(type.machineName),
      gymId: gym.id,
      machineTypeId: key("type", slug),
    }),
  );
  const exercises = Object.entries(communityGym.exercises).map(
    ([slug, exercise]) => {
      if (!Object.hasOwn(communityGym.equipment, exercise.equipment))
        throw new Error(`Unknown equipment for ${slug}`);
      return {
        id: key("exercise", slug),
        userId,
        ...exerciseInput.parse({
          name: label(exercise.name),
          machineTypeId: key("type", exercise.equipment),
          inRotation: true,
          muscleIds: exercise.muscleIds,
        }),
      };
    },
  );
  async function photo(
    kind: "machine-type" | "exercise",
    slug: string,
    file: string,
  ) {
    const directory = kind === "machine-type" ? "images" : "exercises";
    const raw = await readFile(join(root, directory, file));
    const data = photoInput.parse({
      kind,
      parentId: key(kind === "machine-type" ? "type" : "exercise", slug),
      source: `data:image/webp;base64,${raw.toString("base64")}`,
    });
    return {
      id: key(`${kind}-photo`, slug),
      userId,
      parentId: data.parentId,
      source: data.source,
    };
  }
  const [equipmentPhotos, exercisePhotos] = await Promise.all([
    Promise.all(
      Object.entries(communityGym.equipment).map(([slug, value]) =>
        photo("machine-type", slug, value.image),
      ),
    ),
    Promise.all(
      Object.keys(communityGym.exercises)
        .filter((slug) => exerciseImages.has(`${slug}.webp`))
        .map((slug) => photo("exercise", slug, `${slug}.webp`)),
    ),
  ]);
  return { gym, types, machines, exercises, equipmentPhotos, exercisePhotos };
}
