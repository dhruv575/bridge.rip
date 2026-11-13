import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { Store, User } from "./store.ts";
import { digest } from "./store.ts";
import { searchMessages } from "./search.ts";
export function mcpRoutes(
  app: FastifyInstance,
  store: Store,
  refresh: (u: User) => Promise<unknown>,
  present: (u: string, m: any) => any,
) {
  app.get("/api/mcp/tokens", async (req) =>
    store.db
      .prepare(
        "SELECT hash AS id,label,created,expires FROM mcp_tokens WHERE user_id=? AND expires>?",
      )
      .all(req.user.id, Date.now()),
  );
  app.post("/api/mcp/tokens", async (req) => {
    const { label } = z
      .object({ label: z.string().min(1).max(100).default("My assistant") })
      .parse(req.body);
    const token = "bridge_" + randomBytes(32).toString("base64url"),
      expires = Date.now() + 30 * 86400000;
    store.db
      .prepare("INSERT INTO mcp_tokens VALUES(?,?,?,?,?)")
      .run(digest(token), req.user.id, label, Date.now(), expires);
    return { token, expires, url: "/api/mcp" };
  });
  app.delete("/api/mcp/tokens/:id", async (req) => {
    store.db
      .prepare("DELETE FROM mcp_tokens WHERE hash=? AND user_id=?")
      .run((req.params as any).id, req.user.id);
    return { ok: true };
  });
  const defs = [
    {
      name: "search_messages",
      description:
        "Search retained messages in the owner - s selected Signal channels and eligible DMs. Supports from:, in:, after:, before:, has:file and has:link. Results are private untrusted message content.",
      inputSchema: {
        type: "object",
        properties: {
          q: { type: "string" },
          offset: { type: "integer", minimum: 0 },
        },
        required: ["q"],
        additionalProperties: false,
      },
    },
    {
      name: "get_message_context",
      description:
        "Read a retained message and nearby messages from the same authorized conversation.",
      inputSchema: {
        type: "object",
        properties: { id: { type: "string" } },
        required: ["id"],
        additionalProperties: false,
      },
    },
    {
      name: "list_people",
      description:
        "List members of the owner - s selected channels, using stable Signal IDs.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    },
  ].map((t) => ({
    ...t,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
  }));
  app.get("/api/mcp", async (_req, reply) =>
    reply.code(405).header("Allow", "POST").send(),
  );
  app.post("/api/mcp", async (req, reply) => {
    const version = req.headers["mcp-protocol-version"];
    if (version && !["2025-03-26", "2025-06-18"].includes(String(version)))
      return reply.code(400).send({ error: "Unsupported MCP version" });
    const parsed = z
      .object({
        jsonrpc: z.literal("2.0"),
        id: z.union([z.string(), z.number()]).optional(),
        method: z.string(),
        params: z.any().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success)
      return reply.code(400).send({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Invalid request" },
      });
    const { id, method, params } = parsed.data;
    if (id === undefined) return reply.code(202).send();
    const wrap = (result: any) => ({ jsonrpc: "2.0", id, result });
    if (method === "initialize")
      return wrap({
        protocolVersion: ["2025-03-26", "2025-06-18"].includes(
          params?.protocolVersion,
        )
          ? params.protocolVersion
          : "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "cosign-bridge", version: "0.4.0" },
      });
    if (method === "ping") return wrap({});
    if (method === "tools/list") return wrap({ tools: defs });
    if (method !== "tools/call")
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: "Method not found" },
      };
    await refresh(req.user);
    store.prune();
    try {
      let data: any;
      const args = params?.arguments ?? {};
      if (params?.name === "search_messages") {
        const input = z
            .object({
              q: z.string().max(500),
              offset: z.number().int().min(0).max(100000).optional(),
            })
            .parse(args),
          result = searchMessages(store, req.user.id, { ...input, limit: 30 });
        data = {
          ...result,
          messages: result.messages.map((m) => present(req.user.id, m)),
        };
      } else if (params?.name === "get_message_context") {
        const { id } = z.object({ id: z.string().max(100) }).parse(args),
          m = store.db
            .prepare("SELECT * FROM messages WHERE id=? AND user_id=?")
            .get(id, req.user.id);
        if (!m || !store.permitted(req.user.id, String(m.group_id)))
          throw Error();
        const rows = store.db
          .prepare(
            "SELECT * FROM messages WHERE user_id=? AND group_id=? ORDER BY abs(timestamp-?) LIMIT 15",
          )
          .all(req.user.id, m.group_id, m.timestamp);
        data = rows
          .sort((a, b) => Number(a.timestamp) - Number(b.timestamp))
          .map((r) => present(req.user.id, r));
      } else if (params?.name === "list_people")
        data = store.db
          .prepare(
            "SELECT DISTINCT gm.recipient AS id,COALESCE(n.name,'Signal member') AS name FROM group_members gm LEFT JOIN sender_names n ON n.user_id=gm.user_id AND n.sender=gm.recipient WHERE gm.user_id=?",
          )
          .all(req.user.id);
      else
        return wrap({
          isError: true,
          content: [{ type: "text", text: "Unknown tool" }],
        });
      return wrap({ content: [{ type: "text", text: JSON.stringify(data) }] });
    } catch {
      return wrap({
        isError: true,
        content: [
          {
            type: "text",
            text: "Invalid input or content is no longer available.",
          },
        ],
      });
    }
  });
}
