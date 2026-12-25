// What a host needs to resolve a page's project before any frame exists. `./sw` adds the router and
// the module compiler (MDX, sucrase), which only the service worker and build tools run.
export { resolvePage, checkPeers, esmEntries, allowsDependency, DependencyPolicyError, type ResolveOptions } from "./sw/resolver.ts";
export { validateVersionRange, chooseVersion, satisfiesVersion } from "./sw/versions.ts";
export { composeFragments, resolveSpecifier } from "./sw/composition.ts";
export { validateProfile, validateDependencies, validatePolicy, permitsNetwork } from "./sw/profile.ts";
