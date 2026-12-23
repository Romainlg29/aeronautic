import { expect, it } from "vitest";

it("fails, to see that a failed parallel step fails the job", () => {
  expect(1).toBe(2);
});
