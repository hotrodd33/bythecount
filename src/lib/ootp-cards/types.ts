export type OotpAlign = "left" | "center" | "right" | "fit" | "shrink";
export type OotpValign = "top" | "middle" | "bottom";
export type OotpYearMode = "season" | "printed";
export type OotpCardSide = "front" | "back";

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OotpImageElement {
  type: "image";
  x: number;
  y: number;
  width: number;
  height: number;
  zorder: number;
  documentOrder: number;
  content: string;
  hasTeam: boolean | null;
  trialphaRed: string | null;
  trialphaGreen: string | null;
  trialphaBlue: string | null;
}

export interface OotpTextElement {
  type: "text";
  x: number;
  y: number;
  width: number;
  height: number;
  zorder: number;
  documentOrder: number;
  content: string;
  hasTeam: boolean | null;
  font: string;
  fontColor: string;
  fontBgColor: string | null;
  fontXSize: number;
  fontYSize: number;
  align: OotpAlign;
  valign: OotpValign;
  strLength: number | null;
  shadowed: boolean;
}

export type OotpElement = OotpImageElement | OotpTextElement;

export interface OotpTemplateDescriptor {
  id: string;
  width: number;
  height: number;
  elements: OotpElement[];
  comments: string[];
  frontCrop: CropRect;
  backCrop: CropRect | null;
  hasBack: boolean;
}

export interface OotpTemplateSummary {
  id: string;
  filename: string;
  prefix: string;
  label: string;
  setName: string | null;
  year: number | null;
  yearStart: number | null;
  yearEnd: number | null;
  kind: "exact" | "range" | "undated";
  hasBack: boolean;
}

export interface OotpTemplateListResponse {
  available: boolean;
  season: number;
  lookupYear: number;
  yearMode: OotpYearMode;
  templates: OotpTemplateSummary[];
}

export interface ParsedTemplateName {
  filename: string;
  relativePath: string;
  prefix: string;
  year: number | null;
  yearStart: number | null;
  yearEnd: number | null;
  kind: "exact" | "range" | "undated";
  inHofFolder: boolean;
}
