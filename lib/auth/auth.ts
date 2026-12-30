import { betterAuth } from "better-auth";
import { emailOTP } from "better-auth/plugins";
import { Resend } from "resend";
import { z } from "zod";
import { authAdapter } from "./queries";

const url =
  process.env["BETTER_AUTH_URL"] ??
  (process.env["VERCEL_URL"]
    ? `https://${process.env["VERCEL_URL"]}`
    : "http://localhost:3000");
export const origin = new URL(url).origin;

export const auth = betterAuth({
  appName: "Gym Bro",
  baseURL: origin,
  secret: z.string().min(32).parse(process.env["BETTER_AUTH_SECRET"]),
  database: authAdapter,
  session: { expiresIn: 60 * 86400, disableSessionRefresh: true },
  rateLimit: { enabled: true, storage: "database", window: 60, max: 30 },
  disabledPaths: [
    "/email-otp/verify-email",
    "/email-otp/check-verification-otp",
    "/email-otp/request-password-reset",
    "/email-otp/reset-password",
  ],
  plugins: [
    emailOTP({
      otpLength: 8,
      expiresIn: 300,
      allowedAttempts: 3,
      storeOTP: "hashed",
      async sendVerificationOTP({ email, otp, type }) {
        if (type !== "sign-in") throw new Error("Unsupported email code");
        if (
          process.env.NODE_ENV === "development" &&
          process.env["AUTH_DEV_LOG_OTP"] === "true" &&
          ["localhost", "127.0.0.1"].includes(new URL(origin).hostname) &&
          !process.env["VERCEL"]
        ) {
          console.info(`Local sign-in code for ${email}: ${otp}`);
          return;
        }
        const resend = new Resend(
          z.string().min(1).parse(process.env["RESEND_API_KEY"]),
        );
        const { error } = await resend.emails.send({
          from: z.string().min(1).parse(process.env["AUTH_FROM"]),
          to: email,
          subject: "Your Gym Bro sign-in code",
          text: `Your sign-in code is ${otp}. It expires in five minutes.`,
        });
        if (error) throw new Error("Resend could not deliver the sign-in code");
      },
    }),
  ],
});
