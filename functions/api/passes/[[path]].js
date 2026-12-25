// Apple Wallet's own web service for the passes made by /api/wallet-pass: register a phone, take it off, list what changed,
// hand out the latest pass, and the phone's error log (/api/passes/v1/...). The code is beside the pass builders it uses:
// scripts/wallet/wallet-pass.src.js (passService), built into ../wallet-pass.js.
export { passService as onRequest } from '../wallet-pass.js';
