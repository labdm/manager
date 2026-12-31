import { internalMutation } from "./_generated/server";
import { purgeRetained } from "./lib/retentionService";

export { COMPLETION_RETENTION_DAYS, RETENTION_DAYS } from "./lib/retentionService";

/** Daily retention sweep. See lib/retentionService for the policy. */
export const purge = internalMutation({
  args: {},
  handler: async (ctx) => await purgeRetained(ctx.db),
});
