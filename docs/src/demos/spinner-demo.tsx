import { style } from "@hellajs/css";
import { tokens } from "../styles/tokens";
import { Spinner } from "@components/ui/spinner.js";

const sizeRow = style("demo-size-row", {
  alignItems: "center",
  color: tokens.mutedForeground,
  display: "flex",
  gap: "0.5rem",
});

const sizeLabel = style("demo-size-label", {
  fontSize: "0.875rem",
});

const spinnerSm = style("demo-sp-sm", {
  height: "0.75rem",
  width: "0.75rem",
});
const spinnerLg = style("demo-sp-lg", {
  height: "1.5rem",
  width: "1.5rem",
});

const busyButton = style("demo-busy-button", {
  alignItems: "center",
  background: tokens.primary,
  borderRadius: `calc(${tokens.radius} - 2px)`,
  color: tokens.primaryForeground,
  display: "inline-flex",
  fontSize: "0.875rem",
  fontWeight: 500,
  gap: "0.5rem",
  opacity: 0.5,
  padding: "0.5rem 1rem",
});

export function SpinnerDemo() {
  return (
    <>
      <div class={sizeRow}>
        <Spinner class={spinnerSm} />
        <span class={sizeLabel}>Small</span>
      </div>
      <div class={sizeRow}>
        <Spinner />
        <span class={sizeLabel}>Default</span>
      </div>
      <div class={sizeRow}>
        <Spinner class={spinnerLg} />
        <span class={sizeLabel}>Large</span>
      </div>
    </>
  );
}

export function SpinnerBusyDemo() {
  return (
    <>
      <button type="button" disabled class={busyButton}>
        <Spinner />
        Saving...
      </button>
    </>
  );
}
