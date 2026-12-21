// Jodhpur uses IST (UTC+05:30) all year. Calendar keys must be independent
// of the browser and host time zones, including shortly after midnight IST.
export function campusDate(iso: string) {
  return new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);
}
