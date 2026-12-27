"use client";

import { useEffect, useState } from "react";
import type { PlayerCard } from "@/lib/engine/types";
import { fetchOotpTemplate, fetchOotpTemplates, pickTemplateId } from "@/lib/ootp-cards/client";
import {
  useOotpCardsEnabled,
  useOotpYearMode,
  usePreferredTemplateId,
} from "@/lib/ootp-cards/preference";
import type { OotpTemplateDescriptor, OotpTemplateSummary } from "@/lib/ootp-cards/types";

export interface OotpCardState {
  available: boolean;
  enabled: boolean;
  templates: OotpTemplateSummary[];
  templateId: string | null;
  template: OotpTemplateDescriptor | null;
}

interface TemplateListState {
  key: string;
  available: boolean;
  templates: OotpTemplateSummary[];
}

interface LoadedTemplateState {
  key: string;
  template: OotpTemplateDescriptor | null;
}

export function useOotpCard(card: PlayerCard | null): OotpCardState {
  const enabled = useOotpCardsEnabled();
  const yearMode = useOotpYearMode();
  const preferred = usePreferredTemplateId(card?.season ?? 0, card?.role ?? "batter");
  const listKey = card ? `${card.season}:${yearMode}` : "";
  const [listState, setListState] = useState<TemplateListState>({
    key: "",
    available: false,
    templates: [],
  });
  const [loaded, setLoaded] = useState<LoadedTemplateState>({ key: "", template: null });

  useEffect(() => {
    if (!card) return;
    let cancelled = false;
    const key = `${card.season}:${yearMode}`;
    void fetchOotpTemplates(card.season, yearMode).then((result) => {
      if (cancelled) return;
      setListState({ key, available: result.available, templates: result.templates });
    });
    return () => {
      cancelled = true;
    };
  }, [card, yearMode]);

  const listMatches = Boolean(card) && listState.key === listKey;
  const available = listMatches ? listState.available : false;
  const templates = listMatches ? listState.templates : [];
  const templateId = pickTemplateId(templates, preferred);
  const loadKey = card && enabled && available && templateId ? `${card.id}:${templateId}` : "";

  useEffect(() => {
    if (!loadKey || !templateId) return;
    let cancelled = false;
    void fetchOotpTemplate(templateId).then((template) => {
      if (!cancelled) setLoaded({ key: loadKey, template });
    });
    return () => {
      cancelled = true;
    };
  }, [loadKey, templateId]);

  const template = loaded.key === loadKey ? loaded.template : null;

  return { available, enabled, templates, templateId, template };
}
