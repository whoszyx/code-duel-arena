'use strict';

/**
 * Unit tests: every problem's reference solution must pass every test,
 * using the exact judge core the browser worker uses.
 * Run with: npm test (or node test/problems.test.js)
 */
const assert = require('node:assert');
const { problems } = require('../shared/problems');
const { runTests, deepEqual } = require('../public/judge-core');
const referenceSolutions = require('./reference-solutions');

let failures = 0;
function check(label, condition) {
  if (condition) {
    console.log('PASS', label);
  } else {
    failures += 1;
    console.error('FAIL', label);
  }
}

check('problem bank has at least 12 problems', problems.length >= 12);
const difficulties = new Set(problems.map((p) => p.difficulty));
check('bank covers easy/medium/hard', ['easy', 'medium', 'hard'].every((d) => difficulties.has(d)));
check('problem ids are unique', new Set(problems.map((p) => p.id)).size === problems.length);

for (const problem of problems) {
  check(`${problem.id}: has statement/examples/starter`, Boolean(problem.statement && problem.examples.length && problem.starterCode));
  check(
    `${problem.id}: sampleTestCount within tests`,
    problem.sampleTestCount >= 1 && problem.sampleTestCount <= problem.tests.length,
  );
  const solution = referenceSolutions[problem.id];
  check(`${problem.id}: reference solution exists`, typeof solution === 'string');
  if (!solution) continue;
  const outcome = runTests(solution, problem.functionName, problem.tests);
  check(
    `${problem.id}: reference passes all ${problem.tests.length} tests`,
    outcome.passed === outcome.total,
  );
  if (outcome.passed !== outcome.total) {
    console.error(JSON.stringify(outcome.results, null, 2));
  }
}

// Judge behavior spot-checks.
check('deepEqual nested arrays', deepEqual([1, [2, [3]]], [1, [2, [3]]]));
check('deepEqual rejects different lengths', !deepEqual([1, 2], [1, 2, 3]));
const wrong = runTests('function twoSum() { return [9, 9]; }', 'twoSum', problems[0].tests);
check('wrong solution fails tests', wrong.passed === 0);
const syntax = runTests('function twoSum( {', 'twoSum', problems[0].tests);
check('syntax error reported, not thrown', syntax.passed === 0 && /Syntax error/.test(syntax.results[0].error));
const missing = runTests('const x = 1;', 'twoSum', problems[0].tests);
check('missing function reported', missing.passed === 0 && /not defined/.test(missing.results[0].error));

assert.strictEqual(failures, 0, `${failures} problem test(s) failed`);
console.log(`\nAll problem tests passed (${problems.length} problems).`);
