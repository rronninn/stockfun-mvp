export const PROGRAM_ID = "StoCkFuNmvp111111111111111111111111111111111";

export const STOCKFUN_IDL = {
  address: PROGRAM_ID,
  metadata: {
    name: "stockfun_mvp",
    version: "0.1.0",
    spec: "0.1.0"
  },
  instructions: [
    { name: "openPosition" },
    { name: "closePosition" }
  ]
};
