import type { DatabaseReader } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

export const DEFAULT_RESET_MINUTE = 0;

/** The user's configured reset time, or midnight for older rows. */
export async function resetMinuteFor(
  db: DatabaseReader,
  ownerId: Id<"users">,
): Promise<number> {
  const user = await db.get(ownerId);
  const value = user?.resetMinute;
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 1439
    ? value
    : DEFAULT_RESET_MINUTE;
}
