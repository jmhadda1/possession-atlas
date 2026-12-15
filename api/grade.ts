import { handleSchedule } from "@vercel/schedules";
import { gradeCompletedSnapshots } from "../src/lib/results/grader";

export const POST = handleSchedule(async () => {
  await gradeCompletedSnapshots();
});
