(function () {
  'use strict';

  var S = GB.STATUS, OS = GB.OS;
  var main = document.getElementById('main');

  var DEFAULTS = {
    list: { kwType: 'name', kw: '', statuses: [], dateType: 'created', from: '', to: '', orders: 'all', refund: 'all' }
  };
  var state = {
    search: clone(DEFAULTS),
    sort: 'recent',
    page: 1,
    pageSize: 10,
    flash: null,
    formErrors: null,
    formData: null
  };

  /* ---------- 도우미 ---------- */

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function fmt(ms) {
    if (!ms) return '-';
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function toInput(ms) { var d = new Date(ms); return ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function fromInput(s) { return s ? new Date(s).getTime() : null; }
  function inRange(ms, from, to) {
    if (from && (!ms || ms < new Date(from + 'T00:00:00').getTime())) return false;
    if (to && (!ms || ms > new Date(to + 'T23:59:59').getTime())) return false;
    return true;
  }
  function remain(end) {
    var ms = end - Date.now();
    if (ms <= 0) return '마감';
    var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    if (d > 0) return d + '일 ' + h + '시간 ' + m + '분 남음';
    if (h > 0) return h + '시간 ' + m + '분 ' + sec + '초 남음';
    return m + '분 ' + sec + '초 남음';
  }
  function countdown(g) {
    if (g.status !== S.ING) return '<span class="muted">마감</span>';
    var soon = g.end_at - Date.now() < 3600 * 1000;
    return '<span class="countdown' + (soon ? ' soon' : '') + '" data-end="' + g.end_at + '">' + remain(g.end_at) + '</span>';
  }
  function stBadge(st) {
    var cls = st === S.ING ? 'ing' : st === S.OK ? 'ok' : 'fail';
    return '<span class="st ' + cls + '">' + esc(st) + '</span>';
  }
  function orderBadge(st) {
    var cls = st === OS.WAIT ? 'wait' : st === OS.PAID ? 'ing' : st === OS.CONF ? 'ok' : 'fail';
    return '<span class="st ' + cls + '">' + esc(st) + '</span>';
  }
  function payPill(m) {
    return '<span class="pill' + (GB.MANUAL.indexOf(m) >= 0 ? ' bank' : '') + '">' + esc(m) + '</span>';
  }
  function rateOf(g) { return g.target_qty ? Math.round(g.participated_qty / g.target_qty * 100) : 0; }
  function bar(g) {
    var cls = g.status === S.OK ? ' ok' : g.status === S.FAIL ? ' fail' : '';
    return '<div class="bar' + cls + '"><span style="width:' + Math.min(100, rateOf(g)) + '%"></span></div>';
  }
  // 상품 썸네일 (샘플 일러스트)
  var THUMB = {
    101: '<rect width="52" height="52" fill="#FFF4E0"/><circle cx="20" cy="31" r="12" fill="#F59E0B"/><circle cx="33" cy="29" r="11" fill="#FBBF24"/><path d="M33 18c2-4 6-5 9-4-2 3-5 5-9 4z" fill="#22A35A"/><circle cx="17" cy="27" r="2" fill="#FDE68A"/>',
    102: '<rect width="52" height="52" fill="#E6F4FB"/><ellipse cx="26" cy="28" rx="17" ry="13" fill="#7C8B94"/><ellipse cx="26" cy="28" rx="11" ry="8" fill="#C9B79C"/><path d="M14 22c6-5 18-5 24 0" stroke="#5E6B73" stroke-width="2" fill="none"/><circle cx="17" cy="35" r="1.5" fill="#5E6B73"/><circle cx="22" cy="38" r="1.5" fill="#5E6B73"/>',
    103: '<rect width="52" height="52" fill="#F5ECFA"/><path d="M10 32c4-12 20-16 30-9 4 3 4 9-1 12-9 6-25 6-29-3z" fill="#9D4EDD"/><path d="M40 24c3-3 5-6 4-9" stroke="#22A35A" stroke-width="2" fill="none"/><path d="M20 26c3-1 6-1 9 0M18 32c4 1 9 1 13-1" stroke="#7B2CBF" stroke-width="1.5" fill="none"/>',
    104: '<rect width="52" height="52" fill="#FDECEC"/><ellipse cx="26" cy="29" rx="12" ry="9" fill="#E5533D"/><path d="M14 29l-8-6M14 32l-8 2M14 35l-6 6M38 29l8-6M38 32l8 2M38 35l6 6" stroke="#E5533D" stroke-width="2.5" stroke-linecap="round"/><path d="M20 21l-4-8M32 21l4-8" stroke="#E5533D" stroke-width="2.5" stroke-linecap="round"/><circle cx="22" cy="25" r="1.5" fill="#111827"/><circle cx="30" cy="25" r="1.5" fill="#111827"/>',
    105: '<rect width="52" height="52" fill="#E8F7EC"/><circle cx="26" cy="28" r="16" fill="#1E8E3E"/><path d="M18 15c-3 8-3 18 0 27M26 12v32M34 15c3 8 3 18 0 27" stroke="#0F5F28" stroke-width="2.5" fill="none"/><path d="M26 12c1-3 3-4 5-4" stroke="#6B4F2A" stroke-width="2" fill="none"/>'
  };
  var THUMB_DEFAULT = '<rect width="52" height="52" fill="#F1F2F4"/><rect x="13" y="16" width="26" height="20" rx="2" fill="none" stroke="#9CA3AF" stroke-width="2"/><circle cx="21" cy="23" r="3" fill="#9CA3AF"/><path d="M15 34l8-7 5 4 4-3 6 6" stroke="#9CA3AF" stroke-width="2" fill="none"/>';
  function thumb(p) {
    return '<svg class="thumb" viewBox="0 0 52 52" role="img" aria-label="' + esc(p.product_name) + ' 상품 이미지">' + (THUMB[p.product_id] || THUMB_DEFAULT) + '</svg>';
  }
  function gbCode(g) { return 'GB' + g.group_buy_id; }
  function refundOf(db, orderId) { return db.refunds.filter(function (r) { return r.order_id === orderId; })[0]; }
  function pendingRefunds(db, orders) {
    return orders.filter(function (o) { var r = refundOf(db, o.order_id); return r && r.status === '처리 대기'; }).length;
  }

  function flashHtml() {
    if (!state.flash) return '';
    return '<div class="flash' + (state.flash.error ? ' error' : '') + '">' + esc(state.flash.text) + '</div>';
  }
  function setFlash(text, error) { state.flash = { text: text, error: !!error }; }

  function route() {
    var parts = (location.hash.replace(/^#\/?/, '') || 'list').split('/');
    return { name: parts[0] || 'list', id: parts[1] ? Number(parts[1]) : null };
  }

  /* ---------- 검색 박스 부품 ---------- */

  function sItem(label, ctrl) { return '<div class="s-item"><span class="s-label">' + label + '</span><div class="s-ctrl">' + ctrl + '</div></div>'; }
  function sRow() { return '<div class="s-row">' + Array.prototype.slice.call(arguments).join('') + '</div>'; }
  function opt(value, label, cur) { return '<option value="' + esc(value) + '"' + (String(cur) === String(value) ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  function checks(name, values, cur) {
    var all = !cur.length;
    return '<label class="check"><input type="checkbox" data-group="' + name + '" data-all' + (all ? ' checked' : '') + '>전체</label>' +
      values.map(function (v) {
        return '<label class="check"><input type="checkbox" name="' + name + '" value="' + esc(v) + '" data-group="' + name + '"' + (cur.indexOf(v) >= 0 ? ' checked' : '') + '>' + esc(v) + '</label>';
      }).join('');
  }
  function radios(name, pairs, cur) {
    return pairs.map(function (p) {
      return '<label class="check"><input type="radio" name="' + name + '" value="' + esc(p[0]) + '"' + (cur === p[0] ? ' checked' : '') + '>' + esc(p[1]) + '</label>';
    }).join('');
  }
  function dateRange(f) {
    return '<input class="input w-120" type="date" name="from" value="' + esc(f.from) + '"> ~ <input class="input w-120" type="date" name="to" value="' + esc(f.to) + '">' +
      '<span class="quick">' + [['0', '오늘'], ['7', '일주일'], ['15', '15일'], ['30', '한달'], ['60', '두달'], ['all', '전체']].map(function (q) {
        return '<button type="button" data-action="quick" data-days="' + q[0] + '">' + q[1] + '</button>';
      }).join('') + '</span>';
  }
  function searchForm(page, title, rows) {
    return '<div class="sec-title">' + title + '</div>' +
      '<form class="search-box" id="search-form" data-page="' + page + '">' + rows + '</form>' +
      '<div class="center-btns"><button type="button" class="btn btn-reset btn-lg" data-action="search-reset" data-page="' + page + '">초기화</button>' +
      '<button type="submit" form="search-form" class="btn btn-dark btn-lg">검색</button></div>';
  }

  /* ---------- 공통 ---------- */

  function updateNav(r) {
    var nav = r.name === 'detail' || r.name === 'edit' || r.name === 'new' ? 'list' : r.name;
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (a) {
      a.classList.toggle('on', a.getAttribute('data-nav') === nav);
    });
    var waiting = GB.get().refunds.filter(function (x) { return x.status === '처리 대기'; }).length;
    document.getElementById('refund-count').textContent = waiting ? waiting : '';
  }

  /* ---------- 목표 달성형 공동구매 목록 ---------- */

  function listPage() {
    var db = GB.get();
    var f = state.search.list;
    var rows = db.groupBuys.filter(function (g) {
      var p = GB.product(g.product_id);
      var orders = db.orders.filter(function (o) { return o.group_buy_id === g.group_buy_id; });
      if (f.kw) {
        var target = f.kwType === 'code' ? 'P' + p.product_id : p.product_name;
        if (target.toLowerCase().indexOf(f.kw.toLowerCase()) < 0) return false;
      }
      if (f.statuses.length && f.statuses.indexOf(g.status) < 0) return false;
      if (!inRange(f.dateType === 'end' ? g.end_at : g.created_at, f.from, f.to)) return false;
      if (g.deleted_at) return false; // 확정 후 삭제한 건은 판매자 목록에서 숨깁니다.
      if (f.orders === 'yes' && !orders.length) return false;
      if (f.orders === 'no' && orders.length) return false;
      if (f.refund === 'yes' && !pendingRefunds(db, orders)) return false;
      return true;
    });
    rows.sort(function (a, b) {
      if (state.sort === 'deadline') return a.end_at - b.end_at;
      if (state.sort === 'rate') return rateOf(b) - rateOf(a);
      return b.created_at - a.created_at;
    });

    var search = searchForm('list', '목표 달성형 공동구매 검색',
      sRow(
        sItem('검색어', '<select class="select w-120" name="kwType">' + opt('name', '상품명', f.kwType) + opt('code', '상품코드', f.kwType) + '</select>' +
          '<input class="input w-340" name="kw" value="' + esc(f.kw) + '" placeholder="검색내용을 입력해주세요.">'),
        sItem('참여 주문', radios('orders', [['all', '전체'], ['yes', '있음'], ['no', '없음']], f.orders))
      ) +
      sRow(
        sItem('<select class="select" name="dateType" style="border:0;background:transparent">' + opt('created', '등록일', f.dateType) + opt('end', '마감일', f.dateType) + '</select>', dateRange(f)),
        sItem('환불·취소 대기', radios('refund', [['all', '전체'], ['yes', '있음']], f.refund))
      ) +
      sRow(
        sItem('진행 상태', checks('statuses', [S.ING, S.OK, S.FAIL], f.statuses))
      )
    );

    var total = rows.length;
    var pages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > pages) state.page = pages;
    var pageRows = rows.slice((state.page - 1) * state.pageSize, state.page * state.pageSize);

    var body = pageRows.map(function (g) {
      var p = GB.product(g.product_id);
      var orders = db.orders.filter(function (o) { return o.group_buy_id === g.group_buy_id; });
      var waitCnt = orders.filter(function (o) { return o.order_status === OS.WAIT; }).length;
      var refundCnt = pendingRefunds(db, orders);
      var canEdit = g.status === S.ING && !orders.length;
      return '<tr>' +
        '<td><label class="check" style="margin:0"><input type="checkbox" name="sel" value="' + g.group_buy_id + '"> ' + g.group_buy_id + '</label></td>' +
        '<td class="left"><div class="prow">' + thumb(p) + '<div class="pinfo"><span class="tag">[목표 달성형]</span>' +
          '<a class="strong" href="#/detail/' + g.group_buy_id + '">' + esc(p.product_name) + '</a>' +
          '<span class="muted">P' + p.product_id + '</span></div></div></td>' +
        '<td><div class="qty">' + g.participated_qty + ' / ' + g.target_qty + '개</div>' + bar(g) + '<div class="muted">' + rateOf(g) + '%</div></td>' +
        '<td>' + stBadge(g.status) + '</td>' +
        '<td>' + orders.length + '건<br><span class="muted">' + waitCnt + '건</span><br>' +
          (refundCnt ? '<a class="refund-alert" href="#/detail/' + g.group_buy_id + '">' + refundCnt + '건</a>' : '<span class="muted">0건</span>') + '</td>' +
        '<td>' + fmt(g.start_at) + '<br>' + fmt(g.end_at) + '<br>' + countdown(g) + '</td>' +
        '<td>' + fmt(g.created_at) + '<br><span class="muted">' + fmt(g.decided_at) + '</span></td>' +
        '<td><div class="stack">' +
          '<a class="btn btn-sm" href="#/detail/' + g.group_buy_id + '">상세</a>' +
          (canEdit ? '<a class="btn btn-sm" href="#/edit/' + g.group_buy_id + '">수정</a>' : '<button type="button" class="btn btn-sm" disabled title="참여 주문이 있거나 확정되어 수정할 수 없습니다.">수정</button>') +
          '<button type="button" class="btn btn-sm btn-red" data-action="delete" data-id="' + g.group_buy_id + '">삭제</button>' +
        '</div></td></tr>';
    }).join('');

    return search +
      '<div class="sec-title">목표 달성형 공동구매 리스트 <small>전체 ' + total + '개 (페이지 ' + state.page + '/' + pages + ')</small>' +
        '<button type="button" class="btn btn-policy sec-btn" data-action="policy-open">운영 정책 보기 ›</button></div>' +
      flashHtml() +
      '<ul class="notes">' +
        '<li>목표 수량에 도달하면 즉시 주문이 확정되고, 마감 시각까지 미달이면 참여 주문을 모두 자동 취소·환불합니다.</li>' +
        '<li>참여 주문이 1건이라도 있으면 목표 수량과 진행 기간을 변경할 수 없습니다. 확정된 목표 달성형 공동구매는 삭제하면 목록에서만 숨깁니다.</li>' +
        '<li>환불·취소 대기는 판매자가 환불하면서 취소해야 하는 무통장입금·가상계좌 주문 수입니다. 주문 내역에서 직접 취소·환불 처리를 진행해 주세요.</li>' +
      '</ul>' +
      '<div class="bulk"><div class="bulk-left"><span class="bulk-label">선택한 항목</span>' +
        '<button type="button" class="btn" data-action="bulk-delete">선택 삭제</button></div>' +
        '<div class="bulk-right"><a class="btn btn-green" href="#/new">목표 달성형 공동구매 등록 +</a>' +
          '<select class="select w-120" data-action="sort">' + opt('recent', '최근 등록순', state.sort) + opt('deadline', '마감 임박순', state.sort) + opt('rate', '달성률 높은순', state.sort) + '</select>' +
          '<select class="select w-120" data-action="page-size">' + [10, 20, 50, 100].map(function (n) { return opt(n, n + '개씩 보기', state.pageSize); }).join('') + '</select></div></div>' +
      '<table class="list"><colgroup><col style="width:76px"><col style="width:300px"><col style="width:150px"><col style="width:90px"><col style="width:80px"><col style="width:150px"><col style="width:120px"><col style="width:76px"></colgroup>' +
        '<thead><tr><th><label class="check" style="margin:0"><input type="checkbox" data-action="check-all"> 번호</label></th><th>상품정보<br>상품코드</th><th>참여 수량 / 목표 수량<br>달성률</th><th>진행 상태</th><th>참여 주문<br>입금 대기<br>환불·취소 대기</th><th>시작일<br>마감일<br>남은 시간</th><th>등록일<br>확정일</th><th>관리</th></tr></thead>' +
        '<tbody>' + (body || '<tr><td colspan="8" class="empty">검색 결과가 없습니다.</td></tr>') + '</tbody></table>' +
      pager(state.page, pages);
  }

  function pager(page, pages) {
    function b(p, label, cls, disabled) {
      return '<button type="button" class="' + (cls || '') + '" data-action="page" data-id="' + p + '"' + (disabled ? ' disabled' : '') + '>' + label + '</button>';
    }
    var start = Math.floor((page - 1) / 10) * 10 + 1, end = Math.min(pages, start + 9), nums = '';
    for (var i = start; i <= end; i++) nums += b(i, i, i === page ? 'on' : '');
    return '<div class="pager">' + b(1, '«', 'nav', page === 1) + b(Math.max(1, page - 1), '‹', 'nav', page === 1) + nums +
      b(Math.min(pages, page + 1), '›', 'nav', page === pages) + b(pages, '»', 'nav', page === pages) + '</div>';
  }

  /* ---------- 등록 / 수정 ---------- */

  function formPage(id) {
    var db = GB.get();
    var g = id ? GB.groupBuy(id) : null;
    if (id && !g) return notFound();
    var locked = g ? (GB.hasOrders(id) || g.status !== S.ING) : false;
    var start = new Date(); start.setSeconds(0, 0);
    var d = state.formData || (g
      ? { product_id: g.product_id, target_qty: g.target_qty, start_at: g.start_at, end_at: g.end_at }
      : { product_id: '', target_qty: '', start_at: start.getTime(), end_at: start.getTime() + 3 * 86400000 });
    var dis = locked ? ' disabled' : '';
    var picked = d.product_id ? GB.product(Number(d.product_id)) : null;
    // 상품은 기존 FLEXG 상품찾기 팝업으로 불러옵니다. 프로토타입에서는 샘플 상품을 차례로 불러옵니다.
    var productCtrl = '<input type="hidden" name="product_id" value="' + (picked ? picked.product_id : '') + '">' +
      (picked
        ? '<div class="picked">' + thumb(picked) + '<div class="pinfo"><span class="strong">' + esc(picked.product_name) + '</span>' +
            '<span class="muted">상품코드 P' + picked.product_id + ' · 판매가 ' + GB.won(picked.price) + '</span></div>' +
            (locked ? '' : '<button type="button" class="btn btn-sm btn-red" data-action="remove-product">삭제</button>') + '</div>'
        : '<button type="button" class="btn" data-action="load-product">상품 불러오기 <span class="arrow">›</span></button>' +
          '<div class="help">기존 상품찾기 팝업에서 상품을 선택합니다.</div>');

    return '<div class="policy-callout"><b>등록하기 전에 운영 정책을 꼭 확인해 주세요.</b> 주문이 1건이라도 들어오면 목표 수량과 진행 기간을 바꿀 수 없고, 미달이면 주문이 모두 취소·환불됩니다.' +
        '<button type="button" class="btn btn-policy" data-action="form-tab" data-tab="policy">운영 정책 보기 ›</button></div>' +
      '<ul class="notes"><li>목표 수량과 진행 기간을 정합니다. 참여 주문이 1건이라도 생기면 바꿀 수 없습니다.</li>' +
        '<li>상품 상세에 참여 수량, 목표 수량, 마감 일시, 미달 시 취소·전액 환불 안내가 고정으로 표시되며 숨길 수 없습니다.</li></ul>' +
      (state.formErrors ? '<div class="flash error">' + esc(state.formErrors) + '</div>' : '') +
      (locked ? '<div class="notice">' + (g.status !== S.ING ? '확정된 목표 달성형 공동구매는 바뀌지 않습니다.' : '참여 주문이 1건 이상 있어 목표 수량과 진행 기간을 변경할 수 없습니다.') + '</div>' : '') +
      '<form class="form-box" id="gb-form" data-id="' + (g ? g.group_buy_id : '') + '" novalidate>' +
        '<div class="f-row"><span class="s-label">상품<span class="req">*</span></span><div class="f-ctrl">' + productCtrl + '</div></div>' +
        '<div class="f-row"><span class="s-label">목표 수량<span class="req">*</span></span><div class="f-ctrl">' +
          '<input class="input w-160" type="number" name="target_qty" min="1" step="1" value="' + esc(d.target_qty) + '" placeholder="예: 50"' + dis + '> 개' +
          '<div class="help">1 이상의 정수. 참여 수량이 이 수량에 도달하는 즉시 달성으로 확정되고 주문이 확정됩니다.</div></div></div>' +
        '<div class="f-row"><span class="s-label">진행 기간<span class="req">*</span></span><div class="f-ctrl">' +
          '<input class="input w-200" type="datetime-local" name="start_at" value="' + (d.start_at ? toInput(d.start_at) : '') + '"' + dis + '> ~ ' +
          '<input class="input w-200" type="datetime-local" name="end_at" value="' + (d.end_at ? toInput(d.end_at) : '') + '"' + dis + '>' +
          '<div class="help">마감 일시까지 목표 수량에 도달하지 못하면 참여 주문을 모두 자동 취소하고 전액 환불합니다.</div></div></div>' +
        '<div class="f-row"><span class="s-label">상품 상세 안내</span><div class="f-ctrl" style="padding-top:9px">고정 표시 (숨길 수 없음)</div></div>' +
      '</form>' +
      '<div class="center-btns" style="margin-top:28px"><a class="btn btn-reset btn-lg" href="' + (g ? '#/detail/' + g.group_buy_id : '#/list') + '">취소</a>' +
        (locked ? '' : '<button type="submit" form="gb-form" class="btn btn-dark btn-lg">' + (g ? '저장' : '등록') + '</button>') + '</div>';
  }


  /* ---------- 판매자용 운영 정책 팝업 (초안: shop 화면이 완성되면 업데이트) ---------- */

  var POLICY = [
    ['목표 달성형 공동구매란', [
      '정한 기간 안에 목표 수량이 모이면 판매가 확정되는 방식입니다.',
      '목표를 채우지 못하면 주문은 모두 취소되고 고객에게 전액 환불됩니다.'
    ]],
    ['등록할 때', [
      '판매 중인 상품을 불러와 목표 수량과 진행 기간(시작·마감 일시)을 정합니다.',
      '주문이 1건이라도 들어오면 목표 수량과 진행 기간을 바꿀 수 없으니 등록 전에 꼭 확인해 주세요.'
    ]],
    ['목표를 달성하면', [
      '결제 완료된 수량이 목표 수량에 닿는 순간 달성으로 확정되고, 참여한 주문이 모두 확정됩니다.',
      '달성 후에도 마감 시각까지 주문을 받으며, 이후 주문은 결제하는 즉시 확정됩니다.',
      '확정된 주문은 평소처럼 주문 내역에서 발송 처리하시면 됩니다.'
    ]],
    ['목표를 채우지 못하면', [
      '마감 시각에 미달로 확정되고, 참여한 주문은 모두 취소·전액 환불 대상이 됩니다.',
      '카드·간편결제 주문은 자동으로 취소되고 결제 수단으로 환불됩니다.',
      '판매자가 취소·환불 여부를 바꿀 수 없습니다.'
    ]],
    ['판매자가 직접 처리할 주문', [
      '입금을 마친 무통장입금·가상계좌 주문은 자동으로 취소되지 않습니다. 목록에 "환불·취소 대기"로 표시되니, 주문 내역에서 고객 계좌로 환불한 뒤 취소해 주세요.',
      '마감 때까지 입금하지 않은 주문은 달성 여부와 관계없이 자동으로 취소됩니다. 처리할 필요가 없습니다.'
    ]],
    ['삭제', [
      '진행 중이고 주문이 없을 때만 삭제할 수 있습니다.',
      '달성·미달로 확정된 건은 삭제하면 목록에서만 숨겨지고 주문 기록은 남습니다.'
    ]],
    ['고객에게 보이는 내용', [
      '상품 상세에 참여 수량, 목표 수량, 마감 일시, 미달 시 취소·전액 환불 안내가 고정으로 표시되며 숨길 수 없습니다.'
    ]]
  ];

  function talkSample() {
    return '<div class="pol-talk"><div class="pol-talk-head">알림톡 도착</div><div class="pol-talk-body">' +
      '<b>[' + esc(GB.SHOP_NAME) + '] 목표 달성형 공동구매 주문 확정 안내</b>\n\n' +
      '홍길동님, 참여하신 목표 달성형 공동구매가 목표 수량을 달성해 주문이 확정되었습니다.\n\n' +
      '■ 상품: 제주 노지 감귤 5kg\n■ 주문 수량: 2개\n■ 결제 금액: 39,800원\n■ 주문번호: 20261208-0001\n\n' +
      '상품은 준비되는 대로 발송됩니다.</div><div class="pol-talk-btn">주문 상세 보기</div></div>';
  }

  function policyBody() {
    return POLICY.map(function (s) {
      return '<div class="pol-sec"><div class="pol-title">' + esc(s[0]) + '</div><ul>' +
        s[1].map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
    }).join('') +
      '<div class="pol-sec"><div class="pol-title">고객에게 보내는 알림톡</div><ul>' +
        '<li>목표를 달성하면 참여 고객 전원에게, 달성 후 결제한 고객에게는 결제 즉시 아래 알림톡이 자동으로 발송됩니다.</li>' +
        '<li>미달일 때는 별도 알림톡을 보내지 않습니다. 주문이 취소될 때 기존 주문 취소 알림이 나갑니다.</li></ul>' +
        talkSample() + '</div>';
  }

  // 등록·수정 팝업: [등록] / [운영 정책] 탭. 탭 전환은 다시 그리지 않아 입력값이 유지됩니다.
  function formModal(id) {
    var g = id ? GB.groupBuy(id) : null;
    if (id && !g) return notFound();
    var tab = state.formTab || 'form';
    var back = g ? '#/detail/' + g.group_buy_id : '#/list';
    var tabBtn = function (key, label) {
      return '<button type="button" class="tab' + (key === 'policy' ? ' tab-policy' : '') + (tab === key ? ' on' : '') + '" data-action="form-tab" data-tab="' + key + '">' + label + '</button>';
    };
    return '<div class="modal-dim form-dim"><div class="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="form-title">' +
      '<div class="modal-head"><span id="form-title">' + (g ? '목표 달성형 공동구매 수정 <small>' + gbCode(g) + '</small>' : '목표 달성형 공동구매 등록') + '</span>' +
        '<a class="modal-x" href="' + back + '" aria-label="닫기">×</a></div>' +
      '<div class="tabs">' + tabBtn('form', g ? '수정' : '등록') + tabBtn('policy', '운영 정책 <span class="must">필독</span>') + '</div>' +
      '<div class="modal-body">' +
        '<div class="tab-pane" data-pane="form"' + (tab === 'form' ? '' : ' hidden') + '>' + formPage(id) + '</div>' +
        '<div class="tab-pane" data-pane="policy"' + (tab === 'policy' ? '' : ' hidden') + '>' +
          '<div class="policy-lead">목표 달성형 공동구매 운영 정책 <em class="draft">초안</em><span>등록하기 전에 꼭 확인해 주세요.</span></div>' +
          policyBody() +
          '<div class="center-btns" style="margin:20px 0 8px"><button type="button" class="btn btn-dark btn-lg" data-action="form-tab" data-tab="form">확인했습니다, ' + (g ? '수정' : '등록') + '하기</button></div>' +
        '</div>' +
      '</div></div></div>';
  }

  function openPolicy() {
    closePolicy();
    var wrap = document.createElement('div');
    wrap.className = 'modal-dim';
    wrap.id = 'policy-modal';
    wrap.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="policy-title">' +
      '<div class="modal-head"><span id="policy-title">목표 달성형 공동구매 운영 정책 <em class="draft">초안</em></span>' +
        '<button type="button" class="modal-x" data-action="policy-close" aria-label="닫기">×</button></div>' +
      '<div class="modal-body">' + policyBody() + '</div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-dark btn-lg" data-action="policy-close">확인</button></div></div>';
    document.body.appendChild(wrap);
  }
  function closePolicy() { var m = document.getElementById('policy-modal'); if (m) m.remove(); }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (document.getElementById('policy-modal')) { closePolicy(); return; }
    var x = document.querySelector('.form-dim .modal-x'); if (x) location.hash = x.getAttribute('href');
  });

  /* ---------- 상세 ---------- */

  function detailPage(id) {
    var db = GB.get();
    var g = GB.groupBuy(id);
    if (!g) return notFound();
    var p = GB.product(g.product_id);
    var orders = GB.ordersOf(id).slice().sort(function (a, b) { return b.ordered_at - a.ordered_at; });
    var logs = db.statusLogs.filter(function (l) { return l.group_buy_id === id; });
    var refundCnt = pendingRefunds(db, orders);
    var ended = Date.now() >= g.end_at;
    var waitQty = orders.filter(function (o) { return o.order_status === OS.WAIT; }).reduce(function (s, o) { return s + o.quantity; }, 0);
    var canEdit = g.status === S.ING && !orders.length;
    var canOrder = g.status !== S.FAIL && !ended && Date.now() >= g.start_at && !g.deleted_at;

    var orderRows = orders.map(function (o) {
      var c = GB.customer(o.customer_id);
      var canDeposit = o.order_status === OS.WAIT && !ended && g.status !== S.FAIL;
      var r = refundOf(db, o.order_id);
      var refundPending = r && r.status === '처리 대기';
      var canCancel = o.order_status !== OS.CANCEL && g.status !== S.FAIL && !refundPending;
      var refundHtml = !r ? ''
        : refundPending ? '<span class="refund-alert">환불·취소 대기 (' + esc(r.cancel_type) + ')</span>'
        : '<span class="muted">' + (r.process_type === '자동 환불' ? '자동 환불 완료' : '판매자 환불 완료') + '</span>';
      return '<tr' + (refundPending ? ' class="row-alert"' : '') + '><td>' + o.order_id + '</td><td>' + payPill(o.payment_method) + '</td>' +
        '<td><span class="strong">' + esc(c.customer_name) + '</span><br><span class="muted">' + esc(c.phone) + '</span></td>' +
        '<td>' + o.quantity + '개<br>' + GB.won(o.amount) + '</td>' +
        '<td><div class="stack">' + orderBadge(o.order_status) + (o.cancel_type ? '<span class="muted">' + esc(o.cancel_type) + '</span>' : '') + refundHtml + '</div></td>' +
        '<td>' + fmt(o.ordered_at) + '<br><span class="muted">' + fmt(o.paid_at) + '</span></td>' +
        '<td>' + fmt(o.confirmed_at) + '<br><span class="muted">' + fmt(o.canceled_at) + '</span></td>' +
        '<td><div class="stack">' +
          (o.order_status === OS.WAIT ? '<button type="button" class="btn btn-sm" data-action="deposit" data-id="' + o.order_id + '"' + (canDeposit ? '' : ' disabled title="마감 시각 이후에는 결제할 수 없습니다."') + '>입금 확인</button>' : '') +
          (canCancel ? '<button type="button" class="btn btn-sm btn-red" data-action="cancel" data-id="' + o.order_id + '">고객 취소</button>' : '') +
          (refundPending ? '<button type="button" class="btn btn-sm btn-green" data-action="refund" data-id="' + r.refund_id + '" data-order="' + o.order_id + '">환불 후 취소</button>' : '') +
          (!canCancel && !refundPending && o.order_status !== OS.WAIT ? '-' : '') +
        '</div></td></tr>';
    }).join('');

    var logRows = logs.map(function (l) {
      return '<tr><td>' + l.log_id + '</td><td>' + stBadge(l.from_status) + ' → ' + stBadge(l.to_status) + '</td><td>' + esc(l.reason) + '</td><td>' + fmt(l.changed_at) + '</td></tr>';
    }).join('');

    var customers = db.customers.map(function (c) { return '<option value="' + c.customer_id + '">' + esc(c.customer_name) + '</option>'; }).join('');
    var pays = GB.PAY.map(function (m) { return '<option>' + m + '</option>'; }).join('');

    return '<div class="sec-head"><div class="sec-title"></div><div class="bulk-right">' +
        (canEdit ? '<a class="btn" href="#/edit/' + g.group_buy_id + '">수정</a>' : '') +
        (g.deleted_at ? '' : '<button type="button" class="btn btn-red" data-action="delete" data-id="' + g.group_buy_id + '">삭제</button>') +
      '</div></div>' + flashHtml() +

      '<form class="tool" id="order-form" data-id="' + g.group_buy_id + '">' +
        '<div class="tool-banner"><b>프로토타입에만 있는 기능입니다</b>실제 FLEXG 어드민에는 이 테스트 도구가 없습니다. shop 화면이 없어 고객 주문을 대신 만들어 보기 위한 임시 기능입니다.</div>' +
        '<span class="tool-title">테스트 도구</span><span class="help">샵 화면 대신 고객 주문을 만듭니다.</span>' +
        '<select class="select w-100" name="customer_id">' + customers + '</select>' +
        '<input class="input w-90" type="number" name="quantity" min="1" step="1" value="1"> 개' +
        '<select class="select w-120" name="payment_method">' + pays + '</select>' +
        '<button type="submit" class="btn btn-dark"' + (canOrder ? '' : ' disabled') + '>고객 주문 결제</button>' +
        (g.status === S.ING ? '<span class="tool-sep"></span><button type="button" class="btn btn-line" data-action="end-now" data-id="' + g.group_buy_id + '">마감 시각을 지금으로 당기기</button>' : '') +
        '<span class="help">무통장입금·가상계좌는 입금 대기로 접수됩니다.</span>' +
      '</form>' +

      '<div class="sec"><div class="sec-title">참여 현황</div><div class="stats">' +
        '<div class="stat"><div class="label">목표 수량</div><div class="value">' + g.target_qty + '개</div><div class="sub">등록 시 설정</div></div>' +
        '<div class="stat"><div class="label">참여 수량</div><div class="value">' + g.participated_qty + '개</div><div class="sub">결제 완료 기준' + (waitQty ? ' · 입금 대기 ' + waitQty + '개 제외' : '') + '</div></div>' +
        '<div class="stat"><div class="label">달성률</div><div class="value">' + rateOf(g) + '%</div>' + bar(g).replace('margin: 4px auto', '') + '</div>' +
        '<div class="stat"><div class="label">진행 상태</div><div class="value" style="font-size:16px;margin-top:8px">' + stBadge(g.status) + (g.deleted_at ? ' <span class="st gray">숨김</span>' : '') + '</div><div class="sub">' + (g.decided_at ? '확정 ' + fmt(g.decided_at) : '확정 전') + '</div></div>' +
        '<div class="stat"><div class="label">마감까지</div><div class="value" style="font-size:16px;margin-top:8px">' + countdown(g) + '</div><div class="sub">마감 ' + fmt(g.end_at) + '</div></div>' +
      '</div></div>' +

      '<div class="sec"><div class="sec-title">기본 정보</div><table class="info">' +
        '<tr><th>코드</th><td>' + gbCode(g) + '</td><th>상품</th><td>' + esc(p.product_name) + ' (' + GB.won(p.price) + ')</td></tr>' +
        '<tr><th>시작 일시</th><td>' + fmt(g.start_at) + '</td><th>마감 일시</th><td>' + fmt(g.end_at) + '</td></tr>' +
        '<tr><th>등록 일시</th><td>' + fmt(g.created_at) + '</td><th>확정 일시</th><td>' + fmt(g.decided_at) + '</td></tr>' +
      '</table></div>' +

      '<div class="sec"><div class="sec-title">참여 주문 리스트 <small>전체 ' + orders.length + '건</small></div>' +
        (refundCnt ? '<div class="notice">판매자가 환불하면서 취소해야 하는 무통장입금·가상계좌 주문이 ' + refundCnt + '건 있습니다. 고객 계좌로 환불한 뒤 해당 주문의 [환불 후 취소]를 누르면 그 주문이 취소됩니다. 다른 주문에는 영향이 없습니다.</div>' : '') +
        '<table class="list"><thead><tr><th>주문번호</th><th>결제수단</th><th>고객<br>휴대폰</th><th>주문 수량<br>결제 금액</th><th>주문 상태<br>취소 유형</th><th>주문일<br>결제일</th><th>확정일<br>취소일</th><th>관리</th></tr></thead>' +
        '<tbody>' + (orderRows || '<tr><td colspan="8" class="empty">참여 주문이 없습니다. 위의 테스트 도구로 주문을 만들어 보세요.</td></tr>') + '</tbody></table></div>' +

      '<div class="sec"><div class="sec-title">상태 이력</div>' +
        '<table class="list"><thead><tr><th>번호</th><th>상태 변경</th><th>사유</th><th>변경 일시</th></tr></thead>' +
        '<tbody>' + (logRows || '<tr><td colspan="4" class="empty">아직 확정되지 않았습니다. 상태는 달성 또는 미달 취소로 한 번만 바뀝니다.</td></tr>') + '</tbody></table></div>';

  }

  function notFound() {
    return '<div class="notice">목표 달성형 공동구매를 찾을 수 없습니다. 삭제되었을 수 있습니다. <a class="glink" href="#/list">목록으로</a></div>';
  }

  /* ---------- 렌더링 ---------- */

  function render() {
    var r = route();
    var html;
    // 등록·수정은 팝업: 뒤에는 목록(등록) 또는 상세(수정)를 그대로 보여 줍니다.
    if (r.name === 'new') html = listPage() + formModal(null);
    else if (r.name === 'edit') html = listBehind() + formModal(r.id);
    else if (r.name === 'detail') html = listBehind() + detailModal(r.id);
    else html = listPage();
    // 같은 화면을 다시 그릴 때는 팝업 안 스크롤 위치를 유지합니다.
    var body = main.querySelector('.modal-lg .modal-body');
    var keep = body && state.lastRoute === location.hash ? body.scrollTop : 0;
    main.innerHTML = html;
    state.lastRoute = location.hash;
    body = main.querySelector('.modal-lg .modal-body');
    if (body) body.scrollTop = keep;
    updateNav(r);
  }

  // 팝업 뒤에 보이는 목록 (알림 문구는 팝업 안에만 보여 줍니다)
  function listBehind() {
    var f = state.flash; state.flash = null;
    var html = listPage();
    state.flash = f;
    return html;
  }

  // 상세 팝업
  function detailModal(id) {
    var g = GB.groupBuy(id);
    if (!g) return '<div class="modal-dim form-dim"><div class="modal modal-lg"><div class="modal-head"><span>목표 달성형 공동구매 상세</span><a class="modal-x" href="#/list" aria-label="닫기">×</a></div><div class="modal-body">' + notFound() + '</div></div></div>';
    return '<div class="modal-dim form-dim"><div class="modal modal-lg modal-xl" role="dialog" aria-modal="true" aria-labelledby="detail-title">' +
      '<div class="modal-head"><span id="detail-title">목표 달성형 공동구매 상세 <small>' + gbCode(g) + '</small></span>' +
        '<a class="modal-x" href="#/list" aria-label="닫기">×</a></div>' +
      '<div class="modal-body">' + detailPage(id) + '</div>' +
      '<div class="modal-foot"><a class="btn btn-reset btn-lg" href="#/list">닫기</a></div></div></div>';
  }

  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  function run(fn) { try { fn(); } catch (e) { setFlash(e.message, true); render(); } }
  function selected() {
    return Array.prototype.map.call(main.querySelectorAll('input[name="sel"]:checked'), function (i) { return Number(i.value); });
  }

  function resultMessage(o, beforeStatus) {
    var g = GB.groupBuy(o.group_buy_id);
    if (o.order_status === OS.WAIT) return '주문 ' + o.order_id + '이 입금 대기로 접수되었습니다. 입금 확인 전까지 참여 수량에 포함되지 않습니다.';
    if (beforeStatus === S.ING && g.status === S.OK) return '목표 수량에 도달해 달성으로 확정되었습니다. 참여 주문을 모두 확정하고 주문 확정 알림톡을 보냈습니다.';
    if (g.status === S.OK) return '달성 후 결제된 주문이라 결제 즉시 확정하고 알림톡을 보냈습니다.';
    return '결제가 완료되었습니다. 참여 수량 ' + g.participated_qty + ' / ' + g.target_qty + '개.';
  }

  /* ---------- 이벤트 ---------- */

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    var action = el.getAttribute('data-action');
    var id = Number(el.getAttribute('data-id'));

    if (action === 'check-all' || action === 'sort' || action === 'page-size') return;
    if (action === 'page') { state.page = id; render(); return; }
    if (action === 'policy-open') { openPolicy(); return; }
    if (action === 'form-tab') {
      var t = el.getAttribute('data-tab');
      state.formTab = t;
      Array.prototype.forEach.call(document.querySelectorAll('[data-pane]'), function (p) { p.hidden = p.getAttribute('data-pane') !== t; });
      Array.prototype.forEach.call(document.querySelectorAll('.tabs .tab'), function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); });
      var body = document.querySelector('.modal-lg .modal-body'); if (body) body.scrollTop = 0;
      return;
    }
    if (action === 'policy-close') { closePolicy(); return; }

    if (action === 'load-product' || action === 'remove-product') {
      var f = document.getElementById('gb-form');
      var data = {
        product_id: '',
        target_qty: f.target_qty.value === '' ? '' : Number(f.target_qty.value),
        start_at: fromInput(f.start_at.value),
        end_at: fromInput(f.end_at.value)
      };
      if (action === 'load-product') {
        // 기존 상품찾기 팝업 대신: 샘플 상품을 차례로 불러옵니다.
        var list = GB.get().products;
        state.productCursor = ((state.productCursor || 0) % list.length);
        data.product_id = list[state.productCursor].product_id;
        state.productCursor += 1;
      }
      state.formData = data;
      render();
      return;
    }
    if (action === 'quick') {
      var form = el.closest('form');
      var days = el.getAttribute('data-days');
      if (days === 'all') { form.from.value = ''; form.to.value = ''; return; }
      var to = new Date(), from = new Date();
      from.setDate(from.getDate() - Number(days));
      form.from.value = ymd(from); form.to.value = ymd(to);
      return;
    }
    if (action === 'search-reset') {
      var page = el.getAttribute('data-page');
      state.search[page] = clone(DEFAULTS[page]); state.flash = null; render(); return;
    }
    if (action === 'reset') {
      if (!confirm('모든 데이터를 처음 샘플 상태로 되돌립니다. 계속할까요?')) return;
      GB.reset(); state.search = clone(DEFAULTS); setFlash('데이터를 초기화했습니다.'); go('#/list'); return;
    }

    run(function () {
      if (action === 'delete') {
        var g = GB.groupBuy(id);
        var msg = g.status === S.ING
          ? '이 목표 달성형 공동구매를 삭제합니다. 되돌릴 수 없습니다.'
          : '확정된 목표 달성형 공동구매는 데이터를 남기고 목록과 상품 상세에서만 숨깁니다.';
        if (!confirm(msg + '\n계속할까요?')) return;
        var result = GB.deleteGroupBuy(id);
        setFlash(result === 'deleted' ? '목표 달성형 공동구매를 삭제했습니다.' : '확정된 목표 달성형 공동구매라 데이터는 남기고 목록에서 숨겼습니다.');
        go('#/list');
      } else if (action === 'bulk-delete') {
        var ids = selected();
        if (!ids.length) throw new Error('삭제할 항목을 선택해 주세요.');
        if (!confirm('선택한 ' + ids.length + '건을 삭제합니다. 진행 중이고 참여 주문이 없으면 삭제, 확정된 건은 숨김 처리합니다.\n계속할까요?')) return;
        var done = { deleted: 0, hidden: 0 }, fails = [];
        ids.forEach(function (gid) {
          try { done[GB.deleteGroupBuy(gid)] += 1; } catch (err) { fails.push(gbCode({ group_buy_id: gid }) + ': ' + err.message); }
        });
        setFlash('삭제 ' + done.deleted + '건, 숨김 ' + done.hidden + '건' + (fails.length ? '\n처리하지 못한 건\n' + fails.join('\n') : ''), fails.length > 0);
        render();
      } else if (action === 'deposit') {
        var before = GB.groupBuy(GB.order(id).group_buy_id).status;
        setFlash(resultMessage(GB.confirmDeposit(id), before)); render();
      } else if (action === 'cancel') {
        if (!confirm('고객 요청으로 이 주문을 취소합니다.\n카드·간편결제는 바로 취소·환불되고, 입금을 마친 무통장입금·가상계좌는 판매자가 환불한 뒤 취소됩니다.\n계속할까요?')) return;
        var oc = GB.customerCancel(id);
        var gc = GB.groupBuy(oc.group_buy_id);
        setFlash(oc.order_status === OS.CANCEL
          ? '주문 ' + oc.order_id + '을 취소했습니다. 참여 수량 ' + gc.participated_qty + '개로 차감했습니다.' + (gc.status === S.OK ? ' 달성 상태는 그대로 유지됩니다.' : '')
          : '주문 ' + oc.order_id + '이 환불·취소 대기가 되었습니다. 고객 계좌로 환불한 뒤 [환불 후 취소]를 누르면 취소되고 참여 수량에서 차감됩니다.');
        render();
      } else if (action === 'refund') {
        var orderNo = el.getAttribute('data-order');
        if (!confirm('주문 ' + orderNo + '의 금액을 고객 계좌로 환불했나요?\n이 주문만 환불 완료와 함께 취소되고, 다른 주문에는 영향이 없습니다.')) return;
        GB.completeRefund(id); setFlash('주문 ' + orderNo + '을 환불 완료하고 취소했습니다.'); render();
      } else if (action === 'end-now') {
        if (!confirm('테스트를 위해 마감 시각을 지금으로 당깁니다.\n계속할까요?')) return;
        var ge = GB.endNow(id);
        setFlash(ge.status === S.FAIL
          ? '마감되었습니다. 목표 수량에 도달하지 못해 미달 취소로 확정되고, 참여 주문을 자동 취소·환불했습니다. 미달 알림톡은 보내지 않습니다.'
          : '마감되었습니다.'); render();
      }
    });
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.matches('[data-action="check-all"]')) {
      Array.prototype.forEach.call(main.querySelectorAll('input[name="sel"]:not([disabled])'), function (i) { i.checked = t.checked; });
      return;
    }
    if (t.matches('[data-action="sort"]')) { state.sort = t.value; state.page = 1; render(); return; }
    if (t.matches('[data-action="page-size"]')) { state.pageSize = Number(t.value); state.page = 1; render(); return; }
    var group = t.getAttribute('data-group');
    if (group) {
      var form = t.closest('form');
      var allBox = form.querySelector('[data-group="' + group + '"][data-all]');
      var items = form.querySelectorAll('input[name="' + group + '"]');
      if (t === allBox) {
        Array.prototype.forEach.call(items, function (i) { i.checked = false; });
        allBox.checked = true;
      } else {
        var any = Array.prototype.some.call(items, function (i) { return i.checked; });
        allBox.checked = !any;
      }
    }
  });

  document.addEventListener('submit', function (e) {
    var form = e.target;
    e.preventDefault();

    if (form.id === 'search-form') {
      var page = form.getAttribute('data-page');
      var next = clone(DEFAULTS[page]);
      Object.keys(next).forEach(function (k) {
        if (Array.isArray(next[k])) {
          next[k] = Array.prototype.map.call(form.querySelectorAll('input[name="' + k + '"]:checked'), function (i) { return i.value; });
        } else if (form.elements[k]) {
          var el = form.elements[k];
          next[k] = el.value !== undefined ? el.value.trim() : next[k];
        }
      });
      state.search[page] = next; state.page = 1; state.flash = null; render();
      return;
    }

    if (form.id === 'gb-form') {
      var data = {
        product_id: form.product_id.value,
        target_qty: form.target_qty.value === '' ? '' : Number(form.target_qty.value),
        start_at: fromInput(form.start_at.value),
        end_at: fromInput(form.end_at.value)
      };
      var id = Number(form.getAttribute('data-id')) || null;
      try {
        var g = id ? GB.updateGroupBuy(id, data) : GB.createGroupBuy(data);
        state.formErrors = null; state.formData = null;
        setFlash(id ? '저장했습니다.' : '목표 달성형 공동구매를 등록했습니다.');
        go('#/detail/' + g.group_buy_id);
      } catch (err) {
        state.formErrors = err.message; state.formData = data; render();
      }
      return;
    }

    if (form.id === 'order-form') {
      var gid = Number(form.getAttribute('data-id'));
      run(function () {
        var before = GB.groupBuy(gid).status;
        var o = GB.placeOrder({
          group_buy_id: gid,
          customer_id: Number(form.customer_id.value),
          quantity: Number(form.quantity.value),
          payment_method: form.payment_method.value
        });
        setFlash(resultMessage(o, before)); render();
      });
    }
  });

  window.addEventListener('hashchange', function () {
    state.formErrors = null; state.formData = null; state.formTab = null;
    render();
    main.scrollTop = 0;
    state.flash = null;
  });

  // 다른 탭(샵)에서 데이터가 바뀌면 다시 그립니다.
  window.addEventListener('storage', function (e) {
    if (e.key !== GB.KEY) return;
    var r = route();
    if (r.name === 'new' || r.name === 'edit') updateNav(r); else render();
  });

  // 1초마다 마감 시각을 확인합니다.
  setInterval(function () {
    var changed = GB.processDeadlines();
    var r = route();
    if (changed && r.name !== 'new' && r.name !== 'edit') {
      setFlash('마감 시각이 지난 목표 달성형 공동구매가 미달 취소로 확정되어 자동 취소·환불을 처리했습니다.');
      render();
      return;
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-end]'), function (el) {
      var end = Number(el.getAttribute('data-end'));
      el.textContent = remain(end);
      el.classList.toggle('soon', end - Date.now() < 3600 * 1000);
    });
  }, 1000);

  if (!location.hash) location.replace('#/list');
  GB.processDeadlines();
  render();
})();
