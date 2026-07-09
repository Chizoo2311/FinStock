# SaleAnchorOwnerOnly Gas Fee Matrix

Generated: 2026-03-22T07:16:29.504Z

## Build Configuration

- Solidity: `^0.8.20`
- Optimizer: enabled, `runs=200`
- EVM version: `paris`
- Gas price assumption: `20 gwei`
- ETH price assumption: `$3500`

## Deployment

- Deployed bytecode size: `1,309 bytes`
- Code deposit cost: `261,800 gas`
- Execution cost: `n/a gas`
- Total creation estimate: `261,800 gas`

## Function Matrix

| Function | Mutability | Compiler Gas | Estimated ETH @ 20 gwei | Estimated USD @ $3500/ETH | Notes |
|---|---:|---:|---:|---:|---|
| `anchorSale(string,bytes32)` | nonpayable | infinite | n/a | n/a | Owner write path; includes saleId hashing cost. |
| `anchorSaleByKey(bytes32,bytes32)` | nonpayable | 50,346 | 0.001007 | 3.5242 | Owner write path; avoids string hashing and is the cheaper anchor route. |
| `getAnchoredSale(string)` | view | infinite | n/a | n/a | View path with dynamic string input; runtime depends on calldata length. |
| `getAnchoredSaleByKey(bytes32)` | view | 4,674 | 0.000093 | 0.3272 | Cheapest read path because it uses a precomputed key. |
| `owner()` | view | 2,337 | 0.000047 | 0.1636 | Compiler estimate with optimizer enabled. |
| `transferOwnership(address)` | nonpayable | 28,333 | 0.000567 | 1.9833 | Single-slot owner update plus event emission. |

## Optimization Notes

- `anchorSale(string,bytes32)` is naturally more expensive than `anchorSaleByKey(bytes32,bytes32)` because string calldata must be hashed on-chain.
- The contract now routes both write functions through a shared internal helper, which removes a redundant `onlyOwner` modifier check on the string-based anchor path.
- `getAnchoredSaleByKey(bytes32)` is the preferred read path when the backend can precompute the sale key.
- View-function compiler estimates may be reported as `infinite` for dynamic inputs; that reflects the compiler estimate format, not an actual infinite runtime cost.
