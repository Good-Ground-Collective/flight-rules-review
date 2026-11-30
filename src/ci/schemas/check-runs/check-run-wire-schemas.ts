import { z } from "zod";

export const CheckRunWireSchema = z
  .object({
    id: z.number(),
    name: z.string(),
    status: z.string(),
    conclusion: z.string().nullable(),
    html_url: z.string().nullable(),
    details_url: z.string().nullable(),
    completed_at: z.string().nullable(),
    app: z.object({ slug: z.string() }).nullable(),
  })
  .transform((run) => ({
    id: run.id,
    name: run.name,
    status: run.status,
    conclusion: run.conclusion,
    htmlUrl: run.html_url,
    detailsUrl: run.details_url,
    completedAt: run.completed_at,
    app: run.app?.slug ?? null,
  }));
export type CheckRun = z.output<typeof CheckRunWireSchema>;

export const CheckRunPageWireSchema = z
  .object({ total_count: z.number(), check_runs: z.array(CheckRunWireSchema) })
  .transform((page) => ({ totalCount: page.total_count, checkRuns: page.check_runs }));

export const CombinedStatusWireSchema = z
  .object({
    state: z.string(),
    total_count: z.number(),
    statuses: z.array(
      z
        .object({ context: z.string(), state: z.string(), description: z.string().nullable(), target_url: z.string().nullable() })
        .transform((status) => ({ context: status.context, state: status.state, description: status.description, targetUrl: status.target_url })),
    ),
  })
  .transform((combined) => ({ state: combined.state, totalCount: combined.total_count, statuses: combined.statuses }));
export type CombinedStatus = z.output<typeof CombinedStatusWireSchema>;
