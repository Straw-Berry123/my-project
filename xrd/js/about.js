/* “模型与局限”的内容；对照表打开时由引擎现算 */
(function () {
  const X = window.XRD;

  X.aboutHTML = `<div class="in">
    <header><h2 id="aboutTitle">模型与局限</h2><button class="close" type="button">关闭</button></header>
    <p>谱图和底片不是实测数据。峰位、强度、线形和计数噪声都由晶体结构与测试条件实时计算。但参数经过简化，<strong>这里的谱图和数值只能用来理解规律，不能当作实验数据、标准卡片或定量依据</strong>。</p>
    <div class="two">
      <div><h3>按物理规律计算的部分</h3><ul>
        <li>峰位：由晶胞参数算出面间距，再代入布拉格方程</li>
        <li>强度：由原子坐标算出结构因子，乘以多重性因子、洛伦兹–偏振因子、温度因子和吸收项</li>
        <li>线形：Kα<sub>1</sub> 与 Kα<sub>2</sub> 双线，仪器宽化、晶粒宽化和微应变宽化叠加</li>
        <li>位置误差：试样偏高、平板试样、轴向发散和光束穿透</li>
        <li>X 射线管：短波限、特征线强度随电压的变化、滤片的吸收限</li>
        <li>背底：非相干散射、热漫散射、空气散射、连续谱和试样荧光</li>
        <li>应力：双轴等应力下的 sin²ψ 关系；织构：马奇–多拉斯函数</li>
        <li>噪声：每一步的计数服从泊松分布</li>
        <li>数据处理：扣背底、寻峰、拟合、检索和定量都作用在带噪声的谱图上，结果随测试条件变好或变坏</li></ul></div>
      <div><h3>示意或简化的部分</h3><ul>
        <li>三维图中，X 射线的颜色、狭缝开口和试样偏移为示意，偏移已放大</li>
        <li>单晶、倒易空间和劳厄法、转晶法，都用当前试样第一种物相的理想单晶</li>
        <li>散射因子取自由原子的数值，没有计入成键后的电荷分布</li>
        <li>晶粒按球形、尺寸均一处理；晶粒宽化和微应变宽化都取洛伦兹线形</li>
        <li>没有消光、微吸收和多次散射；吸收强弱悬殊的混合物，实测定量会偏离</li>
        <li>织构只有绕试样法线对称的一种，轧制织构的面内差别没有计入</li>
        <li>弹性常数各向同性；应力误差只含计数误差，不含装样和对准误差</li>
        <li>吸收系数在五个靶材的波长之间插值，吸收限的跳变统一取 7.6 倍</li>
        <li>寻峰时，平滑与拟合的窗口按试样给定的晶粒和应变预设，峰的指数由已知结构给出</li>
        <li>非晶的散射曲线为示意形状，拟合时以同一形状作模板；结晶度按峰面积直接相除，未作校正</li>
        <li>扫描时间按“步数 × 每步时间”计算；屏幕上的扫描已加快</li></ul></div>
    </div>
    <h3>与标准物质对照</h3>
    <table><thead><tr><th>项目</th><th>NIST 证书</th><th>本模拟</th></tr></thead><tbody id="nistRows"></tbody></table>
    <p>证书：<a href="https://tsapps.nist.gov/srmext/certificates/640g.pdf" target="_blank" rel="noreferrer">SRM 640g</a>、<a href="https://tsapps.nist.gov/srmext/certificates/660c.pdf" target="_blank" rel="noreferrer">660c</a>、<a href="https://tsapps.nist.gov/srmext/certificates/archives/674a.pdf" target="_blank" rel="noreferrer">674a</a>。氧化铈的吸收远强于刚玉，实测值可能受微吸收影响，模型没有计入。</p>
    <h3>两块指针表怎么来的</h3>
    <p><strong>峰背比</strong>是最强峰的净高度与峰下背底之比；旁边的误差是最高点计数 N 的相对统计误差 1/√N。<strong>半高宽</strong>也取最强峰，由拟合得到；“仪器”一项是同一角度处没有晶粒和微应变宽化时的宽度。</p>
    <h3>操作</h3>
    <p>三维图：拖动旋转，滚轮缩放，按住 <kbd>Shift</kbd> 拖动平移。谱图：移动光标读数，单击选峰，滚轮缩放，拖动平移，双击复原，<kbd>←</kbd> <kbd>→</kbd> 换到相邻的峰。晶胞与晶面反射：<kbd>←</kbd> <kbd>→</kbd> 微调布拉格角。旋钮：拖动、滚轮或方向键，按住 <kbd>Shift</kbd> 微调，双击复位。<kbd>空格</kbd> 重新扫描，<kbd>1</kbd> 至 <kbd>4</kbd> 切换衍射谱、衍射花样、晶面反射、射线谱。</p>
  </div>`;

  X.aboutFill = (d) => {
    const row = d.querySelector('#nistRows'); if (row.children.length) return; const L = 1.5405929, tt = (id, h) => X.tth(X.phase(id).d(h), L).toFixed(3) + '°';
    row.innerHTML = [['硅', 'si', [1, 1, 1], '28.441°'], ['硅', 'si', [5, 3, 3], '136.883°'], ['六硼化镧', 'lab6', [1, 0, 0], '21.358°'], ['六硼化镧', 'lab6', [4, 3, 1], '141.780°']].map(([n, id, h, v]) => `<tr><td>${n} ${X.hkl(h)} 的 2θ</td><td>${v}</td><td>${tt(id, h)}</td></tr>`).join('') + [['氧化锌', 'zno', '5.33'], ['金红石', 'rut', '3.32'], ['氧化铈', 'ceo2', '13.15']].map(([n, id, v]) => `<tr><td>${n}的参比强度 I/I<sub>cor</sub></td><td>${v}</td><td>${X.rir(id).toFixed(2)}</td></tr>`).join('');
  };
})();
