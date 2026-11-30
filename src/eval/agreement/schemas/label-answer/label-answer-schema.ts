import { z } from "zod";

const AnswerWordSchema = z.enum(["y", "n", "skip", "s"]).describe("`s` is short for `skip`.");

/** What a human typed for one pair: `y`, `n` or `skip`, optionally followed by a note. */
export const LabelAnswerSchema = z
  .string()
  .transform((text) => {
    const [word = "", ...note] = text.trim().split(/\s+/);
    return { word: word.toLowerCase(), note: note.join(" ") };
  })
  .pipe(z.object({ word: AnswerWordSchema, note: z.string() }))
  .transform(({ word, note }) => ({ same: word === "y" ? true : word === "n" ? false : null, note }));
export type LabelAnswer = z.output<typeof LabelAnswerSchema>;
