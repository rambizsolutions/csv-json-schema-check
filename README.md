# CSV Schema Validator

An offline, dependency-free web tool that validates a CSV against a JSON Schema (or a simple field spec) and reports the exact failing cell and reason for every row. It offers one-click fixes for common issues (trimming whitespace, coercing numeric strings) and exports a cleaned CSV plus a JSON error report.

## What it does

- Paste or drag-and-drop a CSV and a schema.
- Schema can be either:
  - a simple field spec: `{"fields":[{"name":"age","type":"integer","required":true,"min":0,"max":150}]}`
  - a JSON Schema subset: `{"properties":{"age":{"type":"integer","minimum":0}},"required":["age"]}`
- Validates every row against:
  - required fields (including required columns missing from the header)
  - types: `string`, `integer`, `number`, `boolean`, `date` (YYYY-MM-DD)
  - numeric ranges (`min`/`max` or `minimum`/`maximum`)
  - regex `pattern`
  - `enum` membership
- Shows a table of failing rows with row number, column, offending value and reason.
- One-click fixes: trims whitespace on every cell and coerces numeric strings for numeric fields.
- Exports the cleaned CSV and a JSON error report.

### Capability not present in the other portfolio projects

This tool validates **every row against a declarative schema with per-cell error reporting and one-click remediation**, then emits both a cleaned CSV and a machine-readable JSON error report. The other published projects (column mapper, cron explainer, cron-to-systemd) do not perform row-level schema validation with cell-level error attribution and remediation.

## How to run

No build step, no server, no network calls.

1. Open `index.html` directly in a browser (works from the file system).
2. Click **Load sample** to populate the CSV and schema, then **Validate**.
3. Click **Apply one-click fixes** to trim/coerce, then **Validate** again.
4. Use **Export cleaned CSV** and **Export JSON error report** to download results.

## How to test

Requires Node.js (any recent LTS). Only Node's built-in `assert` is used.

```
node tests/logic.test.js
```

Expected output:

```
ok - 30 checks passed
```

The test exits non-zero on any failure.

### Evidence: test run

```
$ node tests/logic.test.js
ok - 30 checks passed
$ echo $?
0
```

### Evidence: file listing

```
$ find . -type f | sort
./README.md
./assets/app.js
./assets/logic.js
./assets/styles.css
./index.html
./tests/logic.test.js
```

## Project layout

- `index.html` — page shell; loads `assets/styles.css`, `assets/logic.js`, `assets/app.js`.
- `assets/styles.css` — styling.
- `assets/logic.js` — pure functions: `parseCsv`, `toCsv`, `normalizeSchema`, `checkType`, `validate`, `applyFixes`, `buildReport`. Exported for Node via `module.exports` and attached to `window.CsvSchemaLogic` for the browser.
- `assets/app.js` — DOM wiring only; contains no arithmetic or validation logic.
- `tests/logic.test.js` — Node `assert` suite.

## Limits

- CSV parsing handles quoted fields, escaped quotes and CRLF, but does not attempt to recover from malformed quoting.
- Schema support is a deliberate subset: `string`, `integer`, `number`, `boolean`, `date`, plus `required`, `min`/`max`, `pattern`, `enum`. Nested objects, arrays, `oneOf`/`anyOf`, and format keywords are not supported.
- `date` validation checks `YYYY-MM-DD` shape and calendar validity only; it does not check time zones or times.
- One-click fixes are limited to trimming whitespace and coercing numeric strings for numeric fields. They do not repair invalid emails, out-of-range values, or missing required values.
- The error report is a flat list of cell-level errors; it does not include a schema echo or per-row grouping.
- Everything runs in memory in the browser; very large CSVs may be slow or hit browser memory limits.
- No persistence: reloading the page clears inputs.
