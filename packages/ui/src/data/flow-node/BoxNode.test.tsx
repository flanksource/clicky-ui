import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BoxNode } from "./BoxNode";

const STRIPE_CLASS = "border-l-orange-600";
const RUNTIME_STRIPE = "rgb(109, 179, 63)";

function renderBox(props: Partial<Parameters<typeof BoxNode>[0]> = {}) {
  const { container } = render(<BoxNode title="ORDERS.REQUEST" {...props} />);
  return container.querySelector<HTMLElement>("[data-box-node]")!;
}

describe("BoxNode", () => {
  it("takes the stripe colour from a plain className and writes no inline style", () => {
    const box = renderBox({ className: STRIPE_CLASS });
    expect({ hasClass: box.classList.contains(STRIPE_CLASS), style: box.getAttribute("style") }).toEqual({ hasClass: true, style: null });
  });

  it("colours the stripe from the standard style prop for runtime colours", () => {
    expect(renderBox({ style: { borderLeftColor: RUNTIME_STRIPE } }).style.borderLeftColor).toBe(RUNTIME_STRIPE);
  });
});
