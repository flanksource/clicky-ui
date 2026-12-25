import { useEffect, useMemo, useState } from "react";
import { WorkspaceAccessDialog, workspaceAccessClient } from "@flanksource/clicky-ui/components";
import { Button, ActionError, DOCUMENT_ANCHOR } from "@flanksource/clicky-ui";
import { usePromptRuns } from "../prompt-runs/PromptRunsProvider";
import { DOCUMENTS_REFRESH_EVENT } from "../navigation/refresh";
import { GAVEL_ROUTE } from "../routes";
import type { RepositoryMenuActions } from "../navigation/menus";
import { useRepositoryCatalog } from "./catalog";
import {
  RepositoryFolderSettings,
  RepositoryPicker,
} from "./RepositoryDialogs";
import type { DocumentRepository } from "./types";
import { OpenRepositoryDocument } from "./OpenRepositoryDocument";
import { useWorkspaceFileEvents } from "./useWorkspaceFileEvents";

const requestDocumentsRefresh = () => window.dispatchEvent(new Event(DOCUMENTS_REFRESH_EVENT));
const workspaceAccess = workspaceAccessClient(`${GAVEL_ROUTE}/api/workspace/access`);

/**
 * The repository side of the sidebar that is not the tree: the add/refresh controls, the dialogs
 * the folder context menus open, and the actions behind those menus. The tree itself comes from
 * `useNavigationTree`.
 */
export function useRepositoryNavigation({
  pageHref,
}: {
  pageHref: (id: string) => string;
}) {
  const catalog = useRepositoryCatalog();
  const { openPrompt } = usePromptRuns();
  const [picker, setPicker] = useState(false);
  const [access, setAccess] = useState(false);
  const [accessError, setAccessError] = useState("");
  useEffect(() => {
    // The stream opens by sending the current state, which is what was just loaded anyway.
    let initial = true;
    return workspaceAccess.subscribe(() => {
      setAccessError("");
      if (initial) {
        initial = false;
        return;
      }
      requestDocumentsRefresh();
      void catalog.refresh();
    }, cause => {
      initial = false;
      setAccessError(cause.message);
    });
  }, []);
  const filesUnavailable = useWorkspaceFileEvents(catalog.repositories);
  const [openDocument, setOpenDocument] = useState<DocumentRepository>();
  const [settings, setSettings] = useState<{
    repository: DocumentRepository;
    path: string;
  }>();

  const actions = useMemo<RepositoryMenuActions>(() => {
    const repositoryById = (id: string) => {
      const repository = catalog.repositories.find((repo) => repo.id === id);
      if (!repository) throw new Error(`Repository ${id} is not in the loaded repository list`);
      return repository;
    };
    return {
      refresh: requestDocumentsRefresh,
      review: ({ id, path }) => {
        const repository = repositoryById(id);
        openPrompt({
          page: `folder:${id}/${path}`,
          anchor: DOCUMENT_ANCHOR,
          element: Promise.resolve({ source: `${repository.root}/${path}`, html: "<section>Folder Markdown review</section>" }),
        });
      },
      openMarkdown: (id) => setOpenDocument(repositoryById(id)),
      editRules: ({ id, path }) => setSettings({ repository: repositoryById(id), path }),
    };
  }, [catalog.repositories, openPrompt]);

  return {
    actions,
    controls: (
      <div>
        <div className="flex gap-2 p-2">
          <Button size="sm" variant="outline" onClick={() => setPicker(true)}>
            Add repository
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAccess(true)}>Workspace access…</Button>
          <Button size="sm" variant="ghost" onClick={() => { requestDocumentsRefresh(); void catalog.refresh(); }}>
            Refresh
          </Button>
        </div>
        {filesUnavailable && <p role="status" className="px-2 pb-1 text-xs text-muted-foreground">Live file updates unavailable. Use Refresh to see changes on disk.</p>}
        {(catalog.error || accessError) && (
          <ActionError title="Repository review unavailable" error={catalog.error ?? accessError} context={[["Operation", "Load repository review"]]} className="mx-2 rounded-md bg-background text-xs text-foreground" />
        )}
      </div>
    ),
    dialogs: (
      <>
        {access && <WorkspaceAccessDialog client={workspaceAccess} initialPath={catalog.repositories[0]?.root ?? ""} onClose={() => setAccess(false)} onChanged={() => { requestDocumentsRefresh(); void catalog.refresh(); }} />}
        {picker && <RepositoryPicker onClose={() => setPicker(false)} />}
        {settings && (
          <RepositoryFolderSettings
            {...settings}
            onClose={() => setSettings(undefined)}
          />
        )}
        {openDocument && (
          <OpenRepositoryDocument
            repository={openDocument}
            pageHref={pageHref}
            onClose={() => setOpenDocument(undefined)}
          />
        )}
      </>
    ),
  };
}
