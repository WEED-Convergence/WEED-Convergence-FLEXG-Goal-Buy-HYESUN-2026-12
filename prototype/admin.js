(function () {
  'use strict';

  var S = GB.STATUS, OS = GB.OS;
  var main = document.getElementById('main');
  var state = { filter: 'all', showHidden: false, notiId: null, flash: null, formErrors: null, formData: null };

  /* ---------- 도우미 ---------- */

  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function fmt(ms) {
    if (!ms) return '-';
    var d = new Date(ms);
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function toInput(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fromInput(s) { return s ? new Date(s).getTime() : null; }
  function remain(end) {
    var ms = end - Date.now();
    if (ms <= 0) return '마감';
    var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    if (d > 0) return d + '일 ' + h + '시간 ' + m + '분 남음';
    if (h > 0) return h + '시간 ' + m + '분 ' + sec + '초 남음';
    return m + '분 ' + sec + '초 남음';
  }
  function countdown(g) {
    if (g.status !== S.ING) return '<span class="muted">확정 ' + fmt(g.decided_at) + '</span>';
    var soon = g.end_at - Date.now() < 3600 * 1000;
    return '<span class="countdown' + (soon ? ' soon' : '') + '" data-end="' + g.end_at + '">' + remain(g.end_at) + '</span>';
  }
  function statusBadge(st) {
    var cls = st === S.ING ? 'ing' : st === S.OK ? 'ok' : 'fail';
    return '<span class="badge ' + cls + '">' + esc(st) + '</span>';
  }
  function orderBadge(st) {
    var cls = st === OS.WAIT ? 'wait' : st === OS.PAID ? 'ing' : st === OS.CONF ? 'ok' : 'fail';
    return '<span class="badge ' + cls + '">' + esc(st) + '</span>';
  }
  function progress(g) {
    var rate = g.target_qty ? Math.min(100, Math.round(g.participated_qty / g.target_qty * 100)) : 0;
    var cls = g.status === S.OK ? ' ok' : g.status === S.FAIL ? ' fail' : '';
    return '<div class="progress"><div class="progress-bar' + cls + '"><span style="width:' + rate + '%"></span></div>' +
      '<span class="progress-text">' + g.participated_qty + ' / ' + g.target_qty + '개 (' + rate + '%)</span></div>';
  }
  function flashHtml() {
    if (!state.flash) return '';
    var f = state.flash;
    return '<div class="flash' + (f.error ? ' error' : '') + '">' + esc(f.text) + '</div>';
  }
  function setFlash(text, error) { state.flash = { text: text, error: !!error }; }

  function route() {
    var parts = (location.hash.replace(/^#\/?/, '') || 'list').split('/');
    return { name: parts[0] || 'list', id: parts[1] ? Number(parts[1]) : null };
  }

  /* ---------- 공통 ---------- */

  function updateNav(r) {
    var nav = r.name === 'detail' || r.name === 'edit' ? 'list' : r.name;
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (a) {
      a.classList.toggle('on', a.getAttribute('data-nav') === nav);
    });
    var waiting = GB.get().refunds.filter(function (x) { return x.status === '처리 대기'; }).length;
    document.getElementById('refund-count').textContent = waiting ? waiting : '';
  }

  /* ---------- 공동구매 목록 ---------- */

  function listPage() {
    var db = GB.get();
    var visible = db.groupBuys.filter(function (g) { return state.showHidden || !g.deleted_at; });
    var count = function (st) { return visible.filter(function (g) { return !st || g.status === st; }).length; };
    var rows = visible.filter(function (g) { return state.filter === 'all' || g.status === state.filter; })
      .sort(function (a, b) { return b.created_at - a.created_at; });

    var summary = [['all', '전체', count()], [S.ING, S.ING, count(S.ING)], [S.OK, S.OK, count(S.OK)], [S.FAIL, S.FAIL, count(S.FAIL)]]
      .map(function (s) {
        return '<button type="button" data-action="filter" data-value="' + esc(s[0]) + '" class="' + (state.filter === s[0] ? 'on' : '') + '">' +
          '<div class="label">' + s[1] + '</div><div class="value">' + s[2] + '</div></button>';
      }).join('');

    var body = rows.map(function (g) {
      var p = GB.product(g.product_id);
      var orders = db.orders.filter(function (o) { return o.group_buy_id === g.group_buy_id; });
      var locked = orders.length > 0;
      var canEdit = g.status === S.ING && !locked;
      return '<tr class="' + (g.deleted_at ? 'is-hidden' : '') + '">' +
        '<td class="muted">' + g.group_buy_id + '</td>' +
        '<td><a href="#/detail/' + g.group_buy_id + '"><b>' + esc(p.product_name) + '</b></a></td>' +
        '<td>' + statusBadge(g.status) + (g.deleted_at ? ' <span class="badge hidden">숨김</span>' : '') + '</td>' +
        '<td>' + progress(g) + '</td>' +
        '<td class="num">' + orders.length + '건</td>' +
        '<td class="muted">' + fmt(g.start_at) + ' ~ ' + fmt(g.end_at) + '</td>' +
        '<td>' + countdown(g) + '</td>' +
        '<td><div class="actions">' +
          '<a class="btn btn-sm" href="#/detail/' + g.group_buy_id + '">상세</a>' +
          (canEdit ? '<a class="btn btn-sm" href="#/edit/' + g.group_buy_id + '">수정</a>' : '') +
          (g.deleted_at
            ? '<button type="button" class="btn btn-sm" data-action="restore" data-id="' + g.group_buy_id + '">숨김 해제</button>'
            : '<button type="button" class="btn btn-sm btn-danger" data-action="delete" data-id="' + g.group_buy_id + '">삭제</button>') +
        '</div></td></tr>';
    }).join('');

    return '<div class="page-head"><div>' +
        '<div class="crumb">회원 &gt; 목표 달성형 공동구매</div>' +
        '<div class="page-title">공동구매 목록</div>' +
        '<div class="page-desc">목표 수량을 달성하면 즉시 주문이 확정되고, 마감 시각까지 미달이면 자동으로 취소·환불됩니다.</div>' +
      '</div><div class="actions"><a class="btn btn-green" href="#/new">공동구매 등록</a></div></div>' +
      flashHtml() +
      '<div class="summary">' + summary + '</div>' +
      '<div class="toolbar"><span class="muted">총 ' + rows.length + '건</span>' +
        '<label><input type="checkbox" data-action="toggle-hidden"' + (state.showHidden ? ' checked' : '') + '> 숨긴 공동구매 보기</label></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>번호</th><th>상품</th><th>상태</th><th>참여 / 목표 수량</th><th class="num">주문</th><th>진행 기간</th><th>마감</th><th>관리</th>' +
      '</tr></thead><tbody>' + (body || '<tr><td colspan="8" class="empty">공동구매가 없습니다.</td></tr>') + '</tbody></table></div>';
  }

  /* ---------- 등록 / 수정 ---------- */

  function formPage(id) {
    var db = GB.get();
    var g = id ? GB.groupBuy(id) : null;
    if (id && !g) return notFound();
    var locked = g ? (GB.hasOrders(id) || g.status !== S.ING) : false;
    var now = Date.now();
    var start = new Date(now); start.setSeconds(0, 0);
    var d = state.formData || (g
      ? { product_id: g.product_id, target_qty: g.target_qty, start_at: g.start_at, end_at: g.end_at }
      : { product_id: '', target_qty: '', start_at: start.getTime(), end_at: start.getTime() + 3 * 86400000 });
    var dis = locked ? ' disabled' : '';
    var options = '<option value="">상품 선택</option>' + db.products.map(function (p) {
      return '<option value="' + p.product_id + '"' + (Number(d.product_id) === p.product_id ? ' selected' : '') + '>' +
        esc(p.product_name) + ' (' + GB.won(p.price) + ')</option>';
    }).join('');
    var errors = state.formErrors ? '<div class="flash error">' + esc(state.formErrors) + '</div>' : '';
    var lockMsg = locked
      ? '<div class="notice">' + (g.status !== S.ING
          ? '확정된 공동구매는 바뀌지 않습니다. (P-05)'
          : '참여 주문이 1건 이상 있어 목표 수량과 진행 기간을 변경할 수 없습니다. (P-02)') + '</div>'
      : '';

    return '<div class="page-head"><div>' +
        '<div class="crumb"><a href="#/list">공동구매 목록</a> &gt; ' + (g ? '수정' : '등록') + '</div>' +
        '<div class="page-title">' + (g ? '공동구매 수정' : '공동구매 등록') + '</div>' +
        '<div class="page-desc">목표 수량과 진행 기간을 정합니다. 참여 주문이 생기면 바꿀 수 없습니다.</div>' +
      '</div></div>' + errors + lockMsg +
      '<form class="card form" id="gb-form" data-id="' + (g ? g.group_buy_id : '') + '" novalidate>' +
        '<div class="form-row"><label>상품<span class="req">*</span></label><div>' +
          '<select class="select" name="product_id"' + dis + '>' + options + '</select></div></div>' +
        '<div class="form-row"><label>목표 수량<span class="req">*</span></label><div>' +
          '<div class="inline"><input class="input" type="number" name="target_qty" min="1" step="1" value="' + esc(d.target_qty) + '" placeholder="예: 50"' + dis + '> 개</div>' +
          '<div class="help">1 이상의 정수. 참여 수량이 이 수량에 도달하는 즉시 주문이 확정됩니다. (P-01, P-05)</div></div></div>' +
        '<div class="form-row"><label>진행 기간<span class="req">*</span></label><div>' +
          '<div class="inline"><input class="input" type="datetime-local" name="start_at" value="' + (d.start_at ? toInput(d.start_at) : '') + '"' + dis + '> ~ ' +
          '<input class="input" type="datetime-local" name="end_at" value="' + (d.end_at ? toInput(d.end_at) : '') + '"' + dis + '></div>' +
          '<div class="help">마감 일시까지 목표 수량에 도달하지 못하면 참여 주문을 모두 자동 취소하고 전액 환불합니다. (P-08)</div></div></div>' +
        '<div class="form-row"><label>상품 상세 안내</label><div>' +
          '<div class="help" style="margin-top:8px">현재 참여 수량, 목표 수량, 마감 일시, 미달 시 취소·전액 환불 안내가 상품 상세에 고정으로 표시되며 숨길 수 없습니다. (P-10)</div></div></div>' +
      '</form>' +
      '<div class="form-actions">' +
        '<a class="btn" href="' + (g ? '#/detail/' + g.group_buy_id : '#/list') + '">취소</a>' +
        (locked ? '' : '<button type="submit" form="gb-form" class="btn btn-green">' + (g ? '저장' : '등록') + '</button>') +
      '</div>';
  }

  /* ---------- 상세 ---------- */

  function detailPage(id) {
    var db = GB.get();
    var g = GB.groupBuy(id);
    if (!g) return notFound();
    var p = GB.product(g.product_id);
    var orders = GB.ordersOf(id).slice().sort(function (a, b) { return b.ordered_at - a.ordered_at; });
    var orderIds = orders.map(function (o) { return o.order_id; });
    var logs = db.statusLogs.filter(function (l) { return l.group_buy_id === id; });
    var notis = db.notifications.filter(function (n) { return orderIds.indexOf(n.order_id) >= 0; })
      .sort(function (a, b) { return b.sent_at - a.sent_at; });
    var rate = Math.round(g.participated_qty / g.target_qty * 100);
    var ended = Date.now() >= g.end_at;
    var waitQty = orders.filter(function (o) { return o.order_status === OS.WAIT; })
      .reduce(function (s, o) { return s + o.quantity; }, 0);
    var canEdit = g.status === S.ING && !orders.length;

    var orderRows = orders.map(function (o) {
      var c = GB.customer(o.customer_id);
      var canDeposit = o.order_status === OS.WAIT && !ended && g.status !== S.FAIL;
      var canCancel = o.order_status !== OS.CANCEL && g.status !== S.FAIL;
      return '<tr>' +
        '<td class="muted">' + o.order_id + '</td>' +
        '<td>' + esc(c.customer_name) + '</td>' +
        '<td class="num">' + o.quantity + '개</td>' +
        '<td class="num">' + GB.won(o.amount) + '</td>' +
        '<td>' + esc(o.payment_method) + '</td>' +
        '<td>' + orderBadge(o.order_status) + (o.cancel_type ? ' <span class="muted">' + esc(o.cancel_type) + '</span>' : '') + '</td>' +
        '<td class="muted">' + fmt(o.paid_at) + '</td>' +
        '<td class="muted">' + fmt(o.confirmed_at || o.canceled_at) + '</td>' +
        '<td><div class="actions">' +
          (o.order_status === OS.WAIT
            ? '<button type="button" class="btn btn-sm" data-action="deposit" data-id="' + o.order_id + '"' + (canDeposit ? '' : ' disabled title="마감 시각 이후에는 결제할 수 없습니다. (P-04)"') + '>입금 확인</button>'
            : '') +
          (canCancel ? '<button type="button" class="btn btn-sm btn-danger" data-action="cancel" data-id="' + o.order_id + '">고객 취소</button>' : '') +
        '</div></td></tr>';
    }).join('');

    var logRows = logs.map(function (l) {
      return '<tr><td class="muted">' + fmt(l.changed_at) + '</td><td>' + statusBadge(l.from_status) + ' → ' + statusBadge(l.to_status) + '</td><td>' + esc(l.reason) + '</td></tr>';
    }).join('');

    var notiList = notis.slice(0, 8).map(function (n) {
      return '<li><span><b>' + esc(n.type) + '</b> · ' + esc(n.receiver) + '</span><span class="muted">' + fmt(n.sent_at) + '</span></li>';
    }).join('');

    var customers = db.customers.map(function (c) { return '<option value="' + c.customer_id + '">' + esc(c.customer_name) + '</option>'; }).join('');
    var pays = GB.PAY.map(function (m) { return '<option>' + m + '</option>'; }).join('');
    var canOrder = g.status !== S.FAIL && !ended && Date.now() >= g.start_at && !g.deleted_at;

    return '<div class="page-head"><div>' +
        '<div class="crumb"><a href="#/list">공동구매 목록</a> &gt; 상세</div>' +
        '<div class="page-title">' + esc(p.product_name) + ' ' + statusBadge(g.status) + (g.deleted_at ? ' <span class="badge hidden">숨김</span>' : '') + '</div>' +
        '<div class="page-desc">공동구매 번호 ' + g.group_buy_id + ' · 판매가 ' + GB.won(p.price) + '</div>' +
      '</div><div class="actions">' +
        (canEdit ? '<a class="btn" href="#/edit/' + g.group_buy_id + '">수정</a>' : '') +
        (g.deleted_at
          ? '<button type="button" class="btn" data-action="restore" data-id="' + g.group_buy_id + '">숨김 해제</button>'
          : '<button type="button" class="btn btn-danger" data-action="delete" data-id="' + g.group_buy_id + '">삭제</button>') +
      '</div></div>' + flashHtml() +
      '<div class="kpis">' +
        '<div class="kpi"><div class="label">목표 수량</div><div class="value">' + g.target_qty + '개</div><div class="sub">등록 시 설정 (P-01)</div></div>' +
        '<div class="kpi"><div class="label">참여 수량</div><div class="value">' + g.participated_qty + '개</div><div class="sub">결제 완료 기준' + (waitQty ? ', 입금 대기 ' + waitQty + '개 제외' : '') + '</div></div>' +
        '<div class="kpi"><div class="label">달성률</div><div class="value">' + rate + '%</div><div class="sub">' + progress(g) + '</div></div>' +
        '<div class="kpi"><div class="label">' + (g.status === S.ING ? '마감까지' : '확정 일시') + '</div><div class="value" style="font-size:18px;margin-top:8px">' + countdown(g) + '</div><div class="sub">마감 ' + fmt(g.end_at) + '</div></div>' +
      '</div>' +
      '<div class="detail"><div>' +
        '<div class="card"><div class="card-title">기본 정보</div><dl class="info">' +
          '<dt>공동구매 번호</dt><dd>' + g.group_buy_id + '</dd><dt>상태</dt><dd>' + statusBadge(g.status) + '</dd>' +
          '<dt>상품</dt><dd>' + esc(p.product_name) + '</dd><dt>판매가</dt><dd>' + GB.won(p.price) + '</dd>' +
          '<dt>시작 일시</dt><dd>' + fmt(g.start_at) + '</dd><dt>마감 일시</dt><dd>' + fmt(g.end_at) + '</dd>' +
          '<dt>등록 일시</dt><dd>' + fmt(g.created_at) + '</dd><dt>확정 일시</dt><dd>' + fmt(g.decided_at) + '</dd>' +
        '</dl></div>' +
        '<div class="card"><div class="card-title">참여 주문 <small>' + orders.length + '건</small></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>주문번호</th><th>고객</th><th class="num">수량</th><th class="num">금액</th><th>결제 수단</th><th>주문 상태</th><th>결제 일시</th><th>확정·취소 일시</th><th>관리</th></tr></thead>' +
          '<tbody>' + (orderRows || '<tr><td colspan="9" class="empty">참여 주문이 없습니다. 오른쪽 테스트 도구로 주문을 만들어 보세요.</td></tr>') + '</tbody></table></div></div>' +
        '<div class="card"><div class="card-title">상태 이력</div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>변경 일시</th><th>상태 변경</th><th>사유</th></tr></thead>' +
          '<tbody>' + (logRows || '<tr><td colspan="3" class="empty">아직 확정되지 않았습니다. 상태는 달성 또는 미달 취소로 한 번만 바뀝니다.</td></tr>') + '</tbody></table></div></div>' +
      '</div><div>' +
        '<div class="card tool"><div class="card-title">테스트 도구 <small>샵 화면 대신 사용</small></div>' +
          '<form id="order-form" data-id="' + g.group_buy_id + '"><div class="tool-grid">' +
            '<div><label>고객</label><select class="select" name="customer_id">' + customers + '</select></div>' +
            '<div><label>수량</label><input class="input" type="number" name="quantity" min="1" step="1" value="1"></div>' +
            '<div class="full"><label>결제 수단 (무통장입금·가상계좌는 입금 대기로 시작)</label><select class="select" name="payment_method">' + pays + '</select></div>' +
            '<div class="full"><button type="submit" class="btn btn-primary" style="width:100%"' + (canOrder ? '' : ' disabled') + '>고객 주문 결제</button></div>' +
          '</div></form>' +
          (g.status === S.ING
            ? '<div class="tool-sep"></div><button type="button" class="btn" style="width:100%" data-action="end-now" data-id="' + g.group_buy_id + '">마감 시각을 지금으로 당기기</button>' +
              '<div class="help">마감 처리를 바로 확인합니다. 미달이면 자동 취소·환불과 알림톡이 실행됩니다.</div>'
            : '') +
        '</div>' +
        '<div class="card"><div class="card-title">알림톡 <a class="btn btn-sm" href="#/notifications">전체 보기</a></div>' +
          (notiList ? '<ul class="noti-mini">' + notiList + '</ul>' : '<div class="empty" style="padding:20px">발송된 알림톡이 없습니다.</div>') +
        '</div>' +
      '</div></div>';
  }

  /* ---------- 환불 처리 ---------- */

  function refundsPage() {
    var db = GB.get();
    var list = db.refunds.slice().sort(function (a, b) {
      if (a.status !== b.status) return a.status === '처리 대기' ? -1 : 1;
      return b.requested_at - a.requested_at;
    });
    var waiting = list.filter(function (r) { return r.status === '처리 대기'; });
    var rows = list.map(function (r) {
      var o = GB.order(r.order_id), c = GB.customer(o.customer_id), g = GB.groupBuy(o.group_buy_id);
      var p = g ? GB.product(g.product_id) : null;
      return '<tr>' +
        '<td class="muted">' + r.refund_id + '</td>' +
        '<td>' + (g ? '<a href="#/detail/' + g.group_buy_id + '">' + esc(p.product_name) + '</a>' : '-') + '</td>' +
        '<td class="muted">' + o.order_id + '</td>' +
        '<td>' + esc(c.customer_name) + '</td>' +
        '<td>' + esc(o.payment_method) + '</td>' +
        '<td class="num">' + GB.won(r.amount) + '</td>' +
        '<td>' + esc(o.cancel_type) + '</td>' +
        '<td>' + esc(r.process_type) + '</td>' +
        '<td>' + (r.status === '처리 대기' ? '<span class="badge wait">처리 대기</span>' : '<span class="badge ok">환불 완료</span>') + '</td>' +
        '<td class="muted">' + fmt(r.requested_at) + '</td>' +
        '<td class="muted">' + fmt(r.refunded_at) + '</td>' +
        '<td>' + (r.status === '처리 대기' ? '<button type="button" class="btn btn-sm btn-green" data-action="refund" data-id="' + r.refund_id + '">환불 완료 처리</button>' : '') + '</td>' +
        '</tr>';
    }).join('');

    return '<div class="page-head"><div>' +
        '<div class="crumb">회원 &gt; 목표 달성형 공동구매</div>' +
        '<div class="page-title">환불 처리</div>' +
        '<div class="page-desc">카드·간편결제는 자동 환불됩니다. 무통장입금·가상계좌 주문은 판매자가 직접 환불하고 완료 처리합니다. (P-08)</div>' +
      '</div></div>' + flashHtml() +
      (waiting.length ? '<div class="notice">판매자가 직접 처리해야 하는 환불이 ' + waiting.length + '건 있습니다.</div>' : '') +
      '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>환불번호</th><th>공동구매 상품</th><th>주문번호</th><th>고객</th><th>결제 수단</th><th class="num">환불 금액</th><th>취소 유형</th><th>처리 방식</th><th>상태</th><th>요청 일시</th><th>완료 일시</th><th>관리</th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="12" class="empty">환불 내역이 없습니다.</td></tr>') + '</tbody></table></div>';
  }

  /* ---------- 알림톡 발송 내역 ---------- */

  function notificationsPage() {
    var db = GB.get();
    var list = db.notifications.slice().sort(function (a, b) { return b.sent_at - a.sent_at || b.notification_id - a.notification_id; });
    var sel = list.filter(function (n) { return n.notification_id === state.notiId; })[0] || list[0];
    var rows = list.map(function (n) {
      var o = GB.order(n.order_id), g = GB.groupBuy(o.group_buy_id);
      var p = g ? GB.product(g.product_id) : null;
      return '<tr class="clickable' + (sel && sel.notification_id === n.notification_id ? ' selected' : '') + '" data-action="noti" data-id="' + n.notification_id + '">' +
        '<td class="muted">' + fmt(n.sent_at) + '</td>' +
        '<td>' + (n.type === GB.NOTI.CONF ? '<span class="badge ok">주문 확정</span>' : '<span class="badge fail">취소·환불</span>') + '</td>' +
        '<td>' + esc(n.receiver) + '</td>' +
        '<td class="muted">' + esc(n.phone) + '</td>' +
        '<td>' + (p ? esc(p.product_name) : '-') + '</td>' +
        '<td class="muted">' + n.order_id + '</td>' +
        '<td><span class="badge ok">' + esc(n.result) + '</span></td>' +
        '</tr>';
    }).join('');
    var confCount = list.filter(function (n) { return n.type === GB.NOTI.CONF; }).length;

    return '<div class="page-head"><div>' +
        '<div class="crumb">회원 &gt; 목표 달성형 공동구매</div>' +
        '<div class="page-title">알림톡 발송 내역</div>' +
        '<div class="page-desc">달성하면 주문 확정 알림톡(P-07), 미달이면 취소·환불 알림톡(P-09)을 참여 고객에게 자동으로 보냅니다.</div>' +
      '</div></div>' + flashHtml() +
      '<div class="summary" style="grid-template-columns:repeat(3,1fr)">' +
        '<button type="button" disabled><div class="label">전체 발송</div><div class="value">' + list.length + '</div></button>' +
        '<button type="button" disabled><div class="label">주문 확정</div><div class="value">' + confCount + '</div></button>' +
        '<button type="button" disabled><div class="label">취소·환불</div><div class="value">' + (list.length - confCount) + '</div></button>' +
      '</div>' +
      '<div class="noti-layout"><div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>발송 일시</th><th>유형</th><th>수신자</th><th>휴대폰</th><th>공동구매 상품</th><th>주문번호</th><th>결과</th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="7" class="empty">발송된 알림톡이 없습니다.</td></tr>') + '</tbody></table></div>' +
      '<div class="phone"><div class="phone-top">미리보기' + (sel ? ' · ' + esc(sel.receiver) + ' ' + esc(sel.phone) : '') + '</div>' +
        (sel
          ? '<div class="bubble"><div class="bubble-head">알림톡 도착</div><div class="bubble-body">' + esc(sel.content) + '</div></div><div class="bubble-time">' + fmt(sel.sent_at) + '</div>'
          : '<div class="bubble"><div class="bubble-body">선택한 알림톡이 없습니다.</div></div>') +
      '</div></div>';
  }

  function notFound() {
    return '<div class="card empty">공동구매를 찾을 수 없습니다. 삭제되었을 수 있습니다. <a class="btn btn-sm" href="#/list">목록으로</a></div>';
  }

  /* ---------- 렌더링 ---------- */

  function render() {
    var r = route();
    var html;
    if (r.name === 'new') html = formPage(null);
    else if (r.name === 'edit') html = formPage(r.id);
    else if (r.name === 'detail') html = detailPage(r.id);
    else if (r.name === 'refunds') html = refundsPage();
    else if (r.name === 'notifications') html = notificationsPage();
    else html = listPage();
    main.innerHTML = html;
    updateNav(r);
  }

  function go(hash) {
    if (location.hash === hash) render(); else location.hash = hash;
  }

  function run(fn) {
    try { fn(); } catch (e) { setFlash(e.message, true); render(); main.scrollTop = 0; }
  }

  /* ---------- 이벤트 ---------- */

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    var action = el.getAttribute('data-action');
    var id = Number(el.getAttribute('data-id'));

    if (action === 'filter') { state.filter = el.getAttribute('data-value'); render(); return; }
    if (action === 'noti') { state.notiId = id; render(); return; }
    if (action === 'toggle-hidden') return;

    if (action === 'reset') {
      if (!confirm('모든 데이터를 처음 샘플 상태로 되돌립니다. 계속할까요?')) return;
      GB.reset(); state.filter = 'all'; setFlash('데이터를 초기화했습니다.'); go('#/list'); return;
    }

    run(function () {
      if (action === 'delete') {
        var g = GB.groupBuy(id);
        var msg = g.status === S.ING
          ? '이 공동구매를 삭제합니다. 되돌릴 수 없습니다.'
          : '확정된 공동구매는 데이터를 남기고 목록과 상품 상세에서만 숨깁니다. (P-11)';
        if (!confirm(msg + '\n계속할까요?')) return;
        var result = GB.deleteGroupBuy(id);
        setFlash(result === 'deleted' ? '공동구매를 삭제했습니다.' : '공동구매를 숨겼습니다. "숨긴 공동구매 보기"로 다시 볼 수 있습니다.');
        go('#/list');
      } else if (action === 'restore') {
        GB.restoreGroupBuy(id); setFlash('숨김을 해제했습니다.'); render();
      } else if (action === 'deposit') {
        var before = GB.groupBuy(GB.order(id).group_buy_id).status;
        var o = GB.confirmDeposit(id);
        setFlash(resultMessage(o, before)); render();
      } else if (action === 'cancel') {
        if (!confirm('고객 요청으로 이 주문을 취소합니다. 결제된 주문이면 환불이 생성됩니다.\n계속할까요?')) return;
        var oc = GB.customerCancel(id);
        var gc = GB.groupBuy(oc.group_buy_id);
        setFlash('주문 ' + oc.order_id + '을 취소했습니다. 참여 수량 ' + gc.participated_qty + '개.' + (gc.status === S.OK ? ' 달성 상태는 그대로 유지됩니다. (P-05)' : '')); render();
      } else if (action === 'refund') {
        GB.completeRefund(id); setFlash('환불 완료로 처리했습니다.'); render();
      } else if (action === 'end-now') {
        if (!confirm('테스트를 위해 마감 시각을 지금으로 당깁니다.\n계속할까요?')) return;
        var ge = GB.endNow(id);
        setFlash(ge.status === S.FAIL
          ? '마감되었습니다. 목표 수량에 도달하지 못해 미달 취소로 확정되고, 참여 주문을 자동 취소·환불하고 알림톡을 보냈습니다.'
          : '마감되었습니다.'); render();
      }
    });
  });

  document.addEventListener('change', function (e) {
    if (e.target.matches('[data-action="toggle-hidden"]')) { state.showHidden = e.target.checked; render(); }
  });

  function resultMessage(o, beforeStatus) {
    var g = GB.groupBuy(o.group_buy_id);
    if (o.order_status === OS.WAIT) return '주문 ' + o.order_id + '이 입금 대기로 접수되었습니다. 입금 확인 전까지 참여 수량에 포함되지 않습니다.';
    if (beforeStatus === S.ING && g.status === S.OK) return '목표 수량에 도달해 달성으로 확정되었습니다. 참여 주문을 모두 확정하고 주문 확정 알림톡을 보냈습니다. (P-05, P-06, P-07)';
    if (g.status === S.OK) return '달성 후 결제된 주문이라 결제 즉시 확정하고 알림톡을 보냈습니다. (P-06, P-07)';
    return '결제가 완료되었습니다. 참여 수량 ' + g.participated_qty + ' / ' + g.target_qty + '개.';
  }

  document.addEventListener('submit', function (e) {
    var form = e.target;
    e.preventDefault();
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
        setFlash(id ? '저장했습니다.' : '공동구매를 등록했습니다.');
        go('#/detail/' + g.group_buy_id);
      } catch (err) {
        state.formErrors = err.message; state.formData = data; render();
      }
    } else if (form.id === 'order-form') {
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
    state.formErrors = null; state.formData = null;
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

  // 1초마다 마감 시각을 확인합니다. (P-05, P-08, P-09)
  setInterval(function () {
    var changed = GB.processDeadlines();
    var r = route();
    if (changed && r.name !== 'new' && r.name !== 'edit') {
      setFlash('마감 시각이 지난 공동구매가 미달 취소로 확정되어 자동 취소·환불과 알림톡을 처리했습니다.');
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
