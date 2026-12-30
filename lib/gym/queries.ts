import { and, asc, count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ApiError } from "../api/error";
import { db } from "../db/db";
import {
  exerciseMuscles,
  exercisePhotos,
  exercises,
  gyms,
  machines,
  machineTypePhotos,
  machineTypes,
  muscleGroups,
  priorities,
} from "../db/schema";
import {
  type ExerciseInput,
  type ExerciseRotation,
  exercise,
  exerciseRow,
  type GymInput,
  gym,
  id,
  type MachineInput,
  type MachineTypeInput,
  type MuscleGroup,
  type MusclePriority,
  machine,
  machineType,
  muscle,
  muscleId,
  type PhotoInput,
  type PhotoRef,
  photo,
  photoLimit,
  priority,
  setup,
} from "./schemas";

export async function listMuscles() {
  return z
    .array(muscle)
    .parse(
      await db.select().from(muscleGroups).orderBy(asc(muscleGroups.name)),
    );
}

export async function seedMuscles(values: MuscleGroup[]) {
  if (values.length === 0) return;
  await db
    .insert(muscleGroups)
    .values(values)
    .onConflictDoUpdate({
      target: muscleGroups.id,
      set: { name: sql`excluded.name`, image: sql`excluded.image` },
    });
}

export async function listExercises(userId: string) {
  const [rows, links] = await Promise.all([
    db
      .select()
      .from(exercises)
      .where(eq(exercises.userId, userId))
      .orderBy(asc(exercises.name)),
    db.select().from(exerciseMuscles).where(eq(exerciseMuscles.userId, userId)),
  ]);
  const groups = new Map<string, string[]>();
  for (const link of z
    .array(z.object({ exerciseId: id, muscleId }))
    .parse(links)) {
    const ids = groups.get(link.exerciseId) ?? [];
    ids.push(link.muscleId);
    groups.set(link.exerciseId, ids);
  }
  return z
    .array(exercise)
    .parse(
      rows.map((row) => ({ ...row, muscleIds: groups.get(row.id) ?? [] })),
    );
}

export async function listMachineTypes(userId: string) {
  return z
    .array(machineType)
    .parse(
      await db
        .select()
        .from(machineTypes)
        .where(eq(machineTypes.userId, userId))
        .orderBy(asc(machineTypes.name)),
    );
}

export async function listPriorities(userId: string) {
  return z
    .array(priority)
    .parse(
      await db.select().from(priorities).where(eq(priorities.userId, userId)),
    );
}

export async function getSetup(userId: string) {
  const [gymRows, types, machineRows, exerciseRows, muscles, priorityRows] =
    await Promise.all([
      db
        .select()
        .from(gyms)
        .where(eq(gyms.userId, userId))
        .orderBy(asc(gyms.name)),
      listMachineTypes(userId),
      db
        .select()
        .from(machines)
        .where(eq(machines.userId, userId))
        .orderBy(asc(machines.name)),
      listExercises(userId),
      listMuscles(),
      listPriorities(userId),
    ]);
  return setup.parse({
    gyms: gymRows,
    machineTypes: types,
    machines: machineRows,
    exercises: exerciseRows,
    muscles,
    priorities: priorityRows,
  });
}

export async function createGym(userId: string, input: GymInput) {
  const [row] = await db
    .insert(gyms)
    .values({ ...input, userId })
    .returning();
  return gym.parse(row);
}

export async function createMachineType(
  userId: string,
  input: MachineTypeInput,
) {
  const [row] = await db
    .insert(machineTypes)
    .values({ ...input, userId })
    .returning();
  return machineType.parse(row);
}

export async function createMachine(userId: string, input: MachineInput) {
  const [row] = await db
    .insert(machines)
    .values({ ...input, userId })
    .returning();
  return machine.parse(row);
}

export async function createExercise(userId: string, input: ExerciseInput) {
  const { muscleIds, ...values } = input;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(exercises)
      .values({ ...values, userId })
      .returning();
    const saved = exerciseRow.parse(row);
    if (muscleIds.length) {
      await tx.insert(exerciseMuscles).values(
        muscleIds.map((muscleId) => ({
          userId,
          exerciseId: saved.id,
          muscleId,
        })),
      );
    }
    return exercise.parse({ ...saved, muscleIds });
  });
}

export async function setRotation(
  userId: string,
  { exerciseId, inRotation }: ExerciseRotation,
) {
  const [row] = await db
    .update(exercises)
    .set({ inRotation })
    .where(and(eq(exercises.userId, userId), eq(exercises.id, exerciseId)))
    .returning();
  if (!row) throw new ApiError(404, "Exercise not found");
  return exerciseRow.parse(row);
}

export async function savePriority(userId: string, input: MusclePriority) {
  const [row] = await db
    .insert(priorities)
    .values({ ...input, userId })
    .onConflictDoUpdate({
      target: [priorities.userId, priorities.muscleId],
      set: { priority: input.priority },
    })
    .returning();
  return priority.parse(row);
}

export async function addPhoto(
  userId: string,
  { kind, parentId, source }: PhotoInput,
) {
  const table = kind === "machine-type" ? machineTypePhotos : exercisePhotos;
  const parent = kind === "machine-type" ? machineTypes : exercises;
  return db.transaction(async (tx) => {
    const [owned] = await tx
      .select({ id: parent.id })
      .from(parent)
      .where(and(eq(parent.userId, userId), eq(parent.id, parentId)))
      .for("no key update");
    if (!owned) throw new ApiError(404, "Photo target not found");
    const [total] = await tx
      .select({ count: count() })
      .from(table)
      .where(and(eq(table.userId, userId), eq(table.parentId, parentId)));
    if (
      z.object({ count: z.number().int().nonnegative() }).parse(total).count >=
      photoLimit
    ) {
      throw new ApiError(409, `Photo limit reached (${photoLimit})`);
    }
    const [row] = await tx
      .insert(table)
      .values({ userId, parentId, source })
      .returning({ id: table.id });
    return z.object({ id }).parse(row);
  });
}

export async function listPhotos(userId: string, { kind, parentId }: PhotoRef) {
  const table = kind === "machine-type" ? machineTypePhotos : exercisePhotos;
  return z.array(photo).parse(
    await db
      .select()
      .from(table)
      .where(and(eq(table.userId, userId), eq(table.parentId, parentId)))
      .orderBy(asc(table.id))
      .limit(photoLimit),
  );
}

export { importGymTemplate, inspectGymTemplate } from "./templates/queries";
