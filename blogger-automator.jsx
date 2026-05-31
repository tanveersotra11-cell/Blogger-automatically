import { useState, useRef, useCallback } from "react";

// ── Claude API ──────────────────────────────────────────────────────────────
async function callClaude(systemPrompt, userPrompt, onChunk) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      stream: false,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  const text = data.content?.[0]?.text || "";
  if (onChunk) onChunk(text);
  return text;
}

// ── Data ────────────────────────────────────────────────────────────────────
const TRIGGER_APPS = [
  { id: "rss",      icon: "📡", name: "RSS Feed",       color: "#f97316", desc: "New article published" },
  { id: "sheets",   icon: "📊", name: "Google Sheets",  color: "#22c55e", desc: "New row added" },
  { id: "gmail",    icon: "📧", name: "Gmail",           color: "#ef4444", desc: "New email received" },
  { id: "twitter",  icon: "𝕏",  name: "Twitter / X",    color: "#1d9bf0", desc: "New mention or keyword" },
  { id: "webhook",  icon: "🔗", name: "Webhook",         color: "#8b5cf6", desc: "HTTP POST received" },
  { id: "schedule", icon: "⏰", name: "Schedule",        color: "#06b6d4", desc: "Time-based trigger" },
];

const ACTION_APPS = [
  { id: "write_post",    icon: "✍️", name: "Write Blog Post",   color: "#6366f1", desc: "AI writes full post", aiPowered: true },
  { id: "seo_optimize",  icon: "🔍", name: "SEO Optimize",      color: "#0ea5e9", desc: "AI optimizes content", aiPowered: true },
  { id: "social_post",   icon: "📱", name: "Social Media Post", color: "#ec4899", desc: "Post to all platforms" },
  { id: "email_news",    icon: "💌", name: "Email Newsletter",   color: "#f59e0b", desc: "Send to subscribers" },
  { id: "translate",     icon: "🌐", name: "Translate Post",    color: "#10b981", desc: "AI translates content", aiPowered: true },
  { id: "summarize",     icon: "📋", name: "Summarize",         color: "#8b5cf6", desc: "AI creates summary", aiPowered: true },
  { id: "image_gen",     icon: "🎨", name: "Generate Image",    color: "#f97316", desc: "AI creates thumbnail", aiPowered: true },
  { id: "notify",        icon: "🔔", name: "Send Notification", color: "#64748b", desc: "Slack / Telegram / Email" },
  { id: "publish",       icon: "🚀", name: "Publish to Blog",   color: "#22c55e", desc: "Blogger / WordPress" },
];

const TEMPLATES = [
  {
    id: "t1",
    name: "Full Auto-Blog Pipeline",
    emoji: "🤖",
    desc: "Topic → AI writes post → SEO optimize → Publish → Social share",
    color: "#6366f1",
    steps: ["sheets", "write_post", "seo_optimize", "publish", "social_post"],
  },
  {
    id: "t2",
    name: "News Curation Bot",
    emoji: "📡",
    desc: "RSS feed → AI summarizes → Draft post → Email notify",
    color: "#0ea5e9",
    steps: ["rss", "summarize", "write_post", "email_news"],
  },
  {
    id: "t3",
    name: "Social Media Auto-Post",
    emoji: "📱",
    desc: "New blog post → Translate → Post to all social platforms",
    color: "#ec4899",
    steps: ["webhook", "translate", "social_post", "notify"],
  },
  {
    id: "t4",
    name: "Weekly Newsletter",
    emoji: "💌",
    desc: "Schedule → Collect posts → AI writes digest → Send newsletter",
    color: "#f59e0b",
    steps: ["schedule", "summarize", "email_news", "notify"],
  },
];

