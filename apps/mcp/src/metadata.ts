import {
  fetchAuthorizationServerMetadata,
  generateProtectedResourceMetadata,
  metadataCorsHeaders,
} from "@clerk/mcp-tools/server";
import {
  MCP_SCOPES,
  clerkPublishableKey,
  mcpMetadataConfigError,
  mcpResourceUrl,
} from "./mcp-auth.js";

const NO_STORE = { "Cache-Control": "no-store" };

function json(body: unknown, status: number, cache: Record<string, string>): Response {
  return Response.json(body, { status, headers: { ...cache, ...metadataCorsHeaders } });
}

export function metadataOptions(): Response {
  return new Response(null, { status: 204, headers: metadataCorsHeaders });
}

export async function authorizationServerMetadata(): Promise<Response> {
  const configError = mcpMetadataConfigError();
  if (configError) return json({ error: configError }, 503, NO_STORE);
  try {
    const metadata = await fetchAuthorizationServerMetadata({
      publishableKey: clerkPublishableKey(),
    });
    return json(metadata, 200, { "Cache-Control": "max-age=3600" });
  } catch {
    return json(
      { error: "Clerk authorization server metadata is unavailable" },
      503,
      NO_STORE,
    );
  }
}

export function protectedResourceMetadata(): Response {
  const configError = mcpMetadataConfigError();
  if (configError) return json({ error: configError }, 503, NO_STORE);
  const resource = mcpResourceUrl();
  if (resource.kind !== "ok") return json({ error: resource.message }, 503, NO_STORE);

  const metadata = generateProtectedResourceMetadata({
    publishableKey: clerkPublishableKey(),
    resourceUrl: resource.url,
    properties: {
      scopes_supported: [...MCP_SCOPES],
    },
  });
  return json(metadata, 200, { "Cache-Control": "max-age=3600" });
}
