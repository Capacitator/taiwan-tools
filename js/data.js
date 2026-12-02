// All rates and thresholds live here. When a rate changes, edit this file only,
// then update CHECKED and the "Last checked" line shows the new date on every page.
// See docs/MAINTENANCE.md in the repo for where each number comes from.
window.TW = {
  CHECKED: '2 December 2026',

  // Taipower residential, non-time-of-use (住宅用 非時間電價). NT$ per kWh.
  // upTo = top of the tier in kWh PER MONTH (doubled for a two-month bill).
  ELEC: {
    effective: '1 October 2025',
    summerStart: [6, 1],   // 1 June
    summerEnd: [9, 30],    // 30 September
    tiers: [
      { upTo: 120,  nonSummer: 1.78, summer: 1.78 },
      { upTo: 330,  nonSummer: 2.26, summer: 2.55 },
      { upTo: 500,  nonSummer: 3.13, summer: 3.80 },
      { upTo: 700,  nonSummer: 4.24, summer: 5.14 },
      { upTo: 1000, nonSummer: 5.27, summer: 6.44 },
      { upTo: Infinity, nonSummer: 7.03, summer: 8.86 }
    ]
  },

  // Mandatory lease terms on electricity charges took effect on this date.
  LEASE_RULE_START: '2024-07-15',

  TAX_RESIDENT_DAYS: 183,
  APRC_DAYS_PER_YEAR: 183,
  APRC_YEARS: 5
};
