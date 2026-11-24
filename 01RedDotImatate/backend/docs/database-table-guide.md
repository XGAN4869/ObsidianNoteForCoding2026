# 数据库表说明

> 依据：`src/main/resources/db/migration/V1__...V25__*.sql`、实体类、Mapper 与业务枚举。
>
> 这份文档描述的是当前代码仓库期望的数据库结构，不代表公司数据库此刻的实时数据。项目没有声明数据库外键，表之间通过 `*_id` 在业务代码中建立逻辑关联。

## 一、表总览

| 业务模块 | 表名 | 一句话说明 |
| --- | --- | --- |
| 用户 | `tb_user` | 用户账号、个人资料、隐私设置、登录状态和推送配置 |
| 社交关系 | `tb_follow` | 谁关注了谁 |
| 社交关系 | `tb_block` | 谁拉黑了谁 |
| 笔记 | `tb_note` | 笔记主体，包括标题、正文、封面、视频、位置、可见性和统计数 |
| 笔记 | `tb_note_media` | 图文笔记的多张图片及其顺序 |
| 笔记 | `tb_note_topic` | 笔记的话题/标签，例如“杭州旅行” |
| 笔记 | `tb_draft` | 用户未发布的图文或视频草稿 |
| 互动 | `tb_note_like` | 用户给笔记点赞的明细 |
| 互动 | `tb_note_collect` | 用户收藏笔记的明细 |
| 评论 | `tb_note_comment` | 一级评论和二级回复组成的评论树 |
| 评论 | `tb_note_comment_like` | 用户给评论点赞的明细 |
| 搜索 | `tb_search_history` | 用户使用过的搜索关键词，不是搜索索引 |
| 私信 | `tb_conversation` | 两个用户之间的会话摘要和未读数 |
| 私信 | `tb_message` | 会话中的每一条文字或图片消息 |
| 通知 | `tb_notification` | 点赞、收藏、评论、@、关注等站内通知明细 |
| 数据库迁移 | `flyway_schema_history` | Flyway 自动维护的脚本执行记录，不属于业务表 |

## 二、用户与社交关系

### 1. `tb_user`：用户主表

**一行代表：一个用户账号。**

这是大多数业务的中心表。笔记作者、评论人、点赞人、关注人、私信双方和通知双方最终都通过用户 ID 关联到这里。

关键字段：

| 字段 | 含义 |
| --- | --- |
| `id` | 用户数据库主键，其他表中的 `user_id`、`author_id` 等通常都指向它 |
| `user_no` | 用于展示的用户编号 |
| `country_code`、`phone` | 国家区号和手机号；与 `deleted` 一起保证唯一 |
| `password` | BCrypt 加密后的登录密码 |
| `openid` | 微信小程序用户标识，用于微信登录 |
| `nickname`、`avatar`、`bio`、`gender` | 昵称、头像、简介和性别等个人资料 |
| `role` | `0` 普通用户，`1` 管理员 |
| `status` | `1` 正常，`2` 禁用，`3` 注销冷静期 |
| `deleted` | 账号逻辑删除标记，`0` 正常，`1` 已注销 |
| `like_visible` | 喜欢列表是否公开：`0` 私密，`1` 公开 |
| `allow_stranger_msg` | 是否允许陌生人私信：`0` 否，`1` 是 |
| `push_enabled` | 是否开启推送：`0` 否，`1` 是 |
| `night_quiet_enabled` | 是否开启夜间免打扰：`0` 否，`1` 是 |
| `push_token`、`push_platform`、`push_token_time` | 设备推送 token、平台及上报时间；平台 `0` 未上报、`1` iOS、`2` Android |
| `nickname_changeable_at` | 下一次允许修改昵称的时间，`NULL` 表示当前可修改 |
| `cancel_apply_time`、`cancel_effective_time` | 注销申请时间和正式生效时间 |
| `last_login_time`、`last_login_ip` | 最近登录时间和 IP |

相关表：

- `tb_note.author_id`：该用户发布的笔记。
- `tb_follow.user_id/follow_user_id`：该用户的关注关系。
- `tb_note_like.user_id`、`tb_note_collect.user_id`：该用户的喜欢与收藏。
- `tb_note_comment.user_id`：该用户发表的评论。
- `tb_conversation`、`tb_message`：该用户参与的私信。
- `tb_notification.receiver_id/sender_id`：该用户收到或触发的通知。

