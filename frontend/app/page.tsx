"use client";

import * as anchor from "@coral-xyz/anchor";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useMemo, useState } from "react";
import { PROGRAM_ID } from "@/lib/stockfun-idl";

type Side = "buy" | "sell";
type PositionItem = {
  pubkey: string;
  symbol: string;
  side: Side;
  entry: number;
  status: "open" | "closed";
  pnlPct?: number;
};

const SCALE = 10_000;

export default function Home() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [price, setPrice] = useState(75);
  const [history, setHistory] = useState<number[]>([75]);
  const [size, setSize] = useState(1);
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const provider = useMemo(() => {
    if (!wallet.publicKey || !wallet.signTransaction) return null;
    return new anchor.AnchorProvider(connection, wallet as anchor.Wallet, { commitment: "confirmed" });
  }, [connection, wallet]);

  const programId = new PublicKey(PROGRAM_ID);
  const symbol = "BABA";

  const tick = () => {
    const next = Math.max(1, Number((price + (Math.random() - 0.5) * 1.2).toFixed(2)));
    setPrice(next);
    setHistory((prev) => [...prev.slice(-30), next]);
  };

  const openPosition = async (side: Side) => {
    setError(null);
    if (!provider || !wallet.publicKey) {
      setError("Connect wallet first");
      return;
    }

    try {
      const positionId = Date.now();
      const [oraclePda] = PublicKey.findProgramAddressSync([Buffer.from("oracle"), Buffer.from(symbol)], programId);
      const [positionPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("position"), wallet.publicKey.toBuffer(), new anchor.BN(positionId).toArrayLike(Buffer, "le", 8)],
        programId,
      );

      const program = new anchor.Program((await import("../../target/idl/stockfun_mvp.json")).default as anchor.Idl, programId, provider);

      await program.methods
        .openPosition(symbol, side === "buy" ? { buy: {} } : { sell: {} }, new anchor.BN(size), new anchor.BN(positionId))
        .accounts({
          oracle: oraclePda,
          position: positionPda,
          owner: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      setPositions((prev) => [{ pubkey: positionPda.toBase58(), symbol, side, entry: price, status: "open" }, ...prev]);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const closePosition = async (pubkey: string) => {
    setPositions((prev) =>
      prev.map((p) => {
        if (p.pubkey !== pubkey || p.status === "closed") return p;
        const pnl = p.side === "buy" ? ((price - p.entry) / p.entry) * 100 : ((p.entry - price) / p.entry) * 100;
        return { ...p, status: "closed", pnlPct: pnl };
      }),
    );
  };

  return (
    <main>
      <h1>Stock.fun MVP (Solana Devnet)</h1>
      <div className="card row">
        <WalletMultiButton />
        <button className="secondary" onClick={tick}>Mock tick</button>
        <span className="small">For demo, UI keeps a local mini chart while oracle updates on-chain via feeder.</span>
      </div>

      <div className="card">
        <h2>{symbol} quote</h2>
        <h3>${price.toFixed(2)}</h3>
        <div className="small">recent: {history.map((p) => p.toFixed(2)).join(" · ")}</div>
      </div>

      <div className="card row">
        <label>
          Size
          <input type="number" value={size} min={1} onChange={(e) => setSize(Number(e.target.value))} />
        </label>
        <button onClick={() => openPosition("buy")}>Buy / Open long</button>
        <button className="secondary" onClick={() => openPosition("sell")}>Sell / Open short</button>
      </div>

      {error && <div className="card danger">{error}</div>}

      <div className="card">
        <h2>Positions</h2>
        {positions.length === 0 && <div className="small">No positions yet.</div>}
        {positions.map((p) => (
          <div key={p.pubkey} className="list-item row">
            <strong>{p.symbol}</strong>
            <span>{p.side.toUpperCase()}</span>
            <span>entry: ${p.entry.toFixed(2)}</span>
            <span>current: ${price.toFixed(2)}</span>
            <span className={((p.pnlPct ?? 0) >= 0 ? "positive" : "negative")}>{p.pnlPct !== undefined ? `${p.pnlPct.toFixed(2)}%` : "open"}</span>
            {p.status === "open" ? <button className="danger" onClick={() => closePosition(p.pubkey)}>Close</button> : <span className="small">closed</span>}
          </div>
        ))}
      </div>
    </main>
  );
}
