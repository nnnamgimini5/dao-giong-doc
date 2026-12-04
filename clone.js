// Tab "Nhân bản giọng": upload (hoặc ghi âm) giọng mẫu, đọc văn bản bằng giọng đó.
// Dùng Space miễn phí F5-TTS Vietnamese trên Hugging Face. Chỉ dùng cá nhân, phi thương mại.
(function () {
  var SPACE = 'https://hynt-f5-tts-vietnamese-100h.hf.space';
  var API = SPACE + '/gradio_api';
  var nav = document.querySelector('.tab-bar');
  var main = document.querySelector('.app-main');
  if (!nav || !main) return;

  // ---- Tab và khung ----
  var tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'nav-tab';
  tab.setAttribute('data-tab', 'clone');
  tab.innerHTML = '<span class="tab-ico" aria-hidden="true">🧬</span><span class="tab-name">Nhân bản</span>';
  nav.insertBefore(tab, nav.children[2] || null);

  var panel = document.createElement('section');
  panel.className = 'tab-panel';
  panel.id = 'panel-clone';
  panel.innerHTML =
    '<h2><span aria-hidden="true">🧬</span> Nhân bản giọng</h2>' +
    '<p class="hint">Upload hoặc ghi âm 5–10 giây giọng mẫu, rồi nhập văn bản để app đọc bằng giọng đó. Miễn phí qua dịch vụ Hugging Face nên có thể phải chờ 20–90 giây mỗi câu, đôi khi bị lỗi hoặc xếp hàng.</p>' +
    '<div class="card">' +
    '<label class="field-label" for="cl-file">1. Giọng mẫu (mp3, wav, m4a, tối đa 15 MB)</label>' +
    '<input type="file" id="cl-file" class="input" accept="audio/*">' +
    '<div class="btn-row"><button type="button" id="cl-rec" class="btn">🎤 Ghi âm trực tiếp</button><button type="button" id="cl-clear" class="btn">✖️ Bỏ giọng mẫu</button></div>' +
    '<audio id="cl-ref-audio" controls hidden style="width:100%;margin-top:10px"></audio>' +
    '<p class="note">Chọn đoạn nói rõ chữ, ít ồn, không có nhạc nền, không ngắt nghỉ nhiều. Dài khoảng 5–10 giây là tốt nhất.</p>' +
    '<label class="field-label" for="cl-text">2. Nội dung cần đọc</label>' +
    '<textarea id="cl-text" class="input textarea" rows="5" placeholder="Nhập hoặc dán văn bản. App tự chia thành từng câu ngắn..."></textarea>' +
    '<label class="field-label"><input type="checkbox" id="cl-norm" checked> Dùng Trợ lý AI viết số, ngày, đơn vị thành chữ trước khi đọc (tốn một ít credit)</label>' +
    '<div class="slider-block"><div class="slider-head"><label for="cl-speed">Tốc độ</label><output id="cl-speed-val" for="cl-speed">1</output></div>' +
    '<input type="range" id="cl-speed" class="slider" min="0.6" max="1.5" step="0.05" value="1"></div>' +
    '<label class="field-label"><input type="checkbox" id="cl-ok"> Tôi là chủ giọng mẫu này hoặc đã được chủ giọng đồng ý cho nhân bản. Tôi chỉ dùng cá nhân, phi thương mại.</label>' +
    '<button type="button" id="cl-run" class="btn btn-primary btn-big">🧬 Tạo giọng nhân bản</button>' +
    '<p id="cl-status" class="status" role="status" aria-live="polite"></p>' +
    '<div id="cl-list" class="row-list"></div>' +
    '</div>';
  main.insertBefore(panel, document.getElementById('panel-fav'));

  function $(id) { return document.getElementById(id); }
  function setStatus(msg, kind) {
    var s = $('cl-status');
    s.textContent = msg || '';
    s.classList.remove('is-ok', 'is-error', 'is-warn', 'is-busy');
    if (kind) s.classList.add('is-' + kind);
  }

  // ---- Chuyển tab (app.js chỉ gắn sự kiện cho các nút có sẵn lúc tải) ----
  tab.addEventListener('click', function () {
    var tabs = document.querySelectorAll('.nav-tab');
    var panels = document.querySelectorAll('.tab-panel');
    var i;
    for (i = 0; i < tabs.length; i++) {
      var on = tabs[i] === tab;
      tabs[i].classList.toggle('active', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    for (i = 0; i < panels.length; i++) panels[i].classList.toggle('active-panel', panels[i] === panel);
  });

  // ---- Giọng mẫu ----
  var refBlob = null;
  var refName = 'mau.wav';
  var refUrl = null;

  function setRef(blob, name) {
    refBlob = blob;
    refName = name || 'mau.wav';
    if (refUrl) { try { URL.revokeObjectURL(refUrl); } catch (e) {} }
    var a = $('cl-ref-audio');
    if (blob) {
      refUrl = URL.createObjectURL(blob);
      a.src = refUrl;
      a.hidden = false;
    } else {
      refUrl = null;
      a.removeAttribute('src');
      a.hidden = true;
    }
  }

  $('cl-file').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) {
      setStatus('File quá lớn (tối đa 15 MB). Hãy cắt còn 5–10 giây.', 'warn');
      e.target.value = '';
      return;
    }
    setRef(f, f.name);
    setStatus('Đã nhận giọng mẫu: ' + f.name, 'ok');
  });

  $('cl-clear').addEventListener('click', function () {
    $('cl-file').value = '';
    setRef(null);
    setStatus('Đã bỏ giọng mẫu.');
  });

  var rec = null;
  $('cl-rec').addEventListener('click', function () {
    var btn = $('cl-rec');
    if (rec) { rec.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      setStatus('Trình duyệt này không hỗ trợ ghi âm. Hãy upload file.', 'warn');
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var chunks = [];
      rec = new MediaRecorder(stream);
      rec.ondataavailable = function (ev) { if (ev.data.size) chunks.push(ev.data); };
      rec.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        var type = rec.mimeType || 'audio/webm';
        rec = null;
        btn.textContent = '🎤 Ghi âm trực tiếp';
        var ext = type.indexOf('mp4') >= 0 ? 'm4a' : (type.indexOf('ogg') >= 0 ? 'ogg' : 'webm');
        setRef(new Blob(chunks, { type: type }), 'ghi-am.' + ext);
        setStatus('Đã ghi âm xong. Bấm nút phát để nghe lại.', 'ok');
      };
      rec.start();
      btn.textContent = '⏹️ Dừng ghi âm (nói 5–10 giây)';
      setStatus('Đang ghi âm... hãy đọc một đoạn rõ chữ.', 'busy');
    }).catch(function () {
      setStatus('Không mở được micro. Hãy cho phép micro hoặc upload file.', 'warn');
    });
  });

  $('cl-speed').addEventListener('input', function () { $('cl-speed-val').textContent = $('cl-speed').value; });

  // ---- Gọi Space Gradio ----
  function upload(blob, name) {
    var fd = new FormData();
    fd.append('files', blob, name);
    return fetch(API + '/upload', { method: 'POST', body: fd }).then(function (r) {
      if (!r.ok) throw new Error('Không gửi được giọng mẫu (' + r.status + ')');
      return r.json();
    }).then(function (j) {
      if (!j || !j[0]) throw new Error('Không gửi được giọng mẫu');
      return j[0];
    });
  }

  function readEvent(res) {
    return res.text().then(function (t) {
      var lines = t.split(/\r?\n/), ev = '', out = null, i;
      for (i = 0; i < lines.length; i++) {
        if (lines[i].indexOf('event:') === 0) ev = lines[i].slice(6).trim();
        else if (lines[i].indexOf('data:') === 0 && (ev === 'complete' || ev === 'error')) {
          if (ev === 'error') throw new Error('Dịch vụ báo lỗi (có thể đang quá tải, thử lại sau)');
          try { out = JSON.parse(lines[i].slice(5)); } catch (e) {}
        }
      }
      if (!out) throw new Error('Dịch vụ không trả kết quả (có thể đang quá tải, thử lại sau)');
      return out;
    });
  }

  function infer(path, text, speed) {
    var body = { data: [{ path: path, meta: { _type: 'gradio.FileData' } }, text, speed] };
    return fetch(API + '/call/infer_tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) throw new Error('Dịch vụ không nhận yêu cầu (' + r.status + ')');
      return r.json();
    }).then(function (j) {
      if (!j.event_id) throw new Error('Dịch vụ không nhận yêu cầu');
      return fetch(API + '/call/infer_tts/' + j.event_id);
    }).then(readEvent).then(function (d) {
      var f = d[0];
      var url = f && (f.url || (f.path ? API + '/file=' + f.path : ''));
      if (!url) throw new Error('Không có file âm thanh trả về');
      return fetch(url).then(function (r) {
        if (!r.ok) throw new Error('Không tải được file âm thanh (' + r.status + ')');
        return r.blob();
      });
    });
  }

  function normalize(text) {
    return fetch('/api/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'split', text: text })
    }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'AI lỗi'); return j.text; });
    });
  }

  function chunks(text) {
    var split = window.DaoTTS && window.DaoTTS.splitSentences;
    var parts = split ? split(text) : text.split(/\n+/);
    var out = [], cur = '';
    parts.forEach(function (p) {
      if ((cur + ' ' + p).trim().length <= 180) cur = (cur + ' ' + p).trim();
      else { if (cur) out.push(cur); cur = p; }
    });
    if (cur) out.push(cur);
    return out;
  }

  function stamp() {
    var d = new Date(), p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  var busy = false;
  $('cl-run').addEventListener('click', function () {
    if (busy) return;
    var text = $('cl-text').value.trim();
    if (!refBlob) { setStatus('Hãy upload hoặc ghi âm giọng mẫu trước.', 'warn'); return; }
    if (!text) { setStatus('Hãy nhập nội dung cần đọc.', 'warn'); return; }
    if (text.length > 1500) { setStatus('Nội dung dài quá 1500 ký tự. Hãy chia nhỏ.', 'warn'); return; }
    if (!$('cl-ok').checked) { setStatus('Hãy tích xác nhận chủ giọng đồng ý ở phía trên nút Tạo.', 'warn'); return; }
    busy = true;
    var btn = $('cl-run');
    btn.disabled = true;
    var list = $('cl-list');
    list.innerHTML = '';
    var speed = parseFloat($('cl-speed').value) || 1;
    var ok = 0, lines = [];

    Promise.resolve().then(function () {
      if ($('cl-norm').checked) {
        setStatus('AI đang viết số, ngày thành chữ...', 'busy');
        return normalize(text).catch(function () { return text; });
      }
      return text;
    }).then(function (t) {
      lines = chunks(t);
      setStatus('Đang gửi giọng mẫu...', 'busy');
      return upload(refBlob, refName);
    }).then(function (path) {
      var seq = Promise.resolve();
      lines.forEach(function (line, i) {
        seq = seq.then(function () {
          setStatus('Đang tạo câu ' + (i + 1) + '/' + lines.length + ' (có thể chờ 20–90 giây)...', 'busy');
          return infer(path, line, speed).then(function (blob) {
            ok++;
            var row = document.createElement('div');
            row.className = 'script-row status-done';
            var info = document.createElement('div');
            info.className = 'script-info';
            var tx = document.createElement('span');
            tx.className = 'script-text';
            tx.textContent = (i + 1) + '. ' + line;
            info.appendChild(tx);
            row.appendChild(info);
            var act = document.createElement('div');
            act.className = 'script-actions';
            var au = document.createElement('audio');
            au.controls = true;
            var u = URL.createObjectURL(blob);
            au.src = u;
            act.appendChild(au);
            var dl = document.createElement('a');
            dl.className = 'btn';
            dl.textContent = '⬇️ Tải';
            dl.href = u;
            dl.download = 'nhan-ban-' + stamp() + '-' + (i + 1) + '.wav';
            act.appendChild(dl);
            row.appendChild(act);
            list.appendChild(row);
          }).catch(function (e) {
            var row = document.createElement('div');
            row.className = 'script-row status-err';
            row.textContent = (i + 1) + '. ' + line + ' — lỗi: ' + e.message;
            list.appendChild(row);
          });
        });
      });
      return seq;
    }).then(function () {
      setStatus('Xong ' + ok + '/' + lines.length + ' câu.' + (ok < lines.length ? ' Câu lỗi có thể thử lại sau ít phút.' : ''), ok === lines.length ? 'ok' : 'warn');
    }).catch(function (e) {
      setStatus('Chưa làm được: ' + e.message, 'error');
    }).then(function () {
      busy = false;
      btn.disabled = false;
    });
  });
})();
