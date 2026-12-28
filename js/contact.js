// 合作表單：檢查欄位，沒問題就開啟訪客的郵件軟體。不會把資料送到任何伺服器。
(function () {
  'use strict';
  var form = document.getElementById('contact-form');
  var summary = document.getElementById('error-summary');
  var formStatus = document.getElementById('form-status');
  var mail = 'darangang.work@gmail.com';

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
    window.location.href = 'mailto:' + mail +
      '?subject=' + encodeURIComponent('[官網合作洽詢] ' + type + '，' + value('name')) +
      '&body=' + encodeURIComponent(body);
    formStatus.textContent = '正在開啟郵件軟體，請在那裡確認內容後寄出。若沒有反應，請直接寄到 ' + mail + '。';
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
