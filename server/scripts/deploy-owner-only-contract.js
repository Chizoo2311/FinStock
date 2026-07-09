require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const solc = require('solc');
const { ethers } = require('ethers');

const CONTRACT_FILE = path.join(__dirname, '..', 'blockchain', 'contracts', 'SaleAnchorOwnerOnly.sol');
const CONTRACT_NAME = 'SaleAnchorOwnerOnly';

function compileContract() {
  const source = fs.readFileSync(CONTRACT_FILE, 'utf8');
  const input = {
    language: 'Solidity',
    sources: {
      'SaleAnchorOwnerOnly.sol': { content: source }
    },
    settings: {
      optimizer: {
        enabled: true,
        runs: 200
      },
      evmVersion: 'paris',
      outputSelection: {
        '*': {
          '*': ['abi', 'evm.bytecode']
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

  const artifact = output.contracts?.['SaleAnchorOwnerOnly.sol']?.[CONTRACT_NAME];
  if (!artifact?.abi || !artifact?.evm?.bytecode?.object) {
    throw new Error('Failed to compile contract artifact.');
  }

  return {
    abi: artifact.abi,
    bytecode: `0x${artifact.evm.bytecode.object}`
  };
}

async function main() {
  const rpcUrl = process.env.BLOCKCHAIN_RPC_URL;
  const privateKey = process.env.BLOCKCHAIN_PRIVATE_KEY;

  if (!rpcUrl) {
    throw new Error('BLOCKCHAIN_RPC_URL is required.');
  }

  if (!privateKey) {
    throw new Error('BLOCKCHAIN_PRIVATE_KEY is required.');
  }

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const signer = new ethers.Wallet(privateKey, provider);
  const signerAddress = await signer.getAddress();
  const initialOwner = process.env.BLOCKCHAIN_OWNER_ADDRESS || signerAddress;

  const { abi, bytecode } = compileContract();
  const factory = new ethers.ContractFactory(abi, bytecode, signer);

  console.log(`Deploying ${CONTRACT_NAME}...`);
  console.log(`RPC: ${rpcUrl}`);
  console.log(`Signer: ${signerAddress}`);
  console.log(`Initial owner: ${initialOwner}`);

  const contract = await factory.deploy(initialOwner);
  await contract.waitForDeployment();

  const contractAddress = await contract.getAddress();

  console.log('\nDeployment successful.');
  console.log(`Contract address: ${contractAddress}`);
  console.log(`Owner: ${await contract.owner()}`);
  console.log('\nPaste these into server/.env:\n');
  console.log(`BLOCKCHAIN_CONTRACT_ADDRESS=${contractAddress}`);
  console.log(`BLOCKCHAIN_CONTRACT_ABI=${JSON.stringify(abi)}`);
}

main().catch((error) => {
  console.error('\nDeployment failed.');
  console.error(error);
  process.exit(1);
});
