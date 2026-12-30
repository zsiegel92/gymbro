import { z } from "zod";
import { approveEmail } from "../lib/auth/queries";

async function main() {
  const args = z
    .tuple([z.email().toLowerCase()])
    .safeParse(process.argv.slice(2));
  if (!args.success)
    throw new Error(
      "Usage: pnpm run verify-user person@example.com (one valid email required)",
    );
  const [email] = args.data;
  if (!(await approveEmail(email)))
    throw new Error("No matching user has signed in with an email code");
  console.log(`Approved ${email}`);
}

void main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : "Approval failed");
    process.exit(1);
  },
);
