import {
  boolean,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const instant = (name: string) => timestamp(name, { withTimezone: true });
export const user = pgTable("users", {
  id: text().primaryKey(),
  email: text().notNull().unique(),
  name: text().notNull(),
  image: text(),
  emailVerified: boolean("email_verified").notNull().default(false),
  approved: boolean().notNull().default(false),
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
});
export const session = pgTable("sessions", {
  id: text().primaryKey(),
  token: text().notNull().unique(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  expiresAt: instant("expires_at").notNull(),
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
});
export const account = pgTable("accounts", {
  id: text().primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: instant("access_token_expires_at"),
  refreshTokenExpiresAt: instant("refresh_token_expires_at"),
  scope: text(),
  password: text(),
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
});
export const verification = pgTable(
  "verifications",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: instant("expires_at").notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
    updatedAt: instant("updated_at").notNull().defaultNow(),
  },
  (t) => [index().on(t.identifier)],
);
export const rateLimit = pgTable("auth_rate_limits", {
  id: text().primaryKey(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  lastRequest: doublePrecision("last_request").notNull(),
});
const owner = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });
const id = () => uuid().defaultRandom().primaryKey();

export const apiTokens = pgTable("api_tokens", {
  userId: owner().primaryKey(),
  digest: text().notNull().unique(),
});
export const gyms = pgTable(
  "gyms",
  {
    id: id(),
    userId: owner(),
    name: text().notNull(),
  },
  (t) => [unique().on(t.userId, t.id)],
);
export const machineTypes = pgTable(
  "machine_types",
  {
    id: id(),
    userId: owner(),
    name: text().notNull(),
    settings: jsonb().notNull(),
  },
  (t) => [unique().on(t.userId, t.id)],
);
export const machines = pgTable(
  "machines",
  {
    id: id(),
    userId: owner(),
    name: text().notNull(),
    gymId: uuid("gym_id").notNull(),
    machineTypeId: uuid("machine_type_id").notNull(),
  },
  (t) => [
    foreignKey({
      name: "machines_gym_fk",
      columns: [t.userId, t.gymId],
      foreignColumns: [gyms.userId, gyms.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "machines_type_fk",
      columns: [t.userId, t.machineTypeId],
      foreignColumns: [machineTypes.userId, machineTypes.id],
    }),
  ],
);
export const exercises = pgTable(
  "exercises",
  {
    id: id(),
    userId: owner(),
    name: text().notNull(),
    machineTypeId: uuid("machine_type_id").notNull(),
    inRotation: boolean("in_rotation").notNull().default(true),
  },
  (t) => [
    unique().on(t.userId, t.id),
    foreignKey({
      name: "exercises_type_fk",
      columns: [t.userId, t.machineTypeId],
      foreignColumns: [machineTypes.userId, machineTypes.id],
    }),
  ],
);
export const muscleGroups = pgTable("muscle_groups", {
  id: text().primaryKey(),
  name: text().notNull(),
  image: text().notNull(),
});
export const exerciseMuscles = pgTable(
  "exercises_to_muscle_groups",
  {
    userId: owner(),
    exerciseId: uuid("exercise_id").notNull(),
    muscleId: text("muscle_id")
      .notNull()
      .references(() => muscleGroups.id),
  },
  (t) => [
    primaryKey({ columns: [t.exerciseId, t.muscleId] }),
    foreignKey({
      name: "exercise_muscles_exercise_fk",
      columns: [t.userId, t.exerciseId],
      foreignColumns: [exercises.userId, exercises.id],
    }).onDelete("cascade"),
  ],
);
export const priorities = pgTable(
  "muscle_group_priorities",
  {
    userId: owner(),
    muscleId: text("muscle_id")
      .notNull()
      .references(() => muscleGroups.id),
    priority: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.muscleId] })],
);
const photo = () => ({
  id: id(),
  userId: owner(),
  parentId: uuid("parent_id").notNull(),
  source: text().notNull(),
});
export const machineTypePhotos = pgTable(
  "machine_type_photos",
  photo(),
  (t) => [
    index().on(t.userId, t.parentId),
    foreignKey({
      name: "machine_type_photos_type_fk",
      columns: [t.userId, t.parentId],
      foreignColumns: [machineTypes.userId, machineTypes.id],
    }).onDelete("cascade"),
  ],
);
export const exercisePhotos = pgTable("exercise_photos", photo(), (t) => [
  index().on(t.userId, t.parentId),
  foreignKey({
    name: "exercise_photos_exercise_fk",
    columns: [t.userId, t.parentId],
    foreignColumns: [exercises.userId, exercises.id],
  }).onDelete("cascade"),
]);
export const workoutSessions = pgTable(
  "workout_sessions",
  {
    id: id(),
    userId: owner(),
    day: date().notNull(),
  },
  (t) => [unique().on(t.userId, t.id), unique().on(t.userId, t.day)],
);
export const workoutSets = pgTable(
  "workout_session_sets",
  {
    id: uuid().notNull(),
    userId: owner(),
    sessionId: uuid("session_id").notNull(),
    exerciseId: uuid("exercise_id").notNull(),
    performance: jsonb().notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id] }),
    index().on(t.userId, t.createdAt),
    foreignKey({
      name: "workout_sets_session_fk",
      columns: [t.userId, t.sessionId],
      foreignColumns: [workoutSessions.userId, workoutSessions.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "workout_sets_exercise_fk",
      columns: [t.userId, t.exerciseId],
      foreignColumns: [exercises.userId, exercises.id],
    }),
  ],
);
