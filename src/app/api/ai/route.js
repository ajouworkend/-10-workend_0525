// app/api/ai/route.js
// OpenAI GPT API Route
// - 텍스트: gpt-4o-mini (빠름, 저렴)
// - 이미지(시간표 인식): gpt-4o vision (정확)

import { NextResponse } from "next/server";

export async function POST(request) {
  try {
    const { prompt, image, imageType, maxTokens = 1000 } = await request.json();

    if (!prompt) {
      return NextResponse.json({ error: "prompt가 없습니다." }, { status: 400 });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "OPENAI_API_KEY가 설정되지 않았습니다. .env.local을 확인하세요." },
        { status: 500 }
      );
    }

    // 이미지 있으면 vision(gpt-4o), 없으면 텍스트(gpt-4o-mini)
    const model = image ? "gpt-4o" : "gpt-4o-mini";

    const messageContent = image
      ? [
          {
            type: "image_url",
            image_url: {
              url: `data:${imageType || "image/jpeg"};base64,${image}`,
              detail: "high",
            },
          },
          { type: "text", text: prompt },
        ]
      : prompt;

    const body = {
      model,
      max_tokens: maxTokens,
      messages: [{ role: "user", content: messageContent }],
    };

    // 텍스트 전용 모드에서만 JSON 강제 (vision 모드에서는 지원 안 됨)
    if (!image) {
      body.response_format = { type: "json_object" };
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("[/api/ai] OpenAI error:", data);
      return NextResponse.json(
        { error: data.error?.message || `OpenAI API 오류 (${response.status})` },
        { status: response.status }
      );
    }

    const text = data.choices?.[0]?.message?.content || "";
    return NextResponse.json({ text });

  } catch (err) {
    console.error("[/api/ai] 서버 오류:", err);
    return NextResponse.json(
      { error: "서버 오류: " + (err.message || String(err)) },
      { status: 500 }
    );
  }
}
