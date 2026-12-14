exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return { statusCode: 405, body: JSON.stringify({ error: "درخواست نامعتبر است." }) };
  try {
    const { message, accessToken, image, mode } = JSON.parse(event.body || "{}");
    if ((!message && !image) || !accessToken) return { statusCode: 400, body: JSON.stringify({ error: "پیام یا اطلاعات ورود ارسال نشده است." }) };
    if (image && (!image.data || !image.mimeType || !/^image\/(png|jpeg|webp|gif)$/i.test(image.mimeType))) throw new Error("فرمت تصویر پشتیبانی نمی‌شود.");
    if (image && image.data.length > 5600000) throw new Error("حجم تصویر بیش از حد مجاز است.");
    const SUPABASE_URL = "https://iamhdfyomxrmwbauretd.supabase.co";
    const SUPABASE_KEY = "sb_publishable_asP9OX2eVV8TyDHPMdyR1Q_oaT9bGN2";
    const authResponse = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { "apikey": SUPABASE_KEY, "Authorization": "Bearer " + accessToken } });
    if (!authResponse.ok) throw new Error("ورود کاربر تأیید نشد.");
    const user = await authResponse.json();
    const memoryResponse = await fetch(SUPABASE_URL + "/rest/v1/memories?select=summary&user_id=eq." + encodeURIComponent(user.id) + "&order=created_at.desc&limit=12", { headers: { "apikey": SUPABASE_KEY, "Authorization": "Bearer " + accessToken } });
    if (!memoryResponse.ok) throw new Error("دریافت خاطرات ناموفق بود.");
    const memories = await memoryResponse.json();
    const memoryText = memories.map(item => item.summary).reverse().join("\n\n");
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("کلید Gemini تنظیم نشده است.");
    const generateMode = mode === "generate_image";
    const model = generateMode ? "gemini-2.5-flash-image" : "gemini-3.8-flash";
    const parts = [{ text: generateMode
      ? "یک تصویر باکیفیت بر اساس این توضیح بساز. متن توضیح ممکن است فارسی باشد: " + message
      : "پیام کاربر: " + (message || "این تصویر را دقیق تحلیل و توصیف کن.") + (image ? " تصویر پیوست‌شده را نیز بررسی کن." : "") }];
    if (image && !generateMode) parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
    const requestBody = {
      contents: [{ role: "user", parts }],
      generationConfig: generateMode ? { responseModalities: ["TEXT", "IMAGE"] } : { maxOutputTokens: 3000, temperature: 0.8 }
    };
    if (!generateMode) requestBody.systemInstruction = { parts: [{ text:
      "تو همیار بات هستی؛ یک دستیار هوشمند فارسی‌زبان. دقیق، دوستانه و طبیعی پاسخ بده و از خاطرات قبلی برای پیوستگی گفتگو استفاده کن.\n\nخاطرات قبلی کاربر:\n" + (memoryText || "هنوز خاطره‌ای ثبت نشده است.")
    }] };
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(requestBody)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || "خطا در اتصال به Gemini");
    const responseParts = data.candidates?.[0]?.content?.parts || [];
    const reply = responseParts.filter(p => p.text).map(p => p.text).join("\n").trim() || (generateMode ? "تصویر آماده شد." : "");
    const imagePart = responseParts.find(p => p.inlineData?.data);
    if (!reply && !imagePart) throw new Error("پاسخی از Gemini دریافت نشد.");
    if (!generateMode) {
      const saveResponse = await fetch(SUPABASE_URL + "/rest/v1/memories", {
        method: "POST",
        headers: { "apikey": SUPABASE_KEY, "Authorization": "Bearer " + accessToken, "Content-Type": "application/json", "Prefer": "return=minimal" },
        body: JSON.stringify({ user_id: user.id, summary: "کاربر: " + (message || "[تصویر ارسال کرد]") + "\nهمیار بات: " + reply })
      });
      if (!saveResponse.ok) throw new Error("ذخیره خاطره ناموفق بود.");
    }
    return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      reply: reply || "تصویر ساخته شد.", imageData: imagePart?.inlineData?.data || null, imageMimeType: imagePart?.inlineData?.mimeType || null
    }) };
  } catch (error) {
    return { statusCode: 500, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ error: error.message || "خطای سرور" }) };
  }
};