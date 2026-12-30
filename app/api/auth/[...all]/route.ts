import { z } from "zod";
import { auth } from "@/lib/auth/auth";

const send = z.strictObject({ email: z.email(), type: z.literal("sign-in") });
const signIn = z.strictObject({
  email: z.email(),
  otp: z.string().regex(/^\d{8}$/),
});
export async function POST(request: Request) {
  const path = new URL(request.url).pathname;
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
