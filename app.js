const $ = id => document.getElementById(id);
const PASSWORD = "2027", LIMIT = 2000, MAX_MB = 50;
let db = null, setupError = "";
try {
  if (SUPABASE_URL && SUPABASE_KEY) db = supabase.createClient(new URL(SUPABASE_URL.trim()).origin, SUPABASE_KEY.trim());
} catch (e) { setupError = "config.js या इंटरनेट में दिक्कत: " + e.message; }
const TABS = { all: "सब", photo: "फोटो", video: "वीडियो", apk: "APK", link: "लिंक" };
let posts = [], tab = "all", shown = 200;

function open_() { $("login").hidden = true; $("app").hidden = false; load(); }
$("login").onsubmit = e => {
  e.preventDefault();
  if ($("pass").value !== PASSWORD) return $("err").textContent = "गलत पासवर्ड, फिर से डालें।";
  open_();
};
$("out").onclick = () => { location.reload(); };

for (const [k, label] of Object.entries(TABS)) {
  const b = document.createElement("button");
  b.textContent = label; b.className = k === tab ? "on" : "";
  b.onclick = () => { tab = k; [...$("tabs").children].forEach(x => x.className = x === b ? "on" : ""); draw(); };
  $("tabs").append(b);
}

async function load() {
  if (!db) { $("mode").textContent = setupError || "✖ सेव चालू नहीं है। README के हिसाब से config.js भरें।"; return draw(); }
  const { data, error } = await db.from("posts").select("*").order("id", { ascending: false }).limit(shown);
  if (error) return $("mode").textContent = "✖ सर्वर से पोस्ट लोड नहीं हुईं: " + error.message;
  posts = data; $("more").hidden = data.length < shown;
  $("mode").textContent = "✔ सर्वर से जुड़ा है, पोस्ट सेव होंगी।"; draw();
}

function el(tag, props) { return Object.assign(document.createElement(tag), props); }
function draw() {
  const list = posts.filter(p => tab === "all" || p.kind === tab || (tab === "link" && p.link));
  $("feed").replaceChildren(...list.map(p => {
    const a = el("article", {});
    a.append(el("b", { textContent: p.name }), el("p", { className: "fx", textContent: p.text || "" }));
    if (p.kind === "photo") a.append(el("img", { src: p.url, loading: "lazy", alt: p.text || "फोटो" }));
    if (p.kind === "video") a.append(el("video", { src: p.url, controls: true, preload: "metadata" }));
    if (p.kind === "apk") a.append(el("a", { href: p.url, textContent: "APK डाउनलोड करें", download: "" }));
    if (p.link && /^https?:\/\//i.test(p.link)) a.append(el("a", { href: p.link, textContent: p.link, target: "_blank", rel: "noopener noreferrer" }));
    return a;
  }));
  if (!list.length) $("feed").append(el("p", { textContent: "अभी कुछ नहीं है। नीचे से पहली पोस्ट भेजें।" }));
}

function kindOf(f) {
  if (!f) return null;
  if (/\.apk$/i.test(f.name)) return "apk";
  if (f.type.startsWith("image/")) return "photo";
  if (f.type.startsWith("video/")) return "video";
  return "bad";
}

// 2000 से ऊपर के सबसे पुराने वीडियो हटाना
async function trim() {
  const { data } = await db.from("posts").select("id,path").eq("kind", "video")
    .order("id", { ascending: false }).range(LIMIT, LIMIT + 49);
  if (!data?.length) return;
  const { error } = await db.from("posts").delete().in("id", data.map(p => p.id));
  if (!error) await db.storage.from("files").remove(data.map(p => p.path));
}

$("up").onsubmit = async e => {
  e.preventDefault();
  const f = $("file").files[0], text = $("text").value.trim(), link = $("link").value.trim();
  const kind = kindOf(f) || (link ? "link" : "text"), say = m => $("status").textContent = m;
  if (!f && !text && !link) return say("मैसेज, लिंक या फ़ाइल में से कुछ डालें।");
  if (kind === "bad") return say("सिर्फ़ फोटो, वीडियो या APK भेज सकते हैं।");
  if (f && f.size > MAX_MB * 1048576) return say(`फ़ाइल ${MAX_MB} MB से छोटी होनी चाहिए।`);
  if (link && !/^https?:\/\//i.test(link)) return say("लिंक http:// या https:// से शुरू होना चाहिए।");
  const post = { name: $("name").value.trim(), text, link: link || null, kind };
  $("send").disabled = true; say("भेज रहे हैं...");
  try {
    if (!db) throw new Error("सेव चालू नहीं है, पहले config.js भरें।");
    else {
      if (f) {
        post.path = crypto.randomUUID() + "." + f.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "");
        const up = await db.storage.from("files").upload(post.path, f);
        if (up.error) throw up.error;
        post.url = db.storage.from("files").getPublicUrl(post.path).data.publicUrl;
      }
      const res = await db.from("posts").insert(post);
      if (res.error) throw res.error;
      if (kind === "video") await trim();
    }
    for (const id of ["text", "link", "file"]) $(id).value = "";
    say("भेज दिया।"); db ? await load() : draw();
    boom(post.text || TABS[post.kind] || "भेज दिया");
  } catch (err) { say("नहीं भेज पाए: " + err.message); }
  $("send").disabled = false;
};

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
$("more").onclick = () => { shown = Math.min(shown + 200, 1000); load(); };
document.addEventListener("visibilitychange", () => { if (!document.hidden) $("bg").play().catch(() => {}); });

$("plus").onclick = () => {
  $("up").hidden = !$("up").hidden;
  if (!$("up").hidden) $("up").scrollIntoView({ block: "end" });
};
