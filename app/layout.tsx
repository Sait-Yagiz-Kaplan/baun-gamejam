import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "./globals.css";
export const metadata = {
  title: "BAUN GameJam",
  description: "Balıkesir Üniversitesi oyun geliştirme maratonu",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
