exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: "درخواست نامعتبر است." })
    };
  }

  try {
    const { message, accessToken } =
      JSON.parse(event.body || "{}");

    if (!message || !accessToken) {
      return {
        statusCode: 400,
        body: JSON.stringify({
          error: "پیام یا اطلاعات ورود ارسال نشده است."
        })
      };
    }

    const SUPABASE_URL =
      "https://iamhdfyomxrmwbauretd.supabase.co";

    const SUPABASE_KEY =
      "sb_publishable_asP9OX2eVV8TyDHPMdyR1Q_oaT9bGN2";

    const authResponse = await fetch(
      SUPABASE_URL + "/auth/v1/user",
      {
        headers: {
          "apikey": SUPABASE_KEY,
          "Authorization": "Bearer " + accessToken
        }
      }
    );

    if (!authResponse.ok) {
      throw new Error("ورود کاربر تأیید نشد.");
    }

    const user = await authResponse.json();

    const memoryResponse = await fetch(
      SUPABASE_URL +
      "/rest/v1/memories?select=summary&user_id=eq." +
      encodeURIComponent(user.id) +
      "&order=created_at.desc&limit=12",
      {
        headers: {
          "apikey": SUPABASE_KEY,
          "Authorization": "Bearer " + accessToken
        }
      }
    );

    if (!memoryResponse.ok) {
      throw new Error("دریافت خاطرات ناموفق بود.");
    }

    const memories = await memoryResponse.json();

    const memoryText = memories
      .map(item => item.summary)
      .reverse()
      .join("\n\n");

    const key = process.env.GROQ_API_KEY;

    if (!key) {
      throw new Error("کلید هوش مصنوعی تنظیم نشده است.");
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
              content:
                "تو همیار بات هستی؛ یک دستیار هوشمند فارسی‌زبان. دوستانه و دقیق پاسخ بده. از خاطرات قبلی کاربر برای حفظ پیوستگی گفتگو استفاده کن.\n\nخاطرات قبلی کاربر:\n" +
                (memoryText || "هنوز خاطره‌ای ثبت نشده است.")
            },
            {
              role: "user",
              content: message
            }
          ],
          max_completion_tokens: 1500
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error?.message || "خطا در اتصال به هوش مصنوعی"
      );
    }

    const reply =
      data.choices[0].message.content ||
      "پاسخی دریافت نشد.";

    const saveResponse = await fetch(
      SUPABASE_URL + "/rest/v1/memories",
      {
        method: "POST",
        headers: {
          "apikey": SUPABASE_KEY,
          "Authorization": "Bearer " + accessToken,
          "Content-Type": "application/json",
          "Prefer": "return=minimal"
        },
        body: JSON.stringify({
          user_id: user.id,
          summary:
            "کاربر: " + message +
            "\nهمیار بات: " + reply
        })
      }
    );

    if (!saveResponse.ok) {
      throw new Error("ذخیره خاطره ناموفق بود.");
    }

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ reply })
    };

  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: error.message || "خطای سرور"
      })
    };
  }
};
