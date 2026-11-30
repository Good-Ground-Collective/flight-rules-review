import { ActionReviewContextGatherer } from "#src/action-steps/services/context-gathering/review-context-gatherer.js";
import { ProcessActionEnvironment } from "#src/config/services/action-environment/action-environment.js";

process.exit(await new ActionReviewContextGatherer({ environment: new ProcessActionEnvironment() }).run());
