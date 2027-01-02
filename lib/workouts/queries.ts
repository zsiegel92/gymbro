import { isDeepStrictEqual } from "node:util";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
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
  type LoggedExercise,
  type PlannedEntry,
  repeatedExercises,
} from "./repeat";
import {
  type AppendPlanInput,
  type DuplicateInput,
  type PlannedExercise,
  plannedExercise,
  plannedVisit,
  type SetKey,
  type SetUpdate,
  type StartInput,
  set,
  setKey,
  type Visit,
  type VisitUpdate,
  visit,
  visitSummary,
  type WorkoutPlan,
  type WorkoutSetInput,
  workoutListExercise,
  workoutListRow,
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
const setScope = (userId: string, key: SetKey) =>
  and(
    eq(workoutSets.userId, userId),
    eq(workoutSets.sessionId, key.sessionId),
    eq(workoutSets.id, key.id),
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

export async function findVisit(userId: string, sessionId: string) {
  const [row] = await db
    .select()
    .from(workoutSessions)
    .where(sessionScope(userId, sessionId))
    .limit(1);
  return row ? visit.parse(row) : undefined;
}

export async function visits(userId: string) {
  const rows = await db
    .select({
      session: workoutSessions,
      queuedExercises: count(workoutExercises.exerciseId),
    })
    .from(workoutSessions)
    .leftJoin(
      workoutExercises,
      and(
        eq(workoutExercises.userId, workoutSessions.userId),
        eq(workoutExercises.sessionId, workoutSessions.id),
      ),
    )
    .where(eq(workoutSessions.userId, userId))
    .groupBy(workoutSessions.userId, workoutSessions.id)
    .orderBy(desc(workoutSessions.day), desc(workoutSessions.id));
  return visitSummary.array().parse(
    rows.map(({ session, queuedExercises }) => ({
      ...session,
      queuedExercises,
    })),
  );
}

const planEntry = plannedExercise.extend({
  sessionId: visit.shape.id,
  position: z.int().nonnegative(),
});

/** Exercises and logged set counts for every workout of the user, in one query. */
export async function getWorkoutListExercises(userId: string) {
  const logged = db
    .selectDistinctOn([workoutSets.sessionId, workoutSets.exerciseId], {
      sessionId: workoutSets.sessionId,
      exerciseId: workoutSets.exerciseId,
      setId: workoutSets.id,
      createdAt: workoutSets.createdAt,
      loggedSets:
        sql`count(*) over (partition by ${workoutSets.sessionId}, ${workoutSets.exerciseId})`
          .mapWith(Number)
          .as("logged_sets"),
    })
    .from(workoutSets)
    .where(eq(workoutSets.userId, userId))
    .orderBy(
      workoutSets.sessionId,
      workoutSets.exerciseId,
      asc(workoutSets.createdAt),
      asc(workoutSets.id),
    )
    .as("logged");
  const planned = db
    .select({
      sessionId: workoutExercises.sessionId,
      exerciseId: workoutExercises.exerciseId,
      position: workoutExercises.position,
      targetSets: workoutExercises.targetSets,
      targetWeight: workoutExercises.targetWeight,
      notes: workoutExercises.notes,
    })
    .from(workoutExercises)
    .where(eq(workoutExercises.userId, userId))
    .as("planned");
  const sessionId = sql`coalesce(${planned.sessionId}, ${logged.sessionId})`;
  const exerciseId = sql`coalesce(${planned.exerciseId}, ${logged.exerciseId})`;
  const rows = await db
    .select({
      sessionId,
      exerciseId,
      name: exercises.name,
      defaultSets: exercises.setsPerSession,
      position: planned.position,
      targetSets: planned.targetSets,
      targetWeight: planned.targetWeight,
      notes: planned.notes,
      setId: logged.setId,
      createdAt: logged.createdAt,
      loggedSets: logged.loggedSets,
    })
    .from(planned)
    .fullJoin(
      logged,
      and(
        eq(planned.sessionId, logged.sessionId),
        eq(planned.exerciseId, logged.exerciseId),
      ),
    )
    .innerJoin(
      exercises,
      and(eq(exercises.userId, userId), eq(exercises.id, exerciseId)),
    );
  const parsed = z.array(workoutListRow).parse(rows);
  const plans: PlannedEntry[] = [];
  const sets: LoggedExercise[] = [];
  const details = new Map<string, (typeof parsed)[number]>();
  for (const row of parsed) {
    if (row.position != null) {
      plans.push({
        sessionId: row.sessionId,
        exerciseId: row.exerciseId,
        position: row.position,
        targetSets: row.targetSets,
        targetWeight: row.targetWeight,
        notes: row.notes,
      });
    }
    if (row.setId && row.createdAt) {
      sets.push({
        id: row.setId,
        sessionId: row.sessionId,
        exerciseId: row.exerciseId,
        createdAt: row.createdAt,
      });
    }
    details.set(`${row.sessionId}:${row.exerciseId}`, row);
  }
  return repeatedExercises(plans, sets).map((entry) => {
    const row = details.get(`${entry.sessionId}:${entry.exerciseId}`);
    return workoutListExercise.parse({
      ...entry,
      name: row?.name,
      loggedSets: row?.loggedSets ?? 0,
      defaultSets: row?.defaultSets,
    });
  });
}

/**
 * Start a new workout at the same gym as a prior workout, with that
 * workout's exercises queued in its plan. Exercises whose equipment is no
 * longer at the gym are left out.
 */
export async function duplicateVisit(
  userId: string,
  { sessionId, day }: DuplicateInput,
) {
  const source = await findVisit(userId, sessionId);
  if (!source) throw new ApiError(404, "Workout not found");
  const [plan, sets, available] = await Promise.all([
    db
      .select()
      .from(workoutExercises)
      .where(planScope(userId, sessionId))
      .orderBy(asc(workoutExercises.position)),
    db
      .select()
      .from(workoutSets)
      .where(
        and(
          eq(workoutSets.userId, userId),
          eq(workoutSets.sessionId, sessionId),
        ),
      ),
    db
      .selectDistinct({ id: exercises.id })
      .from(exercises)
      .innerJoin(
        machines,
        and(
          eq(machines.userId, exercises.userId),
          eq(machines.machineTypeId, exercises.machineTypeId),
          eq(machines.gymId, source.gymId),
        ),
      )
      .where(eq(exercises.userId, userId)),
  ]);
  const usable = new Set(available.map((row) => row.id));
  const repeated = repeatedExercises(
    planEntry.array().parse(plan),
    z.array(dbSet).parse(sets),
  )
    .filter((entry) => usable.has(entry.exerciseId))
    .map(({ sessionId: _source, ...entry }) => entry);
  return startVisit(userId, { day, gymId: source.gymId, exercises: repeated });
}

export async function editSet(userId: string, input: SetUpdate) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(workoutSets)
      .where(setScope(userId, input))
      .for("update");
    if (!row) throw new ApiError(404, "Set not found");
    if (dbSet.parse(row).performance.kind !== input.performance.kind) {
      throw new ApiError(400, "Keep the original set measurement type");
    }
    const [saved] = await tx
      .update(workoutSets)
      .set({ performance: input.performance })
      .where(setScope(userId, input))
      .returning();
    return dbSet.parse(saved);
  });
}

