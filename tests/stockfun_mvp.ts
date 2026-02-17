import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { StockfunMvp } from "../target/types/stockfun_mvp";

describe("stockfun_mvp", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.StockfunMvp as Program<StockfunMvp>;

  it("IDL smoke test", async () => {
    if (!program.programId) {
      throw new Error("Program ID is missing");
    }
  });
});
