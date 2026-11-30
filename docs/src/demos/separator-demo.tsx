import { style } from "@hellajs/css";
import { tokens } from "../styles/tokens";
import { Separator } from "@components/ui/separator.js";

const section = style("demo-section", {
  display: "flex",
  flexDirection: "column",
  gap: "0.25rem",
});

const sectionTitle = style("demo-section-title", {
  fontSize: "1.125rem",
  fontWeight: 500,
  margin: 0,
});

const sectionNote = style("demo-section-note", {
  color: tokens.mutedForeground,
  fontSize: "0.875rem",
  margin: 0,
});

const keyRow = style("demo-key-row", {
  alignItems: "center",
  display: "flex",
  fontSize: "0.875rem",
  gap: "0.75rem",
  height: "2rem",
});

export function SeparatorDemo() {
  return (
    <>
      <div class={section}>
        <h3 class={sectionTitle}>Profile</h3>
        <p class={sectionNote}>Your public profile details.</p>
      </div>
      <Separator>{[]}</Separator>
      <div class={section}>
        <h3 class={sectionTitle}>Security</h3>
        <p class={sectionNote}>Sessions and two-factor settings.</p>
      </div>
    </>
  );
}

export function SeparatorVerticalDemo() {
  return (
    <>
      <div class={keyRow}>
        <span>Import</span>
        <Separator orientation="vertical">{[]}</Separator>
        <span>Export</span>
        <Separator orientation="vertical">{[]}</Separator>
        <span>Delete</span>
      </div>
    </>
  );
}
