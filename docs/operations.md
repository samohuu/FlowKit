# 运行、备份与恢复

## 启动方式

常规运行使用 Node.js 24，执行 `npm ci` 和 `npm run dev`。首次访问自动建表。正式构建使用 `npm run build` 与 `npm start`。

也可使用安装了 Compose 的 Docker。一次只运行一种方式，避免占用同一个本机端口。

```sh
docker compose up --build -d --wait
docker compose ps
docker compose down
```

前两条用于启动并查看健康状态，第三条用于停止。打开 [首页](http://127.0.0.1:3100) 或 [介绍页](http://127.0.0.1:3100/about)。容器以 node 用户运行，宿主端口仅绑定回环地址。数据保存在 flowkit-data 命名卷，备份为独立命名卷。默认不挂载宿主机已有的数据或密钥。普通 down 保留命名卷，删除卷会丢失内容。

## SQLite 备份

项目内置本机管理命令。管理员可以备份当前实例下所有账号与工作区，浏览器导出的 JSON 仅用于个人查阅。备份本身含账号信息、密码派生值和私人记录，请保存在受控目录，勿上传到 Git 或公开网盘。

1. 停止写入，建议先停止本地开发服务，再在仓库目录执行 `npm run backup`。源目录默认是 data，可用 FLOW_DATA_DIR 指定。
2. 命令将文件写入 backups 下新的时间戳目录。逐库使用 SQLite 的 backup 接口，检查完整性与外键，清除副本中的会话和限流记录。生成带 SHA-256 摘要的 manifest.json。多个账号的独立数据库之间没有全局事务。
3. 保留完整目录。仅恢复来自自己可信来源的备份。校验清单用于发现文件缺失和损坏，不能证明文件来源。

## 恢复到新目录

恢复不会覆盖原目录。将下方的时间戳替换为实际备份目录名，恢复目标的父目录必须存在，目标目录本身须为新路径。

```powershell
npm run restore -- backups/时间戳 backups/restored
$env:FLOW_DATA_DIR = (Resolve-Path ./backups/restored).Path
npm run dev
```

在 macOS 或 Linux 上第二步改为 `export FLOW_DATA_DIR="$PWD/backups/restored"`。重新登录后抽查计划、笔记和完成日期。新路径只对当前环境生效。恢复失败时不要切换数据目录。要回到默认数据库，可在新的终端中使用默认设置启动服务。

容器内运行 `docker compose exec flowkit npm run backup` 可在备份卷中创建快照。可使用 `docker compose cp flowkit:/opt/flowkit/backups/. ./backups/` 复制到本机，再按上面的流程恢复。

## 自动验证

`npm run verify` 执行生产构建、类型检查和隔离测试。之后执行 `npm run test:browser`，需要系统安装 Edge 或 Chrome。测试采用临时数据库、随机端口和本机模拟服务，不会写入个人空间。仓库工作流还会启动 Compose，等待健康检查并访问介绍页。
