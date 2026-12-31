import type { Doc, Id } from "../convex/_generated/dataModel";
import type { DatabaseReader, DatabaseWriter } from "../convex/_generated/server";
import { createDefaultGroup } from "../convex/lib/groupService";

type Row = {
  _id: string;
  _creationTime: number;
  [key: string]: unknown;
};

type RangeOp = "eq" | "gt" | "gte" | "lt" | "lte";

function fieldValue(row: Row, field: string): unknown {
  return field.split(".").reduce<unknown>(
    (value, part) =>
      value && typeof value === "object"
        ? (value as Record<string, unknown>)[part]
        : undefined,
    row,
  );
}

class QueryStub {
  private filters: Array<{ field: string; op: RangeOp; value: unknown }> = [];

  constructor(private readonly rows: Row[]) {}

  withIndex(
    _name: string,
    builder: (q: Record<RangeOp, (field: string, value: unknown) => unknown>) => void,
  ): QueryStub {
    const collector = {} as Record<RangeOp, (field: string, value: unknown) => unknown>;
    for (const op of ["eq", "gt", "gte", "lt", "lte"] as const) {
      collector[op] = (field: string, value: unknown) => {
        this.filters.push({ field, op, value });
        return collector;
      };
    }
    builder(collector);
    return this;
  }

  collect(): Row[] {
    return this.rows.filter((row) =>
      this.filters.every(({ field, op, value }) => {
        const actual = fieldValue(row, field);
        if (op === "eq") return actual === value;
        if (typeof actual !== "number" || typeof value !== "number") return false;
        if (op === "gt") return actual > value;
        if (op === "gte") return actual >= value;
        if (op === "lt") return actual < value;
        return actual <= value;
      }),
    );
  }

  take(count: number): Row[] {
    return this.collect().slice(0, count);
  }

  paginate(options: { cursor: string | null; numItems: number }): {
    page: Row[];
    isDone: boolean;
    continueCursor: string;
  } {
    const start = options.cursor ? Number(options.cursor) : 0;
    const rows = this.collect();
    const page = rows.slice(start, start + options.numItems);
    const next = start + page.length;
    return {
      page,
      isDone: next >= rows.length,
      continueCursor: String(next),
    };
  }

  first(): Row | null {
    return this.collect()[0] ?? null;
  }

  unique(): Row | null {
    const rows = this.collect();
    if (rows.length > 1) throw new Error("Expected at most one row");
    return rows[0] ?? null;
  }
}

export class FakeDb {
  private readonly rows = new Map<string, Row>();
  private counter = 0;

  all(table: string): Row[] {
    return Array.from(this.rows.values()).filter((row) => row._id.startsWith(`${table}-`));
  }

  async get(id: string): Promise<Row | null> {
    return this.rows.get(id) ?? null;
  }

  async insert(table: string, value: Record<string, unknown>): Promise<string> {
    this.counter += 1;
    const id = `${table}-${this.counter}`;
    this.rows.set(id, {
      ...value,
      _id: id,
      _creationTime: this.counter,
    });
    return id;
  }

  /** Test-only insert with a stable id, for fixture users with Clerk-style ids. */
  seed(table: string, id: string, value: Record<string, unknown>): void {
    this.counter += 1;
    this.rows.set(id, {
      ...value,
      _id: id,
      _creationTime: this.counter,
    });
  }

  async patch(id: string, value: Record<string, unknown>): Promise<void> {
    const row = this.rows.get(id);
    if (!row) throw new Error(`No row ${id}`);
    const next = { ...row };
    for (const [key, field] of Object.entries(value)) {
      if (field === undefined) delete next[key];
      else next[key] = field;
    }
    this.rows.set(id, next);
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }

  query(table: string): QueryStub {
    return new QueryStub(this.all(table));
  }

  asWriter(): DatabaseWriter {
    return this as unknown as DatabaseWriter;
  }

  asReader(): DatabaseReader {
    return this as unknown as DatabaseReader;
  }
}

export function fakeDb(): FakeDb {
  return new FakeDb();
}

/** Every test user is provisioned the same way as `users.upsert`. */
export async function seedUser(
  db: FakeDb,
  userId: Id<"users">,
  input: { email?: string; role?: Doc<"users">["role"]; name?: string } = {},
): Promise<{ user: Doc<"users">; group: Doc<"spaces"> }> {
  const writer = db.asWriter();
  db.seed("users", String(userId), {
    tokenIdentifier: `test|${String(userId)}`,
    name: input.name,
    email: input.email,
    role: input.role ?? "user",
    activityOnTasks: "others",
  });
  const group = await createDefaultGroup(writer, userId, 1);
  const user = await db.get(userId);
  if (!user) throw new Error("User not found");
  return {
    user: user as unknown as Doc<"users">,
    group,
  };
}
