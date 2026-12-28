// Runs before every build (npm "prebuild"). A production build with a missing or malformed variable
// stops here, so the version that is already online keeps working. Prints names, never values.
import { checkEnv } from "../src/lib/env.ts";

const { production, problems } = checkEnv();
if (problems.length) {
  console.log(
    `Environment (${process.env.APP_ENV ?? "APP_ENV not set"}), ${problems.length} problem(s):`,
  );
  for (const p of problems) console.log(`  - ${p}`);
}
if (production && problems.length) {
  console.error("Refusing to build production. See .env.example.");
  process.exit(1);
}
