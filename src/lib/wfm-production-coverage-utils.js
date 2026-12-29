// Pure helpers for the Production-Date Raw Data Coverage Calendar.
// Uses UTC calendar math on YYYY-MM-DD strings to prevent browser timezone off-by-one shifts.

export function formatProductionDateKey(year, monthIndex, day) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function buildMonthCalendarCells(monthKey) {
  const [year, monthNumber] = String(monthKey || "").split("-").map(Number);
  if (!Number.isInteger(year) || !Number.isInteger(monthNumber) || monthNumber < 1 || monthNumber > 12) {
    return { cells: [], title: "" };
  }
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const start = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const cells = [
    ...Array.from({ length: start }, () => null),
    ...Array.from({ length: count }, (_, i) => formatProductionDateKey(year, monthNumber - 1, i + 1)),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const title = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthNumber - 1, 1)));
  return { cells, title };
}

export function resolveCoverageDayStatus(dayKey, dayData, todayKey) {
  if (dayData?.status) return dayData.status;
  return dayKey > todayKey ? "future" : "missing";
}

export function computeCoverageSummaryMetrics(coverageData = null) {
  const expectedTypes = coverageData?.expectedReportTypes || [];
  const summary = coverageData?.summary || {
    elapsedDays: 0,
    completeDays: 0,
    partialDays: 0,
    missingDays: 0,
    missingCountByType: {},
  };

  const missingTypesRanked = expectedTypes
    .map((type) => ({
      ...type,
      missingDays: Number(summary.missingCountByType?.[type.key] || 0),
    }))
    .filter((item) => item.missingDays > 0)
    .sort((a, b) => b.missingDays - a.missingDays);

  const daysWithGaps = (summary.partialDays || 0) + (summary.missingDays || 0);
  const totalMissingSlots = missingTypesRanked.reduce((sum, item) => sum + item.missingDays, 0);
  const mostMissingType = missingTypesRanked[0] || null;

  return {
    elapsedDays: summary.elapsedDays || 0,
    completeDays: summary.completeDays || 0,
    partialDays: summary.partialDays || 0,
    missingDays: summary.missingDays || 0,
    daysWithGaps,
    totalMissingSlots,
    missingTypesRanked,
    mostMissingType,
  };
}
