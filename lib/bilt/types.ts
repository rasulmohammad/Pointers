// Shared types and constants for Sign in with Bilt and the Bilt Member MCP.
// Source: Bilt Hackathon Track Guide (Dec 11, 2026) and https://mcp.bilt.com/docs.

export const BILT = {
  clientId: "hackathon-connector",
  authUrl: "https://www.bilt.com/realms/BILT/protocol/openid-connect/auth",
  tokenUrl: "https://www.bilt.com/realms/BILT/protocol/openid-connect/token",
  // From https://www.bilt.com/realms/BILT/.well-known/openid-configuration.
  revokeUrl: "https://www.bilt.com/realms/BILT/protocol/openid-connect/revoke",
  mcpUrl: "https://mcp.bilt.com/mcp",
  // Bilt accepts only this exact address for the hackathon client.
  redirectUri: "http://localhost:45454/callback",
  scope: "openid member:account:manage",
} as const;

/** The only six MCP tools that change the account. A sync never calls them. */
export const WRITE_TOOLS = [
  "make_reservation",
  "cancel_dining_reservation",
  "book_fitness_class",
  "cancel_fitness_classes_booking",
  "freeze_bilt_card",
  "unfreeze_bilt_card",
] as const;

/** Most tool calls in one sync. Bilt allows 60 calls each minute for each member. */
export const MAX_SYNC_CALLS = 20;

export interface BiltTokens {
  access_token: string;
  refresh_token: string | null;
  /** Epoch milliseconds. */
  expires_at: number;
  /** Epoch milliseconds, or null when Bilt gives no refresh lifetime. */
  refresh_expires_at: number | null;
}

export interface BiltIdentity {
  sub: string;
  email: string | null;
  name: string | null;
}

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: { required?: string[]; properties?: Record<string, unknown> };
}

export type SectionId = "points" | "card" | "housing" | "dining" | "fitness" | "travel" | "offers" | "other";

export const SECTION_ORDER: SectionId[] = ["points", "card", "housing", "dining", "fitness", "travel", "offers", "other"];

export const SECTION_TITLES: Record<SectionId, string> = {
  points: "Points and status",
  card: "Bilt Card",
  housing: "Rent and housing",
  dining: "Dining",
  fitness: "Fitness",
  travel: "Travel",
  offers: "Offers and perks",
  other: "Other",
};

/** The result of one read-only tool call, saved in the bilt_snapshot table. */
export interface ToolSnapshot {
  tool: string;
  section: SectionId;
  ok: boolean;
  /** Parsed JSON when the tool returned JSON, else the text. */
  data: unknown;
  error: string | null;
  /** ISO time. */
  fetched_at: string;
}

/** GET /api/me answer. */
export interface AccountView {
  member_id: string;
  name: string | null;
  email: string | null;
  simulated: boolean;
  synced_at: string | null;
  sections: { id: SectionId; title: string; items: ToolSnapshot[] }[];
}

/** GET /api/me/context answer: compact data an agent can read. Keys of `data` are tool names. */
export interface AgentContext {
  member: { id: string; name: string | null; simulated: boolean };
  synced_at: string | null;
  data: Record<string, unknown>;
}
