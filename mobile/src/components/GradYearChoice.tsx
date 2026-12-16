import { Choice, Muted } from "@/components/ui";
import { View } from "react-native";

/** High school class. 0 means "not in high school yet". */
export default function GradYearChoice({ value, onChange }: { value: number; onChange: (y: number) => void }) {
  const now = new Date();
  const first = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
  const years = Array.from({ length: 9 }, (_, i) => first + i);
  if (value && !years.includes(value)) years.unshift(value);
  return (
    <View style={{ gap: 4 }}>
      <Choice<number> label="High school class" value={value} onChange={onChange}
        options={[{ value: 0, label: "Not yet" }, ...years.map((y) => ({ value: y, label: `Class of ${y}` }))]} />
      <Muted style={{ fontSize: 13 }}>College coaches see this. NCAA D1 and D2 coaches can contact players from June 15 after sophomore year.</Muted>
    </View>
  );
}

/** Only send grad_year when it's set or being cleared, so saving works before migration 0012. */
export function gradYearPatch(value: number, previous: number) {
  if (value) return { grad_year: value };
  return previous ? { grad_year: null } : {};
}
