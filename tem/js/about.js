/* “模型与局限”的内容；消光距离表打开时由引擎现算 */
(function () {
  const T = window.TEM;

  T.aboutHTML = `<div class="in">
    <header><h2 id="aboutTitle">模型与局限</h2><button class="close" type="button">关闭</button></header>
    <p>图像不是照片，也没有套用滤镜。衍射、干涉、像差和计数噪声都由显卡实时计算。但参数经过简化，<strong>这里的图像和数值只能用来理解规律，不能当作实验数据或定量依据</strong>。</p>
    <div class="two">
      <div><h3>按物理规律计算的部分</h3><ul>
        <li>薄箔：逐像素求解 16 束动力学衍射方程，计入弯曲、位错、层错和孪晶</li>
        <li>高分辨像：由原子坐标出发，用多层法计算电子波，再经物镜传递函数成像</li>
        <li>物镜：离焦、球差、两重像散、焦距散布、束会聚角和光阑</li>
        <li>衍射花样：对选区内各点的衍射强度求和，斑点位置由 <code>R d = L λ</code> 给出</li>
        <li>散射因子：Doyle–Turner 四高斯式，含德拜–沃勒因子</li>
        <li>噪声：每像素电子数服从泊松分布</li></ul></div>
      <div><h3>示意或简化的部分</h3><ul>
        <li>薄箔采用柱体近似；弯曲量和缺陷位置为假定，并非某一块真实试样</li>
        <li>倒易空间视图按薄箔的平均取向绘制，不计局部弯曲；曲线图例里的 s 是视场中心的局部值</li>
        <li>位错用各向同性弹性解，自由表面的影响为近似；倾转后孪晶界仍按中面划分</li>
        <li>暗场按居中暗场成像，但没有重算电子束倾斜后的激发误差</li>
        <li>低倍的金颗粒用双束解析式，放大到 26 nm 以下才逐原子计算</li>
        <li>吸收用经验系数；非弹性散射只算作本底，没有能谱和能量损失谱</li>
        <li>高分辨像的衬度偏高，实验值往往只有模拟值的几分之一</li>
        <li>没有漂移、污染、辐照损伤和相机的调制传递函数，也略去了像相对花样的旋转</li></ul></div>
    </div>
    <h3>消光距离 ξ（nm）</h3>
    <table><thead><tr><th>反射</th><th>100 kV 公开数值</th><th>100 kV 本模拟</th><th>200 kV 本模拟</th><th>300 kV 本模拟</th></tr></thead><tbody id="xiRows"></tbody></table>
    <p>公开数值取自 <a href="https://www.globalsino.com/EM/page4148.html" target="_blank" rel="noreferrer">Practical Electron Microscopy and Database 表 4148</a>。</p>
    <h3>两块指针表怎么来的</h3>
    <p><strong>可分辨距离</strong>取三者中最大的一个：两个像素的宽度、传递函数首个零点对应的间距、物镜光阑能通过的最细间距。<strong>图像衬度</strong>是视场内强度起伏与平均强度之比，不含计数噪声；它低于噪声时，细节会淹没在噪声里。</p>
    <h3>操作</h3>
    <p>三维图：拖动旋转，滚轮缩放，按住 <kbd>Shift</kbd> 拖动平移。监视器：成像时拖动移动试样，滚轮改变视场，单击放置选区光阑；衍射时单击斑点放置物镜光阑并转为暗场，单击中心回到明场。旋钮：拖动、滚轮或方向键，按住 <kbd>Shift</kbd> 微调，双击复位。<kbd>空格</kbd> 在成像与衍射之间切换，<kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> 切换成像、衍射、功率谱。</p>
  </div>`;

  T.aboutFill = (d) => {
    const row = d.querySelector('#xiRows'); if (row.children.length) return;
    row.innerHTML = [['Al', '铝', [1, 1, 1], 56.3], ['Cu', '铜', [1, 1, 1], 28.6], ['Cu', '铜', [2, 0, 0], 32.6], ['Au', '金', [1, 1, 1], 18.3], ['Si', '硅', [1, 1, 1], 60.2], ['Fe', 'α-铁', [1, 1, 0], 28.6]].map(([k, n, g, v]) => `<tr><td>${n} ${T.hkl(g)}</td><td>${v}</td>${[100, 200, 300].map((kv) => `<td>${T.xi(T.crystals[k], g, kv).toFixed(1)}</td>`).join('')}</tr>`).join('');
  };
})();
