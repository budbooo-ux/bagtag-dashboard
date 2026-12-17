import { useEffect, useState } from "react";

// Where the dashboard reads its numbers from. Defaults to public/data.json.
// Set VITE_DATA_URL (e.g. "/api/data") in Vercel to point at a live source
// instead; it must return the same JSON shape as public/data.json.
const DATA_URL = import.meta.env.VITE_DATA_URL || "/data.json";

const box = {
  minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
  background: "#0b0f1a", color: "#cbd5e1", fontFamily: "system-ui, sans-serif", padding: 24, textAlign: "center",
};

export default function DataLoader({ children }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch(DATA_URL, { cache: "no-store" })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(setData)
      .catch(e => setError(e.message));
  }, []);

  if (error) return <div style={box}>Couldn't load dashboard data from {DATA_URL} ({error}).</div>;
  if (!data) return <div style={box}>Loading dashboard data…</div>;
  return children(data);
}
