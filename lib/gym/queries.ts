import { and, asc, count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ApiError, foreignKeyConflict } from "../api/error";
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
import { normalizePhoto } from "./images";
import {
  type ExerciseInput,
  type ExerciseRotation,
  exercise,
  exerciseRow,
  type Gym,
  type GymInput,
  gym,
  id,
  type MachineInput,
  type MachineLabel,
  type MachineTypeInput,
  type MuscleGroup,
  type MusclePriority,
  machine,
  machineType,
  muscle,
  muscleId,
  type PhotoInput,
  type PhotoRef,
  type PhotoUpdate,
  photo,
  photoLimit,
  priority,
  recordId,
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
        .orderBy(asc(machineTypes.name), asc(machineTypes.id)),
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
  const [
    gymRows,
    types,
    machineRows,
    exerciseRows,
    muscles,
    priorityRows,
    typeImages,
    movementImages,
  ] = await Promise.all([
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
    ...[machineTypePhotos, exercisePhotos].map((t) =>
      db
        .select({ id: t.id, parentId: t.parentId })
        .from(t)
        .where(eq(t.userId, userId))
        .orderBy(asc(t.id)),
    ),
  ]);
  return setup.parse({
    photos: [
      ...(typeImages ?? []).map((p) => ({ ...p, kind: "machine-type" })),
      ...(movementImages ?? []).map((p) => ({ ...p, kind: "exercise" })),
    ],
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

export async function editGym(userId: string, { id: gymId, name }: Gym) {
  const [row] = await db
    .update(gyms)
    .set({ name })
    .where(and(eq(gyms.userId, userId), eq(gyms.id, gymId)))
    .returning();
  if (!row) throw new ApiError(404, "Gym not found");
  return gym.parse(row);
}

export async function deleteGym(userId: string, gymId: string) {
  try {
    const [row] = await db
      .delete(gyms)
      .where(and(eq(gyms.userId, userId), eq(gyms.id, gymId)))
      .returning({ id: gyms.id });
    if (!row) throw new ApiError(404, "Gym not found");
    return recordId.parse(row);
  } catch (error) {
    foreignKeyConflict(
      error,
      "This gym still has workouts. Delete those workouts before deleting the gym.",
    );
  }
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

export async function resetPriority(userId: string, key: string) {
  await db
    .delete(priorities)
    .where(and(eq(priorities.userId, userId), eq(priorities.muscleId, key)));
  return priority.parse({ muscleId: key, priority: 0 });
}

export async function addPhoto(
  userId: string,
  { kind, parentId, source }: PhotoInput,
) {
  const table = kind === "machine-type" ? machineTypePhotos : exercisePhotos;
  source = await normalizePhoto(source);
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

export async function editExercise(
  userId: string,
  { id: exerciseId, muscleIds, ...values }: import("./schemas").Exercise,
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(exercises)
      .set(values)
      .where(and(eq(exercises.userId, userId), eq(exercises.id, exerciseId)))
      .returning();
    if (!row) throw new ApiError(404, "Exercise not found");
    await tx
      .delete(exerciseMuscles)
      .where(
        and(
          eq(exerciseMuscles.userId, userId),
          eq(exerciseMuscles.exerciseId, exerciseId),
        ),
      );
    if (muscleIds.length)
      await tx
        .insert(exerciseMuscles)
        .values(
          muscleIds.map((muscleId) => ({ userId, exerciseId, muscleId })),
        );
    return exercise.parse({ ...row, muscleIds });
  });
}
export async function editType(
  userId: string,
  { id: typeId, ...values }: import("./schemas").MachineType,
) {
  const [row] = await db
    .update(machineTypes)
    .set(values)
    .where(and(eq(machineTypes.userId, userId), eq(machineTypes.id, typeId)))
    .returning();
  if (!row) throw new ApiError(404, "Equipment not found");
  return machineType.parse(row);
}

export async function deleteExercise(userId: string, exerciseId: string) {
  try {
    const [row] = await db
      .delete(exercises)
      .where(and(eq(exercises.userId, userId), eq(exercises.id, exerciseId)))
      .returning({ id: exercises.id });
    if (!row) throw new ApiError(404, "Exercise not found");
    return recordId.parse(row);
  } catch (error) {
    foreignKeyConflict(
      error,
      "This exercise is still in a workout plan or logged set. You can pause it to keep its history.",
    );
  }
}

export async function editMachine(
  userId: string,
  { id: machineId, name }: MachineLabel,
) {
  const [row] = await db
    .update(machines)
    .set({ name })
    .where(and(eq(machines.userId, userId), eq(machines.id, machineId)))
    .returning();
  if (!row) throw new ApiError(404, "Machine not found");
  return machine.parse(row);
}
export async function removeMachine(userId: string, machineId: string) {
  const [row] = await db
    .delete(machines)
    .where(and(eq(machines.userId, userId), eq(machines.id, machineId)))
    .returning();
  if (!row) throw new ApiError(404, "Machine not found");
  return machine.parse(row);
}
export async function removePhoto(
  userId: string,
  { kind, parentId, id: photoId }: PhotoRef & { id: string },
) {
  const table = kind === "exercise" ? exercisePhotos : machineTypePhotos;
  const [row] = await db
    .delete(table)
    .where(
      and(
        eq(table.userId, userId),
        eq(table.parentId, parentId),
        eq(table.id, photoId),
      ),
    )
    .returning({ id: table.id });
  if (!row) throw new ApiError(404, "Photo not found");
  return recordId.parse(row);
}

export async function replacePhoto(
  userId: string,
  { kind, parentId, id: photoId, source }: PhotoUpdate,
) {
  const table = kind === "machine-type" ? machineTypePhotos : exercisePhotos;
  const [row] = await db
    .update(table)
    .set({ source: await normalizePhoto(source) })
    .where(
      and(
        eq(table.userId, userId),
        eq(table.parentId, parentId),
        eq(table.id, photoId),
      ),
    )
    .returning({ id: table.id });
  if (!row) throw new ApiError(404, "Photo not found");
  return recordId.parse(row);
}
export async function imageData(
  userId: string,
  key: import("./schemas").PhotoKey,
) {
  const t = key.kind === "exercise" ? exercisePhotos : machineTypePhotos;
  const [row] = await db
    .select()
    .from(t)
    .where(
      and(eq(t.userId, userId), eq(t.parentId, key.parentId), eq(t.id, key.id)),
    );
  if (!row) throw new ApiError(404, "Photo not found");
  const [header, data] = photo.parse(row).source.split(",");
  return {
    mimeType: z.string().parse(header?.slice(5, -7)),
    data: z.base64().parse(data),
  };
}

export async function deleteMachineType(userId: string, typeId: string) {
  try {
    const [row] = await db
      .delete(machineTypes)
      .where(and(eq(machineTypes.userId, userId), eq(machineTypes.id, typeId)))
      .returning({ id: machineTypes.id });
    if (!row) throw new ApiError(404, "Machine type not found");
    return recordId.parse(row);
  } catch (error) {
    foreignKeyConflict(
      error,
      "This type is still used by a machine or exercise",
    );
  }
}