export async function deleteSet(userId: string, key: SetKey) {
  const [row] = await db
    .delete(workoutSets)
    .where(setScope(userId, key))
    .returning({ id: workoutSets.id, sessionId: workoutSets.sessionId });
  if (!row) throw new ApiError(404, "Set not found");
  return setKey.parse(row);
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
  existing = new Set<string>(),
) {
  if (!plan.length) return [];
  const additions = plan
    .map((item) => item.exerciseId)
    .filter((id) => !existing.has(id));
  if (additions.length)
    await checkPlanEquipment(tx, userId, session.gymId, additions);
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

async function checkPlanEquipment(
  tx: Transaction,
  userId: string,
  gymId: string,
  exerciseIds: string[],
) {
  const available = await tx
    .selectDistinct({ id: exercises.id })
    .from(exercises)
    .innerJoin(
      machines,
      and(
        eq(machines.userId, exercises.userId),
        eq(machines.machineTypeId, exercises.machineTypeId),
        eq(machines.gymId, gymId),
      ),
    )
    .where(
      and(eq(exercises.userId, userId), inArray(exercises.id, exerciseIds)),
    );
  if (available.length !== exerciseIds.length) {
    throw new ApiError(
      400,
      "Each exercise must use equipment available at this gym",
    );
  }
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
    const previous = await tx
      .delete(workoutExercises)
      .where(planScope(userId, sessionId))
      .returning({ id: workoutExercises.exerciseId });
    const rows = await insertPlan(
      tx,
      userId,
      session,
      plan,
      0,
      new Set(previous.map((item) => item.id)),
    );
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

export async function editVisit(
  userId: string,
  { sessionId, ...changes }: VisitUpdate,
) {
  const [row] = await db
    .update(workoutSessions)
    .set(changes)
    .where(sessionScope(userId, sessionId))
    .returning();
  if (!row) throw new ApiError(404, "Workout not found");
  return visit.parse(row);
}

export function finishVisit(userId: string, sessionId: string) {
  return editVisit(userId, { sessionId, finished: true });
}

export async function deleteVisit(userId: string, sessionId: string) {
  const [row] = await db
    .delete(workoutSessions)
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
