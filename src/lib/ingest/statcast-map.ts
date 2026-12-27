import { countFromBallsStrikes, type Count, type EventCode } from "@/lib/engine/types";

/**
 * Statcast / MLB play-by-play batted-ball mapping.
 * `ground_ball` → GB, `popup` → POP, `fly_ball` → FLY, `line_drive` → LINE.
 * Bunt trajectories use the same four buckets. If trajectory is missing, the
 * description is checked, then fielder location (7–9 fly, 1–6 ground). A last
 * resort in-play out is recorded as a fly ball.
 */
export function mapTrajectory(
  trajectory: string | null,
  description: string,
  location: string | null,
): EventCode {
  switch ((trajectory ?? "").toLowerCase()) {
    case "ground_ball":
    case "bunt_grounder":
      return "GB";
    case "popup":
    case "bunt_popup":
      return "POP";
    case "fly_ball":
    case "bunt_fly_ball":
      return "FLY";
    case "line_drive":
    case "bunt_line_drive":
      return "LINE";
    default:
      break;
  }
  const text = description.toLowerCase();
  if (text.includes("pop")) return "POP";
  if (text.includes("line")) return "LINE";
  if (text.includes("ground")) return "GB";
  if (/\b(flies|flied|fly)\b/.test(text)) return "FLY";
  const fielder = Number(location);
  if (Number.isInteger(fielder) && fielder >= 7 && fielder <= 9) return "FLY";
  if (Number.isInteger(fielder) && fielder >= 1 && fielder <= 6) return "GB";
  return "FLY";
}

export function mapStatcastEvent(
  eventType: string,
  trajectory: string | null,
  description: string,
  location: string | null,
): EventCode | null {
  switch (eventType) {
    case "strikeout":
    case "strikeout_double_play":
      return "K";
    case "grounded_into_double_play":
    case "sac_fly_double_play":
    case "double_play":
    case "triple_play":
    case "sac_bunt_double_play":
      return "HGB";
    case "fielders_choice_out":
    case "fielders_choice":
    case "sac_bunt":
    case "force_out":
    case "truncated_pa":
    case "batter_interference":
      return "GB";
    case "field_error":
    case "error":
      return "E";
    case "walk":
    case "intent_walk":
    case "catcher_interf":
      return "BB";
    case "hit_by_pitch":
      return "HP";
    case "single":
      return "1B";
    case "double":
      return "2B";
    case "triple":
      return "3B";
    case "home_run":
      return "HR";
    case "sac_fly":
      return "FLY";
    case "field_out":
      return mapTrajectory(trajectory, description, location);
    default:
      return null;
  }
}

/**
 * MLB live-feed pitch counts are the count AFTER the pitch.
 * The terminal count is the previous pitch's count, or 0-0 on a one-pitch PA.
 */
export function terminalCountFromPitchCounts(counts: { balls: number; strikes: number }[]): Count | null {
  if (counts.length === 0) return null;
  const source = counts.length === 1 ? { balls: 0, strikes: 0 } : counts[counts.length - 2];
  if (!source) return null;
  return countFromBallsStrikes(source.balls, source.strikes);
}
