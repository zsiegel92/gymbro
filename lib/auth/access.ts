import { requireMcpAuth } from "@better-auth/mcp";
import { z } from "zod";
import { ApiError } from "../api/error";
import { auth, mcpResource, mcpScope, origin } from "./auth";
import { findPerson, findTokenPerson } from "./queries";

export async function browserPerson(headers: Headers) {
  const session = z
    .object({ user: z.object({ id: z.string() }) })
    .nullable()
    .parse(await auth.api.getSession({ headers }));
  return session && findPerson(session.user.id);
}

type Person = Awaited<ReturnType<typeof findPerson>>;

export function isApproved(
  person: Person | null,
): person is NonNullable<Person> & { emailVerified: true; approved: true } {
  return Boolean(person?.emailVerified && person.approved);
}

function approvedId(person: Person | null) {
  if (!person)
    throw new ApiError(401, "Sign in or supply a valid access token");
  if (!isApproved(person)) throw new ApiError(403, "Account approval required");
  return person.id;
}

function checkOrigin(request: Request) {
  const requestOrigin = request.headers.get("origin");
  if (requestOrigin && requestOrigin !== origin)
    throw new ApiError(403, "Origin is not allowed");
  return requestOrigin;
}

const bearer = /^Bearer ([A-Za-z0-9_-]{43})$/i;

export async function requireApproved(
  request: Request,
  channel: "rest" | "frontend",
) {
  const requestOrigin = checkOrigin(request);
  const authorization = request.headers.get("authorization");
  const token = bearer.exec(authorization ?? "")?.[1];
  const userId = approvedId(
    channel === "rest" && authorization
      ? token
        ? await findTokenPerson(token)
        : null
      : await browserPerson(request.headers),
  );
  if (
    request.method !== "GET" &&
    (channel === "frontend" || !authorization) &&
    requestOrigin !== origin
  ) {
    throw new ApiError(403, "Browser writes require a matching origin");
  }
  return userId;
}

export function withMcpUser(
  handler: (request: Request, userId: string) => Promise<Response>,
) {
  const oauth = requireMcpAuth(
    auth,
    async (request, claims) => {
      const { sub } = z.object({ sub: z.string().min(1) }).parse(claims);
      return handler(request, approvedId(await findPerson(sub)));
    },
    { resource: mcpResource, issuer: origin, requiredScopes: [mcpScope] },
  );

  return async (request: Request) => {
    checkOrigin(request);
    const token = bearer.exec(request.headers.get("authorization") ?? "")?.[1];
    if (token) {
      const person = await findTokenPerson(token);
      if (person) return handler(request, approvedId(person));
    }
    return oauth(request);
  };
}
