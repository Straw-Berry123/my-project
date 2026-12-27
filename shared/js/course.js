/* 微课：目录、讲解卡与学习进度，各仪器共用。页面中需有 #bCourse 按钮、#card 讲解卡和 #course 对话框。
 * 每讲依次为提问（ask）、演示（steps）、动手（task）、自测（quiz）与小结（sum）；可选 fx 公式、mask 遮住答案。
 * 选项：title、lead 为目录标题与导语，course = { book, units: [{ name, src, lessons }] }，key 为进度的存储名；
 * onPage(now) 按 now.st 布置仪器，自测页的 st 为空，沿用动手页留下的状态；onAnswer(now) 答题之后；onEnd(now) 退出之后。 */
(function () {
  const SEM = (window.SEM = window.SEM || {}), $ = (id) => document.getElementById(id);
  const KIND = { ask: '提问', step: '演示', task: '动手', quiz: '自测' }, ABC = 'ABCD';

  class Course {
    constructor(opt) {
      Object.assign(this, { onAnswer() {}, onEnd() {} }, opt); this.now = null; this.learnt = new Set();
      this.lessons = this.course.units.flatMap((u, i) => u.lessons.map((l, k) => Object.assign(l, { id: `${i + 1}.${k + 1}`, unit: u })));
      try { for (const k of JSON.parse(localStorage.getItem(this.key) || '[]')) this.learnt.add(k); } catch { /* 无法读写本地存储时，只在本次打开期间记住进度 */ }
      $('bCourse').onclick = () => this.open();
      $('card').addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && this.now) this.act(b.dataset.a, +b.dataset.k); });
      $('course').addEventListener('click', (e) => { const d = $('course'), b = e.target.closest('[data-l],.close'); if (e.target === d || (b && b.matches('.close'))) d.close(); else if (b) { d.close(); this.go(+b.dataset.l, 0); } });
      addEventListener('hashchange', () => this.jump());
    }

    /* 直达链接：#2.3 打开该讲，#course 打开目录 */
    jump() { const h = decodeURIComponent(location.hash.slice(1)), i = this.lessons.findIndex((l) => l.id === h); if (i >= 0) { $('course').close(); this.go(i, 0); } else if (h === 'course') this.open(); }

    pages(L) { return ['ask', ...L.steps.map(() => 'step'), 'task', 'quiz']; }

    open() {
      const { learnt, lessons, course } = this, d = $('course'), next = lessons.findIndex((l) => !learnt.has(l.id)), N = lessons[next]; let i = 0;
      d.innerHTML = `<header><div><h2 id="courseTitle">${this.title}</h2><p>${this.lead}</p></div>${N ? `<button type="button" class="go" data-l="${next}">${learnt.size ? '继续' : '开始'} ${N.id}</button>` : ''}<button type="button" class="close">关闭</button></header>
        <div class="toc">${course.units.map((u, k) => `<section><h3>${'一二三四五六七八'[k]}、${u.name}<small>${u.src}</small></h3><ol>${u.lessons.map((l) => `<li><button type="button" data-l="${i++}" class="${learnt.has(l.id) ? 'done' : ''}"><span>${l.id}</span><b>${l.name}</b><i></i><em>${learnt.has(l.id) ? '已学' : l.steps.length + 3 + ' 页'}</em></button></li>`).join('')}</ol></section>`).join('')}</div><footer>${course.book}</footer>`;
      if (!d.open) d.showModal();
    }

    act(a, k) {
      const { i, s, L } = this.now;
      if (a === 'toc') this.open(); else if (a === 'end') this.end(); else if (a === 'prev') this.go(i, s - 1); else if (a === 'pick') this.answer(k);
      else if (a === 'next') { if (s + 1 < this.pages(L).length) this.go(i, s + 1); else if (this.lessons[i + 1]) this.go(i + 1, 0); else { this.end(); this.open(); } }
    }

    /* 第 i 讲第 s 页。提问页使用第一步演示的状态 */
    go(i, s) {
      const L = this.lessons[i], pg = this.pages(L), kind = pg[s], Q = L.quiz, last = i === this.lessons.length - 1;
      const st = kind === 'step' ? L.steps[s - 1] : kind === 'task' ? L.task : kind === 'ask' ? L.steps[0] : null;
      this.now = { i, s, L, kind, st, key: `${i}.${s}`, ok: false, pick: 0 };
      $('bCourse').lastElementChild.textContent = `教程 ${L.id}`; $('bCourse').setAttribute('aria-pressed', 'true');
      const body = kind === 'ask' ? `<h3>${L.name}</h3><p>${L.ask}</p>${L.fx ? `<div class="fx">${L.fx}</div>` : ''}`
        : kind === 'quiz' ? `<h3>${Q.q}</h3><div class="opts">${Q.a.map((t, k) => `<button type="button" data-a="pick" data-k="${k}"><span>${ABC[k]}</span>${t}</button>`).join('')}</div><div class="res"></div>`
        : `<h3>${st.title}</h3><p>${st.text}</p>${kind === 'task' ? '<p class="res"></p>' : ''}`;
      const c = $('card'); c.hidden = false; c.className = kind;
      c.innerHTML = `<div class="hd"><button type="button" data-a="toc" title="回到目录">${kind === 'ask' ? `${L.unit.name} ${L.id}` : `${L.id} ${L.name}`}</button><button type="button" data-a="end" aria-label="退出教程" title="退出教程">✕</button></div>${body}<footer><span class="dots" role="img" aria-label="第 ${s + 1} 页，共 ${pg.length} 页">${pg.map((_, k) => `<i class="${k <= s ? 'on' : ''}"></i>`).join('')}</span><span class="kind">${KIND[kind]}</span>${s ? '<button type="button" data-a="prev">上一页</button>' : ''}<button type="button" class="go" data-a="next">${kind === 'quiz' ? (last ? '完成' : '下一讲') : kind === 'task' ? '跳过' : '下一页'}</button></footer>`;
      c.scrollTop = 0; this.onPage(this.now);
    }

    /* 动手页：由各仪器在读数稳定后调用，c 为该仪器提供的读数 */
    check(c) {
      const n = this.now; if (!n || n.kind !== 'task' || n.ok || !n.L.task.test(c)) return;
      n.ok = true; const q = $('card'); q.classList.add('ok'); q.querySelector('.res').innerHTML = n.L.task.done; q.querySelector('.go').textContent = '下一页';
    }

    answer(k) {
      const n = this.now; if (n.pick) return; const { L } = n, Q = L.quiz, c = $('card'); n.pick = k + 1; this.learnt.add(L.id);
      try { localStorage.setItem(this.key, JSON.stringify([...this.learnt])); } catch { /* 同上 */ }
      c.querySelectorAll('.opts button').forEach((b, i) => { b.disabled = true; if (i === Q.k) b.classList.add('yes'); else if (i === k) b.classList.add('no'); });
      c.querySelector('.res').innerHTML = `<p><em>${k === Q.k ? '答对了。' : `应选 ${ABC[Q.k]}。`}</em>${Q.why}</p><h4>本讲小结</h4><ul>${L.sum.map((t) => `<li>${t}</li>`).join('')}</ul>`; this.onAnswer(n);
    }

    end() {
      const n = this.now; if (!n) return; this.now = null; $('card').hidden = true;
      $('bCourse').lastElementChild.textContent = '教程'; $('bCourse').setAttribute('aria-pressed', 'false'); this.onEnd(n);
    }
  }
  SEM.Course = Course;
})();
