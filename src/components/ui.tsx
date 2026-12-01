import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
} from "react";
import { Minus, Plus } from "lucide-react";

export function cx(
  ...parts: Array<string | false | null | undefined>
): string {
  return parts.filter(Boolean).join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "outline" | "danger" | "p1" | "p2";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
};

const BASE =
  "inline-flex select-none items-center justify-center gap-2 rounded-xl font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint disabled:pointer-events-none disabled:opacity-40";

const VARIANTS: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary:
    "bg-mint text-[#04140e] hover:brightness-110 active:brightness-95 shadow-[0_0_24px_-6px_rgba(111,240,192,.5)]",
  ghost: "text-fog hover:bg-panel-2 hover:text-chalk",
  outline:
    "border border-line bg-panel text-chalk hover:border-fog/40 hover:bg-panel-2",
  danger: "border border-ban/35 bg-ban/10 text-ban hover:bg-ban/15",
  p1: "bg-p1 text-[#1a1003] hover:brightness-110",
  p2: "bg-p2 text-[#04121a] hover:brightness-110",
};

const SIZES: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-sm tracking-wide",
};

export function Button({
  variant = "outline",
  size = "md",
  loading,
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cx(BASE, VARIANTS[variant], SIZES[size], className)}
      {...props}
    >
      {loading ? <Spinner /> : children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        "inline-block size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent",
        className,
      )}
      aria-hidden
    />
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "p1" | "p2" | "ban" | "mint" | "gold";
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "border-line bg-panel-2 text-fog",
    p1: "border-p1/40 bg-p1/10 text-p1",
    p2: "border-p2/40 bg-p2/10 text-p2",
    ban: "border-ban/40 bg-ban/10 text-ban",
    mint: "border-mint/40 bg-mint/10 text-mint",
    gold: "border-[#d9b36a]/40 bg-[#d9b36a]/10 text-[#e8c98a]",
  };
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em]",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Stepper({
  label,
  hint,
  value,
  min = 0,
  max = 99,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-chalk">{label}</div>
        {hint ? (
          <div className="mt-0.5 text-[11px] leading-tight text-fog">{hint}</div>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center rounded-lg border border-line bg-ink/60 p-0.5">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          disabled={disabled || value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="grid size-7 place-items-center rounded-md text-fog transition hover:bg-panel-2 hover:text-chalk disabled:opacity-30"
        >
          <Minus className="size-3.5" />
        </button>
        <span className="w-7 text-center font-mono text-sm tabular-nums text-chalk">
          {value}
        </span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          disabled={disabled || value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="grid size-7 place-items-center rounded-md text-fog transition hover:bg-panel-2 hover:text-chalk disabled:opacity-30"
        >
          <Plus className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-40",
        checked
          ? "border-mint/60 bg-mint/20"
          : "border-line bg-ink/70",
      )}
    >
      <span
        className={cx(
          "absolute top-0.5 size-[18px] rounded-full transition-all",
          checked
            ? "left-[22px] bg-mint shadow-[0_0_10px_rgba(111,240,192,.5)]"
            : "left-0.5 bg-fog/60",
        )}
      />
    </button>
  );
}

export function Chip({
  active,
  children,
  onClick,
  disabled,
  tone = "mint",
}: {
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "mint" | "p1" | "p2" | "ban";
}) {
  const activeTones: Record<string, string> = {
    mint: "border-mint/50 bg-mint/10 text-mint",
    p1: "border-p1/50 bg-p1/10 text-p1",
    p2: "border-p2/50 bg-p2/10 text-p2",
    ban: "border-ban/50 bg-ban/10 text-ban",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "rounded-full border px-3 py-1 text-[11px] font-medium transition disabled:opacity-40",
        active
          ? activeTones[tone]
          : "border-line bg-transparent text-fog hover:border-fog/40 hover:text-chalk",
      )}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex rounded-lg border border-line bg-ink/60 p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className={cx(
            "flex-1 rounded-md px-2.5 py-1.5 text-[11px] font-medium transition disabled:opacity-40",
            value === option.value
              ? "bg-panel-2 text-chalk shadow-sm"
              : "text-fog hover:text-chalk",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function TextInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cx(
        "h-11 w-full rounded-xl border border-line bg-ink/70 px-3.5 text-sm text-chalk placeholder:text-fog/60 focus:border-fog/50 focus:outline-none focus:ring-2 focus:ring-mint/15",
        className,
      )}
      {...props}
    />
  );
}
