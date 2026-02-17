import * as anchor from "@coral-xyz/anchor";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import idl from "../target/idl/stockfun_mvp.json" assert { type: "json" };

type CliArgs = {
  symbol: string;
  start: number;
  interval: number;
  drift: number;
  jitter: number;
};

const argv = yargs(hideBin(process.argv))
  .option("symbol", { type: "string", default: "BABA" })
  .option("start", { type: "number", demandOption: true })
  .option("interval", { type: "number", default: 5 })
  .option("drift", { type: "number", default: 0 })
  .option("jitter", { type: "number", default: 0.8 })
  .strict()
  .parseSync() as CliArgs;

const SCALE = 10_000;
const PROGRAM_ID = new anchor.web3.PublicKey((idl as any).address);

const symbol = argv.symbol.trim().toUpperCase();
let currentPrice = argv.start;

function encodePrice(value: number): anchor.BN {
  return new anchor.BN(Math.round(value * SCALE));
}

function stepPrice(prev: number): number {
  const randomShift = (Math.random() - 0.5) * 2 * argv.jitter;
  const next = prev + argv.drift + randomShift;
  return Math.max(0.01, Number(next.toFixed(2)));
}

async function run(): Promise<void> {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = new anchor.Program(idl as anchor.Idl, PROGRAM_ID, provider);
  const [oraclePda] = anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from("oracle"), Buffer.from(symbol)],
    PROGRAM_ID,
  );

  try {
    await program.methods
      .initializeOracle(symbol, encodePrice(currentPrice))
      .accounts({
        oracle: oraclePda,
        authority: provider.wallet.publicKey,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();
    console.log(`Created oracle ${oraclePda.toBase58()} for ${symbol}`);
  } catch (err) {
    console.log(`Oracle ${oraclePda.toBase58()} already exists or init skipped:`, (err as Error).message);
  }

  console.log(`Starting feeder for ${symbol} with initial price ${currentPrice}`);

  while (true) {
    currentPrice = stepPrice(currentPrice);

    await program.methods
      .setPrice(symbol, encodePrice(currentPrice))
      .accounts({
        oracle: oraclePda,
        authority: provider.wallet.publicKey,
      })
      .rpc();

    console.log(`${new Date().toISOString()} ${symbol}: ${currentPrice.toFixed(2)}`);
    await new Promise((resolve) => setTimeout(resolve, argv.interval * 1000));
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
