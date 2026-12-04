"use client";

import { Segmented } from "@/components/goals/form";
import { RANGES, type RangeId } from "./ranges";

// One glass pill drives every Body chart. 44px segments, pressed semantics
// (it filters a view rather than saving a setting).

export function RangeSelector({
  value,
  onChange,
}: {
  value: RangeId;
  onChange: (id: RangeId) => void;
}) {
  return (
    <Segmented
      label="Time range"
      mode="pressed"
      value={value}
      options={RANGES.map((r) => [r.id, r.label] as const)}
      onChange={onChange}
      optionClassName="num px-0"
    />
  );
}
