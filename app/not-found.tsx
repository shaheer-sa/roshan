import Link from "next/link";
export default function NotFound() {
  return (
    <main className="empty">
      <h1 className="t-h2">Page not found</h1>
      <Link href="/home" className="btn btn-primary" style={{ maxWidth: 240 }}>Go to Home</Link>
    </main>
  );
}
