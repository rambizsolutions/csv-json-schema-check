/* UI wiring. No arithmetic here; all math/validation lives in logic.js. */
(function () {
  'use strict';
  var L = window.CsvSchemaLogic;

  var csvInput = document.getElementById('csvInput');
  var schemaInput = document.getElementById('schemaInput');
  var statusEl = document.getElementById('status');
  var summaryEl = document.getElementById('summary');
  var resultsBody = document.querySelector('#resultsTable tbody');
  var previewHead = document.querySelector('#previewTable thead');
  var previewBody = document.querySelector('#previewTable tbody');

  var lastResult = null;
  var lastCleaned = null;

  var SAMPLE_CSV = 'name,age,email,score\n  Ada Lovelace ,36,ada@example.com,9.5\nBob, not-a-number ,bob@example.com,7\nCy,200,cy@example.com,11\nDee,,dee@example.com,3\nEve,42,eve-at-example.com,8\n';
  var SAMPLE_SCHEMA = JSON.stringify({
    fields: [
      { name: 'name', type: 'string', required: true },
      { name: 'age', type: 'integer', required: true, min: 0, max: 150 },
      { name: 'email', type: 'string', required: true, pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' },
      { name: 'score', type: 'number', min: 0, max: 10 }
    ]
  }, null, 2);

  function setStatus(msg) { statusEl.textContent = msg || ''; }

  function readSchema() {
    var raw = schemaInput.value.trim();
    if (!raw) throw new Error('Schema is empty');
    return JSON.parse(raw);
  }

  function renderSummary(result) {
    summaryEl.innerHTML = '';
    var total = document.createElement('span');
    total.className = 'pill';
    total.textContent = 'Rows: ' + result.rowCount;
    var errs = document.createElement('span');
    errs.className = 'pill ' + (result.errors.length ? 'bad' : 'ok');
    errs.textContent = 'Errors: ' + result.errors.length;
    summaryEl.appendChild(total);
    summaryEl.appendChild(errs);
  }

  function renderErrors(result) {
    resultsBody.innerHTML = '';
    result.errors.forEach(function (e) {
      var tr = document.createElement('tr');
      [e.row, e.column, e.value, e.reason].forEach(function (v, i) {
        var td = document.createElement('td');
        td.textContent = String(v);
        if (i === 2) td.className = 'mono';
        tr.appendChild(td);
      });
      resultsBody.appendChild(tr);
    });
  }

  function renderPreview(rows) {
    previewHead.innerHTML = '';
    previewBody.innerHTML = '';
    if (!rows || !rows.length) return;
    var headRow = document.createElement('tr');
    rows[0].forEach(function (h) {
      var th = document.createElement('th');
      th.textContent = h;
      headRow.appendChild(th);
    });
    previewHead.appendChild(headRow);
    rows.slice(1).forEach(function (r) {
      var tr = document.createElement('tr');
      r.forEach(function (c) {
        var td = document.createElement('td');
        td.textContent = c;
        tr.appendChild(td);
      });
      previewBody.appendChild(tr);
    });
  }

  function doValidate() {
    try {
      var schema = readSchema();
      var result = L.validate(csvInput.value, schema);
      lastResult = result;
      renderSummary(result);
      renderErrors(result);
      setStatus(result.errors.length ? 'Validation finished with errors.' : 'Validation passed with no errors.');
    } catch (e) {
      setStatus('Error: ' + e.message);
    }
  }

  function doFix() {
    try {
      var schema = readSchema();
      var fixed = L.applyFixes(csvInput.value, schema);
      lastCleaned = fixed.rows;
      csvInput.value = L.toCsv(fixed.rows);
      renderPreview(fixed.rows);
      setStatus('Applied ' + fixed.changes.length + ' fix(es). Re-validate to confirm.');
    } catch (e) {
      setStatus('Error: ' + e.message);
    }
  }

  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function doExportCsv() {
    if (!lastCleaned) { setStatus('Apply fixes first to produce a cleaned CSV.'); return; }
    download('cleaned.csv', L.toCsv(lastCleaned), 'text/csv');
    setStatus('Exported cleaned.csv');
  }

  function doExportReport() {
    if (!lastResult) { setStatus('Validate first to produce an error report.'); return; }
    download('errors.json', JSON.stringify(L.buildReport(lastResult), null, 2), 'application/json');
    setStatus('Exported errors.json');
  }

  function wireDrop(el, target) {
    ['dragenter', 'dragover'].forEach(function (ev) {
      el.addEventListener(ev, function (e) { e.preventDefault(); el.classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      el.addEventListener(ev, function (e) { e.preventDefault(); el.classList.remove('over'); });
    });
    el.addEventListener('drop', function (e) {
      var file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () { target.value = String(reader.result); setStatus('Loaded ' + file.name); };
      reader.readAsText(file);
    });
  }

  document.getElementById('validateBtn').addEventListener('click', doValidate);
  document.getElementById('fixBtn').addEventListener('click', doFix);
  document.getElementById('exportCsv').addEventListener('click', doExportCsv);
  document.getElementById('exportReport').addEventListener('click', doExportReport);
  document.getElementById('loadSample').addEventListener('click', function () {
    csvInput.value = SAMPLE_CSV;
    schemaInput.value = SAMPLE_SCHEMA;
    setStatus('Sample loaded. Click Validate.');
  });

  wireDrop(document.getElementById('csvDrop'), csvInput);
  wireDrop(document.getElementById('schemaDrop'), schemaInput);

  csvInput.value = SAMPLE_CSV;
  schemaInput.value = SAMPLE_SCHEMA;
  setStatus('Sample loaded. Click Validate.');
})();
