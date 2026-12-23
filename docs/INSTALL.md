# 安装与更新

[返回项目首页](../README.md) · [下载 ZIP](https://github.com/touru0927/social-media-downloader/archive/refs/heads/main.zip)

## 第一次安装

1. 解压下载的 ZIP，将文件夹放到方便长期保留的位置。
2. 打开 Chrome 的 `chrome://extensions/` 或 Edge 的 `edge://extensions/`，开启「开发者模式」。
3. 选择「加载已解压的扩展程序」或「加载解压缩的扩展」，选中下面标记的目录，再刷新作品页。

```text
解压目录/
└── social-media-downloader-main/    ← 选择这一层
    ├── manifest.json
    ├── icons/
    ├── vendor/
    └── 其他扩展文件
```

文件夹名字可以不同。打开后能直接看到 `manifest.json` 即可。提示“无法加载清单”时，检查是否选到了外层目录或尚未解压的 ZIP。

## 更新旧版

先备份旧扩展目录，用新版完整替换该目录的内容，并保持路径不变。在扩展管理页点击「重新加载」，刷新已经打开的网页。点击工具栏的蓝色图标即可查看版本号。

## 找不到下载箭头

在作品详情页播放几秒，打开扩展的「应用设置」，确认「在本站显示下载按钮」已开启。若操作栏折叠，可开启「固定到画面角落」。

![下载设置和应用设置](settings.png)
