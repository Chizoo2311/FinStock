require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const solc = require('solc');

const CONTRACT_FILE = path.join(__dirname, '..', 'blockchain', 'contracts', 'SaleAnchorOwnerOnly.sol');
const CONTRACT_SOURCE_NAME = 'SaleAnchorOwnerOnly.sol';
const CONTRACT_NAME = 'SaleAnchorOwnerOnly';
const REPORT_FILE = path.join(__dirname, '..', 'markdown', 'sale-anchor-gas-matrix.md');

const OPTIMIZER_RUNS = Number(process.env.SOLC_OPTIMIZER_RUNS || 200);
const GAS_PRICE_GWEI = Number(process.env.GAS_PRICE_GWEI || 20);
const ETH_PRICE_USD = Number(process.env.ETH_PRICE_USD || 3500);

function compileContract() {
  const source = fs.readFileSync(CONTRACT_FILE, 'utf8');
  const input = {
    language: 'Solidity',
    sources: {
      [CONTRACT_SOURCE_NAME]: { content: source }
    },
    settings: {
      optimizer: {
        enabled: true,
        runs: OPTIMIZER_RUNS
      },
      evmVersion: 'paris',
      outputSelection: {
        '*': {
          '*': [
            'abi',
            'evm.bytecode.object',
            'evm.deployedBytecode.object',
            'evm.gasEstimates'
          ]
        }
      }
    }
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  if (output.errors?.length) {
    const fatalErrors = output.errors.filter((entry) => entry.severity === 'error');
    if (fatalErrors.length) {
      throw new Error(fatalErrors.map((entry) => entry.formattedMessage).join('\n'));
    }
  }

  const artifact = output.contracts?.[CONTRACT_SOURCE_NAME]?.[CONTRACT_NAME];
  if (!artifact) {
    throw new Error(`Contract artifact not found for ${CONTRACT_NAME}.`);
  }

  return artifact;
}

function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(value);
}

function parseGasValue(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  return null;
}

function getFunctionMutabilityMap(abi) {
  return new Map(
    abi
      .filter((entry) => entry.type === 'function')
      .map((entry) => [
        `${entry.name}(${(entry.inputs || []).map((input) => input.type).join(',')})`,
        entry.stateMutability
      ])
  );
}

function estimateFeeEth(gasUnits) {
  const gasPriceEth = GAS_PRICE_GWEI * 1e-9;
  return gasUnits * gasPriceEth;
}

function toMarkdownTable(rows) {
  const header = [
    '| Function | Mutability | Compiler Gas | Estimated ETH @ 20 gwei | Estimated USD @ $3500/ETH | Notes |',
    '|---|---:|---:|---:|---:|---|'
  ];

  return header.concat(rows.map((row) => {
    return `| \`${row.signature}\` | ${row.mutability} | ${row.gasDisplay} | ${row.ethDisplay} | ${row.usdDisplay} | ${row.notes} |`;
  })).join('\n');
}

function buildRows(artifact) {
  const abi = artifact.abi || [];
  const gasEstimates = artifact.evm?.gasEstimates || {};
  const mutabilityMap = getFunctionMutabilityMap(abi);
  const externalEstimates = gasEstimates.external || {};

  const rows = Object.entries(externalEstimates)
    .map(([signature, gasEstimate]) => {
      const gasUnits = parseGasValue(gasEstimate);
      const mutability = mutabilityMap.get(signature) || 'unknown';
      const isInfinite = gasUnits === null;
      const ethEstimate = isInfinite ? null : estimateFeeEth(gasUnits);
      const usdEstimate = ethEstimate === null ? null : ethEstimate * ETH_PRICE_USD;

      let notes = 'Compiler estimate with optimizer enabled.';
      if (signature.startsWith('anchorSale(')) {
        notes = 'Owner write path; includes saleId hashing cost.';
      } else if (signature.startsWith('anchorSaleByKey(')) {
        notes = 'Owner write path; avoids string hashing and is the cheaper anchor route.';
      } else if (signature.startsWith('getAnchoredSale(')) {
        notes = 'View path with dynamic string input; runtime depends on calldata length.';
      } else if (signature.startsWith('getAnchoredSaleByKey(')) {
        notes = 'Cheapest read path because it uses a precomputed key.';
      } else if (signature.startsWith('transferOwnership(')) {
        notes = 'Single-slot owner update plus event emission.';
      }

      return {
        signature,
        mutability,
        gasDisplay: isInfinite ? String(gasEstimate) : formatNumber(gasUnits),
        ethDisplay: ethEstimate === null ? 'n/a' : ethEstimate.toFixed(6),
        usdDisplay: usdEstimate === null ? 'n/a' : usdEstimate.toFixed(4),
        notes
      };
    })
    .sort((a, b) => a.signature.localeCompare(b.signature));

  return rows;
}

function buildReport(artifact, rows) {
  const creation = artifact.evm?.gasEstimates?.creation || {};
  const creationCodeDeposit = parseGasValue(creation.codeDepositCost);
  const creationExecution = parseGasValue(creation.executionCost);
  const totalCreation = (creationCodeDeposit || 0) + (creationExecution || 0);
  const bytecodeSize = (artifact.evm?.deployedBytecode?.object || '').length / 2;

  return [
    '# SaleAnchorOwnerOnly Gas Fee Matrix',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    '## Build Configuration',
    '',
    `- Solidity: \`^0.8.20\``,
    `- Optimizer: enabled, \`runs=${OPTIMIZER_RUNS}\``,
    `- EVM version: \`paris\``,
    `- Gas price assumption: \`${GAS_PRICE_GWEI} gwei\``,
    `- ETH price assumption: \`$${ETH_PRICE_USD}\``,
    '',
    '## Deployment',
    '',
    `- Deployed bytecode size: \`${formatNumber(bytecodeSize)} bytes\``,
    `- Code deposit cost: \`${creationCodeDeposit === null ? 'n/a' : formatNumber(creationCodeDeposit)} gas\``,
    `- Execution cost: \`${creationExecution === null ? 'n/a' : formatNumber(creationExecution)} gas\``,
    `- Total creation estimate: \`${totalCreation ? formatNumber(totalCreation) : 'n/a'} gas\``,
    '',
    '## Function Matrix',
    '',
    toMarkdownTable(rows),
    '',
    '## Optimization Notes',
    '',
    '- `anchorSale(string,bytes32)` is naturally more expensive than `anchorSaleByKey(bytes32,bytes32)` because string calldata must be hashed on-chain.',
    '- The contract now routes both write functions through a shared internal helper, which removes a redundant `onlyOwner` modifier check on the string-based anchor path.',
    '- `getAnchoredSaleByKey(bytes32)` is the preferred read path when the backend can precompute the sale key.',
    '- View-function compiler estimates may be reported as `infinite` for dynamic inputs; that reflects the compiler estimate format, not an actual infinite runtime cost.',
    ''
  ].join('\n');
}

function ensureReportDirectory() {
  fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
}

function main() {
  const artifact = compileContract();
  const rows = buildRows(artifact);
  const report = buildReport(artifact, rows);

  ensureReportDirectory();
  fs.writeFileSync(REPORT_FILE, report);

  console.log(`Gas matrix written to ${REPORT_FILE}`);
  console.log('');
  console.log(report);
}

main();
