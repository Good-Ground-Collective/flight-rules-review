/** Execution-file shapes claude-code-action records when Claude refuses a session at a usage limit. */
export class LimitedTranscripts {
  readonly resetsAtSeconds = 1_764_486_000;

  /** Event, assistant error and errored result, as the SDK emits them for a rejected subscription. */
  withEvent(rateLimitType = "five_hour"): unknown[] {
    return [
      { type: "system", subtype: "init", model: "claude-opus-5-5" },
      { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: this.resetsAtSeconds, rateLimitType } },
      { type: "assistant", error: "rate_limit", message: { content: [{ type: "text", text: "You've hit your limit · resets 7am (UTC)" }] } },
      this.result("You've hit your limit · resets 7am (UTC)"),
    ];
  }

  /** No event: only the CLI's wording in the result text. */
  textOnly(text = "You've hit your limit · resets 7am (UTC)"): unknown[] {
    return [{ type: "system", subtype: "init" }, this.result(text)];
  }

  result(text: string | undefined): Record<string, unknown> {
    return { type: "result", subtype: "success", is_error: true, num_turns: 1, total_cost_usd: 0, ...(text === undefined ? {} : { result: text }) };
  }
}
