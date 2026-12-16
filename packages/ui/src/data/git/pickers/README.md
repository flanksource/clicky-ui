# Git pickers

Branch menus group slash-separated names into folders and hide the leading folders shared by all loaded branches. Use Left and Right to navigate folders and Enter to toggle a folder or select a branch. Search shows full branch names across all loaded pages. Clearing search restores the tree. Tags stay flat and selected branches keep their full names.

Controlled Git connection, repository, branch, ref, commit, pipeline, execution and file controls use the shared Combobox. Branch values remain qualified (`refs/heads/main`), commit values retain the full SHA, and selected commits display their short SHA with author and date metadata. The OIPA iconography reference pickers provide the visual baseline.

Menus prefer a 720px width while closed controls retain their layout width. Near a viewport edge, menus shift and shrink to stay visible; mobile menus use the available viewport width. Names and metadata share a single row, with full details available in the option tooltip. Metadata remains searchable. The underlying Combobox exposes `menuWidth` for a preferred popup width and per-option `descriptionLayout: "inline"` for this presentation; its default description layout remains stacked.

Import the controls and types from `@flanksource/clicky-ui`. `GitPickersDemo.tsx` is a runnable client-backed example in Storybook under Data/GitPickers and in the kitchen sink under Git pickers.

`GitSourcePicker` and `GitFilePicker` list repositories from every catalog connection in one Repository field, grouped by connection name. Selecting a repository selects its connection and qualified default branch together. Pinned Git connections emit an empty repository argument. Provider failures appear with a retry action while repositories from successful connections remain available. Set `branchesOnly` on `GitSourcePicker` to offer target branches without tags or custom commit refs.

```tsx
const [value, setValue] = useState<GitFileValue>({
  connection: "example", repo: "acme/rules", ref: "refs/heads/main", path: "", sha: "",
});
return <GitFilePicker client={client} value={value} onChange={setValue} accept={[".xlsx"]} />;
```

`client` implements `GitPickerClient`: connection, repository, ref and file discovery are required; commit, pipeline and execution discovery are optional capabilities. Requests receive an AbortSignal. File discovery returns paths plus the resolved full commit SHA. Persist the emitted `GitFileValue`, including SHA, and submit that SHA for subsequent file reads.

Standalone controls accept `value`, `onChange` and either `items` or `load`. `load` receives `signal` and optional `cursor`, and returns `{ items, nextCursor }`; the control provides retry and load-more actions. Change `scope` when parent selection changes so pending requests are cancelled and old pages are discarded. `label`, `help`, `disabled`, `loading`, `error` and `size` customize the shared field presentation; `showLabel={false}` keeps `label` for screen readers only, for a form row that already draws the field's label. Consumers own dependent values: clear execution when pipeline changes, and clear repository/ref/file when their parent changes. The composed source and file pickers perform these resets themselves.

For Go-backed consumers, `commons-db/git/httpapi` supplies the handlers and OpenAPI contract, and `commons-db/git/browse` owns catalog resolution and immutable file reads. Inject authorization and connection resolution; never send provider credentials to a browser. Azure DevOps and GitHub implement the optional pipeline capability. Other provider types return an explicit unsupported-capability error.