### 2. `tb_follow`：关注关系表

**一行代表：用户 A 关注了用户 B。**

```text
user_id = 关注者 A
follow_user_id = 被关注者 B
```

例如 `user_id=10, follow_user_id=20` 表示 10 号用户关注了 20 号用户。反过来不成立；互相关注需要存在两条方向相反的记录。

重要约束：

- `(user_id, follow_user_id)` 唯一，防止重复关注。
- 关注流会根据当前用户在此表中的关注对象，查询这些作者的笔记。
- 拉黑时，业务代码会删除双方已有的关注关系。

### 3. `tb_block`：拉黑关系表

**一行代表：用户 A 拉黑了用户 B。**

```text
user_id = 发起拉黑的人 A
blocked_user_id = 被拉黑的人 B
```

拉黑也是单向关系，但业务查询通常会检查双方任意方向是否存在拉黑记录，从而限制关注、私信和内容展示。

重要约束：

- `(user_id, blocked_user_id)` 唯一，防止重复拉黑。
- `idx_user_create` 用于按时间分页查询某人的拉黑列表。

## 三、笔记与内容

### 4. `tb_note`：笔记主表

**一行代表：一篇已经发布过的图文或视频笔记。**

它是发现流、关注流、详情页、个人主页以及搜索文章内容时的核心表。

关键字段：

| 字段 | 含义 |
| --- | --- |
| `author_id` | 作者，对应 `tb_user.id` |
| `type` | `1` 图文笔记，`2` 视频笔记 |
| `title`、`content` | 标题和正文；搜索文章时应匹配这两个字段 |
| `cover_url` | 列表卡片封面；图文为选中的图片，视频为视频封面 |
| `cover_width`、`cover_height` | 封面原始宽高，前端瀑布流可据此预排版 |
| `video_url`、`video_duration`、`video_size` | 视频地址、秒数和字节大小；仅视频笔记使用 |
| `location`、`location_poi_id`、`location_city` | 地点文案、POI ID 和城市 |
| `longitude`、`latitude` | GCJ-02 坐标 |
| `visibility` | `0` 公开，`1` 仅自己可见，`2` 互关可见 |
| `like_count`、`collect_count`、`comment_count` | 点赞、收藏、评论的冗余统计数，用于列表快速展示 |
| `status` | `1` 已发布，`2` 已删除/下架 |
| `deleted` | `0` 正常，`1` 用户删除，`2` 注销冷静期临时隐藏 |
| `delete_time` | 逻辑删除时间，供定时任务在保留期后物理清理 |

需要同时理解的两类数据：

- `tb_note` 中的 `like_count` 是总数，适合快速展示。
- `tb_note_like` 中的每一行是明细，用于判断“某个用户是否点过赞”。

### 5. `tb_note_media`：笔记图片表

**一行代表：某篇图文笔记中的一张图片。**

| 字段 | 含义 |
| --- | --- |
| `note_id` | 所属笔记，对应 `tb_note.id` |
| `url` | 图片地址 |
| `sort` | 图片顺序，从 `0` 开始 |

一篇图文笔记可以有多行图片记录。视频笔记的视频地址直接保存在 `tb_note.video_url`，不放在这张表里。

### 6. `tb_note_topic`：笔记话题/标签表

**一行代表：某篇笔记使用了一个话题或标签。**

| 字段 | 含义 |
| --- | --- |
| `note_id` | 所属笔记，对应 `tb_note.id` |
| `topic` | 话题文字，不包含 `#`，例如 `杭州旅行` |

这个项目没有独立的 `tb_tag` 标签字典表。当前的标签实际上就是 `tb_note_topic.topic` 中保存的自由文本。

因此搜索标签时，应当查询：

```text
tb_note_topic.topic
```

再通过 `note_id` 找到对应的 `tb_note`。如果将来需要标签 ID、标签封面、热度或统一改名，才适合新增独立标签表及“笔记—标签”关联表。

### 7. `tb_draft`：草稿表

**一行代表：某个用户的一份尚未成功发布的草稿。**

| 字段 | 含义 |
| --- | --- |
| `user_id` | 草稿所属用户 |
| `type` | `1` 图文，`2` 视频 |
| `status` | `0` 编辑中，`1` 上传失败 |
| `content_json` | 草稿完整编辑状态，以 JSON 保存图片、视频、标题、正文、话题、可见性和地点等 |
| `idempotent_key` | 幂等键，防止自动保存或重复提交生成重复草稿 |

