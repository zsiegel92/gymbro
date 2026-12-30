import { swaggerUI } from "@hono/swagger-ui";
import { bodyLimit } from "hono/body-limit";
import sharp from "sharp";
import { requireApproved } from "../auth/access";
import { origin } from "../auth/auth";
import { imageData } from "../gym/queries";
import { photoKey } from "../gym/schemas";
import { frontendRoutes } from "./frontend";
import { gymRoutes } from "./gym";
import { failure, problem, router } from "./http";
import { publicRoutes } from "./public";
import { workoutRoutes } from "./workouts";

const api = router().basePath("/api");
api.use("*", bodyLimit({ maxSize: 1_000_000 }));
api.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  const publicPath =
    c.req.path.startsWith("/api/public/") ||
    c.req.path === "/api/docs" ||
    c.req.path === "/api/openapi.json";
  if (!publicPath) {
    const channel = c.req.path.startsWith("/api/frontend/")
      ? "frontend"
      : "rest";
    c.set("userId", await requireApproved(c.req.raw, channel));
  }
  await next();
});
api.onError((error, c) => {
  const { status, message } = failure(error);
  return c.json({ error: message }, status);
});
api.openAPIRegistry.registerComponent("securitySchemes", "bearer", {
  type: "http",
  scheme: "bearer",
});
api.openAPIRegistry.registerComponent("securitySchemes", "browser", {
  type: "apiKey",
  in: "cookie",
  name: origin.startsWith("https:")
    ? "__Secure-better-auth.session_token"
    : "better-auth.session_token",
});

export const app = api
  .route("/public", publicRoutes)
  .route("/v1/gym", gymRoutes)
  .route("/v1/workouts", workoutRoutes)
  .route("/frontend", frontendRoutes)
  .get("/image/:kind/:parentId/:id", async (c) => {
    const key = photoKey.safeParse(c.req.param());
    if (!key.success) return c.notFound();
    const image = await imageData(c.var.userId, key.data);
    const bytes = Buffer.from(image.data, "base64");
    const preview = c.req.query("preview") === "1";
    const body = preview
      ? await sharp(bytes)
          .resize({
            width: 360,
            height: 360,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 76 })
          .toBuffer()
      : bytes;
    return new Response(Uint8Array.from(body), {
      headers: {
        "Content-Type": preview ? "image/webp" : image.mimeType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  })
  .get("/docs", swaggerUI({ url: "/api/openapi.json", version: "5.36.0" }));

app.get("/openapi.json", (c) => {
  const doc = api.getOpenAPI31Document({
    openapi: "3.1.0",
    info: { title: "Gym Bro API", version: "1.0.0" },
    security: [{ bearer: [] }, { browser: [] }],
    tags: [
      { name: "Public", description: "Reference data without an account" },
      {
        name: "Gym setup",
        description: "Manage your gym, equipment and exercises",
      },
      {
        name: "Workouts",
        description: "Find your next exercise and record sets",
      },
      {
        name: "Frontend",
        description: "Browser-only dashboard and access-token controls",
      },
    ],
  });
  const denied = {
    description: "Sign-in or account approval required",
    content: { "application/json": { schema: problem.toJSONSchema() } },
  };
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    if (!path.startsWith("/api/public/")) {
      for (const operation of [
        item.get,
        item.post,
        item.patch,
        item.put,
        item.delete,
      ]) {
        if (operation)
          operation.responses = {
            ...operation.responses,
            401: denied,
            403: denied,
          };
      }
    }
  }
  return c.json(doc);
});
export type App = typeof app;
