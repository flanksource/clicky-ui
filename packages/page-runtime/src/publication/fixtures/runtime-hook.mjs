import { appendFileSync } from "node:fs";

// Records which runtime script ran, in the package directory it ran in.
appendFileSync("hook.log", `${process.argv[2]}\n`);
