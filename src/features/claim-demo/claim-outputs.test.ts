import { expect, test } from "bun:test";
import { cardImages } from "./claim-outputs";
import type { Worker } from "./types";

test("a failed original card prevents a bundle from silently omitting that card", async () => {
  const worker: Worker = { id: "card", name: "Original card", code: "PC-121", category: "", address: "", flags: [], days: [], site: "", preview: "blob:unavailable", isPdf: false, fileName: "source.pdf" };
  // No Image decoder in this runtime: the source cannot be included.
  await expect(cardImages([worker])).rejects.toThrow("Could not include an original time card");
});