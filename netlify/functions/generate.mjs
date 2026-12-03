export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  const apiKey = Netlify.env.get("OPENAI_API_KEY_SEO");
  if (!apiKey) return Response.json({ error: "OPENAI_API_KEY_SEO belum dipasang sebagai environment variable di Netlify." }, { status: 503 });

  try {
    const body = await req.json();
    const anchors = Array.isArray(body.anchors)
      ? body.anchors.filter(a => a && typeof a.anchorText === "string" && typeof a.targetUrl === "string" && a.anchorText.trim() && /^https?:\/\//i.test(a.targetUrl.trim())).slice(0, 3).map(a => ({ anchorText: a.anchorText.trim(), targetUrl: a.targetUrl.trim() }))
      : [];
    if (anchors.length < 3) {
      return Response.json({ error: "Isi minimal 3 pasangan anchor text dan URL tujuan yang valid sebelum membuat atau mengoptimalkan artikel." }, { status: 400 });
    }
    const { topic = "", keyword = "", audience = "Pembaca umum", language = "Indonesia", tone = "Informatif dan profesional", length = 1200, anchorPlacement = "natural", article = "", metaTitle = "", metaDescription = "", slug = "" } = body;
    const backlinkInstruction = `Masukkan TEPAT tiga backlink berikut, masing-masing satu kali, dengan anchor text persis seperti yang diberikan dan URL tidak boleh diubah:
${anchors.map((a, i) => `${i + 1}. [${a.anchorText}](${a.targetUrl})`).join("\n")}
Sebarkan di tiga paragraf/bagian berbeda dan tempatkan secara natural sesuai konteks artikel. Variasikan kalimat di sekitar link, jangan menumpuk link dalam satu paragraf, jangan menambahkan link tambahan, dan jangan mengubah anchor text atau URL. Preferensi penempatan: ${anchorPlacement}. Jika sebuah tujuan tidak relevan dengan topik, tetap jangan memaksakan klaim; buat kalimat netral yang menjelaskan konteks halaman tujuan.`;

    const isOptimize = body.action === "optimize";
    if (isOptimize && !article.trim()) return Response.json({ error: "Artikel wajib diisi untuk optimasi." }, { status: 400 });
    if (!isOptimize && (!topic || typeof topic !== "string")) return Response.json({ error: "Topik artikel wajib diisi." }, { status: 400 });

    const prompt = isOptimize
      ? `Optimalkan artikel berikut untuk SEO on-page dan pembaca manusia. ${backlinkInstruction}
Bahasa: ${language}. Topik: ${topic}. Keyword utama: ${keyword || topic}. Target pembaca: ${audience}. Gaya: ${tone}.
Pertahankan fakta yang tersedia; jangan mengarang data, kutipan, pengalaman, atau sumber. Hindari keyword stuffing. Buat struktur H2/H3 yang logis, paragraf ringkas, contoh relevan, kesimpulan, dan FAQ yang berguna. Jangan menambahkan tautan atau klaim sumber palsu. Pertahankan Markdown dan jangan membuat H1 di dalam artikel.
Meta title saat ini: ${metaTitle}
Meta description saat ini: ${metaDescription}
Slug saat ini: ${slug}
Artikel:
${article}
Kembalikan HANYA JSON valid dengan properti article (Markdown), metaTitle (maksimal 60 karakter), metaDescription (120-170 karakter), slug (lowercase-hyphen).`
      : `Tulis artikel SEO berkualitas dalam bahasa ${language}. Topik: ${topic}. Keyword utama: ${keyword || topic}. Target pembaca: ${audience}. Gaya: ${tone}. Panjang sekitar ${length} kata. ${backlinkInstruction}
Berikan struktur H2/H3 yang logis, pembuka menarik, informasi spesifik dan berguna, contoh praktis, kesimpulan, serta FAQ singkat. Jangan mengarang statistik, kutipan, atau sumber. Tandai klaim yang perlu diverifikasi. Kembalikan HANYA JSON valid dengan properti article (Markdown, tanpa H1 karena judul terpisah), metaTitle (maksimal 60 karakter), metaDescription (120-170 karakter), slug (lowercase-hyphen).`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: Netlify.env.get("OPENAI_MODEL") || "gpt-4o-mini",
        temperature: isOptimize ? 0.4 : 0.7,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "Anda adalah editor SEO yang mengutamakan helpful content, akurasi, keterbacaan, dan instruksi backlink yang tepat." },
          { role: "user", content: prompt }
        ]
      })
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
