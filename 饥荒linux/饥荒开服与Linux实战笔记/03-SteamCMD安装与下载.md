# SteamCMD 安装与下载

![下载与启动](assets/03-install.svg)

## 1. Linux Shell：安装环境（root）
| 命令 | 参数、作用与预期 |
|---|---|
| `apt update` | 刷新软件包索引，不是升级全部软件 |
| `apt install -y lib32gcc-s1 lib32stdc++6 curl` | 安装依赖及下载工具；`-y` 自动确认，仍可能弹出服务重启窗口 |
| `adduser --disabled-password --gecos "" steam` | 创建普通用户及主目录；禁用密码认证，跳过个人信息问答 |
| `su - steam` | 切换为 steam 登录 Shell，HOME 变为 /home/steam |

`root@...#` 通常表示管理员 Shell；`steam@...$` 表示普通用户 Shell。不要把提示符本身复制为命令。

## 2. Linux Shell：下载并启动（steam 用户）
| 命令 | 参数、作用与预期 |
|---|---|
| `mkdir -p ~/steamcmd` | 创建目录及缺失的父目录；`~` 是当前用户 HOME |
| `cd ~/steamcmd` | 改变当前 Shell 工作目录 |
| `curl -fLO https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz` | `-f` HTTP 错误时失败，`-L` 跟随重定向，`-O` 按远端名称保存文件 |
| `tar -xzf steamcmd_linux.tar.gz` | `x` 解包，`z` gzip，`f` 指定归档文件 |
| `ls -lh` | 长格式列出当前目录，大小易读 |
| `./steamcmd.sh` | 执行当前目录中的启动脚本；自动更新并进入 Steam> |

首次更新约 42MB，实际曾出现下载很慢，但持续增长直至完成。`setlocale` 警告没有阻止本次安装。若下载卡住可检查网络，断点续传仅适用于支持 Range 的 HTTP 下载，不是 SteamCMD 内部更新的通用修复。

## 3. SteamCMD 交互环境（提示符 Steam>）
```text
force_install_dir /home/steam/dstserver
login anonymous
app_update 343050 validate
quit
```
| 命令 | 原理 |
|---|---|
| `force_install_dir` | 指定游戏文件安装目录（先于登录） |
| `login anonymous` | 匿名登录 Steam，无需个人账号密码 |
| `app_update 343050 validate` | 343050 为 DST 专用服务端 App ID；下载或更新并校验文件 |
| `quit` | 退出 SteamCMD，返回 Linux Shell，不删除游戏 |

实际日志依次出现 reconfiguring、downloading、verifying、committing、`Success! App '343050' fully installed.`。4.6GB 是本次更新统计数据量，不等于运行时内存，也不一定等于最终磁盘占用。

参考：[Valve SteamCMD 文档](https://developer.valvesoftware.com/wiki/SteamCMD)。
