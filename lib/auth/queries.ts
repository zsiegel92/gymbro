import { createHash, randomBytes } from "node:crypto";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/db";
import {
  account,
  apiTokens,
  jwks,
  oauthAccessToken,
  oauthClient,
  oauthClientAssertion,
  oauthClientResource,
  oauthConsent,
  oauthRefreshToken,
  oauthResource,
  rateLimit,
  session,
  user,
  verification,
} from "../db/schema";

export const authAdapter = drizzleAdapter(db, {
  provider: "pg",
  schema: {
    user,
    session,
    account,
    verification,
    rateLimit,
    jwks,
    oauthClient,
    oauthResource,
    oauthClientResource,
    oauthRefreshToken,
    oauthAccessToken,
    oauthConsent,
    oauthClientAssertion,
  },
  transaction: true,
});

const person = z.object({
  id: z.string().min(1),
  email: z.email(),
  emailVerified: z.boolean(),
  approved: z.boolean(),
});
const fields = {
  id: user.id,
  email: user.email,
  emailVerified: user.emailVerified,
  approved: user.approved,
};
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export async function findPerson(id: string) {
  const [row] = await db.select(fields).from(user).where(eq(user.id, id));
  return person.optional().parse(row);
}
export async function findTokenPerson(token: string) {
  const [row] = await db
    .select(fields)
    .from(apiTokens)
    .innerJoin(user, eq(apiTokens.userId, user.id))
    .where(eq(apiTokens.digest, digest(token)));
  return person.optional().parse(row);
}
export async function rotateToken(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await db
    .insert(apiTokens)
    .values({ userId, digest: digest(token) })
    .onConflictDoUpdate({
      target: apiTokens.userId,
      set: { digest: digest(token) },
    });
  return token;
}
export async function revokeToken(userId: string) {
  await db.delete(apiTokens).where(eq(apiTokens.userId, userId));
}
export async function approveEmail(email: string) {
  const [row] = await db
    .update(user)
    .set({ approved: true })
    .where(and(eq(user.email, email), eq(user.emailVerified, true)))
    .returning(fields);
  return person.optional().parse(row);
}

export async function oauthClientName(id: string) {
  const [row] = await db
    .select({ name: oauthClient.name })
    .from(oauthClient)
    .where(eq(oauthClient.clientId, id));
  return z.object({ name: z.string().nullable() }).optional().parse(row)?.name;
}

export async function findApprovedEmail(email: string) {
  const [row] = await db
    .select(fields)
    .from(user)
    .where(
      and(
        eq(user.email, email),
        eq(user.emailVerified, true),
        eq(user.approved, true),
      ),
    );
  return person.optional().parse(row);
}
