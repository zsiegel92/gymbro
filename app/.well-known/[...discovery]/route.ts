import { auth } from "@/lib/auth/auth";

const metadataPaths = new Set([
  "/.well-known/oauth-authorization-server",
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-protected-resource/api/mcp",
]);

export function GET(request: Request) {
  if (!metadataPaths.has(new URL(request.url).pathname)) {
    return new Response(null, { status: 404 });
  }
  return auth.handler(request);
}
