import { and, desc, eq, gte, lt } from "drizzle-orm";
import { z } from "zod";
import { ApiError } from "../api/error";
import { db } from "../db/db";
import {
  exercises,
  machineTypes,
  workoutSessions,
  workoutSets,
} from "../db/schema";
import { getSetup } from "../gym/queries";
import { id, settings, weights } from "../gym/schemas";
import { buildQueue, progressWindow } from "./queue";
import { set, type WorkoutSetInput } from "./schemas";

const dbSet = set.extend({
  createdAt: z.date().transform((date) => date.toISOString()),
});
export async function getHistory(userId: string) {
  return z
    .array(dbSet)
    .parse(
      await db
        .select()
        .from(workoutSets)
        .where(eq(workoutSets.userId, userId))
        .orderBy(desc(workoutSets.createdAt), desc(workoutSets.id))
        .limit(100),
    );
}

export async function getQueue(
  userId: string,
  setupPromise = getSetup(userId),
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
  return buildQueue(setup, z.array(dbSet).parse([...recent, ...older]), now);
}

export async function recordSet(
  userId: string,
  { id: setId, exerciseId, performance, day }: WorkoutSetInput,
) {
  return db.transaction(async (tx) => {
    const [equipment] = await tx
      .select({ settings: machineTypes.settings })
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
    const [session] = await tx
      .insert(workoutSessions)
      .values({ userId, day })
      .onConflictDoUpdate({
        target: [workoutSessions.userId, workoutSessions.day],
        set: { day },
      })
      .returning({ id: workoutSessions.id });
    const sessionId = z.object({ id }).parse(session).id;
    const [created] = await tx
      .insert(workoutSets)
      .values({ id: setId, userId, exerciseId, sessionId, performance })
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
      JSON.stringify(saved.performance) !== JSON.stringify(performance)
    ) {
      throw new ApiError(409, "Set ID already used for different data");
    }
    return saved;
  });
}
