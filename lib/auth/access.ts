import { z } from "zod";
import { ApiError } from "../api/error";
import { auth, origin } from "./auth";
import { findPerson, findTokenPerson } from "./queries";

export async function browserPerson(headers: Headers) {
  const session = z
    .object({ user: z.object({ id: z.string() }) })
    .nullable()
    .parse(await auth.api.getSession({ headers }));
  return session && findPerson(session.user.id);
}

export async function requireApproved(
  request: Request,
  channel: "rest" | "mcp" | "frontend",
) {
  const authorization = request.headers.get("authorization");
  const requestOrigin = request.headers.get("origin");
  if (requestOrigin && requestOrigin !== origin)
    throw new ApiError(403, "Origin is not allowed");
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(authorization ?? "")?.[1];
  const person =
    channel !== "frontend" && authorization
      ? token && (await findTokenPerson(token))
      : channel !== "mcp" && (await browserPerson(request.headers));
  if (!person)
    throw new ApiError(401, "Sign in or supply a valid access token");
  if (!person.emailVerified || !person.approved)
    throw new ApiError(403, "Account approval required");
  if (
    request.method !== "GET" &&
    (channel === "frontend" || !authorization) &&
    requestOrigin !== origin
  ) {
    throw new ApiError(403, "Browser writes require a matching origin");
  }
  return person.id;
}
