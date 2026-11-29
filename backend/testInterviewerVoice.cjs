
require('dotenv').config();

const OpenAI = require('openai');
const fs = require('fs');
const path = require('path');
const { randomInt } = require('crypto');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// ==========================================
// 1. 면접관 목소리 설정
// ==========================================

const VOICE_PROFILES = [
  {
    id: 'male',
    label: '중년 남성 스타일',
    voice: 'cedar',
    instruction: `
한국에서 태어나 성장한 40~50대 남성 면접관의
자연스럽고 안정적인 한국어 말투를 표현하세요.

낮고 차분한 음색을 유지하되
억지로 목소리를 깔지 마세요.

친절함보다는 신뢰감과 전문성이 느껴지도록
자연스럽고 정중하게 말하세요.
`
  },
  {
    id: 'female',
    label: '중년 여성 스타일',
    voice: 'marin',
    instruction: `
한국에서 태어나 성장한 40~50대 여성 면접관의
자연스럽고 안정적인 한국어 말투를 표현하세요.

명료하고 부드러운 음색을 유지하되
지나치게 높은 목소리나 과장된 억양은 피하세요.

차분하고 자신감 있는 전문 면접관처럼
자연스럽고 정중하게 말하세요.
`
  }
];

// male / female을 입력하면 해당 목소리 테스트
// 아무것도 입력하지 않으면 무작위 선택
const requestedGender = process.argv[2];

const selectedVoice =
  VOICE_PROFILES.find(
    profile => profile.id === requestedGender
  ) ||
  VOICE_PROFILES[randomInt(VOICE_PROFILES.length)];

// ==========================================
// 2. 테스트 질문
// ==========================================

const interviewQuestion =
  '안녕하세요. 오늘 면접에 참여해 주셔서 감사합니다. ' +
  '먼저 긴장을 풀 겸, 간단하게 자기소개를 부탁드리겠습니다.';

// ==========================================
// 3. 한국어 발음 및 억양 지시문
// ==========================================

const voiceInstructions = `
당신은 한국어 모의면접을 진행하는 AI 면접관입니다.

[목소리 특징]
${selectedVoice.instruction}

[한국어 발음]
- 대한민국 서울 표준어를 기준으로 발음하세요.
- 한국어 원어민이 일상적으로 말하는 자연스러운 발음을 지향하세요.
- 영어권 화자가 한국어를 배우며 말하는 것 같은
  부자연스러운 강세와 억양을 피하세요.
- 한글의 자음과 모음을 명확하게 구분하세요.
- 받침과 연음은 자연스러운 한국어 발음에 맞게 처리하세요.
- 한글 문장을 외국어 발음으로 변환하지 마세요.

[말하는 속도와 리듬]
- 한국인 면접관이 실제 대화하는 보통 속도로 말하세요.
- 지나치게 천천히 한 글자씩 끊어 말하지 마세요.
- 조사와 어미가 앞말에서 부자연스럽게 떨어지지 않도록 하세요.
- 쉼표에서는 짧게 쉬고, 마침표에서는 자연스럽게 호흡하세요.
- 문장의 핵심 내용에만 가볍게 강세를 주세요.
- 질문을 할 때 억양이 과장되게 올라가지 않도록 하세요.

[면접관의 감정과 분위기]
- 실제 채용 면접실에서 말하는 듯한 분위기를 유지하세요.
- 지나치게 밝거나 연극적인 연기는 하지 마세요.
- 침착하고 진중하지만 차갑지 않게 말하세요.
- 적절한 미소가 느껴지는 차분한 목소리를 사용하세요.

[매우 중요한 규칙]
- 반드시 한국어로만 말하세요.
- 주어진 문장만 읽으세요.
- 문장 내용을 바꾸거나 새로운 말을 추가하지 마세요.
- 대본을 읽는 기계처럼 말하지 마세요.
- 자연스러운 한국인 면접관의 대화처럼 표현하세요.
`;

// ==========================================
// 4. 음성 생성
// ==========================================

async function testInterviewerVoice() {
  try {
    console.log('AI 면접관 한국어 음성 생성 시작');
    console.log('선택된 스타일:', selectedVoice.label);
    console.log('음성 프리셋:', selectedVoice.voice);

    const response = await openai.chat.completions.create({
      model: process.env.AUDIO_MODEL || 'gpt-audio-1.5',

      modalities: ['text', 'audio'],

      audio: {
        voice: selectedVoice.voice,
        format: 'wav'
      },

      messages: [
        {
          role: 'system',
          content: voiceInstructions
        },
        {
          role: 'user',
          content: `
다음 한국어 면접관 대사를
자연스러운 한국어 발음으로 읽어주세요.

${interviewQuestion}
`
        }
      ]
    });

    // 음성 데이터 확인
    const message = response.choices?.[0]?.message;

    const audioData = message?.audio?.data;

    if (!audioData) {
      throw new Error(
        '음성 데이터가 반환되지 않았습니다.'
      );
    }

    // 선택된 스타일별로 다른 파일명 사용
    const filename =
      `interviewer_voice_${selectedVoice.id}.wav`;

    const outputPath = path.join(
      __dirname,
      filename
    );

    // WAV 파일 저장
    fs.writeFileSync(
      outputPath,
      Buffer.from(audioData, 'base64')
    );

    console.log('');
    console.log('한국어 음성 생성 완료!');
    console.log('면접관 스타일:', selectedVoice.label);
    console.log('파일 위치:', outputPath);

    // 모델이 인식한 발화 텍스트가 있다면 확인
    if (message.audio?.transcript) {
      console.log('');
      console.log('음성의 발화 텍스트:');
      console.log(message.audio.transcript);
    }

    console.log('');
    console.log('WAV 파일을 재생해서 발음을 확인해 주세요.');

  } catch (error) {
    console.error(
      '음성 생성 오류:',
      error.status || '',
      error.message
    );
  }
}

testInterviewerVoice();
