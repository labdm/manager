import type { DatabaseWriter } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { applyOverdueForOwner } from "./overdueService";
import { reconcileOwner } from "./recurrenceService";
import { syncRoutineDoneFlags } from "./taskService";

/**
 * One owner's clock tick. Done is rebuilt from completion rows first, so a
 * finished routine is open again after its period ends and overdue policies
 * do not treat yesterday's check as still done.
 */
export async function rollOwner(
  db: DatabaseWriter,
  ownerId: Id<"users">,
  now = Date.now(),
): Promise<number> {
  await reconcileOwner(db, ownerId, now);
  await syncRoutineDoneFlags(db, ownerId, now);
  return await applyOverdueForOwner(db, ownerId, now);
}
