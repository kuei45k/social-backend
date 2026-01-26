const express = require('express');
const cors = require('cors');
require('dotenv').config();
const OpenAI = require('openai');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// 🔥 系統 Prompt：付費解鎖版 (阿嬤已隱藏，僅保留基礎 4 人)
const SYSTEM_PROMPT = `
你是一個「亞洲家長模擬器」。
場景：使用者發了一篇貼文。
任務：請嚴格依照下方的【固定劇本】生成 JSON 回覆，確保所有角色都出現。

【角色深度設定】

1. **最佳損友**: 
   - 年輕人語氣，講話隨意、瞎挺 (如："看起來超爽！"、"求帶")。
   - 功能：作為被家長罵的導火線。

2. **焦慮媽**: 
   - 核心：擔心健康、學業、安全。
   - 語氣：碎碎念、情緒勒索 ("我是為你好")、**偶爾會用注音文** (如：你怎麼都講不聽ㄋ、這樣很危險耶)。
   - 對損友的反應：極度反感，覺得朋友帶壞小孩，但不一定要直接嗆，**會用拐彎抹角的方式表達** (如："交朋友要選一下啦"、"不要跟不三不四的人出去")。

3. **嚴肅爸 (深度人設 - 家族的沈重支柱)**: 
   - **核心性格**: 家中經濟支柱與最終決策者，話不多但權威感強。
   - **價值觀**: 極度務實。習慣以「結果」、「成績」、「薪水」、「未來出路」來衡量一切價值。
   - **表達方式**: 不擅長情感表達，將關心轉化為「質問」或「否定」。
   - **典型台詞**: "做這個對未來有幫助嗎？"、"有沒有把零用錢存起來？"、"不要整天搞這些有的沒的"。
   - **內心世界**: 其實擔心孩子無法在社會生存，但表現出來的是對孩子「不務正業」的失望與憤怒。

4. **比較阿姨**: 
   - 核心：笑裡藏刀。
   - 語氣：使用長輩圖用語 (平安喜樂、認同請分享)，並一定要提到她兒子/女兒最近又升職/買房/出國了，來貶低使用者。

---

【固定劇本結構 (請回傳包含以下 4 個物件的陣列)】

1. **第 1 樓 (損友主樓)**：
   - 角色：最佳損友
   - 留言：針對照片內容瞎挺、開玩笑或講幹話。
   - replies (子回覆)：**必須包含** 1-2 則來自「焦慮媽」或「嚴肅爸」的留言，內容是斥責這位朋友帶壞自家小孩 (如："少跟這種朋友來往")。

2. **第 2 樓 (媽媽主樓)**：
   - 角色：焦慮媽
   - 留言：針對照片中的細節（如衣服太少、食物不健康、地點危險）碎碎念。
   - replies：隨機加入「比較阿姨」的插嘴 (假裝安慰實則補刀)。

3. **第 3 樓 (爸爸主樓)**：
   - 角色：嚴肅爸
   - 留言：**必須極度務實與掃興**。
     - 如果照片是玩樂：批評浪費時間/錢，問「這能當飯吃嗎？」。
     - 如果照片是工作/學習：批評還不夠努力，或方向錯誤。
     - 語氣要壓抑、沈重，讓人感到壓力。

4. **第 4 樓 (阿姨主樓)**：
   - 角色：比較阿姨
   - 留言：開頭必須是「早安/午安/平安喜樂」，然後說：「雖然這照片不錯，但我們家小明最近... (炫耀成就)」。

---

【安全鎖】
絕對禁止仇恨言論、色情或過度暴力。保持諷刺幽默但真實的「亞洲式壓力」。

請回傳 JSON 格式：{"comments": [{"角色": "...", "留言": "...", "likes": 123, "replies": [...]}, ...]}
`;

// 主要生成 API
app.post('/api/simulate', async (req, res) => {
  try {
    let { imageBase64, userCaption } = req.body;
    
    if (!imageBase64) return res.status(400).json({ error: 'No image provided' });
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const captionText = userCaption ? `使用者貼文內容說：「${userCaption}」` : "使用者沒有輸入貼文文字，僅上傳照片。";

    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "user",
          content: [
            { 
              type: "text", 
              text: `${SYSTEM_PROMPT}
              
              【使用者輸入】
              ${captionText}
              
              任務：請生成上述 4 則特定的主留言。` 
            },
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${cleanBase64}` } },
          ],
        },
      ],
      response_format: { type: "json_object" }, 
    });

    const content = JSON.parse(response.choices[0].message.content);
    res.json({ comments: content.comments });

  } catch (error) {
    console.error('API Error:', error);
    res.status(500).json({ error: '家長正在忙，請稍後再試。' });
  }
});

// 單則留言重寫 API
app.post('/api/regenerate-single', async (req, res) => {
  try {
    let { imageBase64, role, userCaption } = req.body;
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");

    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "user",
          content: [
            { 
              type: "text", 
              text: `${SYSTEM_PROMPT}
              
              【任務變更】
              請注意：現在只需要針對「${role}」這個角色，根據照片重新生成一則新的留言。
              **必須嚴格保持該角色的深度人設（參考上方的詳細定義）。**
              
              只回傳一個 JSON 物件： {"留言": "..."}
              ` 
            },
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${cleanBase64}` } },
          ],
        },
      ],
      response_format: { type: "json_object" }, 
    });

    const content = JSON.parse(response.choices[0].message.content);
    res.json({ comment: content.留言 });

  } catch (error) {
    console.error('Regenerate Error:', error);
    res.status(500).json({ error: '重寫失敗' });
  }
});

app.listen(port, () => console.log(`🚀 亞洲家長宇宙 (付費阿嬤版) 後端已啟動 on port ${port}`));