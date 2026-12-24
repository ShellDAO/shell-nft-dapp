import { useMemo, useState } from "react";
import { parseAbi } from "viem";
import { createShellProvider, decryptKeystore, validateRpcUrl } from "shell-sdk";
import {
  deployContract,
  readContract,
  writeContract,
  type ShellContractArtifact,
} from "shell-sdk/contracts";
import { parseBytecode } from "../scripts/lib/bytecode.mjs";
import { parseChainId } from "../scripts/lib/chain-id.mjs";
import { parseTokenId } from "../scripts/lib/token-id.mjs";

const ABI = parseAbi([
  "constructor(string name,string symbol)",
  "function mint(bytes32 to,string uri) returns (uint256 tokenId)",
  "function ownerOf(uint256 tokenId) view returns (bytes32)",
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function totalSupply() view returns (uint256)",
]);

type ReadResult = {
  key: string;
  supply: string;
  owner: string;
  uri: string;
};

type LogEntry = {
  id: number;
  level: "info" | "ok" | "error";
  text: string;
};

const DEFAULT_BYTECODE_PLACEHOLDER = "Run npm run compile, then paste artifacts/ShellNft.compiled.json bytecode here.";

function parseShellAddress(value: string): `0x${string}` | null {
  if (!/^0x[0-9a-fA-F]{64}$/.test(value)) return null;
  return value.toLowerCase() as `0x${string}`;
}

