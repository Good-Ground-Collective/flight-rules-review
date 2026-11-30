import { z } from "zod";

const UnsupportedPassesErrorPropsSchema = z.object({ passes: z.number() });
export type UnsupportedPassesErrorProps = z.input<typeof UnsupportedPassesErrorPropsSchema>;

/** More review passes were requested than the review action performs. */
export class UnsupportedPassesError extends Error {
  constructor(props: UnsupportedPassesErrorProps) {
    const { passes } = UnsupportedPassesErrorPropsSchema.parse(props);
    super(`${passes} passes requested but the review action runs one; passes above 1 need lens passes, which it does not have yet`);
    this.name = "UnsupportedPassesError";
  }
}
