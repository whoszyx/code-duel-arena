'use strict';

/**
 * Judge core — shared by the browser Web Worker (public/judge-worker.js)
 * and the Node test suite (test/problems.test.js).
 *
 * Runs a player's function against test cases and deep-compares outputs.
 * In the browser this only ever runs inside a Worker that the page can
 * terminate, so an infinite loop in player code cannot freeze the UI.
 */
(function (global) {
  function deepEqual(a, b) {
    if (Object.is(a, b)) return true;
    if (typeof a !== typeof b) return false;
    if (a === null || b === null) return a === b;
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      return a.every((value, index) => deepEqual(value, b[index]));
    }
    if (typeof a === 'object') {
      const keysA = Object.keys(a);
      const keysB = Object.keys(b);
      if (keysA.length !== keysB.length) return false;
      return keysA.every((key) => Object.prototype.hasOwnProperty.call(b, key) && deepEqual(a[key], b[key]));
    }
    return false;
  }

  function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }

  function formatValue(value) {
    if (value === undefined) return 'undefined';
    try {
      const text = JSON.stringify(value);
      return text === undefined ? String(value) : text;
    } catch {
      return String(value);
    }
  }

  /**
   * @param {string} code Player source code defining `functionName`.
   * @param {string} functionName Name of the function to call.
   * @param {Array<{args: any[], expected: any}>} tests
   * @returns {{passed: number, total: number, results: Array}}
   */
  function runTests(code, functionName, tests) {
    let fn;
    try {
      // Player code is evaluated only inside the judge Worker (browser)
      // or against our own reference solutions (Node tests).
      fn = new Function(
        '"use strict";\n' + code + '\nreturn typeof ' + functionName + ' !== "undefined" ? ' + functionName + ' : undefined;',
      )();
    } catch (error) {
      return {
        passed: 0,
        total: tests.length,
        results: tests.map((test) => ({
          passed: false,
          expected: formatValue(test.expected),
          actual: null,
          error: 'Syntax error: ' + error.message,
        })),
      };
    }

    if (typeof fn !== 'function') {
      return {
        passed: 0,
        total: tests.length,
        results: tests.map((test) => ({
          passed: false,
          expected: formatValue(test.expected),
          actual: null,
          error: 'Function ' + functionName + ' is not defined.',
        })),
      };
    }

    const results = tests.map((test) => {
      try {
        const actual = fn(...clone(test.args));
        return {
          passed: deepEqual(actual, test.expected),
          expected: formatValue(test.expected),
          actual: formatValue(actual),
          error: null,
        };
      } catch (error) {
        return {
          passed: false,
          expected: formatValue(test.expected),
          actual: null,
          error: error && error.message ? error.message : String(error),
        };
      }
    });

    return {
      passed: results.filter((result) => result.passed).length,
      total: tests.length,
      results,
    };
  }

  const api = { deepEqual, runTests, formatValue };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.JudgeCore = api;
})(typeof self !== 'undefined' ? self : globalThis);
