import { style } from "@hellajs/css";
import { Skeleton } from "@components/ui/skeleton.js";

const avatarRow = style("demo-avatar-row", {
  alignItems: "center",
  display: "flex",
  gap: "1rem",
  width: "100%",
});

const col = style("demo-col", {
  display: "flex",
  flexDirection: "column",
  gap: "0.5rem",
  width: "100%",
});

const avatar = style("demo-sk-avatar", {
  borderRadius: "50%",
  height: "3rem",
  width: "3rem",
});
const line32 = style("demo-sk-32", {
  height: "1rem",
  width: "8rem",
});
const line24 = style("demo-sk-24", {
  height: "1rem",
  width: "6rem",
});
const lineFull = style("demo-sk-full", {
  height: "1rem",
  width: "100%",
});
const lineTwoThirds = style("demo-sk-2/3", {
  height: "1rem",
  width: "66.666667%",
});
const block = style("demo-sk-block", {
  height: "8rem",
  width: "100%",
});

export function SkeletonDemo() {
  return (
    <>
      <div class={avatarRow}>
        <Skeleton class={avatar}>{[]}</Skeleton>
        <div class={col}>
          <Skeleton class={line32}>{[]}</Skeleton>
          <Skeleton class={line24}>{[]}</Skeleton>
        </div>
      </div>
      <div class={col}>
        <Skeleton class={lineFull}>{[]}</Skeleton>
        <Skeleton class={lineFull}>{[]}</Skeleton>
        <Skeleton class={lineTwoThirds}>{[]}</Skeleton>
      </div>
    </>
  );
}

export function SkeletonBlockDemo() {
  return (
    <>
      <Skeleton class={block}>{[]}</Skeleton>
    </>
  );
}
