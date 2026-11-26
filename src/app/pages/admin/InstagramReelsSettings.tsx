import { useEffect, useState } from "react";
import { ExternalLink, Instagram, Loader2 } from "lucide-react";

/**
 * Admin > Settings: reel links for the home page "Watch AutoApply CV in action" slider. One link per line, shown in
 * this order after any reels found automatically (INSTAGRAM_ACCESS_TOKEN). Empty list + no token = "Follow us" block.
 */
export function InstagramReelsSettings() {
  const [text, setText] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const [tokenSet, setTokenSet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/settings/instagram-reels", { credentials: "include" })
      .then((r) => r.json())
      .then((body) => {
        const links: string[] = body?.data?.links || [];
        setSaved(links);
        setText(links.join("\n"));
        setTokenSet(Boolean(body?.data?.tokenSet));
      })
      .catch(() => setMessage({ ok: false, text: "Could not load the saved reels." }));
  }, []);

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const links = text.split(/[\s,]+/).map((l) => l.trim()).filter(Boolean);
      const res = await fetch("/api/admin/settings/instagram-reels", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ links }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) throw new Error(body?.message || "Could not save");
      setSaved(body.data.links);
      setText(body.data.links.join("\n"));
      setMessage({ ok: true, text: `Saved ${body.data.links.length} reel${body.data.links.length === 1 ? "" : "s"}. The home page shows them within about 5 minutes.` });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Could not save" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border-2 border-gray-200 p-6 space-y-4">
      <div>
        <h2 className="font-bold text-gray-900 inline-flex items-center gap-2">
          <Instagram className="w-4 h-4 text-[#c13584]" /> Instagram reels (home page)
        </h2>
        <p className="text-xs text-gray-500 mt-1">
          Paste reel links, one per line (Instagram app: ⋯ → Copy link). They play in the home page slider in this order
          {tokenSet ? ", after the reels found automatically." : ". Automatic detection is off (no INSTAGRAM_ACCESS_TOKEN), so only these show."}
        </p>
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        placeholder={"https://www.instagram.com/reel/ABC123xyz/\nhttps://www.instagram.com/reel/DEF456uvw/"}
        className="w-full rounded-xl border border-gray-300 px-3 py-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-purple-200"
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-xl bg-[#6047f5] px-4 py-2 text-sm font-bold text-white hover:bg-[#4f37e0] disabled:opacity-60"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Save reels
        </button>
        {message && <span className={`text-xs font-medium ${message.ok ? "text-emerald-700" : "text-rose-700"}`}>{message.text}</span>}
      </div>
      {saved.length > 0 && (
        <ul className="space-y-1">
          {saved.map((link, i) => (
            <li key={link} className="flex items-center gap-2 text-xs text-gray-600">
              <span className="w-5 text-gray-400 tabular-nums">{i + 1}.</span>
              <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 truncate text-[#6047f5] hover:underline">
                {link} <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
