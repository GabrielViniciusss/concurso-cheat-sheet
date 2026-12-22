import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));
const { jsonSchemaOf } = await import("./index");

describe("jsonSchemaOf", () => {
  it("keeps the shape and drops the limits the provider cannot serve", () => {
    const schema = jsonSchemaOf(
      z.object({
        name: z.string().max(10).describe("Nome"),
        date: z.string().regex(/^\d{4}$/).nullable(),
        n: z.number().int().min(1).max(5),
        list: z.array(z.object({ minimum: z.string() })).max(3),
        kind: z.enum(["a", "b"]),
      }),
    );
    const text = JSON.stringify(schema);
    expect(text).not.toMatch(/maxLength|pattern|"maximum"|maxItems|\$schema/);
    expect(schema).toMatchObject({
      type: "object",
      required: ["name", "date", "n", "list", "kind"],
      properties: { name: { type: "string", description: "Nome" }, kind: { enum: ["a", "b"] } },
    });
    // A property called "minimum" is data, not a limit.
    expect(JSON.stringify((schema.properties as Record<string, unknown>).list)).toContain('"minimum"');
  });
});
