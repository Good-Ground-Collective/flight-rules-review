import { ActionReviewPoster } from "#src/action-steps/services/review-posting/review-poster.js";
import { ProcessActionEnvironment } from "#src/config/services/action-environment/action-environment.js";

process.exit(await new ActionReviewPoster({ environment: new ProcessActionEnvironment() }).run());
