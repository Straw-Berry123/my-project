/* “模型与局限”的内容；对照表打开时由引擎现算 */
(function () {
  const N = window.NMR;

  N.aboutHTML = `<div class="in">
    <header><h2 id="aboutTitle">模型与局限</h2><button class="close" type="button">关闭</button></header>
    <p>谱图不是实测数据。软件先由化学位移、耦合常数和弛豫时间算出自由感应衰减信号，加入噪声，再作傅里叶变换、相位校正和积分，过程与真实仪器相同。但参数经过简化，<strong>这里的谱图和数值只能用来理解规律，不能当作实验数据、标准谱图或定量依据</strong>。</p>
    <div class="two">
      <div><h3>按物理规律计算的部分</h3><ul>
        <li>氢谱的裂分：求解自旋哈密顿量，屋顶效应、磁不等价和二级谱都由此得出</li>
        <li>碳谱：一键与远程 C–H 耦合、C–F 与 C–P 耦合、宽带去耦、反门控与偏共振去耦、DEPT</li>
        <li>弛豫：由分子的三维结构和转动快慢估算 T₁、T₂ 与 NOE，脉冲角和等待时间决定稳态信号</li>
        <li>化学交换：DMF 的 C–N 键转动、环己烷的椅式翻转，按两位置交换方程计算线形</li>
        <li>活泼氢：位移随浓度、温度和溶剂变化，加重水后消失</li>
        <li>磁场：匀场线圈产生的梯度沿试样积分得到线形；旋转边带；失锁时的漂移</li>
        <li>接收机：采样间隔、谱宽与折叠、数字滤波、增益与削顶、热噪声</li>
        <li>数据处理：窗函数、填零、自动与手动相位、基线、寻峰、积分和裂分判读，都作用在带噪声的数据上</li></ul></div>
      <div><h3>示意或简化的部分</h3><ul>
        <li>化学位移与耦合常数取自文献或常见约值，不由分子结构预测；换溶剂时，只有部分化合物给出各溶剂的位移，其余沿用氯仿中的值</li>
        <li>氢数较多的自旋体系，只对相邻的几组作精确计算，更远的耦合按一级处理，谱图下方会注明</li>
        <li>分子按刚性球均匀转动，没有计入内部转动的细节；T₁ 与真实值可能相差一倍</li>
        <li>溶解氧对弛豫的影响取固定值；没有计入顺磁杂质，也没有计入浓度引起的黏度变化</li>
        <li>只有一维谱，没有 COSY、HSQC、HMBC 等二维谱</li>
        <li>匀场只有 Z1、Z2 和一组横向线圈，真实仪器有二十组以上</li>
        <li>磁体剖面和探头的尺寸为示意；磁化矢量动画的快慢已调整，DEPT 的矢量图为示意</li>
        <li>裂分判读和归属利用了已知的结构；未知样在推断出结构之前不显示归属</li>
        <li>“结构推断”只在给定的几种候选结构中比较，不能用于真正的未知物</li>
        <li>屏幕上的累加已加快，左下方给出实际所需的时间</li></ul></div>
    </div>
    <h3>与常用指标对照</h3>
    <table><thead><tr><th>项目</th><th>通常要求或理论值</th><th>本模拟</th></tr></thead><tbody id="cmpRows"></tbody></table>
    <p>灵敏度与线形的参照值是 400 MHz 室温探头的典型水平，不对应某一型号。溶剂和常见杂质的位移参照 <a href="https://pubs.acs.org/doi/10.1021/om100106e" target="_blank" rel="noreferrer">Fulmer 等，Organometallics 2010, 29, 2176</a>。</p>
    <h3>两块指针表怎么来的</h3>
    <p><strong>信噪比</strong>是最强的试样峰高与两倍噪声标准差之比，噪声取自谱图上没有峰的区域。<strong>锁场电平</strong>是溶剂氘信号的峰高，以匀场最好时为 100；下面的半高宽是只计仪器影响时的谱线宽度。</p>
    <h3>操作</h3>
    <p>三维图：拖动旋转，滚轮缩放，按住 <kbd>Shift</kbd> 拖动平移，在分子视角中单击原子选中一组。谱图：移动光标读数，单击选峰，滚轮缩放，按住 <kbd>Shift</kbd> 滚动调整高度，拖动平移，双击复原，<kbd>←</kbd> <kbd>→</kbd> 换到相邻的峰，<kbd>↑</kbd> <kbd>↓</kbd> 调整高度。旋钮：拖动、滚轮或方向键，按住 <kbd>Shift</kbd> 微调，双击复位。<kbd>空格</kbd> 重新采集，<kbd>1</kbd> 至 <kbd>4</kbd> 切换氢谱、碳谱、DEPT、FID。</p>
  </div>`;

  N.aboutFill = (d) => {
    const row = d.querySelector('#cmpRows'); if (row.children.length) return; const run = (set, V) => { const l = new N.Lab(set.sample); l.load(set, V); l.finish(); return l; }, q = (l, x) => Math.max(...l.A.pk.filter((p) => Math.abs(p.x - x) < 0.06).map((p) => p.snr)).toFixed(0);
    const s = run({ sample: 'line' }), L = N.lineshape(s.P), h = run({ sample: 'sensH', ns: 1, d1: 60, fa: 90 }, { lb: 1 }), c = run({ sample: 'sensC', nuc: 'C', ns: 1, d1: 60, fa: 90, prog: 'zggd' }, { lb: 3.5 }), dmf = N.swapInfo(run({ sample: 'dmf' }).P);
    row.innerHTML = [['1% 氯仿的线形，旋转，50% / 0.55% / 0.11% 高度处的宽度', '约 0.4 / 6 / 12 Hz 以内', `${L.w50.toFixed(2)} / ${L.w055.toFixed(1)} / ${L.w011.toFixed(1)} Hz`], ['氢谱灵敏度，0.1% 乙苯的四重峰，1 次扫描', '约 500', q(h, 2.65)], ['碳谱灵敏度，40% 二氧六环中 C₆D₆ 的三重峰，1 次扫描', '150 至 250', q(c, 128.06)], ['碳与氢的共振频率之比', '0.251450', N.nuc.C.xi.toFixed(6)], ['NOE 对碳的最大增强', '2.99 倍', (1 + 1 / (2 * N.nuc.C.xi)).toFixed(2) + ' 倍'], ['DMF 的 C–N 键转动活化自由能', '约 87 至 88 kJ/mol', dmf.dG.toFixed(1) + ' kJ/mol']].map((r) => `<tr>${r.map((t) => `<td>${t}</td>`).join('')}</tr>`).join('');
  };
})();
