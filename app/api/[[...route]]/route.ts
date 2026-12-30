import { app } from "@/lib/api/app";

export const dynamic = "force-dynamic";
export function GET(request: Request) {
  return app.fetch(request);
}
export const POST = GET;
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
