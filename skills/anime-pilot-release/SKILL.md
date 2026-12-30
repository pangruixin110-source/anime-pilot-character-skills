---
name: anime-pilot-release
description: 管理 Anime Pilot 互动网页候选版本、本机在线与离线 HTML 交付、版本备份及回退。适用于发布、恢复、打包或验证版本入口。
---

# 版本交付与回退

- 核实源路径和当前服务根目录。PilotRooms 基本路径为 <project>。在线默认页、previewNN.html 和 stageNN/Modern-House-XR.html 可以同时指向不同构建。分别查 HTML、脚本引用和哈希。
- 修改前保存需要保留的源文件、构建脚本、共享依赖、网页与资源哈希。候选目录独立，先查是否已占用。复用 stage42/build.py 前检查它读取的旧版文件和硬编码替换，优先从用户确认的版本直接派生，防止丢失后续改动。
- 按用户意图单独预览、切换默认页或回退。预览时使用 public/bedroom-r0014 下独立 previewNN.html 和 previewNN.js，检查文件引用。打包参考 stage42/offline.py，核对其依赖的 stage31/pack.py 和资源清单。用浏览器实测在线和 file 入口、离线资源、拖拽和动作。校验角色源哈希。
- 回退先保留现状，确认目标与依赖匹配，恢复需要切换的入口，再验证加载和交互。单纯提供旧版链接不算已执行回退。报告入口、实际改动、未验证项和回退位置。未获授权不对外发布。
