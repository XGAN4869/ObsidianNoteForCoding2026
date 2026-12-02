# Linux 命令与内存优化

![内存优化图](assets/02-memory.svg)

## 1. 只读检查（Shell，root 或具备权限的普通用户）
| 指令                                                              | 参数与运行机制                        | 观察结果                  |                            |        |
| --------------------------------------------------------------- | ------------------------------ | --------------------- | -------------------------- | ------ |
| `free -h`                                                       | 读取内存统计；`-h` 自动使用易读单位           | 关注 available，不只看 free |                            |        |
| `ps aux --sort=-%mem`                                           | 列出进程，按内存百分比降序                  | RSS 是常驻内存，含共享部分       |                            |        |
| `head -15`                                                      | 读取输入前 15 行，可接在管道后              | 只显示前 15 行             |                            |        |
| `lscpu`                                                         | 读取 CPU 拓扑与架构                   | 2 vCPU、x86_64、KVM     |                            |        |
| `df -h`                                                         | 查询文件系统可用空间                     | 根分区 40G，初始剩余约 27G     |                            |        |
| `cat /etc/os-release`                                           | 输出系统版本文件                       | Ubuntu 22.04.5        |                            |        |
| `cat /proc/cmdline`                                             | 读取内核实际启动参数（虚拟文件）               | 优化后 crashkernel=0     |                            |        |
| `head -15 /proc/meminfo`                                        | 读取内核实时内存统计                     | MemTotal、MemAvailable |                            |        |
| `dmesg`                                                         | 读取内核日志，可能需 root                | 找到预留 512MB 的日志        |                            |        |
| `grep -iE 'Memory:                                              | crashkernel                    | reserved'`            | `-i` 忽略大小写，`-E` 扩展正则，竖线表示或 | 过滤相关日志 |
| `grep -Rn 'crashkernel' /etc/default/grub /etc/default/grub.d/` | 递归搜索并显示行号                      | 定位 kdump-tools.cfg    |                            |        |
| `docker ps -a`                                                  | 列出所有容器（含已停止）；需要 Docker 运行及访问权限 | 当时两个容器均停止             |                            |        |
| `systemctl status kdump-tools --no-pager`                       | 查询服务状态，禁用分页                    | 当时已加载 kdump 内核        |                            |        |

`|` 将左侧程序的标准输出传给右侧程序的标准输入，例如 `ps aux --sort=-%mem | head -15`。它不是把命令依次简单拼接。

## 2. 本次实施的修改（root；仅作历史记录，不要重复盲目执行）
| 指令 | 实际动作与影响 |
|---|---|
| `cp /etc/default/grub.d/kdump-tools.cfg /root/kdump-tools.cfg.bak` | 复制配置作为备份 |
| `systemctl disable --now kdump-tools` | disable 移除自启关联，--now 同时停止服务；不再提供内核崩溃转储 |
| `sed -i 's/crashkernel=1G-:512M/crashkernel=0/g' /etc/default/grub.d/kdump-tools.cfg` | `s/旧/新/g` 替换匹配内容；`-i` 原地修改文件 |
| `update-grub` | 读取 GRUB 配置并重新生成启动菜单；不立即改变运行内核 |
| `systemctl disable --now docker.socket docker.service` | 关闭 Docker 服务和 socket 自动激活；不删除镜像与容器 |
| `systemctl disable --now containerd.service` | 暂停容器运行时；其他容器业务也会受影响 |
| `fallocate -l 2G /swapfile` | 在磁盘分配 2 GiB 文件；执行前确认不存在同名文件 |
| `chmod 600 /swapfile` | 所有者可读写，其他人无权限 |
| `mkswap /swapfile` | 初始化交换区格式；会写入文件头 |
| `swapon /swapfile` | 将文件注册为活跃交换空间 |
| `echo '/swapfile none swap sw 0 0' >> /etc/fstab` | `>>` 追加到持久化挂载配置；只能添加一次，避免重复条目 |
| `reboot` | 重启整台 Ubuntu；SSH 断开，所有前台业务停止 |
| `swapon --show` | 查看已启用交换区 | 

## 3. 已验证结果
`free -h` 显示 Mem 1.8Gi、available 1.4Gi，Swap 2.0Gi / 已用 0B；`cat /proc/cmdline` 显示 `crashkernel=0`，`swapon --show` 显示 `/swapfile`。这不是游戏运行后的内存实测。

注意：关闭 kdump 是针对本次小型游戏实例的取舍。不要随意关闭云安全监控或其他内核保护。Swap 过度使用会造成延迟。
