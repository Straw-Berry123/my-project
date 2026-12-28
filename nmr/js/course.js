/* 教程：八个单元、三十九讲微课。每讲依次是提问（ask）、演示（steps）、动手（task）、自测（quiz）与小结（sum）。
 * 编排、讲解与例子均为自撰，数值由本软件的引擎算出，由 tests/course.html 逐讲核对。
 * 每页：set 为采集参数（off 为匀场偏移），proc 为处理参数，mode 为 H | C | dept | fid（默认 H），view 为三维视角，tab 为数据处理页，page 为控制台中间一组的页码，
 * zoom 为显示范围，vs 为纵向放大，sel 为选中的基团代号，hot 为选中的峰位，refs 为对照谱 [[说明, 参数改动]]，o 与 tog 为谱图与三维的显示选项。
 * task.test(c) 判断是否做到，c 由 main.js 的 readout() 给出；task.sol(x) 是一组能通过的操作，供测试使用。 */
(function () {
  const N = window.NMR, fr = (a, b) => `<span class="fr"><span>${a}</span><span>${b}</span></span>`, sq = (a) => `<span class="sq">√<span>${a}</span></span>`, gap = '<span class="gap"></span>', i = (t) => `<i class="v">${t}</i>`;
  const sg = (t) => `<span class="sg">${t}</span>`, rf = (t) => `<span class="rf">${t}</span>`, b0 = (t) => `<span class="b0">${t}</span>`, it = (t) => `<span class="int">${t}</span>`, H = '¹H', C = '¹³C';
  const near = (a, b, d) => Math.abs(a - b) <= d, is = (c, id) => c.P.sample === id, area = (c, x) => { const r = c.region(x); return r ? r.I * c.A.s : NaN; };

  N.course = {
    book: '单元与讲次由本软件自行编排，覆盖仪器分析课程中核磁共振一章的常见内容。讲解、例子和数值均为自撰并由模型计算，用来理解规律，不能当作实验数据。',
    units: [
      { name: '信号从哪里来', src: '共振、脉冲、自由感应衰减与采样', lessons: [
        { name: '共振频率与磁场',
          ask: '人们说“400 兆的核磁”，400 兆指的是什么？同一台仪器测碳谱时，还是 400 兆吗？',
          fx: `${i('ν')} = ${fr(i('γ'), '2π')} ${i('B')}<sub>0</sub><small>γ 为磁旋比，每种原子核各不相同</small>`,
          steps: [
            { title: '400 MHz 对应 9.39 T', view: 'magnet', set: { sample: 'etoh' }, text: `${b0('超导线圈')}浸在 4.2 K 的液氦里，电流没有损耗地一直流着，在中心产生 <em>9.39 T</em> 的磁场。氢核在这个磁场里的共振频率是 400 MHz，所以仪器以氢的频率命名。` },
            { title: '换成碳，频率只有四分之一', mode: 'C', view: 'magnet', set: { sample: 'etoh' }, text: `磁场没有变，${C} 的磁旋比约为 ${H} 的四分之一，共振频率是 <em>100.6 MHz</em>。两种核的频率相差很远，测氢时收不到碳的信号。` },
            { title: '两个能级只差一点点', view: 'bloch', set: { sample: 'etoh' }, text: '氢核在磁场中有两个能级。400 MHz、25 °C 时，每一百万个氢核里，低能级只比高能级多约 <em>32 个</em>。仪器测到的全部信号都来自这点差额，因此核磁共振的灵敏度天生不高。' }],
          task: { title: '让碳的共振频率超过 200 MHz', mode: 'C', view: 'magnet', set: { sample: 'etoh' }, text: '在“磁场”里换一台仪器，看左下方的频率读数。', test: (c) => c.P.nuc === 'C' && N.sfo(c.P, 'C') > 200, sol: (x) => x.user({ B: 800 }), done: '800 MHz 的仪器磁场为 18.8 T，碳的频率是 201.2 MHz。磁场加倍，频率加倍，能级差额也加倍。' },
          quiz: { q: '“600 兆核磁”测碳谱时，工作频率约为多少？', a: ['600 MHz', '300 MHz', '151 MHz'], k: 2, why: '仪器以氢的频率命名。碳的频率约为氢的 25.1%，600 MHz 仪器上是 150.9 MHz。' },
          sum: ['共振频率与磁场成正比，比例由磁旋比决定。', '仪器的“兆数”指氢的共振频率。', '两个能级的核数只差百万分之几十，灵敏度因此不高。'] },

        { name: '脉冲与磁化矢量',
          ask: '磁化矢量平时沿着磁场，接收线圈感觉不到它。怎样才能让它发出信号？',
          fx: `${i('M')}<sub>xy</sub> = ${i('M')}<sub>0</sub> sin${i('θ')}<small>θ 为脉冲角</small>`,
          steps: [
            { title: '推倒 30°', view: 'bloch', set: { sample: 'line', d1: 60, fa: 30 }, text: `大量核磁矩的总和叫磁化矢量，用${sg('青色箭头')}表示。${rf('射频脉冲')}持续几微秒，把它从 z′ 推向水平面。只有落在水平面上的那部分会在线圈里感应出电流，30° 时是全长的一半。` },
            { title: '90°：信号最大', view: 'bloch', set: { sample: 'line', d1: 60, fa: 90 }, refs: [['30° 脉冲', { fa: 30 }]], text: '脉冲延长到 10 微秒，磁化矢量整个倒在水平面上，峰高是 30° 时的 <em>两倍</em>。' },
            { title: '180°：信号消失', view: 'bloch', set: { sample: 'line', d1: 60, fa: 180 }, refs: [['90° 脉冲', { fa: 90 }]], text: '再延长一倍，磁化矢量翻到下方。它的长度没有变，水平分量却几乎为零，谱上只剩一点残迹。' }],
          task: { title: '再让信号消失一次', view: 'bloch', set: { sample: 'line', d1: 60, fa: 200 }, text: '继续增大脉冲角，找到下一个使峰消失的角度。经过 270° 时留意峰的方向。', test: (c) => c.P.fa >= 355, sol: (x) => x.user({ fa: 360 }), done: '360° 时磁化矢量转了一整圈，回到原处。实验上就用 360° 的零点来测定 90° 脉冲的长度：找到零点对应的时间，除以 4。' },
          quiz: { q: '90° 脉冲为 10 微秒。改用 5 微秒，信号是最大值的多少？', a: ['25%', '50%', '71%'], k: 2, why: '5 微秒对应 45°，sin45° = 0.71。信号随脉冲角按正弦变化，不是按比例变化。' },
          sum: ['脉冲把磁化矢量推向水平面。', '信号与脉冲角的正弦成正比，90° 时最大。', '180° 与 360° 时信号为零。'] },

        { name: '从自由感应衰减到谱图',
          ask: '仪器接收到的只是一条随时间起伏的曲线，谱图上的一个个峰是怎样来的？',
          steps: [
            { title: '一种氢，一个频率', mode: 'fid', set: { sample: 'line' }, zoom: [0, 0.05], text: '脉冲停止后，磁化矢量在水平面上旋转，线圈里出现振荡的电流，这叫<em>自由感应衰减</em>，简称 FID。氯仿只有一种氢，它与载频相差约 808 Hz，曲线主要是这一个频率。' },
            { title: '几种氢，几个频率相加', mode: 'fid', set: { sample: 'etoh' }, zoom: [0, 1.2], text: `乙醇有三种氢，频率各不相同。几个振动时而同相、时而反相，曲线便一鼓一缩。${it('虚线')}是数据处理时要乘上的窗函数。` },
            { title: '傅里叶变换把频率分开', mode: 'H', view: 'bloch', set: { sample: 'etoh' }, text: '傅里叶变换算出曲线里含有哪些频率、各有多强，就得到谱图。原来混在一起的振动，各自成为一个峰。衰减越慢，峰越窄。' }],
          task: { title: '看清最初 20 毫秒', mode: 'fid', set: { sample: 'etoh' }, text: '在 FID 上滚动滚轮放大，使显示的时间范围不超过 <em>0.02 s</em>，并停在开头。', test: (c) => c.mode === 'fid' && c.width <= 0.0205 && c.v[0] < 0.004, sol: (x) => x.plot.window(0, 0.018), done: '可以看到一次次完整的振荡。最初一段信号最强，决定峰的总面积；尾部信号弱，却决定峰能分得多细。' },
          quiz: { q: 'FID 衰减得越快，谱图上的峰会怎样？', a: ['越窄', '越宽', '位置移动'], k: 1, why: '信号持续的时间短，频率就定不准，峰因此变宽。半高宽等于 1/(πT₂*)。' },
          sum: ['FID 是各种氢的振荡信号之和。', '傅里叶变换把时间信号变成频率谱。', '衰减快则峰宽，衰减慢则峰窄。'] },

        { name: '谱宽与折叠',
          ask: '布洛芬的羧基氢在 11.4 ppm。如果只采 2 到 10 ppm，这个峰会不见，还是会跑到别处？',
          fx: `${i('Δt')} = ${fr('1', 'SW')}<small>Δt 为采样间隔，SW 为谱宽（Hz）</small>`,
          steps: [
            { title: '谱宽足够', page: 1, view: 'molecule', set: { sample: 'ibu', sw: 20 }, sel: 'h', text: '谱宽 20 ppm，即 8000 Hz，每 125 微秒采一个点。所有的峰都在范围之内，羧基氢是 11.4 ppm 处的宽峰。' },
            { title: '谱宽太窄：信号折叠', page: 1, view: 'molecule', set: { sample: 'ibu', sw: 8, o1p: 6, df: false }, text: '谱宽减到 8 ppm，采样间隔变长，跟不上高频振荡。范围之外的信号会<em>折叠</em>到错误的位置：0.90 ppm 的甲基出现在 8.90 ppm，1.50 ppm 的甲基出现在 9.50 ppm。' },
            { title: '数字滤波', page: 1, view: 'molecule', set: { sample: 'ibu', sw: 8, o1p: 6, df: true }, text: '现代仪器先以高得多的速度采样，再用数字滤波滤掉范围之外的信号。假峰没有了，但是羧基和甲基的峰也<em>一同消失</em>，谱图看上去很正常，更容易让人漏掉它们。' }],
          task: { title: '用最小的谱宽收全所有的峰', page: 1, view: 'molecule', set: { sample: 'ibu', sw: 8, o1p: 6 }, text: '布洛芬的峰从 0.90 到 11.4 ppm。在“谱宽”里选一个刚好够用的值，载频保持 6 ppm。', test: (c) => is(c, 'ibu') && c.P.sw === 12 && c.P.o1p === 6 && c.peak(11.4, 0.1) && c.peak(0.9, 0.03), sol: (x) => x.user({ sw: 12 }), done: '12 ppm 刚好覆盖 0 到 12 ppm。实际工作中两侧要多留一些，氢谱常用 16 到 20 ppm。' },
          quiz: { q: '折叠峰怎样识别？', a: ['改变谱宽或载频，它的位置会跟着变', '它总是负峰', '它的积分总是零'], k: 0, why: '真实峰的位移不随谱宽改变，折叠峰会移动。' },
          sum: ['谱宽决定能正确测出的频率范围。', '范围之外的信号会折叠成假峰。', '数字滤波能除去折叠峰，也会让真实的峰消失。'] },

        { name: '采样时间与分辨率',
          ask: '乙醇甲基的三重峰，相邻两条线只差 7 Hz。采多久的信号，才能把它们分开？',
          fx: `分辨率 ≈ ${fr('1', 'AQ')}<small>AQ 为采样时间</small>`,
          steps: [
            { title: '只采 0.1 秒', view: 'bloch', set: { sample: 'etoh', aq: 0.1 }, proc: { win: 'none' }, zoom: [1.05, 1.45], text: '分辨率约 10 Hz，三条线并成一团。信号还很强时就停止采样，峰的两侧出现<em>一圈圈摆动</em>。' },
            { title: '采 1 秒', view: 'bloch', set: { sample: 'etoh', aq: 1 }, proc: { win: 'none' }, zoom: [1.05, 1.45], text: '分辨率约 1 Hz，7 Hz 的裂分完全分开。峰脚仍有摆动，因为 1 秒时信号没有衰减完。' },
            { title: '采 4 秒', view: 'bloch', set: { sample: 'etoh', aq: 4 }, proc: { win: 'em', lb: 0.3 }, zoom: [1.05, 1.45], text: '信号基本衰减完，再加一点指数窗，摆动消失。继续延长不会更好：后面只剩噪声，还白白占用时间。' }],
          task: { title: '分开 2 Hz 以内的裂分', mode: 'H', set: { sample: 'vac', aq: 0.2 }, zoom: [4.45, 5.0], text: '乙酸乙烯酯的同碳耦合只有 1.6 Hz。延长采样时间，使 4.56 ppm 处的峰显出 <em>4 条线</em>。', test: (c) => { const r = c.region(4.56); return is(c, 'vac') && c.P.aq >= 1 && r && r.pk.filter((p) => p.h > 0.3 * r.top).length === 4; }, sol: (x) => x.user({ aq: 4 }), done: '要分开相距 1.6 Hz 的两条线，采样时间至少要 1/1.6 ≈ 0.6 s，实际取 2 至 4 s。' },
          quiz: { q: '填零可以代替延长采样时间吗？', a: ['可以，效果相同', '不能，它只让曲线更平滑', '可以，而且更好'], k: 1, why: '填零只是在已有数据之间补出更密的点，没有带来新的信息。' },
          sum: ['分辨率约为采样时间的倒数。', '过早停止采样，峰脚会出现摆动。', '氢谱通常采 2 至 4 秒。'] }] },

      { name: '得到一张好谱', src: '匀场、信噪比、弛豫与数据处理', lessons: [
        { name: '锁场与匀场',
          ask: '同一个试样，昨天的峰又细又高，今天又矮又胖，积分却没有变。问题出在哪里？',
          steps: [
            { title: '磁场不匀，谱线变宽', view: 'probe', tab: 'shim', set: { sample: 'line', off: { z1: 15 } }, zoom: [7.85, 8.2], text: '看左图液柱的颜色：上端与下端的磁场不同，各处的氢以略微不同的频率共振，谱线摊开成 13 Hz 宽。面积不变，高度只剩原来的一小部分。' },
            { title: '逐个调节线圈', view: 'probe', tab: 'shim', set: { sample: 'line', off: { z2: 12 } }, zoom: [7.85, 8.2], text: '每个匀场线圈产生一种形状的磁场，用来抵消相应的不均匀。Z1 是上下倾斜；Z2 是中间与两端之差，调偏后峰的<em>一侧拖出肩膀</em>。' },
            { title: '用锁场电平判断', view: 'probe', tab: 'shim', set: { sample: 'line' }, zoom: [7.85, 8.2], text: `仪器同时测量溶剂里氘的信号，一是盯住磁场的漂移，叫<em>锁场</em>；二是用它的高度指示均匀程度。调到${b0('锁场电平')}最高，半高宽降到 <em>0.29 Hz</em>。` }],
          task: { title: '亲手匀场', view: 'probe', tab: 'shim', set: { sample: 'etoac', off: { z1: -14, z2: 9 } }, text: '转动 Z1 和 Z2，使锁场电平超过 <em>90</em>。先调 Z1 到最高，再调 Z2，然后回头再调一遍。', test: (c) => is(c, 'etoac') && c.lock > 90, sol: (x) => { const b = N.best('etoac'); x.user({ z1: b.z1, z2: b.z2 }); }, done: '几个线圈会互相影响，要反复调几遍。“自动匀场”按钮做的就是同一件事。' },
          quiz: { q: '匀场变差时，下列哪一项不变？', a: ['峰高', '积分面积', '半高宽'], k: 1, why: '氢的数目没有变，只是信号分散到更宽的范围，所以面积不变。' },
          sum: ['磁场不均匀使谱线变宽、变矮，面积不变。', '锁场电平越高，磁场越均匀。', '锁场用氘信号补偿磁场漂移，所以要用氘代溶剂。'] },

        { name: '累加与信噪比',
          ask: '信号太弱，扫描 4 次看不清，扫描 16 次会清楚几倍？',
          fx: `信噪比 ∝ ${sq('NS')}`,
          steps: [
            { title: '扫描 1 次', view: 'probe', set: { sample: 'sensH', ns: 1 }, proc: { lb: 1 }, zoom: [2.4, 2.9], vs: 6, text: '0.1% 乙苯是检验氢谱灵敏度的标准样。只看 2.65 ppm 的四重峰，扫描 1 次时信噪比约为 <em>480</em>。' },
            { title: '扫描 16 次', view: 'probe', set: { sample: 'sensH', ns: 16 }, proc: { lb: 1 }, zoom: [2.4, 2.9], vs: 6, text: '信号每次相同，加起来是 16 倍；噪声有正有负，加起来只有 4 倍。信噪比提高到 <em>4 倍</em>，约 1900。' },
            { title: '更强的磁场，更冷的探头', view: 'probe', set: { sample: 'sensH', ns: 1, B: 800, probe: 'cryo' }, proc: { lb: 1 }, zoom: [2.4, 2.9], vs: 6, text: '仍只扫描 1 次。磁场从 400 升到 800 MHz，信噪比增加到约 2.7 倍；低温探头把线圈冷却到约 20 K，热噪声降低，再提高到 <em>4 倍</em>。' }],
          task: { title: '把信噪比提高到 3000 以上', view: 'probe', set: { sample: 'sensH', ns: 4 }, proc: { lb: 1 }, text: '现在扫描 4 次，信噪比约 950。只改变扫描次数，看需要多少次。', test: (c) => is(c, 'sensH') && c.snr > 3000 && c.P.B === 400 && c.P.probe === 'rt', sol: (x) => x.user({ ns: 64 }), done: '需要提高到 3.2 倍，扫描次数就要增加到约 10 倍以上，取 64 次。时间越往后越不划算。' },
          quiz: { q: '信噪比想提高到 10 倍，扫描次数要增加到多少倍？', a: ['10 倍', '100 倍', '1000 倍'], k: 1, why: '信噪比与扫描次数的平方根成正比，10 的平方是 100。' },
          sum: ['信噪比随扫描次数的平方根增长。', '提高浓度最有效：浓度加倍，信噪比加倍。', '高场和低温探头也能提高灵敏度。'] },

        { name: '弛豫与积分的准确',
          ask: '对甲氧基苯甲醛的醛基有 1 个氢，积分却只有 0.72。氢去哪里了？',
          fx: `${i('M')}<sub>z</sub> = ${i('M')}<sub>0</sub>(1 − e<sup>−${i('t')}/${i('T')}<sub>1</sub></sup>)`,
          steps: [
            { title: '还没有恢复就再次激发', view: 'bloch', tab: 'integ', set: { sample: 'anald', fa: 90, d1: 1, aq: 2 }, text: '90° 脉冲之后，磁化矢量要一段时间才能回到 z′，时间常数是 <em>T₁</em>。这里两次扫描只隔 3 秒，T₁ 为 6 秒左右的芳环氢和醛基氢远未恢复，积分偏小。' },
            { title: '等得足够久', view: 'bloch', tab: 'integ', set: { sample: 'anald', fa: 90, d1: 60, aq: 2 }, text: '等待 60 秒，约为最长 T₁ 的 10 倍，积分回到 <em>1 : 2 : 2 : 3</em>。代价是 16 次扫描要将近二十分钟。' },
            { title: '用小角度脉冲', view: 'bloch', tab: 'integ', set: { sample: 'anald', fa: 30, d1: 1 }, text: '30° 脉冲只取走一小部分磁化强度，剩下 87% 留在 z′ 方向，恢复起来快得多。只用一分半钟，误差已在 <em>5%</em> 左右。日常氢谱大多这样做。' }],
          task: { title: '兼顾时间与准确', tab: 'integ', view: 'bloch', set: { sample: 'anald', fa: 90, d1: 1, aq: 2 }, text: '调整脉冲角与等待时间，使醛基的积分在 <em>0.98 到 1.02</em> 之间，而且总时间不超过 5 分钟。', test: (c) => { const v = area(c, 9.88); return is(c, 'anald') && v > 0.98 && v < 1.02 && c.time <= 300; }, sol: (x) => x.user({ fa: 30, d1: 10, aq: 4 }), done: '30° 脉冲配合 10 秒左右的等待就足够了。定量分析时，等待时间一般取最长 T₁ 的 5 倍以上。' },
          quiz: { q: '用 90° 脉冲做定量，等待时间至少应为最长 T₁ 的几倍？', a: ['1 倍', '2 倍', '5 倍'], k: 2, why: '1 倍 T₁ 恢复 63%，2 倍恢复 86%，5 倍恢复 99.3%。' },
          sum: ['T₁ 是磁化矢量恢复的时间常数。', '恢复不足，T₁ 长的峰积分偏小。', '小角度脉冲或长等待可以保证积分准确。'] },

        { name: '反转恢复法测 T₁',
          ask: 'T₁ 决定要等多久，它自己又怎样测出来？',
          fx: `${i('M')} = ${i('M')}<sub>0</sub>(1 − 2e<sup>−${i('τ')}/${i('T')}<sub>1</sub></sup>)`,
          steps: [
            { title: '先翻到下方', view: 'bloch', tab: 'relax', set: { sample: 'etoh', prog: 't1ir', vd: 0.5, d1: 30 }, sel: 'a', text: `先用 180° 脉冲把磁化矢量翻到 −z′，等待时间 τ，再用 90° 脉冲读出。等得很短时，它仍在下方，所有的峰都是<em>负峰</em>。` },
            { title: '经过零点', view: 'bloch', tab: 'relax', set: { sample: 'etoh', prog: 't1ir', vd: 4, d1: 30 }, sel: 'a', text: '等待 4 秒，甲基几乎消失。零点出现在 τ = T₁·ln2，因此甲基的 T₁ = 4.0 ÷ 0.693 ≈ <em>5.8 s</em>。羟基的 T₁ 只有 1.6 s，早已恢复为正峰。' },
            { title: '逐渐恢复', view: 'bloch', tab: 'relax', set: { sample: 'etoh', prog: 't1ir', vd: 20, d1: 30 }, sel: 'a', text: '等待 20 秒，峰恢复到接近最大。把不同 τ 的峰高画成曲线，拟合得到 T₁，比只找零点更准。' }],
          task: { title: '找出氯仿的零点', view: 'bloch', tab: 'peak', set: { sample: 'line', prog: 't1ir', vd: 1, d1: 60 }, text: '转动“恢复时间”，使氯仿峰<em>几乎消失</em>，再算出它的 T₁。', test: (c) => is(c, 'line') && c.P.prog === 't1ir' && near(c.P.vd, Math.LN2 * c.E.sites[0].T1, 0.25), sol: (x) => x.user({ vd: 4.9 }), done: '零点在 4.95 s 附近，T₁ ≈ 4.95 ÷ 0.693 ≈ 7.1 s。小而孤立的分子转动快，T₁ 往往较长。' },
          quiz: { q: '某峰在 τ = 2 s 时恰好为零，它的 T₁ 约为多少？', a: ['1.4 s', '2.0 s', '2.9 s'], k: 2, why: 'T₁ = 2 ÷ ln2 = 2 ÷ 0.693 ≈ 2.9 s。' },
          sum: ['反转恢复：180° 脉冲、等待 τ、90° 脉冲读出。', '零点时间除以 0.693 就是 T₁。', '不同的氢有不同的 T₁，零点出现的先后也不同。'] },

        { name: '窗函数的取舍',
          ask: '同一份数据，处理时换一个窗函数，信噪比能差一倍。哪一种最好？',
          steps: [
            { title: '不加窗', page: 2, mode: 'H', view: 'bloch', set: { sample: 'sensH', ns: 1 }, proc: { win: 'none' }, zoom: [2.57, 2.73], text: 'FID 的后段信号已经很弱，噪声却和开头一样大。直接变换，这些噪声全部进入谱图。' },
            { title: '指数窗：压低噪声', page: 2, mode: 'H', view: 'bloch', set: { sample: 'sensH', ns: 1 }, proc: { win: 'em', lb: 0.3 }, zoom: [2.57, 2.73], text: '乘上一条衰减的指数曲线，尾部噪声被压低，信噪比提高四成多，谱线增宽 0.3 Hz。增宽值等于谱线原来的宽度时，信噪比最高。' },
            { title: '高斯窗：提高分辨率', page: 2, mode: 'H', view: 'bloch', set: { sample: 'odcb', ns: 16 }, proc: { win: 'gm', lb: 1, gb: 0.3 }, zoom: [7.36, 7.5], text: '高斯窗先抬高中段再压低尾部，谱线变窄，邻二氯苯密集的细线都显出来，噪声也随之放大。信号强时才用得起它。' }],
          task: { title: '为碳谱选增宽值', page: 2, mode: 'C', view: 'bloch', set: { sample: 'ibu', ns: 64 }, proc: { lb: 8 }, text: '碳谱信号弱，现在增宽 8 Hz，信噪比约 16。转动 LB，使信噪比超过 <em>30</em>。', test: (c) => is(c, 'ibu') && c.P.nuc === 'C' && c.P.ns === 64 && c.snr > 30, sol: (x) => x.proc({ lb: 0.5 }), done: '这里谱线本来就窄，增宽取 0.5 到 1 Hz 最好。增宽过大，峰虽然光滑，高度却下降得更多。' },
          quiz: { q: '用指数窗增宽后，积分面积怎样变化？', a: ['变大', '基本不变', '变小'], k: 1, why: '面积由 FID 的第一个点决定，窗函数在起点等于 1，所以面积不变，只是峰变矮变宽。' },
          sum: ['指数窗提高信噪比，代价是谱线变宽。', '高斯窗提高分辨率，代价是信噪比下降。', '增宽值取谱线本来的宽度时，信噪比最高。'] },

        { name: '相位与基线校正',
          ask: '变换之后的峰一半朝上、一半朝下。数据坏了吗？',
          steps: [
            { title: '零级相位不对', page: 2, view: 'bloch', set: { sample: 'etoac' }, proc: { auto: false, ph0: -120, ph1: -15 }, text: '接收机的参考相位与信号并不一致，谱图里混进了色散形的成分，峰的一侧高、一侧低。这不是数据损坏，乘上一个<em>固定的角度</em>就能改正。' },
            { title: '自动校正', page: 2, view: 'bloch', set: { sample: 'etoac' }, text: '打开自动相位，程序寻找使负值最少的角度，所有的峰都变成对称的正峰。' },
            { title: '一级相位', page: 2, view: 'bloch', set: { sample: 'etoac' }, proc: { auto: false, ph0: -60, ph1: 240 }, text: '脉冲结束到开始采样之间有几微秒的空隙，不同频率的信号在此期间转过的角度不同，需要一个<em>随频率线性变化</em>的校正，叫一级相位。此处故意调错，两端的峰扭曲的方向不同。' }],
          task: { title: '手动校正零级相位', page: 2, view: 'bloch', set: { sample: 'etoac' }, proc: { auto: false, ph0: 30, ph1: -15 }, text: '转动 PH0，使三组峰都成为对称的正峰，误差在 <em>5°</em> 以内。可以先把某个峰放大来看峰脚。', test: (c) => is(c, 'etoac') && !c.V.auto && c.phErr < 5, sol: (x) => x.proc({ ph0: -60, ph1: -15 }), done: '判断的依据是峰脚：两侧都平贴基线，相位就对了。然后再积分，否则面积没有意义。' },
          quiz: { q: '调好一个峰之后，离它越远的峰扭曲越厉害，应当调什么？', a: ['零级相位', '一级相位', '线宽'], k: 1, why: '与频率成正比的相位误差由一级相位校正。' },
          sum: ['零级相位对所有的峰相同。', '一级相位随频率线性变化。', '先调相位和基线，再积分。'] }] },

      { name: '化学位移', src: '屏蔽、电负性、环电流与氢键', lessons: [
        { name: '为什么用 ppm',
          ask: '同一种化合物，在 200 兆和 800 兆的仪器上测，峰的频率相差四倍。文献怎样统一报告？',
          fx: `${i('δ')} = ${fr(`${i('ν')} − ${i('ν')}<sub>TMS</sub>`, '仪器频率')} × 10<sup>6</sup>`,
          steps: [
            { title: '电子的屏蔽', view: 'molecule', set: { sample: 'etoh' }, sel: 'b', text: '原子核外的电子在磁场中产生一个反向的小磁场，抵消一部分外磁场，这叫<em>屏蔽</em>。各处电子的多少不同，共振频率便有差别。零点取四甲基硅烷 TMS，它的氢屏蔽很强，几乎在所有的峰右侧。' },
            { title: '200 MHz', tab: 'peak', view: 'molecule', set: { sample: 'etoh', B: 200 }, sel: 'b', text: '亚甲基离 TMS 约 <em>744 Hz</em>，除以 200 MHz，得百万分之 3.72，写作 δ 3.72。' },
            { title: '800 MHz', tab: 'peak', view: 'molecule', set: { sample: 'etoh', B: 800 }, sel: 'b', text: '磁场是原来的四倍，频率差变为 <em>2976 Hz</em>，除以 800 MHz 仍是 3.72。化学位移与仪器无关，因此可以互相比较。' }],
          task: { title: '由频率算位移', tab: 'peak', view: 'molecule', set: { sample: 'etoac', B: 300 }, text: '在 300 MHz 的仪器上，乙酸乙酯有一组峰离 TMS 约 <em>1236 Hz</em>。算出它的位移，并单击选中这组峰。', test: (c) => is(c, 'etoac') && c.hot && near(c.hot.x, 4.12, 0.06), sol: (x) => x.selPeak(x.E.A.pk.findIndex((p) => near(p.x, 4.12, 0.03))), done: '1236 ÷ 300 = 4.12，是与氧相连的亚甲基。' },
          quiz: { q: '谱图右侧（δ 较小）的氢，周围的电子密度如何？', a: ['较大，屏蔽较强', '较小，屏蔽较弱', '与位移无关'], k: 0, why: '电子密度大，屏蔽强，共振频率低，出现在右侧，习惯上叫高场。' },
          sum: ['电子屏蔽原子核，使共振频率略微降低。', 'δ 等于频率差除以仪器频率，单位 ppm。', 'δ 与磁场强度无关，零点是 TMS。'] },

        { name: '电负性的影响',
          ask: '1-溴丙烷的三种碳上都连着氢，它们的位移从 1.03 一直排到 3.38。是什么把它们分开的？',
          steps: [
            { title: '离溴越近，位移越大', tab: 'ref', view: 'molecule', set: { sample: 'prbr' }, sel: 'c', text: '溴吸引电子，与它相连的碳上电子变少，氢的屏蔽减弱，位移增大到 <em>3.38</em>。隔一个碳是 1.89，隔两个碳是 1.03。影响沿着化学键迅速减弱。' },
            { title: '氧比溴更强', tab: 'ref', view: 'molecule', set: { sample: 'ether' }, sel: 'b', text: '乙醚中与氧相连的亚甲基在 <em>3.48</em>。氧的电负性是 3.4，溴是 3.0。' },
            { title: '两个吸电子基团叠加', tab: 'ref', view: 'molecule', set: { sample: 'tce' }, sel: 'b', text: '1,1,2-三氯乙烷中，连两个氯的次甲基在 <em>5.77</em>，连一个氯的亚甲基在 3.97。吸电子基团越多，位移越大。' }],
          task: { title: '找出与酯基氧相连的氢', tab: 'ref', view: 'molecule', set: { sample: 'iaa' }, text: '乙酸异戊酯有五种氢。单击谱图或分子，选中位移受氧影响最大的一组。', test: (c) => is(c, 'iaa') && c.sel && c.sel.lab === 'd', sol: (x) => x.selSite(x.E.sites.find((g) => g.lab === 'd').k), done: 'δ 4.09，与氧直接相连。酯的 O–CH₂ 比醇和醚的更偏左，因为羰基又从氧上拉走一部分电子。' },
          quiz: { q: 'CH₃F、CH₃Cl、CH₃Br 中，哪一个甲基氢的位移最大？', a: ['CH₃F', 'CH₃Cl', 'CH₃Br'], k: 0, why: '氟的电负性最大，去屏蔽最强。实测依次约为 4.3、3.1、2.7。' },
          sum: ['电负性大的原子使邻近的氢去屏蔽，位移增大。', '这种影响随键数增加迅速减弱。', '多个吸电子基团的影响近似叠加。'] },

        { name: '环电流与双键',
          ask: '苯环上的碳并不缺电子，苯的氢却在 7.36，比氧旁边的氢还靠左。为什么？',
          steps: [
            { title: '苯环的环电流', tab: 'ref', view: 'molecule', set: { sample: 'benzene' }, sel: 'a', text: `苯环的 π 电子在磁场中沿环流动，产生一个小磁场。这个磁场在环的上下方与外磁场反向，在<em>环的外侧与外磁场同向</em>。氢正好在外侧，受到的磁场更强，位移增大。` },
            { title: '醛基：两种作用叠加', tab: 'ref', view: 'molecule', set: { sample: 'phcho' }, sel: 'a', text: '醛基氢既受羰基 π 电子的影响，又受氧吸电子的影响，出现在 <em>10.03</em>。9 到 10 ppm 的单峰或小裂分峰，几乎可以断定是醛。' },
            { title: '取代基改变环上的电子', tab: 'ref', view: 'molecule', set: { sample: 'anald' }, sel: 'b', text: '甲氧基把电子推向环，它邻位的氢移到 <em>7.00</em>；醛基把电子拉走，它邻位的氢移到 7.83。对位二取代苯因此常呈现左右两组峰。' }],
          task: { title: '找到双键上最靠左的氢', tab: 'ref', view: 'molecule', set: { sample: 'tcin' }, text: '反式肉桂酸的两个烯氢相差很大。羰基通过双键吸走远端碳上的电子，选中受影响最大的那个<em>烯氢</em>。', test: (c) => is(c, 'tcin') && c.sel && c.sel.lab === 'c', sol: (x) => x.selSite(x.E.sites.find((g) => g.lab === 'c').k), done: 'δ 7.80，是离羰基较远的那个烯氢。与羰基共轭时，β 位碳缺电子，它上面的氢反而更偏左。' },
          quiz: { q: '某化合物在 9.8 ppm 有一个积分为 1 的尖锐单峰，最可能是什么？', a: ['醇羟基', '醛基', '芳环氢'], k: 1, why: '醛基氢通常在 9 到 10.5 ppm。羧基氢更靠左，而且是宽峰。' },
          sum: ['环电流使芳环外侧的氢去屏蔽，位移在 7 至 8。', '醛基氢在 9 至 10.5。', '推电子基团使邻位氢右移，吸电子基团使它左移。'] },

        { name: '活泼氢',
          ask: '乙醇的羟基峰，有的谱图上在 1.6，有的在 3.5，有的干脆没有。它到底在哪里？',
          steps: [
            { title: '随浓度移动', view: 'molecule', set: { sample: 'etoh', conc: 60 }, sel: 'c', refs: [['浓度 500 mM', { conc: 500 }]], text: '羟基之间形成氢键，氢键使氢去屏蔽。浓度 60 mM 时氢键少，羟基在 <em>1.60</em>；浓度 500 mM 时氢键增多，它移到 <em>2.58</em>。CH₃ 与 CH₂ 的位置不动。' },
            { title: '随温度移动', view: 'molecule', set: { sample: 'etoh', conc: 500, T: 50 }, sel: 'c', refs: [['−20 °C', { T: -20 }]], text: '这里改变温度，羟基也会移动。凡是位置随浓度、温度、溶剂变化的峰，都应想到 OH、NH 或 COOH。' },
            { title: '加重水，峰消失', view: 'molecule', set: { sample: 'etoh', d2o: true }, refs: [['未加重水', { d2o: false }]], text: '滴一滴重水摇匀，羟基的氢换成氘，<em>氘在氢谱里没有信号</em>，1.60 处的峰消失，4.75 处出现 HDO。' }],
          task: { title: '验证羧基氢', view: 'molecule', set: { sample: 'ibu' }, text: '布洛芬在 11.4 ppm 有一个宽峰。用重水交换验证它是不是活泼氢：在“溶剂”里选加重水的一项。', test: (c) => is(c, 'ibu') && c.P.d2o && !c.peak(11.4, 0.2), sol: (x) => x.user({ d2o: true }), done: '11.4 ppm 的峰消失，确认是羧基氢。交换前后各测一张谱，比较哪些峰不见了，这是最简单的判断方法。' },
          quiz: { q: '下列哪一种氢不会因为加重水而消失？', a: ['羧基 COOH', '醛基 CHO', '酚羟基 ArOH'], k: 1, why: '醛基氢连在碳上，不与重水交换。' },
          sum: ['OH、NH、COOH 的位移随浓度、温度和溶剂变化。', '氢键越强，位移越大。', '加重水后消失的峰是活泼氢。'] }] },

      { name: '积分与裂分', src: '氢的数目、n+1 规律与耦合常数', lessons: [
        { name: '积分给出氢的数目',
          ask: '丙二酸二乙酯有三组峰，最高的一组氢一定最多吗？',
          steps: [
            { title: '看面积，不看高度', tab: 'integ', view: 'molecule', set: { sample: 'dem' }, text: `${it('橙色曲线')}是积分线，每升高一段，就是一组峰的面积。3.36 处的单峰很高，面积却只有四重峰的一半。面积比 4 : 2 : 6，正好是各组氢的数目。` },
            { title: '积分只给出比例', tab: 'integ', view: 'molecule', set: { sample: 'mtbe' }, text: '甲基叔丁基醚两个单峰的面积比是 <em>1 : 3</em>。单看谱图，3H : 9H 与 1H : 3H 无法区分，要结合分子式。' },
            { title: '重叠时要小心', tab: 'integ', view: 'molecule', set: { sample: 'toluene' }, zoom: [7.05, 7.4], text: '甲苯的芳环氢积分是 5.23，多出的部分来自氯仿：<em>氘代溶剂里残留的氢</em>在 7.26，与芳环氢重叠。换用别的溶剂可以避开。' }],
          task: { title: '避开溶剂峰', tab: 'integ', view: 'molecule', set: { sample: 'toluene' }, text: '给甲苯换一种溶剂，使芳环氢的积分在 <em>4.9 到 5.1</em> 之间。', test: (c) => is(c, 'toluene') && (() => { const s = c.regions.filter((r) => r.mid > 6.8 && r.mid < 7.6); return s.length && !s.some((r) => r.mix) && near(s.reduce((a, r) => a + r.I * c.A.s, 0), 5, 0.13); })(), sol: (x) => x.user({ sol: 'dmso' }), done: 'DMSO-d₆ 的残留氢在 2.50，离开了芳环区，积分恢复为 5。苯-d₆ 就不行，它的残留氢在 7.16，仍然挡在那里。选溶剂时，除了溶解度，还要看它的峰会不会盖住试样的峰。' },
          quiz: { q: '某谱图三组峰的积分比是 1 : 1 : 1.5，分子式含 7 个氢。各组分别有几个氢？', a: ['1、1、1.5', '2、2、3', '3、3、4.5'], k: 1, why: '氢的个数是整数，按 7 个氢分配，得 2、2、3。' },
          sum: ['峰的面积与氢的数目成正比。', '积分只给出比例，需用分子式定标。', '溶剂和水的峰会混入积分。'] },

        { name: 'n+1 规律',
          ask: '乙醇的甲基不是一个峰，而是三条线，强度比 1 : 2 : 1。这三条线是怎么来的？',
          steps: [
            { title: '邻近的氢有上有下', tab: 'mult', view: 'molecule', set: { sample: 'etoh' }, sel: 'a', zoom: [1.1, 1.4], text: '相邻碳上的 2 个氢各有两种取向，组合起来有同为上、一上一下、同为下三种情况，机会比是 1 : 2 : 1。它们通过化学键影响甲基，于是甲基<em>裂成三条线</em>。' },
            { title: '3 个邻氢，四重峰', tab: 'mult', view: 'molecule', set: { sample: 'etoh' }, sel: 'b', zoom: [3.55, 3.9], text: '亚甲基的邻居是 3 个氢，裂成 <em>4 条线</em>，强度比 1 : 3 : 3 : 1。有 n 个等价的邻氢，就裂成 n+1 条。两组峰的线间距都是 7.0 Hz，说明它们彼此相邻。' },
            { title: '6 个邻氢，七重峰', tab: 'mult', view: 'molecule', set: { sample: 'ipa' }, sel: 'b', zoom: [3.85, 4.25], text: '异丙醇的次甲基有两个甲基作邻居，共 6 个氢，裂成 <em>7 条</em>，强度比 1 : 6 : 15 : 20 : 15 : 6 : 1。最外侧两条很弱，容易看漏。' }],
          task: { title: '找出裂成六重峰的氢', tab: 'mult', view: 'molecule', set: { sample: 'prbr' }, text: '1-溴丙烷中有一组氢是<em>六重峰</em>。先数一数各组氢有几个邻居，再选中它。', test: (c) => is(c, 'prbr') && ((c.sel && c.sel.lab === 'b') || (c.hot && near(c.hot.x, 1.89, 0.06))), sol: (x) => x.selSite(x.E.sites.find((g) => g.lab === 'b').k), done: '中间的亚甲基，一边 3 个、一边 2 个邻氢，两边的耦合常数接近，合起来是 5+1 = 6 条。' },
          quiz: { q: '乙酸乙酯中 CH₃CO 的甲基裂成几条？', a: ['1 条', '3 条', '4 条'], k: 0, why: '它的相邻碳是羰基碳，没有氢，所以是单峰。' },
          sum: ['n 个等价的邻氢使峰裂成 n+1 条。', '强度比符合二项式系数。', '互相耦合的两组峰，线间距相同。'] },

        { name: '裂分树',
          ask: '乙酸乙烯酯的烯氢都只有一个峰组，却各有四条几乎等高的线，不像 1 : 3 : 3 : 1。这是什么图样？',
          steps: [
            { title: '两个不同的邻氢', tab: 'mult', view: 'molecule', set: { sample: 'vac' }, sel: 'b', zoom: [4.78, 4.98], text: '4.88 处的氢先被反式的氢裂成两条，相距 <em>14.1 Hz</em>；每条再被同碳的氢裂成两条，相距 1.6 Hz。右下的图逐级画出这个过程，叫<em>裂分树</em>。四条线等高，写作 dd。' },
            { title: '顺式的邻氢', tab: 'mult', view: 'molecule', set: { sample: 'vac' }, sel: 'a', zoom: [4.46, 4.66], text: '4.56 处的氢与 7.28 的氢处在顺式位置，耦合常数是 <em>6.3 Hz</em>，同碳耦合仍是 1.6 Hz。' },
            { title: '三个不同的邻氢', tab: 'mult', view: 'molecule', set: { sample: 'aspirin' }, sel: 'c', zoom: [7.5, 7.76], text: '阿司匹林 7.63 处的氢有两个邻位氢和一个间位氢，三级裂分得到 ddd，<em>J = 8.1、7.4、1.7 Hz</em>。只要耦合常数不同，就不能用 n+1，要逐级去拆。' }],
          task: { title: '拆开环氧乙烷环上的氢', tab: 'mult', view: 'molecule', set: { sample: 'styox' }, text: '环氧苯乙烷的三元环上有三个氢，各是一组 dd。选中 J 为 <em>5.5 和 2.6 Hz</em> 的一组。', test: (c) => is(c, 'styox') && ((c.sel && c.sel.lab === 'a') || (c.hot && near(c.hot.x, 2.8, 0.05))), sol: (x) => x.selSite(x.E.sites.find((g) => g.lab === 'a').k), done: 'δ 2.80。5.5 Hz 是同碳耦合，2.6 Hz 是反式邻位耦合。三元环里顺式耦合（4.1 Hz）比反式大，与双键相反。' },
          quiz: { q: '一个氢有两个邻氢，J 分别为 10 Hz 和 10 Hz，应是什么峰形？', a: ['dd，四条等高', 't，三条，1 : 2 : 1', 's，单峰'], k: 1, why: '两个耦合常数相等时，中间两条重合，变成三重峰。n+1 规律是裂分树在 J 相等时的特例。' },
          sum: ['耦合常数不同时，按裂分树逐级拆分。', 'dd 有四条近乎等高的线。', 'J 相等时，裂分树还原为 n+1 规律。'] },

        { name: '耦合常数与结构',
          ask: '顺式与反式肉桂酸，分子式和官能团都一样。怎样由一张氢谱分辨？',
          steps: [
            { title: '反式：16.0 Hz', tab: 'mult', view: 'molecule', set: { sample: 'tcin' }, sel: 'b', zoom: [6.3, 6.62], text: '反式双键上的两个氢朝向相反，轨道重叠最好，耦合最强，<em>J = 16.0 Hz</em>。' },
            { title: '顺式：12.7 Hz', tab: 'mult', view: 'molecule', set: { sample: 'ccin' }, sel: 'b', zoom: [5.81, 6.13], text: '顺式时 <em>J = 12.7 Hz</em>。双键的反式耦合一般为 12 至 18 Hz，顺式为 6 至 13 Hz。同一对取代基作比较，反式总是更大。' },
            { title: '葡萄糖的两种构型', tab: 'mult', view: 'molecule', set: { sample: 'glc' }, zoom: [4.5, 5.35], hot: 5.225, text: '单键上的耦合取决于两个 C–H 键的夹角：相差 180° 时最大，接近 60° 时较小。葡萄糖 5.22 处的 α 型 <em>J = 3.8 Hz</em>，4.63 处的 β 型 <em>J = 8.0 Hz</em>，由此分辨构型。' }],
          task: { title: '找出反式的烯氢', tab: 'mult', view: 'molecule', set: { sample: 'styrene' }, text: '苯乙烯的 =CH₂ 上有两个氢，J 分别为 17.6 和 10.9 Hz。选中与 6.71 处的氢处于<em>反式</em>的那一个。', test: (c) => is(c, 'styrene') && ((c.sel && c.sel.lab === 'b') || (c.hot && near(c.hot.x, 5.74, 0.05))), sol: (x) => x.selSite(x.E.sites.find((g) => g.lab === 'b').k), done: 'δ 5.74，J = 17.6 Hz，是反式。5.23 处的 J = 10.9 Hz，是顺式。' },
          quiz: { q: '某烯烃两个烯氢的 J = 11.5 Hz，更可能是哪种构型？', a: ['顺式', '反式', '无法形成双键'], k: 0, why: '11.5 Hz 在顺式的常见范围内，低于反式的一般数值。' },
          sum: ['双键：反式约 12 至 18 Hz，顺式约 6 至 13 Hz。', '单键的邻位耦合取决于二面角。', '耦合常数以 Hz 表示，不随磁场变化。'] },

        { name: '活泼氢的裂分',
          ask: '按 n+1 规律，乙醇的羟基应被 CH₂ 裂成三重峰。可是在氯仿里它总是单峰，为什么？',
          steps: [
            { title: '交换太快', tab: 'mult', view: 'molecule', set: { sample: 'etoh' }, sel: 'c', zoom: [1.45, 1.75], text: '微量的酸和水使羟基氢在分子之间不断交换。还没来得及感受邻氢的取向，就换到了别的分子上，裂分被<em>平均掉</em>，成为单峰。' },
            { title: '在 DMSO 里慢下来', tab: 'mult', view: 'molecule', set: { sample: 'etoh', sol: 'dmso' }, sel: 'c', text: 'DMSO 与羟基形成牢固的氢键，交换变慢，羟基显出 <em>三重峰，J = 5.1 Hz</em>。' },
            { title: 'CH₂ 也多了一级裂分', tab: 'mult', view: 'molecule', set: { sample: 'etoh', sol: 'dmso' }, sel: 'b', text: '反过来，CH₂ 除了被甲基裂成四重峰，每条还被羟基裂成两条，成为 qd，共 8 条线。' }],
          task: { title: '去掉羟基的影响', tab: 'mult', view: 'molecule', set: { sample: 'etoh', sol: 'dmso' }, sel: 'b', text: '仍用 DMSO，加入重水，使 CH₂ 恢复为简单的四重峰。', test: (c) => { const r = c.region(3.44); return is(c, 'etoh') && c.P.sol === 'dmso' && c.P.d2o && r && r.m.ab === 'q'; }, sol: (x) => x.user({ sol: 'dmso', d2o: true }), done: '羟基氢换成氘，与 CH₂ 的耦合也随之消失。加重水既能找出活泼氢，也能简化与它相邻的峰。' },
          quiz: { q: '想判断一个醇是伯醇、仲醇还是叔醇，用哪种溶剂测氢谱较好？', a: ['CDCl₃', 'DMSO-d₆', 'D₂O'], k: 1, why: '在 DMSO 中羟基的裂分得以保留：伯醇为三重峰，仲醇为双重峰，叔醇为单峰。' },
          sum: ['快速交换使活泼氢不显示裂分。', '在 DMSO 中交换变慢，OH 的裂分可见。', '由 OH 的裂分可以判断伯、仲、叔醇。'] },

        { name: '同核去耦',
          ask: '谱图上有好几组裂分峰，耦合常数又相近。怎样确认哪两组真的相邻？',
          steps: [
            { title: '照射前', view: 'molecule', set: { sample: 'prbr' }, text: '1-溴丙烷两端的峰都是三重峰，它们都与中间的 CH₂ 相邻，J 分别为 6.8 和 7.4 Hz。' },
            { title: '照射中间的氢', view: 'molecule', set: { sample: 'prbr', prog: 'zghd', irr: 1.89 }, refs: [['未照射', { prog: 'zg30' }]], text: `采样的同时，用一束弱${rf('射频')}持续照射 1.89 ppm。这组氢迅速上下翻转，对邻居的影响平均为零，两端的峰<em>都变成单峰</em>。` },
            { title: '照射一端', view: 'molecule', set: { sample: 'prbr', prog: 'zghd', irr: 1.03 }, text: '改为照射甲基，只有中间的六重峰变成三重峰，3.38 处仍是三重峰，说明它与甲基不相邻。这样逐个照射，就能把碳链接起来。' }],
          task: { title: '把七重峰变成单峰', view: 'molecule', set: { sample: 'ipa', prog: 'zghd', irr: 3 }, text: '移动照射位置，使异丙醇 4.04 处的七重峰变成<em>单峰</em>。可以先选中一个峰，再按“对准所选峰”。', test: (c) => { const r = c.region(4.04, 0.1); return is(c, 'ipa') && c.P.prog === 'zghd' && r && r.m.ab.endsWith('s') && r.m.ab.length < 5 && near(c.P.irr, 1.22, 0.06); }, sol: (x) => x.user({ irr: 1.22 }), done: '照射 1.22 处的甲基，次甲基失去 6 个邻氢的影响，成为单峰。4.04 处的峰也略有移动，这是照射造成的频移。' },
          quiz: { q: '照射甲峰之后，乙峰的裂分变少，丙峰不变。可以得出什么？', a: ['甲与乙相互耦合', '甲与丙相互耦合', '乙与丙相互耦合'], k: 0, why: '只有与被照射的氢耦合的峰才会简化。' },
          sum: ['持续照射一组氢，可以除去它造成的裂分。', '发生简化的峰，就是它的耦合对象。', '二维相关谱给出同样的信息，效率更高。'] }] },

      { name: '强耦合与高场', src: '二级谱、对位取代苯与同碳不等价氢', lessons: [
        { name: '磁场强度与谱图形状',
          ask: '同一个正丁醇，在 60 兆仪器上挤成一堆，在 800 兆仪器上却清清楚楚。仅仅是因为灵敏度吗？',
          fx: `${i('Δν')}（Hz）与磁场成正比，${i('J')}（Hz）不变`,
          steps: [
            { title: '60 MHz', view: 'molecule', set: { sample: 'buoh', B: 60 }, zoom: [0.5, 4.2], text: '60 MHz 时 1 ppm 只有 60 Hz，而耦合常数仍是 7 Hz 左右。0.9 到 1.7 ppm 之间的峰互相重叠，无法辨认。' },
            { title: '400 MHz', view: 'molecule', set: { sample: 'buoh', B: 400 }, zoom: [0.5, 4.2], text: '1 ppm 变成 400 Hz，各组峰拉开距离。每组的宽度按 Hz 算没有变，按 ppm 算就窄了许多。' },
            { title: '800 MHz', view: 'molecule', set: { sample: 'buoh', B: 800 }, zoom: [0.5, 4.2], text: '相邻的亚甲基完全分开，1.56 与 1.39 处的图样接近教科书上的五重峰和六重峰。' }],
          task: { title: '分开布洛芬的芳环氢', view: 'molecule', set: { sample: 'ibu', B: 400 }, zoom: [7.0, 7.4], text: '在 400 MHz，7.22 处的峰紧挨着氯仿的 7.26。换用更高的磁场，使它<em>单独</em>成为一组峰。', test: (c) => { const r = c.regions.find((q) => near(q.mid, 7.22, 0.03)); return is(c, 'ibu') && r && !r.mix; }, sol: (x) => x.user({ B: 800 }), done: '0.04 ppm 的间隔在 800 MHz 上是 32 Hz，两组峰得以分开，积分也不再混入溶剂。' },
          quiz: { q: '从 300 MHz 换到 600 MHz，三重峰的线间距（以 Hz 计）怎样变？', a: ['加倍', '不变', '减半'], k: 1, why: '耦合来自核与核之间的作用，与外磁场无关。以 ppm 计则减半。' },
          sum: ['磁场加倍，以 Hz 计的位移差加倍。', '耦合常数不随磁场改变。', '高场使重叠的峰分开。'] },

        { name: '屋顶效应与二级谱',
          ask: '柠檬酸根的 CH₂ 上有两个氢，相互耦合。两组双重峰里外侧的线矮、内侧的线高，这是为什么？',
          fx: `${fr(i('Δν'), i('J'))} &gt; 10 时，可以按一级规则读谱`,
          steps: [
            { title: '800 MHz：接近一级谱', tab: 'sys', view: 'molecule', set: { sample: 'cit', B: 800 }, sel: 'a', zoom: [2.4, 2.76], text: '这两个氢的位移相差 0.14 ppm，J = 15.4 Hz。在 800 MHz 上，Δν 是 J 的 7 倍多，谱图近似两组双重峰，内侧已略高。' },
            { title: '400 MHz：向内倾斜', tab: 'sys', view: 'molecule', set: { sample: 'cit', B: 400 }, sel: 'a', zoom: [2.4, 2.76], text: 'Δν/J 降到 3.6，内侧两条线明显升高，像一座<em>屋顶</em>。倾斜的方向总是指向耦合的对象，可用来配对。' },
            { title: '60 MHz：外侧几乎消失', tab: 'sys', view: 'molecule', set: { sample: 'cit', B: 60 }, sel: 'a', zoom: [2.1, 3.0], text: 'Δν 只有 8.4 Hz，小于 J，两个氢的状态混在一起，外侧的线几乎看不见。若两者完全等价，就只剩一个单峰，<em>等价的氢之间看不到耦合</em>。' }],
          task: { title: '让 Δν/J 小于 2', tab: 'sys', view: 'molecule', set: { sample: 'cit', B: 400 }, sel: 'a', zoom: [2.3, 2.86], text: '换一台合适的仪器，使柠檬酸根的两个氢成为强耦合，并在“自旋体系”页核对比值。', test: (c) => { const g = c.E.sites, a = g.find((q) => q.lab === 'a'), b = g.find((q) => q.lab === 'b'); return is(c, 'cit') && a && b && (Math.abs(a.d - b.d) * c.P.B) / 15.4 < 2; }, sol: (x) => x.user({ B: 200 }), done: '200 MHz 时比值约 1.8，已属强耦合。此时峰的间距不等于化学位移差，也不能直接套用 n+1 规律。' },
          quiz: { q: '一组双重峰左边的线较低、右边的线较高，它的耦合对象在哪一侧？', a: ['左侧', '右侧', '无法判断'], k: 1, why: '屋顶向耦合对象的方向升高。' },
          sum: ['Δν/J 大于 10，按一级规则读谱。', '比值变小，内侧的线升高，外侧的线降低。', '倾斜的方向指向耦合的对象。'] },

        { name: '对位取代苯',
          ask: '对硝基甲苯的芳环有 4 个氢，谱图上却像两个双重峰。为什么说“看上去像 AB 四重峰”就很可能是对位取代？',
          steps: [
            { title: '左右对称的两组峰', tab: 'mult', view: 'molecule', set: { sample: 'pnt' }, sel: 'c', zoom: [7.15, 8.3], text: '对位取代使环左右对称，4 个氢两两等价，只有两种位移：硝基邻位在 8.10，甲基邻位在 7.31。两组各 2 个氢，主要间距 <em>8.6 Hz</em>。' },
            { title: '放大看，还有小峰', tab: 'mult', view: 'molecule', set: { sample: 'pnt' }, sel: 'c', zoom: [8.06, 8.14], text: '两个邻位氢位移相同，与另一组中同一个氢的耦合却不同：一个隔三个键，一个隔五个键。它们<em>化学等价而磁不等价</em>，因此主峰旁边另有几条弱线。' },
            { title: '邻位取代就不同', tab: 'mult', view: 'molecule', set: { sample: 'odcb' }, sel: 'a', zoom: [7.1, 7.5], text: '邻二氯苯也只有两种氢，图样却复杂得多：每组有许多条线，两组互为镜像。这种谱图要靠计算机拟合，不能套用一级规则。' }],
          task: { title: '从三个二甲苯中选出对位', tab: 'integ', view: 'molecule', set: { sample: 'oxy' }, text: '二甲苯有邻、间、对三种，其中一种的芳环氢<em>完全等价</em>，只出一个单峰。在试样柜里找到它。', test: (c) => is(c, 'pxy') && !c.E.busy, sol: (x) => x.setSample('pxy'), done: '对二甲苯的 4 个芳环氢全部等价，在 7.05 出一个单峰，积分 4 : 6。' },
          quiz: { q: '7.94（2H，d）与 6.93（2H，d），J = 8.9 Hz，最可能是哪种苯环？', a: ['单取代', '对位二取代，两个基团不同', '均三取代'], k: 1, why: '两组各 2 个氢、J 约 8 至 9 Hz 的“双重峰”，是不同基团对位二取代的典型图样。' },
          sum: ['不同基团对位取代，出现两组各 2H 的“双重峰”。', '化学等价的氢不一定磁等价。', '磁不等价时，主峰旁有额外的弱线。'] }] },

      { name: '碳谱', src: '灵敏度、去耦、DEPT 与碳的位移', lessons: [
        { name: '碳谱为什么难测',
          ask: '同一支核磁管，氢谱一分钟就好，碳谱却要十几分钟甚至几小时。差在哪里？',
          steps: [
            { title: '氢谱扫描 1 次', mode: 'H', view: 'probe', set: { sample: 'ibu', ns: 1 }, text: '60 mM 的布洛芬，氢谱扫描 1 次，信噪比已有约 <em>8000</em>。' },
            { title: '碳谱扫描 16 次', mode: 'C', view: 'probe', set: { sample: 'ibu', ns: 16 }, text: `碳谱扫描 16 次，信噪比只有约 16。原因有两个：${C} 只占天然碳的 <em>1.1%</em>；它的磁旋比小，信号又弱许多。合起来，灵敏度约为氢的 1/5700。` },
            { title: '碳谱扫描 1024 次', mode: 'C', view: 'probe', set: { sample: 'ibu', ns: 1024 }, text: '累加 1024 次，用将近一小时，季碳也清楚了。布洛芬有 13 个碳，由于对称，只出现 <em>10 种</em>，其中 45.1 与 45.0 两条几乎重合。77.2 处的三条线是溶剂 CDCl₃。' }],
          task: { title: '15 分钟内让信噪比超过 200', mode: 'C', view: 'probe', set: { sample: 'ibu', ns: 256 }, text: '保持扫描 256 次，用别的办法提高信噪比。试试浓度、磁场和探头。', test: (c) => is(c, 'ibu') && c.P.nuc === 'C' && c.P.ns <= 256 && c.snr > 200, sol: (x) => x.user({ probe: 'cryo' }), done: '浓度加倍，信噪比加倍，相当于少用四分之三的时间。试样足够时，碳谱应尽量配得浓一些。' },
          quiz: { q: `为什么在碳谱里一般看不到 ${C} 与 ${C} 之间的裂分？`, a: ['碳与碳之间没有耦合', `两个 ${C} 相邻的机会只有约万分之一`, '被宽带去耦除掉了'], k: 1, why: `${C} 的丰度是 1.1%，相邻两个都是 ${C} 的概率约为 0.012%。` },
          sum: [`${C} 的丰度为 1.1%，灵敏度约为氢的 1/5700。`, '每种不等价的碳出一条线。', '提高浓度是最有效的办法。'] },

        { name: '宽带去耦',
          ask: '每个碳都连着氢，氢会使碳裂分。常规碳谱上却全是单峰，裂分到哪里去了？',
          steps: [
            { title: '保留耦合', mode: 'C', view: 'molecule', set: { sample: 'etoac', conc: 2000, prog: 'zggd' }, sel: '2', text: '不去耦时，碳按 n+1 规律裂开：CH₃ 四重峰，CH₂ 三重峰，羰基碳没有直接相连的氢。直接相连的 C–H 耦合很强，约 <em>125 至 150 Hz</em>。' },
            { title: '宽带去耦', mode: 'C', view: 'molecule', set: { sample: 'etoac', conc: 2000, prog: 'zgpg' }, sel: '2', text: '采样时用一串脉冲覆盖全部氢的频率，碳上的裂分全部消失，每个碳合并成<em>一条线</em>，高度大增，谱图也不再拥挤。' },
            { title: '偏共振去耦', mode: 'C', view: 'molecule', set: { sample: 'etoac', conc: 2000, prog: 'zgor' }, sel: '2', text: '把照射频率移开一些，裂分缩小但不消失，既看得出 CH₃、CH₂，又不致互相交错。这是早期辨认碳类型的办法，现在多用 DEPT。' }],
          task: { title: '数一数次甲基', mode: 'C', view: 'molecule', set: { sample: 'ipa', conc: 2000 }, text: '换用“保留耦合”，放大 64 ppm 附近，看异丙醇的 CH 裂成几条。显示范围要小于 <em>10 ppm</em>。', test: (c) => is(c, 'ipa') && c.P.prog === 'zggd' && c.mode === 'C' && c.width < 10 && c.seen(64.5), sol: (x) => { x.user({ prog: 'zggd' }); x.plot.window(61, 68); }, done: '次甲基只连一个氢，裂成两大条，相距约 140 Hz。每条上的细小裂分来自隔两个键的甲基氢。' },
          quiz: { q: '保留耦合的碳谱里，CH₂ 的碳裂成几条？', a: ['2 条', '3 条', '4 条'], k: 1, why: '连有 2 个氢，n+1 = 3。' },
          sum: ['直接相连的 C–H 耦合约 125 至 200 Hz。', '宽带去耦使每个碳只出一条线。', '去耦同时提高了灵敏度。'] },

        { name: '碳谱的峰高不可靠',
          ask: '甲苯的五种碳里，季碳只有邻近峰的六分之一高。是它的数目少吗？',
          fx: `NOE 最大增强：1 + ${fr(`${i('γ')}<sub>H</sub>`, `2${i('γ')}<sub>C</sub>`)} ≈ 3 倍`,
          steps: [
            { title: '季碳明显偏低', mode: 'C', tab: 'relax', view: 'bloch', set: { sample: 'toluene', conc: 3000, ns: 64 }, text: '季碳上没有氢，既恢复得慢，又得不到增强。它的 T₁ 是 <em>40 s</em>，其他碳约 10 s。面积只有应有的三成。' },
            { title: '去耦带来增强', mode: 'C', tab: 'relax', view: 'bloch', set: { sample: 'toluene', conc: 3000, ns: 64 }, sel: '3', text: `照射氢的同时，碳的磁化强度会超过平衡值，这叫<em>核奥弗豪泽效应（NOE）</em>，最多增强到约 3 倍。连着氢的碳得益最多，季碳得益很少。` },
            { title: '反门控去耦，等够时间', mode: 'C', tab: 'relax', view: 'bloch', set: { sample: 'toluene', conc: 3000, ns: 64, prog: 'zgig', d1: 300, fa: 90 }, text: '只在采样时去耦，等待时不照射，就没有增强；再等到 T₁ 的 5 倍以上，五种碳的面积回到 <em>1 : 1 : 2 : 2 : 1</em>。代价是 64 次扫描要近六小时。' }],
          task: { title: '做一张可以定量的碳谱', mode: 'C', tab: 'relax', view: 'bloch', set: { sample: 'toluene', conc: 3000, ns: 64 }, text: '选“反门控”，再加长等待时间，使表中所有碳的面积偏差都在 <em>10%</em> 以内。脉冲角小一些可以省时间。', test: (c) => { if (!is(c, 'toluene') || c.P.prog !== 'zgig') return false; const z = c.E.sites.filter((g) => g.c).map((g) => N.steady(c.P, 'C', g, Math.cos((c.P.fa * Math.PI) / 180))); return Math.min(...z) / Math.max(...z) > 0.9; }, sol: (x) => x.user({ prog: 'zgig', d1: 60 }), done: '30° 脉冲配合 60 秒的等待即可。也可以加入少量乙酰丙酮铬，它能把碳的 T₁ 缩短到 1 至 2 秒。' },
          quiz: { q: '常规碳谱上一条很矮的线，最应先怀疑是什么碳？', a: ['CH₃', 'CH₂', '没有氢的碳'], k: 2, why: '季碳和羰基碳的 T₁ 长、NOE 小，峰通常最矮。' },
          sum: ['常规碳谱的峰高不代表碳的数目。', 'NOE 与 T₁ 使各种碳的强度不同。', '定量要用反门控去耦，并等待足够长。'] },

        { name: 'DEPT 分辨碳的类型',
          ask: '去耦以后每个碳都是一条线，哪些是 CH₃，哪些是 CH₂？',
          steps: [
            { title: '四张谱上下对照', mode: 'dept', view: 'molecule', set: { sample: 'iaa', conc: 300 }, text: 'DEPT 先激发氢，再把极化转移给直接相连的碳。最后一个氢脉冲的角度不同，各类碳的正负也不同。第一行是普通碳谱，下面依次是 45°、90°、135°。' },
            { title: 'DEPT-135：CH₂ 朝下', mode: 'dept', view: 'bloch', set: { sample: 'iaa', conc: 300 }, sel: '4', text: `135° 时 CH 与 CH₃ 为正，${rf('CH₂ 为负')}。63.1 与 37.3 两条朝下，都是 CH₂。` },
            { title: 'DEPT-90：只剩 CH', mode: 'dept', view: 'molecule', set: { sample: 'iaa', conc: 300 }, sel: '2', text: '90° 时只有 CH 出峰，即 25.1 一条。135° 为正而 90° 没有的是 CH₃。171.2 的羰基碳在三张 DEPT 上都没有，因为它<em>没有直接相连的氢</em>。溶剂 CDCl₃ 也不出现。' }],
          task: { title: '找出布洛芬的 CH₂', mode: 'dept', view: 'molecule', set: { sample: 'ibu', conc: 300 }, text: '布洛芬只有一个 CH₂。在 DEPT-135 上找到它，单击那条线，或在表中选它。', test: (c) => is(c, 'ibu') && c.sel && c.P.nuc === 'C' && c.sel.nH === 2, sol: (x) => x.selSite(x.E.sites.find((g) => g.c && g.nH === 2).k), done: '45.1 ppm。旁边 45.0 是一个 CH，在普通碳谱上几乎重合，在 DEPT-135 上一负一正，立刻分开。' },
          quiz: { q: '某碳在普通碳谱上出峰，在 DEPT-45、90、135 上都没有，它是什么？', a: ['CH', 'CH₃', '季碳或羰基碳'], k: 2, why: 'DEPT 依靠直接相连的氢转移极化，没有氢的碳不出峰。' },
          sum: ['DEPT-135：CH、CH₃ 为正，CH₂ 为负。', 'DEPT-90：只有 CH。', '没有氢的碳不出现。'] },

        { name: '碳的化学位移',
          ask: '氢谱的位移只有十几个 ppm 的范围，碳谱却有两百多。这有什么好处？',
          steps: [
            { title: '四个大区', mode: 'C', tab: 'ref', view: 'molecule', set: { sample: 'aspirin', conc: 300 }, text: '由右向左：烷基碳 0 至 50，与氧相连的碳 50 至 90，烯和芳环碳 100 至 160，羰基碳 160 以上。阿司匹林的 9 个碳<em>条条分开</em>，很少重叠。' },
            { title: '两类羰基', mode: 'C', tab: 'ref', view: 'molecule', set: { sample: 'mek', conc: 300 }, sel: '3', text: '丁酮的羰基碳在 <em>209.6</em>。酮和醛在 190 以上；酸、酯、酰胺的羰基碳得到氧或氮的电子，移到 160 至 180。' },
            { title: '酯的羰基', mode: 'C', tab: 'ref', view: 'molecule', set: { sample: 'etoac', conc: 300 }, sel: '3', text: '乙酸乙酯的羰基碳在 <em>171.4</em>，与氧相连的 CH₂ 在 60.5。只看这两处，就能认出酯。' }],
          task: { title: '区分醛与酸', mode: 'C', tab: 'ref', view: 'molecule', set: { sample: 'vanillin', conc: 300 }, text: '香兰素中有一个羰基碳。选中它，判断它属于醛酮，还是酸和酯。', test: (c) => is(c, 'vanillin') && ((c.sel && c.sel.d > 185) || (c.hot && c.hot.x > 185)), sol: (x) => x.selSite(x.E.sites.find((g) => g.d > 185).k), done: 'δ 190.9，在 190 以上，是醛基。氢谱 9.83 处的单峰可以互相印证。' },
          quiz: { q: '某化合物在 170 与 52 ppm 各有一条线，氢谱 3.7 有 3H 的单峰。它含有什么基团？', a: ['甲酯 COOCH₃', '甲基酮 COCH₃', '羧酸 COOH'], k: 0, why: '170 是酯羰基，52 与 3.7 是 OCH₃ 的碳和氢。' },
          sum: ['碳谱的范围约 220 ppm，很少重叠。', '醛酮的羰基在 190 以上，酸酯在 160 至 180。', '碳谱与氢谱互相印证。'] },

        { name: '氟与磷引起的裂分',
          ask: '氟苯只有四种碳，宽带去耦的碳谱上却有八条线。去耦没有起作用吗？',
          steps: [
            { title: '去耦只针对氢', mode: 'C', view: 'molecule', set: { sample: 'phf', conc: 500 }, sel: '1', text: `¹⁹F 的自旋也是 ½，丰度 100%。去耦只照射氢，管不到氟。与氟直接相连的碳裂成两条，相距 <em>245 Hz</em>。` },
            { title: '越远越小', mode: 'C', view: 'molecule', set: { sample: 'phf', conc: 500 }, zoom: [112, 133], text: '邻位碳 21 Hz，间位 7.8 Hz，对位 3.2 Hz。间距随键数递减，正好用来判断各碳离氟有多远。' },
            { title: '三个氟：四重峰', mode: 'C', view: 'molecule', set: { sample: 'tfe', conc: 1000 }, sel: '1', zoom: [59.5, 63.5], text: '三氟乙醇的 CH₂ 隔一个碳有 3 个氟，裂成四重峰，<em>J = 36 Hz</em>。CF₃ 的碳本身也是四重峰，间距约 278 Hz，由于分散又没有增强，常常很矮。' }],
          task: { title: '在氢谱里找磷', mode: 'H', tab: 'mult', view: 'molecule', set: { sample: 'tep' }, text: '磷酸三乙酯的 OCH₂ 除了与甲基耦合，还与 ³¹P 耦合。选中它，看它是什么峰形。', test: (c) => is(c, 'tep') && c.P.nuc === 'H' && ((c.sel && c.sel.lab === 'b') || (c.hot && near(c.hot.x, 4.11, 0.08))), sol: (x) => x.selSite(x.E.sites.find((g) => g.lab === 'b').k), done: 'dq：³¹P 裂成两组，J = 8.0 Hz，每组再被甲基裂成四条，J = 7.1 Hz。两个数值接近，看上去像五重峰。' },
          quiz: { q: '宽带去耦的碳谱上，某碳仍是 J = 245 Hz 的双重峰，说明什么？', a: ['去耦功率不够', '它与氟直接相连', '它是 CH'], k: 1, why: '一键 C–F 耦合约 160 至 280 Hz。C–H 的裂分已被去耦除去。' },
          sum: ['氢去耦不能除去氟和磷引起的裂分。', '一键 C–F 耦合约 245 Hz，随键数递减。', 'n 个等价的氟同样遵守 n+1 规律。'] }] },

      { name: '动态过程与定量', src: '化学交换、混合物与内标法', lessons: [
        { name: '酰胺键的转动',
          ask: 'DMF 氮上的两个甲基写出来一模一样，谱图上却是两个峰。升高温度，它们又合成一个。发生了什么？',
          fx: `合并时 ${i('k')} = ${fr(`π${i('Δν')}`, sq('2'))}`,
          steps: [
            { title: '25 °C：两个峰', tab: 'vt', view: 'molecule', set: { sample: 'dmf', conc: 1000, B: 60 }, zoom: [2.2, 3.4], text: '酰胺的 C–N 键带有双键性质，转动困难，约 400 秒才翻转一次。一个甲基与氧同侧，一个在对侧，环境不同，出现<em>两个峰</em>。' },
            { title: '升温：变宽、靠拢', tab: 'vt', view: 'molecule', set: { sample: 'dmf', conc: 1000, B: 60, T: 110 }, zoom: [2.2, 3.4], text: '110 °C 时每秒翻转约 8 次。甲基在被测量的时间里换了位置，频率定不准，两个峰变宽并开始靠拢。' },
            { title: '合并成一个', tab: 'vt', view: 'molecule', set: { sample: 'dmf', conc: 1000, B: 60, T: 150 }, zoom: [2.2, 3.4], text: '150 °C 时每秒翻转 124 次，远快于两峰的频率差 9.6 Hz，仪器只看到平均值，成为<em>一个峰</em>。' }],
          task: { title: '找到合并温度', tab: 'vt', view: 'molecule', set: { sample: 'dmf', conc: 1000, B: 60, T: 80 }, zoom: [2.2, 3.4], text: '在 60 MHz 的仪器上转动温度旋钮，找到两个峰<em>刚好合成一个</em>的温度，误差不超过 5 °C。', test: (c) => is(c, 'dmf') && c.P.B === 60 && near(c.P.T, 123, 5.1), sol: (x) => x.user({ T: 125 }), done: '约 123 °C，此时每秒翻转约 21 次。由此算出转动的活化自由能约 87.9 kJ/mol。' },
          quiz: { q: '换到 400 MHz 的仪器，合并温度怎样变化？', a: ['升高', '不变', '降低'], k: 0, why: '两峰的频率差增大到 64 Hz，要转得更快才能平均掉，合并温度升到约 152 °C。' },
          sum: ['交换慢时出两个峰，交换快时出一个平均峰。', '合并时的速率等于 πΔν/√2。', '变温核磁可以测定转动或翻转的能垒。'] },

        { name: '环己烷的椅式翻转',
          ask: '椅式环己烷有直立氢和平伏氢两种，室温的氢谱却只有一个峰。怎样才能看到两种？',
          steps: [
            { title: '25 °C：一个尖峰', tab: 'vt', view: 'molecule', set: { sample: 'chx' }, zoom: [0.6, 2.2], text: '试样是环己烷-d₁₁，只留 1 个氢，避免相互耦合。室温下每秒翻转约 <em>30 万次</em>，直立与平伏不断互换，只看到平均位置 1.36。' },
            { title: '−50 °C：几乎看不见', tab: 'vt', view: 'molecule', set: { sample: 'chx', T: -50 }, zoom: [0.6, 2.2], text: '翻转减慢到每秒约 500 次，接近两峰的频率差 192 Hz。峰宽达到一百多赫兹，高度很低，像是<em>消失了</em>。' },
            { title: '−90 °C：分成两个', tab: 'vt', view: 'molecule', set: { sample: 'chx', T: -90 }, zoom: [0.6, 2.2], text: '每秒只翻转几次，两种氢各自出峰：平伏 1.60，直立 1.12，面积相等。' }],
          task: { title: '让两个峰分开', tab: 'vt', view: 'molecule', set: { sample: 'chx', T: -40 }, zoom: [0.6, 2.2], text: '继续降温，使 1.12 与 1.60 两个峰的半高宽都小于 <em>10 Hz</em>。', test: (c) => { const a = c.peak(1.6, 0.06), b = c.peak(1.12, 0.06); return is(c, 'chx') && a && b && a.w < 10 && b.w < 10; }, sol: (x) => x.user({ T: -85 }), done: '约 −75 °C 以下即可。DMF 需要加热才能看到合并，环己烷需要冷却才能看到分开，因为后者的能垒低得多，约 42 kJ/mol。' },
          quiz: { q: '变温时，某个峰先变宽、几乎消失，再变窄成两个。这说明什么？', a: ['试样分解了', '存在速率可变的交换过程', '匀场变差了'], k: 1, why: '交换速率与频率差相当时，峰最宽。若是匀场变差，所有的峰都会变宽。' },
          sum: ['室温下椅式翻转很快，只见平均峰。', '降温使交换变慢，两种氢分别出峰。', '峰最宽时，交换速率接近频率差。'] },

        { name: '反应转化率',
          ask: '乙酸与乙醇反应生成乙酸乙酯。不分离产物，能不能直接知道反应进行到了哪一步？',
          steps: [
            { title: '同一个基团，两个位置', tab: 'integ', view: 'molecule', set: { sample: 'ester' }, zoom: [3.5, 4.4], text: 'OCH₂ 在乙酸乙酯里是 <em>4.12</em>，在乙醇里是 <em>3.72</em>。两组峰互不重叠，又都是 2 个氢，面积比就是分子数之比。' },
            { title: '算出转化率', tab: 'integ', view: 'molecule', set: { sample: 'ester' }, text: '4.12 与 3.72 的面积比约为 2 : 1，乙醇已有约 <em>66%</em> 变成酯，正好是这个反应在等摩尔投料时的平衡转化率。下方表格给出三种组分的摩尔分数。' },
            { title: '活泼氢合成一个峰', tab: 'integ', view: 'molecule', set: { sample: 'ester' }, zoom: [5.5, 7.6], vs: 6, text: '乙酸的 COOH 与乙醇的 OH 快速交换，合成一个宽峰，位置在两者之间。它随组成移动，不宜用来定量。' }],
          task: { title: '测勾兑酒里的甲醇', tab: 'integ', view: 'molecule', set: { sample: 'jiu' }, text: '甲醇的 CH₃ 在 3.34 ppm。选中这个峰，在表格里读出甲醇的摩尔分数。', test: (c) => is(c, 'jiu') && c.hot && near(c.hot.x, 3.34, 0.02), sol: (x) => x.selPeak(x.E.A.pk.findIndex((p) => near(p.x, 3.34, 0.01))), done: '约 4.8%，配制值是 5%。甲醇有 3 个氢，乙醇的 CH₂ 有 2 个，比较之前要先<em>除以氢的个数</em>。' },
          quiz: { q: '混合物中甲的 CH₃ 积分为 3.0，乙的 CH₂ 积分为 4.0。甲与乙的摩尔比是多少？', a: ['3 : 4', '1 : 2', '2 : 1'], k: 1, why: '3.0 ÷ 3 = 1，4.0 ÷ 2 = 2，所以是 1 : 2。' },
          sum: ['面积除以氢数，得到分子的相对数目。', '选互不重叠、不交换的峰来定量。', '不需要每种组分的标准曲线。'] },

        { name: '内标法定量',
          ask: '积分只能比较同一张谱里的峰。怎样由它得到一种药物的绝对含量？',
          fx: `${fr(`${i('n')}<sub>x</sub>`, `${i('n')}<sub>s</sub>`)} = ${fr(`${i('I')}<sub>x</sub> / ${i('N')}<sub>x</sub>`, `${i('I')}<sub>s</sub> / ${i('N')}<sub>s</sub>`)}<small>I 为积分，N 为该峰的氢数，x 为待测物，s 为内标</small>`,
          steps: [
            { title: '加入称准的内标', tab: 'integ', view: 'molecule', set: { sample: 'qnmr' }, zoom: [5.8, 7.5], text: '在布洛芬里加入称准的 1,3,5-三甲氧基苯。它的芳环氢在 <em>6.09</em>，是孤立的单峰，附近没有别的信号，适合作内标。' },
            { title: '快速采集有偏差', tab: 'integ', view: 'molecule', set: { sample: 'qnmr', d1: 1 }, text: '等待 1 秒时，内标的 T₁ 较长，恢复不足，算出布洛芬 <em>71.2%</em>，比配制值 70.0% 高。' },
            { title: '等待足够', tab: 'integ', view: 'molecule', set: { sample: 'qnmr', d1: 20 }, text: '等待 20 秒，结果是 <em>70.0%</em>。定量核磁的误差可以控制在 1% 左右，而且不需要待测物自身的标准品。' }],
          task: { title: '消除偏差', tab: 'integ', view: 'molecule', set: { sample: 'qnmr', d1: 1 }, text: '调整采集条件，使表中布洛芬的摩尔分数在 <em>69.7% 到 70.3%</em> 之间。', test: (c) => { if (!is(c, 'qnmr')) return false; const m = N.moles(c.E); return m && !m.bad && near(100 * m[0].mol, 70, 0.3); }, sol: (x) => x.user({ d1: 20 }), done: '延长等待时间即可。实际工作还要求信噪比高于 150，并选用纯度已知、不挥发、不吸湿的内标。' },
          quiz: { q: '内标的哪一项性质最不重要？', a: ['纯度已知', '谱峰不与试样重叠', '与待测物结构相似'], k: 2, why: '氢核的响应与分子结构无关，所以内标不必与待测物相似。这是核磁定量的优点。' },
          sum: ['加入已知量的内标，可以求出绝对含量。', '同一张谱里，每个氢的响应相同。', '等待时间不足是定量误差的主要来源。'] }] },

      { name: '综合解谱', src: '由分子式、氢谱、碳谱推断结构', lessons: [
        { name: '解谱的步骤',
          ask: '拿到分子式 C₄H₈O₂ 和一张氢谱，从哪里入手？',
          fx: `不饱和度 = ${i('C')} + 1 − ${fr(`${i('H')} − ${i('N')}`, '2')}<small>卤素按氢计</small>`,
          steps: [
            { title: '第一步：不饱和度', tab: 'guess', view: 'magnet', set: { sample: 'u1' }, text: 'C₄H₈O₂ 的不饱和度是 4 + 1 − 4 = <em>1</em>，有一个双键或一个环。含两个氧，先想到酯或酸。' },
            { title: '第二步：数氢', tab: 'integ', view: 'magnet', set: { sample: 'u1' }, text: '三组峰，积分 3 : 2 : 3。3.67 处是 3H 的单峰，位移说明它<em>与氧相连</em>，是 OCH₃。没有 10 ppm 以上的宽峰，排除羧酸。' },
            { title: '第三步：看裂分', tab: 'mult', view: 'magnet', set: { sample: 'u1' }, hot: 2.33, text: '2.33（2H，q）与 1.14（3H，t），J 都是 7.6 Hz，是一个<em>乙基</em>。乙基的 CH₂ 在 2.33，不在 4.1，说明它连着羰基，而不是氧。' }],
          task: { title: '写出结构', tab: 'guess', view: 'magnet', set: { sample: 'u1' }, text: '把三个碎片拼起来：OCH₃、C=O、CH₂CH₃。在“结构推断”页选中候选结构，再按“确认”。', test: (c) => is(c, 'u1') && c.known, sol: (x) => x.confirmGuess('mepr'), done: '丙酸甲酯。它与乙酸乙酯的碎片几乎相同，差别只在哪一个烷基连着氧，由位移就能分辨。' },
          quiz: { q: 'C₈H₈O 的不饱和度是多少？', a: ['4', '5', '6'], k: 1, why: '8 + 1 − 4 = 5。苯环占 4，还余 1，常见的是羰基。' },
          sum: ['先算不饱和度。', '再依次看积分、位移和裂分。', '最后拼接碎片，并核对每一个峰。'] },

        { name: '芳香族未知物',
          ask: '分子式 C₉H₁₀O₂，芳环区有两组“双重峰”，各 2 个氢。能读出多少信息？',
          steps: [
            { title: '不饱和度 5', tab: 'integ', view: 'magnet', set: { sample: 'u2' }, text: '9 + 1 − 5 = 5。苯环占 4，还剩 1。积分 2 : 2 : 3 : 3，两组芳环氢各 2 个，是<em>对位二取代</em>。' },
            { title: '两个甲基', tab: 'ref', view: 'magnet', set: { sample: 'u2' }, hot: 3.87, text: '3.87 与 2.55 都是 3H 的单峰。3.87 是连在苯环上的 OCH₃；2.55 在羰基旁边的范围，是 COCH₃。' },
            { title: '碳谱印证', mode: 'C', tab: 'peak', view: 'magnet', set: { sample: 'u2', conc: 300 }, text: '最左边一条在 <em>196.7</em>，是酮，不是酯。163.5 是连着氧的芳环碳。9 个碳只有 7 条线，因为对位取代使两对芳环碳等价。' }],
          task: { title: '确认结构', tab: 'guess', view: 'magnet', set: { sample: 'u2' }, text: '四种候选结构的分子式相同。选出与氢谱、碳谱都相符的一种并确认。', test: (c) => is(c, 'u2') && c.known, sol: (x) => x.confirmGuess('pmap'), done: '对甲氧基苯乙酮。甲氧基推电子、乙酰基拉电子，两组芳环氢才会分得这样开。' },
          quiz: { q: '同一分子式下，若碳谱最左边一条在 166 而不是 197，应考虑什么？', a: ['酮', '酯或酸', '醇'], k: 1, why: '酯、酸的羰基碳在 160 至 180，酮在 190 以上。' },
          sum: ['芳环占 4 个不饱和度。', '2H + 2H 的“双重峰”提示对位取代。', '羰基的种类由碳谱判断最可靠。'] },

        { name: '分清异构体',
          ask: '未知样 3 的分子式仍是 C₉H₁₀O₂，芳环氢却只有一堆，积分为 5。它与上一讲差在哪里？',
          steps: [
            { title: '单取代苯', tab: 'integ', view: 'magnet', set: { sample: 'u3' }, text: '7.34 附近有 5 个氢，是<em>单取代</em>苯环，而且几乎挤在一起，说明苯环直接连着的是饱和碳。若直接连羰基，邻位氢会移到 8 附近。' },
            { title: '5.10 的单峰', tab: 'ref', view: 'magnet', set: { sample: 'u3' }, hot: 5.1, text: '2 个氢，没有裂分，位移高达 5.10。只有同时连着<em>苯环和氧</em>的 CH₂ 才会这样，即 ArCH₂O。' },
            { title: 'DEPT 核对', mode: 'dept', view: 'magnet', set: { sample: 'u3', conc: 300 }, text: '66.3 在 DEPT-135 上朝下，确是连氧的 CH₂；170.8 是酯羰基，20.9 是 CH₃CO。' }],
          task: { title: '确认结构', tab: 'guess', view: 'magnet', set: { sample: 'u3' }, text: '注意排除苯甲酸乙酯：它的邻位芳环氢在 8.0，OCH₂ 是四重峰。', test: (c) => is(c, 'u3') && c.known, sol: (x) => x.confirmGuess('bnoac'), done: '乙酸苄酯，茉莉香气的主要成分之一。' },
          quiz: { q: '下列哪个信号能直接排除“苯丙酸”？', a: ['没有 10 ppm 以上的宽峰', '芳环氢积分为 5', '不饱和度为 5'], k: 0, why: '苯丙酸含有羧基，应在 11 附近有一个宽峰。后两项对两者都成立。' },
          sum: ['单取代苯有 5 个芳环氢。', 'ArCH₂O 的氢在 5.1 附近，为单峰。', '排除法与正面证据同样重要。'] },

        { name: '含氮的未知物',
          ask: '未知样 4 的分子式是 C₉H₁₁NO₂。4.05 处有一个宽峰，积分为 2，它是什么？',
          steps: [
            { title: '读出乙氧基', tab: 'mult', view: 'magnet', set: { sample: 'u4' }, hot: 4.31, text: '4.31（2H，q）与 1.36（3H，t），J = 7.1 Hz，是连着氧的乙基。位移 4.3 说明它是<em>酯</em>的 OCH₂CH₃。' },
            { title: '重水交换', tab: 'integ', view: 'magnet', set: { sample: 'u4', d2o: true }, refs: [['未加重水', { d2o: false }]], text: '加重水后，4.05 处的宽峰消失，它是<em>活泼氢</em>。2 个氢，又有一个氮，应是 NH₂。' },
            { title: '芳环的位移', tab: 'ref', view: 'magnet', set: { sample: 'u4' }, hot: 6.64, text: '两组各 2H，对位取代。其中一组在 <em>6.64</em>，比苯低得多，它的邻位有强推电子的氨基；另一组 7.86，邻位有酯基。' }],
          task: { title: '确认结构', tab: 'guess', view: 'magnet', set: { sample: 'u4' }, text: '候选中有一种是邻位取代，它的芳环有四种氢。选出正确的结构。', test: (c) => is(c, 'u4') && c.known, sol: (x) => x.confirmGuess('benzocaine'), done: '对氨基苯甲酸乙酯，即局部麻醉药苯佐卡因。' },
          quiz: { q: '4-(甲氨基)苯甲酸甲酯的分子式也是 C₉H₁₁NO₂。怎样最快排除它？', a: ['它没有乙基的四重峰和三重峰', '它的芳环氢不是 4 个', '它没有羰基'], k: 0, why: '它有两个甲基，都不与 CH₂ 相邻，不会出现 q 与 t。' },
          sum: ['宽峰、可交换、含氮，考虑 NH₂。', '氨基使邻位氢移到 6.6 附近。', '四重峰的位移说明乙基连着什么。'] },

        { name: '天然产物：综合练习',
          ask: '丁香油的主要成分，分子式 C₁₀H₁₂O₂。把氢谱、碳谱和 DEPT 全部用上，能推出它的结构吗？',
          steps: [
            { title: '烯丙基', tab: 'mult', view: 'magnet', set: { sample: 'u5' }, zoom: [4.95, 6.1], hot: 5.97, text: '5.95（1H，ddt，J = 17.0、10.0、6.7 Hz）与 5.06（2H），是末端双键 CH=CH₂。6.7 Hz 说明它旁边还有一个 CH₂，即 <em>CH₂–CH=CH₂</em>。' },
            { title: '芳环上的三个基团', tab: 'integ', view: 'magnet', set: { sample: 'u5' }, text: '芳环氢只有 3 个，是三取代苯。3.87（3H，s）是 OCH₃；5.54（1H，s）加重水会消失，是酚羟基；3.32（2H）是连着苯环的 CH₂。' },
            { title: '碳谱与 DEPT', mode: 'dept', view: 'magnet', set: { sample: 'u5', conc: 300 }, text: '115.5 与 39.9 在 DEPT-135 上朝下，是 =CH₂ 与 ArCH₂。146.4、143.9、131.9 三条在 DEPT 上都不出现，是环上带取代基的碳，前两个<em>连着氧</em>。' }],
          task: { title: '确认结构', tab: 'guess', view: 'magnet', set: { sample: 'u5' }, text: '异丁香酚的双键与苯环共轭，末端是甲基。根据是否有 =CH₂ 作出判断并确认。', test: (c) => is(c, 'u5') && c.known, sol: (x) => x.confirmGuess('eugenol'), done: '丁香酚。确认之后，归属标在谱图上，可以在“分子”视角里逐个核对。' },
          quiz: { q: '区分丁香酚与异丁香酚，看哪一处最直接？', a: ['OCH₃ 的单峰', '1.8 ppm 附近有没有 3H 的双重峰', '酚羟基的位移'], k: 1, why: '异丁香酚末端是 =CH–CH₃，甲基在 1.8 附近被裂成双重峰；丁香酚没有这个甲基。' },
          sum: ['先找特征碎片，再确定连接次序。', 'DEPT 与普通碳谱对照，分出 CH、CH₂、CH₃ 和不连氢的碳。', '每个峰都要能在结构中找到归属。'] }] },
    ],
  };
})();
