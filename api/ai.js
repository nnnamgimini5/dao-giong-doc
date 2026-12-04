// Hàm máy chủ Vercel: gọi RevidAPI (Claude) bằng khóa lưu trong biến môi trường REVIDAPI_KEY.
// Khóa không bao giờ gửi xuống trình duyệt.
const MODEL = process.env.REVIDAPI_MODEL || 'claude-sonnet-5';
const BASE = (process.env.REVIDAPI_BASE || 'https://revidapi.com').replace(/\/+$/, '');

const PROMPTS = {
  script: 'Bạn là biên tập viên kịch bản giọng đọc tiếng Việt. Từ chủ đề hoặc ý chính người dùng đưa, viết một kịch bản thuyết minh tự nhiên, dễ đọc thành tiếng. Mỗi dòng đúng một câu ngắn (tối đa khoảng 25 từ). Không đánh số, không gạch đầu dòng, không tiêu đề, không giải thích thêm. Chỉ trả về các dòng kịch bản.',
  split: 'Bạn là biên tập viên giọng đọc tiếng Việt. Giữ nguyên nội dung và ý của văn bản người dùng, chỉ chia thành các câu ngắn dễ đọc thành tiếng, mỗi dòng đúng một câu. Viết số, ngày, đơn vị thành chữ khi cần để máy đọc đúng. Không thêm ý mới, không đánh số, không giải thích. Chỉ trả về các dòng.'
};

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Chỉ nhận POST' });
    return;
  }
  const key = process.env.REVIDAPI_KEY;
  if (!key) {
    res.status(503).json({ error: 'Máy chủ chưa có khóa REVIDAPI_KEY' });
    return;
  }
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }
  body = body || {};
  const mode = body.mode === 'split' ? 'split' : 'script';
  const text = String(body.text || '').trim().slice(0, 4000);
  if (!text) {
    res.status(400).json({ error: 'Chưa có nội dung' });
    return;
  }
  try {
    const r = await fetch(BASE + '/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'authorization': 'Bearer ' + key,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1500,
        system: PROMPTS[mode],
        messages: [{ role: 'user', content: text }]
      })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = r.status === 402 ? 'Hết credit RevidAPI'
        : (r.status === 401 || r.status === 403 ? 'Khóa RevidAPI không được chấp nhận' : 'RevidAPI lỗi ' + r.status);
      res.status(502).json({ error: msg });
      return;
    }
    const out = (data.content || [])
      .filter(function (b) { return b.type === 'text'; })
      .map(function (b) { return b.text; })
      .join('\n').trim();
    if (!out) {
      res.status(502).json({ error: 'AI không trả về nội dung' });
      return;
    }
    res.status(200).json({ text: out });
  } catch (e) {
    res.status(502).json({ error: 'Không kết nối được RevidAPI' });
  }
};
