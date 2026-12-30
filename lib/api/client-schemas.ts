import { z } from "zod";
import { setup } from "../gym/schemas";
import { queueItem, set } from "../workouts/schemas";

export const dashboard = z.object({
  setup,
  queue: z.array(queueItem),
  history: z.array(set),
});
export const tokenResult = z.object({ token: z.string() });

export type DashboardData = z.infer<typeof dashboard>;
