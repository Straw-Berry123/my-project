/* 教程：四个单元、十六讲微课。每讲依次是提问（ask）、演示（steps）、动手（task）、自测（quiz）与小结（sum）。
 * 单元与节次的编排参照教材目录，正文、例子与数值均为自撰，数值由本软件的引擎算出，由 tests/course.js 核对。
 * set 为参数，view 为视角，spot 为光束停驻位置（样品坐标 x,z），row 为逐点扫描的起始行，split 为 SE 与 BSE 的分界。
 * task.test(c) 判断是否做到，c = { P 参数, s 平坦区统计, se 与 bse 光束处产额, spot 是否定点, mat 物相, at 落点, R 射程 µm, px 像素 nm, view 视角 }；
 * task.sol 是一组能通过的操作，供测试使用。 */
(function () {
  const SEM = window.SEM, P = SEM.sample.spots;
  const base = { kv: 10, spot: 40, tilt: 0, dwell: 3, couple: true, Z: [14, 29, 79], fov: 9.6, cx: 0, cz: 0, mode: 'SE', scan: 'slow' };
  const at = (o) => ({ ...base, scan: 'spot', ...o }), scan = (o) => ({ ...base, ...o });
  const lines = (o) => scan({ fov: 3.4, cx: -3.0, cz: 2.0, ...o }), held = (o) => lines({ couple: false, heldCurrent: 16, ...o }), eutectic = { fov: 4.4, cx: 2.25, cz: 1.7 }, buried = { fov: 4.4, cx: 2.75, cz: 0.02 }, first = { fov: 4.4, cx: 1.45, cz: 0.75 };
  const fr = (a, b) => `<span class="fr"><span>${a}</span><span>${b}</span></span>`, sq = (a) => `<span class="sq">√<span>${a}</span></span>`, gap = '<span class="gap"></span>';
  const se = (t) => `<span class="se">${t}</span>`, bse = (t) => `<span class="bse">${t}</span>`, eb = (t) => `<span class="eb">${t}</span>`;

  SEM.course = {
    book: '第一至第三单元的顺序参照周玉主编《材料分析方法（第 4 版）》（机械工业出版社）第七章第四节与第十二章；第四单元参照 Goldstein 等 <a href="https://doi.org/10.1007/978-1-4939-6676-9" target="_blank" rel="noreferrer">Scanning Electron Microscopy and X-Ray Microanalysis</a>（第 4 版，Springer）第 10、11 章。只借用章节编排，讲解、例子和数值由本软件自撰并计算，与两本教材的作者和出版社无关。数值来自简化模型，用来理解趋势，不能当作实验数据。',
    units: [
      { name: '电子束与样品的作用', src: '教材 §7-4，Goldstein 第 1–3 章', lessons: [
        { name: '一束电子打进样品', sec: '§7-4',
          ask: '束斑只有 40 nm，信号却可能来自一微米之外。电子进入样品以后去了哪里？',
          fx: `<i>R</i> = ${fr('0.0276 <i>A</i> <i>E</i><sup>1.67</sup>', '<i>Z</i><sup>0.89</sup> <i>ρ</i>')}<small>Kanaya–Okayama 射程：R 为 µm，E 为 kV，ρ 为 g/cm³</small>`,
          steps: [
            { title: '作用体积', set: at(), spot: P.flat, view: 'volume', text: `地面以下的每条细线是一个电子的径迹。它被原子核反复偏转，又一路损失能量，许多电子合起来散成一团，叫${eb('作用体积')}。10 kV 时硅里的射程约 <em>1.5 µm</em>，是束斑的近四十倍。` },
            { title: '电压加倍，射程不止加倍', set: at({ kv: 20 }), spot: P.flat, view: 'volume', text: '电压从 10 kV 升到 20 kV，射程从 1.5 µm 增到 <em>4.7 µm</em>，约为原来的 3.2 倍。它与电压的 1.67 次方成正比。' },
            { title: '换成金：缩成一小团', set: at({ Z: [79, 29, 79] }), spot: P.flat, view: 'volume', text: '电压回到 10 kV，基底换成金。原子核电荷多，偏转更强；密度又大，能量损失更快。射程只剩 <em>0.27 µm</em>，不到硅的五分之一。' }],
          task: { title: '把射程调到 0.5 µm 左右', set: at({ kv: 20 }), spot: P.flat, view: 'volume', text: '样品是硅，不要更换。先用公式估算电压，再转动加速电压旋钮，让“作用体积”标注里的射程落在 0.4–0.6 µm。', test: (c) => c.P.Z[0] === 14 && c.mat === 0 && c.R >= 0.4 && c.R <= 0.6, sol: { set: { kv: 5.2 } }, done: '大约 5 kV。想让信号只来自浅层，最直接的办法是降低电压。' },
          quiz: { q: '同一块样品，电压从 5 kV 升到 20 kV，射程大约变为原来的几倍？', a: ['4 倍', '10 倍', '16 倍'], k: 1, why: '4<sup>1.67</sup> ≈ 10。射程随电压增长得比正比快，比平方慢。' },
          sum: ['信号来自作用体积，不只来自束斑照到的那一点。', '电压越高，作用体积越大。', '原子序数和密度越大，作用体积越小。'] },

        { name: '背散射电子：转身出来的电子', sec: '§7-4',
          ask: '有些入射电子在样品里转了个弯，又从表面出来。它们带回了什么信息？',
          fx: `<i>η</i> = ${fr('背散射电子数', '入射电子数')}`,
          steps: [
            { title: '每五个回来一个', set: at({ mode: 'BSE' }), spot: P.flat, view: 'volume', text: `${bse('橙色径迹')}是重新穿出表面的入射电子，飞向正上方的环形探测器。10 kV 时硅的背散射系数 η 约为 <em>0.2</em>。探测器只覆盖一部分角度，右下剖面屏的读数因此更低，约 0.05。` },
            { title: '换成金：每两个回来一个', set: at({ mode: 'BSE', Z: [79, 29, 79] }), spot: P.flat, view: 'volume', text: '金的原子核电荷多，一次散射就可能让电子掉头。η 升到约 <em>0.5</em>，剖面屏上的读数是硅的四倍左右。这就是 BSE 图像能分辨成分的原因。' },
            { title: '它们到过多深', set: at({ mode: 'BSE', kv: 20 }), spot: P.flat, view: 'volume', text: '回到硅，电压 20 kV。看“BSE 来源深度”：九成背散射电子到过的深度不超过约 <em>1.2 µm</em>，是射程的四分之一。BSE 图像反映的是表面以下一层，不只是表面。' }],
          task: { title: '让更多电子掉头', set: at({ mode: 'BSE' }), spot: P.flat, view: 'volume', text: '光束不动。转动原子序数旋钮更换基底，让剖面屏上 BSE 的“光束处”读数超过 0.13。', test: (c) => c.spot && c.mat === 0 && c.bse > 0.13, sol: { set: { Z: [47, 29, 79] } }, done: '原子序数要到 40 左右。η 随原子序数先快后慢地上升，重元素之间反而不容易分开。' },
          quiz: { q: '两块抛光的样品，一块是铝（13 号），一块是铜（29 号）。BSE 图像里哪块更亮？', a: ['铝', '铜', '一样亮'], k: 1, why: '本模拟中 10 kV 下 η 分别约为 0.18 和 0.33。铜的背散射电子多，图像更亮。' },
          sum: ['背散射电子是掉头出来的入射电子，能量高。', 'η 随原子序数增大，BSE 图像因此能区分成分。', '它们来自射程四分之一左右的深度以内。'] },

        { name: '二次电子：只来自表面几纳米', sec: '§7-4',
          ask: '作用体积有一微米多深，SE 图像却能显示几十纳米的细节。为什么？',
          steps: [
            { title: '能量太低，走不远', set: at(), spot: P.flat, view: 'volume', text: `二次电子是被打出来的样品电子，能量只有几电子伏。沿途处处都在产生，但只有<em>表面几纳米以内</em>的才能逃出。${se('青色弧线')}是逃出来的那些，它们被 E–T 探测器吸向右侧。` },
            { title: '两种来路', set: at(), spot: P.flat, view: 'volume', text: '入射电子刚进门时打出的叫 SE1，紧贴束斑，带着细节。背散射电子出门时又打出一批，叫 SE2，散布在 <em>0.7 µm</em> 宽的范围里，成了一层背景。这里 SE2 接近四成。' },
            { title: '电压降低，产额升高', set: at({ kv: 2 }), spot: P.flat, view: 'volume', text: '电压降到 2 kV。电子走得浅，能量集中留在表层，更多二次电子来得及逃出。平坦处的 SE 读数从 0.08 升到约 <em>0.30</em>。' }],
          task: { title: '让平坦处也变亮', set: at(), spot: P.flat, view: 'volume', text: '光束停在平坦的硅上，不移动、不倾斜，也不换元素。让剖面屏上 SE 的“光束处”读数超过 0.2。', test: (c) => c.spot && c.mat === 0 && c.P.Z[0] === 14 && c.P.tilt < 3 && c.P.kv <= 3.6 && c.se > 0.2, sol: { set: { kv: 3 } }, done: '降到 3 kV 左右就够了。低电压下 SE 信号强，这也是低电压成像的好处之一。' },
          quiz: { q: '为什么二次电子图像主要反映表面？', a: ['二次电子只在表面产生', '深处产生的二次电子逃不出来', '探测器只对着表面'], k: 1, why: '电子经过的地方都会产生二次电子，但它们能量低，在固体里只能走几纳米。' },
          sum: ['二次电子能量只有几电子伏，只有表面几纳米内的能逃出。', 'SE1 带着细节，SE2 是背散射电子带来的背景。', '降低电压，二次电子产额升高。'] },

        { name: '信号来自多宽的范围', sec: 'Goldstein 1–3',
          ask: '同一束电子同时给出 SE 和 BSE 两种图像，清晰程度却不一样。差别从哪里来？',
          steps: [
            { title: '硅，10 kV', set: at({ mode: 'BSE' }), spot: P.flat, view: 'volume', text: `地面上的两道括线标出九成信号的来源宽度，${se('SE')} 与 ${bse('BSE')} 相差不大。但 SE 有一多半挤在束斑正下方，BSE 则均匀摊开。所以控制台上的等效刀口宽度，SE 是 37 nm，BSE 却约有 <em>220 nm</em>。` },
            { title: '金，10 kV', set: at({ mode: 'BSE', Z: [79, 29, 79] }), spot: P.flat, view: 'volume', text: '作用体积缩小，BSE 只能从束斑附近出来，等效宽度降到约 <em>35 nm</em>，与 SE 几乎相同。同样的参数，不同材料的分辨率可以差好几倍。' },
            { title: '硅，20 kV', set: at({ mode: 'BSE', kv: 20 }), spot: P.flat, view: 'volume', text: 'BSE 的等效宽度扩大到约 <em>800 nm</em>，SE 却仍在 39 nm 附近。电压升高时，SE2 铺得更宽、更淡，SE1 依旧紧跟束斑。' }],
          task: { title: '让 BSE 也清晰起来', set: at({ mode: 'BSE' }), spot: P.flat, view: 'volume', text: '样品是硅，不要更换。让分辨率表上 BSE 的读数小于 100 nm。', test: (c) => c.P.mode === 'BSE' && c.P.Z[0] === 14 && c.P.region === 0 && c.s.resBSE < 100, sol: { set: { kv: 5 } }, done: '电压要降到 6 kV 以下。只缩小束斑没有用，因为限制它的是作用体积。' },
          quiz: { q: '用 15 kV 看铝合金的 BSE 图像，细节发糊。最有效的办法是什么？', a: ['把束斑从 40 nm 减到 20 nm', '降低加速电压', '延长驻留时间'], k: 1, why: '轻元素里的作用体积有几微米，束斑早已不是瓶颈。延长驻留时间只能减少噪声。' },
          sum: ['SE 的清晰度主要由束斑决定。', 'BSE 的清晰度主要由作用体积决定。', '先看清被什么限制，再决定调哪个旋钮。'] },
      ] },

      { name: '仪器与成像', src: '教材 §12-1、§12-3', lessons: [
        { name: '从电子枪到探测器', sec: '§12-1',
          ask: '光学显微镜靠透镜放大物体的像。扫描电镜的透镜却不参与成像，图像是怎样得到的？',
          steps: [
            { title: '镜筒：把电子束缩细', set: scan(), view: 'column', text: '电子枪在上方，发出的电子经加速后向下。镜筒里的磁透镜（铜色为线圈）<em>把电子束逐级缩小</em>，落到样品上只有几纳米到几百纳米。透镜的任务到此为止。' },
            { title: '样品室：两个探测器', set: scan(), view: 'chamber', text: `扫描线圈让电子束左右偏转，在样品上逐行移动。侧面的 E–T 探测器收集${se('二次电子')}，物镜下方的环形探测器收集${bse('背散射电子')}。两者同时工作。` },
            { title: '逐点计数，拼成图像', set: scan({ scan: 'trace' }), row: P.pyramidTop, view: 'sample', text: '电子束每停一处，就数一次信号，屏幕上对应的像素按多少显示明暗。扫完一行再扫下一行。<em>图像是一张计数的地图</em>，不是透镜投出来的影像。' }],
          task: { title: '指哪里，打哪里', set: scan(), view: 'chamber', text: '在右侧监视器上单击，把光束停在任意一颗金球上，再看左边的样品室里光束落在哪里。', test: (c) => c.spot && c.mat === 2, sol: { spot: P.sphere }, done: '屏幕上的每个像素都对应样品上的一个位置。也可以反过来，直接在样品上单击。' },
          quiz: { q: '扫描电镜图像上某处很亮，直接说明什么？', a: ['那里的位置更高', '电子束停在那里时，探测器收到的信号更多', '那里被放大得更多'], k: 1, why: '亮度只代表信号多少。信号为什么多，可能是形貌、成分或倾斜造成的，需要进一步判断。' },
          sum: ['电子枪 → 磁透镜 → 扫描线圈 → 样品 → 探测器。', '透镜只负责缩小束斑。', '图像由逐点计数拼成，亮度代表信号多少。'] },

        { name: '放大倍数与像素', sec: '§12-3',
          ask: '从一千倍调到一万倍，没有更换任何透镜。改变的是什么？',
          fx: `<i>M</i> = ${fr('屏幕上的宽度', '扫描的宽度')}${gap}像素 = ${fr('视场', '每行像素数')}`,
          steps: [
            { title: '视场 9.6 µm', set: scan(), view: 'sample', text: '电子束在 9.6 µm 宽的范围内往返，每行 480 个像素，<em>一个像素代表 20 nm</em>。比它更小的细节，即使束斑再细也记录不下来。' },
            { title: '只缩小扫描范围', set: lines(), view: 'sample', text: '视场减到 3.4 µm，屏幕大小没有变，放大倍数就升到原来的 2.8 倍。一个像素现在代表 <em>7 nm</em>。改变的只有电子束偏转的幅度。' },
            { title: '空放大', set: lines({ fov: 2, spot: 120, couple: false, heldCurrent: 16, dwell: 10, cx: -1.7 }), view: 'sample', text: '视场再减到 2 µm，像素只有 4 nm，束斑却有 120 nm。相邻像素看到的几乎是同一片区域，<em>放大的只是模糊</em>。这叫空放大。' }],
          task: { title: '让一个像素小于 8 nm', set: scan(), view: 'sample', text: '每行有 480 个像素。先算出视场应小于多少，再在监视器上滚动滚轮放大。视场的数值显示在图像下方。', test: (c) => c.px < 8, sol: { set: { fov: 3.4 } }, done: '480 × 8 nm = 3.84 µm，视场要小于它。' },
          quiz: { q: '视场 48 µm，每行 480 个像素，束斑 10 nm。能分辨的细节由什么决定？', a: ['束斑', '像素', '驻留时间'], k: 1, why: '一个像素代表 100 nm，远大于束斑。这时应先放大，再考虑缩小束斑。' },
          sum: ['放大倍数由扫描范围决定，与透镜无关。', '像素大于束斑时，细节会漏掉。', '像素远小于束斑时，是空放大。'] },

        { name: '束斑多大才分得清', sec: '§12-3',
          ask: '两条沟槽靠得越来越近，到什么时候会糊成一片？',
          steps: [
            { title: '束斑 10 nm', set: held({ spot: 10, dwell: 10 }), view: 'sample', text: '六条沟槽从 440 nm 逐级变窄，最窄的两条都是 <em>120 nm</em>。束流先固定在 16 pA，电子数不随束斑变化。束斑 10 nm 时，每条沟槽的边缘都很锐利。' },
            { title: '束斑 120 nm', set: held({ spot: 120, dwell: 10 }), view: 'sample', text: '束斑与最窄的沟槽一样宽。光束还没有完全离开一侧的边缘，就碰到了另一侧，明暗差别<em>减小到不足原来的一半</em>，但还数得清。' },
            { title: '束斑 260 nm', set: held({ spot: 260, dwell: 10 }), view: 'sample', text: '最窄的两条消失了，宽的几条还在。电子数和刚才一样多，画面并不嘈杂，<em>再多的电子也补不回被束斑抹掉的细节</em>。' }],
          task: { title: '数出六条沟槽', set: held({ spot: 260, dwell: 10 }), view: 'sample', text: '减小束斑，直到最窄的两条也能分清，再看分辨率表的读数。', test: (c) => c.P.spot <= 130 && c.P.fov < 6, sol: { set: { spot: 80 } }, done: '束斑要不大于沟槽的宽度。束斑减小后，分辨率表的指针也随之右移。' },
          quiz: { q: '15 kV 下硅的 BSE 等效宽度约为 0.45 µm。把束斑从 40 nm 减到 10 nm，会怎样？', a: ['清晰约四倍', '几乎没有变化', '变得更模糊'], k: 1, why: '限制它的是作用体积，不是束斑。这时应降低电压。' },
          sum: ['要分清细节，束斑应小于细节的尺寸。', '分辨率取束斑、像素、作用体积三者中最大的一个。', '电子数再多，也不能提高分辨率。'] },

        { name: '怎样压低噪声', sec: 'Goldstein 8',
          ask: '图像上满是雪花点。是探测器坏了吗？',
          fx: `<i>N</i> = ${fr('<i>I τ</i>', '<i>e</i>')}${gap}信噪比 ∝ ${sq('<i>N</i>')}<small>I 为束流，τ 为驻留时间，e 为电子电荷</small>`,
          steps: [
            { title: '每个像素只有 30 个电子', set: held({ spot: 10, dwell: 0.3 }), view: 'sample', text: '束流 16 pA，每个像素停 300 ns，只打下约 <em>30 个电子</em>。产生多少二次电子全凭机会，相邻像素之间忽多忽少，信噪比只有 1.4。' },
            { title: '停留时间加到 10 倍', set: held({ spot: 10, dwell: 3 }), view: 'sample', text: '电子数增到约 300，信噪比升到 <em>4.4</em>。电子多了 10 倍，信噪比只提高 √10 ≈ 3.2 倍。' },
            { title: '再长一些', set: held({ spot: 10, dwell: 10 }), view: 'sample', text: '约 1000 个电子，信噪比 8.1，颗粒感基本消失。束斑始终没有动，分辨率表的指针也不动：<em>细节没有变多，只是更可信</em>。' }],
          task: { title: '刚好够用', set: held({ spot: 10, dwell: 0.3 }), view: 'sample', text: '让信噪比表的指针离开红区（大于 5），但驻留时间不要超过 6 µs。', test: (c) => c.P.mode === 'SE' && !c.P.couple && c.s.snrSE >= 5 && c.P.dwell <= 6, sol: { set: { dwell: 4.5 } }, done: '大约 4 µs 就够了。信噪比低于 5 时，与信号强度相当的明暗差别也难以可靠辨认，这叫 Rose 判据。' },
          quiz: { q: '信噪比是 3，想提高到 6。驻留时间要变为原来的几倍？', a: ['2 倍', '4 倍', '8 倍'], k: 1, why: '信噪比与电子数的平方根成正比，要提高到 2 倍，电子数就要变为 4 倍。' },
          sum: ['噪声来自电子计数的涨落。', '信噪比与每个像素电子数的平方根成正比。', '延长时间减少噪声，但不增加细节。真实样品还会积碳和漂移，时间不能无限长。'] },

        { name: '清晰与干净的取舍', sec: '§12-3',
          ask: '束斑越小，图像越清晰。那为什么不一直用最小的束斑？',
          fx: '<i>I</i> ∝ <i>d</i>²<small>电子枪亮度一定时，束流 I 与束斑直径 d 的平方成正比</small>',
          steps: [
            { title: '小束斑：清晰但嘈杂', set: lines({ spot: 10 }), view: 'sample', text: '现在束流随束斑变化，与真实仪器一致。束斑 10 nm 时，束流只剩 1 pA，每个像素约 19 个电子。<em>分辨率表很好，信噪比表只有 1.1。</em>' },
            { title: '大束斑：干净但模糊', set: lines({ spot: 100 }), view: 'sample', text: '束斑放大到 10 倍，束流增到 100 倍。噪声几乎看不见了，窄沟槽却变糊。两根指针<em>朝相反的方向走</em>。' },
            { title: '用时间来换', set: lines({ spot: 10, dwell: 30 }), view: 'sample', text: '束斑回到 10 nm，驻留时间加到 30 µs。信噪比升到 3.5，细节也保住了。代价是一幅图要扫 <em>10 倍的时间</em>，真实样品可能因此漂移或积碳。' }],
          task: { title: '拍一张合格的图', set: lines({ spot: 10 }), view: 'sample', text: '不要关掉“束流随束斑变化”。同时做到两点：SE 分辨率小于 30 nm，信噪比大于 5。', test: (c) => c.P.mode === 'SE' && c.P.couple && c.s.resSE < 30 && c.s.snrSE > 5, sol: { set: { spot: 28, dwell: 10 } }, done: '束斑 20–30 nm，再配合较长的驻留时间就能做到。先按细节定束斑，再用时间补足信噪比。' },
          quiz: { q: '电子枪亮度不变，束斑直径减半，驻留时间也不变。每个像素的电子数变为原来的多少？', a: ['1/2', '1/4', '不变'], k: 1, why: '束流与直径的平方成正比，直径减半，束流变为四分之一。' },
          sum: ['束斑减小，束流按平方下降。', '分辨率与信噪比要分开看，也要一起权衡。', '先定束斑，再定时间。'] },
      ] },

      { name: '衬度：读懂明暗', src: '教材 §12-4、§12-5', lessons: [
        { name: '棱边为什么发亮', sec: '§12-4',
          ask: 'SE 图像里，台阶的边缘总有一条亮线。那里的材料并没有不同，为什么更亮？',
          steps: [
            { title: '先停在平坦处', set: at(), spot: P.flat, view: 'volume', text: `二次电子只能从表面几纳米内逃出，平坦处只有<em>上方一个出口</em>。记下剖面屏上的 SE 读数：约 0.08。` },
            { title: '移到台阶边缘', set: at(), spot: P.pyramidEdge, view: 'volume', text: `侧壁成了第二个出口。散射到侧壁附近的电子也能打出二次电子，${se('青色弧线')}明显变密，读数升到平坦处的<em>四倍多</em>。这叫棱边效应。` },
            { title: '逐点扫过台阶', set: scan({ scan: 'trace' }), row: P.pyramidTop, view: 'sample', text: `看监视器下方的剖面：<em>形貌</em>每出现一个台阶，${se('SE 曲线')}就在同一位置冒出一个尖峰，图像上留下一条亮线。` }],
          task: { title: '找到更亮的地方', set: at(), spot: P.flat, view: 'sample', text: '在监视器上单击或拖动，找一处 SE 的“光束处”读数超过 0.5 的位置。先想一想，哪里的出口最多？', test: (c) => c.spot && c.se > 0.5, sol: { spot: P.sphereLimb }, done: '小球和晶体的边缘最亮：电子贴着表面穿过，路程几乎都在逃逸深度以内。' },
          quiz: { q: '一颗光滑的小球，SE 图像里哪里最亮？', a: ['顶部中央', '边缘一圈', '各处一样'], k: 1, why: '电子束在边缘几乎擦着表面进入，逃逸深度内的路程最长，还能从侧面逃出。' },
          sum: ['出口越多，二次电子越多。', '棱边、尖端和小颗粒的边缘会发亮。', '亮边不代表成分不同。'] },

        { name: '倾斜样品', sec: '§12-4',
          ask: '拍粗糙断口时，常把样品倾斜几十度。这样做有什么好处？',
          fx: `<i>δ</i>(<i>θ</i>) ≈ ${fr('<i>δ</i>₀', 'cos <i>θ</i>')}<small>δ₀ 为垂直入射时的二次电子产额</small>`,
          steps: [
            { title: '垂直入射', set: at(), spot: P.flat, view: 'volume', text: `光束垂直落在平坦处，${eb('作用体积')}左右对称。大部分能量留在远离表面的深处，二次电子出不来，读数约 0.08。` },
            { title: '倾转 55°', set: at({ tilt: 55 }), spot: P.flat, view: 'volume', text: '径迹贴着表面展开，在逃逸深度内的路程变长，SE 读数升到垂直入射时的 <em>2 倍左右</em>。比 1/cos θ 给出的 1.7 倍还多，因为背散射电子也增加了。' },
            { title: '代价：图像被压扁', set: scan({ tilt: 55 }), view: 'sample', text: '沿倾斜方向，长度在图像上缩短为 cos 55° ≈ <em>0.57 倍</em>：圆形的共晶区变成了椭圆。量尺寸时要除以 cos θ 换算回去。' }],
          task: { title: '让平坦处亮 1.5 倍', set: at(), spot: P.flat, view: 'volume', text: '只转动入射角旋钮，让平坦处的 SE 读数达到 0.12 以上。', test: (c) => c.spot && c.mat === 0 && c.P.kv >= 9.5 && c.P.Z[0] === 14 && c.P.tilt >= 25 && c.se >= 0.12, sol: { set: { tilt: 45 } }, done: '大约 40° 就够了。粗糙表面的各个小面朝向不同，明暗因此不同，这就是形貌衬度。' },
          quiz: { q: '样品倾斜 60°，沿倾斜方向实际长 2 µm 的线段，在图像上量得多长？', a: ['1 µm', '2 µm', '4 µm'], k: 0, why: '2 µm × cos 60° = 1 µm。' },
          sum: ['倾斜使二次电子产额增加。', '各小面的倾角不同，形成形貌衬度。', '沿倾斜方向的尺寸要除以 cos θ。'] },

        { name: '同一束电子，两种图像', sec: '§12-4、§12-5',
          ask: '图像上有一条亮线和一块亮斑。怎样判断它们来自形貌，还是来自成分？',
          steps: [
            { title: '左边 SE，右边 BSE', set: scan({ mode: 'SPLIT' }), split: 0.5, view: 'chamber', text: `两个探测器同时计数，得到同一处的两幅图像。向右拖动图像中间的手柄，再拖回来：台阶的亮边在 ${se('SE')} 里很醒目，在 ${bse('BSE')} 里几乎消失。` },
            { title: '台阶边缘：亮在 SE', set: at({ mode: 'SPLIT' }), spot: P.pyramidEdge, view: 'volume', text: 'SE 读数是平坦处的四倍多，BSE 读数却和平坦处相近。材料没有变，变的是出口。<em>SE 亮而 BSE 不亮，多半是形貌。</em>' },
            { title: '磨平的共晶区：两边都亮', set: at({ mode: 'SPLIT', ...eutectic }), split: 0.5, spot: P.lamella, view: 'volume', text: '光束停在铜片层上。圆形区域没有起伏，铜的 BSE 信号却约为硅的 2.4 倍，这只能来自成分。铜的 SE 也更多，所以两种图像里都亮。<em>BSE 亮，先考虑成分。</em>' }],
          task: { title: '找一处只来自形貌的亮', set: at({ mode: 'SPLIT' }), spot: P.flat, view: 'sample', text: '移动光束，找到一个位置：SE 读数大于 0.25，BSE 读数却小于 0.08。', test: (c) => c.spot && c.se > 0.25 && c.bse < 0.08, sol: { spot: P.pyramidEdge }, done: '硅台阶和沟槽的边缘都符合。落在铜晶体或金球上时，BSE 读数会一起升高。' },
          quiz: { q: '某处在 SE 图像里很亮，在 BSE 图像里与周围一样。最可能是什么？', a: ['重元素颗粒', '同一材料的棱边', '埋在表面下的金颗粒'], k: 1, why: '重元素无论露在表面还是埋得不深，都会使 BSE 变亮。只有 SE 亮，说明是形貌。' },
          sum: ['SE 主要看形貌，也受成分影响。', 'BSE 主要看成分。', '拿两种图像对照，才能分清亮的原因。'] },

        { name: '差几号才分得开', sec: '§12-5',
          ask: '原子序数越大，BSE 越亮。相邻的两种元素也能分开吗？',
          fx: `<i>C</i> = ${fr('<i>η</i>₂ − <i>η</i>₁', '<i>η</i>₂')}<small>C 为成分衬度，η₂ 为较亮的一相</small>`,
          steps: [
            { title: '铜与硅：一目了然', set: at({ mode: 'BSE', ...eutectic }), spot: P.lamella, view: 'sample', text: '10 kV 下铜的 η 约 0.33，硅约 0.20，衬度 C 约为 <em>40%</em>。探测器对高能电子更灵敏，图像上的差别还要更大一些。' },
            { title: '把铜换成钛', set: at({ mode: 'BSE', Z: [14, 22, 79], region: 1, ...eutectic }), spot: P.lamella, view: 'sample', text: 'B 相从 29 号换成 22 号，几何完全没有变，η 降到约 0.28，衬度降到<em>约 30%</em>，片层变淡了。' },
            { title: '铁与镍：只差 2 号', set: at({ mode: 'BSE', Z: [26, 28, 79], region: 1, ...eutectic }), spot: P.lamella, view: 'sample', text: 'η 约为 0.31 和 0.32，衬度只有<em>约 4%</em>。按 Rose 判据，单个像素的信噪比要超过 5 ÷ 0.04 ≈ 125 才分得清，这里只有 6 左右。肉眼还能隐约看出，靠的是许多像素一起平均。' }],
          task: { title: '让片层消失', set: at({ mode: 'BSE', region: 1, ...eutectic }), spot: P.lamella, view: 'sample', text: '基底 A 是硅。已经选中 B 相，转动原子序数旋钮，换一种元素，让片层在 BSE 图像里看不出来。', test: (c) => c.P.mode === 'BSE' && Math.abs(c.P.Z[1] - c.P.Z[0]) <= 1, sol: { set: { Z: [14, 13, 79] } }, done: '铝（13 号）与硅（14 号）只差 1 号，几乎看不出边界。要区分它们，得用能谱（EDS）等成分分析方法。' },
          quiz: { q: '钢里有三种夹杂物：石墨、Al₂O₃ 和 NbC。BSE 图像里哪一种比铁更亮？', a: ['石墨', 'Al₂O₃', 'NbC'], k: 2, why: '化合物按质量分数求平均原子序数：NbC 约 37，高于铁的 26；Al₂O₃ 约 11，石墨是 6，都比铁暗。' },
          sum: ['BSE 衬度随原子序数之差增大。', '轻元素之间容易分，重元素之间不容易。', '化合物用平均原子序数估计。'] },
      ] },

      { name: '选择测试条件', src: 'Goldstein 第 10、11 章', lessons: [
        { name: '电压越高，看得越深', sec: 'Goldstein 1、2',
          ask: '硅片下面埋着三颗金球，表面看不出任何痕迹。不切开样品，能看见它们吗？',
          steps: [
            { title: '5 kV：只看见表面', set: at({ kv: 5, mode: 'BSE' }), spot: P.buried2, view: 'volume', text: '三颗球的顶部依次在 0.10、0.42 和 0.90 µm 深处。5 kV 时射程只有 0.47 µm，背散射电子到不了金球就已经折返，图像中间那一行<em>什么也没有</em>。' },
            { title: '15 kV：第二颗浮现', set: at({ kv: 15, mode: 'BSE' }), spot: P.buried2, view: 'volume', text: `射程增到 2.9 µm，${eb('作用体积')}罩住了第二颗球。被金弹回的电子穿出表面，图像里出现<em>边缘模糊的亮斑</em>。第一颗早已很亮。` },
            { title: '28 kV：三颗都看见', set: at({ kv: 28, mode: 'BSE' }), spot: P.buried3, view: 'volume', text: '射程约 8 µm，第三颗也亮了。信号来自更深处，也来自更宽的范围：硅的 BSE 等效宽度变成 1.5 µm。<em>看得深，就看不细。</em>' }],
          task: { title: '第三颗球刚露面', set: at({ kv: 12, mode: 'BSE', ...buried }), spot: P.flat, view: 'sample', text: '从 12 kV 开始慢慢升高电压，看监视器右侧中间。找到第三颗球刚刚能看出来的电压，停在那里。', test: (c) => c.P.mode === 'BSE' && c.P.kv >= 21 && c.P.kv <= 24.5, sol: { set: { kv: 22.5 } }, done: '大约 22–23 kV，此时射程约 5.7 µm。球顶深 0.9 µm，约为射程的六分之一。' },
          quiz: { q: '想看清氧化膜最表面的形貌，不想看到膜下的颗粒，应该怎样调？', a: ['提高电压', '降低电压', '增大束流'], k: 1, why: '降低电压，作用体积缩小，膜下的颗粒不再贡献信号。' },
          sum: ['电压决定看多深。', '看得越深，横向也越模糊。', '改变电压再比较，可以分辨表面和内部的结构。'] },

        { name: '低电压：只看表面', sec: 'Goldstein 11',
          ask: '高电压的束流大、信噪比高。为什么看薄膜和纳米材料时，常常只用几千伏？',
          steps: [
            { title: '20 kV：SE 里也有埋藏的球', set: at({ kv: 20, ...buried }), spot: P.buried1, view: 'sample', text: 'SE 图像也不全是表面。第一、二颗球埋在硅里，SE 图像上却透了出来：被金弹回的背散射电子穿出表面时，<em>又打出一批二次电子</em>（SE2）。' },
            { title: '3 kV：只剩表面', set: at({ kv: 3, ...buried }), spot: P.buried1, view: 'sample', text: '射程只有 0.2 µm，两颗球都不见了。BSE 的等效宽度也从 0.8 µm 缩到约 <em>40 nm</em>，与 SE 相近。两种图像现在说的都是表面。' },
            { title: '代价是信号变少', set: at({ kv: 3, mode: 'BSE', ...buried }), spot: P.buried1, view: 'sample', text: '束流随电压一起下降，每个像素的电子数从 20 kV 时的 599 个减到 <em>90 个</em>，BSE 信噪比只有 2.7。真实仪器在低电压下，像差还会使束斑变大。' }],
          task: { title: '低电压下的一张好图', set: at({ kv: 20, mode: 'BSE' }), spot: P.flat, view: 'sample', text: '用 BSE 成像。让分辨率小于 60 nm，同时信噪比大于 5。样品是硅，不要更换。', test: (c) => c.P.mode === 'BSE' && c.P.Z[0] === 14 && c.P.region === 0 && c.s.resBSE < 60 && c.s.snrBSE > 5, sol: { set: { kv: 4, dwell: 12 } }, done: '电压降到 4 kV 左右，再延长驻留时间补足电子数。' },
          quiz: { q: '下面哪一项不是低电压的好处？', a: ['作用体积小', '二次电子产额高', '束流大'], k: 2, why: '电子枪亮度随电压下降，束流会变小，要靠更长的时间补偿。' },
          sum: ['低电压让 SE 和 BSE 都集中到表面。', '束流变小，要延长驻留时间。', '薄膜、纳米颗粒和怕损伤的样品，先从低电压试起。'] },

        { name: '这个亮斑是什么', sec: '综合练习',
          ask: '图像上有一个亮斑。它是凸起，是另一种成分，还是埋在下面的东西？怎样一步步排除？',
          fx: '显形时：球顶深度 ≈ <i>R</i> ÷ 6<small>由本模拟的三颗球总结，只适用于硅里的金</small>',
          steps: [
            { title: '先看两种图像', set: at({ kv: 18, mode: 'SPLIT', ...first }), split: 0.5, spot: P.buried1, view: 'sample', text: '光束停在一个亮斑上，分界线从它中间穿过。18 kV 时它在右边的 BSE 里格外亮，在左边的 SE 里也隐约可见，说明那里有<em>重元素</em>。它的边缘发糊，不像露在表面的颗粒。' },
            { title: '再降低电压', set: at({ kv: 5, mode: 'SPLIT', ...first }), split: 0.5, spot: P.buried1, view: 'sample', text: '降到 5 kV，亮斑从两种图像里<em>一起消失</em>。露在表面的颗粒不会这样，所以它埋在下面。' },
            { title: '用电压估计深度', set: at({ kv: 7.5, mode: 'BSE', ...first }), spot: P.buried1, view: 'volume', text: '慢慢升高电压，它在 7 kV 附近重新出现。此时射程约 0.8 µm，除以 6 得到约 <em>0.13 µm</em>，与实际的 0.10 µm 相近。' }],
          task: { title: '估计第二颗球的深度', set: at({ kv: 28, mode: 'BSE', ...buried }), spot: P.buried2, view: 'volume', text: '光束正对第二颗球。降低电压，直到图像中央的亮斑刚好要消失，停下来，用射程除以 6 估计它的深度。', test: (c) => c.P.mode === 'BSE' && c.P.kv >= 13 && c.P.kv <= 15.5, sol: { set: { kv: 14 } }, done: '大约 14 kV，射程 2.6 µm，估得 0.43 µm。实际深度是 0.42 µm。' },
          quiz: { q: '一个亮斑在 20 kV 的 BSE 图像里很清楚，在 5 kV 时消失。最合理的解释是什么？', a: ['表面的重元素颗粒', '表面下的重元素颗粒', '表面的凸起'], k: 1, why: '5 kV 的电子到不了它，说明它在表面以下；BSE 亮，说明是重元素。' },
          sum: ['先比较 SE 与 BSE，再改变电压。', '消失和出现时的电压，可以用来估计深度。', '这是粗略估计。要确认成分和深度，还需要能谱和截面观察。'] },
      ] },
    ],
  };
})();
