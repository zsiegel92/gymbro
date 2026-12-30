import { z } from "zod";
import { browserPerson, isApproved } from "@/lib/auth/access";
import { auth, origin } from "@/lib/auth/auth";

const send = z.strictObject({ email: z.email(), type: z.literal("sign-in") });
const signIn = z.strictObject({
  email: z.email(),
  otp: z.string().regex(/^\d{8}$/),
  oauth_query: z.string().max(16_384).optional(),
});
export async function GET(request: Request) {
  const path = new URL(request.url).pathname;
  if (path === "/api/auth/jwks") return auth.handler(request);
  if (path !== "/api/auth/oauth2/authorize")
    return new Response(null, { status: 404 });
  const person = await browserPerson(request.headers);
  if (person && !isApproved(person))
    return Response.redirect(new URL("/mcp/consent", origin), 303);
  return auth.handler(request);
}

const oauthPosts = new Set([
  "/api/auth/oauth2/register",
  "/api/auth/oauth2/token",
  "/api/auth/oauth2/revoke",
]);
export async function POST(request: Request) {
  const path = new URL(request.url).pathname;
  if (oauthPosts.has(path)) {
    // OAuth back-channel endpoints authenticate the client, never the browser session.
    const headers = new Headers(request.headers);
    headers.delete("cookie");
    return auth.handler(
      new Request(request.url, {
        method: "POST",
        headers,
        body: await request.text(),
      }),
    );
  }
  if (path === "/api/auth/oauth2/consent") {
    if (
      request.headers.get("origin") !== origin ||
      !isApproved(await browserPerson(request.headers))
    ) {
      return Response.json(
        { message: "Account approval required" },
        { status: 403 },
      );
    }
    return auth.handler(request);
  }
  if (path === "/api/auth/sign-out") return auth.handler(request);
  const schema =
    path === "/api/auth/email-otp/send-verification-otp"
      ? send
      : path === "/api/auth/sign-in/email-otp"
        ? signIn
        : undefined;
  if (!schema) return new Response(null, { status: 404 });
  const body: unknown = await request
    .clone()
    .json()
    .catch(() => null);
  if (!schema.safeParse(body).success)
    return Response.json({ message: "Invalid email or code" }, { status: 400 });
  return auth.handler(request);
}
