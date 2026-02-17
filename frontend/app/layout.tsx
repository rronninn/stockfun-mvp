import "./globals.css";
import "@solana/wallet-adapter-react-ui/styles.css";
import { ReactNode } from "react";
import { WalletContextProvider } from "@/components/wallet-provider";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <WalletContextProvider>{children}</WalletContextProvider>
      </body>
    </html>
  );
}
