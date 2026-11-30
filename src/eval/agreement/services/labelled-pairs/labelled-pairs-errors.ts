import { z } from "zod";

const UnlabelledPairsErrorPropsSchema = z.object({ path: z.string(), pairIds: z.array(z.string()).min(1) });
export type UnlabelledPairsErrorProps = z.input<typeof UnlabelledPairsErrorPropsSchema>;

/** The labels file still has pairs no human has answered, so no agreement can be measured on it. */
export class UnlabelledPairsError extends Error {
  readonly pairIds: string[];

  constructor(props: UnlabelledPairsErrorProps) {
    const { path, pairIds } = UnlabelledPairsErrorPropsSchema.parse(props);
    super(`${pairIds.length} pairs in ${path} are unlabelled: ${pairIds.join(", ")}`);
    this.name = "UnlabelledPairsError";
    this.pairIds = pairIds;
  }
}
