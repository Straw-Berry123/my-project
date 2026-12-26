/* 聚苯乙烯标准膜自检与“模型与局限”。 */
(function () {
  const F = window.FTIR;

  /* NIST SRM 1921b 聚苯乙烯标准膜的认定峰位 */
  F.nist1921 = [539.41, 841.79, 906.63, 1028.27, 1069.22, 1154.50, 1582.98, 1601.29, 1942.97, 2849.48, 3001.20, 3025.99, 3060.16, 3082.26];
  F.checkPS = function () { const r = F.simulate({ mode: 'trans', mat: F.byId('ps'), d: 38.1, sub: 'none', theta: 0, pol: 'u', ref: 'air' }), a = F.idealAbs(r), p = F.peaks(r.nu, a, { min: 0.002, max: 120, lo: 450, hi: 3990 }); return F.nist1921.map((v) => { const q = p.filter((x) => Math.abs(x.nu - v) < 9).sort((x, y) => Math.abs(x.nu - v) - Math.abs(y.nu - v))[0]; return [v, q ? q.nu : NaN]; }); };

  F.aboutHTML = `<div class="in">
    <header><h2 id="aboutTitle">模型与局限</h2><button class="close" type="button">关闭</button></header>
    <p>谱图不是从图库里调出来的。程序先取得物质的光学常数 n(ν) 与 k(ν)，用电磁理论算出光穿过或反射后剩下多少，再模拟干涉图、加入噪声、做傅里叶变换。<strong>它适合预判峰位、比较附件、设计实验和教学，不能代替实测谱用于鉴定或定量</strong>。</p>
    <div class="two">
      <div><h3>按物理规律计算的部分</h3><ul>
        <li>薄膜、液体池、ATR、掠角反射：传输矩阵法，计入偏振、入射角发散、膜厚起伏与接触空气隙；厚基底按非相干处理</li>
        <li>KBr 压片与漫反射：Mie 散射加非球形颗粒修正，漫反射再用 Kubelka–Munk 两流模型</li>
        <li>气体：由分子常数逐条计算振转线，含压力展宽</li>
        <li>仪器：硅碳棒光源、KBr 分束器、探测器响应、光阑发散、切趾、Mertz 相位校正、背景漂移</li>
        <li>噪声：加在干涉图上，按扫描次数的平方根下降</li></ul></div>
      <div><h3>简化或不包含的部分</h3><ul>
        <li>颗粒按对数正态分布，形状与团聚只作平均处理</li>
        <li>接触空气隙与压力的关系为经验估计，未针对具体压头标定</li>
        <li>混合物不含组分之间的氢键、反应或共结晶</li>
        <li>不含温度变化、荧光、偏振串扰和探测器老化</li>
        <li>多晶按各向同性平均，未计择优取向；单分子层假定完全有序</li>
        <li>结晶度、加工历史、含水量会让真实谱图与这里不同</li></ul></div>
    </div>
    <h3>每种材料的可信程度</h3>
    <table><tr><th>标记</th><th>数据来源</th><th>峰位</th><th>绝对强度</th></tr>
      <tr><td>实测光学常数</td><td>refractiveindex.info 收录的已发表数据</td><td>可靠</td><td>较可靠</td></tr>
      <tr><td>文献振子参数</td><td>论文给出的介电函数模型；方解石、白云石、石英核对过原文，其余未逐项核对</td><td>可靠</td><td>较可靠，弱多声子峰缺失</td></tr>
      <tr><td>文献峰表重建</td><td>按常见文献峰位整理，未逐条核对原文；强度取典型吸收系数</td><td>一般在 5 cm⁻¹ 内</td><td>只看相对强弱</td></tr>
      <tr><td>分子常数逐线计算</td><td>光谱常数与带强</td><td>很可靠</td><td>较可靠</td></tr>
      <tr><td>结构估算</td><td>按官能团特征频率推算</td><td>主峰约 ±25 cm⁻¹</td><td>只有数量级意义</td></tr></table>
    <h3>自检：聚苯乙烯标准膜</h3>
    <p>38 µm 聚苯乙烯膜是红外光谱仪的波数标准。下表把模拟峰位与美国国家标准与技术研究院 SRM 1921b 的认定值相比，单位 cm⁻¹。</p>
    <div id="psCheck">正在计算</div>
    <h3>操作</h3>
    <p>谱图：移动读数，单击锁定光标，滚轮缩放，拖动平移，双击复原。文件可直接拖入谱图对照。光学台：拖动旋转，滚轮缩放，按住 <kbd>Shift</kbd> 拖动平移。旋钮：拖动、滚轮或方向键，按住 <kbd>Shift</kbd> 微调，双击复位。<kbd>1</kbd>–<kbd>4</kbd> 切换纵轴，<kbd>/</kbd> 打开样品柜，<kbd>空格</kbd> 重新采集。</p>
  </div>`;
})();
