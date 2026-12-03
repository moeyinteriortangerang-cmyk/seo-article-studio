export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  const apiKey = Netlify.env.get("OPENAI_API_KEY_SEO");
  if (!apiKey) return Response.json({ error: "OPENAI_API_KEY_SEO belum dipasang sebagai environment variable di Netlify." }, { status: 503 });

  try {
    const body = await req.json();
    const anchors = Array.isArray(body.anchors)
      ? body.anchors.filter(a => a && typeof a.anchorText === "string" && typeof a.targetUrl === "string" && a.anchorText.trim() && /^https?:\/\//i.test(a.targetUrl.trim())).slice(0, 3).map(a => ({ anchorText: a.anchorText.trim(), targetUrl: a.targetUrl.trim() }))
      : [];
    if (anchors.length > 3) {
      return Response.json({ error: "Maksimal 3 pasangan backlink yang dapat dianalisis." }, { status: 400 });
    }
    const { topic = "", keyword = "", audience = "Pembaca umum", language = "Indonesia", tone = "Informatif dan profesional", length = 1200, anchorPlacement = "natural", article = "", metaTitle = "", metaDescription = "", slug = "" } = body;
    const normalizedAnchors = anchors.map(a => a.anchorText.toLocaleLowerCase("id-ID"));
    const normalizedUrls = anchors.map(a => a.targetUrl.replace(/\/$/, "").toLowerCase());
    if (new Set(normalizedAnchors).size !== anchors.length || new Set(normalizedUrls).size !== anchors.length) {
      return Response.json({ error: "Anchor text dan URL backlink tidak boleh duplikat." }, { status: 400 });
    }
    const backlinkInstruction = anchors.length
      ? `ANALISIS RELEVANSI BACKLINK TERLEBIH DAHULU:
Topik: ${body.topic || ""}. Keyword utama: ${body.keyword || body.topic || ""}.
Periksa setiap pasangan anchor dan URL:
${anchors.map((a, i) => `${i + 1}. Anchor: "${a.anchorText}" | URL: ${a.targetUrl}`).join("\n")}
Nilai keterkaitan dengan topik, maksud pencarian, dan konteks artikel berdasarkan anchor, domain, dan path URL. Jangan mengarang isi halaman tujuan. Tandai relevant=true hanya jika keterkaitannya jelas dan bermanfaat bagi pembaca; jika meragukan, tandai false.
HANYA masukkan backlink relevant=true ke artikel, dengan anchor dan URL persis, maksimal satu kali. Abaikan sepenuhnya backlink tidak relevan: jangan menyebut anchor-nya dan jangan memaksakannya. Jika tidak ada yang relevan, buat artikel tanpa backlink.
Tautan yang lolos harus ditempatkan secara editorial dan natural, maksimal satu backlink per paragraf. Jangan menumpuk tautan, membuat CTA promosi, mengulang exact-match keyword, atau membuat klaim tentang isi halaman tujuan yang tidak diketahui. Preferensi penempatan: ${anchorPlacement}.
Kembalikan backlinkAnalysis sebagai array objek {anchorText,targetUrl,relevant,reason}, satu objek untuk setiap masukan. Reason singkat dalam Bahasa Indonesia.`
      : "Tidak ada backlink yang diberikan. Buat artikel tanpa backlink dan kembalikan backlinkAnalysis sebagai array kosong.";

    const isOptimize = body.action === "optimize";
    if (isOptimize && !article.trim()) return Response.json({ error: "Artikel wajib diisi untuk optimasi." }, { status: 400 });
    if (!isOptimize && (!topic || typeof topic !== "string")) return Response.json({ error: "Topik artikel wajib diisi." }, { status: 400 });

    const prompt = isOptimize
      ? `Optimalkan artikel berikut untuk SEO on-page dan pembaca manusia. ${backlinkInstruction}
Bahasa: ${language}. Topik: ${topic}. Keyword utama: ${keyword || topic}. Target pembaca: ${audience}. Gaya: ${tone}.
Pertahankan fakta yang tersedia; jangan mengarang data, kutipan, pengalaman, atau sumber. Hindari keyword stuffing. Buat struktur H2/H3 yang logis, paragraf ringkas, contoh relevan, kesimpulan, dan FAQ yang berguna. Jangan menambahkan tautan atau klaim sumber palsu. Pertahankan Markdown dan jangan membuat H1 di dalam artikel. Perbaiki juga judul artikel/H1 agar SEO-friendly: sesuai search intent, spesifik, menarik tanpa clickbait, dan memuat keyword utama secara alami sedekat mungkin ke awal. Idealnya sekitar 45–70 karakter, tetapi jangan memaksakan batas jika mengurangi kejelasan. Buat metaTitle tersendiri yang ringkas (idealnya 50–60 karakter), metaDescription sekitar 120–160 karakter, dan slug singkat yang relevan.
Judul artikel saat ini: ${body.articleTitle || ""}
Meta title saat ini: ${metaTitle}
Meta description saat ini: ${metaDescription}
Slug saat ini: ${slug}
Artikel:
${article}
Kembalikan HANYA JSON valid dengan properti title (judul artikel/H1 SEO-friendly), article (Markdown tanpa H1), metaTitle (judul tag title idealnya 50–60 karakter), metaDescription (120–160 karakter), slug (lowercase-hyphen).`
      : `Tulis artikel SEO berkualitas dalam bahasa ${language}. Topik: ${topic}. Keyword utama: ${keyword || topic}. Target pembaca: ${audience}. Gaya: ${tone}. Panjang sekitar ${length} kata. ${backlinkInstruction}
Buat judul artikel/H1 yang SEO-friendly, sesuai search intent, spesifik, menarik tanpa clickbait, dan memuat keyword utama secara alami sedekat mungkin ke awal. Judul harus mencerminkan isi, bukan sekadar menyalin topik mentah. Idealnya 45–70 karakter, tetapi utamakan kejelasan daripada memaksakan batas. Buat metaTitle tersendiri yang ringkas (idealnya 50–60 karakter), metaDescription sekitar 120–160 karakter, dan slug singkat lowercase-hyphen yang memuat keyword bila alami. Berikan struktur H2/H3 yang logis, pembuka menarik, informasi spesifik dan berguna, contoh praktis, kesimpulan, serta FAQ singkat. Jangan mengarang statistik, kutipan, atau sumber. Tandai klaim yang perlu diverifikasi. Kembalikan HANYA JSON valid dengan properti title (judul artikel/H1), article (Markdown tanpa H1), metaTitle, metaDescription, slug.`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: Netlify.env.get("OPENAI_MODEL") || "gpt-4o-mini",
        temperature: isOptimize ? 0.3 : 0.5,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "Anda adalah editor SEO yang mengutamakan people-first content, akurasi, keterbacaan, editorial integrity, dan tautan yang wajar serta relevan. Jangan mengorbankan kualitas tulisan demi memasukkan backlink." },
          { role: "user", content: prompt }
        ]
      })
    });
    const data = await response.json();
    if (!response.ok) return Response.json({ error: data.error?.message || "OpenAI API request gagal." }, { status: response.status });
    const result = JSON.parse(data.choices?.[0]?.message?.content || "{}");
    if (!result.article) throw new Error("Respons AI tidak berisi artikel.");
    if (!Array.isArray(result.backlinkAnalysis)) result.backlinkAnalysis = [];
    result.backlinkAnalysis = anchors.map(a => {
      const found = result.backlinkAnalysis.find(x => x && x.anchorText === a.anchorText && x.targetUrl === a.targetUrl);
      return found ? { anchorText: a.anchorText, targetUrl: a.targetUrl, relevant: found.relevant === true, reason: String(found.reason || (found.relevant ? "Relevan dengan topik." : "Tidak cukup relevan.")) } : { anchorText: a.anchorText, targetUrl: a.targetUrl, relevant: false, reason: "Tidak ada hasil analisis; tautan diabaikan." };
    });
    for (const item of result.backlinkAnalysis.filter(x => !x.relevant)) {
      result.article = result.article.replaceAll(`[${item.anchorText}](${item.targetUrl})`, item.anchorText);
    }
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message || "Terjadi kesalahan saat generate." }, { status: 500 });
  }
};
