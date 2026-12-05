// 대시보드 보강 (admin.js는 그대로 두고 화면만 고칩니다)
// 1) '기사님별 정산' 표에 [순위] · [1회 평균](운행비 ÷ 횟수) 칸 추가, [건수] 칸 삭제, 좌우 카드 높이 맞춤
// 2) '담당자별' 카드 숨김
// 3) '이번 달 미입력 기사님' → '일별 미입력 기사님' (1일~오늘, 일요일 제외, 최근 날짜부터)
// 대시보드가 다시 그려질 때마다(월 변경, 새로고침 등) 자동으로 다시 적용됩니다.
(function () {
  var MARK = 'data-rk';
  var DAYS = ['일', '월', '화', '수', '목', '금', '토'];

  var css = [
    'table[' + MARK + '] .rk-no{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;font-weight:700;font-size:12px;background:rgba(255,255,255,.08)}',
    'table[' + MARK + '] .rk-1{background:#d4a72c;color:#1b1b1b}',
    'table[' + MARK + '] .rk-2{background:#b8c0c8;color:#1b1b1b}',
    'table[' + MARK + '] .rk-3{background:#b0714a;color:#fff}',
    'table[' + MARK + '] .rk-none{background:none;opacity:.5}',
    'table[' + MARK + '] th.rk-c,table[' + MARK + '] td.rk-c{text-align:center;width:44px}',
    '.rk-days{display:flex;flex-direction:column;gap:6px;max-height:300px;overflow:auto}',
    '.rk-day{display:grid;grid-template-columns:104px 1fr;gap:8px;align-items:start;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,.04)}',
    '.rk-day b{font-size:13px;white-space:nowrap}',
    '.rk-day .rk-today{color:var(--accent,#e50049);font-size:11px;margin-left:3px}',
    '.rk-names{display:flex;flex-wrap:wrap;gap:4px}',
    '.rk-names span{font-size:12px;padding:2px 8px;border-radius:999px;background:rgba(217,138,0,.18);color:#f0b54a}',
    // 왼쪽 '기사님별 정산' 카드와 오른쪽 칸 높이 맞추기 (표 줄 간격은 늘리지 않음)
    '.dash-grid{align-items:stretch!important}',
    '.dash-grid>section.card:first-child{align-self:stretch!important}',
    // 막대그래프 칸을 조금 좁혀 가로 스크롤 없이 한 화면에
    'table[' + MARK + '] td:last-child[style*="width"]{width:80px!important}',
    '.dash-grid>.stack{display:flex;flex-direction:column}',
    '.dash-grid>.stack>section.card:last-child{flex:1 1 auto}',
    // 글자 크게: '기사님별 정산' 표와 '일별 미입력 기사님' (넓은 모니터에서 표에 맞게)
    '.dash-grid h2{font-size:15px}',
    'table[' + MARK + ']{font-size:15px}',
    'table[' + MARK + '] th{font-size:13px;padding-top:4px;padding-bottom:6px}',
    'table[' + MARK + '] td{padding:4px 10px}',
    'table[' + MARK + '] tfoot td{font-size:16px}',
    'table[' + MARK + '] .rk-no{width:24px;height:24px;font-size:12px}',
    'table[' + MARK + '] th.rk-c,table[' + MARK + '] td.rk-c{width:52px}',
    '.rk-days{gap:6px;max-height:320px}',
    '.rk-day{grid-template-columns:118px 1fr;gap:10px;padding:7px 10px}',
    '.rk-day b{font-size:16px}',
    '.rk-day .rk-today{font-size:13px}',
    // 한 줄에 5명까지 (좁은 화면은 3명)
    '.rk-names{display:grid!important;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}',
    '.rk-names span{font-size:15px;padding:2px 8px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '@media (max-width:700px){.rk-names{grid-template-columns:repeat(3,minmax(0,1fr))}}'
  ].join('\n');

  function addStyle() {
    if (document.getElementById('rkStyle')) return;
    var s = document.createElement('style');
    s.id = 'rkStyle';
    s.textContent = css;
    document.head.appendChild(s);
  }

  function num(t) {
    var n = parseInt(String(t || '').replace(/[^0-9-]/g, ''), 10);
    return isNaN(n) ? 0 : n;
  }
  function won(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function esc(t) {
    return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function cardByTitle(title) {
    var heads = document.querySelectorAll('.dash-grid h2');
    for (var i = 0; i < heads.length; i++) {
      if (heads[i].textContent.trim() === title) return heads[i].closest('section') || heads[i].parentElement;
    }
    return null;
  }

  /* ---------- 1) 순위 · 1회 평균 (건수 칸은 삭제, 막대그래프는 유지) ---------- */
  function cell(tag, cls, html) {
    var c = document.createElement(tag);
    if (cls) c.className = cls;
    c.innerHTML = html;
    return c;
  }

  function addRank() {
    var sec = cardByTitle('기사님별 정산');
    var table = sec && sec.querySelector('table');
    if (!table || table.hasAttribute(MARK)) return;

    var headRow = table.querySelector('thead tr');
    if (!headRow) return;
    // 열 위치는 머리글 이름으로 찾음 (원래: 기사님, 담당, 건수, 횟수, 운행비, 유류비, 야간, 정산액, 막대)
    var heads = Array.prototype.map.call(headRow.children, function (th) { return th.textContent.trim(); });
    var iCnt = heads.indexOf('건수'), iTrips = heads.indexOf('횟수'), iRun = heads.indexOf('운행비'), iAmt = heads.indexOf('정산액');
    if (iTrips < 0 || iRun < 0 || iAmt < 0) return;
    var nCols = heads.length;

    var drivers = [], totals = [];
    Array.prototype.forEach.call(table.querySelectorAll('tbody tr, tfoot tr'), function (tr) {
      if (tr.children.length !== nCols) return; // 칸 수가 다른 줄은 건드리지 않음
      if (tr.children[0].textContent.trim() === '합계') totals.push(tr); else drivers.push(tr);
    });
    if (!drivers.length) return;

    var list = drivers.map(function (tr) {
      return { tr: tr, amt: num(tr.children[iAmt].textContent) };
    });
    var prevAmt = null, prevRank = 0;
    list.filter(function (d) { return d.amt > 0; })
      .sort(function (a, b) { return b.amt - a.amt; })
      .forEach(function (d, i) {
        d.rank = d.amt === prevAmt ? prevRank : i + 1; // 같은 금액은 같은 순위
        prevAmt = d.amt; prevRank = d.rank;
      });

    table.setAttribute(MARK, '1');

    // 줄마다: 운행비 뒤에 '1회 평균' 넣기 → '건수' 빼기 → 맨 앞에 '순위' 넣기
    function fix(tr, isHead, rankHtml) {
      var c = tr.children;
      var trips = isHead ? 0 : num(c[iTrips].textContent);
      var run = isHead ? 0 : num(c[iRun].textContent);
      var avg = isHead ? cell('th', 'n', '1회 평균') : cell('td', 'n', trips > 0 ? won(run / trips) : '-');
      if (isHead) avg.title = '운행비 ÷ 횟수';
      c[iRun].parentNode.insertBefore(avg, c[iRun].nextSibling);
      if (iCnt >= 0) c[iCnt].remove(); // 건수 칸 삭제 (iCnt < iRun 이라 위치 그대로)
      tr.insertBefore(isHead ? cell('th', 'rk-c', '순위') : cell('td', 'rk-c', rankHtml), tr.firstChild);
    }

    fix(headRow, true);
    list.forEach(function (d) {
      var r = d.rank;
      fix(d.tr, false, r ? '<span class="rk-no' + (r <= 3 ? ' rk-' + r : '') + '">' + r + '</span>'
                         : '<span class="rk-no rk-none">-</span>');
    });
    totals.forEach(function (tr) { fix(tr, false, ''); });
  }

  /* ---------- 2) 담당자별 숨김 ---------- */
  function hideManagers() {
    var sec = cardByTitle('담당자별');
    if (sec && sec.style.display !== 'none') sec.style.display = 'none';
  }

  /* ---------- 3) 일별 미입력 기사님 ---------- */
  var cache = {}; // month -> { at, trips, drivers }

  function currentMonth() {
    var bar = document.querySelector('.monthbar');
    var m = bar && bar.textContent.match(/(\d{4})\s*년\s*(\d{1,2})\s*월/);
    if (m) return m[1] + '-' + pad(+m[2]);
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1);
  }

  function token() {
    try { return JSON.parse(localStorage.getItem('lg_session') || '{}').token || null; } catch (e) { return null; }
  }

  function loadMonth(month) {
    var c = cache[month];
    if (c && (c.data || c.loading) && Date.now() - c.at < 60000) return c;
    c = cache[month] = { at: Date.now(), loading: true, data: null };
    var tk = token();
    if (!tk || typeof window.rpc !== 'function') { c.loading = false; c.error = true; return c; }
    Promise.all([window.rpc('lg_trips', { p_token: tk, p_month: month }), window.rpc('lg_drivers_list', { p_token: tk })])
      .then(function (r) { c.data = { trips: r[0] || [], drivers: r[1] || [] }; })
      .catch(function () { c.error = true; })
      .then(function () { c.loading = false; c.at = Date.now(); schedule(true); });
    return c;
  }

  function dailyHtml(month, data) {
    var y = +month.slice(0, 4), m = +month.slice(5, 7);
    var now = new Date();
    var todayKey = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
    var last = new Date(y, m, 0).getDate();
    if (y === now.getFullYear() && m === now.getMonth() + 1) last = now.getDate();
    else if (new Date(y, m - 1, 1) > now) last = 0; // 미래 달

    var active = data.drivers.filter(function (d) { return d.active; })
      .sort(function (a, b) { return (a.sort || 0) - (b.sort || 0) || String(a.name).localeCompare(String(b.name), 'ko'); });
    var entered = {};
    data.trips.forEach(function (t) { entered[t.trip_date + '|' + t.driver_id] = true; });

    var rows = [];
    for (var day = last; day >= 1; day--) {
      var dt = new Date(y, m - 1, day);
      if (dt.getDay() === 0) continue; // 일요일 제외
      var key = month + '-' + pad(day);
      var miss = active.filter(function (d) { return !entered[key + '|' + d.id]; });
      if (!miss.length) continue;
      rows.push('<div class="rk-day"><b>' + m + '/' + day + ' (' + DAYS[dt.getDay()] + ')' +
        (key === todayKey ? '<span class="rk-today">오늘</span>' : '') + '</b>' +
        '<div class="rk-names">' + miss.map(function (d) { return '<span>' + esc(d.name) + '</span>'; }).join('') + '</div></div>');
    }
    if (!rows.length) return '<span class="muted">모든 날짜에 모든 기사님이 입력했습니다. (일요일 제외)</span>';
    return '<div class="rk-days">' + rows.join('') + '</div>' +
      '<span class="muted" style="font-size:13px">일요일 제외 · 사용 중인 기사님 기준</span>';
  }

  function updateMissing(force) {
    var sec = cardByTitle('이번 달 미입력 기사님') || cardByTitle('일별 미입력 기사님');
    if (!sec) return;
    var month = currentMonth();
    var c = loadMonth(month);
    var state = month + ':' + (c.data ? 'ok' + c.at : c.error ? 'err' : 'loading');
    if (!force && sec.getAttribute('data-rk-state') === state) return;
    var body;
    if (c.data) body = dailyHtml(month, c.data);
    else if (c.error) return; // 불러오지 못하면 원래 내용 그대로 둠
    else body = '<span class="muted">불러오는 중…</span>';
    sec.setAttribute('data-rk-state', state);
    sec.innerHTML = '<h2>일별 미입력 기사님</h2>' + body;
  }

  /* ---------- 4) 운행 내역: 날짜(일별)로 거르기 ---------- */
  // 기사님 선택 옆에 [날짜 ‹ 선택 ›]를 넣고, 고른 날짜의 줄만 보이게 합니다.
  // 줄을 눌러 고치기·지우기는 그대로 되고, 위·아래 합계와 요약도 그날 기준으로 바뀝니다.
  var selDay = ''; // 고른 날짜 표시글 (예: '12/05 (토)'), '' = 전체 날짜

  // colspan을 고려해 n번째 열에 해당하는 칸 찾기
  function cellAtCol(tr, col) {
    var pos = 0;
    for (var i = 0; i < tr.children.length; i++) {
      var c = tr.children[i], span = c.colSpan || 1;
      if (col < pos + span) return c;
      pos += span;
    }
    return null;
  }

  function dayFilter() {
    var flt = document.getElementById('flt');
    var table = document.querySelector('#view table.tbl');
    if (!flt || !table) return;
    var body = table.querySelector('tbody');
    var rows = body ? Array.prototype.slice.call(body.children) : [];
    var headRows = table.querySelectorAll('thead tr');
    var head = headRows[headRows.length - 1];
    if (!head) return;
    var names = Array.prototype.map.call(head.children, function (th) { return th.textContent.trim(); });
    var iTrips = names.indexOf('횟수'), iAmt = names.indexOf('정산액');
    if (iTrips < 0 || iAmt < 0) return;

    // 날짜 목록 (표에 있는 순서대로, 건수 포함)
    var days = [], count = {};
    rows.forEach(function (tr) {
      var d = tr.children[0] ? tr.children[0].textContent.trim() : '';
      if (!d) return;
      if (!count[d]) { count[d] = 0; days.push(d); }
      count[d]++;
    });
    if (selDay && !count[selDay]) selDay = '';

    // 날짜 선택 칸 만들기 (기사님 선택 옆)
    var box = document.getElementById('rkDayBox');
    var sig = days.map(function (d) { return d + count[d]; }).join('|');
    if (!box || box.getAttribute('data-sig') !== sig) {
      if (box) box.remove();
      box = document.createElement('label');
      box.id = 'rkDayBox';
      box.setAttribute('data-sig', sig);
      box.style.cssText = 'flex:0 0 auto;width:auto';
      var opts = '<option value="">전체 날짜</option>' + days.map(function (d) {
        return '<option value="' + esc(d) + '">' + esc(d) + ' · ' + count[d] + '건</option>';
      }).join('');
      // '기사님' 칸과 같은 모양: 위에 제목, 아래에 [‹ 선택 ›]
      box.innerHTML = '날짜' +
        '<div style="display:flex;align-items:center;gap:6px">' +
        '<button type="button" class="btn" id="rkDayPrev" title="이전 날짜">‹</button>' +
        '<select id="rkDay" style="width:auto;min-width:190px">' + opts + '</select>' +
        '<button type="button" class="btn" id="rkDayNext" title="다음 날짜">›</button></div>';
      // '날짜' 글자를 눌러도 ‹ 버튼이 눌리지 않게
      box.addEventListener('click', function (e) { if (e.target === box) e.preventDefault(); });
      var label = flt.closest('label') || flt;
      label.parentNode.insertBefore(box, label.nextSibling);
      var sel = box.querySelector('#rkDay');
      sel.value = selDay;
      sel.addEventListener('change', function () { selDay = sel.value; dayFilter(); });
      // 표는 최근 날짜가 위 → '이전 날짜'는 목록에서 한 칸 아래
      var move = function (step) {
        var i = days.indexOf(selDay);
        if (i < 0) i = step > 0 ? -1 : days.length;
        i += step;
        if (i < 0 || i >= days.length) return;
        selDay = days[i]; sel.value = selDay; dayFilter();
      };
      box.querySelector('#rkDayPrev').addEventListener('click', function () { move(1); });
      box.querySelector('#rkDayNext').addEventListener('click', function () { move(-1); });
    }
    var selEl = box.querySelector('#rkDay');
    if (selEl.value !== selDay) selEl.value = selDay;

    // 줄 거르기 + 합계 다시 계산
    var n = 0, trips = 0, amt = 0;
    rows.forEach(function (tr) {
      var d = tr.children[0] ? tr.children[0].textContent.trim() : '';
      var show = !selDay || d === selDay;
      var want = show ? '' : 'none';
      if (tr.style.display !== want) tr.style.display = want;
      if (show && d) {
        n++;
        trips += num(tr.children[iTrips] && tr.children[iTrips].textContent);
        amt += num(tr.children[iAmt] && tr.children[iAmt].textContent);
      }
    });

    function setText(el, txt) {
      if (!el) return;
      if (!el.hasAttribute('data-rk-orig')) el.setAttribute('data-rk-orig', el.textContent);
      var v = selDay ? txt : el.getAttribute('data-rk-orig');
      if (el.textContent !== v) el.textContent = v;
    }
    var sumrow = table.querySelector('thead tr.sumrow');
    if (sumrow) {
      setText(cellAtCol(sumrow, 0), selDay + ' 합계 (' + n + '건)');
      setText(cellAtCol(sumrow, iTrips), won(trips) + '회');
      setText(cellAtCol(sumrow, iAmt), won(amt) + '원');
    }
    var foot = table.querySelector('tfoot tr');
    if (foot) {
      setText(cellAtCol(foot, 1), n + '건');
      setText(cellAtCol(foot, iTrips), won(trips));
      setText(cellAtCol(foot, iAmt), won(amt));
    }
    var row = flt.closest('.row');
    var info = row && Array.prototype.filter.call(row.children, function (el) { return el.classList.contains('muted'); })[0];
    if (info) {
      if (!info.hasAttribute('data-rk-orig')) info.setAttribute('data-rk-orig', info.innerHTML);
      var html = selDay ? n + '건 · 횟수 합 <b>' + won(trips) + '회</b> · 정산액 합 <b>' + won(amt) + '원</b>'
                        : info.getAttribute('data-rk-orig');
      if (info.innerHTML !== html) info.innerHTML = html;
    }
  }

  /* ---------- 실행 ---------- */
  function build(force) {
    if (document.querySelector('.dash-grid')) {
      addRank();
      hideManagers();
      updateMissing(force);
    }
    if (document.getElementById('flt')) dayFilter();
  }

  var queued = false, forceNext = false;
  function schedule(force) {
    if (force) forceNext = true;
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      var f = forceNext; forceNext = false;
      build(f);
    });
  }

  function start() {
    addStyle();
    build(false);
    new MutationObserver(function () { schedule(false); })
      .observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
