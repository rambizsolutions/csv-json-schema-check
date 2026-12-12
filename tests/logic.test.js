/* Node assert suite for assets/logic.js. Run: node tests/logic.test.js */
'use strict';
var assert = require('assert');
var L = require('../assets/logic.js');

var checks = 0;
function ok(cond, msg) { assert.ok(cond, msg); checks++; }
function eq(a, b, msg) { assert.strictEqual(a, b, msg); checks++; }

// parseCsv basics
var rows = L.parseCsv('a,b\n1,2\n3,4');
eq(rows.length, 3, 'parseCsv row count');
eq(rows[0][0], 'a', 'parseCsv header');
eq(rows[2][1], '4', 'parseCsv last cell');

// quoted fields with commas and escaped quotes
var q = L.parseCsv('name,note\n"Doe, Jane","said ""hi"""');
eq(q[1][0], 'Doe, Jane', 'quoted comma');
eq(q[1][1], 'said "hi"', 'escaped quotes');

// toCsv round-trip
var rt = L.toCsv(L.parseCsv('a,b\n"x,y",z'));
eq(rt, 'a,b\n"x,y",z', 'toCsv round-trip');

// normalizeSchema: fields form
var fields = L.normalizeSchema({ fields: [{ name: 'age', type: 'integer', required: true, min: 0, max: 10 }] });
eq(fields.length, 1, 'normalize fields length');
eq(fields[0].min, 0, 'normalize min');

// normalizeSchema: JSON Schema form
var js = L.normalizeSchema({ properties: { age: { type: 'integer', minimum: 1 } }, required: ['age'] });
eq(js[0].name, 'age', 'jsonschema name');
eq(js[0].required, true, 'jsonschema required');
eq(js[0].min, 1, 'jsonschema minimum');

// checkType
ok(L.checkType('42', 'integer') === null, 'integer ok');
ok(L.checkType('4.2', 'integer') !== null, 'integer rejects decimal');
ok(L.checkType('4.2', 'number') === null, 'number ok');
ok(L.checkType('abc', 'number') !== null, 'number rejects text');
ok(L.checkType('true', 'boolean') === null, 'boolean ok');
ok(L.checkType('2024-02-29', 'date') === null, 'date ok');
ok(L.checkType('2024-13-01', 'date') !== null, 'date rejects bad month');

// validate: required, type, range, pattern
var schema = { fields: [
  { name: 'name', type: 'string', required: true },
  { name: 'age', type: 'integer', required: true, min: 0, max: 150 },
  { name: 'email', type: 'string', required: true, pattern: '^[^@]+@[^@]+$' }
]};
var csv = 'name,age,email\nAda,36,ada@example.com\nBob,abc,bob@example.com\nCy,200,cy@example.com\nDee,,dee@example.com\nEve,42,eve-at-example.com';
var res = L.validate(csv, schema);
eq(res.rowCount, 5, 'validate rowCount');
ok(res.errors.length >= 4, 'validate finds errors');
var codes = res.errors.map(function (e) { return e.code; });
ok(codes.indexOf('type') !== -1, 'type error found');
ok(codes.indexOf('range') !== -1, 'range error found');
ok(codes.indexOf('required') !== -1, 'required error found');
ok(codes.indexOf('pattern') !== -1, 'pattern error found');

// validate: missing required column
var res2 = L.validate('name\nAda', { fields: [{ name: 'email', type: 'string', required: true }] });
ok(res2.errors.some(function (e) { return e.code === 'missing_column'; }), 'missing column detected');

// applyFixes: trims and coerces
var fixed = L.applyFixes('name,age\n  Ada  , 36 ', { fields: [{ name: 'name', type: 'string' }, { name: 'age', type: 'integer' }] });
eq(fixed.rows[1][0], 'Ada', 'trim applied');
eq(fixed.rows[1][1], '36', 'coerce applied');
ok(fixed.changes.length >= 2, 'changes recorded');

// buildReport shape
var rep = L.buildReport(res);
eq(rep.rowCount, 5, 'report rowCount');
eq(rep.errorCount, res.errors.length, 'report errorCount');
ok(typeof rep.generatedAt === 'string', 'report timestamp');

console.log('ok - ' + checks + ' checks passed');
