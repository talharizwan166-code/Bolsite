import { describe, expect, it } from "vitest";
import { commonPrefix } from "@/components/renderer/Typed";

describe("typewriter", () => {
  it("only retypes the part of the text that changed", () => {
    expect(commonPrefix("Fresh Bakes", "Fresh Breads")).toBe(7);
    expect(commonPrefix("", "abc")).toBe(0);
    expect(commonPrefix("same", "same")).toBe(4);
  });
});
