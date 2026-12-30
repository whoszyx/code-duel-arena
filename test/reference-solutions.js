'use strict';

/**
 * Reference solutions — TEST ONLY. This file lives outside public/ and is
 * never served to clients. test/problems.test.js uses it to prove every
 * problem in the bank is solvable and its expected outputs are correct.
 */
module.exports = {
  'two-sum': `function twoSum(nums, target) {
    const seen = new Map();
    for (let i = 0; i < nums.length; i++) {
      const need = target - nums[i];
      if (seen.has(need)) return [seen.get(need), i];
      seen.set(nums[i], i);
    }
    return [];
  }`,
  fizzbuzz: `function fizzBuzz(n) {
    const out = [];
    for (let i = 1; i <= n; i++) {
      if (i % 15 === 0) out.push('FizzBuzz');
      else if (i % 3 === 0) out.push('Fizz');
      else if (i % 5 === 0) out.push('Buzz');
      else out.push(String(i));
    }
    return out;
  }`,
  'count-vowels': `function countVowels(s) {
    return (s.match(/[aeiou]/gi) || []).length;
  }`,
  palindrome: `function isPalindrome(s) {
    const clean = s.toLowerCase().replace(/[^a-z0-9]/g, '');
    return clean === clean.split('').reverse().join('');
  }`,
  'reverse-words': `function reverseWords(s) {
    return s.split(' ').reverse().join(' ');
  }`,
  'valid-anagram': `function isAnagram(s, t) {
    if (s.length !== t.length) return false;
    const counts = {};
    for (const ch of s) counts[ch] = (counts[ch] || 0) + 1;
    for (const ch of t) {
      if (!counts[ch]) return false;
      counts[ch]--;
    }
    return true;
  }`,
  'first-unique': `function firstUnique(s) {
    const counts = {};
    for (const ch of s) counts[ch] = (counts[ch] || 0) + 1;
    for (let i = 0; i < s.length; i++) if (counts[s[i]] === 1) return i;
    return -1;
  }`,
  'binary-search': `function binarySearch(nums, target) {
    let lo = 0, hi = nums.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (nums[mid] === target) return mid;
      if (nums[mid] < target) lo = mid + 1;
      else hi = mid - 1;
    }
    return -1;
  }`,
  'flatten-array': `function flatten(arr) {
    const out = [];
    const walk = (items) => {
      for (const item of items) {
        if (Array.isArray(item)) walk(item);
        else out.push(item);
      }
    };
    walk(arr);
    return out;
  }`,
  'merge-intervals': `function mergeIntervals(intervals) {
    const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [start, end] of sorted) {
      const last = out[out.length - 1];
      if (last && start <= last[1]) last[1] = Math.max(last[1], end);
      else out.push([start, end]);
    }
    return out;
  }`,
  'longest-substring': `function longestSubstring(s) {
    const lastSeen = new Map();
    let start = 0, best = 0;
    for (let i = 0; i < s.length; i++) {
      if (lastSeen.has(s[i]) && lastSeen.get(s[i]) >= start) start = lastSeen.get(s[i]) + 1;
      lastSeen.set(s[i], i);
      best = Math.max(best, i - start + 1);
    }
    return best;
  }`,
  'coin-change': `function coinChange(coins, amount) {
    const dp = new Array(amount + 1).fill(Infinity);
    dp[0] = 0;
    for (let x = 1; x <= amount; x++) {
      for (const coin of coins) {
        if (coin <= x) dp[x] = Math.min(dp[x], dp[x - coin] + 1);
      }
    }
    return dp[amount] === Infinity ? -1 : dp[amount];
  }`,
  'trapping-rain-water': `function trap(height) {
    let left = 0, right = height.length - 1;
    let leftMax = 0, rightMax = 0, water = 0;
    while (left < right) {
      if (height[left] < height[right]) {
        leftMax = Math.max(leftMax, height[left]);
        water += leftMax - height[left];
        left++;
      } else {
        rightMax = Math.max(rightMax, height[right]);
        water += rightMax - height[right];
        right--;
      }
    }
    return water;
  }`,
};
