/**
 * 更新日志弹窗 HTML 内容
 * @param {string} mount 随机挂载类名
 * @returns {string} HTML 片段
 */

export function createChangelogHtml(mount) {
	return `<blockquote>
					<p>风雨送春归，飞雪迎春到。已是悬崖百丈冰，犹有花枝俏。</p>
					<p>俏也不争春，只把春来报。待到山花烂漫时，她在丛中笑。</p>
				</blockquote>
				<div>(ﾉ◕ヮ◕)ﾉ 遇到 Bug 要记得去 <a class="pl-a" href="https://github.com/hmjz100/LinkSwift/issues" target="_blank">Github 议题</a> 向我报告哦~</div>
				<div>(o゜▽゜)o☆ 觉得好用？来一同完善本项目吧~ 欢迎提交<a class="pl-a" href="https://github.com/hmjz100/LinkSwift/pulls" target="_blank">拉取请求</a>为本项目做贡献~</div>
				<hr/>
				<div class="block">
					<name>v1.1.4</name>
					<blockquote>
						<p>残暑未消风先快，一叶轻舟过万重。🍂🥮</p>
						<p>告别了繁杂与沉闷，LinkSwift 带来以下更新：</p>
					</blockquote>
					<div>
						<p>1、新增 - 支持光鸭云盘；</p>
						<p>2、适配 - 百度网盘新版分享页；</p>
						<p>3、适配 - 变来变去的 123 云盘；</p>
						<p>4、优化 - 网络请求头标准化；</p>
						<p>5、优化 - 调样式，改类名，优逻辑；</p>
						<p>6、优化 - 使用 eslint 处理与检查脚本代码问题；</p>
						<p>7、优化 - 夸克网盘 Cookie 传递；</p>
						<p style="margin-left:10px">（感谢 <a href="https://github.com/kwkvh" target="_blank">kwkvh</a> 提供的想法）</p>
						<p>8、修复 - 迅雷云盘样式调整导致脚本弹窗异常变大；</p>
						<p>9、修复 - 推送到 ABDM 下载器实际成功却显示失败。</p>
					</div>
				</div>
				<hr/>
				<div class="block">
					<name>v1.1.3</name>
					<blockquote>
						<p>爆竹声中一岁除，春风送暖入屠苏。🧨🎆</p>
						<p>开发者在此祝您新春快乐！LinkSwift 迎来功能更新：</p>
					</blockquote>
					<div>
						<p>1、新增 - IDM 客户端设置；</p>
						<p>2、优化 - 链接缓存、浮动提示框；</p>
						<p>3、适配 - 百度网盘分享页。</p>
					</div>
				</div>
				<hr/>
				<div class="block">
					<name>v1.1.2.1</name>
					<div>
						<p>1、新增 - API 下载的推送到 IDM 功能；</p>
						<p style="margin-left:10px">（感谢 <a href="https://github.com/Night-stars-1" target="_blank">Night Stars</a> 的帮助）</p>
						<p>2、修复 - 复制 Aria2、cURL 命令行错误。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.2</name>
					<div>
						<p>1、适配 - 123 云盘新策略；</p>
						<p>2、适配 - 夸克、UC 网盘分享页；</p>
						<p>3、新增 - 增强下载的多块多线程支持；</p>
						<p>4、优化 - 页面绿化的部分匹配规则；</p>
						<p>5、优化 - 增强下载进度条样式。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.1.9</name>
					<div>
						<p>1、修复 - 123 云盘下载视频变为缩略图。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.1.8</name>
					<div>
						<p>1、修复 - 适配新版 123 云盘分享页。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.1.7</name>
					<div>
						<p>1、修复 - 缺失声明 @connect 导致的问题。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.1.6</name>
					<div>
						<p>1、<span style="color:#FFF;background:var(--pl-c)">废弃 - 百度网盘 BDUSS Cookie 相关代码，转向使用更安全的 AccessToken</span>；</p>
						<p>2、废弃 - 百度网盘分享页面下载相关代码；</p>
						<p>3、优化 - 下载窗口可在设置改变后动态修改界面。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.1.5</name>
					<div>
						<p>1、新增 - AB Download Manager 下载方式；</p>
						<p>2、优化 - 支持从设置页面一键返回下载窗口，无需重复获取链接。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.1.4</name>
					<div>
						<p>1、适配 123 云盘新版页面。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.1.3</name>
					<div>
						<p>1、修复夸克网盘无法获取下载地址的 Bug；</p>
						<p>2、修复 API 下载无法复制全部链接。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.1.2</name>
					<div>
						<p>1、修复无法删除第一项远程配置的 Bug。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.1.1</name>
					<div>
						<p>1、修复推送至 Aria2 时推送成功但报错的 Bug。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.1</name>
					<div>
						<p>1、配置文件格式更新，<span style="color:#FFF;background:var(--pl-c)">支持添加、删除、切换多个服务配置</span>；</p>
						<p>2、支持比特彗星推送下载，<span style="color:#FFF;background:var(--pl-c)">原 RPC 已并入 Aria2 下载</span>；</p>
						<p>3、界面<span style="color:#FFF;background:var(--pl-c)">增加 Font Awesome 图标！</span>更好看啦；</p>
						<p>4、优化脚本代码、界面，运行更轻快；</p>
						<p>5、修复上个版本遗存的问题。</p>
					</div>
				</div>
				<hr/>
				<div class="block">
					<name>v1.1.0.1</name>
					<div>
						<p>1、修复查看 RPC 下载任务的 Bug。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.1.0</name>
					<div>
						<p>1、支持 UC 网盘、123 云盘；</p>
						<p>2、改进了网盘主题的注入方式；</p>
						<p>3、聚合并重构了部分重复函数，对整体脚本逻辑进行了梳理和精简；</p>
						<p>4、将脚本执行阶段从 document-body 适配为 document-start。</p>
					</div>
				</div>
				<hr/>
				<div class="block">
					<name>v1.0.9.7</name>
					<div>
						<p>1、修复移动云盘下载错误；</p>
						<p>2、优化代码，更好的错误识别；</p>
						<p>3、去除了油小猴云服务。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.9.6</name>
					<div>
						<p>1、支持在百度网盘中选择文件夹下载；</p>
						<p>2、优化部分提示。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.9.5</name>
					<div>
						<p>1、修复因代码逻辑错误而无法获取链接的 Bug。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.9.4</name>
					<div>
						<p>1、修复因百度网盘 AccessToken 过期导致无法获取链接的 Bug。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.9.3</name>
					<div>
						<p>1、若网盘不支持在分享中下载，将仅显示保存网盘按钮；</p>
						<p>2、优化下载界面，支持选择 Iframe 或 Blob 的方式来下载文件，增加按钮的提示文本；</p>
						<p>3、优化 CSS 样式，统一了 SweetAlert2 按钮样式，同时适配了 Dark Reader 插件，界面更协调；</p>
						<p>4、支持修改油小猴网站主题色；</p>
						<p>5、原有主题相关设置现已移动至助手美化页面中。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.9.2</name>
					<div>
						<p>1、修复使用API 下载时有可能会导致IDM无限弹窗的Bug。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.9.1</name>
					<div>
						<p>1、修复在百度网盘旧版下脚本无法删除元素的Bug。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.9</name>
					<div>
						<p>1、跟进官方V6.2.7，修复因无法进行百度授权而导致获取直链报错 9019 的 Bug。</p>
					</div>
				</div>
				<hr/>
				<div class="block">
					<name>v1.0.8.9</name>
					<div>
						<p>1、跟进官方V6.2.3，优化保存到网盘提示，修复阿里云盘、移动云盘失效的问题；</p>
						<p>2、优化修改网盘主题的代码，减少对页面的破坏。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.8.8</name>
					<div>
						<p>1、修复下载菜单字体过小的Bug。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.8.7</name>
					<div>
						<p>1、修复在阿里云盘分享页面下点击“未点亮”按钮时没有任何反应的Bug；</p>
						<p>2、更新并优化网盘界面精简规则；</p>
						<p>3、支持更换 百度网盘、阿里云盘、迅雷云盘、夸克网盘、移动云盘 界面的主题颜色。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.8.6</name>
					<div>
						<p>1、新增移动云盘会员中心页面，可在网盘中点击“会员中心”按钮查看(但无法使用第三方支付)。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.8.5</name>
					<div>
						<p>1、跟进官方V6.1.6，修复迅雷网盘分享页面无法选中文件，修复移动云盘无法判断页面。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.8.4</name>
					<div>
						<p>1、修复因重复绑定按钮而导致命令重复执行的Bug；</p>
						<p>2、优化调试信息界面排版；</p>
						<p>3、移除对百度网盘手机网页版的支持。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.8.3</name>
					<div>
						<p>1、适配阿里云盘新域名alipan.com。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.8.2</name>
					<div>
						<p>1、更换新图标。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.8.1</name>
					<div>
						<p>1、修复因重复绑定按钮而导致 RPC 下载会发送多条下载请求的Bug；</p>
						<p>2、选择不使用油小猴服务器时，“用ghproxy连接Github仓库”更换为“用jsdelivr连接Github仓库”；</p>
						<p>3、跟进官方V6.1.4版本，修复移动网盘无法获取链接，支持阿里云盘新域名alipan.com。</p>
					</div>
				</div>
				<hr/>
				<div class="block">
					<name>v1.0.8</name>
					<div>
						<p>1、修复迅雷网盘无法勾选文件。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.7.9</name>
					<div>
						<p>1、更新精简网盘元素匹配规则，防止因通知横条而导致不能点到“API 下载”以下的按钮。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.7.8</name>
					<div>
						<p>1、跟进官方V6.1.2，加入V2接口。</p>
						<p>2、修复百度网盘下载时因为获取不到accessToken而一直转圈。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.7.7</name>
					<div>
						<p>1、修复百度网盘的按钮会因为主题不同而被改变颜色的Bug；</p>
						<p>2、更新夸克网盘按钮与界面。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.7.6</name>
					<div>
						<p>1、修复“注入”功能；</p>
						<p>2、黑暗模式支持随设置热切换。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.7.5</name>
					<div>
						<p>1、修复阿里云盘下载逻辑；</p>
						<p>2、精简代码；</p>
						<p>3、支持深色模式；</p>
						<p>4、修改部分提示文本；</p>
						<p>5、修改部分CSS；</p>
						<p>6、设置可测试RPC连接。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.7.4</name>
					<div>
						<p>1、优化下载逻辑；</p>
						<p>2、修复阿里云盘无法使用API 下载。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.7.3</name>
					<div>
						<p>1、如果出现网络请求错误时支持自动重新请求；</p>
						<p>2、可选择是否使用油小猴服务器。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.7.2</name>
					<div>
						<p>1、修复使用 RPC 下载时会重复发送链接的Bug。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.7.1</name>
					<div>
						<p>[实验功能，不影响正常使用]支持百度网盘手机网页版，勾选文件后可在顶栏找到“下载助手”按钮。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.7</name>
					<div>
						<p>1、重构夸克网盘、阿里云盘按钮。</p>
					</div>
				</div>
				<hr/>
				<div class="block">
					<name>v1.0.6.9</name>
					<div>
						<p>1、下载窗口加入关闭按钮。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.6.8</name>
					<div>
						<p>1、修复夸克网盘按钮错位。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.6.7</name>
					<div>
						<p>1、将百度网盘界面修改为主题色，可在设置选择是否修改；</p>
						<p>2、增加主题色名称，更改部分内容颜色；</p>
						<p>3、移动云盘API 下载支持批量复制；</p>
						<p>4、优化控制台输出结果；</p>
						<p>5、百度网盘API 下载不使用IDM时可以显示剩余时间；</p>
						<p>6、“取消点亮按钮”按钮的位置现已移动到设置页面。</p>
						<p>7、homo特有的彩蛋又回来力(喜)。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.6.6</name>
					<div>
						<p>1、修复暗号错误。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.6.5</name>
					<div>
						<p>1、修复即使输入正确暗号也不能成功点亮按钮的服务器错误。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.6.4</name>
					<div>
						<p>1、跟进官方V6.1.1版本，修复阿里云盘获取下载地址时的问题。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.6.3</name>
					<div>
						<p>1、照顾小屏幕用户，将始终显示复制全部链接的按钮；</p>
						<p>2、增加取消下载时的动画。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.6.2</name>
					<div>
						<p>1、修复部分界面错位，实现CSS内置；</p>
						<p>2、百度网盘界面将变得更加简洁。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.6.1</name>
					<div>
						<p>1、新增百度云盘API 下载支持复制链接；</p>
						<p>2、为了照顾手机浏览器用户，增大项目之间间隙，新增隐藏IDM提示选项，可在助手设置中启用；</p>
						<p>3、修改CSS，界面会出现更多的主题色；</p>
						<p>4、支持在油小猴官网查看暗号；</p>
						<p>5、修复部分语法错误。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.6</name>
					<div>
						<p>1、修复了打开阿里云盘分享连接时因下载移动端广告导致只能点击 API 下载；</p>
						<p>2、跟进官方6.0.4版本，修复夸克网盘获取下载地址失效、支持移动云盘。</p>
					</div>
				</div>
				<hr/>
				<div class="block">
					<name>v1.0.5.5</name>
					<div>
						<p>1、感谢<a href="https://github.com/Night-stars-1" target="_blank">Night Stars</a>的帮助，修复因为原作者服务器导致的初始化暗号识别错误；</p>
						<p>2、修改一些文本以及提供给服务器的信息。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.5.4</name>
					<div>
						<p>1、小修小改css，让主题色出现在更多地方；</p>
						<p>2、修改下载地址获取失败的提示；</p>
						<p>3、增加更多的主题色，可在助手设置查看；</p>
						<p>4、homo彩蛋被删去力（悲）。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.5.3</name>
					<div>
						<p>1、修啦修啦，阿里云盘可以摸到下载菜单了。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.5.2</name>
					<div>
						<p>1、增加脚本信息菜单（没有用）；</p>
						<p>2、优化阿里云盘显示svg图片；</p>
						<p>3、修改弹窗按钮颜色。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.5.1</name>
					<div>
						<p>1、修复在切换按钮主题后夸克网盘不能正常显示按钮。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.5</name>
					<div>
						<p>1、跟进官方V5.0.4版本；</p>
						<p>2、小改动，照着官方版本更正文件名称检测；</p>
						<p>3、保留彩蛋，但必须舍弃官方暗号。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.4</name>
					<div>
						<p>大改！</p>
						<p>1、修复了原作者留下的夸克网盘切换文件夹就多一个“下载助手”按钮的大BUG；</p>
						<p>2、终于来了，在下载菜单增加“助手设置”“更新日志”按钮；</p>
						<p>【再也不用点进油猴管理再进设置了(保留油猴管理内设置)】</p>
						<p>3、修改阿里云盘和夸克网盘下载助手按钮样式；</p>
						<p>4、增加“取消点亮按钮”油猴菜单；</p>
						<p>5、修改部分css，使其与选择的主题更贴切。</p>
					</div>
				</div>
				<hr/>
				<div class="block">
					<name>v1.0.3</name>
					<div>
						<p>1、增加一个小彩蛋； 提示：</p>
						<p>homo（需在未点亮按钮状态触发）</p>
						<p>【需要重新恢复按钮为未点亮状态请进入 已安装脚本->编辑->开发者->重置到出厂->确定】</p>
						<p>2、修改/增加默认主题色。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.2</name>
					<div>
						<p>1、修改并加宽界面，调整部分css，使Sweetalert2界面更美观，更与原版相近；</p>
						<p>2、修改部分提示文字，使文字更容易复制。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.1</name>
					<div>
						<p>1、去除更新提示；</p>
						<p>2、更新Sweetalert2至11版本；</p>
						<p>3、部分CDN节点更换为jsdelivr。</p>
					</div>
				</div>
				<div class="block">
					<name>v1.0.0</name>
					<div>
						<p>1、增加“注入”功能（bushi）；</p>
						<p>2、去除广告。</p>
					</div>
				</div>
				<style>
				div:where(.swal2-container) div:where(.swal2-popup){width:36em!important}

				.${mount}-about{--background:#f9f9f9;--border:#bdbdbd}
				@media (prefers-color-scheme: dark) {.${mount}-about{--background:#383a42;--border:#61636b}}

				.${mount}-about > .swal2-popup > .swal2-html-container{text-align:left;display:grid!important;gap:10px}

				.${mount}-about > .swal2-popup > .swal2-html-container *{margin:0}
				.${mount}-about > .swal2-popup > .swal2-html-container > hr{border-top: 1px solid var(--border)}
				.${mount}-about > .swal2-popup > .swal2-html-container .block name{display:block;font-size:1.2em}

				.${mount}-about > .swal2-popup > .swal2-html-container .block,
				.${mount}-about > .swal2-popup > .swal2-html-container .block>div{display:grid;gap:5px;line-height:1.3}

				.${mount}-about > .swal2-popup > .swal2-html-container blockquote {
					background-color: var(--background);
					border-left: 4px solid var(--border);
					border-radius: 0 5px 5px 0;
					padding: 0.6em 0.8em;
					line-height: 1.3;
					margin: 0;
				}
				@media (prefers-color-scheme: dark) {
					.${mount}-about > .swal2-popup > .swal2-html-container blockquote {
						background-color: var(--background);
						border-left-color: var(--border);
					}
				}
				</style>`;
}
