import { handleSchedule } from "@vercel/schedules";
import { runPretipJob } from "../src/lib/jobs/pretip";

export const POST = handleSchedule(async () => {
  await runPretipJob();
});
