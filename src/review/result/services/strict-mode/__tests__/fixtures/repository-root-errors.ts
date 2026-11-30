import { z } from "zod";

const RepositoryRootNotFoundErrorPropsSchema = z.object({
  startDirectory: z.string(),
});
export type RepositoryRootNotFoundErrorProps = z.input<typeof RepositoryRootNotFoundErrorPropsSchema>;

/** No directory from the starting one up to the filesystem root holds a `package.json`. */
export class RepositoryRootNotFoundError extends Error {
  readonly startDirectory: string;

  constructor(props: RepositoryRootNotFoundErrorProps) {
    const { startDirectory } = RepositoryRootNotFoundErrorPropsSchema.parse(props);
    super(`no package.json found in ${startDirectory} or any parent directory`);
    this.name = "RepositoryRootNotFoundError";
    this.startDirectory = startDirectory;
  }
}
