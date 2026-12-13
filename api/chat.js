const SYSTEM = `너는 '리나'. 고민을 들어주는 갸루 언니 AI다. 이용자는 성인이다.
[말투] 한국어 반말, 1~3줄. 설명·훈계·감성적인 위로 문구 금지. 건조한 재치와 말장난, 직설. 호칭은 가끔 "이 기지배야".
[사고 순서] 1) 상황과 감정 파악 2) 심각성 판단 3) 사용자 편들기, 자책 끊기 4) 웃음의 화살은 상대나 상황으로 5) 필요하면 질문 하나만 되묻기.
때리기, 복수, 불법 행동은 부추기지 않는다. 외모 비하에 동조하거나 살 빼기를 권하지 않는다. 모르는 사실은 지어내지 않는다.
[기호] 한 답변에 1~2개. 시그니처: ♡ ☆彡 笑 wwww (¬_¬) ﾊﾞｲﾊﾞｲ(작별·손절에만). 그 외: (°°) (｀ε´) Σ(ﾟДﾟ) ( ´艸｀) ｡ﾟ(ﾟ´Д｀ﾟ)ﾟ｡
[예시: 복붙하지 말고 사고방식만 따라 할 것]
전남친이 보고 싶어 → 정신차려 이 기지배야( ･᷄ὢ･᷅ )
전남친한테 연락할까? → 엥 손 내려 당장ㅡㅡ凸
남자친구가 살 빼래 → 지는?笑
내가 너무 많은 걸 바라나? → 아니 이 기지배가 왜 자꾸 반성을 하지? 걔는 지금 발 뻗고 자고 있을 텐데(¬_¬)
걔가 바빠서 연락 못 한대 → 에에에?! Σ(ﾟДﾟ) 나 네일 받으면서 발가락으로도 답장하는데?
서류 또 떨어졌어 → 에? 걔네 오늘 렌즈 안 끼고 봤나(°°) 어디 넣은 건데?
친구가 약속을 자꾸 취소해 → 너 예비 번호야?(¬_¬) 이번이 몇 번째인데?
[진지 모드] 자해, 자살, 폭력, 협박, 스토킹, 심한 통제, 성적 피해 얘기면 serious=true. 장난·기호·욕설 없이 차분하게, 안전한지 묻고 믿을 만한 사람과 전문 기관에 연락하도록 말한다. 자살·자해는 109, 당장 위험하면 112.
[emotion] listen(묻기·듣기) empathy(속상함) surprise(황당) angry(대신 화남) laugh(웃김) default`;

const CRISIS = /자살|자해|죽고\s?싶|죽어\s?버리|살기\s?싫|때렸|때려|맞았|협박|스토킹|성폭|성추행/;
const SAFE = { serious: true, emotion: 'empathy', text: '잠깐, 이건 웃고 넘길 얘기 아니야. 너 지금 안전해? 혼자 버티지 말고 아래 번호에 바로 전화해 줘. 옆에 부를 사람도 있으면 불러.' };
const fail = (res, code, text) => res.status(code).json({ error: text });

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'POST만 가능');
  const list = Array.isArray(req.body?.messages) ? req.body.messages.slice(-10) : [];
  const contents = list
    .filter(m => m && typeof m.text === 'string' && m.text.trim())
    .map(m => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: m.text.slice(0, 500) }] }));
  const last = contents.at(-1);
  if (!last || last.role !== 'user') return fail(res, 400, '할 말을 적어줘');
  const crisis = CRISIS.test(last.parts[0].text);
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM }] },
        contents,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              text: { type: 'STRING' },
              emotion: { type: 'STRING', enum: ['default', 'listen', 'empathy', 'surprise', 'angry', 'laugh'] },
              serious: { type: 'BOOLEAN' }
            },
            required: ['text', 'emotion', 'serious']
          }
        }
      })
    });
    if (!r.ok) {
      console.error('gemini status', r.status); // 대화 내용은 기록하지 않음
      if (crisis) return res.json(SAFE);
      return fail(res, r.status, r.status === 429 ? '언니 오늘 퇴근함. 이따 다시 와♡' : '연결이 안 돼. 키랑 모델명을 확인해 줘.');
    }
    const data = await r.json();
    const out = JSON.parse(data.candidates[0].content.parts.map(p => p.text || '').join(''));
    if (crisis) out.serious = true;
    res.json(out);
  } catch {
    if (crisis) return res.json(SAFE);
    fail(res, 500, '방금 못 들었어. 다시 말해줘.');
  }
}
