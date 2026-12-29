import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { Modal } from "./Modal";
import { ModalProvider } from "./ModalProvider";
import { ToastProvider } from "./Toast";
import {
  useModal,
  type HostedModalProps,
  type ModalFormDefinition,
  type ModalSubmissionResult,
} from "./modal-context";

type Result = ModalSubmissionResult<string>;
const request = vi.fn<() => Promise<Result>>();
const undo = vi.fn();
const caught = vi.fn<(error: unknown) => void>();

function LineForm({ modalProps, initialDraft, submit }: HostedModalProps) {
  const [account, setAccount] = useState(String(initialDraft.account));
  return (
    <Modal {...modalProps}>
      <input aria-label="Account" value={account} onChange={(event) => setAccount(event.target.value)} />
      <button
        type="button"
        onClick={() =>
          void submit({
            draft: { account },
            request,
            toast: {
              pending: `Posting to ${account}…`,
              success: (value: string) => ({
                message: `Posted to ${value}`,
                tone: "success",
                action: { label: "Undo", onClick: undo },
              }),
            },
          }).catch(caught)
        }
      >
        Post
      </button>
    </Modal>
  );
}

const forms = {
  line: { title: "Code this line", Form: LineForm },
} satisfies Record<string, ModalFormDefinition>;

function Page() {
  const { openModal } = useModal();
  return (
    <button type="button" onClick={() => openModal("line", { account: "5200" })}>
      Open
    </button>
  );
}

const hosted = (
  <ModalProvider scope="test" forms={forms}>
    <Page />
  </ModalProvider>
);

function post(account: string) {
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByRole("textbox"), { target: { value: account } });
  fireEvent.click(dialog.getByRole("button", { name: "Post" }));
}

beforeEach(() => {
  request.mockReset();
  undo.mockReset();
  caught.mockReset();
});

it("turns the dialog into a toast that becomes the result", async () => {
  const answer = Promise.withResolvers<Result>();
  request.mockReturnValueOnce(answer.promise);
  render(<ToastProvider>{hosted}</ToastProvider>);
  post("5210");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getAllByRole("status")).toHaveLength(1);
  expect(screen.getByRole("status")).toHaveTextContent("Posting to 5210…");
  expect(document.querySelector("[data-slot=modal-submission-card]")).toBeNull();

  await act(async () => answer.resolve({ status: "success", value: "5210 Fuel" }));
  expect(screen.getAllByRole("status")).toHaveLength(1);
  expect(screen.getByRole("status")).toHaveTextContent("Posted to 5210 Fuel");
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(undo).toHaveBeenCalledTimes(1);
});

it("reopens the refused dialog with its values, over the one opened since", async () => {
  const answer = Promise.withResolvers<Result>();
  request.mockReturnValueOnce(answer.promise);
  render(<ToastProvider>{hosted}</ToastProvider>);
  post("5210");
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  await act(async () => answer.resolve({ status: "rejected", error: "the year is closed" }));

  const dialogs = screen.getAllByRole("dialog");
  const refused = dialogs.find((dialog) => within(dialog).queryByRole("alert"))!;
  expect(within(refused).getByRole("alert")).toHaveTextContent("the year is closed");
  expect(within(refused).getByRole("textbox")).toHaveValue("5210");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  const layer = (dialog: HTMLElement) => Number(dialog.parentElement!.style.zIndex);
  expect(layer(refused)).toBe(Math.max(...dialogs.map(layer)));
  expect(new Set(dialogs.map(layer)).size).toBe(2);
});

it("says in a toast that a save failed when its provider is gone", async () => {
  const answer = Promise.withResolvers<Result>();
  request.mockReturnValueOnce(answer.promise);
  const view = render(<ToastProvider>{hosted}</ToastProvider>);
  post("5210");
  view.rerender(<ToastProvider>Signed out</ToastProvider>);
  await act(async () => answer.resolve({ status: "rejected", error: "the year is closed" }));
  expect(screen.getByRole("alert")).toHaveTextContent("the year is closed");
});

it("refuses a toast submission without a ToastProvider", async () => {
  render(hosted);
  post("5210");
  await act(async () => {});
  expect(String(caught.mock.calls[0]?.[0])).toMatch(/ToastProvider/);
  expect(request).not.toHaveBeenCalled();
});
