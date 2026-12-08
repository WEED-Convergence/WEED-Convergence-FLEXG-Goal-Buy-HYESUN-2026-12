/*
 * 목표 달성형 공동구매 프로토타입 데이터 저장소
 * - 브라우저 localStorage에만 저장합니다.
 * - 테이블 구조는 데이터 구조(ERD), 처리 규칙은 정책서 P-01 ~ P-11을 따릅니다.
 * - 어드민과 샵이 함께 씁니다.
 */
(function () {
  'use strict';

  var KEY = 'goalbuy-prototype-v5';
  var SHOP_NAME = '테스트쇼핑몰';
  var MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;

  var STATUS = { ING: '진행 중', OK: '달성', FAIL: '미달 취소' };
  var OS = { WAIT: '입금 대기', PAID: '결제 완료', CONF: '주문 확정', CANCEL: '취소' };
  var PAY = ['신용카드', '간편결제', '무통장입금', '가상계좌'];
  var MANUAL = ['무통장입금', '가상계좌'];
  var NOTI = { CONF: '주문 확정', CANCEL: '취소·환불' };

  var db = null;

  /* ---------- 저장 ---------- */

  function emptyDb() {
    return {
      seq: { group_buy: 1000, order: 50000, log: 0, notification: 0, refund: 0 },
      sellers: [{ seller_id: 1, seller_name: SHOP_NAME }],
      products: [
        { product_id: 101, seller_id: 1, product_name: '제주 노지 감귤 5kg', price: 19900 },
        { product_id: 102, seller_id: 1, product_name: '완도 활전복 1kg (10~12미)', price: 39000 },
        { product_id: 103, seller_id: 1, product_name: '해남 꿀고구마 3kg', price: 15900 },
        { product_id: 104, seller_id: 1, product_name: '영덕 대게 2kg', price: 59000 },
        { product_id: 105, seller_id: 1, product_name: '고창 수박 1통 (8kg 내외)', price: 24900 }
      ],
      customers: [
        { customer_id: 1, customer_name: '김하늘', phone: '010-1111-2001' },
        { customer_id: 2, customer_name: '이서준', phone: '010-1111-2002' },
        { customer_id: 3, customer_name: '박지우', phone: '010-1111-2003' },
        { customer_id: 4, customer_name: '최도윤', phone: '010-1111-2004' },
        { customer_id: 5, customer_name: '정유나', phone: '010-1111-2005' },
        { customer_id: 6, customer_name: '강시우', phone: '010-1111-2006' },
        { customer_id: 7, customer_name: '윤채원', phone: '010-1111-2007' },
        { customer_id: 8, customer_name: '한지호', phone: '010-1111-2008' }
      ],
      groupBuys: [],
      orders: [],
      statusLogs: [],
      notifications: [],
      refunds: []
    };
  }

  function read() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY)); } catch (e) { raw = null; }
    if (!raw || !raw.groupBuys) {
      db = seed(Date.now());
      write();
    } else {
      db = raw;
    }
    return db;
  }

  function write() {
    localStorage.setItem(KEY, JSON.stringify(db));
  }

  /* 변경 작업은 항상 최신 저장본을 읽고, 바꾸고, 저장합니다. 다른 탭(샵)과 데이터를 맞추기 위해서입니다. */
  function mutate(fn) {
    read();
    var result = fn();
    write();
    return result;
  }

  /* ---------- 조회 도우미 ---------- */

  function nextId(name) { db.seq[name] += 1; return db.seq[name]; }
  function findGroupBuy(id) { return db.groupBuys.filter(function (g) { return g.group_buy_id === id; })[0]; }
  function findOrder(id) { return db.orders.filter(function (o) { return o.order_id === id; })[0]; }
  function findProduct(id) { return db.products.filter(function (p) { return p.product_id === id; })[0]; }
  function findCustomer(id) { return db.customers.filter(function (c) { return c.customer_id === id; })[0]; }
  function ordersOf(gbId) { return db.orders.filter(function (o) { return o.group_buy_id === gbId; }); }
  function isCounted(o) { return o.order_status === OS.PAID || o.order_status === OS.CONF; }

  function fail(msg) { throw new Error(msg); }

  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }

  /* ---------- 내부 처리 ---------- */

  // P-03, P-04: 참여 수량 = 결제 완료(확정 포함) 주문 수량의 합. 입금 대기·취소는 제외
  function recalc(g) {
    g.participated_qty = ordersOf(g.group_buy_id).filter(isCounted)
      .reduce(function (sum, o) { return sum + o.quantity; }, 0);
  }

  // P-05: 상태 확정 + 상태 이력 생성
  function changeStatus(g, to, reason, at) {
    db.statusLogs.push({
      log_id: nextId('log'), group_buy_id: g.group_buy_id,
      from_status: g.status, to_status: to, reason: reason, changed_at: at
    });
    g.status = to;
    g.decided_at = at;
  }

  function template(type, o, refund) {
    var g = findGroupBuy(o.group_buy_id);
    var p = findProduct(g.product_id);
    var c = findCustomer(o.customer_id);
    // 문구는 정책서 "5 알림톡 메시지"와 같습니다.
    var head = '[' + SHOP_NAME + '] ';
    var num = function (n) { return Number(n).toLocaleString('ko-KR'); };
    var d = new Date(g.end_at);
    var p2 = function (n) { return n < 10 ? '0' + n : '' + n; };
    var endText = d.getFullYear() + '.' + p2(d.getMonth() + 1) + '.' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
    if (type === NOTI.CONF) {
      return head + '목표 달성형 공동구매 주문 확정 안내\n\n' + c.customer_name +
        '님, 참여하신 목표 달성형 공동구매가 목표 수량을 달성해 주문이 확정되었습니다.\n\n' +
        '■ 상품: ' + p.product_name + '\n■ 주문 수량: ' + o.quantity + '개\n■ 결제 금액: ' + num(o.amount) + '원\n■ 주문번호: ' + o.order_id +
        '\n\n상품은 준비되는 대로 발송됩니다.';
    }
    var manual = refund && refund.process_type === '판매자 직접 처리';
    var body = head + '목표 달성형 공동구매 취소·환불 안내\n\n' + c.customer_name +
      '님, 참여하신 목표 달성형 공동구매가 마감 시각(' + endText + ')까지 목표 수량에 도달하지 못해 ' +
      (manual ? '주문을 취소하고 전액 환불해 드립니다.' : '주문이 자동 취소되었습니다.') + '\n\n' +
      '■ 상품: ' + p.product_name + '\n■ 주문 수량: ' + o.quantity + '개\n■ 주문번호: ' + o.order_id;
    if (!refund) return body + '\n\n입금 전 주문이라 환불할 금액이 없습니다. 입금하지 않으셔도 됩니다.';
    body += '\n■ 환불 금액: ' + num(refund.amount) + '원 (전액)\n\n';
    return body + (manual
      ? '무통장입금·가상계좌로 결제하신 주문은 판매자가 환불을 처리하며, 환불과 함께 주문이 취소됩니다.'
      : '결제하신 수단으로 전액 환불됩니다.');
  }

  // P-07, P-09: 알림톡 발송 기록
  function notify(o, type, at, refund) {
    var c = findCustomer(o.customer_id);
    db.notifications.push({
      notification_id: nextId('notification'), order_id: o.order_id,
      type: type, sent_at: at, result: '성공',
      receiver: c.customer_name, phone: c.phone,
      content: template(type, o, refund)
    });
  }

  // P-06: 주문 확정 + P-07 알림톡
  function confirmOrder(o, at) {
    o.order_status = OS.CONF;
    o.confirmed_at = at;
    notify(o, NOTI.CONF, at);
  }

  function achieve(g, at) {
    changeStatus(g, STATUS.OK, '목표 수량 도달', at);
    ordersOf(g.group_buy_id).forEach(function (o) {
      if (o.order_status === OS.PAID) confirmOrder(o, at);
    });
  }

  function isManual(o) { return MANUAL.indexOf(o.payment_method) >= 0; }
  function pendingRefundOf(o) {
    return db.refunds.filter(function (r) { return r.order_id === o.order_id && r.status === '처리 대기'; })[0];
  }
  function cancelOrder(o, at, type) {
    o.order_status = OS.CANCEL;
    o.canceled_at = at;
    o.cancel_type = type;
  }

  // P-08, P-12: 결제한 주문의 취소·환불.
  // 카드·간편결제는 바로 취소하고 자동 환불합니다.
  // 입금을 마친 무통장입금·가상계좌는 자동으로 취소하지 않고, 판매자가 환불하면서 취소합니다.
  function refundAndCancel(o, at, type) {
    var manual = isManual(o);
    var r = {
      refund_id: nextId('refund'), order_id: o.order_id, amount: o.amount,
      process_type: manual ? '판매자 직접 처리' : '자동 환불',
      status: manual ? '처리 대기' : '환불 완료',
      cancel_type: type, requested_at: at, refunded_at: manual ? null : at
    };
    db.refunds.push(r);
    if (!manual) cancelOrder(o, at, type);
    return r;
  }

  // P-05, P-08, P-09: 마감 시각까지 미달 → 미달 취소, 참여 주문 취소·환불, 알림톡
  function closeAsFailed(g, at) {
    changeStatus(g, STATUS.FAIL, '마감 시각 미달', at);
    ordersOf(g.group_buy_id).forEach(function (o) {
      if (o.order_status === OS.CANCEL || pendingRefundOf(o)) return;
      var refund = null;
      if (o.order_status === OS.WAIT) cancelOrder(o, at, '미달 자동 취소'); // P-12: 입금 대기는 바로 자동 취소
      else refund = refundAndCancel(o, at, '미달 자동 취소');
      notify(o, NOTI.CANCEL, at, refund);
    });
    // 참여 수량은 마감 시점 값으로 남겨 둡니다.
  }

  // P-12: 달성한 경우에도 마감 때 입금 대기 중인 주문은 자동 취소합니다.
  function cancelWaitingAtDeadline(g) {
    var changed = false;
    ordersOf(g.group_buy_id).forEach(function (o) {
      if (o.order_status === OS.WAIT) { cancelOrder(o, g.end_at, '마감 자동 취소'); changed = true; }
    });
    return changed;
  }

  function pay(o, at) {
    var g = findGroupBuy(o.group_buy_id);
    if (at >= g.end_at) fail('마감 시각 이후에는 결제할 수 없습니다.');
    if (g.status === STATUS.FAIL) fail('미달 취소된 목표 달성형 공동구매입니다.');
    o.order_status = OS.PAID;
    o.paid_at = at;
    recalc(g);
    if (g.status === STATUS.OK) {
      confirmOrder(o, at); // P-06, P-07: 달성 후 결제는 결제 즉시 확정
    } else if (g.participated_qty >= g.target_qty) {
      achieve(g, at); // P-05: 도달 즉시 달성
    }
  }

  function validate(d, isNew, now) {
    var errors = [];
    if (!findProduct(Number(d.product_id))) errors.push('상품을 선택하세요.');
    var t = Number(d.target_qty);
    if (d.target_qty === '' || d.target_qty === null || d.target_qty === undefined) errors.push('목표 수량을 입력하세요.');
    else if (!Number.isInteger(t) || t < 1) errors.push('목표 수량은 1 이상의 정수로 입력하세요.');
    if (!d.start_at || !d.end_at) errors.push('진행 기간을 입력하세요.');
    else if (d.end_at <= d.start_at) errors.push('마감 일시는 시작 일시보다 뒤여야 합니다.');
    else if (isNew && d.end_at <= now) errors.push('마감 일시는 현재 시각보다 뒤여야 합니다.');
    if (errors.length) fail(errors.join('\n'));
  }

  function _createGroupBuy(d, at) {
    var g = {
      group_buy_id: nextId('group_buy'), product_id: Number(d.product_id), seller_id: 1,
      start_at: d.start_at, end_at: d.end_at, target_qty: Number(d.target_qty),
      participated_qty: 0, status: STATUS.ING, decided_at: null, deleted_at: null, created_at: at
    };
    db.groupBuys.push(g);
    return g;
  }

  function _placeOrder(d, at) {
    var g = findGroupBuy(Number(d.group_buy_id));
    if (!g || g.deleted_at) fail('목표 달성형 공동구매를 찾을 수 없습니다.');
    if (g.status === STATUS.FAIL) fail('미달 취소된 목표 달성형 공동구매에는 참여할 수 없습니다.');
    if (at < g.start_at) fail('아직 시작하지 않은 목표 달성형 공동구매입니다.');
    if (at >= g.end_at) fail('마감 시각 이후에는 결제할 수 없습니다.');
    var q = Number(d.quantity);
    if (!Number.isInteger(q) || q < 1) fail('수량은 1 이상의 정수로 입력하세요.');
    if (PAY.indexOf(d.payment_method) < 0) fail('결제 수단을 선택하세요.');
    if (!findCustomer(Number(d.customer_id))) fail('고객을 선택하세요.');
    var p = findProduct(g.product_id);
    var o = {
      order_id: nextId('order'), group_buy_id: g.group_buy_id, customer_id: Number(d.customer_id),
      quantity: q, amount: p.price * q, payment_method: d.payment_method,
      order_status: OS.WAIT, ordered_at: at, paid_at: null, confirmed_at: null,
      canceled_at: null, cancel_type: null
    };
    db.orders.push(o);
    if (MANUAL.indexOf(d.payment_method) < 0) pay(o, at);
    return o;
  }

  function _customerCancel(orderId, at) {
    var o = findOrder(orderId);
    if (!o) fail('주문을 찾을 수 없습니다.');
    if (o.order_status === OS.CANCEL) fail('이미 취소된 주문입니다.');
    if (pendingRefundOf(o)) fail('판매자의 환불·취소를 기다리는 주문입니다.');
    var g = findGroupBuy(o.group_buy_id);
    if (o.order_status === OS.WAIT) cancelOrder(o, at, '고객 취소');
    else refundAndCancel(o, at, '고객 취소');
    // P-03: 취소되면 참여 수량 차감. P-05: 달성 후 취소해도 달성 상태는 유지
    if (g.status !== STATUS.FAIL) recalc(g);
    return o;
  }

  function _processDeadlines(now) {
    var changed = false;
    db.groupBuys.forEach(function (g) {
      if (now < g.end_at) return;
      if (g.status === STATUS.ING) { closeAsFailed(g, g.end_at); changed = true; }
      else if (g.status === STATUS.OK && cancelWaitingAtDeadline(g)) changed = true;
    });
    return changed;
  }

  /* ---------- 샘플 데이터 ---------- */

  function seed(now) {
    db = emptyDb();
    function at(offset) { return now + offset; }
    function order(g, c, q, method, t) {
      return _placeOrder({ group_buy_id: g.group_buy_id, customer_id: c, quantity: q, payment_method: method }, t);
    }

    // 1. 진행 중: 목표 50 중 32 참여, 입금 대기 1건
    var a = _createGroupBuy({ product_id: 101, target_qty: 50, start_at: at(-2 * DAY), end_at: at(1 * DAY + 6 * HOUR) }, at(-2 * DAY - HOUR));
    order(a, 1, 10, '신용카드', at(-46 * HOUR));
    order(a, 2, 6, '간편결제', at(-40 * HOUR));
    order(a, 3, 8, '신용카드', at(-30 * HOUR));
    order(a, 4, 5, '신용카드', at(-20 * HOUR));
    order(a, 5, 3, '간편결제', at(-6 * HOUR));
    order(a, 6, 3, '무통장입금', at(-2 * HOUR));

    // 2. 달성: 목표 20 도달, 달성 후 결제 1건, 달성 후 고객 취소 1건
    var b = _createGroupBuy({ product_id: 102, target_qty: 20, start_at: at(-3 * DAY), end_at: at(2 * DAY) }, at(-3 * DAY - HOUR));
    order(b, 1, 6, '신용카드', at(-70 * HOUR));
    order(b, 7, 5, '간편결제', at(-60 * HOUR));
    var bCancel = order(b, 2, 4, '신용카드', at(-50 * HOUR));
    order(b, 8, 5, '신용카드', at(-30 * HOUR)); // 여기서 20 도달 → 달성
    order(b, 3, 2, '간편결제', at(-10 * HOUR)); // 달성 후 결제 → 즉시 확정
    _customerCancel(bCancel.order_id, at(-5 * HOUR)); // 달성 상태 유지

    // 3. 미달 취소: 마감 지남, 카드·가상계좌 결제, 입금 대기 1건
    var c = _createGroupBuy({ product_id: 104, target_qty: 30, start_at: at(-5 * DAY), end_at: at(-1 * DAY) }, at(-5 * DAY - HOUR));
    order(c, 4, 4, '신용카드', at(-4 * DAY));
    var cv = order(c, 5, 5, '가상계좌', at(-3 * DAY));
    pay(cv, at(-3 * DAY + 2 * HOUR));
    order(c, 6, 3, '간편결제', at(-2 * DAY));
    order(c, 7, 2, '무통장입금', at(-1 * DAY - 3 * HOUR));
    _processDeadlines(now);

    // 4. 진행 중, 마감 5분 전: 목표 15 중 9 참여 → 그대로 두면 곧 미달 취소
    var d = _createGroupBuy({ product_id: 103, target_qty: 15, start_at: at(-1 * DAY), end_at: at(5 * MIN) }, at(-1 * DAY - HOUR));
    order(d, 2, 4, '신용카드', at(-20 * HOUR));
    order(d, 8, 5, '간편결제', at(-3 * HOUR));

    // 6. 지난 회차들: 페이지 확인용으로 달성·미달 취소 이력을 쌓아 둡니다.
    var history = [
      [101, 30, 30, true], [102, 15, 9, false], [103, 20, 20, true], [104, 25, 25, true],
      [105, 30, 12, false], [101, 40, 40, true], [102, 20, 20, true], [103, 30, 18, false],
      [104, 15, 15, true], [105, 20, 20, true], [101, 25, 10, false], [102, 30, 30, true],
      [103, 10, 10, true], [104, 40, 22, false], [105, 25, 25, true], [101, 20, 20, true]
    ];
    history.forEach(function (h, i) {
      var startAt = at(-(60 - i * 3) * DAY), endAt = startAt + 2 * DAY;
      var g = _createGroupBuy({ product_id: h[0], target_qty: h[1], start_at: startAt, end_at: endAt }, startAt - HOUR);
      var left = h[2], step = 0;
      while (left > 0) {
        var q = Math.min(left, 3 + (i + step) % 4);
        order(g, 1 + (i + step) % 8, q, (i + step) % 3 === 0 ? '간편결제' : '신용카드', startAt + (step + 1) * 2 * HOUR);
        left -= q; step += 1;
      }
      _processDeadlines(now);
    });

    // 7. 달성 후 마감, 입금 대기 가상계좌 1건 → 판매자가 직접 취소
    var h = _createGroupBuy({ product_id: 103, target_qty: 10, start_at: at(-4 * DAY), end_at: at(-2 * HOUR) }, at(-4 * DAY - HOUR));
    order(h, 3, 6, '신용카드', at(-3 * DAY));
    order(h, 5, 4, '간편결제', at(-2 * DAY)); // 달성
    order(h, 7, 2, '가상계좌', at(-5 * HOUR)); // 마감까지 입금 안 함
    _processDeadlines(now);

    // 5. 진행 중, 참여 주문 없음 → 수정·삭제 가능
    _createGroupBuy({ product_id: 105, target_qty: 40, start_at: at(-10 * MIN), end_at: at(3 * DAY) }, at(-15 * MIN));

    return db;
  }

  /* ---------- 공개 API ---------- */

  window.GB = {
    KEY: KEY, SHOP_NAME: SHOP_NAME, STATUS: STATUS, OS: OS, PAY: PAY, MANUAL: MANUAL, NOTI: NOTI,

    get: function () { return read(); },
    won: won,
    product: function (id) { read(); return findProduct(id); },
    customer: function (id) { read(); return findCustomer(id); },
    groupBuy: function (id) { read(); return findGroupBuy(id); },
    order: function (id) { read(); return findOrder(id); },
    ordersOf: function (id) { read(); return ordersOf(id); },
    hasOrders: function (id) { read(); return ordersOf(id).length > 0; },

    // P-01
    createGroupBuy: function (d) {
      return mutate(function () {
        var now = Date.now();
        validate(d, true, now);
        return _createGroupBuy(d, now);
      });
    },

    // P-02: 참여 주문이 1건이라도 있으면 목표 수량·진행 기간 변경 불가
    updateGroupBuy: function (id, d) {
      return mutate(function () {
        var g = findGroupBuy(id);
        if (!g) fail('목표 달성형 공동구매를 찾을 수 없습니다.');
        if (ordersOf(id).length) fail('참여 주문이 있어 목표 수량과 진행 기간을 변경할 수 없습니다.');
        if (g.status !== STATUS.ING) fail('확정된 목표 달성형 공동구매는 변경할 수 없습니다.');
        validate(d, true, Date.now());
        g.product_id = Number(d.product_id);
        g.target_qty = Number(d.target_qty);
        g.start_at = d.start_at;
        g.end_at = d.end_at;
        return g;
      });
    },

    // P-11
    deleteGroupBuy: function (id) {
      return mutate(function () {
        var g = findGroupBuy(id);
        if (!g) fail('목표 달성형 공동구매를 찾을 수 없습니다.');
        if (g.status === STATUS.ING) {
          if (ordersOf(id).length) fail('진행 중에 참여 주문이 있어 삭제할 수 없습니다.');
          db.groupBuys = db.groupBuys.filter(function (x) { return x !== g; });
          return 'deleted';
        }
        g.deleted_at = Date.now();
        return 'hidden';
      });
    },

    restoreGroupBuy: function (id) {
      return mutate(function () { var g = findGroupBuy(id); if (g) g.deleted_at = null; return g; });
    },

    placeOrder: function (d) { return mutate(function () { _processDeadlines(Date.now()); return _placeOrder(d, Date.now()); }); },

    confirmDeposit: function (orderId) {
      return mutate(function () {
        _processDeadlines(Date.now());
        var o = findOrder(orderId);
        if (!o || o.order_status !== OS.WAIT) fail('입금 대기 주문이 아닙니다.');
        pay(o, Date.now());
        return o;
      });
    },

    customerCancel: function (orderId) { return mutate(function () { return _customerCancel(orderId, Date.now()); }); },

    // P-08, P-12: 판매자가 무통장입금·가상계좌 주문을 환불하면서 취소합니다.
    completeRefund: function (refundId) {
      return mutate(function () {
        var r = db.refunds.filter(function (x) { return x.refund_id === refundId; })[0];
        if (!r || r.status !== '처리 대기') fail('환불·취소 대기 중인 주문이 아닙니다.');
        var now = Date.now();
        r.status = '환불 완료';
        r.refunded_at = now;
        var o = findOrder(r.order_id);
        if (o.order_status !== OS.CANCEL) cancelOrder(o, now, r.cancel_type);
        var g = findGroupBuy(o.group_buy_id);
        if (g.status !== STATUS.FAIL) recalc(g);
        return r;
      });
    },

    processDeadlines: function () {
      read();
      var changed = _processDeadlines(Date.now());
      if (changed) write();
      return changed;
    },

    // 테스트 도구: 마감 시각을 지금으로 당겨 마감 처리를 바로 확인합니다.
    endNow: function (id) {
      return mutate(function () {
        var g = findGroupBuy(id);
        if (!g || g.status !== STATUS.ING) fail('진행 중인 목표 달성형 공동구매가 아닙니다.');
        var now = Date.now();
        if (g.start_at > now) g.start_at = now - 1;
        g.end_at = now;
        _processDeadlines(now);
        return g;
      });
    },

    reset: function () {
      db = seed(Date.now());
      write();
      return db;
    }
  };
})();
