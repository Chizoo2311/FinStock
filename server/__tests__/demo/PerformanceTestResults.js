function logTest({ testCase, steps, expected, actual, pass, note }) {
  console.log(`Test Case: ${testCase}`);
  console.log(`Steps: ${steps}`);
  console.log(`Expected Result: ${expected}`);
  console.log(`Actual Result / Metric: ${actual}`);
  console.log(`Pass/Fail: ${pass ? 'pass' : 'fail'}`);
  console.log(`Note: ${note}`);
  console.log('-----------------------------');
}

module.exports = { logTest };
