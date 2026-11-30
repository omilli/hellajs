import { cx, style } from "@hellajs/css";
import { tokens } from "../styles/tokens";
import { AspectRatio } from "@components/ui/aspect-ratio.js";

const box = style("demo-box", {
  background: tokens.muted,
  borderRadius: tokens.radius,
  overflow: "hidden",
});

const fill = style("demo-fill", {
  alignItems: "center",
  color: tokens.mutedForeground,
  display: "flex",
  fontSize: "0.875rem",
  height: "100%",
  justifyContent: "center",
  width: "100%",
});

const square = style("demo-w-square", { width: "8rem" });
const grow = style("demo-w-grow", { flex: 1 });

export function AspectRatioDemo() {
  return (
    <AspectRatio ratio={16 / 9} class={box}>
      <div class={fill}>16 / 9</div>
    </AspectRatio>
  );
}

export function AspectRatioRatiosDemo() {
  return (
    <>
      <AspectRatio ratio={1} class={cx(box, square)}>
        <div class={fill}>1 / 1</div>
      </AspectRatio>
      <AspectRatio ratio={4 / 3} class={cx(box, grow)}>
        <div class={fill}>4 / 3</div>
      </AspectRatio>
    </>
  );
}
