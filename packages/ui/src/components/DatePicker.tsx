import { forwardRef } from "react";
import { DATE_PICKER_DATE_MATH_PRESETS } from "./date-math";
import { DateInputField, type DateFieldProps } from "./date-input-field";

export type DatePickerProps = DateFieldProps;

export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(
  (
    {
      openButtonLabel = "Open date picker",
      dateMathPresets = DATE_PICKER_DATE_MATH_PRESETS,
      ...props
    },
    ref,
  ) => (
    <DateInputField
      {...props}
      ref={ref}
      openButtonLabel={openButtonLabel}
      dateMathPresets={dateMathPresets}
      withTime={false}
    />
  ),
);

DatePicker.displayName = "DatePicker";
