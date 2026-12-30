'use strict';

/* Web Worker wrapper around judge-core. The page terminates this worker
   if player code runs too long (e.g. an infinite loop). */
importScripts('judge-core.js');

self.onmessage = (event) => {
  const { id, code, functionName, tests } = event.data;
  try {
    const outcome = self.JudgeCore.runTests(code, functionName, tests);
    self.postMessage({ id, ok: true, ...outcome });
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      passed: 0,
      total: tests.length,
      results: tests.map((test) => ({
        passed: false,
        expected: self.JudgeCore.formatValue(test.expected),
        actual: null,
        error: error && error.message ? error.message : String(error),
      })),
    });
  }
};