草稿没有拆分到 `tb_note_media`、`tb_note_topic`，而是统一保存在 `content_json` 中；发布成功后才转换为正式笔记及其关联记录。

## 四、点赞、收藏与评论

### 8. `tb_note_like`：笔记点赞明细表

**一行代表：某个用户已经点赞了某篇笔记。**

```text
note_id = 被点赞的笔记
user_id = 点赞用户
```

`(note_id, user_id)` 唯一，所以同一用户不能对同一笔记产生多条有效点赞记录。取消点赞通常删除这一行，并同步减少 `tb_note.like_count`。

### 9. `tb_note_collect`：笔记收藏明细表

**一行代表：某个用户已经收藏了某篇笔记。**

结构与点赞表相似，`(note_id, user_id)` 唯一。取消收藏通常删除这一行，并同步减少 `tb_note.collect_count`。

### 10. `tb_note_comment`：评论与回复表

**一行代表：一条一级评论或一条二级回复。**

所有层级都放在同一张表，通过下面三个字段组成评论树：

| 字段 | 含义 |
| --- | --- |
| `root_id` | 所属一级评论 ID；`0` 表示当前记录本身就是一级评论 |
| `parent_id` | 直接回复的评论 ID；`0` 表示直接评论笔记 |
| `reply_user_id` | 被回复用户 ID；`0` 表示没有明确回复对象 |

示例：

```text
一级评论 100：id=100, root_id=0, parent_id=0
回复评论 100：id=101, root_id=100, parent_id=100
回复评论 101：id=102, root_id=100, parent_id=101
```

其他重要字段：

- `note_id`：评论所属笔记。
- `user_id`：评论发布者。
- `like_count`：该评论的点赞数。
- `reply_count`：一级评论下面的回复数，主要由一级评论维护。
- `status`：`1` 正常，`2` 已删除。
- `deleted`：`0` 正常，`1` 用户删除，`2` 注销冷静期临时隐藏。

### 11. `tb_note_comment_like`：评论点赞明细表

**一行代表：某个用户点赞了某条评论。**

```text
comment_id = 被点赞的评论
user_id = 点赞用户
```

`(comment_id, user_id)` 唯一。它与 `tb_note_comment.like_count` 的关系和“点赞明细表—笔记点赞总数”的关系相同。

## 五、搜索

### 12. `tb_search_history`：搜索历史表

**一行代表：某个用户使用过一个搜索关键词。**

| 字段 | 含义 |
| --- | --- |
| `user_id` | 搜索用户 |
| `keyword` | 搜索关键词 |
| `create_time` | 首次产生记录的时间 |
| `update_time` | 最近一次使用该关键词的时间 |

`(user_id, keyword)` 唯一。同一用户重复搜索同一个词时，不新增重复行，而是更新 `update_time`，以便按最近使用时间展示。

注意：这张表只保存“用户搜过什么”，并不保存搜索结果，也不是全文搜索索引。

文章搜索实际需要组合：

| 搜索目标 | 数据来源 |
| --- | --- |
| 文章标题 | `tb_note.title` |
| 文章正文 | `tb_note.content` |
| 标签/话题 | `tb_note_topic.topic` |
| 用户名称 | `tb_user.nickname`，也可以按需求补充 `user_no` |

仓库中存在一个契约不一致：迁移脚本把 `keyword` 定义为 `VARCHAR(50)`，而 Java 常量 `SEARCH_HISTORY_KEYWORD_MAX_LENGTH` 为 `100`。正式实现搜索接口前应统一为同一个长度，避免应用允许 100 字但数据库只能保存 50 字。

## 六、私信

### 13. `tb_conversation`：私信会话表

**一行代表：两个用户之间唯一的一场私信会话。**

为了保证同一对用户只有一行，会把较小的用户 ID 放到 `user_a_id`，较大的用户 ID 放到 `user_b_id`，并对二者建立唯一约束。

关键字段：

| 字段 | 含义 |
| --- | --- |
| `user_a_id`、`user_b_id` | 会话双方；A 为较小 ID，B 为较大 ID |
| `last_message_id` | 最近一条消息的 ID |
| `last_message_preview` | 会话列表中展示的最近消息摘要 |
| `last_message_time` | 最近消息时间，用于会话排序 |
| `unread_a`、`unread_b` | A、B 各自的未读消息数 |

