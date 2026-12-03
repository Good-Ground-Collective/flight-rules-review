import { JsonReviewCodec } from "@good-ground-collective/flight-rules/review";
import type { FlightRulesExtension, ReviewOutcome, ReviewState, StoredFinding } from "@good-ground-collective/flight-rules/review";
import { SUMMARY_MARKER, type InformationalEntry } from "#src/review/state/models/recovered-state/recovered-state.js";
import type { PublishedRecord, StateIndexInput, SummaryInput } from "#src/review/publishing/models/summary-input/summary-input.js";
import { usageLimitNotice } from "#src/review/result/services/usage-limit/usage-limit-notice.js";

export const SUMMARY_BUDGET = 60_000;

/** Writes the single summary comment that tells a pull request where its review stands. */
export interface SummaryRenderer {
  /** The portable state index (contract §6.1). */
  stateIndex(input: StateIndexInput): ReviewState;
  informationalEntries(previous: InformationalEntry[], added: StoredFinding[]): InformationalEntry[];
  /** Renders the summary in the contract §6.1 order, shortening derived sections first. */
  render(input: SummaryInput): string;
}

export class MarkdownSummaryRenderer implements SummaryRenderer {
  private static readonly outcomeAlerts: Record<ReviewOutcome, { kind: string; title: string; fallback: string }> = {
    APPROVED: { kind: "TIP", title: "Approved", fallback: "Nothing blocking is open." },
    CHANGES_NEEDED: { kind: "CAUTION", title: "Changes needed", fallback: "Blocking fixes or questions are open." },
    ESCALATE: { kind: "IMPORTANT", title: "Escalated: a human decision is needed", fallback: "A blocking decision is open." },
    INCOMPLETE: { kind: "WARNING", title: "Incomplete", fallback: "The review did not complete." },
  };

  private readonly codec = new JsonReviewCodec();

  stateIndex(input: StateIndexInput): ReviewState {
    return {
      v: 1,
      schema_revision: 1,
      sha: input.headSha,
      outcome: input.outcome,
      records: [
        ...input.records.map((entry) => ({ id: entry.record.finding.id, status: entry.record.status, location: entry.location })),
        ...(input.unrecovered ?? []).filter((entry) => !input.records.some((rec) => rec.record.finding.id === entry.id)),
        ...input.informational,
      ],
    };
  }

  informationalEntries(previous: InformationalEntry[], added: StoredFinding[]): InformationalEntry[] {
    const seen = new Set(previous.map((entry) => entry.fingerprint));
    const entries = [...previous];
    for (const finding of added) {
      const fingerprint = this.codec.fingerprint(finding);
      if (seen.has(fingerprint)) continue;
      seen.add(fingerprint);
      entries.push({ id: finding.id, status: "informational", fingerprint, finding: finding as InformationalEntry["finding"] });
    }
    return entries;
  }

  render(input: SummaryInput): string {
    const marker = this.markerFor(input, input.informational);
    const parts = this.sectionParts(input);
    const ladder: string[][][] = [
      [parts.sections, parts.optional, parts.progress, parts.risk, parts.notesSection, parts.coverage, parts.ensemble, parts.notes],
      [parts.sections, parts.optional.slice(0, 2), parts.progress, parts.risk, parts.coverageSummary],
      [parts.sections, parts.optional.slice(0, 2), parts.risk],
      [parts.sections.slice(0, 1), parts.risk],
      [],
    ];
    for (const rung of ladder) {
      const body = this.compose(parts.head, rung, marker);
      if (body.length <= SUMMARY_BUDGET) return body;
    }

    const compact = input.informational.map(({ id, status, fingerprint }) => ({ id, status, fingerprint }));
    return this.compose(parts.head, [], this.markerFor(input, compact));
  }

  private sectionParts(input: SummaryInput) {
    const open = input.records.filter((entry) => entry.record.status === "open");
    const blocking = open.filter((entry) => entry.record.finding.blocking);
    const optional = open.filter((entry) => !entry.record.finding.blocking);
    return {
      head: this.head(input, blocking.length, optional.length),
      sections: this.blockingSections(blocking),
      optional: this.optionalSection(optional),
      progress: this.progressSection(input),
      risk: input.remainingRisk ? ["### Remaining risk", "", input.remainingRisk] : [],
      notes: input.notes.length > 0 ? [this.fold("Reconciliation notes", input.notes.map((note) => `- ${note}`).join("\n"))] : [],
      coverage: this.coverageSection(input, true),
      coverageSummary: this.coverageSection(input, false),
      ensemble: this.ensembleSection(input),
      notesSection: this.praiseSection(input),
    };
  }

