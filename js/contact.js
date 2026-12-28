// 合作表單：檢查欄位，沒問題就帶出寄信方式（Gmail、Outlook、郵件軟體、複製內容）。資料只會帶進訪客自己選的信箱，網站不會收到。
(function () {
  'use strict';
  var form = document.getElementById('contact-form');
  var summary = document.getElementById('error-summary');
  var formStatus = document.getElementById('form-status');
  var send = document.getElementById('send'), letter = '';
  var mail = 'zw@asdtw.org';

  var fields = [
    { id: 'name', check: function (v) { return v ? '' : '請填寫稱呼或單位。'; } },
    { id: 'email', check: function (v) {
      if (!v) return '請填寫聯絡 Email。';
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Email 格式不對，請寫成像 you@example.com 這樣。';
    } },
    { id: 'message', check: function (v) { return v ? '' : '請填寫需求說明，例如時程、預算範圍與想做的內容。'; } }
  ];

  function value(id) { return document.getElementById(id).value.trim(); }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    formStatus.textContent = '';
    send.hidden = true;
    summary.textContent = '';
    summary.hidden = true;

    var list = document.createElement('ul');
    fields.forEach(function (field) {
      var input = document.getElementById(field.id);
      var message = field.check(value(field.id));
      document.getElementById(field.id + '-error').textContent = message;
      if (message) {
        input.setAttribute('aria-invalid', 'true');
        var item = document.createElement('li');
        var link = document.createElement('a');
        link.href = '#' + field.id;
        link.textContent = message;
        item.appendChild(link);
        list.appendChild(item);
      } else {
        input.removeAttribute('aria-invalid');
      }
    });

    if (list.children.length) {
      var heading = document.createElement('p');
      heading.textContent = '還有 ' + list.children.length + ' 個地方要修改：';
      summary.hidden = false;
      summary.appendChild(heading);
      summary.appendChild(list);
      summary.focus();
      return;
    }

    var type = form.querySelector('input[type="radio"]:checked').value;
    var body = '合作類型：' + type + '\n稱呼或單位：' + value('name') +
      '\n聯絡 Email：' + value('email') + '\n\n需求說明：\n' + value('message');
    var title = '[官網合作洽詢] ' + type + '，' + value('name');
    letter = '收件人：' + mail + '\n主旨：' + title + '\n\n' + body;
    // 網址太長時信箱會打不開，改成請對方貼上
    var long = encodeURIComponent(body).length > 6000, e = encodeURIComponent, text = e(long ? '（內容比較長，請回官網按「複製信件內容」，再貼到這裡）' : body);
    document.getElementById('send-gmail').href = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + e(mail) + '&su=' + e(title) + '&body=' + text;
    document.getElementById('send-outlook').href = 'https://outlook.live.com/mail/0/deeplink/compose?to=' + e(mail) + '&subject=' + e(title) + '&body=' + text;
    document.getElementById('send-app').href = 'mailto:' + mail + '?subject=' + e(title) + '&body=' + text;
    send.hidden = false;
    send.focus();
  });

  form.addEventListener('input', function () { send.hidden = true; formStatus.textContent = ''; }); // 改了內容就要重新產生
  document.getElementById('send-app').addEventListener('click', function () { formStatus.textContent = '如果沒有跳出郵件軟體，表示這台裝置沒有設定，請改用其他方式。'; });
  document.getElementById('send-copy').addEventListener('click', function () {
    var failed = function () { formStatus.textContent = '無法自動複製，請改用其他方式，或直接寄到 ' + mail + '。'; };
    if (!navigator.clipboard) { failed(); return; }
    navigator.clipboard.writeText(letter).then(function () { formStatus.textContent = '已複製，請貼到新信件，寄到 ' + mail + '。'; }, failed);
  });

  // 錯誤清單的連結：直接把游標放進欄位
  summary.addEventListener('click', function (event) {
    if (event.target.tagName !== 'A') return;
    event.preventDefault();
    document.getElementById(event.target.hash.slice(1)).focus();
  });

  var copy = document.getElementById('copy-mail');
  var copyStatus = document.getElementById('copy-status');
  copy.hidden = false;
  copy.addEventListener('click', function () {
    var failed = function () { copyStatus.textContent = '無法自動複製，請手動選取上方的信箱。'; };
    if (!navigator.clipboard) { failed(); return; }
    navigator.clipboard.writeText(copy.dataset.mail).then(function () {
      copyStatus.textContent = '已複製 ' + copy.dataset.mail;
    }, failed);
  });
})();
