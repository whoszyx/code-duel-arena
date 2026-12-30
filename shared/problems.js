'use strict';

/**
 * Problem bank. Each problem is a pure JavaScript function.
 * tests: [{ args: [...], expected }] — args are spread into the function.
 * The first `sampleTestCount` tests are the visible sample tests (Run button);
 * Submit runs every test.
 */
const problems = [
  {
    id: 'two-sum',
    title: 'Two Sum',
    difficulty: 'easy',
    statement:
      'Given an array of numbers `nums` and a `target`, return the indices of the two numbers that add up to `target`. Exactly one solution exists, and you may not use the same element twice. Return the smaller index first.',
    examples: [
      { input: 'twoSum([2, 7, 11, 15], 9)', output: '[0, 1]' },
      { input: 'twoSum([3, 2, 4], 6)', output: '[1, 2]' },
    ],
    constraints: ['2 <= nums.length <= 10^4', 'Exactly one valid answer exists'],
    functionName: 'twoSum',
    starterCode: 'function twoSum(nums, target) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: [[2, 7, 11, 15], 9], expected: [0, 1] },
      { args: [[3, 2, 4], 6], expected: [1, 2] },
      { args: [[3, 3], 6], expected: [0, 1] },
      { args: [[-1, -2, -3, -4, -5], -8], expected: [2, 4] },
      { args: [[0, 4, 3, 0], 0], expected: [0, 3] },
      { args: [[5, 75, 25], 100], expected: [1, 2] },
    ],
  },
  {
    id: 'fizzbuzz',
    title: 'FizzBuzz',
    difficulty: 'easy',
    statement:
      'Given a number `n`, return an array of strings for the numbers 1 to `n`. For multiples of 3 use "Fizz", for multiples of 5 use "Buzz", for multiples of both use "FizzBuzz", otherwise use the number as a string.',
    examples: [
      { input: 'fizzBuzz(5)', output: '["1", "2", "Fizz", "4", "Buzz"]' },
      { input: 'fizzBuzz(3)', output: '["1", "2", "Fizz"]' },
    ],
    constraints: ['1 <= n <= 10^4'],
    functionName: 'fizzBuzz',
    starterCode: 'function fizzBuzz(n) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: [5], expected: ['1', '2', 'Fizz', '4', 'Buzz'] },
      { args: [3], expected: ['1', '2', 'Fizz'] },
      { args: [1], expected: ['1'] },
      {
        args: [15],
        expected: ['1', '2', 'Fizz', '4', 'Buzz', 'Fizz', '7', '8', 'Fizz', 'Buzz', '11', 'Fizz', '13', '14', 'FizzBuzz'],
      },
      { args: [0], expected: [] },
    ],
  },
  {
    id: 'count-vowels',
    title: 'Count Vowels',
    difficulty: 'easy',
    statement:
      'Given a string `s`, return how many vowels it contains. Vowels are a, e, i, o, u — count both lowercase and uppercase.',
    examples: [
      { input: 'countVowels("hello")', output: '2' },
      { input: 'countVowels("AEIOU")', output: '5' },
    ],
    constraints: ['0 <= s.length <= 10^4'],
    functionName: 'countVowels',
    starterCode: 'function countVowels(s) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: ['hello'], expected: 2 },
      { args: ['AEIOU'], expected: 5 },
      { args: ['xyz'], expected: 0 },
      { args: [''], expected: 0 },
      { args: ['Programming'], expected: 3 },
      { args: ['aAbBeEiIoOuU'], expected: 10 },
    ],
  },
  {
    id: 'palindrome',
    title: 'Palindrome Check',
    difficulty: 'easy',
    statement:
      'Given a string `s`, return `true` if it reads the same forwards and backwards, ignoring case and any character that is not a letter or digit. Otherwise return `false`.',
    examples: [
      { input: 'isPalindrome("Racecar")', output: 'true' },
      { input: 'isPalindrome("hello")', output: 'false' },
    ],
    constraints: ['0 <= s.length <= 10^5'],
    functionName: 'isPalindrome',
    starterCode: 'function isPalindrome(s) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: ['Racecar'], expected: true },
      { args: ['hello'], expected: false },
      { args: ['A man, a plan, a canal: Panama'], expected: true },
      { args: [''], expected: true },
      { args: ['ab_a'], expected: true },
      { args: ['0P'], expected: false },
      { args: ['12321'], expected: true },
    ],
  },
  {
    id: 'reverse-words',
    title: 'Reverse Words',
    difficulty: 'easy',
    statement:
      'Given a string `s` of words separated by single spaces, return the string with the word order reversed. The words themselves stay unchanged.',
    examples: [
      { input: 'reverseWords("the sky is blue")', output: '"blue is sky the"' },
      { input: 'reverseWords("hello world")', output: '"world hello"' },
    ],
    constraints: ['Words are separated by single spaces', 'No leading or trailing spaces'],
    functionName: 'reverseWords',
    starterCode: 'function reverseWords(s) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: ['the sky is blue'], expected: 'blue is sky the' },
      { args: ['hello world'], expected: 'world hello' },
      { args: ['single'], expected: 'single' },
      { args: ['a b c d'], expected: 'd c b a' },
      { args: ['Code Duel Arena'], expected: 'Arena Duel Code' },
    ],
  },
  {
    id: 'valid-anagram',
    title: 'Valid Anagram',
    difficulty: 'medium',
    statement:
      'Given two strings `s` and `t`, return `true` if `t` is an anagram of `s` (same letters, same counts), otherwise `false`. All characters are lowercase English letters.',
    examples: [
      { input: 'isAnagram("anagram", "nagaram")', output: 'true' },
      { input: 'isAnagram("rat", "car")', output: 'false' },
    ],
    constraints: ['1 <= s.length, t.length <= 5 * 10^4', 'Lowercase English letters only'],
    functionName: 'isAnagram',
    starterCode: 'function isAnagram(s, t) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: ['anagram', 'nagaram'], expected: true },
      { args: ['rat', 'car'], expected: false },
      { args: ['a', 'a'], expected: true },
      { args: ['ab', 'a'], expected: false },
      { args: ['listen', 'silent'], expected: true },
      { args: ['aacc', 'ccac'], expected: false },
    ],
  },
  {
    id: 'first-unique',
    title: 'First Unique Character',
    difficulty: 'medium',
    statement:
      'Given a string `s`, return the index of the first character that appears exactly once. If every character repeats, return -1.',
    examples: [
      { input: 'firstUnique("leetcode")', output: '0' },
      { input: 'firstUnique("aabb")', output: '-1' },
    ],
    constraints: ['1 <= s.length <= 10^5', 'Lowercase English letters only'],
    functionName: 'firstUnique',
    starterCode: 'function firstUnique(s) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: ['leetcode'], expected: 0 },
      { args: ['aabb'], expected: -1 },
      { args: ['loveleetcode'], expected: 2 },
      { args: ['z'], expected: 0 },
      { args: ['aadadaad'], expected: -1 },
      { args: ['abcabcdd'], expected: -1 },
    ],
  },
  {
    id: 'binary-search',
    title: 'Binary Search',
    difficulty: 'medium',
    statement:
      'Given a sorted array of distinct numbers `nums` (ascending) and a `target`, return the index of `target`, or -1 if it is not present. Your solution must run in O(log n) time.',
    examples: [
      { input: 'binarySearch([-1, 0, 3, 5, 9, 12], 9)', output: '4' },
      { input: 'binarySearch([-1, 0, 3, 5, 9, 12], 2)', output: '-1' },
    ],
    constraints: ['1 <= nums.length <= 10^4', 'All numbers are distinct and sorted ascending'],
    functionName: 'binarySearch',
    starterCode: 'function binarySearch(nums, target) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: [[-1, 0, 3, 5, 9, 12], 9], expected: 4 },
      { args: [[-1, 0, 3, 5, 9, 12], 2], expected: -1 },
      { args: [[5], 5], expected: 0 },
      { args: [[5], 3], expected: -1 },
      { args: [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 10], expected: 9 },
      { args: [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 1], expected: 0 },
    ],
  },
  {
    id: 'flatten-array',
    title: 'Flatten Nested Array',
    difficulty: 'medium',
    statement:
      'Given an array `arr` that may contain nested arrays at any depth, return a single flat array with all values in order.',
    examples: [
      { input: 'flatten([1, [2, [3, 4]], 5])', output: '[1, 2, 3, 4, 5]' },
      { input: 'flatten([])', output: '[]' },
    ],
    constraints: ['Nesting depth can be large', 'Values are numbers'],
    functionName: 'flatten',
    starterCode: 'function flatten(arr) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: [[1, [2, [3, 4]], 5]], expected: [1, 2, 3, 4, 5] },
      { args: [[]], expected: [] },
      { args: [[1, 2, 3]], expected: [1, 2, 3] },
      { args: [[[[1]]]], expected: [1] },
      { args: [[1, [], 2, [[]], 3]], expected: [1, 2, 3] },
      { args: [[[1, 2], [3, [4, [5]]]]], expected: [1, 2, 3, 4, 5] },
    ],
  },
  {
    id: 'merge-intervals',
    title: 'Merge Intervals',
    difficulty: 'medium',
    statement:
      'Given an array of intervals `intervals` where each interval is `[start, end]`, merge all overlapping intervals and return the result sorted by start. Intervals that only touch at an endpoint also merge.',
    examples: [
      { input: 'mergeIntervals([[1,3],[2,6],[8,10],[15,18]])', output: '[[1,6],[8,10],[15,18]]' },
      { input: 'mergeIntervals([[1,4],[4,5]])', output: '[[1,5]]' },
    ],
    constraints: ['1 <= intervals.length <= 10^4', 'start <= end for every interval'],
    functionName: 'mergeIntervals',
    starterCode: 'function mergeIntervals(intervals) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: [[[1, 3], [2, 6], [8, 10], [15, 18]]], expected: [[1, 6], [8, 10], [15, 18]] },
      { args: [[[1, 4], [4, 5]]], expected: [[1, 5]] },
      { args: [[[1, 4]]], expected: [[1, 4]] },
      { args: [[[5, 7], [1, 3]]], expected: [[1, 3], [5, 7]] },
      { args: [[[1, 10], [2, 3], [4, 5]]], expected: [[1, 10]] },
      { args: [[[1, 2], [3, 4], [5, 6]]], expected: [[1, 2], [3, 4], [5, 6]] },
    ],
  },
  {
    id: 'longest-substring',
    title: 'Longest Substring Without Repeating',
    difficulty: 'hard',
    statement:
      'Given a string `s`, return the length of the longest substring that contains no repeating characters.',
    examples: [
      { input: 'longestSubstring("abcabcbb")', output: '3' },
      { input: 'longestSubstring("bbbbb")', output: '1' },
    ],
    constraints: ['0 <= s.length <= 5 * 10^4'],
    functionName: 'longestSubstring',
    starterCode: 'function longestSubstring(s) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: ['abcabcbb'], expected: 3 },
      { args: ['bbbbb'], expected: 1 },
      { args: ['pwwkew'], expected: 3 },
      { args: [''], expected: 0 },
      { args: ['abcdef'], expected: 6 },
      { args: ['dvdf'], expected: 3 },
      { args: ['anviaj'], expected: 5 },
    ],
  },
  {
    id: 'coin-change',
    title: 'Coin Change',
    difficulty: 'hard',
    statement:
      'Given coin denominations `coins` and an `amount`, return the fewest number of coins needed to make up `amount`. You may use each denomination unlimited times. If it is impossible, return -1.',
    examples: [
      { input: 'coinChange([1, 2, 5], 11)', output: '3' },
      { input: 'coinChange([2], 3)', output: '-1' },
    ],
    constraints: ['1 <= coins.length <= 12', '0 <= amount <= 10^4'],
    functionName: 'coinChange',
    starterCode: 'function coinChange(coins, amount) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: [[1, 2, 5], 11], expected: 3 },
      { args: [[2], 3], expected: -1 },
      { args: [[1], 0], expected: 0 },
      { args: [[1, 2, 5], 100], expected: 20 },
      { args: [[186, 419, 83, 408], 6249], expected: 20 },
      { args: [[3, 7], 5], expected: -1 },
    ],
  },
  {
    id: 'trapping-rain-water',
    title: 'Trapping Rain Water',
    difficulty: 'hard',
    statement:
      'Given `height`, an array of non-negative integers representing an elevation map where each bar has width 1, compute how much water it can trap after raining.',
    examples: [
      { input: 'trap([0,1,0,2,1,0,1,3,2,1,2,1])', output: '6' },
      { input: 'trap([4,2,0,3,2,5])', output: '9' },
    ],
    constraints: ['1 <= height.length <= 2 * 10^4', '0 <= height[i] <= 10^5'],
    functionName: 'trap',
    starterCode: 'function trap(height) {\n  // your code here\n}\n',
    sampleTestCount: 2,
    tests: [
      { args: [[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]], expected: 6 },
      { args: [[4, 2, 0, 3, 2, 5]], expected: 9 },
      { args: [[1, 2, 3]], expected: 0 },
      { args: [[3, 0, 3]], expected: 3 },
      { args: [[2, 0, 2]], expected: 2 },
      { args: [[5]], expected: 0 },
    ],
  },
];

function randomProblem(excludeId = null) {
  const pool = excludeId ? problems.filter((p) => p.id !== excludeId) : problems;
  return pool[Math.floor(Math.random() * pool.length)];
}

module.exports = { problems, randomProblem };
