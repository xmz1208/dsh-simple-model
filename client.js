/**
 * dsh-simple-model — client (browser) half.
 * Closure-factory module: only require('react') and ctx services are used.
 */
window.__ModuleLoader__.load({
  id: 'dsh-simple-model',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState, useCallback, useMemo } = React

    const API_BASE = '/_dsh/simple-model/api'
    const NS = 'simpleModel'
    const ACCEPT = '.gguf'
    const PAGE_SIZE = 12

    const CSS_LINES = [
      '.dsm-root{display:flex;flex-direction:column;gap:16px;width:100%;max-width:1120px;min-width:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;}',
      '.dsm-title{margin:0;font-size:16px;line-height:24px;font-weight:500;color:var(--dsw-alias-label-primary);}',
      '.dsm-subtitle{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);}',
      '.dsm-row{display:flex;align-items:center;gap:8px;min-width:0;}',
      '.dsm-row-wrap{flex-wrap:wrap;}',
      '.dsm-spacer{flex:1 1 auto;min-width:0;}',
      '.dsm-tabs{display:flex;gap:4px;border-bottom:0.5px solid var(--dsw-alias-border-l2);}',
      '.dsm-tab{appearance:none;border:none;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;padding:8px 12px;cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-0.5px;border-radius:var(--dsw-radius-sm) var(--dsw-radius-sm) 0 0;}',
      '.dsm-tab:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover);}',
      '.dsm-tab[aria-selected="true"]{color:var(--dsw-alias-label-primary);border-bottom-color:var(--dsw-alias-state-business-primary);font-weight:500;}',
      '.dsm-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;border:0.5px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px;white-space:nowrap;}',
      '.dsm-chip-ok{color:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary);}',
      '.dsm-chip-warn{color:var(--dsw-alias-state-warn-label);border-color:var(--dsw-alias-state-warn-primary);}',
      '.dsm-chip-err{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);}',
      '.dsm-card{box-sizing:border-box;border:0.5px solid var(--dsw-alias-settings-card-stroke);background:var(--dsw-alias-settings-card-fill);border-radius:var(--dsw-radius-xl);padding:12px 14px;display:flex;flex-direction:column;gap:10px;min-width:0;}',
      '.dsm-card-hover{cursor:pointer;text-align:left;font:inherit;color:inherit;width:100%;transition:border-color .12s,background .12s;}',
      '.dsm-card-hover:hover{border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-interactive-bg-hover);}',
      '.dsm-card-hover:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px;}',
      '.dsm-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;padding:0 12px;border-radius:var(--dsw-radius-md);border:0.5px solid transparent;font:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap;background:transparent;color:var(--dsw-alias-label-primary);}',
      '.dsm-btn:disabled{opacity:.5;cursor:not-allowed;}',
      '.dsm-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px;}',
      '.dsm-btn-primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);}',
      '.dsm-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover);}',
      '.dsm-btn-outline{border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-base);}',
      '.dsm-btn-outline:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);}',
      '.dsm-btn-ghost{color:var(--dsw-alias-label-secondary);}',
      '.dsm-btn-ghost:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}',
      '.dsm-btn-danger{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-border-l3);}',
      '.dsm-btn-danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger);}',
      '.dsm-btn-sm{height:26px;padding:0 8px;font-size:11px;line-height:16px;border-radius:var(--dsw-radius-sm);}',
      '.dsm-input,.dsm-select{box-sizing:border-box;width:100%;height:32px;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;outline:none;}',
      '.dsm-input:focus,.dsm-select:focus{border-color:var(--dsw-alias-state-business-primary);}',
      '.dsm-input::placeholder{color:var(--dsw-alias-label-caption);}',
      '.dsm-select{padding-right:4px;}',
      '.dsm-notice{box-sizing:border-box;display:flex;align-items:flex-start;gap:6px;padding:8px 10px;border-radius:var(--dsw-radius-md);font-size:12px;line-height:18px;border:0.5px solid transparent;word-break:break-word;}',
      '.dsm-notice-info{background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary);border-color:var(--dsw-alias-border-l2);}',
      '.dsm-notice-success{background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary);}',
      '.dsm-notice-error{background:var(--dsw-alias-interactive-bg-hover-danger);color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);}',
      '.dsm-notice-warn{background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-state-warn-label);border-color:var(--dsw-alias-state-warn-primary);}',
      '.dsm-dropzone{box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:18px 14px;border:1px dashed var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-bg-module-platform);cursor:pointer;text-align:center;transition:border-color .12s,background .12s;}',
      '.dsm-dropzone:hover,.dsm-dropzone.dsm-drag{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-interactive-bg-hover);}',
      '.dsm-dropzone-compact{padding:12px 10px;gap:4px;border-radius:var(--dsw-radius-md);}',
      '.dsm-drop-title{font-size:13px;font-weight:500;color:var(--dsw-alias-label-primary);}',
      '.dsm-drop-hint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}',
      '.dsm-drop-note{font-size:11px;line-height:16px;color:var(--dsw-alias-label-caption);}',
      '.dsm-progress{box-sizing:border-box;width:100%;height:6px;border-radius:999px;background:var(--dsw-alias-bg-skeleton);overflow:hidden;}',
      '.dsm-progress-fill{height:100%;border-radius:999px;background:var(--dsw-alias-state-business-primary);transition:width .2s;}',
      '.dsm-progress-sm{height:4px;}',
      '.dsm-avatar{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:50%;color:#ffffff;font-weight:600;letter-spacing:.02em;overflow:hidden;user-select:none;}',
      '.dsm-avatar img{width:100%;height:100%;object-fit:cover;display:block;}',
      '.dsm-model-card{padding:12px 14px;}',
      '.dsm-model-head{display:flex;align-items:flex-start;gap:10px;min-width:0;}',
      '.dsm-model-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px;}',
      '.dsm-model-name{font-size:14px;line-height:22px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.dsm-model-file{font-size:11px;line-height:16px;color:var(--dsw-alias-label-caption);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.dsm-model-meta{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center;}',
      '.dsm-model-actions{display:flex;align-items:center;gap:4px;flex:none;flex-wrap:wrap;justify-content:flex-end;}',
      '.dsm-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:17px;}',
      '.dsm-summary{font-size:11px;line-height:17px;color:var(--dsw-alias-label-tertiary);word-break:break-word;}',
      '.dsm-params{border-top:0.5px solid var(--dsw-alias-border-l2);padding-top:10px;display:flex;flex-direction:column;gap:10px;}',
      '.dsm-params-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}',
      '.dsm-field{display:flex;flex-direction:column;gap:3px;min-width:0;}',
      '.dsm-field-label{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}',
      '.dsm-field-auto{font-size:10px;line-height:14px;color:var(--dsw-alias-label-caption);}',
      '.dsm-empty{padding:28px 16px;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;border:0.5px dashed var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xl);color:var(--dsw-alias-label-tertiary);}',
      '.dsm-empty-title{font-size:13px;color:var(--dsw-alias-label-secondary);}',
      '.dsm-empty-hint{font-size:11px;line-height:16px;}',
      '.dsm-grid-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;}',
      '@media (max-width:900px){.dsm-grid-cards{grid-template-columns:repeat(2,minmax(0,1fr));}.dsm-params-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}',
      '@media (max-width:560px){.dsm-grid-cards{grid-template-columns:minmax(0,1fr);}.dsm-params-grid{grid-template-columns:minmax(0,1fr);}}',
      '.dsm-dl-card{align-items:flex-start;gap:8px;min-height:150px;}',
      '.dsm-dl-card .dsm-dl-name{font-size:13px;line-height:19px;font-weight:500;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;}',
      '.dsm-dl-card .dsm-dl-desc{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;}',
      '.dsm-dl-card .dsm-dl-foot{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;font-size:10px;color:var(--dsw-alias-label-caption);}',
      '.dsm-pagination{display:flex;align-items:center;justify-content:center;gap:10px;font-size:12px;color:var(--dsw-alias-label-tertiary);}',
      '.dsm-detail{display:flex;flex-direction:column;gap:14px;}',
      '.dsm-detail-head{display:flex;align-items:flex-start;gap:12px;}',
      '.dsm-detail-name{font-size:16px;line-height:24px;font-weight:500;word-break:break-word;}',
      '.dsm-detail-author{font-size:12px;color:var(--dsw-alias-label-tertiary);}',
      '.dsm-readme{font-size:12px;line-height:19px;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;word-break:break-word;max-height:240px;overflow:auto;padding:10px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);border:0.5px solid var(--dsw-alias-border-l2);}',
      '.dsm-file-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}',
      '.dsm-jobs{display:flex;flex-direction:column;gap:8px;}',
      '.dsm-job{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:0.5px solid var(--dsw-alias-settings-card-stroke);background:var(--dsw-alias-settings-card-fill);border-radius:var(--dsw-radius-lg, var(--dsw-radius-xl));}',
      '.dsm-job-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}',
      '.dsm-job-name{font-size:12px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px;}',
      '.dsm-job-meta{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}',
      '.dsm-modal{position:fixed;inset:0;z-index:2600;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;}',
      '.dsm-modal-backdrop{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1);}',
      '.dsm-modal-panel{position:relative;z-index:1;box-sizing:border-box;width:min(720px,100%);max-height:min(86vh,820px);overflow:auto;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xl);box-shadow:var(--dsw-elevation-prominent);padding:16px 18px;display:flex;flex-direction:column;gap:12px;}',
      '.dsm-modal-panel-sm{width:min(440px,100%);}',
      '.dsm-modal-head{display:flex;align-items:center;gap:8px;justify-content:space-between;}',
      '.dsm-modal-title{margin:0;font-size:15px;line-height:22px;font-weight:500;}',
      '.dsm-terminal{box-sizing:border-box;margin:0;padding:10px 12px;border-radius:var(--dsw-radius-md);border:0.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-markdown-code-block);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:17px;white-space:pre-wrap;word-break:break-word;max-height:260px;overflow:auto;}',
      '.dsm-terminal-cmd{border-bottom-left-radius:0;border-bottom-right-radius:0;border-bottom:none;}',
      '.dsm-terminal-log{border-top-left-radius:0;border-top-right-radius:0;min-height:120px;}',
      '.dsm-label{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);font-weight:500;}',
      '.dsm-qr-img{display:block;max-width:min(320px,100%);max-height:60vh;margin:0 auto;border-radius:var(--dsw-radius-md);background:#ffffff;}',
      '.dsm-support-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}',
      '@media (max-width:560px){.dsm-support-grid{grid-template-columns:minmax(0,1fr);}}',
      '.dsm-support-card{box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px 10px;border:0.5px solid var(--dsw-alias-settings-card-stroke);background:var(--dsw-alias-settings-card-fill);border-radius:var(--dsw-radius-xl);cursor:pointer;font:inherit;color:inherit;text-align:center;}',
      '.dsm-support-card:hover{background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l3);}',
      '.dsm-support-card:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px;}',
      '.dsm-support-name{font-size:13px;font-weight:500;}',
      '.dsm-support-hint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}',
      '.dsm-support-badge{width:40px;height:40px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;color:#ffffff;font-size:17px;font-weight:600;}',
      '.dsm-footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding-top:2px;}',
      '.dsm-menu-item{box-sizing:border-box;border-radius:var(--dsw-radius-md);width:auto;min-width:100%;height:34px;color:var(--dsw-alias-label-primary);cursor:pointer;text-align:left;background:0 0;border:none;outline:none;align-items:center;gap:6px;padding:0 8px;font-size:13px;line-height:20px;display:flex;}',
      '.dsm-menu-item:hover,.dsm-menu-item:focus-visible{background:var(--dsw-alias-interactive-bg-hover);}',
      '.dsm-menu-item:disabled{color:var(--dsw-alias-label-dimmed);cursor:default;}',
      '.dsm-pane{display:flex;flex-direction:column;gap:8px;padding:4px;min-width:0;}',
      '.dsm-pane-title{font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-primary);}',
      '.dsm-pane-hint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}',
      '.dsm-pane-close{align-self:flex-end;}',
      '.dsm-hidden-input{display:none;}',
      '.dsm-modal-note{font-size:11px;line-height:16px;color:var(--dsw-alias-label-caption);}',
      '.dsm-stack{display:flex;flex-direction:column;gap:10px;min-width:0;}',
      '.dsm-inline{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}',
      '.dsm-status{display:inline-flex;align-items:center;gap:5px;font-size:11px;line-height:16px;}',
      '.dsm-dot{width:7px;height:7px;border-radius:50%;flex:none;display:inline-block;background:var(--dsw-alias-label-caption);}',
      '.dsm-dot-running{background:var(--dsw-alias-state-success-primary);}',
      '.dsm-dot-starting{background:var(--dsw-alias-state-warn-primary);}',
      '.dsm-dot-error{background:var(--dsw-alias-state-error-primary);}',
      '.dsm-icon{flex:none;display:inline-block;vertical-align:-2px;}',
      '.dsm-note-list{display:flex;flex-direction:column;gap:4px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}',
      '.dsm-readme-empty{padding:12px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);font-size:12px;color:var(--dsw-alias-label-tertiary);}',
      '.dsm-fade{animation:dsm-fade .16s ease-out;}',
      '@keyframes dsm-fade{from{opacity:.4;}to{opacity:1;}}',
      '@media (prefers-reduced-motion:reduce){.dsm-fade{animation:none;}.dsm-progress-fill{transition:none;}}'
    ]
    const CSS = CSS_LINES.join('\n')

    const DICT_ZH = {
      nav: 'dsh-simple-model',
      'tab.models': '模型管理', 'tab.downloads': '模型下载',
      'common.loading': '加载中…', 'common.retry': '重试', 'common.close': '关闭', 'common.cancel': '取消',
      'common.save': '保存', 'common.saving': '保存中…', 'common.saved': '已保存', 'common.delete': '删除',
      'common.back': '返回', 'common.refresh': '刷新', 'common.unknown': '未知', 'common.error': '出错了',
      'system.cpu': 'CPU', 'system.memory': '内存', 'system.gpu': '显卡', 'system.gpuNone': '未检测到独立显卡',
      'system.gpuFallback': '{name}（无可用加速后端，使用 CPU）',
      'system.threads': '{count} 线程', 'system.usable': '可用内存约 {size}',
      'engine.label': 'llama.cpp 引擎', 'engine.ready': '引擎就绪', 'engine.missing': '未找到 llama-server',
      'engine.version': '版本 {version}', 'engine.path': '路径', 'engine.hint': '未找到 llama-server：请重新安装插件以获取内置 llama.cpp 运行时，或把 llama-server 放到插件数据目录的 bin 文件夹。',
      'models.title': '本地模型管理', 'models.subtitle': '使用 llama.cpp 运行本地 GGUF 模型，启动参数会根据机器配置和模型信息自动调整。',
      'models.empty': '还没有导入模型', 'models.emptyHint': '在上方拖入 .gguf 文件，或到“模型下载”页下载模型。',
      'models.count': '已导入 {count} 个模型 · 共 {size}', 'models.stopped': '已停止', 'models.starting': '正在启动…',
      'models.running': '运行中', 'models.error': '启动失败', 'models.start': '启动', 'models.stop': '关闭',
      'models.logs': '日志', 'models.params': '参数', 'models.delete': '删除', 'models.deleteTitle': '删除模型',
      'models.deleteMessage': '确定删除“{name}”吗？模型文件也会从磁盘移除，且无法恢复。',
      'models.stopConfirmTitle': '关闭模型', 'models.stopConfirmMessage': '确定关闭正在运行的“{name}”吗？',
      'models.port': '端口 {port}', 'models.layers': '{count} 层', 'models.ctx': '上下文 {count}',
      'models.quant': '量化 {quant}', 'models.arch': '架构 {arch}', 'models.size': '{size}', 'models.file': '文件',
      'models.statusError': '错误：{message}',
      'drop.title': '导入模型', 'drop.hint': '拖入 .gguf 文件到此处，或点击选择文件',
      'drop.note': '仅支持 llama.cpp 可运行的 .gguf 模型，其他后缀会提示不支持。',
      'drop.dragging': '松开鼠标即可导入', 'drop.uploading': '正在上传模型文件… {percent}%',
      'drop.success': '已导入：{name}', 'drop.uploadFailed': '上传失败：{message}',
      'drop.unsupportedExt': '不支持的文件格式：{ext}。llama.cpp 仅支持 .gguf 模型。',
      'drop.unsupportedNoExt': '不支持没有后缀的文件。llama.cpp 仅支持 .gguf 模型。',
      'drop.invalidFile': '不是有效的 GGUF 模型文件：{message}', 'drop.onlyGguf': '只能导入 .gguf 文件',
      'drop.cancel': '取消上传',
      'params.title': '启动参数', 'params.auto': '自动', 'params.custom': '自定义', 'params.autoOption': '自动（{value}）',
      'params.reset': '恢复自动', 'params.saved': '已保存，重新启动模型后生效。', 'params.restartNote': '修改参数后需要重新启动模型才会生效。',
      'params.numericError': '请输入有效整数：{label}', 'params.invalid': '参数无效：{message}',
      'params.nGpuLayers': '--n-gpu-layers', 'params.ctxSize': '--ctx-size', 'params.flashAttn': '--flash-attn',
      'params.cacheTypeK': '--cache-type-k', 'params.cacheTypeV': '--cache-type-v', 'params.batchSize': '--batch-size',
      'params.ubatchSize': '--ubatch-size', 'params.parallel': '--parallel', 'params.threads': '--threads',
      'console.title': '启动命令行', 'console.starting': '正在启动…', 'console.running': '已启动', 'console.error': '启动失败',
      'console.stopped': '已停止', 'console.close': '关闭', 'console.note': '关闭此窗口不会停止模型。',
      'console.command': '命令行', 'console.logs': '运行日志', 'console.reason': '失败原因', 'console.waiting': '等待 llama-server 输出…',
      'downloads.title': '模型下载', 'downloads.subtitle': '从 ModelScope 或 Hugging Face 查找 llama.cpp 可运行的 GGUF 模型，下载后自动导入。',
      'downloads.provider': '模型提供商', 'downloads.searchPlaceholder': '搜索 GGUF 模型…', 'downloads.search': '搜索',
      'downloads.loading': '正在搜索模型…', 'downloads.empty': '没有找到可用的 GGUF 模型',
      'downloads.emptyHint': '可以换个关键词，或切换分类 / 提供商后重试。', 'downloads.error': '搜索失败：{message}',
      'downloads.detailError': '加载详情失败：{message}', 'downloads.prev': '上一页', 'downloads.next': '下一页',
      'downloads.pageInfo': '第 {page} / {pages} 页', 'downloads.downloadsCount': '下载 {count}', 'downloads.likesCount': '点赞 {count}',
      'downloads.back': '返回列表', 'downloads.intro': '模型介绍', 'downloads.readmeEmpty': '暂无详细介绍。',
      'downloads.meta': '模型信息', 'downloads.author': '作者', 'downloads.license': '许可', 'downloads.task': '任务',
      'downloads.updated': '更新时间', 'downloads.tags': '标签', 'downloads.quant': '量化版本',
      'downloads.recommended': '推荐', 'downloads.tooBig': '当前设备可能跑不动', 'downloads.fitOk': '当前设备可运行',
      'downloads.fitBad': '当前设备配置跑不动这个模型', 'downloads.download': '下载并导入', 'downloads.submitting': '正在开始下载…',
      'downloads.noGguf': '该仓库没有 llama.cpp 可运行的 GGUF 文件。', 'downloads.deviceCannotRun': '当前设备配置跑不动这个模型',
      'downloads.downloadError': '开始下载失败：{message}', 'downloads.jobsTitle': '下载任务',
      'downloads.jobCompleted': '已完成，已自动导入', 'downloads.jobFailed': '下载失败', 'downloads.jobCancelled': '已取消',
      'downloads.jobDownloading': '下载中', 'downloads.jobQueued': '排队中', 'downloads.cancel': '取消下载',
      'downloads.goModels': '前往模型管理', 'downloads.done': '完成', 'downloads.files': '文件', 'downloads.required': '需要约 {size}',
      'downloads.usable': '可用约 {size}', 'downloads.detailLoading': '正在加载模型详情…', 'downloads.size': '大小 {size}',
      'cats.all': '全部', 'cats.code': '代码', 'cats.writing': '写文章', 'cats.chat': '对话', 'cats.reasoning': '推理',
      'cats.multimodal': '多模态', 'cats.translate': '翻译', 'cats.tools': '工具调用',
      'support.title': '支持作者', 'support.subtitle': '如果这个插件对你有帮助，欢迎请作者喝杯咖啡，或到 GitHub 点个 Star。',
      'support.wechat': '微信', 'support.alipay': '支付宝', 'support.github': 'GitHub 仓库',
      'support.wechatHint': '点击查看微信收款码', 'support.alipayHint': '点击查看支付宝收款码',
      'support.githubHint': '打开作者的 GitHub 仓库页面', 'support.qrWechat': '微信收款码', 'support.qrAlipay': '支付宝收款码',
      'support.qrMissing': '作者暂未提供该收款码。', 'support.qrLoadFailed': '收款码图片加载失败。',
      'support.githubMissing': '作者尚未配置 GitHub 仓库地址。', 'support.thanks': '感谢你的支持！',
      'menu.import': '导入模型', 'menu.paneTitle': '导入模型', 'menu.paneHint': '拖入 .gguf 文件到下方方框，或点击选择文件',
      'menu.paneNote': '仅支持 llama.cpp 可运行的 .gguf 模型。', 'menu.paneSuccess': '已导入：{name}',
      'menu.paneSuccessHint': '可在 设置 → dsh-simple-model 中启动和管理。', 'menu.close': '关闭',
      'toast.device': '当前设备配置跑不动这个模型'
    }

    const DICT_EN = {
      nav: 'dsh-simple-model',
      'tab.models': 'Models', 'tab.downloads': 'Downloads',
      'common.loading': 'Loading…', 'common.retry': 'Retry', 'common.close': 'Close', 'common.cancel': 'Cancel',
      'common.save': 'Save', 'common.saving': 'Saving…', 'common.saved': 'Saved', 'common.delete': 'Delete',
      'common.back': 'Back', 'common.refresh': 'Refresh', 'common.unknown': 'Unknown', 'common.error': 'Something went wrong',
      'system.cpu': 'CPU', 'system.memory': 'Memory', 'system.gpu': 'GPU', 'system.gpuNone': 'No discrete GPU detected',
      'system.gpuFallback': '{name} (no usable acceleration backend, using CPU)',
      'system.threads': '{count} threads', 'system.usable': 'About {size} usable memory',
      'engine.label': 'llama.cpp engine', 'engine.ready': 'Engine ready', 'engine.missing': 'llama-server not found',
      'engine.version': 'Version {version}', 'engine.path': 'Path', 'engine.hint': 'llama-server was not found: reinstall the plugin for the bundled llama.cpp runtime, or put llama-server in the bin folder of the plugin data directory.',
      'models.title': 'Local models', 'models.subtitle': 'Run local GGUF models with llama.cpp. Start parameters are adjusted automatically from your hardware and the model metadata.',
      'models.empty': 'No models imported yet', 'models.emptyHint': 'Drop a .gguf file above, or download one from the Downloads tab.',
      'models.count': '{count} models imported · {size} total', 'models.stopped': 'Stopped', 'models.starting': 'Starting…',
      'models.running': 'Running', 'models.error': 'Failed to start', 'models.start': 'Start', 'models.stop': 'Stop',
      'models.logs': 'Logs', 'models.params': 'Parameters', 'models.delete': 'Delete', 'models.deleteTitle': 'Delete model',
      'models.deleteMessage': 'Delete “{name}”? The model file will also be removed from disk and cannot be recovered.',
      'models.stopConfirmTitle': 'Stop model', 'models.stopConfirmMessage': 'Stop the running model “{name}”?',
      'models.port': 'Port {port}', 'models.layers': '{count} layers', 'models.ctx': 'Context {count}',
      'models.quant': 'Quant {quant}', 'models.arch': 'Arch {arch}', 'models.size': '{size}', 'models.file': 'File',
      'models.statusError': 'Error: {message}',
      'drop.title': 'Import model', 'drop.hint': 'Drop a .gguf file here, or click to choose a file',
      'drop.note': 'Only .gguf models runnable by llama.cpp are supported; other suffixes are rejected.',
      'drop.dragging': 'Release to import', 'drop.uploading': 'Uploading model file… {percent}%',
      'drop.success': 'Imported: {name}', 'drop.uploadFailed': 'Upload failed: {message}',
      'drop.unsupportedExt': 'Unsupported file format: {ext}. llama.cpp supports only .gguf models.',
      'drop.unsupportedNoExt': 'Files without an extension are not supported. llama.cpp supports only .gguf models.',
      'drop.invalidFile': 'Not a valid GGUF model file: {message}', 'drop.onlyGguf': 'Only .gguf files can be imported',
      'drop.cancel': 'Cancel upload',
      'params.title': 'Start parameters', 'params.auto': 'Auto', 'params.custom': 'Custom', 'params.autoOption': 'Auto ({value})',
      'params.reset': 'Reset to auto', 'params.saved': 'Saved. Restart the model to apply.', 'params.restartNote': 'Restart the model to apply changed parameters.',
      'params.numericError': 'Enter a valid integer: {label}', 'params.invalid': 'Invalid parameter: {message}',
      'params.nGpuLayers': '--n-gpu-layers', 'params.ctxSize': '--ctx-size', 'params.flashAttn': '--flash-attn',
      'params.cacheTypeK': '--cache-type-k', 'params.cacheTypeV': '--cache-type-v', 'params.batchSize': '--batch-size',
      'params.ubatchSize': '--ubatch-size', 'params.parallel': '--parallel', 'params.threads': '--threads',
      'console.title': 'Start console', 'console.starting': 'Starting…', 'console.running': 'Started', 'console.error': 'Failed to start',
      'console.stopped': 'Stopped', 'console.close': 'Close', 'console.note': 'Closing this window does not stop the model.',
      'console.command': 'Command line', 'console.logs': 'Logs', 'console.reason': 'Failure reason', 'console.waiting': 'Waiting for llama-server output…',
      'downloads.title': 'Model downloads', 'downloads.subtitle': 'Browse GGUF models runnable by llama.cpp on ModelScope or Hugging Face; downloads import automatically.',
      'downloads.provider': 'Provider', 'downloads.searchPlaceholder': 'Search GGUF models…', 'downloads.search': 'Search',
      'downloads.loading': 'Searching models…', 'downloads.empty': 'No runnable GGUF models found',
      'downloads.emptyHint': 'Try another keyword, category, or provider.', 'downloads.error': 'Search failed: {message}',
      'downloads.detailError': 'Failed to load details: {message}', 'downloads.prev': 'Previous', 'downloads.next': 'Next',
      'downloads.pageInfo': 'Page {page} / {pages}', 'downloads.downloadsCount': 'Downloads {count}', 'downloads.likesCount': 'Likes {count}',
      'downloads.back': 'Back to list', 'downloads.intro': 'Introduction', 'downloads.readmeEmpty': 'No detailed introduction available.',
      'downloads.meta': 'Model info', 'downloads.author': 'Author', 'downloads.license': 'License', 'downloads.task': 'Task',
      'downloads.updated': 'Updated', 'downloads.tags': 'Tags', 'downloads.quant': 'Quantization',
      'downloads.recommended': 'Recommended', 'downloads.tooBig': 'May not fit this device', 'downloads.fitOk': 'Runnable on this device',
      'downloads.fitBad': 'This device cannot run this model', 'downloads.download': 'Download and import', 'downloads.submitting': 'Starting download…',
      'downloads.noGguf': 'This repository has no GGUF files runnable by llama.cpp.', 'downloads.deviceCannotRun': '当前设备配置跑不动这个模型',
      'downloads.downloadError': 'Could not start download: {message}', 'downloads.jobsTitle': 'Download jobs',
      'downloads.jobCompleted': 'Completed and imported', 'downloads.jobFailed': 'Download failed', 'downloads.jobCancelled': 'Cancelled',
      'downloads.jobDownloading': 'Downloading', 'downloads.jobQueued': 'Queued', 'downloads.cancel': 'Cancel download',
      'downloads.goModels': 'Go to models', 'downloads.done': 'Done', 'downloads.files': 'Files', 'downloads.required': 'Needs about {size}',
      'downloads.usable': 'About {size} usable', 'downloads.detailLoading': 'Loading model details…', 'downloads.size': 'Size {size}',
      'cats.all': 'All', 'cats.code': 'Code', 'cats.writing': 'Writing', 'cats.chat': 'Chat', 'cats.reasoning': 'Reasoning',
      'cats.multimodal': 'Multimodal', 'cats.translate': 'Translation', 'cats.tools': 'Tool calling',
      'support.title': 'Support the author', 'support.subtitle': 'If this plugin helps you, consider buying the author a coffee or starring the GitHub repository.',
      'support.wechat': 'WeChat', 'support.alipay': 'Alipay', 'support.github': 'GitHub repository',
      'support.wechatHint': 'Click to view the WeChat payment QR code', 'support.alipayHint': 'Click to view the Alipay payment QR code',
      'support.githubHint': 'Open the author’s GitHub repository', 'support.qrWechat': 'WeChat payment QR code', 'support.qrAlipay': 'Alipay payment QR code',
      'support.qrMissing': 'The author has not provided this payment QR code yet.', 'support.qrLoadFailed': 'Failed to load the QR image.',
      'support.githubMissing': 'The author has not configured a GitHub repository URL yet.', 'support.thanks': 'Thank you for your support!',
      'menu.import': 'Import model', 'menu.paneTitle': 'Import model', 'menu.paneHint': 'Drop a .gguf file into the box below, or click to choose a file',
      'menu.paneNote': 'Only .gguf models runnable by llama.cpp are supported.', 'menu.paneSuccess': 'Imported: {name}',
      'menu.paneSuccessHint': 'Start and manage it in Settings → dsh-simple-model.', 'menu.close': 'Close',
      'toast.device': '当前设备配置跑不动这个模型'
    }

    function fmt(t, key, params) {
      let text = String(t(key))
      if (params) {
        for (const name of Object.keys(params)) {
          text = text.split('{' + name + '}').join(String(params[name]))
        }
      }
      return text
    }

    function err(message, status, data) {
      const e = new Error(message || 'request failed')
      e.status = status || 0
      e.data = data || null
      return e
    }

    async function api(path, options) {
      let res
      try {
        res = await fetch(API_BASE + path, Object.assign({ credentials: 'same-origin' }, options || {}))
      } catch (cause) {
        throw err('无法连接本地 dsh-simple-model 服务')
      }
      let data = null
      const text = await res.text()
      if (text) {
        try { data = JSON.parse(text) } catch (parseError) { data = null }
      }
      if (!res.ok || (data && data.ok === false)) {
        throw err((data && (data.message || data.error)) || ('请求失败（' + res.status + '）'), res.status, data)
      }
      return data
    }

    function postJson(path, method, body) {
      return api(path, { method: method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    }

    function formatBytes(bytes) {
      const value = Number(bytes)
      if (!Number.isFinite(value) || value <= 0) return '0 B'
      const units = ['B', 'KB', 'MB', 'GB', 'TB']
      let index = 0
      let size = value
      while (size >= 1024 && index < units.length - 1) { size /= 1024; index++ }
      const digits = size >= 100 || index === 0 ? 0 : (size >= 10 ? 1 : 2)
      return size.toFixed(digits) + ' ' + units[index]
    }

    function formatCount(value) {
      const n = Number(value)
      if (!Number.isFinite(n) || n < 0) return '0'
      if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M'
      if (n >= 1000) return (n / 1000).toFixed(1) + 'k'
      return String(Math.round(n))
    }

    function formatSpeed(bytesPerSec) {
      const n = Number(bytesPerSec)
      if (!Number.isFinite(n) || n <= 0) return ''
      return formatBytes(n) + '/s'
    }

    function formatDate(value) {
      if (!value) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      try { return date.toLocaleDateString('zh-CN') } catch (e) { return String(value).slice(0, 10) }
    }

    function extOf(name) {
      const lower = String(name || '').toLowerCase()
      const index = lower.lastIndexOf('.')
      return index >= 0 ? lower.slice(index) : ''
    }

    function validateImportFile(file) {
      const ext = extOf(file && file.name)
      if (!ext) return { ok: false, key: 'drop.unsupportedNoExt', params: {} }
      if (ext !== '.gguf') return { ok: false, key: 'drop.unsupportedExt', params: { ext: ext } }
      return { ok: true }
    }

    function uploadModelFile(file, onProgress) {
      const url = API_BASE + '/import?filename=' + encodeURIComponent(file.name)
      const protocol = typeof window !== 'undefined' && window.location ? window.location.protocol : ''
      if (typeof XMLHttpRequest === 'undefined' || (protocol !== 'http:' && protocol !== 'https:')) {
        return fetch(url, {
          method: 'POST', credentials: 'same-origin',
          headers: { 'content-type': 'application/octet-stream' }, body: file
        }).then(async (response) => {
          let data = null
          try { data = await response.json() } catch (e) { data = null }
          if (response.ok && data && data.ok) { onProgress(1); return data }
          throw err((data && (data.message || data.error)) || ('导入失败（' + response.status + '）'), response.status, data)
        }).catch((error) => {
          if (error && error.status) throw error
          throw err('上传失败，请检查网络或磁盘空间')
        })
      }
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('POST', url)
        xhr.setRequestHeader('Content-Type', 'application/octet-stream')
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total)
        }
        xhr.onload = () => {
          let data = null
          try { data = JSON.parse(xhr.responseText) } catch (e) { data = null }
          if (xhr.status >= 200 && xhr.status < 300 && data && data.ok) resolve(data)
          else reject(err((data && (data.message || data.error)) || ('导入失败（' + xhr.status + '）'), xhr.status, data))
        }
        xhr.onerror = () => reject(err('上传失败，请检查网络或磁盘空间'))
        xhr.onabort = () => reject(err('已取消上传'))
        xhr.send(file)
      })
    }

    function initialsOf(name) {
      const text = String(name || '?').replace(/^.*\//, '').replace(/[-_.]+/g, ' ').trim()
      const parts = text.split(/\s+/).filter(Boolean)
      const letters = parts.slice(0, 2).map((part) => part[0]).join('').toUpperCase()
      return (letters || 'M').slice(0, 2)
    }

    const AVATAR_GRADIENTS = [
      ['#4f7df3', '#7b5be6'],
      ['#2f9e8f', '#3b7dd8'],
      ['#d9772f', '#c24a6a'],
      ['#6a5acd', '#3b82c4'],
      ['#3c8f5a', '#2d7f9e']
    ]

    function avatarGradient(name) {
      let hash = 0
      const text = String(name || '')
      for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0
      const pair = AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length]
      return 'linear-gradient(135deg,' + pair[0] + ',' + pair[1] + ')'
    }

    function ModelAvatar(props) {
      const size = props.size || 34
      const [failed, setFailed] = useState(false)
      useEffect(() => { setFailed(false) }, [props.url])
      const style = { width: size + 'px', height: size + 'px', fontSize: Math.max(11, Math.round(size * 0.36)) + 'px', background: avatarGradient(props.name) }
      if (props.url && !failed) {
        return h('span', { className: 'dsm-avatar', style: style, 'aria-hidden': 'true' },
          h('img', { src: props.url, alt: '', loading: 'lazy', onError: () => setFailed(true) }))
      }
      return h('span', { className: 'dsm-avatar', style: style, 'aria-hidden': 'true' }, initialsOf(props.name))
    }

    function Icon(props) {
      const size = props.size || 14
      const common = {
        className: 'dsm-icon', width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true'
      }
      const name = props.name
      if (name === 'upload') return h('svg', common, h('path', { d: 'M12 16V4M7 9l5-5 5 5M4 20h16' }))
      if (name === 'play') return h('svg', common, h('path', { d: 'M7 5l12 7-12 7z' }))
      if (name === 'stop') return h('svg', common, h('rect', { x: 6, y: 6, width: 12, height: 12, rx: 2 }))
      if (name === 'trash') return h('svg', common, h('path', { d: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3' }))
      if (name === 'gear') return h('svg', common, h('circle', { cx: 12, cy: 12, r: 3.2 }), h('path', { d: 'M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1' }))
      if (name === 'download') return h('svg', common, h('path', { d: 'M12 4v12M7 11l5 5 5-5M4 20h16' }))
      if (name === 'search') return h('svg', common, h('circle', { cx: 11, cy: 11, r: 6.5 }), h('path', { d: 'M16 16l4.5 4.5' }))
      if (name === 'back') return h('svg', common, h('path', { d: 'M15 5l-7 7 7 7' }))
      if (name === 'close') return h('svg', common, h('path', { d: 'M6 6l12 12M18 6L6 18' }))
      if (name === 'left') return h('svg', common, h('path', { d: 'M15 5l-7 7 7 7' }))
      if (name === 'right') return h('svg', common, h('path', { d: 'M9 5l7 7-7 7' }))
      if (name === 'refresh') return h('svg', common, h('path', { d: 'M20 11a8 8 0 10-2.3 6.3M20 4v7h-7' }))
      if (name === 'check') return h('svg', common, h('path', { d: 'M5 12l4.5 4.5L19 7' }))
      if (name === 'warning') return h('svg', common, h('path', { d: 'M12 3l9.5 17h-19zM12 9v5M12 17.5v.5' }))
      if (name === 'terminal') return h('svg', common, h('path', { d: 'M4 5h16v14H4zM8 9l3 3-3 3M13 15h4' }))
      if (name === 'chip') return h('svg', common, h('rect', { x: 6, y: 6, width: 12, height: 12, rx: 2 }), h('path', { d: 'M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4' }))
      if (name === 'folder') return h('svg', common, h('path', { d: 'M3 6h7l2 2h9v11H3z' }))
      return h('svg', common, h('circle', { cx: 12, cy: 12, r: 8 }))
    }

    function Notice(props) {
      const kind = props.kind || 'info'
      return h('div', { className: 'dsm-notice dsm-notice-' + kind, role: props.kind === 'error' ? 'alert' : undefined }, props.children)
    }

    function Button(props) {
      const variant = props.variant || 'outline'
      const cls = 'dsm-btn dsm-btn-' + variant + (props.small ? ' dsm-btn-sm' : '') + (props.className ? ' ' + props.className : '')
      const rest = Object.assign({}, props)
      delete rest.variant; delete rest.small; delete rest.className
      return h('button', Object.assign({ type: 'button', className: cls }, rest), props.children)
    }

    function Loading(props) {
      return h('div', { className: 'dsm-empty' }, h('div', { className: 'dsm-empty-title' }, props.t('common.loading')))
    }

    function Modal(props) {
      const panelRef = useRef(null)
      useEffect(() => {
        const onKey = (event) => {
          if (event.key === 'Escape' && props.onClose) { event.stopPropagation(); props.onClose() }
        }
        document.addEventListener('keydown', onKey)
        if (panelRef.current && panelRef.current.focus) { try { panelRef.current.focus() } catch (e) {} }
        return () => document.removeEventListener('keydown', onKey)
      }, [props.onClose])
      return h('div', { className: 'dsm-modal', role: 'presentation' },
        h('div', { className: 'dsm-modal-backdrop', 'aria-hidden': 'true', onClick: props.dismissOnBackdrop ? props.onClose : undefined }),
        h('div', { ref: panelRef, tabIndex: -1, role: 'dialog', 'aria-modal': 'true', 'aria-label': props.title, className: 'dsm-modal-panel' + (props.small ? ' dsm-modal-panel-sm' : '') },
          h('div', { className: 'dsm-modal-head' },
            h('h3', { className: 'dsm-modal-title' }, props.title),
            props.onClose ? h('button', { type: 'button', className: 'dsm-btn dsm-btn-ghost dsm-btn-sm', onClick: props.onClose, 'aria-label': props.closeLabel || 'Close' }, h(Icon, { name: 'close' })) : null),
          props.children))
    }

    function ConfirmDialog(props) {
      return h(Modal, { title: props.title, onClose: props.onCancel, closeLabel: props.cancelLabel, dismissOnBackdrop: true, small: true },
        h('div', { className: 'dsm-subtitle' }, props.message),
        h('div', { className: 'dsm-row', style: { justifyContent: 'flex-end' } },
          h(Button, { variant: 'ghost', onClick: props.onCancel, disabled: props.busy }, props.cancelLabel),
          h(Button, { variant: props.danger ? 'danger' : 'primary', onClick: props.onConfirm, disabled: props.busy }, props.confirmLabel || props.okLabel)))
    }

    function Dropzone(props) {
      const t = props.t
      const inputRef = useRef(null)
      const xhrRef = useRef(null)
      const [drag, setDrag] = useState(false)
      const [busy, setBusy] = useState(false)
      const [progress, setProgress] = useState(0)
      const [message, setMessage] = useState(null)
      const mountedRef = useRef(true)
      useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; if (xhrRef.current) { try { xhrRef.current.abort() } catch (e) {} } } }, [])

      const handleFile = useCallback((file) => {
        if (!file || busy) return
        const check = validateImportFile(file)
        if (!check.ok) {
          setMessage({ kind: 'error', text: fmt(t, check.key, check.params) })
          return
        }
        setBusy(true); setProgress(0); setMessage(null)
        uploadModelFile(file, (p) => { if (mountedRef.current) setProgress(p) })
          .then((data) => {
            if (!mountedRef.current) return
            setBusy(false); setProgress(1)
            setMessage({ kind: 'success', text: fmt(t, 'drop.success', { name: data.model && data.model.name ? data.model.name : file.name }), model: data.model })
            if (props.onImported) props.onImported(data.model)
          })
          .catch((error) => {
            if (!mountedRef.current) return
            setBusy(false)
            setMessage({ kind: 'error', text: fmt(t, 'drop.uploadFailed', { message: error && error.message ? error.message : String(error) }) })
          })
      }, [busy, props, t])

      const onDragOver = (event) => { event.preventDefault(); event.stopPropagation(); if (!busy) setDrag(true) }
      const onDragLeave = (event) => { event.preventDefault(); event.stopPropagation(); setDrag(false) }
      const onDrop = (event) => {
        event.preventDefault(); event.stopPropagation(); setDrag(false)
        if (busy) return
        const files = event.dataTransfer && event.dataTransfer.files
        if (files && files.length > 0) handleFile(files[0])
        else setMessage({ kind: 'error', text: fmt(t, 'drop.onlyGguf') })
      }
      const compact = Boolean(props.compact)
      return h('div', { className: 'dsm-stack' },
        h('div', {
          className: 'dsm-dropzone' + (compact ? ' dsm-dropzone-compact' : '') + (drag ? ' dsm-drag' : ''),
          role: 'button', tabIndex: busy ? -1 : 0,
          'aria-label': fmt(t, 'drop.title'),
          onClick: () => { if (!busy && inputRef.current) inputRef.current.click() },
          onKeyDown: (event) => { if (!busy && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); if (inputRef.current) inputRef.current.click() } },
          onDragOver: onDragOver, onDragLeave: onDragLeave, onDrop: onDrop
        },
        h(Icon, { name: 'upload', size: compact ? 18 : 22 }),
        h('div', { className: 'dsm-drop-title' }, drag ? fmt(t, compact ? 'drop.onlyGguf' : 'drop.title') : fmt(t, 'drop.title')),
        h('div', { className: 'dsm-drop-hint' }, busy ? fmt(t, 'drop.uploading', { percent: Math.round(progress * 100) }) : (drag ? fmt(t, 'drop.dragging') : fmt(t, 'drop.hint'))),
        compact ? null : h('div', { className: 'dsm-drop-note' }, fmt(t, 'drop.note')),
        busy ? h('div', { className: 'dsm-progress', style: { maxWidth: compact ? '100%' : '320px' } }, h('div', { className: 'dsm-progress-fill', style: { width: Math.round(progress * 100) + '%' } })) : null,
        h('input', {
          ref: inputRef, type: 'file', className: 'dsm-hidden-input', accept: ACCEPT, tabIndex: -1,
          onChange: (event) => { const files = event.target.files; if (files && files[0]) handleFile(files[0]); event.target.value = '' }
        })),
        message ? h(Notice, { kind: message.kind },
          h('span', { className: 'dsm-stack', style: { gap: '2px' } },
            h('span', null, message.text),
            message.kind === 'success' && props.compact ? h('span', { className: 'dsm-pane-hint' }, fmt(t, 'menu.paneSuccessHint')) : null)) : null)
    }

    const PARAM_FIELDS = [
      { key: 'nGpuLayers', type: 'number', min: -1, max: 9999, labelKey: 'params.nGpuLayers' },
      { key: 'ctxSize', type: 'number', min: 128, max: 1048576, labelKey: 'params.ctxSize' },
      { key: 'flashAttn', type: 'select', options: ['auto', 'on', 'off'], labelKey: 'params.flashAttn' },
      { key: 'cacheTypeK', type: 'select', options: ['f16', 'bf16', 'q8_0', 'q4_0', 'q4_1', 'iq4_nl', 'q5_0', 'q5_1'], labelKey: 'params.cacheTypeK' },
      { key: 'cacheTypeV', type: 'select', options: ['f16', 'bf16', 'q8_0', 'q4_0', 'q4_1', 'iq4_nl', 'q5_0', 'q5_1'], labelKey: 'params.cacheTypeV' },
      { key: 'batchSize', type: 'number', min: 1, max: 65536, labelKey: 'params.batchSize' },
      { key: 'ubatchSize', type: 'number', min: 1, max: 65536, labelKey: 'params.ubatchSize' },
      { key: 'parallel', type: 'number', min: 1, max: 64, labelKey: 'params.parallel' },
      { key: 'threads', type: 'number', min: 1, max: 512, labelKey: 'params.threads' }
    ]

    function ParamEditor(props) {
      const model = props.model
      const t = props.t
      const [draft, setDraft] = useState(() => {
        const next = {}
        for (const field of PARAM_FIELDS) {
          const value = model.overrides ? model.overrides[field.key] : null
          next[field.key] = value === null || value === undefined ? '' : String(value)
        }
        return next
      })
      const [busy, setBusy] = useState(false)
      const [message, setMessage] = useState(null)
      const [saved, setSaved] = useState(false)

      const submit = async (fields) => {
        const overrides = {}
        for (const field of PARAM_FIELDS) {
          const raw = fields[field.key]
          if (raw === '' || raw === null || raw === undefined) { overrides[field.key] = null; continue }
          if (field.type === 'number') {
            const value = Number(String(raw).trim())
            if (!Number.isFinite(value) || !Number.isInteger(value) || value < field.min || value > field.max) {
              setMessage({ kind: 'error', text: fmt(t, 'params.numericError', { label: fmt(t, field.labelKey) }) })
              setSaved(false)
              return
            }
            overrides[field.key] = value
          } else {
            overrides[field.key] = String(raw)
          }
        }
        setBusy(true); setMessage(null); setSaved(false)
        try {
          const result = await postJson('/models/' + encodeURIComponent(model.id), 'PATCH', { overrides: overrides })
          setSaved(true)
          setMessage({ kind: 'success', text: fmt(t, 'params.saved') })
          if (props.onSaved && result.model) props.onSaved(result.model)
        } catch (error) {
          setMessage({ kind: 'error', text: fmt(t, 'params.invalid', { message: error && error.message ? error.message : String(error) }) })
        } finally { setBusy(false) }
      }

      const resetAll = () => {
        const cleared = {}
        for (const field of PARAM_FIELDS) cleared[field.key] = ''
        setDraft(cleared)
        submit(cleared)
      }

      return h('div', { className: 'dsm-params' },
        h('div', { className: 'dsm-label' }, fmt(t, 'params.title')),
        h('div', { className: 'dsm-params-grid' },
          PARAM_FIELDS.map((field) => {
            const autoValue = model.auto ? model.auto[field.key] : ''
            const current = draft[field.key]
            if (field.type === 'select') {
              return h('label', { key: field.key, className: 'dsm-field' },
                h('span', { className: 'dsm-field-label' }, fmt(t, field.labelKey)),
                h('select', { className: 'dsm-select', value: current, onChange: (event) => setDraft(Object.assign({}, draft, { [field.key]: event.target.value })) },
                  h('option', { value: '' }, fmt(t, 'params.autoOption', { value: String(autoValue) })),
                  field.options.map((option) => h('option', { key: option, value: option }, option))),
                h('span', { className: 'dsm-field-auto' }, current === '' ? fmt(t, 'params.auto') : fmt(t, 'params.custom')))
            }
            return h('label', { key: field.key, className: 'dsm-field' },
              h('span', { className: 'dsm-field-label' }, fmt(t, field.labelKey)),
              h('input', {
                className: 'dsm-input', type: 'number', inputMode: 'numeric', min: field.min, max: field.max, step: 1,
                value: current, placeholder: fmt(t, 'params.autoOption', { value: String(autoValue) }),
                onChange: (event) => setDraft(Object.assign({}, draft, { [field.key]: event.target.value }))
              }),
              h('span', { className: 'dsm-field-auto' }, '自动：' + String(autoValue)))
          })),
        h('div', { className: 'dsm-row dsm-row-wrap' },
          h(Button, { variant: 'primary', onClick: () => submit(draft), disabled: busy }, busy ? fmt(t, 'common.saving') : fmt(t, 'common.save')),
          h(Button, { variant: 'ghost', onClick: resetAll, disabled: busy }, fmt(t, 'params.reset')),
          h('span', { className: 'dsm-note-list' }, fmt(t, 'params.restartNote'))),
        message ? h(Notice, { kind: message.kind }, message.text) : null)
    }

    function ConsoleDialog(props) {
      const t = props.t
      const modelId = props.modelId
      const autoStart = Boolean(props.autoStart)
      const [phase, setPhase] = useState(autoStart ? 'requesting' : 'loading')
      const [logs, setLogs] = useState([])
      const [command, setCommand] = useState('')
      const [failure, setFailure] = useState(null)
      const [runtime, setRuntime] = useState(null)
      const logRef = useRef(null)
      const startedRef = useRef(false)
      const logRef2 = useRef({ since: 0 })

      useEffect(() => {
        let alive = true
        let timer = null
        const poll = async () => {
          if (!alive) return
          try {
            const r = await api('/models/' + encodeURIComponent(modelId) + '/logs?since=' + logRef2.current.since)
            if (!alive) return
            if (r.command) setCommand(r.command)
            if (Array.isArray(r.logs) && r.logs.length > 0) {
              logRef2.current.since = typeof r.next === 'number' ? r.next : logRef2.current.since + r.logs.length
              setLogs((prev) => prev.concat(r.logs))
            }
            setRuntime(r)
            if (r.status === 'running') { setPhase('running'); setFailure(null); if (props.onChanged) props.onChanged(); return }
            if (r.status === 'error') { setPhase('error'); setFailure(r.error || fmt(t, 'console.error')); if (props.onChanged) props.onChanged(); return }
            if (r.status === 'stopped') { setPhase(autoStart && startedRef.current ? 'error' : 'stopped'); if (autoStart && startedRef.current) setFailure(fmt(t, 'console.stopped')); if (props.onChanged) props.onChanged(); return }
          } catch (error) {
            if (!alive) return
          }
          timer = setTimeout(poll, 450)
        }
        const begin = async () => {
          if (autoStart) {
            try {
              await api('/models/' + encodeURIComponent(modelId) + '/start', { method: 'POST' })
              if (!alive) return
              startedRef.current = true
              setPhase('starting')
              poll()
            } catch (error) {
              if (!alive) return
              setPhase('error'); setFailure(error && error.message ? error.message : String(error))
              if (error && error.data && error.data.command) setCommand(error.data.command)
              if (props.onChanged) props.onChanged()
            }
          } else {
            poll()
          }
        }
        begin()
        return () => { alive = false; if (timer) clearTimeout(timer) }
      }, [modelId, autoStart])

      useEffect(() => {
        const node = logRef.current
        if (node) { try { node.scrollTop = node.scrollHeight } catch (e) {} }
      }, [logs])

      const statusText = phase === 'running' ? fmt(t, 'console.running')
        : phase === 'error' ? fmt(t, 'console.error')
        : phase === 'stopped' ? fmt(t, 'console.stopped')
        : phase === 'requesting' ? fmt(t, 'console.starting') : fmt(t, 'console.starting')

      return h('div', { className: 'dsm-modal', role: 'presentation' },
        h('div', { className: 'dsm-modal-backdrop', 'aria-hidden': 'true' }),
        h('div', { className: 'dsm-modal-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': fmt(t, 'console.title') },
          h('div', { className: 'dsm-modal-head' },
            h('h3', { className: 'dsm-modal-title' }, fmt(t, 'console.title') + (props.modelName ? ' · ' + props.modelName : '')),
            h('span', { className: 'dsm-chip ' + (phase === 'running' ? 'dsm-chip-ok' : phase === 'error' ? 'dsm-chip-err' : 'dsm-chip-warn') },
              phase === 'running' ? h(Icon, { name: 'check' }) : phase === 'error' ? h(Icon, { name: 'warning' }) : h('span', { className: 'dsm-dot dsm-dot-starting' }),
              statusText)),
          phase === 'running' ? h(Notice, { kind: 'success' }, h(Icon, { name: 'check' }), h('span', null, fmt(t, 'console.running'))) : null,
          phase === 'error' && failure ? h('div', { className: 'dsm-stack' },
            h('span', { className: 'dsm-label' }, fmt(t, 'console.reason')),
            h('pre', { className: 'dsm-terminal', style: { color: 'var(--dsw-alias-state-error-primary)', borderColor: 'var(--dsw-alias-state-error-primary)' } }, failure)) : null,
          h('div', { className: 'dsm-stack' },
            h('span', { className: 'dsm-label' }, fmt(t, 'console.command')),
            h('pre', { className: 'dsm-terminal dsm-terminal-cmd' }, command || '—')),
          h('div', { className: 'dsm-stack' },
            h('span', { className: 'dsm-label' }, fmt(t, 'console.logs')),
            h('pre', { ref: logRef, className: 'dsm-terminal dsm-terminal-log' }, logs.length > 0 ? logs.join(String.fromCharCode(10)) : (phase === 'starting' || phase === 'requesting' ? fmt(t, 'console.waiting') : '—'))),
          runtime && runtime.port ? h('div', { className: 'dsm-modal-note' }, 'PID ' + (runtime.pid || '—') + ' · ' + fmt(t, 'models.port', { port: runtime.port })) : null,
          h('div', { className: 'dsm-row' },
            h('span', { className: 'dsm-modal-note dsm-spacer' }, fmt(t, 'console.note')),
            h(Button, { variant: 'outline', onClick: props.onClose }, fmt(t, 'console.close')))))
    }

    function ModelsPage(props) {
      const data = props.data
      const t = props.t
      const models = data.models || []
      const system = data.system || {}
      const engine = data.engine || {}
      const [consoleModel, setConsoleModel] = useState(null)
      const [logsModel, setLogsModel] = useState(null)
      const [editingId, setEditingId] = useState(null)
      const [deleteTarget, setDeleteTarget] = useState(null)
      const [busyId, setBusyId] = useState(null)
      const [actionError, setActionError] = useState(null)
      const [deleteBusy, setDeleteBusy] = useState(false)

      const stopModel = async (model) => {
        setBusyId(model.id); setActionError(null)
        try { await api('/models/' + encodeURIComponent(model.id) + '/stop', { method: 'POST' }); props.onRefresh && props.onRefresh() }
        catch (error) { setActionError(error && error.message ? error.message : String(error)) }
        finally { setBusyId(null) }
      }

      const confirmDelete = async () => {
        if (!deleteTarget) return
        setDeleteBusy(true); setActionError(null)
        try {
          await api('/models/' + encodeURIComponent(deleteTarget.id), { method: 'DELETE' })
          if (editingId === deleteTarget.id) setEditingId(null)
          setDeleteTarget(null)
          props.onRefresh && props.onRefresh()
        } catch (error) { setActionError(error && error.message ? error.message : String(error)) }
        finally { setDeleteBusy(false) }
      }

      const totalSize = models.reduce((sum, model) => sum + (Number(model.size) || 0), 0)
      const memoryText = formatBytes(system.memory ? system.memory.totalBytes : 0)
      const gpuText = system.primaryGpu ? system.primaryGpu.name + (system.primaryGpu.vramBytes ? ' ' + formatBytes(system.primaryGpu.vramBytes) : '') : (system.detectedGpuWithoutBackend ? fmt(t, 'system.gpuFallback', { name: system.detectedGpuWithoutBackend }) : fmt(t, 'system.gpuNone'))

      return h('div', { className: 'dsm-stack', style: { gap: '14px' } },
        h('div', { className: 'dsm-stack', style: { gap: '2px' } },
          h('h3', { className: 'dsm-title' }, fmt(t, 'models.title')),
          h('p', { className: 'dsm-subtitle' }, fmt(t, 'models.subtitle'))),
        h('div', { className: 'dsm-row dsm-row-wrap' },
          h('span', { className: 'dsm-chip' }, h(Icon, { name: 'chip' }), fmt(t, 'system.cpu') + ': ' + (system.cpu ? system.cpu.model : '—') + ' · ' + fmt(t, 'system.threads', { count: system.cpu ? system.cpu.physicalCores : '—' })),
          h('span', { className: 'dsm-chip' }, fmt(t, 'system.memory') + ': ' + memoryText + ' · ' + fmt(t, 'system.usable', { size: formatBytes(system.totalUsableBytes || 0) })),
          h('span', { className: 'dsm-chip' }, fmt(t, 'system.gpu') + ': ' + gpuText),
          engine.available
            ? h('span', { className: 'dsm-chip dsm-chip-ok' }, fmt(t, 'engine.ready') + (engine.version ? ' · ' + fmt(t, 'engine.version', { version: engine.version }) : ''))
            : h('span', { className: 'dsm-chip dsm-chip-err' }, fmt(t, 'engine.missing'))),
        engine.available ? null : h(Notice, { kind: 'warn' }, h(Icon, { name: 'warning' }), h('span', null, fmt(t, 'engine.hint'))),
        actionError ? h(Notice, { kind: 'error' }, actionError) : null,
        h(Dropzone, { t: t, onImported: () => { props.onRefresh && props.onRefresh() } }),
        models.length > 0 ? h('div', { className: 'dsm-subtitle' }, fmt(t, 'models.count', { count: models.length, size: formatBytes(totalSize) })) : null,
        models.length === 0 ? h('div', { className: 'dsm-empty' },
          h('div', { className: 'dsm-empty-title' }, fmt(t, 'models.empty')),
          h('div', { className: 'dsm-empty-hint' }, fmt(t, 'models.emptyHint'))) :
          h('div', { className: 'dsm-stack', style: { gap: '10px' } },
            models.map((model) => {
              const rt = model.runtime || { status: 'stopped' }
              const status = rt.status || 'stopped'
              const running = status === 'running'
              const starting = status === 'starting'
              const effective = model.effective || {}
              const gguf = model.gguf || {}
              const modelBusy = busyId === model.id
              const statusKey = status === 'running' ? 'models.running' : status === 'starting' ? 'models.starting' : status === 'error' ? 'models.error' : 'models.stopped'
              const summary = '--n-gpu-layers ' + effective.nGpuLayers + ' · --ctx-size ' + effective.ctxSize + ' · --flash-attn ' + effective.flashAttn
                + ' · --cache-type-k/v ' + effective.cacheTypeK + '/' + effective.cacheTypeV + ' · --batch-size ' + effective.batchSize + '/' + effective.ubatchSize
                + ' · --parallel ' + effective.parallel + ' · --threads ' + effective.threads
              return h('div', { key: model.id, className: 'dsm-card dsm-model-card' },
                h('div', { className: 'dsm-model-head' },
                  h(ModelAvatar, { name: model.name, size: 38 }),
                  h('div', { className: 'dsm-model-main' },
                    h('div', { className: 'dsm-model-name', title: model.name }, model.name),
                    h('div', { className: 'dsm-model-file', title: model.fileName }, model.fileName),
                    h('div', { className: 'dsm-model-meta' },
                      h('span', { className: 'dsm-chip ' + (running ? 'dsm-chip-ok' : status === 'error' ? 'dsm-chip-err' : starting ? 'dsm-chip-warn' : '') },
                        h('span', { className: 'dsm-dot ' + (running ? 'dsm-dot-running' : status === 'error' ? 'dsm-dot-error' : starting ? 'dsm-dot-starting' : '') }), fmt(t, statusKey)),
                      running && rt.port ? h('span', { className: 'dsm-chip' }, fmt(t, 'models.port', { port: rt.port })) : null,
                      gguf.architecture ? h('span', { className: 'dsm-chip' }, fmt(t, 'models.arch', { arch: gguf.architecture })) : null,
                      gguf.quant ? h('span', { className: 'dsm-chip' }, fmt(t, 'models.quant', { quant: gguf.quant })) : null,
                      gguf.layers ? h('span', { className: 'dsm-chip' }, fmt(t, 'models.layers', { count: gguf.layers })) : null,
                      gguf.contextLength ? h('span', { className: 'dsm-chip' }, fmt(t, 'models.ctx', { count: gguf.contextLength })) : null,
                      h('span', { className: 'dsm-chip' }, formatBytes(model.size)))),
                  h('div', { className: 'dsm-model-actions' },
                    (running || starting)
                      ? h(Button, { variant: 'danger', small: true, disabled: modelBusy || starting, onClick: () => stopModel(model) }, h(Icon, { name: 'stop' }), fmt(t, 'models.stop'))
                      : h(Button, { variant: 'primary', small: true, disabled: modelBusy || starting, onClick: () => { setActionError(null); setConsoleModel({ id: model.id, name: model.name }) } }, h(Icon, { name: 'play' }), fmt(t, 'models.start')),
                    (running || starting || status === 'error') ? h(Button, { variant: 'ghost', small: true, onClick: () => setLogsModel({ id: model.id, name: model.name }) }, h(Icon, { name: 'terminal' }), fmt(t, 'models.logs')) : null,
                    h(Button, { variant: 'ghost', small: true, onClick: () => setEditingId(editingId === model.id ? null : model.id) }, h(Icon, { name: 'gear' }), fmt(t, 'models.params')),
                    h(Button, { variant: 'danger', small: true, onClick: () => setDeleteTarget(model) }, h(Icon, { name: 'trash' }), fmt(t, 'models.delete')))),
                status === 'error' && rt.error ? h(Notice, { kind: 'error' }, h('span', null, fmt(t, 'models.statusError', { message: rt.error }))) : null,
                model.fit && model.fit.fits === false ? h(Notice, { kind: 'warn' }, h(Icon, { name: 'warning' }), h('span', null, fmt(t, 'downloads.fitBad') + ' · ' + fmt(t, 'downloads.required', { size: formatBytes(model.fit.requiredBytes) }) + ' / ' + fmt(t, 'downloads.usable', { size: formatBytes(model.fit.usableBytes) }))) : null,
                h('div', { className: 'dsm-summary dsm-mono' }, summary),
                editingId === model.id ? h(ParamEditor, { key: model.id, model: model, t: t, onSaved: () => { props.onRefresh && props.onRefresh() } }) : null)
            })),
        consoleModel ? h(ConsoleDialog, { modelId: consoleModel.id, modelName: consoleModel.name, t: t, autoStart: true, onClose: () => { setConsoleModel(null); props.onRefresh && props.onRefresh() }, onChanged: () => { props.onRefresh && props.onRefresh() } }) : null,
        logsModel ? h(ConsoleDialog, { modelId: logsModel.id, modelName: logsModel.name, t: t, autoStart: false, onClose: () => setLogsModel(null) }) : null,
        deleteTarget ? h(ConfirmDialog, {
          title: fmt(t, 'models.deleteTitle'), message: fmt(t, 'models.deleteMessage', { name: deleteTarget.name }),
          cancelLabel: fmt(t, 'common.cancel'), confirmLabel: fmt(t, 'common.delete'), okLabel: fmt(t, 'common.delete'),
          danger: true, busy: deleteBusy, onCancel: () => { if (!deleteBusy) setDeleteTarget(null) }, onConfirm: confirmDelete
        }) : null)
    }

    function DownloadJobs(props) {
      const t = props.t
      const jobs = Array.isArray(props.jobs) ? props.jobs.slice(-8).reverse() : []
      const [busyId, setBusyId] = useState(null)
      if (jobs.length === 0) return null
      const cancel = async (job) => {
        setBusyId(job.id)
        try { await api('/downloads/' + encodeURIComponent(job.id), { method: 'DELETE' }); props.onRefresh && props.onRefresh() }
        catch (error) { /* status text remains; next poll refreshes */ }
        finally { setBusyId(null) }
      }
      return h('div', { className: 'dsm-stack', style: { gap: '8px' } },
        h('div', { className: 'dsm-label' }, fmt(t, 'downloads.jobsTitle')),
        h('div', { className: 'dsm-jobs' },
          jobs.map((job) => {
            const total = Number(job.totalBytes) || 0
            const done = Math.min(total || Number(job.totalBytes) || 0, Number(job.downloadedBytes) || 0)
            const percent = total > 0 ? Math.min(100, Math.floor(done / total * 100)) : 0
            const statusKey = job.status === 'completed' ? 'downloads.jobCompleted' : job.status === 'failed' ? 'downloads.jobFailed' : job.status === 'cancelled' ? 'downloads.jobCancelled' : job.status === 'queued' ? 'downloads.jobQueued' : 'downloads.jobDownloading'
            const kind = job.status === 'completed' ? 'success' : (job.status === 'failed' || job.status === 'cancelled') ? 'error' : 'info'
            return h('div', { key: job.id, className: 'dsm-job' },
              h('div', { className: 'dsm-job-head' },
                h('span', { className: 'dsm-job-name', title: job.name }, job.name || job.repoId),
                job.quant ? h('span', { className: 'dsm-chip' }, job.quant) : null,
                h('span', { className: 'dsm-chip ' + (job.status === 'completed' ? 'dsm-chip-ok' : job.status === 'failed' || job.status === 'cancelled' ? 'dsm-chip-err' : 'dsm-chip-warn') }, fmt(t, statusKey)),
                h('span', { className: 'dsm-spacer' }),
                job.status === 'downloading' ? h(Button, { variant: 'ghost', small: true, disabled: busyId === job.id, onClick: () => cancel(job) }, fmt(t, 'downloads.cancel')) : null,
                job.status === 'completed' && job.modelId && props.onGoModels ? h(Button, { variant: 'outline', small: true, onClick: props.onGoModels }, fmt(t, 'downloads.goModels')) : null),
              job.status === 'downloading' ? h('div', { className: 'dsm-progress' }, h('div', { className: 'dsm-progress-fill', style: { width: percent + '%' } })) : null,
              h('div', { className: 'dsm-job-meta' },
                job.status === 'downloading'
                  ? percent + '% · ' + formatBytes(done) + ' / ' + formatBytes(total) + (job.speedBytesPerSec ? ' · ' + formatSpeed(job.speedBytesPerSec) : '')
                  : job.status === 'completed'
                    ? fmt(t, 'downloads.jobCompleted') + (total > 0 ? ' · ' + formatBytes(total) : '')
                    : (job.error || fmt(t, statusKey))),
              job.status === 'failed' || job.status === 'cancelled' ? h(Notice, { kind: kind }, job.error || fmt(t, statusKey)) : null)
          })))
    }

    function DownloadsPage(props) {
      const t = props.t
      const [provider, setProvider] = useState('modelscope')
      const [input, setInput] = useState('')
      const [params, setParams] = useState({ provider: 'modelscope', category: 'all', q: '' })
      const [page, setPage] = useState(1)
      const [results, setResults] = useState([])
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState(null)
      const [selected, setSelected] = useState(null)
      const [detail, setDetail] = useState(null)
      const [detailLoading, setDetailLoading] = useState(false)
      const [detailError, setDetailError] = useState(null)
      const [selectedKey, setSelectedKey] = useState(null)
      const [notice, setNotice] = useState(null)
      const [submitting, setSubmitting] = useState(false)
      const detailReq = useRef(0)

      const categories = ['all', 'code', 'writing', 'chat', 'reasoning', 'multimodal', 'translate', 'tools']

      useEffect(() => {
        let alive = true
        setLoading(true); setError(null)
        const qs = 'provider=' + encodeURIComponent(params.provider) + '&category=' + encodeURIComponent(params.category) + '&q=' + encodeURIComponent(params.q || '')
        api('/download/search?' + qs)
          .then((res) => { if (!alive) return; setResults(Array.isArray(res.items) ? res.items : []); setLoading(false) })
          .catch((e) => { if (!alive) return; setError(e && e.message ? e.message : String(e)); setResults([]); setLoading(false) })
        return () => { alive = false }
      }, [params])

      const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE))
      const currentPage = Math.min(page, totalPages)
      const pageItems = useMemo(() => results.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE), [results, currentPage])

      const changeProvider = (next) => {
        setProvider(next); setSelected(null); setDetail(null); setPage(1)
        setParams({ provider: next, category: params.category, q: '' })
        setInput('')
      }

      const submitSearch = (event) => {
        if (event) event.preventDefault()
        setSelected(null); setDetail(null); setPage(1)
        setParams({ provider: provider, category: params.category, q: input.trim() })
      }

      const chooseCategory = (cat) => {
        setSelected(null); setDetail(null); setPage(1)
        setParams({ provider: provider, category: cat, q: input.trim() })
      }

      const openDetail = (item) => {
        setSelected(item); setDetail(null); setDetailError(null); setDetailLoading(true); setNotice(null)
        setSelectedKey(null)
        const reqId = ++detailReq.current
        api('/download/detail?provider=' + encodeURIComponent(provider) + '&repoId=' + encodeURIComponent(item.id))
          .then((res) => {
            if (reqId !== detailReq.current) return
            const d = res.detail
            setDetail(d); setSelectedKey(d.recommendedKey || (d.groups && d.groups[0] ? d.groups[0].key : null)); setDetailLoading(false)
          })
          .catch((e) => { if (reqId !== detailReq.current) return; setDetailError(e && e.message ? e.message : String(e)); setDetailLoading(false) })
      }

      const startDownload = async () => {
        if (!detail) return
        const groups = detail.groups || []
        const group = groups.find((g) => g.key === selectedKey) || groups[0]
        setNotice(null)
        if (!detail.runnable || !group) { setNotice({ kind: 'error', text: fmt(t, 'downloads.noGguf') }); return }
        if (group.fits === false) { setNotice({ kind: 'error', text: fmt(t, 'downloads.deviceCannotRun') }); return }
        setSubmitting(true)
        try {
          await postJson('/downloads', 'POST', { provider: detail.provider || provider, repoId: detail.id, name: detail.name, quant: group.quant, files: group.files })
          if (props.onRefresh) props.onRefresh()
        } catch (e) {
          const deviceError = e && e.data && e.data.code === 'DEVICE_TOO_WEAK'
          setNotice({ kind: 'error', text: deviceError ? fmt(t, 'downloads.deviceCannotRun') : fmt(t, 'downloads.downloadError', { message: e && e.message ? e.message : String(e) }) })
        } finally { setSubmitting(false) }
      }

      const providerSelect = h('label', { className: 'dsm-row', style: { gap: '6px' } },
        h('span', { className: 'dsm-label' }, fmt(t, 'downloads.provider')),
        h('select', { className: 'dsm-select', style: { width: '150px' }, value: provider, onChange: (event) => changeProvider(event.target.value) },
          h('option', { value: 'modelscope' }, 'ModelScope'),
          h('option', { value: 'huggingface' }, 'Hugging Face')))

      const detailView = () => {
        if (detailLoading) return h(Loading, { t: t })
        if (detailError) return h('div', { className: 'dsm-stack' },
          h(Notice, { kind: 'error' }, fmt(t, 'downloads.detailError', { message: detailError })),
          h('div', { className: 'dsm-row' }, h(Button, { onClick: () => setSelected(null) }, fmt(t, 'downloads.back')), h(Button, { onClick: () => selected && openDetail(selected) }, fmt(t, 'common.retry'))))
        if (!detail) return null
        const groups = detail.groups || []
        const group = groups.find((g) => g.key === selectedKey) || groups[0]
        const tags = Array.isArray(detail.tags) ? detail.tags.filter((tag) => !String(tag).startsWith('base_model:') && String(tag) !== 'gguf').slice(0, 8) : []
        return h('div', { className: 'dsm-detail' },
          h('div', { className: 'dsm-row' },
            h(Button, { variant: 'ghost', small: true, onClick: () => { detailReq.current++; setSelected(null); setDetail(null) } }, h(Icon, { name: 'back' }), fmt(t, 'downloads.back')),
            h('span', { className: 'dsm-spacer' }),
            h('span', { className: 'dsm-chip' }, provider === 'modelscope' ? 'ModelScope' : 'Hugging Face')),
          h('div', { className: 'dsm-detail-head' },
            h(ModelAvatar, { name: detail.name, url: detail.avatarUrl, size: 54 }),
            h('div', { className: 'dsm-stack', style: { gap: '2px', flex: '1 1 auto', minWidth: 0 } },
              h('div', { className: 'dsm-detail-name' }, detail.name),
              h('div', { className: 'dsm-detail-author' }, detail.author || ''),
              h('div', { className: 'dsm-row dsm-row-wrap', style: { marginTop: '4px' } },
                h('span', { className: 'dsm-chip' }, fmt(t, 'downloads.downloadsCount', { count: formatCount(detail.downloads) })),
                h('span', { className: 'dsm-chip' }, fmt(t, 'downloads.likesCount', { count: formatCount(detail.likes) })),
                detail.license ? h('span', { className: 'dsm-chip' }, detail.license) : null,
                detail.pipelineTag ? h('span', { className: 'dsm-chip' }, detail.pipelineTag) : null,
                detail.updatedAt ? h('span', { className: 'dsm-chip' }, fmt(t, 'downloads.updated') + ' ' + formatDate(detail.updatedAt)) : null))),
          h('div', { className: 'dsm-stack', style: { gap: '4px' } },
            h('span', { className: 'dsm-label' }, fmt(t, 'downloads.intro')),
            detail.readme || detail.description
              ? h('div', { className: 'dsm-readme' }, detail.readme || detail.description)
              : h('div', { className: 'dsm-readme-empty' }, fmt(t, 'downloads.readmeEmpty'))),
          tags.length > 0 ? h('div', { className: 'dsm-row dsm-row-wrap' }, h('span', { className: 'dsm-label' }, fmt(t, 'downloads.tags')), tags.map((tag) => h('span', { key: tag, className: 'dsm-chip' }, String(tag).replace(/^(language|license):/, '')))) : null,
          detail.runnable
            ? h('div', { className: 'dsm-stack', style: { gap: '8px' } },
                h('span', { className: 'dsm-label' }, fmt(t, 'downloads.quant')),
                h('select', { className: 'dsm-select', value: group ? group.key : '', onChange: (event) => { setSelectedKey(event.target.value); setNotice(null) } },
                  groups.map((g) => h('option', { key: g.key, value: g.key },
                    g.quant + ' · ' + formatBytes(g.size) + (detail.recommendedKey === g.key ? ' · ' + fmt(t, 'downloads.recommended') : '') + (g.fits === false ? ' · ' + fmt(t, 'downloads.tooBig') : '')))),
                group ? h('div', { className: 'dsm-file-row' },
                  h('span', { className: 'dsm-chip' }, group.quant),
                  h('span', { className: 'dsm-chip' }, formatBytes(group.size)),
                  h('span', { className: 'dsm-chip ' + (group.fits ? 'dsm-chip-ok' : 'dsm-chip-err') }, group.fits ? fmt(t, 'downloads.fitOk') : fmt(t, 'downloads.fitBad'))) : null,
                group && group.files && group.files.length > 1 ? h('div', { className: 'dsm-modal-note' }, fmt(t, 'downloads.files') + ': ' + group.files.map((f) => f.path).join(', ')) : null,
                group ? h('div', { className: 'dsm-subtitle' }, fmt(t, 'downloads.required', { size: formatBytes(group.requiredBytes) }) + ' · ' + fmt(t, 'downloads.usable', { size: formatBytes(group.usableBytes) })) : null,
                group && group.fits === false ? h(Notice, { kind: 'error' }, fmt(t, 'downloads.fitBad')) : null)
            : h(Notice, { kind: 'warn' }, h(Icon, { name: 'warning' }), h('span', null, fmt(t, 'downloads.noGguf'))),
          notice ? h(Notice, { kind: notice.kind }, notice.text) : null,
          h('div', { className: 'dsm-row' },
            h('span', { className: 'dsm-spacer' }),
            detail.runnable ? h(Button, { variant: 'primary', disabled: submitting, onClick: startDownload }, h(Icon, { name: 'download' }), submitting ? fmt(t, 'downloads.submitting') : fmt(t, 'downloads.download')) : null))
      }

      return h('div', { className: 'dsm-stack', style: { gap: '14px' } },
        h('div', { className: 'dsm-stack', style: { gap: '2px' } },
          h('h3', { className: 'dsm-title' }, fmt(t, 'downloads.title')),
          h('p', { className: 'dsm-subtitle' }, fmt(t, 'downloads.subtitle'))),
        selected ? detailView() : h('div', { className: 'dsm-stack', style: { gap: '10px' } },
          h('div', { className: 'dsm-row dsm-row-wrap', style: { alignItems: 'flex-end' } },
            h('form', { className: 'dsm-row', style: { flex: '1 1 260px', minWidth: '200px' }, onSubmit: submitSearch },
              h('input', { className: 'dsm-input', type: 'search', value: input, placeholder: fmt(t, 'downloads.searchPlaceholder'), onChange: (event) => setInput(event.target.value), 'aria-label': fmt(t, 'downloads.searchPlaceholder') }),
              h(Button, { variant: 'primary', onClick: submitSearch }, h(Icon, { name: 'search' }), fmt(t, 'downloads.search'))),
            providerSelect),
          h('div', { className: 'dsm-row dsm-row-wrap' },
            categories.map((cat) => h('button', {
              key: cat, type: 'button',
              className: 'dsm-btn dsm-btn-sm ' + (params.category === cat ? 'dsm-btn-primary' : 'dsm-btn-outline'),
              'aria-pressed': params.category === cat ? 'true' : 'false',
              onClick: () => chooseCategory(cat)
            }, fmt(t, 'cats.' + cat)))),
          loading ? h(Loading, { t: t }) : error ? h('div', { className: 'dsm-stack' },
            h(Notice, { kind: 'error' }, fmt(t, 'downloads.error', { message: error })),
            h('div', null, h(Button, { onClick: () => setParams({ provider: provider, category: params.category, q: params.q }) }, fmt(t, 'common.retry')))) :
            results.length === 0 ? h('div', { className: 'dsm-empty' },
              h('div', { className: 'dsm-empty-title' }, fmt(t, 'downloads.empty')),
              h('div', { className: 'dsm-empty-hint' }, fmt(t, 'downloads.emptyHint'))) :
              h('div', { className: 'dsm-grid-cards' },
                pageItems.map((item) => h('button', { key: item.id, type: 'button', className: 'dsm-card dsm-card-hover dsm-dl-card', onClick: () => openDetail(item), title: item.id },
                  h('div', { className: 'dsm-row', style: { width: '100%', alignItems: 'flex-start' } },
                    h(ModelAvatar, { name: item.name, url: item.avatarUrl, size: 32 }),
                    h('div', { className: 'dsm-stack', style: { gap: '1px', minWidth: 0, flex: '1 1 auto' } },
                      h('div', { className: 'dsm-dl-name' }, item.name),
                      h('div', { className: 'dsm-dl-desc' }, item.description || 'GGUF 模型'))),
                  h('div', { className: 'dsm-dl-foot' },
                    h('span', null, fmt(t, 'downloads.downloadsCount', { count: formatCount(item.downloads) })),
                    h('span', null, fmt(t, 'downloads.likesCount', { count: formatCount(item.likes) })))))),
          results.length > 0 && totalPages > 1 ? h('div', { className: 'dsm-pagination' },
            h(Button, { variant: 'ghost', small: true, disabled: currentPage <= 1, onClick: () => setPage(Math.max(1, currentPage - 1)) }, h(Icon, { name: 'left' }), fmt(t, 'downloads.prev')),
            h('span', null, fmt(t, 'downloads.pageInfo', { page: currentPage, pages: totalPages })),
            h(Button, { variant: 'ghost', small: true, disabled: currentPage >= totalPages, onClick: () => setPage(Math.min(totalPages, currentPage + 1)) }, fmt(t, 'downloads.next'), h(Icon, { name: 'right' }))) : null),
        h(DownloadJobs, { jobs: props.data && props.data.downloads ? props.data.downloads : [], t: t, onRefresh: props.onRefresh, onGoModels: props.onGoModels }))
    }

    function SupportDialog(props) {
      const t = props.t
      const support = props.support || {}
      const [qr, setQr] = useState(null)
      const [imgFailed, setImgFailed] = useState(false)
      const [notice, setNotice] = useState(null)
      const openQr = (kind) => {
        const url = kind === 'wechat' ? support.wechatUrl : support.alipayUrl
        if (!url) { setNotice(fmt(t, 'support.qrMissing')); return }
        setImgFailed(false); setQr({ kind: kind, url: url })
      }
      const openGithub = () => {
        if (!support.githubUrl) { setNotice(fmt(t, 'support.githubMissing')); return }
        try { window.open(support.githubUrl, '_blank', 'noopener,noreferrer') } catch (e) { setNotice(fmt(t, 'support.githubMissing')) }
      }
      const card = (badgeText, badgeBg, title, hint, onClick) => h('button', { type: 'button', className: 'dsm-support-card', onClick: onClick },
        h('span', { className: 'dsm-support-badge', style: { background: badgeBg } }, badgeText),
        h('span', { className: 'dsm-support-name' }, title),
        h('span', { className: 'dsm-support-hint' }, hint))
      const title = qr ? (qr.kind === 'wechat' ? fmt(t, 'support.qrWechat') : fmt(t, 'support.qrAlipay')) : fmt(t, 'support.title')
      return h(Modal, { title: title, onClose: props.onClose, closeLabel: fmt(t, 'common.close'), dismissOnBackdrop: true, small: true },
        qr
          ? h('div', { className: 'dsm-stack' },
              imgFailed
                ? h(Notice, { kind: 'error' }, fmt(t, 'support.qrLoadFailed'))
                : h('img', { className: 'dsm-qr-img', src: qr.url, alt: title, onError: () => setImgFailed(true) }),
              h('div', { className: 'dsm-row', style: { justifyContent: 'flex-end' } },
                h(Button, { variant: 'ghost', onClick: () => { setQr(null); setImgFailed(false) } }, fmt(t, 'common.back'))))
          : h('div', { className: 'dsm-stack' },
              h('p', { className: 'dsm-subtitle', style: { margin: 0 } }, fmt(t, 'support.subtitle')),
              notice ? h(Notice, { kind: 'warn' }, notice) : null,
              h('div', { className: 'dsm-support-grid' },
                card('微', '#07c160', fmt(t, 'support.wechat'), fmt(t, 'support.wechatHint'), () => openQr('wechat')),
                card('支', '#1677ff', fmt(t, 'support.alipay'), fmt(t, 'support.alipayHint'), () => openQr('alipay')),
                card('GH', '#24292f', fmt(t, 'support.github'), fmt(t, 'support.githubHint'), openGithub)),
              h('div', { className: 'dsm-subtitle', style: { textAlign: 'center', margin: 0 } }, fmt(t, 'support.thanks'))))
    }

    function SimpleModelIcon(props) {
      const size = props.size || 16
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('rect', { x: 6, y: 6, width: 12, height: 12, rx: 2.5 }),
        h('rect', { x: 10, y: 10, width: 4, height: 4, rx: 1, fill: 'currentColor', stroke: 'none' }),
        h('path', { d: 'M9 2.5V5M15 2.5V5M9 19v2.5M15 19v2.5M2.5 9H5M2.5 15H5M19 9h2.5M19 15h2.5' }))
    }

    function SimpleModelSettings(props) {
      const t = props.t
      const [tab, setTab] = useState('models')
      const [data, setData] = useState(null)
      const [error, setError] = useState(null)
      const [loading, setLoading] = useState(true)
      const [supportOpen, setSupportOpen] = useState(false)
      const hasData = useRef(false)

      const refresh = useCallback(async () => {
        try {
          const d = await api('/overview')
          hasData.current = true
          setData(d); setError(null); setLoading(false)
        } catch (e) {
          setLoading(false)
          if (!hasData.current) setError(e && e.message ? e.message : String(e))
        }
      }, [])

      useEffect(() => {
        let alive = true
        let timer = null
        const tick = async () => {
          if (!alive) return
          try {
            const d = await api('/overview')
            if (!alive) return
            hasData.current = true
            setData(d); setError(null); setLoading(false)
          } catch (e) {
            if (!alive) return
            setLoading(false)
            if (!hasData.current) setError(e && e.message ? e.message : String(e))
          }
          timer = setTimeout(tick, 2000)
        }
        tick()
        return () => { alive = false; if (timer) clearTimeout(timer) }
      }, [])

      return h('div', { className: 'dsm-root' },
        h('style', null, CSS),
        h('div', { className: 'dsm-row' },
          h('div', { className: 'dsm-stack', style: { gap: '2px', minWidth: 0, flex: '1 1 auto' } },
            h('h2', { className: 'dsm-title' }, 'dsh-simple-model'),
            h('p', { className: 'dsm-subtitle' }, fmt(t, 'models.subtitle'))),
          h(Button, { variant: 'ghost', small: true, onClick: refresh, 'aria-label': fmt(t, 'common.refresh') }, h(Icon, { name: 'refresh' }), fmt(t, 'common.refresh'))),
        h('div', { className: 'dsm-tabs', role: 'tablist' },
          h('button', { type: 'button', role: 'tab', className: 'dsm-tab', 'aria-selected': tab === 'models' ? 'true' : 'false', onClick: () => setTab('models') }, fmt(t, 'tab.models')),
          h('button', { type: 'button', role: 'tab', className: 'dsm-tab', 'aria-selected': tab === 'downloads' ? 'true' : 'false', onClick: () => { setTab('downloads'); refresh() } }, fmt(t, 'tab.downloads'))),
        loading && !data ? h(Loading, { t: t }) : null,
        error && !data ? h('div', { className: 'dsm-stack' },
          h(Notice, { kind: 'error' }, fmt(t, 'common.error') + ': ' + error),
          h('div', null, h(Button, { variant: 'primary', onClick: refresh }, fmt(t, 'common.retry')))) : null,
        data && tab === 'models' ? h(ModelsPage, { data: data, t: t, onRefresh: refresh }) : null,
        data && tab === 'downloads' ? h(DownloadsPage, { data: data, t: t, onRefresh: refresh, onGoModels: () => setTab('models') }) : null,
        data ? h('div', { className: 'dsm-footer' },
          h(Button, { variant: 'ghost', small: true, onClick: () => setSupportOpen(true) }, fmt(t, 'support.title'))) : null,
        supportOpen && data ? h(SupportDialog, { t: t, support: data.support || {}, onClose: () => setSupportOpen(false) }) : null)
    }

    function ImportModelOption(props) {
      const t = props.t
      const locked = Boolean(props.locked)
      return h('button', {
        type: 'button', role: 'menuitem', className: 'dsm-menu-item', disabled: locked,
        'data-model-menu-pane': 'import-model',
        onClick: () => {
          if (locked) return
          if (typeof props.openPane === 'function') props.openPane({ key: 'import-model', title: fmt(t, 'menu.paneTitle') })
        }
      }, h(Icon, { name: 'upload', size: 14 }), fmt(t, 'menu.import'))
    }

    function ImportModelPane(props) {
      const t = props.t
      const locked = Boolean(props.locked)
      return h('div', { className: 'dsm-pane' },
        h('style', null, CSS),
        h('div', { className: 'dsm-pane-title' }, fmt(t, 'menu.paneTitle')),
        h('div', { className: 'dsm-pane-hint' }, fmt(t, 'menu.paneHint')),
        h('div', { 'aria-disabled': locked ? 'true' : undefined },
          h(Dropzone, { t: t, compact: true })),
        h('div', { className: 'dsm-pane-hint' }, fmt(t, 'menu.paneNote')),
        h(Button, { variant: 'outline', small: true, className: 'dsm-pane-close', disabled: locked, onClick: () => { if (typeof props.dismiss === 'function') props.dismiss() } }, fmt(t, 'menu.close')))
    }

    const inject = ['slots', 'locale']

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh: DICT_ZH, en: DICT_EN }), 'dsh-simple-model: dictionaries')
      const tr = ctx.locale.bind(NS)

      ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section', id: 'simple-model', order: 38,
        label: () => tr('nav'),
        inject: () => ({ t: tr })
      }, SimpleModelSettings))

      ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
        name: 'settings.section.icon', id: 'simple-model', order: 38
      }, SimpleModelIcon))

      ctx.slots.inject('conversation.input.model.options', () => ctx.slots.register({
        name: 'conversation.input.model.options', id: 'simple-model-import', order: 100,
        inject: () => ({ t: tr })
      }, ImportModelOption))

      ctx.slots.inject('conversation.input.model.pane', () => ctx.slots.register({
        name: 'conversation.input.model.pane', key: 'import-model',
        inject: () => ({ t: tr })
      }, ImportModelPane))
    }

    return { inject: inject, apply: apply }


  }
})
