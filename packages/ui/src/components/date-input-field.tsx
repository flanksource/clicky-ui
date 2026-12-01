import { forwardRef, useRef, type ForwardedRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/utils";
import { isInvalidDateMath, type DateMathProps } from "./date-math";
import { DatePickerMenuButton } from "./date-picker-menu";
import { FieldClearButton, type ClearableFieldProps } from "./field-clear-button";

export type DateFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  // `prefix` is a global HTML attribute typed as string; omit it so our
  // ReactNode adornment prop below is not intersected down to `string & ReactNode`.
  "type" | "value" | "onChange" | "prefix"
> & ClearableFieldProps & DateMathProps & {
  value?: string;
  onChange?: (value: string) => void;
  className?: string;
  inputClassName?: string;
  buttonClassName?: string;
  openButtonLabel?: string;
  /** Trailing in-field adornment, rendered left of the calendar button. */
  suffix?: ReactNode;
  /** Leading in-field adornment, rendered at the left edge of the input. */
  prefix?: ReactNode;
};

export type DateInputFieldProps = DateFieldProps & {
  openButtonLabel: string;
  dateMathPresets: readonly string[];
  withTime: boolean;
};

function useForwardedRef(ref: ForwardedRef<HTMLInputElement>) {
  const localRef = useRef<HTMLInputElement | null>(null);
  const assign = (node: HTMLInputElement | null) => {
    localRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  };
  return { localRef, assign };
}

function inputClasses({
  prefix,
  suffix,
  showClear,
  inputClassName,
}: {
  prefix: ReactNode;
  suffix: ReactNode;
  showClear: boolean;
  inputClassName: string | undefined;
}) {
  return cn(
    "h-control-h w-full rounded-md border border-input bg-background px-control-px pr-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
    "[&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none",
    prefix && "pl-8",
    inputClassName,
    (showClear || suffix) && "pr-16",
    showClear && suffix && "pr-24",
  );
}

function TrailingAdornments({
  suffix,
  showClear,
  clearLabel,
  onClear,
}: {
  suffix: ReactNode;
  showClear: boolean;
  clearLabel: string | undefined;
  onClear: () => void;
}) {
  return (
    <>
      {suffix && (
        <div className={cn("absolute inset-y-0 flex items-center", showClear ? "right-14" : "right-7")}>{suffix}</div>
      )}
      {showClear && (
        <span className="absolute inset-y-0 right-7 flex items-center">
          <FieldClearButton {...(clearLabel ? { clearLabel } : {})} onClear={onClear} />
        </span>
      )}
    </>
  );
}

export const DateInputField = forwardRef<HTMLInputElement, DateInputFieldProps>(
  (
    {
      value = "",
      onChange,
      className,
      inputClassName,
      buttonClassName,
      openButtonLabel,
      suffix,
      prefix,
      clearable,
      onClear,
      clearLabel,
      dateMath = false,
      dateMathPresets,
      withTime,
      ...props
    },
    ref,
  ) => {
    const { localRef, assign } = useForwardedRef(ref);
    const inactive = props.disabled || props.readOnly;
    const showClear = !!clearable && value !== "" && !inactive;
    const clear = () => {
      if (onClear) onClear();
      else onChange?.("");
      localRef.current?.focus();
    };

    return (
      <div data-jsf-control data-clearable-field className={cn("relative", className)}>
        {prefix && <div className="absolute inset-y-0 left-1.5 flex items-center">{prefix}</div>}
        <input
          {...props}
          ref={assign}
          // Date math needs free text: a native date input cannot hold `now-7d`.
          type={withTime || dateMath ? "text" : "date"}
          value={value}
          {...(dateMath && isInvalidDateMath(value) ? { "aria-invalid": true } : {})}
          className={inputClasses({ prefix, suffix, showClear, inputClassName })}
          onChange={(event) => onChange?.(event.target.value)}
        />
        <TrailingAdornments suffix={suffix} showClear={showClear} clearLabel={clearLabel} onClear={clear} />
        <DatePickerMenuButton
          ariaLabel={openButtonLabel}
          disabled={inactive}
          className={cn(
            "absolute inset-y-0 right-1 inline-flex items-center text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
            buttonClassName,
          )}
          value={value}
          min={withTime ? undefined : props.min}
          max={withTime ? undefined : props.max}
          presets={dateMath ? dateMathPresets : undefined}
          withTime={withTime}
          onSelect={(next) => onChange?.(next)}
        />
      </div>
    );
  },
);

DateInputField.displayName = "DateInputField";
