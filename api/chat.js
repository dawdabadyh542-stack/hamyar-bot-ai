export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "فقط درخواست ارسال پیام مجاز است."
    });
  }

  try {
    const { message } = req.body || {};

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "پیام خالی است."
      });
    }

    if (!process.env.GROQ_API_KEY) {
      return res.status(500).json({
        error: "کلید هوش مصنوعی هنوز تنظیم نشده است."
      });
    }

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            {
              role: "system",
              content: "تو همیار بات هستی؛ یک دستیار هوشمند فارسی‌زبان. دوستانه، دقیق و مفید پاسخ بده."
            },
            {
              role: "user",
              content: message
            }
          ],
          temperature: 0.7,
          max_tokens: 1500
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "ارتباط با هوش مصنوعی ناموفق بود."
      });
    }

    const reply = data.choices?.[0]?.message?.content;

    return res.status(200).json({
      reply: reply || "پاسخی دریافت نشد."
    });

  } catch (error) {
    return res.status(500).json({
      error: "خطا در ارتباط با سرور."
    });
  }
}
