import { vi } from "vitest";
import { GatherInputSchema, PostInputSchema } from "#src/config/schemas/action-inputs/action-input-schemas.js";

/** Replaces the action's input variables in `process.env` so a runner's real values never reach a test. */
export class ActionEnvStub {
  /** Unsets every variable either input schema reads, then sets `values`; undo with `vi.unstubAllEnvs()`. */
  apply(values: Record<string, string>): void {
    const keys = new Set([...Object.keys(GatherInputSchema.shape), ...Object.keys(PostInputSchema.shape)]);
    for (const key of keys) vi.stubEnv(key, undefined);
    for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
  }
}

export const actionEnvStub = new ActionEnvStub();
