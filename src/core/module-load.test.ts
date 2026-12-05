import { expect, test } from "bun:test";
import { isModuleLoadError, loadClientModule } from "./module-load";

test("a failed published PDF reader gets one fresh same-origin module request", async () => {
  let retried = "";
  const result = await loadClientModule(async () => { throw new TypeError("Failed to fetch dynamically imported module: https://bsmhr.lovable.app/assets/es-3wMHzvhg.js"); }, async url => { retried = url; return "reader"; }, "https://bsmhr.lovable.app");
  expect(result).toBe("reader");
  expect(retried).toBe("https://bsmhr.lovable.app/assets/es-3wMHzvhg.js?module-retry=1");
});
test("module recovery never retries OCR failures or another origin", async () => {
  let attempts = 0;
  for (const message of ["Gemini timeout", "Failed to fetch dynamically imported module: https://other.example/assets/reader.js"]) {
    await expect(loadClientModule(async () => { throw new Error(message); }, async () => { attempts++; return "unexpected"; }, "https://bsmhr.lovable.app")).rejects.toThrow(message);
  }
  expect(attempts).toBe(0);
  expect(isModuleLoadError("Importing a module script failed")).toBe(true);
});
test("a second loading failure stops instead of looping or reloading", async () => {
  let attempts = 0;
  await expect(loadClientModule(async () => { throw new Error("Failed to fetch dynamically imported module: https://bsmhr.lovable.app/assets/reader.js"); }, async () => { attempts++; throw new Error("Still unavailable"); }, "https://bsmhr.lovable.app")).rejects.toThrow("Still unavailable");
  expect(attempts).toBe(1);
});