import { and, desc, eq, gte, lt } from "drizzle-orm";
import { z } from "zod";
import { ApiError } from "../api/error";
import { db } from "../db/db";
import {
  exercises,
  gyms,
  machines,
  machineTypes,
  workoutSessions,
  workoutSets,
} from "../db/schema";
import { getSetup } from "../gym/queries";
import { id, settings, weights } from "../gym/schemas";
import { buildQueue, progressWindow } from "./queue";
import { type StartInput, set, visit, type WorkoutSetInput } from "./schemas";

const dbSet = set.extend({
  createdAt: z.date().transform((date) => date.toISOString()),
});
export async function getHistory(
  userId: string,
  limit: number | "all" = 100,
  offset = 0,
) {
  const query = db
    .select()
    .from(workoutSets)
    .where(eq(workoutSets.userId, userId))
    .orderBy(desc(workoutSets.createdAt), desc(workoutSets.id));
  return z
    .array(dbSet)
    .parse(await (limit === "all" ? query : query.limit(limit).offset(offset)));
}

export async function getQueue(
  userId: string,
  setupPromise = getSetup(userId),
  sessionId?: string,
) {
  const now = Date.now();
  const cutoff = new Date(now - progressWindow);
  const [setup, recent, older] = await Promise.all([
    setupPromise,
    db
      .select()
      .from(workoutSets)
      .where(
        and(eq(workoutSets.userId, userId), gte(workoutSets.createdAt, cutoff)),
      ),
    db
      .selectDistinctOn([workoutSets.exerciseId])
      .from(workoutSets)
      .where(
        and(eq(workoutSets.userId, userId), lt(workoutSets.createdAt, cutoff)),
      )
      .orderBy(
        workoutSets.exerciseId,
        desc(workoutSets.createdAt),
        desc(workoutSets.id),
      ),
  ]);
  return buildQueue(
    setup,
    z.array(dbSet).parse([...recent, ...older]),
    now,
    sessionId,
  );
}

export async function recordSet(
  userId: string,
  {
    id: setId,
    exerciseId,
    performance,
    day,
    sessionId: requested,
    machineId,
  }: WorkoutSetInput,
) {
  return db.transaction(async (tx) => {
    const [equipment] = await tx
      .select({ settings: machineTypes.settings, typeId: machineTypes.id })
      .from(exercises)
      .innerJoin(
        machineTypes,
        and(
          eq(machineTypes.id, exercises.machineTypeId),
          eq(machineTypes.userId, exercises.userId),
        ),
      )
      .where(and(eq(exercises.userId, userId), eq(exercises.id, exerciseId)));
    if (!equipment) throw new ApiError(404, "Exercise not found");
    const config = settings.parse(equipment.settings);
    if (
      performance.kind === "strength"
        ? !weights(config).includes(performance.weight)
        : config.kind !== performance.kind
    ) {
      throw new ApiError(400, "Set does not match the exercise equipment");
    }
    let sessionId: string;
    if (requested) {
      sessionId = requested;
      const [current] = await tx
        .select()
        .from(workoutSessions)
        .where(
          and(
            eq(workoutSessions.userId, userId),
            eq(workoutSessions.id, requested),
          ),
        )
        .for("update");
      if (!current?.gymId) throw new ApiError(404, "Workout not found");
      const [prior] = await tx
        .select()
        .from(workoutSets)
        .where(and(eq(workoutSets.userId, userId), eq(workoutSets.id, setId)));
      if (current.finished && !prior)
        throw new ApiError(409, "Workout finished");
      const [placed] = await tx
        .select()
        .from(machines)
        .where(
          and(
            eq(machines.userId, userId),
            eq(machines.gymId, current.gymId),
            eq(machines.machineTypeId, equipment.typeId),
            machineId ? eq(machines.id, machineId) : undefined,
          ),
        )
        .orderBy(machines.id);
      if (!placed) throw new ApiError(400, "Choose equipment at this gym");
      machineId = placed.id;
    } else {
      if (machineId) throw new ApiError(400, "Choose a workout first");
      const [session] = await tx
        .insert(workoutSessions)
        .values({ userId, day })
        .onConflictDoUpdate({
          target: [
            workoutSessions.userId,
            workoutSessions.day,
            workoutSessions.legacy,
          ],
          set: { day },
        })
        .returning({ id: workoutSessions.id });
      sessionId = z.object({ id }).parse(session).id;
    }
    const [created] = await tx
      .insert(workoutSets)
      .values({
        id: setId,
        userId,
        exerciseId,
        sessionId,
        machineId,
        performance,
      })
      .onConflictDoNothing()
      .returning();
    if (created) return dbSet.parse(created);
    const [existing] = await tx
      .select()
      .from(workoutSets)
      .where(and(eq(workoutSets.id, setId), eq(workoutSets.userId, userId)));
    const saved = dbSet.parse(existing);
    if (
      saved.exerciseId !== exerciseId ||
      saved.sessionId !== sessionId ||
      saved.machineId !== (machineId ?? null) ||
      JSON.stringify(saved.performance) !== JSON.stringify(performance)
    ) {
      throw new ApiError(409, "Set ID already used for different data");
    }
    return saved;
  });
}

export async function visits(userId: string) {
  return visit
    .array()
    .parse(
      await db
        .select()
        .from(workoutSessions)
        .where(eq(workoutSessions.userId, userId))
        .orderBy(desc(workoutSessions.day), desc(workoutSessions.id)),
    );
}
export async function startVisit(userId: string, input: StartInput) {
  const [gym] = await db
    .select()
    .from(gyms)
    .where(and(eq(gyms.userId, userId), eq(gyms.id, input.gymId)));
  if (!gym) throw new ApiError(404, "Gym not found");
  const [row] = await db
    .insert(workoutSessions)
    .values({ ...input, userId, legacy: null })
    .returning();
  return visit.parse(row);
}
export async function finishVisit(userId: string, sessionId: string) {
  const [row] = await db
    .update(workoutSessions)
    .set({ finished: true })
    .where(
      and(
        eq(workoutSessions.userId, userId),
        eq(workoutSessions.id, sessionId),
      ),
    )
    .returning();
  if (!row) throw new ApiError(404, "Workout not found");
  return visit.parse(row);
}
export async function rotation(userId: string, sessionId: string) {
  const session = (await visits(userId)).find((s) => s.id === sessionId);
  if (!session) throw new ApiError(404, "Workout not found");
  const setup = await getSetup(userId);
  const available = new Set(
    setup.machines
      .filter((m) => m.gymId === session.gymId)
      .map((m) => m.machineTypeId),
  );
  return (await getQueue(userId, Promise.resolve(setup), sessionId)).filter(
    (q) => available.has(q.machineType.id),
  );
}
