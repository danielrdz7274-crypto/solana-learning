// Loads everything the read panel shows, gently: one getMultipleAccounts call for the
// clock, the owner, Rules and the vault, one small call for the program account, and one
// for the agent's balance if there is an agent. The page passes its devnet RPC; the
// read-only devnet check (npm run devnet-check) passes its own.
import {
  fetchEncodedAccounts,
  parseBase64RpcAccount,
  type Address,
  type GetAccountInfoApi,
  type GetBalanceApi,
  type GetMinimumBalanceForRentExemptionApi,
  type GetMultipleAccountsApi,
  type Rpc,
} from '@solana/kit';
import { SYSVAR_CLOCK_ADDRESS } from '@solana/sysvars';
import { PROGRAM_ADDRESS, RULES_ACCOUNT_SIZE } from './config';
import {
  checkProgramAccount,
  deriveVaultAddresses,
  readClockTimestamp,
  readRulesAccount,
  type ProgramStatus,
  type RulesState,
  type VaultAddresses,
} from './vault';

export type ReadRpc = Rpc<GetAccountInfoApi & GetMultipleAccountsApi & GetBalanceApi & GetMinimumBalanceForRentExemptionApi>;

export type OwnerData = {
  owner: Address;
  addresses: VaultAddresses;
  ownerBalance: bigint;
  rules: RulesState;
  rulesBalance: bigint;
  vaultExists: boolean;
  vaultBalance: bigint;
  agentBalance: bigint | null;
};

export type VaultData = {
  program: ProgramStatus;
  rentFloor: bigint; // getMinimumBalanceForRentExemption(0): the vault's floor
  rulesRent: bigint; // the same for the 616-byte Rules account
  chainTime: bigint | null; // the Clock sysvar's unix_timestamp at the read
  readAt: Date;
  owner: OwnerData | null;
};

// Rent rates don't change between reads, so they're asked for once per RPC.
const rentCache = new WeakMap<object, Promise<{ rentFloor: bigint; rulesRent: bigint }>>();
function loadRents(rpc: ReadRpc) {
  let p = rentCache.get(rpc);
  if (!p) {
    p = Promise.all([
      rpc.getMinimumBalanceForRentExemption(0n).send(),
      rpc.getMinimumBalanceForRentExemption(BigInt(RULES_ACCOUNT_SIZE)).send(),
    ]).then(([rentFloor, rulesRent]) => ({ rentFloor, rulesRent }));
    p.catch(() => rentCache.delete(rpc)); // retry on the next load
    rentCache.set(rpc, p);
  }
  return p;
}

/** Is the program deployed? dataSlice length 0: only "exists" and "executable" are needed. */
export async function fetchProgramStatus(rpc: Rpc<GetAccountInfoApi>): Promise<ProgramStatus> {
  const { value } = await rpc
    .getAccountInfo(PROGRAM_ADDRESS, { encoding: 'base64', dataSlice: { offset: 0, length: 0 }, commitment: 'confirmed' })
    .send();
  return checkProgramAccount(parseBase64RpcAccount(PROGRAM_ADDRESS, value));
}

export async function loadVaultData(rpc: ReadRpc, owner: Address | null): Promise<VaultData> {
  const addresses = owner ? await deriveVaultAddresses(owner) : null;
  const wanted: Address[] = [SYSVAR_CLOCK_ADDRESS];
  if (owner && addresses) wanted.push(owner, addresses.rules, addresses.vault);

  const [program, rents, accounts] = await Promise.all([
    fetchProgramStatus(rpc),
    loadRents(rpc),
    fetchEncodedAccounts(rpc, wanted, { commitment: 'confirmed' }),
  ]);
  const [clockAccount, ownerAccount, rulesAccount, vaultAccount] = accounts;

  let ownerData: OwnerData | null = null;
  if (owner && addresses && ownerAccount && rulesAccount && vaultAccount) {
    const rules = readRulesAccount(rulesAccount, owner);
    const agent = rules.status === 'ok' ? rules.rules.agent : null;
    const agentBalance = agent ? (await rpc.getBalance(agent, { commitment: 'confirmed' }).send()).value : null;
    ownerData = {
      owner,
      addresses,
      ownerBalance: ownerAccount.exists ? ownerAccount.lamports : 0n,
      rules,
      rulesBalance: rulesAccount.exists ? rulesAccount.lamports : 0n,
      vaultExists: vaultAccount.exists,
      vaultBalance: vaultAccount.exists ? vaultAccount.lamports : 0n,
      agentBalance,
    };
  }
  return {
    program,
    ...rents,
    chainTime: clockAccount ? readClockTimestamp(clockAccount) : null,
    readAt: new Date(),
    owner: ownerData,
  };
}
