# Lease-Up Stabilization Tracker

A weekly performance tracker for multifamily lease-up properties.

## Files

### `Lease-Up_Stabilization_Tracker.jsx`
React application — paste into a Claude.ai artifact to run. Features:
- Portfolio Overview with Vacancy Tracker (per-floorplan unleased units & carrying cost)
- Weekly data entry with per-floorplan leased units and effective rents
- Proforma vs. Actual variance tracking (rent, occupancy, NOI, I/O coverage)
- Property Detail with historical week snapshots and decision timeline
- Strategy Board with break-even calculator and concessions sandbox
- Trend Analysis charts with strategy overlay areas
- Executive Report with AI-generated ownership summaries
- Export/Import JSON backup
- Persistent storage across sessions

### `Lease-Up_Weekly_Entry_Form.html`
Standalone HTML form — open in any browser to fill out weekly data offline.
Exports a `.json` file that imports directly into the tracker via the ↑ Import button.
Includes per-floorplan leased units and effective rents for full Vacancy Tracker compatibility.

## Data Model
All data persists in browser storage under keys `lu_p5`, `lu_w5`, `lu_s5`, `lu_n5`.
Use Export Data → Copy to Clipboard to back up, and ↑ Import to restore.
