import { MatchupScreen } from "@/components/matchup-screen";
import { SAMPLE_CARDS } from "@/lib/data/sample";

export default function HomePage() {
  return <MatchupScreen samples={SAMPLE_CARDS} />;
}
