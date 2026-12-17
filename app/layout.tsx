import "./styles.css";
export const metadata = {
  title: "Review Desk",
  description: "Create, review and track requests in a sample workspace.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