  private head(input: SummaryInput, blockingCount: number, optionalCount: number): string[] {
    const alert = MarkdownSummaryRenderer.outcomeAlerts[input.outcome];
    const problemList = input.problems.map((problem) => `- ${problem}`).join("\n> ");
    const usageLimit = input.outcome === "INCOMPLETE" ? input.usageLimit : undefined;
    const title = usageLimit === undefined ? alert.title : usageLimitNotice.title;
    const reason =
      usageLimit !== undefined
        ? [...usageLimitNotice.render(usageLimit, input.runUrl), ...(input.problems.length > 0 ? ["", "Also:", problemList] : [])].join("\n> ")
        : input.outcome === "INCOMPLETE"
          ? `${input.problems.length > 0 ? problemList : alert.fallback}\n>\n> Re-run the review workflow after fixing the cause. Open findings below still stand.`
          : (input.outcomeReason ?? alert.fallback);

    const head = [
      SUMMARY_MARKER,
      "## flight-rules review",
      "",
      `> [!${alert.kind}]\n> **${title}.** ${input.outcome === "INCOMPLETE" ? "\n> " : ""}${reason}`,
      "",
      `Reviewed \`${input.headSha.slice(0, 7)}\` in strict comprehensive mode · ${blockingCount} blocking · ${optionalCount} optional${input.model ? ` · ${input.model}` : ""}${input.ensemble ? ` · ${input.ensemble.lensCount} lens pass${input.ensemble.lensCount === 1 ? "" : "es"}` : ""}${input.runUrl ? ` · [run](${input.runUrl})` : ""}`,
    ];
    if (input.reviewSummary) head.push("", input.reviewSummary);
    return head;
  }

  private blockingSections(blocking: PublishedRecord[]): string[] {
    const decisions = blocking.filter((entry) => entry.record.finding.type === "decide");
    const fixes = blocking.filter((entry) => entry.record.finding.type === "fix");
    const questions = blocking.filter((entry) => entry.record.finding.type === "clarify");

    const sections: string[] = [];
    if (decisions.length > 0)
      sections.push(
        "### Decisions needed",
        "",
        ...decisions.map((entry) => {
          const finding = entry.record.finding;
          return `- ${this.link(entry)} ${finding.subject}: owner **${finding.type === "decide" ? finding.decision_owner : ""}**`;
        }),
      );
    if (fixes.length > 0) sections.push(...(sections.length > 0 ? [""] : []), "### Required fixes", "", this.table(fixes));
    if (questions.length > 0) sections.push(...(sections.length > 0 ? [""] : []), "### Open questions", "", this.table(questions));
    return sections;
  }

  private optionalSection(optional: PublishedRecord[]): string[] {
    if (optional.length === 0) return [];

    const counts = new Map<string, number>();
    for (const entry of optional) counts.set(entry.record.finding.label, (counts.get(entry.record.finding.label) ?? 0) + 1);
    return [
      "### Optional improvements",
      "",
      [...counts].map(([label, count]) => `${count} ${label}`).join(" · "),
      "",
      this.fold("Show optional findings", this.table(optional)),
    ];
  }

  private progressSection(input: SummaryInput): string[] {
    if (input.transitions.length === 0) return [];

    return [
      "### Progress since the last pass",
      "",
      ...input.transitions.map(
        (transition) =>
          `- \`${transition.id}\` ${transition.updated && transition.from === transition.to ? "updated" : `${transition.from} → ${transition.to}`}: ${transition.reason}`,
      ),
    ];
  }

