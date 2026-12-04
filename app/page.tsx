export default function Splash() {
  return (
    <main style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "var(--primary-600)", color: "white", gap: 12 }}>
      <div style={{ width: 72, height: 72, borderRadius: "50%", background: "var(--accent-sun)" }} />
      <h1 style={{ fontSize: 40, fontWeight: 700 }}>Roshan</h1>
      <p className="urdu" style={{ fontSize: 28 }}>روشن</p>
      <p style={{ fontSize: 16, opacity: 0.9 }}>Know your units before the bill comes</p>
    </main>
  );
}
