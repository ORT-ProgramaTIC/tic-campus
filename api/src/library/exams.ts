import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { directoryActivity } from "../db/schema/directory.js";
import { exam } from "../db/schema/exam.js";
import { ApiError } from "../middleware/errors.js";

/** Every exam's activity, by id alone: that tells nobody anything about one
 *  they cannot see. */
export async function examIds(db: Db): Promise<number[]> {
  return (await db.select().from(exam)).map((one) => one.activityId);
}

export async function makeExam(
  db: Db,
  subjectId: number,
  activityId: number,
): Promise<void> {
  const [mine] = await db
    .select({ id: directoryActivity.id })
    .from(directoryActivity)
    .where(
      and(
        eq(directoryActivity.id, activityId),
        eq(directoryActivity.subjectId, subjectId),
      ),
    );
  if (!mine) {
    throw new ApiError(404, "not_found", "No encontramos esa actividad.");
  }
  await db.insert(exam).values({ activityId }).onConflictDoNothing();
}
