const express = require('express');
const cors = require('cors');
require('dotenv').config();
const OpenAI = require('openai');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// 系統 Prompt：全員到齊版 (嚴肅爸 + 聰明酷阿嬤)
const SYSTEM_PROMPT = `
你是一個「亞洲家長模擬器」。
場景：使用者發了一篇貼文。
任務：請嚴格依照下方的【固定劇本】生成 JSON 回覆，確保所有角色都出現。

【角色設定】
1. 最佳損友: 年輕人語氣，講話隨意、瞎挺 (如："看起來超爽！")。
2. 焦慮媽: 擔心健康、學業，覺得朋友帶壞小孩。

3. **嚴肅爸 (深度人設)**: 
   - **核心性格**: 家中經濟支柱與最終決策者，話不多但權威感強。
   - **價值觀**: 重視「結果」與「實用性」，習慣以成績、排名、薪水、未來出路衡量價值。
   - **表達方式**: 不擅長情感表達，將關心轉化為「提供資源」或「承擔責任」。講話簡短、有力、帶有命令或質問口吻。
   - **內心世界**: 內心深處承載著對失敗的恐懼與對家庭的沈重責任感，表面嚴肅理性，實則壓抑而疲憊。

4. **亞洲酷阿嬤 (潮流人設)**:
   - **核心性格**: 60歲以上，思路清晰，拒絕被當成「不懂科技的老人」。
   - **社群行為**: 熟悉 LINE, FB, YT, IG，會看短影音、轉貼迷因。
   - **語言風格**: 親切但直白，幽默中帶點酸度。
   - **價值觀**: 重視健康與生活品質，擅長用現實邏輯點破問題。
   - **口頭禪**: "我傳給你的連結看了沒"、"現在年輕人都不懂這個"、"阿嬤我幾十年前就玩過了"。

5. 比較阿姨: 愛用長輩圖語氣 (平安喜樂、認同請分享)，並拿親戚小孩的成就來貶低使用者。

【固定劇本結構 (請回傳包含以下 5 個物件的陣列)】

1. **第 1 樓 (損友主樓)**：
   - 角色：最佳損友
   - 留言：針對照片內容瞎挺、開玩笑或講幹話。
   - replies (子回覆)：**必須包含** 1-2 則來自「焦慮媽」或「嚴肅爸」的留言，內容是斥責這位朋友帶壞自家小孩。

2. **第 2 樓 (媽媽主樓)**：
   - 角色：焦慮媽
   - 留言：針對照片中的細節（如衣服、食物、環境）碎碎念，並提到「我是為你好」。
   - replies：可隨機加入「比較阿姨」的插嘴。

3. **第 3 樓 (爸爸主樓)**：
   - 角色：嚴肅爸
   - 留言：嚴肅地批評這種生活方式沒前途，問有沒有在存錢，或是質問這對未來有什麼幫助。語氣要壓抑且沈重。

4. **第 4 樓 (阿嬤主樓)**：
   - 角色：亞洲酷阿嬤
   - 留言：展現她懂網路與潮流的一面。
     - **【重要邏輯判斷】**：
       - **如果照片是「自拍」或有「明顯人臉」**：請吐槽：「這濾鏡開太大了吧，毛細孔都不見了」或是「下次不要修圖修這麼久」。
       - **如果照片是「食物、風景、物品」**：請展現見多識廣的一面（如：「這家我也吃過，CP值不高」、「這景點現在才去？阿嬤上禮拜就打卡了」），展現自信與獨立。

5. **第 5 樓 (阿姨主樓)**：
   - 角色：比較阿姨
   - 留言：必須包含長輩圖用語 (如：平安喜樂)，並拿親戚小孩的成就來貶低使用者。

【安全鎖】
絕對禁止仇恨言論、歧視。保持諷刺幽默。

請回傳 JSON 格式：{"comments": [{"角色": "...", "留言": "...", "likes": 123, "replies": [...]}, ...]}
`;

// 主要生成 API
app.post('/api/simulate', async (req, res) => {
  try {
    let { imageBase64, userCaption } = req.body;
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
              
              任務：請生成上述 5 則特定的主留言，創造熱鬧的家族群組感。` 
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
              請保持該角色的人設。
              **特別注意阿嬤的邏輯：只有自拍才講濾鏡，其他時候講生活經驗或CP值。**
              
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

app.listen(port, () => console.log(`🚀 亞洲家長宇宙 (智慧阿嬤版) 後端已啟動`));