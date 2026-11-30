import { z } from "zod";

const UnexpectedFakeCallErrorPropsSchema = z.object({
  call: z.string(),
});
export type UnexpectedFakeCallErrorProps = z.input<typeof UnexpectedFakeCallErrorPropsSchema>;

/** A fake GitHub client was asked for a call that no test expects it to answer. */
export class UnexpectedFakeCallError extends Error {
  readonly call: string;

  constructor(props: UnexpectedFakeCallErrorProps) {
    const { call } = UnexpectedFakeCallErrorPropsSchema.parse(props);
    super(`unexpected ${call}`);
    this.name = "UnexpectedFakeCallError";
    this.call = call;
  }
}
