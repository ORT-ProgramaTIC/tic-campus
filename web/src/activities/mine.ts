import type { Activity, ActivityRun, MyGroup } from "../api/types.ts";

/** The team a student is in, or their own group in an individual activity. */
export const groupOf = (
  run: ActivityRun<MyGroup>,
  userId: number | undefined,
): MyGroup | undefined =>
  run.groups.find((group) =>
    group.members.some((one) => one.user_id === userId),
  );

/** The teams a student may still join. */
export const openTeams = (
  { max_team_size }: Pick<Activity, "max_team_size">,
  run: ActivityRun<MyGroup>,
): MyGroup[] =>
  run.groups.filter(
    (group) =>
      !group.accepted_at && group.members.length < (max_team_size ?? 0),
  );
