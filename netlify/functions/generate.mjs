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
    const normalizedAnchors = anchors.map(a => a.anchorText.toLocaleLowerCase("id-ID"));
    const normalizedUrls = anchors.map(a => a.targetUrl.replace(/\\/$/, "").toLowerCase());
    if (new Set(normalizedAnchors).size !== 3 || new Set(normalizedUrls).size !== 3) {
      return Response.json({ error: "Gunakan 3 anchor text dan 3 URL tujuan yang berbeda. Hindari pengulangan anchor atau URL." }, { status: 400 });
    }
    const backlinkInstruction = `MODE BACKLINK KONSERVATIF / NATURAL:
Masukkan tepat tiga tautan yang diberikan, masing-masing satu kali, dengan teks anchor dan URL persis:
${anchors.map((a, i) => `${i + 1}. [${a.anchorText}](${a.targetUrl})`).join("\n")}
Perlakukan tautan pertama sebagai tautan utama dan dua sisanya sebagai referensi pendukung. Setiap tautan harus benar-benar membantu pembaca memahami topik atau menemukan informasi lanjutan. Sebarkan pada tiga bagian berbeda dan jangan menempatkan lebih dari satu backlink dalam paragraf yang sama.
JANGAN mengulang exact-match keyword, membuat kalimat promosi/CTA yang dipaksakan, menumpuk tautan, menaruh tautan di setiap paragraf, menambahkan tautan backlink lain, atau membuat klaim tentang halaman tujuan yang tidak diketahui. Jangan meletakkan backlink pada kalimat pembuka pertama atau kalimat penutup terakhir. Gunakan kalimat editorial yang informatif dan anchor deskriptif. Jika anchor terdengar seperti keyword komersial, gunakan hanya sekali dan jangan mengulang frasa itu di sekitar tautan.
Preferensi penempatan: ${anchorPlacement}. Jika halaman tujuan tidak relevan dengan topik, jangan membuat hubungan palsu atau memaksakan tautan; prioritaskan manfaat pembaca di atas jumlah tautan.`;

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
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message || "Terjadi kesalahan saat generate." }, { status: 500 });
  }
};
