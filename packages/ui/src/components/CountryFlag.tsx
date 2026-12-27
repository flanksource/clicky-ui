import { cn } from "../lib/utils";
import { useFlagImage } from "./country-flags";
import { getCountryOption, isCountryCode } from "./country-options";

export type CountryFlagProps = {
  countryCode: string;
  className?: string;
  decorative?: boolean;
  title?: string;
};

export function CountryFlag({
  countryCode,
  className,
  decorative = false,
  title,
}: CountryFlagProps) {
  if (!isCountryCode(countryCode)) {
    throw new Error(
      `CountryFlag received invalid ISO 3166-1 alpha-2 code "${countryCode}"`,
    );
  }

  const country = getCountryOption(countryCode);
  const image = useFlagImage(countryCode);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      {...(image && {
        viewBox: image.viewBox,
        dangerouslySetInnerHTML: { __html: image.markup },
      })}
      className={cn(
        "h-4 w-6 shrink-0 rounded-[2px] shadow-sm ring-1 ring-black/10",
        className,
      )}
      {...(decorative
        ? { "aria-hidden": true }
        : { "aria-label": title ?? `${country.name} flag`, role: "img" })}
    />
  );
}
