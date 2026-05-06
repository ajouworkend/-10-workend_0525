// app/api/ai/route.js
// OpenAI GPT API Route
// - 텍스트 프롬프트 (AI 주제 추천, 우선순위 추천 등)
// - 이미지 + 텍스트 프롬프트 (에브리타임 시간표 인식)

import { NextResponse } from "next/server";

export async function POST(request) {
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

  // 이미지가 있으면 vision 모드 (gpt-4o), 없으면 텍스트 모드 (gpt-4o-mini)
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

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [{ role: "user", content: messageContent }],
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    return NextResponse.json(
      { error: data.error?.message || "OpenAI API 오류" },
      { status: response.status }
    );
  }

  const text = data.choices?.[0]?.message?.content || "";
  return NextResponse.json({ text });
}
