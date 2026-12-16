/** High school graduation year. College coaches use it, and D1/D2 contact opens June 15 after sophomore year. */
export default function GradYearField({ value }: { value?: number | null }) {
  const now = new Date();
  // Seniors this school year graduate next June (or this June, before July).
  const first = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
  const years = Array.from({ length: 9 }, (_, i) => first + i);
  if (value && !years.includes(value)) years.unshift(value);
  return (
    <label className="block">
      <span className="label">High school class (graduation year)</span>
      <select name="grad_year" defaultValue={value ?? ""} className="input">
        <option value="">Not in high school yet</option>
        {years.map((y) => <option key={y} value={y}>Class of {y}</option>)}
      </select>
      <input type="hidden" name="grad_year_prev" value={value ?? ""} />
      <span className="hint block">College coaches see this. NCAA D1 and D2 coaches can contact players from June 15 after sophomore year.</span>
    </label>
  );
}
