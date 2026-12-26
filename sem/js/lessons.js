/* 引导实验：每一步只改变一个原因，再指明去哪里看结果。
 * set 为参数，view 为视角，spot 为光束停驻位置（样品坐标 x,z）。 */
(function () {
  const SEM = window.SEM, P = SEM.sample.spots;
  const base = { kv: 10, spot: 40, tilt: 0, dwell: 3, couple: true, Z: [14, 29, 79], fov: 9.6, cx: 0, cz: 0, mode: 'SE' };
  const zoomLines = { fov: 3.4, cx: -3.0, cz: 2.0 };

  SEM.lessons = [
    { name: '棱边为什么发亮', steps: [
      { title: '先停在平坦处', set: { ...base, scan: 'spot' }, spot: P.flat, view: 'volume',
        text: '电子在硅里走了一微米多，但二次电子能量只有几电子伏，只有产生在<em>表面几纳米内</em>的才能逃出。看<span class="se">青色弧线</span>的数量，它们正飞向右侧的 E–T 探测器。' },
      { title: '把光束移到台阶边缘', set: { ...base, scan: 'spot' }, spot: P.pyramidEdge, view: 'volume',
        text: '侧壁成了第二个出口。散射到侧壁附近的电子也能激发出二次电子，<span class="se">青色弧线</span>明显变密，SE 信号约为平坦处的 4 倍。这就是棱边效应。' },
      { title: '逐点扫过台阶', set: { ...base, scan: 'trace' }, row: P.pyramidTop, view: 'sample',
        text: '看监视器下方的剖面：<em>形貌</em>每出现一个台阶，<span class="se">SE 曲线</span>就在同一横坐标冒出一个尖峰，图像上留下一条亮线。' },
    ] },
    { name: '同一束电子，两种图像', steps: [
      { title: '左边 SE，右边 BSE', set: { ...base, scan: 'slow', mode: 'SPLIT' }, split: 0.5, view: 'chamber',
        text: '两个探测器同时工作，数的是同一批入射电子留下的不同信号。拖动图像中间的手柄，比较同一处在两种信号下的样子。' },
      { title: '磨平的共晶区', set: { ...base, scan: 'spot', mode: 'BSE', fov: 4.4, cx: 2.25, cz: 1.7 }, spot: P.lamella, view: 'volume',
        text: '圆形区域表面没有起伏，只有成分差别。原子序数越大，大角度弹性散射越强，<span class="bse">背散射电子</span>越多，铜片层就比硅亮。' },
      { title: '把铜换成钛', set: { ...base, Z: [14, 22, 79], region: 1, scan: 'spot', mode: 'BSE', fov: 4.4, cx: 2.25, cz: 1.7 }, spot: P.lamella, view: 'volume',
        text: 'B 相从 29 号换成 22 号，几何完全没动，BSE 衬度却变弱了。继续转动原子序数旋钮到 14：片层会从 BSE 图像里消失。' },
    ] },
    { name: '电压越高，看得越深', steps: [
      { title: '5 kV：只看见表面', set: { ...base, kv: 5, scan: 'spot', mode: 'BSE' }, spot: P.buried2, view: 'volume',
        text: '硅片下面埋着三颗金球，球顶深度依次为 0.10、0.42、0.90 µm。5 kV 时电子射程不到半微米，图像中间那一行几乎是空的。' },
      { title: '15 kV：第二颗浮现', set: { ...base, kv: 15, scan: 'spot', mode: 'BSE' }, spot: P.buried2, view: 'volume',
        text: '<span class="eb">作用体积</span>碰到了金球。被它弹回的电子重新穿出表面，BSE 图像里出现一个边缘模糊的亮斑。' },
      { title: '28 kV：三颗都看见，代价是模糊', set: { ...base, kv: 28, scan: 'spot', mode: 'BSE' }, spot: P.buried3, view: 'volume',
        text: '射程增大到约 8 µm。信号来自更深处，也来自<em>更宽</em>的范围。看左侧指针表：BSE 的横向分辨率变差了。' },
    ] },
    { name: '清晰不等于干净', steps: [
      { title: '小束斑、短驻留：清晰但嘈杂', set: { ...base, ...zoomLines, couple: false, heldCurrent: 16, spot: 10, dwell: 0.3, scan: 'slow' }, view: 'sample',
        text: '束流先固定在 16 pA。束斑 10 nm，最窄的沟槽也分得开；但每个像素只有约 30 个电子，计数涨落很大。<em>分辨率表好，信噪比表差。</em>' },
      { title: '只延长驻留时间', set: { ...base, ...zoomLines, couple: false, heldCurrent: 16, spot: 10, dwell: 10, scan: 'slow' }, view: 'sample',
        text: '束斑没动，左表指针不动。电子数增加约 33 倍，信噪比按 <em>√N</em> 提高约 6 倍，颗粒感消失。细节没有变多，只是更可信。' },
      { title: '只放大束斑', set: { ...base, ...zoomLines, couple: false, heldCurrent: 16, spot: 260, dwell: 10, scan: 'slow' }, view: 'sample',
        text: '束斑 260 nm，电子数不变。画面依旧干净，窄沟槽却糊成一片。<em>再多的电子也补不回被束斑抹掉的细节。</em>' },
      { title: '真实仪器里两者互相牵制', set: { ...base, ...zoomLines, couple: true, spot: 10, dwell: 3, scan: 'slow' }, view: 'sample',
        text: '电子枪亮度有限，束流随束斑直径的平方下降（I ∝ d²）。现在转动束斑旋钮，两根指针会<em>朝相反方向</em>走，这才是操作者每天面对的取舍。' },
    ] },
    { name: '倾斜样品', steps: [
      { title: '垂直入射', set: { ...base, scan: 'spot' }, spot: P.flat, view: 'volume',
        text: '光束垂直落在平坦处，<span class="eb">作用体积</span>左右对称，大部分电子停在远离表面的深处，产生的二次电子出不来。' },
      { title: '倾转 55°', set: { ...base, tilt: 55, scan: 'spot' }, spot: P.flat, view: 'volume',
        text: '径迹贴着表面展开，在逃逸深度内的路程变长，SE 产额约升到垂直入射时的 2 倍（比 1/cos θ 略快，因为背散射也增多了）。图像横向被压缩，朝向探测器的面更亮。' },
    ] },
  ];

  SEM.aboutHTML = `<div class="in">
    <header><h2 id="aboutTitle">模型与局限</h2><button class="close" type="button">关闭</button></header>
    <p>图像不是照片，也没有套用滤镜。每个像素都由显卡追踪一批电子得到：噪声来自电子计数，模糊来自束斑和散射。但参数经过简化，<strong>这里的数值只能用来理解趋势，不能当作实验数据或定量依据</strong>。</p>
    <div class="two">
      <div><h3>按物理规律计算的部分</h3><ul>
        <li>弹性散射：屏蔽卢瑟福截面；为实时运行，将多次小角散射合并成一步，保持输运平均自由程不变</li>
        <li>能量损失：Joy–Luo 修正的 Bethe 公式，连续慢化</li>
        <li>SE 逃逸：沿径迹产生，概率 <code>½·e<sup>−d/λ</sup></code>，d 为到最近表面的距离</li>
        <li>几何：电子可穿出、再进入相邻结构，也可穿过埋藏颗粒</li>
        <li>统计：每像素电子数 <code>N = I·τ/e</code>，入射与 SE 计数服从泊松分布</li></ul></div>
      <div><h3>示意或简化的部分</h3><ul>
        <li>SE 的 λ 和产生能耗用平滑函数近似，只保证产额量级合理</li>
        <li>SE 收集效率只考虑局部遮挡和朝向，未求解电场；飞行弧线为示意</li>
        <li>BSE 探测器响应按能量线性，未计低压死层</li>
        <li>束流与束斑取 I ∝ d²·E，系数为假定值；未计像差、衍射、景深</li>
        <li>没有荷电、污染、晶体取向衬度和漂移</li>
        <li>几何体素约 50 nm，更细的形貌会被磨圆；每像素最多追踪 1500 个电子</li></ul></div>
    </div>
    <h3>分辨率表和信噪比表怎么来的</h3>
    <p>两者都由平坦的所选物相在当前条件下统计得到。<strong>空间分辨率</strong>取信号出射位置横向分布的 25–75% 宽度（等效刀口宽度）。<strong>信噪比</strong>取单像素平均信号除以计数涨落。低于 5 时，按 Rose 判据，与信号强度相当的衬度也难以可靠辨认。</p>
    <h3>自检：背散射系数随原子序数的变化</h3>
    <div class="chart" id="etaChart">正在追踪电子…</div>
    <h3>操作</h3>
    <p>样品室：拖动旋转，滚轮缩放，单击放置电子束。监视器：单击或拖动放置电子束，滚轮改变视场。旋钮：拖动、滚轮或方向键，按住 <kbd>Shift</kbd> 微调，双击复位。<kbd>空格</kbd> 在扫描与定点之间切换，<kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> 切换 SE、BSE、对照。</p>
  </div>`;
})();
