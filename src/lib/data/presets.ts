export interface PresetMatchup {
  id: string;
  label: string;
  pitcherId: string;
  batterId: string;
  note: string;
}

export const PRESETS: PresetMatchup[] = [
  {
    id: "judge-skubal",
    label: "2024 Judge vs Skubal",
    pitcherId: "statcast:669373:2024:pitcher",
    batterId: "statcast:592450:2024:batter",
    note: "Statcast",
  },
  {
    id: "ohtani-skenes",
    label: "2024 Ohtani vs Skenes",
    pitcherId: "statcast:694973:2024:pitcher",
    batterId: "statcast:660271:2024:batter",
    note: "Statcast",
  },
  {
    id: "ramirez-skenes",
    label: "2024 Ramírez vs Skenes",
    pitcherId: "statcast:694973:2024:pitcher",
    batterId: "statcast:608070:2024:batter",
    note: "Switch hitter",
  },
  {
    id: "griffey-maddux",
    label: "1997 Griffey vs 1995 Maddux",
    pitcherId: "retrosheet:maddg002:1995:pitcher",
    batterId: "retrosheet:grifk002:1997:batter",
    note: "Retrosheet",
  },
  {
    id: "bonds-pedro",
    label: "2001 Bonds vs 1999 Pedro",
    pitcherId: "retrosheet:martp001:1999:pitcher",
    batterId: "retrosheet:bondb001:2001:batter",
    note: "Retrosheet",
  },
];
