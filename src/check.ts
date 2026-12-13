// Every script asserts at each step and reports how many checks passed.
let passed = 0;
export function check(cond: boolean, msg: string): asserts cond {
  if (!cond) throw new Error(`check failed: ${msg}`);
  passed++;
}
export const checksPassed = () => passed;
