import { and, eq, inArray, sql } from "drizzle-orm";
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { db } from "../../db/db";
import {
  exerciseMuscles,
  exercisePhotos,
  exercises,
  gyms,
  machines,
  machineTypePhotos,
  machineTypes,
} from "../../db/schema";
import { buildGymTemplate, type GymTemplateInput } from "../fixtures";
import { getSetup, listPhotos } from "../queries";

export async function importGymTemplate(
  userId: string,
  input: GymTemplateInput,
) {
  const data = await buildGymTemplate(userId, input);
  await db.transaction(async (tx) => {
    await tx
      .insert(gyms)
      .values(data.gym)
      .onConflictDoUpdate({
        target: gyms.id,
        set: { name: sql`excluded.name` },
      });
    await tx
      .insert(machineTypes)
      .values(data.types)
      .onConflictDoUpdate({
        target: machineTypes.id,
        set: { name: sql`excluded.name`, settings: sql`excluded.settings` },
      });
    await tx
      .insert(machines)
      .values(data.machines)
      .onConflictDoUpdate({
        target: machines.id,
        set: {
          name: sql`excluded.name`,
          gymId: sql`excluded.gym_id`,
          machineTypeId: sql`excluded.machine_type_id`,
        },
      });
    await tx
      .insert(exercises)
      .values(data.exercises.map(({ muscleIds, ...exercise }) => exercise))
      .onConflictDoUpdate({
        target: exercises.id,
        set: {
          name: sql`excluded.name`,
          machineTypeId: sql`excluded.machine_type_id`,
        },
      });
    await tx.delete(exerciseMuscles).where(
      and(
        eq(exerciseMuscles.userId, userId),
        inArray(
          exerciseMuscles.exerciseId,
          data.exercises.map((exercise) => exercise.id),
        ),
      ),
    );
    await tx.insert(exerciseMuscles).values(
      data.exercises.flatMap((exercise) =>
        exercise.muscleIds.map((muscleId) => ({
          userId,
          exerciseId: exercise.id,
          muscleId,
        })),
      ),
    );
    if (data.equipmentPhotos.length) {
      await tx
        .insert(machineTypePhotos)
        .values(data.equipmentPhotos)
        .onConflictDoUpdate({
          target: machineTypePhotos.id,
          set: { source: sql`excluded.source` },
        });
    }
    if (data.exercisePhotos.length) {
      await tx
        .insert(exercisePhotos)
        .values(data.exercisePhotos)
        .onConflictDoUpdate({
          target: exercisePhotos.id,
          set: { source: sql`excluded.source` },
        });
    }
  });
  return {
    gym: data.gym.name,
    machineTypes: data.types.length,
    machines: data.machines.length,
    exercises: data.exercises.length,
    equipmentPhotos: data.equipmentPhotos.length,
    exercisePhotos: data.exercisePhotos.length,
  };
}

export async function inspectGymTemplate(
  userId: string,
  input: GymTemplateInput,
) {
  const [expected, saved] = await Promise.all([
    buildGymTemplate(userId, input),
    getSetup(userId),
  ]);
  const gym = saved.gyms.find((item) => item.id === expected.gym.id);
  const types = new Map(saved.machineTypes.map((item) => [item.id, item]));
  const machines = new Map(saved.machines.map((item) => [item.id, item]));
  const exercises = new Map(saved.exercises.map((item) => [item.id, item]));
  const unsuffix = (value: string) =>
    input.nameSuffix && value.endsWith(` ${input.nameSuffix}`)
      ? value.slice(0, -input.nameSuffix.length - 1)
      : value;
  if (!gym || gym.name !== expected.gym.name)
    throw new Error(`Missing fixture gym: ${expected.gym.name}`);
  async function inspectPhoto(
    kind: "machine-type" | "exercise",
    photo: { id: string; parentId: string; source: string },
  ) {
    const photos = await listPhotos(userId, { kind, parentId: photo.parentId });
    if (
      !photos.some(
        (item) => item.id === photo.id && item.source === photo.source,
      )
    ) {
      throw new Error(`Missing or different ${kind} image: ${photo.parentId}`);
    }
    return photo.source;
  }
  return {
    gym: unsuffix(gym.name),
    types: expected.types.map((expected) => {
      const saved = types.get(expected.id);
      if (
        saved?.name !== expected.name ||
        !isDeepStrictEqual(saved.settings, expected.settings)
      )
        throw new Error(`Missing equipment: ${expected.name}`);
      const { name, settings } = saved;
      return { name: unsuffix(name), settings };
    }),
    machines: expected.machines.map((expected) => {
      const saved = machines.get(expected.id);
      if (
        saved?.name !== expected.name ||
        saved.gymId !== gym.id ||
        saved.machineTypeId !== expected.machineTypeId
      ) {
        throw new Error(`Missing or mismatched machine: ${expected.name}`);
      }
      return {
        name: unsuffix(saved.name),
        type: unsuffix(types.get(saved.machineTypeId)?.name ?? ""),
      };
    }),
    exercises: expected.exercises.map((expected) => {
      const saved = exercises.get(expected.id);
      if (
        saved?.name !== expected.name ||
        saved.machineTypeId !== expected.machineTypeId ||
        saved.inRotation !== true
      ) {
        throw new Error(`Missing or mismatched exercise: ${expected.name}`);
      }
      assert.deepEqual(
        [...saved.muscleIds].sort(),
        [...expected.muscleIds].sort(),
        `Muscle links differ for ${expected.name}`,
      );
      return {
        name: unsuffix(saved.name),
        type: unsuffix(types.get(saved.machineTypeId)?.name ?? ""),
        muscleIds: [...saved.muscleIds].sort(),
        inRotation: saved.inRotation,
      };
    }),
    equipmentPhotos: await Promise.all(
      expected.equipmentPhotos.map((photo) =>
        inspectPhoto("machine-type", photo),
      ),
    ),
    exercisePhotos: await Promise.all(
      expected.exercisePhotos.map((photo) => inspectPhoto("exercise", photo)),
    ),
  };
}