  private coverageSection(input: SummaryInput, withFileTable: boolean): string[] {
    const coverage = input.coverage;
    if (!coverage) return [];

    return [
      this.fold(
        `Charter coverage: ${coverage.charterCoverage.charters.join(", ")} · Tier A ${coverage.counts.tierA} · Tier B ${coverage.counts.tierB} · holistic ${coverage.counts.holistic}`,
        [
          `Lint: ${coverage.lint.status}. ${coverage.lint.detail}`,
          input.trustedRef ? `Repository rules read from \`${input.trustedRef.slice(0, 12)}\`.` : "",
          "",
          "| Mandate | Charter | State | Files |",
          "| --- | --- | --- | --- |",
          ...coverage.charterCoverage.mandates.map(
            (mandate) =>
              `| ${mandate.id} | ${mandate.charter} | ${mandate.state} | ${mandate.files.length > 0 ? this.escapeCell(mandate.files.join(", ")) : "none"} |`,
          ),
          ...(input.requireFileCoverage ? this.fileCoverage(coverage, withFileTable) : []),
        ].join("\n"),
      ),
    ];
  }

  private ensembleSection(input: SummaryInput): string[] {
    const { ensemble } = input;
    if (ensemble === undefined) return [];

    const pass = (index: number): string => (index === 0 ? "primary" : `lens ${index}`);
    const merged = ensemble.trace.map((entry) => `- \`${entry.survivor}\` absorbed ${entry.merged.map((key) => `\`${key}\``).join(", ")} (${entry.lens_indexes.map(pass).join(", ")})`);
    return [
      this.fold(
        `Lens passes: ${ensemble.lensCount} · ${ensemble.trace.length} merged finding${ensemble.trace.length === 1 ? "" : "s"}`,
        merged.length > 0 ? merged.join("\n") : "No finding was reported by more than one pass.",
      ),
    ];
  }

  private fileCoverage(coverage: FlightRulesExtension, withFileTable: boolean): string[] {
    const files = coverage.coverage?.files;
    if (files === undefined) return [];

    const count = (...states: string[]): number => files.filter((file) => states.includes(file.state)).length;
    return [
      "",
      `Files: ${count("reviewed")} reviewed · ${count("skipped_generated", "skipped_binary")} skipped · ${count("not_applicable")} not applicable`,
      ...(withFileTable
        ? [
            "",
            "| File | State | Hunks | Note |",
            "| --- | --- | --- | --- |",
            ...files.map((file) => `| ${this.escapeCell(file.path)} | ${file.state} | ${file.hunks_reviewed ?? ""} | ${this.escapeCell(file.note ?? "")} |`),
          ]
        : []),
    ];
  }

  private praiseSection(input: SummaryInput): string[] {
    const informational = input.informational.filter((entry) => entry.finding !== undefined);
    if (informational.length === 0) return [];

    return [
      this.fold(
        `Notes and praise (${informational.length})`,
        informational
          .map((entry) => `- **${entry.finding!.label}:** ${entry.finding!.subject}${entry.finding!.path ? ` (\`${entry.finding!.path}\`)` : ""}`)
          .join("\n"),
      ),
    ];
  }

  private markerFor(input: SummaryInput, entries: InformationalEntry[]): string {
    return this.codec.state(
      this.stateIndex({ headSha: input.headSha, outcome: input.outcome, records: input.records, informational: entries, unrecovered: input.unrecovered }),
    );
  }

  private compose(head: string[], parts: string[][], marker: string): string {
    return [head.join("\n"), ...parts.filter((part) => part.length > 0).map((part) => part.join("\n")), marker].join("\n\n");
  }

  private link(entry: PublishedRecord): string {
    return `[\`${entry.record.finding.id}\`](${entry.url})`;
  }

  private line(entry: PublishedRecord): string {
    const finding = entry.record.finding;
    const where = finding.path === "" ? "PR-wide" : `\`${finding.path}${finding.line > 0 ? `:${finding.line}` : ""}\``;
    return `| ${this.link(entry)} | ${finding.label} · ${finding.severity} | ${this.escapeCell(finding.subject)} | ${where} |`;
  }

  private escapeCell(text: string): string {
    return text.replaceAll("|", "\\|").replaceAll("\n", " ");
  }

  private table(entries: PublishedRecord[]): string {
    return ["| Finding | Label | Subject | Where |", "| --- | --- | --- | --- |", ...entries.map((entry) => this.line(entry))].join("\n");
  }

  private fold(title: string, body: string): string {
    return `<details>\n<summary>${title}</summary>\n\n${body}\n\n</details>`;
  }
}

export const summaryRenderer: SummaryRenderer = new MarkdownSummaryRenderer();
