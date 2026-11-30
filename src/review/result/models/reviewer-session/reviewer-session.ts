/** The only tools the reviewer session may use: it reads the context directory and the checkout and nothing else. */
export const REVIEWER_ALLOWED_TOOLS: readonly string[] = ["Read", "Glob", "Grep"];

/** Tools denied to the reviewer session explicitly, so a wider default can never grant a shell, a write or network access. */
export const REVIEWER_DISALLOWED_TOOLS: readonly string[] = ["Bash", "Edit", "Write", "NotebookEdit", "WebFetch", "WebSearch", "Task"];
