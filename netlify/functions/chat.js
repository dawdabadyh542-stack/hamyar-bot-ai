exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: "درخواست نامعتبر است." })
    };
  }

  try {
    const { message } = JSON.parse(event.body || "{}");

    if (!message) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "پیام خالی است." })
      };
    }

    const key = process.env.GROQ_API_KEY;

    if (!key) {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: "کلید هوش مصنوعی تنظیم نشده است." })
      };
    }

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + key,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          messages: [
            {
              role: "system",
              content: "تو همیار بات هستی؛ یک دستیار هوشمند فارسی‌زبان. دوستانه و دقیق پاسخ بده."
            },
            { role: "user", content: message }
          ],
          max_completion_tokens: 1500
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return {
        statusCode: response.status,
        body: JSON.stringify({
          error: data.error?.message || "خطا در اتصال به هوش مصنوعی"
        })
      };
    }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reply: data.choices[0].message.content
      })
    };

  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "خطای سرور" })
    };
  }
};
