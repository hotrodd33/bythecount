import type { PlayerCard } from "@/lib/engine/types";
import type {
  OotpTemplateDescriptor,
  OotpTemplateListResponse,
  OotpYearMode,
} from "@/lib/ootp-cards/types";

export async function fetchOotpTemplates(
  season: number,
  yearMode: OotpYearMode,
): Promise<OotpTemplateListResponse> {
  const params = new URLSearchParams({
    season: String(season),
    yearMode,
  });
  const response = await fetch(`/api/ootp-cards/templates?${params.toString()}`);
  if (!response.ok) {
    return {
      available: false,
      season,
      lookupYear: season,
      yearMode,
      templates: [],
    };
  }
  return (await response.json()) as OotpTemplateListResponse;
}

export async function fetchOotpTemplate(id: string): Promise<OotpTemplateDescriptor | null> {
  const params = new URLSearchParams({ id });
  const response = await fetch(`/api/ootp-cards/template?${params.toString()}`);
  if (!response.ok) return null;
  const body = (await response.json()) as { template?: OotpTemplateDescriptor };
  return body.template ?? null;
}

export function ootpImageUrl(filename: string): string {
  const encoded = filename
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
  return `/api/ootp-cards/image/${encoded}`;
}

export function pickTemplateId(
  templates: readonly { id: string }[],
  preferred: string | null,
): string | null {
  if (templates.length === 0) return null;
  if (preferred && templates.some((template) => template.id === preferred)) return preferred;
  return templates[0]?.id ?? null;
}

export function cardHasTeam(card: PlayerCard): boolean {
  return Boolean(card.team && card.team.trim());
}