const AI_PROMPTS = {
  write_post: (topic, blog) =>
    `You are an expert blogger. Write a complete, SEO-optimized blog post about: "${topic}"
${blog ? `Blog niche/URL: ${blog}` : ""}
Include: Engaging title, introduction, 4-5 main sections with H2 headings, bullet points where relevant, conclusion with CTA.
Make it 600-800 words, conversational yet authoritative.`,

  seo_optimize: (content, blog) =>
    `You are an SEO expert. Optimize this blog content for search engines:
"${content.slice(0, 400)}..."
Provide:
1. **Optimized Title** (with primary keyword)
2. **Meta Description** (155 chars)
3. **Focus Keyword** & density recommendation
4. **5 LSI Keywords** to add
5. **Internal Link suggestions**
6. **Schema markup type**
7. **Overall SEO Score** (estimate) with 3 quick fixes`,

  summarize: (content, blog) =>
    `Summarize this content for a blog post intro or newsletter:
"${content}"
Provide:
- **One-line hook** (attention-grabbing)
- **3-sentence summary**
- **Key takeaways** (3 bullet points)
- **Suggested blog angle** to cover this topic uniquely`,

  translate: (content, blog) =>
    `Translate this blog content to Urdu (Roman/Arabic script) while keeping it SEO-friendly and natural:
"${content}"
Also provide the translated meta description and title.`,

  social_post: (content, blog) =>
    `Create social media posts from this blog content:
"${content.slice(0, 300)}..."
Write:
1. **Twitter/X post** (280 chars, with hashtags)
2. **Facebook post** (engaging, 2-3 sentences + hashtags)
3. **LinkedIn post** (professional tone, 3-4 sentences)
4. **Instagram caption** (casual, emojis, hashtags)
5. **Pinterest description** (keyword-rich)`,

  image_gen: (content, blog) =>
    `Suggest thumbnail/featured image ideas for this blog post:
"${content.slice(0, 200)}..."
Provide:
1. **3 image concepts** with detailed descriptions
2. **Color palette** recommendation
3. **Text overlay** suggestions
4. **Canva search terms** to find matching stock photos
5. **Alt text** for SEO`,
};

// ── Components ──────────────────────────────────────────────────────────────
function Badge({ children, color }) {
  return (
    <span style={{
      background: color + "22", color, border: `1px solid ${color}44`,
      borderRadius: 20, fontSize: 10, fontWeight: 700,
      padding: "2px 8px", letterSpacing: "0.06em",
    }}>{children}</span>
  );
}

function AppCard({ app, selected, onClick, type }) {
  return (
    <div onClick={onClick} style={{
      background: selected ? app.color + "15" : "#fff",
      border: `2px solid ${selected ? app.color : "#e2e8f0"}`,
      borderRadius: 12, padding: "12px 14px", cursor: "pointer",
      transition: "all 0.18s", display: "flex", alignItems: "center", gap: 10,
      boxShadow: selected ? `0 0 0 3px ${app.color}22` : "0 1px 3px #0000000a",
    }}>
      <div style={{
        width: 38, height: 38, borderRadius: 10, flexShrink: 0,
        background: app.color + "18", display: "flex", alignItems: "center",
        justifyContent: "center", fontSize: 18, border: `1px solid ${app.color}33`,
      }}>{app.icon}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 12, color: "#1e293b", display: "flex", alignItems: "center", gap: 5 }}>
          {app.name}
          {app.aiPowered && <Badge color="#6366f1">AI</Badge>}
        </div>
        <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{app.desc}</div>
      </div>
      {selected && <span style={{ color: app.color, fontSize: 16, flexShrink: 0 }}>✓</span>}
    </div>
  );
}

function StepNode({ step, index, color, icon, name, isLast }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{
        background: color + "18", border: `2px solid ${color}`,
        borderRadius: 14, padding: "10px 16px", display: "flex",
        alignItems: "center", gap: 8, minWidth: 160,
        boxShadow: `0 2px 12px ${color}22`,
      }}>
        <div style={{ width: 28, height: 28, background: color, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, color: "#fff", flexShrink: 0 }}>{icon}</div>
        <div>
          <div style={{ fontSize: 10, color: color, fontWeight: 700, letterSpacing: "0.08em" }}>STEP {index + 1}</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#1e293b" }}>{name}</div>
        </div>
      </div>
      {!isLast && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", margin: "4px 0" }}>
          <div style={{ width: 2, height: 16, background: "linear-gradient(#cbd5e1,#94a3b8)" }} />
          <div style={{ color: "#94a3b8", fontSize: 14, lineHeight: 1 }}>▼</div>
        </div>
      )}
    </div>
  );
}

