import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { RouterProvider } from "../rpc/RouterProvider";
import { useMemoryRouter } from "../rpc/router";
import { TabPanel, Tabs, type TabItem } from "./Tabs";

const tabs: TabItem[] = [
  { id: "a", label: "Alpha" },
  { id: "b", label: "Beta", count: 2 },
];

const fourTabs: TabItem[] = [
  { id: "a", label: "Alpha" },
  { id: "b", label: "Beta", disabled: true },
  { id: "c", label: "Gamma" },
  { id: "d", label: "Delta" },
];

function Controlled({ items, initial = "a", idPrefix }: { items: TabItem[]; initial?: string; idPrefix?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <div>
      <Tabs tabs={items} value={value} onChange={setValue} aria-label="Sections" {...(idPrefix ? { idPrefix } : {})} />
      <span data-testid="value">{value}</span>
    </div>
  );
}

describe("Tabs", () => {
  it("marks the active tab and fires onChange when another tab is clicked", () => {
    const onChange = vi.fn();
    render(<Tabs tabs={tabs} value="a" onChange={onChange} />);
    expect(screen.getByRole("tab", { name: /Alpha/ }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: /Beta/ }));
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("does not fire onChange for a disabled tab and exposes it as really disabled", () => {
    const onChange = vi.fn();
    render(
      <Tabs
        tabs={[
          { id: "a", label: "Alpha" },
          { id: "b", label: "Beta", disabled: true },
        ]}
        value="a"
        onChange={onChange}
      />,
    );
    const beta = screen.getByRole("tab", { name: /Beta/ });
    expect(beta).toBeDisabled();
    fireEvent.click(beta);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("renders a labelled tablist whose tabs carry ids and aria-controls when an idPrefix is given", () => {
    render(<Controlled items={tabs} idPrefix="co" />);
    expect(screen.getByRole("tablist", { name: "Sections" })).toBeTruthy();
    const alpha = screen.getByRole("tab", { name: /Alpha/ });
    expect({ id: alpha.id, controls: alpha.getAttribute("aria-controls") }).toEqual({
      id: "co-tab-a",
      controls: "co-panel-a",
    });
  });

  it("pairs TabPanel with its tab through aria-labelledby and renders only the active panel", () => {
    render(
      <div>
        <Tabs tabs={tabs} value="a" onChange={() => {}} idPrefix="co" />
        <TabPanel idPrefix="co" id="a" active>
          First
        </TabPanel>
        <TabPanel idPrefix="co" id="b" active={false}>
          Second
        </TabPanel>
      </div>,
    );
    const panel = screen.getByRole("tabpanel");
    expect({ id: panel.id, labelledBy: panel.getAttribute("aria-labelledby"), text: panel.textContent }).toEqual({
      id: "co-panel-a",
      labelledBy: "co-tab-a",
      text: "First",
    });
    expect(screen.queryByText("Second")).toBeNull();
  });

  it("uses a roving tabindex: only the selected tab is in the tab order", () => {
    render(<Controlled items={fourTabs} initial="c" />);
    expect(screen.getAllByRole("tab").map((tab) => tab.tabIndex)).toEqual([-1, -1, 0, -1]);
  });

  it("puts the first enabled tab in the tab order when nothing is selected", () => {
    render(<Tabs tabs={fourTabs} value="missing" onChange={() => {}} />);
    expect(screen.getAllByRole("tab").map((tab) => tab.tabIndex)).toEqual([0, -1, -1, -1]);
  });

  it("moves selection and focus with ArrowRight/ArrowLeft, skipping disabled tabs and wrapping", () => {
    render(<Controlled items={fourTabs} />);
    const tablist = screen.getByRole("tablist");
    fireEvent.keyDown(screen.getByRole("tab", { name: /Alpha/ }), { key: "ArrowRight" });
    expect(screen.getByTestId("value").textContent).toBe("c");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Gamma/ }));
    fireEvent.keyDown(tablist.querySelector('[aria-selected="true"]')!, { key: "ArrowRight" });
    expect(screen.getByTestId("value").textContent).toBe("d");
    fireEvent.keyDown(tablist.querySelector('[aria-selected="true"]')!, { key: "ArrowRight" });
    expect(screen.getByTestId("value").textContent).toBe("a");
    fireEvent.keyDown(tablist.querySelector('[aria-selected="true"]')!, { key: "ArrowLeft" });
    expect(screen.getByTestId("value").textContent).toBe("d");
  });

  it("jumps to the first and last enabled tab with Home and End", () => {
    render(<Controlled items={fourTabs} initial="c" />);
    fireEvent.keyDown(screen.getByRole("tab", { name: /Gamma/ }), { key: "End" });
    expect(screen.getByTestId("value").textContent).toBe("d");
    fireEvent.keyDown(screen.getByRole("tab", { name: /Delta/ }), { key: "Home" });
    expect(screen.getByTestId("value").textContent).toBe("a");
  });

  it("scrolls horizontally instead of wrapping or clipping when tabs overflow", () => {
    render(<Controlled items={fourTabs} />);
    const tablist = screen.getByRole("tablist");
    expect(tablist.className).toContain("overflow-x-auto");
    expect(tablist.className).toContain("flex-nowrap");
    for (const tab of screen.getAllByRole("tab")) expect(tab.className).toContain("shrink-0");
  });
});

describe("Tabs urlParam", () => {
  function UrlHarness({ initial, items = fourTabs }: { initial: string; items?: TabItem[] }) {
    const adapter = useMemoryRouter(initial);
    return (
      <RouterProvider adapter={adapter}>
        <Tabs tabs={items} urlParam="tab" aria-label="Sections" />
        <span data-testid="search">{adapter.search}</span>
      </RouterProvider>
    );
  }

  it("selects the first enabled tab when the param is absent and leaves the URL clean", () => {
    render(<UrlHarness initial="/p" />);
    expect(screen.getByRole("tab", { name: /Alpha/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("search").textContent).toBe("");
  });

  it("reads the selected tab from the URL and writes it back on click, dropping the default", () => {
    render(<UrlHarness initial="/p?tab=d&x=1" />);
    expect(screen.getByRole("tab", { name: /Delta/ }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: /Gamma/ }));
    expect(screen.getByTestId("search").textContent).toBe("?tab=c&x=1");
    fireEvent.click(screen.getByRole("tab", { name: /Alpha/ }));
    expect(screen.getByTestId("search").textContent).toBe("?x=1");
  });

  it("rejects an unknown tab id in the URL loudly", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<UrlHarness initial="/p?tab=zzz" />)).toThrow(/unknown tab "zzz"/);
  });
});
