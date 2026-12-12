/* Pure logic for CSV Schema Validator. No DOM, no I/O. */
(function (root) {
  'use strict';

  // ---- CSV parsing (RFC4180-ish, handles quotes, escaped quotes, CRLF) ----
  function parseCsv(text) {
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var i = 0;
    var len = text.length;
    while (i < len) {
      var ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"') { inQuotes = true; i++; continue; }
      if (ch === ',') { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
    // drop trailing fully-empty rows
    while (rows.length && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') rows.pop();
    return rows;
  }

  function toCsv(rows) {
    return rows.map(function (r) {
      return r.map(function (cell) {
        var s = cell == null ? '' : String(cell);
        if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
        return s;
      }).join(',');
    }).join('\n');
  }

  // ---- Schema normalization ----
  // Accepts either {fields:[...]} or a JSON Schema object with properties/required.
  function normalizeSchema(schema) {
    if (!schema || typeof schema !== 'object') throw new Error('Schema must be a JSON object');
    var fields = [];
    if (Array.isArray(schema.fields)) {
      schema.fields.forEach(function (f) {
        if (!f || typeof f.name !== 'string') throw new Error('Each field needs a name');
        fields.push({
          name: f.name,
          type: f.type || 'string',
          required: !!f.required,
          min: typeof f.min === 'number' ? f.min : null,
          max: typeof f.max === 'number' ? f.max : null,
          pattern: typeof f.pattern === 'string' ? f.pattern : null,
          enum: Array.isArray(f.enum) ? f.enum.slice() : null
        });
      });
    } else if (schema.properties && typeof schema.properties === 'object') {
      var req = Array.isArray(schema.required) ? schema.required : [];
      Object.keys(schema.properties).forEach(function (name) {
        var p = schema.properties[name] || {};
        var type = p.type || 'string';
        if (type === 'number') type = 'number';
        fields.push({
          name: name,
          type: type,
          required: req.indexOf(name) !== -1,
          min: typeof p.minimum === 'number' ? p.minimum : (typeof p.min === 'number' ? p.min : null),
          max: typeof p.maximum === 'number' ? p.maximum : (typeof p.max === 'number' ? p.max : null),
          pattern: typeof p.pattern === 'string' ? p.pattern : null,
          enum: Array.isArray(p.enum) ? p.enum.slice() : null
        });
      });
    } else {
      throw new Error('Schema must have a "fields" array or a "properties" object');
    }
    if (!fields.length) throw new Error('Schema has no fields');
    return fields;
  }

  // ---- Type checks ----
  function isBlank(v) { return v == null || String(v).trim() === ''; }

  function checkType(value, type) {
    var s = String(value).trim();
    if (type === 'string') return null;
    if (type === 'integer') {
      if (!/^[+-]?\d+$/.test(s)) return 'expected integer';
      return null;
    }
    if (type === 'number') {
      if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return 'expected number';
      return null;
    }
    if (type === 'boolean') {
      if (!/^(true|false|0|1|yes|no)$/i.test(s)) return 'expected boolean';
      return null;
    }
    if (type === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return 'expected date YYYY-MM-DD';
      var d = new Date(s + 'T00:00:00Z');
      if (isNaN(d.getTime())) return 'invalid date';
      return null;
    }
    return null;
  }

  function toNumber(value) {
    var s = String(value).trim();
    if (s === '') return NaN;
    return Number(s);
  }

  // ---- Validation ----
  // Returns { headers, rows, errors:[{row,column,value,reason,code}], rowCount }
  function validate(csvText, schema) {
    var fields = normalizeSchema(schema);
    var table = parseCsv(csvText || '');
    if (!table.length) throw new Error('CSV is empty');
    var headers = table[0].map(function (h) { return String(h).trim(); });
    var dataRows = table.slice(1);
    var errors = [];

    // header presence
    fields.forEach(function (f) {
      if (headers.indexOf(f.name) === -1 && f.required) {
        errors.push({ row: 0, column: f.name, value: '', reason: 'required column missing from header', code: 'missing_column' });
      }
    });

    dataRows.forEach(function (cells, idx) {
      var rowNum = idx + 2; // 1-based, header is row 1
      fields.forEach(function (f) {
        var colIdx = headers.indexOf(f.name);
        if (colIdx === -1) return;
        var raw = colIdx < cells.length ? cells[colIdx] : '';
        var val = raw == null ? '' : String(raw);
        if (isBlank(val)) {
          if (f.required) errors.push({ row: rowNum, column: f.name, value: val, reason: 'required value is empty', code: 'required' });
          return;
        }
        var typeErr = checkType(val, f.type);
        if (typeErr) { errors.push({ row: rowNum, column: f.name, value: val, reason: typeErr, code: 'type' }); return; }
        if (f.type === 'integer' || f.type === 'number') {
          var n = toNumber(val);
          if (f.min != null && n < f.min) errors.push({ row: rowNum, column: f.name, value: val, reason: 'below minimum ' + f.min, code: 'range' });
          if (f.max != null && n > f.max) errors.push({ row: rowNum, column: f.name, value: val, reason: 'above maximum ' + f.max, code: 'range' });
        }
        if (f.pattern) {
          var re;
          try { re = new RegExp(f.pattern); } catch (e) { re = null; }
          if (re && !re.test(val)) errors.push({ row: rowNum, column: f.name, value: val, reason: 'does not match pattern ' + f.pattern, code: 'pattern' });
        }
        if (f.enum && f.enum.map(String).indexOf(val) === -1) {
          errors.push({ row: rowNum, column: f.name, value: val, reason: 'not one of: ' + f.enum.join(', '), code: 'enum' });
        }
      });
    });

    return { headers: headers, rows: dataRows, errors: errors, rowCount: dataRows.length };
  }

  // ---- One-click fixes ----
  // Trims whitespace on all cells and coerces numeric strings for numeric fields.
  // Returns { rows, changes:[{row,column,before,after,kind}] }
  function applyFixes(csvText, schema) {
    var fields = normalizeSchema(schema);
    var table = parseCsv(csvText || '');
    if (!table.length) return { rows: [], changes: [] };
    var headers = table[0].map(function (h) { return String(h).trim(); });
    var changes = [];
    var out = [headers.slice()];
    for (var r = 1; r < table.length; r++) {
      var cells = table[r].slice();
      while (cells.length < headers.length) cells.push('');
      for (var c = 0; c < headers.length; c++) {
        var before = cells[c] == null ? '' : String(cells[c]);
        var after = before.trim();
        if (after !== before) changes.push({ row: r + 1, column: headers[c], before: before, after: after, kind: 'trim' });
        var f = null;
        for (var k = 0; k < fields.length; k++) if (fields[k].name === headers[c]) { f = fields[k]; break; }
        if (f && (f.type === 'integer' || f.type === 'number') && after !== '') {
          var n = Number(after);
          if (!isNaN(n) && String(n) !== after) {
            changes.push({ row: r + 1, column: headers[c], before: after, after: String(n), kind: 'coerce' });
            after = String(n);
          }
        }
        cells[c] = after;
      }
      out.push(cells);
    }
    return { rows: out, changes: changes };
  }

  // ---- Error report ----
  function buildReport(result) {
    return {
      generatedAt: new Date().toISOString(),
      rowCount: result.rowCount,
      errorCount: result.errors.length,
      errors: result.errors.slice()
    };
  }

  var api = {
    parseCsv: parseCsv,
    toCsv: toCsv,
    normalizeSchema: normalizeSchema,
    checkType: checkType,
    validate: validate,
    applyFixes: applyFixes,
    buildReport: buildReport
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.CsvSchemaLogic = api;
})(typeof window !== 'undefined' ? window : null);
