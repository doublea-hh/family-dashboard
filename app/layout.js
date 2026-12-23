import "./globals.css";

export const metadata = {
  title: "Family HQ",
  description: "Private family dashboard",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
