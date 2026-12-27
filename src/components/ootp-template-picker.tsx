"use client";

import type { Role } from "@/lib/engine/types";
import { writePreferredTemplateId } from "@/lib/ootp-cards/preference";
import type { OotpTemplateSummary } from "@/lib/ootp-cards/types";

interface OotpTemplatePickerProps {
  season: number;
  role: Role;
  templates: readonly OotpTemplateSummary[];
  value: string | null;
}

export function OotpTemplatePicker({ season, role, templates, value }: OotpTemplatePickerProps) {
  if (templates.length < 2) return null;
  const selectId = `${role}-${season}-ootp-template`;
  return (
    <label className="ootp-template-picker" htmlFor={selectId}>
      <span>Card design</span>
      <select
        id={selectId}
        value={value ?? templates[0]?.id ?? ""}
        onChange={(event) => writePreferredTemplateId(season, role, event.target.value)}
      >
        {templates.map((template) => (
          <option key={template.id} value={template.id}>
            {template.label}
          </option>
        ))}
      </select>
    </label>
  );
}
