import { expect, it } from "vitest";
import { sampledQuery } from "./catalogPreview";

it("samples a picked table through its bounded preview until the query is edited", () => {
  const picked = { query: "SELECT * FROM t LIMIT 100", profileQuery: "SELECT * FROM t" };
  expect(sampledQuery("SELECT * FROM t", picked)).toBe("SELECT * FROM t LIMIT 100");
  expect(sampledQuery("SELECT * FROM t WHERE a = 1", picked)).toBe("SELECT * FROM t WHERE a = 1");
  expect(sampledQuery("SELECT 1", undefined)).toBe("SELECT 1");
});
