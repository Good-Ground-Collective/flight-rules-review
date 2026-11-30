import { z } from "zod";

/**
 * The newline-delimited JSON that `claude -p --output-format stream-json` prints, as the array of messages the
 * execution transcript holds. A line that is not JSON (the tail of a session interrupted mid-line) is dropped.
 */
export const StreamTranscriptSchema = z.string().transform((text) =>
  text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .flatMap((line): unknown[] => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    }),
);
