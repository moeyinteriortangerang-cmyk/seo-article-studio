export default async (req) => {
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { "Content-Type": "application/json" } });
  const apiKey = Netlify.env.get("OPENAI_API_KEY_SEO");
  if (!apiKey) return Response.json({ error: "OPENAI_API_KEY_SEO belum dipasang sebagai environment variable di Netlify." }, { status: 503 });
  try {
    const body = await req.json();
    if (body.action === "optimize") {
      const { topic = "", keyword = "", audience = "Pembaca umum", language = "Indonesia", tone = "Informatif dan profesional", article = "", metaTitle = "", metaDescription = "", slug = "" } = body;
      if (!article.trim()) return Response.json({ error: "Artikel wajib diisi untuk optimasi." }, { status: 400 });
      const { anchorText = "", targetUrl = "", anchorPlacement = "natural" } = body;\n      const backlinkInstruction = anchorText && targetUrl ? `Pastikan tepat satu backlink kontekstual dengan anchor text "${anchorText}" menuju ${targetUrl}, penempatan ${anchorPlacement}, memakai format Markdown [${anchorText}](${targetUrl}). Jangan paksakan bila tidak relevan.` : "Jangan menambahkan tautan baru yang tidak diminta.";\n      const optimizePrompt = `Perbaiki artikel berikut untuk SEO on-page dan manusia sebagai pembaca. ${backlinkInstruction} Bahasa: ${language}. Topik: ${topic}. Keyword utama: ${keyword || topic}. Target pembaca: ${audience}. Gaya: ${tone}.
Pertahankan fakta yang tersedia; jangan mengarang data, kutipan, pengalaman, atau sumber. Jangan melakukan keyword stuffing. Masukkan keyword secara alami di pembuka bila sesuai. Buat struktur H2 dan H3 yang logis, paragraf ringkas, contoh yang relevan, kesimpulan, serta FAQ yang berguna. Jangan menambahkan tautan atau klaim sumber palsu. Jika sumber diperlukan, beri catatan [tambahkan sumber tepercaya]. Pertahankan Markdown dan jangan membuat H1 di dalam artikel.
Meta title saat ini: ${metaTitle}
Meta description saat ini: ${metaDescription}
Slug saat ini: ${slug}
Artikel:
${article}
Kembalikan HANYA JSON valid dengan properti article (Markdown), metaTitle (maksimal 60 karakter), metaDescription (120-170 karakter), slug (lowercase-hyphen).`;
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: Netlify.env.get("OPENAI_MODEL") || "gpt-4o-mini", temperature: 0.4, response_format: { type: "json_object" }, messages: [{ role: "system", content: "Anda adalah editor SEO yang mengutamakan helpful content, akurasi, dan keterbacaan." }, { role: "user", content: optimizePrompt }] })
      });
      const data = await response.json();
      if (!response.ok) return Response.json({ error: data.error?.message || "OpenAI API request gagal." }, { status: response.status });
      const result = JSON.parse(data.choices?.[0]?.message?.content || "{}");
      if (!result.article) throw new Error("Respons optimasi tidak berisi artikel.");
      return Response.json(result);
    }
    const { topic, keyword = "", audience = "Pembaca umum", language = "Indonesia", length = 1200, tone = "Informatif dan profesional" } = body;
    if (!topic || typeof topic !== "string") return Response.json({ error: "Topik artikel wajib diisi." }, { status: 400 });
    const { anchorText = "", targetUrl = "", anchorPlacement = "natural" } = body;\n    const backlinkInstruction = anchorText && targetUrl ? `Sisipkan tepat satu backlink kontekstual dengan anchor text persis "${anchorText}" menuju URL "${targetUrl}". Penempatan: ${anchorPlacement}. Gunakan format Markdown [${anchorText}](${targetUrl}) secara alami di dalam paragraf relevan, bukan daftar link atau promosi yang dipaksakan. Jangan ubah URL. Jika tidak relevan dengan topik, jangan dipaksakan dan jelaskan dalam artikel bahwa link perlu ditinjau.` : "Jangan menambahkan backlink atau tautan rekaan.";\n    const prompt = `Tulis artikel SEO berkualitas dalam bahasa ${language}. Topik: ${topic}. Keyword utama: ${keyword || topic}. Target pembaca: ${audience}. Gaya: ${tone}. Panjang sekitar ${length} kata. ${backlinkInstruction} Berikan struktur H2/H3 yang logis, pembuka menarik, informasi spesifik dan berguna, contoh praktis, kesimpulan, serta FAQ singkat. Jangan mengarang statistik, kutipan, atau sumber. Tandai klaim yang perlu diverifikasi. Kembalikan HANYA JSON valid dengan properti article (Markdown, tanpa H1 karena judul terpisah), metaTitle (maksimal 60 karakter), metaDescription (120-170 karakter), slug (lowercase-hyphen).`;
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: Netlify.env.get("OPENAI_MODEL") || "gpt-4o-mini", temperature: 0.7, response_format: { type: "json_object" }, messages: [{ role: "system", content: "Anda adalah editor SEO berbahasa Indonesia. Hasil harus akurat, orisinal, mudah dibaca, dan mematuhi format JSON yang diminta." }, { role: "user", content: prompt }] })
    });
    const data = await response.json();
    if (!response.ok) return Response.json({ error: data.error?.message || "OpenAI API request gagal." }, { status: response.status });
    const result = JSON.parse(data.choices?.[0]?.message?.content || "{}");
    if (!result.article) throw new Error("Respons AI tidak berisi artikel.");
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message || "Terjadi kesalahan saat generate." }, { status: 500 });
  }
};