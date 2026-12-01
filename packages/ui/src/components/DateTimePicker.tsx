import { forwardRef } from "react";
import { DATE_TIME_PICKER_DATE_MATH_PRESETS } from "./date-math";
import { DateInputField, type DateFieldProps } from "./date-input-field";

export type DateTimePickerProps = DateFieldProps;

export const DateTimePicker = forwardRef<HTMLInputElement, DateTimePickerProps>(
  (
    {
      openButtonLabel = "Open time picker",
      dateMathPresets = DATE_TIME_PICKER_DATE_MATH_PRESETS,
      ...props
    },
    ref,
  ) => (
    <DateInputField
      {...props}
      ref={ref}
      openButtonLabel={openButtonLabel}
      dateMathPresets={dateMathPresets}
      withTime
    />
  ),
);

DateTimePicker.displayName = "DateTimePicker";
