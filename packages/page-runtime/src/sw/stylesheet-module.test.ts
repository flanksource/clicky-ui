// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { stylesheetModule } from "./module-transform.ts";

afterEach(() => document.head.replaceChildren());

it("preserves the cascade order when stylesheet revisions load out of order", async () => {
  const first = "/src/base.css";
  const second = "/src/overrides.css";
  const load = (path: string) => {
    const module = stylesheetModule("", path).split("export const source")[0];
    return new Function(`${module}return ready;`)() as Promise<CSSStyleSheet>;
  };
  const sheets = () => [...document.head.querySelectorAll("link")];
  const initial = [load(first), load(second)];
  sheets().forEach(link => link.dispatchEvent(new Event("load")));
  await Promise.all(initial);

  const pending = [load(second + "?revision=new"), load(first + "?revision=new")];
  sheets().filter(link => new URL(link.href).searchParams.has("revision"))
    .forEach(link => link.dispatchEvent(new Event("load")));
  await Promise.all(pending);
  expect(sheets().map(link => {
    const url = new URL(link.href);
    return url.pathname + url.search;
  })).toEqual([first + "?revision=new", second + "?revision=new"]);
});