export default function App() {
  const [rpcUrl, setRpcUrl] = useState("http://127.0.0.1:8545");
  const [chainId, setChainId] = useState("1337");
  const [keystoreJson, setKeystoreJson] = useState("");
  const [password, setPassword] = useState("");
  const [bytecode, setBytecode] = useState("");
  const [contractAddress, setContractAddress] = useState("");
  const [tokenUri, setTokenUri] = useState("ipfs://example/shell-nft-1.json");
  const [tokenId, setTokenId] = useState("1");
  const [busy, setBusy] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [lastRead, setLastRead] = useState<ReadResult | null>(null);

  const readKey = JSON.stringify([rpcUrl, chainId, contractAddress, tokenId]);
  const result = lastRead?.key === readKey ? lastRead : null;

  const validRpcUrl = useMemo(() => {
    try {
      validateRpcUrl(rpcUrl);
      // The SDK also accepts WebSocket URLs, but this form uses rpcHttpUrl.
      const { protocol } = new URL(rpcUrl);
      return protocol === "http:" || protocol === "https:";
    } catch {
      return false;
    }
  }, [rpcUrl]);
  const parsedChainId = useMemo(() => {
    try {
      return parseChainId(chainId);
    } catch {
      return null;
    }
  }, [chainId]);
  const parsedTokenId = useMemo(() => {
    try {
      return parseTokenId(tokenId);
    } catch {
      return null;
    }
  }, [tokenId]);
  const parsedBytecode = useMemo(() => parseBytecode(bytecode), [bytecode]);
  const invalidBytecode = bytecode !== "" && parsedBytecode === null;
  const contract = parseShellAddress(contractAddress);
  const invalidContract = contractAddress !== "" && contract === null;
  const emptyTokenUri = tokenUri === "";
  const canTransact = validRpcUrl && keystoreJson.trim() && password.trim() && parsedChainId !== null;

  function log(level: LogEntry["level"], text: string) {
    setLogs((entries) => [{ id: Date.now() + Math.random(), level, text }, ...entries].slice(0, 30));
  }

  async function getSigner() {
    const keystore = JSON.parse(keystoreJson);
    return decryptKeystore(keystore, password);
  }

  async function run(label: string, fn: () => Promise<void>) {
    if (!validRpcUrl) return;
    setBusy(true);
    log("info", label);
    try {
      await fn();
      log("ok", `${label} complete`);
    } catch (error) {
      log("error", error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function deploy() {
    if (parsedChainId === null || parsedBytecode === null) return;
    await run("Deploying ShellNft", async () => {
      const provider = createShellProvider({ rpcHttpUrl: rpcUrl });
      const signer = await getSigner();
      const artifact: ShellContractArtifact = {
        contractName: "ShellNft",
        abi: ABI,
        bytecode: parsedBytecode,
      };
      const result = await deployContract({
        provider,
        signer,
        chainId: parsedChainId,
        artifact,
        constructorArgs: ["Shell Tutorial NFT", "SNFT"],
        gasLimit: 1_800_000,
        includePublicKey: true,
        wait: true,
        timeoutMs: 180_000,
      });
      if (!result.contractAddress) throw new Error("Missing contractAddress in deploy receipt");
      setContractAddress(result.contractAddress);
      log("ok", `deploy tx ${result.hash}`);
      log("ok", `contract ${result.contractAddress}`);
    });
  }

  async function mint() {
    if (parsedChainId === null || contract === null || emptyTokenUri) return;
    await run("Minting NFT", async () => {
      const signer = await getSigner();
      const provider = createShellProvider({ rpcHttpUrl: rpcUrl });
      const to = parseShellAddress(signer.getAddress());
      if (to === null) throw new Error("owner must be 0x + 64 hex chars");
      const result = await writeContract({
        provider,
        signer,
        chainId: parsedChainId,
        address: contract,
        abi: ABI,
        functionName: "mint",
        args: [to, tokenUri],
        gasLimit: 180_000,
        wait: true,
        timeoutMs: 180_000,
      });
      setLastRead(null);
      log("ok", `mint tx ${result.hash}`);
    });
  }

  async function read() {
    if (contract === null || parsedTokenId === null) return;
    setLastRead(null);

    await run("Reading NFT", async () => {
      const provider = createShellProvider({ rpcHttpUrl: rpcUrl });
      const total = await readContract({ provider, address: contract, abi: ABI, functionName: "totalSupply" });
      const owner = await readContract({ provider, address: contract, abi: ABI, functionName: "ownerOf", args: [parsedTokenId] });
      const uri = await readContract({ provider, address: contract, abi: ABI, functionName: "tokenURI", args: [parsedTokenId] });
      setLastRead({ key: readKey, supply: String(total), owner: String(owner), uri: String(uri) });
    });
  }

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="topbar">
          <div>
            <h1>Shell NFT DAPP</h1>
            <p>Deploy and mint a Shell-native NFT with full 32-byte owners.</p>
          </div>
          <span className={busy ? "status busy" : "status"}>{busy ? "Working" : "Ready"}</span>
        </header>

        <div className="grid">
          <section className="panel">
            <h2>Connection</h2>
            <label>
              <span id="rpc-url-label">RPC URL</span>
              <input
                aria-labelledby="rpc-url-label"
                value={rpcUrl}
                onChange={(event) => setRpcUrl(event.target.value)}
                aria-invalid={!validRpcUrl}
                aria-describedby={!validRpcUrl ? "rpc-url-error" : undefined}
              />
              {!validRpcUrl && (
                <small id="rpc-url-error">Enter a public HTTPS RPC URL or a local endpoint such as http://127.0.0.1:8545.</small>
              )}
            </label>
            <label>
              <span id="chain-id-label">Chain ID</span>
              <input
                aria-labelledby="chain-id-label"
                value={chainId}
                onChange={(event) => setChainId(event.target.value)}
                aria-invalid={parsedChainId === null}
                aria-describedby={parsedChainId === null ? "chain-id-error" : undefined}
              />
              {parsedChainId === null && (
                <small id="chain-id-error">Enter a decimal integer from 1 to 9007199254740991 without leading zeros.</small>
              )}
            </label>
            <label>
              Keystore JSON
              <textarea rows={8} value={keystoreJson} onChange={(event) => setKeystoreJson(event.target.value)} />
            </label>
            <label>
              Password
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
          </section>

          <section className="panel">
            <h2>Contract</h2>
            <label>
              <span id="bytecode-label">Bytecode</span>
              <textarea
                aria-labelledby="bytecode-label"
                rows={6}
                placeholder={DEFAULT_BYTECODE_PLACEHOLDER}
                value={bytecode}
                onChange={(event) => setBytecode(event.target.value)}
                aria-invalid={invalidBytecode}
                aria-describedby={invalidBytecode ? "bytecode-error" : undefined}
              />
              {invalidBytecode && <small id="bytecode-error">Enter 0x followed by one or more pairs of hex digits.</small>}
            </label>
            <label>
              <span id="contract-address-label">Contract Address</span>
              <input
                aria-labelledby="contract-address-label"
                value={contractAddress}
                onChange={(event) => setContractAddress(event.target.value)}
                placeholder="0x + 64 hex"
                aria-invalid={invalidContract}
                aria-describedby={invalidContract ? "contract-address-error" : undefined}
              />
              {invalidContract && <small id="contract-address-error">Enter 0x followed by 64 hex digits.</small>}
            </label>
            <label>
              <span id="token-id-label">Token ID</span>
              <input
                aria-labelledby="token-id-label"
                inputMode="numeric"
                value={tokenId}
                onChange={(event) => setTokenId(event.target.value)}
                aria-invalid={parsedTokenId === null}
                aria-describedby={parsedTokenId === null ? "token-id-error" : undefined}
              />
              {parsedTokenId === null && (
                <small id="token-id-error">Enter 0 or a positive decimal integer without leading zeros that fits in uint256.</small>
              )}
            </label>
            <div className="button-row">
              <button disabled={busy || !canTransact || parsedBytecode === null} onClick={deploy}>Deploy</button>
              <button disabled={busy || !validRpcUrl || contract === null || parsedTokenId === null} onClick={read}>Read</button>
            </div>
          </section>

          <section className="panel">
            <h2>Mint</h2>
            <label>
              <span id="token-uri-label">Token URI</span>
              <input
                aria-labelledby="token-uri-label"
                value={tokenUri}
                onChange={(event) => setTokenUri(event.target.value)}
                aria-invalid={emptyTokenUri}
                aria-describedby={emptyTokenUri ? "token-uri-error" : undefined}
              />
              {emptyTokenUri && <small id="token-uri-error">Token URI must not be empty.</small>}
            </label>
            <div className="button-row">
              <button disabled={busy || !canTransact || contract === null || emptyTokenUri} onClick={mint}>Mint to Signer</button>
            </div>
            <dl className="results">
              <dt>Total Supply</dt>
              <dd>{result?.supply || "-"}</dd>
              <dt>Owner</dt>
              <dd>{result?.owner || "-"}</dd>
              <dt>Token URI</dt>
              <dd>{result?.uri || "-"}</dd>
            </dl>
          </section>

          <section className="panel log-panel">
            <h2>Activity</h2>
            <div className="logs">
              {logs.length === 0 ? <p className="muted">No activity yet</p> : logs.map((entry) => (
                <div className={`log ${entry.level}`} key={entry.id}>{entry.text}</div>
              ))}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