// ── Main App ────────────────────────────────────────────────────────────────
export default function BloggerAutomator() {
  const [view, setView] = useState("home"); // home | builder | runner | templates
  const [trigger, setTrigger] = useState(null);
  const [actions, setActions] = useState([]);
  const [workflowName, setWorkflowName] = useState("My Automation");
  const [inputContent, setInputContent] = useState("");
  const [blogUrl, setBlogUrl] = useState("");
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState([]); // [{action, output, done}]
  const [activeResult, setActiveResult] = useState(null);
  const [savedWorkflows, setSavedWorkflows] = useState([]);

  const allSteps = trigger
    ? [{ ...TRIGGER_APPS.find(t => t.id === trigger), type: "trigger" }, ...actions.map(a => ({ ...ACTION_APPS.find(x => x.id === a), type: "action" }))]
    : [];

  function toggleAction(id) {
    setActions(prev => prev.includes(id) ? prev.filter(a => a !== id) : [...prev, id]);
  }

  function loadTemplate(tpl) {
    const [trig, ...acts] = tpl.steps;
    setTrigger(trig);
    setActions(acts.filter(a => ACTION_APPS.find(x => x.id === a)));
    setWorkflowName(tpl.name);
    setView("builder");
  }

  function saveWorkflow() {
    setSavedWorkflows(w => [...w, { id: Date.now(), name: workflowName, trigger, actions, steps: allSteps.length }]);
    alert("✅ Workflow saved!");
  }

  async function runWorkflow() {
    if (!trigger || actions.length === 0) return;
    if (!inputContent.trim()) return;
    setRunning(true);
    setResults([]);
    setView("runner");

    const actionList = actions.filter(a => AI_PROMPTS[a]);
    const initialResults = actionList.map(a => ({ action: a, output: "", done: false }));
    setResults(initialResults);

    let currentContent = inputContent;

    for (let i = 0; i < actionList.length; i++) {
      const actionId = actionList[i];
      const app = ACTION_APPS.find(x => x.id === actionId);
      const promptFn = AI_PROMPTS[actionId];
      if (!promptFn) continue;

      try {
        const output = await callClaude(
          "You are an expert AI assistant for bloggers. Format your response clearly with markdown headers and bullet points.",
          promptFn(currentContent, blogUrl)
        );
        currentContent = output;
        setResults(prev => prev.map((r, idx) => idx === i ? { ...r, output, done: true } : r));
        setActiveResult(i);
      } catch (e) {
        setResults(prev => prev.map((r, idx) => idx === i ? { ...r, output: "❌ Error: " + e.message, done: true } : r));
      }
    }
    setRunning(false);
  }

  function renderMarkdown(text) {
    return text
      .replace(/^### (.+)$/gm, '<h3 style="color:#1e40af;font-size:13px;margin:14px 0 6px;font-weight:700">$1</h3>')
      .replace(/^## (.+)$/gm, '<h2 style="color:#1d4ed8;font-size:15px;margin:18px 0 8px;font-weight:700;border-bottom:1px solid #dbeafe;padding-bottom:4px">$1</h2>')
      .replace(/^# (.+)$/gm, '<h1 style="color:#1e3a8a;font-size:16px;margin:16px 0 8px;font-weight:800">$1</h1>')
      .replace(/\*\*(.+?)\*\*/g, '<strong style="color:#1e40af">$1</strong>')
      .replace(/^- (.+)$/gm, '<div style="display:flex;gap:8px;margin:3px 0;font-size:13px;color:#374151"><span style="color:#3b82f6">•</span><span>$1</span></div>')
      .replace(/^\d+\. (.+)$/gm, (m, p) => `<div style="display:flex;gap:8px;margin:3px 0;font-size:13px;color:#374151"><span style="color:#6366f1;font-weight:700">›</span><span>${p}</span></div>`)
      .replace(/`(.+?)`/g, '<code style="background:#dbeafe;color:#1d4ed8;padding:1px 5px;border-radius:4px;font-size:11px">$1</code>')
      .replace(/\n\n/g, '<br/><br/>').replace(/\n/g, '<br/>');
  }

  // ── HOME ──
  if (view === "home") return (
    <div style={{ minHeight: "100vh", background: "#0f172a", fontFamily: "'Cabinet Grotesk','Segoe UI',sans-serif", color: "#e2e8f0" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cabinet+Grotesk:wght@400;500;700;800;900&display=swap');
        *{box-sizing:border-box}
        .card-hover{transition:all 0.2s}
        .card-hover:hover{transform:translateY(-3px);box-shadow:0 12px 32px #0000004a!important}
        .btn-primary{transition:all 0.18s}
        .btn-primary:hover{filter:brightness(1.1);transform:translateY(-1px)}
        @keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
        @keyframes pulse-ring{0%{transform:scale(0.95);opacity:1}100%{transform:scale(1.3);opacity:0}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
        .fade-up{animation:fadeUp 0.5s ease forwards}
      `}</style>

      {/* Nav */}
      <nav style={{ padding: "16px 32px", display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid #1e293b" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 34, height: 34, background: "linear-gradient(135deg,#6366f1,#8b5cf6)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>⚡</div>
          <span style={{ fontWeight: 900, fontSize: 18, letterSpacing: "-0.03em" }}>AutoBlog<span style={{ color: "#6366f1" }}>AI</span></span>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={() => setView("templates")} className="btn-primary" style={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 8, color: "#94a3b8", padding: "8px 16px", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 600 }}>📋 Templates</button>
          <button onClick={() => setView("builder")} className="btn-primary" style={{ background: "linear-gradient(135deg,#6366f1,#8b5cf6)", border: "none", borderRadius: 8, color: "#fff", padding: "8px 18px", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700, boxShadow: "0 4px 14px #6366f144" }}>+ New Workflow</button>
        </div>
      </nav>

      {/* Hero */}
      <div style={{ textAlign: "center", padding: "60px 32px 48px", maxWidth: 700, margin: "0 auto" }} className="fade-up">
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#1e293b", border: "1px solid #334155", borderRadius: 20, padding: "5px 14px", fontSize: 12, color: "#94a3b8", marginBottom: 24, fontWeight: 600 }}>
          <span style={{ width: 7, height: 7, background: "#4ade80", borderRadius: "50%", display: "inline-block", boxShadow: "0 0 8px #4ade80" }} />
          Zapier-level Automation · Powered by Claude AI
        </div>
        <h1 style={{ fontSize: 52, fontWeight: 900, letterSpacing: "-0.04em", margin: "0 0 16px", lineHeight: 1.1 }}>
          Automate Your Blog<br />
          <span style={{ background: "linear-gradient(135deg,#6366f1,#a78bfa,#ec4899)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Like Never Before</span>
        </h1>
        <p style={{ fontSize: 16, color: "#64748b", lineHeight: 1.7, marginBottom: 36 }}>
          Build powerful automation workflows. AI writes posts, optimizes SEO, posts to social media, sends newsletters — all on autopilot.
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <button onClick={() => setView("builder")} className="btn-primary" style={{ background: "linear-gradient(135deg,#6366f1,#8b5cf6)", border: "none", borderRadius: 12, color: "#fff", padding: "14px 28px", cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: 800, boxShadow: "0 8px 24px #6366f133", letterSpacing: "-0.01em" }}>
            ⚡ Build Workflow
          </button>
          <button onClick={() => setView("templates")} className="btn-primary" style={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 12, color: "#e2e8f0", padding: "14px 28px", cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: 700 }}>
            🚀 Use Template
          </button>
        </div>
      </div>

      {/* Feature cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16, padding: "0 32px 32px", maxWidth: 900, margin: "0 auto" }}>
        {[
          { icon: "🤖", title: "AI-Powered Actions", desc: "Claude AI writes, optimizes, translates, and summarizes your content automatically", color: "#6366f1" },
          { icon: "⚡", title: "Visual Workflow Builder", desc: "Drag-and-drop style builder — connect triggers to actions in seconds", color: "#0ea5e9" },
          { icon: "📡", title: "9,000+ Integrations", desc: "RSS, Gmail, Sheets, Blogger, WordPress, Twitter, Telegram and more", color: "#ec4899" },
        ].map(f => (
          <div key={f.title} className="card-hover" style={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 16, padding: "22px 20px", boxShadow: "0 2px 8px #00000033" }}>
            <div style={{ fontSize: 28, marginBottom: 10 }}>{f.icon}</div>
            <div style={{ fontWeight: 800, fontSize: 14, color: "#e2e8f0", marginBottom: 6 }}>{f.title}</div>
            <div style={{ fontSize: 12, color: "#64748b", lineHeight: 1.6 }}>{f.desc}</div>
          </div>
        ))}
      </div>

      {/* Stats */}
      <div style={{ display: "flex", justifyContent: "center", gap: 48, padding: "24px 32px 48px" }}>
        {[["9,000+", "App Integrations"], ["100%", "AI Powered"], ["0", "Code Required"]].map(([n, l]) => (
          <div key={l} style={{ textAlign: "center" }}>
            <div style={{ fontSize: 28, fontWeight: 900, color: "#6366f1" }}>{n}</div>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>{l}</div>
          </div>
        ))}
      </div>
    </div>
  );

  // ── TEMPLATES ──
  if (view === "templates") return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", fontFamily: "'Cabinet Grotesk','Segoe UI',sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Cabinet+Grotesk:wght@400;500;700;800;900&display=swap');*{box-sizing:border-box}.tpl:hover{transform:translateY(-2px);box-shadow:0 8px 24px #00000014!important}`}</style>
      <div style={{ background: "#fff", borderBottom: "1px solid #e2e8f0", padding: "14px 24px", display: "flex", alignItems: "center", gap: 12 }}>
        <button onClick={() => setView("home")} style={{ background: "#f1f5f9", border: "none", borderRadius: 8, padding: "7px 14px", cursor: "pointer", color: "#64748b", fontSize: 13, fontWeight: 600, fontFamily: "inherit" }}>← Back</button>
        <span style={{ fontWeight: 800, fontSize: 16, color: "#1e293b" }}>⚡ Workflow Templates</span>
      </div>
      <div style={{ padding: "32px 24px", maxWidth: 900, margin: "0 auto" }}>
        <p style={{ color: "#64748b", fontSize: 14, marginTop: 0, marginBottom: 28 }}>Choose a ready-made automation — customize and run instantly.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 16 }}>
          {TEMPLATES.map(tpl => (
            <div key={tpl.id} className="tpl" style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 16, padding: "22px", cursor: "pointer", transition: "all 0.2s", boxShadow: "0 2px 8px #00000008" }} onClick={() => loadTemplate(tpl)}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
                <div style={{ width: 44, height: 44, background: tpl.color + "18", borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, border: `2px solid ${tpl.color}33` }}>{tpl.emoji}</div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14, color: "#1e293b" }}>{tpl.name}</div>
                  <Badge color={tpl.color}>{tpl.steps.length} steps</Badge>
                </div>
              </div>
              <p style={{ fontSize: 13, color: "#64748b", margin: "0 0 14px", lineHeight: 1.5 }}>{tpl.desc}</p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {tpl.steps.map((s, i) => {
                  const app = [...TRIGGER_APPS, ...ACTION_APPS].find(a => a.id === s);
                  return app ? (
                    <span key={i} style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 6, padding: "3px 8px", fontSize: 11, color: "#64748b" }}>{app.icon} {app.name}</span>
                  ) : null;
                })}
              </div>
              <div style={{ marginTop: 16, background: tpl.color, border: "none", borderRadius: 8, color: "#fff", padding: "9px 0", textAlign: "center", fontSize: 13, fontWeight: 700 }}>
                Use This Template →
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // ── RUNNER (results) ──
  if (view === "runner") return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", fontFamily: "'Cabinet Grotesk','Segoe UI',sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Cabinet+Grotesk:wght@400;500;700;800;900&display=swap');*{box-sizing:border-box}@keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}@keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}.fade-up{animation:fadeUp 0.35s ease}`}</style>
      {/* Top bar */}
      <div style={{ background: "#fff", borderBottom: "1px solid #e2e8f0", padding: "14px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 30, height: 30, background: "linear-gradient(135deg,#6366f1,#8b5cf6)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>⚡</div>
          <span style={{ fontWeight: 800, fontSize: 15, color: "#1e293b" }}>{workflowName}</span>
          {running && <Badge color="#f59e0b">Running...</Badge>}
          {!running && results.length > 0 && <Badge color="#22c55e">Complete</Badge>}
        </div>
        <button onClick={() => setView("builder")} style={{ background: "#f1f5f9", border: "none", borderRadius: 8, padding: "7px 14px", cursor: "pointer", color: "#64748b", fontSize: 13, fontWeight: 600, fontFamily: "inherit" }}>← Edit Workflow</button>
      </div>

      <div style={{ display: "flex", gap: 0, height: "calc(100vh - 56px)" }}>
        {/* Steps sidebar */}
        <div style={{ width: 220, background: "#fff", borderRight: "1px solid #e2e8f0", padding: "16px 12px", overflowY: "auto" }}>
          <div style={{ fontSize: 10, color: "#94a3b8", fontWeight: 700, letterSpacing: "0.1em", marginBottom: 10 }}>WORKFLOW STEPS</div>
          {allSteps.map((step, i) => {
            const resultIdx = i - 1;
            const res = resultIdx >= 0 ? results[resultIdx] : null;
            const isDone = i === 0 || (res && res.done);
            const isActive = !running ? false : resultIdx === results.filter(r => r.done).length;
            return (
              <div key={i} onClick={() => resultIdx >= 0 && setActiveResult(resultIdx)}
                style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 8, marginBottom: 4, cursor: resultIdx >= 0 ? "pointer" : "default", background: activeResult === resultIdx ? step.color + "12" : "transparent", border: `1px solid ${activeResult === resultIdx ? step.color + "44" : "transparent"}` }}>
                <div style={{ width: 26, height: 26, background: isDone ? step.color : "#e2e8f0", borderRadius: 7, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: isDone ? "#fff" : "#94a3b8", flexShrink: 0, animation: isActive ? "spin 1s linear infinite" : "none" }}>
                  {isActive ? "⚙" : isDone ? step.icon : "○"}
                </div>
                <div style={{ fontSize: 11, fontWeight: 600, color: isDone ? "#1e293b" : "#94a3b8" }}>{step.name}</div>
              </div>
            );
          })}
        </div>

        {/* Result panel */}
        <div style={{ flex: 1, overflowY: "auto", padding: "24px" }}>
          {running && results.filter(r => !r.done).length === results.length && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: 300, gap: 14 }}>
              <div style={{ fontSize: 40, animation: "spin 1.5s linear infinite" }}>⚙️</div>
              <div style={{ fontWeight: 700, color: "#6366f1", fontSize: 15 }}>Workflow Running...</div>
              <div style={{ color: "#94a3b8", fontSize: 13 }}>Claude AI is processing your content</div>
            </div>
          )}

          {results.map((r, i) => {
            if (!r.done) return null;
            const app = ACTION_APPS.find(a => a.id === r.action);
            return (
              <div key={i} className="fade-up" style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: "20px 24px", marginBottom: 16, boxShadow: "0 2px 8px #00000008" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, paddingBottom: 12, borderBottom: "1px solid #f1f5f9" }}>
                  <div style={{ width: 32, height: 32, background: app.color + "18", borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, border: `1px solid ${app.color}33` }}>{app.icon}</div>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 13, color: "#1e293b" }}>{app.name}</div>
                    <div style={{ fontSize: 11, color: "#94a3b8" }}>Step {i + 2} — Completed</div>
                  </div>
                  <div style={{ marginLeft: "auto" }}>
                    <button onClick={() => navigator.clipboard.writeText(r.output)} style={{ background: "#f1f5f9", border: "none", borderRadius: 6, padding: "5px 12px", cursor: "pointer", fontSize: 11, color: "#64748b", fontFamily: "inherit", fontWeight: 600 }}>📋 Copy</button>
                  </div>
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.8, color: "#374151" }} dangerouslySetInnerHTML={{ __html: renderMarkdown(r.output) }} />
              </div>
            );
          })}

          {!running && results.length > 0 && results.every(r => r.done) && (
            <div className="fade-up" style={{ background: "linear-gradient(135deg,#f0fdf4,#dcfce7)", border: "1px solid #86efac", borderRadius: 14, padding: "20px 24px", textAlign: "center" }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>🎉</div>
              <div style={{ fontWeight: 800, fontSize: 15, color: "#15803d", marginBottom: 4 }}>Workflow Complete!</div>
              <div style={{ fontSize: 13, color: "#16a34a" }}>All {results.length} AI actions completed successfully</div>
              <button onClick={() => { setView("builder"); setResults([]); }} style={{ marginTop: 14, background: "#22c55e", border: "none", borderRadius: 8, color: "#fff", padding: "9px 20px", cursor: "pointer", fontFamily: "inherit", fontWeight: 700, fontSize: 13 }}>Run Again</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // ── BUILDER ──
  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", fontFamily: "'Cabinet Grotesk','Segoe UI',sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Cabinet+Grotesk:wght@400;500;700;800;900&display=swap');*{box-sizing:border-box}.app-card:hover{border-color:#93c5fd!important;background:#f0f9ff!important}.run-btn:hover{filter:brightness(1.08);transform:translateY(-1px)}input:focus,textarea:focus{outline:2px solid #6366f1!important;outline-offset:-1px}`}</style>

      {/* Topbar */}
      <div style={{ background: "#fff", borderBottom: "1px solid #e2e8f0", padding: "12px 24px", display: "flex", alignItems: "center", gap: 12, boxShadow: "0 1px 4px #0000000a" }}>
        <button onClick={() => setView("home")} style={{ background: "#f1f5f9", border: "none", borderRadius: 8, padding: "7px 14px", cursor: "pointer", color: "#64748b", fontSize: 13, fontWeight: 600, fontFamily: "inherit" }}>← Home</button>
        <input value={workflowName} onChange={e => setWorkflowName(e.target.value)} style={{ background: "transparent", border: "none", fontFamily: "inherit", fontWeight: 800, fontSize: 15, color: "#1e293b", minWidth: 180 }} />
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button onClick={() => setView("templates")} style={{ background: "#f1f5f9", border: "1px solid #e2e8f0", borderRadius: 8, padding: "7px 14px", cursor: "pointer", color: "#64748b", fontSize: 12, fontWeight: 600, fontFamily: "inherit" }}>📋 Templates</button>
          <button onClick={saveWorkflow} style={{ background: "#f1f5f9", border: "1px solid #e2e8f0", borderRadius: 8, padding: "7px 14px", cursor: "pointer", color: "#475569", fontSize: 12, fontWeight: 600, fontFamily: "inherit" }}>💾 Save</button>
          <button className="run-btn" onClick={runWorkflow} disabled={!trigger || actions.length === 0 || !inputContent.trim()}
            style={{ background: trigger && actions.length > 0 && inputContent.trim() ? "linear-gradient(135deg,#6366f1,#8b5cf6)" : "#e2e8f0", border: "none", borderRadius: 8, color: trigger && actions.length > 0 && inputContent.trim() ? "#fff" : "#94a3b8", padding: "7px 18px", cursor: trigger && actions.length > 0 && inputContent.trim() ? "pointer" : "not-allowed", fontFamily: "inherit", fontWeight: 800, fontSize: 13, transition: "all 0.18s", boxShadow: trigger && actions.length > 0 ? "0 4px 12px #6366f133" : "none" }}>
            ▶ Run Workflow
          </button>
        </div>
      </div>

      <div style={{ display: "flex", height: "calc(100vh - 56px)", overflow: "hidden" }}>
        {/* Left: Builder */}
        <div style={{ flex: 1, overflowY: "auto", padding: "24px" }}>
          <div style={{ display: "flex", gap: 20 }}>
            {/* Trigger */}
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 800, fontSize: 13, color: "#1e293b", marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ background: "#fef3c7", color: "#d97706", borderRadius: 6, padding: "2px 8px", fontSize: 11 }}>1</span>
                Trigger — When this happens...
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {TRIGGER_APPS.map(app => (
                  <AppCard key={app.id} app={app} selected={trigger === app.id} onClick={() => setTrigger(app.id)} />
                ))}
              </div>
            </div>

            {/* Arrow */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", paddingTop: 36 }}>
              <div style={{ color: "#cbd5e1", fontSize: 22 }}>→</div>
            </div>

            {/* Actions */}
            <div style={{ flex: 1.4 }}>
              <div style={{ fontWeight: 800, fontSize: 13, color: "#1e293b", marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ background: "#ede9fe", color: "#7c3aed", borderRadius: 6, padding: "2px 8px", fontSize: 11 }}>2+</span>
                Actions — Do these things...
                <Badge color="#6366f1">Select multiple</Badge>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
                {ACTION_APPS.map(app => (
                  <AppCard key={app.id} app={app} selected={actions.includes(app.id)} onClick={() => toggleAction(app.id)} />
                ))}
              </div>
            </div>
          </div>

          {/* Input */}
          <div style={{ marginTop: 24, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, padding: "20px", boxShadow: "0 1px 4px #00000008" }}>
            <div style={{ fontWeight: 800, fontSize: 13, color: "#1e293b", marginBottom: 14, display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ background: "#dcfce7", color: "#16a34a", borderRadius: 6, padding: "2px 8px", fontSize: 11 }}>3</span>
              Configure Input
            </div>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 240 }}>
                <label style={{ fontSize: 10, fontWeight: 700, color: "#64748b", letterSpacing: "0.1em", display: "block", marginBottom: 6 }}>CONTENT / TOPIC / KEYWORD *</label>
                <textarea value={inputContent} onChange={e => setInputContent(e.target.value)} rows={3}
                  placeholder="Enter your blog topic, keyword, or paste existing content here..."
                  style={{ width: "100%", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 9, color: "#1e293b", padding: "10px 13px", fontSize: 13, fontFamily: "inherit", resize: "vertical" }} />
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <label style={{ fontSize: 10, fontWeight: 700, color: "#64748b", letterSpacing: "0.1em", display: "block", marginBottom: 6 }}>YOUR BLOG URL (optional)</label>
                <input value={blogUrl} onChange={e => setBlogUrl(e.target.value)} placeholder="https://yourblog.com"
                  style={{ width: "100%", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 9, color: "#1e293b", padding: "10px 13px", fontSize: 13, fontFamily: "inherit" }} />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Preview */}
        <div style={{ width: 220, background: "#fff", borderLeft: "1px solid #e2e8f0", padding: "18px 14px", overflowY: "auto" }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.1em", marginBottom: 12 }}>WORKFLOW PREVIEW</div>
          {allSteps.length === 0 ? (
            <div style={{ textAlign: "center", padding: "32px 8px", color: "#cbd5e1" }}>
              <div style={{ fontSize: 28, marginBottom: 8 }}>⚡</div>
              <div style={{ fontSize: 11 }}>Select a trigger and actions to see your workflow</div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              {allSteps.map((step, i) => (
                <StepNode key={i} step={step} index={i} color={step.color} icon={step.icon} name={step.name} isLast={i === allSteps.length - 1} />
              ))}
              {allSteps.length > 1 && (
                <div style={{ marginTop: 16, textAlign: "center" }}>
                  <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 8 }}>{allSteps.length - 1} action{allSteps.length > 2 ? "s" : ""} selected</div>
                  <button className="run-btn" onClick={runWorkflow} disabled={!inputContent.trim()}
                    style={{ background: inputContent.trim() ? "linear-gradient(135deg,#6366f1,#8b5cf6)" : "#e2e8f0", border: "none", borderRadius: 8, color: inputContent.trim() ? "#fff" : "#94a3b8", padding: "8px 16px", cursor: inputContent.trim() ? "pointer" : "not-allowed", fontFamily: "inherit", fontWeight: 800, fontSize: 12, width: "100%", transition: "all 0.18s" }}>
                    ▶ Run Now
                  </button>
                </div>
              )}
            </div>
          )}

          {savedWorkflows.length > 0 && (
            <>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.1em", margin: "20px 0 10px", paddingTop: 16, borderTop: "1px solid #f1f5f9" }}>SAVED</div>
              {savedWorkflows.map(w => (
                <div key={w.id} style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: "8px 10px", marginBottom: 6 }}>
                  <div style={{ fontWeight: 700, fontSize: 11, color: "#1e293b" }}>{w.name}</div>
                  <div style={{ fontSize: 10, color: "#94a3b8" }}>{w.steps} steps</div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
