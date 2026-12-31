/** Stands in for Supabase in the end-to-end tests: sign-in, and just enough
 * PostgREST (filters, order, limit, count, upsert, delete) for the queries the
 * app makes. `select` is ignored - the fixtures carry their joins inline.
 *
 *   POST /__state {"state":"open"}   reset the data to one stage of a gala
 *   POST /__patch {"table","id","values"}  change one row
 *   POST /__fail  {"on":true}        drop every write, like a dead connection
 *
 * No RLS here: what a tipper may see is enforced by the real database. */
import { createServer } from "node:http";
import { createDb, ME, OPEN_EVENT } from "./fixtures.mjs";

const PORT = Number(process.env.MOCK_PORT ?? 54399);
const APP = process.env.APP_URL ?? "http://localhost:3111";
let db = createDb();
let failWrites = false;

const user = { id: ME, aud: "authenticated", role: "authenticated", email: "tester@example.test", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const expires = Math.floor(Date.now() / 1000) + 86_400 * 30;
const session = {
  access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: ME, exp: expires, role: "authenticated" })}.test`,
  token_type: "bearer", expires_in: 86_400 * 30, expires_at: expires, refresh_token: "test", user,
};

const at = (row, path) => path.split(".").reduce((value, key) => value?.[key], row);

function test(value, expression) {
  if (expression.startsWith("not.")) return !test(value, expression.slice(4));
  const [, op, raw] = expression.match(/^(\w+)\.(.*)$/s);
  const text = value == null ? null : String(value);
  const compare = () => (typeof value === "number" ? value - Number(raw) : Date.parse(text) - Date.parse(raw) || text.localeCompare(raw));
  switch (op) {
    case "eq": return text === raw;
    case "neq": return text !== null && text !== raw;
    case "is": return raw === "null" ? value == null : text === raw;
    case "in": return raw.slice(1, -1).split(",").map((v) => v.replace(/^"|"$/g, "")).includes(text);
    case "gt": return text !== null && compare() > 0;
    case "gte": return text !== null && compare() >= 0;
    case "lt": return text !== null && compare() < 0;
    case "lte": return text !== null && compare() <= 0;
    case "ilike": return text !== null && new RegExp(`^${raw.replace(/[%*]/g, ".*")}$`, "i").test(text);
    default: return true;
  }
}

function matches(row, params) {
  for (const [key, expression] of params) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(key)) continue;
    if (key === "or") {
      const any = expression.slice(1, -1).split(",").some((part) => {
        const [column, ...rest] = part.split(".");
        return test(at(row, column), rest.join("."));
      });
      if (!any) return false;
    } else if (!test(at(row, key), expression)) return false;
  }
  return true;
}

function sort(rows, order) {
  if (!order) return rows;
  const keys = order.split(",").map((part) => part.split("."));
  return [...rows].sort((a, b) => {
    for (const [column, direction] of keys) {
      const [x, y] = [at(a, column), at(b, column)];
      if (x === y) continue;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x < y ? -1 : 1) * (direction === "desc" ? -1 : 1);
    }
    return 0;
  });
}

const read = async (req) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString();
  return text ? JSON.parse(text) : null;
};

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const cors = {
    "access-control-allow-origin": req.headers.origin ?? "*",
    "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*",
    "access-control-allow-methods": "*",
    "access-control-expose-headers": "content-range",
  };
  const send = (status, body, headers = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...cors, ...headers });
    res.end(body === undefined || req.method === "HEAD" ? undefined : JSON.stringify(body));
  };
  if (req.method === "OPTIONS") return send(200, {});

  if (url.pathname === "/__state") {
    db = createDb((await read(req)).state);
    failWrites = false;
    // the app caches the shared half of its pages; tell it, like the real webhook does
    for (const [table, tag] of [["events", "events-list"], ...db.events.map((e) => ["predictions", `event-${e.id}`])]) {
      await fetch(`${APP}/api/internal/revalidate`, {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.REVALIDATE_SECRET ?? "test"}`, "content-type": "application/json" },
        body: JSON.stringify({ table, tag }),
      });
    }
    return send(200, { event: OPEN_EVENT });
  }
  if (url.pathname === "/__fail") {
    failWrites = (await read(req)).on;
    return send(200, {});
  }
  if (url.pathname === "/__patch") {
    const { table, id, values } = await read(req);
    Object.assign(db[table].find((row) => row.id === id), values);
    return send(200, {});
  }
  if (url.pathname === "/__session") return send(200, session);
  if (url.pathname === "/auth/v1/user") {
    return req.headers.authorization?.includes(session.access_token) ? send(200, user) : send(401, { msg: "no session" });
  }
  if (url.pathname === "/auth/v1/token") return send(200, session);
  if (url.pathname.endsWith("/rpc/event_winner_bank_account")) return send(200, "19-2000145399/0800");
  if (url.pathname.endsWith("/rpc/startovne_account")) return send(200, "2000145399/0800");
  if (url.pathname.endsWith("/rpc/startovne_czk")) return send(200, 70);
  if (url.pathname.endsWith("/rpc/create_chat_poll")) {
    if (failWrites) return req.socket.destroy();
    const { p_question: question, p_options: options } = await read(req);
    db.chat_polls.forEach((poll) => (poll.unpinned_at ??= new Date().toISOString()));
    const id = `poll-${db.chat_polls.length}`;
    db.chat_polls.push({ id, question, options, closed_at: null, unpinned_at: null, chat_poll_votes: [] });
    return send(200, id);
  }
  if (url.pathname.startsWith("/rest/v1/rpc/")) return send(200, []);
  if (!url.pathname.startsWith("/rest/v1/")) return send(404, { message: "not mocked" });

  const table = url.pathname.slice("/rest/v1/".length);
  const rows = db[table];
  if (!rows) return send(404, { code: "PGRST205", message: `not mocked: ${table}` });
  const params = [...url.searchParams];
  const single = req.headers.accept?.includes("vnd.pgrst.object");

  if (req.method !== "GET" && req.method !== "HEAD") {
    if (failWrites) return req.socket.destroy();
    const body = await read(req);
    if (req.method === "DELETE") {
      db[table] = rows.filter((row) => !matches(row, params));
      return send(204);
    }
    if (req.method === "PATCH") {
      rows.filter((row) => matches(row, params)).forEach((row) => Object.assign(row, body));
      return send(204);
    }
    const keys = url.searchParams.get("on_conflict")?.split(",") ?? [];
    const saved = [body].flat().map((item) => {
      const existing = keys.length ? rows.find((row) => keys.every((k) => row[k] === item[k])) : null;
      const joined = { fights: db.fights.find((f) => f.id === item.fight_id), profiles: { nickname: "Tester" } };
      if (existing) return Object.assign(existing, item);
      const row = { id: `new-${rows.length}`, points: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...joined, ...item };
      rows.push(row);
      if (table === "event_comments") row.event_comment_reactions ??= [];
      if (table === "event_comment_reactions") db.event_comments.find((c) => c.id === row.comment_id)?.event_comment_reactions.push(row);
      if (table === "chat_poll_votes") db.chat_polls.find((p) => p.id === row.poll_id)?.chat_poll_votes.push(row);
      return row;
    });
    return send(201, single ? saved[0] : saved);
  }

  const found = sort(rows.filter((row) => matches(row, params)), url.searchParams.get("order"));
  const offset = Number(url.searchParams.get("offset") ?? 0);
  const page = found.slice(offset, offset + Number(url.searchParams.get("limit") ?? 1000));
  const range = { "content-range": `${offset}-${offset + page.length - 1}/${found.length}` };
  if (!single) return send(200, page, range);
  return page.length === 1 ? send(200, page[0]) : send(406, { code: "PGRST116", details: `The result contains ${page.length} rows`, message: "not one row" });
}).listen(PORT, () => console.log(`mock supabase on ${PORT}`));
