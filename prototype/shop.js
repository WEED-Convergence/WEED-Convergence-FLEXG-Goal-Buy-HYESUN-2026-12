/*
 * 목표 달성형 공동구매 상품상세 (샵) 프로토타입
 * - 어드민과 같은 store.js 데이터를 씁니다. 어드민에서 바꾼 내용이 바로 반영됩니다.
 */
(function () {
  'use strict';

  var S = GB.STATUS, OS = GB.OS;
  var page = document.getElementById('page');
  var cta = document.getElementById('cta');
  var sheet = document.getElementById('sheet');
  var tool = document.getElementById('tool');
  var scroller = document.getElementById('scroll');

  var state = {
    gbId: null,
    me: 1,
    flash: null,
    sheet: null, // { step: 'buy' | 'done', qty, pay, error, order, before }
    sig: ''
  };

  /* ---------- 도우미 ---------- */

  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  var DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  function when(ms) {
    var d = new Date(ms);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + DAYS[d.getDay()] + ') ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function left(ms) {
    var s = Math.max(0, Math.floor((ms - Date.now()) / 1000));
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    return (d ? d + '일 ' : '') + pad(h) + ':' + pad(m) + ':' + pad(s) + ' 남음';
  }
  function num(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function rate(g) { return g.target_qty ? Math.round(g.participated_qty / g.target_qty * 100) : 0; }

  // 상품 이미지 (샘플 일러스트, 어드민 썸네일과 같은 그림)
  var IMG = {
    101: '<rect width="52" height="52" fill="#FFF4E0"/><circle cx="20" cy="31" r="12" fill="#F59E0B"/><circle cx="33" cy="29" r="11" fill="#FBBF24"/><path d="M33 18c2-4 6-5 9-4-2 3-5 5-9 4z" fill="#22A35A"/><circle cx="17" cy="27" r="2" fill="#FDE68A"/>',
    102: '<rect width="52" height="52" fill="#E6F4FB"/><ellipse cx="26" cy="28" rx="17" ry="13" fill="#7C8B94"/><ellipse cx="26" cy="28" rx="11" ry="8" fill="#C9B79C"/><path d="M14 22c6-5 18-5 24 0" stroke="#5E6B73" stroke-width="2" fill="none"/><circle cx="17" cy="35" r="1.5" fill="#5E6B73"/><circle cx="22" cy="38" r="1.5" fill="#5E6B73"/>',
    103: '<rect width="52" height="52" fill="#F5ECFA"/><path d="M10 32c4-12 20-16 30-9 4 3 4 9-1 12-9 6-25 6-29-3z" fill="#9D4EDD"/><path d="M40 24c3-3 5-6 4-9" stroke="#22A35A" stroke-width="2" fill="none"/><path d="M20 26c3-1 6-1 9 0M18 32c4 1 9 1 13-1" stroke="#7B2CBF" stroke-width="1.5" fill="none"/>',
    104: '<rect width="52" height="52" fill="#FDECEC"/><ellipse cx="26" cy="29" rx="12" ry="9" fill="#E5533D"/><path d="M14 29l-8-6M14 32l-8 2M14 35l-6 6M38 29l8-6M38 32l8 2M38 35l6 6" stroke="#E5533D" stroke-width="2.5" stroke-linecap="round"/><path d="M20 21l-4-8M32 21l4-8" stroke="#E5533D" stroke-width="2.5" stroke-linecap="round"/><circle cx="22" cy="25" r="1.5" fill="#111827"/><circle cx="30" cy="25" r="1.5" fill="#111827"/>',
    105: '<rect width="52" height="52" fill="#E8F7EC"/><circle cx="26" cy="28" r="16" fill="#1E8E3E"/><path d="M18 15c-3 8-3 18 0 27M26 12v32M34 15c3 8 3 18 0 27" stroke="#0F5F28" stroke-width="2.5" fill="none"/><path d="M26 12c1-3 3-4 5-4" stroke="#6B4F2A" stroke-width="2" fill="none"/>'
  };
  var IMG_DEFAULT = '<rect width="52" height="52" fill="#F1F2F4"/><rect x="13" y="16" width="26" height="20" rx="2" fill="none" stroke="#9CA3AF" stroke-width="2"/><circle cx="21" cy="23" r="3" fill="#9CA3AF"/><path d="M15 34l8-7 5 4 4-3 6 6" stroke="#9CA3AF" stroke-width="2" fill="none"/>';

  /* 고객 화면에서 보는 단계 */
  function phase(g) {
    var now = Date.now();
    if (g.status === S.FAIL) return 'fail';
    if (g.status === S.OK) return now < g.end_at ? 'ok' : 'okEnd';
    if (now < g.start_at) return 'soon';
    if (now >= g.end_at) return 'fail'; // 마감 처리 직전
    return 'ing';
  }

  function visible() {
    return GB.get().groupBuys.filter(function (g) { return !g.deleted_at; });
  }

  function current() {
    var g = state.gbId ? GB.groupBuy(state.gbId) : null;
    return g && !g.deleted_at ? g : null;
  }

  function myOrders(g) {
    return GB.ordersOf(g.group_buy_id).filter(function (o) { return o.customer_id === state.me; })
      .sort(function (a, b) { return b.ordered_at - a.ordered_at; });
  }

  function pendingRefund(o) {
    return GB.get().refunds.filter(function (r) { return r.order_id === o.order_id && r.status === '처리 대기'; })[0];
  }

  function signature() {
    var db = GB.get();
    return JSON.stringify([
      db.groupBuys.map(function (g) { return [g.group_buy_id, g.status, g.participated_qty, g.end_at, g.start_at, g.target_qty, g.product_id, !!g.deleted_at]; }),
      db.orders.map(function (o) { return o.order_status; }),
      db.refunds.map(function (r) { return r.status; })
    ]);
  }

  /* ---------- 화면 ---------- */

  function renderTool() {
    var db = GB.get();
    var order = { '진행 중': 0, '달성': 1, '미달 취소': 2 };
    var list = visible().slice().sort(function (a, b) {
      return (order[a.status] - order[b.status]) || (a.end_at - b.end_at);
    });
    var g = current();
    var waiting = g ? myOrders(g).filter(function (o) { return o.order_status === OS.WAIT; }).length : 0;
    var canEnd = g && g.status === S.ING;

    tool.innerHTML =
      '<div class="tool-banner"><b>프로토타입에만 있는 기능입니다</b>실제 샵 화면에는 이 테스트 도구가 없습니다. 상품과 고객을 바꿔 가며 화면을 확인하기 위한 임시 기능입니다.</div>' +
      '<div class="tool-title">테스트 도구</div>' +
      '<label class="tool-field"><span class="tool-label">볼 상품</span><select data-action="pick-gb">' +
        list.map(function (x) {
          var p = GB.product(x.product_id);
          return '<option value="' + x.group_buy_id + '"' + (g && x.group_buy_id === g.group_buy_id ? ' selected' : '') + '>' +
            esc('[' + x.status + '] ' + p.product_name + ' · ' + x.participated_qty + '/' + x.target_qty + '개') + '</option>';
        }).join('') +
      '</select></label>' +
      '<label class="tool-field"><span class="tool-label">로그인한 고객</span><select data-action="pick-me">' +
        db.customers.map(function (c) {
          return '<option value="' + c.customer_id + '"' + (c.customer_id === state.me ? ' selected' : '') + '>' + esc(c.customer_name) + '</option>';
        }).join('') +
      '</select></label>' +
      '<div class="tool-btns">' +
        '<button type="button" class="tool-btn" data-action="deposit"' + (waiting ? '' : ' disabled') + '>입금 처리' + (waiting ? ' (' + waiting + '건)' : '') + '</button>' +
        '<button type="button" class="tool-btn" data-action="end-now"' + (canEnd ? '' : ' disabled') + '>마감 시각을 지금으로 당기기</button>' +
        '<button type="button" class="tool-btn" data-action="reset">데이터 초기화</button>' +
      '</div>' +
      '<p class="tool-help">[입금 처리]는 로그인한 고객의 입금 대기 주문을 결제 완료로 바꿉니다. 어드민 프로토타입과 같은 데이터를 쓰므로 어느 쪽에서 바꿔도 함께 반영됩니다.</p>' +
      (state.flash ? '<div class="tool-flash' + (state.flash.error ? ' error' : '') + '">' + esc(state.flash.text) + '</div>' : '');
  }

  function goalBlock(g, ph) {
    var remain = Math.max(0, g.target_qty - g.participated_qty);
    var head, sub, cls = '';
    if (ph === 'soon') { head = '곧 시작해요'; sub = when(g.start_at) + '부터 참여할 수 있어요.'; }
    else if (ph === 'ing') { head = '목표까지 <em>' + num(remain) + '개</em> 남았어요'; sub = '목표 수량을 채우는 즉시 주문이 확정돼요.'; }
    else if (ph === 'ok') { cls = 'ok'; head = '<em>목표 달성!</em> 주문이 확정되었어요'; sub = '마감 전까지 계속 참여할 수 있고, 결제하면 바로 주문이 확정돼요.'; }
    else if (ph === 'okEnd') { cls = 'end'; head = '목표를 달성하고 마감되었어요'; sub = '참여해 주셔서 감사합니다.'; }
    else { cls = 'end'; head = '목표 수량에 도달하지 못해 마감되었어요'; sub = '참여한 주문은 모두 취소되고 결제 금액은 전액 환불돼요.'; }

    var barCls = ph === 'ok' ? ' ok' : (ph === 'okEnd' || ph === 'fail') ? ' end' : '';
    var live = ph === 'ing' || ph === 'ok';

    return '<section class="goal">' +
      '<div class="goal-head ' + cls + '">' + head + '</div>' +
      '<div class="goal-sub">' + sub + '</div>' +
      '<div class="meter"><div class="meter-bar' + barCls + '"><span style="width:' + Math.min(100, rate(g)) + '%"></span></div>' +
        '<div class="meter-nums"><span><b>' + num(g.participated_qty) + '개</b> 참여 / 목표 ' + num(g.target_qty) + '개</span><span class="meter-rate">' + rate(g) + '%</span></div></div>' +
      '<dl class="facts">' +
        '<div class="fact"><dt>현재 참여 수량</dt><dd>' + num(g.participated_qty) + '개</dd></div>' +
        '<div class="fact"><dt>목표 수량</dt><dd>' + num(g.target_qty) + '개</dd></div>' +
        '<div class="fact"><dt>마감 일시</dt><dd>' + when(g.end_at) + (live ? '<span class="left" data-left="' + g.end_at + '">' + left(g.end_at) + '</span>' : '') + '</dd></div>' +
      '</dl>' +
      '<div class="notice">' +
        '<div class="notice-title"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01" stroke-linecap="round"/></svg>꼭 확인해 주세요</div>' +
        '<ul>' +
          '<li>마감 일시까지 목표 수량에 도달하지 못하면 주문이 모두 자동 취소되고, 결제 금액은 전액 환불돼요.</li>' +
          '<li>참여 수량은 결제가 완료된 수량만 세요.</li>' +
          '<li>무통장입금·가상계좌는 마감 전까지 입금해야 참여로 인정돼요. 마감까지 입금하지 않으면 주문이 자동 취소돼요.</li>' +
          '<li>무통장입금·가상계좌로 입금한 주문이 취소되면 판매자가 직접 환불해 드려요.</li>' +
        '</ul>' +
      '</div>' +
    '</section>';
  }

  function howBlock() {
    return '<section class="how"><div class="sec-title">이렇게 진행돼요</div><ol class="steps">' +
      '<li class="step"><span class="step-no">1</span><div><b>참여하기</b><p>결제를 마치면 참여 수량에 더해져요.</p></div></li>' +
      '<li class="step"><span class="step-no">2</span><div><b>목표 달성 시 주문 확정</b><p>목표 수량에 도달하는 즉시 주문이 확정되고 알림톡으로 알려 드려요.</p></div></li>' +
      '<li class="step"><span class="step-no fail">3</span><div><b>미달 시 자동 취소·환불</b><p>마감까지 목표를 채우지 못하면 주문이 자동 취소되고 전액 환불돼요.</p></div></li>' +
    '</ol></section>';
  }

  function mineBlock(g) {
    var me = GB.customer(state.me);
    var list = myOrders(g);
    var items = list.map(function (o) {
      var pend = pendingRefund(o);
      var st, cls, note;
      if (pend) { st = '취소 진행 중'; cls = 'wait'; note = '판매자가 환불한 뒤 주문이 취소돼요.'; }
      else if (o.order_status === OS.WAIT) { st = '입금 대기'; cls = 'wait'; note = when(g.end_at) + '까지 입금해야 참여 수량에 포함돼요.'; }
      else if (o.order_status === OS.PAID) { st = '참여 완료'; cls = 'paid'; note = '목표를 달성하면 주문이 확정돼요.'; }
      else if (o.order_status === OS.CONF) { st = '주문 확정'; cls = 'conf'; note = '상품은 준비되는 대로 발송돼요.'; }
      else {
        st = '주문 취소'; cls = 'cancel';
        note = o.cancel_type === '미달 자동 취소' ? '목표 미달로 자동 취소되었어요.' :
          o.cancel_type === '마감 자동 취소' ? '마감까지 입금되지 않아 자동 취소되었어요.' : '주문을 취소했어요.';
        if (o.paid_at) note += ' 결제 금액은 전액 환불되었어요.';
      }
      var canCancel = !pend && o.order_status !== OS.CANCEL;
      return '<div class="mine-item">' +
        '<div class="mine-row"><span class="mine-no">주문번호 ' + o.order_id + ' · ' + esc(o.payment_method) + '</span><span class="mine-st ' + cls + '">' + st + '</span></div>' +
        '<div class="mine-row"><span>' + o.quantity + '개 · ' + GB.won(o.amount) + '</span>' +
          (canCancel ? '<button type="button" class="mine-cancel" data-action="cancel" data-id="' + o.order_id + '">주문 취소</button>' : '') + '</div>' +
        '<div class="mine-note">' + esc(note) + '</div>' +
      '</div>';
    }).join('');
    return '<section class="mine"><div class="sec-title">' + esc(me.customer_name) + '님의 참여 주문</div>' +
      (items || '<p class="mine-empty">아직 참여한 주문이 없어요.</p>') + '</section>';
  }

  function ctaHtml(g, ph) {
    var like = '<button type="button" class="cta-like" aria-label="찜"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#222222" stroke-width="1.8" stroke-linejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg></button>';
    var btn;
    if (ph === 'ing') btn = '<button type="button" class="cta-btn" data-action="open-buy">참여하기</button>';
    else if (ph === 'ok') btn = '<button type="button" class="cta-btn ok" data-action="open-buy">구매하기</button>';
    else if (ph === 'soon') btn = '<button type="button" class="cta-btn" disabled>오픈 예정</button>';
    else if (ph === 'okEnd') btn = '<button type="button" class="cta-btn" disabled>판매 종료</button>';
    else btn = '<button type="button" class="cta-btn" disabled>목표 미달로 종료</button>';
    return like + btn;
  }

  function renderPage() {
    var g = current();
    if (!g) {
      page.innerHTML = '<div class="info"><p class="mine-empty">판매가 종료되었거나 볼 수 없는 상품이에요.</p></div>';
      cta.innerHTML = '<button type="button" class="cta-btn" disabled>판매 종료</button>';
      return;
    }
    var p = GB.product(g.product_id);
    var ph = phase(g);
    var flag = { soon: ['flag-end', '오픈 예정'], ing: ['flag-ing', '진행 중'], ok: ['flag-ok', '목표 달성'], okEnd: ['flag-end', '마감'], fail: ['flag-end', '목표 미달 마감'] }[ph];

    page.innerHTML =
      '<div class="hero-wrap"><svg class="hero" viewBox="0 0 52 52" role="img" aria-label="' + esc(p.product_name) + ' 상품 이미지">' + (IMG[p.product_id] || IMG_DEFAULT) + '</svg></div>' +
      '<section class="info">' +
        '<div class="flags"><span class="flag flag-goal">목표 달성형 공동구매</span><span class="flag ' + flag[0] + '">' + flag[1] + '</span></div>' +
        '<div class="name">' + esc(p.product_name) + '</div>' +
        '<div class="price">' + num(p.price) + '<small>원</small></div>' +
        '<div class="point-row"><span class="point-bubble">포인트 받기!</span><span class="point-coin" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7A4E00" stroke-width="2"><circle cx="6" cy="12" r="2.5"/><circle cx="17" cy="6" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="M8.3 11l6.4-3.8M8.3 13l6.4 3.8"/></svg></span></div>' +
      '</section>' +
      '<div class="box">' +
        goalBlock(g, ph) +
        '<div class="box-row coupon"><span>상품 할인받고 구매하세요!</span><button type="button" class="btn-black">쿠폰 받기</button></div>' +
        '<div class="box-row"><b class="box-title">회원 또는 APP 이용시 혜택</b><ul class="dots">' +
          '<li>신규 회원 가입시 <b>2,000 포인트 지급</b></li>' +
          '<li>1,000원 이상 구매시 배송완료 1일 후 <b>10% 포인트 지급</b>, APP에서 구매시 <b>1% 추가 지급</b></li>' +
          '<li>장바구니에서 1,000,000원 이상 구매시 <b>무료 배송</b></li>' +
        '</ul><button type="button" class="btn-outline">회원가입하기</button></div>' +
        '<div class="box-row"><b class="box-title">배송정보</b><ul class="dots"><li>배송비: 3,000원 (20,000원 이상 무료배송)</li><li>목표 달성으로 주문이 확정된 뒤 발송됩니다.</li></ul></div>' +
      '</div>' +
      mineBlock(g) +
      '<div class="divider"></div>' + howBlock() +
      '<div class="divider"></div>' +
      '<section class="desc"><div class="sec-title">상품 정보</div><div class="desc-img">판매자가 등록한 상품 상세 이미지 영역</div></section>';

    cta.innerHTML = ctaHtml(g, ph);
  }

  function renderSheet() {
    var sh = state.sheet;
    var g = current();
    if (!sh || !g) { sheet.hidden = true; sheet.innerHTML = ''; return; }
    var p = GB.product(g.product_id);
    var ph = phase(g);
    sheet.hidden = false;

    if (sh.step === 'buy') {
      var remain = Math.max(0, g.target_qty - g.participated_qty);
      var manual = GB.MANUAL.indexOf(sh.pay) >= 0;
      sheet.innerHTML = '<form class="sheet" id="buy-form">' +
        '<div class="sheet-head"><b>' + (ph === 'ok' ? '구매하기' : '참여하기') + '</b><button type="button" class="sheet-close" data-action="close-sheet" aria-label="닫기">×</button></div>' +
        (ph === 'ok'
          ? '<div class="sheet-goal ok">목표를 달성했어요. 결제하면 바로 주문이 확정돼요.</div>'
          : '<div class="sheet-goal">목표까지 ' + num(remain) + '개 남았어요. 마감까지 목표를 채우지 못하면 자동 취소되고 전액 환불돼요.</div>') +
        (sh.error ? '<div class="sheet-error">' + esc(sh.error) + '</div>' : '') +
        '<div class="field"><span class="field-label">' + esc(p.product_name) + '</span>' +
          '<div class="qty"><button type="button" data-action="qty" data-d="-1" aria-label="빼기">−</button><input type="number" name="qty" min="1" step="1" value="' + sh.qty + '"><button type="button" data-action="qty" data-d="1" aria-label="더하기">+</button></div></div>' +
        '<div class="field"><span class="field-label">결제 수단</span><div class="pays">' +
          GB.PAY.map(function (m) {
            return '<label class="pay"><input type="radio" name="pay" value="' + m + '"' + (m === sh.pay ? ' checked' : '') + '><span>' + m + '</span></label>';
          }).join('') + '</div>' +
          (manual ? '<p class="pay-note">마감 일시(' + when(g.end_at) + ')까지 입금해야 참여로 인정돼요.</p>' : '') + '</div>' +
        '<div class="total"><span>결제 금액</span><b>' + GB.won(p.price * sh.qty) + '</b></div>' +
        '<p class="agree">목표 미달 시 주문이 자동 취소되고 전액 환불되는 조건을 확인했습니다.</p>' +
        '<button type="submit" class="sheet-btn' + (ph === 'ok' ? ' ok' : '') + '">' + GB.won(p.price * sh.qty) + ' 결제하기</button>' +
      '</form>';
      return;
    }

    // 결제 결과
    var o = GB.order(sh.order);
    var gNow = GB.groupBuy(o.group_buy_id);
    var title, text, ic = '';
    if (o.order_status === OS.WAIT) {
      ic = 'wait'; title = '주문이 접수되었어요';
      text = when(gNow.end_at) + '까지 입금해 주세요.\n입금이 확인되면 참여 수량에 더해져요.';
    } else if (o.order_status === OS.CONF && sh.before === S.ING) {
      ic = 'ok'; title = '목표 달성! 주문이 확정되었어요';
      text = '이번 결제로 목표 수량을 채웠어요.\n주문 확정 알림톡을 보내 드렸어요.';
    } else if (o.order_status === OS.CONF) {
      ic = 'ok'; title = '주문이 확정되었어요';
      text = '이미 목표를 달성해 결제 즉시 확정되었어요.\n주문 확정 알림톡을 보내 드렸어요.';
    } else {
      title = '참여가 완료되었어요';
      text = '목표까지 ' + num(Math.max(0, gNow.target_qty - gNow.participated_qty)) + '개 남았어요.\n목표를 달성하면 주문이 확정되고 알림톡으로 알려 드려요.';
    }
    sheet.innerHTML = '<div class="sheet"><div class="done">' +
      '<span class="done-ic ' + ic + '"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="' + (ic === 'ok' ? '#1E8E3E' : ic === 'wait' ? '#B45309' : '#E8590C') + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg></span>' +
      '<div class="done-title">' + title + '</div><p class="done-text">' + esc(text) + '</p>' +
      '<dl class="facts done-list">' +
        '<div class="fact"><dt>주문번호</dt><dd>' + o.order_id + '</dd></div>' +
        '<div class="fact"><dt>주문 수량</dt><dd>' + o.quantity + '개</dd></div>' +
        '<div class="fact"><dt>결제 금액</dt><dd>' + GB.won(o.amount) + '</dd></div>' +
        '<div class="fact"><dt>결제 수단</dt><dd>' + esc(o.payment_method) + '</dd></div>' +
      '</dl>' +
      '<button type="button" class="sheet-btn ok" data-action="close-sheet">확인</button>' +
    '</div></div>';
  }

  function render() {
    renderTool();
    renderPage();
    renderSheet();
    state.sig = signature();
  }

  /* ---------- 주소 ---------- */

  function fromHash() {
    var m = location.hash.match(/^#\/gb\/(\d+)/);
    if (m) state.gbId = Number(m[1]);
    if (!current()) {
      var first = visible().filter(function (g) { return g.status === S.ING && Date.now() >= g.start_at; })[0] || visible()[0];
      state.gbId = first ? first.group_buy_id : null;
      if (first) history.replaceState(null, '', '#/gb/' + first.group_buy_id);
    }
  }

  function pick(id) {
    state.gbId = id;
    state.sheet = null;
    state.flash = null;
    history.replaceState(null, '', '#/gb/' + id);
    scroller.scrollTop = 0;
    render();
  }

  function run(fn) {
    try { fn(); } catch (e) { state.flash = { text: e.message, error: true }; }
    render();
  }

  /* ---------- 이벤트 ---------- */

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-action]');
    if (!t || t.tagName === 'SELECT') return;
    var a = t.getAttribute('data-action');
    var g = current();

    if (a === 'top') { scroller.scrollTop = 0; return; }
    if (a === 'open-buy') { state.sheet = { step: 'buy', qty: 1, pay: GB.PAY[0], error: null }; renderSheet(); }
    else if (a === 'close-sheet') { state.sheet = null; renderSheet(); }
    else if (a === 'qty') {
      var input = sheet.querySelector('input[name="qty"]');
      state.sheet.qty = Math.max(1, (parseInt(input.value, 10) || 1) + Number(t.getAttribute('data-d')));
      renderSheet();
    }
    else if (a === 'cancel') {
      if (!confirm('주문을 취소할까요?')) return;
      run(function () {
        var o = GB.customerCancel(Number(t.getAttribute('data-id')));
        var pend = pendingRefund(o);
        state.flash = { text: pend ? '주문번호 ' + o.order_id + ' 취소를 요청했습니다. 판매자가 환불한 뒤 취소됩니다.' : '주문번호 ' + o.order_id + '을(를) 취소했습니다.' };
      });
    }
    else if (a === 'deposit' && g) {
      run(function () {
        var ids = myOrders(g).filter(function (o) { return o.order_status === OS.WAIT; }).map(function (o) { return o.order_id; });
        ids.forEach(function (id) { GB.confirmDeposit(id); });
        state.flash = { text: ids.length + '건을 입금 처리했습니다.' };
      });
    }
    else if (a === 'end-now' && g) {
      run(function () {
        GB.endNow(g.group_buy_id);
        state.sheet = null;
        state.flash = { text: '마감 시각을 지금으로 당겼습니다. 결과: ' + GB.groupBuy(g.group_buy_id).status };
      });
    }
    else if (a === 'reset') {
      if (!confirm('샘플 데이터로 되돌릴까요? 어드민 프로토타입 데이터도 함께 초기화됩니다.')) return;
      GB.reset();
      state.sheet = null;
      state.flash = { text: '샘플 데이터로 되돌렸습니다.' };
      state.gbId = null;
      fromHash();
      render();
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    var a = t.getAttribute('data-action');
    if (a === 'pick-gb') pick(Number(t.value));
    else if (a === 'pick-me') { state.me = Number(t.value); state.flash = null; render(); }
    else if (t.name === 'pay' && state.sheet) { state.sheet.pay = t.value; renderSheet(); }
    else if (t.name === 'qty' && state.sheet) { state.sheet.qty = Math.max(1, parseInt(t.value, 10) || 1); renderSheet(); }
  });

  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'buy-form') return;
    e.preventDefault();
    var g = current();
    var sh = state.sheet;
    sh.qty = Math.max(1, parseInt(e.target.querySelector('input[name="qty"]').value, 10) || 1);
    try {
      var before = g.status;
      var o = GB.placeOrder({ group_buy_id: g.group_buy_id, customer_id: state.me, quantity: sh.qty, payment_method: sh.pay });
      state.sheet = { step: 'done', order: o.order_id, before: before };
      state.flash = null;
      render();
    } catch (err) {
      sh.error = err.message;
      renderSheet();
    }
  });

  // 다른 탭(어드민)에서 데이터가 바뀌면 다시 그립니다.
  window.addEventListener('storage', function (e) { if (e.key === GB.KEY) { fromHash(); render(); } });
  window.addEventListener('hashchange', function () { fromHash(); state.sheet = null; render(); });

  // 1초마다 마감을 확인하고 남은 시간을 갱신합니다.
  setInterval(function () {
    GB.processDeadlines();
    if (!current()) fromHash();
    var g = current();
    var phaseChanged = g && page.getAttribute('data-phase') !== phase(g);
    if (signature() !== state.sig || phaseChanged) {
      renderTool();
      renderPage();
      if (state.sheet && state.sheet.step === 'buy') renderSheet();
      state.sig = signature();
    } else {
      Array.prototype.forEach.call(page.querySelectorAll('[data-left]'), function (el) {
        el.textContent = left(Number(el.getAttribute('data-left')));
      });
    }
    if (g) page.setAttribute('data-phase', phase(g));
  }, 1000);

  GB.processDeadlines();
  fromHash();
  render();
  var g0 = current();
  if (g0) page.setAttribute('data-phase', phase(g0));
})();
