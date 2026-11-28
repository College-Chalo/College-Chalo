// Keep numeric IDs stable for saved bookings. ID 2 is the original generic gate.
export const stops = ['Kharar Bus Stand', 'Khanpur Chowk', 'Gharuan Campus Gate (legacy)', 'CU Gate No. 2', 'CU Gate No. 3', 'CU VIP Gate'];
export const publicStops = [0, 1];
export const campusGates = [3, 4, 5];
export function campusRoute(a, b) {
  return (publicStops.includes(a) && campusGates.includes(b)) ||
         (campusGates.includes(a) && publicStops.includes(b));
}
export function minutesBetween(a, b) {
  // Demo timetable, not live road travel time. Gates branch at campus.
  return 15 * Math.abs(Math.min(2, a) - Math.min(2, b));
}

export function scheduledDates(start, weeks, days) {
  const dates = [];
  const first = Date.parse(start + 'T00:00:00Z');
  for (let offset = 0; offset < weeks * 7; offset++) {
    const date = new Date(first + offset * 86400000);
    if (days.includes(date.getUTCDay())) dates.push(date.toISOString().slice(0, 10));
  }
  return dates;
}
