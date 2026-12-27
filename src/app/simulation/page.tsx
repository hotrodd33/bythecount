import { SimulationScreen } from "@/components/simulation-screen";
import { SAMPLE_CARDS } from "@/lib/data/sample";

export default function SimulationPage() {
  return <SimulationScreen samples={SAMPLE_CARDS} />;
}
