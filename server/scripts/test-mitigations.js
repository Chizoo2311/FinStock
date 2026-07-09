const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

const fileContainsAll = (relativePath, snippets) => {
  const fullPath = path.join(root, relativePath);
  if (!fs.existsSync(fullPath)) {
    return { ok: false, reason: `Missing file: ${relativePath}` };
  }
  const text = fs.readFileSync(fullPath, 'utf8');
  const missing = snippets.filter((snippet) => !text.includes(snippet));
  if (missing.length) {
    return {
      ok: false,
      reason: `Missing expected patterns in ${relativePath}: ${missing.join(', ')}`
    };
  }
  return { ok: true };
};

const runJestFiles = (files) => {
  const jestBin = require.resolve('jest/bin/jest');
  const args = [jestBin, '--runInBand', '--silent', ...files];
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    encoding: 'utf8'
  });

  const output = [result.stdout || '', result.stderr || ''].join('\n').trim();
  const reason = result.error
    ? result.error.message
    : (result.status !== 0 ? `Jest exited with code ${result.status}` : undefined);
  return {
    ok: result.status === 0,
    output,
    reason
  };
};

const mitigationTestFiles = [
  '__tests__/authMfa.test.js',
  '__tests__/salesRouteRbac.test.js',
  '__tests__/settingsRouteAuth.test.js'
];

let sharedJestResult = null;
const getSharedJestResult = () => {
  if (!sharedJestResult) {
    sharedJestResult = runJestFiles(mitigationTestFiles);
  }
  return sharedJestResult;
};

const checks = [
  {
    id: '1',
    title: 'No Strong Authentication & Role Control',
    run: () => getSharedJestResult()
  },
  {
    id: '2',
    title: 'API Endpoint Exploitation',
    run: () => {
      const tests = getSharedJestResult();
      if (!tests.ok) return tests;

      return fileContainsAll('controllers/salesController.js', ['logSuspicious']);
    }
  },
  {
    id: '6',
    title: 'Poor Error Handling',
    run: () => fileContainsAll('server.js', [
      "const isProd = process.env.NODE_ENV === 'production'",
      "status >= 500 ? 'Server error' : 'Request failed'",
      'logger.error'
    ])
  },
  {
    id: '7',
    title: 'Blockchain Private Key Exposure',
    run: () => {
      const keyHandling = fileContainsAll('blockchain/blockchainKeys.js', [
        'KMS_PROVIDER',
        'BLOCKCHAIN_PRIVATE_KEY_ENC',
        'KMS_KEY_ID',
        "return process.env.BLOCKCHAIN_PRIVATE_KEY || ''"
      ]);
      if (!keyHandling.ok) return keyHandling;

      return fileContainsAll('blockchain/blockchain.js', [
        'BLOCKCHAIN_ALLOWED_WRITER_ADDRESSES',
        'BLOCKCHAIN_ALLOWED_CHAIN_IDS',
        'enforceSignerRestrictions'
      ]);
    }
  }
];

const printHeader = () => {
  console.log('Mitigations Security Test Runner');
  console.log('='.repeat(36));
};

const printResult = (check, result) => {
  const status = result.ok ? 'PASS' : 'FAIL';
  console.log(`\n[${status}] ${check.id}. ${check.title}`);
  if (!result.ok && result.reason) {
    console.log(`Reason: ${result.reason}`);
  }
  if (!result.ok && result.output) {
    console.log('Details:');
    console.log(result.output.slice(0, 3000));
  }
};

const main = () => {
  printHeader();

  const results = checks.map((check) => {
    const result = check.run();
    printResult(check, result);
    return result;
  });

  const passed = results.filter((result) => result.ok).length;
  const failed = results.length - passed;

  console.log('\n' + '-'.repeat(36));
  console.log(`Summary: ${passed} passed, ${failed} failed`);

  if (failed > 0) {
    process.exitCode = 1;
  }
};

main();
