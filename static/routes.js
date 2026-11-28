// Keep numeric IDs stable for saved bookings. ID 2 is the original generic gate.
export const stops = ['Kharar Bus Stand', 'Khanpur Chowk', 'Gharuan Campus Gate (legacy)', 'CU Gate No. 2', 'CU Gate No. 3', 'CU VIP Gate'];
export const campusGates = [3, 4, 5];
export function scheduledDates(start, weeks, days) {
  const dates = [];
  const first = Date.parse(start + 'T00:00:00Z');
  for (let offset = 0; offset < weeks * 7; offset++) {
    const date = new Date(first + offset * 86400000);
    if (days.includes(date.getUTCDay())) dates.push(date.toISOString().slice(0, 10));
  }
  return dates;
}
