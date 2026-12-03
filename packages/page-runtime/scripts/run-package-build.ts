import { pnpmInvocation, runPackageBuild, publishPackage } from "../src/publication/index.ts";

const usage = "Usage: run-package-build.ts [--publish-only | install | link]";
const args = process.argv.slice(2);
if (args.length > 1 || (args[0] !== undefined && !["--publish-only", "install", "link"].includes(args[0]))) throw new Error(usage);
const publication = args[0] === "--publish-only"
  ? await publishPackage({ libraryDir: process.cwd() })
  : await runPackageBuild({ libraryDir: process.cwd(), ...pnpmInvocation(["run", "build:artifacts"]), runtime: args[0] as "install" | "link" | undefined });
process.stdout.write(`Published ${publication.name}@${publication.version} build ${publication.build}\n`);
