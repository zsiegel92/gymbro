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
  uniqueIndex,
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
    minIntervalForRepeat: integer("min_interval_for_repeat")
      .notNull()
      .default(48),
    numberPerSet: integer("number_per_set").notNull().default(7),
    setsPerSession: integer("sets_per_session").notNull().default(3),
    targetSetsBeforeLevelUp: integer("target_sets_before_level_up"),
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
    gymId: uuid("gym_id").notNull(),
    finished: boolean().default(false).notNull(),
    // Retained for previous deployments during rollout.
    legacy: boolean(),
    day: date().notNull(),
  },
  (t) => [
    unique().on(t.userId, t.id),
    foreignKey({
      name: "session_gym_fk",
      columns: [t.userId, t.gymId],
      foreignColumns: [gyms.userId, gyms.id],
    }),
  ],
);
export const workoutExercises = pgTable(
  "workout_session_exercises",
  {
    userId: owner(),
    sessionId: uuid("session_id").notNull(),
    exerciseId: uuid("exercise_id").notNull(),
    position: integer().notNull(),
    targetSets: integer("target_sets"),
    targetWeight: doublePrecision("target_weight"),
    notes: text(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.sessionId, t.exerciseId] }),
    unique().on(t.userId, t.sessionId, t.position),
    foreignKey({
      name: "workout_exercises_session_fk",
      columns: [t.userId, t.sessionId],
      foreignColumns: [workoutSessions.userId, workoutSessions.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "workout_exercises_exercise_fk",
      columns: [t.userId, t.exerciseId],
      foreignColumns: [exercises.userId, exercises.id],
    }),
  ],
);
export const workoutSets = pgTable(
  "workout_session_sets",
  {
    id: uuid().notNull(),
    userId: owner(),
    machineId: uuid("machine_id"),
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

// Better Auth OAuth provider tables.
export const jwks = pgTable("jwks", {
  id: text("id").primaryKey(),
  publicKey: text("public_key").notNull(),
  privateKey: text("private_key").notNull(),
  createdAt: timestamp("created_at").notNull(),
  expiresAt: timestamp("expires_at"),
  alg: text("alg"),
  crv: text("crv"),
});

export const oauthClient = pgTable(
  "oauth_client",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id").notNull().unique(),
    clientSecret: text("client_secret"),
    clientDiscoveryId: text("client_discovery_id"),
    disabled: boolean("disabled").default(false),
    skipConsent: boolean("skip_consent"),
    enableEndSession: boolean("enable_end_session"),
    subjectType: text("subject_type"),
    scopes: text("scopes").array(),
    clientCredentialsScopes: text("client_credentials_scopes")
      .array()
      .default([]),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at"),
    name: text("name"),
    uri: text("uri"),
    icon: text("icon"),
    contacts: text("contacts").array(),
    tos: text("tos"),
    policy: text("policy"),
    softwareId: text("software_id"),
    softwareVersion: text("software_version"),
    softwareStatement: text("software_statement"),
    redirectUris: text("redirect_uris").array().notNull(),
    postLogoutRedirectUris: text("post_logout_redirect_uris").array(),
    backchannelLogoutUri: text("backchannel_logout_uri"),
    backchannelLogoutSessionRequired: boolean(
      "backchannel_logout_session_required",
    ),
    tokenEndpointAuthMethod: text("token_endpoint_auth_method"),
    applicationType: text("application_type"),
    jwks: text("jwks"),
    jwksUri: text("jwks_uri"),
    grantTypes: text("grant_types").array(),
    responseTypes: text("response_types").array(),
    requirePKCE: boolean("require_pkce"),
    dpopBoundAccessTokens: boolean("dpop_bound_access_tokens").default(false),
    referenceId: text("reference_id"),
    metadata: jsonb("metadata"),
  },
  (table) => [index("oauthClient_userId_idx").on(table.userId)],
);

export const oauthResource = pgTable("oauth_resource", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull().unique(),
  name: text("name").notNull(),
  accessTokenTtl: integer("access_token_ttl"),
  refreshTokenTtl: integer("refresh_token_ttl"),
  signingAlgorithm: text("signing_algorithm"),
  signingKeyId: text("signing_key_id"),
  allowedScopes: text("allowed_scopes").array(),
  customClaims: jsonb("custom_claims"),
  dpopBoundAccessTokensRequired: boolean(
    "dpop_bound_access_tokens_required",
  ).default(false),
  disabled: boolean("disabled").default(false),
  createdAt: timestamp("created_at"),
  updatedAt: timestamp("updated_at"),
  policyVersion: integer("policy_version").default(1),
  metadata: jsonb("metadata"),
});

export const oauthClientResource = pgTable(
  "oauth_client_resource",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    resourceId: text("resource_id")
      .notNull()
      .references(() => oauthResource.identifier, { onDelete: "cascade" }),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at"),
  },
  (table) => [
    uniqueIndex("oauthClientResource_clientId_resourceId_uidx").on(
      table.clientId,
      table.resourceId,
    ),
    index("oauthClientResource_clientId_idx").on(table.clientId),
    index("oauthClientResource_resourceId_idx").on(table.resourceId),
  ],
);

export const oauthRefreshToken = pgTable(
  "oauth_refresh_token",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: text("session_id").references(() => session.id, {
      onDelete: "set null",
    }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull(),
    revoked: timestamp("revoked"),
    rotatedAt: timestamp("rotated_at"),
    rotationReplayResponse: text("rotation_replay_response"),
    rotationReplayExpiresAt: timestamp("rotation_replay_expires_at"),
    authTime: timestamp("auth_time"),
    confirmation: jsonb("confirmation"),
    scopes: text("scopes").array().notNull(),
  },
  (table) => [
    index("oauthRefreshToken_clientId_idx").on(table.clientId),
    index("oauthRefreshToken_sessionId_idx").on(table.sessionId),
    index("oauthRefreshToken_userId_idx").on(table.userId),
    index("oauthRefreshToken_authorizationCodeId_idx").on(
      table.authorizationCodeId,
    ),
  ],
);

export const oauthAccessToken = pgTable(
  "oauth_access_token",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: text("session_id").references(() => session.id, {
      onDelete: "set null",
    }),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    refreshId: text("refresh_id").references(() => oauthRefreshToken.id, {
      onDelete: "cascade",
    }),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull(),
    revoked: timestamp("revoked"),
    confirmation: jsonb("confirmation"),
    scopes: text("scopes").array().notNull(),
  },
  (table) => [
    index("oauthAccessToken_clientId_idx").on(table.clientId),
    index("oauthAccessToken_sessionId_idx").on(table.sessionId),
    index("oauthAccessToken_userId_idx").on(table.userId),
    index("oauthAccessToken_authorizationCodeId_idx").on(
      table.authorizationCodeId,
    ),
    index("oauthAccessToken_refreshId_idx").on(table.refreshId),
  ],
);

export const oauthConsent = pgTable(
  "oauth_consent",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    scopes: text("scopes").array().notNull(),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (table) => [
    index("oauthConsent_clientId_idx").on(table.clientId),
    index("oauthConsent_userId_idx").on(table.userId),
  ],
);

export const oauthClientAssertion = pgTable("oauth_client_assertion", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
});
