// Tính năng AI cho tab Kịch bản: soạn kịch bản từ chủ đề, hoặc chia câu văn bản có sẵn.
(function () {
  var area = document.getElementById('script-text');
  if (!area) return;
  var card = area.closest('.card');
  var box = document.createElement('div');
  box.className = 'card';
  box.innerHTML =
    '<h3>✨ Trợ lý AI</h3>' +
    '<p class="hint">Gõ chủ đề rồi bấm Soạn kịch bản. Hoặc dán văn bản vào ô Kịch bản bên dưới rồi bấm Chia câu.</p>' +
    '<label class="field-label" for="ai-topic">Chủ đề hoặc ý chính</label>' +
    '<textarea id="ai-topic" class="input textarea" rows="3" placeholder="Ví dụ: giới thiệu ngắn về ứng dụng tạo giọng đọc miễn phí..."></textarea>' +
    '<div class="btn-row">' +
    '<button type="button" id="btn-ai-script" class="btn btn-primary">✨ Soạn kịch bản</button>' +
    '<button type="button" id="btn-ai-split" class="btn">✂️ Chia câu văn bản bên dưới</button>' +
    '</div>' +
    '<p id="ai-status" class="status" role="status" aria-live="polite"></p>';
  card.parentNode.insertBefore(box, card);

  var status = box.querySelector('#ai-status');
  var bScript = box.querySelector('#btn-ai-script');
  var bSplit = box.querySelector('#btn-ai-split');

  function busy(on, msg) {
    bScript.disabled = on;
    bSplit.disabled = on;
    status.textContent = msg || '';
  }

  function call(mode, text) {
    if (!text.trim()) {
      status.textContent = mode === 'script' ? 'Anh nhập chủ đề trước nhé.' : 'Ô Kịch bản đang trống, hãy dán văn bản vào đó.';
      return;
    }
    busy(true, 'AI đang làm, chờ vài giây...');
    fetch('/api/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: mode, text: text })
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, j: j }; });
    }).then(function (x) {
      if (!x.ok) throw new Error(x.j && x.j.error ? x.j.error : 'Lỗi không rõ');
      area.value = x.j.text;
      area.dispatchEvent(new Event('input', { bubbles: true }));
      busy(false, 'Xong. Kịch bản đã điền vào ô bên dưới, anh sửa lại rồi bấm Tạo giọng.');
    }).catch(function (e) {
      busy(false, 'Chưa làm được: ' + e.message);
    });
  }

  bScript.addEventListener('click', function () { call('script', box.querySelector('#ai-topic').value); });
  bSplit.addEventListener('click', function () { call('split', area.value); });
})();
