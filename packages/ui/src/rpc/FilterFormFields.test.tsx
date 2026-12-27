import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ParameterGrid } from "./FilterFormFields";

describe("ParameterGrid bounded filters", () => {
  it("renders number and duration filters as editable bounded controls", () => {
    const changeElapsed = vi.fn();
    render(
      <ParameterGrid
        autoSubmit
        isSubmitting={false}
        submitLabel="Run"
        submittingLabel="Running"
        filters={[
          {
            key: "amount",
            kind: "number",
            label: "Amount",
            unit: "USD",
            value: { min: "100", minOperator: ">" },
            onChange: vi.fn(),
          },
          {
            key: "elapsed",
            kind: "duration",
            label: "Elapsed",
            unit: "ms",
            value: { max: "2", maxOperator: "<=", maxUnit: "m" },
            onChange: changeElapsed,
          },
        ]}
      />,
    );

    expect(screen.getByLabelText("Amount minimum")).toHaveValue(100);
    expect(screen.getAllByText("USD")).toHaveLength(2);
    const maximum = screen.getByLabelText("Elapsed maximum");
    expect(maximum).toHaveValue("2m");
    fireEvent.change(maximum, { target: { value: "30s" } });
    fireEvent.blur(maximum);
    expect(changeElapsed).toHaveBeenCalledWith({ max: "30", maxOperator: "<=", maxUnit: "s" });
  });
});
