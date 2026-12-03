import { z } from "zod";

export const ReviewLensSchema = z.enum(["correctness", "design", "testing"]);
export type ReviewLens = z.infer<typeof ReviewLensSchema>;
