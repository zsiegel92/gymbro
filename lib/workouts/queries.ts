import { isDeepStrictEqual } from "node:util";
import { and, desc, eq, gte, inArray, lt, ne, or } from "drizzle-orm";
import { z } from "zod";
import { ApiError } from "../api/error";
import { db } from "../db/db";
import {
  exercises,
  gyms,
  machines,
  machineTypes,
  workoutExercises,
  workoutSessions,
  workoutSets,
} from "../db/schema";
import { getSetup } from "../gym/queries";
import { settings, weights } from "../gym/schemas";
import { buildQueue, progressWindow } from "./queue";
import {
  type AppendPlanInput,
  type PlannedExercise,
  plannedVisit,
  type StartInput,
  set,
  type Visit,
  visit,
  type WorkoutPlan,
  type WorkoutSetInput,
  workoutPlanLimit,
} from "./schemas";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const sessionScope = (userId: string, sessionId: string) =>
  and(eq(workoutSessions.userId, userId), eq(workoutSessions.id, sessionId));
const planScope = (userId: string, sessionId: string) =>
  and(
    eq(workoutExercises.userId, userId),
    eq(workoutExercises.sessionId, sessionId),
  );

async function lockSession(tx: Transaction, userId: string, sessionId: string) {
  const [row] = await tx
    .select()
    .from(workoutSessions)
    .where(sessionScope(userId, sessionId))
    .for("update");
  if (!row) throw new ApiError(404, "Workout not found");
  return visit.parse(row);
}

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
  plan?: PlannedExercise[],
) {
  const now = Date.now();
  const cutoff = new Date(now - progressWindow);
  const [setup, recent, older] = await Promise.all([
    setupPromise,
    db
      .select()
      .from(workoutSets)
      .where(
        and(
          eq(workoutSets.userId, userId),
          or(
            gte(workoutSets.createdAt, cutoff),
            sessionId ? eq(workoutSets.sessionId, sessionId) : undefined,
          ),
        ),
      ),
    db
      .selectDistinctOn([workoutSets.exerciseId])
      .from(workoutSets)
      .where(
        and(
          eq(workoutSets.userId, userId),
          lt(workoutSets.createdAt, cutoff),
          sessionId ? ne(workoutSets.sessionId, sessionId) : undefined,
        ),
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
    plan,
  );
}

export async function recordSet(
  userId: string,
  { id: setId, exerciseId, performance, sessionId, machineId }: WorkoutSetInput,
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

    const current = await lockSession(tx, userId, sessionId);
    const [prior] = await tx
      .select()
      .from(workoutSets)
      .where(and(eq(workoutSets.userId, userId), eq(workoutSets.id, setId)));
    if (current.finished && !prior) throw new ApiError(409, "Workout finished");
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
      !isDeepStrictEqual(saved.performance, performance)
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
  return db.transaction(async (tx) => {
    const [gym] = await tx
      .select()
      .from(gyms)
      .where(and(eq(gyms.userId, userId), eq(gyms.id, input.gymId)));
    if (!gym) throw new ApiError(404, "Gym not found");
    const [row] = await tx
      .insert(workoutSessions)
      .values({ userId, gymId: input.gymId, day: input.day })
      .returning();
    const session = visit.parse(row);
    const plan = await insertPlan(tx, userId, session, input.exercises ?? []);
    return plannedVisit.parse({ ...session, exercises: plan });
  });
}

async function insertPlan(
  tx: Transaction,
  userId: string,
  session: Visit,
  plan: PlannedExercise[],
  startPosition = 0,
) {
  if (!plan.length) return [];
  const available = await tx
    .selectDistinct({ id: exercises.id })
    .from(exercises)
    .innerJoin(
      machines,
      and(
        eq(machines.userId, exercises.userId),
        eq(machines.machineTypeId, exercises.machineTypeId),
        eq(machines.gymId, session.gymId),
      ),
    )
    .where(
      and(
        eq(exercises.userId, userId),
        inArray(
          exercises.id,
          plan.map((item) => item.exerciseId),
        ),
      ),
    );
  if (available.length !== plan.length) {
    throw new ApiError(
      400,
      "Each exercise must use equipment available at this gym",
    );
  }
  const rows = plan.map(
    ({ exerciseId, targetSets, targetWeight, notes }, index) => ({
      userId,
      sessionId: session.id,
      exerciseId,
      targetSets: targetSets ?? null,
      targetWeight: targetWeight ?? null,
      notes: notes ?? null,
      position: startPosition + index,
    }),
  );
  await tx.insert(workoutExercises).values(rows);
  return rows;
}

export async function getWorkoutPlan(userId: string, sessionId: string) {
  const rows = await db
    .select({ session: workoutSessions, entry: workoutExercises })
    .from(workoutSessions)
    .leftJoin(
      workoutExercises,
      and(
        eq(workoutExercises.userId, workoutSessions.userId),
        eq(workoutExercises.sessionId, workoutSessions.id),
      ),
    )
    .where(sessionScope(userId, sessionId))
    .orderBy(workoutExercises.position);
  const session = rows[0]?.session;
  if (!session) throw new ApiError(404, "Workout not found");
  return plannedVisit.parse({
    ...session,
    exercises: rows.flatMap(({ entry }) => entry ?? []),
  });
}

export async function saveWorkoutPlan(
  userId: string,
  sessionId: string,
  { exercises: plan }: WorkoutPlan,
) {
  return db.transaction(async (tx) => {
    const session = await lockSession(tx, userId, sessionId);
    if (session.finished) throw new ApiError(409, "Workout finished");
    await tx.delete(workoutExercises).where(planScope(userId, sessionId));
    const rows = await insertPlan(tx, userId, session, plan);
    return plannedVisit.parse({ ...session, exercises: rows });
  });
}

export async function appendWorkoutExercises(
  userId: string,
  { sessionId, exercises: additions }: AppendPlanInput,
) {
  return db.transaction(async (tx) => {
    const session = await lockSession(tx, userId, sessionId);
    if (session.finished) throw new ApiError(409, "Workout finished");
    const existing = await tx
      .select()
      .from(workoutExercises)
      .where(planScope(userId, sessionId))
      .orderBy(workoutExercises.position);
    const queued = new Set(existing.map((item) => item.exerciseId));
    const pending = additions.filter((item) => !queued.has(item.exerciseId));
    if (existing.length + pending.length > workoutPlanLimit) {
      throw new ApiError(
        400,
        `A workout can contain at most ${workoutPlanLimit} planned exercises`,
      );
    }
    const added = await insertPlan(
      tx,
      userId,
      session,
      pending,
      (existing.at(-1)?.position ?? -1) + 1,
    );
    return plannedVisit.parse({
      ...session,
      exercises: [...existing, ...added],
    });
  });
}

export async function finishVisit(userId: string, sessionId: string) {
  const [row] = await db
    .update(workoutSessions)
    .set({ finished: true })
    .where(sessionScope(userId, sessionId))
    .returning();
  if (!row) throw new ApiError(404, "Workout not found");
  return visit.parse(row);
}
export async function rotation(userId: string, sessionId: string) {
  const [session, setup] = await Promise.all([
    getWorkoutPlan(userId, sessionId),
    getSetup(userId),
  ]);
  const available = new Set(
    setup.machines
      .filter((m) => m.gymId === session.gymId)
      .map((m) => m.machineTypeId),
  );
  return (
    await getQueue(userId, Promise.resolve(setup), sessionId, session.exercises)
  ).filter((q) => available.has(q.machineType.id));
}
