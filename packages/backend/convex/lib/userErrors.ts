import { ConvexError } from "convex/values";

/** Errors whose message is safe and useful to show in the client. */
export function userError(message: string): never {
  throw new ConvexError(message);
}
