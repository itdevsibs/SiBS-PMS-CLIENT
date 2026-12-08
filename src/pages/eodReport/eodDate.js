// EOD reporting uses the Manila calendar date, never an available-data date.
export function formatManilaDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function exactEodDateRange(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) {
    throw new Error("A reporting date is required.");
  }
  // Explicit bounds prevent Calls/Chats controllers from falling back to historical data.
  return { dateFrom: date, dateTo: date };
}
