import { Button } from "@flanksource/clicky-ui";
import { UiRefresh } from "@flanksource/clicky-ui/icons";

/**
 * A page named by the URL that this tab's module list does not have, typically a
 * file written after the tab loaded. Showing another page instead would read as
 * the wrong page having opened.
 */
export function UnknownPage({ page }: { page: string }) {
  return (
    <div className="mx-auto max-w-md space-y-3 p-8 text-center">
      <h1 className="text-lg font-semibold">This page isn't loaded yet</h1>
      <p className="break-all font-mono text-xs">{page}</p>
      <p className="text-sm text-muted-foreground">Reload to pick up pages added since this tab opened. If it is still missing, the file has been moved or deleted.</p>
      <Button size="sm" onClick={() => window.location.reload()}>
        <UiRefresh className="size-4" aria-hidden="true" />
        Reload
      </Button>
    </div>
  );
}
