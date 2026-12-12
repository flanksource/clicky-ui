import type { Config } from "tailwindcss";

const preset: Partial<Config> = {
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      screens: {
        "3xl": "1920px",
      },
      // This preset is honoured by v4 consumers that `@config` it. Our own
      // stylesheet does not, so the v4 source of truth for
      // these scales is the `--container-*` block in styles/tokens.css — add a
      // scale in both places or `max-w-*` silently compiles to nothing.
      containers: {
        "8xl": "1536px",
        "9xl": "1920px",
      },
      maxWidth: {
        "8xl": "1536px",
        "9xl": "1920px",
      },
      // Tokens are full-color aliases of the Flanksource clicky-tokens (see
      // styles/tokens.css), so they are referenced directly with var(--token)
      // — no hsl() wrapper. Tailwind v4 applies opacity modifiers via color-mix.
      colors: {
        border: "var(--border)",
        input: "var(--input)",
        ring: "var(--ring)",
        background: "var(--background)",
        foreground: "var(--foreground)",
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
        secondary: {
          DEFAULT: "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },
        destructive: {
          DEFAULT: "var(--destructive)",
          foreground: "var(--destructive-foreground)",
        },
        negative: "var(--negative)",
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        placeholder: "var(--placeholder)",
        "table-header": "var(--table-header-bg)",
        "filter-bar": "var(--filter-bar-bg)",
        "shell-content": "var(--shell-content-bg)",
        accent: {
          DEFAULT: "var(--accent)",
          foreground: "var(--accent-foreground)",
        },
        popover: {
          DEFAULT: "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        sidebar: {
          DEFAULT: "var(--sidebar)",
          foreground: "var(--sidebar-foreground)",
          border: "var(--sidebar-border)",
          ring: "var(--sidebar-ring)",
          accent: {
            DEFAULT: "var(--sidebar-accent)",
            foreground: "var(--sidebar-accent-foreground)",
          },
          primary: {
            DEFAULT: "var(--sidebar-primary)",
            foreground: "var(--sidebar-primary-foreground)",
          },
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      spacing: {
        "control-h": "var(--control-height)",
        "control-px": "var(--control-padding-x)",
        "density-1": "var(--spacing-unit)",
        "density-2": "calc(var(--spacing-unit) * 2)",
        "density-3": "calc(var(--spacing-unit) * 3)",
        "density-4": "calc(var(--spacing-unit) * 4)",
        "table-cell-x": "var(--table-cell-px)",
        "table-cell-y": "var(--table-cell-py)",
        "table-head-x": "var(--table-head-px)",
        "table-head-y": "var(--table-head-py)",
      },
      fontSize: {
        "density-base": "var(--font-size-base)",
      },
      // Bind Tailwind's font utilities to the Flanksource token stacks so
      // `font-sans` / `font-mono` render Open Sans / Fira Code. Without this the
      // utilities fall back to Tailwind's default families (e.g. `font-mono`
      // resolves to ui-monospace/SF Mono instead of Fira Code).
      fontFamily: {
        sans: "var(--clicky-font-sans)",
        mono: "var(--clicky-font-mono)",
      },
    },
  },
  plugins: [
    ({
      addVariant,
    }: {
      addVariant: (name: string, selector: string) => void;
    }) => {
      addVariant("density-compact", '[data-density="compact"] &');
      addVariant("density-comfortable", '[data-density="comfortable"] &');
      addVariant("density-spacious", '[data-density="spacious"] &');
    },
  ],
};

export default preset;
