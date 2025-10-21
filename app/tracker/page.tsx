"use client";

import React, { useEffect, useState } from "react";
import {
  useCallTool,
  useWidgetProps,
  useOpenExternal,
  useDisplayMode,
  useRequestDisplayMode,
} from "../hooks";

type Item = {
  code: string;
  statusText: string;
  recipient?: string;
  events: { date?: string; time?: string; description: string; location?: string }[];
};

export default function TrackerWidget() {
  const props = useWidgetProps<{ barcode?: string; items?: Item[] }>();
  const initialBarcode = props?.barcode ?? "";
  const [barcode, setBarcode] = useState(initialBarcode);
  const [items, setItems] = useState<Item[] | null>(props?.items ?? null);
  const [loading, setLoading] = useState(false);
  const callTool = useCallTool();
  const openExternal = useOpenExternal();
  const displayMode = useDisplayMode();
  const requestDisplayMode = useRequestDisplayMode();

  useEffect(() => {
    if (props?.items) setItems(props.items);
  }, [props]);

  const doTrack = async (b?: string) => {
    const q = (b ?? barcode).trim();
    if (!q) return;
    setLoading(true);
    setItems(null);
    try {
      const res = await callTool?.("track_thailand_post", { barcode: q });
      if (res?.result) {
        try {
          const parsed = JSON.parse(res.result);
          if (Array.isArray(parsed.items)) {
            setItems(parsed.items);
            setLoading(false);
            return;
          }
        } catch(error) {
          console.error(error)
        }
      }

      // fallback: call our own API directly (same origin)
      const url = `/api/track?barcode=${encodeURIComponent(q)}`;
      const r = await fetch(url);
      const j = await r.json();
      if (j?.items) setItems(j.items);
    } catch (err: any) {
      console.error("track error", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ fontFamily: "Inter, system-ui, sans-serif", padding: 18, maxWidth: 820 }}>
      <h3 style={{ margin: 0 }}>Thailand Post Tracker</h3>
      <p style={{ marginTop: 6, marginBottom: 12, color: "#666", fontSize: 13 }}>
        Enter a 13-digit item number (e.g., EF582568151TH)
      </p>

      <div style={{ display: "flex", gap: 8 }}>
        <input
          value={barcode}
          onChange={(e) => setBarcode(e.target.value)}
          placeholder="EF582568151TH"
          style={{ flex: 1, padding: 10, borderRadius: 8, border: "1px solid #ddd" }}
        />
        <button onClick={() => doTrack()} disabled={loading} style={{ padding: "8px 12px", borderRadius: 8 }}>
          {loading ? "Searching..." : "Track"}
        </button>
      </div>

      <div style={{ marginTop: 14 }}>
        {items && items.length === 0 && <div>No results found.</div>}
        {items &&
          items.map((it) => (
            <div key={it.code} style={{ marginTop: 12, padding: 12, borderRadius: 8, border: "1px solid #eee" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <strong>{it.code}</strong>
                  {it.statusText && (
                    <div style={{ color: "#0f766e", fontSize: 13 }}>{it.statusText}</div>
                  )}
                  {it.recipient && <div style={{ color: "#666", fontSize: 13 }}>Recipient: {it.recipient}</div>}
                </div>
                <div>
                  <a
                    onClick={() =>
                      openExternal(`https://track.thailandpost.co.th?barcode=${encodeURIComponent(it.code)}`)
                    }
                    style={{ fontSize: 13 }}
                  >
                    Open ThailandPost
                  </a>
                </div>
              </div>

              <div style={{ marginTop: 10 }}>
                {it.events && it.events.length > 0 ? (
                  <ol style={{ paddingLeft: 16 }}>
                    {it.events.map((ev, i) => (
                      <li key={i} style={{ marginBottom: 8 }}>
                        <div style={{ fontSize: 13, color: "#333" }}>
                          <strong>{ev.date ?? ""} {ev.time ?? ""}</strong>
                        </div>
                        <div style={{ fontSize: 13, color: "#555" }}>{ev.description}</div>
                        {ev.location && <div style={{ fontSize: 12, color: "#888" }}>{ev.location}</div>}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div style={{ color: "#666" }}>No events available</div>
                )}
              </div>
            </div>
          ))}
      </div>

      {displayMode !== "fullscreen" && (
        <div style={{ marginTop: 12 }}>
          <button
            onClick={() => requestDisplayMode("fullscreen")}
            style={{ padding: "6px 10px", borderRadius: 8 }}
          >
            Open fullscreen
          </button>
        </div>
      )}
    </div>
  );
}