它保存的是会话摘要；具体消息内容在 `tb_message`。

### 14. `tb_message`：私信消息表

**一行代表：会话中的一条消息。**

| 字段 | 含义 |
| --- | --- |
| `conversation_id` | 所属会话，对应 `tb_conversation.id` |
| `from_user_id`、`to_user_id` | 发送者与接收者 |
| `client_msg_id` | 客户端生成的消息 ID，用于重发去重 |
| `msg_type` | `1` 文字，`2` 图片 |
| `content` | 文字内容 |
| `image_url` | 图片消息地址 |
| `is_read` | `0` 未读，`1` 已读 |
| `status` | `1` 正常，`2` 撤回 |

`(from_user_id, client_msg_id)` 唯一，避免网络重试造成同一条消息重复入库。

## 七、通知

### 15. `tb_notification`：站内通知表

**一行代表：一个用户行为触发的一条通知明细。**

| 字段 | 含义 |
| --- | --- |
| `receiver_id` | 接收通知的人 |
| `sender_id` | 触发通知的人 |
| `type` | 通知类型 |
| `target_type` | 通知指向的资源类型 |
| `target_id` | 目标笔记、评论或用户的 ID |
| `content` | 评论或 @ 等通知需要展示的内容摘要 |
| `is_read` | `0` 未读，`1` 已读 |
| `repeat_count` | 关注通知的重复关注次数，当前主要用于 `type=5` |

通知类型 `type`：

| 值 | 含义 |
| --- | --- |
| `1` | 点赞 |
| `2` | 收藏 |
| `3` | 评论或回复 |
| `4` | @ 提及 |
| `5` | 关注/新粉丝 |
| `6` | 已关注作者发布新笔记 |

目标类型 `target_type`：

| 值 | 含义 |
| --- | --- |
| `1` | 笔记 |
| `2` | 评论 |
| `3` | 用户 |

通知表保存明细，接口查询时再进行聚合。例如，同一篇笔记收到多个人点赞，可以按 `type + target_id` 聚合展示。

## 八、Flyway 记录表

### 16. `flyway_schema_history`：数据库迁移历史表

**一行代表：一个 Flyway 迁移版本的执行记录。**

它由 Flyway 自动创建和维护，常见字段包括版本号、脚本名称、校验和、执行时间和是否成功。项目启动时，Flyway 根据这张表判断 V1～V25 中哪些脚本已经运行，避免重复建表或重复加字段。

这张表不保存任何用户业务数据，不应由业务代码增删改。

## 九、核心关联速查

| 起点字段 | 指向 |
| --- | --- |
| `tb_note.author_id` | `tb_user.id` |
| `tb_note_media.note_id` | `tb_note.id` |
| `tb_note_topic.note_id` | `tb_note.id` |
| `tb_note_like.note_id` | `tb_note.id` |
| `tb_note_like.user_id` | `tb_user.id` |
| `tb_note_collect.note_id` | `tb_note.id` |
| `tb_note_collect.user_id` | `tb_user.id` |
| `tb_note_comment.note_id` | `tb_note.id` |
| `tb_note_comment.user_id` | `tb_user.id` |
| `tb_note_comment.root_id/parent_id` | `tb_note_comment.id` |
| `tb_note_comment_like.comment_id` | `tb_note_comment.id` |
| `tb_follow.user_id/follow_user_id` | `tb_user.id` |
| `tb_block.user_id/blocked_user_id` | `tb_user.id` |
| `tb_message.conversation_id` | `tb_conversation.id` |
| `tb_notification.receiver_id/sender_id` | `tb_user.id` |

## 十、与你当前搜索功能直接相关的表

实现“搜索文章内容、标签、标题、用户名”时，核心不是复用整套发现流查询，而是复用笔记卡片组装逻辑，并单独从以下表筛选候选结果：

```text
tb_note          → title、content、笔记主体
tb_note_topic    → topic 标签/话题
tb_user          → nickname 用户名
tb_search_history → 保存用户输入过的关键词
```

搜索结果仍需结合以下规则过滤：

- `tb_note.status = 1`
- `tb_note.deleted = 0`
- 按 `visibility` 判断当前用户是否可见
- 过滤双方存在于 `tb_block` 的内容
- 关联 `tb_user` 时过滤已禁用或已注销账号

最后再复用发现流/关注流已有的作者信息、封面、点赞收藏状态和统计数组装逻辑。
