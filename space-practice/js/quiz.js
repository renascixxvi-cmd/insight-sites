/* 공간 미감 연습실 — 색 조합 퀴즈 */
window.SP = window.SP || {};
(function () {
  const st = { i: 0, right: 0, done: 0, answered: false, flip: [] };
  const build = (q, side) => Object.assign({}, SP.PRESETS[q.base].s, q[side]);

  function render() {
    const q = SP.QUIZ[st.i], f = st.flip[st.i];
    const L = f ? 'b' : 'a', R = f ? 'a' : 'b';
    document.getElementById('qNum').textContent = `${st.i + 1} / ${SP.QUIZ.length}`;
    document.getElementById('qText').textContent = q.q;
    document.getElementById('qScore').textContent = `맞힌 문제 ${st.right} / 푼 문제 ${st.done}`;
    [['qA', L, '왼쪽'], ['qB', R, '오른쪽']].forEach(([id, side, label]) => {
      const el = document.getElementById(id), s = build(q, side), a = SP.color.analyze(s);
      const mark = st.answered ? (side === q.good ? '<em class="ok">더 조화로워요</em>' : '<em class="no">아쉬워요</em>') + `<small>분석 점수 ${a.score}</small>` : `<em>${label} 방 고르기</em>`;
      el.innerHTML = SP.color.roomSVG(s, 'q' + id) + `<span class="qcap">${mark}</span>`;
      el.dataset.side = side;
      el.disabled = st.answered;
      el.classList.toggle('win', st.answered && side === q.good);
    });
    const w = document.getElementById('qWhy');
    w.hidden = !st.answered;
    w.textContent = st.answered ? q.why : '';
    document.getElementById('qNext').hidden = !st.answered;
    document.getElementById('qNext').textContent = st.i === SP.QUIZ.length - 1 ? '처음부터 다시' : '다음 문제';
  }
  function pick(side) {
    if (st.answered) return;
    st.answered = true; st.done++;
    if (side === SP.QUIZ[st.i].good) st.right++;
    render();
  }
  function next() {
    if (st.i === SP.QUIZ.length - 1) { st.i = 0; st.right = 0; st.done = 0; shuffle(); }
    else st.i++;
    st.answered = false; render();
  }
  function shuffle() { st.flip = SP.QUIZ.map(() => Math.random() < 0.5); }
  function init() {
    shuffle();
    ['qA', 'qB'].forEach(id => document.getElementById(id).addEventListener('click', e => pick(e.currentTarget.dataset.side)));
    document.getElementById('qNext').onclick = next;
    render();
  }
  SP.quiz = { init, st, render };
})();
