/** The newest branches, tags and open pull requests a ref picker lists before "Show more"; a search reaches every ref. */
export const GIT_REF_GROUP_LIMITS = [
  { group: "Branches", limit: 50, plural: "branches" },
  { group: "Tags", limit: 10, plural: "tags" },
  { group: "Pull requests", limit: 20, plural: "pull requests" },
] as const;
