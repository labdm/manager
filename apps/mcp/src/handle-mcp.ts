import { createMcpHandler, withMcpAuth } from "mcp-handler";
import {
  MCP_RESOURCE_METADATA_PATH,
  MCP_SCOPES,
  invalidMcpToken,
  lookupMcpRole,
  mcpEndpointConfigError,
  mcpResourceUrl,
  verifyMcpOauth,
} from "./mcp-auth.js";

import { misconfigured } from "./toolHelpers.js";
import { registerBoardTools } from "./toolsBoard.js";
import { registerMiscTools } from "./toolsMisc.js";
import { registerTaskTools } from "./toolsTasks.js";

function mcpHandler(resourceUrl: string) {
  const handler = createMcpHandler(
    (server) => {
      registerTaskTools(server);
      registerBoardTools(server);
      registerMiscTools(server);
    },
    {
      serverInfo: { name: "manager", version: "0.1.0" },
      instructions:
        "Manager user MCP. Sign in once with Clerk OAuth; the client refreshes the access token. whoami reads users.role in Convex. create_task, update_task, list_tasks, complete_task, reopen_task, and delete_task use the tasks table; a task may render as check, row or card. create_recurrence is real: choose replace for dishes (one open occurrence, older ones superseded) or stack for a journal (every period stays open), with daily, weekly, biweekly (14 days) or monthly cadence; behavior is required. Resources track stock: create_resource and list_resources read it, set_task_resource_effect attaches an effect to a task, and completing that task applies the delta once while reopening reverses it. Low stock becomes an alert, never a task. Views, attachments, pins, include/exclude, progressions, quests, questions and alerts are available through get_slice and the matching create tools. Groups and invites use create_group and invite; automations use create_routing and list_routings. Never copy a planned day into a deadline, never copy a deadline into a planned day, and do not create a task for a summary: write an alert instead. A visit, lesson, meeting, or appointment is a calendar event, not a task. A planned time does not make a chore into an event.",
      maxSubscriptions: 0,
    },
  );

  return withMcpAuth(
    handler,
    async (request) => {
      const oauth = await verifyMcpOauth(request, resourceUrl);
      if (oauth.kind === "invalid") throw invalidMcpToken();
      if (oauth.kind !== "authenticated") return undefined;
      return oauth.authInfo;
    },
    {
      required: true,
      requiredScopes: [...MCP_SCOPES],
      resourceUrl: new URL(resourceUrl).origin,
      resourceMetadataPath: MCP_RESOURCE_METADATA_PATH,
    },
  );
}

export async function handleMcp(request: Request): Promise<Response> {
  const configError = mcpEndpointConfigError();
  if (configError) return misconfigured(configError);

  const resource = mcpResourceUrl();
  if (resource.kind !== "ok") return misconfigured(resource.message);

  const oauth = await verifyMcpOauth(request, resource.url);
  if (oauth.kind === "authenticated") {
    const lookup = await lookupMcpRole(oauth.clerkUserId);
    if (lookup.kind === "misconfigured") return misconfigured(lookup.message);
  }

  return mcpHandler(resource.url)(request);
}
